'use strict';
// 오토: 앞장선 영웅을 대신 움직인다. 싸우고, 피하고, 상자와 숨은 방에 들르고, 등불을 켜고, 길과 축복을 고른다.
// 0 꺼짐, 1 오토, 2 오토 ×2. 켜 두어도 스틱이나 이동 글쇠를 밀면 그동안은 사람이 움직인다.
// 켤 때 골드와 장비 가운데 무엇을 먼저 챙길지 고른다(autoFor). 갈림길, 사람, 사건에서 그쪽을 택한다.
const AUTO_KEY = 'lantern-auto', AUTO_FOR_KEY = 'lantern-auto-for', AUTO_FOR = { gold: '골드 우선', gear: '장비 우선' }, AUTO_NAMES = ['오토', '오토', '오토 ×2'];
const autoEl = document.getElementById('auto'), autoAskEl = document.getElementById('autoask');
let autoLv = clamp(+keep.get(AUTO_KEY) || 0, 0, 2), awake = null, autoFor = keep.get(AUTO_FOR_KEY) === 'gold' ? 'gold' : 'gear';
const autoOn = () => autoLv > 0 && !!S && !S.over;
const autoSpeed = () => autoLv === 2 && autoOn() ? 2 : 1;
function setAuto(n) { autoLv = n; keep.set(AUTO_KEY, String(n)); sfx('ui'); autoTick(); }
const nextAuto = () => autoLv ? setAuto((autoLv + 1) % 3) : askAuto();
function setAutoFor(v) { autoFor = v; keep.set(AUTO_FOR_KEY, v); }
// 켜기 전에 무엇을 먼저 챙길지 묻는다. 묻는 동안 싸움은 멈춘다
function askAuto() {
  releasePads(); keys.clear(); pressed.clear(); sfx('ui');
  renderAsk();
  autoAskEl.hidden = false; autoTick();
}
function renderAsk() {
  autoAskEl.innerHTML = `<section><h2>오토로 무엇을 먼저 챙길까요?</h2>${[['gold', '갈림길과 사건에서 골드를 고릅니다'], ['gear', '갈림길과 사건에서 장비를 고릅니다']].map(([k, s], i) => `<button data-for="${k}" class="${k === autoFor ? 'on' : ''}"><b>${touchOn ? '' : `<kbd>${i + 1}</kbd> `}${AUTO_FOR[k]}</b><small>${s}</small></button>`).join('')}<button data-again>${touchOn ? '' : '<kbd>3</kbd> '}끝나면 다시 출발: ${autoAgain ? '켜짐' : '꺼짐'}</button><button data-for="">그만두기</button></section>`;
}
function endAsk(v) { autoAskEl.hidden = true; keys.clear(); pressed.clear(); if (v) { setAutoFor(v); startTally(); setAuto(1); } else sfx('ui'); }
autoAskEl.addEventListener('click', e => { if (e.target.closest('[data-again]')) { setAgain(); return renderAsk(); } const b = e.target.closest('[data-for]'); if (b) endAsk(b.dataset.for); else if (e.target === autoAskEl) endAsk(''); });

// ── 반복 원정 ──
// 결과 화면에서 잠깐 쉬고 다시 떠난다. 이겼으면 같은 지역, 쓰러졌으면 마지막 등불부터, 끝없는 밤은 첫 밤부터.
// 처음 되찾은 지역은 마을에 들을 이야기가 있어 멈추고, 세 번 이어 쓰러져도 멈춘다
const AGAIN_KEY = 'lantern-auto-again', AGAIN_WAIT = 6, AGAIN_FALLS = 3;
let autoAgain = keep.get(AGAIN_KEY) !== '0', falls = 0;
function setAgain() { autoAgain = !autoAgain; keep.set(AGAIN_KEY, autoAgain ? '1' : '0'); sfx('ui'); }
function judgeRun() { // 원정이 끝났을 때 한 번
  falls = S.over.won || S.night?.n > 1 ? 0 : falls + 1;
  S.stop = S.first ? '처음 되찾은 지역입니다. 마을로 돌아가 보세요' : falls >= AGAIN_FALLS ? `${AGAIN_FALLS}번 이어 쓰러져 멈췄습니다` : '';
  if (S.stop) falls = 0;
}
const againOn = () => !!S?.over && autoLv > 0 && autoAgain && !S.stop;
const againText = () => againOn() ? `${Math.max(1, Math.ceil(AGAIN_WAIT - S.over.t))}초 뒤 다시 출발합니다` : S?.over && autoLv > 0 && autoAgain ? S.stop : '';
function goAgain() {
  if (S.night) return departNight();
  if (S.over.won) departTo(S.regionId); else retry();
}

// ── 어디로 갈까 ──
// { x, y, near 이만큼 다가가면 선다, foe 싸울 상대, key 같은 목표인지 }
function autoGoal(h, A) {
  const lamp = S.room === 'side' ? null : spot('lamp'), k = S.task, lit = isLit();
  const to = (p, near, key) => ({ x: p.x, y: p.y, near, key }), fight = f => ({ x: f.x, y: f.y, foe: f, key: f });
  if (k?.held) return to(lamp, 40, 'carry');
  const chief = S.boss?.hp > 0 ? S.boss : S.mid?.hp > 0 ? S.mid : null, t = nearestFoe(h, 320);
  if (chief) {
    const altar = !(chief.veil > 0) && (S.altars || []).filter(a => !a.lit).sort((a, b) => dist(h, a) - dist(h, b))[0];
    if (altar) return to(altar, 45, altar);
    const ward = S.foes.filter(f => f.still && f.hp > 0).sort((a, b) => dist(h, a) - dist(h, b))[0];
    if (ward) return fight(ward); // 혼불이 켜져 있으면 리치가 거의 다치지 않는다
    if (t && t !== chief && dist(h, t) < 170) return fight(t);
    return chief.veil > 0 || chief.down > 0 ? (t ? fight(t) : to(chief, 200, 'wait')) : fight(chief);
  }
  const hold = k?.kind === 'hold' && S.progress > 0;
  if (t && (!hold || dist(t, lamp) < 260)) return fight(t);
  if (S.room === 'side') { const f = nearestFoe(h, 1e9); if (f) return fight(f); }
  const hurry = ruled('rush') && !lit;
  if (!hold && !hurry) { // 상자, 의뢰 물건, 사람, 사건은 등불보다 먼저. 마지막 등불을 켜면 돌아볼 틈이 없다
    const p = propsHere().filter(p => !p.met && !A.skip.has(p)).sort((a, b) => dist(h, a) - dist(h, b))[0];
    if (p) return to(p, p.kind === 'npc' || p.kind === 'tale' ? 50 : 20, p);
  }
  if (!lit && ruled('champ') && S.road.champ?.hp > 0) return fight(S.road.champ);
  if (k) {
    if (k.kind === 'hunt' && k.foe?.hp > 0) return fight(k.foe);
    const g = taskGoals().sort((a, b) => dist(h, a) - dist(h, b))[0];
    return to(g, k.kind === 'seal' ? 45 : k.kind === 'ember' ? 20 : 70, k.kind + Math.round(g.x));
  }
  const list = portals(), chest = S.props.some(p => p.kind === 'chest' && !p.gone);
  const door = S.room === 'side' ? list[0] : chest && !S.sideSeen && list.find(p => p.to === 'side') || list.find(p => p.to === 'road');
  if (!door) return null;
  if (!S.armed && dist(h, door) < 80) return to(lamp || { x: MAP_W / 2, y: MAP_H / 2 }, 10, 'step'); // 문 위에서 시작했으면 한 번 물러났다 들어간다
  return to(door, 10, 'door' + door.to);
}

// ── 피하기 ──
const autoZones = h => S.hazards.filter(z => z.kind !== 'gaze' && z.delay - z.t < 1.6 && Math.abs(z.x - h.x) < 1200);
const inPool = p => S.pools.some(q => dist(p, q) < q.r + 8);
function autoEscape(h, zones) { // 가장 가까운 안전한 자리
  const m = mapNo(), lava = theMap().lava;
  for (const r of [45, 90, 140, 200, 280, 360]) {
    const turn = Math.random() * 6.28;
    for (let i = 0; i < 16; i++) {
      const a = turn + i / 16 * Math.PI * 2, p = { x: h.x + Math.cos(a) * r, y: h.y + Math.sin(a) * r * .8 };
      if (!walkable(m, p.x, p.y) || inPool(p) || inAny(p.x, p.y, lava) || zones.some(z => inZone(p, z)) || !clearLine(m, h, p)) continue;
      return p;
    }
  }
  return null;
}
function autoRoll(h) { if (h.dashCool > 0) return false; rollNow(h); return true; }

// 앞장선 영웅의 한 걸음. steer: 사람이 직접 움직이는 중. 갈 방향을 돌려준다
function autoTurn(h, dt, steer) {
  const A = S.auto ??= { skip: new Set(), key: null, keyT: 0, x: h.x, y: h.y, stuck: 0, free: 0, roll: 0, swap: 0, safe: null, safeT: 0 };
  A.steer = steer; A.roll -= dt; A.swap -= dt; A.safeT -= dt;
  if (A.room !== S.room) { A.room = S.room; A.key = null; A.safe = null; A.free = 0; }
  // 다친 영웅은 뒤로 물린다
  if (A.swap <= 0 && h.hp < h.max * .3) {
    const n = S.party.reduce((b, p, i) => p.hp / p.max > (b < 0 ? .5 : S.party[b].hp / S.party[b].max) ? i : b, -1);
    if (n >= 0 && n !== S.active) { A.swap = 4; switchTo(n); return [0, 0]; }
  }
  const goal = autoGoal(h, A), held = S.task?.held;
  // 공격과 기술
  const t = nearestFoe(h, 320), wait = t && t.counter > S.time;
  if (t && !wait) {
    const d = dist(h, t), tough = big(t) || t.elite || t.thief;
    if (d < h.def.range + 20 * t.def.scale) attack(h);
    const crowd = S.foes.filter(f => f.hp > 0 && !f.asleep && dist(h, f) < 190).length;
    h.def.skills.forEach((s, n) => {
      if (s.heal || !ready(h, n) || d > 220 || (held && s.kind === 'dash')) return;
      if (n === 2 ? big(t) || crowd >= 3 || (tough && crowd >= 2) : tough || crowd >= 2) useSkill(h, n);
    });
  }
  h.def.skills.forEach((s, n) => { if (s.heal && ready(h, n) && living().some(p => p.hp < p.max * .6)) useSkill(h, n); });
  if (steer) return [0, 0];

  // 피하기: 걸어서 벗어나고, 터지기 직전이면 구른다
  const zones = autoZones(h), hot = zones.filter(z => inZone(h, z));
  const gaze = S.hazards.find(z => z.kind === 'gaze' && dist(h, z) < z.r && z.delay - z.t < .5);
  if (gaze) { if (gaze.delay - gaze.t < .1) autoRoll(h); return [h.x - gaze.x || 1, h.y - gaze.y]; } // 등을 돌린다
  if (hot.length || (inPool(h) && (!goal || goal.foe))) {
    if (!A.safe || A.safeT <= 0 || zones.some(z => inZone(A.safe, z))) { A.safe = autoEscape(h, zones); A.safeT = .4; }
    const last = hot.some(z => z.delay - z.t < .13 && (z.autoSlip ??= Math.random() < .12) === false);
    if (last) autoRoll(h);
    if (A.safe) return [A.safe.x - h.x, (A.safe.y - h.y) / .8];
  } else A.safe = null;
  if (A.roll <= 0) { // 날아오는 탄과 코앞의 휘두르기
    const shot = S.shots.find(p => !p.mine && dist(p, h) < 62 && (h.x - p.x) * p.vx + (h.y - p.y) * p.vy > 0);
    const blow = S.foes.find(f => f.hp > 0 && f.windup > 0 && f.windup < .14 && dist(f, h) < 44 + 26 * f.def.scale);
    if (shot || blow) { A.roll = .5; if (Math.random() < .6 && autoRoll(h) && shot) return [-shot.vy, shot.vx]; }
  }
  if (!goal) return [0, 0];

  // 걷기
  if (A.key !== goal.key) { A.key = goal.key; A.keyT = 0; }
  if (!goal.foe && (A.keyT += dt) > 22) { A.keyT = 0; A.free = 1.2; if (propsHere().includes(goal.key)) A.skip.add(goal.key); } // 아무리 해도 닿지 않는 것은 포기한다
  const d = dist(h, goal);
  let go = null;
  if (goal.foe) {
    const f = goal.foe, want = h.def.ranged ? h.def.range * .7 : h.def.range * .8 + 10 * f.def.scale;
    if (f.counter > S.time && d < 190) go = [h.x - f.x || 1, h.y - f.y];
    else if (d > want) go = pathDir(mapNo(), h, f);
    else if (h.def.ranged && d < 110) go = [h.x - f.x || 1, h.y - f.y];
  } else if (d > goal.near) go = pathDir(mapNo(), h, goal);
  if (!go) { A.stuck = 0; return [0, 0]; }
  A.stuck += dt;
  if (A.stuck > .8) { if (Math.hypot(h.x - A.x, h.y - A.y) < 14) { A.free = .5; A.way = Math.random() * 6.28; } A.stuck = 0; A.x = h.x; A.y = h.y; }
  if (A.free > 0) { A.free -= dt; A.way ??= Math.random() * 6.28; return [Math.cos(A.way), Math.sin(A.way)]; }
  const n = Math.hypot(...go) || 1, ahead = { x: h.x + go[0] / n * 34, y: h.y + go[1] / n * 28 };
  if (zones.some(z => inZone(ahead, z))) return [0, 0]; // 곧 터질 자리로는 들어가지 않는다
  return go;
}

// ── 고르기 ──
const best = (list, score) => list.reduce((b, o, i) => { const v = score(o, i); return v > b[1] ? [i, v] : b; }, [0, -1e9])[0];
const ROAD_WORTH = { rich: 4.5, boon: 5, item: 4, event: 3.5, gold: 3 }, ROAD_FOR = { rich: 'gear', item: 'gear', gold: 'gold' }, RULE_WORTH = { hush: 1, sneak: 1, altar: 1, horde: -1, champ: -1, rush: -1, storm: -2, dare: -2 };
const autoCard = c => best(c.list, o => c.kind === 'road' ? (ROAD_WORTH[o.gain] || 1) + (ROAD_FOR[o.gain] === autoFor ? 10 : 0) + (RULE_WORTH[o.rule] || 0) : blessed(o.pair) ? 5 : S.party.length < 2 && o.party ? -1 : 0);
function autoAnswer(list) { // 먼저 챙기기로 한 것이 나오는 말을 고른다. 골드는 장비 우선일 때 장비를 사는 데만 쓴다
  const weak = living().reduce((s, h) => s + h.hp / h.max, 0) / living().length;
  return best(list, o => {
    if (o.no) return -1e8;
    const s = o.h || '', has_ = (re, v) => re.test(s) ? v : 0, cut = +(s.match(/체력 -(\d+)%/)?.[1] || 0);
    const gear = /장비|물건/.test(s) || o.gain === 'gear' || o.gain === 'both', gold = !o.cost && /골드/.test(s) || o.gain === 'gold' || o.gain === 'both';
    return (gear ? autoFor === 'gear' ? 12 : 3 : 0) + (gold ? autoFor === 'gold' ? 12 : 2 : 0) + has_(/축복/, 4) + has_(/회복/, 3) + has_(/보호막|받는 피해|치명타/, 2)
      - has_(/대신 새로/, 5) - has_(/싸움|덤빈다|강한 상대|가만있지/, weak < .6 ? 5 : 1.5) - cut / (weak < .5 ? 2 : 7) - (o.cost && !(gear && autoFor === 'gear') ? 20 : 0);
  });
}
let autoWait = 0;
function autoPick(dt) { // 프레임마다: 대화, 선택지, 카드, 모닥불
  if (S?.over && S.stop == null && autoLv) judgeRun();
  if (againOn() && S.over.t > AGAIN_WAIT && !paused && !film && !talking && campEl.hidden) return goAgain();
  if (!autoOn() || paused || !autoAskEl.hidden || film || !campEl.hidden) return;
  dt *= autoSpeed();
  if (talking) { autoWait = talking.shown >= talking.lines[talking.i][1].length ? autoWait + dt : 0; if (autoWait > 1.1) { autoWait = 0; nextLine(); } return; }
  if (asking) { if ((autoWait += dt) > 2) { autoWait = 0; answer(autoAnswer(asking.list)); } return; }
  autoWait = 0;
  const c = S.choice;
  if (c) {
    if (c.t > .9) c.lift = autoCard(c);
    if (c.t > 2) S.camp ? campPick(c.lift) : choose(c.lift);
  } else if (S.camp?.stage === 'rest' && S.camp.t > 4) campPick(0); // 쓰러지나 돌아가나 얻은 것은 그대로라 계속 들어간다
}

// ── 단추 ──
const TOOL_GAP = 7;
const cardsWide = () => innerWidth / hudFit() >= 900; // 영웅 카드가 가로로 놓이는가 (game.js 의 narrow 와 같은 기준)
const cardsLow = () => 84 + (cardsWide() ? 0 : ((S?.party.length || 1) - 1) * 63); // 영웅 카드의 아래 끝 (정보판 단위)
const toolsLow = () => cardsLow() + (44 + TOOL_GAP * 2) / hudFit(); // 단추 줄의 아래 끝
function placeAuto() {
  const g = touchOn ? hudFit() : 1 / unit(), wide = touchOn ? innerWidth >= innerHeight : !narrow(), put = (x, y, w, h) => Object.assign(autoEl.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  if (S?.choice || S?.camp) { // 고르는 카드가 뜨면 제목을 가리지 않게 왼쪽 위 구석으로 비킨다
    Object.assign(dozeBtn.style, wide ? { left: '80px', top: '16px' } : { left: '16px', top: '66px' });
    return put(16, 16, 56, 44);
  }
  if (touchOn) { // 영웅 카드 바로 아래에 한 줄: 멈춤, 오토, 가방, 절전
    const x = 26 * g, top = cardsLow() * g + TOOL_GAP + 'px';
    Object.assign(PADS.pause.style, { left: x + 'px', top, width: '44px', height: '44px' });
    Object.assign(bagBtn.style, { left: x + 108 + 'px', top });
    Object.assign(dozeBtn.style, { left: x + 156 + 'px', top });
    return put(x + 48, parseFloat(top), 56, 44);
  }
  put(wide ? (26 + PARTY_SIZE * 190 + 6) * g : 224 * g, 26 * g, 92, 46);
}
let autoLook = '';
function autoTick() {
  const show = !!S && !S.over && !S.scene && !paused && !film && autoAskEl.hidden && campEl.hidden && titleEl.hidden;
  const look = [show, autoLv, autoFor, touchOn, !!(S?.choice || S?.camp), S?.party.length, innerWidth, innerHeight].join();
  if (look !== autoLook) {
    autoLook = look; autoEl.hidden = !show; placeAuto();
    autoEl.dataset.lv = autoLv;
    const aim = autoFor === 'gold' ? '골드' : '장비';
    autoEl.innerHTML = touchOn ? `오토${autoLv ? `·${aim}` : ''}` : `${AUTO_NAMES[autoLv]}<kbd>O</kbd>${autoLv ? `<small>${aim}</small>` : ''}`; // 터치에서는 그림으로 빠르기를 보인다
    autoEl.ariaLabel = ['오토 꺼짐', '오토 켜짐', '오토 두 배 빠르게'][autoLv];
  }
  // 손을 대지 않는 동안 휴대폰 화면이 꺼지지 않게 한다
  const want = (autoOn() || againOn()) && !paused && !document.hidden;
  if (want && !awake && navigator.wakeLock) { awake = {}; navigator.wakeLock.request('screen').then(l => { awake = l; l.addEventListener('release', () => { awake = null; }); }, () => { awake = { failed: true }; }); }
  if (!want && awake) { awake.release?.(); awake = null; }
}
autoEl.addEventListener('pointerdown', e => e.preventDefault());
autoEl.addEventListener('mousedown', e => e.preventDefault()); // 초점을 가져가면 Space 가 이 단추를 누른다
autoEl.addEventListener('click', nextAuto);
addEventListener('keydown', e => {
  if (autoAskEl.hidden || e.repeat) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (e.code === 'Digit1') endAsk('gold'); else if (e.code === 'Digit2') endAsk('gear'); else if (e.code === 'Digit3') { setAgain(); renderAsk(); } else if (e.code === 'Escape' || e.code === 'KeyO') endAsk('');
}, true);
addEventListener('keydown', e => { if (e.code === 'KeyO' && !e.repeat && !autoEl.hidden) nextAuto(); });
