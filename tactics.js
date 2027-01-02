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
  22: { // 해파리: 곁을 떠다니다 몸 둘레에 전기를 흘린다. 쓰러진 자리에서도 한 번 더 튄다
    turn(f, t, td, dt) {
      if (td > 300) return false;
      if (f.cool <= 0 && td < 135 && mayStrike(f)) { hazard({ x: f.x, y: f.y, r: 104, delay: .9, dmg: hitDmg(f, 1.1), web: .7, fx: 11, owner: f }); f.casting = .9; f.cool = 3; f.restNext = .8; }
      else strafe(f, t, f.cool <= 0 ? 90 : 165, dt, 1.1);
      return true;
    },
    die(f) { hazard({ x: f.x, y: f.y, r: 78, delay: .85, dmg: hitDmg(f, .4), fx: 11 }); say(f.x, f.y - 70, '찌릿!', '#9ff0ff', 15); },
  },
  23: { // 어인 전사: 작살을 던지고 이어서 뛰어든다. 동족이 쓰러지면 성을 낸다
    turn(f, t, td, dt) {
      if (f.fury > 0) { f.fury -= dt; f.rush = 1.5; }
      if (td > 340) return false;
      if (f.cool <= 0 && td > 90 && mayStrike(f)) {
        f.turnNo = (f.turnNo || 0) + 1;
        if (f.turnNo % 2 && td > 150) { f.casting = .5; f.cool = .9; foeShot(f, t.x, t.y, 400, hitDmg(f, .45), '#ff9a8a', 9); }
        else pounce(f, t, .5, 430, .5, f.fury > 0 ? 1.2 : 2.4);
        return true;
      }
      if (td > 120 && f.cool > 0) { strafe(f, t, 170, dt, .9); return true; }
    },
    die(f) { for (const o of S.foes) if (o.type === 23 && o !== f && o.hp > 0 && dist(o, f) < 280) { o.fury = 5; o.cool = Math.min(o.cool, .5); say(o.x, o.y - 95, '성났다!', '#ff8a6a', 16); } },
  },
  24: { // 태엽 병정: 갓 감았을 때는 빠르고 점점 느려지다 멈춘다. 등의 태엽을 맞으면 더 아프다
    turn(f, t, td, dt) {
      f.spring = (f.spring ?? rand(4, 7)) - dt;
      if (f.spring <= 0 && f.windup <= 0) { f.spring = 7; f.tired = 2.4; say(f.x, f.y - 100, '태엽이 풀렸다', '#ffe0a0', 15); return true; }
      f.rush = .8 + .13 * f.spring;
    },
    hurt: (f, dmg, from) => dmg * (f.tired > 0 || atBack(from, f) ? 1.5 : 1),
  },
  25: { // 태엽 거미: 멀면 외눈으로 빛줄기를 쏘고, 가까우면 덮친다. 멈춘 병정의 태엽을 감아 준다
    turn(f, t, td, dt) {
      const o = S.foes.find(o => o.type === 24 && o.hp > 0 && o.tired > .6 && dist(o, f) < 260);
      if (o && f.cool < 1) { o.tired = 0; o.spring = 7; f.cool = 1.4; say(o.x, o.y - 100, '끼릭! 감겼다', '#ffd56a', 15); sfx('ui'); return true; }
      if (td > 380) return false;
      if (f.cool <= 0 && mayStrike(f)) {
        if (td < 120) pounce(f, t, .45, 380, .42, 2.2);
        else { const s = Math.sign(t.x - f.x) || 1, a = f.x + s * 20, b = f.x + s * 420; hazard({ kind: 'band', x: (a + b) / 2, x0: Math.min(a, b), x1: Math.max(a, b), y: t.y, w: 28, delay: .9, dmg: hitDmg(f, .9), fx: 11, owner: f }); f.casting = .9; f.cool = 3; f.restNext = .7; }
      } else strafe(f, t, 210, dt, .9);
      return true;
    },
  },
  30: { // 모래 전갈: 모래 밑으로 파고들어 발밑에서 솟는다. 빗나가면 꼬리가 바닥에 박힌다
    hurt: (f, dmg) => f.veil > 0 ? dmg * .1 : f.tired > 0 ? dmg * 1.5 : dmg,
    turn(f, t, td, dt) {
      if (td > 380) return false;
      if (f.cool > 0 || !mayStrike(f)) { strafe(f, t, 180, dt, .9); return true; }
      let clock = 0, at = null, next = 0;
      f.veil = 1; say(f.x, f.y - 60, '스르륵…', '#ffe0a0', 15);
      f.act = dt2 => {
        clock += dt2;
        if (!at) {
          if (clock >= next) { next += .18; effect(18, f.x, f.y - 8, 46, .3); } // 지나간 자리에 모래가 인다
          if (clock < .9) { const [dx, dy] = pathDir(mapNo(), f, t); if (dist(f, t) > 20) move(f, dx, dy, 240, dt2); return false; }
          at = nearestWalk(mapNo(), t.x, t.y); Object.assign(f, at);
          hazard({ x: at.x, y: at.y, r: 74, delay: .8, dmg: hitDmg(f, 1.1), web: .6, fx: 18, owner: f });
        }
        if (clock < 1.7) return false;
        f.veil = 0; f.cool = 3; f.tired = 1.5; say(f.x, f.y - 95, '꼬리가 박혔다!', '#ffe0a0', 15); return true;
      };
      return true;
    },
  },
  31: { // 마법서: 소리 내어 읽으면 책장이 날아온다. 읽는 동안 기술로 치면 덮인다
    hurt(f, dmg, from, heavy) {
      if (heavy && f.reading > S.time) {
        f.reading = 0; f.casting = 0; f.restNext = 0; f.shut = S.time + 2.4; f.tired = 2.4; f.cool = 3;
        S.queue = S.queue.filter(q => q.f !== f); say(f.x, f.y - 95, '탁! 덮였다', '#ffd0a0', 18); sfx('heavy');
      }
      return f.shut > S.time ? dmg * 1.5 : dmg;
    },
    turn(f, t, td, dt) {
      if (td > 380) return false;
      if (f.cool <= 0 && mayStrike(f)) {
        f.turnNo = (f.turnNo || 0) + 1;
        if (f.turnNo % 3 === 0 && td < 240) { pounce(f, t, .5, 400, .55, 2.2); return true; }
        f.reading = S.time + 1.5; f.casting = 1.7; f.cool = 2.8; f.restNext = .5;
        say(f.x, f.y - 95, ['「옛날 옛적에…」', '「제 삼 장, 물림」', '「읽지 마시오」'][f.turnNo % 3], '#ffe8c0', 15);
        later(f, 1.3, () => { const a = Math.atan2(t.y - f.y, t.x - f.x); for (const s of [-.5, -.25, 0, .25, .5]) foeShot(f, f.x + Math.cos(a + s) * 200, f.y + Math.sin(a + s) * 200, 260, hitDmg(f, .45), '#fff0d0', 8); });
        return true;
      }
      strafe(f, t, 220, dt, .8); return true;
    },
  },
  32: { // 폭풍 정령: 둘이 마주 서면 사이에 번개를 잇는다. 혼자면 번개를 두 번 떨어뜨린다. 쓰러지면 바람이 터진다
    turn(f, t, td, dt) {
      if (td > 380) return false;
      if (f.cool > 0 || !mayStrike(f)) { strafe(f, t, 200, dt, .9); return true; }
      const o = S.foes.find(o => o !== f && o.type === 32 && o.hp > 0 && !o.asleep && o.casting <= 0 && o.stun <= 0 && dist(o, f) > 110 && dist(o, f) < 460);
      if (o) {
        const n = Math.round(dist(f, o) / 58);
        for (let i = 0; i <= n; i++) hazard({ x: f.x + (o.x - f.x) * i / n, y: f.y + (o.y - f.y) * i / n, r: 38, delay: 1.1, dmg: hitDmg(f, .9), fx: 11, owner: f });
        for (const s of [f, o]) { s.casting = 1.1; s.cool = 3.2; s.restNext = .7; }
        say(f.x, f.y - 95, '파직!', '#ffe86a', 16); return true;
      }
      for (const k of [0, 1]) later(f, k * .5, () => hazard({ x: t.x, y: t.y, r: 62, delay: .85, dmg: hitDmg(f, .9), fx: 11, owner: f }));
      f.casting = 1.3; f.cool = 3; f.restNext = .6; return true;
    },
    die(f) {
      effect(6, f.x, f.y - 30, 190, .4);
      for (const h of living()) { const d = dist(h, f) || 1; if (h.dash <= 0 && d < 130) Object.assign(h, nearestWalk(mapNo(), h.x + (h.x - f.x) / d * 70, h.y + (h.y - f.y) / d * 45)); }
      for (const o of S.foes) if (o !== f && o.hp > 0 && !big(o) && dist(o, f) < 130) { o.vx = (Math.sign(o.x - f.x) || 1) * 420; o.stun = Math.max(o.stun, .6); }
    },
  },
  33: { // 날개 수호병: 앞은 막고, 날아올라 창으로 내리꽂는다. 창이 박힌 동안은 막지 못한다
    hurt: blockFront,
    turn(f, t, td, dt) {
      if (td > 380) return false;
      if (f.cool > 0 || !mayStrike(f)) { strafe(f, t, 150, dt, .9); return true; }
      if (td > 130) { crash(f, t, 76, .95, 1.3, 1.7); later(f, 1, () => say(f.x, f.y - 110, '창이 박혔다!', '#ffe0a0', 15)); return true; }
      const s = Math.sign(t.x - f.x) || 1, a = f.x, b = f.x + s * 210;
      hazard({ kind: 'band', x: (a + b) / 2, x0: Math.min(a, b), x1: Math.max(a, b), y: t.y, w: 30, delay: .75, dmg: hitDmg(f), fx: 3, owner: f });
      f.casting = .8; f.cool = 2.4; f.restNext = .7; return true;
    },
  },
  34: { // 얼음 망령: 바라보는 동안은 꼼짝하지 않고 얼음만 던진다. 등을 돌리면 다가와 붙든다
    hit(f, h) { h.web = 1; say(h.x, h.y - 95, '몸이 언다!', '#a8e8ff', 15); },
    turn(f, t, td, dt) {
      if (td > 420) return false;
      if (td > 105 && facing(t, f) > .55) {
        if (f.cool <= 0 && mayStrike(f)) { f.cool = 3.4; f.casting = .5; foeShot(f, t.x, t.y, 210, hitDmg(f, .6), '#a8e8ff', 11); S.shots[S.shots.length - 1].web = .6; }
        face(f, t.x - f.x, t.y - f.y); return true;
      }
      if (td < 125 && f.cool <= 0 && mayStrike(f)) pounce(f, t, .4, 360, .35, 2.2);
      else if (td > 90) { f.walk += dt * 9; move(f, t.x - f.x, t.y - f.y, f.def.speed * 1.9, dt); }
      return true;
    },
  },
  35: { // 어둠의 등대지기: 등불이 켜진 동안 곁의 무리가 절반만 다친다. 기술로 때리면 등불이 꺼진다
    hurt(f, dmg, from, heavy) { if (heavy && from && !(f.lampOff > S.time)) { f.lampOff = S.time + 7; say(f.x, f.y - 110, '등불이 꺼졌다!', '#9ad8ff', 17); } return dmg; },
    turn(f, t, td, dt) {
      if (td > 430) return false;
      if (f.lampOff > S.time) { if (td < 130 && f.cool <= 0 && mayStrike(f)) pounce(f, t, .5, 320, .4, 2.2); else strafe(f, t, 110, dt, 1.2); return true; }
      if (f.cool > 0 || !mayStrike(f)) { strafe(f, t, 210, dt, .8); return true; }
      const way = Math.random() < .5 ? 1 : -1, a0 = Math.atan2((t.y - f.y) * 1.6, t.x - f.x) - way * .55; // 등대 불빛처럼 훑는다
      for (let i = 0; i < 4; i++) later(f, i * .28, () => { for (const d of [90, 165, 240, 315]) hazard({ x: f.x + Math.cos(a0 + way * i * .37) * d, y: f.y + Math.sin(a0 + way * i * .37) * d / 1.6, r: 42, delay: .85, dmg: hitDmg(f, .9), fx: 12, owner: f }); });
      f.casting = 1.7; f.cool = 4.2; f.restNext = .9; return true;
    },
  },
  26: { // 조개 괴물: 다물고 있으면 거의 안 먹힌다. 물을 빨아들일 때나 세게 두드리면 속살이 드러난다
    hurt(f, dmg, from, heavy) {
      if (f.gape > S.time) return dmg * 1.35;
      if (heavy) { f.gape = S.time + 2.4; f.tired = 1.2; say(f.x, f.y - 90, '입이 벌어졌다!', '#ffd0e0', 18); return dmg; }
      return dmg * .25;
    },
    turn(f, t, td) {
      if (f.cool > 0 || td > 230 || !mayStrike(f)) return false;
      f.gape = S.time + 2.8; f.casting = 1.3; f.cool = 4; f.restNext = 1.4;
      suck(f, 240, 10, 1.2);
      hazard({ x: f.x, y: f.y, r: 102, delay: 1.3, dmg: hitDmg(f, 1.4), fx: 4, owner: f });
      say(f.x, f.y - 90, '빨려 든다!', '#9fe8ff', 15); return true;
    },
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
const atBack = (h, f) => !!h && (f.dir === 3 ? h.x < f.x - 14 : f.dir === 2 ? h.x > f.x + 14 : f.dir === 1 ? h.y > f.y + 10 : h.y < f.y - 10); // 등 뒤에 서 있는가
// 등을 돌린 그림으로 껍데기만 보인다: 다문 조개, 껍데기에 숨은 소라게, 덮인 책
const shutIn = f => f.shellUp > S.time || f.shut > S.time || (f.type === 26 && !(f.gape > S.time));
// 물을 빨아들인다: 둘레의 영웅이 조금씩 끌려온다
function suck(f, r, step, time) {
  for (let i = 1; i <= time * 15; i++) later(f, i / 15, () => { for (const h of living()) { const d = dist(h, f); if (h.dash <= 0 && d < r && d > 46) Object.assign(h, nearestWalk(mapNo(), h.x + (f.x - h.x) / d * step * .6, h.y + (f.y - h.y) / d * step * .6)); } });
}
// 켜진 등불 곁에 있는 몬스터는 절반만 다친다
const keeperLit = o => o.type === 35 && o.hp > 0 && !o.asleep && !(o.lampOff > S.time);
const shaded = f => !big(f) && S.region.whale && S.foes.some(o => o !== f && keeperLit(o) && dist(o, f) < 200);
// 바람이 분다: wait 뒤부터 time 동안 영웅들이 옆으로 밀린다. 구르는 동안은 밀리지 않는다
function blow(f, way, step, time, wait = 0) {
  S.wind = { way, from: S.time + wait, until: S.time + wait + time };
  for (let i = 1; i <= time * 15; i++) later(f, wait + i / 15, () => { for (const h of living()) if (h.dash <= 0) Object.assign(h, nearestWalk(mapNo(), h.x + way * step, h.y)); });
}
function drawStorm(t) { // 바람 줄기와, 번개가 노리는 표식
  const w = S.wind;
  if (w && S.time < w.until) {
    const on = S.time > w.from; ctx.strokeStyle = '#eaf6ff'; ctx.lineWidth = on ? 2.4 : 1.4;
    for (let i = 0; i < 26; i++) {
      const wide = worldW() + 300, k = ((t * (on ? 620 : 160) * (.7 + .6 * ((i * .37) % 1)) + i * 211) % wide), x = S.camx - 150 + (w.way > 0 ? k : wide - k), y = S.camy + ((i * 97.3) % worldH()), l = (on ? 90 : 30) * w.way;
      ctx.globalAlpha = on ? .5 : .28; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + l * .5, y - 7, x + l, y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  for (const o of S.foes) if (keeperLit(o)) ellipse(o.x, o.y, 200, 125, 'rgba(255,150,60,.06)', 'rgba(255,170,90,.35)');
  const l = S.moonlit;
  if (l && S.time < l.until && l.by === S.mid && l.by.hp > 0) { // 달빛이 고인 자리
    const k = Math.min(1, (S.time - l.from) * 3);
    ctx.globalCompositeOperation = 'lighter'; glow(l.x, l.y, 230 * k, '#cfe2ff', .75, .62); glow(l.x, l.y - 190, 74, '#dfeaff', .4 * k, 4); ctx.globalCompositeOperation = 'source-over';
    ellipse(l.x, l.y, 135 * k, 84 * k, 'rgba(235,243,255,.28)', '#f4f8ff');
  }
  const m = S.mark;
  if (m && S.time < m.until && m.by === S.mid && m.by.hp > 0) {
    const k = (m.until - S.time) / 1.9, r = 125 * (1 + .5 * k);
    ellipse(m.h.x, m.h.y, 125, 78, 'rgba(255,232,90,.14)', 'rgba(255,232,90,.55)');
    ctx.setLineDash([16, 12]); ctx.lineDashOffset = -t * 60; ellipse(m.h.x, m.h.y, r, r / 1.6, null, '#ffe86a'); ctx.setLineDash([]);
  }
}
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
  [[22, 22, 22], [23, 23, 22], [26, 22, 22], [23, 23, 23], [26, 23, 20], [20, 20, 23]],
  [[24, 24, 24], [24, 24, 25], [25, 25, 24], [4, 4, 24], [14, 25, 24]],
  [[30, 30, 30], [31, 31, 31], [30, 30, 31], [31, 12, 12], [11, 30, 31]],
  [[32, 32, 32], [33, 33, 33], [32, 32, 33], [8, 8, 32], [33, 11, 32]],
  [[34, 34, 34], [34, 34, 35], [35, 34, 21], [12, 12, 35], [35, 35, 34]],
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
  gale(f, t) { // 강풍: 바람이 몰아가는 쪽에 회오리가 선다. 바람을 거슬러 걷는다
    const way = t.x > spot('lamp').x ? (Math.random() < .7 ? -1 : 1) : (Math.random() < .7 ? 1 : -1);
    blow(f, way, 7, 1.9, .3); say(f.x, f.y - 160, way > 0 ? '강풍 ▶▶' : '◀◀ 강풍', '#d8f0ff', 24);
    hazard({ kind: 'col', x: t.x + way * 215, y: t.y, y0: t.y - 420, y1: t.y + 420, w: 130, delay: 2.2, frac: .28, fx: 6, owner: f });
    return 2.3;
  },
  bolt(f) { // 따라오는 번개: 대장을 쫓다가 떨어진다. 그리핀 곁으로 데려가면 제 번개에 맞고 멍해진다
    const h = leader(); S.mark = { h, until: S.time + 1.9, by: f }; say(h.x, h.y - 120, '번개가 노린다!', '#ffe86a', 20); sfx('ui');
    later(f, 1.9, () => {
      const at = { x: h.x, y: h.y };
      hazard({ ...at, r: 125, delay: .8, frac: .29, fx: 11, owner: f, then: () => {
        if (f.hp <= 0 || dist(f, at) > 175) return;
        f.open = S.time + 2.8; f.casting = Math.max(f.casting, 2.8); S.flash = .2; say(f.x, f.y - 150, '제 번개에 맞았다! 빈틈!', '#8ff0ff', 24); sfx('crit');
      } });
    });
    return 2.9;
  },
  twister(f) { // 회오리 일곱이 사방으로 천천히 흩어진다
    const a0 = Math.random() * 6.28;
    for (let i = 0; i < 7; i++) { const a = a0 + i / 7 * 6.283; foeShot(f, f.x + Math.cos(a) * 200, f.y + Math.sin(a) * 200, 135, hitDmg(f, .35), '#d8f0ff', 17); Object.assign(S.shots[S.shots.length - 1], { life: 4.2, web: .8 }); }
    return .8;
  },
  swoop(f, t) { // 구름 위로 올라가 가로로 세 번 훑고 내려앉는다
    f.veil = 4; f.sky = true; say(f.x, f.y - 150, '위다!', '#d8f0ff', 22);
    for (let i = 0; i < 3; i++) later(f, .5 + i * .7, () => { const at = t.hp > 0 ? t : leader(); hazard({ kind: 'band', x: at.x, x0: 0, x1: MAP_W, y: at.y, w: 54, delay: .9, frac: .25, fx: 6, owner: f }); });
    later(f, 2.9, () => { const at = leader(), p = nearestWalk(mapNo(), at.x, at.y); f.x = p.x; f.y = p.y; hazard({ x: p.x, y: p.y, r: 150, delay: .95, frac: .32, fx: 4, owner: f, then: () => { f.veil = 0; f.sky = false; S.shake = .5; } }); });
    return 4;
  },
  moonlight(f, t) { // 큰 물이 들이친다. 뱃속의 달빛이 새어 고인 자리만 안전하다. 격해지면 자리가 한 번 더 옮겨 간다
    const n = f.phase ? 2 : 1; let at = { x: t.x, y: t.y };
    S.banner = { text: '달빛이 고인 자리로!', t: 1.8 };
    for (let i = 0; i < n; i++) {
      const p = at = randomWalk(mapNo(), at, 110, 230);
      later(f, .05 + i * 2.5, () => {
        S.moonlit = { ...p, from: S.time, until: S.time + 2.5, by: f }; sfx('ui');
        hazard({ kind: 'ring', ...p, r: 1100, inner: 135, delay: 2.4, frac: .28, fx: 10, owner: f, then: () => {
          S.shake = .4;
          if (dist(leader(), p) < 135) for (const h of living()) { h.hp = Math.min(h.max, h.hp + h.max * .06); say(h.x, h.y - 100, '달빛', '#dfeaff', 15); }
        } });
      });
    }
    return n * 2.5 + .2;
  },
  breach(f) { // 물속으로 사라졌다가 발밑에서 솟구친다. 물결이 두 번 번지고, 고래는 잠시 배를 깔고 눕는다
    f.veil = 9; f.sky = true; effect(10, f.x, f.y - 40, 380, .6); say(f.x, f.y - 150, '가라앉는다…', '#a8ccff', 22);
    later(f, .9, () => { const at = leader(), p = nearestWalk(mapNo(), at.x, at.y); f.x = p.x; f.y = p.y; hazard({ ...p, r: 165, delay: 1.25, frac: .32, fx: 10, owner: f, then: () => {
      f.veil = 0; f.sky = false; S.shake = .6; sfx('boom');
      for (const [r, inner, delay] of [[300, 175, .7], [440, 310, 1.2]]) hazard({ kind: 'ring', ...p, r, inner, delay, frac: .18, fx: 10, owner: f });
      f.open = S.time + 2.6; f.casting = Math.max(f.casting, 2.6); say(f.x, f.y - 150, '배를 깔고 누웠다! 빈틈!', '#8ff0ff', 24);
    } }); });
    return 2.3;
  },
  choir(f, t) { // 고래의 노래: 소리가 둥글게 번진다. 한쪽은 꼭 비어 있고, 빈 쪽이 조금씩 돈다
    const a0 = Math.atan2(t.y - f.y, t.x - f.x) + rand(-.8, .8), way = Math.random() < .5 ? 1 : -1; say(f.x, f.y - 160, '우우웅—', '#c8d8ff', 24);
    for (let w = 0; w < 3; w++) later(f, .5 + w * .75, () => { for (let i = 3; i < 16; i++) { const a = a0 + way * w * .5 + (i - 1) / 16 * 6.283; foeShot(f, f.x + Math.cos(a) * 200, f.y + Math.sin(a) * 200, 175, hitDmg(f, .27), '#b8ccff', 12); S.shots[S.shots.length - 1].life = 3.6; } });
    return 2.4;
  },
  riddle(f, t) { // 수수께끼: 참이면 ○, 거짓이면 ✕ 쪽에 선다. 대장이 미리 맞는 쪽에 서 있으면 스핑크스가 놀란다
    const i = f.asked = ((f.asked ?? (Math.random() * RIDDLES.length | 0)) + 1 + (Math.random() * 3 | 0)) % RIDDLES.length, [q, yes] = RIDDLES[i];
    const mid = spot('lamp'), x = clamp(t.x, mid.x - 260, mid.x + 260), y = clamp(t.y, mid.y - 90, mid.y + 150), right = yes ? -1 : 1; // ○ 는 왼쪽
    S.riddle = { x, y, right, t: S.time, until: S.time + 3.5, by: f };
    S.banner = { text: `「${q}」`, t: 3.2 }; sfx('ui');
    later(f, 2.6, () => {
      const me = leader(), good = (me.x - x) * right > 0;
      hazard({ kind: 'band', x: right > 0 ? x / 2 : (x + MAP_W) / 2, x0: right > 0 ? 0 : x, x1: right > 0 ? x : MAP_W, y, w: 420, delay: .9, frac: .32, fx: 13, owner: f });
      say(me.x, me.y - 110, good ? '정답!' : '오답!', good ? '#9dffb0' : '#ff8a6a', 24);
      if (good) later(f, .95, () => { f.open = S.time + 2.6; f.casting = Math.max(f.casting, 2.6); say(f.x, f.y - 150, '맞혔다! 빈틈!', '#8ff0ff', 24); sfx('crit'); });
    });
    return 3.6;
  },
  stars(f, t) { // 별자리: 바닥에 별이 이어지고, 이어진 차례대로 떨어진다
    let x = t.x - 260, y = t.y + rand(-90, 90), n = 0;
    for (let i = 0; i < 5; i++) {
      const nx = x + 130, ny = t.y + (i % 2 ? 1 : -1) * rand(20, 130);
      hazard({ x, y, r: 74, delay: 1.1 + n * .1, frac: .32, fx: 11, owner: f }); n++;
      for (const k of [.38, .68]) { hazard({ x: x + (nx - x) * k, y: y + (ny - y) * k, r: 34, delay: 1.1 + n * .1, frac: .22, fx: 11, owner: f }); n++; }
      x = nx; y = ny;
    }
    return 1.6;
  },
  hourglass(f) { // 모래시계: 바깥 고리부터 안쪽으로 무너진다. 무너진 자리로 한 칸씩 나간다
    for (const [k, r, inner] of [[0, 430, 290], [1, 290, 150]]) later(f, .05 + k * .75, () => hazard({ kind: 'ring', x: f.x, y: f.y, r, inner, delay: 1.15, frac: .32, fx: 18, owner: f }));
    later(f, 1.55, () => hazard({ x: f.x, y: f.y, r: 150, delay: 1.15, frac: .36, fx: 18, owner: f }));
    say(f.x, f.y - 160, '시간이 다 되었다', '#ffe0a0', 22); return 2.7;
  },
  shelve(f) { // 책장에서 마법서를 불러낸다
    const n = S.foes.filter(o => o.hp > 0 && o.type === 31).length;
    for (let i = n; i < 2; i++) { const p = randomWalk(mapNo(), f, 140, 320); const o = Object.assign(makeFoe(31, p.x, p.y), { asleep: false, cool: 1.2 + i }); o.hp = o.max *= .45; S.foes.push(o); effect(13, p.x, p.y - 30, 130, .4); }
    say(f.x, f.y - 160, '참고 문헌!', '#ffe8c0', 22); return .9;
  },
  hands(f, t) { // 시계 바늘: 긴 바늘과 짧은 바늘이 몸 둘레를 돈다. 도는 쪽으로 같이 달리거나 품으로 들어간다
    const way = Math.random() < .5 ? 1 : -1, a0 = Math.atan2((t.y - f.y) * 1.6, t.x - f.x) - way * 1.2;
    const at = (a, d, r) => hazard({ x: f.x + Math.cos(a) * d, y: f.y + Math.sin(a) * d / 1.6, r, delay: .95, frac: .26, fx: 4, owner: f });
    for (let i = 0; i < 10; i++) later(f, i * .26, () => { for (const d of [125, 215, 305, 395]) at(a0 + way * i * .42, d, 50); if (i % 2 === 0) for (const d of [125, 210]) at(a0 + Math.PI + way * i * .2, d, 54); });
    say(f.x, f.y - 160, way > 0 ? '째깍, 째깍 ▶' : '◀ 째깍, 째깍', '#ffe0a0', 22);
    return 3.2;
  },
  piston(f, t) { // 주먹이 세 번 떨어진다. 마지막이 가장 넓다
    for (let i = 0; i < 3; i++) later(f, i * .6, () => { const at = t.hp > 0 ? t : leader(); hazard({ x: at.x, y: at.y, r: i === 2 ? 128 : 84, delay: .85, frac: i === 2 ? .34 : .24, fx: 4, owner: f }); });
    return 2.1;
  },
  steam(f, t) { // 증기 기둥: 한 줄 걸러 솟고, 곧바로 나머지 줄이 솟는다
    for (const k of [0, 1]) later(f, .05 + k * .95, () => { for (let i = -3; i <= 3; i++) hazard({ kind: 'col', x: t.x + (i + (k ? .5 : 0)) * 190, y: t.y, y0: t.y - 320, y1: t.y + 320, w: 48, delay: 1, frac: .28, fx: 9, owner: f }); });
    return 2;
  },
  muster(f) { // 병정을 불러 세운다
    const n = S.foes.filter(o => o.hp > 0 && o.type === 24).length;
    for (let i = n; i < 3; i++) { const p = randomWalk(mapNo(), f, 120, 300); S.foes.push(Object.assign(makeFoe(24, p.x, p.y), { asleep: false })); effect(9, p.x, p.y - 30, 130, .4); }
    say(f.x, f.y - 160, '감아라!', '#ffd56a', 22); return .9;
  },
  pincer(f, t) { // 집게: 양옆을 먼저 찍고, 가운데로 모인 곳을 다시 찍는다
    for (const s of [-1, 1]) hazard({ x: t.x + s * 112, y: t.y, r: 84, delay: 1, frac: .3, fx: 4, owner: f });
    later(f, .75, () => { const at = t.hp > 0 ? t : leader(); hazard({ x: at.x, y: at.y, r: 92, delay: .85, frac: .34, fx: 4, owner: f }); });
    return 1.7;
  },
  bubbles(f) { // 느린 물방울이 쫓아온다. 닿으면 발이 묶인다
    for (let i = 0; i < 6; i++) later(f, i * .25, () => { const list = living(), h = list[i % list.length]; if (!h) return; foeShot(f, h.x, h.y, 150, hitDmg(f, .35), '#a8f0ff', 14); Object.assign(S.shots[S.shots.length - 1], { life: 3.6, home: h, web: 1 }); });
    return 1.6;
  },
  whirl(f) { // 소용돌이: 끌어당긴 다음 내려찍는다. 밖으로 달린다
    suck(f, 420, 9, 1.4); say(f.x, f.y - 150, '소용돌이!', '#9fe8ff', 22);
    hazard({ x: f.x, y: f.y, r: 180, delay: 1.9, frac: .38, fx: 10, owner: f }); return 1.9;
  },
  hide(f) { // 껍데기에 숨어 신전 기둥을 떨어뜨린다. 기술로 세 번 두드리면 튀어나와 주저앉는다
    f.shellUp = S.time + 3.8; f.knocks = 0;
    S.banner = { text: '기술로 껍데기를 세 번 두드리자', t: 2.2 };
    for (let i = 0; i < 4; i++) later(f, .2 + i * .8, () => { for (const h of living()) hazard({ x: h.x, y: h.y, r: 76, delay: .9, frac: .23, fx: 18, owner: f }); });
    return 3.8;
  },
  volley(f, t) { for (let i = -3; i <= 3; i++) foeShot(f, t.x, t.y + i * 60, 300, f.def.dmg * foeDmg() * .6, '#c77dff', 11); return .4; },
});
// 스핑크스의 물음: [문장, 참인가]
const RIDDLES = [
  ['고래는 물고기다', false], ['달은 스스로 빛난다', false], ['전갈은 거미와 친척이다', true], ['박쥐는 새다', false],
  ['문어의 심장은 셋이다', true], ['거미는 곤충이다', false], ['해파리는 뇌가 없다', true], ['낙타 혹에는 물이 들었다', false],
  ['태양은 별이다', true], ['게의 다리는 집게까지 열 개다', true], ['달온의 대장장이는 브론이다', false], ['펭귄은 새다', true],
  ['부엉이는 눈알을 굴리지 못한다', true], ['조개 괴물은 다물면 약해진다', false],
];
function drawRiddle() {
  const q = S.riddle; if (!q || q.until < S.time || q.by !== S.mid || q.by.hp <= 0) return;
  const k = Math.min(1, (S.time - q.t) * 4);
  for (const s of [-1, 1]) {
    const x = q.x + s * 170, y = q.y;
    ellipse(x, y, 120, 75, s < 0 ? `rgba(90,200,255,${.2 * k})` : `rgba(255,190,90,${.2 * k})`, s < 0 ? '#9fe4ff' : '#ffd08a');
    for (const [w, col] of [[20, 'rgba(20,14,16,.8)'], [11, s < 0 ? '#c8f2ff' : '#ffe0a8']]) {
      ctx.lineWidth = w; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.beginPath();
      if (s < 0) ctx.ellipse(x, y, 52 * k, 33 * k, 0, 0, 7); else { ctx.moveTo(x - 42 * k, y - 27 * k); ctx.lineTo(x + 42 * k, y + 27 * k); ctx.moveTo(x + 42 * k, y - 27 * k); ctx.lineTo(x - 42 * k, y + 27 * k); }
      ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
}
// [단계][악절]: 악절을 차례로 연주하고 끝에는 꼭 쉰다. 단계가 오르면 악보가 바뀐다
const SCRIPTS = {
  3:  [[['slam', 'leap'], ['bombs', 'leap', 'slam']], [['leap', 'leap', 'leap'], ['bombs', 'late']]],
  10: [[['charge', 'charge'], ['slam', 'late']], [['charge', 'charge', 'charge'], ['late', 'quake']]],
  17: [[['candles', 'rocks', 'ring'], ['chase', 'burst']], [['candles', 'ring', 'burst'], ['chase', 'rocks', 'ring']]],
  15: [[['venom', 'gaze'], ['charge', 'quake']], [['gaze', 'charge', 'gaze'], ['venom', 'rocks', 'quake']]],
  18: [[['cross', 'counter'], ['lanes', 'charge']], [['cross', 'counter'], ['lanes', 'ring'], ['charge', 'cross']]],
  27: [[['broadside', 'vanish'], ['tide', 'slam']], [['vanish', 'broadside', 'vanish'], ['tide', 'cross'], ['volley', 'ring']]],
  28: [[['pincer', 'bubbles'], ['hide', 'slam']], [['whirl', 'pincer'], ['hide', 'quake'], ['bubbles', 'charge', 'pincer']]],
  29: [[['piston', 'hands'], ['steam', 'slam']], [['hands', 'piston'], ['muster', 'steam'], ['charge', 'hands', 'quake']]],
  37: [[['riddle', 'stars'], ['gaze', 'slam']], [['hourglass', 'riddle'], ['shelve', 'stars'], ['riddle', 'gaze', 'charge']]],
  38: [[['gale', 'bolt'], ['twister', 'slam']], [['swoop', 'bolt'], ['gale', 'twister'], ['charge', 'bolt', 'quake']]],
  39: [[['moonlight', 'breach'], ['choir', 'tide']], [['moonlight', 'choir'], ['breach', 'whirl'], ['tide', 'breach', 'quake']]],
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
function guardBoss(f, dmg, from, heavy) {
  if (f.veil > 0) return 0;
  if (f.shellUp > S.time) {
    if (!heavy || !from) return dmg * .1;
    if (f.knockAt > S.time) return dmg * .1; // 한 기술이 여러 번 맞아도 한 번으로 친다
    f.knockAt = S.time + .25;
    if (++f.knocks < 3) { say(f.x, f.y - 150, `쿵! ${f.knocks} / 3`, '#ffe0a0', 20); return dmg * .1; }
    f.shellUp = 0; f.open = S.time + 3; f.casting = 3; S.shake = .4;
    S.queue = S.queue.filter(q => q.f !== f); S.hazards = S.hazards.filter(z => z.owner !== f);
    say(f.x, f.y - 150, '껍데기에서 나왔다! 빈틈!', '#8ff0ff', 24); sfx('crit');
  }
  if (f.counter > S.time) {
    if (from === leader() && f.counter < S.time + 1.25) { // 자세를 잡기 전에 날린 공격은 봐준다
      f.counter = 0; say(f.x, f.y - 130, '받아쳤다!', '#ff8a5a', 24); hazard({ x: f.x, y: f.y, r: 165, delay: .5, frac: .4, fx: 3, owner: f }); sfx('crit'); }
    return dmg * .05;
  }
  if (f.type === 17 && S.foes.some(o => o.still && o.hp > 0)) return dmg * .3;
  if (f.type === 29 && atBack(from, f)) { // 증기 골렘: 등의 화로가 약점이다
    dmg *= 1.4; if (!(f.backSaid > S.time)) { f.backSaid = S.time + 2; say(f.x, f.y - 140, '등의 화로!', '#ffb04a', 18); }
  }
  return f.open > S.time ? dmg * 1.5 : dmg;
}

// ── 방의 목표 ──
// hold 원을 지킨다 / seal 흩어진 봉화 셋 / ember 불씨를 안고 달린다 / hunt 불씨 도둑을 잡는다 / boss 수호자
const TASKS = [['hold', 'ember', 'boss'], ['seal', 'hunt', 'boss'], ['ember', 'seal', 'boss'], ['hunt', 'hold', 'boss'], ['seal', 'ember', 'boss'], ['hold', 'hunt', 'seal'], ['ember', 'seal', 'boss'], ['hold', 'hunt', 'boss'], ['ember', 'seal', 'boss'], ['seal', 'hold', 'boss'], ['hunt', 'ember', 'boss'], ['ember', 'hold', 'boss']];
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
