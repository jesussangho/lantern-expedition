'use strict';
// 싸움의 성격: 몬스터마다 다른 버릇, 보스의 공격 순서(악보)와 빈틈, 방마다 다른 목표.
// 새 몬스터의 버릇은 QUIRK 에 행 번호로, 새 보스는 SCRIPTS 에, 새 방 목표는 TASKS 에 더한다.

// ── 공통 동작 ──
const hitDmg = (f, k = 1) => f.def.dmg * foeDmg() * k;
// 한꺼번에 덤비는 수를 제한한다. 나머지는 둘러싸고 차례를 기다린다
const mayStrike = f => S.foes.filter(o => o !== f && !big(o) && (o.windup > 0 || o.tell > 0)).length < 1 + (S.party.length > 1) + (S.tier > 2);
const strafe = (f, t, r, dt, pace = 1) => { // 거리 r 을 지키며 옆으로 돈다
  f.turnWay ??= Math.random() < .5 ? 1 : -1;
  const a = Math.atan2((f.y - t.y) * 1.6, f.x - t.x) + f.turnWay * .5;
  const x = t.x + Math.cos(a) * r, y = t.y + Math.sin(a) * r / 1.6;
  if (f.def.ai !== 'fly' && !walkable(mapNo(), x, y)) { f.turnWay *= -1; return; }
  f.walk += dt * 7;
  move(f, x - f.x, y - f.y, f.def.speed * pace, dt);
};
// 잠깐 움츠렸다가(tell) 곧게 덮친다. 스치면 한 번 맞는다
function pounce(f, t, tell, speed, time, after) {
  let clock = 0, vx = 0, vy = 0, done = false;
  f.tell = tell;
  f.act = dt => {
    clock += dt;
    if (clock < tell) { face(f, t.x - f.x, t.y - f.y); return false; }
    if (!vx && !vy) { const d = Math.hypot(t.x - f.x, t.y - f.y) || 1; vx = (t.x - f.x) / d; vy = (t.y - f.y) / d; f.tell = 0; sfx('dash'); }
    move(f, vx, vy, speed, dt); f.walk += dt * 14;
    if (!done) for (const h of living()) if (dist(f, h) < 34) { done = true; const open = h.dash <= 0; hurtHero(h, hitDmg(f)); if (open) QUIRK[f.type]?.hit?.(f, h); break; }
    if (clock < tell + time) return false;
    f.cool = after; return true;
  };
}
// 포물선으로 뛰어 정해진 곳에 떨어진다
const glide = (f, x, y, d, high = 90) => { const p = nearestWalk(mapNo(), x, y); f.air = { x0: f.x, y0: f.y, x: p.x, y: p.y, t: 0, d, high }; return p; };
function updateGlide(f, dt) {
  const a = f.air; a.t += dt;
  const k = Math.min(1, a.t / a.d);
  f.x = a.x0 + (a.x - a.x0) * k; f.y = a.y0 + (a.y - a.y0) * k;
  if (k >= 1) f.air = null;
}
const liftOf = f => f.air ? Math.sin(Math.min(1, f.air.t / f.air.d) * Math.PI) * f.air.high : 0;
function crash(f, t, r, delay, k, rest) { // 뛰어올라 내려찍고 잠시 빈틈을 보인다
  const p = glide(f, t.x, t.y, delay);
  hazard({ x: p.x, y: p.y, r, delay, dmg: hitDmg(f, k), fx: 4, owner: f });
  f.casting = delay; f.cool = delay + rest + 1.6;
  f.restNext = rest;
}
const facing = (h, f) => { const [ax, ay] = aim(h), d = Math.hypot(f.x - h.x, f.y - h.y) || 1; return (ax * (f.x - h.x) + ay * (f.y - h.y)) / d; };
const shieldUp = (f, from) => from && !(f.tired > 0) && !(f.guardOff > S.time) && f.stun <= 0 && facing(f, from) > .2;
function blockFront(f, dmg, from, heavy) { // 정면은 막는다. 세 번째 공격이나 기술은 방패를 연다
  if (!shieldUp(f, from)) return dmg;
  if (heavy) { f.guardOff = S.time + 3; f.tired = 1; f.windup = f.tell = 0; f.act = null; say(f.x, f.y - 95 * f.def.scale, '방패가 열렸다!', '#9ad8ff', 17); return dmg; }
  say(f.x, f.y - 88 * f.def.scale, '막음', '#b8c4d0', 13);
  spark(f.x, f.y - 35, Math.sign(from.x - f.x) || 1, '#dfe8ff', 5);
  return dmg * .2;
}

// ── 몬스터의 버릇 ──
// turn(f,t,td,dt): 참이면 이번 순간은 이것으로 끝. hurt: 받는 피해 바꾸기. cheat: 죽음을 미루면 참. hit: 때렸을 때. die: 쓰러질 때
const QUIRK = {
  20: { // 방패 게: 껍데기로 앞을 막고 옆걸음으로 돌다가 집게를 내민다. 뒤가 비어 있다
    hurt: blockFront,
    turn(f, t, td, dt) { if (td > 250) return false; if (f.cool <= 0 && td < 160 && mayStrike(f)) pounce(f, t, .5, 340, .4, 2.3); else strafe(f, t, 115, dt, 1.1); return true; },
  },
  21: { // 익사한 선원: 멀리서 갈고리를 던져 끌어당긴다
    hit(f, h) { h.web = .8; say(h.x, h.y - 95, '젖은 손이 붙든다', '#8fe0d0', 14); },
    turn(f, t, td) { if (f.cool <= 0 && td > 130 && td < 340 && mayStrike(f)) { f.cool = 3.2; f.casting = .55; foeShot(f, t.x, t.y, 285, hitDmg(f, .5), '#8fe0d0', 10); Object.assign(S.shots[S.shots.length - 1], { pull: f, web: .5 }); return true; } },
  },
  0: { // 슬라임: 웅크렸다 폴짝. 세게 끝내지 않으면 둘로 갈라진다
    turn(f, t, td, dt) { f.beat = (f.beat ?? rand(0, 1)) + dt; if (f.beat % 1 < .45) return true; f.rush = 2.1; },
    die(f, heavy) {
      if (f.small || f.elite || heavy) return;
      for (const s of [-1, 1]) {
        const p = nearestWalk(mapNo(), f.x + s * 26, f.y + 6);
        const o = makeFoe(0, p.x, p.y, { ...f.def, name: '작은 슬라임', hp: f.def.hp * .35, dmg: f.def.dmg * .6, scale: f.def.scale * .62, speed: f.def.speed * 1.35 });
        S.foes.push(Object.assign(o, { small: true, vx: s * 260, cool: 1 }));
      }
    },
  },
  1: { // 박쥐: 머리 위를 맴돌다 한 마리씩 내리꽂힌다
    turn(f, t, td, dt) { if (f.cool <= 0 && td < 230 && mayStrike(f)) pounce(f, t, .35, 430, .6, rand(1.6, 2.8)); else strafe(f, t, 150, dt); return true; },
  },
  2: { // 들개: 눈을 마주치면 물러서고, 등을 보이면 덤빈다
    turn(f, t, td, dt) {
      if (td > 260) return false;
      f.nerve = (f.nerve || 0) + dt;
      const seen = facing(t, f) > .35;
      if (f.cool <= 0 && td < 190 && (!seen || f.nerve > 3.2) && mayStrike(f)) { f.nerve = 0; pounce(f, t, seen ? .45 : .28, 400, .42, 1.5); }
      else strafe(f, t, 135, dt, .85);
      return true;
    },
  },
  3: { // 고블린: 돈을 훔쳐 달아나고, 동료가 쓰러지면 겁을 먹는다
    hit(f, h) {
      if (f.thief || f.purse || save.gold <= 0) return;
      f.purse = Math.min(save.gold, 5 + S.region.level * 3); save.gold -= f.purse;
      say(f.x, f.y - 90, `골드 ${f.purse} 훔침!`, '#ffd56a', 16); sfx('pick');
      f.scare = 5;
    },
    turn(f, t, td, dt) {
      if (!(f.scare > 0)) return false;
      f.scare -= dt; f.walk += dt * 9;
      if (td < 420) { const p = nearestWalk(mapNo(), f.x + (f.x - t.x), f.y + (f.y - t.y)); move(f, p.x - f.x, p.y - f.y, f.def.speed * 1.45, dt); }
      return true;
    },
    die(f) {
      if (f.purse) { const back = Math.round(f.purse * 1.5); save.gold += back; say(f.x, f.y - 80, `골드 +${back} 되찾음`, '#ffd56a', 16); }
      for (const o of S.foes) if (o.type === 3 && o !== f && o.hp > 0 && !big(o) && !o.elite && !o.thief && dist(o, f) < 220 && Math.random() < .5) { o.scare = 1.6; o.windup = 0; say(o.x, o.y - 80, '히익!', '#cfe8a0', 14); }
    },
  },
  4: { // 코볼트: 멀찍이서 폭탄을 굴린다. 폭탄은 몬스터도 다친다
    turn(f, t, td, dt) {
      if (td > 330) return false;
      if (f.cool <= 0 && mayStrike(f)) {
        f.cool = 3; f.casting = .4;
        hazard({ x: t.x + rand(-20, 20), y: t.y + rand(-12, 12), r: 78, delay: 1.15, dmg: hitDmg(f, 1.5), both: f.max * .6, fx: 9 });
        say(f.x, f.y - 80, '받아라!', '#ffb04a', 14); return true;
      }
      if (td < 150) { const p = nearestWalk(mapNo(), f.x + (f.x - t.x), f.y + (f.y - t.y)); f.walk += dt * 8; move(f, p.x - f.x, p.y - f.y, f.def.speed * 1.1, dt); } else strafe(f, t, 210, dt, .7);
      return true;
    },
  },
  5: { // 좀비: 쓰러져도 한 번 더 일어난다. 세 번째 공격이나 기술로 끝내면 그대로 잠든다. 맞으면 발이 붙들린다
    hit(f, h) { h.web = .9; say(h.x, h.y - 95, '붙잡혔다', '#b0d890', 14); },
    cheat(f, heavy) {
      if (f.risen || f.elite || heavy) return false;
      f.risen = true; f.hp = 1; f.down = 2.6; f.windup = 0; f.stun = 0; f.poison = 0;
      return true;
    },
  },
  6: { hurt: blockFront }, // 해골병사: 정면을 방패로 막는다
  7: { // 리자드맨: 멀면 뛰어올라 내려찍는다
    turn(f, t, td) { if (f.cool <= 0 && td > 120 && td < 320 && mayStrike(f)) { crash(f, t, 72, .8, 1.3, .8); return true; } },
  },
  8: { // 하피: 떠서 깃털 세 갈래, 세 번째는 직접 덮친다
    turn(f, t, td, dt) {
      if (f.cool <= 0 && td < 320 && mayStrike(f)) {
        f.turnNo = (f.turnNo || 0) + 1;
        if (f.turnNo % 3 === 0) pounce(f, t, .4, 460, .7, 1.8);
        else {
          f.cool = 2.2; f.casting = .3;
          const a = Math.atan2(t.y - f.y, t.x - f.x);
          for (const s of [-.28, 0, .28]) foeShot(f, f.x + Math.cos(a + s) * 200, f.y + Math.sin(a + s) * 200, 290, hitDmg(f, .6), '#ffe0a0', 7);
        }
      } else strafe(f, t, 215, dt, .8);
      return true;
    },
  },
  10: { // 오크: 크게 휘두르고 헐떡인다. 휘두르는 자리의 몬스터도 다친다
    turn(f, t, td) { if (f.cool <= 0 && td < 95) { hazard({ x: (f.x + t.x) / 2, y: (f.y + t.y) / 2, r: 92, delay: .9, dmg: hitDmg(f, 1.4), both: f.def.dmg * 6, fx: 4, owner: f }); f.casting = .9; f.cool = 3.4; f.restNext = 1.2; return true; } },
  },
  11: { // 가고일: 날아올라 내려앉고, 반쯤 깎이면 돌로 굳어 회복한다
    turn(f, t, td, dt) {
      if (f.hp < f.max * .5 && !f.stoned) { f.stoned = true; f.stone = 3; say(f.x, f.y - 110, '돌로 굳는다', '#c8ccd4', 16); return true; }
      if (f.cool <= 0 && td < 320 && mayStrike(f)) { crash(f, t, 84, .9, 1.3, 1.1); return true; }
      strafe(f, t, 180, dt, .8); return true;
    },
    hurt(f, dmg, from, heavy) { if (!(f.stone > 0)) return dmg; if (heavy) { f.stone = 0; f.tired = 1.4; say(f.x, f.y - 110, '돌이 깨졌다!', '#ffd27a', 18); return dmg * 1.4; } return dmg * .1; },
  },
  12: { // 고스트: 사라졌다가 등 뒤에서 나타난다
    turn(f, t, td, dt) {
      if (f.cool > 0 || td > 300 || !mayStrike(f)) { strafe(f, t, 170, dt, .7); return true; }
      let clock = 0, back = false;
      f.veil = 1;
      f.act = dt2 => {
        clock += dt2;
        if (clock < 1) return false;
        if (!back) { back = true; const [ax, ay] = aim(t); f.x = clamp(t.x - ax * 52, 20, MAP_W - 20); f.y = clamp(t.y - ay * 34, 60, MAP_H - 10); f.veil = 0; f.tell = .5; face(f, t.x - f.x, t.y - f.y); effect(13, f.x, f.y - 30, 110, .3); }
        if (clock < 1.5) return false;
        f.tell = 0; f.cool = 2.6;
        if (dist(f, t) < 78) hurtHero(t, hitDmg(f, 1.2));
        return true;
      };
      return true;
    },
    hurt: (f, dmg) => f.veil > 0 ? dmg * .1 : dmg,
  },
  13: { // 거미: 거미줄로 발을 묶고 달려든다
    turn(f, t, td, dt) {
      if (t.web > 0) { f.rush = 1.7; return false; }
      if (f.cool <= 0 && td > 90 && td < 300 && mayStrike(f)) { f.cool = 2.8; f.casting = .35; foeShot(f, t.x, t.y, 270, hitDmg(f, .4), '#e8f0ff', 10); S.shots[S.shots.length - 1].web = 2; return true; }
      if (td > 110 && td < 300) { strafe(f, t, 190, dt, .8); return true; }
    },
  },
  14: { // 스톤 골렘: 멀면 바위를 던지고, 가까우면 땅을 두 번 울린다
    turn(f, t, td) {
      if (f.cool > 0 || td > 420) return false;
      if (td > 170) { hazard({ x: t.x, y: t.y, r: 86, delay: 1.1, dmg: hitDmg(f, 1.1), fx: 18, owner: f }); f.casting = .6; f.cool = 3.2; return true; }
      if (td < 110) {
        for (const [r, delay] of [[115, .95], [175, 1.7]]) hazard({ x: f.x, y: f.y, r, delay, dmg: hitDmg(f, 1.2), fx: 18, owner: f });
        f.casting = 1.7; f.cool = 4; f.restNext = 1.3; return true;
      }
    },
  },
  16: { // 서큐버스: 쫓아오는 하트. 다가서면 사라져 거리를 벌린다
    turn(f, t, td, dt) {
      f.blink = (f.blink || 0) - dt;
      if (td < 110 && f.blink <= 0) { f.blink = 5; effect(13, f.x, f.y - 30, 130, .35); Object.assign(f, randomWalk(mapNo(), t, 230, 330)); f.cool = Math.max(f.cool, .7); return true; }
      if (f.cool <= 0 && td < 420) { f.cool = 2.6; f.casting = .3; foeShot(f, t.x, t.y, 165, hitDmg(f, .9), '#ff6fd8', 11); Object.assign(S.shots[S.shots.length - 1], { life: 3.4, home: t, web: .8 }); return true; }
      if (td < 420) { strafe(f, t, 250, dt, .7); return true; }
    },
  },
  18: { // 데스나이트: 방패를 들고 다가와 세 걸음 연속으로 벤다
    hurt: blockFront,
    turn(f, t, td) {
      if (f.cool > 0 || td > 130) return false;
      let clock = 0, n = 0; f.tell = .6;
      f.act = dt => {
        clock += dt;
        if (n < 3 && clock >= n * .62) { n++; face(f, t.x - f.x, t.y - f.y); const d = Math.hypot(t.x - f.x, t.y - f.y) || 1, x = f.x + (t.x - f.x) / d * Math.min(d, 62), y = f.y + (t.y - f.y) / d * Math.min(d, 42); hazard({ x, y, r: n === 3 ? 92 : 70, delay: .6, dmg: hitDmg(f, n === 3 ? 1.3 : .8), fx: 3, owner: f }); f.tell = .6; f.step = [x - f.x, y - f.y]; }
        if (f.step && clock % .62 > .35) move(f, f.step[0], f.step[1], 90, dt);
        if (clock < 1.9) return false;
        f.tell = 0; f.cool = 3.2; f.tired = 1.4; return true;
      };
      return true;
    },
  },
};
const reel = (h, f) => { const d = Math.hypot(f.x - h.x, f.y - h.y) || 1, k = Math.min(110, d - 40) / d; if (k > 0) Object.assign(h, nearestWalk(mapNo(), h.x + (f.x - h.x) * k, h.y + (f.y - h.y) * k)); say(h.x, h.y - 110, '끌려간다!', '#8fe0d0', 17); };
// 몬스터의 몸 상태를 먼저 돌본다. 참이면 이번 순간은 움직이지 않는다
function foeBusy(f, dt) {
  if (f.air) updateGlide(f, dt);
  if (f.tell > 0 && !f.act) f.tell = 0;
  if (f.still) return true;
  if (f.down > 0) { f.down -= dt; if (f.down <= 0) { f.hp = f.max * .45; say(f.x, f.y - 80, '다시 일어난다!', '#b0d890', 16); sfx('growl'); } return true; }
  if (f.stun > 0) { if (!big(f)) { f.act = null; f.tell = 0; f.veil = 0; } return false; }
  if (f.stone > 0) { f.stone -= dt; f.hp = Math.min(f.max, f.hp + f.max * .09 * dt); return true; }
  if (f.casting <= 0 && f.restNext) { f.tired = f.restNext; f.restNext = 0; }
  if (f.tired > 0) { f.tired -= dt; return true; }
  return false;
}

// 무리는 아무렇게나 섞지 않고 정해진 짝으로 나온다
const SQUADS = [
  [[0, 0, 0], [2, 2, 2], [1, 1, 1], [0, 1, 1]],
  [[4, 3, 3], [2, 2, 4], [1, 1, 1], [3, 3, 3]],
  [[5, 5, 5], [6, 6, 12], [13, 13, 12], [5, 6, 6]],
  [[7, 7, 0], [13, 13, 7], [8, 8, 0], [0, 0, 13]],
  [[6, 6, 16], [11, 11, 6], [14, 16, 6], [14, 11, 16]],
  [[18, 16, 8], [8, 8, 11], [11, 11, 16], [18, 8, 16]],
  [[20, 20, 21], [21, 21, 12], [21, 21, 21], [6, 6, 21], [20, 20, 20]],
];
function squadList(count) {
  const out = [], size = save.party.length > 1 ? 3 : 2, pool = [...SQUADS[S.regionId]].sort(() => Math.random() - .5);
  for (let i = 0; out.length < count; i++) out.push(...pool[i % pool.length].slice(0, size));
  return out.slice(0, count);
}

// ── 보스: 외울 수 있는 악보와 빈틈 ──
Object.assign(MOVES, {
  rest(f) { f.open = S.time + 2.3; say(f.x, f.y - 130, '빈틈!', '#8ff0ff', 24); return 2.3; },
  late(f) { // 엇박 내려찍기: 일찍 구르면 맞는다
    hazard({ x: f.x, y: f.y, r: 185, delay: 1.7, frac: .45, fx: 4, owner: f }); return 1.7;
  },
  leap(f, t) { // 머리 위로 뛰어내린다
    const p = glide(f, t.x, t.y, .85, 130);
    hazard({ x: p.x, y: p.y, r: 105, delay: .85, frac: .36, fx: 4, owner: f }); return .95;
  },
  bombs(f, t) {
    for (let i = 0; i < 5; i++) { const p = i ? randomWalk(mapNo(), t, 60, 260) : t; hazard({ x: p.x, y: p.y, r: 76, delay: .95 + i * .16, frac: .28, both: 60, fx: 9 }); }
    return 1;
  },
  candles(f) { // 혼불이 살아 있는 동안 리치는 거의 다치지 않는다
    if (f.lit === (f.phase || 0)) return MOVES.burst(f); // 단계마다 한 번만 켠다
    f.lit = f.phase || 0;
    for (let i = 0; i < 3; i++) {
      const p = nearestWalk(mapNo(), f.x + Math.cos(i * 2.1 + .5) * 190, f.y + Math.sin(i * 2.1 + .5) * 120);
      S.foes.push(Object.assign(makeFoe(-1, p.x, p.y, { row: 12, name: '혼불', hp: 24, dmg: 0, speed: 0, scale: .62, ai: 'ward' }), { still: true }));
      effect(13, p.x, p.y - 30, 150, .5);
    }
    S.banner = { text: '혼불이 리치를 지킨다. 먼저 꺼라', t: 2.4 };
    return .8;
  },
  gaze(f) { // 석화의 눈: 등을 돌리고 있으면 안전하다
    hazard({ kind: 'gaze', x: f.x, y: f.y, r: 460, delay: 1.5, frac: .46, web: 2.2, fx: 12, owner: f });
    say(f.x, f.y - 140, '눈을 보지 마라!', '#d8a0ff', 22); return 1.6;
  },
  counter(f) { // 받아치기: 이때 대장이 치면 되돌려 준다. 기다리면 자세가 풀린다
    f.counter = S.time + 1.7; say(f.x, f.y - 130, '받아치기 자세', '#ffd56a', 20); return 1.75;
  },
  sky(f, t) { // 하늘로: 그림자를 쫓아 불을 뿜고 내려앉는다
    f.veil = 4.3; f.sky = true;
    for (let i = 0; i < 4; i++) later(f, .7 + i * .55, () => { const at = t.hp > 0 ? t : leader(); hazard({ kind: 'col', x: at.x, y: at.y, y0: at.y - 330, y1: at.y + 330, w: 62, delay: .85, frac: .36, fx: 9, owner: f }); });
    later(f, 3.1, () => { const at = leader(), p = nearestWalk(mapNo(), at.x, at.y); f.x = p.x; f.y = p.y; hazard({ x: p.x, y: p.y, r: 185, delay: 1.2, frac: .5, fx: 4, owner: f, then: () => { f.veil = 0; f.sky = false; S.shake = .6; } }); });
    return 4.5;
  },
  broadside(f, t) { // 유령선의 포격: 포탄 세 줄이 걸어온다. 한 줄은 비어 있다
    const safe = (Math.random() * 3) | 0, way = Math.random() < .5 ? 1 : -1;
    for (let i = 0; i < 6; i++) for (let r = 0; r < 3; r++) if (r !== safe) hazard({ x: t.x + way * (i - 2.5) * 125, y: t.y + (r - 1) * 100, r: 68, delay: 1.1 + i * .17, frac: .34, fx: 9, owner: f });
    return 1.5;
  },
  tide(f, t) { // 밀물이 줄지어 밀려온다: 막 지나간 자리로 굴러 넘는다
    const way = Math.random() < .5 ? 1 : -1, y = t.y;
    for (let i = 0; i < 6; i++) hazard({ kind: 'band', x: MAP_W / 2, x0: 0, x1: MAP_W, y: y + way * (i - 2.5) * 96, w: 46, delay: 1 + i * .32, frac: .32, fx: 10, owner: f });
    return 1.7;
  },
  vanish(f, t) { // 안개 속으로 사라졌다가 등 뒤에서 벤다
    f.veil = 1; effect(13, f.x, f.y - 50, 320, .6); say(f.x, f.y - 140, '안개 속으로…', '#8ff0d0', 20);
    later(f, 1.1, () => { const at = t.hp > 0 ? t : leader(), [ax, ay] = aim(at), p = nearestWalk(mapNo(), at.x - ax * 80, at.y - ay * 52); Object.assign(f, p, { veil: 0 }); face(f, at.x - f.x, 0); effect(13, f.x, f.y - 50, 300, .5); hazard({ x: p.x, y: p.y, r: 140, delay: .85, frac: .42, fx: 3, owner: f }); });
    return 2.1;
  },
  volley(f, t) { for (let i = -3; i <= 3; i++) foeShot(f, t.x, t.y + i * 60, 300, f.def.dmg * foeDmg() * .6, '#c77dff', 11); return .4; },
});
// [단계][악절]: 악절을 차례로 연주하고 끝에는 꼭 쉰다. 단계가 오르면 악보가 바뀐다
const SCRIPTS = {
  3:  [[['slam', 'leap'], ['bombs', 'leap', 'slam']], [['leap', 'leap', 'leap'], ['bombs', 'late']]],
  10: [[['charge', 'charge'], ['slam', 'late']], [['charge', 'charge', 'charge'], ['late', 'quake']]],
  17: [[['candles', 'rocks', 'ring'], ['chase', 'burst']], [['candles', 'ring', 'burst'], ['chase', 'rocks', 'ring']]],
  15: [[['venom', 'gaze'], ['charge', 'quake']], [['gaze', 'charge', 'gaze'], ['venom', 'rocks', 'quake']]],
  18: [[['cross', 'counter'], ['lanes', 'charge']], [['cross', 'counter'], ['lanes', 'ring'], ['charge', 'cross']]],
  27: [[['broadside', 'vanish'], ['tide', 'slam']], [['vanish', 'broadside', 'vanish'], ['tide', 'cross'], ['volley', 'ring']]],
  19: [[['volley', 'breath'], ['quake', 'charge'], ['sky']], [['sky', 'volley'], ['breath', 'chase', 'quake'], ['lanes', 'burst', 'charge']]],
};
function nextMove(f) {
  const list = SCRIPTS[f.type][Math.min(f.phase || 0, 1)];
  if (f.songOf !== (f.phase || 0)) { f.songOf = f.phase || 0; f.verse = 0; f.note = 0; }
  const verse = list[f.verse % list.length];
  if (f.note >= verse.length) { f.verse++; f.note = 0; return 'rest'; }
  return verse[f.note++];
}
// 보스가 받는 피해: 빈틈이면 더, 혼불이나 받아치기 자세면 거의 없다
function guardBoss(f, dmg, from) {
  if (f.veil > 0) return 0;
  if (f.counter > S.time) {
    if (from === leader() && f.counter < S.time + 1.25) { // 자세를 잡기 전에 날린 공격은 봐준다
      f.counter = 0; say(f.x, f.y - 130, '받아쳤다!', '#ff8a5a', 24); hazard({ x: f.x, y: f.y, r: 165, delay: .5, frac: .4, fx: 3, owner: f }); sfx('crit'); }
    return dmg * .05;
  }
  if (f.type === 17 && S.foes.some(o => o.still && o.hp > 0)) return dmg * .3;
  return f.open > S.time ? dmg * 1.5 : dmg;
}

// ── 방의 목표 ──
// hold 원을 지킨다 / seal 흩어진 봉화 셋 / ember 불씨를 안고 달린다 / hunt 불씨 도둑을 잡는다 / boss 수호자
const TASKS = [['hold', 'ember', 'boss'], ['seal', 'hunt', 'boss'], ['ember', 'seal', 'boss'], ['hunt', 'hold', 'boss'], ['seal', 'ember', 'boss'], ['hold', 'hunt', 'seal'], ['ember', 'seal', 'boss']];
const TASK_LINE = { hold: '등불 곁을 지키며 불을 키운다', seal: '흩어진 봉화 셋을 밝힌다', ember: '불씨를 등불까지 옮긴다', hunt: '불씨 도둑을 쫓는다', boss: '수호자를 쓰러뜨린다' };
function startTask() {
  const kind = (S.road?.room === S.room && S.road.task) || TASKS[S.regionId][S.room], m = mapNo(), lamp = spot('lamp'), k = S.task = { kind, t: 0 };
  if (kind === 'seal') {
    k.fires = [];
    for (let i = 0; i < 3; i++) {
      let p; for (let n = 0; n < 12; n++) { p = randomWalk(m, lamp, 260); if (k.fires.every(q => Math.hypot(q.x - p.x, q.y - p.y) > 420)) break; }
      k.fires.push({ ...p, t: 0, lit: false });
    }
  } else if (kind === 'ember') Object.assign(k, { ...randomWalk(m, lamp, 650), rest: 0 });
  else if (kind === 'hunt') {
    const p = randomWalk(m, leader(), 450), f = makeFoe(3, p.x, p.y, { ...MONSTERS[3], name: '불씨 도둑', speed: 158, scale: 1.05, dmg: MONSTERS[3].dmg * 1.1 });
    f.hp = f.max = f.max * (1.6 + .7 * save.party.length); f.thief = true; f.puff = 5;
    S.foes.push(f); k.foe = f;
  }
}
const taskLine = () => {
  const k = S.task; if (!k) return null;
  if (k.held) return '불씨를 등불로 가져간다';
  return TASK_LINE[k.kind] + (k.kind === 'seal' ? ` ${k.fires.filter(f => f.lit).length}/3` : '');
};
function taskGoals() { // 화살표와 작은 지도에 보여 줄 곳
  const k = S.task, lamp = { ...spot('lamp'), label: '등불' };
  if (!k || k.held) return [lamp];
  if (k.kind === 'seal') return k.fires.filter(f => !f.lit).map(f => ({ x: f.x, y: f.y, label: '봉화' }));
  if (k.kind === 'ember') return [{ x: k.x, y: k.y, label: '불씨' }];
  if (k.kind === 'hunt' && k.foe?.hp > 0) return [{ x: k.foe.x, y: k.foe.y, label: '불씨 도둑' }];
  return [lamp];
}
function thiefTurn(f, t, td, dt) { // 쫓기면 달아나고, 이따금 숨이 차 멈춘다
  f.puff -= dt;
  if (f.puff <= 0) { f.puff = 4.2; f.tired = 1.7; f.to = null; say(f.x, f.y - 90, '헉헉…', '#ffe0a0', 17); return; }
  if (td > 380 && !f.to) return;
  if (!f.to || dist(f, f.to) < 40 || (f.toFor = (f.toFor || 0) + dt) > 4) {
    let best = null, far = -1; for (let i = 0; i < 6; i++) { const p = randomWalk(mapNo(), f, 260, 800), d = Math.hypot(p.x - t.x, p.y - t.y); if (d > far) { far = d; best = p; } }
    f.to = best; f.toFor = 0;
  }
  const [dx, dy] = pathDir(mapNo(), f, f.to);
  f.walk += dt * 11; face(f, dx, dy); move(f, dx, dy, f.def.speed, dt);
}
function ambush(at, n) {
  const list = squadList(n);
  for (const type of list) { const p = randomWalk(mapNo(), at, 170, 420); S.foes.push(makeFoe(type, p.x, p.y)); effect(13, p.x, p.y - 20, 110, .4); }
}
const waveSize = () => Math.min(S.tier > 2 ? 3 : 2, S.party.length);
function updateTask(dt) { // 참이면 등불이 켜진다
  const k = S.task, me = leader(), lamp = spot('lamp');
  k.t += dt;
  if (k.held) {
    k.x = me.x; k.y = me.y; k.grace -= dt;
    if (!k.safe && (k.wave = (k.wave ?? 2) - dt) <= 0 && S.foes.length < 11) { k.wave = 5; ambush(me, waveSize()); }
    return dist(me, lamp) < 75;
  }
  if (k.kind === 'seal') {
    for (const f of k.fires) {
      if (f.lit || dist(me, f) > 78) continue;
      if ((f.t += dt) < 1.4) continue;
      f.lit = true; effect(9, f.x, f.y - 40, 240, .6); sfx('lamp'); S.shake = .2;
      const left = k.fires.filter(o => !o.lit).length;
      if (!left) return true;
      say(f.x, f.y - 110, `봉화가 타오른다! 남은 봉화 ${left}`, '#ffe08a', 18);
      ambush(f, waveSize() + 1);
    }
    return false;
  }
  if (k.kind === 'ember') {
    k.rest -= dt;
    if (k.rest <= 0 && dist(me, k) < 46) { k.held = true; k.grace = 1.2; sfx('pick'); S.banner = { text: '불씨를 안았다. 맞으면 떨어뜨린다', t: 2.2 }; }
    return false;
  }
  if (k.kind === 'hunt') {
    if (k.foe.hp <= 0) { Object.assign(k, { held: true, safe: true }); S.banner = { text: '불씨를 되찾았다. 등불로 가자', t: 2.4 }; sfx('pick'); }
    return false;
  }
  if (dist(me, lamp) >= 130) { S.progress = Math.max(0, S.progress - dt * .5); return false; }
  if (k.kind === 'boss') return (S.progress += dt * LIGHT_TIME / 1.2) >= LIGHT_TIME; // 수호자를 꺾었으면 바로 켜진다
  const crowded = S.foes.some(f => !f.asleep && dist(f, lamp) < 100);
  S.progress += dt * (crowded ? .5 : 1);
  if ((S.waveTimer -= dt) <= 0 && S.progress < LIGHT_TIME - 3 && S.foes.length < 12) { S.waveTimer = 4.5 + S.lit; ambush(lamp, waveSize()); }
  return S.progress >= LIGHT_TIME;
}
function dropEmber(h) {
  const k = S.task;
  if (!k?.held || k.safe || h !== leader() || k.grace > 0) return;
  Object.assign(k, nearestWalk(mapNo(), h.x + rand(-60, 60), h.y + rand(-40, 40)), { held: false, rest: .7 });
  say(h.x, h.y - 110, '불씨를 놓쳤다!', '#ffb04a', 20);
}
function drawFire(x, y, size, on = true) {
  glow(x, y, 20 * size, '#000', .5, .45);
  ctx.globalCompositeOperation = 'lighter';
  const c = on ? '#ffb04a' : '#5a80b0';
  glow(x, y - 14, 46 * size, c, on ? .7 : .3);
  for (let i = 0; i < (on ? 7 : 3); i++) { const q = (S.time * .9 + i / 7) % 1; glow(x + Math.sin(i * 2.6 + S.time * 3) * 9 * size, y - 8 - q * 44 * size, (11 * (1 - q) + 2) * size, i % 2 ? '#ffe08a' : c, 1 - q); }
  ctx.globalCompositeOperation = 'source-over';
}
function drawTask(units) {
  const k = S.task; if (!k) return;
  const put = (x, y, draw) => units.push({ y, draw });
  if (k.kind === 'seal') for (const f of k.fires) put(f.x, f.y, () => {
    if (!f.lit) { ctx.setLineDash([9, 7]); ellipse(f.x, f.y, 78, 49, null, 'rgba(255,214,120,.75)'); ctx.setLineDash([]); }
    for (let i = -1; i < 2; i++) { ctx.fillStyle = '#4a4038'; ctx.strokeStyle = '#1a1410'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(f.x + i * 14, f.y + Math.abs(i) * -3, 13, 9, 0, 0, 7); ctx.fill(); ctx.stroke(); }
    drawFire(f.x, f.y - 6, f.lit ? 1.25 : .5, f.lit);
    if (f.t && !f.lit) gauge(f.x - 30, f.y - 70, 60, 6, f.t / 1.4, GOLDC);
  });
  if (k.held) put(leader().x, leader().y + 1, () => drawFire(leader().x, leader().y - 92, .7));
  else if (k.kind === 'ember') put(k.x, k.y, () => { drawFire(k.x, k.y, 1); });
  if (k.kind === 'hunt' && k.foe.hp > 0) put(k.foe.x, k.foe.y + 1, () => drawFire(k.foe.x, k.foe.y - 84, .6));
}
