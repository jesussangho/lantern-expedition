'use strict';
// 뜻밖의 사건: 길에서 만나 말을 듣고 하나를 고른다. 어떤 선택은 나중 방까지 따라온다.
// 새 사건은 TALES 에 더한다. at: 지역 번호(없으면 어디서나), cast: [그림, 행, 옆으로, 방향], lines/options 는 만나는 순간에 불린다.
// option: { t 보일 말, gain 글에 없는 보상(오토가 본다), h 알려진 대가, no 못 고르는 까닭, go() 결과. 대사 배열을 돌려주고, again 을 돌려주면 다시 고른다 }
const me_ = line => ['me', line];
const withClass = (...ids) => S.party.find(h => h.hp > 0 && ids.includes(h.id));
const coin = n => Math.round(n * (1 + S.tier * .6) / 10) * 10;
function gainGold(n) { save.gold += n; say(leader().x, leader().y - 130, `골드 ${n > 0 ? '+' : ''}${n}`, '#ffd56a', 20); sfx('pick'); persist(); }
const payFor = (n, o) => ({ ...o, cost: n, h: `골드 ${n}${o.h ? ` · ${o.h}` : ''}`, no: save.gold < n && '골드가 모자라다', go: () => { gainGold(-n); return o.go(); } });
function bleed(frac) { for (const h of living()) { h.hp = Math.max(1, h.hp - h.max * frac); h.hurt = .2; } S.shake = .25; sfx('hit'); }
function mend(frac) { for (const h of living()) h.hp = Math.min(h.max, h.hp + h.max * frac); effect(6, leader().x, leader().y - 40, 240, .8); sfx('holy'); }
function freeBoon() { const list = boonOffer(); if (list.length) { S.choice = { list, t: 0, free: true }; keys.clear(); } }
// 그 자리에서 싸움이 붙는다. 모두 쓰러뜨리면 win. 혼자면 둘까지만 덤빈다
function brawl(types, win, tweak) {
  const foes = types.slice(0, S.party.length + 1).map(type => { const p = randomWalk(mapNo(), leader(), 150, 360), f = makeFoe(type, p.x, p.y); tweak?.(f); effect(13, p.x, p.y - 20, 120, .4); S.foes.push(f); return f; });
  S.brawl = { foes, win };
}
function wear(mods) { // 원정이 끝날 때까지 몸에 남는다
  for (const k in mods) S.tale.mods[k] = (S.tale.mods[k] || 0) + mods[k];
  for (const h of S.party) { h.mods = { ...h.mods }; for (const k in mods) h.mods[k] = (h.mods[k] || 0) + mods[k]; }
}
const follow_ = (row, name) => { S.tale.pet = { row, name, x: leader().x - 40, y: leader().y + 10, cool: 1, walk: 0 }; };
const named = (name, k = 1.4) => f => { makeElite(f); f.def = { ...f.def, name }; f.hp = f.max *= k; };

const TALES = [
  // ── 난파선 해안 ──
  { id: 'net', at: 6, label: '그물을 깁는 할머니', cast: [['npc2', 18, 0, 0]],
    lines: () => [['granny', '그물코가 하나 비었어.'], ['granny', '거기로 다 빠져나갔지. 고기도, 아들도.']],
    options: () => [
      { t: '옆에 앉아 함께 깁는다', h: '모두 체력 +60%', go: () => { mend(.6); return [me_('말없이 한참을 기웠다. 손이 따뜻해졌다.'), ['granny', '오늘은 물이 덜 차구먼.']]; } },
      { t: '아들을 찾아 주겠다고 한다', h: '이기면 장비', go: () => { brawl([21, 21, 21], () => { giveItem(1); say(leader().x, leader().y - 130, '그물에 이름표가 걸렸다', '#9cf58c', 18); }); return [['granny', '찾을 것 없어. 저기 오는구먼.'], me_('젖은 발소리가 셋이다.')]; } },
      { t: '그물을 산다', h: '이번 원정 동안 받는 피해 -8%', ...payFor(coin(60), { h: '이번 원정 동안 받는 피해 -8%', go: () => { wear({ guard: .08 }); return [['granny', '구멍은 그대로 두게. 나갈 길도 있어야지.']]; } }) }] },
  { id: 'pearl', at: 6, label: '숨을 참는 사람', cast: [['npc2', 15, 0, 0]],
    lines: () => [['diver', '쉿. 지금 막 가라앉는 중이야.'], me_('모래밭 위에 서 있다. 물은 발목까지다.'), ['diver', '밑에 뭐가 있는지 말해 줄까, 가져다줄까?']],
    options: () => [
      { t: '“말해 줘.”', h: '이번 원정 동안 치명타 확률 +8%', go: () => { wear({ crit: .08 }); return [['diver', '달이 있어. 아주 밑에. 누가 물고 있더라.']]; } },
      { t: '“가져다줘.”', h: `골드 ${coin(70)} · 모두 체력 -12%`, gain: 'gold', go: () => { bleed(.12); gainGold(coin(70)); return [me_('갑자기 숨이 막힌다. 손을 펴 보니 진주가 있다.'), ['diver', '숨은 네 걸 썼어.']]; } },
      { t: '숨을 쉬라고 한다', go: () => [['diver', '…아. 그래도 되는구나.']] }] },
  // ── 산호 숲 ──
  { id: 'rain', at: 7, label: '우산을 쓴 아이', cast: [['npc2', 12, 0, 0]],
    lines: () => [['rain', '비가 안 그쳐요.'], me_('바다 밑이다. 그런데 비옷은 말라 있다.'), ['rain', '이쪽 우산은 남는데. 쓸래요?']],
    options: () => [
      { t: '같이 쓴다', h: '이번 원정 동안 받는 피해 -8%', go: () => { wear({ guard: .08 }); return [me_('우산 아래만 빗소리가 난다.'), ['rain', '돌려주지 않아도 돼요. 늘 그러니까요.']]; } },
      { t: '이미 다 젖었다고 말해 준다', h: '이번 원정 동안 치명타 확률 +8%', go: () => { wear({ crit: .08 }); return [['rain', '…정말이네.'], me_('아이가 우산을 접었다. 우산대가 꽤 날카롭다. 가지라고 한다.')]; } },
      { t: '집이 어디냐고 묻는다', h: '모두 체력 +50%', go: () => { mend(.5); return [['rain', '위요. 아주 위.'], me_('가리킨 곳에 아무것도 없다. 손이 따뜻하다.')]; } }] },
  { id: 'market', at: 7, label: '바다 밑 생선 가게', cast: [['npc2', 3, 0, 0]],
    lines: () => [['fish', '어서 오게! 오늘 막 들어온 물건이야.'], me_('좌판이 비어 있다. 그 앞에 물고기들이 줄을 서 있다.'), ['fish', '아, 자네가 물건이었나?']],
    options: () => [
      { t: '값을 치르고 나온다', ...payFor(coin(60), { h: '고급 장비', go: () => { giveItem(1); return [['fish', '제값을 쳐 주는군. 거스름은 이걸로 하지.']]; } }) },
      { t: '좌판 뒤로 가서 같이 판다', h: `골드 ${coin(70)} · 모두 체력 -12%`, gain: 'gold', go: () => { bleed(.12); gainGold(coin(70)); return [me_('무엇을 팔았는지는 생각하지 않기로 했다. 조금 가벼워졌다.')]; } },
      { t: '줄 선 손님들을 쫓는다', h: '이기면 장비', gain: 'item', go: () => { brawl([23, 23, 22], () => giveItem(1)); return [['fish', '아이고, 단골인데!']]; } }] },
  // ── 태엽 공방 ──
  { id: 'hour', at: 8, label: '시간을 사는 상인', cast: [['npc2', 9, 0, 0]],
    lines: () => [['trader', '남는 시간 있습니까? 후하게 쳐 드립니다.'], me_('가방 안에서 째깍거리는 소리가 여럿 들린다. 박자가 다 다르다.'), ['trader', '오늘 저녁 것이 시세가 좋아요.']],
    options: () => [
      { t: '오늘 저녁을 판다', h: `골드 ${coin(70)} · 모두 체력 -12%`, gain: 'gold', go: () => { bleed(.12); gainGold(coin(70)); return [me_('배가 고프지 않다. 이미 먹은 모양이다.')]; } },
      { t: '누가 팔고 간 한 시간을 산다', ...payFor(coin(60), { h: '축복 하나', go: () => { freeBoon(); return [['trader', '어느 아이가 시험 전날에 판 겁니다. 아주 깁니다.']]; } }) },
      { t: '지금 몇 시냐고 묻는다', h: '모두 체력 +40%', go: () => { mend(.4); return [['trader', '…글쎄요. 그러고 보니 저도 좀 쉬어야겠군요.'], me_('나란히 앉아 잠깐 쉬었다.')]; } }] },
  { id: 'toy', at: 8, label: '멈춘 병정', cast: [['monsters2', 4, 0, 0]],
    lines: () => [me_('태엽 병정이 경례하다 말고 멈춰 있다. 손이 이마까지 한 뼘 남았다.'), ['toy', '…감……아……']],
    options: () => [
      { t: '태엽을 감아 준다', h: '이번 원정 동안 이동 속도 +8%', go: () => { wear({ speed: .08 }); return [['toy', '충성!'], me_('경례를 마치더니 행진곡을 가르쳐 준다. 발이 저절로 맞는다.')]; } },
      { t: '열쇠를 뽑아 챙긴다', h: `골드 ${coin(60)}`, gain: 'gold', go: () => { gainGold(coin(60)); return [me_('열쇠 구멍에서 작은 한숨이 나왔다.')]; } },
      { t: '마주 보고 경례한다', h: '이번 원정 동안 받는 피해 -6%', go: () => { wear({ guard: .06 }); return [me_('한 뼘이 남은 채로, 병정의 눈이 조금 밝아졌다.')]; } }] },
  // ── 모래에 묻힌 도서관 ──
  { id: 'overdue', at: 9, label: '목이 쉰 책', cast: [['monsters2', 11, 0, 0]],
    lines: () => [['book', '…대출하신 분. 반납일이 삼백 년 지났습니다.'], me_('처음 보는 책이다. 그런데 대출 카드에 내 글씨로 내 이름이 있다.')],
    options: () => [
      { t: '연체료를 낸다', ...payFor(coin(60), { h: '축복 하나', go: () => { freeBoon(); return [['book', '확인했습니다. 마지막 장은 읽지 않으신 걸로 해 두지요.']]; } }) },
      { t: '펼쳐서 이어 읽는다', h: '모두 체력 +40%', go: () => { mend(.4); return [me_('지난번에 어디까지 읽었는지 손이 기억한다.'), ['book', '거기서 늘 주무셨어요.']]; } },
      { t: '아직 안 빌렸다고 우긴다', h: '이기면 장비', gain: 'item', go: () => { brawl([31, 31, 30], () => giveItem(1)); return [['book', '사서님! 사서님!'], me_('서가가 한꺼번에 입을 벌렸다.')]; } }] },
  { id: 'scholar', at: 9, label: '달 학자', cast: [['npc2', 14, 0, 0]],
    lines: () => [['scholar', '잠깐만요. 달이 어느 쪽부터 차올랐는지 기억하십니까?'], me_('벽이 온통 달 그림이다. 뒤로 갈수록 동그라미가 일그러져 있다.'), ['scholar', '자꾸 얼굴로 그려져서요.']],
    options: () => [
      { t: '오른쪽부터라고 말해 준다', h: '이번 원정 동안 치명타 확률 +8%', go: () => { wear({ crit: .08 }); return [['scholar', '맞아요, 오른쪽! 보답으로 과녁 보는 법을 알려 드리지요. 달 보는 법과 같습니다.']]; } },
      { t: '그림을 한 장 산다', ...payFor(coin(50), { h: '이번 원정 동안 받는 피해 -8%', go: () => { wear({ guard: .08 }); return [me_('고른 그림 속 얼굴이 낯익다. 은빛 머리를 하고 있다.')]; } }) },
      { t: '등불을 그려 보라고 한다', h: '모두 체력 +50%', go: () => { mend(.5); return [['scholar', '…아. 이건 그려지는군요.'], me_('학자가 오랜만에 손을 쉬었다.')]; } }] },
  // ── 하늘 정원 ──
  { id: 'weepy', at: 10, label: '훌쩍이는 구름', cast: [['monsters2', 12, 0, 0]],
    lines: () => [me_('작은 먹구름이 난간에 걸려 훌쩍인다. 밑에 웅덩이가 생겼다.'), ['weepy', '다들 비켜요. 저만 오면 다들 비켜요.']],
    options: () => [
      { t: '비키지 않고 서 있는다', h: '모두 체력 +50%', go: () => { mend(.5); return [me_('흠뻑 젖었다. 이상하게 따뜻한 비였다.'), ['weepy', '…우산 없어도 괜찮아요?']]; } },
      { t: '등을 밀어 바람에 태워 준다', h: '모두 체력 -12% · 이번 원정 동안 이동 속도 +8%', go: () => { bleed(.12); wear({ speed: .08 }); return [me_('손이 찌릿하다. 구름이 신나서 뒤에서 밀어 준다.')]; } },
      { t: '빗물을 병에 받는다', h: `골드 ${coin(70)}`, gain: 'gold', go: () => { gainGold(coin(70)); return [me_('정원사들이 비싸게 사 간다. 눈물이라는 말은 하지 않았다.')]; } }] },
  { id: 'relief', at: 10, label: '교대를 기다리는 수호병', cast: [['monsters2', 13, 0, 0]],
    lines: () => [['sentry', '교대인가?'], me_('투구 위에 새가 둥지를 틀었다. 오래된 둥지다.'), ['sentry', '교대인가?']],
    options: () => [
      { t: '교대라고 말한다', h: '이번 원정 동안 받는 피해 -8%', go: () => { wear({ guard: .08 }); return [['sentry', '…수고하게.'], me_('방패를 넘겨주고 걸어 나간다. 새도 따라간다.')]; } },
      { t: '잠깐 대신 서 준다', h: '모두 체력 -12% · 축복 하나', go: () => { bleed(.12); freeBoon(); return [me_('한 시간쯤 섰다. 바람이 세다. 아무도 오지 않았다.'), ['sentry', '잘 잤네. 백 년 만이군.']]; } },
      { t: '암호를 지어내 댄다', h: '이기면 장비', gain: 'item', go: () => { brawl([33, 33, 32], () => giveItem(1)); return [['sentry', '그건 어제 암호다.'], me_('어제가 언제인지는 묻지 못했다.')]; } }] },
  // ── 달의 등대 ──
  { id: 'shiver', at: 11, label: '손을 쬐는 망령', cast: [['monsters2', 14, 0, 0]],
    lines: () => [me_('망령이 모닥불 앞에 쪼그려 앉아 손을 내밀고 있다.'), ['shiver', '따뜻하네요.'], me_('불은 꺼진 지 오래다.')],
    options: () => [
      { t: '곁에 앉아 같이 쬔다', h: '모두 체력 +50%', go: () => { mend(.5); return [me_('한참 앉아 있었다. 정말로 조금 따뜻해졌다.'), ['shiver', '그렇죠?']]; } },
      { t: '등불을 나눠 준다', h: '모두 체력 -12% · 축복 하나', go: () => { bleed(.12); freeBoon(); return [['shiver', '아. 이게 불이었지.'], me_('망령이 있던 자리에 마른 옷 한 벌이 남았다.')]; } },
      { t: '재를 뒤진다', h: `골드 ${coin(70)}`, gain: 'gold', go: () => { gainGold(coin(70)); return [me_('누군가 숨겨 둔 주머니가 나왔다.'), ['shiver', '그거 제 건데. …이제 쓸 데가 없네요.']]; } }] },
  { id: 'watch', at: 11, label: '얼음을 들여다보는 사람', cast: [['monsters2', 15, 0, 0]],
    lines: () => [['watch', '쉿. 자고 있소.'], me_('얼음 밑으로 검은 것이 지나간다. 다 지나가는 데 한참 걸린다.')],
    options: () => [
      { t: '같이 들여다본다', h: '모두 체력 -12% · 이번 원정 동안 치명타 확률 +8%', go: () => { bleed(.12); wear({ crit: .08 }); return [me_('커다란 눈과 마주쳤다. 눈이 먼저 감겼다.'), ['watch', '저쪽도 무서운 모양이오.']]; } },
      { t: '등불을 가려 준다', h: '이번 원정 동안 받는 피해 -8%', go: () => { wear({ guard: .08 }); return [['watch', '고맙소. 눈부시면 잠을 설치거든.'], me_('외투를 벗어 준다. 안주머니에 당번표가 들었다. 백 일 치가 모두 같은 이름이다.')]; } },
      { t: '얼음을 두드린다', h: '이기면 장비', gain: 'item', go: () => { brawl([35, 34, 34], () => giveItem(1)); return [['watch', '자고 있다고 했소.']]; } }] },
  // ── 속삭이는 들판 ──
  { id: 'trap', at: 0, label: '낑낑대는 소리', cast: [['monsters', 2, 0, 0]],
    lines: () => [me_('들개다. 덫에 앞발이 물렸다. 이빨을 드러내지만 꼬리는 말려 있다.')],
    options: () => [
      { t: '덫을 벌려 준다', h: '물릴 각오 · 모두 체력 -12%', go: () => { bleed(.12); follow_(2, '들개'); return [me_('물렸다. 꽤 깊이. 그런데 절뚝이며 따라온다.'), me_('이름은… 나중에 생각하자.')]; } },
      { t: '숨을 끊고 가죽을 챙긴다', h: `골드 ${coin(60)}`, go: () => { gainGold(coin(60)); S.tale.dogs = true; return [me_('가죽은 값이 나간다. 멀리서 긴 울음이 들린다. 하나가 아니다.')]; } },
      { t: '돌아서 간다', go: () => [me_('낑낑대는 소리가 한참 따라왔다.')] }] },
  { id: 'soup', at: 0, label: '고블린들의 말다툼', cast: [['monsters', 3, -46, 3], ['monsters', 3, 46, 2], ['monsters', 4, 0, 1]],
    lines: () => [['goblin', '소금 넣었어? 안 넣었어?'], ['goblin', '넣었다니까! …아닌가?'], ['goblin', '거기 사람! 너 혀 있지? 이리 와서 먹어 봐.']],
    options: () => [
      { t: '한 숟갈 먹어 본다', h: '맛은 장담 못 한다', go: () => Math.random() < .6
        ? (mend(.5), [me_('…맛있다. 왜 맛있지?'), ['goblin', '거 봐! 넣었잖아!']])
        : (bleed(.15), [me_('장화 맛이다. 아니, 장화가 들어 있다.'), ['goblin', '아, 내 장화.']]) },
      { t: '솥을 걷어찬다', h: '떼로 덤빈다 · 이기면 장비', go: () => { brawl([3, 3, 3, 4], () => giveItem(1)); return [['goblin', '저녁이! 우리 저녁이!!']]; } },
      { t: '말싸움하는 틈에 짐을 뒤진다', gain: 'both', h: '도적·암살자가 나선다', no: !withClass(2, 6) && '손이 빠른 사람이 없다', go: () => { giveItem(0); gainGold(coin(40)); return [me_('아직도 소금 얘기를 하고 있다.')]; } }] },
  // ── 버려진 광산 ──
  { id: 'knock', at: 1, label: '벽을 두드리는 소리', cast: [['fire', .5]],
    lines: () => [me_('무너진 벽 너머에서 소리가 난다. 똑, 똑똑. 똑, 똑똑.'), me_('박자가 있다. 사람이다. 아마도.')],
    options: () => [
      { t: '맨손으로 파낸다', gain: 'gold', h: '모두 체력 -18%', go: () => { bleed(.18); gainGold(coin(90)); return [['miner', '살았다! 저쪽이 물길이오. 이건 내 품삯인데, 댁이 가지시오.'], ['miner', '그런데 말이오. 두드린 건 내가 아니오. 나도 듣고만 있었소.']]; } },
      { t: '버팀목째 밀어 버린다', gain: 'gold', h: '전사·기사·무도가·야만전사', no: !withClass(0, 4, 5, 9) && '힘쓸 사람이 없다', go: () => { gainGold(coin(90)); return [['miner', '아이고, 문을 그렇게 여는 사람은 처음 보네.']]; } },
      { t: '대답하지 않는다', go: () => { S.tale.knock = true; return [me_('걸음을 옮기자 소리도 따라온다. 똑, 똑똑.')]; } }] },
  { id: 'scale', at: 1, label: '저울을 든 코볼트', cast: [['monsters', 4, 0, 0]],
    lines: () => [['kobold', '무게 재 드려요. 골드 올리면 저울이 먹거나, 저울이 토하거나.'], ['kobold', '저요? 저는 그냥 저울 들고 있는 거예요. 직업이에요.']],
    options: () => [
      payFor(coin(50), { t: '저울에 올린다', h: '반반 · 세 배로 돌아온다', go: () => Math.random() < .5 ? (gainGold(coin(50) * 3), [['kobold', '토했네요. 저울이 오늘 속이 안 좋은가 봐요.']]) : [['kobold', '먹었네요. 꺼억. 제가 한 거 아니에요.']] }),
      { t: '저울을 뒤집어 본다', h: '들키면 싸움 · 이기면 골드', go: () => { brawl([4, 4, 4], () => gainGold(coin(110))); return [me_('접시 밑에 구멍이 있고, 그 밑에 다른 코볼트가 있다.'), ['kobold', '아.']]; } },
      { t: '몸무게만 재고 간다', go: () => [['kobold', '등불 무게는 빼 드릴게요.']] }] },
  // ── 잊힌 묘지 ──
  { id: 'grave', at: 2, label: '이름 없는 비석', cast: [['monsters', 12, 0, 0]],
    lines: () => [me_('촛불이 일곱 개 놓였는데 하나만 꺼져 있다. 그 앞에 누가 쪼그려 앉아 있다.'), ['ghost', '…추워.']],
    options: () => [
      { t: '등불의 불씨를 나눠 준다', h: '모두 체력 -10%', go: () => { bleed(.1); follow_(12, '이름 없는 지기'); return [['ghost', '아. 이거야. 이 색이었어.'], me_('일어나더니 말없이 뒤에 선다.')]; } },
      { t: '비석 밑을 판다', h: '고급 장비 · 등불이 절반만 회복시킨다', go: () => { giveItem(1); S.tale.cold = true; return [me_('꽤 좋은 물건이다. 등불이 조금 어두워진 것 같다.'), ['ghost', '…추워.']]; } },
      { t: '잊힌 이름을 찾아 불러 준다', h: '성직자·신관·음유시인', no: !withClass(1, 7, 11) && '그런 노래를 아는 사람이 없다', go: () => { freeBoon(); return [['ghost', '맞아. 그게 내 이름이야. 고마워, 이제 기억났어.'], me_('꺼진 촛불이 저절로 켜졌다.')]; } }] },
  { id: 'cards', at: 2, label: '관 뚜껑 위의 카드', cast: [['monsters', 6, 0, 0]],
    lines: () => { S.tale.card = { n: 3 + (Math.random() * 6 | 0), pot: 0 }; return [['skull', '이백 년째 혼자 쳤더니 내가 지겨워. 한 판 하지.'], ['skull', `하나부터 열까지야. 지금 패는 ${S.tale.card.n}. 다음 패는 높을까, 낮을까?`]]; },
    options: () => {
      const k = S.tale.card, play = up => () => {
        let n; do n = 1 + (Math.random() * 10 | 0); while (n === k.n);
        const won = n > k.n === up; k.n = n;
        if (!won) { k.pot = 0; bleed(.2); return [['skull', `${n}. 내가 이겼군. 수명 조금만 가져갈게. 티도 안 나.`]]; }
        k.pot = k.pot ? k.pot * 2 : coin(40);
        return { again: true, lines: [['skull', `${n}. 허, 네가 이겼어. 판돈은 ${k.pot}. 한 판 더?`]] };
      };
      return [{ t: '높다', h: '지면 모두 체력 -20%', go: play(true) }, { t: '낮다', h: '지면 모두 체력 -20%', go: play(false) },
        k.pot ? { t: '판돈을 챙겨 일어선다', h: `골드 ${k.pot}`, go: () => { gainGold(k.pot); return [['skull', '이기고 일어나는 놈은 이백 년 만이야.']]; } } : { t: '안 한다', go: () => [['skull', '그래. 혼자 치지 뭐.']] }];
    } },
  // ── 안개 늪 ──
  { id: 'ferry', at: 3, label: '삿갓 쓴 뱃사공', cast: [['npc1', 14, 0, 0]],
    lines: () => [['ferry', '삯은 골드로 안 받습니다. 몸에 익은 것 하나면 됩니다.'], ['ferry', '놓고 가시면 강이 다른 걸 내어 줍니다. 늘 그랬습니다.']],
    options: () => [
      { t: '가장 먼저 받은 축복을 놓고 간다', h: S.boon.length ? `「${boonOf(S.boon[0]).name}」 대신 새로 하나를 고른다` : '', no: !S.boon.length && '놓고 갈 축복이 없다', go: () => { const gone = S.boon.shift(); S.tale.left = gone; freeBoon(); S.choice.list = S.choice.list.filter(b => b.id !== gone); return [me_('손이 기억하던 것이 하나 사라졌다. 물이 잠깐 환해진다.')]; } },
      { t: '배를 빼앗는다', h: '강이 가만있지 않는다 · 이기면 장비', go: () => { brawl([7, 7, 13], () => giveItem(1)); return [['ferry', '배는 가지셔도 됩니다. 배가 손님을 가질 뿐이지요.']]; } },
      { t: '걸어서 건넌다', h: '모두 체력 -8%', go: () => { bleed(.08); return [me_('거머리가 많다.')]; } }] },
  { id: 'twins', at: 3, label: '똑같은 두 사람', cast: [['npc1', 13, -42, 0], ['npc1', 13, 42, 0]],
    lines: () => {
      const [yes, no] = Math.random() < .5 ? ['성채의 기사들은 원래 등불을 지키던 이들이오.', '성채의 기사들은 원래 짐승을 부리던 이들이오.'] : ['이 안개 속에선 등불도 침침해지지요.', '이 안개 속에선 등불이 더 밝아지지요.'];
      S.tale.real = Math.random() < .5 ? 0 : 1;
      return [['left', '내가 진짜 약초꾼 하람이오! 저놈은 안개가 빚은 것이오.'], ['right', '저놈 말이 딱 내가 하려던 말이오!'], ['left', S.tale.real ? no : yes], ['right', S.tale.real ? yes : no]];
    },
    options: () => {
      const trust = i => () => i === S.tale.real ? (mend(1), giveItem(0), [['herbal', '고맙소. 저것이 내 말투까지 배웠더이다. 약초와, 줍던 것도 가져가시오.']])
        : (brawl([12, 12, 13], () => say(leader().x, leader().y - 130, '하람이 풀려났다', '#9cf58c', 18)), [[i ? 'right' : 'left', '고맙… 소. 고맙소. 고맙소. 고맙소.'], me_('얼굴이 물처럼 흘러내린다.')]);
      return [{ t: '왼쪽이 진짜다', h: '맞으면 모두 회복 · 물건 하나', go: trust(0) }, { t: '오른쪽이 진짜다', h: '틀리면 싸움', go: trust(1) }, { t: '둘 다 두고 간다', go: () => [['left', '현명하시오.'], ['right', '현명하시오.']] }];
    } },
  // ── 검은 성채 ──
  { id: 'watch', at: 4, label: '보초의 암구호', cast: [['monsters', 6, -44, 3], ['monsters', 6, 44, 2]],
    lines: () => [['guard', '정지. 암구호.'], ['guard', '백 년 전 그대로다. "불은."']],
    options: () => [
      { t: '“혼자 타지 않는다.”', go: () => { const keep = S.foes.filter((f, i) => f.elite || f.thief || i % 2), n = S.foes.length - keep.length; S.foes = keep; for (const h of S.party) addShield(h, h.max * .3); return [['guard', '…통과.'], me_(n ? '창 부딪는 소리가 성벽을 따라 번진다. 보초들이 자리를 뜬다.' : '둘이 나란히 길을 비킨다.')]; } },
      { t: '“꺼지지 않는다.”', go: () => { brawl([6, 6, 14], null, f => makeElite(f)); return [['guard', '틀렸다. 지기들은 꺼진다는 걸 안다.']]; } },
      { t: '“…불이지 뭐.”', gain: 'gold', go: () => { brawl([6, 6], () => gainGold(coin(50))); return [['guard', '하.'], ['guard', '웃겼으니 둘만 간다.']]; } }] },
  { id: 'plate', at: 4, label: '비어 있는 갑옷', cast: [['monsters', 18, 0, 0]],
    lines: () => [me_('갑옷이 혼자 서 있다. 안은 비었다. 가슴판에 글씨가 있다.'), me_('「입으면 지켜 준다. 벗는 법은 적지 않는다.」')],
    options: () => [
      { t: '나눠 입는다', h: '이번 원정 동안 받는 피해 -18% · 걸음 -12%', go: () => { wear({ guard: .18, speed: -.12 }); return [me_('무겁다. 그리고 누가 안쪽에서 숨을 쉰다.')]; } },
      { t: '장갑만 챙긴다', h: '이번 원정 동안 치명타 확률 +10%', go: () => { wear({ crit: .1 }); bleed(.15); return [me_('장갑이 손을 꽉 쥔다. 아프다. 손은 전보다 잘 움직인다.')]; } },
      { t: '때려 부순다', h: '이기면 장비', go: () => { brawl([18], () => giveItem(1), named('비어 있는 갑옷', 1.1)); return [me_('투구가 이쪽을 돌아본다.')]; } }] },
  // ── 용의 둥지 ──
  { id: 'egg', at: 5, label: '식지 않은 알', cast: [['fire', 1.1]],
    lines: () => [me_('사람 키만 한 알이 재 속에 묻혀 있다. 손을 대니 안에서 마주 두드린다.')],
    options: () => [
      { t: '깨뜨린다', h: '드래곤이 다친 채 나타난다 · 대신 더 사납다', go: () => { S.tale.egg = 'broken'; S.shake = .6; sfx('roar'); return [me_('산 전체가 울었다.')]; } },
      { t: '불길이 닿지 않는 곳으로 옮긴다', h: '모두 체력 -20%', go: () => { bleed(.2); S.tale.egg = 'moved'; return [me_('손바닥이 다 데었다. 하늘에서 커다란 그림자가 한 번 돌고는 그냥 지나간다.')]; } },
      { t: '손대지 않는다', go: () => [me_('두드리는 소리가 잦아든다.')] }] },
  { id: 'camp', at: 5, label: '먼저 온 원정대', cast: [['npc1', 16, -40, 3], ['npc1', 7, 40, 2]],
    lines: () => [['lost', '왔구나. 우린 여기까지였어. 불이 꺼져서.'], me_('모닥불 자리에 앉은 둘은 그림자가 없다.')],
    options: () => [
      { t: '모닥불을 다시 피워 준다', h: '모두 체력 -15% · 축복 하나', go: () => { bleed(.15); freeBoon(); return [['lost', '따뜻하네. 이건 네가 가져가. 우린 이제 안 필요해.']]; } },
      { t: '남은 짐을 나눠 받는다', h: '장비 하나', go: () => { giveItem(1); return [['lost', '그 칼, 끝이 조금 휘었어. 왼쪽으로 쳐.']]; } },
      { t: '곁에 앉아 쉰다', h: '모두 회복', go: () => { mend(1); return [['lost', '드래곤은 날아오르기 전에 꼭 오른쪽을 봐. 우린 그걸 늦게 알았어.']]; } }] },
  // ── 어디서나 ──
  { id: 'peddler', label: '등짐이 집만 한 상인', cast: [['npc1', 15, 0, 0]],
    lines: () => [['peddler', '위험수당 붙은 가격이에요. 깎아 달라고 하면 더 붙어요.']],
    options: () => [
      payFor(coin(40), { t: '김이 나는 약병', h: '모두 회복 · 보호막', go: () => { mend(1); for (const h of S.party) addShield(h, h.max * .3); return [['peddler', '뭐가 들었는지는 묻지 마세요. 저도 안 물어봤어요.']]; } }),
      payFor(coin(110), { t: '못 여는 상자', h: '고급 장비', go: () => { giveItem(1); return [['peddler', '어, 그게 열리네. 아까 팔걸.']]; } }),
      { t: '구경만 한다', go: () => [['peddler', '구경값은… 됐어요. 오늘은 기분이 좋아서.']] }] },
  { id: 'chest', label: '“열지 마시오”', cast: [['monsters', 9, 0, 1]],
    lines: () => { S.tale.box = Math.random() < .5; S.tale.rap = false; return [me_('상자 위에 쪽지가 붙어 있다. 「열지 마시오」. 글씨가 삐뚤고, 잇자국이 있다.')]; },
    options: () => {
      const bite = S.tale.box, known = S.tale.rap;
      return [{ t: '연다', h: '장비가 들었거나, 이빨이 들었거나', go: () => bite ? (brawl([9], () => { giveItem(1); gainGold(coin(50)); }, f => { named('글씨 쓰는 미믹', 1.1)(f); f.asleep = false; }), bleed(.12), [me_('쪽지는 미믹이 썼다. 철자는 맞았다.')]) : (giveItem(0), [me_('정말로 그냥 상자였다. 쪽지 쓴 사람은 왜…')]) },
        known ? { t: '먼저 한 방 먹인다', h: bite ? '이기면 고급 장비와 골드' : '상자가 부서질 것이다', go: () => bite ? (brawl([9], () => { giveItem(1); gainGold(coin(50)); }, f => { named('글씨 쓰는 미믹', 1.1)(f); f.asleep = false; f.hp *= .55; f.stun = 2; }), [me_('상자가 비명을 질렀다.')]) : (gainGold(coin(20)), [me_('상자는 아무 잘못이 없었다.')]) }
          : { t: '똑똑 두드려 본다', go: () => { S.tale.rap = true; return { again: true, lines: [me_(bite ? '안에서 헛기침 소리가 났다.' : '속이 빈 나무 소리가 난다.')] }; } },
        { t: '쪽지 말대로 한다', go: () => [me_(bite ? '등 뒤에서 혀 차는 소리가 들린 것 같다.' : '글 쓴 사람이 기뻐할 것이다.')] }];
    } },
  { id: 'lamp', label: '기름이 마른 등', cast: [['fire', .45]],
    lines: () => [me_('길가의 작은 등이 꺼져 있다. 받침에 「기름이 없으면 다른 것도 탄다」고 새겨져 있다.')],
    options: () => [
      { t: '손바닥을 긋는다', h: '모두 체력 -25% · 축복 하나', go: () => { bleed(.25); freeBoon(); return [me_('불꽃이 붉게 올랐다가, 천천히 제 색을 찾는다.')]; } },
      payFor(coin(70), { t: '가진 기름을 사서 붓는다', h: '축복 하나', go: () => { freeBoon(); return [me_('정직한 불이 붙었다.')]; } }),
      { t: '다음 사람에게 맡긴다', go: () => [me_('다음 사람이 있다면.')] }] },
  { id: 'duel', label: '길을 막은 검객', cast: [['npc1', 6, 0, 0]],
    lines: () => [['duelist', '아흔아홉을 이겼다. 백 번째를 기다린 지 석 달이다.'], ['duelist', '아무도 안 오더군. 길을 잘못 골랐나.']],
    options: () => [
      { t: '받아 준다', h: '강한 상대 하나 · 이기면 고급 장비', go: () => { brawl([S.tier > 2 ? 18 : 6], () => giveItem(1), named('아흔아홉 번 이긴 자', S.tier > 2 ? 1.2 : 2.2)); return [['duelist', '고맙다. 투구를 쓰마. 이 얼굴은 보여 주기 부끄러워서.']]; } },
      { t: '“당신이 백 번째를 이긴 걸로 합시다.”', gain: 'gold', go: () => { gainGold(coin(30)); return [['duelist', '…그래도 되나?'], ['duelist', '백 번 이겼다. 백 번 이겼어! 이거 받게!']]; } },
      { t: '다른 길을 알려 준다', go: () => { mend(.3); return [['duelist', '사람 많은 길이 있다고? 진작 말하지. 이 약은 이제 짐이군.']]; } }] },
];
// 사건에서 말하는 이들: [이름, 그림 행, 그림 시트]
const TALE_VOICES = {
  goblin: ['고블린', 3, 'monsters'], kobold: ['저울 코볼트', 4, 'monsters'], ghost: ['누군가', 12, 'monsters'], skull: ['해골 노름꾼', 6, 'monsters'], guard: ['보초', 6, 'monsters'],
  shiver: ['손을 쬐는 망령', 14, 'monsters2'], watch: ['당번', 15, 'monsters2'], weepy: ['훌쩍이는 구름', 12, 'monsters2'], sentry: ['수호병', 13, 'monsters2'], book: ['목이 쉰 책', 11, 'monsters2'], scholar: ['달 학자', 14, 'npc2'], trader: ['시간을 사는 상인', 9, 'npc2'], toy: ['멈춘 병정', 4, 'monsters2'], rain: ['비옷 입은 아이', 12, 'npc2'], fish: ['생선 장수', 3, 'npc2'], granny: ['그물 할머니', 18, 'npc2'], diver: ['진주 잠수부', 15, 'npc2'], ferry: ['뱃사공', 14, 'npc1'], left: ['왼쪽 사람', 13, 'npc1'], right: ['오른쪽 사람', 13, 'npc1'], lost: ['먼저 온 사람', 16, 'npc1'], peddler: ['떠돌이 상인', 15, 'npc1'], duelist: ['검객', 6, 'npc1'],
};
const voiceOf = who => who === 'me' ? [leader().def.name, leader().def.row] : TALE_VOICES[who] || PEOPLE[who];
const taleOf = id => TALES.find(t => t.id === id);

// 아직 못 본 사건부터 놓는다
function placeTale(room, local) {
  const used = S.props.map(p => p.tale), pool = TALES.filter(t => !used.includes(t.id) && (local ? t.at === S.regionId : t.at === undefined)).sort(() => Math.random() - .5);
  const t = pool.find(t => !save.flags['tale_' + t.id]) || pool[0];
  if (!t) return local ? placeTale(room, false) : undefined;
  const m = S.rooms[room][0];
  S.props.push({ kind: 'tale', tale: t.id, room, ...randomWalk(m, { x: MAPS[m].in[0], y: MAPS[m].in[1] }, 360) });
}
function placeTales() {
  placeTale(1, true);
  if ((S.regionId || save.cleared[0]) && Math.random() < .55) placeTale(0, false); // 첫 원정의 첫 방은 조용하다
}
function meetTale(p) {
  if (p.met) return;
  if (S.foes.some(f => !f.asleep && !(f.veil > 0) && dist(f, leader()) < 280)) { if (S.banner.t <= 0) S.banner = { text: '주위의 적부터 쓰러뜨리자', t: 1.2 }; return; }
  p.met = true;
  const t = taleOf(p.tale);
  save.flags['tale_' + t.id] = true; persist();
  const lines = t.lines();
  talk(lines, () => askTale(t, lines[lines.length - 1], p));
}

// ── 고르는 창 ──
let asking = null;
function askTale(t, line, p) {
  asking = { t, p, list: t.options(), at: performance.now() };
  const [name, row, sheet] = voiceOf(line[0]);
  talkEl.hidden = false; talkEl.classList.add('ask');
  talkEl.innerHTML = `<canvas width="${FW * 2}" height="${FH * 2}"></canvas><div><b>${name}</b><p>${line[1]}</p><nav>${asking.list.map((o, i) => `<button data-o="${i}" ${o.no ? 'disabled' : ''}><kbd>${i + 1}</kbd><span>${o.t}</span><small>${o.no || o.h || ''}</small></button>`).join('')}</nav></div>`;
  portraitOn(talkEl.querySelector('canvas'), sheet || 'heroes', row);
  keys.clear(); pressed.clear();
}
function answer(n) {
  const o = asking?.list[n];
  if (!o || o.no) return;
  const { t, p } = asking; asking = null;
  talkEl.hidden = true; talkEl.classList.remove('ask');
  sfx('pick');
  const held = S.choice, out = o.go(), lines = out.lines || out;
  const gift = S.choice !== held ? S.choice : null; if (gift) S.choice = held; // 축복은 말이 끝난 다음 고른다
  if (S.brawl) p.gone = true; // 덤벼들면 그 자리에는 아무도 없다
  talk(lines, () => { if (out.again) return askTale(t, lines[lines.length - 1], p); p.gone = true; if (gift) { gift.t = 0; S.choice = gift; } });
}
// 터치: 대사를 넘기던 손가락이 그대로 고르지 않게, 잠깐 뒤부터 받고 두 번 눌러야 고른다
function tapAnswer(n) {
  const o = asking.list[n];
  if (!o || o.no) return;
  if (touchOn && performance.now() - asking.at < 450) return;
  if (tapTwice(asking, n)) return answer(n);
  talkEl.querySelectorAll('[data-o]').forEach((b, i) => { b.classList.toggle('lift', i === n); b.querySelector('small').textContent = i === n ? '한 번 더 눌러 고르기' : asking.list[i].no || asking.list[i].h || ''; });
}
function closeAsk() { asking = null; talkEl.classList.remove('ask'); }
function updateAsk() {
  const n = ['Digit1', 'Digit2', 'Digit3'].findIndex(k => pressed.has(k));
  if (n >= 0) answer(n);
}

// ── 나중까지 따라오는 것 ──
function taleSpawn(room) { // 방에 들어설 때
  S.brawl = null;
  const pet = S.tale.pet; if (pet) Object.assign(pet, { x: leader().x - 40, y: leader().y + 12 });
  if (S.tale.dogs && room > 0) {
    S.tale.dogs = false;
    for (let i = 0; i < 3; i++) { const p = randomWalk(mapNo(), leader(), 240, 420), f = makeFoe(2, p.x, p.y); if (!i) named('울음의 주인', 1)(f); S.foes.push(f); }
    S.warn = '그 울음소리다. 따라왔다';
  }
  if (S.tale.knock && room === ROOMS - 1) {
    S.tale.knock = false;
    const p = randomWalk(mapNo(), leader(), 260, 480), f = makeFoe(5, p.x, p.y); named('두드리던 자', 1.5)(f); S.foes.push(f);
    S.warn = '똑, 똑똑. 이번엔 벽이 없다';
  }
}
function updateTales(dt) {
  const b = S.brawl;
  if (b && b.foes.every(f => f.hp <= 0 || !S.foes.includes(f))) { S.brawl = null; b.win?.(); }
  if (S.warn && S.roomTime > 2.6) { S.banner = { text: S.warn, t: 2.8 }; S.warn = null; sfx('roar'); }
  const p = S.tale.pet; if (!p) return;
  const me = leader(), foe = S.foes.filter(f => f.hp > 0 && !f.asleep && !(f.veil > 0) && !(f.down > 0) && dist(f, me) < 300).sort((a, c) => dist(a, p) - dist(c, p))[0];
  const to = foe || { x: me.x - (me.dir === 2 ? -52 : 52), y: me.y + 14 }, d = dist(p, to);
  p.cool -= dt;
  if (!foe && d > 480) Object.assign(p, nearestWalk(mapNo(), me.x - 40, me.y));
  if (d > (foe ? 46 : 14)) {
    const [dx, dy] = pathDir(mapNo(), p, to), n = Math.hypot(dx, dy) || 1, v = (foe ? 230 : Math.min(230, 60 + d * 2)) * dt;
    p.x += dx / n * v; p.y += dy / n * v * .8; p.walk += dt * 11; p.moving = true; face(p, dx, dy);
    if (!walkable(mapNo(), p.x, p.y)) Object.assign(p, nearestWalk(mapNo(), p.x, p.y));
  } else p.moving = false;
  if (foe && d < 60 && p.cool <= 0) { p.cool = 1.5; p.bite = .2; hurtFoe(foe, me.atk * .9 * power()); if (!big(foe)) stun(foe, .35); effect(p.row === 12 ? 13 : 2, foe.x, foe.y - 30, 110, .3); }
  p.bite = (p.bite || 0) - dt;
}
const LAMP_HEAL = h => S.tale.cold ? Math.min(h.max, Math.max(0, h.hp) + h.max * .5) : h.max;

// ── 그리기 ──
function drawPet(units) {
  const p = S.tale.pet; if (!p) return;
  units.push({ y: p.y, draw: () => { ctx.globalCompositeOperation = 'lighter'; glow(p.x, p.y, 30, '#7affb0', .4, .5); ctx.globalCompositeOperation = 'source-over';
    drawUnit('monsters', p.row, p.x + (p.bite > 0 ? (p.dir === 2 ? -14 : 14) : 0), p.y, .8, { dir: p.dir || 0, walk: p.moving ? p.walk : null, time: S.time, lift: p.row === 12 ? 16 + Math.sin(S.time * 3) * 5 : 0, alpha: p.row === 12 ? .8 : 1 }); } });
}
function drawTale(p) {
  const t = S.time;
  ctx.globalCompositeOperation = 'lighter'; glow(p.x, p.y, 88, '#ffd24a', .3 + .1 * Math.sin(t * 3), .5); ctx.globalCompositeOperation = 'source-over';
  for (const [sheet, row, dx = 0, dir = 0] of taleOf(p.tale).cast) {
    if (sheet === 'fire') { for (let i = -1; i < 2; i++) { ctx.fillStyle = '#4a4038'; ctx.strokeStyle = '#1a1410'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(p.x + i * 13, p.y - Math.abs(i) * 3, 12, 9, 0, 0, 7); ctx.fill(); ctx.stroke(); } drawFire(p.x, p.y - 4, row, row > 1); }
    else drawUnit(sheet, row, p.x + dx, p.y, sheet !== 'monsters' ? 1 : Math.min(1.15, MONSTERS[row].scale), { dir, time: t, seed: dx, lift: row === 12 && sheet === 'monsters' ? 12 + Math.sin(t * 2) * 4 : 0, still: row === 9 && sheet === 'monsters', alpha: p.tale === 'camp' || (row === 12 && sheet === 'monsters') ? .72 : 1 });
  }
}
