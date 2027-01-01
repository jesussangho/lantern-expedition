'use strict';
// 절전: 오토가 싸우는 동안 화면을 검게 덮고 그리기를 쉰다. 싸움은 그대로 흐른다.
// 오토 기록(tally): 오토를 켠 때부터 센다. 설정 창의 "지난 오토" 한 줄에 쓴다.
// 절전 기록(nap): 절전을 켤 때마다 0부터 센다. 검은 화면에는 이것만 보인다.
// 웹 게임이라 기기의 화면이 꺼지거나 다른 앱으로 가면 함께 멈춘다. 그래서 화면은 켜 둔다.
const TALLY_KEY = 'lantern-auto-log', DOZE_LIST = 4;
const dozeEl = document.getElementById('doze'), dozeBtn = document.getElementById('dozebtn');
const newTally = () => ({ t: 0, gold: 0, runs: 0, wins: 0, items: {}, best: {}, melted: {}, mats: {}, tools: {}, recent: [] });
let tally = (() => { try { return { ...newTally(), ...JSON.parse(keep.get(TALLY_KEY)) }; } catch { return newTally(); } })();
let dozing = false, purse = null, tallyKept = 0, dozeDrawn = 0, dozeTap = 0, dozeWake = false;
const startTally = () => { tally = newTally(); purse = null; keepTally(); };
const keepTally = () => { tallyKept = 0; keep.set(TALLY_KEY, JSON.stringify(tally)); };
let nap = newTally();
const books = () => dozing ? [tally, nap] : [tally]; // 지금 적고 있는 기록
function tallyItem(it) { // addItem 이 부른다
  if (!autoOn()) return;
  for (const b of books()) {
    b.items[it.rarity] = (b.items[it.rarity] || 0) + 1;
    if (it.rarity >= LEGEND) b.best[it.slot] = (b.best[it.slot] || 0) + 1;
    b.recent = [{ name: itemName(it), rarity: it.rarity }, ...b.recent].slice(0, DOZE_LIST);
  }
}
function tallyMelt(it) { if (autoOn()) for (const b of books()) b.melted[it.rarity] = (b.melted[it.rarity] || 0) + 1; } // 가방이 넘쳐 분해된 것
// 프레임마다: 지난번과 달라진 만큼 더한다. 골드는 쓰거나 빼앗긴 것을 뺀 값이다
function tallyTick(sec) {
  if (!S || !autoLv || paused || !save || !campEl.hidden) { purse = null; return; }
  const now = { run: S, gold: save.gold, mats: { ...save.mats }, tools: { ...save.tools } };
  if (purse) {
    for (const b of books()) {
      b.gold += now.gold - purse.gold;
      for (const kind of ['mats', 'tools']) for (const k in now[kind]) { const n = now[kind][k] - (purse[kind][k] || 0); if (n > 0) b[kind][k] = (b[kind][k] || 0) + n; }
    }
  }
  purse = now;
  if (S.over) { if (!S.tallied) { S.tallied = true; for (const b of books()) { b.runs++; if (S.over.won) b.wins++; } keepTally(); } return; }
  for (const b of books()) b.t += Math.min(1, sec);
  if ((tallyKept += sec) > 5) keepTally();
}
const spanText = t => { const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = Math.floor(t % 60); return h ? `${h}시간${m ? ` ${m}분` : ''}` : m ? `${m}분 ${s}초` : `${s}초`; };
const signed = n => `${n < 0 ? '-' : '+'}${Math.abs(n).toLocaleString()}`;
const itemTotal = b => Object.values(b.items).reduce((a, b) => a + b, 0);
const tallyLine = () => tally.t < 1 ? '' : `지난 오토: ${spanText(tally.t)} · 골드 ${signed(tally.gold)} · 장비 ${itemTotal(tally)}개`; // 설정 창의 한 줄

function dozeView() {
  const over = S?.over, count = save ? bagCount() : 0, melted = itemTotal({ items: nap.melted }), cell = (k, v, color = '') => `<div><dt>${k}</dt><dd${color ? ` style="color:${color}"` : ''}>${v}</dd></div>`;
  const where = !S ? '' : over ? `<p class="end">${S.region.name} · ${over.won ? '정복했습니다' : '쓰러졌습니다'}<br>${againText() || '오토가 멈췄습니다'}</p>` : `<p>${S.night ? `끝없는 밤 ${S.night.n}번째 · ` : ''}${S.region.name} · ${AUTO_NAMES[autoLv]}</p>`;
  const stuff = [['mats', MATS], ['tools', TOOLS]].flatMap(([kind, all]) => Object.entries(nap[kind]).filter(([k]) => all[k]).map(([k, n]) => `<span>${all[k].name} <b>${n}</b></span>`)).join('');
  return `<div class="main"><time>${new Date().toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}</time>${where}
      <div class="purse"><small>가진 골드</small><strong>${(save?.gold || 0).toLocaleString()}</strong><em>절전 동안 ${signed(nap.gold)}</em></div>
      <dl>${cell('절전', spanText(nap.t))}${cell('정복', `${nap.wins}번`)}${cell('가방', `<span${count >= BAG_LIMIT ? ' class="full"' : ''}>${count}/${BAG_LIMIT}</span>`)}</dl></div>
    <div class="loot"><h3>절전 동안 얻은 것</h3>
      <dl class="best">${Object.entries(SLOTS).map(([k, label]) => `<div${nap.best[k] ? ' class="on"' : ''}>${icon(k, NO_OWNER[k], RARITY[LEGEND].color)}<dt>전설 ${label}</dt><dd>${nap.best[k] || 0}</dd></div>`).join('')}</dl>
      <dl>${[RARE, 1, 0].map(r => cell(RARITY[r].name, nap.items[r] || 0, RARITY[r].color)).join('')}</dl>
      ${nap.recent.length ? `<ul>${nap.recent.map(i => `<li style="color:${RARITY[i.rarity].color}">${i.name}</li>`).join('')}</ul>` : '<p class="none">아직 얻은 장비가 없습니다</p>'}
      ${stuff ? `<p class="stuff">${stuff}</p>` : ''}${melted ? `<p class="none">가방이 넘쳐 ${melted}개를 분해했습니다</p>` : ''}</div>
    <small class="wake">${dozeTap ? '한 번 더 누르면 깨어납니다' : '두 번 누르면 깨어납니다'}</small>`;
}
function renderDoze() {
  dozeDrawn = performance.now();
  const turn = Math.floor(Date.now() / 60000); // 같은 자리를 오래 태우지 않게 1분마다 조금 옮긴다
  dozeEl.innerHTML = `<section style="transform:translate(${turn * 7 % 17 - 8}px,${turn * 11 % 41 - 20}px)">${dozeView()}</section>`;
}
function setDoze(on) {
  if (on === dozing) return;
  if (on) nap = newTally();
  dozing = on; dozeTap = 0; dozeEl.hidden = !on; canvas.style.visibility = on ? 'hidden' : '';
  releasePads(); keys.clear(); pressed.clear(); sfx('ui');
  if (on) renderDoze(); else last = performance.now();
  autoTick();
}
function dozeTick(sec) {
  tallyTick(sec);
  // 오토가 도는 동안에는 카드, 장면 전환, 다시 출발을 기다리는 때에도 늘 보인다
  const show = touchOn && !dozing && !!S && (autoOn() || againOn()) && !paused && !film && autoAskEl.hidden && campEl.hidden && titleEl.hidden;
  if (dozeBtn.hidden === show) dozeBtn.hidden = !show; // 자리는 auto.js 의 placeAuto 가 정한다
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
