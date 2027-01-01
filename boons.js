'use strict';
// 등불의 축복: 수치가 아니라 손놀림을 바꾼다. 한 원정에서 두세 개만 고르고, 짝이 되는 둘이 모이면 공명한다.
// 새 축복은 BOONS 에 한 줄 더하고, 아래의 이음매(onDodge, boonHit …)에서 blessed('이름') 으로 쓴다.
// pair: 공명하는 짝, echo: 공명했을 때 덧붙는 효과, fx: effects 시트의 칸, party: 둘 이상일 때만 나온다
const BOONS = [
  { id: 'decoy',  name: '두고 온 그림자', fx: 13, pair: 'boom',   desc: ['구른 자리에 그림자가 남아', '적을 홀리다 터진다'], echo: '그림자가 두 배로 크게 터진다' },
  { id: 'boom',   name: '도화선',         fx: 9,  pair: 'decoy',  desc: ['쓰러진 적이 터지며', '곁의 적을 휩쓴다'], echo: '그림자가 두 배로 크게 터진다' },
  { id: 'dodge',  name: '종이 한 장',     fx: 17, pair: 'swap', desc: ['맞기 직전에 구르면 적이 느려지고', '탄은 되돌아간다'], echo: '아슬하게 피하면 교대의 일격이 바로 준비된다' },
  { id: 'swap',   name: '등 맞댄 사이',   fx: 4,  pair: 'dodge',  party: true, desc: ['영웅을 바꾸면 서로 자리를 맞바꾸며', '땅을 내려친다 (4초마다)'], echo: '아슬하게 피하면 교대의 일격이 바로 준비된다' },
  { id: 'blood',  name: '피로 쓴 주문',   fx: 16, pair: 'half',   desc: ['기술이 식지 않았어도', '체력 12%를 내고 쓴다'], echo: '피를 낼 때마다 필살기 게이지 +12' },
  { id: 'half',   name: '성급한 불꽃',    fx: 19, pair: 'blood',  desc: ['필살기를 게이지 절반에 쓴다', '위력은 65%'], echo: '피를 낼 때마다 필살기 게이지 +12' },
  { id: 'heavy',  name: '거인의 팔',      fx: 14, pair: 'pull',   desc: ['평타가 느려지는 대신', '모두 세 번째 공격이 된다'], echo: '끌려온 적이 비틀거린다' },
  { id: 'pull',   name: '소용돌이',       fx: 3,  pair: 'heavy',  desc: ['세 번째 공격과 기술이', '주변의 적을 한데 끌어모은다'], echo: '끌려온 적이 비틀거린다' },
  { id: 'orbit',  name: '떠도는 등불',    fx: 6,  pair: 'still',  desc: ['등불 셋이 곁을 돌며', '닿는 적을 태운다'], echo: '떠도는 등불이 적을 얼린다' },
  { id: 'still',  name: '고요한 숨',      fx: 10, pair: 'orbit',  desc: ['잠시 멈춰 숨을 고르면', '다음 한 방이 세지고 얼린다'], echo: '떠도는 등불이 적을 얼린다' },
  { id: 'pierce', name: '바람 가르기',    fx: 1,  pair: 'hunt',   desc: ['구르며 적을 꿰뚫고 벤다', '쓰러뜨리면 바로 또 구른다'], echo: '표적을 꿰뚫으면 피해 세 배' },
  { id: 'hunt',   name: '사냥꾼의 표적',  fx: 15, pair: 'pierce', desc: ['표적을 쓰러뜨릴 때마다', '모든 기술이 다시 준비된다'], echo: '표적을 꿰뚫으면 피해 세 배' },
];
const withAnd = w => w + ((w.charCodeAt(w.length - 1) - 0xAC00) % 28 ? '과' : '와'); // 받침에 맞는 조사
const boonOf = id => BOONS.find(b => b.id === id);
const blessed = id => S.boon.includes(id);
const resonant = id => blessed(id) && blessed(boonOf(id).pair);

// 셋을 고른다. 가진 것은 빼고, 공명할 짝이 있으면 하나는 꼭 보여 준다
function boonOffer() {
  const free = BOONS.filter(b => !blessed(b.id) && !(b.party && S.party.length < 2)).sort(() => Math.random() - .5);
  const mate = free.find(b => blessed(b.pair)), list = mate ? [mate, ...free.filter(b => b !== mate)] : free;
  return list.slice(0, 3).sort(() => Math.random() - .5);
}
function takeBoon(b) {
  S.boon.push(b.id);
  if (resonant(b.id)) { S.resonance = b.echo; S.beams.push({ x: leader().x, y: leader().y, t: 0 }); sfx('chest'); }
}

// ── 이음매 ──
const ULT_COST = () => blessed('half') ? 50 : 100;
function payBlood(h, n) { // 식지 않은 기술을 체력으로 쓴다
  const cost = h.max * .12;
  if (!blessed('blood') || n === 2 || h !== leader() || !(h.ranks[n] > 0) || h.hp <= cost + 1 || h.bled > S.time) return false;
  h.bled = S.time + .35; h.hp -= cost; h.hurt = .12;
  say(h.x, h.y - 125, `피 ${Math.round(cost)}`, '#ff6a7a', 15);
  if (resonant('blood')) h.ult = Math.min(100, h.ult + 12);
  return true;
}
function onDodge(h, shot) { // 구르지 않았으면 맞았을 순간
  relicDodge(h);
  if (!blessed('dodge') || h !== leader()) return;
  if (shot) { Object.assign(shot, { mine: true, owner: h, vx: -shot.vx * 1.6, vy: -shot.vy * 1.6, life: 1.2, dmg: h.atk * 2 * power(), home: null, web: 0, color: '#8ff0ff', hit: new Set(), extra: true }); sfx('swap'); }
  if (S.witchCool > S.time) return;
  S.witchCool = S.time + 2.5; S.witch = 1.3; h.ult = Math.min(100, h.ult + 6);
  if (resonant('dodge')) S.swapCool = 0;
  say(h.x, h.y - 110, '종이 한 장!', '#8ff0ff', 21); sfx('ice');
}
function boonRoll(h) {
  if (h !== leader()) return;
  if (blessed('decoy') && !(S.decoyCool > S.time)) {
    S.decoyCool = S.time + 3.5;
    S.decoy = { decoy: true, x: h.x, y: h.y, hp: 1, max: 1, dash: 0, dir: h.dir, def: h.def, id: h.id, t: 2.4, owner: h };
  }
  h.pierced = blessed('pierce') ? new Set() : null;
}
function boonSwap(from, to) {
  if (!blessed('swap') || from === to || from.hp <= 0 || S.swapCool > S.time || S.over || dist(from, to) > 420) return;
  S.swapCool = S.time + 4;
  [from.x, to.x] = [to.x, from.x]; [from.y, to.y] = [to.y, from.y];
  to.dash = Math.max(to.dash, .18);
  effect(4, to.x, to.y - 20, 330, .5); S.shake = .3; sfx('heavy');
  S.bolts.push({ x0: from.x, y0: from.y - 40, x1: to.x, y1: to.y - 40, t: .22 });
  for (const f of within(to.x, to.y, 135)) hurtFoe(f, to.atk * 2.6 * power(), to, false, true);
}
// 영웅이 때린 순간. 바뀐 피해를 돌려준다
function boonHit(h, f, dmg, heavy) {
  if (h.calm >= .7) { h.calm = 0; dmg *= 2.2; stun(f, big(f) ? .4 : 1.6); effect(10, f.x, f.y - 35, 150, .5); sfx('ice'); }
  if (heavy && blessed('pull') && !(h.pullCool > S.time)) {
    h.pullCool = S.time + .4;
    let n = 0;
    for (const o of within(f.x, f.y, 180)) {
      if (o === f || big(o) || o.still || o.asleep || o.veil > 0 || o.thief) continue;
      const k = .72, p = { x: o.x + (f.x - o.x) * k, y: o.y + (f.y - o.y) * k };
      if (o.def.ai !== 'fly' && !walkable(mapNo(), p.x, p.y)) continue;
      o.drag = { x0: o.x, y0: o.y, ...p, t: 0 }; o.vx = 0; o.windup = 0; n++;
      if (resonant('pull')) stun(o, .8);
    }
    if (n) effect(3, f.x, f.y - 20, 300, .35);
  }
  return dmg;
}
function boonKill(f) {
  if (f !== S.prey) return;
  S.prey = null; S.preyWait = S.time + .8; freshen(f);
}
function freshen(f) {
  for (const h of living()) { h.cools = h.cools.map(() => 0); h.ult = Math.min(100, h.ult + 8); }
  say(f.x, f.y - 120, '기술 준비!', '#ffd56a', 20); sfx('level');
}
// 적이 노릴 상대. 그림자가 가까우면 그림자를 쫓는다
const lured = f => S.decoy?.hp > 0 && dist(f, S.decoy) < 300 ? S.decoy : null;
const FOE_TIME = () => S.witch > 0 ? .3 : 1;

const orbitSpots = h => [0, 1, 2].map(i => { const a = S.time * 2.6 + i * 2.094; return { x: h.x + Math.cos(a) * 92, y: h.y + Math.sin(a) * 92 / 1.6 }; });
function updateBoons(dt) {
  const me = leader();
  S.witch = Math.max(0, (S.witch || 0) - dt);
  for (const f of S.foes) if (f.drag) {
    const d = f.drag; d.t += dt; const k = Math.min(1, d.t / .16);
    f.x = d.x0 + (d.x - d.x0) * k; f.y = d.y0 + (d.y - d.y0) * k; if (k >= 1) f.drag = null;
  }
  if (S.decoy && (S.decoy.t -= dt) <= 0) {
    const d = S.decoy, k = resonant('decoy') ? 2 : 1; S.decoy = null; d.hp = 0;
    effect(13, d.x, d.y - 30, 250 * (k > 1 ? 1.5 : 1), .5); sfx('boom'); S.shake = .2;
    for (const f of within(d.x, d.y, k > 1 ? 165 : 110)) hurtFoe(f, d.owner.atk * 2.4 * k * power(), undefined, false, true);
  }
  if (blessed('orbit') && me.hp > 0) for (const p of orbitSpots(me)) for (const f of within(p.x, p.y, 12)) {
    if (f.lit2 > S.time || f.asleep || f.veil > 0) continue;
    f.lit2 = S.time + .55; hurtFoe(f, me.atk * .75 * power());
    if (resonant('orbit') && f.hp > 0 && !(f.iced > S.time)) { f.iced = S.time + 3.5; stun(f, big(f) ? .3 : 1); effect(10, f.x, f.y - 35, 110, .4); }
  }
  if (blessed('still')) for (const h of S.party) { const was = h.calm || 0; h.calm = h.hp > 0 && !h.moving && h.dash <= 0 && (was >= .7 || h.swing <= 0) ? was + dt : was >= .7 && h.dash <= 0 ? was : 0; if (was < .7 && h.calm >= .7 && h === me) sfx('swap'); }
  if (me.pierced && me.dash > 0) for (const f of within(me.x, me.y, 22)) {
    if (me.pierced.has(f) || f.veil > 0) continue;
    me.pierced.add(f);
    const k = resonant('pierce') && f === S.prey ? 3 : 1;
    hurtFoe(f, me.atk * 1.7 * k * power(), me, false, true); effect(1, f.x, f.y - 35, 130, .25, me.dir === 2);
    if (f.hp <= 0) { me.dashCool = .12; say(me.x, me.y - 105, '한 번 더!', '#bfe4ff', 16); }
  }
  if (blessed('hunt')) {
    if (!(S.prey?.hp > 0)) { if (!(S.preyWait > S.time)) { S.prey = nearestFoe(me, 420); if (S.prey) S.prey.mark = S.prey.hp; } }
    else if (big(S.prey) && S.prey.mark - S.prey.hp > S.prey.max * .12) { S.prey.mark = S.prey.hp; freshen(S.prey); } // 보스는 체력을 깎을 때마다
    else if (!big(S.prey) && dist(me, S.prey) > 620) S.prey = null;
  }
}

// ── 그리기 ──
function drawBoons(units) {
  const me = leader(), t = S.time, d = S.decoy;
  if (d) units.push({ y: d.y, draw: () => drawUnit('heroes', d.def.row, d.x, d.y, 1.05, { dir: d.dir, time: t, alpha: .5 + .15 * Math.sin(t * 18), flash: .75, flashColor: d.t < .5 ? '#ff7a4a' : '#8a5aff' }) });
  if (blessed('orbit') && me.hp > 0) for (const p of orbitSpots(me)) units.push({ y: p.y, draw: () => { ctx.globalCompositeOperation = 'lighter'; const c = resonant('orbit') ? '#6ad0ff' : '#ffb04a'; glow(p.x, p.y - 30, 30, c, .8); glow(p.x, p.y - 30, 9, '#fff', 1); ctx.globalCompositeOperation = 'source-over'; } });
  if (me.calm >= .7) { ctx.globalCompositeOperation = 'lighter'; glow(me.x, me.y - 30, 58, '#6ad0ff', .5 + .15 * Math.sin(t * 7)); ctx.globalCompositeOperation = 'source-over'; }
}
function drawPrey() {
  const f = S.prey; if (!(f?.hp > 0) || S.scene || f.veil > 0) return;
  const r = 26 * f.def.scale + 4 * Math.sin(S.time * 6), y = f.y - 34 * f.def.scale;
  ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) { const a = S.time * 1.5 + i * Math.PI / 2; ctx.beginPath(); ctx.arc(f.x, y, r, a, a + .8); ctx.stroke(); }
}
const boonTop = () => touchOn ? toolsLow() : narrow() ? 26 + S.party.length * 63 + 8 : 96;
function drawBoonList() { // 영웅 카드 아래: 지금 가진 축복
  const x0 = 30, tall = S.boon.length > 3, fold = touchOn && narrow(); let y = boonTop(), x = x0; // 넷부터는 세로로 쌓는다. 휴대폰 세로 화면에서는 줄을 바꿔 가며 가로로 놓는다
  S.boon.forEach(id => {
    const b = boonOf(id), on = resonant(id), w = 30 + b.name.length * 12.5;
    if (fold && x > x0 && x + w > VW - 30) { x = x0; y += 27; }
    slab(x, y, w, 24, { hot: on }); gem(ctx, x + 12, y + 12, 4, on ? '#8ff0ff' : '#ffb04a');
    fit(b.name, x + 22, y + 17, 12, on ? '#c8f4ff' : PARCH, 'left', w - 27); if (tall && !fold) y += 27; else x += w + 5;
  });
  return S.boon.length ? y + 24 : y;
}
