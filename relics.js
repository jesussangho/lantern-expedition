'use strict';
// 유일 장비: 종류마다 하나만 있고, 제작법을 찾아야 만들 수 있다. 찾은 제작법은 save.recipes 에 둔다.
// 새 유일은 RELICS 에 한 줄 추가하고, 새 효과면 EFFECTS(traits.js)에 설명을, 아래에 움직임을 더한다.
// how: 찾는 법, count: 지금까지 한 만큼, need: 채워야 할 만큼, open: 찾는 법을 보여 줘도 되는 때(이야기를 미리 알리지 않는다)

const RELIC = 5, RELIC_TROPHIES = 3; // 유일의 등급 번호, 전리품 종류마다 드는 개수
const RELICS = [
  { id: 'nights', slot: 'weapon', name: '백 일의 밤',  fx: { nightEdge: 3 },    trophies: ['ring', 'eye', 'crest'],   how: '끝없는 밤을 이어서 넘긴다',      need: 6,  count: () => save.nightBest,     open: () => nightOpen() },
  { id: 'bell',   slot: 'weapon', name: '침묵의 종',   fx: { hush: 2 },         trophies: ['tusk', 'ring', 'crest'],  how: '리나의 현상 수배를 마친다',      need: 10, count: () => save.bounties,      open: () => nightOpen() },
  { id: 'heart',  slot: 'armor',  name: '용의 심장',   fx: { flare: .8 },       trophies: ['tusk', 'crest', 'drake'], how: '드래곤을 쓰러뜨린다',            need: 3,  count: () => save.deeds.dragon,  open: () => unlocked(5) },
  { id: 'road',   slot: 'armor',  name: '돌아온 길',   fx: { rescue: .4 },      trophies: ['belt', 'eye', 'drake'],   how: '숨은 방의 보물 상자를 연다',     need: 10, count: () => save.deeds.chest,   open: () => true },
  { id: 'first',  slot: 'charm',  name: '첫 등불',     fx: { lampShield: .25 }, trophies: ['belt', 'tusk', 'ring'],   how: '지역을 모두 되찾는다',           need: 6,  count: () => save.cleared.slice(0, HOME).filter(Boolean).length, open: () => true },
  { id: 'dawn',   slot: 'charm',  name: '새벽',        fx: { ultShare: .2 },    trophies: ['belt', 'eye', 'drake'],   how: '끝없는 밤을 이어서 넘긴다',      need: 12, count: () => save.nightBest,     open: () => nightOpen() },
];
const relicOf = it => it?.relic && RELICS.find(r => r.id === it.relic);
const relicOwned = r => save.items.some(i => i.relic === r.id);
const relicKnown = r => !!save.recipes[r.id];

// ── 제작법 찾기 ── 마을에 들어설 때 확인한다. new(방금 찾음) → told(알렸음) → seen(대장간에서 봤음)
function findRecipes() {
  for (const r of RELICS) if (!relicKnown(r) && r.count() >= r.need) save.recipes[r.id] = 'new';
}
function tellRecipe() { // 다른 알림이 끝난 뒤에 하나씩 알린다
  const r = RELICS.find(r => save.recipes[r.id] === 'new');
  if (!r) return;
  save.recipes[r.id] = 'told'; persist();
  V.toast = { text: `유일 제작법을 찾았다: 「${r.name}」 — ${here().spots.find(s => s.id === 'smith').label}`, t: 4.5 }; sfx('bless');
}
const freshRecipe = () => RELICS.some(r => relicKnown(r) && save.recipes[r.id] !== 'seen');
const sawRecipe = r => { if (relicKnown(r) && save.recipes[r.id] !== 'seen') { save.recipes[r.id] = 'seen'; persist(); } };

// ── 전투에서 쓰는 부분 ──
const FLARE_COOL = 30, LAMP_SHIELD_TIME = 60, HUSH_RANGE = 240, RESCUE_WAIT = 2;
function relicDodge(h) { // 백 일의 밤: 굴러서 피한 순간
  if (!has(h, 'nightEdge') || h.edge) return;
  h.edge = true;
  say(h.x, h.y - 128, '밤이 스민다', '#b9a8ff', 19); effect(13, h.x, h.y - 35, 130, .4);
}
function relicUlt(h) { // 필살기를 쓴 순간
  if (has(h, 'hush')) { // 침묵의 종. 수호자와 드래곤은 다른 기절처럼 짧게 멈춘다
    S.waves.push({ x: h.x, y: h.y, t: 0 }); sfx('ice');
    for (const f of within(h.x, h.y, HUSH_RANGE)) { stun(f, has(h, 'hush') * (big(f) ? .25 : 1) * (1 + has(h, 'stunLong'))); say(f.x, f.y - 80, '침묵', '#cfe0ff', 15); }
  }
  if (has(h, 'ultShare')) for (const p of living()) if (p !== h) { p.ult = Math.min(100, p.ult + 100 * has(h, 'ultShare')); say(p.x, p.y - 100, '새벽빛', '#ffe9a8', 16); }
}
function relicHurt(h) { // 용의 심장: 맞아서 체력이 절반 아래가 된 순간
  if (!has(h, 'flare') || h.hp <= 0 || h.hp >= h.max * .5 || h.flareAt > S.time) return;
  h.flareAt = S.time + FLARE_COOL;
  for (const [n, r] of [[1, 0], [6, 48], [11, 96]]) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; S.flames.push({ x: h.x + Math.cos(a) * r, y: h.y + Math.sin(a) * r * .7, t: 4, tick: 0, h, v: has(h, 'flare') }); }
  effect(19, h.x, h.y - 40, 300, .7); say(h.x, h.y - 125, '용의 심장이 뛴다', '#ff8a5a', 20); sfx('boom');
}
function relicTick(h, dt) { // 돌아온 길: 쓰러진 동료를 잠시 뒤 일으킨다
  if (!has(h, 'rescue') || S.over) return;
  const down = S.party.find(p => p.hp <= 0), rooms = h.rescued ??= new Set();
  if (!down || rooms.has(S.room)) { h.rescueT = 0; return; }
  if ((h.rescueT = (h.rescueT || 0) + dt) < RESCUE_WAIT) return;
  h.rescueT = 0; rooms.add(S.room);
  Object.assign(down, nearestWalk(mapNo(), h.x - 34, h.y + 10), { hp: Math.round(down.max * has(h, 'rescue')), dash: 1, stuck: 0 });
  effect(19, down.x, down.y - 50, 320, .9); say(down.x, down.y - 110, '돌아왔다!', '#ffe45a', 22); sfx('lamp');
}
function relicLamp() { // 첫 등불: 등불이 켜진 순간
  const v = Math.max(0, ...living().map(h => has(h, 'lampShield')));
  if (v) for (const h of living()) { addShield(h, h.max * v); h.shieldTime = LAMP_SHIELD_TIME; say(h.x, h.y - 105, '첫 등불', '#ffe9a8', 16); }
}
