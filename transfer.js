'use strict';
// 저장 옮기기: 기록을 파일로 내보내고, 다른 기기에서 골라 불러온다. 흐름과 까닭은 모바일-기획.md 7장에 있다.

const MOVE_GAME = 'lantern-expedition', MOVE_VERSION = 1;
const BEFORE_KEY = SAVE_KEY + '-before', SENT_KEY = 'lantern-export-at'; // 불러오기 전의 저장, 마지막으로 내보낸 때
const keep = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return localStorage.getItem(k) === v; } catch { return false; } }, drop: k => { try { localStorage.removeItem(k); } catch { /* 저장 불가 환경 */ } } };

let incoming = null, moveNote = '', undoArmed = false; // 확인을 기다리는 저장, 알릴 말, 되돌리기를 한 번 눌렀는지
const resetMove = () => { incoming = null; moveNote = ''; undoArmed = false; };
const whenText = at => Number.isFinite(at) && at > 0 ? new Date(at).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : '알 수 없음';

function exportSave() {
  const now = new Date(), day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  const url = URL.createObjectURL(new Blob([JSON.stringify({ game: MOVE_GAME, version: MOVE_VERSION, at: now.getTime(), save })], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = `등불원정대-${day}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  keep.set(SENT_KEY, String(now.getTime()));
  moveNote = `${a.download} 파일로 내보냈습니다.`;
}

// 저장 속의 글자는 화면에 그대로 들어가는 곳이 있다. 게임이 쓰지 않는 기호가 있으면 받지 않는다
const plain = v => typeof v === 'string' ? !/[<>"'`&]/.test(v) : v && typeof v === 'object' ? Object.entries(v).every(([k, x]) => plain(k) && plain(x)) : true;
const whole = (n, lo, hi = 1e12) => Number.isInteger(n) && n >= lo && n <= hi;
// 파일의 글을 저장으로 바꾼다. 쓸 수 없으면 까닭을 담아 던진다
function readMove(raw) {
  let file;
  try { file = JSON.parse(raw); } catch { throw new Error('파일이 망가졌거나 게임 저장이 아닙니다.'); }
  if (file?.game !== MOVE_GAME) throw new Error('등불 원정대의 저장 파일이 아닙니다.');
  if (file.version > MOVE_VERSION) throw new Error('더 새로운 게임에서 내보낸 파일입니다. 게임을 먼저 새로고침하세요.');
  const s = file.save, bad = new Error('파일이 망가져 불러올 수 없습니다.');
  if (!s || typeof s !== 'object' || !plain(s)) throw bad;
  const ids = Object.keys(s.heroes || {});
  if (!ids.length || !Array.isArray(s.party) || !Array.isArray(s.items) || !Array.isArray(s.cleared)) throw bad;
  if (!ids.every(id => HEROES[id] && whole(s.heroes[id]?.lv, 1, MAX_LEVEL))) throw bad;
  if (!s.party.length || s.party.length > PARTY_SIZE || new Set(s.party).size !== s.party.length || !s.party.every(id => s.heroes[id])) throw bad;
  if (s.gold !== undefined && !(Number.isFinite(s.gold) && s.gold >= 0)) throw bad;
  const mine = save;
  try { // 지금의 게임으로 한 번 읽어 본다. 예전 저장은 여기서 새 모양으로 바뀐다
    save = s; upgradeSave();
    for (const id of ids) if (!Object.values(statsOf(+id)).every(v => typeof v !== 'number' || Number.isFinite(v))) throw bad;
    for (const it of s.items) if (!itemName(it)) throw bad;
    if (!whole(s.star.lv, 0) || !Number.isFinite(starLeft())) throw bad;
    activeQuests().forEach(questLine);
  } catch { throw bad; } finally { save = mine; }
  return s;
}
async function pickMove(file) {
  resetMove();
  try {
    if (file.size > 5e6) throw new Error('파일이 너무 큽니다. 게임 저장이 맞는지 확인하세요.');
    incoming = readMove(await file.text());
  } catch (e) { moveNote = e.message; }
  if (paused) renderPause();
}
// 덮어쓴 뒤에는 게임을 새로 열어, 예전 기록을 쥔 곳이 남지 않게 한다
function takeMove() {
  const old = keep.get(SAVE_KEY), next = JSON.stringify(incoming);
  if (old && !keep.set(BEFORE_KEY, old)) { incoming = null; moveNote = '이 브라우저에 저장할 자리가 없어 바꾸지 않았습니다.'; return renderPause(); }
  if (!old) keep.drop(BEFORE_KEY);
  if (!keep.set(SAVE_KEY, next)) { incoming = null; moveNote = '이 브라우저에 저장할 수 없어 바꾸지 않았습니다.'; return renderPause(); }
  location.reload();
}
function undoMove() {
  if (!undoArmed) { undoArmed = true; return renderPause(); }
  const old = keep.get(BEFORE_KEY);
  if (!old || !keep.set(SAVE_KEY, old)) { resetMove(); moveNote = '되돌리지 못했습니다.'; return renderPause(); }
  keep.drop(BEFORE_KEY);
  location.reload();
}

const moveRows = s => [
  ['마지막 저장', whenText(s?.at)],
  ['가장 높은 레벨', s ? `Lv.${Math.max(...Object.values(s.heroes).map(r => r.lv))}${s.star?.lv ? ` · 별빛 ${s.star.lv}` : ''}` : '—'],
  ['되찾은 지역', s ? `${s.cleared.filter(Boolean).length} / ${REGIONS.length}` : '—'],
  ['가장 깊은 밤', s?.nightBest ? nightName(s.nightBest) : '—'],
  ['동료 · 장비', s ? `${Object.keys(s.heroes).length}명 · ${s.items.length}개` : '—'],
  ['골드', s ? Math.floor(s.gold || 0).toLocaleString() : '—'],
];
// 설정 창 안에 들어가는 부분. 원정 중에는 나오지 않는다
function moveView() {
  const note = `<p class="note" aria-live="polite">${moveNote}</p>`, sent = +keep.get(SENT_KEY);
  return `<div class="move">${save ? '<button data-p="export">저장 내보내기</button>' : ''}<button data-p="import">저장 불러오기</button>
    ${keep.get(BEFORE_KEY) ? `<button data-p="unmove">${undoArmed ? '정말 되돌리기 — 불러온 뒤의 기록이 사라집니다' : '불러오기 되돌리기'}</button>` : ''}</div>
    ${note}${save && sent ? `<p class="note">마지막으로 내보낸 때: ${whenText(sent)}</p>` : ''}`;
}
function compareView() {
  const a = moveRows(save), b = moveRows(incoming);
  return `<section class="compare"><h1>저장 불러오기</h1><table><tr><th></th><th>이 기기</th><th>불러올 저장</th></tr>${a.map(([k, v], i) => `<tr><th>${k}</th><td>${v}</td><td>${b[i][1]}</td></tr>`).join('')}</table>
    ${save?.at > (incoming.at || 0) ? '<p class="warn">이 기기의 저장이 더 최근입니다.</p>' : ''}<p class="note">${save ? '이 기기의 저장을 덮어씁니다. 설정에서 한 번 되돌릴 수 있습니다.' : '이 기기에는 아직 저장이 없습니다.'}</p>
    <button class="close" data-p="take">불러온 저장으로 하기</button><button data-p="untake">그만두기</button></section>`;
}

const moveFile = document.createElement('input');
moveFile.type = 'file'; moveFile.accept = '.json,application/json'; moveFile.hidden = true;
document.body.append(moveFile);
moveFile.addEventListener('change', () => { const f = moveFile.files[0]; moveFile.value = ''; if (f) pickMove(f); });
function moveAct(act) {
  if (act === 'export') { exportSave(); renderPause(); }
  if (act === 'import') moveFile.click();
  if (act === 'unmove') undoMove();
  if (act === 'take') takeMove();
  if (act === 'untake') { resetMove(); renderPause(); }
}
