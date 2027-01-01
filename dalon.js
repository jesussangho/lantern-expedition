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
      { id: 'kid',   who: 'moonkid', x: 390, y: 540, label: '은빛 머리 아이' },
    ],
    lamps: [], day: () => false, song: () => 'harbor',
    sub: () => '달이 뜨지 않는 항구',
    goal: () => !save.flags.dalonMet ? '등대지기 모라와 이야기하기' : save.cleared[nextRegion()] ? '' : `${REGIONS[nextRegion()].name}의 등불 켜기`,
  },
};
for (const T of Object.values(TOWNS)) {
  for (const k of ['plaza', 'front', 'pier']) T[k] = { x: T[k][0] * SPREAD, y: T[k][1] * SPREAD };
  for (const s of T.spots) { s.x *= SPREAD; s.y *= SPREAD; }
  T.lamps = wide(T.lamps);
}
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
  if (id === 'kid') return save.cleared[HOME] && !save.flags.kid ? '!' : '';
  return '';
}
function useDalon(id) {
  const met = save.flags.dalonMet, n = nextRegion(), won = save.cleared[n];
  if (id === 'chief') {
    if (!met) return talk(DALON_INTRO, () => { save.flags.dalonMet = true; persist(); });
    return talk(won ? [['light', '해안의 불이 바다에서도 보이네. 하늘은 아직 비어 있지만.']] : CHAPTERS[n].intro);
  }
  if (id === 'gate') return met ? openPanel('map') : talk([['mapper', '잠깐, 잉크가 안 말랐어요. 등대지기님부터 뵙고 오세요. 등대 아래에 계세요.']]);
  if (id === 'smith') return talk([['hammer', '소금기 먹은 쇠는 까다로워. 그래도 내 손을 거치면 바다에서도 녹슬지 않지.']], () => openPanel('forge'));
  if (id === 'bard') return talk([['singer', won ? '선장의 노래를 하나 지었네. 끝 소절은 달이 뜨면 부름세.' : `${REGIONS[n].name}에 가나? 권장 레벨은 ${REGIONS[n].level}일세.`],
    ['singer', '줄지어 오는 물결은 막 지나간 자리로 구르게. 포탄은 한 줄이 꼭 비어 있지.']]);
  if (id === 'kid') return talk(!save.cleared[HOME] ? [['moonkid', '…'], ['moonkid', '(아이는 바다만 보고 있다.)']]
    : [['moonkid', '선장님은 이제 안 물어봐. 달이 어디 있냐고.'], ['moonkid', '달은 없어진 게 아니야. 아직 뛰고 있어. 바다 밑에서.']], () => { if (save.cleared[HOME] && !save.flags.kid) { save.flags.kid = true; persist(); } });
}
