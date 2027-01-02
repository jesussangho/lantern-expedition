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
  inn:    ['여관 주인 솔', 13, 'npc2'], moonkid: ['은빛 머리 아이', 19, 'npc2'], priest: ['물때 사제 하늬', 4, 'npc2'],
  clock:  ['시계공 오목', 6, 'npc2'], novice: ['견습공 도담', 16, 'npc2'], reader: ['사막 사서 마루', 7, 'npc2'],
  sprout: ['하늘 정원사 새봄', 17, 'npc2'], fisher: ['얼음 낚시꾼 두루', 8, 'npc2'],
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
  { intro: [['light', '산호 숲은 바다 밑일세. 달이 있을 때는 썰물에 길이 났지.'], ['moonkid', '등불을 꼭 쥐고 있어. 불이 숨을 쉬면 너희도 쉴 수 있어.'], ['light', '…그렇다는군. 놓지 말게.']],
    meet: ['priest', [['priest', '불빛이네요! 혹시 신전을 못 보셨나요? 이만한데, 기둥이 여섯이고.'], ['priest', '달에게 물때를 묻던 곳이에요. 달이 없어지던 날 밤에 일어나서 걸어가 버렸어요.'], ['priest', '껍데기 속으로 숨거든 세게 두드리세요. 예의 바르게 세 번이요. 그럼 나와요.']]],
    clear: [['priest', '신전을 찾았어요. 조금 부서졌지만, 벽화는 남아 있네요.'], ['priest', '달이 바다로 내려오는 그림이에요. 그 밑에 아주 큰 입이 그려져 있고요.'], ['moonkid', '…응. 그렇게 생겼어.']] },
  { intro: [['mapper', '태엽 공방이에요. 달이 없어진 뒤로 밤마다 굴뚝에 불이 켜져요.'], ['light', '시계공 오목이 달을 새로 만든다더군. 말리러 간 사람은 많은데, 돌아온 사람이 없네.']],
    meet: ['novice', [['novice', '쉿, 병정들이 태엽을 감는 중이에요. 스승님이 달을 만들고 계세요.'], ['novice', '둥글고 빛나는 데까지는 됐거든요. 그런데 걸어 다녀요. 문을 잠그고 우리를 안 내보내요.'], ['novice', '화로는 등에 있어요. 팔을 휘두르는 동안 뒤로 돌아가세요. 몸이 무거워서 얼른 못 돌아봐요.']]],
    clear: [['clock', '미안하오. 물때만 돌아오면 배들이 돌아올 줄 알았소. 아들이 그 배에 탔거든.'], ['clock', '아무리 구워도 뜨겁기만 하더이다. 바다는 쳐다보지도 않았소.'], ['moonkid', '달은 안 뜨거워. …손 줘 봐.'], ['clock', '…차갑구나. 꼭 그 밤 같구나.']] },
  { intro: [['mapper', '모래에 묻힌 도서관이에요. 제 지도도 거기 책을 보고 베꼈죠. 반납은… 아직이요.'], ['light', '달을 삼킨 것이 무엇인지 적힌 책이 있네. 다만 문지기가 물음을 좋아해서, 대답을 들어야 비켜 준다네.']],
    meet: ['reader', [['reader', '쉿, 정숙… 아, 사람이군요. 다들 달아나고 책들만 떠들어서 그만.'], ['reader', '책이 소리 내어 읽기 시작하면 기술로 덮으세요. 저도 그렇게 삼십 년을 일했습니다.'], ['reader', '문지기가 물음을 내면 맞으면 동그라미, 틀리면 가위표에 서세요. 미리 서 계시면 놀라서 말문이 막힙니다.']]],
    clear: [['reader', '찾았습니다. 「달을 삼킨 고래」. 물고기가 아니라서 숨을 쉬러 올라온다고 되어 있네요. 구름 위까지요.'], ['reader', '그리고 이 줄. 「달은 삼켜지기 전에 빛 한 조각을 물가에 내려놓았다」. 다음 장은 누가 뜯어 갔어요.'], ['moonkid', '…물가 아니야. 배 위였어.'], ['light', '얘야. 손에 쥔 그 종이는 무엇이냐.']] },
  { intro: [['mapper', '하늘 정원은 배로 못 가요. 언덕 끝에 서 있으면 바람이 데리러 와요. 무거운 건 두고 가세요. 아, 등불은 빼고요.'], ['light', '고래가 숨을 쉬러 올라오는 곳이 그 위일세. 날개 달린 파수꾼이 요즘 아무도 들이지 않는다더군.']],
    meet: ['sprout', [['sprout', '앗, 꽃 밟지 마세요! …어? 방금 그 봉오리, 여러분이 지나가니까 벌어졌어요. 달이 떠야 피는 꽃인데.'], ['sprout', '그리핀은 원래 얌전했어요. 고래가 지나간 뒤로 폭풍을 꼭 품고 놓질 않아요. 둥지를 지키려는 거예요.'], ['sprout', '번개가 쫓아오거든 그리핀 곁으로 데려갔다가 얼른 빠지세요. 제 번개에 맞으면 한참 멍해져요.']]],
    clear: [['sprout', '보세요, 달맞이꽃이 다 피었어요! 하늘에 달이 없는데요. 꽃들이 전부… 저 아이를 보고 있어요.'], ['moonkid', '…미안. 너무 가까이 갔나 봐.'], ['mapper', '저 아래요! 달의 등대 앞바다가 부풀었다가 꺼져요. 숨을 쉬는 것처럼요.'], ['moonkid', '응. 내가 저기 있어. 나머지가.']] },
  { intro: [['light', '마지막 등불은 달의 등대 꼭대기에 있네. 내가 젊어서 지키던 곳이지. 지금은 바다째 얼어붙었네.'], ['moonkid', '…그 종이, 돌려줄게. 이제 읽어도 돼.'],
      ['moonkid', '「고래는 달을 먹은 것이 아니다. 용이 빛을 삼키던 밤, 뱃속에 숨긴 것이다.」'], ['moonkid', '「남은 빛 한 조각은 땅으로 내려가 아이가 되었다. 이름은 달.」'], ['moonkid', '나, 데려가 줘. 등불 뒤에 꼭 붙어 있을게.']],
    meet: ['fisher', [['fisher', '문 닫으시오, 춥소. 여긴 원래 바다였다오. 달이 없어지고 나서 물이 움직이는 법을 잊고 얼었지.'], ['fisher', '고래를 봤소. 사납지는 않았소. 겁먹은 눈이었지. 그런데 뱃속이 환하더란 말이오.'], ['fisher', '큰 물이 들이치거든 달빛이 고인 자리로 뛰시오. 거기만 물이 안 차오. 솟구쳤다 누웠을 때가 때릴 때고.']]],
    clear: [['light', '달이 떴네. …이 말을 백 일 동안 연습했는데, 막상 하려니 짧구먼. 고맙네.'], ['mapper', '바다가 움직여요! 지도를 전부 다시 그려야 해요. 이렇게 기쁜 헛수고는 처음이에요.'], ['guard', '그 아이 자리는 비워 두겠소. 분수 옆은 순찰 구역에서 뺐소.'], ['light', '분수를 들여다보게. 누가 자네들을 찾는 것 같으니.']] },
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
  { region: 7, kind: 'hunt',   foe: 23, count: 10, title: '작살 거두기',  desc: '어인 전사들이 그물을 끊고 다니오. 10마리만 물리쳐 주시오.' },
  { region: 7, kind: 'gather', item: '빈 소라', count: 4, title: '바다 소리', desc: '산호 숲에서 빈 소라 4개를 주워 주시오. 밤마다 파도 소리를 찾는 아이가 있소.' },
  { region: 8, kind: 'hunt',   foe: 24, count: 10, title: '행진 멈추기',  desc: '태엽 병정들이 밤새 행진해서 항구가 잠을 못 자오. 10기만 멈춰 주시오.' },
  { region: 8, kind: 'gather', item: '은빛 톱니', count: 4, title: '시계탑의 톱니', desc: '항구의 시계가 멎었소. 공방에서 은빛 톱니 4개를 가져다주시오.' },
  { region: 9, kind: 'hunt',   foe: 30, count: 10, title: '모래 밑의 꼬리', desc: '전갈이 짐수레 밑에서 솟는다 하오. 10마리만 치워 주시오.' },
  { region: 9, kind: 'gather', item: '흩어진 책장', count: 4, title: '빠진 쪽수', desc: '사서가 책장 4장을 찾고 있소. 밤새 쪽수를 세는 소리에 나도 잠을 못 자오.' },
  { region: 10, kind: 'hunt',   foe: 32, count: 10, title: '마르지 않는 빨래', desc: '폭풍 정령이 항구까지 내려와 비를 뿌리오. 10마리만 흩어 주시오. 제복이 사흘째 축축하오.' },
  { region: 10, kind: 'gather', item: '달맞이꽃 씨', count: 4, title: '밤에 피는 씨앗', desc: '여관 창가에 심을 달맞이꽃 씨 4개를 구해 주시오. 내가 부탁했다는 말은 말고.' },
  { region: 11, kind: 'hunt',   foe: 34, count: 10, title: '문틈의 찬바람', desc: '얼음 망령이 얼음길을 따라 항구로 오고 있소. 10마리만 돌려보내 주시오. 등은 보이지 마시오.' },
  { region: 11, kind: 'gather', item: '등대 유리 조각', count: 4, title: '깨진 등', desc: '달의 등대에서 유리 조각 4개를 모아 주시오. 등대지기님이 새로 끼우고 싶어 하시오. 말씀은 안 하시지만.' },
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
