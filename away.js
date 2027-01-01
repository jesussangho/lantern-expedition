'use strict';
// 자리를 비운 보상: 게임을 닫거나 화면을 잠가 멈춰 있던 시간만큼 마을에서 골드, 재료, 장비를 받는다.
// 게임이 도는 동안 지금 시각을 적어 두고, 다음에 적을 때 크게 벌어져 있으면 그만큼을 비운 시간으로 모은다.
// 시각은 저장 파일이 아니라 기기에 둔다. 저장을 옮기거나 되돌려도 보상이 다시 생기지 않는다.
const AWAY_KEY = 'lantern-away', AWAY_MIN = 10 * 60, AWAY_MAX = 8 * 3600; // 초
const AWAY_PAY = { gold: 20, level: 1, mat: 4, item: 1 }; // 1분 골드와 지역 레벨마다 더하는 골드(오토의 7%쯤), 한 시간에 얻는 재료와 장비
const awayEl = document.getElementById('away');
let away = (() => { try { const a = JSON.parse(keep.get(AWAY_KEY)); return { seen: +a.seen || Date.now(), bank: +a.bank || 0 }; } catch { return { seen: Date.now(), bank: 0 }; } })(), awayNext = 0;
function awayMark() {
  const now = Date.now(), gap = (now - away.seen) / 1000;
  if (gap > 60) away.bank = Math.min(AWAY_MAX, away.bank + gap);
  away.seen = now; keep.set(AWAY_KEY, JSON.stringify(away));
}
function awayTick() {
  if (performance.now() >= awayNext) { awayNext = performance.now() + 5000; awayMark(); }
  if (away.bank < AWAY_MIN || !V || V.time < .6 || !awayEl.hidden || !campEl.hidden || !titleEl.hidden || paused || film || talking || asking) return;
  takeAway();
}
function awayReward(sec) { // 지금까지 되찾은 가장 먼 지역을 기준으로 한다
  const id = Math.max(0, REGIONS.findLastIndex((r, i) => save.cleared[i])), level = REGIONS[id].level, h = sec / 3600, part = n => Math.floor(n) + (Math.random() < n % 1);
  return { id, gold: starGold(Math.round((AWAY_PAY.gold + AWAY_PAY.level * level) * sec / 60)), mat: regionMat(id), mats: part(AWAY_PAY.mat * h), items: Array.from({ length: part(AWAY_PAY.item * h) }, () => makeItem(level)) };
}
function takeAway() { // 먼저 모두 넣고 나서 보여 준다. 창을 닫지 않고 꺼도 잃지 않는다
  const sec = away.bank, r = awayReward(sec), parts = save.mats.parts;
  away.bank = 0; awayMark();
  save.gold += r.gold; save.mats[r.mat] += r.mats; r.items.forEach(addItem); persist();
  const melted = save.mats.parts - parts;
  releasePads(); keys.clear(); pressed.clear(); sfx('chest');
  awayEl.innerHTML = `<section><h2>자리를 비운 동안</h2><p>${spanText(sec)}${sec >= AWAY_MAX ? ' (최대)' : ''} 동안 원정대가 ${REGIONS[r.id].name}에서 모았습니다</p>
    <ul><li class="gold">골드 +${r.gold.toLocaleString()}</li>${r.mats ? `<li style="color:${MATS[r.mat].color}">${MATS[r.mat].name} ${r.mats}개</li>` : ''}${r.items.map(i => `<li style="color:${RARITY[i.rarity].color}">${itemName(i)}</li>`).join('')}</ul>
    ${melted ? `<p>가방이 가득 차 약한 장비를 분해했습니다 · 장비 조각 +${melted}</p>` : ''}<button>확인</button></section>`;
  awayEl.hidden = false;
}
function closeAway() { awayEl.hidden = true; keys.clear(); pressed.clear(); sfx('ui'); }
awayEl.addEventListener('click', e => { if (e.target.closest('button')) closeAway(); });
addEventListener('keydown', e => { if (awayEl.hidden) return; e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat && ['Enter', 'Space', 'Escape'].includes(e.code)) closeAway(); }, true);
document.addEventListener('visibilitychange', awayMark);
