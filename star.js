'use strict';
// 별빛 레벨: 레벨 30인 영웅이 받을 경험치로 오르는, 원정대가 함께 쓰는 성장. 수치의 까닭은 별빛-기획.md 에 있다.
// save.star = { lv, xp, spent: { 별자리 id: 단계 } }. 새 별자리는 STARS 에 한 줄 추가하고, 쓰는 곳에서 starOf(id) 를 읽는다.

const STAR_MAX = 10;                                  // 별자리 하나의 단계 수
const STAR_DRAGON = 1 / 3, STAR_NIGHT = 1.5;          // 별빛으로 바꿀 때만 곱한다: 드래곤, 끝없는 밤
const STARS = [
  { id: 'sword',  name: '칼',       per: .01,  text: v => `공격력 +${v}` },
  { id: 'shield', name: '방패',     per: .015, text: v => `최대 체력 +${v}` },
  { id: 'hawk',   name: '매',       per: .005, text: v => `치명타 확률 +${v}p` },
  { id: 'turtle', name: '거북',     per: .005, text: v => `받는 피해 -${v}` },
  { id: 'glass',  name: '모래시계', per: .005, text: v => `기술 대기 시간 -${v}` },
  { id: 'torch',  name: '횃불',     per: .02,  text: v => `필살기 충전 +${v}` },
  { id: 'scale',  name: '저울',     per: .03,  text: v => `골드 획득 +${v}`, note: '몬스터, 숨은 상자, 길 보상, 의뢰' },
  { id: 'cart',   name: '수레',     per: .03,  text: v => `지역 재료를 하나 더 얻을 확률 +${v}p` },
];
const STAR_TOP = STARS.length * STAR_MAX;             // 모두 채우는 별빛 레벨
const starNeed = lv => 5000 + 150 * Math.min(lv, STAR_TOP);
const starRank = id => save.star.spent[id] || 0;
const starOf = id => starRank(id) * STARS.find(s => s.id === id).per;
const starLeft = () => Math.min(save.star.lv, STAR_TOP) - STARS.reduce((sum, s) => sum + starRank(s.id), 0);
const starOpen = () => Object.values(save.heroes).some(rec => rec.lv >= BASE_LEVEL); // 한도가 풀려도 열린 채로 둔다
const starRest = () => !save.party.some(id => save.heroes[id].lv >= topLevel()); // 쌓을 사람이 없어 쉬는 중인가

const starBar = () => Math.min(1, save.star.xp / starNeed(save.star.lv)); // 다음 별빛까지 찬 만큼
let starNews = 0; // 아직 알리지 않은 오른 레벨 수

// 출전한 영웅 가운데 최고 레벨인 사람의 비율만큼 쌓는다. 오른 레벨 수를 돌려준다. 점수를 다 받은 뒤로는 레벨마다 밤이슬을 하나 준다
function gainStar(amount) {
  const star = save.star, full = save.party.filter(id => save.heroes[id].lv >= topLevel()).length;
  let ups = 0;
  star.xp += amount * full / save.party.length;
  while (star.xp >= starNeed(star.lv)) { star.xp -= starNeed(star.lv); star.lv++; ups++; if (star.lv > STAR_TOP) save.mats.dew++; }
  starNews += ups;
  return ups;
}
function starWord() { // 오른 것을 한 번만 말한다. 오르지 않았으면 빈 글
  const n = starNews, dew = Math.min(n, Math.max(0, save.star.lv - STAR_TOP));
  starNews = 0;
  return n ? `별빛 레벨 ${save.star.lv}${dew ? ` · 밤이슬 +${dew}` : ''}` : '';
}
function starCheer() { // 전투 중: 머리 위와, 다른 알림이 없으면 가운데 띠로
  const word = starWord(), at = leader();
  if (!word) return;
  say(at.x, at.y - 150, word, '#ffe9a8', 22); effect(6, at.x, at.y - 40, 190, .8); sfx('level');
  if (S.banner.t <= 0) S.banner = { text: starLeft() ? `${word} — 마을 천막에서 별자리를 올리자` : word, t: 3.2 };
}
const STAR_TALE = [['bard', '백 일 동안 별이 없었지. 세어 봤네. 할 일이 없었거든.'], ['bard', '오늘은 하나 늘었더군. 자네들이 다녀온 밤이야.'], ['bard', '별빛이 모이거든 천막에서 별자리를 골라 보게. 모두에게 비칠 걸세.']];
const starTale = () => starOpen() && !save.flags.star; // 오르가 아직 별 이야기를 하지 않았는가
const starGold = n => Math.round(n * (1 + starOf('scale')));
const starLoose = n => starRank('scale') ? Math.floor(n * (1 + starOf('scale')) + Math.random()) : Math.round(n); // 몬스터 하나의 골드는 작아서, 끝수를 확률로 올린다

// ── 정비 화면의 별빛 탭 ──
const starPct = v => `${Math.round(v * 1000) / 10}%`;
function starTab() {
  if (!starOpen()) return `<div class="bar"><b>아직 열리지 않았습니다</b></div><p>영웅 하나가 레벨 ${BASE_LEVEL}이 되면 열립니다.</p>`;
  const { lv, xp } = save.star, left = starLeft(), need = starNeed(lv), full = lv >= STAR_TOP, used = STARS.some(s => starRank(s.id));
  return `<div class="starhead"><h3>별빛 레벨 ${lv}</h3><div><u><s style="width:${starBar() * 100}%"></s></u><small>${starRest() ? `레벨 ${topLevel()}이 되면 다시 쌓입니다` : `${full ? '다음 밤이슬까지' : '다음 별빛까지'} ${Math.max(0, Math.ceil(need - xp)).toLocaleString()}`}</small></div></div>
    <div class="bar starbar"><b>남은 별빛 점수 ${left}</b><span>원정대 모두에게 붙습니다 · 마을에서는 언제든 되돌릴 수 있습니다</span><button data-act="starreset" ${used ? '' : 'disabled'}>모두 되돌리기</button></div>
    <div class="scroll" data-scroll="star"><div class="stars">${STARS.map(s => { const r = starRank(s.id);
      return `<div class="star${r ? ' lit' : ''}"><div><b>${s.name} <em>${r} / ${STAR_MAX}</em></b><span class="${r ? 'now' : ''}">${r ? s.text(starPct(r * s.per)) : '아직 올리지 않음'}</span>${s.note ? `<small>${s.note}</small>` : ''}
        ${r < STAR_MAX ? `<span class="next">다음 단계: ${s.text(starPct((r + 1) * s.per))}</span>` : '<span class="next">모두 채웠습니다</span>'}<u>${Array.from({ length: STAR_MAX }, (_, i) => `<i class="${i < r ? 'on' : ''}"></i>`).join('')}</u></div>
        <div class="steps"><button data-act="staradd" data-id="${s.id}" aria-label="${s.name} 올리기" ${left > 0 && r < STAR_MAX ? '' : 'disabled'}>＋</button><button data-act="starcut" data-id="${s.id}" aria-label="${s.name} 내리기" ${r ? '' : 'disabled'}>－</button></div></div>`; }).join('')}</div></div>`;
}
function starAct(act, id) {
  const spent = save.star.spent;
  if (act === 'starreset') save.star.spent = {};
  else if (act === 'staradd' && starLeft() > 0 && starRank(id) < STAR_MAX) { spent[id] = starRank(id) + 1; sfx('bless'); }
  else if (act === 'starcut' && starRank(id)) spent[id]--;
}
