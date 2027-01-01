'use strict';
// 제작 연출: 재료가 모루로 모이고, 두드릴 때마다 모양이 잡히고, 마지막에 빛나거나 식는다.
// 결과는 이미 정해져 저장된 뒤이므로 여기서는 보여 주기만 한다.

const FORGING = { gather: .75, hit: .42, hold: [0, 0, .75, .9, 1.1, 1.3], hits: [2, 3, 4, 5, 6, 7], burst: 1.1 }; // hold·hits 의 칸 번호는 등급
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const forgingTime = rarity => calm() ? .3 : FORGING.gather + FORGING.hits[rarity] * FORGING.hit + FORGING.hold[rarity];

const SHAPES = { // 모루 위에 잡히는 모양. 가운데가 0,0
  weapon: new Path2D('M0 -78 L9 -62 L9 22 L30 22 L30 32 L7 32 L7 62 L0 70 L-7 62 L-7 32 L-30 32 L-30 22 L-9 22 L-9 -62 Z'),
  armor: new Path2D('M-20 -56 Q0 -40 20 -56 L50 -42 L44 -8 L32 -12 L34 54 Q0 70 -34 54 L-32 -12 L-44 -8 L-50 -42 Z'),
  charm: new Path2D('M0 -62 A12 12 0 1 1 -.1 -62 M0 -36 L34 2 L0 58 L-34 2 Z'),
};
function forgeCanvas(full = false) { // full: 화면 전체를 덮는다
  const box = full ? campEl : campEl.querySelector('.anvil'), c = document.createElement('canvas'), d = Math.min(2, devicePixelRatio || 1);
  c.className = full ? 'forging full' : 'forging';
  box.append(c);
  const w = c.clientWidth, h = c.clientHeight;
  c.width = w * d; c.height = h * d;
  const g = c.getContext('2d'); g.scale(d, d);
  return { c, g, w, h };
}
const bits = []; // 불똥과 연기
function burst(n, x, y, color, speed, up = 0, smoke = false) {
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = speed * (.3 + Math.random()); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, t: 0, life: .35 + Math.random() * .6 + (smoke ? .5 : 0), color, smoke, r: smoke ? 8 + Math.random() * 14 : 1 + Math.random() * 2 }); }
}
function drawBits(g, dt) {
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i];
    if ((b.t += dt) > b.life) { bits.splice(i, 1); continue; }
    b.x += b.vx * dt; b.y += b.vy * dt; b.vy += (b.smoke ? -50 : 520) * dt;
    g.globalAlpha = (1 - b.t / b.life) * (b.smoke ? .35 : 1);
    g.strokeStyle = g.fillStyle = b.color;
    g.beginPath();
    if (b.smoke) { g.arc(b.x, b.y, b.r * (1 + b.t), 0, 7); g.fill(); }
    else { g.lineWidth = b.r; g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * .03, b.y - b.vy * .03); g.stroke(); }
  }
  g.globalAlpha = 1;
}
function halo(g, x, y, r, color, a) {
  const l = g.createRadialGradient(x, y, 0, x, y, r);
  l.addColorStop(0, color); l.addColorStop(1, 'transparent');
  g.globalAlpha = Math.max(0, Math.min(1, a)); g.fillStyle = l; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
}
// frame(t, dt) 가 false 를 돌려주거나 화면이 닫히면 멈춘다
function play(c, frame) {
  let from = null, last = 0;
  const step = now => {
    from ??= now;
    const t = (now - from) / 1000, dt = Math.min(.05, t - last); last = t;
    if (!c.isConnected || frame(t, dt) === false) { c.remove(); return; }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// 만들 장비의 그림을 한 가지 색의 실루엣으로. 그림이 없으면 null
function gearShape(slot, who, relic, tint) {
  const [sheet, n] = gearCell(slot, who, relic), cols = ICON_GRID[sheet][0], pic = img.icons?.[sheet];
  if (!pic?.width) return null;
  const c = document.createElement('canvas'), g = c.getContext('2d'), s = pic.width / cols;
  c.width = c.height = s;
  g.drawImage(pic, n % cols * s, (n / cols | 0) * s, s, s, 0, 0, s, s);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = tint; g.fillRect(0, 0, s, s);
  return c;
}
// 만드는 동안. who: 누구의 장비인지, relic: 유일이면 그 id, motes: 모여드는 재료의 색, pair: 서로 돌다 하나가 되는 것들의 색(신화는 전설 둘, 유일은 신화와 전리품 셋). 누르면 바로 결과로 넘어간다
function showForging({ rarity, slot, who, relic, motes, pair }, done) {
  let over = false, timer = 0;
  const end = () => { if (over) return; over = true; clearTimeout(timer); done(); };
  timer = setTimeout(end, forgingTime(rarity) * 1000); // 창이 가려져 그림이 멈춰도 결과는 나온다
  if (calm()) return;
  const { c, g, w, h } = forgeCanvas(), x = w / 2, y = h * .44, hits = FORGING.hits[rarity], color = RARITY[rarity].color;
  const hot = gearShape(slot, who, relic, '#ff9d45'), white = hot && gearShape(slot, who, relic, '#fff6dc');
  c.onclick = end;
  bits.length = 0;
  const dust = Array.from({ length: 34 }, (_, i) => ({ a: Math.random() * 6.3, r: 130 + Math.random() * 130, wait: Math.random() * .3, color: motes[i % motes.length] }));
  let hit = 0, shake = 0, flash = 0;
  sfx('pick');
  play(c, (t, dt) => {
    if (over) return false;
    const at = t - FORGING.gather, now = at < 0 ? 0 : Math.min(hits, Math.floor(at / FORGING.hit) + 1), heat = hit / hits;
    if (now > hit) { hit = now; shake = 7; flash = 1; sfx('forge'); burst(14 + hit * 7, x, y + 20, hit === hits ? color : '#ffc46a', 240 + hit * 35, 130); }
    shake *= Math.pow(.002, dt); flash *= Math.pow(.004, dt);
    const hold = Math.max(0, at - hits * FORGING.hit); // 마지막 망치질 뒤, 결과를 기다리는 숨
    g.clearRect(0, 0, w, h);
    g.fillStyle = `rgba(9,10,15,${Math.min(.94, t * 5)})`; g.fillRect(0, 0, w, h);
    g.save(); g.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
    const pulse = hold ? .5 + .5 * Math.sin(hold * hold * 34) : 0;
    halo(g, x, y, 90 + heat * 110 + flash * 50 + pulse * 30, '#ff8a2a', .18 + heat * .3 + flash * .35);
    if (hold) halo(g, x, y, 130 + pulse * 50, color, .25 + pulse * .45);
    g.fillStyle = '#20242d'; g.strokeStyle = '#4b5260'; g.lineWidth = 2; // 모루
    g.beginPath(); g.moveTo(x - 105, y + 84); g.lineTo(x + 92, y + 84); g.lineTo(x + 62, y + 108); g.lineTo(x + 30, y + 114); g.lineTo(x + 46, y + 150); g.lineTo(x - 46, y + 150); g.lineTo(x - 30, y + 114); g.lineTo(x - 62, y + 108); g.closePath(); g.fill(); g.stroke();
    for (const d of dust) { // 재료가 빙글 돌며 모인다
      const k = Math.min(1, Math.max(0, (t - d.wait) / (FORGING.gather - d.wait))), r = d.r * (1 - k * k), a = d.a + k * 3;
      if (k >= 1) continue;
      g.globalAlpha = Math.min(1, t * 6); g.fillStyle = d.color; g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * .8, 2.6, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    if (pair) pair.forEach((tint, i) => { // 서로 돌다가 망치질마다 가까워져 하나가 된다
      const near = Math.max(0, 1 - Math.max(0, at) / (hits * FORGING.hit)), a = t * (2.2 + (1 - near) * 7) + i * Math.PI * 2 / pair.length, r = 34 + 80 * near;
      if (!near) return;
      g.save(); g.translate(x + Math.cos(a) * r, y + Math.sin(a) * r * .55); g.scale(.55, .55); g.globalAlpha = Math.min(1, t * 3) * Math.min(1, near * 3); g.shadowColor = tint; g.shadowBlur = 24; g.fillStyle = tint;
      if (pair.length === 2 || !i) g.fill(SHAPES[slot]); else { g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill(); }
      g.restore();
    });
    if (at > -.15) { // 쇳덩이가 점점 장비의 모양이 된다
      g.save(); g.translate(x, y); g.shadowColor = hold ? color : '#ff9a3a'; g.shadowBlur = 18 + flash * 30 + pulse * 26;
      g.fillStyle = flash > .5 ? '#fff6dc' : '#ff9d45';
      g.globalAlpha = 1 - heat; g.beginPath(); g.ellipse(0, 50 * (1 - heat), 46 - heat * 16, 26 + heat * 34, 0, 0, 7); g.fill();
      g.globalAlpha = heat; if (hot) g.drawImage(flash > .5 ? white : hot, -80, -80, 160, 160); else g.fill(SHAPES[slot]); g.restore();
    }
    drawBits(g, dt);
    g.restore();
    g.fillStyle = '#c9c3b2'; g.font = '13px sans-serif'; g.textAlign = 'center'; g.globalAlpha = .7; g.fillText('누르면 건너뜁니다', x, h - 24); g.globalAlpha = 1;
  });
}
// 결과가 나온 순간. 성공은 등급의 빛이 솟고, 실패는 재와 연기가 된다
function showForged(rarity, ok, title = '') { // title: 유일의 이름. 화면 가운데에 크게 새긴다
  if (calm()) return;
  const grand = ok && rarity >= 4; // 신화부터는 화면 전체가 밝아진다
  const pane = campEl.querySelector('.anvil').getBoundingClientRect();
  const { c, g, w, h } = forgeCanvas(grand), color = RARITY[rarity].color, big = rarity >= RARE;
  const x = grand ? pane.left + pane.width / 2 : w / 2, y = grand ? pane.top + pane.height * .4 : h * .4;
  c.classList.add('after');
  bits.length = 0;
  if (ok) { burst(big ? 110 : 45, x, y, color, big ? 420 : 280, 90); if (big) burst(50, x, y, '#fff3cf', 330, 120); if (grand) { burst(160, x, y, color, 820, 160); burst(90, x, y, '#ffd56a', 620, 200); } }
  else { burst(26, x, y, '#6d7078', 130, 30, true); burst(30, x, y, '#8a4a34', 200, 40); }
  const life = grand ? (title ? 3.6 : 2.4) : ok && !big ? .8 : FORGING.burst + (ok ? .3 : .2);
  play(c, (t, dt) => {
    if (t > life) return false;
    const k = t / life, out = 1 - k;
    g.clearRect(0, 0, w, h);
    if (ok) {
      g.fillStyle = `rgba(255,248,226,${Math.max(0, .85 - t * 3.4)})`; g.fillRect(0, 0, w, h);
      halo(g, x, y, 120 + k * 190, color, out * .6);
      if (grand) { // 천천히 도는 빛살
        g.save(); g.translate(x, y); g.rotate(t * .5); g.globalAlpha = out * .32;
        const l = g.createRadialGradient(0, 0, 20, 0, 0, w * .8); l.addColorStop(0, '#fff3cf'); l.addColorStop(.25, color); l.addColorStop(1, 'transparent'); g.fillStyle = l;
        for (let i = 0; i < 14; i++) { g.rotate(Math.PI / 7); g.beginPath(); g.moveTo(0, 0); g.lineTo(w, -w * .07); g.lineTo(w, w * .07); g.fill(); }
        g.restore();
      }
      if (big) { const l = g.createLinearGradient(x - 60, 0, x + 60, 0); l.addColorStop(0, 'transparent'); l.addColorStop(.5, color); l.addColorStop(1, 'transparent'); g.globalAlpha = out * .6; g.fillStyle = l; g.fillRect(x - 60, 0, 120, h); }
      for (const n of big ? [0, .16] : [0]) { const r = Math.max(0, k - n) * w * .8; g.globalAlpha = out * .8; g.strokeStyle = color; g.lineWidth = 5 * out + .5; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }
      g.globalAlpha = 1;
    } else { g.fillStyle = `rgba(9,10,15,${Math.max(0, .9 - t * 1.8)})`; g.fillRect(0, 0, w, h); }
    drawBits(g, dt);
    if (ok && title) { // 어두워진 화면에 이름이 떠오른다
      const a = Math.min(1, t * 2.5) * Math.min(1, (life - t) * 1.6);
      g.globalAlpha = a * .72; g.fillStyle = '#07080d'; g.fillRect(0, h / 2 - 76, w, 152);
      g.globalAlpha = a; g.textAlign = 'center'; g.shadowColor = color; g.shadowBlur = 26; g.fillStyle = color;
      g.font = '15px sans-serif'; g.fillText('세상에 하나뿐인 장비', w / 2, h / 2 - 34);
      g.font = `bold ${Math.min(56, w / 8)}px AppleMyungjo, "Nanum Myeongjo", serif`; g.fillText(title, w / 2, h / 2 + 30);
      g.shadowBlur = 0; g.globalAlpha = 1;
    }
  });
}
