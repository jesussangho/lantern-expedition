'use strict';

const PARTY_SIZE = 3;
const LIGHT_TIME = 12;
const FOE_HP = 1.6;                      // 난이도 조절: 몬스터 체력 배수
const GUARDIAN_HP = 1.8;                 // 난이도 조절: 수호자 체력 배수
const foeDmg = () => (1 + .1 * (S.region.level - 1)) * (1 + .1 * S.lit) * (1 + .16 * S.tier) * (S.region.hard?.[1] || 1);   // 지역 레벨만큼 아프다
const foeHp = () => FOE_HP * (1 + .15 * (S.region.level - 1)) * (1 + .1 * S.tier) * (S.region.hard?.[0] || 1);
const bossHp = () => 1 + .2 * S.tier; // 난이도 조절: 뒤 지역 수호자와 드래곤은 더 오래 버틴다
const hazardScale = () => .5 + .18 * S.tier; // 예고 공격 피해: 뒤 지역일수록 치명적

// ── 상태 ──
let S = null;
const keys = new Set();
const pressed = new Set();

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.6); // 바닥이 비스듬해 보이므로 세로를 더 멀게
const living = () => S.party.filter(h => h.hp > 0);
const leader = () => S.party[S.active];
const power = () => (1 + .08 * S.lit) * (1 + .05 * S.force); // 이번 원정에서 켠 등불 하나마다 공격력 +8%
const ROOMS = 3;                          // 지역마다 등불 방 수
const roomInfo = () => S.room === 'side' ? S.region.side : S.rooms[S.room];
const mapNo = () => roomInfo()[0];
const theMap = () => MAPS[mapNo()];
const spot = key => ({ x: theMap()[key][0], y: theMap()[key][1] });
const isLit = () => S.room !== 'side' && S.lit > S.room;

function makeHero(id, i) {
  const def = HEROES[id], st = statsOf(id);
  return { def, id, x: 0, y: 0, stuck: 0, hp: st.max, max: st.max, atk: st.atk, lv: st.lv, ranks: st.ranks, gear: st.gear, mods: st.mods, shield: 0, ambush: 0,
    dir: 3, cool: 0, cools: [0, 0], ult: 0, chain: 0, chainTime: 0, dash: 0, dashCool: 0, hurt: 0, swing: 0, walk: 0, moving: false };
}

// night: 끝없는 밤이면 save.night. tier 는 난이도 단계로, 평소에는 지역 번호와 같다
function startGame(regionId, night = null) {
  const region = night ? { ...REGIONS[regionId], level: nightLevel(night.n) } : REGIONS[regionId];
  S = {
    region, regionId, night, tier: night ? NIGHT_TIER : regionId, force: night?.force || 0, camp: null, dawnIn: 0, loot: [], xp: 0, rooms: region.rooms.map(r => [...r]), road: null, altars: [], tale: { mods: {}, pet: night?.pet ? { ...night.pet, x: 0, y: 0, cool: 1, walk: 0 } : null }, brawl: null, warn: null, more: false,
    party: save.party.map(makeHero),
    active: 0, lit: 0, room: 0, progress: 0, waveTimer: 0, trapTimer: 5,
    foes: [], shots: [], strikes: [], mid: null, midSpawned: false, flash: 0, freeze: 0, sparks: [], corpses: [], choice: null,
    boon: night ? [...night.boon] : [], fx: [], arcs: [], texts: [], hazards: [], pools: [],
    camx: 0, camy: 0, time: 0, roomTime: 0, shake: 0, over: null, banner: { text: '', t: 0 }, boss: null,
    beams: [], flames: [], bolts: [], echoes: [], queue: [], scene: null, card: 0, cut: null, hits: { n: 0, t: 0, pop: 0 }, waves: [], zoom: 1, slow: 0,
    props: [], armed: false, sideSeen: false, fog: {},
  };
  placeProps();
  enterRoom(0);
}

// 사연 있는 사람, 의뢰 물건, 숨은 방의 보물 상자를 방마다 놓는다
function placeProps() {
  const rooms = [...S.rooms.map((r, i) => [i, r[0]]), ['side', S.region.side[0]]];
  const put = (room, m, o) => S.props.push({ ...o, room, ...randomWalk(m, { x: MAPS[m].in?.[0] ?? 0, y: MAPS[m].in?.[1] ?? 0 }, 420) });
  const who = CHAPTERS[S.regionId].meet;
  if (who && !save.cleared[S.regionId]) put(1, rooms[1][1], { kind: 'npc', who: who[0], lines: who[1] });
  for (const q of activeQuests()) {
    if (q.kind !== 'gather' || q.region !== S.regionId) continue;
    for (let i = 0; i < q.count - q.n; i++) { const [room, m] = rooms[i % ROOMS]; put(room, m, { kind: 'item', item: q.item }); }
  }
  put('side', S.region.side[0], { kind: 'chest' });
  placeTales();
}
const propsHere = () => S.props.filter(p => p.room === S.room && !p.gone);

// 방에 들어선다. at: 원정대가 서는 자리
function enterRoom(room, at) {
  const from = S.room;
  S.room = room;
  const m = mapNo(), start = at || spot('in');
  S.party.forEach((h, i) => Object.assign(h, nearestWalk(m, start.x - i * 34, start.y + (i % 2 ? 22 : -8) * !!i), { stuck: 0 }));
  Object.assign(S, { flames: [], bolts: [], echoes: [], queue: [], foes: [], shots: [], strikes: [], hazards: [], pools: [], fx: [], arcs: [], corpses: [], sparks: [], mid: null, boss: null,
    progress: 0, waveTimer: 0, trapTimer: 5, roomTime: 0, armed: false, task: null, altars: [], decoy: null, prey: null, witch: 0 });
  if (room === 'side') {
    if (S.props.some(p => p.kind === 'chest' && !p.gone)) populateSide();
    S.sideSeen = true;
  } else if (S.lit <= room) {
    S.midSpawned = false;
    populate(room);
    startTask();
    taleSpawn(room);
  }
  S.banner = { text: S.task ? `${roomInfo()[1]} — ${roadLine()?.[0] || taskLine()}` : roomInfo()[1], t: S.card < 4.2 ? 0 : 3 }; // 첫 방은 지역 제목이 대신 알려 준다
  follow(1);
}

// 지금 열려 있는 길
function portals() {
  const list = [];
  if (S.over || S.choice || S.scene || S.offerIn > 0) return list;
  if (S.room === 'side') list.push({ ...spot('side'), label: '돌아가는 길', to: 1, at: MAPS[S.rooms[1][0]].side });
  else if (isLit()) {
    if (S.room < ROOMS - 1) list.push({ ...spot('out'), label: '갈림길', to: 'road' });
    if (S.room === 1) list.push({ ...spot('side'), label: S.sideSeen ? '숨은 길' : '??? 숨은 길', to: 'side', hidden: true });
  }
  return list;
}
function updatePortals() {
  const me = leader(), list = portals();
  if (!S.armed) { S.armed = list.every(p => dist(me, p) > 70); return; }
  const p = list.find(p => dist(me, p) < 40);
  if (!p || autoOn() && !S.auto?.steer && S.auto?.key !== 'door' + p.to) return; // 오토가 싸우다 밟은 문으로는 나가지 않는다
  if (p.to === 'road') { S.armed = false; return openRoads(); }
  sfx('portal');
  enterRoom(p.to, p.at && { x: p.at[0], y: p.at[1] });
}

function updateProps() {
  const me = leader();
  for (const p of propsHere()) {
    if (dist(me, p) > (p.kind === 'npc' || p.kind === 'tale' ? 75 : 45)) continue;
    if (p.kind === 'tale') { meetTale(p); if (talking) return; continue; }
    if (p.kind === 'chest') {
      if (S.foes.length) { if (S.banner.t <= 0) S.banner = { text: '지키는 적을 먼저 쓰러뜨리세요', t: 1.5 }; continue; }
      p.gone = true;
      const item = makeItem(S.region.level, 1), gold = starGold(60 + S.tier * 50);
      save.deeds.chest++;
      addItem(item); S.loot.push(item); save.gold += gold; persist();
      gainMat(regionMat(S.regionId), MAT_DROP.chest, p.x, p.y - 84);
      strengthen(); sfx('chest');
      effect(19, p.x, p.y - 30, 280, .9);
      say(p.x, p.y - 60, `${itemName(item)} · 골드 +${gold}`, RARITY[item.rarity].color, 18);
      S.banner = { text: '숨은 보물을 찾았다! 원정대 회복', t: 3 };
      if (uniquesOf(item).length) foundUnique(item, p.x, p.y);
      continue;
    }
    p.gone = true;
    if (p.kind === 'item') {
      sfx('pick');
      say(p.x, p.y - 40, `${p.item} 획득`, '#8f8', 18);
      const done = questProgress('gather', p.item);
      if (done) S.banner = { text: `의뢰 달성: ${done.title} — ${askerName(done)}에게 보고하기`, t: 3 };
      persist();
    } else {
      talk(p.lines, () => {
        const first = !save.flags['saved' + S.regionId]; // 사례금은 한 번만
        if (first) { save.flags['saved' + S.regionId] = true; save.gold += 50; persist(); }
        effect(6, p.x, p.y - 40, 160, .8); sfx('holy');
        say(p.x, p.y - 70, `마을로 돌려보냈다${first ? ' · 골드 +50' : ''}`, '#ffd56a', 18);
      });
    }
  }
}

function makeFoe(type, x, y, def = MONSTERS[type]) {
  if (def.ai === 'boss') def = { ...def, hp: def.hp * 3.4 * bossHp() };
  return nightFoe({ def, type, casting: 0, x, y, stuck: 0, hp: def.hp * foeHp(), max: def.hp * foeHp(), dir: 2, cool: rand(.5, 1.5),
    windup: 0, stun: 0, poison: 0, tick: 0, flash: 0, walk: rand(0, 6), charge: 0,
    vx: 0, asleep: def.ai === 'mimic', special: rand(3, 5), enraged: false });
}

// 방에 미리 배치해 두는 몬스터 무리
function populate(n) {
  const m = mapNo(), entry = leader();
  const count = roadCount(4 + n + save.party.length), size = save.party.length > 1 ? 3 : 2; // 두셋씩 무리 지어 곳곳에 흩어져 있다
  const list = roadSquad(count);
  let at;
  for (let i = 0; i < count; i++) {
    if (i % size === 0) at = randomWalk(m, entry, 480);
    const p = nearestWalk(m, at.x + rand(-80, 80), at.y + rand(-50, 50));
    S.foes.push(makeFoe(list[i], p.x, p.y));
  }
  for (let i = 0; i < ELITES[S.tier]; i++) if (S.foes[i * size]) makeElite(S.foes[i * size]); // 무리마다 하나씩 이끈다
  if (Math.random() < .4) { const p = randomWalk(m, entry, 300); S.foes.push(makeFoe(9, p.x, p.y)); } // 보물 상자(미믹)
  roadSpawn();
}
// 정예: 이름 앞의 말대로 싸운다. 뒤 지역일수록 방마다 더 많이 섞여 있다
const AFFIXES = {
  swift: ['날쌘', '#5ad0ff'], blast: ['폭발하는', '#ff7a2a'], tough: ['단단한', '#c8b48a'], blood: ['피를 빠는', '#ff3a5a'],
};
const ELITES = [0, 1, 1, 2, 2, 3, 3, 3, 3, 3, 3, 3]; // 지역마다 한 방에 나오는 정예 수
function makeElite(f) {
  const keys_ = Object.keys(AFFIXES), affix = S.tier ? keys_[(Math.random() * keys_.length) | 0] : 'tough';
  f.def = { ...f.def, scale: f.def.scale * 1.3, dmg: f.def.dmg * 1.3, speed: f.def.speed * (affix === 'swift' ? 1.55 : 1) };
  f.max = f.hp *= affix === 'tough' ? 3.4 : 2.4;
  f.elite = true; f.affix = affix;
}
// 숨은 방: 덩치 큰 정예 둘과 졸개들
function populateSide() {
  const m = mapNo(), foes = S.region.foes, entry = leader();
  for (let i = 0; i < 2 + save.party.length + 2; i++) {
    const p = randomWalk(m, entry, 280), f = makeFoe(foes[i % foes.length], p.x, p.y);
    if (i < 2) makeElite(f);
    S.foes.push(f);
  }
}

const say = (x, y, text, color = '#fff', size = 15) => S.texts.push({ x, y, text, color, size, t: .8 });
const spark = (x, y, side, color, n) => {
  for (let i = 0; i < n; i++) S.sparks.push({ x, y, vx: side * rand(40, 360), vy: rand(-220, 160), color, t: rand(.15, .35) });
};
const effect = (fx, x, y, size, dur = .45, flip = false) => S.fx.push({ fx, x, y, size, t: 0, dur, flip });

function hurtFoe(f, dmg, from, ult = false, heavy = false) {
  if (f.hp <= 0 || (f.down > 0 && !heavy)) return;
  const combo = f.stun > 0 && from; // 기절·빙결한 적은 더 아프게 맞는다
  const crit = !!from && (Math.random() < .1 + has(from, 'crit') || (from.ambush > 0 && has(from, 'ambush') > 0));
  if (from) dmg *= strikeScale(from, f);
  dmg *= 1 + lasting(f.judged);
  if (f.roar > S.time) dmg *= .15; // 포효하는 동안은 거의 먹히지 않는다
  dmg = big(f) ? guardBoss(f, dmg, from, heavy) : (QUIRK[f.type]?.hurt?.(f, dmg, from, heavy) ?? dmg) * (shaded(f) ? .5 : 1);
  if (from) dmg = boonHit(from, f, dmg, heavy);
  dmg = Math.round(dmg * rand(.85, 1.15) * (combo ? 1.5 + has(from, 'combo') : 1) * (crit ? 1.6 + has(from, 'critDmg') : 1));
  if (from) {
    Object.assign(S.hits, { n: S.hits.t > 0 ? S.hits.n + 1 : 1, t: 2.2, pop: .16 });
    const dealt = Math.min(dmg, f.hp);
    if (!ult) from.ult = Math.min(100, from.ult + dealt * .13 * (1 + from.gear.charge) / (1 + .12 * (from.lv - 1)));
    if (from.hp > 0) from.hp = Math.min(from.max, from.hp + dealt * (from.gear.leech + has(from, 'leech')));
    const side = Math.sign(f.x - from.x) || 1, boss = big(f);
    if (!boss) { f.vx = side * (heavy ? 420 : 150) / f.def.scale; if (heavy) { f.windup = 0; if (f.tell > 0) { f.act = null; f.tell = 0; f.cool = 1; } } }
    if (from === leader()) { S.freeze = Math.max(S.freeze, crit ? .09 : heavy || combo ? .07 : .035); if (heavy || crit) S.shake = .18; }
    spark(f.x, f.y - 35 * f.def.scale, side, crit ? '#ff9a4a' : combo ? '#7ff0ff' : '#ffd27a', heavy || crit ? 16 : 6);
  }
  const gate = big(f) && (f.phase || 0) < (S.tier ? 2 : 1) ? f.max * PHASES[f.phase || 0] : 0; // 분노 단계는 건너뛸 수 없다
  if (f.hp - dmg <= gate && gate) { dmg = Math.max(0, Math.round(f.hp - gate)); f.stun = 0; f.casting = 0; }
  f.hp -= dmg; f.flash = .12; f.asleep = false;
  say(f.x + rand(-10, 10), f.y - 70 * f.def.scale, crit ? `치명타 ${dmg}!` : combo ? `연계 ${dmg}` : dmg, crit ? '#ff8a3a' : combo ? '#7ff0ff' : '#ffe08a', crit ? 27 : heavy || combo || ult ? 22 : 15);
  sfx(crit ? 'crit' : heavy ? 'heavy' : 'hit');
  if (f.hp <= 0) {
    if (QUIRK[f.type]?.cheat?.(f, heavy) && !big(f)) return;
    if (!big(f)) QUIRK[f.type]?.die?.(f, heavy);
    reward(f);
    effect(9, f.x, f.y - 30, 70 * f.def.scale, .35);
    const side = from ? Math.sign(f.x - from.x) || 1 : 1;
    save.stats.kills++;
    if (f.def.ai === 'boss') { f.hp = 0; deathScene(f); return; }
    if (S.region.whale && f === S.mid) { f.hp = 0; moonScene(f); return; }
    S.corpses.push({ ...f, vx: side * rand(180, 320), vy: -rand(200, 340), z: 0, spin: 0, t: .7 });
    sfx('die');
    if (from) onKill(from);
    sigDeath(f);
    if (f.affix === 'blast') { hazard({ x: f.x, y: f.y, r: 115, delay: .95, frac: .32, fx: 9 }); say(f.x, f.y - 60, '터진다!', '#ffb04a', 18); }
    spreadDot(f);
    boonKill(f);
    if (blessed('boom') && from) { // 폭발은 다시 폭발을 부르지 않는다
      effect(9, f.x, f.y - 30, 190, .4);
      for (const o of within(f.x, f.y, 95)) if (o !== f) hurtFoe(o, from.atk * 2 * power());
    }
    if (f.def.ai === 'mimic') {
      for (const h of living()) h.hp = Math.min(h.max, h.hp + h.max * .4);
      say(f.x, f.y - 90, '보물 상자! 회복', '#8f8');
    }
    if (f.def.ai === 'mid') {
      S.hazards = S.hazards.filter(z => z.owner !== f);
      S.slow = 1.3; S.flash = .5; S.shake = .6; sfx('boom'); setTimeout(() => sfx('win'), 700); // 마지막 일격은 느리게
      for (let i = 0; i < 5; i++) effect(i % 2 ? 9 : 19, f.x + rand(-90, 90), f.y - rand(10, 150), rand(160, 320), .5 + i * .12);
      S.banner = { text: '길이 열렸다. 등불을 켜자', t: 2.5 };
    }
  }
}

// 쓰러뜨린 몬스터가 주는 경험치와 장비
function reward(f) {
  const L = S.region.level, chief = f.def.ai === 'mid' || f.def.ai === 'boss';
  const xp = f.def.hp * (chief ? .15 : f.elite ? .4 : .2) * (1 + .18 * (L - 1)) * (S.region.hard?.[2] || 1);
  S.xp += xp;
  save.gold += starLoose((chief ? 60 : 2) * (1 + .12 * (L - 1)));
  const done = !f.small && questProgress('hunt', f.type);
  if (done) S.banner = { text: `의뢰 달성: ${done.title} — ${askerName(done)}에게 보고하기`, t: 3 };
  for (const up of gainXp(xp, (f.def.ai === 'boss' ? STAR_DRAGON : 1) * (S.night ? STAR_NIGHT : 1))) {
    const h = S.party.find(p => p.id === up.id);
    if (!h) continue;
    const st = statsOf(h.id), grow = st.max - h.max;
    h.lvWas = h.lv;
    Object.assign(h, { max: st.max, atk: st.atk, lv: st.lv, ranks: st.ranks });
    if (h.hp > 0) h.hp = Math.min(h.max, h.hp + grow + h.max * .25);
    say(h.x, h.y - 105, `LEVEL UP! Lv.${up.lv}`, '#ffe45a', 20);
    effect(6, h.x, h.y - 40, 150, .7);
    for (const n of up.unlocked) S.banner = { text: `${h.def.name}: 새 기술 「${h.def.skills[n].name}」${touchOn ? '' : ` (${['K', 'L', 'I'][n]} 키)`}`, t: 3 };
    if (TRAIT_LEVEL.some(lv => lv > h.lvWas && lv <= up.lv)) S.banner = { text: `${h.def.name}: 새 특성을 고를 수 있다 — 마을 천막`, t: 3.4 };
    sfx('level');
  }
  starCheer();
  if (f.def.ai === 'boss') save.deeds.dragon++;
  if (chief) { dropTools(f); countChief(); }
  dropMats(f, chief);
  const drops = chief ? 2 : f.def.ai === 'mimic' ? 1 : Math.random() < (f.elite ? .3 : .04) ? 1 : 0;
  for (let i = 0; i < drops; i++) {
    const it = makeItem(L, chief && i === 0 ? 1 : 0);
    addItem(it);
    S.loot.push(it);
    say(f.x, f.y - 60 - i * 20, `획득: ${itemName(it)}`, RARITY[it.rarity].color, 16);
    if (uniquesOf(it).length) foundUnique(it, f.x, f.y);
  }
}

// 전설 장비를 얻으면 빛기둥이 선다
function foundUnique(it, x, y) {
  S.beams.push({ x, y, t: 0 }); sfx('chest');
  S.banner = { text: `전설 장비 「${itemName(it)}」`, t: 3.5 };
}
function hurtHero(h, dmg) {
  if (h.decoy || h.hp <= 0 || S.over || S.scene || S.dawnIn > 0) return;
  if (h.dash > 0) return onDodge(h);
  if (!h.def.ranged) dmg *= .75;      // 붙어서 싸우는 직업은 더 단단하다
  if (h !== leader()) dmg *= .75; // 동료는 조금 더 버틴다
  dmg = soak(h, dmg);
  if (dmg < 1) return;
  h.hp -= Math.round(dmg); h.hurt = .2; h.hurtAt = S.time; dropEmber(h);
  say(h.x, h.y - 85, Math.round(dmg), '#ff7a6a');
  if (h === leader()) S.shake = .15;
  sfx('hurt'); relicHurt(h);
  if (h.hp <= 0 && !standUp(h)) {
    h.hp = 0; sfx('fall');
    say(h.x, h.y - 100, `${h.def.name} 쓰러짐`, '#f88');
    if (!living().length) finish(false);
    else if (h === leader()) S.active = S.party.findIndex(p => p.hp > 0);
  }
}

function finish(won) {
  if (S.over || S.dawnIn > 0) return;
  if (won) payRoad();
  if (won && S.night) return nightCleared();
  if (S.night) save.night = null;
  S.over = { won, t: 0 };
  S.first = won && !save.cleared[S.regionId];
  sfx(won ? 'win' : 'lose');
  save.stats.time += S.time - (S.counted || 0); S.counted = S.time;
  if (won) { const gift = clearRegion(S.regionId); if (gift) { S.loot.push(gift); S.gift = gift; } } else { save.stats.falls++; persist(); }
}

// 쓰러진 뒤 마지막으로 밝힌 등불 다음 방에서 다시 시작 (얻은 경험치·장비는 그대로)
function retry() {
  const old = S;
  startGame(old.regionId);
  Object.assign(S, { loot: old.loot, xp: old.xp, card: 9, time: old.time, counted: old.counted });
  if (!old.lit) return;
  Object.assign(S, { lit: old.lit, boon: old.boon, props: old.props, sideSeen: old.sideSeen, fog: old.fog, rooms: old.rooms, road: old.road, tale: { ...old.tale, mods: {} } });
  wear(old.tale.mods);
  const room = Math.min(old.lit, ROOMS - 1);
  enterRoom(room, ruled('sneak') ? spot('side') : undefined);
  if (old.lit >= ROOMS) advance(); // 드래곤 앞에서 다시
}

function strengthen() {
  for (const h of S.party) { h.hp = LAMP_HEAL(h); h.cools = [0, 0]; h.revived = false; }
}

// 축복을 고른 다음
function advance() {
  if (S.lit < ROOMS) {
    S.banner = { text: S.lit === 2 ? '길이 열렸다. 어딘가 숨은 길도 드러났다' : '다음 길이 열렸다', t: 3 };
  } else if (S.region.dragon) {
    const p = nearestWalk(mapNo(), ...theMap().out);
    S.boss = makeFoe(19, p.x, p.y, S.night ? { ...MONSTERS[19], name: `${MONSTERS[19].name}의 그림자` } : undefined);
    tuneBoss(S.boss);
    S.foes.push(S.boss);
    bossScene(S.boss, S.regionId);
  } else finish(true);
}

// ── 영웅 행동 ──
function nearestFoe(h, range) {
  let best = null, bd = range;
  for (const f of S.foes) {
    if (f.hp <= 0 || f.asleep || f.veil > 0 || f.down > 0) continue;
    const d = dist(h, f) - 20 * f.def.scale;
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}
const face = (e, dx, dy) => { e.dir = Math.abs(dx) >= Math.abs(dy) * .8 ? (dx < 0 ? 2 : 3) : (dy < 0 ? 1 : 0); };
const aim = h => [[0, 1], [0, -1], [-1, 0], [1, 0]][h.dir];

const i_am_leader = h => h === leader();

function attack(h) {
  if (h.cool > 0) return;
  const giant = blessed('heavy');
  h.chain = giant ? 2 : h.chainTime > 0 ? (h.chain + 1) % 3 : 0;
  const last = h.chain === 2, mult = [1, 1.15, 1.9 * (1 + has(h, 'finisher'))][h.chain] * (giant ? 1.65 : 1) * (h.edge ? has(h, 'nightEdge') || 1 : 1) * (1 + has(h, 'mountain') * (h.rocks || 0));
  h.cool = (h.def.ranged ? .5 : .3) * (last ? 1.6 : 1) * (giant ? 1.7 : 1) * (1 - Math.min(.6, has(h, 'quick') + lasting(h.tempo)));
  h.chainTime = h.cool + .35;
  h.swing = h.swingT = ANIMATED.has(h.def.row) ? (last ? .32 : .24) : (last ? .25 : .16); // 동작 그림이 있으면 보일 만큼 길게
  const t = nearestFoe(h, h.def.range + 40);
  if (t) face(h, t.x - h.x, t.y - h.y);
  let [ax, ay] = aim(h);
  if (h.def.ranged) {
    if (t) { const d = Math.hypot(t.x - h.x, t.y - h.y) || 1; ax = (t.x - h.x) / d; ay = (t.y - h.y) / d; }
    const fan = has(h, 'multi');
    for (let i = -fan; i <= fan; i++) {
      const a = Math.atan2(ay, ax) + i * .2;
      S.shots.push({ x: h.x + ax * 20, y: h.y, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, life: h.def.range / 540,
        dmg: h.atk * power() * mult, heavy: last, pierce: last || has(h, 'pierce') > 0, mine: true,
        color: h.def.row === 8 ? '#f4e6b0' : '#9ad8ff', r: last ? 11 : 6, owner: h, hit: new Set() });
    }
    sfx('shot'); h.edge = false;
    if (last) onFinisher(h, ax, ay);
    h.ambush = Math.min(h.ambush, .6); // 날아가는 동안은 암습이 남는다
    return;
  }
  // 근접: 정면 반원 안의 적을 모두 벤다 (시트의 타격 지점을 작게 재생)
  let struck = false;
  for (const f of S.foes) {
    const dx = f.x - h.x, dy = f.y - h.y;
    const reach = h.def.range * (last ? 1.25 : 1);
    if (f.hp > 0 && dist(h, f) < reach + 22 * f.def.scale && dx * ax + dy * ay > -20) { hurtFoe(f, h.atk * power() * mult, h, false, last); onBasicHit(h, f); struck = true; }
  }
  if (struck) { h.edge = false; h.rocks = 0; }
  if (struck) h.ambush = 0;
  if (last) onFinisher(h, ax, ay);
  if (i_am_leader(h)) move(h, ax, ay, last ? 16 : 6, 1); // 휘두를 때 한 발 내딛는다
  h.side = -(h.side || 1); // 좌우로 번갈아 벤다
  S.arcs.push({ x: h.x + ax * 12, y: h.y - 38 + ay * 14, ang: Math.atan2(ay, ax), side: h.side, r: h.def.range * (last ? 1.15 : .95) + 16, t: 0, dur: last ? .26 : .19, big: last, color: last ? '#ffcf6a' : '#a8d8ff' });
  if (last) effect(3, h.x + ax * 45, h.y - 35 + ay * 25, 130, .25, ax < 0);
  sfx(last ? 'slash3' : 'slash');
}

// n: 0 = 고유 기술(K), 1 = 두 번째 기술(L), 2 = 필살기(I, 게이지 100 필요)
const ready = (h, n) => h.ranks[n] > 0 && (n === 2 ? h.ult >= ULT_COST() : h.cools[n] <= 0);
const cooldown = (h, n) => h.def.skills[n].cd * Math.max(.3, 1 - h.gear.haste - has(h, 'haste')) * (1 - .05 * (h.ranks[n] - 1));
const within = (x, y, r) => S.foes.filter(f => f.hp > 0 && dist({ x, y }, f) < r + 22 * f.def.scale);

function useSkill(h, n = 0, echo = false) { // echo: 메아리로 한 번 더. 대기 시간도 게이지도 쓰지 않는다
  if (h.hp <= 0 || (!echo && !ready(h, n) && !payBlood(h, n))) return;
  const s = h.def.skills[n];
  const t = nearestFoe(h, 420);
  if (t) face(h, t.x - h.x, t.y - h.y);
  const [ax, ay] = aim(h);
  if (echo) { /* 비용 없음 */ }
  else if (n === 2) { h.ult = Math.max(0, h.ult - ULT_COST()) + ULT_COST() * Math.min(.6, has(h, 'refund')); S.flash = .35; sfx('ult');
    if (h === leader()) { S.cut = { row: h.def.row, name: h.def.name, skill: s.name, t: 0, dur: .9 }; S.freeze = .75; }
    else S.banner = { text: `${h.def.name} — ${s.name}`, t: 1.4 }; }
  else h.cools[n] = cooldown(h, n);
  h.swing = h.swingT = .3;
  if (!echo) {
    if (n === 2) relicUlt(h);
    if (has(h, 'shield')) addShield(h, h.max * has(h, 'shield'));
    if (Math.random() < has(h, 'echo')) S.echoes.push({ t: .45, h, n });
  }
  const rank = (1 + .15 * (h.ranks[n] - 1)) * (echo ? .6 : 1) * (n === 2 && blessed('half') ? .65 : 1);
  const dmg = h.atk * s.power * rank * power() * (1 + has(h, 'skill')) * sigCast(h, n, echo);
  sfx(SKILL_SOUND[sigFx(h, n, s)]);
  say(h.x, h.y - 105, echo ? `메아리 · ${s.name}` : s.name, n === 2 ? '#ffd56a' : '#bfe4ff');
  S.shake = n === 2 ? .45 : .2;
  if (s.heal) sfx('heal');
  if (s.heal) for (const p of living()) { const to = p.hp + s.heal * rank * (1 + has(h, 'healPower')) * p.max / p.def.hp; p.hp = Math.min(p.max, to); if (!n && has(h, 'overHeal') && to > p.max) addShield(p, to - p.max); if (has(h, 'healShield')) addShield(p, p.max * has(h, 'healShield') * (echo ? .6 : 1)); say(p.x, p.y - 85, '회복', '#8f8'); }

  if (s.kind !== 'dash') h.ambush = Math.min(h.ambush, .6); // 암습은 기술에도 한 번만 실린다
  if (s.kind === 'line') {
    S.shots.push({ x: h.x, y: h.y, vx: ax * 700, vy: ay * 700, life: .65, dmg, mine: true, pierce: true,
      fx: s.fx, flip: ax < 0, r: s.radius, size: Math.max(150, s.radius * 3), skill: s, ult: n === 2, owner: h, hit: new Set() });
    sigLine(h, n, s, ax, ay, dmg, echo);
    return;
  }
  if (s.kind === 'rain') { // 살아 있는 적을 돌아가며 9번 내려친다
    for (let i = 0; i < 9; i++) S.strikes.push({ t: i * .16, skill: s, dmg, owner: h, ult: n === 2 });
    return;
  }
  if (s.kind === 'dash') { // 지나가는 길의 적을 모두 친다. 돌진 중에는 맞지 않는다
    const x0 = h.x, y0 = h.y;
    move(h, ax, ay, s.radius, 1);
    h.dash = .3; onRoll(h);
    const hit = new Set();
    for (let i = 0; i <= 4; i++) {
      const x = x0 + (h.x - x0) * i / 4, y = y0 + (h.y - y0) * i / 4;
      for (const f of within(x, y, 55)) hit.add(f);
      effect(s.fx, x, y - 35, 110, .25 + i * .05, ax < 0);
    }
    for (const f of hit) applySkill(f, dmg, s, h);
    return;
  }

  let cx = h.x, cy = h.y, r = s.radius;
  if (s.kind === 'front') { cx += ax * s.radius * .55; cy += ay * s.radius * .35; r = s.radius * .65; }
  else if (s.kind === 'target') { if (t) { cx = t.x; cy = t.y; } else { cx += ax * 160; cy += ay * 80; } }
  effect(sigFx(h, n, s), cx, cy - 40, s.radius * 2.1, n === 2 ? .9 : .55, ax < 0);
  for (const f of within(cx, cy, r)) applySkill(f, dmg, s, h, n === 2);
  sigLand(h, n, s, cx, cy, dmg, t);
}

function updateStrikes(dt) {
  for (const k of S.strikes) {
    k.t -= dt;
    if (k.t > 0) continue;
    const near = within(k.owner.x, k.owner.y, 420).filter(f => !f.asleep);
    const f = near[(Math.random() * near.length) | 0];
    const x = f ? f.x : k.owner.x + rand(-220, 220), y = f ? f.y : k.owner.y + rand(-110, 110);
    effect(k.skill.fx, x, y - 40, k.skill.radius * 2, .4); sfx(SKILL_SOUND[k.skill.fx]);
    for (const o of within(x, y, k.skill.radius * .6)) applySkill(o, k.dmg, k.skill, k.owner, k.ult);
  }
  S.strikes = S.strikes.filter(k => k.t > 0);
}

// 수호자와 드래곤은 한 번 멈추면 5초 동안 다시 멈추지 않는다
function stun(f, t) {
  if (big(f)) { if (f.resist > S.time) return; f.resist = S.time + 5; }
  f.stun = Math.max(f.stun, t);
}
function applySkill(f, dmg, s, h, ult = false) {
  const before = f.hp;
  sigAim(f, s, h);
  hurtFoe(f, dmg, h, ult, true);
  const boss = big(f);
  if (s.stun) stun(f, (boss ? s.stun * .25 : s.stun) * (1 + has(h, 'stunLong')));
  if (s.poison) { f.poison = s.poison; f.venom = Math.max(f.venom || 0, 9, h.atk * .7 * power()); } // 독도 시전자만큼 강해진다
  if (s.push && !boss) f.x += Math.sign(f.x - h.x || 1) * s.push;
  if (s.drain) h.hp = Math.min(h.max, h.hp + (before - Math.max(0, f.hp)) * s.drain);
  sigHit(f, s, h, dmg, before);
}

function switchTo(i) {
  if (S.party[i] && S.party[i].hp > 0) { const from = leader(); S.active = i; sfx('swap'); boonSwap(from, S.party[i]); }
}

// 한 걸음. 벽에 막히면 비스듬히 미끄러진다. 긴 돌진도 벽을 뛰어넘지 않게 잘게 나눈다
function stepOn(m, e, dx, dy, dist_) {
  const d = Math.hypot(dx, dy);
  if (!d) return;
  if (!walkable(m, e.x, e.y)) Object.assign(e, nearestWalk(m, e.x, e.y));
  const base = Math.atan2(dy, dx), n = Math.max(1, Math.ceil(dist_ / 8)), len = dist_ / n;
  for (let i = 0; i < n; i++) {
    const a = [0, .5, -.5, 1, -1, 1.5, -1.5].map(t => base + t)
      .find(a => walkable(m, e.x + Math.cos(a) * len, e.y + Math.sin(a) * len * .8));
    if (a === undefined) return;
    e.x += Math.cos(a) * len; e.y += Math.sin(a) * len * .8;
  }
}
function move(e, dx, dy, speed, dt) {
  if (e.def.ai === 'fly') { // 나는 적은 벽을 넘는다
    const d = Math.hypot(dx, dy) || 1;
    e.x = clamp(e.x + dx / d * speed * dt, 20, MAP_W - 20);
    e.y = clamp(e.y + dy / d * speed * .8 * dt, 60, MAP_H - 10);
  } else stepOn(mapNo(), e, dx, dy, speed * dt);
}

const rollCool = h => .9 * (1 - Math.min(.6, has(h, 'dashCool')));
function rollNow(h) { h.dash = .22; h.dashCool = rollCool(h); sfx('dash'); onRoll(h); boonRoll(h); }
const ROLL_MODS = ['nightEdge', 'ambush', 'fireDash', 'shockDash', 'dashCool'];
function updateHero(h, i, dt) {
  h.cool -= dt; h.cools = h.cools.map(c => Math.max(0, c - dt)); h.dash -= dt; h.dashCool -= dt;
  h.web -= dt; h.hurt -= dt; h.swing -= dt; h.chainTime -= dt; h.moving = false;
  if (h.hp <= 0) return;
  h.ult = Math.min(100, h.ult + dt * 1.5);
  updateMods(h, dt);

  let dx = 0, dy = 0, speed = h.def.speed * (1 + has(h, 'speed')) * (h.web > 0 ? .5 : 1);
  if (i === S.active) {
    if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1;
    dx += stick.x; dy += stick.y;
    if (autoOn()) { const go = autoTurn(h, dt, !!(dx || dy)); if (h !== leader()) return; if (!dx && !dy) [dx, dy] = go; } // auto.js
    if (dx || dy) face(h, dx, dy);
    if (pressed.has('Space') && h.dashCool <= 0) rollNow(h);
    if (keys.has('KeyJ') || keys.has('Mouse')) attack(h);
    if (pressed.has('KeyK')) useSkill(h, 0);
    if (pressed.has('KeyL')) useSkill(h, 1);
    if (pressed.has('KeyI')) useSkill(h, 2);
    if (!S.foes.some(f => !f.asleep && dist(h, f) < 480)) speed *= 1.4; // 싸움이 없으면 빠르게 걷는다
    if (S.task?.held && !S.task.safe) speed *= .85; // 불씨를 안으면 걸음이 무겁다
    if (h.dash > 0) { speed *= 2.8; if (!dx && !dy) [dx, dy] = aim(h); }
  } else {
    const me = leader(), t = nearestFoe(h, 300);
    const slot = i < S.active ? i : i - 1;
    const danger = S.hazards.find(z => inZone(h, z) && z.delay - z.t < .8 && (z.seen[i] ??= Math.random() < .7));
    if (danger) {
      if (danger.kind === 'col') dx = h.x > danger.x ? 1 : -1;
      else if (danger.kind === 'band') dy = h.y > danger.y ? 1 : -1;
      else { const out = danger.kind === 'ring' ? -1 : 1; dx = (h.x - danger.x || -1) * out; dy = (h.y - danger.y) * out; }
      if (h.dashCool <= 0 && ROLL_MODS.some(k => has(h, k))) { h.dash = .22; h.dashCool = rollCool(h) * 2; onRoll(h); } // 구르기 효과가 있는 동료는 위험할 때 구른다
      if (h.dash > 0) speed *= 2.8;
    }
    else if (dist(h, me) > 240) { [dx, dy] = pathDir(mapNo(), h, me); speed *= 1.6; }
    else if (t) {
      const d = dist(h, t), want = h.def.ranged ? h.def.range * .7 : h.def.range * .8 + 10 * t.def.scale;
      if (d > want) [dx, dy] = pathDir(mapNo(), h, t);
      else if (h.def.ranged && d < 90) { dx = h.x - t.x; dy = h.y - t.y; }
      const wait = t.counter > S.time; // 받아치기 자세에는 손을 멈춘다
      if (d < h.def.range + 20 * t.def.scale && !wait) attack(h);
      const hurtAlly = living().some(p => p.hp < p.max * .6);
      const crowd = S.foes.filter(f => f.hp > 0 && !f.asleep && dist(h, f) < 170).length >= 2 || t === S.boss;
      h.def.skills.forEach((s, n) => {
        if (s.heal ? hurtAlly : crowd && d < 220 && !wait) useSkill(h, n);
      });
    } else {
      const gx = me.x - 55 - slot * 45, gy = me.y + (slot ? 40 : -40);
      if (Math.hypot(gx - h.x, gy - h.y) > 110) speed *= 1.5;
      if (Math.hypot(gx - h.x, gy - h.y) > 25) [dx, dy] = pathDir(mapNo(), h, nearestWalk(mapNo(), gx, gy));
    }
    if (dx || dy) face(h, dx, dy);
  }
  if (dx || dy) { move(h, dx, dy, speed, dt); h.moving = true; const foot = Math.floor(h.walk / Math.PI); h.walk += dt * 11; if (h === leader() && Math.floor(h.walk / Math.PI) !== foot) sfx('step'); }
  // 동료가 너무 뒤처지면 곁으로 불러온다
  if (i !== S.active) {
    h.stuck = dist(h, leader()) > 330 ? h.stuck + dt : 0;
    if (h.stuck > 2) { Object.assign(h, nearestWalk(mapNo(), leader().x - 30, leader().y)); h.stuck = 0; }
  }
}

// ── 몬스터 ──
function foeShot(f, tx, ty, speed, dmg, color, r = 8) {
  const d = Math.hypot(tx - f.x, ty - f.y) || 1;
  S.shots.push({ x: f.x, y: f.y, vx: (tx - f.x) / d * speed, vy: (ty - f.y) / d * speed, life: 2.2, dmg, color, r, hit: new Set() });
}
// ── 예고 공격: 바닥의 붉은 표시가 다 차기 전에 벗어나야 한다 ──
const big = f => f.def.ai === 'boss' || f.def.ai === 'mid';
const hazard = o => S.hazards.push({ kind: 'circle', t: 0, seen: [], fx: 9, ...o });
function inZone(h, z) {
  if (z.kind === 'col') return Math.abs(h.x - z.x) < z.w && h.y > z.y0 && h.y < z.y1;
  if (z.kind === 'band') return h.x > z.x0 && h.x < z.x1 && Math.abs(h.y - z.y) < z.w;
  const d = dist(h, z);
  if (z.kind === 'gaze') return d < z.r && facing(h, z) > .1;
  return d < z.r && (z.kind !== 'ring' || d > z.inner);
}
// 각 동작은 시전 시간(초)을 돌려준다. frac 은 맞았을 때 잃는 최대 체력 비율.
const MOVES = {
  slam(f) { // 제 주변 내려찍기: 밖으로 빠진다
    hazard({ x: f.x, y: f.y, r: 170, delay: 1, frac: .45, fx: 4, owner: f });
    return 1;
  },
  charge(f, t) { // 돌진: 줄에서 위아래로 벗어난다
    const end = clamp(t.x + (Math.sign(t.x - f.x) || -1) * 160, 60, MAP_W - 60);
    hazard({ kind: 'band', x: (f.x + end) / 2, x0: Math.min(f.x, end) - 40, x1: Math.max(f.x, end) + 40,
      y: t.y, w: 42, delay: .95, frac: .4, fx: 3, owner: f, moveTo: end });
    return .95;
  },
  rocks(f) { // 원정대 발밑마다 낙석
    for (const h of living()) {
      hazard({ x: h.x, y: h.y, r: 80, delay: .95, frac: .3, fx: 18, owner: f });
      hazard({ ...randomWalk(mapNo(), leader(), 0, 380), r: 70, delay: 1.25, frac: .3, fx: 18, owner: f });
    }
    return .6;
  },
  ring(f) { // 고리 폭발: 보스 품 안이 안전하다
    hazard({ kind: 'ring', x: f.x, y: f.y, r: 380, inner: 115, delay: 1.25, frac: .5, fx: 13, owner: f });
    return 1.25;
  },
  lanes(f, t) { // 가로줄 세 개 중 하나만 비어 있다
    const safe = (Math.random() * 3) | 0;
    [0, 1, 2].filter(i => i !== safe).forEach(i => hazard({ kind: 'band', x: t.x, x0: t.x - 520, x1: t.x + 520,
      y: t.y + (i - 1) * 100, w: 48, delay: 1.3, frac: .45, fx: 9, owner: f }));
    return 1;
  },
  quake(f) { // 내려찍기 다음 고리: 빠졌다가 곧바로 품으로 들어간다
    hazard({ x: f.x, y: f.y, r: 150, delay: .95, frac: .4, fx: 4, owner: f });
    later(f, .95, () => hazard({ kind: 'ring', x: f.x, y: f.y, r: 360, inner: 150, delay: 1, frac: .42, fx: 18, owner: f }));
    return 1.95;
  },
  chase(f, t, pool = false) { // 발밑을 쫓아오는 폭발: 멈추지 말고 달린다
    for (let i = 0; i < 5; i++) later(f, i * .36, () => { const at = t.hp > 0 ? t : leader(); hazard({ x: at.x, y: at.y, r: 68, delay: .8, frac: .26, fx: pool ? 13 : 9, pool, owner: f }); });
    return 1.5;
  },
  venom(f, t) { return MOVES.chase(f, t, true); }, // 터진 자리에 독이 고인다
  burst(f) { // 사방으로 퍼지는 탄막 두 겹: 사이로 빠진다
    for (const k of [0, .5]) later(f, .45 + k * 1.1, () => {
      for (let i = 0; i < 14; i++) { const a = (i + k) / 14 * Math.PI * 2; foeShot(f, f.x + Math.cos(a) * 200, f.y + Math.sin(a) * 200, 230, f.def.dmg * foeDmg() * .6, '#c77dff', 10); }
      sfx('ult');
    });
    return 1.2;
  },
  cross(f, t) { // 십자 베기 두 번: 비스듬히 벗어난다
    for (const s of [0, .95]) later(f, s, () => {
      const at = t.hp > 0 ? t : leader();
      hazard({ kind: 'band', x: at.x, x0: at.x - 420, x1: at.x + 420, y: at.y, w: 38, delay: .95, frac: .36, fx: 3, owner: f });
      hazard({ kind: 'col', x: at.x, y: at.y, y0: at.y - 300, y1: at.y + 300, w: 46, delay: .95, frac: .36, fx: 3, owner: f });
    });
    return 1.9;
  },
  breath(f, t) { // 불의 숨결이 한쪽에서 밀려온다: 막 타오른 자리로 굴러 넘는다
    const way = Math.random() < .5 ? 1 : -1, x = t.x, y = t.y;
    for (let i = 0; i < 7; i++) hazard({ kind: 'col', x: x + way * (i - 3) * 140, y, y0: y - 330, y1: y + 330, w: 70, delay: 1 + i * .3, frac: .42, fx: 9, owner: f });
    return 1.6;
  },
};
const later = (f, t, fn) => S.queue.push({ f, t, fn }); // 이어지는 공격. 시전자가 쓰러지면 사라진다

const PHASES = [.6, .25], RAGE = ['', '격노', '최후의 발악']; // 체력이 이만큼 남으면 공격이 잦아진다
function updateBoss(f, t) {
  const phase = PHASES.filter(p => f.hp <= f.max * p + .5).length;
  if (phase > (f.phase || 0) && (phase === 1 || S.tier)) {
    const more = S.tier ? 5 - phase : save.party.length + 1;
    f.phase = phase; f.enraged = true; f.roar = S.time + 1.4; f.casting = 1; f.special = .4; f.resist = S.time + 4;
    effect(13, f.x, f.y - 50, 420, .8);
    S.banner = { text: `${f.def.name} ${RAGE[phase]}`, t: 2 }; S.shake = .5; S.flash = .3; S.slow = .5; sfx('roar');
    const adds = f.def.ai === 'boss' ? 1 : S.region.foes[0];
    for (let i = 0; i < more; i++) { const p = randomWalk(mapNo(), leader(), 220, 480); S.foes.push(makeFoe(adds, p.x, p.y)); }
  }
  if (f.special > 0) return;
  f.special = [1.3, 1, .8][f.phase || 0];
  const name = nextMove(f);
  f.casting = MOVES[name](f, t);
  if (name === 'rest') return;
  sfx('growl');
}

function updateFoe(f, dt) {
  f.flash -= dt; f.cool -= dt;
  if (f.vx) {
    const x = f.x + f.vx * dt;
    if (walkable(mapNo(), x, f.y)) f.x = x;
    f.vx *= Math.pow(.002, dt); if (Math.abs(f.vx) < 8) f.vx = 0;
  }
  if (f.def.ai !== 'fly' && !walkable(mapNo(), f.x, f.y)) Object.assign(f, nearestWalk(mapNo(), f.x, f.y));
  if (f.poison > 0) {
    f.poison -= dt; f.tick -= dt;
    if (f.tick <= 0) { f.tick = .7; hurtFoe(f, f.venom || 9); }
  }
  if (foeBusy(f, dt)) return;
  if (f.stun > 0) { f.stun -= dt; f.windup = 0; return; }

  let t = null, td = 1e9, near = 1e9;
  for (const h of living()) { const d = dist(f, h), want = d * (has(h, 'taunt') ? .5 : 1); if (want < near) { near = want; td = d; t = h; } }
  if (!t) return;
  const fake = !f.asleep && lured(f);
  if (fake) { t = fake; td = dist(f, t); }
  if (f.asleep) { if (td < 90) { f.asleep = false; say(f.x, f.y - 80, '미믹!', '#f88'); } return; }
  const ai = f.def.ai;
  if (f.thief) { thiefTurn(f, t, td, dt); return; }
  if (!big(f) && !(f.elite && S.room === 'side') && td > 460 && f.hp >= f.max) { // 아직 못 봤으면 제자리 근처를 어슬렁거린다
    f.home ??= { x: f.x, y: f.y };
    if ((f.roam = (f.roam ?? rand(0, 3)) - dt) < -1.4) { f.roam = rand(1, 3.5); f.to = nearestWalk(mapNo(), f.home.x + rand(-90, 90), f.home.y + rand(-60, 60)); }
    if (f.roam < 0 && f.to) { const dx = f.to.x - f.x, dy = f.to.y - f.y; if (Math.hypot(dx, dy) > 8) { face(f, dx, dy); f.walk += dt * 5; move(f, dx, dy, f.def.speed * .45, dt); } }
    return;
  }

  const reach = 30 + 26 * f.def.scale;
  if (f.casting > 0) { f.casting -= dt; return; }
  if (f.act) { if (f.act(dt)) f.act = null; return; }
  face(f, t.x - f.x, big(f) ? 0 : t.y - f.y);
  if (big(f)) { f.special -= dt; updateBoss(f, t); if (f.casting > 0) return; }

  if (f.windup > 0) { // 공격 예고가 끝나는 순간에만 맞는다 → 구르기로 피할 수 있다
    f.windup -= dt;
    if (f.windup <= 0 && dist(f, t) < reach + 14) {
      const open = t.dash <= 0;
      hurtHero(t, f.def.dmg * foeDmg());
      if (open && !big(f) && !t.decoy) QUIRK[f.type]?.hit?.(f, t);
      if (f.affix === 'blood' && t.dash <= 0) { f.hp = Math.min(f.max, f.hp + f.max * .12); say(f.x, f.y - 90 * f.def.scale, '흡혈', '#ff6a8a'); }
    }
    return;
  }
  f.rush = 1;
  if (!big(f) && QUIRK[f.type]?.turn?.(f, t, td, dt)) return;
  f.walk += dt * 8;
  let speed = f.def.speed * f.rush, dx = t.x - f.x, dy = t.y - f.y;

  if (ai === 'shoot' || ai === 'summon') {
    if (f.cool <= 0) {
      f.cool = 2.2;
      foeShot(f, t.x, t.y, 260, f.def.dmg * foeDmg(), '#ff6fd8');
    }
    if (ai === 'summon') {
      f.special -= dt;
      if (f.special <= 0 && S.foes.filter(o => o.hp > 0 && o.type === 6).length < 4) {
        f.special = 7;
        const p = nearestWalk(mapNo(), f.x - 60, f.y + 30);
        S.foes.push(makeFoe(6, p.x, p.y));
        effect(13, p.x, p.y, 120);
      }
    }
    if (td < 180) { dx = -dx; dy = -dy; } else if (td < 280) return;
    else [dx, dy] = pathDir(mapNo(), f, t); // 벽 뒤에 걸리지 않게 돌아온다
  } else {
    if (td < reach) {
      if (f.cool <= 0 && (big(f) || mayStrike(f))) { f.cool = 1.5 - .1 * S.tier; f.windup = .4; }
      return;
    }
    if (ai === 'charge') {
      f.charge -= dt;
      if (f.charge <= -2 && td < 260) f.charge = .5;
      if (f.charge > 0) speed *= 2.4;
    }
    if (ai === 'fly') dy += Math.sin(S.time * 5 + f.walk) * 60;
    else [dx, dy] = pathDir(mapNo(), f, t);
  }
  move(f, dx, dy, speed, dt);
}

// 마을로 돌아온다. 처음 정복했다면 이야기를 듣고, 새 동료가 있으면 맞이한다
function leaveRun() {
  const chapter = S.first ? CHAPTERS[S.regionId].clear : null, ending = S.first && (S.region.dragon ? ENDING : S.region.whale ? MOONRISE : null);
  enterTown(here().front);
  const recruitNow = () => { if (save.offer) openPanel('camp'); };
  const after = () => { if (chapter) talk(chapter, recruitNow); else recruitNow(); };
  if (ending) playFilm(ending, after); else after();
}

// ── 지역마다 다른 함정 ──
const TRAPS = {
  rocks: [4.5, me => { for (let i = 0; i < 4; i++) hazard({ ...(i ? randomWalk(mapNo(), me, 0, 380) : { x: me.x, y: me.y }), r: 62, delay: 1.2, frac: .16, fx: 18 }); }],
  hands: [4, me => hazard({ x: me.x, y: me.y, r: 74, delay: .9, frac: .2, fx: 13 })],
  poison: [5, me => { for (let i = 0; i < 2; i++) hazard({ ...(i ? randomWalk(mapNo(), me, 0, 380) : { x: me.x, y: me.y }), r: 80, delay: 1.2, frac: .08, fx: 13, pool: true }); }],
  arrows: [5, me => hazard({ kind: 'band', x: me.x, x0: 0, x1: MAP_W, y: me.y, w: 34, delay: 1.1, frac: .22, fx: 3 })],
  fire: [3.5, me => { for (let i = 0; i < 3; i++) hazard({ ...(i ? randomWalk(mapNo(), me, 0, 380) : { x: me.x, y: me.y }), r: 66, delay: 1, frac: .18, fx: 9 }); }],
  gust: [7, me => { const way = Math.random() < .5 ? -1 : 1; blow({ hp: 1 }, way, 6, 1.5, .9); say(me.x, me.y - 120, way > 0 ? '바람이 분다 ▶' : '◀ 바람이 분다', '#d8f0ff', 18); }], // 다치지는 않지만 옆으로 밀린다
  frost: [6, me => { for (let i = 0; i < 2; i++) hazard({ ...(i ? randomWalk(mapNo(), me, 0, 380) : { x: me.x, y: me.y }), r: 80, delay: 1.3, frac: .1, web: 1, fx: 10 }); }], // 발밑이 얼어붙는다
  sand: [5.5, me => { for (let i = 0; i < 2; i++) hazard({ ...(i ? randomWalk(mapNo(), me, 0, 380) : { x: me.x, y: me.y }), r: 78, delay: 1.3, frac: .1, web: 1, fx: 18 }); }], // 천장에서 쏟아지는 모래. 발이 묻힌다
  steam: [4.5, me => { for (let i = 0; i < 3; i++) hazard({ ...(i ? randomWalk(mapNo(), me, 0, 380) : { x: me.x, y: me.y }), r: 66, delay: 1.2, frac: .13, fx: 9 }); }], // 바닥 틈으로 솟는 증기
  current: [5.5, me => hazard({ kind: 'col', x: me.x, y: me.y, y0: 0, y1: MAP_H, w: 44, delay: 1.3, frac: .14, fx: 10 })], // 위아래로 지나가는 해류
  tide: [5.5, me => hazard({ kind: 'band', x: MAP_W / 2, x0: 0, x1: MAP_W, y: me.y, w: 44, delay: 1.3, frac: .14, fx: 10 })],
};
function updateTerrain(dt) {
  const storm = ruled('storm') && !isLit(), trap = TRAPS[S.region.trap || (storm && 'rocks')];
  if (trap && (storm || S.foes.some(f => !f.asleep)) && (S.trapTimer -= dt) <= 0) { S.trapTimer = trap[0] * (storm ? .5 : 1); trap[1](leader()); }
  const lava = theMap().lava;
  for (const h of living()) {
    const inPool = S.pools.some(p => dist(h, p) < p.r), inLava = inAny(h.x, h.y, lava);
    h.burn = inPool || inLava ? (h.burn || 0) + dt : 0;
    if (h.burn >= .6) { h.burn = 0; hurtHero(h, h.max * (inLava ? .07 : .04)); }
  }
  for (const p of S.pools) p.t -= dt;
  S.pools = S.pools.filter(p => p.t > 0);
}
function follow(k) {
  const me = leader(), [x, y] = camAt(me.x, me.y - 30);
  S.camx += (x - S.camx) * k; S.camy += (y - S.camy) * k;
}

// ── 한 프레임 ──
function update(dt) {
  if (!S) return;
  if (S.over) {
    S.over.t += dt;
    if (S.over.t > 1) {
      if (pressed.has('Enter') || pressed.has('Escape') || (S.over.won && pressed.has('KeyR'))) leaveRun();
      else if (pressed.has('KeyR') && !S.night) retry();
    }
    return;
  }
  if (S.scene) { updateScene(dt); return; }
  if (pressed.has('KeyB')) return openField();
  if (S.camp) return updateCamp(dt);
  if (S.dawnIn > 0 && (S.dawnIn -= dt) <= 0) return pitchFire();
  if (pressed.has('Escape')) { openPause(); return; }
  if (S.choice) {
    S.choice.t += dt;
    const n = ['Digit1', 'Digit2', 'Digit3'].findIndex(k => pressed.has(k));
    if (n >= 0) choose(n);
    return;
  }
  if (S.cut && (S.cut.t += dt) >= S.cut.dur) S.cut = null;
  if (S.freeze > 0) { // 타격 순간 잠깐 멈춘다. 이때 누른 키는 버리지 않는다
    S.freeze -= dt;
    return 'frozen';
  }
  if (S.slow > 0) { S.slow -= dt; dt *= .28; }
  S.time += dt; S.roomTime += dt; S.shake -= dt; S.flash -= dt; S.card += dt;
  S.hits.t -= dt; S.hits.pop -= dt; S.zoom += (1 - S.zoom) * Math.min(1, dt * 5);
  for (const w of S.waves) w.t += dt;
  S.waves = S.waves.filter(w => w.t < 1.5);
  for (const b of S.beams) b.t += dt;
  S.beams = S.beams.filter(b => b.t < 4);
  for (const p of S.sparks) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 700 * dt; }
  S.sparks = S.sparks.filter(p => p.t > 0);
  for (const c of S.corpses) { c.t -= dt; c.x += c.vx * dt; c.z += c.vy * dt; c.vy += 1100 * dt; c.spin += c.vx * dt * .03; }
  S.corpses = S.corpses.filter(c => c.t > 0); S.banner.t -= dt;

  if (pressed.has('Digit1')) switchTo(0);
  if (pressed.has('Digit2')) switchTo(1);
  if (pressed.has('Digit3')) switchTo(2);

  S.party.forEach((h, i) => updateHero(h, i, dt));
  if (S.scene) return; // 이번 프레임에 드래곤이 쓰러졌다
  const slow = dt * FOE_TIME(); // 종이 한 장으로 피하면 적의 시간만 느려진다
  for (const f of S.foes) if (f.hp > 0 && !f.drag) updateFoe(f, slow);
  S.foes = S.foes.filter(f => f.hp > 0);

  // 서로 겹치지 않게 밀어내기
  for (let i = 0; i < S.foes.length; i++) for (let j = i + 1; j < S.foes.length; j++) {
    const a = S.foes[i], b = S.foes[j];
    if (a.asleep || b.asleep || Math.abs(a.x - b.x) > 40 || Math.abs(a.y - b.y) > 20) continue;
    const push = (a.x < b.x ? -1 : 1) * 30 * dt;
    a.x += push; b.x -= push;
  }

  for (const p of S.shots) {
    if (p.home?.hp > 0) { const a = Math.atan2(p.home.y - p.y, p.home.x - p.x), v = Math.hypot(p.vx, p.vy), k = Math.min(1, dt * 2.6); p.vx += (Math.cos(a) * v - p.vx) * k; p.vy += (Math.sin(a) * v - p.vy) * k; }
    const pt = p.mine ? dt : slow;
    p.x += p.vx * pt; p.y += p.vy * pt; p.life -= pt;
    if (p.mine) {
      for (const f of S.foes) {
        if (p.life <= 0 || f.hp <= 0 || f.veil > 0 || p.hit.has(f) || dist(p, f) > p.r + 24 * f.def.scale) continue;
        p.hit.add(f);
        if (p.skill) applySkill(f, p.dmg, p.skill, p.owner, p.ult); else { hurtFoe(f, p.dmg, p.owner, false, p.heavy); if (!p.extra) onBasicHit(p.owner, f); }
        if (!p.pierce) p.life = 0;
      }
    } else {
      for (const h of living()) {
        if (p.life > 0 && !p.mine && h.dash > 0 && dist(p, h) < p.r + 26) onDodge(h, p);
        if (p.life > 0 && !p.mine && h.dash <= 0 && dist(p, h) < p.r + 18) { hurtHero(h, p.dmg); if (p.web) h.web = p.web; if (p.pull?.hp > 0) reel(h, p.pull); p.life = 0; }
      }
    }
  }
  S.shots = S.shots.filter(p => p.life > 0);

  for (const z of S.hazards) {
    z.t += slow;
    if (z.t >= z.delay) {
      if (z.pool) S.pools.push({ x: z.x, y: z.y, r: z.r, t: 5 });
      if (z.kind === 'col') for (let y = z.y0 + 50; y < z.y1; y += 110) effect(z.fx, z.x, y - 30, 170);
      else if (z.kind === 'band') for (let x = z.x0 + 60; x < z.x1; x += 140) effect(z.fx, x, z.y - 30, 170);
      else effect(z.fx, z.x, z.y - 30, Math.min(z.r, 220) * 2.2);
      for (const h of living()) if (inZone(h, z)) { const open = h.dash <= 0; hurtHero(h, z.dmg ?? h.max * z.frac * hazardScale()); if (z.web && open) h.web = z.web; }
      if (z.both) for (const f of within(z.x, z.y, z.r * .8)) if (f !== z.owner && !big(f)) hurtFoe(f, z.both);
      z.then?.();
      if (z.moveTo !== undefined && z.owner.hp > 0) Object.assign(z.owner, nearestWalk(mapNo(), z.moveTo, z.y));
      S.shake = .25;
      sfx('boom');
    }
  }
  S.hazards = S.hazards.filter(z => z.t < z.delay && !(z.owner && !big(z.owner) && (z.owner.hp <= 0 || z.owner.stun > 0))); // 작은 적은 쓰러뜨리거나 기절시키면 공격이 끊긴다
  for (const q of S.queue) if ((q.t -= slow) <= 0 && q.f.hp > 0) q.fn();
  S.queue = S.queue.filter(q => q.t > 0 && q.f.hp > 0);

  updateStrikes(dt);
  updateBoons(dt);
  updateFlames(dt);
  updateTerrain(dt);
  updateRoad(dt);
  updateLamp(dt);
  updateTales(dt);
  updateProps();

  for (const a of S.arcs) a.t += dt;
  S.arcs = S.arcs.filter(a => a.t < a.dur);
  for (const e of S.fx) e.t += dt;
  S.fx = S.fx.filter(e => e.t < e.dur);
  for (const t of S.texts) { t.t -= dt; t.y -= 30 * dt; }
  S.texts = S.texts.filter(t => t.t > 0);

  reveal(S.fog[S.room] ??= newFog(), leader().x, leader().y);
  updatePortals();
  follow(Math.min(1, dt * 6));
}

function updateLamp(dt) {
  if (S.offerIn > 0 && (S.offerIn -= dt) <= 0) return offer(); // 불빛이 번지는 것을 본 다음 축복을 고른다
  if (S.room === 'side' || isLit()) return;
  const m = mapNo(), lamp = spot('lamp');
  const g = S.room === ROOMS - 1 && S.region.guardian && nightGuard(S.region.guardian);
  if (g && !S.midSpawned && (S.roomTime > 25 || dist(leader(), lamp) < 380)) {
    S.midSpawned = true;
    const p = nearestWalk(m, ...theMap().out);
    S.mid = makeFoe(g.type ?? g.row, p.x, p.y, { ...g, hp: g.hp * GUARDIAN_HP * bossHp() * (S.tier || save.party.length > 1 ? .5 + .25 * save.party.length : .5), ai: 'mid' });
    tuneBoss(S.mid);
    S.foes.push(S.mid);
    bossScene(S.mid, S.regionId);
    return;
  }
  if (S.mid?.hp > 0) return;
  if (!S.task) return;
  if (updateTask(dt)) {
    S.task = null; S.progress = 0; S.waveTimer = 0; S.lit++; S.armed = false;
    effect(19, lamp.x, lamp.y - 80, 520, .9);
    S.waves.push({ x: lamp.x, y: lamp.y, t: 0 }); S.slow = .6; S.flash = .45;
    for (const f of S.foes) { effect(6, f.x, f.y - 30, 110); if (f.hp > 0) { save.stats.kills++; reward(f); } } // 빛에 타 사라진 적도 쓰러뜨린 셈이다
    S.foes = []; S.strikes = []; S.hazards = []; S.pools = []; S.queue = [];
    strengthen(); relicLamp();
    say(lamp.x, lamp.y - 160, '등불이 켜졌다! 원정대 회복, 힘 +8%', '#ffe08a');
    sfx('lamp');
    if (!(S.region.dragon && S.lit >= ROOMS)) payRoad(); // 드래곤에게 건 보상은 이긴 다음에
    if (S.lit < ROOMS || S.region.dragon) S.offerIn = 1.1; else advance();
  }
}

function offer() {
  if (!lampBoon()) return advance();
  const list = boonOffer();
  if (!list.length) { addForce(); S.more = false; return advance(); }
  S.choice = { list, t: 0 };
  keys.clear();
}
function choose(n) {
  if (!S.choice || S.choice.t < .6) return; // 전투 중 누르던 키로 바로 넘어가지 않게
  const b = S.choice.list[n], { kind, free } = S.choice;
  if (!b) return;
  S.choice = null;
  if (kind === 'road') return takeRoad(b);
  sfx('bless');
  takeBoon(b);
  if (S.more && !free) { S.more = false; const list = boonOffer(); if (list.length) { S.choice = { list, t: 0 }; return; } }
  if (!free) advance();
  if (S.resonance) { if (!S.scene && !S.over) S.banner = { text: `공명 — ${S.resonance}`, t: 3.6 }; S.resonance = null; }
}
const CARD_H = 266, CARD_GAP = 14;
const cardX = n => stacked() ? VW / 2 - 110 : VW / 2 - 345 + n * 235;
const cardY = (n = 0) => stacked() ? Math.max(104, (VH - 900) / 2) + n * (CARD_H + CARD_GAP) : VH / 2 - 130;
const cardEnd = () => cardY(2) + CARD_H;
const cardAt = (x, y) => [0, 1, 2].find(i => x >= cardX(i) && x <= cardX(i) + 220 && y >= cardY(i) && y <= cardY(i) + CARD_H);
// 터치에서는 잘못 누르기 쉬우므로 한 번 누르면 들리고, 같은 것을 다시 누르면 고른다. box: 고른 자리를 적어 둘 곳
function tapTwice(box, n) {
  if (!touchOn || box.lift === n) return true;
  box.lift = n; sfx('ui');
  return false;
}
function liftMark(x, y, w, h) { // 들린 카드의 테두리와 안내
  ctx.save(); ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 3; rr(ctx, x - 3, y - 3, w + 6, h + 6, 7); ctx.stroke(); ctx.restore();
  hint(autoOn() ? '오토가 고른 것' : '한 번 더 눌러 고르기', x + w / 2, y + h - 16, 13);
}
function drawChoice() {
  if (S.choice.kind === 'road') return drawRoads();
  ctx.fillStyle = 'rgba(4,4,10,.78)'; ctx.fillRect(0, 0, VW, VH);
  const y = cardY();
  goldText('등불의 축복', VW / 2, y - 48, 36);
  text('이번 원정 동안 싸우는 방식을 하나 고르세요', VW / 2, y - 20, 13, PARCH);
  S.choice.list.forEach((b, n) => {
    const x = cardX(n), rise = Math.max(0, .35 - S.choice.t + n * .07) * 60;
    ctx.globalAlpha = clamp(1 - rise / 25, 0, 1);
    const mate = blessed(b.pair), cx = x + 110, lift = S.choice.lift === n, cy = cardY(n) + rise - (lift ? 7 : 0);
    slab(x, cy, 220, CARD_H, { hot: true, gems: true });
    ctx.globalCompositeOperation = 'lighter'; glow(cx, cy + 62, 74, mate ? '#5ad0ff' : '#ffb04a', .6 + .15 * Math.sin(S.choice.t * 4 + n)); ctx.globalCompositeOperation = 'source-over';
    drawEffect(b.fx, cx, cy + 62, 112, 1);
    fit(b.name, cx, cy + 134, 20, '#ffe9a8', 'center', 196, TITLE);
    b.desc.forEach((line, i) => fit(line, cx, cy + 160 + i * 19, 13, PARCH, 'center', 200));
    if (mate) { fit(`${withAnd(boonOf(b.pair).name)} 공명`, cx, cy + 205, 12, '#8ff0ff', 'center', 200); fit(b.echo, cx, cy + 222, 12, '#c8f4ff', 'center', 204); }
    else if (S.party.length > 1 || !boonOf(b.pair).party) fit(`짝: ${boonOf(b.pair).name}`, cx, cy + 213, 12, '#948e7e', 'center', 200);
    keycap(cx, cy + 246, String(n + 1));
    if (lift) liftMark(x, cy, 220, CARD_H);
    ctx.globalAlpha = 1;
  });
  text(touchOn ? '카드를 눌러 고르기' : '숫자 키 또는 클릭', VW / 2, cardEnd() + 30, 12, '#b8b2a0');
}

// ── 그리기 ──
function ellipse(x, y, rx, ry, fill, stroke) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, 7);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}
function bar(x, y, w, ratio, color, h = 5) {
  ctx.fillStyle = '#000a'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = color; ctx.fillRect(x, y, w * clamp(ratio, 0, 1), h);
}
function drawLampUi() { // 등불 위의 진행 표시
  if (!['hold', 'boss'].includes(S.task?.kind) || S.room === 'side' || isLit() || Math.abs(spot('lamp').x - S.camx - worldW() / 2) > worldW() / 2 + 20 || Math.abs(spot('lamp').y - 60 - S.camy - worldH() / 2) > worldH() / 2 + 60) return;
  const x = clamp(spot('lamp').x, S.camx + 115, S.camx + worldW() - 115), y = Math.max(spot('lamp').y, S.camy + (stacked() ? 395 : narrow() ? 300 : 190) + (S.mid?.hp > 0 ? 160 : 110)); // 위쪽 UI 밑으로 가려지지 않게
  gauge(x - 48, y - 152, 96, 8, S.progress / LIGHT_TIME, GOLDC);
  hint(S.mid?.hp > 0 ? '수호자를 먼저 쓰러뜨리세요' : S.progress > 0 ? '등불을 켜는 중' : '원 안에 서서 등불 켜기', x, y - 164, 12);
}

function drawZone(z) {
  const k = clamp(z.t / z.delay, 0, 1), far = z.kind === 'col' && z.delay - z.t > .95; // 아직 차례가 먼 숨결은 흐리게
  ctx.globalAlpha = far ? .35 : 1;
  ctx.fillStyle = 'rgba(255,40,20,.26)'; ctx.strokeStyle = k > .75 ? '#ffd0a0' : '#ff6a4a'; ctx.lineWidth = 2.5;
  if (z.kind === 'col') {
    ctx.fillRect(z.x - z.w, z.y0, z.w * 2, z.y1 - z.y0);
    ctx.strokeRect(z.x - z.w, z.y0, z.w * 2, z.y1 - z.y0);
    ctx.fillRect(z.x - z.w * k, z.y0, z.w * 2 * k, z.y1 - z.y0);
    ctx.globalAlpha = 1;
    return;
  }
  if (z.kind === 'band') {
    ctx.fillRect(z.x0, z.y - z.w, z.x1 - z.x0, z.w * 2);
    ctx.strokeRect(z.x0, z.y - z.w, z.x1 - z.x0, z.w * 2);
    ctx.fillRect(z.x0, z.y - z.w * k, z.x1 - z.x0, z.w * 2 * k);
    return;
  }
  if (z.kind === 'gaze') { // 퍼져 나가는 시선
    for (let i = 0; i < 3; i++) ellipse(z.x, z.y, z.r * ((k + i / 3) % 1), z.r / 1.6 * ((k + i / 3) % 1), null, 'rgba(216,160,255,.8)');
    ellipse(z.x, z.y, z.r, z.r / 1.6, `rgba(150,60,220,${.08 + .22 * k})`, '#d8a0ff');
    return;
  }
  ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, z.r / 1.6, 0, 0, 7);
  if (z.kind === 'ring') {
    ctx.ellipse(z.x, z.y, z.inner, z.inner / 1.6, 0, 7, 0, true);
    ctx.fillStyle = `rgba(255,50,30,${.15 + .4 * k})`;
    ctx.fill(); ctx.stroke();
    ellipse(z.x, z.y, z.inner, z.inner / 1.6, null, '#8f8');
    return;
  }
  ctx.fill(); ctx.stroke();
  ellipse(z.x, z.y, z.r * k, z.r / 1.6 * k, 'rgba(255,90,40,.4)');
}

// 등불을 켜기 전에는 어둡고, 켜면 방이 환해진다
function darkness() {
  const holes = [], lit = isLit();
  for (const h of living()) holes.push([h.x, h.y - 35, h === leader() ? 250 : 150, .95]);
  if (S.room !== 'side') holes.push([spot('lamp').x, spot('lamp').y - 60, 120 + 16 * S.progress, .9]);
  for (const [x, y, r, , p] of AIR[mapNo()].lights || []) holes.push([x, y, r, p * 1.4]);
  for (const p of portals()) holes.push([p.x, p.y, 90, .9]);
  for (const e of S.fx) holes.push([e.x, e.y, e.size * .8, 1 - e.t / e.dur]);
  if (S.mid?.hp > 0) holes.push([S.mid.x, S.mid.y - 60, 180, .7]);
  if (S.boss) holes.push([S.boss.x, S.boss.y - 100, 230, .7]);
  const dark = ruled('dark') && !lit; if (dark) holes.forEach((h, i) => { if (i < living().length) h[2] *= .78; });
  drawDark(S.camx, S.camy, lit ? '#0a0a20' : '#0a1038', (lit ? .03 : S.room === 'side' ? .28 : .34 - .24 * S.progress / LIGHT_TIME) * (DAYLIGHT.has(mapNo()) ? .55 : 1) * (dark ? 2.1 : 1), holes);
}

function drawPortals() {
  for (const p of portals()) {
    const c = p.hidden ? '#b070ff' : '#60d0ff', t = S.time;
    glow(p.x, p.y, 52, '#000', .5, .5);
    ctx.globalCompositeOperation = 'lighter';
    glow(p.x, p.y, 58 + Math.sin(t * 4) * 5, c, .8, .55);
    glow(p.x, p.y - 46, 34, c, .35, 2.1);
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = c; ctx.globalAlpha = .85 - i * .22; ctx.lineWidth = 2.5 - i * .6;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 36 - i * 9, 21 - i * 5.5, 0, t * (2 + i) * (i % 2 ? -1 : 1), t * (2 + i) * (i % 2 ? -1 : 1) + 4.6); ctx.stroke();
    }
    for (let i = 0; i < 9; i++) { const q = (t * .6 + i / 9) % 1; glow(p.x + Math.cos(i * 2.4 + t) * 26 * (1 - q * .5), p.y - q * 92, 5 * (1 - q) + 1.5, c, 1 - q); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
}

// 화면 밖의 목표를 가장자리 화살표로 알려 준다
function drawPointer() {
  if (S.over || S.choice) return;
  const goals = S.room !== 'side' && !isLit() ? taskGoals() : [...portals(), ...propsHere().filter(p => p.kind === 'tale').map(p => ({ x: p.x, y: p.y, label: taleOf(p.tale).label }))];
  for (const p of goals) {
    const x = (p.x - S.camx) * Z, y = (p.y - S.camy) * Z, top = 150, low = VH - (stacked() ? (padHigh() + 24) * unit() : 150);
    if (x > 30 && x < VW - (y < 250 ? 260 : 30) && y > 40 && y < VH - 120 && !underPad(x, y)) continue; // 단추에 가린 목표도 화살표로 알린다
    let ex = clamp(x, 70, VW - 70); const ey = clamp(y, x > VW - 300 ? 290 : top, low);
    if (touchOn && ey > VH - 240 * unit() * padScale()) { const w = 200 * unit() * padScale(), s = 180 * unit(); ex = leftHand() ? clamp(ex, w, VW - s) : clamp(ex, s, VW - w); } // 단추와 스틱에 가리지 않게
    const a = Math.atan2(y - ey || y - VH / 2, x - ex || x - VW / 2);
    ctx.save(); ctx.translate(ex, ey);
    glow(0, 0, 34, '#000', .7); gem(ctx, 0, 0, 9, '#c8323a'); ctx.rotate(a);
    ctx.fillStyle = '#ffd56a'; ctx.strokeStyle = '#1a1208'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(30 + Math.sin(S.time * 6) * 3, 0); ctx.lineTo(15, -9); ctx.lineTo(15, 9); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
    hint(p.label, ex, ey - 22, 11);
  }
}

const fxFlash = (u, t) => u > 0 ? Math.min(1, u * t) : 0;
function drawHero(h) {
  const me = h === leader(), [ax, ay] = aim(h);
  if (h.hp <= 0) return drawUnit('heroes', h.def.row, h.x, h.y - 8, 1.05, { dir: 0, rot: 1.45, alpha: .5, still: true, shadow: false });
  // 발밑 표시
  ctx.globalCompositeOperation = 'lighter'; glow(h.x, h.y, me ? 40 : 28, me ? '#ffb84a' : '#4a90ff', me ? .5 : .28, .5); ctx.globalCompositeOperation = 'source-over';
  if (me) ellipse(h.x, h.y, 27 + Math.sin(S.time * 4), 11, null, 'rgba(255,214,110,.85)');
  const k = h.swing > 0 ? clamp(1 - h.swing / h.swingT, 0, 1) : 1, hit = Math.sin(Math.min(1, k) * Math.PI), push = h.swing > 0 ? (k < .25 ? -6 : 13 * hit) : 0;
  const turn = ax || (h.side || 1) * .5;
  const drawn = h.swing > 0 && ANIMATED.has(h.def.row) && h.dir !== 1; // 공격 그림이 있으면 몸을 비틀지 않는다
  if (h.dash > 0) for (let i = 3; i > 0; i--) drawUnit('heroes', h.def.row, h.x - ax * i * 17, h.y - ay * i * 12, 1.05, { dir: h.dir, walk: h.walk, alpha: .34 - i * .08, flash: 1, flashColor: '#7ac8ff', shadow: false });
  drawUnit('heroes', h.def.row, h.x + ax * push, h.y + ay * push * .7, 1.05, { dir: h.dir, walk: h.moving ? h.walk : null, time: S.time, seed: h.id * 1.7, gleam: gleamOf(h.id),
    attack: drawn ? k : null, mirror: h.dir === 0 && h.side < 0,
    rot: drawn ? 0 : h.swing > 0 ? turn * (k < .25 ? -.16 : .2 * hit) : h.dash > 0 ? ax * .22 : h.hurt > 0 ? -ax * .14 : 0,
    sx: h.swing > 0 && !drawn ? 1 + .07 * hit : 1, sy: h.swing > 0 && !drawn ? 1 - .05 * hit : 1, flash: fxFlash(h.hurt, 3), flashColor: '#ff5040', alpha: h.dash > 0 ? .8 : 1 });
}
function drawFoe(f) {
  const sc = f.def.scale * (f.def.ai === 'boss' ? 1 : .95), row = f.def.sheet ? -1 : f.def.row, fly = f.def.ai === 'fly' || row === 16 || f.def.ghost, slime = row === 0, pale = row === 12 || f.def.ghost; // row: 달온의 몬스터는 행 번호가 겹치므로 따로 본다
  const t = S.time * 1 + f.walk * .2, wind = f.windup > 0 || f.tell > 0 || (f.casting > 0 && !(f.open > S.time)), weary = f.tired > 0 || f.open > S.time, hop = slime ? Math.abs(Math.sin(f.walk * .55)) : 0;
  if (f.sky) return; // 하늘에 있다
  if (f.elite || big(f)) { ctx.globalCompositeOperation = 'lighter'; glow(f.x, f.y, 60 * sc, f.elite ? AFFIXES[f.affix][1] : '#a030e0', .4 + .1 * Math.sin(t * 4), .5); ctx.globalCompositeOperation = 'source-over'; }
  const flap = fly ? Math.sin(S.time * (pale ? 3 : 11) + (f.seed ??= Math.random() * 6)) : 0;
  const walking = !wind && !f.asleep && f.stun <= 0 && f.lastX !== undefined && Math.hypot(f.x - f.lastX, f.y - f.lastY) > .15;
  f.lastX = f.x; f.lastY = f.y;
  drawUnit(f.def.sheet || 'monsters', f.def.row, f.x + (wind ? Math.sin(S.time * 55) * 1.6 : 0), f.y, sc, { dir: f.asleep || shutIn(f) ? 1 : f.dir, walk: walking ? f.walk * .9 : null, time: S.time, seed: f.seed ??= Math.random() * 6,
    lift: (fly ? 20 + flap * 6 : hop * 13) + (f.drop || 0) * 520 + liftOf(f), sx: fly ? 1 + flap * .07 : slime ? 1.1 - hop * .2 : wind ? 1.05 : 1, sy: fly ? 1 - flap * .05 : slime ? .9 + hop * .22 : wind ? .95 : 1,
    rot: f.down > 0 ? 1.45 : weary ? .1 * Math.sin(S.time * 5) : f.vx ? clamp(f.vx / 1600, -.2, .2) : wind ? (f.dir === 2 ? .1 : -.1) : 0, alpha: (pale ? .82 : 1) * (f.fade ?? 1) * (f.veil > 0 ? .18 : 1), still: f.asleep || f.stone > 0 || f.down > 0,
    flash: f.stone > 0 ? .7 : f.counter > S.time ? .35 + .2 * Math.sin(S.time * 14) : f.flash > 0 ? (big(f) ? .35 : .6) : f.enraged ? .12 + .1 * Math.sin(S.time * 8) : wind ? .25 + .2 * Math.sin(S.time * 30) : 0, flashColor: f.stone > 0 ? '#8a909c' : f.counter > S.time ? '#ffd56a' : f.flash > 0 ? '#fff' : '#ff3020' });
}

function draw() {
  if (!S) return;
  if (S.camp) return drawCamp();
  const t = S.time, m = mapNo(), cx = Math.round(S.camx * Z * R) / (Z * R), cy = Math.round(S.camy * Z * R) / (Z * R);
  ctx.setTransform(R, 0, 0, R, 0, 0); ctx.imageSmoothingQuality = 'low';
  ctx.fillStyle = '#05060c'; ctx.fillRect(0, 0, VW, VH);
  ctx.save();
  const jolt = S.shake > 0 && volume.shake ? 4 + 6 * Math.min(1, S.shake) : 0, sx = rand(-jolt, jolt), sy = rand(-jolt, jolt);
  if (S.zoom > 1.002) { ctx.translate(VW / 2, VH / 2); ctx.scale(S.zoom, S.zoom); ctx.translate(-VW / 2, -VH / 2); }
  const world = () => { ctx.scale(Z, Z); ctx.translate(-cx + sx, -cy + sy); };
  ctx.save(); world();
  drawMap(m);
  drawGround(m, t);
  if (S.room !== 'side' && !isLit() && (S.task?.held || ['hold', 'boss'].includes(S.task?.kind))) { // 등불을 켤 수 있는 원
    const { x, y } = spot('lamp');
    ctx.globalCompositeOperation = 'lighter'; glow(x, y, 145, '#ffb040', .16 + .2 * S.progress / LIGHT_TIME, .62); ctx.globalCompositeOperation = 'source-over';
    ctx.setLineDash([14, 9]); ctx.lineDashOffset = -t * 18; ellipse(x, y, 130, 81, null, 'rgba(255,214,120,.8)'); ctx.setLineDash([]);
  }
  drawPortals();
  for (const p of S.pools) { ellipse(p.x, p.y, p.r, p.r / 1.6, `rgba(70,170,50,${.35 * Math.min(1, p.t)})`, `rgba(170,255,120,${.5 * Math.min(1, p.t)})`); for (let i = 0; i < 5; i++) { const q = (t * .9 + i * .37) % 1; ellipse(p.x + Math.cos(i * 2.5) * p.r * .6, p.y + Math.sin(i * 2.5) * p.r * .34 - q * 8, 5 * q + 1, 4 * q + 1, null, `rgba(200,255,150,${(1 - q) * .8})`); } }
  drawFlames(t);
  drawRiddle(); drawStorm(t);
  S.hazards.forEach(drawZone);

  const here = propsHere(), units = frontItems(m);
  for (const f of S.foes) units.push({ y: f.y, draw: () => shrouded(f) || drawFoe(f) });
  if (['death', 'moon'].includes(S.scene?.kind) && !S.foes.includes(S.scene.foe)) units.push({ y: S.scene.foe.y, draw: () => drawFoe(S.scene.foe) });
  for (const h of S.party) units.push({ y: h.hp > 0 ? h.y : h.y - 20, draw: () => { drawHero(h); drawMods(h, t); } });
  if (S.room !== 'side') units.push({ y: spot('lamp').y, draw: () => drawLantern(spot('lamp').x, spot('lamp').y, 1, isLit(), t) });
  drawTask(units);
  drawBoons(units);
  drawAltars(units); drawPet(units);
  for (const p of here) units.push({ y: p.y, draw: () => {
    if (p.kind === 'tale') drawTale(p);
    else if (p.kind === 'npc') drawUnit(PEOPLE[p.who][2], PEOPLE[p.who][1], p.x, p.y, 1, { dir: 0, time: t });
    else if (p.kind === 'chest') { ctx.globalCompositeOperation = 'lighter'; glow(p.x, p.y - 10, 75, '#ffb84a', .45 + .15 * Math.sin(t * 3), .8); ctx.globalCompositeOperation = 'source-over'; drawUnit('monsters', 9, p.x, p.y, .95, { dir: 1, still: true }); }
    else { const b = Math.sin(t * 3 + p.x) * 4; glow(p.x, p.y, 16, '#000', .5, .4); ctx.globalCompositeOperation = 'lighter'; glow(p.x, p.y - 16 + b, 32, '#7affb0', .7); ctx.globalCompositeOperation = 'source-over'; gem(ctx, p.x, p.y - 16 + b, 6.5, '#3ad07a'); }
  } });
  units.sort((a, b) => a.y - b.y).forEach(u => u.draw());

  for (const c of S.corpses) {
    ctx.save(); ctx.translate(c.x, c.y + c.z - 30); ctx.rotate(c.spin); ctx.translate(0, 30);
    drawUnit(c.def.sheet || 'monsters', c.def.row, 0, 0, c.def.scale, { dir: c.dir, alpha: Math.min(1, c.t * 2), still: true, shadow: false, flash: .35 });
    ctx.restore();
  }
  ctx.restore();

  darkness();
  ctx.save(); world();
  for (const f of S.foes) if (shrouded(f)) drawEyes(f);
  drawAir(m, t); drawWave(); drawBeams();
  ctx.globalAlpha = .55; S.hazards.forEach(drawZone); ctx.globalAlpha = 1;
  S.arcs.forEach(drawArc); drawBolts();

  for (const p of S.shots) {
    const x = p.x, y = p.y - 35;
    if (p.fx !== undefined) { drawEffect(p.fx, x, y, p.size, 1, p.flip); continue; }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 5; i > 0; i--) glow(x - p.vx * i * .011, y - p.vy * i * .011, p.r * (2.3 - i * .3), p.color, .5 - i * .08);
    glow(x, y, p.r * 3.2, p.color, .9); glow(x, y, p.r * 1.3, '#ffffff', 1);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalCompositeOperation = 'screen';
  for (const e of S.fx) {
    const k = e.t / e.dur;
    glow(e.x, e.y, e.size * .55, '#ffcf8a', .35 * (1 - k));
    drawEffect(e.fx, e.x, e.y, e.size * (.75 + k * .35), 1 - k * k, e.flip);
  }
  ctx.globalCompositeOperation = 'lighter';
  for (const p of S.sparks) { const n = Math.hypot(p.vx, p.vy) || 1, l = Math.min(13, n * .035); ctx.globalAlpha = Math.min(1, p.t * 5); ctx.strokeStyle = p.color; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx / n * l, p.y - p.vy / n * l); ctx.stroke(); }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;

  if (!S.scene) for (const f of S.foes) {
    if (big(f) && f.open > S.time) for (let i = 0; i < 4; i++) gem(ctx, f.x + Math.cos(t * 4 + i * 1.6) * 34, f.y - 100 * f.def.scale + Math.sin(t * 4 + i * 1.6) * 9, 4.5, '#8ff0ff');
    if (f.asleep || big(f) || f.veil > 0 || shrouded(f)) continue;
    const x = f.x, y = f.y - 88 * f.def.scale;
    if (f.hp < f.max) gauge(x - 23, y, 46, 5, f.hp / f.max, HPC);
    if (f.elite) text(`${AFFIXES[f.affix][0]} ${f.def.name}`, x, y - (f.windup > 0 ? 26 : 7), 13, AFFIXES[f.affix][1]);
    if (f.windup > 0 || f.tell > 0) text('!', x, y - 4, 24, '#ff5a3c');
    for (let i = 0; i < (f.stun > 0 || f.tired > 0 ? 3 : 0); i++) gem(ctx, x + Math.cos(t * 5 + i * 2.1) * 18, y + 6 + Math.sin(t * 5 + i * 2.1) * 5, 3, '#ffe08a');
  }
  for (const h of S.party) if (h.hp > 0 && h !== leader() && !S.scene) gauge(h.x - 20, h.y - 97, 40, 4, h.hp / h.max, GREEN);
  drawPrey();
  if (!S.scene) drawLampUi();
  for (const p of portals()) hint(p.label, p.x, p.y - 62, 12);
  if (!S.scene && !S.choice && !asking) for (const p of here) hint(p.kind === 'tale' ? taleOf(p.tale).label : p.kind === 'npc' ? '도와주세요!' : p.kind === 'chest' ? '보물 상자' : p.item, p.x, p.y - (p.kind === 'npc' || p.kind === 'tale' ? 98 : p.kind === 'chest' ? 84 : 40) + Math.sin(t * 4 + p.x) * 2, 11);
  for (const s of S.texts) { ctx.globalAlpha = Math.min(1, s.t * 4); text(s.text, s.x, s.y, s.size * (1 + Math.max(0, s.t - .66) * 4), s.color); ctx.globalAlpha = 1; }
  ctx.restore();
  ctx.restore();

  drawVignette();
  if (S.witch > 0) { ctx.fillStyle = `rgba(70,150,255,${.16 * Math.min(1, S.witch * 2)})`; ctx.fillRect(0, 0, VW, VH); }
  if (S.flash > 0) { ctx.fillStyle = `rgba(255,240,200,${S.flash * .6})`; ctx.fillRect(0, 0, VW, VH); }
  const low = leader().hp / leader().max; // 위험하면 화면 둘레가 붉어진다
  if (low < .3 && !S.over) for (const [x, y] of [[0, 0], [VW, 0], [0, VH], [VW, VH]]) glow(x, y, VW * .42, '#c01010', (.3 - low) * 2 * (.7 + .3 * Math.sin(t * 7)));
  if (S.scene) { drawScene(); return; }
  if (!S.choice && !S.over && !S.cut) drawPointer();
  hud(drawHud);
  if (!S.over && !S.choice) { drawCombo(); drawChapter(); }
  if (S.cut) drawCutIn();
  if (S.choice) hud(drawChoice, pickFit());
  curtain(S.roomTime);
  drawFrame();
}

function drawEffect(n, x, y, size, alpha, flip) {
  const w = size, h = size * FXH / FXW;
  ctx.save();
  ctx.globalAlpha *= clamp(alpha, 0, 1);
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(img.effects, (n % 5) * FXW * 2, ((n / 5) | 0) * FXH * 2, FXW * 2, FXH * 2, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function partyCard(row, name, lv, x, y, w, o) {
  slab(x, y, w, 58, { hot: o.on });
  ctx.save(); rr(ctx, x + 7, y + 7, 44, 44, 3); ctx.clip();
  const g = ctx.createLinearGradient(0, y, 0, y + 58); g.addColorStop(0, '#3b4460'); g.addColorStop(1, '#10121b'); ctx.fillStyle = g; ctx.fillRect(x, y, 60, 60);
  ctx.globalAlpha = o.dead ? .3 : 1;
  const f = headOf('heroes', row), s = 46; // 얼굴을 액자 가운데에 둔다
  ctx.drawImage(f.pic, (f.x - s / 2) * SS, f.top + Math.max(0, f.y - 5) * SS, s * SS, s * SS, x + 7, y + 7, 44, 44);
  ctx.restore();
  ctx.strokeStyle = 'rgba(214,176,98,.7)'; ctx.lineWidth = 1; rr(ctx, x + 7, y + 7, 44, 44, 3); ctx.stroke();
  if (o.key) keycap(x + 13, y + 49, o.key);
  fit(name, x + 58, y + 20, 13, PARCH, 'left', w - 104);
  text(`Lv.${lv}`, x + w - 9, y + 20, 11, GOLD, 'right');
  gauge(x + 59, y + 27, w - 69, 9, o.hp, o.hp < .3 ? HPC : GREEN, o.hpText);
  gauge(x + 59, y + 42, w - 69, 5, o.ult, o.ult >= 1 ? GOLDC : ['#8a7a4a', '#6a5420', '#3a2c10']);
}
const narrow = () => VW < 900;
function infoPanel(title, sub, lines, extra = 0, y = 26) { // 오른쪽 위: 지역, 목표, 의뢰
  const w = narrow() ? 232 : 250, x = VW - w - 26, h = 54 + extra + lines.length * 19 + (lines.length ? 8 : 0);
  slab(x, y, w, h, { gems: true });
  fit(title, x + w / 2, y + 23, 16, '#ffe9a8', 'center', w - 24, TITLE);
  fit(sub, x + w / 2, y + 42, 11, '#bdb7a6', 'center', w - 24);
  lines.forEach(([s, c], i) => { const ly = y + 62 + extra + i * 19; gem(ctx, x + 16, ly - 4, 3, c); fit(s, x + 25, ly, 12, c, 'left', w - 38); });
  return [x, y, w, h];
}
function drawHud() {
  const cw = narrow() ? 190 : 184;
  S.party.forEach((h, i) => {
    const rec = save.heroes[h.id], x = 26 + (narrow() ? 0 : i * (cw + 6)), y = 26 + (narrow() ? i * 63 : 0);
    partyCard(h.def.row, h.def.name, h.lv, x, y, cw, { on: i === S.active, dead: h.hp <= 0, key: String(i + 1), hp: h.hp / h.max, hpText: `${Math.ceil(h.hp)} / ${Math.round(h.max)}`, ult: h.ult / 100 });
    if (i === S.active) gauge(x + 59, y + 50, cw - 69, 2, ...(rec.lv >= topLevel() ? [starBar(), STARC] : [rec.xp / xpNeed(rec.lv), XPC])); // 최고 레벨이면 별빛
  });
  const quests = activeQuests().filter(q => q.region === S.regionId).map(q => [questLine(q), questReady(q) ? '#9cf58c' : '#bfe4ff']);
  if (roadLine()) quests.unshift(roadLine());
  if (taskLine()) quests.unshift([taskLine(), '#ffd27a']);
  const [px, py, pw, ph] = infoPanel(S.night ? `${nightName(S.night.n)} · ${S.region.name}` : S.region.name, `${roomInfo()[1]} · 권장 Lv.${S.region.level}`, quests, 30);
  // 방 지도: 등불 셋과 숨은 방
  for (let i = 0; i < ROOMS; i++) {
    const x = px + pw / 2 + (i - 1) * 52, y = py + 62, on = S.lit > i, here = S.room === i;
    if (i < ROOMS - 1) { ctx.strokeStyle = on ? '#e8c67a' : '#50545e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 11, y); ctx.lineTo(x + 41, y); ctx.stroke(); }
    if (on) { ctx.globalCompositeOperation = 'lighter'; glow(x, y, 20, '#ffb04a', .9); ctx.globalCompositeOperation = 'source-over'; }
    gem(ctx, x, y, here ? 8 : 6, on ? '#ffd56a' : here ? '#c8323a' : '#2c303a');
    if (i === 1 && S.lit > 1) { ctx.strokeStyle = '#b070ff'; ctx.setLineDash([2, 2]); ctx.beginPath(); ctx.moveTo(x, y + 9); ctx.lineTo(x, y + 15); ctx.stroke(); ctx.setLineDash([]); gem(ctx, x, y + 19, S.room === 'side' ? 5.5 : 4, '#b070ff'); }
  }
  const fog = S.fog[S.room], clear = p => fog && Math.hypot(p.x - leader().x, p.y - leader().y) < 420;
  const side = touchOn && VW > VH; // 터치 가로 화면은 아래가 단추 자리라 지도를 왼쪽에 둔다
  minimap(mapNo(), side ? px - 167 : px + pw - 181, side ? py + 7 : py + ph + 15, side ? 150 : 174, fog, [
    ...S.foes.filter(f => !f.asleep && !shrouded(f) && (clear(f) || big(f))).map(f => [f.x, f.y, '#ff4a3a', big(f) ? 4.5 : 2.2]),
    ...propsHere().filter(clear).map(p => [p.x, p.y, p.kind === 'tale' ? '#ffd24a' : '#7affb0', p.kind === 'tale' ? 4 : 3]), ...portals().map(p => [p.x, p.y, p.hidden ? '#b070ff' : '#60d0ff', 4]),
    ...(S.task ? taskGoals().filter(g => g.label !== '등불').map(g => [g.x, g.y, '#ffd56a', 3.5 + Math.sin(S.time * 5)]) : []),
    ...(S.room === 'side' ? [] : [[spot('lamp').x, spot('lamp').y, isLit() ? '#ffe9a0' : '#ffb030', 4 + (isLit() ? 0 : Math.sin(S.time * 5))]]),
    ...S.party.filter(h => h.hp > 0).map(h => [h.x, h.y, h === leader() ? '#ffffff' : '#6ab0ff', h === leader() ? 3.6 : 2.4]),
  ], [S.camx, S.camy]);
  if (!touchOn) drawConsole();
  const boonLow = drawBoonList();
  const chief = S.boss?.hp > 0 ? S.boss : S.mid?.hp > 0 ? S.mid : null;
  if (chief) {
    const w = Math.min(460, VW - 120), x = VW / 2 - w / 2, y = narrow() ? Math.max(300, py + ph + 15 + 174 * MAP_H / MAP_W + 42, touchOn ? boonLow + 40 : 0) : touchOn ? 152 : 128; // 좁은 화면에서는 작은 지도와 축복 목록 아래
    slab(x - 14, y - 12, w + 28, 30, { gems: true });
    chief.ghost = Math.max(chief.hp, (chief.ghost ?? chief.max) - Math.max(1, (chief.ghost ?? chief.max) - chief.hp) * .035); // 깎인 만큼 하얗게 남았다 줄어든다
    gauge(x, y - 2, w, 11, chief.ghost / chief.max, ['#fff6e0', '#ffe0b0', '#c89a60']);
    if (chief.hp > 0) { ctx.save(); ctx.beginPath(); ctx.rect(x, y - 2, w * chief.hp / chief.max, 11); ctx.clip(); gauge(x, y - 2, w, 11, 1, PURP); ctx.restore(); }
    PHASES.forEach((p, i) => { if ((i === 0 || S.tier) && chief.hp > chief.max * p) { ctx.fillStyle = '#ffe9b0'; ctx.fillRect(x + w * p - 1, y - 3, 2, 13); } }); // 여기서 격해진다
    goldText(chief.def.name + (chief.enraged ? ` · ${RAGE[chief.phase]}` : ''), VW / 2, y - 17, 19);
  }
  if (S.banner.t > 0 && !S.over) ribbon(S.banner.text, S.card < 4.2 ? VH * .4 + 112 : VH * (narrow() ? .4 : .34), 27, // 지역 제목이 떠 있으면 그 아래로
    Math.min(1, S.banner.t * 1.5));
  if (S.over) {
    ctx.fillStyle = `rgba(4,4,10,${Math.min(.78, S.over.t * 1.2)})`; ctx.fillRect(0, 0, VW, VH);
    const m = Math.floor(S.time / 60), s = String(Math.floor(S.time % 60)).padStart(2, '0'), w = 470, x = VW / 2 - w / 2, y = VH / 2 - 115;
    slab(x, y, w, S.gift ? 286 : 230, { gems: true });
    goldText(S.over.won ? (S.region.dragon ? '어둠이 걷혔다' : S.region.whale ? '달이 돌아왔다' : `${S.region.name} 정복!`) : S.night ? `${nightName(S.night.n)}에 불이 꺼졌다` : '원정대가 쓰러졌다', VW / 2, y + 62, 34);
    [['원정 시간', `${m}:${s}`], ['경험치', `+${Math.round(S.xp)}`], ['얻은 장비', `${S.loot.length}개`]].forEach(([a, b], i) => { const cx = VW / 2 + (i - 1) * 140; text(a, cx, y + 104, 12, '#bdb7a6'); text(b, cx, y + 130, 20, PARCH); });
    if (againText()) hint(againText(), VW / 2, y - 26, 15);
    if (!touchOn) hint(S.over.won || S.night ? 'Enter — 마을로' : 'R — 마지막 등불에서 다시   ·   Enter — 마을로', VW / 2, y + (S.gift ? 248 : 186), 14);
    if (S.gift) { text(`「${itemName(S.gift, null)}」 · 수호석 1개`, VW / 2, y + 168, 17, RARITY[LEGEND].color, 'center', TITLE); fit(effectText(uniquesOf(S.gift)[0][2]), VW / 2, y + 194, 13, PARCH, 'center', w - 40); }
  }
}

// 아래쪽 조작반: 체력 구슬, 기술 칸, 필살기 구슬
function drawConsole() {
  const h = leader(), w = 430, x = VW / 2 - w / 2, y = VH - 112, t = S.time;
  slab(x, y + 12, w, 86, { gems: true });
  orb(x + 4, y + 50, 43, h.hp / h.max, HPC, t, Math.ceil(h.hp), '체력');
  const ok = h.ranks[2] > 0;
  if (ok && h.ult >= ULT_COST()) { ctx.globalCompositeOperation = 'lighter'; glow(x + w - 4, y + 50, 78 + Math.sin(t * 6) * 6, '#ffb030', .7); ctx.globalCompositeOperation = 'source-over'; }
  orb(x + w - 4, y + 50, 43, ok ? h.ult / 100 : 0, GOLDC, t, ok ? (h.ult >= ULT_COST() ? '필살!' : `${Math.floor(h.ult)}%`) : `Lv.${SKILL_LEVEL[2]}`, '필살기');
  keycap(x + w - 4, y + 1, 'I');
  const s = 56, sx = x + w / 2 - (s * 4 + 36) / 2;
  slot(sx, y + 18, s, { key: 'J', name: '공격', on: h.cool <= 0, icon: iconSwing });
  [0, 1].forEach(n => {
    const k = h.def.skills[n], r = h.ranks[n];
    slot(sx + (n + 1) * (s + 12), y + 18, s, { key: 'KL'[n], name: k.name, fx: k.fx, on: ready(h, n), left: r ? h.cools[n] / cooldown(h, n) : 1, mid: !r ? `Lv.${SKILL_LEVEL[n]}` : h.cools[n] > 0 ? Math.ceil(h.cools[n]) : '' });
  });
  slot(sx + 3 * (s + 12), y + 18, s, { key: 'Space', name: '구르기', on: h.dashCool <= 0, left: Math.max(0, h.dashCool / rollCool(h)), icon: iconRoll });
}

// ── 입력과 루프 ──
addEventListener('keydown', e => {
  if (!S && !V && !film) return;
  if (!paused && campEl.hidden && (e.code.startsWith('Arrow') || e.code === 'Space')) e.preventDefault();
  if (!e.repeat) pressed.add(e.code);
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
// 우클릭 메뉴가 뜨면 키보드와 버튼 뗀 신호를 가져가 버리므로 게임 안에서는 띄우지 않는다
addEventListener('contextmenu', e => { e.preventDefault(); keys.delete('Mouse'); });
canvas.addEventListener('mousedown', e => {
  if (e.button !== 0) return; // 왼쪽 버튼만 쓴다
  if (asking) return;
  if (film || talking || S?.scene) { pressed.add('Space'); return; }
  if (S?.over) { if (touchOn) return; pressed.add(S.over.won || S.night ? 'Enter' : 'KeyR'); return; }
  if (touchOn && !S?.choice && !S?.camp) return; // 터치에서는 단추로만 공격하고 말을 건다. 손가락 뒤의 흉내 낸 마우스도 여기서 버린다
  if (V) { pressed.add('Space'); return; }
  if (!S?.choice && !S?.camp) { keys.add('Mouse'); return; }
  const r = canvas.getBoundingClientRect();
  hud(() => {
    const x = (e.clientX - r.left) * VW / r.width, y = (e.clientY - r.top) * VH / r.height;
    if (S.camp) return campClick(x, y);
    const n = cardAt(x, y);
    if (n !== undefined && S.choice.list[n] && S.choice.t >= .6 && tapTwice(S.choice, n)) choose(n);
  }, pickFit());
});
addEventListener('mouseup', e => { if (e.button === 0) keys.delete('Mouse'); });
addEventListener('mousemove', e => { if (!(e.buttons & 1)) keys.delete('Mouse'); }); // 창 밖에서 버튼을 뗐을 때

const stick = { x: 0, y: 0 }; // 이동 스틱 (touch.js)
let last = 0;
function frame(now) {
  requestAnimationFrame(frame); // 한 장면에서 오류가 나도 게임이 멈춰 버리지 않게 먼저 예약한다
  const sec = Math.max(0, (now - last) / 1000) || 0, dt = Math.min(.05, sec);
  if (!dozing) pace(now - last);
  ctx.setTransform(R, 0, 0, R, 0, 0);
  last = now;
  score();
  let state;
  if (paused || !autoAskEl.hidden || !awayEl.hidden || inField()) { /* 뒤의 장면만 그대로 그린다 */ }
  else if (film) updateFilm(dt);
  else if (talking) { talkTick(dt); if (S) { S.time += dt; S.roomTime += dt; } else if (V) V.time += dt; // 대화 중에도 화면은 밝아지고 사람들은 숨을 쉰다
    if (pressed.has('Space') || pressed.has('Enter')) nextLine(); }
  else if (asking) { if (S) S.time += dt; updateAsk(); }
  else if (V) { if (campEl.hidden) updateTown(dt); } // 창이 열려 있으면 뒤의 마을은 멈춘다
  else if (S) for (let n = autoSpeed(); n > 0; n--) { // 오토 ×2 는 한 프레임에 두 번 흐른다
    state = update(dt);
    if (n > 1 && state !== 'frozen') pressed.clear();
    if (!S || V || paused || film || talking || asking) break;
  }
  if (state !== 'frozen') pressed.clear();
  autoPick(dt);
  padTick(); autoTick(); bagTick(); dozeTick(sec); awayTick();
  if (dozing) return; // 절전 중에는 그리지 않는다
  if (film) drawFilm(); else if (S) draw(); else if (V) drawTown(); else drawBackdrop(dt);
}

// 모든 파일을 읽은 뒤 index.html 이 부른다
const boot = () => { loadSave(); return loadArt(!!save?.flags.dalon).then(() => {
  showTitle();
  requestAnimationFrame(frame);
}); };
