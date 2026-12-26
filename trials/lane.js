// @ts-check
// 한 줄 싸움의 규칙이다. 화면 없이도 돌아간다.
// 왼쪽이 우리 보금자리, 오른쪽이 천적의 굴이다. 먹이가 모이면 누구를 언제 내보낼지만 정하고, 싸움은 알아서 한다.

import { makeRandom } from './spread.js';

/** @typedef {import('./spread.js').Evo} Evo */
/** @typedef {'small'|'spit'|'big'} OurKind */
/** @typedef {'biter'|'brute'|'thrower'|'boss'} FoeKind */
/** @typedef {{ hp:number, dmg:number, every:number, wind:number, reach:number, speed:number, r:number, kicks:number, hits:number, shot:boolean, food:number }} Body */
/** @typedef {{ left:number, total:number, from:number, to:number, high:number }} Air */
/**
 * @typedef {object} Unit
 * @property {0|1} side
 * @property {OurKind|FoeKind} kind
 * @property {Body} body
 * @property {number} x
 * @property {number} z 앞뒤로 비켜선 정도(-1에서 1). 싸움에는 쓰지 않고 그릴 때만 쓴다.
 * @property {number} hp
 * @property {number} max
 * @property {number} r
 * @property {number} stand 저마다 조금씩 다른 멈춰 서는 거리
 * @property {number} ready 다음에 칠 수 있을 때까지 남은 초
 * @property {number} wind 치려고 몸을 뒤로 빼는 중이면 남은 초
 * @property {number} lunge 친 직후 앞으로 쏠린 정도
 * @property {Air|null} air
 * @property {number} kicked
 * @property {boolean} leapt
 * @property {number} flash
 * @property {number} step
 * @property {number} born
 */
/** @typedef {{ side:0|1, x:number, hp:number, max:number, r:number, shake:number }} Home */
/** @typedef {{ side:0|1, from:number, to:number, z:number, t:number, total:number, dmg:number, push:number, prey:Unit|null }} Shot */
/** @typedef {{ kind:'hit', x:number, z:number, side:0|1, big:boolean } | { kind:'fall', x:number, z:number, side:0|1, r:number, food:number, shape:OurKind|FoeKind } | { kind:'out', side:0|1 } | { kind:'boss' } | { kind:'roar' } | { kind:'home', side:0|1 }} Happening */
/**
 * @typedef {object} Lane
 * @property {number} t
 * @property {number} stage
 * @property {Evo} evo
 * @property {number} size 좁은 화면에서는 몸을 땅에 견줘 크게 그리므로, 닿는 거리도 그만큼 늘린다.
 * @property {number} food
 * @property {Record<OurKind, number>} cool
 * @property {number} roar
 * @property {Unit[]} units
 * @property {Shot[]} shots
 * @property {[Home, Home]} homes
 * @property {{ biter:number, brute:number, thrower:number, pack:number }} due
 * @property {boolean} bossOut
 * @property {boolean} started
 * @property {Happening[]} news
 * @property {null|'win'|'lose'} over
 * @property {() => number} rnd
 */

export const LANE = 1000;
export const FOOD_MAX = 100;
/** 1초에 모이는 먹이. 시간이 갈수록 조금씩 빨라져서, 팽팽한 싸움도 끝없이 늘어지지 않는다. */
const INCOME = 9;
const INCOME_LATER = 0.07;
const ROAR_EVERY = 16;
/** 뛰어넘은 녀석이 뒤에서 물면 몇 배로 아픈가 */
export const BACK_BITE = 3;
/** 등 뒤에 내려앉으면 천적이 몇 초 동안 못 무는가 */
export const STARTLE = 0.8;

/** @type {Record<OurKind, Body & { cost:number, cool:number }>} */
export const OUR_BODY = {
  small: { cost: 10, cool: 0.25, hp: 21, dmg: 6, every: 0.75, wind: 0.14, reach: 8, speed: 104, r: 15, kicks: 2, hits: 1, shot: false, food: 0 },
  spit: { cost: 25, cool: 1.6, hp: 20, dmg: 10, every: 1.3, wind: 0.28, reach: 150, speed: 76, r: 15, kicks: 2, hits: 1, shot: true, food: 0 },
  big: { cost: 45, cool: 4, hp: 130, dmg: 22, every: 1.5, wind: 0.32, reach: 14, speed: 50, r: 27, kicks: 3, hits: 3, shot: false, food: 0 },
};

/** @type {Record<FoeKind, Body>} */
export const FOE_BODY = {
  biter: { hp: 24, dmg: 6, every: 0.9, wind: 0.16, reach: 8, speed: 74, r: 17, kicks: 2, hits: 1, shot: false, food: 4 },
  brute: { hp: 100, dmg: 16, every: 1.6, wind: 0.34, reach: 14, speed: 44, r: 28, kicks: 3, hits: 2, shot: false, food: 14 },
  thrower: { hp: 28, dmg: 10, every: 1.8, wind: 0.32, reach: 170, speed: 56, r: 17, kicks: 2, hits: 1, shot: true, food: 8 },
  boss: { hp: 420, dmg: 28, every: 2.1, wind: 0.5, reach: 24, speed: 26, r: 50, kicks: 4, hits: 5, shot: false, food: 50 },
};

/** 진화가 바꾸는 것. 화면의 설명 글은 이 숫자와 똑같이 적는다. @type {Record<Evo, { dmg:number, push:number, hp:number, speed:number, leap:boolean, r:number }>} */
export const GIFT = {
  none: { dmg: 1, push: 0, hp: 1, speed: 1, leap: false, r: 1 },
  horn: { dmg: 1.5, push: 14, hp: 1, speed: 1, leap: false, r: 1.15 },
  shell: { dmg: 1, push: 0, hp: 2, speed: 1, leap: false, r: 1.15 },
  wing: { dmg: 1, push: 0, hp: 1, speed: 1.5, leap: true, r: 1.1 },
};

/** 처음 나오는 때와, 그 뒤로 나오는 간격(처음에서 60초 뒤까지 서서히 줄어든다) */
/** @typedef {{ first:number, gap:[number, number] }} Beat */
/** @type {{ nest:number, den:number, bossAt:number, bossHp:number, packOf:number, beats:{ biter:Beat, brute:Beat, thrower:Beat, pack:Beat } }[]} */
const STAGES = [
  {
    nest: 200, den: 260, bossAt: 30, bossHp: 340, packOf: 3,
    beats: {
      biter: { first: 0.4, gap: [3.2, 2.4] },
      brute: { first: 13, gap: [14, 12] },
      thrower: { first: Infinity, gap: [1, 1] },
      pack: { first: 19, gap: [18, 16] },
    },
  },
  {
    nest: 200, den: 300, bossAt: 30, bossHp: 440, packOf: 4,
    beats: {
      biter: { first: 0.4, gap: [2.8, 2] },
      brute: { first: 9, gap: [12, 10] },
      thrower: { first: 12, gap: [12, 10] },
      pack: { first: 17, gap: [17, 15] },
    },
  },
];

/** @param {number} stage */
function planOf(stage) {
  const plan = STAGES[stage];
  if (!plan) throw new Error(`없는 땅입니다: ${stage}`);
  return plan;
}

/** @param {number} stage @param {Evo} evo @param {number} seed @param {number} [size] @returns {Lane} */
export function makeLane(stage, evo, seed, size = 1) {
  const plan = planOf(stage);
  const { beats } = plan;
  return {
    t: 0, stage, evo, size, food: 30,
    cool: { small: 0, spit: 0, big: 0 },
    roar: 0.4,
    units: [], shots: [],
    homes: [
      { side: 0, x: 62, hp: plan.nest, max: plan.nest, r: 46, shake: 0 },
      { side: 1, x: LANE - 62, hp: plan.den, max: plan.den, r: 46, shake: 0 },
    ],
    due: { biter: beats.biter.first, brute: beats.brute.first, thrower: beats.thrower.first, pack: beats.pack.first },
    bossOut: false, started: false, news: [], over: null, rnd: makeRandom(seed),
  };
}

/** @param {Lane} g @param {0|1} side @param {OurKind|FoeKind} kind @param {Body} body @param {number} shift */
function put(g, side, kind, body, shift) {
  const gift = GIFT[side === 0 ? g.evo : 'none'];
  const home = g.homes[side];
  const dir = side === 0 ? 1 : -1;
  const max = body.hp * gift.hp;
  g.units.push({
    side, kind, body, x: home.x + dir * (20 + shift), z: g.rnd() * 2 - 1,
    hp: max, max, r: body.r * gift.r * g.size,
    stand: g.rnd() * 14 * g.size, ready: 0, wind: 0, lunge: 0, air: null, kicked: 0, leapt: false,
    flash: 0, step: g.rnd(), born: g.t,
  });
  g.news.push({ kind: 'out', side });
}

/** 내보낼 수 있는가 @param {Lane} g @param {OurKind} kind */
export function canSend(g, kind) {
  return !g.over && g.food >= OUR_BODY[kind].cost && g.cool[kind] <= 0;
}

/** @param {Lane} g @param {OurKind} kind @returns {boolean} */
export function sendOut(g, kind) {
  if (!canSend(g, kind)) return false;
  const body = OUR_BODY[kind];
  g.food -= body.cost;
  g.cool[kind] = body.cool;
  g.started = true;
  put(g, 0, kind, body, 0);
  return true;
}

/** 우두머리가 울부짖어 나와 있는 천적을 모두 뒤로 밀어낸다. @param {Lane} g @returns {boolean} */
export function roar(g) {
  if (g.over || g.roar < 1 || !g.started) return false;
  g.roar = 0;
  for (const u of g.units) {
    if (u.side !== 1 || u.air) continue;
    hurt(g, u, 6, 0);
    if (u.hp > 0) toss(g, u, u.kind === 'boss' ? 70 : 150, 0.5, 40);
  }
  g.news.push({ kind: 'roar' });
  return true;
}

/** 뒤로 튕겨 낸다 @param {Lane} g @param {Unit} u @param {number} far @param {number} time @param {number} high */
function toss(g, u, far, time, high) {
  const dir = u.side === 0 ? -1 : 1;
  const edge = g.homes[u.side].x;
  const to = u.side === 0 ? Math.max(edge, u.x + dir * far) : Math.min(edge, u.x + dir * far);
  u.air = { left: time, total: time, from: u.x, to, high };
  u.wind = 0;
}

/** @param {Lane} g @param {Unit} u @param {number} dmg @param {number} push */
function hurt(g, u, dmg, push) {
  if (u.hp <= 0) return;
  u.hp -= dmg;
  u.flash = 1;
  g.news.push({ kind: 'hit', x: u.x, z: u.z, side: u.side, big: dmg >= 16 });
  if (u.hp <= 0) {
    g.news.push({ kind: 'fall', x: u.x, z: u.z, side: u.side, r: u.r, food: u.body.food, shape: u.kind });
    if (u.side === 1) g.food = Math.min(FOOD_MAX, g.food + u.body.food);
    return;
  }
  // 몸이 상할 때마다 정해진 횟수만큼 뒤로 튕겨 난다. 그래서 줄이 밀렸다 당겨졌다 한다.
  const kick = Math.floor((1 - u.hp / u.max) * u.body.kicks);
  if (kick > u.kicked) {
    u.kicked = kick;
    toss(g, u, 58 * g.size, 0.36, 26);
  } else if (push > 0) {
    const dir = u.side === 0 ? -1 : 1;
    u.x += dir * push * (u.kind === 'boss' ? 0.25 : 1);
  }
}

/** @param {Lane} g @param {Unit} u @param {Unit|Home} v */
function gapTo(g, u, v) {
  const r = 'kind' in v ? v.r : v.r * Math.min(1.2, g.size);
  return Math.abs(u.x - v.x) - u.r - r;
}

/** 닿는 상대를 가까운 순서로 @param {Lane} g @param {Unit} u @returns {(Unit|Home)[]} */
function within(g, u) {
  const dir = u.side === 0 ? 1 : -1;
  const reach = u.body.reach * (u.body.shot ? 1 : g.size) + u.stand;
  /** @type {{ v:Unit|Home, gap:number }[]} */
  const list = [];
  for (const v of g.units) {
    if (v.side === u.side || v.hp <= 0 || v.air) continue;
    // 뒤쪽은 보지 않는다. 다만 뛰어넘은 녀석과 물리면 서로 돌아서서 싸운다.
    if (!u.leapt && !v.leapt && (v.x - u.x) * dir < -(u.r + v.r) * 0.5) continue;
    const gap = gapTo(g, u, v);
    if (gap <= reach) list.push({ v, gap });
  }
  list.sort((p, q) => p.gap - q.gap);
  const home = g.homes[u.side === 0 ? 1 : 0];
  if (gapTo(g, u, home) <= reach) list.push({ v: home, gap: Infinity });
  return list.map((o) => o.v);
}

/** @param {Lane} g @param {Home} home @param {number} dmg */
function hurtHome(g, home, dmg) {
  home.hp = Math.max(0, home.hp - dmg);
  home.shake = 1;
  g.news.push({ kind: 'home', side: home.side });
}

/** @param {Lane} g @param {Unit} u */
function strike(g, u) {
  const gift = GIFT[u.side === 0 ? g.evo : 'none'];
  const dmg = u.body.dmg * gift.dmg;
  const prey = within(g, u);
  u.lunge = 1;
  const first = prey[0];
  if (!first) return;
  if (u.body.shot) {
    const far = Math.abs(first.x - u.x);
    g.shots.push({
      side: u.side, from: u.x, to: first.x, z: u.z, t: 0, total: 0.25 + far / 600,
      dmg, push: gift.push, prey: 'kind' in first ? first : null,
    });
    return;
  }
  for (const v of prey.slice(0, u.body.hits)) {
    if ('kind' in v) hurt(g, v, u.leapt && v.x < u.x ? dmg * BACK_BITE : dmg, gift.push);
    else hurtHome(g, v, dmg);
  }
}

/** @param {Lane} g @param {Shot} s */
function land(g, s) {
  const far = 48 * g.size;
  let prey = s.prey && s.prey.hp > 0 && !s.prey.air && Math.abs(s.prey.x - s.to) < far * 1.4 ? s.prey : null;
  if (!prey) {
    prey = g.units
      .filter((u) => u.side !== s.side && u.hp > 0 && !u.air && Math.abs(u.x - s.to) < far)
      .sort((p, q) => Math.abs(p.x - s.to) - Math.abs(q.x - s.to))[0] ?? null;
  }
  if (prey) {
    hurt(g, prey, s.dmg, s.push);
    return;
  }
  const home = g.homes[s.side === 0 ? 1 : 0];
  if (Math.abs(home.x - s.to) < home.r + far) hurtHome(g, home, s.dmg);
}

/** @param {Lane} g @param {number} dt */
function sendFoes(g, dt) {
  const plan = planOf(g.stage);
  const late = Math.min(1, g.t / 60);
  for (const kind of /** @type {const} */ (['biter', 'brute', 'thrower', 'pack'])) {
    g.due[kind] -= dt;
    if (g.due[kind] > 0) continue;
    const [a, b] = plan.beats[kind].gap;
    g.due[kind] = (a + (b - a) * late) * (0.85 + g.rnd() * 0.3);
    if (kind === 'pack') for (let i = 0; i < plan.packOf; i++) put(g, 1, 'biter', FOE_BODY.biter, -i * 16);
    else put(g, 1, kind, FOE_BODY[kind], 0);
  }
  const den = g.homes[1];
  if (!g.bossOut && (den.hp < den.max || g.t >= plan.bossAt)) {
    g.bossOut = true;
    put(g, 1, 'boss', { ...FOE_BODY.boss, hp: plan.bossHp }, 0);
    for (const u of g.units) {
      if (u.side === 0 && !u.air && den.x - u.x < 340) toss(g, u, 130, 0.5, 44);
    }
    g.news.push({ kind: 'boss' });
  }
}

/** @param {Lane} g @param {Unit} u @param {number} dt */
function act(g, u, dt) {
  u.flash = Math.max(0, u.flash - dt * 7);
  u.lunge = Math.max(0, u.lunge - dt * 5);
  if (u.air) {
    u.air.left -= dt;
    const p = Math.min(1, 1 - u.air.left / u.air.total);
    u.x = u.air.from + (u.air.to - u.air.from) * p;
    if (u.air.left > 0) return;
    u.air = null;
    // 등 뒤에 내려앉으면 천적이 놀라 멈칫한다.
    const under = u.leapt ? within(g, u)[0] : undefined;
    if (under && 'kind' in under && under.x < u.x) {
      under.wind = 0;
      under.ready = Math.max(under.ready, STARTLE);
    }
    return;
  }
  u.ready = Math.max(0, u.ready - dt);
  if (u.wind > 0) {
    u.wind -= dt;
    if (u.wind <= 0) strike(g, u);
    return;
  }
  const gift = GIFT[u.side === 0 ? g.evo : 'none'];
  const prey = within(g, u)[0];
  if (prey && gift.leap && u.kind === 'small' && !u.leapt && 'kind' in prey) {
    u.leapt = true;
    const to = Math.min(g.homes[1].x - 50, prey.x + prey.r + u.r + 4);
    u.air = { left: 0.55, total: 0.55, from: u.x, to, high: 40 + prey.r * 2 };
    return;
  }
  if (prey) {
    if (u.ready <= 0) {
      u.wind = u.body.wind;
      u.ready = u.body.every;
    }
    return;
  }
  u.x += (u.side === 0 ? 1 : -1) * u.body.speed * gift.speed * dt;
  u.step += dt * gift.speed;
}

/** @param {Lane} g @param {number} dt */
export function stepLane(g, dt) {
  for (const home of g.homes) home.shake = Math.max(0, home.shake - dt * 6);
  if (!g.started || g.over) return;
  g.t += dt;
  g.food = Math.min(FOOD_MAX, g.food + (INCOME + g.t * INCOME_LATER) * dt);
  g.roar = Math.min(1, g.roar + dt / ROAR_EVERY);
  for (const kind of /** @type {const} */ (['small', 'spit', 'big'])) g.cool[kind] = Math.max(0, g.cool[kind] - dt);
  sendFoes(g, dt);
  for (const u of g.units) if (u.hp > 0) act(g, u, dt);
  for (const s of g.shots) {
    s.t += dt;
    if (s.t >= s.total) land(g, s);
  }
  g.shots = g.shots.filter((s) => s.t < s.total);
  g.units = g.units.filter((u) => u.hp > 0);
  if (g.homes[1].hp <= 0) g.over = 'win';
  else if (g.homes[0].hp <= 0) g.over = 'lose';
}

/**
 * 우리 편을 대신 움직이는 손. 첫 화면의 미리 보기와 시험에 쓴다.
 * 앞에 몸으로 막을 녀석을 세우고, 뒤에 뱉는 녀석을 두고, 먹이가 모이면 큰 녀석을 보낸다.
 * @param {Lane} g
 */
export function playOurs(g) {
  const count = (/** @type {string} */ kind) => g.units.filter((u) => u.side === 0 && u.kind === kind).length;
  const near = g.units.some((u) => u.side === 1 && u.x < 320);
  if (g.roar >= 1 && (near || (g.bossOut && g.units.some((u) => u.kind === 'boss' && u.x < 700)))) roar(g);
  if (count('small') < 3 || near) { sendOut(g, 'small'); return; }
  if (count('spit') < 3 && sendOut(g, 'spit')) return;
  if (sendOut(g, 'big')) return;
  if (g.food > 70 || count('big') > 2) sendOut(g, 'small');
}
