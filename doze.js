'use strict';
// 절전: 오토가 싸우는 동안 화면을 검게 덮고 그리기를 쉰다. 싸움은 그대로 흐른다.
// 오토 기록: 오토를 켠 때부터 지난 시간, 번 골드, 얻은 장비와 재료를 센다. 다시 켜면 새로 센다.
// 웹 게임이라 기기의 화면이 꺼지거나 다른 앱으로 가면 함께 멈춘다. 그래서 화면은 켜 둔다.
const TALLY_KEY = 'lantern-auto-log', DOZE_LIST = 5;
const dozeEl = document.getElementById('doze'), dozeBtn = document.getElementById('dozebtn');
const newTally = () => ({ t: 0, gold: 0, runs: 0, wins: 0, items: {}, melted: {}, mats: {}, tools: {}, recent: [] });
let tally = (() => { try { return { ...newTally(), ...JSON.parse(keep.get(TALLY_KEY)) }; } catch { return newTally(); } })();
let dozing = false, purse = null, tallyKept = 0, dozeDrawn = 0, dozeTap = 0, dozeWake = false;
const startTally = () => { tally = newTally(); purse = null; keepTally(); };
const keepTally = () => { tallyKept = 0; keep.set(TALLY_KEY, JSON.stringify(tally)); };
function tallyItem(it) { // addItem 이 부른다
  if (!autoOn()) return;
  tally.items[it.rarity] = (tally.items[it.rarity] || 0) + 1;
  tally.recent = [{ name: itemName(it), rarity: it.rarity }, ...tally.recent].slice(0, DOZE_LIST);
}
function tallyMelt(it) { if (autoOn()) tally.melted[it.rarity] = (tally.melted[it.rarity] || 0) + 1; } // 가방이 넘쳐 분해된 것
// 프레임마다: 지난번과 달라진 만큼 더한다. 골드는 쓰거나 빼앗긴 것을 뺀 값이다
function tallyTick(sec) {
  if (!S || !autoLv || paused || !save || !campEl.hidden) { purse = null; return; }
  const now = { run: S, gold: save.gold, mats: { ...save.mats }, tools: { ...save.tools } };
  if (purse) {
    tally.gold += now.gold - purse.gold;
    for (const kind of ['mats', 'tools']) for (const k in now[kind]) { const n = now[kind][k] - (purse[kind][k] || 0); if (n > 0) tally[kind][k] = (tally[kind][k] || 0) + n; }
  }
  purse = now;
  if (S.over) { if (!S.tallied) { S.tallied = true; tally.runs++; if (S.over.won) tally.wins++; keepTally(); } return; }
  tally.t += Math.min(1, sec);
  if ((tallyKept += sec) > 5) keepTally();
}
const spanText = t => { const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = Math.floor(t % 60); return h ? `${h}시간${m ? ` ${m}분` : ''}` : m ? `${m}분 ${s}초` : `${s}초`; };
const signed = n => `${n < 0 ? '-' : '+'}${Math.abs(n).toLocaleString()}`;
const itemTotal = () => Object.values(tally.items).reduce((a, b) => a + b, 0);
const tallyLine = () => tally.t < 1 ? '' : `지난 오토: ${spanText(tally.t)} · 골드 ${signed(tally.gold)} · 장비 ${itemTotal()}개`; // 설정 창의 한 줄

function dozeView() {
  const chip = (name, n, color) => `<span style="color:${color}">${name} ${n}</span>`, over = S?.over;
  const chips = o => Object.keys(o).sort((a, b) => b - a).map(r => chip(RARITY[r].name, o[r], RARITY[r].color)).join(''), melted = chips(tally.melted), count = save ? bagCount() : 0;
  const stuff = [['mats', MATS], ['tools', TOOLS]].flatMap(([kind, all]) => Object.entries(tally[kind]).filter(([k]) => all[k]).map(([k, n]) => chip(all[k].name, n, all[k].color))).join('');
  const where = !S ? '' : over ? `<p class="end">${S.region.name} · ${over.won ? '정복했습니다' : '쓰러졌습니다'}<br>${againText() || '오토가 멈췄습니다'}</p>` : `<p>${S.night ? `끝없는 밤 ${S.night.n}번째 · ` : ''}${S.region.name} · ${AUTO_NAMES[autoLv]}</p>`;
  return `<time>${new Date().toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}</time>${where}
    <dl><div><dt>플레이</dt><dd>${spanText(tally.t)}</dd></div><div><dt>번 골드</dt><dd class="gold">${signed(tally.gold)}</dd></div><div><dt>얻은 장비</dt><dd>${itemTotal()}개</dd></div></dl>
    ${tally.runs > 1 ? `<p>끝낸 원정 ${tally.runs}번 · 정복 ${tally.wins}번</p>` : ''}
    ${itemTotal() ? `<p class="chips">${chips(tally.items)}</p>` : ''}${stuff ? `<p class="chips small">${stuff}</p>` : ''}
    ${tally.recent.length ? `<ul>${tally.recent.map(i => `<li style="color:${RARITY[i.rarity].color}">${i.name}</li>`).join('')}</ul>` : ''}
    <p class="chips small"><span${count >= BAG_LIMIT ? ' class="full"' : ''}>가방 ${count} / ${BAG_LIMIT}</span>${melted ? `<span>넘쳐서 분해:</span>${melted}` : ''}</p>
    <small>${dozeTap ? '한 번 더 누르면 깨어납니다' : '두 번 누르면 깨어납니다'}</small>`;
}
function renderDoze() {
  dozeDrawn = performance.now();
  const turn = Math.floor(Date.now() / 60000); // 같은 자리를 오래 태우지 않게 1분마다 조금 옮긴다
  dozeEl.innerHTML = `<section style="transform:translate(${turn * 7 % 17 - 8}px,${turn * 11 % 41 - 20}px)">${dozeView()}</section>`;
}
function setDoze(on) {
  if (on === dozing) return;
  dozing = on; dozeTap = 0; dozeEl.hidden = !on; canvas.style.visibility = on ? 'hidden' : '';
  releasePads(); keys.clear(); pressed.clear(); sfx('ui');
  if (on) renderDoze(); else last = performance.now();
  autoTick();
}
function dozeTick(sec) {
  tallyTick(sec);
  // 오토가 도는 동안에는 카드, 장면 전환, 다시 출발을 기다리는 때에도 늘 보인다
  const show = touchOn && !dozing && !!S && (autoOn() || againOn()) && !paused && !film && autoAskEl.hidden && campEl.hidden && titleEl.hidden;
  if (dozeBtn.hidden === show) dozeBtn.hidden = !show;
  if (show) {
    const x = parseFloat(autoEl.style.left), y = parseFloat(autoEl.style.top), wide = innerWidth >= innerHeight, pick = S.choice || S.camp; // 카드가 뜨면 제목을 가리지 않게 오토 단추 곁으로 비킨다
    const [dx, dy] = pick ? wide ? [66, 0] : [0, 50] : [0, wide ? 46 : 104];
    Object.assign(dozeBtn.style, { left: x + dx + 'px', top: y + dy + 'px' });
  }
  if (!dozing) return;
  if (!S) return setDoze(false);
  if (dozeTap && performance.now() - dozeTap > 1500) { dozeTap = 0; dozeDrawn = 0; }
  if (performance.now() - dozeDrawn > 1000) renderDoze();
}
dozeBtn.addEventListener('pointerdown', e => e.preventDefault());
dozeBtn.addEventListener('click', () => setDoze(true));
dozeEl.addEventListener('pointerdown', e => { // 주머니 속에서 스친 것으로는 깨어나지 않는다
  e.stopPropagation(); if (!e.isPrimary) return; // 손바닥처럼 여러 곳이 함께 닿은 것은 한 번으로 본다
  if (!dozeTap) { dozeTap = performance.now(); renderDoze(); }
  else dozeWake = true; // 손을 뗄 때 깨어야 그 아래의 단추가 눌리지 않는다
});
dozeEl.addEventListener('click', e => { e.stopPropagation(); if (dozeWake) { dozeWake = false; setDoze(false); } });
addEventListener('keydown', e => { if (!dozing) return; e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) setDoze(false); }, true);
