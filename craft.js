'use strict';
// 제작 재료, 분해, 제작 화면. 대장간(progress.js) 안에서 열린다.
// 새 재료는 MATS 에, 새 등급의 제작법은 RECIPES 에 한 줄 추가하면 된다. 가진 재료는 save.mats 에 둔다.

const PARTS_COLOR = '#d8c9a8';
const MATS = { // region: 나오는 지역, slot: 만들 수 있는 부위, kind: region(지역 재료) trophy(수호자 전리품) dew(밤이슬)
  parts: { name: '장비 조각', color: PARTS_COLOR },
  hide:  { name: '들개 가죽',     color: '#d9a066', kind: 'region', region: 0, slot: 'armor' },
  ore:   { name: '푸른 광석',     color: '#6fb7e8', kind: 'region', region: 1, slot: 'weapon' },
  bone:  { name: '묘지 뼛가루',   color: '#e6e0cf', kind: 'region', region: 2, slot: 'charm' },
  scale: { name: '늪 비늘',       color: '#7fcf8a', kind: 'region', region: 3, slot: 'armor' },
  iron:  { name: '검은 쇠',       color: '#9aa3b8', kind: 'region', region: 4, slot: 'weapon' },
  ash:   { name: '식지 않는 재',  color: '#ff8f5a', kind: 'region', region: 5, slot: 'charm' },
  belt:  { name: '두목의 허리띠',     color: '#c98a4b', kind: 'trophy', region: 0, slot: 'armor' },
  tusk:  { name: '오크 대장의 송곳니', color: '#f0e2b8', kind: 'trophy', region: 1, slot: 'weapon' },
  ring:  { name: '리치의 반지',       color: '#a8f0c8', kind: 'trophy', region: 2, slot: 'charm' },
  eye:   { name: '바실리스크의 눈',   color: '#e8e04a', kind: 'trophy', region: 3, slot: 'armor' },
  crest: { name: '기사단장의 문장',   color: '#b8c8f0', kind: 'trophy', region: 4, slot: 'weapon' },
  drake: { name: '용의 비늘',         color: '#ff6a5a', kind: 'trophy', region: 5, slot: 'charm' },
  dew:   { name: '밤이슬',            color: '#a9b8ff', kind: 'dew' },
  shell: { name: '방패 게 껍데기',    color: '#f0a070', kind: 'region', region: 6, slot: 'armor' }, // 여기부터 달온. 그림은 mats2 시트
  wick:  { name: '선장의 초록 등',    color: '#8ff0b0', kind: 'trophy', region: 6, slot: 'weapon' },
  pearl: { name: '뿌연 진주',         color: '#e0dcf8', kind: 'region', region: 7, slot: 'charm' },
  altar: { name: '신전 조각',         color: '#d8d0b8', kind: 'trophy', region: 7, slot: 'armor' },
  cog:   { name: '태엽 톱니',         color: '#e0b860', kind: 'region', region: 8, slot: 'weapon' },
  kiln:  { name: '꺼지지 않는 화로',  color: '#ffae4a', kind: 'trophy', region: 8, slot: 'charm' },
  cover: { name: '금서 가죽',         color: '#d08a68', kind: 'region', region: 9, slot: 'armor' },
  quill: { name: '스핑크스의 날개깃', color: '#f0c050', kind: 'trophy', region: 9, slot: 'weapon' },
  cloud: { name: '먹구름 한 줌',      color: '#a8bce0', kind: 'region', region: 10, slot: 'charm' },
  plume: { name: '그리핀의 폭풍깃',   color: '#7f94e8', kind: 'trophy', region: 10, slot: 'armor' },
  ember: { name: '등대지기의 불씨',   color: '#ffb060', kind: 'region', region: 11, slot: 'weapon' },
  moon:  { name: '고래가 품은 달빛',  color: '#dfeaff', kind: 'trophy', region: 11, slot: 'charm' },
};
const MAT_DROP = { foe: .1, elite: 1, chief: 3, chest: 3, trophy: 1 }; // 보통 적은 확률, 나머지는 개수
const DEW = { night: 1, third: 1 };                            // 밤을 넘길 때마다, 세 번째 밤마다 더
const MAT_KIND = ['region', 'region', 'region', 'trophy', 'dew', 'dew']; // 등급마다 쓰는 재료의 종류
const SALVAGE = [5, 12, 30, 80, 200];                       // 등급마다 분해해서 나오는 장비 조각
// 칸 번호가 만들 등급. gear: 한 등급 아래 장비의 수, mat: MAT_KIND 재료의 수
const RECIPES = [
  { gear: 0, parts: 10, mat: 0, gold: 20 },
  { gear: 0, parts: 20, mat: 4, gold: 60 },
  { gear: 2, parts: 15, mat: 8, gold: 120 },
  { gear: 2, parts: 40, mat: 3, gold: 500 },
  { gear: 2, parts: 100, mat: 8, gold: 2000 },
  { gear: 1, parts: 150, mat: 15, gold: 5000 }, // 여기에 수호자 전리품 세 종류가 더 든다 (relics.js)
];
const CRAFT_ODDS = [1, 1, 1, .6, .4, .25]; // 등급마다 성공 확률. 실패하면 재료 장비는 남고, 나머지 재료의 절반과 골드를 잃는다
const PITY = .1;                            // 실패할 때마다 그 등급의 다음 확률이 오른다. 성공하면 처음으로 돌아간다
const INHERIT_MAX = 5; // 이어받는 강화의 상한. 실패하지 않는 강화의 끝과 같다
const CHARM_MAINS = ['haste', 'leech', 'charge'];

// ── 얻는 곳 ──
function gainMat(k, n, x, y) {
  if (MATS[k].kind === 'region' && Math.random() < starOf('cart')) n++;
  save.mats[k] += n;
  say(x, y, `${MATS[k].name} +${n}`, MATS[k].color, 15);
  persist();
}
const matSeen = k => !(MATS[k].region >= HOME) || !!save.flags.dalon; // 달온에 가기 전에는 그곳의 재료를 보이지 않는다
const regionMat = (region, kind = 'region') => Object.keys(MATS).find(k => MATS[k].region === region && MATS[k].kind === kind);
function dropMats(f, chief) { // 몬스터가 쓰러졌을 때. 갈라져 나온 작은 것은 주지 않는다
  if (f.small) return;
  const n = chief ? MAT_DROP.chief : f.elite ? MAT_DROP.elite : Math.random() < MAT_DROP.foe ? 1 : 0;
  if (n) gainMat(regionMat(S.regionId), n, f.x, f.y - 40);
  if (chief) gainMat(regionMat(S.regionId, 'trophy'), MAT_DROP.trophy, f.x, f.y - 20);
}

// ── 분해 ──
const salvageOf = it => SALVAGE[it.rarity] || 0;
let lastSalvage = null; // 방금 분해한 것. 창을 닫기 전까지 되돌릴 수 있다
function salvagePicked() {
  const items = sellable().filter(i => picked.has(i.id));
  if (!items.length) return;
  if (items.some(precious) && !sellSure) { sellSure = true; return; }
  const parts = items.reduce((sum, i) => sum + salvageOf(i), 0);
  save.items = save.items.filter(i => !items.includes(i));
  save.mats.parts += parts;
  resetSale();
  lastSalvage = { items, parts };
  sfx('forge');
}
function undoSalvage() {
  if (!lastSalvage || save.mats.parts < lastSalvage.parts) return;
  save.mats.parts -= lastSalvage.parts; save.items.push(...lastSalvage.items);
  resetSale();
}
function salvagePane() {
  const items = sellable().filter(i => picked.has(i.id)), parts = items.reduce((sum, i) => sum + salvageOf(i), 0), rare = items.filter(precious);
  return `<h2>고른 장비 ${items.length}개</h2><div class="scroll" data-scroll="picked">${items.length ? `<dl>${items.map(i => `<dt style="color:${RARITY[i.rarity].color}">${itemName(i)}</dt><dd>${salvageOf(i)}</dd>`).join('')}</dl>` : `<p>${listSide()}에서 장비를 누르면 여기에 모입니다.</p>`}</div>
    <div class="pay"><span class="what">고른 장비 ${items.length}개</span>${lastSalvage ? `<span class="note2">${lastSalvage.items.length}개를 분해해 장비 조각 ${lastSalvage.parts}개를 얻었습니다</span><button class="undo" data-act="unsalvage" ${save.mats.parts < lastSalvage.parts ? 'disabled' : ''}>방금 분해한 것 되돌리기</button>` : ''}
      ${rare.length ? `<span class="down">희귀 이상이나 강화한 장비가 ${rare.length}개 들어 있습니다</span>` : ''}<span>받을 장비 조각 <b>${parts}</b> · 지금 ${save.mats.parts}개</span>
      <button data-act="salvage" class="${sellSure ? 'danger' : ''}" ${items.length ? '' : 'disabled'}>${sellSure ? '정말 분해하기' : '분해하기'}</button></div>`;
}

// ── 제작 ──
const craft = { who: null, rarity: 0, slot: 'weapon', main: 'haste', extra: 'hp', mat: null, relic: null, use: new Set(), sure: false, done: null, fail: null };
function resetCraft() { craft.use.clear(); craft.sure = false; craft.done = craft.fail = null; lastSalvage = null; }
// 완성품의 레벨은 지금까지 도달한 곳을 따른다. 재료 장비의 레벨이 더 높으면 그것을 따른다
function craftLevel(used = []) {
  const region = Math.max(1, ...REGIONS.map((r, i) => save.cleared[i] ? r.level : 1), ...used.map(i => i.level));
  return Math.min(topLevel(), save.nightBest ? Math.max(region, nightLevel(save.nightBest)) : region);
}
const MYTH = 4;
const merging = () => craft.rarity === MYTH; // 신화는 같은 부위의 전설 둘을 합친다
const fodder = () => sellable().filter(i => i.rarity === craft.rarity - 1 && (craft.rarity < MYTH || i.slot === craft.slot)); // 재료로 쓸 수 있는 장비
const fodderUsed = () => { const list = fodder(); return [...craft.use].map(id => list.find(i => i.id === id)).filter(Boolean); }; // 고른 순서대로
const clashes = (i, used) => merging() && used.some(u => u !== i && u.unique === i.unique); // 같은 전설 효과끼리는 합칠 수 없다
const inheritPlus = items => Math.min(INHERIT_MAX, Math.max(0, ...items.map(i => (i.plus || 0) - 1)));
const mightOf = (rarity, plus) => POWER[rarity] * plusScale({ plus });
// 고른 것을 앞뒤가 맞게 다듬는다: 부위에 맞는 재료, 주 능력치와 다른 보조 능력치
function settleCraft() {
  if (!save.heroes[craft.who]) craft.who = save.party[0];
  const relic = relicNow();
  if (relic) craft.slot = relic.slot;
  const mats = Object.keys(MATS).filter(k => matSeen(k) && MATS[k].kind === MAT_KIND[craft.rarity] && (!MATS[k].slot || MATS[k].slot === craft.slot));
  if (!mats.includes(craft.mat)) craft.mat = mats.reduce((a, b) => save.mats[b] > save.mats[a] ? b : a);
  const main = mainOf(craft.slot, craft.main);
  if (craft.extra === main) craft.extra = extraOf(main);
  const ids = new Set(fodder().map(i => i.id));
  for (const id of craft.use) if (!ids.has(id)) craft.use.delete(id);
  return { mats, main };
}
// 유일을 만들 때 고른 것. 고르지 않았으면 찾은 제작법부터
const relicNow = () => craft.rarity === RELIC ? relicsFor(craft.who).find(r => r.id === craft.relic) || relicsFor(craft.who).find(r => relicKnown(r) && !relicOwned(r)) || relicsFor(craft.who)[0] : null;
const relicReady = () => { const r = relicNow(); return !r || (relicKnown(r) && !relicOwned(r)); };
// 드는 재료와 개수. 장비와 골드는 뺀다
function matCosts() {
  const r = RECIPES[craft.rarity], relic = relicNow();
  return [['parts', r.parts], ...(r.mat ? [[craft.mat, r.mat]] : []), ...(relic ? relic.trophies.map(k => [k, RELIC_TROPHIES]) : [])];
}
const matFrom = m => !m.kind ? '장비를 분해하면 나온다' : m.kind === 'dew' ? (nightOpen() ? '끝없는 밤을 넘기면 얻는다' : '아직 알 수 없는 곳') : unlocked(m.region) ? `${REGIONS[m.region].name}${m.kind === 'trophy' ? '의 주인' : ''}` : '아직 가지 못한 지역';
const freeChoice = () => craft.rarity >= 2; // 희귀부터는 능력치를 직접 고른다
function craftNeeds() {
  const r = RECIPES[craft.rarity], needs = matCosts().map(([k, n]) => [`${matIcon(k)}${MATS[k].name}`, save.mats[k], n, MATS[k].color, matFrom(MATS[k])]);
  if (r.gear) needs.push([`${RARITY[craft.rarity - 1].name} 장비`, fodderUsed().length, r.gear, RARITY[craft.rarity - 1].color, `${listSide()}에서 고른다`]);
  needs.push(['골드', save.gold, r.gold, '#ffd56a', '']);
  return needs;
}
const craftRoom = () => RECIPES[craft.rarity].gear > 0 || bagCount() < BAG_LIMIT; // 가방이 가득하면 만든 것이 곧바로 분해될 수 있다
function weakened() { // 이어받는 강화가 줄어 재료보다 약해지는가
  const used = fodderUsed();
  return used.length > 0 && mightOf(craft.rarity, inheritPlus(used)) < Math.max(...used.map(i => mightOf(i.rarity, i.plus)));
}
const craftOdds = rarity => Math.min(1, Math.round((CRAFT_ODDS[rarity] + PITY * (save.craftFails[rarity] || 0)) * 100) / 100);
// 결과는 누르는 순간 정해 저장하고, 연출을 보여 준 뒤에 알린다
function craftItem() {
  if (striking) return;
  const { main } = settleCraft(), r = RECIPES[craft.rarity], used = fodderUsed();
  if (craftNeeds().some(([, have, need]) => have < need) || used.length !== r.gear || used.some(i => clashes(i, used)) || !craftRoom() || !relicReady()) return;
  if (weakened() && !craft.sure) { craft.sure = true; return; }
  const { rarity, slot } = craft, relic = relicNow(), costs = matCosts(), ok = Math.random() < craftOdds(rarity), lose = n => ok ? n : Math.ceil(n / 2);
  const lost = [...costs.map(([k, n]) => `${MATS[k].name} ${lose(n)}개`), `${r.gold.toLocaleString()} 골드`];
  for (const [k, n] of costs) save.mats[k] -= lose(n);
  save.gold -= r.gold;
  if (relic) craft.relic = relic.id; // 만든 뒤에도 그것을 고른 채로 둔다
  let it = null;
  if (ok) {
    it = makeItem(craftLevel(used), 0, { rarity, slot, for: craft.who, ...(freeChoice() && { main, extra: craft.extra }), ...(merging() && { effects: used.map(i => i.unique) }), ...(relic && { effects: [...used[0].effects], relic: relic.id }) });
    const plus = inheritPlus(used);
    if (plus) it.plus = plus;
    save.items = save.items.filter(i => !used.includes(i));
    addItem(it);
    delete save.craftFails[rarity];
  } else save.craftFails[rarity] = (save.craftFails[rarity] || 0) + 1;
  persist();
  striking = true;
  if (slim.matches) { sides(); campEl.scrollTop = 0; } // 좁은 화면에서는 모루만 남긴다
  showForging({ rarity, slot, who: craft.who, relic: relic?.id, pair: merging() ? used.map(i => RARITY[i.rarity].color) : relic && [RARITY[MYTH].color, ...relic.trophies.map(k => MATS[k].color)], motes: [...costs.map(([k]) => MATS[k].color), r.gear ? RARITY[rarity - 1].color : '#ffd56a'] }, () => {
    striking = false;
    craft.sure = false;
    if (campEl.hidden || panel !== 'forge' || forgeMode !== 'craft') { if (V) toast(ok ? `${itemName(it)} 완성!` : `${RARITY[rarity].name} 제작 실패. 재료 장비는 무사하다`); return; }
    if (ok) { craft.use.clear(); craft.done = it; } else craft.fail = { rarity, lost };
    renderForge();
    showForged(rarity, ok, relic?.name);
    sfx(!ok ? 'boom' : rarity >= RARE ? 'level' : 'bless');
  });
}

const choice = (act, list, now, label) => `<div class="picks">${list.map(k => `<button data-act="${act}" data-id="${k}" class="${String(k) === String(now) ? 'on' : ''}" aria-pressed="${String(k) === String(now)}">${label(k)}</button>`).join('')}</div>`;
const FOLD = 5;
function craftForm() {
  const { mats, main } = settleCraft(), r = RECIPES[craft.rarity], list = fodder(), full = craft.use.size >= r.gear, used = fodderUsed(), relic = relicNow();
  const few = slim.matches && !othersOpen ? list.filter((i, n) => n < FOLD || craft.use.has(i.id)) : list; // 좁은 화면에서는 접어 둔다
  return `<div class="scroll" data-scroll="craft">
    <h2>직업 선택 <small>${relic ? '그 직업만 끼는 무기가 맨 앞에 나옵니다' : '다른 동료도 낄 수 있습니다'}</small></h2><div class="strip" data-scroll="craft-who">${choice('cwho', [...save.party, ...benchIds()], craft.who, id => `${icon('weapon', +id, '#5a606c')}${HEROES[id].name}${RELICS.some(r => r.who === +id && relicKnown(r) && save.recipes[r.id] !== 'seen') ? ' <small class="up">새 제작법</small>' : ''}`)}</div>
    <h2>등급</h2>${choice('cgrade', RECIPES.map((_, i) => i), craft.rarity, i => `<span style="color:${RARITY[i].color}">${RARITY[i].name}</span>`)}
    ${relic ? relicCards(relic) : `<h2>부위</h2>${choice('cslot', Object.keys(SLOTS), craft.slot, k => `${icon(k, +craft.who, '#5a606c')}${HEROES[craft.who].wear[k] || SLOTS[k]} <small>${SLOTS[k]}</small>`)}`}
    ${freeChoice() && craft.slot === 'charm' ? `<h2>주 능력치</h2>${choice('cmain', CHARM_MAINS, main, k => STAT_NAME[k])}` : ''}
    ${freeChoice() ? `<h2>보조 능력치</h2>${choice('cextra', Object.keys(STAT_NAME).filter(k => k !== main), craft.extra, k => STAT_NAME[k])}` : ''}
    ${r.mat && mats.length > 1 ? `<h2>${craft.rarity === LEGEND ? '수호자 전리품' : '지역 재료'} <small>이 가운데 하나만 씁니다</small></h2>${choice('cmat', mats, craft.mat, k => `${matIcon(k)}<span style="color:${MATS[k].color}">${MATS[k].name}</span> ${save.mats[k]}개`)}` : ''}
    ${r.gear ? `<div class="bar"><b>재료로 쓸 ${RARITY[craft.rarity - 1].name} 장비 ${craft.use.size} / ${r.gear}</b><span>${relic ? '같은 부위의 신화 하나 · 효과 둘이 이어집니다' : merging() ? '전설 효과가 서로 다른 둘' : '부위는 상관없습니다'}</span>${list.length >= r.gear ? '<button data-act="cauto">약한 것부터 고르기</button>' : ''}</div>
      ${list.length ? `<div class="bag">${few.map(i => { const on = craft.use.has(i.id); return `<button class="item${on ? ' on' : ''}${shine(i.plus)}" data-act="cuse" data-id="${i.id}" aria-pressed="${on}" ${!on && (full || clashes(i, used)) ? 'disabled' : ''} style="border-left-color:${RARITY[i.rarity].color}">
        ${gearIcon(i)}<b style="color:${RARITY[i.rarity].color}">${on ? '✓ ' : ''}${itemName(i)}</b><span>${SLOTS[i.slot]} · ${itemText(i)}</span>${uniqueLine(i)}</button>`; }).join('')}</div>${few.length < list.length ? `<div class="bar"><button data-act="others">${list.length - few.length}개 더 보기</button></div>` : ''}` : `<p>가방에 ${RARITY[craft.rarity - 1].name} ${craft.rarity >= MYTH ? SLOTS[craft.slot] : '장비'}${craft.rarity >= MYTH && craft.slot !== 'weapon' ? '이' : '가'} 없습니다. 착용 중이거나 잠근 장비는 나오지 않습니다.</p>`}` : ''}</div>`;
}
function relicCards(now) { // 아직 못 찾은 제작법은 이름을 숨기고 실마리만 보여 준다
  return `<h2>유일 장비 <small>종류마다 하나만 만들 수 있습니다</small></h2><div class="bag">${relicsFor(craft.who).map(r => { const known = relicKnown(r), fresh = known && save.recipes[r.id] !== 'seen';
    return `<button class="item${r === now ? ' on' : ''}" data-act="crelic" data-id="${r.id}" aria-pressed="${r === now}" style="border-left-color:${known ? RARITY[RELIC].color : '#5a606c'}">${known ? gearIcon({ slot: r.slot, rarity: RELIC, relic: r.id }, null) : '<x-icon class="veil" aria-hidden="true">?</x-icon>'}<b style="color:${known ? RARITY[RELIC].color : '#8f95a1'}">${known ? r.name : '???'}<small>${relicOwned(r) ? '가지고 있음' : fresh ? '새 제작법' : slotLabel({ slot: r.slot, relic: r.id })}</small></b><span>${known ? effectText(r.fx) : relicHint(r)}</span></button>`; }).join('')}</div>`;
}
const relicHint = r => r.open() ? `${r.how} (${Math.min(r.need, r.count())} / ${r.need})` : '아직 알 수 없는 이야기';
function craftPane() {
  const it = craft.done;
  if (it) { const hero = HEROES[craft.who].name, now = wornBy(save.heroes[craft.who], it.slot), worn = now === it; return `<div class="lost made">${gearIcon(it)}<small>완성</small><h3 style="color:${RARITY[it.rarity].color}">${itemName(it)}</h3><p>${SLOTS[it.slot]} · Lv.${it.level}<br>${itemText(it)}</p>${uniqueLine(it)}${worn ? '' : `<p>지금 ${hero}: ${now ? itemName(now) : '비어 있음'}</p><p class="diff">${diffText(it, now)}</p>`}</div>
    <div class="pay"><button data-act="putit" ${worn ? 'disabled' : ''}>${worn ? `${hero} 착용 중` : `${hero}에게 끼우기`}</button>${relicOf(it)?.who === undefined ? '<button class="undo" data-act="wearit">다른 동료에게 끼우기</button>' : ''}<button class="undo" data-act="again">계속 만들기</button></div>`; }
  if (craft.fail) return `<div class="lost made"><small class="down">제작 실패</small><h3>모양이 잡히기 전에 식어 버렸다</h3><p>재료로 고른 장비는 무사합니다.<br>잃은 것: ${craft.fail.lost.join(' · ')}</p><p class="up">다음 성공 확률 ${Math.round(craftOdds(craft.fail.rarity) * 100)}%</p></div>
    <div class="pay"><button data-act="again">다시 준비하기</button></div>`;
  const relic = relicNow();
  if (relic && !relicKnown(relic)) return `<div class="lost made"><small>${slotLabel({ slot: relic.slot, relic: relic.id })} · 아직 찾지 못한 제작법</small><h3>???</h3><p>${relic.open() ? relic.how : '아직 알 수 없는 이야기입니다.'}</p>${relic.open() ? `<p class="up">${Math.min(relic.need, relic.count())} / ${relic.need}</p>` : ''}</div>`;
  if (relic && relicOwned(relic)) return `<div class="lost made">${gearIcon({ slot: relic.slot, rarity: RELIC, relic: relic.id }, null)}<small>이미 가지고 있습니다</small><h3 style="color:${RARITY[RELIC].color}">${relic.name}</h3><p>${effectText(relic.fx)}</p><p>유일 장비는 세상에 하나뿐입니다.</p></div>`;
  if (relic) sawRecipe(relic);
  const { main } = settleCraft(), r = RECIPES[craft.rarity], odds = craftOdds(craft.rarity), bonus = odds - CRAFT_ODDS[craft.rarity], level = craftLevel(fodderUsed()), color = RARITY[craft.rarity].color, plus = inheritPlus(fodderUsed());
  const used = fodderUsed();
  const gift = craft.rarity === LEGEND ? `<h2>전설 효과 <small>이 가운데 하나가 붙습니다</small></h2>${uniquePool(craft.slot).map(i => `<em class="uniq">✦ ${UNIQUES[i][1]} — ${effectText(UNIQUES[i][2])}</em>`).join('')}`
    : relic ? `<h2>유일 효과</h2><em class="uniq relic">❖ ${effectText(relic.fx)}</em><h2>전설 효과 <small>신화에서 이어받습니다</small></h2>${used.map(uniqueLine).join('') || `<p class="note">${listSide()}에서 재료로 쓸 신화 장비를 고르면 보입니다.</p>`}`
    : merging() ? `<h2>전설 효과 <small>둘 다 이어받습니다</small></h2>${used.map(uniqueLine).join('') || `<p class="note">${listSide()}에서 전설 장비 둘을 고르면 보입니다. 이름은 먼저 고른 쪽을 따릅니다.</p>`}` : '';
  const needs = craftNeeds(), ready = needs.every(([, have, need]) => have >= need), room = craftRoom(), weak = weakened();
  const mains = craft.slot === 'charm' && !freeChoice() ? CHARM_MAINS : [main], shown = { plus };
  const line = stats => Object.entries(stats).map(([k, v]) => `<dt>${STAT_NAME[k]}</dt><dd><b class="up">+${pct(v * plusScale(shown))}</b></dd>`).join('');
  const now = wornBy(save.heroes[craft.who], craft.slot);
  const made = mains.map(m => itemStats(level, craft.rarity, m, freeChoice() ? craft.extra : extraOf(m)));
  const title = `${craft.rarity === LEGEND || (merging() && !used[0]) ? `${RARITY[craft.rarity].name} ${HEROES[craft.who].wear[craft.slot] || SLOTS[craft.slot]}` : gearName({ rarity: craft.rarity, slot: craft.slot, effects: used.map(i => i.unique), relic: relic?.id }, craft.who)}${plus ? ` +${plus}` : ''}`;
  return `<div class="name">${gearIcon({ slot: craft.slot, rarity: craft.rarity, relic: relic?.id }, craft.who)}<small>${RARITY[craft.rarity].name} ${slotLabel({ slot: craft.slot, relic: relic?.id })} · Lv.${level}</small><h3 style="color:${color}">${title}</h3></div>
    <div class="scroll" data-scroll="craft-made"><h2>${made.length > 1 ? '능력치 <small>셋 중 하나가 나옵니다</small>' : '능력치'}</h2>${made.map(s => `<dl>${line(s)}</dl>`).join('')}
      ${made.length > 1 ? '' : `<p class="diff">지금 ${HEROES[craft.who].name}${now ? `의 ${itemName(now)}` : ': 비어 있음'}${now ? '보다' : ''} ${diffText({ stats: made[0], plus }, now)}</p>`}
      ${gift}${plus ? `<p class="note">재료의 강화를 이어받아 +${plus}로 시작합니다.</p>` : ''}
      <h2>재료</h2><dl class="needs">${needs.map(([name, have, need, c, from]) => `<dt><span style="color:${c}">${name}</span>${have < need && from ? `<small>${from}</small>` : ''}</dt><dd class="${have < need ? 'down' : ''}">${have.toLocaleString()} / ${need.toLocaleString()}</dd>`).join('')}</dl></div>
    <div class="pay"><span class="what" style="color:${color}">${title}</span><span class="odds">성공 확률 <b class="${odds < 1 ? 'down' : 'up'}">${Math.round(odds * 100)}%</b>${bonus > .001 ? ` <i class="up">(실패 보정 +${Math.round(bonus * 100)}%p)</i>` : ''}</span>${!room ? `<span class="down">가방이 가득 찼습니다. 먼저 자리를 비우세요</span>` : weak ? '<span class="down">강화는 최대 +5까지만 이어받아, 재료로 쓴 장비보다 약해집니다</span>' : `<span>${odds < 1 ? '실패해도 재료 장비는 남습니다 · 나머지 재료의 절반과 골드를 잃습니다' : '실패하지 않습니다'}</span>`}${ready ? '' : `<span class="what down">부족: ${needs.filter(([, have, need]) => have < need).map(([name, have, need]) => `${name} ${have.toLocaleString()} / ${need.toLocaleString()}`).join(' · ')}</span>`}
      <button data-act="craft" class="${craft.sure ? 'danger' : ''}" ${ready && room ? '' : 'disabled'}>${craft.sure ? '약해져도 만들기' : '만들기'}</button></div>`;
}

// ── 누른 단추 ──
function craftAct(act, id) { // 제작·분해의 단추면 처리하고 true
  const pick = (k, v) => { craft[k] = v; craft.sure = false; craft.done = craft.fail = null; };
  if (act === 'mode') setForgeMode(id);
  else if (act === 'cgrade') { pick('rarity', +id); craft.use.clear(); }
  else if (act === 'cwho') pick('who', +id);
  else if (act === 'cslot') pick('slot', id);
  else if (act === 'crelic') { pick('relic', id); craft.use.clear(); }
  else if (act === 'cmain') pick('main', id);
  else if (act === 'cextra') pick('extra', id);
  else if (act === 'cmat') pick('mat', id);
  else if (act === 'cuse') { pick('done', null); if (!craft.use.delete(+id)) craft.use.add(+id); }
  else if (act === 'cauto') { pick('done', null); 
    const take = [];
    for (const i of fodder().sort((a, b) => (a.plus || 0) - (b.plus || 0) || itemScore(a) - itemScore(b))) if (take.length < RECIPES[craft.rarity].gear && !clashes(i, take)) take.push(i);
    craft.use = new Set(take.map(i => i.id));
  }
  else if (act === 'craft') craftItem();
  else if (act === 'again') craft.done = craft.fail = null;
  else if (act === 'putit') { equip(craft.who, craft.done.id); sfx('ui'); }
  else if (act === 'wearit') { const it = craft.done; openPanel('bag'); goBagTab(it.slot); bagItem = it.id; }
  else if (act === 'salvage') salvagePicked();
  else if (act === 'unsalvage') undoSalvage();
  else return false;
  return true;
}
const FORGE_MODES = { forge: '강화', craft: '제작', salvage: '분해' };
let forgeMode = 'forge';
function setForgeMode(mode) { forgeMode = mode; forgeArmed = forgeLost = null; forgeNote = ''; resetSale(); resetCraft(); }
const forgeHead = hint => `<header><h1>대장간</h1><span class="gold">보유 <b>${save.gold.toLocaleString()}</b> 골드</span><span>${hint}</span>${bagButton}${closeButton}</header>
  <nav class="modes" aria-label="대장간에서 할 일">${Object.entries(FORGE_MODES).map(([k, label]) => `<button data-act="mode" data-id="${k}" class="${forgeMode === k ? 'on' : ''}">${label}</button>`).join('')}<span><kbd>Q</kbd> <kbd>E</kbd></span></nav>`;
function renderCraft() {
  redraw(`${forgeHead('<kbd>1</kbd>~<kbd>6</kbd> 등급')}<div class="cols smithy"><section class="hero">${craftForm()}</section><section class="anvil${craft.done ? ' struck' : ''}">${craftPane()}</section></div>`);
}
function renderSalvage() {
  redraw(`${forgeHead('')}<div class="cols smithy"><section class="hero">${pickList('분해할', i => `장비 조각 ${salvageOf(i)}`)}</section><section class="anvil sum">${salvagePane()}</section></div>`);
}
// 재료 탭에 보이는 목록
const matCards = () => Object.entries(MATS).filter(([k]) => matSeen(k)).map(([k, m]) => `<div class="item tool" style="border-left-color:${m.color}">${matIcon(k)}<b style="color:${m.color}">${m.name}<small class="many">${save.mats[k]}개</small></b>
  <span>${m.kind === 'dew' ? '신화 장비를 만드는 재료' : m.slot ? `${m.kind === 'trophy' ? '전설 ' : ''}${SLOTS[m.slot]}${objectOf(SLOTS[m.slot])} 만드는 ${m.kind === 'trophy' ? '수호자 전리품' : '지역 재료'}` : '모든 장비를 만들 때 쓴다'}</span><span>${m.kind === 'dew' ? (nightOpen() ? '끝없는 밤을 넘기면 얻는다' : '아직 알 수 없는 곳에서 나온다') : m.slot ? (unlocked(m.region) ? `${REGIONS[m.region].name}${m.kind === 'trophy' ? '의 주인이 떨어뜨린다' : '에서 나온다'}` : '아직 가지 못한 지역에서 나온다') : '대장간에서 장비를 분해하면 나온다'}</span></div>`).join('');
