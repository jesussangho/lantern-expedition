'use strict';
// 화면: 창 크기에 맞춘 고해상도 캔버스, 움직이는 캐릭터, 빛과 날씨, 석재 UI.

const FW = 150, FH = 96, FOOT = 92, SS = 3;   // 캐릭터 칸(원본 픽셀), 발 높이, 저장 배수
const FXW = 256, FXH = 208;
// 동작 시트가 따로 있는 직업(캐릭터 행 번호). assets/anim/hero<행>.webp 는 build_anim.js 가 만든다
const ANIMATED = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
// 장비와 재료 아이콘 시트. build_icons.js 가 만든다. 미리 받아 두어 창을 열 때 바로 보인다
const ICONS = ['weapon', 'armor', 'charm', 'mats', 'relic', 'classrelic', 'mats2'];
// 어긋난 장은 걷는 순서에서 뺀다. '행/줄': 쓸 장의 순서
// 성직자 뒷모습 첫 장과 흑마법사 뒷모습 2번째 장은 지팡이가 반대 손에 있다
// 팔라딘은 칼이 사라지는 장, 정령사는 두 불꽃이 뒤바뀐 장을 빼고, 권법가는 주먹을 든 장만 쓴다
const WALK_ORDER = { '1/2': [1, 2, 1, 3], '10/2': [0, 2, 3, 2], '13/2': [0, 1, 3, 1], '15/2': [0, 0, 2, 2], '19/2': [0, 1, 3, 1] };
const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d');
const shade = document.createElement('canvas'), sctx = shade.getContext('2d');
let VW = 1067, VH = 600, Z = 1, R = 1;        // UI 논리 크기, 맵 배율, 실제 픽셀 배율
let touchOn = false;                          // 터치로 하는 중인가 (touch.js)
const unit = () => VW / innerWidth;           // 화면 1픽셀의 논리 크기
// 터치 화면의 정보판 배율. 화면에서 늘 0.7배로 보이고, 기준(가로 844, 세로 375)보다 좁은 휴대폰에서만 줄인다
const hudFit = () => .7 * Math.min(1, innerWidth / (innerWidth >= innerHeight ? 844 : 375));
// 고르는 카드의 배율. 세로 화면에서는 카드를 위아래로 쌓고 글자가 읽히게 키운다
const stacked = () => touchOn && VH > VW;
const pickFit = () => stacked() ? Math.min(.8, innerHeight / 1040, innerWidth / 290) : innerWidth / VW;
const leftHand = () => touchOn && !!volume.left; // 왼손잡이: 스틱과 단추의 좌우를 바꾼다
function hud(fn, fit = hudFit()) { // 정보판을 그리는 동안만 논리 크기를 바꾼다
  if (!touchOn) return fn();
  const k = fit * unit(), w = VW, h = VH;
  ctx.save(); ctx.scale(k, k); VW = w / k; VH = h / k;
  try { fn(); } finally { VW = w; VH = h; ctx.restore(); }
}
const worldW = () => VW / Z, worldH = () => VH / Z;
// 터치 화면에서는 맵 가장자리에 서도 단추나 스틱 밑으로 숨지 않게, 단추가 차지하는 만큼 맵 밖까지 더 보여 준다
// 세로는 위아래, 가로는 좌우에 여유를 둔다. 싸움에서는 위쪽 단추(멈춤·오토·가방·절전)도 비켜야 한다
function camAt(x, y) {
  const k = unit() / Z, [l, r] = touchOn && !stacked() ? padSides() : [0, 0];
  return [clamp(x - worldW() / 2, -l * k, MAP_W - worldW() + r * k), clamp(y - worldH() / 2, stacked() && !V ? -150 * k : 0, MAP_H - worldH() + (stacked() ? padHigh() * k : 0))];
}

function resize() {
  const a = innerWidth / innerHeight;
  if (a >= 1.25) { VH = touchOn ? Math.round(clamp(innerHeight / .7, 560, 680)) : 680; VW = Math.round(VH * a); } else { VW = 800; VH = Math.round(800 / a); }
  Z = Math.max(1, VW / MAP_W, VH / MAP_H);
  // 화소가 너무 많으면 느려지므로 상한을 두고, 그래도 느리면 pace() 가 crispness 을 낮춘다
  R = Math.min(2.5, innerWidth * (devicePixelRatio || 1) / VW, Math.sqrt(2.7e6 / (VW * VH))) * crispness;
  canvas.width = Math.round(VW * R); canvas.height = Math.round(VH * R);
  shade.width = VW >> 1; shade.height = VH >> 1;
  panels.clear();
  if (img.ui?.corner) fitRim();
}
const panels = new Map();
let crispness = 1, slow = 0;
function pace(ms) { // 프레임이 계속 밀리면 해상도를 한 단계 낮춘다
  slow = ms > 24 && ms < 200 ? slow + 1 : Math.max(0, slow - 2);
  if (slow > 90 && crispness > .55) { crispness *= .82; slow = 0; resize(); }
}
addEventListener('resize', resize);

const img = {};
let picsDone = 0, picsAll = 1, farReady = false, farLoad = null;
// 달온의 그림은 커서, 배를 탈 수 있게 된 사람만 받는다
const FAR_MAPS = [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38];
const farArt = () => farLoad ??= Promise.all([loadPic('monsters2', 'assets/monsters2.webp'), loadPic('npc2', 'assets/npc2.webp'), ...FAR_MAPS.map(n => loadPic('maps.' + n, `assets/maps/${n}.webp`))])
  .then(() => { farReady = true; }, e => { farLoad = null; throw e; });
const loadPic = (key, src, tries = 6) => new Promise((ok, fail) => { // 연결이 끊기면 잠시 뒤 다시 받는다
  const i = new Image();
  i.onload = () => { loadNote(++picsDone / picsAll); const path = key.split('.'); if (path[1]) (img[path[0]] ??= {})[path[1]] = i; else img[key] = i; ok(); };
  i.onerror = () => tries > 0 ? setTimeout(() => loadPic(key, src, tries - 1).then(ok, fail), 250) : fail(); i.src = src;
});
const loadArt = far => { const near = Object.keys(MAPS).filter(n => !FAR_MAPS.includes(+n)); picsAll = 8 + near.length + ANIMATED.size + ICONS.length + (far ? 2 + FAR_MAPS.length : 0); return Promise.all([
  ...(far ? [farArt()] : []),
  loadPic('heroes', 'assets/heroes.webp'), loadPic('monsters', 'assets/monsters.webp'), loadPic('npc1', 'assets/npc1.webp'), loadPic('effects', 'assets/effects.webp'),
  ...['corner', 'gem', 'edge', 'stone'].map(n => loadPic('ui.' + n, `assets/ui/${n}.webp`)),
  ...[...ANIMATED].map(n => loadPic('anim.' + n, `assets/anim/hero${n}.webp`)),
  ...ICONS.map(n => loadPic('icons.' + n, `assets/icons/${n}.webp`)),
  ...near.map(n => loadPic('maps.' + n, `assets/maps/${n}.webp`)),
]).then(resize); };

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };

// ── 캐릭터: 한 장뿐인 그림을 휘어 걷는 동작 8장을 만든다 ──
const WALK = 8, baked = new Map(), masks = new WeakMap();
const MANY_LEGS = new Set(['monsters2', 'monsters13', 'monsters15', 'monsters11', 'monsters19', ...[0, 5, 8, 10, 16, 17, 18].map(n => 'monsters2/' + n)]);
const NO_LEGS = new Set(['monsters0', 'monsters1', 'monsters9', 'monsters12', 'monsters16', 'monsters8', ...[2, 6, 7, 11, 12, 14, 19].map(n => 'monsters2/' + n)]); // 달온의 시트는 이름과 행 사이에 / 를 둔다. 붙여 쓰면 monsters 21행과 헷갈린다
const legKey = (sheet, row) => sheet === 'monsters2' ? `${sheet}/${row}` : sheet + row;
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

function bake(sheet, row, dir, hi) {
  const key = `${sheet}/${row}/${dir}/${hi}`;
  if (baked.has(key)) return baked.get(key);
  const k = hi ? 3 : 2, w = FW * k, h = FH * k, own = sheet === 'heroes' && ANIMATED.has(row);
  const line = [0, 2, 1, 1][dir], flip = dir === 3; // 동작 시트에서 이 방향의 줄
  // 옆 걷기의 4번째 장은 칼이 아래로 내려간 시트가 있어 2번째 장(발 모음)을 다시 쓴다
  const order = WALK_ORDER[`${row}/${line}`] || (dir < 2 ? [0, 1, 2, 3] : [0, 1, 2, 1]);
  const base = own ? animCell(row, line, order[dir < 2 ? 0 : 1], w, h, flip) : mk(w, h), g = base.getContext('2d', { willReadFrequently: true });
  if (!own) { g.imageSmoothingQuality = 'high'; g.drawImage(img[sheet], dir * FW * SS, row * FH * SS, FW * SS, FH * SS, 0, 0, w, h); }
  const set = { idle: base, walk: [], k };
  baked.set(key, set);
  if (own) {
    const swing = mirrored => [0, 1, 2, 3].map(c => animCell(row, 3, c, w, h, mirrored));
    if (dir !== 1) { set.attack = swing(flip); set.attackR = swing(dir !== 2); } // 위를 볼 때의 공격 그림은 없다
    set.walk = order.map(c => animCell(row, line, c, w, h, flip));
    return set;
  }
  if (NO_LEGS.has(legKey(sheet, row))) return set;
  const src = g.getImageData(0, 0, w, h), S0 = src.data;
  let sum = 0, cnt = 0;
  for (let y = 78 * k; y < 90 * k; y++) for (let x = 40 * k; x < 110 * k; x++) if (S0[(y * w + x) * 4 + 3] > 128) { sum += x; cnt++; }
  const cx = cnt ? sum / cnt / k : 75, many = MANY_LEGS.has(legKey(sheet, row)), side = dir > 1;
  const hip = many ? 62 : 68;
  for (let f = 0; f < WALK; f++) {
    const p = f / WALK * Math.PI * 2, out = g.createImageData(w, h), D = out.data;
    for (let y = 0; y < h; y++) {
      const sy = y / k, t = smooth((sy - hip) / (86 - hip)), up = Math.max(0, (hip - sy) / 60);
      for (let x = 0; x < w; x++) {
        const sx = x / k, off = sx - cx;
        let dx = 0, dy = 0;
        if (t > 0) {
          const near = many ? 1 : 1 - smooth((Math.abs(off) - 19) / 8);
          const leg = many ? p + Math.sign(Math.sin(sx * .28)) * 1.57 : p;
          const s = many ? 1 : Math.max(-1, Math.min(1, off / 5));
          const lift = many ? Math.max(0, Math.sin(leg)) : Math.max(0, Math.sin(p) * s);
          dy = 4.2 * lift * t * near;
          if (side || many) dx = (many ? Math.cos(leg) : Math.cos(p) * s) * 3.2 * t * near;
        } else dx = Math.sin(p) * 1.1 * up;     // 윗몸은 반대로 살짝 흔들린다
        const X = (sx + dx) * k, Y = (sy + dy) * k, x0 = Math.floor(X), y0 = Math.floor(Y);
        if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) continue;
        const fx = X - x0, fy = Y - y0, i = (y0 * w + x0) * 4, o = (y * w + x) * 4;
        const a = S0[i + 3] * (1 - fx) * (1 - fy), b = S0[i + 7] * fx * (1 - fy), c = S0[i + w * 4 + 3] * (1 - fx) * fy, d = S0[i + w * 4 + 7] * fx * fy, A = a + b + c + d;
        if (A < 1) continue;
        for (let q = 0; q < 3; q++) D[o + q] = (S0[i + q] * a + S0[i + 4 + q] * b + S0[i + w * 4 + q] * c + S0[i + w * 4 + 4 + q] * d) / A;
        D[o + 3] = A;
      }
    }
    const c = mk(w, h); c.getContext('2d').putImageData(out, 0, 0);
    set.walk.push(c);
  }
  return set;
}
function mask(c, color) { // 한 색으로 채운 실루엣 (맞았을 때 흰색, 그림자 검정)
  let m = masks.get(c); if (!m) masks.set(c, m = {});
  if (!m[color]) {
    const o = m[color] = mk(c.width, c.height), g = o.getContext('2d');
    g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, o.width, o.height);
  }
  return m[color];
}
// 동작 시트의 한 칸. 줄: 0 아래 걷기, 1 왼쪽 걷기, 2 위 걷기, 3 왼쪽 공격. 오른쪽은 좌우를 뒤집는다
function animCell(row, r, col, w, h, flip) {
  const c = mk(w, h), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  if (flip) { g.translate(w, 0); g.scale(-1, 1); }
  g.drawImage(img.anim[row], col * FW * SS, r * FH * SS, FW * SS, FH * SS, 0, 0, w, h);
  return c;
}
// o: gleam(낀 장비의 강화 수치, 7부터 빛난다), dir, walk(걸음 위상, 걷지 않으면 null), time, lift, rot, sx, sy, alpha, flash, seed, shadow
function drawUnit(sheet, row, x, y, scale, o = {}) {
  const set = bake(sheet, row, o.dir || 0, scale > 1.6), time = (o.time || 0) + (o.seed || 0);
  const moving = o.walk != null && set.walk.length;
  let c = moving ? set.walk[Math.floor(((o.walk / 6.283) % 1 + 1) % 1 * set.walk.length)] : set.idle;
  if (o.attack != null && set.attack) c = (o.mirror ? set.attackR : set.attack)[o.attack < .2 ? 0 : o.attack < .42 ? 1 : o.attack < .78 ? 2 : 3]; // 치켜들기 → 베기 → 뻗기 → 거두기
  const w = FW * scale, h = FH * scale, breathe = moving || o.still ? 0 : Math.sin(time * 2.6) * .014;
  const bob = moving ? Math.abs(Math.sin(o.walk)) * 2.6 * scale : 0, lift = (o.lift || 0) + bob;
  if (o.shadow !== false) {
    glow(x, y, 34 * scale, '#000', .55 * (o.alpha ?? 1), .34);
    ctx.save();
    ctx.globalAlpha = .26 * (o.alpha ?? 1);
    ctx.translate(x, y - 1); ctx.transform(1, 0, -.75, .34, 0, 0);
    ctx.drawImage(mask(set.idle, '#000'), -w / 2, -FOOT * scale - lift, w, h);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y - lift);
  ctx.rotate((o.rot || 0) + (moving ? Math.sin(o.walk) * .025 : 0));
  ctx.scale((o.sx || 1) * (1 - breathe * .6), (o.sy || 1) * (1 + breathe));
  const shineOn = gleamAt(o.gleam)?.[0], beat = .8 + .2 * Math.sin(time * 3.2);
  if (shineOn) { // 강화한 장비의 빛: 뒤의 후광과 몸을 두르는 테두리
    const rim = mask(c, shineOn), r = 2.6 * scale;
    ctx.globalCompositeOperation = 'lighter';
    glow(0, -36 * scale, 54 * scale, shineOn, .5 * beat * (o.alpha ?? 1), 1.1);
    ctx.globalCompositeOperation = 'source-over'; // 더하면 색이 하얗게 떠서 테두리는 그대로 칠한다
    ctx.globalAlpha = .5 * beat * (o.alpha ?? 1);
    for (let i = 0; i < 8; i++) ctx.drawImage(rim, -w / 2 + Math.cos(i * .785) * r, -FOOT * scale + Math.sin(i * .785) * r, w, h);
  }
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.drawImage(c, -w / 2, -FOOT * scale, w, h);
  if (shineOn) { // 떠오르는 불티. 강화가 높을수록 많다
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0, n = Math.min(15, (o.gleam - 6) * 3); i < n; i++) { const q = (time * .55 + i / n) % 1; glow(Math.sin(i * 2.4 + time) * 25 * scale, (-6 - q * 82) * scale, (4.5 * (1 - q) + 1) * scale, i % 3 ? shineOn : '#ffffff', (1 - q) * .9 * (o.alpha ?? 1)); }
    ctx.globalCompositeOperation = 'source-over';
  }
  if (o.flash > 0) { ctx.globalAlpha = Math.min(.85, o.flash) * (o.alpha ?? 1); ctx.drawImage(mask(c, o.flashColor || '#fff'), -w / 2, -FOOT * scale, w, h); }
  ctx.restore();
}
// 메뉴와 대화창의 초상화
// 직업마다 그림 속 머리의 자리가 다르다. 첫 장에서 머리를 찾아 두고 얼굴과 초상을 가운데에 놓는다
const heads = new Map();
function headOf(sheet, row) { // { pic, top, x, y: 칸 안의 머리 가운데와 정수리, l, r: 그림의 양 끝 }
  const key = `${sheet}/${row}`;
  if (heads.has(key)) return heads.get(key);
  const own = sheet === 'heroes' && ANIMATED.has(row), pic = own ? img.anim[row] : img[sheet], top = own ? 0 : row * FH * SS;
  const c = mk(FW, FH), q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(pic, 0, top, FW * SS, FH * SS, 0, 0, FW, FH);
  const D = q.getImageData(0, 0, FW, FH).data, runs = [];
  let l = FW, r = 0;
  for (let y = 0; y < FH; y++) { // 줄마다 가장 길게 이어진 곳. 가는 무기와 지팡이는 걸러진다
    let best = 0, mid = 0, n = 0;
    for (let x = 0; x <= FW; x++) {
      if (x < FW && D[(y * FW + x) * 4 + 3] > 110) { n++; l = Math.min(l, x); r = Math.max(r, x); continue; }
      if (n > best) { best = n; mid = x - n / 2; }
      n = 0;
    }
    runs.push([best, mid]);
  }
  const y = Math.max(0, runs.findIndex(([n]) => n >= 12)), face = runs.slice(y + 5, y + 24).map(v => v[1]).sort((p, q) => p - q);
  const head = { pic, top, x: face[face.length >> 1] ?? FW / 2, y, l, r };
  heads.set(key, head);
  return head;
}
function portraitOn(c, sheet, row) {
  const g = c.getContext('2d'), h = headOf(sheet, row), k = c.width / FW;
  const dx = clamp(FW / 2 - h.x, Math.min(0, 2 - h.l), Math.max(0, FW - 2 - h.r)); // 무기가 잘리지 않는 만큼만 옮긴다
  g.clearRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
  g.drawImage(h.pic, 0, h.top, FW * SS, FH * SS, dx * k, 0, c.width, c.height);
}

// ── 빛 ──
const glows = {};
function glowTex(color) {
  if (glows[color]) return glows[color];
  const c = mk(128, 128), g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64), n = parseInt(color.slice(1).length === 3 ? color.slice(1).replace(/./g, '$&$&') : color.slice(1), 16);
  const rgb = `${n >> 16},${n >> 8 & 255},${n & 255}`;
  for (const [s, a] of [[0, 1], [.25, .72], [.5, .34], [.75, .1], [1, 0]]) r.addColorStop(s, `rgba(${rgb},${a})`);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return glows[color] = c;
}
function glow(x, y, r, color, a = 1, flat = 1) {
  ctx.globalAlpha = Math.max(0, Math.min(1, a));
  ctx.drawImage(glowTex(color), x - r, y - r * flat, r * 2, r * 2 * flat);
  ctx.globalAlpha = 1;
}
function drawMoon(x, y, r, a = 1) { // 보름달. 달무리와 얼룩까지
  ctx.globalCompositeOperation = 'lighter'; glow(x, y, r * 5, '#8fb4ff', .35 * a); glow(x, y, r * 2.2, '#dfeaff', .6 * a); ctx.globalCompositeOperation = 'source-over';
  const disc = (dx, dy, k, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, k * r, 0, 7); ctx.fill(); };
  ctx.globalAlpha = a; disc(0, 0, 1.05, '#26325a'); disc(0, 0, 1, '#f4f6ff'); ctx.globalAlpha = a * .7;
  for (const [dx, dy, k] of [[-.35, -.25, .22], [.3, -.42, .13], [.28, .3, .26], [-.3, .42, .12], [.62, -.05, .1]]) disc(dx, dy, k, '#cdd6ee');
  ctx.globalAlpha = 1;
}
const flicker = (t, i) => .86 + .09 * Math.sin(t * 9 + i * 2.1) + .05 * Math.sin(t * 23 + i * 5);

// 맵마다의 빛 [x, y, 반지름, 색, 세기]와 공기
const FIRE = '#ff9a3c';
const AIR = {
  20: { air: 'dust', water: [[640, 190], [940, 170], [980, 290], [545, 500]], lights: [[258, 520, 70, FIRE, .5], [306, 500, 70, FIRE, .5], [156, 505, 80, FIRE, .35], [645, 655, 90, FIRE, .5], [715, 640, 90, FIRE, .5], [935, 515, 130, FIRE, .6], [790, 85, 150, '#ffe2a0', .5], [543, 400, 90, '#9fe8ff', .4]] },
  21: { air: 'dust', water: [[260, 110], [480, 60], [250, 220], [420, 320], [820, 440], [160, 640], [400, 620]] },
  22: { air: 'wisp', fog: '#2a5a6a', water: [[330, 150], [480, 200], [950, 690]], lights: [[330, 240, 110, '#5affc0', .5], [960, 320, 100, '#5affc0', .5], [1018, 436, 110, '#5affc0', .5], [936, 628, 130, '#5affc0', .5]] },
  23: { air: 'dust', lights: [[365, 186, 130, FIRE, .6], [978, 204, 130, FIRE, .6]] },
  24: { air: 'bubble', fog: '#3aa0b0', water: [[520, 80], [400, 300], [620, 260], [480, 420]] },
  25: { air: 'bubble', fog: '#3a90b0', water: [[540, 120], [760, 220], [440, 480], [640, 480]], lights: [[182, 578, 90, '#fff0e0', .4], [810, 348, 80, '#fff0e0', .4]] },
  26: { air: 'bubble', fog: '#1c4a78', lights: [[186, 112, 120, '#4affe0', .5], [336, 215, 120, '#4affd0', .45], [124, 295, 110, '#4affc0', .45], [720, 165, 120, '#4affe0', .45], [965, 130, 120, '#d060ff', .5], [930, 295, 130, '#50e0ff', .5], [245, 615, 130, '#4affd0', .5], [925, 580, 130, '#d080ff', .5], [760, 625, 120, '#50d8ff', .45]] },
  27: { air: 'dust', lights: [[660, 142, 130, FIRE, .55], [968, 212, 140, FIRE, .55], [543, 135, 90, FIRE, .35]] },
  28: { air: 'ember', fog: '#4a3a34', lights: [[745, 262, 170, '#ff5a20', .6], [720, 420, 210, '#ff5a20', .4], [570, 142, 80, '#ff5a30', .35]] },
  30: { air: 'dust', fog: '#c8a060', lights: [[195, 98, 200, '#ffd070', .5]] },
  31: { air: 'dust', lights: [[82, 342, 110, '#50d8ff', .6], [288, 280, 100, '#50d8ff', .55], [437, 238, 80, '#50d8ff', .5], [622, 242, 80, '#50d8ff', .5], [773, 278, 100, '#50d8ff', .55], [978, 340, 110, '#50d8ff', .6]] },
  32: { air: 'dust', lights: [[530, 540, 260, '#90b8ff', .25], [200, 668, 90, '#90d0ff', .5], [158, 510, 60, '#a0e0ff', .5], [522, 190, 130, '#ffe0a0', .3]] },
  33: { air: 'leaf', water: [[335, 290], [770, 440], [850, 470]], lights: [[60, 90, 260, '#fff0b0', .4]] },
  34: { air: 'dust', fog: '#f0c0d8', lights: [[530, 380, 260, '#fff4d0', .25]] },
  35: { air: 'wisp', fog: '#3a5078', lights: [[537, 450, 240, '#60b8ff', .45], [265, 60, 120, '#b8dcff', .5], [885, 80, 140, '#b8dcff', .5]] },
  36: { air: 'snow', fog: '#6ab0c8', lights: [[700, 80, 300, '#6affb0', .3], [350, 80, 240, '#6affb0', .25]] },
  37: { air: 'dust', fog: '#3a5088', lights: [[425, 205, 110, FIRE, .6], [640, 205, 110, FIRE, .6], [215, 245, 110, FIRE, .55], [52, 370, 90, FIRE, .5], [530, 480, 260, '#9fc4ff', .3]] },
  38: { air: 'wisp', fog: '#3a5aa0', lights: [[730, 210, 260, '#cfe4ff', .5], [530, 470, 300, '#fff2d0', .25]] },
  29: { air: 'dust', lights: [[537, 440, 300, '#ffe6b0', .22]] },
  0: { air: 'firefly' }, 1: { air: 'dust' }, 2: { air: 'firefly', water: [[300, 640], [900, 480], [640, 690], [100, 650]] },
  3: { air: 'dust', lights: [[426, 232, 150, FIRE, .5], [338, 602, 150, FIRE, .5], [660, 562, 150, FIRE, .5]] },
  4: { air: 'leaf' }, 5: { air: 'leaf' }, 6: { air: 'firefly', fog: '#1c4a55' },
  7: { air: 'spore', fog: '#2c5a44', water: [[480, 260], [200, 420], [840, 450], [560, 640]] },
  8: { air: 'dust', water: [[860, 560], [700, 720], [960, 120], [300, 700], [120, 660]] },
  9: { air: 'dust', lights: [[132, 316, 140, FIRE, .55], [456, 154, 140, FIRE, .55], [606, 154, 140, FIRE, .55], [924, 314, 140, FIRE, .55]] },
  10: { air: 'ember', lights: [[596, 150, 130, FIRE, .5], [922, 312, 130, FIRE, .5], [380, 218, 80, FIRE, .35], [526, 575, 210, FIRE, .7]] },
  11: { air: 'spore', fog: '#2a5a4a', water: [[420, 470], [640, 480], [520, 560], [330, 640], [760, 640]] },
  12: { air: 'wisp', fog: '#3b4a78' }, 13: { air: 'snow', fog: '#7ab4e0', lights: [[620, 190, 240, '#8fd8ff', .3]] },
  14: { air: 'ember', fog: '#5a1c10', lights: [[230, 165, 170, '#ff6a20', .6], [800, 165, 210, '#ff6a20', .7], [400, 390, 190, '#ff5a18', .4], [600, 490, 230, '#ff5a18', .45], [560, 680, 260, '#ff5a18', .45], [900, 610, 200, '#ff5a18', .4]] },
  15: { air: 'firefly', lights: [[768, 248, 130, '#ffc860', .5], [528, 502, 130, '#9fe8ff', .3]] },
  16: { air: 'wisp', fog: '#2c2450', lights: [[320, 130, 130, '#7aa8ff', .4], [524, 100, 150, '#b88aff', .45], [730, 136, 130, '#7aa8ff', .4], [734, 470, 130, FIRE, .5]] },
  17: { air: 'ember', lights: [[240, 236, 110, FIRE, .5], [412, 144, 110, FIRE, .5], [572, 244, 130, FIRE, .55], [290, 406, 130, FIRE, .55], [868, 366, 130, FIRE, .55], [592, 550, 140, FIRE, .55], [50, 590, 170, '#ff5a18', .5], [1000, 700, 170, '#ff5a18', .5]] },
  18: { air: 'dust', lights: [[86, 312, 130, FIRE, .5], [444, 142, 130, FIRE, .5], [606, 136, 130, FIRE, .5], [974, 312, 130, FIRE, .5]] },
  // 마지막 칸은 그림 위의 생성 표식 자리에 보랏빛 안개가 낀다
  19: { air: 'wisp', fog: '#5a2a90', lights: [[928, 140, 170, '#c070ff', .5], [620, 620, 260, '#8a40e0', .4]] },
};
// 앞에 서 있는 물체: 발이 base 보다 위쪽이면 물체 뒤로 가려진다
const FRONTS = {
  20: [[578, [[412, 530], [438, 490], [500, 462], [500, 440], [512, 428], [530, 410], [528, 392], [544, 376], [560, 392], [562, 412], [580, 430], [588, 452], [590, 462], [645, 485], [680, 530], [660, 568], [600, 588], [490, 588], [430, 570]]],
       [640, [[246, 480], [276, 462], [290, 462], [318, 482], [318, 516], [300, 514], [292, 500], [292, 590], [300, 600], [296, 642], [260, 642], [258, 600], [276, 590], [276, 500], [268, 540], [248, 540]]],
       [528, [[778, 394], [794, 394], [796, 526], [772, 528], [772, 518], [784, 512]]],
       [655, [[780, 584], [806, 574], [900, 600], [884, 622], [888, 640], [850, 658], [800, 636], [812, 616]]],
       [752, [[630, 622], [676, 590], [692, 590], [728, 606], [728, 660], [704, 658], [700, 630], [692, 628], [690, 752], [672, 752], [672, 630], [660, 678], [632, 678]]],
       [752, [[716, 742], [766, 694], [806, 694], [862, 716], [862, 752], [716, 752]]]],
  21: [[540, [[776, 516], [830, 466], [900, 464], [960, 506], [926, 538], [870, 546], [790, 536]]], [694, [[762, 580], [790, 590], [812, 582], [850, 584], [862, 636], [886, 660], [880, 694], [772, 700]]]],
  22: [[432, [[585, 0], [640, 0], [634, 160], [630, 384], [650, 410], [636, 436], [560, 436], [540, 412], [568, 384], [574, 160]]], [640, [[214, 536], [238, 518], [282, 542], [284, 640], [216, 638]]]],
  0: [[490, [[438, 388], [464, 304], [570, 330], [602, 364], [584, 376], [590, 470], [560, 498], [480, 498], [460, 470], [464, 402]]]],
  3: [[330, [[412, 322], [424, 260], [414, 222], [426, 204], [438, 222], [430, 262], [442, 322]]], [694, [[316, 692], [330, 620], [322, 590], [334, 560], [346, 590], [340, 622], [362, 692]]], [662, [[642, 660], [654, 590], [646, 560], [658, 528], [672, 560], [664, 592], [682, 660]]]],
  5: [[455, [[250, 350], [284, 312], [300, 318], [356, 318], [358, 380], [318, 400], [316, 462], [292, 462], [290, 412], [254, 420]]],
      [700, [[622, 650], [660, 592], [720, 576], [780, 590], [828, 640], [818, 700], [740, 714], [652, 702]]],
      [618, [[428, 560], [440, 542], [600, 474], [616, 484], [614, 556], [442, 636], [430, 636]]],
      [708, [[300, 595], [338, 566], [372, 568], [380, 604], [370, 712], [340, 712], [338, 634], [306, 634]]],
      [362, [[890, 345], [898, 298], [950, 262], [1004, 272], [1030, 325], [1016, 362], [920, 366]]],
      [500, [[10, 505], [190, 402], [218, 402], [218, 492], [140, 520], [14, 556]]], [470, [[800, 352], [830, 354], [906, 392], [906, 478], [830, 436], [802, 436]]], [525, [[906, 392], [1048, 455], [1048, 550], [960, 515], [906, 478]]]],
  6: [[682, [[712, 628], [726, 600], [758, 583], [796, 590], [812, 622], [834, 650], [826, 684], [690, 684], [686, 650]]]],
  9: [[655, [[478, 640], [620, 566], [652, 582], [652, 640], [540, 702], [478, 690]]], [605, [[646, 560], [696, 532], [752, 552], [750, 602], [690, 634], [646, 610]]]],
  10: [[672, [[468, 600], [492, 540], [526, 500], [560, 540], [584, 600], [568, 688], [482, 688]]], [525, [[776, 440], [790, 404], [838, 410], [842, 530], [778, 530]]]],
  12: [[305, [[544, 300], [544, 234], [560, 218], [588, 218], [602, 234], [604, 304]]], [366, [[654, 362], [654, 302], [670, 284], [694, 284], [706, 302], [706, 366]]],
       [383, [[802, 380], [802, 326], [814, 313], [838, 313], [848, 328], [848, 384]]], [412, [[364, 400], [364, 350], [380, 330], [410, 330], [427, 350], [428, 410], [396, 418]]],
       [545, [[597, 540], [597, 464], [612, 447], [640, 447], [655, 464], [656, 550], [630, 555]]],
       // 앞쪽 울타리는 언제나 안쪽의 사람보다 앞에 있다
       [640, [[342, 500], [370, 478], [400, 500], [402, 655], [344, 650]]], [690, [[402, 552], [545, 606], [564, 592], [590, 606], [592, 742], [540, 735], [402, 660]]],
       [650, [[592, 598], [708, 528], [730, 480], [752, 500], [760, 508], [760, 620], [592, 715]]], [560, [[760, 508], [945, 408], [945, 530], [760, 620]]], [500, [[80, 410], [190, 445], [205, 408], [232, 440], [232, 560], [190, 552], [80, 492]]]],
  15: [[505, [[278, 510], [286, 430], [300, 418], [336, 418], [350, 432], [352, 512], [316, 522]]], [690, [[488, 690], [488, 520], [500, 504], [548, 504], [560, 520], [560, 690], [524, 700]]], [648, [[626, 645], [626, 595], [640, 578], [678, 578], [690, 595], [692, 645], [658, 652]]]],
  17: [[515, [[264, 420], [276, 372], [304, 372], [318, 420], [310, 516], [270, 516]]], [650, [[568, 560], [580, 520], [606, 520], [618, 560], [610, 655], [576, 655]]]],
};
const PX = 3168 / MAP_W;
const flat = new Map(); // 풀어 둔 배경. 최근 세 장만 들고 있는다
function mapPic(n) {
  let c = flat.get(n);
  if (!c) {
    c = mk(img.maps[n].width, img.maps[n].height); const g = c.getContext('2d'); g.drawImage(img.maps[n], 0, 0); decorate(g, n); g.drawImage(mapEdge(), 0, 0, c.width, c.height);
    flat.set(n, c);
    if (flat.size > 3) flat.delete(flat.keys().next().value);
  }
  return c;
}
for (const list of Object.values(FRONTS)) for (const f of list) { f[0] *= SPREAD; f[1] = wide(f[1]); }
for (const A of Object.values(AIR)) {
  if (A.water) A.water = wide(A.water);
  if (A.lights) A.lights = A.lights.map(([x, y, r, ...o]) => [x * SPREAD, y * SPREAD, r * 1.5, ...o]);
}
const GRASSY = new Set([0, 1, 2, 4, 5, 6, 7, 12, 33]); // 풀이 자라는 곳 (지하와 성 안은 제외)
const SEA = new Set([24, 25, 26, 35, 37]); // 바다 밑과 폭풍 속. 푸른 바닥이 눈밭은 아니다
// 바닥 색을 보고 풀포기·꽃·자갈·금을 심는다
function decorate(g, n) {
  if (n === 29 || n === 32) return; // 시계판과 별자리 바닥 위에는 아무것도 없다
  const c = mk(264, 188), q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(img.maps[n], 0, 0, 264, 188);
  const D = q.getImageData(0, 0, 264, 188).data, ink = '#1a1410', wet = [...(MAPS[n].water || []), ...(MAPS[n].lava || [])];
  const spots = [];
  for (let i = 0; i < 1500; i++) { const x = hash(i) * MAP_W, y = hash(i + 5000) * MAP_H; if (!inAny(x, y, MAPS[n].block) && !inAny(x, y, wet)) spots.push([x, y, hash(i + 9000), inAny(x, y, MAPS[n].walk)]); }
  g.save(); g.scale(PX, PX); g.lineCap = g.lineJoin = 'round';
  for (const [x, y, r, on] of spots.sort((a, b) => a[1] - b[1])) {
    const i = (((y / MAP_H * 188) | 0) * 264 + ((x / MAP_W * 264) | 0)) * 4, R = D[i], G = D[i + 1], B = D[i + 2], L = R * .3 + G * .59 + B * .11;
    if (L < 34 || (R > 190 && B < 70)) continue;
    const tone = (k, d = 0) => `rgb(${Math.min(255, R * k + d) | 0},${Math.min(255, G * k + d) | 0},${Math.min(255, B * k + d * .6) | 0})`;
    const green = GRASSY.has(n) && G > R * 1.08 && G > B * 1.15, icy = B > R * 1.25 && L > 130 && !SEA.has(n);
    if (!on && !(green && walkable(n, x + 50, y) | walkable(n, x - 50, y) | walkable(n, x, y + 50))) continue;
    g.save(); g.translate(x, y);
    if (green) { // 풀포기, 가끔 꽃
      const s = 7 + r * 7;
      for (const [w, col] of [[3.6, ink], [2, tone(1.35, 18)]]) { g.strokeStyle = col; g.lineWidth = w; for (let b = -2; b <= 2; b++) { g.beginPath(); g.moveTo(b * 1.7, 0); g.quadraticCurveTo(b * 2, -s * .6, b * 3.6 + (r - .5) * 3, -s * (1 - Math.abs(b) * .16)); g.stroke(); } }
      if (r > .74) { const col = ['#ffe36a', '#ff8fa8', '#f4f0ff', '#a8b4ff'][(r * 97 | 0) % 4]; g.translate(3, -s - 1); g.fillStyle = ink; g.beginPath(); g.arc(0, 0, 4.6, 0, 7); g.fill(); g.fillStyle = col; for (let p = 0; p < 5; p++) { g.beginPath(); g.arc(Math.cos(p * 1.257) * 2.2, Math.sin(p * 1.257) * 2.2, 1.7, 0, 7); g.fill(); } g.fillStyle = '#c87820'; g.beginPath(); g.arc(0, 0, 1.2, 0, 7); g.fill(); }
    } else if (icy) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.6; for (const [dx, dy] of [[5, 0], [0, 7]]) { g.beginPath(); g.moveTo(-dx * (.5 + r), -dy * (.5 + r)); g.lineTo(dx * (.5 + r), dy * (.5 + r)); g.stroke(); } }
    else if (r < .2) { // 자갈
      const s = 3 + r * 30; g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(2, 2, s * 1.2, s * .6, 0, 0, 7); g.fill();
      g.beginPath(); for (let k = 0; k < 7; k++) { const t = k / 7 * 6.283, e = s * (.8 + .35 * hash(k + x)); k ? g.lineTo(Math.cos(t) * e, Math.sin(t) * e * .68 - s * .3) : g.moveTo(Math.cos(t) * e, Math.sin(t) * e * .68 - s * .3); } g.closePath();
      g.fillStyle = tone(.92); g.strokeStyle = ink; g.lineWidth = 1.8; g.fill(); g.stroke(); g.strokeStyle = tone(1.4, 20); g.lineWidth = 1.4; g.beginPath(); g.arc(-s * .1, -s * .3, s * .55, 3.5, 4.9); g.stroke();
    } else if (r > .88) { // 바닥의 금
      g.strokeStyle = 'rgba(20,14,16,.45)'; g.lineWidth = 1.5; g.rotate(r * 90); g.beginPath(); g.moveTo(-13, 0); g.lineTo(-4, 3); g.lineTo(2, -2); g.lineTo(13, 2); g.moveTo(2, -2); g.lineTo(6, -9); g.stroke();
    }
    g.restore();
  }
  g.restore();
}
function drawMap(n) { // 보이는 부분만 그린다
  const at = V || S, x = clamp(at.camx - 8, 0, MAP_W), y = clamp(at.camy - 8, 0, MAP_H), w = Math.min(MAP_W - x, worldW() + 16), h = Math.min(MAP_H - y, worldH() + 16);
  ctx.drawImage(mapPic(n), x * PX, y * PX, w * PX, h * PX, x, y, w, h);
}
const pieces = new Map();
function piece(n, poly) { // 배경에서 물체만 오려 둔 그림. 가장자리는 부드럽게
  const key = n + ':' + poly[0];
  if (!pieces.has(key)) {
    const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]), x = Math.min(...xs) - 4, y = Math.min(...ys) - 4, w = Math.max(...xs) + 4 - x, h = Math.max(...ys) + 4 - y;
    const c = mk(w * PX, h * PX), g = c.getContext('2d');
    g.scale(PX, PX); g.translate(-x, -y); g.filter = 'blur(1.6px)';
    g.beginPath(); poly.forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py)); g.closePath(); g.fill();
    g.filter = 'none'; g.globalCompositeOperation = 'source-in'; g.drawImage(img.maps[n], 0, 0, MAP_W, MAP_H);
    pieces.set(key, { c, x, y, w, h });
  }
  return pieces.get(key);
}
function cutout(n, poly, dx = 0, dy = 0, k = 1) {
  const p = piece(n, poly);
  ctx.drawImage(p.c, dx + p.x * k, dy + p.y * k, p.w * k, p.h * k);
}
const frontItems = n => (FRONTS[n] || []).map(([y, poly]) => ({ y, draw: () => cutout(n, poly) }));

// 물결, 용암의 일렁임 (바닥에 그린다)
function drawGround(n, t) {
  const A = AIR[n] || {};
  ctx.globalCompositeOperation = 'lighter';
  (A.water || []).forEach(([x, y], i) => {
    for (let k = 0; k < 7; k++) {
      const a = Math.sin(t * 1.7 + k * 2.3 + i), px = x + Math.cos(k * 2.4) * 110 + Math.sin(t * .5 + k) * 10, py = y + Math.sin(k * 1.9) * 46;
      if (a <= 0) continue;
      ctx.globalAlpha = a * .32; ctx.fillStyle = '#bfefff';
      ctx.beginPath(); ctx.ellipse(px, py, 15 * a, 1.5, 0, 0, 7); ctx.fill();
    }
  });
  (A.lights || []).forEach(([x, y, r, c, p], i) => glow(x, y, r * (.94 + .08 * flicker(t, i)), c, p * flicker(t, i) * .75));
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}
const hash = i => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const wrap = (v, m) => ((v % m) + m) % m;
function drawAir(n, t) { // 떠다니는 것들. 상태 없이 시간으로만 계산한다
  const A = AIR[n] || {}, kind = A.air, W = MAP_W, H = MAP_H;
  if (A.fog) for (let i = 0; i < 14; i++) glow(wrap(hash(i) * W + t * (8 + hash(i + 9) * 10), W + 500) - 250, H * (.15 + .85 * hash(i + 3)) + Math.sin(t * .3 + i) * 20, 190 + 90 * hash(i + 5), A.fog, .17, .45);
  const N = { snow: 230, ember: 150, firefly: 80, dust: 90, leaf: 44, spore: 110, wisp: 50, bubble: 70 }[kind] || 0;
  if (kind !== 'leaf' && kind !== 'snow') ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < N; i++) {
    const a = hash(i), b = hash(i + 200), c = hash(i + 400), tw = .5 + .5 * Math.sin(t * (1.2 + 2 * c) + i * 7);
    if (kind === 'snow') { ctx.globalAlpha = .75; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(wrap(a * W + Math.sin(t + i) * 22 + t * 12, W), wrap(b * H + t * (26 + 30 * c), H), 1 + 1.6 * c, 0, 7); ctx.fill(); }
    else if (kind === 'ember') { const q = wrap(b + t * (.05 + .06 * c), 1); glow(a * W + Math.sin(t * 1.4 + i) * 24, H * (1 - q), 2.5 + 4 * c, '#ff8a30', (1 - q) * .95); }
    else if (kind === 'firefly') glow(a * W + Math.sin(t * .5 + i) * 42, (.2 + .8 * b) * H + Math.cos(t * .7 + i * 2) * 24, 5 + 5 * c, '#d8ff7a', tw * tw * .9);
    else if (kind === 'dust') glow(wrap(a * W + t * 6, W), b * H + Math.sin(t * .4 + i) * 20, 2 + 2.4 * c, '#ffe6b0', tw * .5);
    else if (kind === 'spore') glow(a * W + Math.sin(t * .6 + i) * 30, wrap(b * H - t * (7 + 8 * c), H), 3 + 4 * c, '#a8ffb8', tw * .55);
    else if (kind === 'wisp') glow(wrap(a * W + t * 9 * (c - .5), W), b * H + Math.sin(t * .8 + i) * 30, 6 + 9 * c, n === 19 ? '#c88aff' : '#8ab8ff', tw * .42);
    else if (kind === 'bubble') { const r = 1.6 + 4.2 * c * c, x = a * W + Math.sin(t * 1.1 + i) * 12, y = wrap(b * H - t * (22 + 34 * c), H); ctx.globalAlpha = .5; ctx.strokeStyle = '#c8f6ff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); ctx.globalAlpha = .7; ctx.fillStyle = '#fff'; ctx.fillRect(x - r * .45, y - r * .45, 1.3, 1.3); }
    else if (kind === 'leaf') {
      ctx.save(); ctx.globalAlpha = .9; ctx.translate(wrap(a * W - t * (22 + 20 * c), W), wrap(b * H + t * (14 + 12 * c), H)); ctx.rotate(Math.sin(t * 2 + i) * 1.3 + i);
      ctx.fillStyle = ['#d8a03c', '#8fb040', '#c8702c'][i % 3]; ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 1.9, 0, 0, 7); ctx.fill(); ctx.restore();
    }
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}
// 어둠: 화면 전체를 덮고 빛이 닿는 곳만 걷어낸다. holes: [x, y, r, a] (맵 좌표)
function drawDark(camx, camy, color, alpha, holes) {
  const k = shade.width / VW;
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.globalCompositeOperation = 'source-over'; sctx.globalAlpha = 1;
  sctx.clearRect(0, 0, shade.width, shade.height);
  sctx.globalAlpha = alpha; sctx.fillStyle = color; sctx.fillRect(0, 0, shade.width, shade.height);
  sctx.globalCompositeOperation = 'destination-out';
  sctx.setTransform(k * Z, 0, 0, k * Z, -camx * k * Z, -camy * k * Z);
  for (const [x, y, r, a] of holes) { sctx.globalAlpha = Math.max(0, Math.min(1, a)); sctx.drawImage(glowTex('#000000'), x - r * 1.25, y - r * 1.25, r * 2.5, r * 2.5); }
  sctx.globalAlpha = 1;
  ctx.drawImage(shade, 0, 0, VW, VH);
}
// 맵 가장자리는 어둠 속으로 사라지고, 화면 둘레는 살짝 어둡다
function drawVignette() {
  let c = panels.get('vig');
  if (!c) {
    c = mk(VW >> 1, VH >> 1); const g = c.getContext('2d'), w = c.width, h = c.height;
    const r = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .42, w / 2, h / 2, Math.hypot(w, h) * .54);
    r.addColorStop(0, '#0000'); r.addColorStop(1, 'rgba(2,2,8,.42)'); g.fillStyle = r; g.fillRect(0, 0, w, h);
    panels.set('vig', c);
  }
  ctx.drawImage(c, 0, 0, VW, VH);
}
let edgeTex = null;
function mapEdge() {
  if (!edgeTex) {
    edgeTex = mk(1056 / 2, 752 / 2); const g = edgeTex.getContext('2d'), w = edgeTex.width, h = edgeTex.height, d = 26;
    for (const [x0, y0, x1, y1] of [[0, 0, d, 0], [w, 0, w - d, 0], [0, 0, 0, d], [0, h, 0, h - d]]) { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, '#05060c'); l.addColorStop(.35, 'rgba(5,6,12,.7)'); l.addColorStop(1, 'rgba(5,6,12,0)'); g.fillStyle = l; g.fillRect(0, 0, w, h); }
    for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) { const l = g.createRadialGradient(x, y, 4, x, y, 56); l.addColorStop(0, '#05060c'); l.addColorStop(.3, '#05060ce0'); l.addColorStop(1, '#05060c00'); g.fillStyle = l; g.fillRect(0, 0, w, h); }
  }
  return edgeTex;
}

// 길가의 옛 등불
function drawLantern(x, y, k, on, t) {
  ctx.save(); ctx.translate(x, y);
  glow(0, 0, 26 * k, '#000', .6, .35);
  ctx.scale(k, k);
  const metal = ctx.createLinearGradient(-5, 0, 5, 0); metal.addColorStop(0, '#2e3139'); metal.addColorStop(.4, '#a2a8b4'); metal.addColorStop(1, '#23262d');
  ctx.fillStyle = metal; ctx.strokeStyle = '#08090c'; ctx.lineWidth = 1.5;
  const shape = pts => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); ctx.fill(); ctx.stroke(); };
  shape([[-13, 2], [-9, -6], [9, -6], [13, 2], [0, 6]]); shape([[-3, -4], [-2.4, -82], [2.4, -82], [3, -4]]);
  shape([[-6, -40], [-5, -46], [5, -46], [6, -40]]); shape([[-12, -82], [-9, -88], [9, -88], [12, -82]]);
  ctx.fillStyle = on ? '#fff2bd' : '#465069'; ctx.fillRect(-9, -112, 18, 24);
  if (on) { const g = ctx.createLinearGradient(0, -112, 0, -88); g.addColorStop(0, '#ffb340'); g.addColorStop(.6, '#fff6d0'); g.addColorStop(1, '#ff9a2c'); ctx.fillStyle = g; ctx.fillRect(-9, -112, 18, 24); }
  ctx.fillStyle = metal;
  ctx.fillRect(-10, -112, 2.5, 24); ctx.fillRect(7.5, -112, 2.5, 24); ctx.fillRect(-1, -112, 2, 24);
  shape([[-15, -111], [-7, -122], [0, -128], [7, -122], [15, -111]]);
  ctx.restore();
  if (on) { ctx.globalCompositeOperation = 'lighter'; glow(x, y - 100 * k, 95 * k * flicker(t, x), '#ffb04a', .75); glow(x, y, 120 * k, '#ff9a3c', .22, .5); ctx.globalCompositeOperation = 'source-over'; }
}

// ── 작은 지도. fog 가 있으면 걸어 본 곳만 드러난다 ──
const minis = new Map();
const newFog = () => { const c = mk(132, 94), g = c.getContext('2d'); g.fillStyle = '#0b0d16'; g.fillRect(0, 0, 132, 94); return c; };
function reveal(fog, x, y, r = 330) {
  const g = fog.getContext('2d'), k = 132 / MAP_W; g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2; i++) g.drawImage(glowTex('#000000'), (x - r) * k, (y - r) * k, r * 2 * k, r * 2 * k);
}
function minimap(n, x, y, w, fog, dots, view) { // dots: [x, y, 색, 크기]
  const h = Math.round(w * MAP_H / MAP_W), k = w / MAP_W;
  if (!minis.has(n)) { const c = mk(420, 299), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img.maps[n], 0, 0, 420, 299); minis.set(n, c); }
  slab(x - 7, y - 7, w + 14, h + 14);
  ctx.save(); rr(ctx, x, y, w, h, 2); ctx.clip();
  ctx.drawImage(minis.get(n), x, y, w, h);
  if (fog) ctx.drawImage(fog, x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1; ctx.strokeRect(x + view[0] * k, y + view[1] * k, worldW() * k, worldH() * k);
  for (const [px, py, c, r] of dots) { ctx.fillStyle = '#0a0b0e'; ctx.beginPath(); ctx.arc(x + px * k, y + py * k, r + 1.3, 0, 7); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + px * k, y + py * k, r, 0, 7); ctx.fill(); }
  ctx.restore();
}
const DAYLIGHT = new Set([0, 1, 2, 3, 4, 5, 8, 24, 25, 30, 33, 34, 36]); // 바깥의 밝은 곳은 덜 어둡다
function curtain(t) { // 길을 옮길 때 화면이 어두워졌다 밝아진다
  if (t < .7) { ctx.fillStyle = `rgba(5,6,12,${1 - t / .7})`; ctx.fillRect(0, 0, VW, VH); }
}

// ── UI ──
const UIFONT = '"Apple SD Gothic Neo", "Noto Sans KR", sans-serif', TITLE = '"AppleMyungjo", "Nanum Myeongjo", "Noto Serif KR", serif';
const GOLD = '#e8c67a', PARCH = '#efe4c8';
function text(str, x, y, size, color, align = 'center', font = UIFONT) {
  ctx.font = `bold ${size}px ${font}`; ctx.textAlign = align; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, size * .2); ctx.strokeStyle = 'rgba(8,7,10,.85)';
  ctx.strokeText(str, x, y); ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function fit(str, x, y, size, color, align, max, font) { // 칸을 넘지 않게 줄여 쓴다
  ctx.font = `bold ${size}px ${font || UIFONT}`;
  const w = ctx.measureText(str).width;
  text(str, x, y, w > max ? Math.max(9, size * max / w) : size, color, align, font);
}
function goldText(str, x, y, size) {
  ctx.font = `bold ${size}px ${TITLE}`; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  ctx.lineWidth = size * (str.length < 2 ? .13 : .2); ctx.strokeStyle = '#0a0608'; ctx.strokeText(str, x, y);
  const g = ctx.createLinearGradient(0, y - size, 0, y + size * .15); g.addColorStop(0, '#fffbe6'); g.addColorStop(.45, '#f3cf7c'); g.addColorStop(.55, '#b9812f'); g.addColorStop(1, '#f6dc98');
  ctx.fillStyle = g; ctx.fillText(str, x, y);
}
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
// 돌판: 금 간 석재 바탕, 파인 테두리, 금선, 모서리 못
function slab(x, y, w, h, o = {}) {
  w = Math.round(w); h = Math.round(h);
  const key = `${w}x${h}${o.hot ? 'h' : ''}${o.gems ? 'g' : ''}`;
  let c = panels.get(key);
  if (!c) {
    const P = 6; c = mk((w + P * 2) * R, (h + P * 2) * R);
    const g = c.getContext('2d'); g.scale(R, R); g.translate(P, P);
    g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 6 * R; rr(g, 0, 0, w, h, 5); g.fillStyle = '#14161c'; g.fill(); g.shadowBlur = 0;
    g.save(); rr(g, 0, 0, w, h, 5); g.clip();
    for (let px = -20; px < w; px += 130) for (let py = -12; py < h; py += 72) g.drawImage(img.ui.stone, px, py, 131, 73);
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, 'rgba(120,130,150,.20)'); s.addColorStop(.25, 'rgba(20,22,30,.25)'); s.addColorStop(1, 'rgba(4,5,9,.72)'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    g.restore();
    const b = g.createLinearGradient(0, 0, w * .4, h); b.addColorStop(0, '#aeb4bd'); b.addColorStop(.4, '#5c626c'); b.addColorStop(.75, '#33373f'); b.addColorStop(1, '#7d838d');
    g.lineWidth = 4; g.strokeStyle = '#0a0b0e'; rr(g, 0, 0, w, h, 5); g.stroke();
    g.lineWidth = 2.6; g.strokeStyle = b; rr(g, 1.2, 1.2, w - 2.4, h - 2.4, 4.5); g.stroke();
    g.lineWidth = 1; g.strokeStyle = '#08090c'; rr(g, 3.4, 3.4, w - 6.8, h - 6.8, 3); g.stroke();
    g.strokeStyle = o.hot ? '#ffd879' : 'rgba(214,176,98,.55)'; rr(g, 4.8, 4.8, w - 9.6, h - 9.6, 2.5); g.stroke();
    if (o.hot) { g.strokeStyle = 'rgba(255,216,121,.28)'; g.lineWidth = 4; rr(g, 6.5, 6.5, w - 13, h - 13, 2); g.stroke(); }
    for (const [cx, cy] of [[0, 0], [w, 0], [0, h], [w, h]]) gem(g, cx ? w - 2.5 : 2.5, cy ? h - 2.5 : 2.5, o.gems ? 6.5 : 4, o.gems ? '#c8323a' : '#8b919b');
    panels.set(key, c);
  }
  ctx.drawImage(c, x - 6, y - 6, w + 12, h + 12);
}
function gem(g, x, y, r, color) {
  g.save(); g.translate(x, y); g.rotate(Math.PI / 4);
  g.fillStyle = '#0a0b0e'; g.fillRect(-r - 1, -r - 1, 2 * r + 2, 2 * r + 2);
  g.fillStyle = '#9aa0aa'; g.fillRect(-r, -r, 2 * r, 2 * r);
  g.fillStyle = color; g.fillRect(-r * .68, -r * .68, r * 1.36, r * 1.36);
  g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(-r * .6, -r * .6, r * .5, r * .5);
  g.restore();
}
function gauge(x, y, w, h, v, colors, label) {
  v = Math.max(0, Math.min(1, v));
  ctx.fillStyle = '#050609'; rr(ctx, x - 1.5, y - 1.5, w + 3, h + 3, 2.5); ctx.fill();
  ctx.strokeStyle = 'rgba(190,196,206,.45)'; ctx.lineWidth = .8; ctx.stroke();
  if (v > 0) {
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, colors[0]); g.addColorStop(.5, colors[1]); g.addColorStop(1, colors[2]);
    ctx.fillStyle = g; ctx.fillRect(x, y, w * v, h);
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(x, y, w * v, h * .32);
  }
  if (label) text(label, x + w / 2, y + h - 1.5, Math.min(11, h + 1), '#fff');
}
const HPC = ['#ff9a86', '#d8352f', '#7c1214'], GREEN = ['#b6f59a', '#4fb84a', '#1d6a2a'], GOLDC = ['#fff0b0', '#e6a730', '#8a5410'], PURP = ['#e6b8ff', '#9a44d8', '#48177c'], XPC = ['#c8e4ff', '#5a8ee8', '#24489a'], STARC = ['#fffbe6', '#ffe9a8', '#8fa8ff'];
// 물약 구슬
function orb(x, y, r, v, colors, t, label, sub) {
  glow(x, y + 2, r * 1.5, '#000', .8);
  const rim = ctx.createLinearGradient(x - r, y - r, x + r, y + r); rim.addColorStop(0, '#c4cad4'); rim.addColorStop(.45, '#565c66'); rim.addColorStop(1, '#1d2026');
  ctx.fillStyle = '#08090c'; ctx.beginPath(); ctx.arc(x, y, r + 7, 0, 7); ctx.fill();
  ctx.fillStyle = rim; ctx.beginPath(); ctx.arc(x, y, r + 5.5, 0, 7); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r + 1.6, 0, 7); ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  ctx.fillStyle = '#0b0a10'; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  const top = y + r - 2 * r * Math.max(0, Math.min(1, v)), g = ctx.createLinearGradient(0, y - r, 0, y + r); g.addColorStop(0, colors[0]); g.addColorStop(.45, colors[1]); g.addColorStop(1, colors[2]);
  for (const [a, sp, ph] of [[.45, 2.1, 0], [1, 2.8, 2]]) {
    ctx.globalAlpha = a; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - r, y + r);
    for (let i = -r; i <= r; i += 4) ctx.lineTo(x + i, top + (v < .99 ? Math.sin(i * .12 + t * sp + ph) * 2.4 : -4) - (a < 1 ? 2 : 0));
    ctx.lineTo(x + r, y + r); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const s = ctx.createRadialGradient(x - r * .35, y - r * .45, 1, x - r * .3, y - r * .35, r * .95); s.addColorStop(0, 'rgba(255,255,255,.6)'); s.addColorStop(.3, 'rgba(255,255,255,.14)'); s.addColorStop(1, 'rgba(0,0,0,.28)'); ctx.fillStyle = s; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
  for (const [dx, dy] of [[0, -1], [0, 1]]) gem(ctx, x + dx * (r + 5), y + dy * (r + 5), 4, '#c8323a');
  text(label, x, y + 4, 14, '#fff'); if (sub) text(sub, x, y + 18, 10, PARCH);
}
function keycap(x, y, label) {
  if (touchOn) return; // 터치에는 키가 없다
  ctx.font = `bold 10px ${UIFONT}`; const w = Math.max(16, ctx.measureText(label).width + 9);
  ctx.fillStyle = '#0a0b0e'; rr(ctx, x - w / 2, y - 8, w, 16, 3.5); ctx.fill();
  const g = ctx.createLinearGradient(0, y - 8, 0, y + 8); g.addColorStop(0, '#e9e1cb'); g.addColorStop(1, '#a39a80'); ctx.fillStyle = g; rr(ctx, x - w / 2 + 1, y - 7, w - 2, 12.5, 3); ctx.fill();
  ctx.fillStyle = '#1b1712'; ctx.textAlign = 'center'; ctx.fillText(label, x, y + 2.8);
}
// 공격과 구르기 그림. 기술 칸과 터치 단추가 함께 쓴다
const iconSwing = (cx, cy, g = ctx) => { g.save(); g.translate(cx, cy); g.rotate(.78); g.fillStyle = '#dfe6ee'; g.strokeStyle = '#10131a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -20); g.lineTo(3.5, -14); g.lineTo(3.5, 7); g.lineTo(-3.5, 7); g.lineTo(-3.5, -14); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#d6a850'; g.fillRect(-9, 7, 18, 4); g.fillStyle = '#6b4424'; g.fillRect(-2, 11, 4, 9); g.restore(); };
const iconRoll = (cx, cy, g = ctx) => { g.strokeStyle = '#a8e0ff'; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.globalAlpha = 1 - i * .28; g.lineWidth = 4 - i; g.beginPath(); g.moveTo(cx - 5 - i * 7, cy - 11); g.lineTo(cx + 6 - i * 7, cy); g.lineTo(cx - 5 - i * 7, cy + 11); g.stroke(); } g.globalAlpha = 1; };
function slot(x, y, s, o) { // 기술 칸: 그림, 재사용 대기, 단축키
  slab(x, y, s, s, { hot: o.on });
  ctx.save(); rr(ctx, x + 6, y + 6, s - 12, s - 12, 2); ctx.clip();
  ctx.fillStyle = '#07080d'; ctx.fillRect(x, y, s, s);
  if (o.fx !== undefined) { glow(x + s / 2, y + s / 2, s * .7, '#3a5a9a', o.on ? .5 : .15); drawEffect(o.fx, x + s / 2, y + s / 2, s * 1.25, o.on ? 1 : .3); }
  if (o.icon) o.icon(x + s / 2, y + s / 2);
  if (o.left > 0) { ctx.fillStyle = 'rgba(4,5,10,.74)'; ctx.beginPath(); ctx.moveTo(x + s / 2, y + s / 2); ctx.arc(x + s / 2, y + s / 2, s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, o.left)); ctx.fill(); }
  ctx.restore();
  if (o.mid) text(o.mid, x + s / 2, y + s / 2 + 6, 16, '#fff');
  keycap(x + s / 2, y + 1, o.key);
  fit(o.name, x + s / 2, y + s + 11, 11, o.on ? PARCH : '#9a968a', 'center', s + 12);
}
// 메뉴 창 위에도 같은 액자를 두른다
const rim = document.getElementById('rim');
function fitRim() {
  rim.width = canvas.width; rim.height = canvas.height;
  const g = rim.getContext('2d'); g.scale(R, R); drawFrame(g);
}
// 화면 둘레의 석재 액자
function drawFrame(to = ctx) {
  let c = panels.get('frame');
  if (!c) {
    c = mk(VW * R, VH * R); const g = c.getContext('2d'); g.scale(R, R); g.imageSmoothingQuality = 'high';
    const T = 15, C = 104, CH = C * 616 / 592;
    const strip = (w, len) => { g.save(); g.beginPath(); g.rect(0, 0, w, len); g.clip(); for (let y = 0; y < len; y += 60) g.drawImage(img.ui.edge, 0, 0, 74, 384, 0, y, w, 60.5); g.restore(); };
    strip(T, VH);
    g.save(); g.translate(VW, 0); g.scale(-1, 1); strip(T, VH); g.restore();
    g.save(); g.transform(0, 1, 1, 0, 0, 0); strip(T, VW); g.restore();
    g.save(); g.transform(0, 1, -1, 0, 0, 0); g.transform(-1, 0, 0, 1, 0, 0); g.restore();
    g.save(); g.translate(0, VH); g.scale(1, -1); g.transform(0, 1, 1, 0, 0, 0); strip(T, VW); g.restore();
    for (const [x, y, sx, sy] of [[0, 0, 1, 1], [VW, 0, -1, 1], [0, VH, 1, -1], [VW, VH, -1, -1]]) { g.save(); g.translate(x, y); g.scale(sx, sy); g.fillStyle = '#1a1d23'; g.fillRect(0, 0, 16, C); g.fillRect(0, 0, C, 16); g.fillRect(0, 0, 36, 36); g.drawImage(img.ui.corner, 0, 0, C, CH); g.restore(); }
    panels.set('frame', c);
  }
  to.drawImage(c, 0, 0, VW, VH);
}
function ribbon(str, y, size, a) { // 가운데 알림
  ctx.save(); ctx.globalAlpha = a;
  ctx.font = `bold ${size}px ${TITLE}`;
  const w = Math.min(VW * .94, ctx.measureText(str).width + 190), x = VW / 2 - w / 2, h = size * 1.9;
  const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, 'rgba(8,7,12,0)'); g.addColorStop(.22, 'rgba(8,7,12,.82)'); g.addColorStop(.78, 'rgba(8,7,12,.82)'); g.addColorStop(1, 'rgba(8,7,12,0)'); ctx.fillStyle = g; ctx.fillRect(x, y - h * .68, w, h);
  const l = ctx.createLinearGradient(x, 0, x + w, 0); l.addColorStop(0, 'rgba(232,198,122,0)'); l.addColorStop(.5, '#f0d28a'); l.addColorStop(1, 'rgba(232,198,122,0)'); ctx.fillStyle = l; ctx.fillRect(x, y - h * .68, w, 1.5); ctx.fillRect(x, y + h * .32, w, 1.5);
  gem(ctx, VW / 2, y - h * .68, 4.5, '#c8323a');
  goldText(str, VW / 2, y, size * Math.min(1, (w - 60) / Math.max(1, w - 190)));
  ctx.restore();
}
function hint(str, x, y, size = 12) { // 말풍선형 안내
  const m = touchOn && ctx.getTransform(), px = m && m.a * innerWidth / canvas.width; // 논리 크기 1이 화면에서 몇 픽셀인가
  if (m) size = Math.max(size, 11.5 / px); // 터치 화면에서도 읽히는 크기
  ctx.font = `bold ${size}px ${UIFONT}`; const w = ctx.measureText(str).width + 20;
  if (m) { const c = (m.a * x + m.e) / m.a, l = -m.e / m.a, side = w / 2 + 10 / px, r = l + canvas.width / m.a; if (x > l && x < r && c > 0) x = clamp(x, l + side, r - side); } // 화면 안의 이름표는 잘리지 않게
  ctx.fillStyle = 'rgba(10,9,14,.82)'; rr(ctx, x - w / 2, y - size - 3, w, size + 11, 5); ctx.fill(); ctx.strokeStyle = 'rgba(232,198,122,.7)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#fff3cf'; ctx.textAlign = 'center'; ctx.fillText(str, x, y + 1);
}
// 베기 궤적
function drawArc(a) {
  const k = a.t / a.dur, r = a.r, sweep = a.big ? 2.7 : 2.1, head = a.ang + (a.side * (k * 1.25 - .5)) * sweep;
  ctx.save(); ctx.translate(a.x, a.y); ctx.scale(1, .72); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 12; i++) {
    const q = i / 12, p = head - a.side * q * sweep * .62, w = (1 - q) * r * .34;
    ctx.globalAlpha = (1 - q) * (1 - k) * .8; ctx.strokeStyle = i < 3 ? '#fff' : a.color; ctx.lineWidth = Math.max(.5, w); ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.arc(0, 0, r - w / 2, Math.min(p, p - a.side * sweep * .06), Math.max(p, p - a.side * sweep * .06) + .02); ctx.stroke();
  }
  ctx.restore();
}
