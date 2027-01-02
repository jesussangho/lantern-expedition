'use strict';
// 마을의 차이를 적는 표. 해온(haeon)과, 드래곤을 쓰러뜨린 뒤 배로 가는 달온(dalon). 움직임은 village.js 에 있다.
// 지금 있는 마을은 save.town, 달온에 닿은 적이 있으면 save.flags.dalon (최고 레벨이 60으로 풀린다)
// 새 마을은 TOWNS 에 더한다. first/count: 이 마을에서 떠나는 지역의 번호와 수, scout: 의뢰를 맡기는 사람

// id 는 하는 일(천막·대장간·촌장·의뢰·노래·지도·배), who 는 그 자리에 선 사람
const TOWNS = {
  haeon: {
    name: '해온 마을', map: 0, first: 0, count: HOME, scout: 'scout',
    plaza: [420, 520], front: [830, 420], pier: [800, 470],
    spots: [
      { id: 'tent',  x: 130, y: 600, label: '천막 — 원정대 정비' },
      { id: 'smith', who: 'smith', x: 230, y: 490, label: '대장장이 브론' },
      { id: 'chief', who: 'chief', x: 390, y: 330, label: '촌장 에다' },
      { id: 'scout', who: 'scout', x: 680, y: 485, label: '정찰병 리나' },
      { id: 'bard',  who: 'bard',  x: 640, y: 690, label: '음유시인 오르' },
      { id: 'gate',  x: 905, y: 402, label: '길 표지판 — 모험 지도' },
      { id: 'boat',  who: 'boat',  x: 775, y: 448, label: '뱃사공 도하 — 달온으로', when: () => !!save.cleared[HOME - 1] },
    ],
    lamps: [[255,395],[325,352],[598,282],[668,352],[812,396],[602,612]], // 되찾은 지역만큼 켜지는 등불
    day: () => !!save.cleared[HOME - 1],
    song: () => save.cleared[HOME - 1] ? 'dawn' : 'town',
    sub: () => save.cleared[HOME - 1] ? '백 일 만의 아침' : `되찾은 등불 ${townDone()} / ${HOME}`,
    goal: () => !save.flags.met ? '촌장 에다와 이야기하기' : !save.cleared[HOME - 1] ? `${REGIONS[nextRegion()].name}의 등불 켜기` : !save.flags.dalon ? '낯선 뱃사공과 이야기하기' : '',
  },
  dalon: {
    name: '달온 항구', map: 20, first: HOME, count: REGIONS.length - HOME, scout: 'guard',
    plaza: [400, 610], front: [420, 440], pier: [600, 345],
    spots: [
      { id: 'tent',  who: 'inn',     x: 262, y: 690, label: '여관 주인 솔 — 원정대 정비' },
      { id: 'smith', who: 'hammer',  x: 764, y: 632, label: '대장장이 가온' },
      { id: 'chief', who: 'light',   x: 715, y: 290, label: '등대지기 모라' },
      { id: 'scout', who: 'guard',   x: 712, y: 482, label: '경비대장 이레' },
      { id: 'bard',  who: 'singer',  x: 560, y: 690, label: '뱃노래꾼 나루' },
      { id: 'gate',  who: 'mapper',  x: 415, y: 424, label: '지도 제작자 테오 — 모험 지도' },
      { id: 'boat',  who: 'boat',    x: 584, y: 312, label: '뱃사공 도하 — 해온으로' },
      { id: 'kid',   who: 'moonkid', x: 390, y: 540, label: '은빛 머리 아이', when: () => !moonUp() },
      { id: 'moon',  x: 543, y: 604, label: '분수에 비친 달', when: () => moonUp() },
    ],
    lamps: [], day: () => false, song: () => moonUp() ? 'moonlit' : 'harbor',
    sub: () => moonUp() ? '백 일 만의 달' : '달이 뜨지 않는 항구',
    goal: () => !save.flags.dalonMet ? '등대지기 모라와 이야기하기' : save.cleared[nextRegion()] ? '' : `${REGIONS[nextRegion()].name}의 등불 켜기`,
  },
};
for (const T of Object.values(TOWNS)) {
  for (const k of ['plaza', 'front', 'pier']) T[k] = { x: T[k][0] * SPREAD, y: T[k][1] * SPREAD };
  for (const s of T.spots) { s.x *= SPREAD; s.y *= SPREAD; }
  T.lamps = wide(T.lamps);
}
const moonUp = () => !!save.cleared[REGIONS.length - 1]; // 달의 등대를 되찾아 달이 돌아왔나
const here = () => TOWNS[save?.town] || TOWNS.haeon;
const spotsHere = () => here().spots.filter(s => !s.when || s.when());
const townDone = () => { const { first, count } = here(); return REGIONS.filter((_, i) => i >= first && i < first + count && save.cleared[i]).length; };
// 이 마을에서 다음에 갈 지역. 모두 되찾았으면 마지막 지역
function nextRegion() {
  const { first, count } = here();
  for (let i = first; i < first + count; i++) if (!save.cleared[i]) return i;
  return first + count - 1;
}
// 되찾은 등불의 수. 달온에 가기 전에는 여섯 가운데 몇인지만 보인다
const lampCount = s => { const all = s.flags?.dalon ? REGIONS.length : HOME; return `${s.cleared.slice(0, all).filter(Boolean).length} / ${all}`; };

// ── 배 ──
function useBoat() {
  const to = here() === TOWNS.haeon ? 'dalon' : 'haeon';
  if (!farReady) { farArt().catch(() => {}); return talk([['boat', '짐을 싣는 중일세. 조금 있다가 다시 말을 걸게.']]); }
  if (to === 'haeon') return talk([['boat', '해온으로 가세. 그쪽은 아침이겠군.']], () => sail(to));
  if (save.flags.dalon) return talk([['boat', '달온으로 가세. 물이 아직 잔잔하네.']], () => sail(to));
  if (save.flags.boat) return talk([['boat', '탔나? 그럼 가세. 등을 꼭 쥐고 있게.']], () => sail(to));
  talk([['boat', '해온에 해가 떴다는 소문이 바다 건너까지 왔네. 그래서 노를 저어 왔지.'],
    ['boat', '달온이라는 항구가 있네. 등대는 켜져 있는데 달이 뜨지 않아. 배들이 물때를 잃고 돌아오지 못하지.'],
    ['boat', '그쪽 적은 용의 둥지보다 사납네. 채비가 되면 다시 말을 걸게. 언제든 도로 데려다줌세.']], () => { save.flags.boat = true; persist(); });
}
function sail(to) {
  const first = to === 'dalon' && !save.flags.dalon;
  save.town = to;
  if (first) save.flags.dalon = true; // 영상 도중에 꺼도 도착한 것으로 친다
  persist(); V = null; sfx('portal');
  const land = () => { enterTown(here().pier); if (first) toast(`최고 레벨이 ${FAR_LEVEL}으로 올랐습니다`, 4.5); };
  if (first) playFilm(VOYAGE, land); else land();
}

// ── 달온 사람들 ──
const DALON_INTRO = [
  ['light', '해온의 등불지기들이군. 해가 뜨던 날, 그 빛이 여기서도 보였네.'],
  ['light', '이 등대는 하루도 꺼진 적이 없네. 그런데 백 일 전부터 달이 뜨지 않아. 바다가 물때를 잊었지.'],
  ['light', '마지막으로 돌아온 배는 해안에 누워 있네. 거기 등불부터 켜 주게. 길은 지도 제작자 테오가 그려 줄 걸세.'],
];
function markDalon(id) {
  if (id === 'chief') return save.flags.dalonMet ? '' : '!';
  if (id === 'gate') return save.flags.dalonMet && !save.cleared[nextRegion()] ? '!' : '';
  if (id === 'moon') return save.flags.moon ? '' : '!';
  if (id === 'kid') return kidHeard() < townDone() ? '!' : '';
  return '';
}
// 되찾은 지역이 늘 때마다 바뀌는 말
const LIGHT_NOW = ['해안의 불이 바다에서도 보이네. 하늘은 아직 비어 있지만.', '바다 밑이 환하네. 벽화의 그 입이 자꾸 마음에 걸리는군.', '가짜 달이라. 바다는 속지 않지만, 만든 마음은 알겠네.', '고래라. 숨을 쉬러 올라온다면, 기다릴 곳은 하늘이겠군.', '꽃이 먼저 알아봤군. 나는 등대지기라 빛을 보면 아네. 그 아이가 말해 줄 때까지 모르는 척했을 뿐이지.', '이제 등대는 밤에만 켜네. 예전처럼. 나이 드니 낮잠도 좋구먼.'];
const SONG_NOW = ['선장의 노래를 하나 지었네. 끝 소절은 달이 뜨면 부름세.', '집을 지고 다니는 놈의 노래는 어떤가? 후렴에서 문을 세 번 두드리지.', '이번 노래는 박자가 꼭 맞네. 시계공이 옆에서 세어 줬거든.', '스핑크스에게 노래를 물었더니 정숙하라더군. 그래서 이번 곡은 가사가 없네.', '이번 곡은 바람이 먼저 불렀네. 나는 받아 적기만 했지.', '약속한 끝 소절일세. 「돛을 올려라, 길이 희다. 늦은 밤도 밤이더라.」 …어떤가. 백 일을 아껴 뒀네.'];
const SONG_TIP = ['줄지어 오는 물결은 막 지나간 자리로 구르게. 포탄은 한 줄이 꼭 비어 있지.', '다문 조개는 기술로 두드려야 열리네. 집게는 양옆을 찍고 꼭 가운데를 노리지.', '병정은 태엽이 풀릴 때 치게. 골렘의 바늘은 도는 쪽으로 같이 달리면 되네.', '책은 읽을 때 덮게. 전갈은 솟은 뒤에 꼬리가 박히고, 고리는 무너진 자리로 나가면 되네.', '강풍은 거슬러 걷게. 수호병은 창이 박혔을 때 치고, 정령 둘 사이에는 서지 말게.', '망령에게는 등을 보이지 말고, 등대지기는 기술로 등불부터 끄게. 물이 차면 달빛 속으로 뛰고.'];
const KID_NOW = [
  ['선장님은 이제 안 물어봐. 달이 어디 있냐고.', '달은 없어진 게 아니야. 아직 뛰고 있어. 바다 밑에서.'],
  ['물속에서 등불이 숨 쉬는 거, 봤지?', '나도 그렇게 숨 쉬어. …너희한테만 말하는 거야.'],
  ['시계공 아저씨가 울었어. 그래서 손을 잡아 줬어.', '내 손이 차가운 건, 원래 그래. 밤에는 더 그래.'],
  ['그 종이, 내가 뜯었어. 다음 장에는 내 이름이 있거든.', '아직 읽지 마. 읽으면 가야 할 것 같아.'],
  ['꽃들이 나를 알아봤어. 숨기가 어렵더라.', '달의 등대에 가면, 손 놓지 말아 줘. 조금만 더 있고 싶어.'],
];
const MOON_NOW = [
  ['고래가 오늘은 깊이 잤어. 내가 밤새 비춰 줬거든.'], ['해온의 아침도 봤어. 미루라는 아이가 나한테 손을 흔들었어.'],
  ['흐린 날에도 여기 있어. 안 보이는 것뿐이야.'], ['위에서는 등불이 별처럼 보여. 너희 것은 금방 찾아. 늘 움직이니까.'],
];
const kidHeard = () => Number(save.flags.kid || 0); // 아이의 말을 몇 번째까지 들었나. 예전 저장의 true 는 1
function useDalon(id) {
  const met = save.flags.dalonMet, n = nextRegion(), won = save.cleared[n];
  if (id === 'chief') {
    if (!met) return talk(DALON_INTRO, () => { save.flags.dalonMet = true; persist(); });
    return talk(won ? [['light', LIGHT_NOW[townDone() - 1]]] : CHAPTERS[n].intro);
  }
  if (id === 'gate') return met ? openPanel('map') : talk([['mapper', '잠깐, 잉크가 안 말랐어요. 등대지기님부터 뵙고 오세요. 등대 아래에 계세요.']]);
  if (id === 'smith') return talk([['hammer', '소금기 먹은 쇠는 까다로워. 그래도 내 손을 거치면 바다에서도 녹슬지 않지.']], () => openPanel('forge'));
  if (id === 'bard') return talk([['singer', won ? SONG_NOW[townDone() - 1] : `${REGIONS[n].name}에 가나? 권장 레벨은 ${REGIONS[n].level}일세.`],
    ['singer', SONG_TIP[n - HOME]]]);
  if (id === 'moon') return talk(save.flags.moon ? MOON_NOW[Math.random() * MOON_NOW.length | 0].map(l => ['moonkid', l])
    : [['moonkid', '들려? 여기서는 다 보여. 너희 등불도.'], ['moonkid', '손은 놓았는데, 아직 따뜻해.'], ['moonkid', '보고 싶으면 분수를 봐. 나도 거기서 너희를 볼게.']], () => { save.flags.moon = true; persist(); });
  if (id === 'kid') {
    const done = townDone();
    return talk(!done ? [['moonkid', '…'], ['moonkid', '(아이는 바다만 보고 있다.)']] : KID_NOW[done - 1].map(l => ['moonkid', l]), () => { if (kidHeard() < done) { save.flags.kid = done; persist(); } });
  }
}
