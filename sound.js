'use strict';
// 소리: 파일 없이 그때그때 연주한다. 음악은 한 주제 선율을 장소마다 다른 음계·빠르기·악기로 바꿔 쓴다.

const SOUND_KEY = 'lantern-sound';
const volume = { music: .7, sfx: .8, shake: true, mute: false, left: false, pad: 1 }; // mute: 소리 전체 끄기. left, pad: 터치의 왼손잡이와 단추 크기(0 작게, 1 보통, 2 크게)
try { Object.assign(volume, JSON.parse(localStorage.getItem(SOUND_KEY)) || {}); } catch { /* 기본값 사용 */ }
const keepVolume = () => { try { localStorage.setItem(SOUND_KEY, JSON.stringify(volume)); } catch { /* 저장 불가 환경 */ } applyVolume(); };

let audio = null, mix = null;

// 믹서. 시험할 때는 OfflineAudioContext 를 넣어도 된다
function buildMix(ac) {
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
  const limit = ac.createDynamicsCompressor();
  limit.threshold.value = -14; limit.ratio.value = 8; limit.attack.value = .004; limit.release.value = .2;
  limit.connect(ac.destination);
  const m = { ac, music: gain(.55, limit), sfx: gain(.8, limit) };
  const len = ac.sampleRate * 2.4, ir = ac.createBuffer(2, len, ac.sampleRate); // 넓은 홀의 잔향
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8); }
  const hall = ac.createConvolver(); hall.buffer = ir; hall.connect(gain(.5, m.music));
  const room = ac.createConvolver(); room.buffer = ir; room.connect(gain(.35, m.sfx));
  m.hall = hall; m.room = room;
  const n = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = n.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  m.noise = n;
  return m;
}
function applyVolume() {
  if (!mix) return;
  if (volume.mute) audio.suspend(); else if (!document.hidden) audio.resume();
  mix.music.gain.setTargetAtTime(volume.music * .8, audio.currentTime, .05);
  mix.sfx.gain.setTargetAtTime(volume.sfx, audio.currentTime, .05);
}
// 브라우저는 누르기 전에는 소리를 막는다. 첫 입력에서 깨운다
function wakeAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!audio) { audio = new AC(); mix = buildMix(audio); applyVolume(); }
  if (audio.state !== 'running' && !document.hidden && !volume.mute) audio.resume(); // 아이폰은 전화가 오면 interrupted 가 된다
}
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, wakeAudio, true);
document.addEventListener('visibilitychange', () => { if (audio) document.hidden || volume.mute ? audio.suspend() : audio.resume(); });
const muteText = () => volume.mute ? '꺼짐' : '켜짐';
function toggleMute() { volume.mute = !volume.mute; keepVolume(); }

// ── 악기. m: 믹서, out: 나갈 곳, t: 시각, f: 주파수, d: 길이, v: 세기 ──
function tone(m, out, type, f, t, d, v, o = {}) {
  const osc = m.ac.createOscillator(), g = m.ac.createGain(), a = o.a ?? .01;
  osc.type = type; osc.frequency.setValueAtTime(f, t); osc.detune.value = o.detune || 0;
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || d));
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a);
  if (o.hold) g.gain.setValueAtTime(v, Math.max(t + a, t + d * o.hold));
  g.gain.exponentialRampToValueAtTime(.0001, t + d);
  let last = osc;
  if (o.cut) { const q = m.ac.createBiquadFilter(); q.type = o.filter || 'lowpass'; q.Q.value = o.q || .7; q.frequency.setValueAtTime(o.cut, t); if (o.cutTo) q.frequency.exponentialRampToValueAtTime(o.cutTo, t + (o.cutTime || d)); last.connect(q); last = q; }
  if (o.vib) { const l = m.ac.createOscillator(), k = m.ac.createGain(); l.frequency.value = 5.2; k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(f * .006, t + Math.min(.5, d * .5)); l.connect(k).connect(osc.frequency); l.start(t); l.stop(t + d + .02); }
  last.connect(g); g.connect(out);
  if (o.wet) { const w = m.ac.createGain(); w.gain.value = o.wet; g.connect(w).connect(o.hall || m.hall); }
  osc.start(t); osc.stop(t + d + .02);
}
function hiss(m, out, t, d, v, filter, cut, cutTo, o = {}) {
  const s = m.ac.createBufferSource(), q = m.ac.createBiquadFilter(), g = m.ac.createGain();
  s.buffer = m.noise; s.loop = true; q.type = filter; q.Q.value = o.q || .8;
  q.frequency.setValueAtTime(cut, t); if (cutTo) q.frequency.exponentialRampToValueAtTime(cutTo, t + d);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (o.a || .004)); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  s.connect(q).connect(g).connect(out);
  if (o.wet) { const w = m.ac.createGain(); w.gain.value = o.wet; g.connect(w).connect(o.hall || m.hall); }
  s.start(t, Math.random()); s.stop(t + d + .02);
}
const BAND = {
  pad(m, o, t, f, d, v) { for (const c of [-9, 8]) tone(m, o, 'sawtooth', f, t, d * 1.15, v * .5, { a: d * .25, hold: .7, cut: 620, detune: c, wet: .5 }); },
  strings(m, o, t, f, d, v) { for (const c of [-6, 7]) tone(m, o, 'sawtooth', f, t, d * 1.05, v * .55, { a: Math.min(.12, d * .3), hold: .75, cut: 2100, detune: c, vib: 1, wet: .5 }); },
  horn(m, o, t, f, d, v) { for (const c of [-4, 5]) tone(m, o, 'sawtooth', f, t, d, v * .6, { a: .06, hold: .7, cut: 420, cutTo: 1500, cutTime: .16, detune: c, wet: .55 }); tone(m, o, 'sine', f, t, d, v * .5, { a: .05, hold: .7 }); },
  flute(m, o, t, f, d, v) { tone(m, o, 'sine', f * 2, t, d, v, { a: .05, hold: .7, vib: 1, wet: .6 }); tone(m, o, 'triangle', f * 2, t, d, v * .25, { a: .05, hold: .7, vib: 1 }); hiss(m, o, t, Math.min(.2, d), v * .12, 'bandpass', f * 3); },
  harp(m, o, t, f, d, v) { tone(m, o, 'triangle', f, t, Math.max(.9, d), v, { a: .004, wet: .45 }); tone(m, o, 'sine', f * 2, t, .5, v * .35, { a: .003 }); },
  bell(m, o, t, f, d, v) { [[1, 1, 2.6], [2.76, .4, 1.5], [5.4, .18, .7]].forEach(([k, a, l]) => tone(m, o, 'sine', f * k, t, l, v * a, { a: .003, wet: .6 })); },
  choir(m, o, t, f, d, v) { for (const [cut, a] of [[620, 1], [1080, .6], [2500, .25]]) for (const c of [-11, 10]) tone(m, o, 'sawtooth', f, t, d * 1.12, v * a * .8, { a: d * .22, hold: .7, filter: 'bandpass', cut, q: 5, detune: c, wet: .7 }); },
  bass(m, o, t, f, d, v) { tone(m, o, 'triangle', f, t, d, v, { a: .02, hold: .6 }); tone(m, o, 'sawtooth', f, t, d, v * .35, { a: .02, hold: .5, cut: 260 }); },
  taiko(m, o, t, f, d, v) { tone(m, o, 'sine', 128, t, .5, v, { a: .003, to: 44, glide: .2, wet: .3 }); hiss(m, o, t, .09, v * .5, 'lowpass', 900); },
  tom(m, o, t, f, d, v) { tone(m, o, 'sine', 190, t, .26, v, { a: .003, to: 85, glide: .14, wet: .3 }); hiss(m, o, t, .05, v * .3, 'lowpass', 1600); },
  snare(m, o, t, f, d, v) { hiss(m, o, t, .14, v, 'bandpass', 1900, 1200, { wet: .25 }); tone(m, o, 'triangle', 200, t, .08, v * .5, { to: 140 }); },
  tick(m, o, t, f, d, v) { hiss(m, o, t, .05, v, 'highpass', 6500); },
  anvil(m, o, t, f, d, v) { [1, 2.3, 3.9].forEach((k, i) => tone(m, o, 'square', 820 * k, t, .5 - i * .12, v * (.5 - i * .14), { a: .002, filter: 'bandpass', cut: 820 * k, q: 9, wet: .7 })); },
  drop(m, o, t, f, d, v) { tone(m, o, 'sine', 620 + Math.random() * 500, t, .16, v, { a: .003, to: 1700, glide: .1, wet: .8 }); },
};

// ── 작곡 ──
const MODES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], harmonic: [0, 2, 3, 5, 7, 8, 11], phrygian: [0, 1, 3, 5, 7, 8, 10], dominant: [0, 1, 4, 5, 7, 8, 10] };
// [음계의 몇 번째 음, 박]. null 은 쉼
const TUNE_A = [[0, 1.5], [2, .5], [4, 2], [5, 1], [4, 1], [2, 2], [3, 1.5], [4, .5], [5, 1], [3, 1], [4, 3], [null, 1], [4, 1.5], [5, .5], [7, 2], [6, 1], [5, 1], [4, 2], [3, 1], [2, 1], [1, 1], [3, 1], [0, 4]];
const TUNE_B = [[7, 2], [6, 1], [5, 1], [6, 2], [4, 2], [4, 1], [5, 1], [6, 1], [7, 1], [4, 4], [7, 2], [8, 1], [9, 1], [8, 2], [6, 2], [4, 1], [5, 1], [6, 1], [8, 1], [8, 4]];
const CHORDS_A = [0, 5, 3, 4, 0, 2, 6, 0], CHORDS_B = [5, 6, 0, 0, 5, 6, 4, 4];
// form: 여덟 마디씩 A(주제) B(둘째 주제) -(선율 없이). beat: 늘 치는 북, heat: 싸울 때 더해지는 북
const THEMES = {
  title:   { root: 50, mode: 'minor',    bpm: 70,  form: '-AB', lead: 'horn',    bed: ['pad', 'choir'], arp: 'harp', beat: 'T.......', air: 'wind' },
  town:    { root: 53, mode: 'major',    bpm: 92,  form: 'A-B', lead: 'flute',   bed: ['pad'],          arp: 'harp', beat: 'k..k..k.' },
  dawn:    { root: 55, mode: 'major',    bpm: 96,  form: 'AB-', lead: 'strings', bed: ['pad', 'choir'], arp: 'harp', beat: 'T..kT.k.' },
  field:   { root: 50, mode: 'dorian',   bpm: 104, form: 'A-B', lead: 'flute',   bed: ['pad'],          arp: 'harp', beat: 'k.k.k.kk', heat: 'T..oT.o.', air: 'wind' },
  mine:    { root: 45, mode: 'phrygian', bpm: 84,  form: '-A-B', lead: 'horn',   bed: ['pad'],          beat: 'a.....a.', heat: 'T.oT..oo', air: 'deep' },
  grave:   { root: 48, mode: 'harmonic', bpm: 72,  form: 'A-B-', lead: 'bell',   bed: ['choir'],        beat: 'T.......', heat: 'T..T..T.', air: 'wind' },
  swamp:   { root: 47, mode: 'dorian',   bpm: 80,  form: '-A-B', lead: 'flute',  bed: ['pad'],          arp: 'bell', beat: 'd..d.d..', heat: 'o.To.oT.', air: 'deep' },
  castle:  { root: 46, mode: 'minor',    bpm: 100, form: 'A-B', lead: 'horn',    bed: ['pad', 'choir'], beat: 'T.ssT.s.', heat: 'TsosTsos', air: 'wind' },
  lair:    { root: 45, mode: 'dominant', bpm: 94,  form: 'AB-', lead: 'choir',   bed: ['pad'],          beat: 'T..T..o.', heat: 'TooTooTo', air: 'deep' },
  harbor:  { root: 50, mode: 'dorian',   bpm: 84,  form: 'A-B', lead: 'flute',   bed: ['pad'],          arp: 'harp', beat: 'k.......', air: 'wind' },
  shore:   { root: 43, mode: 'minor',    bpm: 88,  form: '-A-B', lead: 'horn',   bed: ['pad', 'choir'], beat: 'T..d..d.', heat: 'TsooTso.', air: 'deep' },
  coral:   { root: 52, mode: 'dorian',   bpm: 76,  form: 'A-B-', lead: 'bell',   bed: ['pad', 'choir'], arp: 'harp', beat: 'd...d...', heat: 'T.d.To.d', air: 'deep' },
  works:   { root: 45, mode: 'harmonic', bpm: 108, form: 'A-B-', lead: 'bell',   bed: ['pad'],          arp: 'bell', beat: 'a.k.a.kk', heat: 'T.s.To.s', air: 'deep' },
  library: { root: 50, mode: 'dominant', bpm: 80,  form: '-A-B', lead: 'harp',   bed: ['pad', 'choir'], arp: 'harp', beat: 'd..k..d.', heat: 'T.dkTod.', air: 'deep' },
  sky:     { root: 55, mode: 'major',    bpm: 96,  form: 'A-B-', lead: 'flute',  bed: ['pad', 'choir'], arp: 'harp', beat: 'T...d.k.', heat: 'T.dsT.ds', air: 'deep' },
  beacon:  { root: 47, mode: 'minor',    bpm: 72,  form: '-A-B', lead: 'bell',   bed: ['pad', 'choir'], arp: 'harp', beat: 'd.......', heat: 'T..dT.sd', air: 'wind' },
  whale:   { root: 45, mode: 'dorian',   bpm: 126, form: '-AB', lead: 'choir',   bed: ['choir', 'pad'], drive: 'strings', beat: 'T.o.T.oo' },
  moonlit: { root: 52, mode: 'major',    bpm: 76,  form: 'AB-', lead: 'harp',    bed: ['pad', 'choir'], arp: 'bell', beat: 'k.......', air: 'wind' },
  boss:    { root: 48, mode: 'minor',    bpm: 138, form: '-AB', lead: 'horn',    bed: ['choir'], drive: 'strings', beat: 'T.oTs.oT' },
  dragon:  { root: 50, mode: 'harmonic', bpm: 148, form: '-ABA', lead: 'horn',   bed: ['choir', 'pad'], drive: 'strings', beat: 'TsoTsoTs' },
};
const HITS = { T: ['taiko', .5], o: ['tom', .3], s: ['snare', .13], k: ['tick', .05], a: ['anvil', .07], d: ['drop', .07] };

function player(m, name, at) {
  const th = THEMES[name], g = m.ac.createGain(), heat = m.ac.createGain();
  g.gain.setValueAtTime(.0001, at); g.gain.linearRampToValueAtTime(1, at + 1.2); g.connect(m.music);
  heat.gain.value = 0; heat.connect(g);
  const p = { name, th, g, heat, bar: 0, next: at + .05, air: null };
  if (th.air) { // 바람이나 동굴의 웅웅거림
    const s = m.ac.createBufferSource(), q = m.ac.createBiquadFilter(), v = m.ac.createGain(), l = m.ac.createOscillator(), k = m.ac.createGain();
    s.buffer = m.noise; s.loop = true; q.type = 'bandpass'; q.frequency.value = th.air === 'wind' ? 520 : 110; q.Q.value = 1.4; v.gain.value = th.air === 'wind' ? .03 : .11;
    l.frequency.value = .11; k.gain.value = th.air === 'wind' ? 260 : 40; l.connect(k).connect(q.frequency); s.connect(q).connect(v).connect(g); s.start(at); l.start(at);
    p.air = [s, l];
  }
  return p;
}
const pitch = (th, deg, oct = 0) => { const s = MODES[th.mode], o = Math.floor(deg / 7); return 440 * Math.pow(2, (th.root + s[deg - o * 7] + 12 * (o + oct) - 69) / 12); };
function playBar(m, p) { // 한 마디를 미리 적어 둔다
  const { th } = p, beat = 60 / th.bpm, t = p.next, form = th.form[(p.bar >> 3) % th.form.length], n = p.bar & 7;
  const root = (form === 'B' ? CHORDS_B : CHORDS_A)[n], tri = [root, root + 2, root + 4], inst = (k, ...a) => BAND[k](m, ...a);
  for (const b of th.bed) tri.forEach((d, i) => inst(b, p.g, t, pitch(th, d > 6 ? d - 7 : d, i === 0 && b === 'pad' ? 0 : 1), beat * 4, b === 'choir' ? .03 : .045));
  inst('bass', p.g, t, pitch(th, root > 3 ? root - 7 : root, -1), beat * (th.drive ? 1.8 : 3.6), .2);
  if (th.drive) { inst('bass', p.g, t + beat * 2, pitch(th, root > 3 ? root - 7 : root, -1), beat * 1.8, .2); for (let i = 0; i < 8; i++) inst(th.drive, p.g, t + i * beat / 2, pitch(th, tri[[0, 0, 2, 0, 1, 0, 2, 1][i]], 1), beat * .42, i % 4 ? .05 : .075); }
  if (th.arp) [0, 1, 2, 3, 2, 1, 2, 1].forEach((k, i) => inst(th.arp, p.g, t + i * beat / 2, pitch(th, k === 3 ? root + 7 : tri[k], 1), beat, th.arp === 'bell' ? (i % 3 ? 0.0001 : .025) : i ? .05 : .07));
  for (let i = 0; i < 8; i++) for (const [row, out] of [[th.beat, p.g], [th.heat, p.heat]]) { const h = row && HITS[row[i]]; if (h) inst(h[0], out, t + i * beat / 2, 0, 0, h[1] * (i % 4 ? .75 : 1)); }
  if (th.heat) for (let i = 0; i < 8; i++) inst('strings', p.heat, t + i * beat / 2, pitch(th, tri[[0, 0, 2, 0][i % 4]], 0), beat * .4, .06);
  if (form !== '-') {
    let at = 0;
    for (const [d, len] of form === 'B' ? TUNE_B : TUNE_A) { if (d !== null && at >= n * 4 && at < n * 4 + 4) inst(th.lead, p.g, t + (at - n * 4) * beat, pitch(th, d, 1), len * beat * .96, { flute: .085, horn: .11, strings: .1, bell: .1, choir: .075 }[th.lead]); at += len; }
  }
  p.bar++; p.next = t + beat * 4;
}

let song = null;
function music(name, hot = false) { // 지금 나와야 할 음악을 매 프레임 알려 주면 바뀔 때만 갈아탄다
  if (!mix) return;
  const now = audio.currentTime;
  if (song?.name !== name) {
    if (song) { const old = song; old.g.gain.cancelScheduledValues(now); old.g.gain.setTargetAtTime(.0001, now, .35); setTimeout(() => { old.air?.forEach(n => n.stop()); old.g.disconnect(); }, 2500); }
    song = name ? player(mix, name, now) : null;
  }
  if (!song) return;
  if (song.hot !== hot) { song.hot = hot; song.heat.gain.setTargetAtTime(hot ? 1 : 0, now, hot ? .25 : 1.2); }
  if (song.next < now) song.next = now + .05; // 다른 탭에 다녀왔을 때
}
setInterval(() => { if (song && audio.state === 'running') while (song.next < audio.currentTime + 1.3) playBar(mix, song); }, 120);

// ── 효과음 ──
const notes = (m, list, gap, v, inst = 'harp') => list.forEach((n, i) => BAND[inst](m, m.sfx, m.ac.currentTime + i * gap, 440 * Math.pow(2, (n - 69) / 12), gap * 2.4, v));
const SFX = {
  slash: (m, t, o) => hiss(m, o, t, .13, .22, 'bandpass', 900, 3800, { q: 1.6 }),
  slash3: (m, t, o) => { hiss(m, o, t, .22, .34, 'bandpass', 600, 4600, { q: 1.3, wet: .3, hall: m.room }); tone(m, o, 'sawtooth', 190, t, .15, .07, { to: 70 }); },
  shot: (m, t, o) => { tone(m, o, 'triangle', 980, t, .12, .12, { to: 320 }); hiss(m, o, t, .07, .07, 'highpass', 3000); },
  hit: (m, t, o) => { hiss(m, o, t, .07, .3, 'lowpass', 2600, 500); tone(m, o, 'sine', 180, t, .1, .26, { a: .002, to: 70 }); },
  heavy: (m, t, o) => { hiss(m, o, t, .16, .45, 'lowpass', 3600, 260, { wet: .2, hall: m.room }); tone(m, o, 'sine', 150, t, .24, .5, { a: .002, to: 42 }); },
  crit: (m, t, o) => { SFX.heavy(m, t, o); tone(m, o, 'square', 1500, t, .18, .05, { to: 2600, filter: 'bandpass', cut: 2200, q: 4, wet: .5, hall: m.room }); },
  die: (m, t, o) => { tone(m, o, 'sawtooth', 210, t, .3, .1, { to: 48, cut: 900 }); hiss(m, o, t + .03, .28, .16, 'lowpass', 1400, 200); },
  hurt: (m, t, o) => { tone(m, o, 'sawtooth', 170, t, .2, .2, { to: 62, cut: 800 }); hiss(m, o, t, .09, .25, 'lowpass', 1200); },
  fall: (m, t, o) => tone(m, o, 'sawtooth', 300, t, .9, .16, { to: 60, cut: 1000, wet: .6, hall: m.room }),
  dash: (m, t, o) => hiss(m, o, t, .22, .2, 'bandpass', 2400, 500, { a: .03 }),
  step: (m, t, o) => hiss(m, o, t, .05, .035, 'lowpass', 700 + Math.random() * 500),
  swap: (m, t, o) => tone(m, o, 'triangle', 520, t, .14, .12, { to: 880, glide: .07 }),
  ui: (m, t, o) => tone(m, o, 'triangle', 760, t, .09, .1, { to: 900 }),
  talk: (m, t, o) => tone(m, o, 'sine', 300 + Math.random() * 70, t, .05, .035),
  pick: m => notes(m, [76, 83], .07, .14), level: m => notes(m, [67, 71, 74, 79, 83], .08, .16), chest: m => notes(m, [60, 64, 67, 72, 76, 79], .07, .17),
  bless: m => notes(m, [62, 69, 74, 78], .09, .13, 'bell'), heal: m => notes(m, [72, 76, 79], .06, .1),
  forge: (m, t, o) => { BAND.anvil(m, o, t, 0, 0, .35); hiss(m, o, t, .1, .2, 'highpass', 3000); },
  portal: (m, t, o) => { tone(m, o, 'sine', 240, t, .8, .16, { a: .1, to: 960, wet: .7, hall: m.room }); hiss(m, o, t, .7, .1, 'bandpass', 500, 3400, { a: .2 }); },
  boom: (m, t, o) => { tone(m, o, 'sine', 110, t, .5, .55, { a: .002, to: 32, glide: .3 }); hiss(m, o, t, .45, .4, 'lowpass', 1500, 120, { wet: .4, hall: m.room }); },
  fire: (m, t, o) => { SFX.boom(m, t, o); hiss(m, o, t, .7, .14, 'bandpass', 900, 2600, { a: .05 }); },
  ice: (m, t, o) => { [1900, 2530, 3170, 4100].forEach((f, i) => tone(m, o, 'sine', f, t + i * .025, .5, .06, { a: .002, wet: .5, hall: m.room })); hiss(m, o, t, .25, .16, 'highpass', 4200); },
  bolt: (m, t, o) => { hiss(m, o, t, .1, .5, 'highpass', 2200); hiss(m, o, t + .05, .6, .3, 'lowpass', 2600, 90, { wet: .6, hall: m.room }); tone(m, o, 'sawtooth', 1200, t, .12, .12, { to: 90 }); },
  holy: m => notes(m, [69, 73, 76, 81], .05, .11, 'bell'),
  dark: (m, t, o) => { tone(m, o, 'sawtooth', 92, t, .7, .22, { a: .05, to: 46, cut: 500, wet: .6, hall: m.room }); hiss(m, o, t, .6, .14, 'bandpass', 300, 900, { a: .15 }); },
  venom: (m, t, o) => { for (let i = 0; i < 5; i++) tone(m, o, 'sine', 240 + Math.random() * 260, t + i * .055, .1, .1, { to: 620 }); hiss(m, o, t, .5, .12, 'bandpass', 2600, 1200); },
  ult: (m, t, o) => { tone(m, o, 'sawtooth', 110, t, .9, .14, { a: .3, to: 440, cut: 700, cutTo: 4200, wet: .5, hall: m.room }); hiss(m, o, t, .7, .22, 'bandpass', 500, 5200, { a: .45 }); SFX.boom(m, t + .5, o); },
  growl: (m, t, o) => tone(m, o, 'sawtooth', 84, t, .6, .22, { a: .06, to: 56, cut: 420, cutTo: 900, vib: 1, wet: .3, hall: m.room }),
  roar: (m, t, o) => { for (const [f, k] of [[74, .34], [79, .3], [112, .2]]) tone(m, o, 'sawtooth', f, t, 1.9, k, { a: .16, to: f * .55, cut: 420, cutTo: 1600, cutTime: .6, hold: .5, vib: 1, wet: .7, hall: m.room }); hiss(m, o, t, 1.7, .32, 'bandpass', 420, 900, { a: .2, q: .6, wet: .5, hall: m.room }); },
  lamp: (m, t, o) => { BAND.taiko(m, o, t, 0, 0, .6); notes(m, [62, 69, 74, 78, 81, 86], .09, .17); ['horn', 'choir'].forEach(k => [62, 66, 69, 74].forEach(n => BAND[k](m, o, t + .1, 440 * Math.pow(2, (n - 69) / 12), 2.2, .07))); },
  win: (m, t, o) => [[62, 0, .22], [62, .24, .1], [66, .36, .22], [69, .6, .5], [67, 1.1, .22], [69, 1.34, .22], [74, 1.6, 1.8]].forEach(([n, at, d]) => { for (const k of [0, -5, -12]) BAND.horn(m, o, t + at, 440 * Math.pow(2, (n + k - 69) / 12), d * 1.3, .1); if (d > .3) BAND.taiko(m, o, t + at, 0, 0, .5); }),
  lose: (m, t, o) => [[62, 0], [60, .5], [58, 1], [57, 1.5]].forEach(([n, at]) => { for (const k of [0, -5, -12]) BAND.strings(m, o, t + at, 440 * Math.pow(2, (n + k - 69) / 12), 1.4, .09); }),
};
// 소리마다 타고난 크기가 달라 귀에 들리는 크기를 맞춘다
const LOUD = { slash: 11, slash3: 6, shot: 4, hit: 4, heavy: 2.2, crit: 2.4, die: 4, hurt: 4.5, fall: 3, dash: 4, step: 9, swap: 4, ui: 5, talk: 7, forge: 2.2, portal: 2.2, boom: 2, fire: 1.7, ice: 2.6, bolt: 2.2, dark: 2.2, venom: 3.5, growl: 1.8 };
function busOf(m, name) {
  m.bus ??= {};
  if (!m.bus[name]) { const g = m.ac.createGain(); g.gain.value = LOUD[name] || 1; g.connect(m.sfx); m.bus[name] = g; }
  return m.bus[name];
}
const lastPlayed = {};
function sfx(name) {
  if (!mix || audio.state !== 'running') return;
  const t = audio.currentTime;
  if (t - (lastPlayed[name] ?? -1) < .045) return; // 같은 소리가 한꺼번에 겹쳐 터지지 않게
  lastPlayed[name] = t;
  SFX[name](mix, t, busOf(mix, name));
}
// 기술 그림 번호(0~19)에 어울리는 소리
const SKILL_SOUND = ['slash3', 'slash3', 'slash3', 'slash3', 'boom', 'heavy', 'holy', 'dark', 'heavy', 'fire', 'ice', 'bolt', 'venom', 'dark', 'heavy', 'shot', 'dark', 'holy', 'boom', 'holy'];
