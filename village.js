'use strict';
// 마을: 걸어 다니며 사람들과 이야기하고 정비·지도·배를 쓴다. 마을마다 다른 것(배경, 사람, 말)은 dalon.js 의 TOWNS 에 있다.

let V = null;

function enterTown(at) {
  const keep = at ?? (V ? { x: V.x, y: V.y } : here().plaza);
  S = null;
  if (save.cleared[HOME - 1]) farArt().catch(() => {}); // 배를 탈 수 있게 되면 달온의 그림을 미리 받는다
  const TOWN_MAP = here().map;
  document.body.classList.toggle('far', here() === TOWNS.dalon);
  campEl.hidden = true;
  findRecipes();
  keys.clear(); pressed.clear();
  V = { ...nearestWalk(TOWN_MAP, keep.x, keep.y), dir: 3, walk: 0, moving: false, time: 0, toast: null, trail: [] };
  for (let i = 1; i < 14; i++) V.trail.push(nearestWalk(TOWN_MAP, V.x - i * 9, V.y + i * 2));
  [V.camx, V.camy] = camAt(V.x, eyeY());
  persist();
}

// 카메라가 보는 높이. 달이 뜬 달온에서는 부두로 올라갈수록 하늘을 올려다본다
const eyeY = () => V.y - 20 - (here() === TOWNS.dalon && moonUp() ? clamp(440 * SPREAD - V.y, 0, 180) : 0);
const nearSpot = () => spotsHere().find(s => Math.hypot(s.x - V.x, s.y - V.y) < 95);
// 터치: 사람이나 장소를 누르면 걸어가서 말을 건다
function tapTown(e) {
  if (!V || padNow() !== 'town') return;
  const walkTo = s => { V.goal = s; V.stall = 0; V.turn = null; sfx('ui'); }, off = (V.signs || []).map(g => ({ ...g, dx: Math.abs(g.x - e.clientX * unit()), dy: Math.abs(g.y - e.clientY * unit()) })).filter(g => g.dx < 130 && g.dy < 46).sort((a, b) => a.dy - b.dy)[0];
  if (off) return walkTo(off.s); // 화면 밖을 가리키는 안내
  const x = e.clientX * unit() / Z + V.camx, y = e.clientY * unit() / Z + V.camy, wide = s => s.who ? 60 : 140;
  const s = spotsHere().filter(s => Math.abs(s.x - x) < wide(s) && y > s.y - 135 && y < s.y + 55).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
  if (s) walkTo(s);
}
const toast = (text, t = 2.6) => { V.toast = { text, t }; };

// 머리 위 표시: ! 새 이야기나 의뢰, ? 보고할 것
function mark(id) {
  if (id === 'boat') return save.flags.dalon ? '' : '!';
  if (id === 'tent') return starOpen() && starLeft() > 0 ? '!' : '';
  if (id === 'scout') return activeQuests().some(q => askerOf(q) === here().scout && questReady(q)) ? '?' : offeredQuest() && save.flags.met ? '!' : '';
  if (here() === TOWNS.dalon) return id === 'smith' && freshRecipe() ? '!' : markDalon(id);
  if (id === 'chief') return !save.flags.met ? '!' : '';
  if (id === 'bard') return starTale() ? '!' : '';
  if (id === 'smith') return freshRecipe() ? '!' : '';
  if (id === 'gate') return save.flags.met && (!save.cleared[HOME - 1] || !save.flags.night) ? '!' : '';
  return '';
}

function use(spot) {
  if (spot.id === 'tent') return openPanel('camp');
  if (spot.id === 'boat') return useBoat();
  if (spot.id === 'scout') return talkScout();
  if (here() === TOWNS.dalon) return useDalon(spot.id);
  if (spot.id === 'gate') {
    if (!save.flags.met) return talk([['bard', '어디 가나? 촌장님 말씀부터 듣고 가게.']]);
    return openPanel('map');
  }
  if (spot.id === 'smith') return talk([['smith', '쇠는 두드린 만큼 강해지지. 골드를 가져오면 강화해 주고, 재료를 모아 오면 새로 만들어 주마.']], () => openPanel('forge'));
  if (spot.id === 'chief') return talkChief();
  if (starTale()) return talk(STAR_TALE, () => { save.flags.star = true; persist(); });
  const n = nextRegion();
  talk([['bard', save.cleared[HOME - 1] ? '해가 뜨니 노래가 절로 나오는군.'
    : `다음 이야기는 ${REGIONS[n].name}에서 펼쳐지겠지. 권장 레벨은 ${REGIONS[n].level}일세.`],
    ['bard', '바닥이 붉게 물들거든 벗어나게. 고리 모양이라면 오히려 안쪽이 안전하고.']]);
}

function talkChief() {
  if (!save.flags.met) return talk(INTRO, () => { save.flags.met = true; persist(); });
  const n = nextRegion();
  if (save.cleared[HOME - 1]) return talk([['chief', '자네 덕에 밭에 싹이 돋았네. 언제든 쉬어 가게.']]);
  talk(CHAPTERS[n].intro);
}

// 의뢰를 맡기는 사람의 말투
const ASKER = {
  scout: { done: (t, gold, item) => `「${t}」 해냈네! 보상은 ${gold}골드, 경험치, 그리고 ${item}${closed(item) ? '이야' : '야'}.`, left: (where, q) => `${where}에서 할 일이 남았잖아. ${q}`, none: '지금은 맡길 일이 없어. 길을 더 열면 다시 와.' },
  guard: { done: (t, gold, item) => `「${t}」, 확인했소. ${gold}골드와 경험치, 그리고 ${item}. 받아 두시오.`, left: (where, q) => `${where}의 일이 아직 남았소. ${q}`, none: '지금은 맡길 일이 없소. 항구는 우리가 지키고 있겠소.' },
};
function talkScout() {
  const who = here().scout, says = ASKER[who];
  if (!save.flags.met) return talk([['scout', '촌장님부터 만나 봐. 우물 위쪽에 계셔.']]);
  const done = activeQuests().find(q => askerOf(q) === who && questReady(q));
  if (done) {
    const r = questReward(done);
    const item = makeItem(REGIONS[done.region].level, 1);
    sfx('win');
    return talk([[who, says.done(done.title, r.gold, itemName(item))]], () => {
      if (done.key === 'bounty') { delete save.quests.bounty; save.bounties++; } else save.quests[done.key].done = true;
      save.gold += r.gold;
      addItem(item);
      const ups = gainXp(r.xp);
      persist();
      const star = starWord();
      if (star) sfx('level');
      const grew = [star, ups.length && `레벨 업! ${ups.map(u => `${HEROES[u.id].name} Lv.${u.lv}`).join(', ')}`].filter(Boolean).join(' · ');
      toast(grew || `골드 +${r.gold} · ${itemName(item)} 획득`);
      if (offeredQuest()) talkScout(); // 보고하자마자 다음 의뢰를 건넨다
    });
  }
  const q = offeredQuest();
  if (q) return talk([[who, q.desc]], () => {
    const { id, ...quest } = q;
    save.quests[id] = { ...quest, n: 0, done: false };
    persist();
    toast(`의뢰 수락: ${q.title} (${REGIONS[q.region].name})`);
  });
  const running = activeQuests().find(q => askerOf(q) === who);
  talk([[who, running ? says.left(REGIONS[running.region].name, questLine(running)) : says.none]]);
}

function updateTown(dt) {
  const TOWN_MAP = here().map;
  V.time += dt;
  if (V.toast && (V.toast.t -= dt) <= 0) V.toast = null;
  if (!V.toast && !talking && V.time > .8) tellRecipe();
  let dx = 0, dy = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1;
  dx += stick.x; dy += stick.y;
  if (dx || dy) V.goal = null;
  if (V.goal) {
    if (dist(V.goal, V) < 90) { const s = V.goal; V.goal = null; return use(s); }
    const [gx, gy] = pathDir(TOWN_MAP, V, V.goal), d = Math.hypot(gx, gy) || 1;
    dx = gx / d; dy = gy / d;
  }
  V.moving = !!(dx || dy);
  if (V.moving) {
    face(V, dx, dy);
    const ox = V.x, oy = V.y, foot = Math.floor(V.walk / Math.PI);
    stepOn(TOWN_MAP, V, dx, dy, 300 * dt);
    const bump = spotsHere().find(s => s.who && dist(s, V) < 34 && dist(s, V) < dist(s, { x: ox, y: oy })); // 사람을 뚫고 지나가지 않는다
    if (bump && V.goal) { // 누른 곳으로 가는 길이면 사람 둘레를 돌아간다
      V.x = ox; V.y = oy;
      const ux = ox - bump.x, uy = oy - bump.y, n = Math.hypot(ux, uy) || 1, turn = dx * -uy + dy * ux >= 0 ? 1 : -1;
      V.turn = V.turn?.by === bump ? V.turn : { by: bump, way: turn }; // 도는 쪽은 처음 정한 대로 둔다
      stepOn(TOWN_MAP, V, (-uy * V.turn.way + ux * .5) / n, (ux * V.turn.way + uy * .5) / n, 300 * dt);
    } else if (bump) { V.x = ox; V.y = oy; const side = Math.sign(ox - bump.x) || 1; if (!dx) stepOn(TOWN_MAP, V, side, 0, 200 * dt); else if (!dy) stepOn(TOWN_MAP, V, 0, Math.sign(oy - bump.y) || 1, 200 * dt); }
    if (V.goal && Math.hypot(V.x - ox, V.y - oy) < 20 * dt && (V.stall += dt) > .6) V.goal = null; // 막히면 그만둔다
    V.walk += dt * 11;
    if (Math.floor(V.walk / Math.PI) !== foot) sfx('step');
    const last = V.trail[0];
    if (!last || Math.hypot(V.x - last.x, V.y - last.y) > 8) V.trail = [{ x: V.x, y: V.y }, ...V.trail].slice(0, 14);
  }
  const near = nearSpot();
  if (pressed.has('Escape')) return openPause();
  if (pressed.has('KeyB')) return openPanel('bag');
  if (near && (pressed.has('Space') || pressed.has('Enter') || pressed.has('KeyF'))) use(near);
  if (!V) return;
  const k = Math.min(1, dt * 6), [x, y] = camAt(V.x, eyeY());
  V.camx += (x - V.camx) * k; V.camy += (y - V.camy) * k;
}

// 다른 배경에서 오려 온 마을 살림 [배경, 다각형, 바닥 y, 놓을 자리, 배율]
const TENT = [3, wide([[866, 451], [880, 479], [986, 532], [987, 567], [1007, 635], [1003, 660], [989, 674], [950, 668], [941, 701], [880, 713], [814, 706], [807, 671], [745, 673], [720, 645], [739, 567], [743, 531], [800, 503], [856, 474]]), 706 * SPREAD];
const BRAZIER = [10, FRONTS[10][0][1], 680 * SPREAD], SIGN = [5, wide([[282, 312], [297, 307], [310, 317], [355, 310], [358, 375], [317, 401], [320, 456], [291, 461], [292, 406], [265, 417], [256, 407], [250, 360], [282, 340]]), 458 * SPREAD];
const place = ([n, poly, base], x, y, k) => () => { const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length; glow(x, y - 2, 90 * k, '#000', .45, .35); cutout(n, poly, x - cx * k, y - base * k, k); };

// 이 세로줄에서 정보판이 내려오는 높이(논리 픽셀). 터치 화면에서만 쓴다
function townHudLow(x) {
  const k = hudFit() * unit(), lines = activeQuests().length + !!here().goal();
  if (x < 236 * k) return (narrow() ? 32 + 63 * save.party.length + 46 : 32 + 63 + 46) * k;
  return x > VW - 290 * k ? (98 + 54 + lines * 19 + (lines ? 8 : 0) + 15 + 174 * MAP_H / MAP_W + 10) * k : 0;
}
function drawTownMoon(t) { // 달온의 하늘에 돌아온 달, 바다에 난 달빛 길, 분수에 비친 달
  const k = SPREAD, x = 640 * k;
  drawMoon(x, 76 * k, 28 * k);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 12; i++) glow(x + Math.sin(t * 1.5 + i * 2.3) * (4 + i) * k, (132 + i * 9) * k, (15 + i * 2) * k, '#cfe0ff', .42 - i * .02, .16);
  ctx.globalCompositeOperation = 'source-over';
}
function drawWellMoon(t) { // 분수 그림 위에 얹는다
  const k = SPREAD, x = (488 + Math.sin(t * 1.3)) * k, y = 506 * k;
  ctx.globalCompositeOperation = 'lighter'; glow(x, y, 46 * k, '#dfeaff', .5 + .08 * Math.sin(t * 2), .6); ctx.globalCompositeOperation = 'source-over';
  ellipse(x, y, 15 * k, 8 * k, '#f4f6ff'); ellipse(x - 5 * k, y - 2 * k, 3.4 * k, 1.8 * k, '#cdd6ee'); ellipse(x + 5 * k, y + 2 * k, 4 * k, 2 * k, '#cdd6ee');
}
function drawTown() {
  const T = here(), TOWN_MAP = T.map, haeon = T === TOWNS.haeon, SPOTS = spotsHere(), LAMPS = T.lamps;
  const t = V.time, done = townDone(), day = T.day();
  const cx = Math.round(V.camx * Z * R) / (Z * R), cy = Math.round(V.camy * Z * R) / (Z * R), world = () => { ctx.scale(Z, Z); ctx.translate(-cx, -cy); };
  ctx.setTransform(R, 0, 0, R, 0, 0); ctx.imageSmoothingQuality = 'low';
  ctx.fillStyle = '#05060c'; ctx.fillRect(0, 0, VW, VH);
  ctx.save(); world();
  drawMap(TOWN_MAP);
  const moon = !haeon && moonUp(); if (moon) drawTownMoon(t);
  drawGround(TOWN_MAP, t);
  const near = nearSpot(), things = frontItems(TOWN_MAP);
  if (haeon) things.push({ y: 560 * SPREAD, draw: place(TENT, 96 * SPREAD, 606 * SPREAD, .58) }, { y: 470 * SPREAD, draw: place(BRAZIER, 176 * SPREAD, 482 * SPREAD, .42) }, { y: 355 * SPREAD, draw: place(SIGN, 985 * SPREAD, 378 * SPREAD, .6) });
  for (const s of SPOTS) if (s.who) things.push({ y: s.y, draw: () => {
    if (s === near || s === V.goal) { ctx.globalCompositeOperation = 'lighter'; glow(s.x, s.y, 48, '#ffd56a', .55, .5); ctx.globalCompositeOperation = 'source-over'; }
    drawUnit(PEOPLE[s.who][2], PEOPLE[s.who][1], s.x, s.y, 1, { dir: V.x < s.x - 30 ? 2 : V.x > s.x + 30 ? 3 : V.y < s.y ? 1 : 0, time: t, seed: s.x });
  } });
  LAMPS.forEach(([x, y], i) => things.push({ y, draw: () => drawLantern(x, y, 1, !!save.cleared[i], t) }));
  save.party.forEach((id, i) => {
    const at = i ? V.trail[i * 6 - 1] || V.trail[V.trail.length - 1] || { x: V.x - i * 30, y: V.y } : V;
    things.push({ y: at.y, draw: () => {
      if (!i) { ctx.globalCompositeOperation = 'lighter'; glow(at.x, at.y, 38, '#ffb84a', .45, .5); ctx.globalCompositeOperation = 'source-over'; }
      drawUnit('heroes', HEROES[id].row, at.x, at.y, 1, { dir: V.dir, walk: V.moving ? V.walk + i : null, time: t, seed: id, gleam: gleamOf(id) });
    } });
  });
  if (moon) things.push({ y: 596 * SPREAD, draw: () => drawWellMoon(t) });
  things.sort((a, b) => a.y - b.y).forEach(u => u.draw());
  const lead = save.party[0]; // 앞장선 영웅이 우물 뒤로 가면 비쳐 보인다
  if (FRONTS[TOWN_MAP].some(([y, poly]) => V.y < y && inAny(V.x, V.y - 30, [poly]))) { ctx.globalAlpha = .55; drawUnit('heroes', HEROES[lead].row, V.x, V.y, 1, { dir: V.dir, walk: V.moving ? V.walk : null, time: t, seed: lead }); ctx.globalAlpha = 1; }
  ctx.globalCompositeOperation = 'lighter';
  if (haeon) glow(176 * SPREAD, 455 * SPREAD, 120 * flicker(t, 3), FIRE, .7);
  if (haeon) for (let i = 0; i < 8; i++) { const q = (t * .7 + i / 8) % 1; glow(176 * SPREAD + Math.sin(i * 3 + t * 2) * 14, 452 * SPREAD - q * 80, 5 * (1 - q) + 1, '#ffb050', 1 - q); }
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();

  // 밤의 마을. 지역을 되찾을수록 밝아지고, 드래곤을 잡으면 아침이 온다
  const holes = [[V.x, V.y - 30, 230, .85], ...(haeon ? [[176 * SPREAD, 450 * SPREAD, 240, .9]] : AIR[TOWN_MAP].lights.map(([x, y, r, , p]) => [x, y, r * 1.5, p * 1.6]))];
  LAMPS.forEach(([x, y], i) => { if (save.cleared[i]) holes.push([x, y - 60, 160, .95]); });
  SPOTS.forEach(s => holes.push([s.x, s.y - 30, 90, .55]));
  if (!day) drawDark(V.camx, V.camy, '#101a4a', haeon ? .4 - .05 * done : moon ? .14 : .26, holes);
  else { ctx.fillStyle = 'rgba(255,190,100,.10)'; ctx.fillRect(0, 0, VW, VH); }

  ctx.save(); world();
  drawAir(TOWN_MAP, t);
  for (const s of SPOTS) {
    const sx = (s.x - V.camx) * Z, sy = (s.y - V.camy) * Z, m = mark(s.id);
    if (touchOn && (sx < 8 || sx > VW - 8)) continue; // 화면 밖이면 이름의 끝자락만 걸린다. 가야 할 곳은 아래의 화살표가 알린다
    const half = s.label.length * 7 * unit(), low = touchOn ? Math.max(townHudLow(sx - half), townHudLow(sx + half)) : 0, top = low && sy > low - 20 ? Math.max(s.y - 98, V.camy + (low + (m ? 52 : 26)) / Z) : s.y - 98; // 위쪽 정보판에 이름이 숨지 않게
    hint(s.label, s.x, top, 11);
    if (m) { ctx.globalCompositeOperation = 'lighter'; glow(s.x, top - 34, 30, '#ffb030', .7); ctx.globalCompositeOperation = 'source-over'; goldText(m, s.x, top - 22 + Math.sin(t * 5) * 3, 32); }
  }
  if (near && !talking && !touchOn) { hint('말 걸기 · 사용', near.x + 24, near.y + 30, 12); keycap(near.x - 42, near.y + 27, 'Space'); }
  ctx.restore();

  drawVignette();
  hud(() => {
  const cw = narrow() ? 190 : 184;
  save.party.forEach((id, i) => { const rec = save.heroes[id]; partyCard(HEROES[id].row, HEROES[id].name, rec.lv, 26 + (narrow() ? 0 : i * (cw + 6)), 26 + (narrow() ? i * 63 : 0), cw, { hp: 1, ult: rec.xp / xpNeed(rec.lv) }); });
  const lines = activeQuests().map(q => [`${questLine(q)}${questReady(q) ? ' ✓' : ''}`, questReady(q) ? '#9cf58c' : '#bfe4ff']);
  const goal = T.goal();
  if (goal) lines.unshift([goal, '#ffd98a']);
  const [px, py, pw, ph] = infoPanel(T.name, T.sub(), lines, 0, touchOn ? 98 : 26);
  minimap(TOWN_MAP, px + pw - 181, py + ph + 15, 174, null, [...SPOTS.map(s => [s.x, s.y, mark(s.id) ? '#ffb030' : '#9ad0ff', mark(s.id) ? 4 + Math.sin(t * 5) : 2.8]), [V.x, V.y, '#ffffff', 3.6]], [V.camx, V.camy]);
  // 아래: 골드와 조작. 터치에서는 카드 아래에 골드만
  const bw = touchOn ? 150 : 330, bx = touchOn ? 26 : VW / 2 - bw / 2, by = touchOn ? 32 + 63 * (narrow() ? save.party.length : 1) : VH - 66;
  slab(bx, by, bw, 42, { gems: true });
  glow(bx + 28, by + 21, 20, '#ffb030', .5); ellipse(bx + 28, by + 21, 9, 9, '#e8b23c', '#7a4e10'); ellipse(bx + 26, by + 19, 3.5, 3.5, '#fff0b0');
  text(save.gold.toLocaleString(), bx + 44, by + 27, 16, '#ffe9a8', 'left');
  if (touchOn) return;
  keycap(bx + 168, by + 21, 'WASD'); text('이동', bx + 206, by + 25, 12, PARCH); keycap(bx + 252, by + 21, 'Space'); text('대화', bx + 292, by + 25, 12, PARCH); hint('Esc 설정', VW - 74, VH - 34, 11); hint('B 인벤토리', VW - 74, VH - 64, 11);
  });

  V.signs = [];
  for (const s of SPOTS) { // 화면 밖의 가야 할 곳. 누르면 걸어간다
    if (!mark(s.id)) continue;
    const x = (s.x - V.camx) * Z, y = (s.y - V.camy) * Z;
    if (x > 20 && x < VW - 20 && y > 40 && y < VH - 40) continue;
    const hx = clamp(x, 100, VW - 100), hy = clamp(y, touchOn ? 330 * hudFit() * unit() : 310, VH - (touchOn ? padHigh() * unit() : 100));
    V.signs.push({ s, x: hx, y: hy - 8 });
    hint(`${mark(s.id)} ${s.label.split(' — ')[0]} ${x >= VW - 20 ? '▶' : x <= 20 ? '◀' : y >= VH - 40 ? '▼' : '▲'}`, hx, hy, 13);
  }
  if (V.toast) ribbon(V.toast.text, VH * .36, 21, Math.min(1, V.toast.t * 1.5));
  curtain(t);
  drawFrame();
}
