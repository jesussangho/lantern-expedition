'use strict';
// 직업마다 하나뿐인 유일 무기와 그 효과. 그 직업만 낄 수 있고, 그 직업의 기술 하나를 바꾼다.
// 새 직업은 SIGNATURES 에 한 줄(HEROES 와 같은 순서), 그림은 icons-classrelic 시트의 같은 칸에 더한다.
// 움직임은 아래의 함수들에 있다. 기술의 번호 n 은 0 고유 기술, 1 두 번째 기술, 2 필살기

const SIGNATURE_NEED = 5; // 그 직업과 함께 쓰러뜨려야 하는 수호자의 수
// [이름, 효과, 값, 수호자 전리품, 설명]
const SIGNATURES = [
  ['새벽을 연 검', 'dawnPath', .5, ['belt', 'tusk', 'drake'], v => `천지 가르기가 지나간 자리에 4초 동안 불길이 남는다 (0.4초마다 공격력의 ${pc(v)})`],
  ['꺼지지 않는 해', 'overHeal', 1, ['belt', 'ring', 'eye'], () => '신성 폭발의 넘친 회복량이 보호막이 된다'],
  ['마지막 한 닢', 'lastCoin', 1, ['belt', 'ring', 'crest'], () => '연속 베기로 적을 쓰러뜨리면 바로 다시 쓸 수 있다'],
  ['별을 삼킨 지팡이', 'starfall', 2, ['ring', 'eye', 'drake'], v => `번개 낙뢰가 가까운 적 ${v}마리에게 더 떨어진다`],
  ['고요한 손', 'stillPalm', 2, ['belt', 'tusk', 'eye'], v => `비연각을 쓴 뒤 3초 안의 권법 정권이 ${v}배로 들어간다`],
  ['왕의 맹세', 'kingOath', .08, ['tusk', 'crest', 'drake'], v => `방패 가격이 맞으면 원정대 모두가 최대 체력 ${pc(v)}의 보호막을 얻는다`],
  ['이름 없는 밤', 'nameless', 1, ['ring', 'eye', 'crest'], () => '기습 암습으로 적을 쓰러뜨리면 다음 적에게 한 번 더 나간다'],
  ['심판의 무게', 'judgement', .2, ['tusk', 'ring', 'crest'], v => `둔기 파괴에 맞은 적은 5초 동안 피해를 ${pc(v)} 더 받는다`],
  ['바람의 끝', 'threeWinds', .6, ['belt', 'eye', 'drake'], v => `화살 관통이 세 갈래로 나간다 (양옆은 위력 ${pc(v)})`],
  ['쌍둥이 폭풍', 'twinStorm', .6, ['tusk', 'eye', 'drake'], v => `대지 강타가 1초 뒤 ${pc(v)} 위력으로 한 번 더 울린다`],
  ['속삭이는 왕', 'whisper', 1.5, ['ring', 'crest', 'drake'], v => `어둠의 파멸에 맞은 적이 5초 안에 쓰러지면 터진다 (공격력의 ${pc(v)})`],
  ['끝나지 않는 노래', 'endless', .25, ['belt', 'ring', 'drake'], v => `마력 폭쇄를 쓰면 6초 동안 원정대 모두의 기본 공격이 ${pc(v)} 빨라진다`],
  ['하늘을 꿴 창', 'skyThread', 1, ['belt', 'crest', 'drake'], () => '도약 찌르기가 맞으면 치명적 찌르기를 바로 다시 쓸 수 있다'],
  ['빛의 서약', 'lightVow', .3, ['belt', 'tusk', 'crest'], v => `궁극의 폭발을 쓰면 4초 동안 원정대 모두가 받는 피해가 ${pc(v)} 줄어든다`],
  ['열린 문', 'openGate', .5, ['tusk', 'ring', 'eye'], v => `불의 정령이 8초 동안 곁에 남아 1초마다 적을 쏜다 (공격력의 ${pc(v)})`],
  ['산을 부순 주먹', 'mountain', .4, ['belt', 'tusk', 'ring'], v => `회전 베기에 맞은 적 하나마다 다음 기본 공격이 ${pc(v)} 강해진다 (최대 ${pc(v * 5)})`],
  ['피의 월식', 'eclipse', 2, ['ring', 'eye', 'tusk'], v => `흡혈 격타가 최대 체력 10%를 바치고 ${v}배로 들어간다 (체력이 모자라면 그대로)`],
  ['현자의 불', 'sageFire', .6, ['belt', 'eye', 'crest'], v => `독성 파열이 5초 동안 독 웅덩이를 남긴다 (0.5초마다 공격력의 ${pc(v)})`],
  ['태초의 문자', 'firstRune', 1.2, ['tusk', 'eye', 'crest'], v => `빙결 파쇄로 언 적이 풀릴 때 얼음이 깨지며 주변을 친다 (공격력의 ${pc(v)})`],
  ['네 정령의 눈', 'fourEyes', 1, ['eye', 'crest', 'drake'], () => '화염 폭발이 쓸 때마다 불, 얼음, 번개, 바람으로 바뀐다'],
];
const SHARED_RELICS = RELICS.length; // 누구나 끼는 유일의 수. 뒤로는 직업의 유일이 이어진다
SIGNATURES.forEach(([name, key, v, trophies, text], who) => {
  EFFECTS[key] = text;
  RELICS.push({ id: key, who, slot: 'weapon', name, fx: { [key]: v }, trophies, how: `${HEROES[who].name}${closed(HEROES[who].name) ? '과' : '와'} 함께 수호자를 쓰러뜨린다`, need: SIGNATURE_NEED, count: () => save.deeds.chiefs[who] || 0, open: () => true });
});
const canWear = (id, it) => [undefined, +id].includes(relicOf(it)?.who); // 직업의 유일은 그 직업만 낀다
const relicsFor = who => RELICS.filter(r => r.who === undefined || r.who === +who).sort((a, b) => (b.who !== undefined) - (a.who !== undefined)); // 제작 화면에 보일 것. 직업의 유일이 먼저
const slotLabel = it => `${relicOf(it)?.who === undefined ? '' : `${HEROES[relicOf(it).who].name} 전용 `}${SLOTS[it.slot]}`;
function countChief() { for (const h of S.party) save.deeds.chiefs[h.id] = (save.deeds.chiefs[h.id] || 0) + 1; } // 수호자나 드래곤이 쓰러졌을 때

// ── 전투에서 쓰는 부분 ──
const SPIRITS = [['불', 9, '#ff9a4a'], ['얼음', 10, '#9fe4ff'], ['번개', 11, '#ffe45a'], ['바람', 3, '#b8ffd8']];
const afterHit = (t, run) => (S.later ??= []).push({ t, run });
const lasting = (mark, now = S.time) => mark && mark.until > now ? mark.v : 0; // 잠시 붙은 효과의 값
// 기술이 아닌 덤으로 들어가는 한 방. 덤이 다시 덤을 부르지 않게 한다
function extraHit(h, f, dmg, s) { h.extraHit = true; applySkill(f, dmg, s, h); h.extraHit = false; }

// 기술을 쓰기 시작할 때. 피해에 곱할 값을 돌려준다
function sigCast(h, n, echo) {
  h.castHit = false;
  if (echo) return 1;
  if (n === 1 && has(h, 'stillPalm')) h.still = { until: S.time + 3, v: has(h, 'stillPalm') };
  if (n === 1 && has(h, 'openGate')) { h.gate = { until: S.time + 8, v: has(h, 'openGate') }; h.gateCool = .6; }
  if (n) return 1;
  if (lasting(h.still)) { const v = h.still.v; h.still = null; say(h.x, h.y - 128, '고요한 손', '#a8ffd0', 19); return v; }
  if (has(h, 'eclipse') && h.hp > h.max * .1 + 1) { h.hp -= h.max * .1; say(h.x, h.y - 128, '피의 월식', '#ff6a6a', 19); return has(h, 'eclipse'); }
  if (has(h, 'twinStorm')) S.echoes.push({ t: 1, h, n: 0 });
  if (has(h, 'endless')) for (const p of living()) { p.tempo = { until: S.time + 6, v: has(h, 'endless') }; say(p.x, p.y - 118, '끝나지 않는 노래', '#ffe9a8', 15); }
  if (has(h, 'lightVow')) for (const p of living()) { p.vow = { until: S.time + 4, v: has(h, 'lightVow') }; say(p.x, p.y - 118, '빛의 서약', '#fff0b8', 15); }
  if (has(h, 'fourEyes')) { h.spirit = ((h.spirit ?? -1) + 1) % SPIRITS.length; say(h.x, h.y - 128, SPIRITS[h.spirit][0], SPIRITS[h.spirit][2], 20); }
  return 1;
}
const sigFx = (h, n, s) => !n && has(h, 'fourEyes') ? SPIRITS[h.spirit || 0][1] : s.fx;
// 기술이 떨어진 자리
function sigLand(h, n, s, x, y, dmg, t) {
  if (n) return;
  if (has(h, 'starfall') && t) {
    const near = S.foes.filter(f => f !== t && f.hp > 0 && !f.asleep && !(f.veil > 0) && dist(t, f) < 280).sort((a, b) => dist(t, a) - dist(t, b)).slice(0, has(h, 'starfall'));
    near.forEach((f, i) => afterHit(.16 * (i + 1), () => { if (f.hp <= 0) return; effect(s.fx, f.x, f.y - 40, s.radius * 1.9, .5); sfx('bolt'); extraHit(h, f, dmg, s); }));
  }
  if (has(h, 'sageFire')) (S.puddles ??= []).push({ x, y, r: s.radius * .8, t: 5, tick: .5, h, v: has(h, 'sageFire') });
}
function sigLine(h, n, s, ax, ay, dmg, echo) { // 일직선으로 나가는 기술
  if (n === 0 && has(h, 'threeWinds')) for (const turn of [-.24, .24]) {
    const a = Math.atan2(ay, ax) + turn;
    S.shots.push({ x: h.x, y: h.y, vx: Math.cos(a) * 700, vy: Math.sin(a) * 700, life: .65, dmg: dmg * has(h, 'threeWinds'), mine: true, pierce: true, fx: s.fx, flip: ax < 0, r: s.radius, size: 130, skill: s, ult: false, owner: h, hit: new Set() });
  }
  if (n === 2 && !echo && has(h, 'dawnPath')) for (let d = 40; d <= 460; d += 46) for (const w of [-46, 0, 46]) S.flames.push({ x: h.x + ax * d - ay * w, y: h.y + ay * d + ax * w * .7, t: 4 + d / 900, tick: d / 700, h, v: has(h, 'dawnPath') });
}
// 기술이 적에게 맞기 직전과 직후
function sigAim(f, s, h) { if (s === h.def.skills[0] && has(h, 'whisper')) f.whisper = { until: S.time + 5, v: has(h, 'whisper'), h }; }
function sigHit(f, s, h, dmg, before) {
  if (h.extraHit) return;
  const n = h.def.skills.indexOf(s), first = !h.castHit, killed = before > 0 && f.hp <= 0;
  h.castHit = true;
  if (n === 1 && first && has(h, 'skyThread')) { h.cools[0] = 0; say(h.x, h.y - 128, '한 번 더!', '#9fdcff', 19); }
  if (n) return;
  if (first && has(h, 'kingOath')) for (const p of living()) addShield(p, p.max * has(h, 'kingOath'));
  if (killed && has(h, 'lastCoin')) { h.cools[0] = 0; say(h.x, h.y - 128, '한 번 더!', '#ffd56a', 19); }
  if (killed && has(h, 'nameless') && !h.hunting) {
    h.hunting = true; // 한 번에 한 번만 이어진다
    afterHit(.18, () => { h.hunting = false; const o = h.hp > 0 && nearestFoe(h, 420); if (!o) return; effect(s.fx, o.x, o.y - 40, 170, .5); say(o.x, o.y - 105, '이름 없는 밤', '#c8b0ff', 18); extraHit(h, o, dmg, s); });
  }
  if (has(h, 'judgement') && f.hp > 0) { f.judged = { until: S.time + 5, v: has(h, 'judgement') }; say(f.x, f.y - 95 * f.def.scale, '심판', '#ffe9a8', 15); }
  if (has(h, 'mountain')) h.rocks = Math.min(5, (h.rocks || 0) + 1);
  if (has(h, 'firstRune') && f.stun > 0) f.rime = { h, v: has(h, 'firstRune') };
  if (has(h, 'fourEyes') && f.hp > 0) {
    const kind = h.spirit || 0;
    if (kind === 0) ignite(f, h, .5);
    if (kind === 1) stun(f, (big(f) ? .35 : 1.4) * (1 + has(h, 'stunLong')));
    if (kind === 2 && first) { let from = f; for (const o of within(f.x, f.y, 260).filter(o => o !== f && !o.asleep).slice(0, 3)) { S.bolts.push({ x0: from.x, y0: from.y - 40, x1: o.x, y1: o.y - 35, t: .22 }); from = o; hurtFoe(o, h.atk * 1.2 * power()); } }
    if (kind === 3 && !big(f)) f.vx = (Math.sign(f.x - h.x) || 1) * 900;
  }
}
function sigDeath(f) { // 무엇에 쓰러졌든
  if (!lasting(f.whisper)) return;
  const { h, v } = f.whisper;
  f.whisper = null;
  effect(13, f.x, f.y - 35, 250, .5); sfx('boom');
  for (const o of within(f.x, f.y, 120)) if (o !== f) hurtFoe(o, h.atk * v * power());
}
function sigTick(h, dt) {
  if (!lasting(h.gate) || (h.gateCool -= dt) > 0) return;
  const t = nearestFoe(h, 380);
  h.gateCool = t ? 1 : .2;
  if (!t) return;
  S.bolts.push({ x0: h.x + 30, y0: h.y - 84, x1: t.x, y1: t.y - 35, t: .22, color: '#ff8a3c' }); effect(9, t.x, t.y - 30, 110, .35); sfx('shot');
  hurtFoe(t, h.atk * h.gate.v * power());
}
function updateSignature(dt) {
  if (S.later?.length) { const due = S.later.filter(q => (q.t -= dt) <= 0); S.later = S.later.filter(q => q.t > 0); for (const q of due) q.run(); }
  for (const q of S.puddles || []) {
    q.t -= dt;
    if ((q.tick -= dt) > 0) continue;
    q.tick = .5;
    for (const f of within(q.x, q.y, q.r)) hurtFoe(f, q.h.atk * q.v * power());
  }
  S.puddles = S.puddles?.filter(q => q.t > 0);
  for (const f of S.foes) { // 얼음이 풀린 순간
    if (!f.rime || f.stun > 0 || f.hp <= 0) continue;
    const { h, v } = f.rime;
    f.rime = null; effect(10, f.x, f.y - 35, 220, .45); sfx('ice');
    for (const o of within(f.x, f.y, 110)) if (!(o.shard > S.time)) { o.shard = S.time + .3; hurtFoe(o, h.atk * v * power()); } // 여럿이 함께 깨져도 한 번만 맞는다
  }
}
function drawPuddles(t) {
  for (const q of S.puddles || []) { const a = Math.min(1, q.t * 2, (5 - q.t) * 5); ctx.globalAlpha = .42 * a; ellipse(q.x, q.y, q.r, q.r * .55, '#3f8f2c', '#a6f05a'); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 6; i++) { const k = (t * .8 + i / 6) % 1; glow(q.x + Math.cos(i * 2.4) * q.r * .7, q.y + Math.sin(i * 2.4) * q.r * .35 - k * 22, 9 * (1 - k) + 2, '#9dff5a', (1 - k) * a * .8); } ctx.globalCompositeOperation = 'source-over'; }
}
function drawSignature(h, t) { // 잠시 깃든 힘
  const halo = lasting(h.vow) ? '#ffe9a0' : lasting(h.still) ? '#7dffc0' : h.rocks ? '#ffa04a' : lasting(h.tempo) ? '#8fc8ff' : null;
  ctx.globalCompositeOperation = 'lighter';
  if (halo) glow(h.x, h.y - 36, 46, halo, .4 + .15 * Math.sin(t * 7), 1.1);
  if (lasting(h.gate)) { const x = h.x + 30 + Math.sin(t * 2.4) * 6, y = h.y - 84 + Math.sin(t * 3.4) * 6; glow(x, y, 30, '#ff6a1a', .95); glow(x, y - 6, 15, '#ffd08a', 1); glow(x, y, 7, '#ffffff', 1); }
  ctx.globalCompositeOperation = 'source-over';
}
