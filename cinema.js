'use strict';
// 연출: 타이틀, 오프닝·엔딩 영상, 지역 제목, 우두머리 등장, 필살기 컷인, 일시정지.

// ── 영상. 장면마다 배경 번호, 카메라 [x, y, 확대] 시작→끝(1056×752 기준), 자막을 적는다 ──
// cast: [시트, 행, 화면 가로 비율, 세로 비율, 배율, { dir, walk, dark, go(초당 이동) }]
const OPENING = { music: 'title', shots: [
  { map: 5, from: [430, 420, 1.5], to: [560, 360, 1.15], dur: 7, tone: 'gold', lines: ['오래전, 길마다 등불이 있었다.', '그 빛이 닿는 곳까지가 사람의 땅이었다.'] },
  { map: 17, from: [640, 260, 1.1], to: [560, 330, 1.5], dur: 7.5, tone: 'fire', roar: 1.2, lines: ['어느 밤, 다크 드래곤이 깨어나', '등불의 빛을 하나씩 삼켜 버렸다.'], cast: [['monsters', 19, .5, .74, 5.2, { dir: 0, dark: '#12040a' }]] },
  { map: 12, from: [300, 300, 1.25], to: [620, 360, 1.45], dur: 7, tone: 'night', lines: ['밤은 걷히지 않았다.', '하루, 열흘, 그리고 백 일.'], cast: [['monsters', 5, .2, .8, 2.3, { dir: 3, dark: '#060a18', go: .018 }], ['monsters', 6, .82, .84, 2.5, { dir: 2, dark: '#060a18', go: -.02 }]] },
  { map: 0, from: [330, 540, 1.6], to: [400, 480, 1.2], dur: 7, tone: 'night', lamp: true, lines: ['남은 불씨는 단 하나.', '작은 마을, 해온.'] },
  { map: 6, from: [500, 560, 1.15], to: [510, 400, 1.5], dur: 7.5, tone: 'night', lines: ['백 일째 되는 밤,', '한 사람이 등불을 들고 길을 나선다.'], cast: [['heroes', 5, .46, .84, 2.6, { dir: 1, dark: '#05070f', walk: true, lamp: true }]] },
] };
const ENDING = { music: 'dawn', shots: [
  { map: 17, from: [560, 330, 1.5], to: [640, 240, 1.1], dur: 7, tone: 'gold', lines: ['용이 쓰러지자', '삼켜졌던 빛이 하늘로 돌아갔다.'] },
  { map: 12, from: [620, 360, 1.4], to: [420, 300, 1.15], dur: 6.5, tone: 'gold', lines: ['지기들의 무덤에도', '다시 작은 불이 켜졌다.'] },
  { map: 2, from: [380, 420, 1.5], to: [560, 380, 1.1], dur: 6.5, tone: 'gold', lines: ['물레방아가 돌고,', '아이들이 강가로 뛰어나왔다.'] },
  { map: 5, from: [420, 470, 1.35], to: [600, 380, 1.15], dur: 7.5, tone: 'gold', party: true, lines: ['그리고 돌아오는 길.', '불은 혼자 타지 않았다.'] },
  { map: 0, from: [520, 420, 1.1], to: [520, 360, 1.3], dur: 24, tone: 'gold', credits: true, lines: [] },
] };
const MOONRISE = { music: 'moonlit', far: true, shots: [ // 달온의 결말
  { map: 38, from: [420, 300, 1.15], to: [520, 360, 1.35], dur: 7.5, tone: 'night', lines: ['용이 빛을 삼키던 밤,', '고래는 달을 제 뱃속에 숨겼다.'], cast: [['monsters2', 19, .5, .6, 2.6, { dir: 3, go: .012 }]] },
  { map: 36, from: [540, 420, 1.35], to: [540, 330, 1.1], dur: 7, tone: 'night', lines: ['너무 오래 품고 있어서', '놓아주는 법을 잊었을 뿐이다.'] },
  { map: 38, from: [520, 400, 1.5], to: [480, 330, 1.25], dur: 8, tone: 'moon', lines: ['아이가 잡고 있던 손을 놓았다.', '그리고 가장 환한 쪽으로 걸어갔다.'], cast: [['npc2', 19, .36, .74, 2.4, { dir: 3, go: .03, shine: true }]] },
  { map: 20, from: [620, 250, 1.5], to: [610, 190, 1.2], dur: 8.5, tone: 'moon', moon: [600, 250, 62, 30], lines: ['그날 밤, 달온의 바다에', '백 일 만의 달이 떴다.'] },
  { map: 21, from: [420, 300, 1.15], to: [520, 360, 1.3], dur: 7, tone: 'moon', party: true, lines: ['물때가 돌아오고,', '길 잃은 배들이 하나둘 항구를 찾았다.'] },
  { map: 20, from: [560, 330, 1.05], to: [560, 300, 1.2], dur: 24, tone: 'moon', moon: [655, 62, 62, 30], credits: true, lines: [] },
] };
const VOYAGE = { music: 'harbor', shots: [ // 달온으로 가는 첫 뱃길
  { map: 21, from: [260, 90, 1.6], to: [420, 130, 1.25], dur: 7, tone: 'night', lines: ['해온의 아침을 등지고', '이틀 밤을 저었다.'] },
  { map: 20, from: [800, 90, 1.9], to: [760, 130, 1.3], dur: 7.5, tone: 'night', light: [790, 85], lines: ['등대는 켜져 있는데', '하늘에 달이 없었다.'] },
] };
// 우두머리의 별명과 첫마디. 지역 순서
const BOSS_CARD = [['들판을 차지한 자', '등불? 그거 이제 내 장난감이다!'], ['기름 도둑의 우두머리', '주인님께 바칠 기름이다. 썩 꺼져라!'], ['깨어서는 안 될 지기', '잠든 자들이여… 일어나 막아라.'],
  ['늪의 문을 지키는 눈', '……!'], ['맹세를 저버린 영웅', '돌아가라. 나도 한때는 빛을 믿었다.'], ['등불을 삼킨 어둠', '마지막 불씨가 제 발로 걸어왔구나.'], ['항구를 찾지 못한 배의 주인', '달이 없어 길을 잃었다. 너희가 가져갔느냐.'], ['남의 신전에 세 든 자', '또 집을 보러 왔나. 이 집은 안 내놓는다.'], ['달을 굽는 화로', '(칙, 칙) 달이다. 이제 내가 달이다.'], ['대답을 기다리는 자', '밤마다 야위었다가 다시 살찌는 것은? …정숙.'], ['폭풍을 품은 날개', '(날개를 펼쳐 둥지를 가린다)'], ['백 일 동안 숨을 참은 것', '아직 밤이 무섭다. 돌려줄 수 없다.']];
const ROMAN = ['제 1 장', '제 2 장', '제 3 장', '제 4 장', '제 5 장', '마지막 장', '달온 · 제 1 장', '달온 · 제 2 장', '달온 · 제 3 장', '달온 · 제 4 장', '달온 · 제 5 장', '달온 · 마지막 장'];

let film = null;
function playFilm(def, done) {
  film = { ...def, i: 0, t: 0, done };
  titleEl.hidden = true; campEl.hidden = true;
  keys.clear(); pressed.clear();
}
function nextShot() {
  if (++film.i < film.shots.length) { film.t = 0; film.roared = false; return; }
  endFilm();
}
function endFilm() { const { done } = film; film = null; keys.clear(); pressed.clear(); done?.(); }
function updateFilm(dt) {
  const s = film.shots[film.i];
  film.t += dt;
  if (s.roar && film.t > s.roar && !film.roared) { film.roared = true; sfx('roar'); }
  if (pressed.has('Escape')) return endFilm();
  if (film.t > s.dur || (film.t > .5 && (pressed.has('Space') || pressed.has('Enter')))) nextShot();
}
const TONES = { night: ['#0a1236', .5], fire: ['#3a0806', .3], gold: ['#ffb45a', .14], moon: ['#9fc0ff', .08] };
function bars(h) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, h); ctx.fillRect(0, VH - h, VW, h); }
// 배경 한 장을 카메라로 훑는다
function panorama(n, [x, y, zoom]) {
  const pic = img.maps[n], k = Math.max(VW / 1056, VH / 752) * zoom, w = 1056 * k, h = 752 * k;
  ctx.imageSmoothingQuality = 'high';
  const left = clamp(VW / 2 - x * k, VW - w, 0), top = clamp(VH / 2 - y * k, VH - h, 0);
  ctx.drawImage(pic, left, top, w, h);
  ctx.imageSmoothingQuality = 'low';
  return (px, py) => [left + px * k, top + py * k, k]; // 지도의 자리를 화면의 자리로
}
function embers(t, n, color, rise = 1) { // 떠오르는 불티
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const q = wrap(t * (.05 + hash(i) * .07) * rise + hash(i + 40), 1);
    glow((hash(i + 9) * 1.1 - .05) * VW + Math.sin(t * .7 + i) * 26, VH * (1.05 - q * 1.15), 2 + hash(i + 3) * 5, color, Math.sin(q * Math.PI) * .9);
  }
  ctx.globalCompositeOperation = 'source-over';
}
function drawFilm() {
  const s = film.shots[film.i], t = film.t, k = Math.min(1, t / s.dur), e = k * k * (3 - 2 * k);
  ctx.setTransform(R, 0, 0, R, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, VH);
  const shakeIt = film.roared && t < s.roar + 1.3 && volume.shake ? rand(-5, 5) : 0;
  ctx.save(); ctx.translate(shakeIt, shakeIt * .6);
  const at = panorama(s.map, s.from.map((v, i) => v + (s.to[i] - v) * e));
  const [c, a] = TONES[s.tone];
  if (s.tone === 'gold') { ctx.globalCompositeOperation = 'lighter'; glow(VW * .78, VH * .12, VW * .7, '#ffb050', .5); ctx.globalCompositeOperation = 'source-over'; }
  else { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = { night: '#5468b8', moon: '#8c9cdc' }[s.tone] || '#c86a5a'; ctx.fillRect(0, 0, VW, VH); ctx.globalCompositeOperation = 'source-over'; }
  ctx.globalAlpha = a; ctx.fillStyle = c; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1;
  if (s.moon) { const [mx, y0, y1, r] = s.moon, [x, y, z] = at(mx, y0 + (y1 - y0) * (1 - (1 - k) ** 2)); ctx.save(); const sea = at(0, 124)[1]; ctx.beginPath(); ctx.rect(0, 0, VW, sea); ctx.clip(); drawMoon(x, y, r * z); ctx.restore(); ctx.globalCompositeOperation = 'lighter'; glow(x, y, 420 * z, '#7fa8ff', .3); for (let i = 0; i < 12; i++) glow(x + Math.sin(t * 1.6 + i * 2.3) * (5 + i) * z, sea + (6 + i * 9) * z, (16 + i * 2.4) * z, '#cfe0ff', .42 - i * .02, .16); ctx.globalCompositeOperation = 'source-over'; } // 수평선에서 떠오르는 달과 물에 비친 길
  if (s.light) { const [x, y, z] = at(...s.light); ctx.globalCompositeOperation = 'lighter'; glow(x, y, 150 * z * flicker(t, 1), FIRE, .6); glow(x, y, 34 * z, '#ffe9a8', .9); ctx.globalCompositeOperation = 'source-over'; } // 등대 불빛
  if (s.lamp) { ctx.globalCompositeOperation = 'lighter'; glow(VW / 2, VH * .52, VW * .34 * flicker(t, 1), FIRE, .75); ctx.globalCompositeOperation = 'source-over'; drawLantern(VW / 2, VH * .66, 2.1, true, t); }
  const cast = s.party ? save.party.map((id, i) => ['heroes', HEROES[id].row, .28 + i * .11, .8 + (i % 2) * .03, 2.2, { dir: 3, walk: true, go: .022 }]) : s.cast || [];
  for (const [sheet, row, x, y, sc, o] of cast) {
    const px = (x + (o.go || 0) * t) * VW, size = sc * Math.min(1, VW / 900);
    if (o.lamp) { ctx.globalCompositeOperation = 'lighter'; glow(px + 20, y * VH - 60 * size, 190 * flicker(t, 2), FIRE, .8); ctx.globalCompositeOperation = 'source-over'; }
    if (o.shine) { ctx.globalCompositeOperation = 'lighter'; glow(px, y * VH - 50 * size, (120 + 260 * k) * size, '#dfeaff', .3 + .5 * k); ctx.globalCompositeOperation = 'source-over'; }
    if (o.dark && sheet === 'monsters' && row === 19) { ctx.globalCompositeOperation = 'lighter'; glow(px, y * VH - 120, VW * .32, '#ff4a18', .55 + .1 * Math.sin(t * 3)); ctx.globalCompositeOperation = 'source-over'; }
    drawUnit(sheet, row, px, y * VH, size, { dir: o.dir, walk: o.walk || o.go ? t * 7 : null, time: t, seed: row, flash: o.dark ? .86 : 0, flashColor: o.dark });
  }
  embers(t + film.i * 30, 46, { night: '#8fb4ff', moon: '#dfeaff' }[s.tone] || '#ffb050', s.tone === 'fire' ? 2.4 : 1);
  ctx.restore();
  drawVignette();
  const bar_ = VH * (narrow() ? .08 : .12); bars(bar_);
  if (s.credits) drawCredits(t);
  s.lines.forEach((line, i) => {
    ctx.globalAlpha = clamp((t - .7 - i * 1.7) * 1.3, 0, 1) * clamp((s.dur - t) * 1.6, 0, 1);
    fit(line, VW / 2, VH - bar_ + 33 + i * 32, 23, '#fff3d6', 'center', VW * .88, TITLE);
  });
  ctx.globalAlpha = Math.max(clamp(1 - t * 1.1, 0, 1), clamp(1 - (s.dur - t) * 1.3, 0, 1)); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1;
  text(touchOn ? '화면을 눌러 다음' : 'Space 다음   ·   Esc 건너뛰기', VW - 24, VH - 14, touchOn ? 12 * unit() : 11, '#9a968a', 'right');
}
function drawCredits(t) { // 아래에서 위로 흐르는 맺음말
  const st = save.stats, min = Math.floor(st.time / 60), rows = [
    ['등불 원정대', 46], ['', 20], [film.far ? '— 달을 돌려보낸 사람들 —' : '— 백 일 만의 아침을 가져온 사람들 —', 17], ['', 8],
    ...Object.keys(save.heroes).map(id => [`${HEROES[id].name}   Lv.${save.heroes[id].lv}`, 21]),
    ['', 20], ['— 길에서 만난 사람들 —', 17], ['', 8], ...Object.entries(PEOPLE).filter(([id, p]) => p[2] === (film.far ? 'npc2' : 'npc1') && id !== 'boat').map(([, p]) => p).map(([name]) => [name, 18]),
    ['', 20], ['— 여정 —', 17], ['', 8], [`모험한 시간  ${min}분`, 18], [`물리친 몬스터  ${st.kills}마리`, 18], [`다시 일어선 횟수  ${st.falls}번`, 18],
    ['', 30], [film.far ? '달도 혼자 뜨지 않는다.' : '불은 혼자 타지 않는다.', 28], ['', 10], ['끝', 40]];
  const w = Math.min(VW, 620), g = ctx.createLinearGradient(VW / 2 - w / 2, 0, VW / 2 + w / 2, 0); // 글자 뒤를 어둡게 받친다
  g.addColorStop(0, 'rgba(8,6,10,0)'); g.addColorStop(.3, 'rgba(8,6,10,.8)'); g.addColorStop(.7, 'rgba(8,6,10,.8)'); g.addColorStop(1, 'rgba(8,6,10,0)');
  ctx.fillStyle = g; ctx.fillRect(VW / 2 - w / 2, 0, w, VH);
  const total = rows.reduce((s, r) => s + r[1] * 1.75, 0), mid = VH * .5;
  let y = VH * .95 - Math.min(1, t / 20) * (total + VH * .45 - 40);
  for (const [s, size] of rows) {
    y += size * 1.75;
    if (!s || y < VH * .1 || y > VH * .93) continue;
    ctx.globalAlpha = clamp((y - VH * .14) / 60, 0, 1) * clamp((VH * .87 - y) / 60, 0, 1);
    if (size > 25) goldText(s, VW / 2, y, size); else text(s, VW / 2, y, size, s.startsWith('—') ? GOLD : PARCH, 'center', TITLE);
  }
  ctx.globalAlpha = 1;
}

// ── 타이틀 화면 ──
const titleEl = document.getElementById('title');
let backdrop = 0; // 타이틀 뒤로 흐르는 시간
function showTitle() {
  S = null; V = null; film = null; paused = false; talking = null; closeAsk();
  campEl.hidden = true; talkEl.hidden = true; pauseEl.hidden = true;
  titleEl.hidden = false;
  const some = save && Object.keys(save.heroes).length;
  titleEl.innerHTML = `<div class="logo"><small>THE LANTERN EXPEDITION</small><h1>등불 원정대</h1><p>불은 혼자 타지 않는다</p></div>
    <nav>${some ? `<button class="main" data-t="go">이어하기<span>${HEROES[save.party[0]].name} Lv.${save.heroes[save.party[0]].lv} · 되찾은 등불 ${lampCount(save).replaceAll(' ', '')}</span></button>` : ''}
    <button class="${some ? '' : 'main'}" data-t="new">새로운 모험</button><button data-t="film">${some && save.cleared[5] ? '오프닝 다시 보기' : '오프닝 보기'}</button>
    ${some && save.cleared[5] ? '<button data-t="end">엔딩 다시 보기</button>' : ''}${some && save.cleared[REGIONS.length - 1] ? '<button data-t="moon">달이 뜬 밤 다시 보기</button>' : ''}<button data-t="set">설정</button></nav><button class="hush" data-t="mute">소리 ${muteText()}</button>`;
}
titleEl.addEventListener('click', e => {
  const act = e.target.closest('[data-t]')?.dataset.t;
  if (!act) return;
  sfx('ui');
  if (act === 'go') { titleEl.hidden = true; if (save.offer) openPanel('camp'); else enterTown(); }
  if (act === 'new') {
    if (save && !confirm('지금 이야기는 새 영웅을 고르는 순간 지워집니다. 새로 시작할까요?')) return;
    playFilm(OPENING, () => { save = null; openPanel('camp'); });
  }
  if (act === 'film') playFilm(OPENING, showTitle);
  if (act === 'end') playFilm(ENDING, showTitle);
  if (act === 'moon') farArt().then(() => playFilm(MOONRISE, showTitle)).catch(() => {});
  if (act === 'set') openPause();
  if (act === 'mute') { toggleMute(); e.target.textContent = `소리 ${muteText()}`; }
});
function drawBackdrop(dt) {
  backdrop += dt;
  const list = [[5, 1.25], [12, 1.3], [7, 1.3], [17, 1.25]], each = 11, i = Math.floor(backdrop / each) % list.length, q = (backdrop % each) / each, [n, z] = list[i];
  ctx.setTransform(R, 0, 0, R, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, VH);
  panorama(n, [430 + q * 200, 400 - q * 40, z]);
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#56649c'; ctx.fillRect(0, 0, VW, VH); ctx.globalCompositeOperation = 'source-over';
  const g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, 'rgba(4,5,14,.55)'); g.addColorStop(.45, 'rgba(4,5,14,.1)'); g.addColorStop(1, 'rgba(4,5,14,.82)'); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  ctx.globalAlpha = Math.max(clamp(1 - q * 9, 0, 1), clamp(1 - (1 - q) * 9, 0, 1)); ctx.fillStyle = '#04050c'; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'lighter'; glow(VW / 2, VH * .3, 330 * flicker(backdrop, 1), FIRE, .38); ctx.globalCompositeOperation = 'source-over';
  embers(backdrop, 60, '#ffae4a', 1.2);
  drawVignette(); drawFrame();
}

// ── 일시정지와 설정 ──
const pauseEl = document.getElementById('pause');
let paused = false, leaving = false;
function openPause() {
  paused = true; leaving = false; resetMove();
  keys.clear(); pressed.clear();
  pauseEl.hidden = false;
  renderPause();
}
function closePause() { const b = titleEl.querySelector('.hush'); if (b) b.textContent = `소리 ${muteText()}`; paused = false; pauseEl.hidden = true; keys.clear(); pressed.clear(); }
function renderPause() {
  if (incoming) { pauseEl.innerHTML = compareView(); return; }
  const row = (k, label) => `<label>${label}<input type="range" min="0" max="100" value="${Math.round(volume[k] * 100)}" data-v="${k}"></label>`;
  pauseEl.innerHTML = `<section><h1>${S || V ? '잠시 멈춤' : '설정'}</h1><label>소리<button data-p="mute">${muteText()}</button></label>${row('music', '음악')}${row('sfx', '효과음')}
    <label>화면 흔들림<button data-p="shake">${volume.shake ? '켜짐' : '꺼짐'}</button></label>
    <label>오토가 먼저 챙길 것<button data-p="autofor">${AUTO_FOR[autoFor]}</button></label>
    <label>오토가 끝나면 다시 출발<button data-p="again">${autoAgain ? '켜짐' : '꺼짐'}</button></label>${tallyLine() ? `<p class="tally">${tallyLine()}</p>` : ''}
    ${touchOn ? `<label>왼손잡이<button data-p="left">${volume.left ? '켜짐' : '꺼짐'}</button></label><label>단추 크기<button data-p="pad">${PAD_SIZES[volume.pad][0]}</button></label>` : ''}
    ${touchOn ? '<dl><dt>둥근 스틱</dt><dd>누른 채 밀어 이동</dd><dt>둥근 단추</dt><dd>공격 · 구르기 · 기술 · 필살기</dd><dt>위쪽 카드</dt><dd>영웅 바꾸기</dd><dt>위쪽 오토</dt><dd>대신 싸우기 · 두 배 빠르게</dd></dl>' : `<dl><dt>WASD · 방향키</dt><dd>이동</dd><dt>J · 마우스</dt><dd>공격</dd><dt>K · L · I</dt><dd>기술 · 필살기</dd><dt>Space</dt><dd>구르기 · 대화</dd><dt>1 · 2 · 3</dt><dd>영웅 바꾸기</dd><dt>O</dt><dd>오토 · 두 배 빠르게</dd></dl>`}
    ${S?.boon.length ? `<dl>${S.boon.map(boonOf).map(b => `<dt>${b.name}</dt><dd>${b.desc.join(' ')}${resonant(b.id) ? ` · 공명: ${b.echo}` : ''}</dd>`).join('')}</dl>` : ''}
    ${S ? '' : moveView()}
    ${S && !S.over ? `<button data-p="bag">인벤토리${touchOn ? '' : ' (B)'}</button>` : ''}
    <button class="close" data-p="back">${S || V ? '계속하기' : '닫기'}</button>
    ${S?.camp ? '<button data-p="title">저장하고 제목 화면으로</button>' : ''}
    ${S ? `<button data-p="leave">${leaving ? (S.night ? '정말 돌아가기 — 끝없는 밤이 여기서 끝납니다' : '정말 돌아가기 — 켠 등불과 축복이 사라집니다') : '원정을 그만두고 마을로'}</button>` : V ? '<button data-p="title">제목 화면으로</button>' : ''}</section>`;
}
pauseEl.addEventListener('input', e => { const k = e.target.dataset.v; if (k) { volume[k] = e.target.value / 100; volume.mute = false; keepVolume(); pauseEl.querySelector('[data-p="mute"]').textContent = muteText(); } }); // 막대를 움직이면 소리를 다시 켠다
pauseEl.addEventListener('change', () => sfx('pick'));
pauseEl.addEventListener('click', e => {
  const act = e.target.closest('[data-p]')?.dataset.p;
  if (!act) return;
  sfx('ui');
  if (act === 'back') closePause();
  moveAct(act);
  if (act === 'mute') { toggleMute(); renderPause(); }
  if (act === 'shake') { volume.shake = !volume.shake; keepVolume(); renderPause(); }
  if (act === 'bag') { closePause(); openField(); }
  if (act === 'again') { setAgain(); renderPause(); }
  if (act === 'autofor') { setAutoFor(autoFor === 'gold' ? 'gear' : 'gold'); renderPause(); }
  if (act === 'left') { volume.left = !volume.left; keepVolume(); placePads(); renderPause(); }
  if (act === 'pad') { volume.pad = (volume.pad + 1) % PAD_SIZES.length; keepVolume(); placePads(); renderPause(); }
  if (act === 'title') { persist(); closePause(); showTitle(); }
  if (act === 'leave') { if (!leaving) { leaving = true; renderPause(); } else { closePause(); if (S.night) return endNight(); persist(); enterTown(here().front); } }
});
addEventListener('keydown', e => { if (e.code === 'Escape' && paused && !e.repeat) { closePause(); } });

// ── 원정 중의 장면. 게임은 멈추고 카메라만 움직인다 ──
function bossScene(f, n) {
  const [sub, line] = BOSS_CARD[n];
  S.scene = { kind: 'boss', t: 0, dur: 4.2, foe: f, sub, line, landed: false };
  f.drop = 1; f.special = 1.6; S.hazards = []; S.queue = []; S.shots = S.shots.filter(p => p.mine);
  keys.clear();
}
function deathScene(f) { // 드래곤의 최후
  S.scene = { kind: 'death', t: 0, dur: 3.6, foe: f, next: 0, end: () => finish(true) };
  S.hazards = []; S.shots = []; S.strikes = []; S.queue = [];
  sfx('roar');
}
function moonScene(f) { // 고래가 달을 놓아준다
  S.scene = { kind: 'moon', t: 0, dur: 6, foe: f };
  S.hazards = []; S.shots = []; S.strikes = []; S.queue = []; S.moonlit = S.mark = null;
  S.foes = S.foes.filter(o => o === f || big(o)); S.flash = .4; sfx('win'); keys.clear();
  for (const h of S.party) h.flash = 0; f.flash = 0;
  S.scene.end = () => { S.banner = { text: '마지막 등불을 켜자', t: 2.5 }; };
}
function updateScene(dt) {
  const c = S.scene, f = c.foe;
  c.t += dt; S.shake -= dt; S.flash -= dt;
  for (const e of S.fx) e.t += dt;
  S.fx = S.fx.filter(e => e.t < e.dur);
  for (const x of S.texts) { x.t -= dt; x.y -= 30 * dt; }
  S.texts = S.texts.filter(x => x.t > 0);
  const out = c.kind === 'boss' && c.t > c.dur - .6, at = out ? leader() : f, k = Math.min(1, dt * (out ? 7 : 4.5));
  const mx = worldW() / 2 * (1 - 1 / S.zoom), my = worldH() / 2 * (1 - 1 / S.zoom); // 당겨 찍는 만큼 가장자리까지 더 다가갈 수 있다
  S.camx += (clamp(at.x - worldW() / 2, -mx, MAP_W - worldW() + mx) - S.camx) * k;
  S.camy += (clamp(at.y - 60 - worldH() / 2, -my, MAP_H - worldH() + my) - S.camy) * k;
  S.zoom += ((out ? 1 : 1.35) - S.zoom) * Math.min(1, dt * 4);
  if (c.kind === 'boss') {
    f.drop = Math.max(0, 1 - Math.max(0, c.t - .5) / .55);
    if (!f.drop && !c.landed) { c.landed = true; S.shake = .7; effect(4, f.x, f.y - 20, 420, .6); effect(13, f.x, f.y - 60, 360, .9); sfx('boom'); setTimeout(() => sfx('roar'), 250); }
    if (c.t > .6 && (pressed.has('Space') || pressed.has('Enter') || pressed.has('Escape'))) c.t = c.dur;
  } else if (c.kind === 'moon') {
    f.fade = clamp((3.2 - c.t) / 2.2, 0, 1); S.flash = Math.max(S.flash, .1 * clamp(c.t - 1, 0, 1));
    if (c.t > .8 && (pressed.has('Space') || pressed.has('Enter') || pressed.has('Escape'))) c.t = c.dur;
  } else if ((c.next -= dt) <= 0 && c.t < c.dur - .8) {
    c.next = .2; S.shake = .3; S.flash = Math.max(S.flash, .12);
    effect([9, 18, 19][(Math.random() * 3) | 0], f.x + rand(-120, 120), f.y - rand(10, 190), rand(150, 330), .5); sfx('boom');
  }
  if (c.kind === 'death') { f.fade = clamp((c.dur - c.t) / 1.2, 0, 1); if (c.t > c.dur - .5) S.flash = Math.max(S.flash, (c.t - c.dur + .5) * 2.4); }
  if (c.t < c.dur) return;
  f.drop = 0; S.scene = null;
  c.end?.();
}
function drawScene() {
  const c = S.scene, a = Math.min(1, c.t * 3, (c.dur - c.t) * 2.5), h = VH * (narrow() ? .09 : .13) * clamp(a, 0, 1);
  bars(h);
  if (c.kind === 'moon') {
    const at = (v, cam, full) => ((v - cam) * Z - full / 2) * S.zoom + full / 2, q = clamp((c.t - .9) / 3.6, 0, 1), y = at(c.foe.y - 90, S.camy, VH);
    ctx.save(); ctx.beginPath(); ctx.rect(0, h, VW, VH - h * 2); ctx.clip();
    drawMoon(at(c.foe.x, S.camx, VW), y + (-VH * .1 - y) * q * q, 34 + 26 * q, clamp(c.t - .4, 0, 1)); ctx.restore();
    [['고래가 오래 참은 숨을 내쉰다.', .5, 3], ['달이 하늘로 돌아간다.', 3, 5.8]].forEach(([s, a0, a1]) => { ctx.globalAlpha = clamp((c.t - a0) * 2, 0, 1) * clamp((a1 - c.t) * 2, 0, 1); fit(s, VW / 2, VH - h / 2 + 8, 23, '#eef4ff', 'center', VW * .88, TITLE); });
    ctx.globalAlpha = 1; return;
  }
  if (c.kind !== 'boss' || !c.landed) return;
  const q = clamp((c.t - 1.1) * 2.6, 0, 1) * clamp((c.dur - c.t - .3) * 3, 0, 1), y = VH * .77, size = narrow() ? 46 : 58;
  ctx.globalAlpha = q;
  const g = ctx.createLinearGradient(0, 0, VW, 0); g.addColorStop(0, 'rgba(6,4,10,0)'); g.addColorStop(.5, 'rgba(6,4,10,.78)'); g.addColorStop(1, 'rgba(6,4,10,0)'); ctx.fillStyle = g; ctx.fillRect(0, y - 84, VW, 128);
  ctx.fillStyle = GOLD; const w = 210 * q; ctx.fillRect(VW / 2 - w, y + 12, w * 2, 1.5); gem(ctx, VW / 2, y + 13, 5, '#c8323a');
  text(c.sub, VW / 2, y - 56, 16, '#e8c67a', 'center', TITLE);
  goldText(c.foe.def.name, VW / 2, y, size + (1 - q) * 30);
  fit(`“${c.line}”`, VW / 2, y + 35, 15, PARCH, 'center', VW * .8, TITLE);
  ctx.globalAlpha = 1;
}
// 지역에 들어설 때의 큰 제목
function drawChapter() {
  const c = S.card, a = clamp(c * 1.6, 0, 1) * clamp((4.2 - c) * 1.2, 0, 1);
  if (a <= 0) return;
  const y = VH * .4, size = narrow() ? 50 : 62;
  ctx.globalAlpha = a;
  glow(VW / 2, y - 18, VW * .42, '#000', .85, .42);
  text(S.night ? nightName(S.night.n) : ROMAN[S.regionId], VW / 2, y - size - 6, 18, GOLD, 'center', TITLE);
  goldText(S.region.name, VW / 2, y, size);
  const w = Math.min(260, c * 200); ctx.fillStyle = GOLD; ctx.fillRect(VW / 2 - w, y + 20, w * 2, 1.5); gem(ctx, VW / 2, y + 21, 5, '#c8323a');
  text(roomInfo()[1], VW / 2, y + 50, 15, PARCH, 'center', TITLE);
  ctx.globalAlpha = 1;
}
// 필살기 컷인: 비스듬한 띠 위로 영웅이 스쳐 간다
function drawCutIn() {
  const c = S.cut, k = c.t / c.dur, open = clamp(k * 7, 0, 1) * clamp((1 - k) * 6, 0, 1), h = (narrow() ? 210 : 190) * open, y = VH * .42;
  ctx.fillStyle = `rgba(4,4,12,${.45 * open})`; ctx.fillRect(0, 0, VW, VH);
  ctx.save(); ctx.translate(VW / 2, y); ctx.rotate(-.06);
  ctx.beginPath(); ctx.rect(-VW, -h / 2, VW * 2, h); ctx.clip();
  const g = ctx.createLinearGradient(-VW / 2, 0, VW / 2, 0); g.addColorStop(0, '#1a0d22'); g.addColorStop(.5, '#8a3a16'); g.addColorStop(1, '#f0a03a'); ctx.fillStyle = g; ctx.fillRect(-VW, -h / 2, VW * 2, h);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) { ctx.globalAlpha = .12 + hash(i) * .25; ctx.fillStyle = '#ffd890'; const x = wrap(hash(i + 5) * VW * 2 - c.t * (1800 + hash(i + 2) * 1600), VW * 2) - VW; ctx.fillRect(x, (hash(i + 11) - .5) * 200, 160 + hash(i) * 260, 1 + hash(i + 7) * 3); }
  ctx.globalAlpha = 1; glow(-VW * .2, 0, 200, '#ffcf70', .7); ctx.globalCompositeOperation = 'source-over';
  drawUnit('heroes', c.row, -VW * .22 + (1 - Math.pow(1 - Math.min(1, k * 2.4), 3)) * 46 - 46 + k * 24, 165, 3.3, { dir: 0, still: true, shadow: false });
  ctx.fillStyle = '#ffe6a8'; ctx.fillRect(-VW, -h / 2, VW * 2, 3); ctx.fillRect(-VW, h / 2 - 3, VW * 2, 3);
  const x = VW * .16 + (1 - Math.min(1, k * 4)) * 200;
  text(c.name, x, -34, 17, '#fff0d0', 'center', TITLE);
  goldText(c.skill, x, 26, Math.min(56, VW * .55 / c.skill.length));
  ctx.restore();
}
function drawCombo() { // 이어 때린 횟수
  const c = S.hits;
  if (c.n < 5 || c.t <= 0) return;
  const x = touchOn ? (leftHand() ? 245 * unit() * padScale() : VW - 245 * unit() * padScale()) : narrow() ? VW - 100 : VW - 130, y = VH * .6, // 터치 단추를 비켜 선다
     pop = 1 + Math.max(0, c.pop) * 2.2;
  ctx.save(); ctx.globalAlpha = Math.min(1, c.t * 2); ctx.translate(x, y); ctx.rotate(-.07);
  goldText(String(c.n), 0, 0, 46 * pop); text('연속 타격', 0, 22, 14, PARCH, 'center', TITLE);
  ctx.fillStyle = '#0009'; ctx.fillRect(-42, 31, 84, 4); ctx.fillStyle = '#ffce6a'; ctx.fillRect(-42, 31, 84 * clamp(c.t / 2.2, 0, 1), 4);
  ctx.restore();
}
function drawBeams() { // 전설 장비가 떨어진 자리의 빛기둥
  ctx.globalCompositeOperation = 'lighter';
  for (const b of S.beams) { const a = Math.min(1, b.t * 4, 4 - b.t); glow(b.x, b.y, 90, '#ff9a2a', .8 * a, .5); glow(b.x, b.y - 190, 46, '#ffb14a', .75 * a, 5); glow(b.x, b.y - 190, 16, '#fff2c8', a, 13); }
  ctx.globalCompositeOperation = 'source-over';
}
function drawWave() { // 등불이 켜지며 번지는 빛의 고리
  for (const w of S.waves) {
    const k = w.t / 1.5, r = 60 + 1500 * (1 - Math.pow(1 - k, 2));
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) { ctx.globalAlpha = (1 - k) * (.5 - i * .1); ctx.strokeStyle = i ? '#ffb040' : '#fff2c8'; ctx.lineWidth = 6 + i * 16; ctx.beginPath(); ctx.ellipse(w.x, w.y, Math.max(1, r - i * 22), Math.max(1, (r - i * 22) * .62), 0, 0, 7); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}

// ── 지금 장면에 맞는 음악 ──
const REGION_SONG = ['field', 'mine', 'grave', 'swamp', 'castle', 'lair', 'shore', 'coral', 'works', 'library', 'sky', 'beacon'];
function score() {
  if (film) return music(film.music);
  if (S) {
    if (S.camp) return music('town');
    if (S.over) return music(null);
    if (S.scene?.kind === 'death') return music(null);
    if (S.scene?.kind === 'moon') return music('moonlit');
    if (S.region.whale && S.mid?.hp > 0) return music('whale');
    if (S.boss?.hp > 0) return music('dragon');
    if (S.mid?.hp > 0) return music('boss');
    return music(REGION_SONG[S.regionId], S.foes.some(f => !f.asleep && (f.hp < f.max || dist(f, leader()) < 380)));
  }
  if (V) return music(here().song());
  music('title');
}
