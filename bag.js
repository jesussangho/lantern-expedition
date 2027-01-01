'use strict';
// 강화 보조 아이템(행운석·수호석)과 인벤토리 화면.
// 새 보조 아이템은 TOOLS 에 한 줄 추가하면 인벤토리에 보인다. 가진 개수는 save.tools 에 둔다.

const TOOLS = {
  luck: { name: '행운석', color: '#7ee08a', desc: '6강 이상에 도전할 때 성공 확률을 10%p 올린다.', cost: '강화할 때마다 하나를 쓴다.' },
  ward: { name: '수호석', color: '#8fd0ff', desc: '강화에 실패해도 장비가 부서지지 않는다. 강화 수치도 그대로 남는다.', cost: '실패를 막아 냈을 때만 하나를 쓴다.' },
};
const LUCK_BONUS = .1;
const BAG_LIMIT = 200;          // 아무도 끼지 않은 장비의 한도
const DROP_LUCK = .4, DROP_WARD = .12; // 수호자가 떨어뜨릴 확률
const chosen = { luck: false, ward: false }; // 이번 강화에 쓰기로 켜 둔 것
const usingTool = k => chosen[k] && save.tools[k] > 0;
const gainTool = (k, n = 1) => { save.tools[k] += n; persist(); return `${TOOLS[k].name} ${n}개`; };

// ── 얻는 곳 ──
function dropTools(f) { // 수호자가 쓰러졌을 때
  const got = [];
  if (Math.random() < DROP_LUCK) got.push('luck');
  if (Math.random() < DROP_WARD) got.push('ward');
  got.forEach((k, i) => say(f.x, f.y - 110 - i * 20, `획득: ${gainTool(k)}`, TOOLS[k].color, 17));
}
function nightTools(passed) { // 밤을 넘길 때마다 행운석과 밤이슬, 세 번째마다 수호석과 밤이슬 하나 더. 여섯·열두 번째 밤은 처음 넘길 때 더 준다
  const got = [gainTool('luck')], first = passed > save.nightBest;
  let ward = passed % 3 ? 0 : 1;
  if (first) { save.nightBest = passed; ward += { 6: 2, 12: 4 }[passed] || 0; }
  if (ward) got.push(gainTool('ward', ward));
  const dew = DEW.night + (passed % 3 ? 0 : DEW.third);
  save.mats.dew += dew; got.push(`${MATS.dew.name} ${dew}개`);
  persist();
  return got.join(' · ');
}

// ── 인벤토리 ──
const BAG_TABS = { tools: '재료', weapon: '무기', armor: '갑옷', charm: '부적', sell: '판매', melt: '분해' };
let bagTab = 'tools', bagItem = null;
let pickFor = 'sell'; // 골라 둔 장비가 판매용인지 분해용인지. 서로 섞이지 않게 바꿀 때 비운다
function goBagTab(k) {
  if ((k === 'sell' || k === 'melt') && k !== pickFor) { resetSale(); pickFor = k; }
  bagTab = k; sellSure = false;
}
const bagCount = () => save.items.filter(i => ownerOf(i.id) === undefined).length;
const bagButton = '<button class="tobag" data-act="bag">인벤토리<span class="long"> (B)</span></button>';

// ── 원정 중의 인벤토리 ──
// 여는 동안 싸움은 멈춘다. 닫으면 바꿔 낀 장비가 곧바로 몸에 반영된다
const bagBtn = document.getElementById('bagbtn');
const inField = () => !!S && !campEl.hidden;
function openField() {
  if (!S || S.over || S.scene || film || talking || asking || paused || !campEl.hidden) return;
  releasePads(); sfx('ui'); openPanel('bag');
}
function closeField() {
  campEl.hidden = true; releasePads(); keys.clear(); pressed.clear();
  for (const h of S.party) {
    const st = statsOf(h.id), part = h.hp / h.max; // 체력은 남은 비율을 지킨다
    Object.assign(h, { max: st.max, atk: st.atk, gear: st.gear, mods: { ...st.mods } });
    for (const k in S.tale.mods) h.mods[k] = (h.mods[k] || 0) + S.tale.mods[k];
    if (h.hp > 0) h.hp = Math.max(1, h.max * part);
  }
  persist();
}
const leavePanel = () => S ? closeField() : enterTown();
function bagTick() { // 전투 화면의 "가방" 단추. 자리는 auto.js 의 placeAuto 가 정한다
  const show = touchOn && !!S && !autoEl.hidden && !S.choice && !S.camp;
  if (bagBtn.hidden === show) bagBtn.hidden = !show;
}
bagBtn.addEventListener('pointerdown', e => e.preventDefault());
bagBtn.addEventListener('click', openField);

// ── 판매 ──
const PRICE_BASE = 10, PRICE_LEVEL = 2, REFUND = .3; // 기본값, 장비 레벨당, 강화에 쓴 골드 중 돌려받는 비율
const sellPrice = it => { const n = it.plus || 0; return Math.round(WORTH[it.rarity] * (PRICE_BASE + PRICE_LEVEL * it.level + REFUND * 60 * n * (n + 1) / 2)); };
const precious = it => it.rarity >= RARE || it.plus > 0; // 팔거나 분해하기 전에 한 번 더 묻는다
const sellable = () => save.items.filter(i => ownerOf(i.id) === undefined && !i.lock && !i.relic).sort((a, b) => itemScore(a) - itemScore(b));
const picked = new Set();
let sellSure = false, lastSale = null; // 확인을 받았는지, 방금 판 것(창을 닫기 전까지 되돌릴 수 있다)
function resetSale() { picked.clear(); sellSure = false; lastSale = lastSalvage = null; }
function pickAll(rarity) { // 그 등급 이하를 모두 고른다. 강화한 것은 뺀다. 이미 다 골랐으면 푼다
  const ids = sellable().filter(i => i.rarity <= rarity && !i.plus).map(i => i.id), all = ids.every(id => picked.has(id));
  picked.clear(); sellSure = false;
  if (!all) ids.forEach(id => picked.add(id));
}
function sellPicked() {
  const items = sellable().filter(i => picked.has(i.id));
  if (!items.length) return;
  if (items.some(precious) && !sellSure) { sellSure = true; return; }
  const gold = items.reduce((sum, i) => sum + sellPrice(i), 0);
  save.items = save.items.filter(i => !items.includes(i));
  save.gold += gold;
  resetSale();
  lastSale = { items, gold };
  sfx('chest');
}
function undoSale() {
  if (!lastSale || save.gold < lastSale.gold) return;
  save.gold -= lastSale.gold; save.items.push(...lastSale.items);
  resetSale();
}
function pickList(verb, worth) { // 판매와 분해가 함께 쓰는 고르기 목록
  const items = sellable(), locked = save.items.filter(i => i.lock && ownerOf(i.id) === undefined).length;
  return `<div class="bar"><b>${verb} 장비를 고르세요</b><button data-act="sellall" data-id="0">일반 모두</button><button data-act="sellall" data-id="1">고급까지 모두</button><button data-act="sellall" data-id="2">희귀까지 모두</button></div>
    <div class="scroll" data-scroll="pick-list">${items.length ? `<div class="bag">${items.map(i => `<button class="item${picked.has(i.id) ? ' on' : ''}${shine(i.plus)}" data-act="mark" data-id="${i.id}" aria-pressed="${picked.has(i.id)}" style="border-left-color:${RARITY[i.rarity].color}">
      ${gearIcon(i)}<b style="color:${RARITY[i.rarity].color}">${picked.has(i.id) ? '✓ ' : ''}${itemName(i)}<small>${worth(i)}</small></b><span>${SLOTS[i.slot]} · ${itemText(i)}</span>${uniqueLine(i)}</button>`).join('')}</div>` : `<p>${verb} 수 있는 장비가 없습니다.</p>`}
      <p>유일 장비, 동료가 낀 장비와 잠근 장비${locked ? `(${locked}개)` : ''}는 나오지 않습니다.</p></div>`;
}
function sellPane() {
  const items = sellable().filter(i => picked.has(i.id)), gold = items.reduce((sum, i) => sum + sellPrice(i), 0), rare = items.filter(precious);
  return `<h2>고른 장비 ${items.length}개</h2><div class="scroll" data-scroll="picked">${items.length ? `<dl>${items.map(i => `<dt style="color:${RARITY[i.rarity].color}">${itemName(i)}</dt><dd>${sellPrice(i).toLocaleString()}</dd>`).join('')}</dl>` : `<p>${listSide()}에서 장비를 누르면 여기에 모입니다.</p>`}</div>
    <div class="pay"><span class="what">고른 장비 ${items.length}개</span>${lastSale ? `<span class="note2">${lastSale.items.length}개를 팔아 ${lastSale.gold.toLocaleString()} 골드를 얻었습니다</span><button class="undo" data-act="undo">방금 판 것 되돌리기</button>` : ''}
      ${rare.length ? `<span class="down">희귀 이상이나 강화한 장비가 ${rare.length}개 들어 있습니다</span>` : ''}<span>받을 골드 <b>${gold.toLocaleString()}</b></span>
      <button data-act="sell" class="${sellSure ? 'danger' : ''}" ${items.length ? '' : 'disabled'}>${sellSure ? '정말 팔기' : '팔기'}</button></div>`;
}

function bagTools() {
  return `<h2>제작 재료</h2><div class="bag">${matCards()}</div><h2>강화 재료</h2><div class="bag">${Object.entries(TOOLS).map(([k, t]) => `<div class="item tool" style="border-left-color:${t.color}">${matIcon(k)}<b style="color:${t.color}">${t.name}<small class="many">${save.tools[k]}개</small></b><span>${t.desc}</span><span>${t.cost}</span></div>`).join('')}</div>
    <p>강화 재료는 대장간에서 6강 이상에 도전할 때 켜서 씁니다.</p>`;
}
function bagDetail(it) {
  const owner = ownerOf(it.id);
  const heroes = [...save.party, ...benchIds()].filter(id => canWear(id, it)).map(id => {
    const now = wornBy(save.heroes[id], it.slot), mine = now === it;
    return `<div class="wear"><div><b>${HEROES[id].name} <em>Lv.${save.heroes[id].lv}</em></b>${mine || it.relic ? '' : `<span class="as" style="color:${RARITY[it.rarity].color}">끼면 「${itemName(it, id)}」</span>`}<span>${now ? `지금 ${itemName(now)}` : '비어 있음'}</span>${mine ? '' : `<span class="diff">${diffText(it, now)}</span>`}</div>
      <button data-act="${mine ? 'takeoff' : 'give'}" data-id="${id}" ${mine && (S || !roomToStrip(1)) ? 'disabled' : ''}>${mine ? S ? '착용 중' : roomToStrip(1) ? '벗기' : '가방 가득' : owner !== undefined && now ? '맞바꾸기' : '끼우기'}</button></div>`;
  }).join('');
  return `<div class="name${shine(it.plus)}">${gearIcon(it)}<small>${RARITY[it.rarity].name} ${slotLabel(it)} · ${owner !== undefined ? `${HEROES[owner].name} 착용 중` : '가방에 있음'}</small>
      <h3 style="color:${RARITY[it.rarity].color}">${itemName(it)}</h3><small>${itemText(it)}</small>${uniqueLine(it)}</div>
    <div class="tools"><button data-act="lock" data-id="${it.id}" class="${it.lock ? 'on' : ''}" style="--c:#ffd56a"><b>${it.lock ? '잠김' : '잠그기'}</b><small>${it.lock ? '누르면 풉니다' : '팔거나 분해하지 않게 지킵니다'}</small></button>
      <button data-act="tosell" data-id="${it.id}" style="--c:#ffd56a" ${it.lock || it.relic || owner !== undefined ? 'disabled' : ''}><b>판매하러 가기</b><small>${it.relic ? '하나뿐이라 팔 수 없습니다' : owner !== undefined ? '착용 중이라 팔 수 없습니다' : it.lock ? '잠겨 있습니다' : `${sellPrice(it).toLocaleString()} 골드`}</small></button>
      <button data-act="tomelt" data-id="${it.id}" style="--c:#8fd0ff" ${it.lock || it.relic || owner !== undefined ? 'disabled' : ''}><b>분해하러 가기</b><small>${it.relic ? '하나뿐이라 분해할 수 없습니다' : owner !== undefined ? '착용 중이라 분해할 수 없습니다' : it.lock ? '잠겨 있습니다' : `장비 조각 ${salvageOf(it)}개`}</small></button></div>
    <h2>누구에게 끼울까요?</h2><div class="scroll" data-scroll="wear-${it.id}">${heroes}</div>`;
}
function renderBag() {
  const list = !SLOTS[bagTab] ? [] : save.items.filter(i => i.slot === bagTab).sort((a, b) => itemScore(b) - itemScore(a));
  const it = list.find(i => i.id === bagItem) || list[0];
  const cards = list.map(i => `<button class="item${i === it ? ' on' : ''}${shine(i.plus)}" data-act="look" data-id="${i.id}" style="border-left-color:${RARITY[i.rarity].color}">
    ${gearIcon(i)}<b style="color:${RARITY[i.rarity].color}">${itemName(i)}${i.lock ? '<small class="locked">잠김</small>' : ''}${ownerOf(i.id) !== undefined ? `<small>${HEROES[ownerOf(i.id)].name} 착용 중</small>` : ''}</b><span>${itemText(i)}</span>${uniqueLine(i)}</button>`).join('');
  const count = bagCount();
  redraw(`<header><h1>인벤토리</h1><span class="gold">보유 <b>${save.gold.toLocaleString()}</b> 골드</span><span><kbd>1</kbd>~<kbd>6</kbd> 탭</span>${S ? '<button class="close" data-act="close">원정으로</button>' : closeButton}</header>
    <div class="cols smithy bagview"><section class="hero"><nav class="six">${Object.entries(BAG_TABS).map(([k, label]) => `<button data-act="btab" data-id="${k}" class="${bagTab === k ? 'on' : ''}">${label}</button>`).join('')}</nav>
        ${bagTab === 'sell' ? pickList('팔', i => `${sellPrice(i).toLocaleString()} 골드`) : bagTab === 'melt' ? pickList('분해할', i => `장비 조각 ${salvageOf(i)}`) : `<div class="scroll" data-scroll="inv-${bagTab}">${bagTab === 'tools' ? bagTools() : cards ? `<div class="bag">${cards}</div>` : `<p>아직 얻은 ${SLOTS[bagTab]} 장비가 없습니다.</p>`}</div>`}
        <div class="bar"><b class="${count >= BAG_LIMIT ? 'down' : ''}">가방 ${count} / ${BAG_LIMIT}</b><span>넘치면 희귀 이하에서 약한 것부터 분해됩니다 · 전설 이상은 남깁니다</span></div></section>
      <section class="anvil${bagTab === 'sell' || bagTab === 'melt' ? ' sum' : ''}">${SLOTS[bagTab] ? backButton() : ''}${bagTab === 'sell' ? sellPane() : bagTab === 'melt' ? salvagePane() : bagTab === 'tools' ? `<h2>제작 재료를 얻는 곳</h2><dl><dt>보통 적</dt><dd>${MAT_DROP.foe * 100}%로 1개</dd><dt>정예</dt><dd>${MAT_DROP.elite}개</dd><dt>숨은 방의 보물 상자</dt><dd>${MAT_DROP.chest}개</dd><dt>수호자와 드래곤</dt><dd>${MAT_DROP.chief}개 · 전리품 ${MAT_DROP.trophy}개</dd>${nightOpen() ? `<dt>끝없는 밤을 넘길 때마다</dt><dd>밤이슬 ${DEW.night}개</dd><dt>끝없는 밤 세 번째마다</dt><dd>밤이슬 ${DEW.third}개 더</dd>` : ''}</dl><h2>강화 재료를 얻는 곳</h2><dl><dt>수호자를 쓰러뜨리면</dt><dd>행운석 ${Math.round(DROP_LUCK * 100)}% · 수호석 ${Math.round(DROP_WARD * 100)}%</dd><dt>지역을 처음 되찾으면</dt><dd>수호석 1개</dd>${nightOpen() ? '<dt>끝없는 밤을 넘길 때마다</dt><dd>행운석 1개</dd><dt>끝없는 밤 세 번째마다</dt><dd>수호석 1개</dd><dt>6번째 밤을 처음 넘기면</dt><dd>수호석 2개 더</dd><dt>12번째 밤을 처음 넘기면</dt><dd>수호석 4개 더</dd>' : ''}</dl>` : it ? bagDetail(it) : '<p>보여 줄 장비가 없습니다.</p>'}</section></div>`);
  if (it) bagItem = it.id;
}
