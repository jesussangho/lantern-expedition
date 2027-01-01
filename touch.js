'use strict';
// 터치 조작: 이동 스틱과 단추. 자리와 크기의 까닭은 모바일-기획.md 4장에 있다.
// 단추는 키보드와 같은 입력(keys, pressed)을 넣는다. 스틱만 방향 값(stick)을 따로 넘긴다.

const padEl = document.getElementById('pad'), stickEl = padEl.querySelector('.stick'), knobEl = stickEl.querySelector('i'), zoneEl = padEl.querySelector('.zone');
const PADS = Object.fromEntries([...padEl.querySelectorAll('[data-k]')].map(b => [b.dataset.n, b]));
const STICK_R = 56, STICK_DEAD = 8;      // 스틱 반지름, 이만큼은 밀어도 서 있는다
// 둥근 단추: 구석에서 중심까지의 가로와 세로, 지름. 보통 크기 기준이고 자리도 크기와 함께 늘어난다
const ROUNDS = { attack: [68, 68, 72], roll: [150, 50, 60], skill0: [132, 126, 56], skill1: [62, 152, 56], ult: [118, 200, 60], talk: [68, 68, 72] };
const ULT_LOW = [206, 104, 60];          // 주소창과 탭 줄로 화면이 낮을 때의 필살기. 위쪽 정보판을 비켜 선다
const PAD_SIZES = [['작게', .88], ['보통', 1], ['크게', 1.15]];
const padScale = () => (PAD_SIZES[volume.pad] || PAD_SIZES[1])[1];
const held = new Map();                  // 손가락 번호 → 누른 단추
let downAt = null, pushed = false, stickId = null, stickAt = null, padMode = '';

// 싸움 단추: 그림, 남은 시간(em), 이름(span). 그림은 앞장선 영웅이 바뀔 때만 다시 그린다
const FIGHT = ['attack', 'roll', 'skill0', 'skill1', 'ult'];
for (const n of FIGHT) PADS[n].innerHTML = `<canvas width="144" height="144"></canvas><em></em><span>${{ attack: '공격', roll: '구르기' }[n] || ''}</span>`;
let iconsOf = null;
function padIcons(h) {
  if (iconsOf === h.id) return;
  iconsOf = h.id;
  FIGHT.forEach((n, i) => {
    const g = PADS[n].querySelector('canvas').getContext('2d'), fx = h.def.skills[i - 2]?.fx;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 144, 144); g.imageSmoothingQuality = 'high';
    if (fx !== undefined) { const w = 176, t = w * FXH / FXW; g.globalCompositeOperation = 'lighter'; g.drawImage(img.effects, fx % 5 * FXW * 2, (fx / 5 | 0) * FXH * 2, FXW * 2, FXH * 2, 72 - w / 2, 66 - t / 2, w, t); g.globalCompositeOperation = 'source-over'; return; }
    g.translate(72, 64); g.scale(2.5, 2.5); (n === 'attack' ? iconSwing : iconRoll)(n === 'roll' ? 5 : 0, 0, g);
  });
}

function setTouch(on) {
  if (touchOn === on) return;
  touchOn = on;
  document.body.classList.toggle('touch', on);
  releasePads(); resize(); placePads(); padTick();
  if (paused) renderPause();
}
function releasePads() { // 창이 뜨거나 화면을 떠나면 누름을 모두 푼다
  for (const b of held.values()) { keys.delete(b.dataset.k); b.classList.remove('down'); }
  held.clear();
  stickId = null; stick.x = stick.y = 0; restStick();
}
// 화면 크기에 따라 달라지는 자리. 카드는 그림판이 그리고, 여기서는 누를 자리만 겹친다
function placePads() {
  const g = hudFit(), wide = cardsWide(), put = (el, x, y, w, h) => Object.assign(el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  for (let i = 0; i < PARTY_SIZE; i++) put(PADS['hero' + i], (26 + (wide ? i * 190 : 0)) * g, (26 + (wide ? 0 : i * 63)) * g - (wide ? 2 : 0), 184 * g, wide ? 44 : 63 * g);
  const s = padScale(), low = ROUNDS.ult[1] * s + 30 * s > innerHeight - 90;
  for (const n in ROUNDS) {
    const [x, y, d] = (n === 'ult' && low ? ULT_LOW : ROUNDS[n]).map(v => v * s);
    put(PADS[n], (leftHand() ? x : innerWidth - x) - d / 2, innerHeight - y - d / 2, d, d);
  }
  zoneEl.style.left = leftHand() ? '55%' : '0';
  restStick();
}
// 아래에서부터 단추가 차지하는 높이 (화면 픽셀). 마을에는 스틱과 대화 단추뿐이다
const padHigh = () => V ? 166 : Math.max(166, 232 * padScale());
// 가로 화면에서 왼쪽과 오른쪽 단추가 차지하는 너비. 마을에는 스틱과 대화 단추뿐이다
function padSides() {
  const s = padScale(), b = V ? 116 : (ROUNDS.ult[1] * s + 30 * s > innerHeight - 90 ? 250 : 196) * s;
  return leftHand() ? [b, 190] : [190, b];
}
// 그림판의 이 자리가 단추나 스틱에 가리는가
function underPad(x, y) {
  if (!touchOn) return false;
  x /= unit(); y /= unit();
  if (Math.hypot(x - stickAt.x, y - stickAt.y) < STICK_R + 6) return true;
  return Object.keys(ROUNDS).some(n => { const q = PADS[n].getBoundingClientRect(); return q.width && Math.hypot(x - q.x - q.width / 2, y - q.y - q.height / 2) < q.width / 2 + 8; });
}
function restStick() {
  const x = innerWidth >= innerHeight ? 112 : 90;
  stickAt = { x: leftHand() ? innerWidth - x : x, y: innerHeight - 100 };
  stickEl.classList.remove('down'); drawStick();
}
function drawStick() {
  stickEl.style.transform = `translate(${stickAt.x - STICK_R}px, ${stickAt.y - STICK_R}px)`;
  knobEl.style.transform = `translate(${stick.x * 30}px, ${stick.y * 30}px)`;
}
function pushStick(e) {
  const dx = e.clientX - stickAt.x, dy = e.clientY - stickAt.y, d = Math.hypot(dx, dy), k = d < STICK_DEAD ? 0 : Math.min(1, d / STICK_R) / d;
  stick.x = dx * k; stick.y = dy * k;
  drawStick();
}

zoneEl.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (stickId !== null) return;
  stickId = e.pointerId; zoneEl.setPointerCapture(e.pointerId);
  stickAt = { x: clamp(e.clientX, STICK_R, innerWidth - STICK_R), y: clamp(e.clientY, STICK_R, innerHeight - STICK_R) };
  stickEl.classList.add('down'); downAt = e; pushed = false; pushStick(e);
});
zoneEl.addEventListener('pointermove', e => { if (e.pointerId !== stickId) return; if (Math.hypot(e.clientX - downAt.clientX, e.clientY - downAt.clientY) > 10) pushed = true; pushStick(e); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) zoneEl.addEventListener(ev, e => { if (e.pointerId !== stickId) return; stickId = null; stick.x = stick.y = 0; restStick(); });

zoneEl.addEventListener('click', e => { if (!pushed) tapTown(e); });
canvas.addEventListener('click', e => { if (touchOn) tapTown(e); });

padEl.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-k]');
  if (!b) return;
  e.preventDefault();
  b.setPointerCapture(e.pointerId); // 옆 단추로 미끄러져도 처음 누른 단추로 남는다
  held.set(e.pointerId, b); b.classList.add('down');
  pressed.add(b.dataset.k); keys.add(b.dataset.k);
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) padEl.addEventListener(ev, e => {
  const b = held.get(e.pointerId);
  if (!b) return;
  held.delete(e.pointerId);
  if (![...held.values()].includes(b)) { b.classList.remove('down'); keys.delete(b.dataset.k); }
});

// 지금 화면에 맞는 단추 묶음
function padNow() {
  if (!touchOn || paused || !autoAskEl.hidden || !campEl.hidden || !titleEl.hidden) return 'none';
  if (talking || asking) return S && !S.scene && !S.over && !S.choice && !S.camp && !film ? 'talk' : 'none'; // 말하는 동안에는 멈춤 단추의 자리만 지킨다
  if (film) return 'film';
  if (V) return 'town';
  if (!S || S.scene) return 'none';
  if (S.over) return S.over.t > 1 ? S.over.won || S.night ? 'won' : 'lost' : 'none';
  return S.choice || S.camp ? 'pick' : 'fight';
}
const put = (el, name, v) => { if (el[name] !== v) el[name] = v; };
const shade01 = (el, v) => { const s = Math.round(clamp(v, 0, 1) * 100) + '%'; if (el.dataset.left !== s) { el.dataset.left = s; el.style.setProperty('--left', s); } };
function padTick() { // 프레임마다: 바뀐 것만 고친다
  const mode = padNow();
  if (mode !== padMode) {
    padMode = mode; padEl.dataset.mode = mode; padEl.hidden = mode === 'none'; releasePads();
    put(PADS.pause, 'textContent', mode === 'film' ? '건너 뛰기' : mode === 'town' ? '설정' : '멈춤');
    if (mode === 'fight' && innerHeight > innerWidth && !keep.get('lantern-turn-hint')) { keep.set('lantern-turn-hint', '1'); S.banner = { text: '가로로 돌리면 더 넓게 보입니다', t: 3.5 }; }
  }
  if (mode === 'town') put(PADS.talk, 'hidden', !nearSpot());
  if (mode !== 'fight') return;
  const h = leader();
  for (let i = 0; i < PARTY_SIZE; i++) { const p = S.party[i]; put(PADS['hero' + i], 'hidden', !p); if (p) put(PADS['hero' + i], 'ariaLabel', `${p.def.name} 앞장세우기`); }
  padIcons(h);
  shade01(PADS.roll, h.dashCool / rollCool(h));
  [0, 1].forEach(n => {
    const b = PADS['skill' + n], [, num, name] = b.children, on = h.ranks[n] > 0, wait = on && h.cools[n] > 0;
    put(num, 'textContent', !on ? `Lv.${SKILL_LEVEL[n]}` : wait ? String(Math.ceil(h.cools[n])) : '');
    put(name, 'textContent', h.def.skills[n].name);
    put(b, 'ariaLabel', h.def.skills[n].name);
    b.classList.toggle('off', !on); b.classList.toggle('wait', wait);
    shade01(b, on ? h.cools[n] / cooldown(h, n) : 0);
  });
  const on = h.ranks[2] > 0, full = on && h.ult >= ULT_COST();
  put(PADS.ult.children[1], 'textContent', !on ? `Lv.${SKILL_LEVEL[2]}` : full ? '' : `${Math.floor(h.ult)}%`);
  put(PADS.ult.children[2], 'textContent', '필살기');
  PADS.ult.classList.toggle('off', !on); PADS.ult.classList.toggle('full', full);
  shade01(PADS.ult, on ? 1 - h.ult / ULT_COST() : 0);
}

addEventListener('resize', placePads);
// 손가락이 닿으면 터치로, 키보드를 누르면 키보드로 바뀐다
// 휴대폰과 태블릿은 어쩌다 들어온 글쇠 하나에 단추를 잃지 않게, 이동 글쇠를 2초 안에 세 번 눌러야 바꾼다
const fingers = matchMedia('(pointer: coarse)').matches;
let typed = [];
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setTouch(true); }, true);
addEventListener('keydown', e => {
  if (!touchOn || !e.code || /^(Audio|Volume|Browser|Power)/.test(e.code)) return;
  if (fingers) {
    if (e.repeat || !/^(Key[WASD]|Arrow)/.test(e.code)) return;
    typed = [...typed.filter(t => e.timeStamp - t < 2000), e.timeStamp];
    if (typed.length < 3) return;
    typed = [];
  }
  setTouch(false);
}, true);
addEventListener('blur', releasePads);
addEventListener('gesturestart', e => e.preventDefault()); // 아이폰의 두 손가락 확대
document.addEventListener('visibilitychange', () => { // 전화가 오거나 다른 앱으로 가면 멈춘다
  if (!document.hidden) return;
  releasePads();
  if (touchOn && !dozing && !paused && campEl.hidden && !talking && !asking && !film && (V || S && !S.over)) openPause();
});
placePads();
if (fingers) setTouch(true); // 손가락이 기본인 기기는 처음부터
