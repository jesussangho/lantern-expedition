'use strict';
// 갈림길 특성과 전설 장비의 전설 효과. 둘 다 같은 효과 표를 쓰고, 같은 효과끼리는 더해진다.
// 새 직업은 PATHS 에, 새 전설 장비는 UNIQUES 에 한 줄 추가하면 된다.

const pc = v => `${Math.round(v * 100)}%`;
const EFFECTS = {
  guard:      v => `받는 피해 -${pc(v)}`,
  taunt:      () => '적이 나를 먼저 노린다',
  thorns:     v => `맞으면 주변 적에게 공격력의 ${pc(v)} 반격`,
  revive:     v => `쓰러질 때 체력 ${pc(v)}로 일어난다 (등불마다 한 번)`,
  shield:     v => `기술을 쓰면 최대 체력 ${pc(v)}의 보호막`,
  regen:      v => `1초마다 체력 ${(v * 100).toFixed(1)}% 회복`,
  rage:       v => `체력이 줄수록 피해 증가 (최대 +${pc(v)})`,
  execute:    v => `체력 35% 아래의 적에게 피해 +${pc(v)}`,
  giant:      v => `수호자와 드래곤에게 피해 +${pc(v)}`,
  far:        v => `멀리 있는 적에게 피해 +${pc(v)}`,
  crit:       v => `치명타 확률 +${pc(v)}`,
  critDmg:    v => `치명타 피해 +${pc(v)}`,
  quick:      v => `기본 공격이 ${pc(v)} 빨라진다`,
  finisher:   v => `세 번째 공격의 피해 +${pc(v)}`,
  wave:       v => `세 번째 공격이 적을 꿰뚫는 검기를 날린다 (공격력의 ${pc(v)})`,
  multi:      v => `기본 공격이 ${v * 2}발 더 나간다`,
  pierce:     () => '기본 공격이 적을 꿰뚫는다',
  burn:       v => `기본 공격이 3초 동안 적을 불태운다 (공격력의 ${pc(v)}씩)`,
  venom:      v => `기본 공격이 3초 동안 적을 중독시킨다 (공격력의 ${pc(v)}씩)`,
  spread:     () => '불타거나 중독된 적이 쓰러지면 주변으로 옮는다',
  chill:      v => `기본 공격이 ${pc(v)} 확률로 적을 얼린다`,
  chain:      v => `세 번째 공격이 번개가 되어 적 셋에게 튄다 (공격력의 ${pc(v)})`,
  combo:      v => `기절하거나 언 적에게 연계 피해 +${pc(v)}`,
  stunLong:   v => `기절과 빙결이 ${pc(v)} 오래간다`,
  skill:      v => `기술 피해 +${pc(v)}`,
  echo:       v => `기술이 ${pc(v)} 확률로 한 번 더 나간다 (위력 60%)`,
  haste:      v => `기술 대기 시간 -${pc(v)}`,
  refund:     v => `필살기를 쓰면 게이지 ${pc(v)}를 돌려받는다`,
  leech:      v => `준 피해의 ${pc(v)}만큼 체력 회복`,
  killHeal:   v => `적을 쓰러뜨리면 체력 ${pc(v)} 회복`,
  killHaste:  v => `적을 쓰러뜨리면 기술 대기 시간 ${v}초 감소`,
  healPower:  v => `회복량 +${pc(v)}`,
  healShield: v => `회복 기술이 모두에게 최대 체력 ${pc(v)}의 보호막을 준다`,
  aura:       v => `원정대 모두의 피해 +${pc(v)}`,
  familiar:   v => `정령이 2초마다 가까운 적을 쏜다 (공격력의 ${pc(v)})`,
  ambush:     v => `구른 뒤 2초 안의 첫 공격은 치명타, 피해 +${pc(v)}`,
  dashCool:   v => `구르기를 ${pc(v)} 자주 할 수 있다`,
  shockDash:  v => `구르면 충격파가 터진다 (공격력의 ${pc(v)})`,
  fireDash:   v => `구른 자리에 불길이 남는다 (0.4초마다 공격력의 ${pc(v)})`,
  speed:      v => `이동 속도 +${pc(v)}`,
  // 유일 효과 (relics.js)
  nightEdge:  v => `공격을 굴러서 피하면 다음 기본 공격이 ${v}배로 들어간다`,
  hush:       v => `필살기를 쓰면 주변의 적이 ${v}초 기절한다 (수호자와 드래곤은 짧게)`,
  flare:      v => `맞아서 체력이 절반 아래가 되면 주변에 불길이 인다 (0.4초마다 공격력의 ${pc(v)}, ${FLARE_COOL}초마다)`,
  rescue:     v => `방마다 한 번, 쓰러진 동료를 체력 ${pc(v)}로 일으킨다`,
  lampShield: v => `등불을 켜면 원정대 모두가 최대 체력 ${pc(v)}의 보호막을 얻는다 (${LAMP_SHIELD_TIME}초)`,
  ultShare:   v => `필살기를 쓰면 다른 동료의 필살기 게이지가 ${pc(v)} 찬다`,
};
const effectText = mods => Object.entries(mods).map(([k, v]) => EFFECTS[k](v)).join(' · ');

const TRAIT_LEVEL = [4, 9, 14]; // 이 레벨마다 두 갈래 중 하나를 고른다
// [왼쪽 길, 오른쪽 길, [왼쪽, 오른쪽] × 3]. HEROES 와 같은 순서
const PATHS = [
  ['수호자', '광전사',     [['철벽', { guard: .18, taunt: 1 }], ['피의 분노', { rage: .6, leech: .03 }]], [['가시 갑옷', { thorns: 1.2 }], ['검기', { wave: 1.6 }]], [['불굴', { revive: .4 }], ['처형자', { execute: .5 }]]],                       // 전사
  ['치유의 빛', '심판의 빛', [['따스한 손길', { healPower: .4 }], ['엄한 기도', { skill: .35 }]], [['빛의 장막', { healShield: .15 }], ['천벌의 사슬', { chain: .9 }]], [['기적', { revive: .5, regen: .008 }], ['거듭된 기도', { echo: .35 }]]], // 성직자
  ['그림자', '칼춤',       [['암습', { ambush: 1 }], ['빠른 칼날', { quick: .2 }]], [['연막', { dashCool: .35, guard: .15 }], ['독 바른 칼', { venom: .5, leech: .03 }]], [['사냥의 흐름', { killHaste: 1.5 }], ['마지막 춤', { finisher: .7 }]]],                     // 도적
  ['폭풍', '서리',         [['번개 사슬', { chain: .8 }], ['언 손끝', { chill: .14 }]], [['메아리', { echo: .3 }], ['산산조각', { combo: .6 }]], [['마르지 않는 마력', { refund: .3 }], ['긴 겨울', { stunLong: .5, skill: .2 }]]],             // 마법사
  ['강권', '유수',         [['붕권', { finisher: .5, leech: .04 }], ['물 흐르듯', { dashCool: .3, guard: .15, speed: .08 }]], [['거인 쓰러뜨리기', { giant: .35 }], ['파문', { shockDash: 1.8 }]], [['숨통 끊기', { execute: .55 }], ['기의 순환', { killHeal: .08, regen: .008 }]]], // 무도가
  ['성벽', '돌격대장',     [['굳건한 방패', { guard: .2, taunt: 1 }], ['선봉', { skill: .3 }]], [['수호 맹세', { shield: .14 }], ['말발굽', { shockDash: 1.4 }]], [['군기', { aura: .12 }], ['추격', { killHaste: 1.5 }]]],                      // 기사
  ['암살', '맹독',         [['급소', { crit: .15, critDmg: .3 }], ['독침', { venom: .5 }]], [['그림자 일격', { ambush: 1 }], ['역병', { spread: 1 }]], [['확인 사살', { execute: .7 }], ['쉴 새 없이', { quick: .25 }]]],                         // 암살자
  ['축복', '징벌',         [['넉넉한 축복', { healPower: .4 }], ['무거운 철퇴', { finisher: .5 }]], [['성스러운 보호', { healShield: .16 }], ['길게 울리는 종', { stunLong: .5, combo: .3 }]], [['모두의 기도', { aura: .12 }], ['심판의 메아리', { echo: .35 }]]], // 신관
  ['저격수', '화살비',     [['매의 눈', { far: .35 }], ['갈래 화살', { multi: 1 }]], [['급소 조준', { crit: .15, critDmg: .4 }], ['불화살', { burn: .35 }]], [['거물 사냥', { giant: .45 }], ['꿰뚫는 비', { pierce: 1 }]]],                         // 궁수
  ['분노', '대지',         [['핏빛 시야', { rage: .7 }], ['땅울림', { shockDash: 1.3 }]], [['피 맛', { leech: .05 }], ['지진파', { wave: 1.6 }]], [['죽지 않는 분노', { revive: .35 }], ['산을 쪼개는 힘', { skill: .45 }]]],                    // 야만전사
  ['저주', '생명 착취',    [['썩는 저주', { venom: .5 }], ['갈증', { leech: .04 }]], [['번지는 저주', { spread: 1 }], ['영혼 수확', { killHeal: .08 }]], [['종말의 메아리', { echo: .35 }], ['어둠의 계약', { rage: .8 }]]],                       // 흑마법사
  ['응원가', '진혼곡',     [['행진곡', { aura: .1 }], ['불협화음', { skill: .4 }]], [['따뜻한 노래', { healPower: .5 }], ['긴 자장가', { stunLong: .6 }]], [['앙코르', { refund: .35 }], ['연타의 박자', { combo: .7 }]]],                       // 음유시인
  ['용기병', '창의 벽',    [['깊은 찌르기', { giant: .3 }], ['간격 유지', { guard: .16 }]], [['창끝 바람', { wave: 1.8 }], ['반격의 창', { thorns: 1.3 }]], [['도약의 기세', { haste: .2 }], ['버티는 자세', { shield: .15 }]]],                  // 창술사
  ['신의 방패', '성전사',  [['헌신', { guard: .15, taunt: 1 }], ['불타는 검', { burn: .4 }]], [['빛의 갑옷', { shield: .14 }], ['정의의 연쇄', { chain: 1 }]], [['두 번째 맹세', { revive: .5 }], ['끝나지 않는 성전', { refund: .35 }]]],         // 팔라딘
  ['정령 군주', '재앙',    [['불의 친구', { familiar: 1 }], ['타오르는 손', { burn: .4 }]], [['정령의 가호', { regen: .008, familiar: .5 }], ['번지는 불', { spread: 1 }]], [['함께 싸우는 힘', { aura: .12 }], ['겹친 소환', { echo: .35 }]]],  // 소환사
  ['질풍', '철권',         [['연환권', { quick: .25, leech: .03 }], ['쇠주먹', { finisher: .7, guard: .1 }]], [['바람 발', { dashCool: .35 }], ['단단한 몸', { guard: .2, regen: .01 }]], [['멈추지 않는 주먹', { killHaste: 1.5 }], ['일격필살', { crit: .2, critDmg: .5 }]]],   // 권법가
  ['흡혈귀', '공포',       [['피의 갈증', { leech: .05 }], ['어둠의 칼', { rage: .6 }]], [['되갚는 피', { thorns: 1.3 }], ['검은 검기', { wave: 1.7 }]], [['밤의 귀환', { revive: .45 }], ['사형 선고', { execute: .6 }]]],                       // 다크나이트
  ['독약', '폭약',         [['농축 독', { venom: .5 }], ['강한 화약', { skill: .35 }]], [['독구름', { spread: 1 }], ['불씨 주머니', { fireDash: .5 }]], [['약한 곳 찾기', { execute: .55 }], ['연쇄 반응', { echo: .4 }]]],                      // 연금술사
  ['빙결 룬', '비전 룬',   [['서리 룬', { chill: .14 }], ['예리한 룬', { skill: .3 }]], [['깊은 얼음', { stunLong: .6 }], ['빠른 각인', { haste: .2 }]], [['파쇄', { combo: .8 }], ['되돌림 룬', { refund: .35 }]]],                            // 룬술사
  ['불꽃 정령', '번개 정령', [['꺼지지 않는 불', { burn: .4 }], ['튀는 전기', { chain: .8 }]], [['불길 걸음', { fireDash: .5 }], ['정령의 눈', { familiar: 1 }]], [['산불', { spread: 1, skill: .2 }], ['과충전', { crit: .15, echo: .25 }]]],       // 정령사
];

// 전설 장비. [칸, 이름의 앞말, 효과]. 뒷말은 낀 사람의 직업을 따른다 (data.js 의 WEAR_NAMES)
const UNIQUES = [
  ['weapon', '잿불', { burn: .4 }], ['weapon', '천둥', { chain: .8 }], ['weapon', '초승달', { wave: 1.5 }],
  ['weapon', '집행자의', { execute: .45 }], ['weapon', '용잡이의', { giant: .35 }], ['weapon', '메아리', { echo: .25 }],
  ['armor', '가시나무', { thorns: 1.2 }], ['armor', '등불지기의', { revive: .35 }], ['armor', '불길의', { fireDash: .5 }],
  ['armor', '별빛', { shield: .12 }], ['armor', '폭풍', { shockDash: 1.3 }], ['armor', '산맥의', { guard: .15, taunt: 1 }],
  ['charm', '사냥꾼의', { killHaste: 1.2 }], ['charm', '되살아난', { refund: .25 }], ['charm', '등불 정령의', { familiar: .9 }],
  ['charm', '노름꾼의', { crit: .12, critDmg: .5 }], ['charm', '고동치는', { killHeal: .06 }], ['charm', '역병의', { venom: .35, spread: 1 }],
];
// 전설은 unique 하나, 신화는 effects 에 둘을 가진다
const effectIds = it => it.effects ?? (it.unique === undefined ? [] : [it.unique]);
const uniquesOf = it => effectIds(it).map(i => UNIQUES[i]);
// 같은 부위에서 아직 없는 것부터 나온다
function uniquePool(slot) {
  const ids = UNIQUES.map((_, i) => i).filter(i => UNIQUES[i][0] === slot), fresh = ids.filter(i => !save.items.some(it => effectIds(it).includes(i)));
  return fresh.length ? fresh : ids;
}
function pickUnique(slot) { const pool = uniquePool(slot); return pool[(Math.random() * pool.length) | 0]; }
// 고른 특성과 낀 전설 장비의 효과를 모두 더한다
function modsOf(id) {
  const rec = save.heroes[id], all = {}, add = mods => { for (const k in mods) all[k] = (all[k] || 0) + mods[k]; };
  TRAIT_LEVEL.forEach((lv, n) => { const pick = rec.traits[n]; if (rec.lv >= lv && pick !== null) add(PATHS[id][n + 2][pick][1]); });
  for (const itemId of Object.values(rec.gear)) { const it = save.items.find(i => i.id === itemId); if (it) uniquesOf(it).forEach(u => add(u[2])); if (relicOf(it)) add(relicOf(it).fx); }
  add({ crit: starOf('hawk'), guard: starOf('turtle') });
  return all;
}
const openTraits = rec => TRAIT_LEVEL.filter((lv, n) => rec.lv >= lv && rec.traits[n] === null).length;

// ── 전투에서 쓰는 부분 ──
const has = (h, k) => h?.mods?.[k] || 0;
const auraOf = () => S.party.reduce((sum, h) => sum + (h.hp > 0 ? has(h, 'aura') : 0), 0);
// 때리는 순간의 피해 배수
function strikeScale(h, f) {
  return (1 + has(h, 'rage') * (1 - h.hp / h.max) + (f.hp < f.max * .35 ? has(h, 'execute') : 0) + (big(f) ? has(h, 'giant') : 0)
    + (dist(h, f) > 170 ? has(h, 'far') : 0) + (h.ambush > 0 ? has(h, 'ambush') : 0)) * (1 + auraOf());
}
function addShield(h, amount) {
  if (h.hp <= 0) return;
  if (!(h.shield > 0)) h.shieldTime = 0;
  h.shield = Math.min(h.max * .5, (h.shield || 0) + amount); h.shieldTime = Math.max(h.shieldTime || 0, 6);
}
const ignite = (f, h, v) => { f.poison = Math.max(f.poison, 3); f.venom = Math.max(f.venom || 0, h.atk * v * power()); };
// 기본 공격이 맞았을 때
function onBasicHit(h, f) {
  const dot = has(h, 'burn') + has(h, 'venom');
  if (dot) ignite(f, h, dot);
  if (f.hp > 0 && Math.random() < has(h, 'chill')) { stun(f, (big(f) ? .3 : 1.2) * (1 + has(h, 'stunLong'))); effect(10, f.x, f.y - 35, 110, .4); sfx('ice'); }
}
// 세 번째 공격
function onFinisher(h, ax, ay) {
  if (has(h, 'wave')) S.shots.push({ x: h.x + ax * 30, y: h.y, vx: ax * 620, vy: ay * 620, life: .5, dmg: h.atk * has(h, 'wave') * power(), mine: true, pierce: true, extra: true, fx: 1, flip: ax < 0, r: 34, size: 130, owner: h, hit: new Set() });
  if (has(h, 'chain')) {
    const near = within(h.x, h.y, 300).filter(f => !f.asleep).sort((a, b) => dist(h, a) - dist(h, b)).slice(0, 3);
    let from = h;
    for (const f of near) { S.bolts.push({ x0: from.x, y0: from.y - 40, x1: f.x, y1: f.y - 35, t: .22 }); from = f; hurtFoe(f, h.atk * has(h, 'chain') * power()); }
    if (near.length) sfx('bolt');
  }
}
function onKill(h) {
  if (has(h, 'killHeal') && h.hp > 0) { h.hp = Math.min(h.max, h.hp + h.max * has(h, 'killHeal')); say(h.x, h.y - 85, '회복', '#8f8'); }
  if (has(h, 'killHaste')) h.cools = h.cools.map(c => Math.max(0, c - has(h, 'killHaste')));
}
function spreadDot(f) { // 불과 독이 옮는다
  if (!(f.poison > 0) || !S.party.some(h => has(h, 'spread'))) return;
  effect(12, f.x, f.y - 30, 190, .5);
  for (const o of within(f.x, f.y, 120)) if (o !== f) { o.poison = Math.max(o.poison, 3); o.venom = Math.max(o.venom || 0, f.venom || 9); }
}
function onRoll(h) {
  h.ambush = has(h, 'ambush') ? 2 : 0;
  h.trail = has(h, 'fireDash') ? .3 : 0; h.trailTick = 0;
  if (has(h, 'shockDash')) { effect(4, h.x, h.y - 20, 210, .4); sfx('heavy'); for (const f of within(h.x, h.y, 95)) { hurtFoe(f, h.atk * has(h, 'shockDash') * power(), h, false, true); } }
}
// 보호막이 먼저 깎이고, 맞은 만큼 되갚는다. 남은 피해를 돌려준다
function soak(h, dmg) {
  dmg *= 1 - Math.min(.6, has(h, 'guard') + lasting(h.vow));
  const held = Math.min(h.shield || 0, dmg);
  if (held) { h.shield -= held; say(h.x, h.y - 100, '보호막', '#8fd8ff', 13); }
  if (has(h, 'thorns') && !(h.thornCool > 0)) { h.thornCool = .4; effect(5, h.x, h.y - 30, 170, .3); for (const f of within(h.x, h.y, 100)) hurtFoe(f, h.atk * has(h, 'thorns') * power()); }
  return dmg - held;
}
function standUp(h) { // 쓰러지는 순간 다시 일어난다
  if (!has(h, 'revive') || h.revived) return false;
  h.revived = true; h.hp = Math.round(h.max * Math.min(1, has(h, 'revive'))); h.dash = 1; // 잠깐 무적
  effect(19, h.x, h.y - 50, 320, .9); say(h.x, h.y - 110, '다시 일어섰다!', '#ffe45a', 22); sfx('lamp');
  return true;
}
function updateMods(h, dt) {
  h.ambush -= dt; h.thornCool -= dt; relicTick(h, dt); sigTick(h, dt);
  if (h.shield > 0 && (h.shieldTime -= dt) <= 0) h.shield = 0;
  if (has(h, 'regen')) h.hp = Math.min(h.max, h.hp + h.max * has(h, 'regen') * dt);
  if (h.trail > 0) { h.trail -= dt; if ((h.trailTick -= dt) <= 0) { h.trailTick = .06; S.flames.push({ x: h.x, y: h.y, t: 2.4, tick: 0, h }); } }
  if (has(h, 'familiar') && (h.famCool = (h.famCool ?? 1) - dt) <= 0) {
    const t = nearestFoe(h, 320);
    h.famCool = t ? 2 : .3;
    if (t) { S.bolts.push({ x0: h.x - 24, y0: h.y - 88, x1: t.x, y1: t.y - 35, t: .22, color: '#ffc46a' }); effect(9, t.x, t.y - 30, 80, .3); hurtFoe(t, h.atk * has(h, 'familiar') * power()); sfx('shot'); }
  }
}
function updateFlames(dt) {
  updateSignature(dt);
  for (const b of S.bolts) b.t -= dt;
  S.bolts = S.bolts.filter(b => b.t > 0);
  for (const e of S.echoes) if ((e.t -= dt) <= 0) useSkill(e.h, e.n, true);
  S.echoes = S.echoes.filter(e => e.t > 0);
  const burnt = new Set(); // 불길이 겹쳐도 한 번만 탄다
  for (const q of S.flames) {
    q.t -= dt;
    if ((q.tick -= dt) > 0) continue;
    q.tick = .4;
    for (const f of within(q.x, q.y, 26)) if (!burnt.has(f) && !(f.scorch > S.time)) { burnt.add(f); f.scorch = S.time + .38; hurtFoe(f, q.h.atk * (q.v ?? has(q.h, 'fireDash')) * power()); }
  }
  S.flames = S.flames.filter(q => q.t > 0);
}
function drawFlames(t) { // 바닥의 불길
  drawPuddles(t);
  ctx.globalCompositeOperation = 'lighter';
  S.flames.forEach((q, i) => { const a = Math.min(1, q.t * 2); glow(q.x, q.y, 34, '#ff5a1a', .6 * a, .55); for (let n = 0; n < 3; n++) { const k = (t * 1.6 + n / 3 + i * .37) % 1; glow(q.x + Math.sin(i * 2 + n * 2 + t * 4) * 12, q.y - k * 34, 11 * (1 - k) + 2, n ? '#ff9a3c' : '#ffe08a', (1 - k) * a); } });
  ctx.globalCompositeOperation = 'source-over';
}
function drawBolts() {
  ctx.globalCompositeOperation = 'lighter';
  for (const b of S.bolts) for (const [w, c] of [[7, b.color || '#5aa8ff'], [2.4, '#ffffff']]) {
    ctx.globalAlpha = Math.min(1, b.t * 7) * (w > 3 ? .5 : 1); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(b.x0, b.y0);
    for (let i = 1; i < 7; i++) ctx.lineTo(b.x0 + (b.x1 - b.x0) * i / 7 + (hash(i + b.x0) - .5) * 26, b.y0 + (b.y1 - b.y0) * i / 7 + (hash(i * 3 + b.y0) - .5) * 26);
    ctx.lineTo(b.x1, b.y1); ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
function drawMods(h, t) { // 보호막과 정령
  if (h.hp <= 0) return;
  drawSignature(h, t);
  if (h.shield > 0) { ctx.globalCompositeOperation = 'lighter'; glow(h.x, h.y - 36, 52, '#4aa8ff', .35 + .1 * Math.sin(t * 5), 1.15); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = .75; ellipse(h.x, h.y - 36, 36, 46, null, '#a8e0ff'); ctx.globalAlpha = 1; }
  if (h.edge) { ctx.globalCompositeOperation = 'lighter'; glow(h.x, h.y - 40, 46, '#7a5aff', .55 + .25 * Math.sin(t * 9), 1.1); ctx.globalCompositeOperation = 'source-over'; } // 밤이 스민 무기
  if (has(h, 'familiar')) { const x = h.x - 24 + Math.sin(t * 2) * 5, y = h.y - 88 + Math.sin(t * 3.1) * 5; ctx.globalCompositeOperation = 'lighter'; glow(x, y, 20, '#ff9a3c', .9); glow(x, y, 7, '#ffffff', 1); ctx.globalCompositeOperation = 'source-over'; }
}
