'use strict';
// 이야기, 대화창, 퀘스트. 대사와 의뢰를 늘릴 때는 이 파일의 표만 고치면 된다.

// 이름: [화면에 보일 이름, 그림 행, 그림 시트]. npc1 은 해온 사람들로 build_sheet.js 가 만든다
const PEOPLE = {
  chief:  ['촌장 에다', 0, 'npc1'],     scout: ['정찰병 리나', 1, 'npc1'],  smith: ['대장장이 브론', 10, 'npc1'],
  bard:   ['음유시인 오르', 11, 'npc1'], child: ['길 잃은 아이 미루', 2, 'npc1'], miner: ['갇혔던 광부 덕수', 12, 'npc1'],
  keeper: ['묘지기의 딸 세라', 3, 'npc1'], herbal: ['약초꾼 하람', 13, 'npc1'], knight: ['도망친 기사 로웬', 4, 'npc1'],
  boat:   ['뱃사공 도하', 14, 'npc1'], // 여기부터 npc2 는 달온 사람들
  light:  ['등대지기 모라', 0, 'npc2'], mapper: ['지도 제작자 테오', 1, 'npc2'], singer: ['뱃노래꾼 나루', 2, 'npc2'],
  sailor: ['난파한 선원 보리', 5, 'npc2'], hammer: ['대장장이 가온', 10, 'npc2'], guard: ['경비대장 이레', 11, 'npc2'],
  inn:    ['여관 주인 솔', 13, 'npc2'], moonkid: ['은빛 머리 아이', 19, 'npc2'],
};

const INTRO = [
  ['chief', '밤이 걷히지 않은 지 백 일째라네. 드래곤이 등불의 빛을 삼켜 버렸지.'],
  ['chief', '남은 불씨는 이 마을 해온뿐. 길가의 옛 등불을 다시 켜면 땅을 되찾을 수 있어.'],
  ['chief', '마을을 둘러보고 채비가 되면, 동쪽 길 표지판에서 떠나게.'],
];

// 지역마다: 처음 들어갈 때, 처음 정복했을 때, 안에서 만나는 사람
const CHAPTERS = [
  { intro: [['chief', '첫 등불은 들판에 있네. 요즘 고블린 두목이 거기 진을 쳤다더군.'], ['chief', '미루라는 아이가 들판에 나갔다가 돌아오지 않았네. 눈에 띄면 데려와 주게.']],
    meet: ['child', [['child', '흑… 불빛이 보여서 와 봤어요. 고마워요!'], ['child', '두목이 그랬어요. "광산 밑에서 주인님이 등불 조각을 모은다"고.']]],
    clear: [['chief', '들판에 다시 아침 빛이 드는구먼. 아이도 무사하고.'], ['chief', '광산이라… 예전에 등불 기름을 캐던 곳일세.']] },
  { intro: [['chief', '광산의 기름이 없으면 등불은 오래가지 못해. 광부들이 아직 안에 있을 걸세.']],
    meet: ['miner', [['miner', '사람이다! 사흘을 숨어 있었소.'], ['miner', '오크들이 기름을 묘지로 나르더이다. 거기서 누가 죽은 것을 깨운다고.']]],
    clear: [['chief', '기름을 되찾았군. 그런데 묘지라니, 불길한 이야기야.']] },
  { intro: [['bard', '잊힌 묘지엔 옛 등불지기들이 잠들어 있지. 누군가 그들을 억지로 깨운다면…']],
    meet: ['keeper', [['keeper', '아버지는 마지막 등불지기였어요. 리치가 아버지의 등불을 빼앗았어요.'], ['keeper', '리치가 말했어요. 늪의 짐승이 문을 지키니 아무도 드래곤에게 못 간다고.']]],
    clear: [['bard', '지기들이 다시 잠들었네. 그들의 노래 한 구절이 떠오르는군. "불은 혼자 타지 않는다."']] },
  { intro: [['chief', '안개 늪을 지나야 성채가 나오네. 바실리스크의 눈을 조심하게.']],
    meet: ['herbal', [['herbal', '안개 속에선 등불도 침침해지지요. 이 약초 냄새를 따라가시오.'], ['herbal', '성채의 기사들은 원래 등불을 지키던 이들이었소. 어쩌다 저리 되었는지.']]],
    clear: [['chief', '늪길이 열렸네. 이제 검은 성채만 남았어.']] },
  { intro: [['bard', '성채의 기사단장은 한때 해온의 영웅이었다네. 드래곤과 거래하기 전까지는.']],
    meet: ['knight', [['knight', '단장은 마을을 살려 주겠다는 말에 속았소. 나는 차마 따르지 못했고.'], ['knight', '드래곤은 고리처럼 불을 뿜을 때 제 발밑만은 태우지 못하오. 기억하시오.']]],
    clear: [['chief', '단장도 이제 쉬겠지. 마지막이네. 용의 둥지로 가게.']] },
  { intro: [['chief', '온 마을이 불씨를 모았네. 반드시 돌아오게.']], meet: null,
    clear: [['chief', '보게나, 해가 뜨네. 백 일 만의 아침일세!'], ['bard', '오늘 일은 내가 노래로 남기지. "혼자 타지 않은 불"이라고.'], ['scout', '그래도 남은 괴물이 많아. 내 현상 수배는 이제부터야.']] },
  { intro: [['light', '난파선은 모래톱 너머에 있네. 밤마다 갑판에 초록 등이 켜진다더군. 기름을 넣는 사람은 없는데.']],
    meet: ['sailor', [['sailor', '살았다… 사흘을 돛대 위에 매달려 있었어요.'], ['sailor', '선장님은 죽은 줄 모르세요. 달이 없어서 아직도 항구를 찾고 계세요.'], ['sailor', '포격이 시작되면 세 줄 가운데 한 줄은 꼭 비어요. 그 대포는 제가 바다에 빠뜨렸거든요.']]],
    clear: [['light', '해안에 불이 들어왔네. 선장도 이제 항구를 찾았겠지.'], ['moonkid', '그 배, 나도 타고 있었어.'], ['light', '…저 아이가 입을 연 건 처음일세.']] },
];

// 정찰병의 의뢰. kind: hunt(처치) gather(지역 안에서 줍기)
const SIDE_QUESTS = [
  { region: 0, kind: 'hunt',   foe: 0,  count: 8, title: '끈적한 길',     desc: '들판의 슬라임을 8마리 치워 줘.' },
  { region: 1, kind: 'gather', item: '등불 광석', count: 4, title: '광석 모으기', desc: '광산에 흩어진 등불 광석 4개를 주워 와.' },
  { region: 2, kind: 'hunt',   foe: 6,  count: 8, title: '뼈 치우기',     desc: '묘지의 해골병사를 8마리 잠재워 줘.' },
  { region: 3, kind: 'gather', item: '안개풀', count: 5, title: '해독 약초', desc: '늪에서 안개풀 5포기를 구해 와.' },
  { region: 4, kind: 'hunt',   foe: 11, count: 6, title: '성벽의 눈',     desc: '성채의 가고일 6마리를 부숴 줘.' },
  { region: 5, kind: 'gather', item: '용의 비늘', count: 3, title: '비늘 수집', desc: '둥지에 떨어진 비늘 3개를 가져와.' },
  { region: 6, kind: 'hunt',   foe: 20, count: 10, title: '집게 치우기',  desc: '해안의 방패 게 10마리를 치워 주시오. 그물이 남아나질 않소.' },
  { region: 6, kind: 'gather', item: '젖은 항해일지', count: 4, title: '젖은 글씨', desc: '난파선에 흩어진 항해일지 4장을 찾아 주시오. 배에 탄 사람이 몇인지 알아야겠소.' },
];

// ── 퀘스트 진행 ──
const questOf = id => save.quests[id];
const questReady = q => q && !q.done && q.n >= q.count;
const askerOf = q => q.region >= HOME ? 'guard' : 'scout'; // 의뢰를 맡긴 사람
const askerName = q => PEOPLE[askerOf(q)][0].split(' ').pop();
// 지금 있는 마을에서 받을 수 있는 의뢰. 모두 끝내고 드래곤을 잡았으면 현상 수배가 계속 나온다
function offeredQuest() {
  const i = SIDE_QUESTS.findIndex((q, n) => askerOf(q) === here().scout && unlocked(q.region) && !save.quests[n]);
  if (i >= 0) return { id: i, ...SIDE_QUESTS[i] };
  if (here() !== TOWNS.haeon || !save.cleared[HOME - 1] || save.quests.bounty) return null;
  const region = (save.bounties * 5 + 2) % HOME, list = REGIONS[region].foes;
  const foe = list[save.bounties % list.length], count = 10 + Math.min(10, save.bounties * 2);
  return { id: 'bounty', region, kind: 'hunt', foe, count, title: `현상 수배 ${save.bounties + 1}`, desc: `${REGIONS[region].name}의 ${MONSTERS[foe].name} ${count}마리에 현상금이 붙었어.` };
}
const activeQuests = () => Object.entries(save.quests).filter(([, q]) => !q.done).map(([id, q]) => ({ key: id, ...q }));
const questLine = q => `${q.title} — ${q.kind === 'hunt' ? MONSTERS[q.foe].name : q.item} ${Math.min(q.n, q.count)}/${q.count}`;
const questReward = q => ({ gold: starGold(80 + q.region * 70), xp: 60 * Math.pow(q.region + 1, 2) });

// 처치하거나 주웠을 때. 의뢰가 완성되면 true
function questProgress(kind, what) {
  let completed = null;
  for (const q of activeQuests()) {
    const hit = kind === 'hunt' ? q.kind === 'hunt' && q.foe === what : q.kind === 'gather' && q.item === what;
    if (!hit || q.n >= q.count) continue;
    const rec = save.quests[q.key];
    if (++rec.n >= rec.count) completed = rec;
  }
  return completed;
}

// ── 대화창 ──
const talkEl = document.getElementById('talk');
let talking = null;
function talk(lines, done) {
  talking = { lines, i: 0, done };
  keys.clear(); pressed.clear();
  showLine();
}
function showLine() {
  const [who, line] = talking.lines[talking.i];
  const [name, row, sheet] = voiceOf(who);
  talkEl.hidden = false;
  talking.shown = 0;
  talkEl.innerHTML = `<canvas width="${FW * 2}" height="${FH * 2}"></canvas><div><b>${name}</b><p><span class="said"></span><span class="rest">${line}</span></p></div><span>${touchOn ? "" : "Space "}▶</span>`;
  portraitOn(talkEl.querySelector('canvas'), sheet || 'heroes', row);
}
// 한 글자씩 말한다. 아직 나오지 않은 글자도 자리를 차지해 줄이 흔들리지 않는다
function spell(n) {
  const line = talking.lines[talking.i][1], [said, rest] = talkEl.querySelectorAll('p span');
  talking.shown = Math.min(line.length, n);
  said.textContent = line.slice(0, Math.floor(talking.shown)); rest.textContent = line.slice(Math.floor(talking.shown));
}
function talkTick(dt) {
  const line = talking.lines[talking.i][1];
  if (talking.shown >= line.length) return;
  const before = Math.floor(talking.shown);
  spell(talking.shown + dt * 42);
  if (Math.floor(talking.shown / 3) !== Math.floor(before / 3)) sfx('talk');
}
function nextLine() {
  if (!talking) return;
  if (talking.shown < talking.lines[talking.i][1].length) return spell(1e9); // 먼저 말을 끝까지 보여 준다
  if (++talking.i < talking.lines.length) return showLine();
  const done = talking.done;
  talking = null;
  talkEl.hidden = true;
  keys.clear(); pressed.clear();
  done?.();
}
talkEl.addEventListener('click', e => { if (asking) tapAnswer(+(e.target.closest('[data-o]')?.dataset.o ?? -1)); else nextLine(); });
