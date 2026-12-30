// @ts-check
// 싸움 규칙. 화면 없이 돌아가고, 씨앗과 입력이 같으면 늘 같은 결과가 나온다.
import { TICK, BREEDS, FOES, HEN, PARTS, ROOSTER, PATCH, PATCH_R, COOP_R, DEN_R, MOST_BIRDS, REEL, modsOf } from './data.js';
import { rng } from './rng.js';

/**
 * @typedef {import('./data.js').Breed} Breed
 * @typedef {import('./data.js').Stage} Stage
 * @typedef {import('./data.js').Owned} Owned
 * @typedef {'walk'|'hit'|'reel'|'idle'|'lay'|'grab'|'carry'|'pop'|'flee'|'stun'} UnitState
 *
 * @typedef {Object} Unit
 * @property {number} id
 * @property {'us'|'them'} side
 * @property {Breed|'weasel'} kind
 * @property {number} form      0 닭, 1 꼬리, 2 꼬리와 다리
 * @property {number} x
 * @property {number} row       화면에서 앞뒤로 어긋나게 설 자리(-1에서 1). 규칙에는 쓰지 않는다
 * @property {number} hp
 * @property {number} max
 * @property {UnitState} state
 * @property {number} st        지금 동작을 시작한 뒤 흐른 시간
 * @property {number} face      보는 쪽. 1 오른쪽, -1 왼쪽
 * @property {boolean} done     이번 동작에서 때리는 순간이 지났는가
 * @property {boolean} done2    이번 동작에서 꼬리로 치는 순간이 지났는가
 * @property {number} egg       굴리고 있는 알의 번호. 없으면 0
 * @property {number} layT      암탉이 다음 알을 낳을 때까지 쌓인 시간
 * @property {number} push      밀려나는 빠르기
 * @property {boolean} gone
 *
 * @typedef {Object} Egg
 * @property {number} id
 * @property {number} x
 * @property {Breed} breed      깨어나면 될 닭
 * @property {number} by        굴려 가는 천적의 번호. 없으면 0
 * @property {number} mom       낳은 암탉의 번호. 쓰러진 닭의 알이면 0
 * @property {number} age
 * @property {boolean} gone
 *
 * @typedef {Object} Rooster
 * @property {number} x
 * @property {number} face
 * @property {number} hp
 * @property {number} max
 * @property {'idle'|'run'|'dig'|'crow'|'down'|'flee'} state
 * @property {number} st
 * @property {number} crowCd    다시 울 때까지 남은 시간
 * @property {boolean} crowed   이번 울음이 이미 퍼졌는가
 * @property {number} digT
 * @property {number} calm      마지막으로 맞은 뒤 흐른 시간
 *
 * @typedef {{ x: number, kind: keyof typeof PATCH, left: number, cap: number, worth: number, time: number, regrow: number, regT: number }} Patch
 * @typedef {{ move: number, crow: boolean, send: Breed|null }} Input
 * @typedef {{ type: string, x: number, n?: number, kind?: string, id?: number }} Happening
 *
 * @typedef {Object} Battle
 * @property {Stage} stage
 * @property {ReturnType<typeof modsOf>} mods
 * @property {number} t
 * @property {() => number} rand
 * @property {number} feed
 * @property {'win'|'lose'|null} over
 * @property {number} lost      천적에게 빼앗긴 알
 * @property {number} woken     수탉이 깨운 알
 * @property {number} dug       수탉이 캔 모이
 * @property {number} sent      내보낸 닭
 * @property {number} fell      쓰러진 닭
 * @property {number} kills     잡은 천적
 * @property {number} nextId
 * @property {{ x: number, hp: number, max: number }} coop
 * @property {{ x: number, hp: number, max: number }} den
 * @property {Rooster} rooster
 * @property {Unit[]} units
 * @property {Egg[]} eggs
 * @property {Patch[]} patches
 * @property {Record<Breed, number>} waits
 * @property {{ i: number, loopT: number, loops: number, rally: number, pending: number, gap: number }} wave
 * @property {Happening[]} events   화면과 소리가 읽어 가는 일들. 읽은 쪽이 비운다
 */

/** @param {Stage} stage @param {Owned} owned @param {number} [seed] @returns {Battle} */
export function createBattle(stage, owned, seed = 1) {
  const mods = modsOf(owned);
  const coopMax = Math.round(stage.coop * mods.coop);
  const coopX = 3;
  return {
    stage, mods, t: 0, rand: rng(seed), feed: stage.feed, over: null, lost: 0, woken: 0, dug: 0, sent: 0, fell: 0, kills: 0, nextId: 1,
    coop: { x: coopX, hp: coopMax, max: coopMax },
    den: { x: stage.length - 4, hp: stage.den, max: stage.den },
    rooster: { x: coopX + 4, face: 1, hp: ROOSTER.hp, max: ROOSTER.hp, state: 'idle', st: 0, crowCd: 0, crowed: false, digT: 0, calm: 99 },
    units: [], eggs: [],
    patches: stage.patches.map((p) => ({ x: p.x, kind: p.kind, left: PATCH[p.kind].cap, regT: 0, ...PATCH[p.kind] })),
    waits: { chick: 0, fighter: 0, hen: 0 },
    wave: { i: 0, loopT: 0, loops: 0, rally: 0, pending: 0, gap: 0 },
    events: [],
  };
}

/** 규칙을 한 번 돌린다. @param {Battle} s @param {Input} input */
export function step(s, input) {
  if (s.over) return;
  const dt = TICK;
  s.t += dt;
  s.feed = Math.min(s.mods.cap, s.feed + s.mods.trickle * dt);
  for (const b of s.mods.breeds) s.waits[b] = Math.max(0, s.waits[b] - dt);
  if (input.send) send(s, input.send);
  waves(s, dt);
  stepRooster(s, input, dt);
  for (const u of s.units) { if (u.gone) continue; if (u.side === 'us') stepBird(s, u, dt); else stepWeasel(s, u, dt); }
  for (const e of s.eggs) stepEgg(s, e, dt);
  for (const p of s.patches) { if (p.left >= p.cap) continue; p.regT += dt; if (p.regT >= p.regrow) { p.regT = 0; p.left++; } }
  if (s.units.some((u) => u.gone)) s.units = s.units.filter((u) => !u.gone);
  if (s.eggs.some((e) => e.gone)) s.eggs = s.eggs.filter((e) => !e.gone);
  if (s.den.hp <= 0) { s.over = 'win'; s.events.push({ type: 'win', x: s.den.x }); }
  else if (s.coop.hp <= 0) { s.over = 'lose'; s.events.push({ type: 'lose', x: s.coop.x }); }
}

/** 지금 이 닭을 보낼 수 있는가 @param {Battle} s @param {Breed} breed */
export function canSend(s, breed) {
  return s.mods.breeds.includes(breed) && s.waits[breed] <= 0 && s.feed >= BREEDS[breed].cost && birds(s) < MOST_BIRDS;
}

/** @param {Battle} s */
function birds(s) { let n = 0; for (const u of s.units) if (u.side === 'us' && !u.gone && u.state !== 'flee') n++; return n; }

/** @param {Battle} s @param {Breed} breed */
function send(s, breed) {
  if (!canSend(s, breed)) return;
  s.feed -= BREEDS[breed].cost; s.waits[breed] = BREEDS[breed].wait; s.sent++;
  const u = spawn(s, 'us', breed, s.coop.x + 2.2, s.mods.form[breed]);
  s.events.push({ type: 'send', x: u.x, kind: breed, id: u.id });
}

/** @param {Battle} s @param {'us'|'them'} side @param {Breed|'weasel'} kind @param {number} x @param {number} form @returns {Unit} */
function spawn(s, side, kind, x, form) {
  const hp = side === 'us' ? BREEDS[/** @type {Breed} */ (kind)].hp : Math.round(FOES.weasel.hp * s.stage.tough);
  /** @type {Unit} */
  const u = { id: s.nextId++, side, kind, form, x, row: s.rand() * 2 - 1, hp, max: hp, state: 'walk', st: 0, face: side === 'us' ? 1 : -1, done: false, done2: false, egg: 0, layT: 0, push: 0, gone: false };
  s.units.push(u);
  return u;
}

/** 천적이 무리 지어 나온다 @param {Battle} s @param {number} dt */
function waves(s, dt) {
  const w = s.wave, st = s.stage;
  for (let wv = st.waves[w.i]; wv && s.t >= wv[0]; wv = st.waves[w.i]) { w.pending += wv[1]; w.i++; }
  if (s.t >= st.loop.from) {
    w.loopT -= dt;
    if (w.loopT <= 0) { w.loopT = st.loop.every; w.pending += Math.min(st.loop.max, st.loop.n + Math.floor(w.loops * st.loop.grow)); w.loops++; }
  }
  // 굴이 부서질수록 지키러 나온다
  for (const steps = Math.floor((1 - Math.max(0, s.den.hp) / s.den.max) / st.rally.step + 1e-9); w.rally < steps; w.rally++) w.pending += st.rally.n;
  // 한 마리씩 사이를 두고 나온다
  w.gap -= dt;
  if (w.pending > 0 && w.gap <= 0) {
    const u = spawn(s, 'them', 'weasel', s.den.x - 1.4, 0);
    s.events.push({ type: 'spawn', x: u.x, id: u.id });
    w.pending--; w.gap = FOES.weasel.gap[0] + s.rand() * FOES.weasel.gap[1];
  }
}

/** @param {Unit} u @param {UnitState} state */
function go(u, state) { u.state = state; u.st = 0; u.done = false; u.done2 = false; }

/** @param {Battle} s @param {number} id */
function eggOf(s, id) { for (const e of s.eggs) if (e.id === id && !e.gone) return e; return null; }

/** 수탉이 지금 맞을 수 있는가 @param {Rooster} r */
function up(r) { return r.state !== 'down' && r.state !== 'flee'; }

/** 닿는 거리 안에서 가장 가까운 천적 @param {Battle} s @param {number} x @param {number} reach @returns {Unit|null} */
function nearFoe(s, x, reach) {
  /** @type {Unit|null} */ let best = null; let bd = reach;
  for (const f of s.units) { if (f.side !== 'them' || f.gone) continue; const d = Math.abs(f.x - x); if (d <= bd) { bd = d; best = f; } }
  return best;
}

/** 닿는 거리 안에서 가장 가까운 닭이나 수탉 @param {Battle} s @param {number} x @param {number} reach @returns {Unit|Rooster|null} */
function nearBird(s, x, reach) {
  /** @type {Unit|Rooster|null} */ let best = null; let bd = reach;
  for (const f of s.units) { if (f.side !== 'us' || f.gone || f.state === 'flee') continue; const d = Math.abs(f.x - x); if (d <= bd) { bd = d; best = f; } }
  const r = s.rooster; if (up(r) && Math.abs(r.x - x) <= bd) best = r;
  return best;
}

/** 수탉의 일 @param {Battle} s @param {Input} input @param {number} dt */
function stepRooster(s, input, dt) {
  const r = s.rooster, m = s.mods;
  r.st += dt; r.calm += dt; r.crowCd = Math.max(0, r.crowCd - dt);
  if (r.state === 'flee') {
    // 마당에서는 닭장으로 달아났다가 잠시 뒤에 다시 나온다
    r.face = -1; r.x = Math.max(s.coop.x + 2, r.x - m.speed * 1.2 * dt);
    if (r.x <= s.coop.x + 2) { r.state = 'down'; r.st = ROOSTER.down - 2; }
    return;
  }
  if (r.state === 'down') {
    if (r.st >= ROOSTER.down) { r.x = s.coop.x + 3.5; r.hp = r.max; r.face = 1; r.state = 'idle'; r.st = 0; s.events.push({ type: 'back', x: r.x }); }
    return;
  }
  if (r.calm >= ROOSTER.calm) r.hp = Math.min(r.max, r.hp + ROOSTER.mend * dt);
  if (r.state === 'crow') {
    if (!r.crowed && r.st >= ROOSTER.crowWind) { r.crowed = true; crow(s); }
    if (r.st >= ROOSTER.crowTime) { r.state = 'idle'; r.st = 0; }
    return;
  }
  if (input.crow && s.stage.eggs && r.crowCd <= 0) { r.state = 'crow'; r.st = 0; r.crowed = false; r.crowCd = m.crowRest; r.digT = 0; return; }
  if (input.move !== 0) {
    r.face = input.move > 0 ? 1 : -1;
    r.x = Math.min(s.den.x - 2.5, Math.max(s.coop.x + 2, r.x + r.face * m.speed * dt));
    if (r.state !== 'run') { r.state = 'run'; r.st = 0; }
    r.digT = 0;
    return;
  }
  // 지렁이 밭에 서 있으면 저절로 헤집는다. 모이통이 가득 차면 쉰다
  const p = patchAt(s, r.x);
  if (p && p.left > 0 && s.feed < m.cap) {
    if (r.state !== 'dig') { r.state = 'dig'; r.st = 0; }
    r.digT += dt * m.dig;
    if (r.digT >= p.time) {
      r.digT = 0; p.left--; s.feed = Math.min(m.cap, s.feed + p.worth); s.dug += p.worth;
      s.events.push({ type: 'worm', x: p.x, n: p.worth, kind: p.kind });
    }
  } else if (r.state !== 'idle') { r.state = 'idle'; r.st = 0; }
}

/** @param {Battle} s @param {number} x @returns {Patch|null} */
export function patchAt(s, x) { for (const p of s.patches) if (Math.abs(p.x - x) <= PATCH_R) return p; return null; }

/** 울음이 닿는 곳의 알이 모두 깨어난다 @param {Battle} s */
function crow(s) {
  const r = s.rooster; let n = 0;
  for (const e of s.eggs) if (!e.gone && Math.abs(e.x - r.x) <= s.mods.crowR) { hatch(s, e); n++; }
  s.woken += n;
  s.events.push({ type: 'crow', x: r.x, n });
}

/** 깨어난 닭은 그 싸움 동안 다음 모습을 하고 있다 @param {Battle} s @param {Egg} e */
function hatch(s, e) {
  e.gone = true;
  if (e.by) { for (const f of s.units) if (f.id === e.by && !f.gone) { f.egg = 0; f.face = -1; go(f, 'stun'); } }
  const u = spawn(s, 'us', e.breed, Math.min(s.den.x - DEN_R, e.x), Math.min(2, s.mods.form[e.breed] + 1));
  go(u, 'pop');
  s.events.push({ type: 'hatch', x: u.x, kind: e.breed, n: u.form, id: u.id });
}

/** @param {Battle} s @param {number} x @param {Breed} breed @param {number} mom */
function layEgg(s, x, breed, mom) {
  /** @type {Egg} */
  const e = { id: s.nextId++, x: Math.min(s.den.x - 1, Math.max(s.coop.x + 1.5, x)), breed, by: 0, mom, age: 0, gone: false };
  s.eggs.push(e);
  s.events.push({ type: 'egg', x: e.x, kind: breed, id: e.id, n: mom ? 1 : 0 });
}

/** @param {Battle} s @param {Egg} e @param {number} dt */
function stepEgg(s, e, dt) {
  if (e.gone) return;
  e.age += dt;
  // 꼬리가 있는 암탉이 낳은 알은 수탉 곁으로 굴러간다
  if (e.mom && !e.by && s.mods.form.hen >= 1 && up(s.rooster)) {
    const d = s.rooster.x - e.x;
    if (Math.abs(d) > PARTS.rollStop) e.x += Math.sign(d) * PARTS.rollSpeed * dt;
  }
}

/** 닭 한 마리의 일 @param {Battle} s @param {Unit} u @param {number} dt */
function stepBird(s, u, dt) {
  const kind = /** @type {Breed} */ (u.kind); const b = BREEDS[kind];
  u.st += dt;
  switch (u.state) {
    case 'pop':
      // 알에서 튀어나오며 곁의 적을 밀쳐 낸다. 다리가 있으면 뛰어올랐다 떨어지며 둘레를 밟는다
      if (!u.done && u.st >= (u.form >= 2 ? 0.35 : 0.12)) { u.done = true; if (u.form >= 2) sweep(s, u.x, PARTS.stompReach, PARTS.stompDmg, PARTS.stompPush, 'stomp'); else sweep(s, u.x, PARTS.popReach, PARTS.popDmg, PARTS.popPush, 'pop'); }
      if (u.st >= 0.6) go(u, 'walk');
      return;
    case 'reel':
      u.x = Math.max(s.coop.x + 1.5, u.x - u.push * dt);
      if (u.st >= REEL) go(u, 'walk');
      return;
    case 'flee':
      u.x -= b.speed * 2.4 * dt;
      if (u.x <= s.coop.x + 1.5) u.gone = true;
      return;
    case 'lay':
      if (!u.done && u.st >= 0.5) { u.done = true; layEgg(s, u.x - 0.8, 'chick', u.id); }
      if (u.st >= 0.9) go(u, 'idle');
      return;
    case 'hit':
      if (!u.done && u.st >= b.hit * 0.45) { u.done = true; strike(s, u, b.dmg, b.reach * 1.25, kind === 'fighter' ? FOES.weasel.push : 0); }
      if (kind === 'fighter' && u.form >= 1 && !u.done2 && u.st >= b.hit * 0.8) { u.done2 = true; sweep(s, u.x, PARTS.spinReach, PARTS.spinDmg, PARTS.spinPush, 'spin'); }
      if (u.st >= b.hit) go(u, 'walk');
      return;
  }
  if (kind === 'hen') {
    // 암탉은 앞줄 뒤에 서서 알을 낳는다
    let front = s.coop.x + 4 + HEN.keep;
    for (const f of s.units) if (f.side === 'us' && !f.gone && f.kind !== 'hen' && f.state !== 'flee' && f.x > front) front = f.x;
    u.layT += dt;
    if (u.layT >= HEN.lay && s.stage.eggs) {
      let mine = 0; for (const e of s.eggs) if (e.mom === u.id && !e.gone) mine++;
      if (mine < HEN.most) { u.layT = 0; go(u, 'lay'); return; }
    }
    if (u.x < front - HEN.keep - 0.4) { if (u.state !== 'walk') go(u, 'walk'); u.x += b.speed * dt; }
    else if (u.state !== 'idle') go(u, 'idle');
    return;
  }
  if (nearFoe(s, u.x, b.reach) || s.den.x - u.x <= b.reach + DEN_R) { go(u, 'hit'); return; }
  if (u.state !== 'walk') go(u, 'walk');
  u.x = Math.min(s.den.x - DEN_R, u.x + b.speed * (u.form >= 2 ? PARTS.legSpeed : 1) * dt);
}

/** 족제비 한 마리의 일 @param {Battle} s @param {Unit} u @param {number} dt */
function stepWeasel(s, u, dt) {
  const f = FOES.weasel;
  u.st += dt;
  switch (u.state) {
    case 'stun':
      if (u.st >= 1.2) go(u, 'walk');
      return;
    case 'reel':
      u.x = Math.min(s.den.x - 1.4, u.x + u.push * dt);
      if (u.st >= REEL) go(u, 'walk');
      return;
    case 'grab':
      if (!eggOf(s, u.egg)) { u.egg = 0; go(u, 'walk'); return; }
      if (u.st >= f.grab) { go(u, 'carry'); u.face = 1; s.events.push({ type: 'grab', x: u.x, id: u.id }); }
      return;
    case 'carry': {
      // 알을 굴려 제 굴로 가져간다. 가는 길에 잡히면 알을 놓는다
      const e = eggOf(s, u.egg);
      if (!e) { u.egg = 0; u.face = -1; go(u, 'walk'); return; }
      u.x += f.carry * dt; e.x = u.x + 0.8;
      if (u.x >= s.den.x - 1.4) { e.gone = true; u.gone = true; s.lost++; s.events.push({ type: 'stolen', x: u.x, id: e.id }); }
      return;
    }
    case 'hit':
      if (!u.done && u.st >= f.hit * 0.45) { u.done = true; strike(s, u, f.dmg * s.stage.tough, f.reach * 1.25, 0); }
      if (u.st >= f.hit) go(u, 'walk');
      return;
  }
  if (nearBird(s, u.x, f.reach) || u.x - s.coop.x <= f.reach + COOP_R) { go(u, 'hit'); return; }
  if (s.stage.eggs) {
    for (const e of s.eggs) if (!e.gone && !e.by && Math.abs(e.x - u.x) <= 1.1) { e.by = u.id; u.egg = e.id; go(u, 'grab'); return; }
  }
  if (u.state !== 'walk') go(u, 'walk');
  u.x = Math.max(s.coop.x + COOP_R, u.x - f.speed * dt);
}

/** 때리는 순간. 닿는 상대가 없으면 닭장이나 굴을 친다 @param {Battle} s @param {Unit} u @param {number} dmg @param {number} reach @param {number} push */
function strike(s, u, dmg, reach, push) {
  if (u.side === 'us') {
    const t = nearFoe(s, u.x, reach);
    if (t) hurt(s, t, dmg, push);
    else if (s.den.x - u.x <= reach + DEN_R) { s.den.hp -= dmg; s.events.push({ type: 'den', x: s.den.x, n: dmg }); }
  } else {
    const t = nearBird(s, u.x, reach);
    if (t && 'crowCd' in t) hurtRooster(s, t, dmg);
    else if (t) hurt(s, t, dmg, 0);
    else if (u.x - s.coop.x <= reach + COOP_R) { s.coop.hp -= dmg; s.events.push({ type: 'coop', x: s.coop.x, n: dmg }); }
  }
}

/** 둘레의 천적을 한꺼번에 친다 @param {Battle} s @param {number} x @param {number} reach @param {number} dmg @param {number} push @param {string} type */
function sweep(s, x, reach, dmg, push, type) {
  for (const f of s.units) if (f.side === 'them' && !f.gone && Math.abs(f.x - x) <= reach) hurt(s, f, dmg, push);
  s.events.push({ type, x });
}

/** @param {Battle} s @param {Unit} u @param {number} dmg @param {number} push 천적이 맞았을 때 밀려나는 거리 */
function hurt(s, u, dmg, push) {
  if (u.gone || u.state === 'pop' || u.state === 'flee') return;
  u.hp -= dmg;
  s.events.push({ type: 'hit', x: u.x, id: u.id, kind: u.kind });
  if (u.hp <= 0) { fall(s, u); return; }
  if (u.egg || u.state === 'lay') return;   // 알을 굴리는 족제비와 알을 낳는 암탉은 밀려나지 않는다
  // 병아리는 맞으면 튕겨 나간다. 꼬리가 생기면 버틴다
  const d = u.side === 'us' ? (u.kind === 'chick' && u.form >= 1 ? 0 : BREEDS[/** @type {Breed} */ (u.kind)].push) : push;
  if (d > 0) { go(u, 'reel'); u.push = d / REEL; }
}

/** @param {Battle} s @param {Rooster} r @param {number} dmg */
function hurtRooster(s, r, dmg) {
  r.hp -= dmg; r.calm = 0;
  s.events.push({ type: 'peck', x: r.x });
  if (r.hp > 0) return;
  r.hp = 0; r.st = 0; r.digT = 0;
  r.state = s.stage.eggs ? 'down' : 'flee';
  s.events.push({ type: 'down', x: r.x });
}

/** 쓰러진 닭은 그 자리에 알로 남는다. 마당에서는 닭장으로 달아난다 @param {Battle} s @param {Unit} u */
function fall(s, u) {
  if (u.side === 'them') {
    if (u.egg) { const e = eggOf(s, u.egg); if (e) { e.by = 0; s.events.push({ type: 'drop', x: e.x, id: e.id }); } u.egg = 0; }
    s.feed = Math.min(s.mods.cap, s.feed + FOES.weasel.feed); s.kills++;
    s.events.push({ type: 'fall', x: u.x, kind: u.kind, id: u.id, n: FOES.weasel.feed });
    u.gone = true;
    return;
  }
  s.fell++;
  if (s.stage.eggs) {
    u.gone = true;
    s.events.push({ type: 'fall', x: u.x, kind: u.kind, id: u.id });
    layEgg(s, u.x, /** @type {Breed} */ (u.kind), 0);
  } else {
    u.hp = 0; u.face = -1; go(u, 'flee');
    s.events.push({ type: 'flee', x: u.x, kind: u.kind, id: u.id });
  }
}
