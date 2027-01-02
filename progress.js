'use strict';
// 성장(레벨·스킬·장비·동료)과 저장, 지역 사이의 야영지 화면.

const SAVE_KEY = 'lantern-save-v1';
const BASE_LEVEL = 30, FAR_LEVEL = 60;   // 최고 레벨. 달온에 닿으면 뒤의 것으로 풀린다
const topLevel = () => save?.flags?.dalon ? FAR_LEVEL : BASE_LEVEL;
const SKILL_LEVEL = [1, 3, 6];   // 기술이 열리는 레벨
const MAX_RANK = 5;
const STARTERS = [0, 1, 2, 3];   // 처음 고를 수 있는 캐릭터
const SLOTS = { weapon: '무기', armor: '갑옷', charm: '부적' };
const RARITY = [{ name: '일반', color: '#cfd3dc' }, { name: '고급', color: '#6ab8ff' }, { name: '희귀', color: '#b98cff' }, { name: '전설', color: '#ffb14a' }, { name: '신화', color: '#ff5f6e' }, { name: '유일', color: '#fff0a8' }];
const RARE = 2, LEGEND = 3;                 // 이 등급부터 팔거나 분해할 때 한 번 더 묻는다 / 전설 효과가 붙는다
const POWER = [1, 1.7, 2, 2.4, 2.8, 3.2];   // 등급마다 능력치 배율
const WORTH = [1, 2, 2.5, 3, 3.5, 4];       // 등급마다 강화비와 판매가 배율
const DROP_RATE = [[LEGEND, .08], [RARE, .10], [1, .20]]; // 나머지는 일반. 신화와 유일은 떨어지지 않는다
const STAT_NAME = { atk: '공격력', hp: '체력', haste: '기술 가속', leech: '흡혈', charge: '필살기 충전' };

let save = null;
let detail = 0;                  // 야영지에서 자세히 보는 영웅
let panel = 'camp';              // camp(정비) map(지도) forge(대장간) bag(인벤토리, bag.js)
let tab = 'gear';                // 정비 화면의 탭: gear skill trait star
let slotOpen = 'weapon';         // 장비 탭에서 고르는 칸
let forgeTab = 'party', forgeItem = null; // 대장간의 탭과 고른 장비
const FORGE_TABS = { party: '출전 동료', bench: '대기 동료', bag: '가방' };
let swapping = null;             // 자리가 꽉 찼을 때 출전시키려는 동료
let forgeArmed = null, forgeLost = null, forgeNote = '', striking = false; // 파괴 위험을 확인한 장비, 방금 부서진 장비, 두드리는 중
// 강화 성공 확률. 칸 번호가 지금 강화 수치다. 1보다 작은 단계는 실패하면 장비가 사라진다
const ODDS = [1, 1, 1, 1, 1, .8, .65, .5, .35];
// 표 뒤로는 끝없이 이어지며 한 단계마다 확률이 0.8배로 줄어든다 (최저 1%)
const oddsAt = plus => ODDS[plus] ?? Math.max(.01, Math.round(ODDS[ODDS.length - 1] * Math.pow(.8, plus - ODDS.length + 1) * 100) / 100);
const PIPS = 9;
const GLEAM = { 7: ['#ff8a2a', '주황빛'], 8: ['#3fa0ff', '파란빛'], 9: ['#b45cff', '보랏빛'] }; // 이 강화 수치부터 빛이 난다. 9강 위로는 계속 보랏빛
const gleamAt = plus => GLEAM[Math.min(9, plus || 0)];

const xpNeed = lv => Math.round((30 + 25 * Math.pow(lv - 1, 1.6)) * (lv < BASE_LEVEL ? 1 : 4)); // 난이도 조절: 달온에서 오르는 레벨은 네 배가 든다
const newRecord = lv => ({ lv, xp: 0, spent: [0, 0, 0], traits: [null, null, null], gear: {} });
const persist = () => { if (save) save.at = Date.now(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* 저장 불가 환경 */ } };
function loadSave() {
  try { save = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { save = null; }
  if (save) { upgradeSave(); detail = save.party[0]; }
}
// 예전 저장에 없는 항목을 채운다. 이미 지역을 깬 사람은 촌장을 만난 것으로 본다
function upgradeSave() {
  save.gold ??= 0; save.quests ??= {}; save.bounties ??= 0;
  save.night ??= null; // 이어 할 끝없는 밤
  save.tools = { ...Object.fromEntries(Object.keys(TOOLS).map(k => [k, 0])), ...save.tools }; save.nightBest ??= 0; // 강화 재료와 가장 깊이 넘긴 밤
  save.flags ??= { met: !!save.cleared[0] };
  for (const rec of Object.values(save.heroes)) rec.traits ??= [null, null, null];
  save.mats = { ...Object.fromEntries(Object.keys(MATS).map(k => [k, 0])), ...save.mats }; // 제작 재료
  save.recipes ??= {}; save.deeds ??= { dragon: save.cleared[5] ? 1 : 0, chest: 0 }; save.deeds.chiefs ??= {}; // 찾은 유일 제작법과 그 실마리
  save.star ??= { lv: 0, xp: 0, spent: {} }; // 별빛 레벨
  save.craftFails ??= {}; // 등급마다 이어서 실패한 횟수
  if (!save.sixGrades) { // 등급이 셋이던 저장을 한 번만 바꾼다: 낡은→일반, 빼어난→고급, 전설의→전설
    for (const it of save.items) if (it.rarity === 2) it.rarity = LEGEND;
    save.sixGrades = true;
  }
  for (const it of save.items) if (it.rarity === LEGEND && it.unique === undefined) it.unique = pickUnique(it.slot); // 예전 전설 장비에도 전설 효과를 준다
  save.stats ??= { time: 0, kills: 0, falls: 0 };
}
function newSave(starter) {
  save = { heroes: { [starter]: newRecord(1) }, party: [starter], items: [], cleared: [], offer: null, nextId: 1 };
  upgradeSave();
  detail = starter; away.bank = 0; // 새로 시작한 이야기에 지난 보상이 섞이지 않게
  persist();
}

const rankOf = (rec, n) => rec.lv >= SKILL_LEVEL[n] ? 1 + rec.spent[n] : 0;
const pointsLeft = rec => rec.lv - 1 - rec.spent.reduce((a, b) => a + b, 0);

// 레벨과 장비를 합친 전투 수치
function statsOf(id) {
  const def = HEROES[id], rec = save.heroes[id];
  const gear = { atk: 0, hp: 0, haste: 0, leech: 0, charge: 0 };
  for (const itemId of Object.values(rec.gear)) {
    const it = save.items.find(i => i.id === itemId);
    if (it) for (const k in it.stats) gear[k] += it.stats[k] * plusScale(it);
  }
  gear.haste += starOf('glass'); gear.charge += starOf('torch');
  const grow = 1 + .1 * (rec.lv - 1);
  return { lv: rec.lv, gear, max: Math.round(def.hp * grow * (1 + gear.hp) * (1 + starOf('shield'))), atk: def.atk * grow * (1 + gear.atk) * (1 + starOf('sword')),
    ranks: [0, 1, 2].map(n => rankOf(rec, n)), mods: modsOf(id) };
}

// 원정대는 전부, 대기 중인 동료는 절반의 경험치를 받는다. 레벨이 오른 영웅 목록을 돌려준다.
function gainXp(amount, starScale = 1) { // starScale: 별빛으로 바뀔 때만 곱하는 보정
  const ups = [], shone = gainStar(amount * starScale);
  for (const id in save.heroes) {
    const rec = save.heroes[id];
    if (rec.lv >= topLevel()) continue;
    rec.xp += amount * (save.party.includes(+id) ? 1 : .5);
    let gained = 0;
    while (rec.lv < topLevel() && rec.xp >= xpNeed(rec.lv)) { rec.xp -= xpNeed(rec.lv); rec.lv++; gained++; }
    if (gained) ups.push({ id: +id, lv: rec.lv, unlocked: [0, 1, 2].filter(n => SKILL_LEVEL[n] > rec.lv - gained && SKILL_LEVEL[n] <= rec.lv) });
  }
  if (ups.length || shone) persist();
  return ups;
}

const mainOf = (slot, charm) => slot === 'weapon' ? 'atk' : slot === 'armor' ? 'hp' : charm;
const extraOf = main => main === 'atk' ? 'hp' : 'atk'; // 따로 고르지 않았을 때의 보조 능력치
function itemStats(level, rarity, main, extra) {
  const power = POWER[rarity] * (1 + level * .08), round = v => Math.round(v * 100) / 100;
  const base = { atk: .06, hp: .08, haste: .04, leech: .012, charge: .1 };
  const stats = { [main]: round(base[main] * power) };
  if (rarity) stats[extra] = round(base[extra] * power * .5);
  return stats;
}
function rollRarity() {
  let roll = Math.random();
  for (const [rarity, rate] of DROP_RATE) if ((roll -= rate) < 0) return rarity;
  return 0;
}
// fix: 제작할 때 정해진 것 { rarity, slot, main, extra, effects, relic, for }. 없는 것은 무작위로 정한다
function makeItem(level, minRarity = 0, fix = {}) {
  level = Math.min(topLevel(), level);
  const rarity = fix.rarity ?? Math.max(minRarity, rollRarity());
  const slot = fix.slot ?? Object.keys(SLOTS)[(Math.random() * 3) | 0];
  const main = fix.main ?? mainOf(slot, CHARM_MAINS[(Math.random() * 3) | 0]);
  const stats = itemStats(level, rarity, main, fix.extra ?? extraOf(main));
  const it = { id: save.nextId++, slot, rarity, level, stats };
  if (rarity === LEGEND) it.unique = pickUnique(slot);
  if (fix.effects) it.effects = fix.effects;
  if (fix.relic) it.relic = fix.relic;
  if (fix.for !== undefined) it.for = fix.for;
  return it;
}
const plusScale = it => 1 + .12 * (it.plus || 0);
const itemScore = it => 3 * (effectIds(it).length + !!it.relic) + plusScale(it) * Object.entries(it.stats).reduce((a, [k, v]) => a + v * { atk: 10, hp: 8, haste: 12, leech: 40, charge: 5 }[k], 0);
const gleamOf = id => Math.max(0, ...Object.values(save?.heroes[id]?.gear || {}).map(g => save.items.find(i => i.id === g)?.plus || 0)); // 낀 장비 중 가장 높은 강화 수치
const ownerOf = itemId => Object.keys(save.heroes).find(id => Object.values(save.heroes[id].gear).includes(itemId));

function addItem(it) {
  tallyItem(it);
  save.items.push(it);
  // 가방이 넘치면 안 쓰는 것 중 가장 약한 것을 분해한다. 희귀는 나중에. 전설 이상, 강화한 것, 잠근 것은 한도를 넘어도 남긴다
  while (bagCount() > BAG_LIMIT) {
    const worst = sellable().filter(i => i.rarity < LEGEND && !i.plus).sort((a, b) => (a.rarity >= RARE) - (b.rarity >= RARE) || itemScore(a) - itemScore(b))[0];
    if (!worst) break;
    save.mats.parts += salvageOf(worst);
    save.items.splice(save.items.indexOf(worst), 1);
    tallyMelt(worst);
  }
  persist();
}
function equip(heroId, itemId) {
  const it = save.items.find(i => i.id === itemId);
  if (!canWear(heroId, it)) return;
  const mine = save.heroes[heroId].gear[it.slot];
  for (const [id, rec] of Object.entries(save.heroes)) if (rec.gear[it.slot] === itemId) { // 남이 끼던 것이면 쓰던 것과 맞바꾼다
    if (mine && canWear(id, save.items.find(i => i.id === mine))) rec.gear[it.slot] = mine; else delete rec.gear[it.slot];
  }
  save.heroes[heroId].gear[it.slot] = itemId;
  persist();
}
const roomToStrip = n => bagCount() + n <= BAG_LIMIT; // 가방이 넘치면 벗은 장비가 저절로 분해될 수 있다
function unequip(heroId, slots) { // 장비를 벗어 가방에 넣는다
  const gear = save.heroes[heroId].gear, off = slots.filter(slot => gear[slot]);
  if (!off.length || !roomToStrip(off.length)) return;
  for (const slot of off) delete gear[slot];
  persist();
}
function autoEquip() {
  for (const rec of Object.values(save.heroes)) rec.gear = {};
  const order = [...save.party, ...Object.keys(save.heroes).map(Number).filter(id => !save.party.includes(id))];
  for (const slot in SLOTS) {
    const pool = save.items.filter(i => i.slot === slot).sort((a, b) => itemScore(b) - itemScore(a));
    for (const id of order) { const n = pool.findIndex(i => canWear(id, i)); if (n >= 0) save.heroes[id].gear[slot] = pool.splice(n, 1)[0].id; }
  }
  persist();
}

// 지역을 깼을 때: 첫 정복이면 반드시, 다시 깨면 가끔 동료 후보 셋이 찾아온다
function clearRegion(i) {
  const first = !save.cleared[i];
  save.cleared[i] = true;
  if (!save.offer && (first || Math.random() < .25)) {
    const pool = HEROES.map((_, id) => id).filter(id => !save.heroes[id]).sort(() => Math.random() - .5);
    if (pool.length) save.offer = pool.slice(0, 3);
  }
  const gift = first ? makeItem(REGIONS[i].level, LEGEND) : null; // 첫 정복에는 전설 장비가 반드시 나온다
  if (gift) { addItem(gift); gainTool('ward'); }
  persist();
  return gift;
}
function recruit(id) {
  const levels = save.party.map(p => save.heroes[p].lv);
  save.heroes[id] = newRecord(Math.max(1, Math.round(levels.reduce((a, b) => a + b) / levels.length)));
  if (save.party.length < PARTY_SIZE && !save.night) save.party.push(id);
  save.offer = null;
  detail = id;
  persist();
}
const unlocked = i => i === 0 || !!save.cleared[i - 1] && (i < HOME || !!save.flags.dalon);

// ── 야영지 화면 ──
const campEl = document.getElementById('camp');
const shine = plus => gleamAt(plus) ? ` shine g${Math.min(9, plus)}` : '';
const portrait = id => `<canvas class="face${shine(gleamOf(id))}" width="${FW * 2}" height="${FH * 2}" data-face="${id}"></canvas>`;
const pct = v => `${Math.round(v * 1000) / 10}%`;
const itemText = it => Object.entries(it.stats).map(([k, v]) => `${STAT_NAME[k]} +${pct(v * plusScale(it))}`).join(', ');
// 아이콘. 장비 시트의 칸은 HEROES 순서, 재료 시트의 칸은 MATS 다음 TOOLS 순서다
// 유일 시트는 누구나 끼는 RELICS 순서, 그다음 아무도 끼지 않은 무기·갑옷·부적의 기본 그림이다
const ICON_GRID = { weapon: [5, 4], armor: [5, 4], charm: [5, 4], mats: [4, 4], mats2: [6, 2], relic: [3, 3], classrelic: [5, 4] }; // 시트의 열과 행
const icon = (sheet, n, color) => { const [cols, rows] = ICON_GRID[sheet], x = n % cols, y = n / cols | 0; return `<x-icon aria-hidden="true" style="--r:${color};background-image:url(assets/icons/${sheet}.webp);background-size:${cols * 100}% ${rows * 100}%;background-position:${x / (cols - 1) * 100}% ${y / (rows - 1) * 100}%"></x-icon>`; };
const gearIcon = (it, who = lookOf(it)) => icon(...gearCell(it.slot, who, it.relic), RARITY[it.rarity].color);
const gearCell = (slot, who, relic) => relic ? relicCell(relic) : HEROES[who] ? [slot, +who] : ['relic', SHARED_RELICS + Object.keys(SLOTS).indexOf(slot)]; // [시트, 칸]
const relicCell = id => { const n = RELICS.findIndex(r => r.id === id); return n < SHARED_RELICS ? ['relic', n] : ['classrelic', RELICS[n].who]; };
// 달온 재료 시트(mats2)는 윗줄부터 지역 재료 여섯, 그다음 전리품 여섯이다
const matIcon = k => MATS[k]?.region >= HOME ? icon('mats2', MATS[k].region - HOME + (MATS[k].kind === 'trophy' ? 6 : 0), MATS[k].color)
  : icon('mats', [...Object.keys(MATS).filter(m => !(MATS[m].region >= HOME)), ...Object.keys(TOOLS)].indexOf(k), (MATS[k] || TOOLS[k]).color);
const uniqueLine = it => uniquesOf(it).map(u => `<em class="uniq">✦ ${effectText(u[2])}</em>`).join('') + (relicOf(it) ? `<em class="uniq relic">❖ ${effectText(relicOf(it).fx)}</em>` : '');
// 이름은 저장하지 않고 그때그때 짓는다: 앞말 + 낀 사람의 직업에 맞는 이름. 아무도 끼지 않았으면 만들 때 고른 직업, 그것도 없으면 부위 이름이 온다
const lookOf = it => ownerOf(it.id) ?? it.for;
const gearName = (it, who) => it.relic ? relicOf(it).name
  : `${it.rarity === MYTH ? '신화 ' : ''}${uniquesOf(it)[0]?.[1] ?? RARITY[it.rarity].name} ${HEROES[who]?.wear[it.slot] || SLOTS[it.slot]}`;
// who: 이 동료가 꼈다면 어떤 이름인지. 비우면 지금 낀 사람이나 만들 때 고른 직업
const itemName = (it, who = lookOf(it)) => `${gearName(it, who)}${it.plus ? ` +${it.plus}` : ''}`;
const forgeCost = it => 60 * ((it.plus || 0) + 1) * WORTH[it.rarity];

// 좁은 화면에서는 목록과 내용을 한 번에 하나만 보인다. 목록에서 고르면 내용으로, '목록' 단추로 돌아온다
const slim = matchMedia('(max-width: 860px), (max-height: 480px)');
let side = 'list', listTop = 0, othersOpen = false;
const splits = () => panel === 'camp' || (panel === 'bag' && !!SLOTS[bagTab]) || (panel === 'forge' && forgeMode === 'forge');
function goSide(to, back) { // 그린 뒤에 부른다
  if (!slim.matches) return;
  if (to === 'detail' && side === 'list') listTop = campEl.scrollTop;
  side = to; sides();
  campEl.scrollTop = back ? listTop : 0;
}
function sides() {
  campEl.classList.toggle('split', splits());
  campEl.classList.toggle('deep', splits() && side === 'detail');
  campEl.classList.toggle('solo', panel === 'forge' && forgeMode === 'craft' && !!(striking || craft.done || craft.fail));
}
const backButton = (step = '') => `<div class="back"><button data-act="back">‹ 목록</button>${step}</div>`;

function openPanel(which) {
  panel = which; swapping = null; forgeArmed = forgeLost = null; forgeNote = ''; resetSale(); resetCraft();
  keys.clear(); pressed.clear();
  side = 'list'; othersOpen = false;
  campEl.hidden = false;
  fitRim();
  renderCamp();
  campEl.scrollTop = 0;
}
const closeButton = '<button class="close" data-act="close"><span class="long">마을로 돌아가기 (Esc)</span><span class="short">닫기</span></button>';
function renderCamp() {
  const offer = !S && save?.offer; // 원정 중에 연 인벤토리에서는 새 동료를 묻지 않는다
  campEl.classList.toggle('pick', !save || !!offer);
  campEl.classList.toggle('kit', !!save && !offer && panel !== 'map');
  if (!campEl.classList.contains('kit')) campEl.classList.remove('split', 'deep', 'solo'); // 정비 창에서는 redraw 가 맞춘다. 여기서 풀면 숨긴 목록이 잠깐 펼쳐져 화면이 밀린다
  if (!save) {
    campEl.innerHTML = `<h1>첫 등불지기</h1><p>어둠이 덮인 땅에 첫발을 내디딜 한 사람을 고르세요. 동료는 모험하며 만납니다.</p>
      <div class="cards">${STARTERS.map(id => heroCard(id, 'start', `${HEROES[id].ranged ? '원거리' : '근접'} · ${HEROES[id].skills[0].name}`)).join('')}</div>`;
    return paintFaces();
  }
  if (offer) {
    campEl.innerHTML = `<h1>새로운 동료</h1><p>지역을 되찾자 세 사람이 찾아왔습니다. 한 명을 원정대에 들입니다.</p>
      <div class="cards">${save.offer.map(id => heroCard(id, 'recruit', HEROES[id].skills.map(s => s.name).join(' / '))).join('')}</div>`;
    return paintFaces();
  }
  if (!save.heroes[detail]) detail = save.party[0];
  if (panel === 'forge') return renderForge();
  if (panel === 'map') return renderMap();
  if (panel === 'bag') return renderBag();
  renderKit();
}
function nightCard() {
  if (!nightOpen() || here() !== TOWNS.haeon) return '';
  const d = save.night;
  return `<button class="region now night" data-act="night"><img src="assets/maps/17.webp" alt=""><div><i>드래곤이 떠난 뒤</i><b>끝없는 밤</b>
    <span>${d ? `${nightName(d.n)}${d.ready ? '의 처음' : ' 앞의 모닥불'}부터 이어 간다 · ${d.party.map(id => HEROES[id].name).join(' · ')}` : `여섯 지역을 쉬지 않고 잇는다 · 쓰러지면 그 자리에서 끝난다 · 권장 Lv.${nightLevel(1)}부터`}</span></div></button>`;
}
function renderMap() {
  const { first, count } = here(), far = first >= HOME;
  const map = REGIONS.slice(first, first + count).map((r, n) => { const i = first + n; return `
    <button class="region${save.cleared[i] ? ' done' : unlocked(i) ? ' now' : ''}" data-act="go" data-id="${i}" ${unlocked(i) ? '' : 'disabled'}>
      <img src="assets/maps/${r.rooms[2][0]}.webp" alt="">
      <i>${ROMAN[i]}</i><b>${unlocked(i) ? r.name : '???'}</b>
      <span>권장 Lv.${r.level} ${save.cleared[i] ? '· 정복함' : unlocked(i) ? '· 도전' : '· 잠김'}</span>
    </button>`; }).join('');

  const team = save.party.map(id => `${HEROES[id].name} Lv.${save.heroes[id].lv}`).join(' · ');
  campEl.innerHTML = `<h1>모험 지도</h1><p>출전: ${team}<br>원정 중 ${touchOn ? '멈춤 단추' : 'Esc'}로 멈추거나 돌아올 수 있습니다 · 쓰러져도 경험치와 장비는 남습니다${far && moonUp() ? '<br>달빛 아래, 바다가 모두 그려졌습니다' : ''}</p>
    <div class="atlas">${nightCard()}${map}</div>${closeButton}`;
}

// ── 원정대 정비: 왼쪽은 명단, 오른쪽은 고른 동료의 장비·스킬·특성 ──
const benchIds = () => Object.keys(save.heroes).map(Number).filter(id => !save.party.includes(id));
const wornBy = (rec, slot) => save.items.find(i => i.id === rec.gear[slot]);
const spareItems = (id, slot) => save.items.filter(i => i.slot === slot && canWear(id, i) && ownerOf(i.id) === undefined).sort((a, b) => itemScore(b) - itemScore(a));
const hasBetter = (id, slot) => { const best = spareItems(id, slot)[0], now = wornBy(save.heroes[id], slot); return !!best && (!now || itemScore(best) > itemScore(now) + 1e-6); };
const canRankUp = rec => pointsLeft(rec) > 0 && [0, 1, 2].some(n => rankOf(rec, n) > 0 && rankOf(rec, n) < MAX_RANK);
// 지금 낀 것과 비교한 능력치 변화
function diffText(it, now) {
  const val = (x, k) => x ? (x.stats[k] || 0) * plusScale(x) : 0;
  return Object.keys(STAT_NAME).map(k => [k, Math.round((val(it, k) - val(now, k)) * 1000) / 1000]).filter(([, d]) => d)
    .map(([k, d]) => `<i class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${STAT_NAME[k]} ${pct(Math.abs(d))}</i>`).join('') || '<i>능력치 같음</i>';
}
function memberRow(id) {
  const rec = save.heroes[id], n = save.party.indexOf(id), inParty = n >= 0;
  const button = swapping !== null && inParty ? '<b class="go">교체</b>' : inParty ? '대기로' : '출전';
  return `<div class="member${id === detail ? ' sel' : ''}${swapping === id ? ' moving' : ''}${inParty ? ' front' : ''}" data-member="${id}">
    <button class="who" data-act="view" data-id="${id}">${portrait(id)}<span><b>${inParty ? `<kbd>${n + 1}</kbd>` : ''}${HEROES[id].name} <em>Lv.${rec.lv}</em></b>
      <small>${canRankUp(rec) ? `<span class="hot">스킬 ${pointsLeft(rec)}</span>` : ''}${openTraits(rec) ? `<span class="hot gold">특성 ${openTraits(rec)}</span>` : ''}</small></span></button>
    ${inParty && save.party.length > 1 && !save.night ? `<span class="order"><button data-act="up1" data-id="${id}" aria-label="${HEROES[id].name} 앞으로" ${n ? '' : 'disabled'}>▲</button><button data-act="down1" data-id="${id}" aria-label="${HEROES[id].name} 뒤로" ${n < save.party.length - 1 ? '' : 'disabled'}>▼</button></span>` : ''}
    <button class="move" data-act="party" data-id="${id}" ${save.night || (inParty && swapping === null && save.party.length < 2) ? 'disabled' : ''}>${button}</button></div>`;
}
function gearTab(rec) {
  const slots = Object.entries(SLOTS).map(([slot, label]) => {
    const it = wornBy(rec, slot);
    return `<button class="slot${slot === slotOpen ? ' on' : ''}${shine(it?.plus)}" data-act="slot" data-id="${slot}"><small>${label}${hasBetter(detail, slot) ? '<i class="up">▲ 더 좋은 장비 있음</i>' : ''}</small>
      ${it ? `${gearIcon(it)}<b style="color:${RARITY[it.rarity].color}">${itemName(it)}</b><span>${itemText(it)}</span>${uniqueLine(it)}` : '<b class="none">비어 있음</b>'}</button>`;
  }).join('');
  const now = wornBy(rec, slotOpen);
  const card = it => { const owner = ownerOf(it.id);
    return `<button class="item${shine(it.plus)}" data-act="equip" data-id="${it.id}" style="border-left-color:${RARITY[it.rarity].color}">
      ${gearIcon(it, detail)}<b style="color:${RARITY[it.rarity].color}">${itemName(it, detail)}${owner !== undefined ? `<small>${HEROES[owner].name} 착용 중</small>` : ''}</b>
      <span>${itemText(it)}</span>${uniqueLine(it)}<span class="diff">${diffText(it, now)}</span></button>`; };
  const spare = spareItems(detail, slotOpen);
  const others = save.items.filter(i => i.slot === slotOpen && i !== now && canWear(detail, i) && ownerOf(i.id) !== undefined).sort((a, b) => itemScore(b) - itemScore(a));
  const worn = Object.keys(SLOTS).filter(slot => wornBy(rec, slot)).length;
  return `<div class="slots">${slots}</div>
    <div class="bar strip"><b>장비 벗기</b><span class="${worn && !roomToStrip(1) ? 'down' : ''}">${!worn ? '낀 장비가 없습니다' : roomToStrip(now ? 1 : worn) ? '벗은 장비는 가방으로 갑니다' : '가방이 가득해 벗을 수 없습니다'}</span>
      <button data-act="off" data-id="${slotOpen}" ${now && roomToStrip(1) ? '' : 'disabled'}>${SLOTS[slotOpen]} 벗기</button><button data-act="offall" ${worn && roomToStrip(worn) ? '' : 'disabled'}>모두 벗기</button></div>
    <div class="bar"><b>${SLOTS[slotOpen]} 바꾸기</b><span>누르면 바로 낍니다</span><button data-act="auto" title="모든 동료의 장비를 출전 순서대로 다시 나눕니다">모든 동료 자동 장착</button></div>
    <div class="scroll" data-scroll="bag-${detail}-${slotOpen}">
      <div class="bag">${spare.map(card).join('') || `<p>이 부위에 낄 장비가 가방에 없습니다.</p>`}</div>
      ${others.length ? `<div class="bar"><b>다른 동료의 장비 ${others.length}개</b><span>누르면 서로 맞바꿉니다</span>${slim.matches ? `<button data-act="others">${othersOpen ? '접기' : '펼치기'}</button>` : ''}</div>${!slim.matches || othersOpen ? `<div class="bag">${others.map(card).join('')}</div>` : ''}` : ''}
    </div>`;
}
const KIND_TEXT = { around: '주변의 적 모두', front: '앞쪽의 적', line: '일직선으로 꿰뚫음', target: '가까운 적과 그 주변', heal: '원정대 회복 + 주변 공격', dash: '앞으로 돌진', rain: '여러 번 연달아 떨어짐' };
function skillTab(rec, st, def) {
  const left = pointsLeft(rec);
  const rows = def.skills.map((s, n) => {
    const r = st.ranks[n], at = rank => {
      const k = 1 + .15 * (rank - 1), ranks = [0, 0, 0]; ranks[n] = rank;
      return [`피해 ${Math.round(s.power * k * 100)}%`, s.heal >= 999 ? '체력 모두 회복' : s.heal ? `회복 ${Math.round(s.heal * k)}` : '',
        n === 2 ? '' : `대기 ${cooldown({ def, ranks, gear: st.gear, mods: st.mods }, n).toFixed(1)}초`].filter(Boolean).join(' · ');
    };
    return `<div class="skill${r ? '' : ' locked'}"><kbd>${['K', 'L', 'I'][n]}</kbd><div><b>${s.name}${n === 2 ? ' <em>필살기</em>' : ''}</b>
      <span>${KIND_TEXT[s.kind]}${s.stun ? ` · ${s.stun}초 기절` : ''}</span>
      <span class="now">${at(r || 1)}</span>${r && r < MAX_RANK ? `<span class="next">다음 단계: ${at(r + 1)}</span>` : ''}</div>
      <div class="rank"><span>${r ? `${r} / ${MAX_RANK}단계` : `Lv.${SKILL_LEVEL[n]}에 열림`}</span><u>${Array.from({ length: MAX_RANK }, (_, i) => `<s class="${i < r ? 'on' : ''}"></s>`).join('')}</u>
      <button data-act="up" data-id="${n}" ${r && r < MAX_RANK && left ? '' : 'disabled'}>${r >= MAX_RANK ? '최대' : '강화'}</button></div></div>`;
  }).join('');
  return `<div class="bar"><b>남은 스킬 점수 ${left}</b><span>레벨이 오를 때마다 1점을 얻습니다</span></div><div class="scroll" data-scroll="skill-${detail}">${rows}</div>`;
}
function traitTab(rec) {
  const [left, right, ...tiers] = PATHS[detail];
  return `<div class="bar"><b>레벨마다 하나씩 고릅니다</b><span>마을에서는 언제든 바꿀 수 있습니다</span></div>
    <div class="scroll" data-scroll="trait-${detail}"><div class="fork"><b>${left}의 길</b><b>${right}의 길</b>${tiers.map((pair, n) => `<i>Lv.${TRAIT_LEVEL[n]}${rec.lv >= TRAIT_LEVEL[n] ? '' : '에 열림'}</i>` + pair.map(([name, mods], k) =>
    `<button data-act="trait" data-id="${n * 2 + k}" class="${rec.traits[n] === k ? 'on' : rec.lv >= TRAIT_LEVEL[n] && rec.traits[n] === null ? 'open' : ''}" ${rec.lv >= TRAIT_LEVEL[n] ? '' : 'disabled'}><b>${name}</b><span>${effectText(mods)}</span></button>`).join('')).join('')}</div></div>`;
}
// 다시 그려도 스크롤 위치와 키보드 초점을 지킨다
function redraw(html) {
  const tops = {}, at = document.activeElement?.closest?.('#camp [data-act]')?.dataset;
  campEl.querySelectorAll('[data-scroll]').forEach(el => { tops[el.dataset.scroll] = [el.scrollTop, el.scrollLeft]; });
  const top = campEl.scrollTop;
  campEl.innerHTML = html;
  sides();
  campEl.scrollTop = top;
  paintFaces();
  campEl.querySelectorAll('[data-scroll]').forEach(el => { [el.scrollTop, el.scrollLeft] = tops[el.dataset.scroll] || [0, 0]; });
  if (at) campEl.querySelector(`[data-act="${at.act}"]${at.id === undefined ? '' : `[data-id="${at.id}"]`}`)?.focus({ preventScroll: true });
}
function renderKit() {
  const rec = save.heroes[detail], st = statsOf(detail), def = HEROES[detail], bench = benchIds();
  const extra = ['haste', 'leech', 'charge'].filter(k => st.gear[k]).map(k => `<span>${STAT_NAME[k]} <b>+${pct(st.gear[k])}</b></span>`).join('');
  const tabs = [['gear', '장비', Object.keys(SLOTS).some(s => hasBetter(detail, s)) ? '▲' : ''], ['skill', '스킬', canRankUp(rec) ? pointsLeft(rec) : ''], ['trait', '특성', openTraits(rec) || ''], ['star', '별빛', starOpen() && starLeft() || '']];
  redraw(`<header><h1>원정대 정비</h1><span><kbd>Q</kbd> <kbd>E</kbd> 동료 &nbsp; <kbd>1</kbd>~<kbd>4</kbd> 탭</span>${bagButton}${closeButton}</header>
    <div class="cols">
      <section class="list"><h2>출전 ${save.party.length}/${PARTY_SIZE}${save.night ? ' <small>끝없는 밤이 끝날 때까지 바꿀 수 없습니다</small>' : ' <small><span class="long">끌어서</span><span class="short">▲▼로</span> 순서 변경 · 1번이 앞장섭니다</small>'}</h2>${save.party.map(memberRow).join('')}
        ${swapping !== null ? `<div class="ask"><span><b>${HEROES[swapping].name}</b> — 누구와 교체할까요?</span><button data-act="cancel">취소</button></div>` : ''}
        <h2>대기 ${bench.length} <small>경험치를 절반 받습니다</small></h2>
        <div class="scroll" data-scroll="roster">${bench.map(memberRow).join('') || '<p>지역을 되찾으면 새 동료가 찾아옵니다.</p>'}</div></section>
      <section class="hero">${backButton('<button data-act="step" data-id="-1" aria-label="이전 동료">‹ 이전</button><button data-act="step" data-id="1" aria-label="다음 동료">다음 ›</button>')}<div class="top">${portrait(detail)}<div><h3>${def.name} <em>Lv.${rec.lv}</em></h3>
          <div class="stats"><span>체력 <b>${st.max}</b></span><span>공격력 <b>${Math.round(st.atk)}</b></span>${extra}</div>
          <u><s ${rec.lv >= topLevel() ? 'class="starry" ' : ''}style="width:${(rec.lv >= topLevel() ? starBar() : rec.xp / xpNeed(rec.lv)) * 100}%"></s></u><small>${rec.lv >= topLevel() ? `최고 레벨 · 별빛 레벨 ${save.star.lv}` : `다음 레벨까지 ${Math.max(0, Math.ceil(xpNeed(rec.lv) - rec.xp))}`}</small></div></div>
        <nav class="four">${tabs.map(([k, label, badge]) => `<button data-act="tab" data-id="${k}" class="${tab === k ? 'on' : ''}">${label}${badge ? `<i>${badge}</i>` : ''}</button>`).join('')}</nav>
        ${tab === 'gear' ? gearTab(rec) : tab === 'skill' ? skillTab(rec, st, def) : tab === 'star' ? starTab() : traitTab(rec)}
      </section>
    </div>`);
}
function stepHero(d) {
  const ids = [...save.party, ...benchIds()];
  detail = ids[(ids.indexOf(detail) + d + ids.length) % ids.length];
  renderKit();
  campEl.querySelector('.member.sel')?.scrollIntoView({ block: 'nearest' });
}
const listSide = () => slim.matches ? '위' : '왼쪽'; // 좁은 화면에서는 목록이 위에 온다
// ── 대장간: 왼쪽에서 장비를 고르고, 오른쪽에서 오를 수치를 보며 강화한다 ──
const baseScore = it => itemScore({ ...it, plus: 0 }); // 강화해도 목록 순서가 바뀌지 않게 강화 전 값으로 줄 세운다
function forgeGroups() {
  const worn = ids => ids.map(id => [id, Object.keys(SLOTS).map(slot => wornBy(save.heroes[id], slot)).filter(Boolean)]).filter(([, items]) => items.length);
  if (forgeTab === 'party') return worn(save.party);
  if (forgeTab === 'bench') return worn(benchIds());
  const spare = Object.keys(SLOTS).map(slot => [slot, save.items.filter(i => i.slot === slot && ownerOf(i.id) === undefined).sort((a, b) => baseScore(b) - baseScore(a))]);
  return spare.filter(([, items]) => items.length);
}
const pips = it => `<u class="pips${shine(it.plus)}">${Array.from({ length: PIPS }, (_, i) => `<s class="${i < (it.plus || 0) ? 'on' : ''}"></s>`).join('')}</u>`;
function forgeDetail(it) {
  const plus = it.plus || 0, cost = forgeCost(it), short = cost - save.gold, next = { ...it, plus: plus + 1 }, owner = ownerOf(it.id);
  const row = (label, a, b) => `<dt>${label}</dt><dd>${a} <i>→</i> <b class="up">${b}</b></dd>`;
  let hero = '';
  if (owner !== undefined) { // 낀 동료의 체력과 공격력이 실제로 얼마가 되는지
    const now = statsOf(owner);
    it.plus = plus + 1; const then = statsOf(owner); it.plus = plus;
    hero = `<h2>${HEROES[owner].name}의 능력치</h2><dl>${row('체력', now.max, then.max)}${row('공격력', now.atk.toFixed(1), then.atk.toFixed(1))}</dl>`;
  }
  const base = oddsAt(plus), risky = base < 1, luck = risky && usingTool('luck'), ward = risky && usingTool('ward'), odds = luck ? Math.min(1, base + LUCK_BONUS) : base, armed = forgeArmed === it.id, glowNext = plus < 9 && gleamAt(plus + 1);
  return `<div class="name${shine(plus)}">${gearIcon(it)}<small>${RARITY[it.rarity].name} ${SLOTS[it.slot]} · ${owner !== undefined ? `${HEROES[owner].name} 착용 중` : '가방에 있음'}</small>
      <h3 style="color:${RARITY[it.rarity].color}">${itemName(it)}</h3>${pips(it)}<small>강화 +${plus}${gleamAt(plus) ? ` · ${gleamAt(plus)[1]}이 난다` : ''}</small></div>
    <div class="scroll" data-scroll="forge-${it.id}"><h2>장비 능력치</h2><dl>${Object.entries(it.stats).map(([k, v]) => row(STAT_NAME[k], `+${pct(v * plusScale(it))}`, `+${pct(v * plusScale(next))}`)).join('')}</dl>
      ${uniquesOf(it).length ? `${uniqueLine(it)}<p class="note">효과는 강화해도 그대로입니다.</p>` : ''}${hero}</div>
    ${oddsTable(plus)}
    ${risky ? `<div class="tools">${Object.entries(TOOLS).map(([k, t]) => `<button data-act="tool" data-id="${k}" title="${t.desc} ${t.cost}" class="${usingTool(k) ? 'on' : ''}" style="--c:${t.color}" ${save.tools[k] ? '' : 'disabled'}>${matIcon(k)}<b>${t.name}</b> ${save.tools[k]}개<small>${{ luck: '성공 확률 +10%p', ward: it.relic ? '하락 1회 방지' : '파괴 1회 방지' }[k]} · ${usingTool(k) ? '사용함' : '사용 안 함'}</small></button>`).join('')}</div>` : ''}
    <div class="pay">${forgeNote ? `<span class="note2">${forgeNote}</span>` : ''}<span class="odds">+${plus + 1} 성공 확률 <b class="${risky ? 'down' : 'up'}">${Math.round(odds * 100)}%</b>${luck ? ` <i class="up">(행운석 +${Math.round((odds - base) * 100)}%p)</i>` : ''}</span>
      <span class="${risky && !ward ? 'down' : ''}">${ward ? `실패해도 수호석이 ${it.relic ? '강화 수치를' : '장비를'} 지킵니다` : risky && it.relic ? '부서지지 않습니다 · 실패하면 강화 수치가 1 내려갑니다' : risky ? '실패하면 장비가 부서져 사라집니다' : '안전 강화 · 실패하지 않습니다'}</span>${glowNext ? `<span class="shine g${plus + 1}">성공하면 <em>${glowNext[1]}</em>이 납니다</span>` : ''}
      <span>비용 <b>${cost.toLocaleString()} 골드</b> · <i class="${short > 0 ? 'down' : ''}">${short > 0 ? `${short.toLocaleString()} 골드가 모자랍니다` : `${(-short).toLocaleString()} 골드가 남습니다`}</i></span>
      <button data-act="forge" data-id="${it.id}" class="${risky && armed && !ward ? 'danger' : ''}" ${short > 0 ? 'disabled' : ''}>${risky && armed && !ward ? '부서져도 좋다, 강화!' : '강화하기'}</button></div>`;
}
// 단계별 성공 확률표. 지금 도전하는 단계가 늘 보이도록 높이 올라가면 함께 밀린다
function oddsTable(plus) {
  const from = Math.max(1, plus - 8);
  return `<div class="table"><h2>단계별 성공 확률 <small>${from + 14}강 뒤로도 계속 낮아집니다 (최저 1%)</small></h2><div>${Array.from({ length: 15 }, (_, i) => from + i).map(n =>
    `<span class="${n === plus + 1 ? 'next' : n <= plus ? 'past' : ''}${oddsAt(n - 1) === 1 ? ' safe' : ''}${shine(n)}"><b>+${n}</b>${Math.round(oddsAt(n - 1) * 100)}%${oddsAt(n - 1) === 1 ? '<small>안전 강화</small>' : ''}</span>`).join('')}</div></div>`;
}
// 결과는 누르는 순간 정해 저장하고, 위험한 강화는 잠시 두드린 뒤에 보여 준다
function strike(it) {
  const plus = it.plus || 0, base = oddsAt(plus), cost = forgeCost(it), luck = base < 1 && usingTool('luck'), ward = base < 1 && usingTool('ward');
  const odds = luck ? Math.min(1, base + LUCK_BONUS) : base;
  if (striking || save.gold < cost) return;
  if (base < 1 && !ward && !it.relic && forgeArmed !== it.id) { forgeArmed = it.id; sfx('ui'); renderForge(); return; } // 처음 한 번은 위험을 확인받는다
  const ok = Math.random() < odds;
  save.gold -= cost;
  if (luck) save.tools.luck--;
  const saved = !ok && ward;
  const broken = itemName(it); // 부서지면 낀 사람을 알 수 없으니 이름을 먼저 적어 둔다
  if (ok) it.plus = plus + 1;
  else if (saved) save.tools.ward--;
  else if (it.relic) it.plus = plus - 1; // 유일은 부서지지 않는다
  else {
    save.items.splice(save.items.indexOf(it), 1);
    for (const rec of Object.values(save.heroes)) if (rec.gear[it.slot] === it.id) delete rec.gear[it.slot];
  }
  persist();
  const show = () => {
    striking = false;
    if (campEl.hidden || panel !== 'forge') { if (V) toast(ok ? `강화 성공! ${itemName(it)}` : saved ? `강화 실패. 수호석이 ${broken}${objectOf(broken)} 지켰다` : it.relic ? `강화 실패. 수치가 내려가 이제 ${itemName(it)}` : `${broken}${closed(broken) ? '이' : '가'} 부서졌다`); return; }
    forgeNote = saved ? '강화 실패 · 수호석이 깨지며 장비를 지켰습니다' : !ok && it.relic ? `강화 실패 · 수치가 내려가 이제 +${it.plus}입니다` : '';
    if (!ok && !saved && !it.relic) { forgeLost = broken; forgeItem = null; }
    renderForge();
    campEl.querySelector('.anvil').classList.add(ok ? 'struck' : 'broke');
    sfx(saved ? 'ice' : !ok ? 'boom' : gleamAt(it.plus) ? 'level' : base < 1 ? 'bless' : 'forge');
  };
  if (base === 1) return show();
  striking = true;
  if (slim.matches) campEl.scrollTop = 0; // 두드리는 장비가 보이게
  const button = campEl.querySelector('.pay button');
  button.disabled = true; button.textContent = '두드리는 중…';
  campEl.querySelector('.anvil').classList.add('hammer');
  for (const at of [0, 330, 660]) setTimeout(() => sfx('forge'), at);
  setTimeout(show, 1050);
}
const lostText = name => `<div class="lost"><small>강화 실패</small><h3>${name}</h3><p>장비가 산산이 부서졌습니다.<br>${slim.matches ? '목록' : '왼쪽'}에서 다른 장비를 고르세요.</p></div>`;
function renderForge() {
  if (forgeMode === 'craft') return renderCraft();
  if (forgeMode === 'salvage') return renderSalvage();
  const groups = forgeGroups(), items = groups.flatMap(([, list]) => list);
  const it = forgeLost ? null : items.find(i => i.id === forgeItem) || items[0]; // 부서진 직후에는 다음 장비를 저절로 고르지 않는다
  forgeItem = it?.id ?? null;
  const list = groups.map(([key, group]) => `<h2>${forgeTab === 'bag' ? SLOTS[key] : `${HEROES[key].name} <em>Lv.${save.heroes[key].lv}</em>`}</h2><div class="bag">${group.map(i =>
    `<button class="item${i === it ? ' on' : ''}${shine(i.plus)}" data-act="pick" data-id="${i.id}" style="border-left-color:${RARITY[i.rarity].color}">
      ${gearIcon(i)}<b style="color:${RARITY[i.rarity].color}">${itemName(i)}<small class="${save.gold < forgeCost(i) ? 'down' : ''}">${forgeCost(i).toLocaleString()} 골드</small></b>
      <span>${forgeTab === 'bag' ? '' : `${SLOTS[i.slot]} · `}${itemText(i)}</span>${pips(i)}</button>`).join('')}</div>`).join('');
  const empty = { party: '출전 중인 동료가 낀 장비가 없습니다.', bench: '대기 중인 동료가 낀 장비가 없습니다.', bag: '가방에 남는 장비가 없습니다.' }[forgeTab];
  redraw(`${forgeHead('<kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> 탭')}
    <div class="cols smithy"><section class="hero"><nav>${Object.entries(FORGE_TABS).map(([k, label]) => `<button data-act="ftab" data-id="${k}" class="${forgeTab === k ? 'on' : ''}">${label}</button>`).join('')}</nav>
        <div class="scroll" data-scroll="forge-${forgeTab}">${list || `<p>${empty}</p>`}</div></section>
      <section class="anvil">${backButton()}${forgeLost ? lostText(forgeLost) : it ? forgeDetail(it) : '<p>강화할 장비가 없습니다.</p>'}</section></div>`);
}
const heroCard = (id, act, sub) => `<button class="card" data-act="${act}" data-id="${id}">${portrait(id)}<b>${HEROES[id].name}</b><span>${sub}</span><small>${[['체력', HEROES[id].hp / 175], ['공격', HEROES[id].atk / 19], ['속도', (HEROES[id].speed - 110) / 105]].map(([k, v]) => `${k}<u><s style="width:${v * 100}%"></s></u>`).join('')}</small></button>`;
function paintFaces() {
  campEl.querySelectorAll('[data-face]').forEach(c => portraitOn(c, 'heroes', HEROES[c.dataset.face].row));
}

// ── 출전 순서: 줄을 끌어 옮긴다. 대기 동료를 출전 자리로 끌면 그 자리에 넣는다 ──
function placeMember(id, to) {
  const from = save.party.indexOf(id);
  if (save.night || to < 0 || to >= save.party.length || from === to) return;
  if (from >= 0) { save.party.splice(from, 1); save.party.splice(to, 0, id); }
  else if (save.party.length < PARTY_SIZE) save.party.splice(to, 0, id);
  else save.party[to] = id; // 자리가 없으면 그 자리의 동료와 바꾼다
  swapping = null; detail = id;
  persist();
}
let drag = null, dragged = false; // dragged: 끌기가 끝난 직후의 클릭은 무시한다
campEl.addEventListener('scroll', () => campEl.classList.toggle('scrolled', campEl.scrollTop > 24), { passive: true });
campEl.addEventListener('pointerdown', e => {
  const row = e.target.closest('.member');
  dragged = false;
  if (!row || e.button !== 0 || save.night || e.target.closest('.order, .move') || (e.pointerType === 'touch' && !row.matches('.front'))) return; // 손가락으로는 대기 명단을 스크롤해야 한다
  drag = { row, id: +row.dataset.member, x: e.clientX, y: e.clientY, on: false, over: null };
});
addEventListener('pointermove', e => {
  if (!drag) return;
  if (!drag.row.isConnected || campEl.hidden) { drag.ghost?.remove(); drag = null; return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on && Math.hypot(dx, dy) < 6) return;
  if (!drag.on) { // 명단의 스크롤 영역에 잘리지 않게 복사본을 띄워 끈다
    const r = drag.row.getBoundingClientRect(), ghost = drag.ghost = drag.row.cloneNode(true);
    drag.on = true;
    ghost.classList.add('drag');
    Object.assign(ghost.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    campEl.append(ghost);
    ghost.querySelector('canvas').getContext('2d').drawImage(drag.row.querySelector('canvas'), 0, 0);
    drag.row.classList.add('lifted');
  }
  drag.ghost.style.transform = `translate(${dx}px, ${dy}px)`;
  const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.member.front');
  if (over !== drag.over) { drag.over?.classList.remove('drop'); over?.classList.add('drop'); drag.over = over; }
});
function endDrag(drop) {
  const d = drag; drag = null;
  if (!d?.on) return;
  d.ghost.remove();
  dragged = true;
  if (!d.row.isConnected || campEl.hidden) return;
  if (drop && d.over) { placeMember(d.id, save.party.indexOf(+d.over.dataset.member)); sfx('swap'); }
  renderCamp();
}
addEventListener('pointerup', () => endDrag(true));
addEventListener('pointercancel', () => endDrag(false));

campEl.addEventListener('click', e => {
  if (dragged) { dragged = false; return; }
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const act = b.dataset.act, id = +b.dataset.id;
  if (striking && act !== 'close') return;
  if (act !== 'forge' && act !== 'trait') sfx(act === 'recruit' || act === 'start' ? 'bless' : 'ui');
  if (act === 'back') { renderCamp(); goSide('list', true); return; }
  if (act === 'start') { newSave(id); enterTown(); talk([['bard', '어서 오게, 여행자. 촌장님이 우물 위쪽에서 기다리신다네.']]); return; }
  else if (act === 'recruit') recruit(id);
  else if (act === 'close') { leavePanel(); return; }
  else if (act === 'forge') { strike(save.items.find(i => i.id === id)); return; }
  else if (craftAct(act, b.dataset.id)) { if (striking) return; } // craft.js 에서 처리했다. 연출 중에는 화면을 다시 그리지 않는다
  else if (act === 'view') detail = id;
  else if (act === 'step') { stepHero(id); if (slim.matches) campEl.scrollTop = 0; return; }
  else if (act === 'others') othersOpen = !othersOpen;
  else if (act === 'up1' || act === 'down1') placeMember(id, save.party.indexOf(id) + (act === 'up1' ? -1 : 1));
  else if (act === 'party') {
    const n = save.party.indexOf(id);
    detail = id;
    if (n >= 0 && swapping !== null) { detail = save.party[n] = swapping; swapping = null; }
    else if (n >= 0) { if (save.party.length > 1) save.party.splice(n, 1); }
    else if (save.party.length < PARTY_SIZE) save.party.push(id);
    else swapping = swapping === id ? null : id; // 자리가 없으면 누구와 바꿀지 묻는다
  } else if (act === 'trait') { save.heroes[detail].traits[id >> 1] = id & 1; sfx('bless'); }
  else if (act.startsWith('star')) starAct(act, b.dataset.id);
  else if (act === 'up') save.heroes[detail].spent[id]++;
  else if (act === 'equip') equip(detail, id);
  else if (act === 'off') unequip(detail, [b.dataset.id]);
  else if (act === 'offall') unequip(detail, Object.keys(SLOTS));
  else if (act === 'takeoff') unequip(id, [save.items.find(i => i.id === bagItem).slot]);
  else if (act === 'auto') autoEquip();
  else if (act === 'tab') tab = b.dataset.id;
  else if (act === 'slot') slotOpen = b.dataset.id;
  else if (act === 'tool') { chosen[b.dataset.id] = !chosen[b.dataset.id]; forgeArmed = null; forgeNote = ''; }
  else if (act === 'bag') { openPanel('bag'); return; }
  else if (act === 'btab') goBagTab(b.dataset.id);
  else if (act === 'lock') { const it = save.items.find(i => i.id === id); if (it.lock) delete it.lock; else it.lock = true; picked.delete(id); }
  else if (act === 'tosell' || act === 'tomelt') { goBagTab(act === 'tosell' ? 'sell' : 'melt'); picked.add(id); }
  else if (act === 'mark') { if (!picked.delete(id)) picked.add(id); sellSure = false; }
  else if (act === 'sellall') pickAll(id);
  else if (act === 'sell') sellPicked();
  else if (act === 'undo') undoSale();
  else if (act === 'look') bagItem = id;
  else if (act === 'give') equip(id, bagItem);
  else if (act === 'ftab') { forgeNote = ''; forgeTab = b.dataset.id; forgeArmed = forgeLost = null; }
  else if (act === 'pick') { forgeNote = ''; forgeItem = id; forgeArmed = forgeLost = null; }
  else if (act === 'cancel') swapping = null;
  else if (act === 'night') { campEl.hidden = true; b.blur(); departNight(); return; }
  else if (act === 'go') {
    campEl.hidden = true;
    b.blur();
    departTo(id);
    return;
  }
  if (save) persist();
  renderCamp();
  if (act === 'view' || act === 'look' || act === 'pick') goSide('detail');
  else if (act === 'btab' || act === 'ftab' || act === 'mode' || act === 'tosell' || act === 'tomelt' || act === 'again' || (act === 'party' && swapping !== null)) goSide('list'); // 누구와 바꿀지 묻는 줄은 맨 위에 있다
  else if (act === 'wearit') goSide('detail');
});
addEventListener('keydown', e => {
  if (campEl.hidden || !save || (save.offer && !S)) return;
  if (e.code === 'Escape') {
    e.stopImmediatePropagation();
    if (swapping !== null) { swapping = null; renderCamp(); } else leavePanel();
    return;
  }
  if (panel === 'map' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'KeyB') { if (e.repeat || striking) return; sfx('ui'); if (panel === 'bag') leavePanel(); else openPanel('bag'); return; }
  if (panel === 'bag') { const k = Object.keys(BAG_TABS)[['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].indexOf(e.code)]; if (k) { goBagTab(k); sfx('ui'); renderBag(); } return; }
  const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code), grade = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].indexOf(e.code);
  if (panel === 'forge' && (e.code === 'KeyQ' || e.code === 'KeyE')) {
    if (striking) return;
    const modes = Object.keys(FORGE_MODES);
    setForgeMode(modes[(modes.indexOf(forgeMode) + (e.code === 'KeyE' ? 1 : modes.length - 1)) % modes.length]);
    renderForge();
  }
  else if (panel === 'forge' && forgeMode !== 'forge') { if (grade < 0 || striking || forgeMode !== 'craft') return; craftAct('cgrade', grade); renderForge(); }
  else if (panel === 'forge') { if (n < 0 || striking) return; forgeNote = ''; forgeTab = Object.keys(FORGE_TABS)[n]; forgeArmed = forgeLost = null; renderForge(); }
  else if (grade >= 0 && grade < 4) { tab = ['gear', 'skill', 'trait', 'star'][grade]; renderKit(); }
  else if (e.code === 'KeyQ') stepHero(-1);
  else if (e.code === 'KeyE') stepHero(1);
  else return;
  sfx('ui');
});

// 처음 가는 지역은 이야기부터 듣고 떠난다
function departTo(id) {
  V = null;
  startGame(id);
  if (!save.cleared[id]) talk(CHAPTERS[id].intro);
}
