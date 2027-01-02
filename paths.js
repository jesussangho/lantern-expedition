'use strict';
// 갈림길: 등불을 켤 때마다 다음 길을 고른다. 길마다 땅, 할 일, 사정(rule), 보상(gain)이 다르다.
// 새 길은 ROADS 에 한 줄, 새 사정은 RULES 에 더하고 아래에서 ruled('이름') 으로 쓴다.
const RUSH_TIME = 45;
const RULES = {
  hush:  { name: '인적 드문 길', color: '#9fd8c0', desc: '적이 절반. 대신 챙길 것도 없다' },
  dark:  { name: '빛이 먹히는 길', color: '#8f9cff', desc: '먼 적은 눈빛만 보인다' },
  horde: { name: '떼가 지나는 길', color: '#ffb46a', desc: '약한 한 무리가 잔뜩 몰려 있다' },
  champ: { name: '이름난 적', color: '#ff7a6a', desc: '등불을 켜기 전에 꺾어야 보상이 있다' },
  storm: { name: '무너지는 길', color: '#d8c090', desc: '등불을 켤 때까지 땅이 쉬지 않는다' },
  rush:  { name: '꺼져 가는 불씨', color: '#ffe07a', desc: `${RUSH_TIME}초 안에 켜야 보상이 있다` },
  front: { name: '정면으로', color: '#ffd56a', desc: '있는 그대로 싸운다' },
  sneak: { name: '뒷길로', color: '#9fd8c0', desc: '상대가 다친 채 시작한다. 부하는 더 많다' },
  altar: { name: '옛 화로', color: '#8fd8ff', desc: '싸우다 화로를 켜면 상대가 주저앉는다' },
  dare:  { name: '이름을 불러 깨운다', color: '#ff7a6a', desc: '상대가 더 질기고 더 아프다' },
};
// [배경, 이름, 사정, 할 일, 보상, 한마디]
const ROADS = [
  [[2, '물가 마을 터', 'hush', 'ember', 'event', '빈집 굴뚝에서 연기가 난다.'], [8, '떠내려온 나루', 'horde', 'hold', 'gold', '판자마다 끈적한 것이 붙어 있다.'], [15, '이끼 낀 제단', 'rush', 'seal', 'boon', '제단 위의 불씨가 깜빡인다.']],
  [[11, '지하 수로', 'dark', 'hunt', 'item', '물소리 사이로 발소리가 섞인다.'], [13, '얼어붙은 수직갱', 'storm', 'seal', 'gold', '위에서 자꾸 부스러기가 떨어진다.'], [19, '끊어진 갱도', 'champ', 'ember', 'item', '벽에 외상값이 빼곡히 적혀 있다.']],
  [[1, '지기들의 옛 뜰', 'hush', 'hunt', 'event', '꽃이 아직 시들지 않았다.'], [10, '지하 감옥', 'champ', 'seal', 'item', '빈 관 하나가 거꾸로 서 있다.'], [6, '까마귀 숲', 'dark', 'ember', 'boon', '까마귀가 울지 않는다.']],
  [[6, '안개 숲', 'dark', 'hold', 'item', '안개 너머에서 누가 손을 흔든다.'], [2, '아직 마른 마을', 'rush', 'ember', 'boon', '저녁이면 여기까지 물이 찬다.'], [11, '썩은 물길', 'horde', 'hunt', 'gold', '수면 아래로 등이 여럿 지나간다.']],
  [[10, '성채 감옥', 'champ', 'ember', 'item', '문패 하나가 긁혀 지워져 있다.'], [9, '기사들의 납골당', 'hush', 'seal', 'event', '칼이 모두 땅을 향해 놓여 있다.'], [14, '불타는 해자', 'storm', 'hold', 'gold', '다리는 없다. 불만 있다.']],
  [[19, '심연의 계곡', 'storm', 'hunt', 'gold', '아래에서 바람이 거꾸로 분다.'], [16, '거꾸로 선 탑', 'dark', 'seal', 'item', '계단이 천장으로 이어진다.'], [12, '용이 태운 묘역', 'champ', 'ember', 'boon', '재가 아직 따뜻하다.']],
  [[22, '부서진 갑판', 'dark', 'seal', 'item', '초록 등이 하나씩 꺼진다.'], [8, '가라앉은 선창', 'horde', 'hold', 'gold', '물 밑에서 노 젓는 소리가 난다.'], [15, '파도에 잠긴 제단', 'rush', 'ember', 'boon', '밀물이 들기 전에 켜야 한다.']],
  [[25, '조개 정원', 'hush', 'seal', 'event', '조개들이 일제히 입을 다물었다.'], [11, '가라앉은 수로', 'dark', 'hunt', 'item', '물속에서도 물소리가 난다.'], [15, '해초 낀 신전 터', 'champ', 'ember', 'boon', '신전이 있던 자리만 반듯하게 비어 있다.']],
  [[28, '증기 보일러실', 'storm', 'hold', 'gold', '벽이 숨을 쉰다. 아주 일정하게.'], [4, '직공들의 숙소', 'hush', 'hunt', 'event', '베개마다 태엽 열쇠가 하나씩 놓여 있다.'], [16, '거꾸로 도는 탑', 'champ', 'seal', 'item', '시계들이 모두 다른 시각을 가리킨다.']],
  [[31, '가라앉은 서고', 'hush', 'hunt', 'event', '누가 방금까지 읽던 책이 펼쳐져 있다.'], [19, '바람이 깎은 골짜기', 'storm', 'ember', 'gold', '모래가 아래에서 위로 흐른다.'], [15, '이름 없는 신전', 'champ', 'seal', 'item', '이름이 있던 자리만 파여 있다.']],
  [[34, '구름 다리', 'hush', 'seal', 'event', '난간 너머로 새가 아래를 날아간다.'], [5, '바람이 눕힌 들판', 'rush', 'ember', 'boon', '풀이 모두 한쪽을 보고 누워 있다.'], [16, '폭풍에 기운 탑', 'champ', 'hold', 'item', '깃털이 한쪽 날개 것만 떨어져 있다.']],
  [[37, '등대 안', 'dark', 'hold', 'gold', '벽의 불이 위에서부터 하나씩 꺼진다.'], [13, '얼음 밑 동굴', 'storm', 'seal', 'item', '천장 너머로 커다란 것이 지나간다.'], [22, '얼음에 갇힌 배', 'horde', 'hunt', 'boon', '선원들은 아직 제자리에 서 있다.']],
];
const APPROACH = [
  ['front', 'gold', '문은 열려 있다. 숨길 것도 없다.'], ['sneak', null, '파수가 졸고 있는 쪽이 있다.'],
  ['altar', null, '지기들이 쓰던 화로 셋이 남아 있다.'], ['dare', 'rich', '상대도 이름값은 하고 싶을 것이다.'],
];
const CHAMPS = [[2, '외눈 갈퀴'], [10, '빚쟁이 두르가'], [6, '거꾸로 묻힌 자'], [13, '실 잣는 노파'], [18, '이름 잃은 부단장'], [11, '굴뚝 파수꾼'], [21, '외다리 갑판장'], [23, '세 번 낚인 자'], [25, '초침을 삼킨 거미'], [31, '반납되지 않은 사전'], [33, '날개 한 짝'], [35, '백 일째 당번']];

const ruled = id => S.road?.rule === id && S.road.room === S.room;
const roadGold = () => starGold(80 + S.tier * 60);
const gainText = g => ({ gold: `골드 ${roadGold()}`, item: '고급 장비 하나', rich: '고급 장비 둘', boon: '축복 하나 더', event: '뜻밖의 사건' })[g] || '보상 없음';
function roadList() {
  if (S.room === 0) return ROADS[S.regionId].map(([map, name, rule, task, gain, line]) => ({ map, name, rule, task, gain, line }));
  const [map, name] = S.region.rooms[ROOMS - 1];
  return [...APPROACH].sort(() => Math.random() - .5).slice(0, 3).map(([rule, gain, line]) => ({ map, name, rule, gain, line }));
}
function openRoads() { S.choice = { kind: 'road', list: roadList(), t: 0 }; keys.clear(); sfx('ui'); }
function takeRoad(r) {
  const room = S.room + 1;
  S.road = { ...r, room, paid: false };
  S.rooms[room] = [r.map, r.name];
  for (const p of S.props) if (p.room === room) Object.assign(p, randomWalk(r.map, { x: MAPS[r.map].in[0], y: MAPS[r.map].in[1] }, 420));
  if (r.gain === 'event') placeTale(room, true);
  sfx('portal');
  enterRoom(room, r.rule === 'sneak' ? { x: MAPS[r.map].side[0], y: MAPS[r.map].side[1] } : undefined);
}

// ── 사정이 방에 끼치는 일 ──
const roadCount = n => Math.round(n * (ruled('hush') ? .5 : ruled('horde') ? 1.7 : ruled('sneak') ? 1.35 : 1));
const roadSquad = n => ruled('horde') ? Array(n).fill(S.region.foes[0]) : squadList(n);
function roadSpawn() {
  if (ruled('horde')) for (const f of S.foes) f.hp = f.max *= .55;
  if (ruled('champ')) {
    const [type, name] = CHAMPS[S.regionId], p = randomWalk(mapNo(), leader(), 420), f = makeFoe(type, p.x, p.y);
    makeElite(f); f.def = { ...f.def, name, scale: f.def.scale * 1.15 }; f.max = f.hp *= 1.7; f.champ = true;
    S.foes.push(f); S.road.champ = f;
  }
  if (ruled('rush')) S.road.left = RUSH_TIME;
  S.altars = [];
  if (ruled('altar')) for (let i = 0; i < 3; i++) {
    let p; for (let n = 0; n < 14; n++) { p = randomWalk(mapNo(), spot('lamp'), 150, 480); if (S.altars.every(q => dist(p, q) > 240)) break; }
    S.altars.push({ ...p, t: 0, lit: false });
  }
}
function tuneBoss(f) { // 어떻게 다가갔는지가 상대에게 남는다
  if (ruled('sneak')) f.hp = f.max * .82;
  if (ruled('dare')) { f.max = f.hp *= 1.25; f.def = { ...f.def, dmg: f.def.dmg * 1.12 }; }
  if (f.def.row === 19 && S.tale.egg === 'broken') { f.hp *= .88; f.def = { ...f.def, dmg: f.def.dmg * 1.1 }; }
  if (f.def.row === 19 && S.tale.egg === 'moved') { f.open = S.time + 5; f.casting = 5; }
}
function updateRoad(dt) {
  const r = S.road, me = leader();
  if (ruled('rush') && !isLit() && r.left > 0 && (r.left -= dt) <= 0) { S.banner = { text: '불씨가 꺼졌다. 어둠이 몰려온다', t: 3 }; sfx('lose'); ambush(me, 4); }
  if (ruled('champ') && !r.down && r.champ?.hp <= 0) { r.down = true; S.banner = { text: `${r.champ.def.name}, 쓰러지다`, t: 2.6 }; sfx('win'); }
  const chief = S.boss?.hp > 0 ? S.boss : S.mid?.hp > 0 ? S.mid : null;
  for (const a of S.altars || []) {
    if (a.lit || !chief || chief.veil > 0 || dist(me, a) > 72) { if (!a.lit) a.t = Math.max(0, a.t - dt); continue; }
    if ((a.t += dt) < 1) continue;
    a.lit = true; sfx('lamp'); effect(9, a.x, a.y - 40, 260, .6); S.shake = .4;
    S.bolts.push({ x0: a.x, y0: a.y - 40, x1: chief.x, y1: chief.y - 60, t: .4, color: '#ffc46a' });
    S.hazards = S.hazards.filter(z => z.owner !== chief); S.queue = S.queue.filter(q => q.f !== chief);
    chief.counter = 0; chief.act = null; chief.open = S.time + 3; chief.casting = 3;
    say(chief.x, chief.y - 130, '빈틈!', '#8ff0ff', 26);
    hurtFoe(chief, chief.max * .04);
  }
}
function payRoad() { // 길에 걸린 보상
  const r = S.road;
  if (!r || r.paid || r.room !== S.room) return;
  r.paid = true;
  if (!r.gain || r.gain === 'event' || (r.rule === 'rush' && !(r.left > 0)) || (r.rule === 'champ' && !r.down)) return;
  if (r.gain === 'boon') { S.more = true; return; }
  if (r.gain === 'gold') { save.gold += roadGold(); say(leader().x, leader().y - 130, `골드 +${roadGold()}`, '#ffd56a', 20); persist(); return; }
  for (let i = 0; i < (r.gain === 'rich' ? 2 : 1); i++) giveItem(1, i * 26);
}
function giveItem(min, dy = 0) {
  const it = makeItem(S.region.level, min), at = leader();
  addItem(it); S.loot.push(it);
  say(at.x, at.y - 130 - dy, itemName(it), RARITY[it.rarity].color, 20); sfx('chest');
  if (uniquesOf(it).length) foundUnique(it, at.x, at.y);
  return it;
}
function roadLine() {
  const r = S.road; if (!r || r.room !== S.room || isLit()) return null;
  const R_ = RULES[r.rule];
  if (r.rule === 'rush') return [r.left > 0 ? `불씨가 꺼지기까지 ${Math.ceil(r.left)}초` : '불씨가 꺼졌다', r.left > 20 ? R_.color : '#ff6a5a'];
  if (r.rule === 'champ') return [r.down ? `${r.champ.def.name} — 꺾었다` : `${CHAMPS[S.regionId][1]}을(를) 찾아 꺾는다`.replace('을(를)', objectOf(CHAMPS[S.regionId][1])), R_.color];
  if (r.rule === 'altar') return [`옛 화로 ${S.altars.filter(a => a.lit).length}/3`, R_.color];
  return [R_.name, R_.color];
}
// 받침이 있는가. 강화 수치처럼 숫자로 끝나면 읽는 소리를 따른다
const closed = w => { const c = w[w.length - 1]; return /\d/.test(c) ? '013678'.includes(c) : (c.charCodeAt(0) - 0xAC00) % 28 > 0; };
const objectOf = w => closed(w) ? '을' : '를';

// ── 그리기 ──
const shrouded = f => ruled('dark') && !isLit() && !big(f) && dist(f, leader()) > 215;
function drawEyes(f) { // 어둠 속에는 눈빛만 떠 있다
  if (f.asleep || f.veil > 0) return;
  const y = f.y - 46 * f.def.scale, c = f.windup > 0 || f.tell > 0 ? '#ff4a2a' : '#ffd24a';
  ctx.globalCompositeOperation = 'lighter';
  for (const s of [-6, 6]) { glow(f.x + s, y, 9, c, .8); glow(f.x + s, y, 2.6, '#fff', 1); }
  ctx.globalCompositeOperation = 'source-over';
}
function drawAltars(units) {
  const live = S.boss?.hp > 0 || S.mid?.hp > 0;
  for (const a of S.altars || []) units.push({ y: a.y, draw: () => {
    if (live && !a.lit) { ctx.setLineDash([9, 7]); ellipse(a.x, a.y, 72, 45, null, 'rgba(143,216,255,.85)'); ctx.setLineDash([]); }
    for (let i = -1; i < 2; i++) { ctx.fillStyle = '#46505e'; ctx.strokeStyle = '#12161c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(a.x + i * 15, a.y - Math.abs(i) * 3, 14, 10, 0, 0, 7); ctx.fill(); ctx.stroke(); }
    drawFire(a.x, a.y - 6, a.lit ? 1.3 : .5, a.lit);
    if (a.t > 0 && !a.lit) gauge(a.x - 30, a.y - 70, 60, 6, a.t, GOLDC);
  } });
}
const roadPics = {};
function roadPic(n) {
  if (!roadPics[n]) { const c = roadPics[n] = mk(408, 190), g = c.getContext('2d'), p = img.maps[n]; g.imageSmoothingQuality = 'high'; const h = p.width * 190 / 408; g.drawImage(p, 0, (p.height - h) * .55, p.width, h, 0, 0, 408, 190); }
  return roadPics[n];
}
function drawRoads() {
  ctx.fillStyle = 'rgba(4,4,10,.78)'; ctx.fillRect(0, 0, VW, VH);
  const y = cardY(), last = S.room === ROOMS - 2;
  goldText(last ? '어떻게 다가갈까' : '갈림길', VW / 2, y - 48, 36);
  text(last ? (S.region.dragon ? '이 너머에 드래곤이 있다' : '이 너머에 수호자가 있다') : '한 길을 고르면 나머지는 어둠에 잠긴다', VW / 2, y - 20, 13, PARCH);
  S.choice.list.forEach((r, n) => {
    const x = cardX(n), rise = Math.max(0, .35 - S.choice.t + n * .07) * 60, lift = S.choice.lift === n, cx = x + 110, cy = cardY(n) + rise - (lift ? 7 : 0), q = RULES[r.rule];
    ctx.globalAlpha = clamp(1 - rise / 25, 0, 1);
    slab(x, cy, 220, CARD_H, { hot: true, gems: true });
    ctx.save(); rr(ctx, x + 9, cy + 9, 202, 94, 3); ctx.clip(); ctx.drawImage(roadPic(r.map), x + 9, cy + 9, 202, 94);
    const g = ctx.createLinearGradient(0, cy + 40, 0, cy + 103); g.addColorStop(0, 'rgba(8,9,14,0)'); g.addColorStop(1, 'rgba(8,9,14,.9)'); ctx.fillStyle = g; ctx.fillRect(x + 9, cy + 9, 202, 94);
    if (r.rule === 'dark') { ctx.fillStyle = 'rgba(6,8,30,.55)'; ctx.fillRect(x + 9, cy + 9, 202, 94); }
    ctx.restore();
    fit(last ? q.name : r.name, cx, cy + 124, 19, '#ffe9a8', 'center', 196, TITLE);
    fit(r.line, cx, cy + 145, 12, '#b8b2a0', 'center', 200);
    if (!last) fit(q.name, cx, cy + 172, 13, q.color, 'center', 200);
    fit(q.desc, cx, cy + (last ? 178 : 190), 12, last ? q.color : PARCH, 'center', 202);
    gem(ctx, x + 22, cy + 214, 4, r.gain ? '#ffb04a' : '#50545e');
    fit(gainText(r.gain), x + 33, cy + 218, 13, r.gain ? '#ffd56a' : '#948e7e', 'left', 170);
    keycap(cx, cy + 246, String(n + 1));
    if (lift) liftMark(x, cy, 220, CARD_H);
    ctx.globalAlpha = 1;
  });
  text(touchOn ? '카드를 눌러 고르기' : '숫자 키 또는 클릭', VW / 2, cardEnd() + 30, 12, '#b8b2a0');
}
