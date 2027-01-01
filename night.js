'use strict';
// 끝없는 밤: 드래곤을 잡은 뒤 열리는 연속 원정. 밤 하나가 지역 하나이고, 사이마다 모닥불에서 쉰다.
// 이어 할 내용은 save.night 에 둔다: { n 밤 번호, order 이번 바퀴의 지역 순서, party, boon, mods, pet, force, rerolls, ult, time, xp, loot, ready, list }
// ready: 모닥불을 떠나 그 밤에 들어섰다. 이때 게임을 끄면 그 밤의 처음부터 한다

const NIGHT_TIER = 5;                                 // 난이도 조절: 어느 지역이든 용의 둥지 단계로 친다
const nightLevel = n => 16 + 2 * n;                   // 난이도 조절: 밤마다 오르는 레벨
const NIGHT_GUARD = { hp: 1650, dmg: 24 };            // 수호자는 모두 기사단장만큼 세고, 공격 순서만 다르다
const NATIVE = [[2, 2], [1.8, 1.7], [1.3, 1.1], [1.4, 1.3], [1, 1], [1, 1]]; // 앞 지역 토박이의 [체력, 피해] 보정
const REROLL = 200;                                   // 축복 다시 뽑기. 쓸 때마다 두 배

const COUNT = ['첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const nightName = n => `${COUNT[n - 1] ? `${COUNT[n - 1]} 번째` : `${n}번째`} 밤`;
const nightOpen = () => !!save?.cleared[REGIONS.length - 1];
const nightRegion = d => d.order[(d.n - 1) % REGIONS.length];
// 한 바퀴: 앞의 다섯 지역은 섞고, 마지막은 늘 용의 둥지
const nightOrder = () => [...REGIONS.keys()].slice(0, -1).map(i => [Math.random(), i]).sort((a, b) => a[0] - b[0]).map(p => p[1]).concat(REGIONS.length - 1);

// ── 시작과 끝 ──
function departNight() {
  const go = () => { V = null; playNight(); };
  if (save.night) return go();
  save.night = { n: 1, order: nightOrder(), party: [...save.party], boon: [], mods: {}, pet: null, force: 0, rerolls: 0, ult: [], time: 0, xp: 0, loot: 0, ready: true, list: null };
  persist();
  if (save.flags.night) return go();
  enterTown(GATE_FRONT);
  talk([['chief', '아침은 왔네만, 밤이 다 간 것은 아닐세. 땅 밑에 고인 것이 있어.'], ['chief', '쓰러진 수호자들의 그림자가 아직 그 안을 서성인다네.'], ['bard', '깊이 들어간 만큼 노래해 주지. 돌아와야 노래가 되네만.']],
    () => { save.flags.night = true; persist(); go(); });
}
function playNight() { // 저장된 밤을 펼친다. 아직 떠나지 않았으면 모닥불부터
  const d = save.night;
  save.party = [...d.party];
  startGame(nightRegion(d), d);
  wear(d.mods);
  S.party.forEach((h, i) => { h.ult = d.ult[i] || 0; });
  Object.assign(S, { time: d.time, counted: d.time, xp: d.xp, loot: Array(d.loot).fill(null) });
  if (!d.ready) S.camp = { stage: d.list ? 'boon' : 'rest', t: 0 };
  if (S.camp?.stage === 'boon') showNightBoons();
}
// 밤을 넘겼다. 잠깐 숨을 돌린 뒤(dawnIn) 모닥불로 간다
function nightCleared() {
  S.dawnIn = 2.2;
  for (const k of ['foes', 'hazards', 'pools', 'queue', 'shots', 'strikes', 'flames']) S[k] = [];
  S.banner = { text: `${nightName(S.night.n)}을 넘겼다`, t: 2.6 }; sfx('win');
}
function pitchFire() {
  const o = S, d = save.night;
  save.stats.time += o.time - (o.counted || 0);
  Object.assign(d, { n: d.n + 1, boon: [...o.boon], mods: { ...o.tale.mods }, pet: o.tale.pet ? { row: o.tale.pet.row, name: o.tale.pet.name } : null,
    force: o.force, ult: o.party.map(h => h.ult), time: o.time, xp: o.xp, loot: o.loot.length, ready: false, list: null });
  if ((d.n - 1) % REGIONS.length === 0) d.order = nightOrder();
  const got = nightTools(d.n - 1);
  persist();
  keys.clear();
  playNight();
  S.camp.got = got;
}
function endNight() { // 스스로 돌아간다
  const passed = save.night.n - 1;
  save.night = null; persist();
  enterTown(GATE_FRONT);
  toast(passed ? `밤 ${passed}개를 넘기고 돌아왔다` : '밤을 넘기지 못하고 돌아왔다');
}

// ── 전투에 끼치는 일 ──
function nightFoe(f) { // 레벨만 올리면 앞 지역이 쉬는 밤이 되므로 토박이를 보정한다
  if (!S.night || big(f) || !S.region.foes.includes(f.type)) return f;
  const [hp, dmg] = NATIVE[S.regionId];
  f.hp = f.max *= hp;
  if (!f.def.night) f.def = { ...f.def, dmg: f.def.dmg * dmg, night: true }; // 갈라진 슬라임은 이미 보정된 몸을 물려받는다
  return f;
}
const nightGuard = g => S.night ? { ...g, ...NIGHT_GUARD, name: `${g.name}의 그림자` } : g;
// 첫 밤에는 등불마다, 그다음부터는 모닥불에서만 축복을 얻는다. 갈림길에 걸린 축복(more)은 언제나 준다
function lampBoon() {
  if (!S.night || S.night.n === 1) return true;
  const more = S.more; S.more = false;
  return more;
}
function addForce() { S.force++; say(leader().x, leader().y - 150, '더 받을 축복이 없다 · 힘 +5%', '#ffe08a', 20); }

// ── 모닥불 ──
function showNightBoons() {
  const d = save.night;
  if (!d.list) { d.list = boonOffer().map(b => b.id); persist(); }
  if (!d.list.length) { S.force++; return leaveFire(); }
  S.choice = { kind: 'camp', list: d.list.map(boonOf), t: 0 };
}
function leaveFire() { // 모닥불을 떠나 다음 밤으로
  const d = save.night;
  Object.assign(d, { boon: [...S.boon], force: S.force, ready: true, list: null });
  persist();
  S.camp = null; S.choice = null; S.card = 0; S.roomTime = 0;
  keys.clear(); sfx('portal');
}
function campPick(n) {
  const c = S.camp;
  if (c.t < .5) return;
  if (c.stage === 'rest') {
    if (n === 0) { sfx('ui'); c.stage = 'boon'; c.t = 0; showNightBoons(); }
    if (n === 1) { sfx('ui'); endNight(); }
    return;
  }
  const b = S.choice?.list[n];
  if (!b || S.choice.t < .6) return;
  sfx('bless');
  takeBoon(b);
  const echo = S.resonance; S.resonance = null;
  leaveFire();
  if (echo) S.banner = { text: `공명 — ${echo}`, t: 7 }; // 지역 제목이 지나간 뒤에도 잠시 남는다
}
const rerollCost = () => REROLL * 2 ** save.night.rerolls;
const canReroll = () => save.gold >= rerollCost() && BOONS.filter(b => !blessed(b.id)).length > 3;
function rerollBoons() {
  if (S.camp.stage !== 'boon' || S.choice.t < .6 || !canReroll()) return;
  const d = save.night, was = [...d.list].sort().join();
  save.gold -= rerollCost(); d.rerolls++;
  for (let i = 0; i < 20; i++) { d.list = boonOffer().map(b => b.id); if ([...d.list].sort().join() !== was) break; }
  persist(); sfx('chest');
  S.choice = { kind: 'camp', list: d.list.map(boonOf), t: 0 };
}
function updateCamp(dt) {
  S.time += dt; S.camp.t += dt;
  if (S.choice) S.choice.t += dt;
  if (pressed.has('Escape')) return openPause();
  if (pressed.has('KeyR')) return rerollBoons();
  const n = ['Digit1', 'Digit2', 'Digit3'].findIndex(k => pressed.has(k));
  if (n >= 0) campPick(n);
}
// 누를 수 있는 자리: 그리기와 클릭이 함께 쓴다
const CAMP_W = 250, CAMP_H = 92;
const campBox = n => stacked() ? { x: VW / 2 - CAMP_W / 2, y: VH * .3 + n * (CAMP_H + 18) } : { x: VW / 2 - CAMP_W - 12 + n * (CAMP_W + 24), y: VH * .3 };
const rerollBox = () => ({ x: VW / 2 - 130, y: cardEnd() + 44, w: 260, h: 40 });
function campClick(x, y) {
  const inside = (b, w, h) => x >= b.x && x <= b.x + w && y >= b.y && y <= b.y + h;
  if (S.camp.stage === 'rest') { const n = [0, 1].find(i => inside(campBox(i), CAMP_W, CAMP_H)); if (n !== undefined && S.camp.t >= .5 && tapTwice(S.camp, n)) campPick(n); return; }
  const r = rerollBox();
  if (inside(r, r.w, r.h)) return rerollBoons();
  const n = cardAt(x, y);
  if (n !== undefined && S.choice?.list[n] && S.choice.t >= .6 && tapTwice(S.choice, n)) campPick(n);
}
function drawCamp() {
  const t = S.time, c = S.camp, d = save.night, k = Math.min(1.5, VW / 700), fx = VW / 2, fy = VH * .8;
  ctx.setTransform(R, 0, 0, R, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, VH);
  panorama(mapNo(), [528, 400, 1.25]);
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#2c3566'; ctx.fillRect(0, 0, VW, VH);
  ctx.globalCompositeOperation = 'lighter'; glow(fx, fy - 30, 330 * k * flicker(t, 1), FIRE, .7, .7); ctx.globalCompositeOperation = 'source-over';
  const seats = [[-120, 6, 3], [120, 6, 2], [-52, -46, 0]], units = [{ y: fy, draw: () => drawFire(fx, fy, 2 * k) }]; // 불가에 둘러앉는다
  S.party.forEach((h, i) => { const [x, y, dir] = seats[i % seats.length]; units.push({ y: fy + y * k, draw: () => drawUnit('heroes', h.def.row, fx + x * k, fy + y * k, 1.5 * k, { dir, time: t, seed: h.id, gleam: gleamOf(h.id) }) }); });
  if (S.tale.pet) units.push({ y: fy - 30 * k, draw: () => drawUnit('monsters', S.tale.pet.row, fx + 62 * k, fy - 40 * k, 1.1 * k, { dir: 0, time: t }) });
  units.sort((a, b) => a.y - b.y).forEach(u => u.draw());
  embers(t, 30, '#ffb050', 1.3);
  drawVignette();
  hud(() => {
  if (c.stage === 'rest') {
    goldText('모닥불', VW / 2, VH * .3 - 72, 40);
    text(`${nightName(d.n - 1)}을 넘겼다${c.got ? ` · ${c.got} 획득` : ''}`, VW / 2, VH * .3 - 38, 15, PARCH, 'center', TITLE);
    const m = Math.floor(S.time / 60);
    [['더 깊이 들어간다', `${nightName(d.n)} · ${REGIONS[nightRegion(d)].name} · Lv.${S.region.level}`], ['마을로 돌아간다', `지금까지 ${m}분 · 축복 ${S.boon.length}개`]].forEach(([a, b], n) => {
      const q = campBox(n);
      slab(q.x, q.y, CAMP_W, CAMP_H, { hot: !n, gems: true });
      fit(a, q.x + CAMP_W / 2, q.y + 31, 19, '#ffe9a8', 'center', CAMP_W - 24, TITLE);
      fit(b, q.x + CAMP_W / 2, q.y + 52, 12.5, PARCH, 'center', CAMP_W - 24);
      keycap(q.x + CAMP_W / 2, q.y + 73, String(n + 1));
      if (c.lift === n) liftMark(q.x, q.y, CAMP_W, CAMP_H);
    });
  } else if (S.choice) {
    drawChoice();
    const r = rerollBox(), ok = canReroll();
    ctx.globalAlpha = ok ? 1 : .5;
    slab(r.x, r.y, r.w, r.h, {});
    keycap(r.x + 24, r.y + 20, 'R');
    fit(`다시 뽑기 ${rerollCost()} 골드 (보유 ${save.gold.toLocaleString()})`, r.x + 44, r.y + 25, 13, PARCH, 'left', r.w - 56);
    ctx.globalAlpha = 1;
  }
  }, pickFit());
  curtain(c.stage === 'rest' ? c.t : 1);
  drawFrame();
}
