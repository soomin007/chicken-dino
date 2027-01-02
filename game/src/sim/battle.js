// @ts-check
// 싸움 규칙. 화면 없이 돌아가고, 씨앗과 입력이 같으면 늘 같은 결과가 나온다.
import { TICK, BREEDS, FOES, WEASEL, BADGER, SNAKE, FOX, BOSS, BIN, HEN, PARTS, ROOSTER, PATCH, PATCH_R, COOP_R, DEN_R, REEL, RUSH, modsOf } from './data.js';
import { rng } from './rng.js';

/**
 * @typedef {import('./data.js').Breed} Breed
 * @typedef {import('./data.js').FoeKind} FoeKind
 * @typedef {import('./data.js').FoeStat} FoeStat
 * @typedef {import('./data.js').Stage} Stage
 * @typedef {import('./data.js').Owned} Owned
 * @typedef {'walk'|'hit'|'reel'|'idle'|'lay'|'grab'|'carry'|'pop'|'flee'|'stun'|'eat'|'coil'|'gulp'|'held'|'dash'|'dizzy'} UnitState
 *
 * @typedef {Object} Unit
 * @property {number} id
 * @property {'us'|'them'} side
 * @property {Breed|FoeKind} kind
 * @property {number} form      닭: 0 닭, 1 꼬리, 2 꼬리와 다리. 구렁이: 알을 삼켰으면 1
 * @property {number} x
 * @property {number} row       화면에서 앞뒤로 어긋나게 설 자리(-1에서 1). 규칙에는 쓰지 않는다
 * @property {number} hp
 * @property {number} max
 * @property {UnitState} state
 * @property {number} st        지금 동작을 시작한 뒤 흐른 시간
 * @property {number} face      보는 쪽. 1 오른쪽, -1 왼쪽
 * @property {boolean} done     이번 동작에서 때리는 순간이 지났는가
 * @property {boolean} done2    이번 동작에서 꼬리로 치는 순간이 지났는가
 * @property {number} egg       굴리거나 먹고 있는 알의 번호. 없으면 0
 * @property {number} layT      암탉이 다음 알을 낳을 때까지 쌓인 시간
 * @property {number} push      밀려나는 빠르기. 닭을 감으러 덤빈 구렁이에게는 덤빈 거리
 * @property {number} hold      구렁이가 감은 닭의 번호. 수탉이면 -1, 없으면 0
 * @property {number} by        이 닭을 감은 구렁이의 번호. 없으면 0
 * @property {Breed[]} belly    구렁이가 삼킨 알
 * @property {number} acc       동작마다 쌓는 값. 오소리가 다음 지렁이를 먹을 때까지, 구렁이가 다음에 조일 때까지, 우두머리가 맞은 만큼, 폴리시가 더 달릴 거리
 * @property {number[]} mark    폴리시가 이번에 내달리며 들이받은 천적들
 * @property {boolean} extra   닭장에서 보낸 것이 아니라 알에서 깨어났거나 놀라서 뛰쳐나온 닭인가. 이런 닭은 보낼 수 있는 닭의 수에 들지 않는다
 * @property {number} daze      차여서 날아간 천적이 떨어진 뒤 나가떨어져 있을 시간
 * @property {boolean} gone
 *
 * @typedef {Object} Egg
 * @property {number} id
 * @property {number} x
 * @property {Breed} breed      깨어나면 될 닭
 * @property {number} by        굴려 가거나 먹고 있는 천적의 번호. 없으면 0
 * @property {number} mom       낳은 암탉의 번호. 쓰러진 닭의 알이면 0
 * @property {number} age
 * @property {boolean} gone
 *
 * @typedef {Object} Rooster
 * @property {number} x
 * @property {number} face
 * @property {number} hp
 * @property {number} max
 * @property {'idle'|'run'|'dig'|'crow'|'down'|'flee'|'held'} state
 * @property {number} st
 * @property {number} crowCd    다시 울 때까지 남은 시간
 * @property {boolean} crowed   이번 울음이 이미 퍼졌는가
 * @property {number} digT
 * @property {number} calm      마지막으로 맞은 뒤 흐른 시간
 * @property {number} by        수탉을 감은 구렁이의 번호. 없으면 0
 *
 * @typedef {{ x: number, kind: keyof typeof PATCH, left: number, cap: number, worth: number, time: number, regrow: number, regT: number }} Patch
 * @typedef {{ move: number, crow: boolean, send: Breed|null, grow?: boolean }} Input
 * @typedef {{ type: string, x: number, n?: number, kind?: string, id?: number }} Happening
 *
 * @typedef {Object} Battle
 * @property {Stage} stage
 * @property {ReturnType<typeof modsOf>} mods
 * @property {number} t
 * @property {() => number} rand
 * @property {number} feed
 * @property {number} cap       모이통의 크기. 싸우는 중에 키울 수 있다
 * @property {number} trickle   저절로 차는 모이(초당)
 * @property {number} bin       모이통을 키운 횟수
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
 * @property {{ i: number, loopT: number, loops: number, rally: number, queue: FoeKind[], gap: number }} wave
 * @property {{ used: boolean, left: number, gap: number }} rush   닭장에서 쏟아져 나오기: 이미 썼는가, 아직 나올 병아리, 다음 병아리가 나올 때까지
 * @property {Happening[]} events   화면과 소리가 읽어 가는 일들. 읽은 쪽이 비운다
 */

/** @param {Stage} stage @param {Owned} owned @param {number} [seed] @returns {Battle} */
export function createBattle(stage, owned, seed = 1) {
  const mods = modsOf(owned);
  const coopMax = Math.round(stage.coop * mods.coop);
  const coopX = 3;
  return {
    stage, mods, t: 0, rand: rng(seed), feed: stage.feed, cap: mods.cap, trickle: mods.trickle, bin: 0,
    over: null, lost: 0, woken: 0, dug: 0, sent: 0, fell: 0, kills: 0, nextId: 1,
    coop: { x: coopX, hp: coopMax, max: coopMax },
    den: { x: stage.length - 4, hp: stage.den, max: stage.den },
    rooster: { x: coopX + 4, face: 1, hp: ROOSTER.hp, max: ROOSTER.hp, state: 'idle', st: 0, crowCd: 0, crowed: false, digT: 0, calm: 99, by: 0 },
    units: [], eggs: [],
    patches: stage.patches.map((p) => ({ x: p.x, kind: p.kind, left: PATCH[p.kind].cap, regT: 0, ...PATCH[p.kind] })),
    waits: { chick: 0, fighter: 0, hen: 0, giant: 0, polish: 0 },
    wave: { i: 0, loopT: 0, loops: 0, rally: 0, queue: [], gap: 0 },
    rush: { used: false, left: 0, gap: 0 },
    events: [],
  };
}

/** 규칙을 한 번 돌린다. @param {Battle} s @param {Input} input */
export function step(s, input) {
  if (s.over) return;
  const dt = TICK;
  s.t += dt;
  s.feed = Math.min(s.cap, s.feed + s.trickle * dt);
  for (const b of s.mods.breeds) s.waits[b] = Math.max(0, s.waits[b] - dt);
  if (input.grow) growBin(s);
  if (input.send) send(s, input.send);
  waves(s, dt);
  stepRooster(s, input, dt);
  for (const u of s.units) { if (u.gone) continue; if (u.side === 'us') stepBird(s, u, dt); else stepFoe(s, u, dt); }
  rush(s, dt);
  for (const e of s.eggs) stepEgg(s, e, dt);
  for (const p of s.patches) { if (p.left >= p.cap) continue; p.regT += dt; if (p.regT >= p.regrow) { p.regT = 0; p.left++; } }
  if (s.units.some((u) => u.gone)) s.units = s.units.filter((u) => !u.gone);
  if (s.eggs.some((e) => e.gone)) s.eggs = s.eggs.filter((e) => !e.gone);
  if (s.den.hp <= 0) { s.over = 'win'; s.events.push({ type: 'win', x: s.den.x }); }
  else if (s.coop.hp <= 0) { s.over = 'lose'; s.events.push({ type: 'lose', x: s.coop.x }); }
}

/** 지금 이 닭을 보낼 수 있는가 @param {Battle} s @param {Breed} breed */
export function canSend(s, breed) {
  return s.mods.breeds.includes(breed) && s.waits[breed] <= 0 && s.feed >= BREEDS[breed].cost && sentOut(s) < s.mods.most;
}

/** 모이통을 한 번 더 키우는 데 드는 모이. 더 키울 수 없으면 0 @param {Battle} s */
export function growCost(s) { return BIN.cost[s.bin] ?? 0; }

/** 지금 모이통을 키울 수 있는가 @param {Battle} s */
export function canGrow(s) { const c = growCost(s); return c > 0 && s.feed >= c; }

/** @param {Battle} s */
function growBin(s) {
  if (!canGrow(s)) return;
  s.feed -= growCost(s); s.bin++; s.cap += BIN.cap; s.trickle += BIN.trickle;
  s.events.push({ type: 'grow', x: s.coop.x, n: s.bin });
}

/** 닭장에서 보내서 나가 있는 닭의 수. 한도(mods.most)에는 이것만 걸린다. 알에서 깨어난 닭은 세지 않는다 [사용자 2027-01-02: 깨어난 닭까지 세면 후반에 할 것이 없다] @param {Battle} s */
export function sentOut(s) { let n = 0; for (const u of s.units) if (u.side === 'us' && !u.extra && !u.gone && u.state !== 'flee') n++; return n; }

/** @param {Battle} s @param {Breed} breed */
function send(s, breed) {
  if (!canSend(s, breed)) return;
  s.feed -= BREEDS[breed].cost; s.waits[breed] = BREEDS[breed].wait * s.mods.wait; s.sent++;
  const u = spawn(s, 'us', breed, s.coop.x + 2.2, s.mods.form[breed]);
  s.events.push({ type: 'send', x: u.x, kind: breed, id: u.id });
}

/** @param {Unit} u @returns {u is Unit & { kind: Breed }} */
function isBird(u) { return u.side === 'us'; }

/** @param {Battle} s @param {'us'|'them'} side @param {Breed|FoeKind} kind @param {number} x @param {number} form @returns {Unit} */
function spawn(s, side, kind, x, form) {
  const hp = side === 'us' ? BREEDS[/** @type {Breed} */ (kind)].hp : Math.round(FOES[/** @type {FoeKind} */ (kind)].hp * s.stage.tough);
  /** @type {Unit} */
  const u = { id: s.nextId++, side, kind, form, x, row: s.rand() * 2 - 1, hp, max: hp, state: 'walk', st: 0, face: side === 'us' ? 1 : -1, done: false, done2: false, egg: 0, layT: 0, push: 0, hold: 0, by: 0, belly: [], acc: 0, mark: [], extra: false, daze: 0, gone: false };
  s.units.push(u);
  return u;
}

/** 천적이 무리 지어 나온다 @param {Battle} s @param {number} dt */
function waves(s, dt) {
  const w = s.wave, st = s.stage;
  const add = (/** @type {FoeKind} */ kind, /** @type {number} */ n) => { for (let i = 0; i < n; i++) w.queue.push(kind); };
  for (let wv = st.waves[w.i]; wv && s.t >= wv[0]; wv = st.waves[w.i]) { add(wv[2] ?? 'weasel', wv[1]); w.i++; }
  if (s.t >= st.loop.from) {
    w.loopT -= dt;
    if (w.loopT <= 0) {
      w.loopT = st.loop.every; add('weasel', Math.min(st.loop.max, st.loop.n + Math.floor(w.loops * st.loop.grow))); w.loops++;
      for (const [kind, every] of st.loop.extra ?? []) if (w.loops % every === 0) add(kind, 1);
    }
  }
  // 굴이 부서질수록 지키러 나온다
  for (const steps = Math.floor((1 - Math.max(0, s.den.hp) / s.den.max) / st.rally.step + 1e-9); w.rally < steps; w.rally++) add('weasel', st.rally.n);
  // 한 마리씩 사이를 두고 나온다
  w.gap -= dt;
  const kind = w.queue[0];
  if (kind && w.gap <= 0) {
    w.queue.shift();
    const u = spawn(s, 'them', kind, s.den.x - 1.4, 0);
    s.events.push({ type: 'spawn', x: u.x, id: u.id, kind });
    w.gap = FOES[kind].gap[0] + s.rand() * FOES[kind].gap[1];
  }
}

/**
 * 닭장이 절반 넘게 부서지면 자고 있던 병아리들이 쏟아져 나온다. 굴이 부서질수록 족제비가 지키러 나오는 것과 짝을 이룬다. 싸움마다 한 번뿐이다.
 * @param {Battle} s @param {number} dt
 */
function rush(s, dt) {
  const r = s.rush;
  if (!r.used && s.coop.hp > 0 && s.coop.hp <= s.coop.max * RUSH.at) {
    r.used = true; r.left = RUSH.chicks; r.gap = 0;
    // 화면이 이 순간에 쓰러진 천적을 날려 보낼 수 있게, 맞는 일보다 먼저 알린다
    s.events.push({ type: 'rush', x: s.coop.x, n: RUSH.chicks });
    // 문이 벌컥 열리며 닭장 곁의 천적이 모두 나가떨어진다. 무거운 오소리도 똑같이 밀려난다. 굴 앞을 떠나지 않는 우두머리는 여기까지 오지 않는다
    for (const f of s.units) {
      if (f.side !== 'them' || f.gone || f.x - s.coop.x > RUSH.reach) continue;
      const w = FOES[/** @type {FoeKind} */ (f.kind)].weight;
      hurt(s, f, RUSH.dmg, w > 0 ? RUSH.push / w : 0);
      if (!f.gone && f.state === 'reel') f.daze = RUSH.daze;
    }
  }
  if (r.left <= 0) return;
  r.gap -= dt;
  if (r.gap > 0) return;
  // 한 마리씩 줄줄이 나온다. 보낼 수 있는 닭의 수와 상관없이 나온다
  r.gap = RUSH.gap; r.left--;
  const u = spawn(s, 'us', 'chick', s.coop.x + 2.2, s.mods.form.chick); u.extra = true;
  s.events.push({ type: 'out', x: u.x, kind: 'chick', id: u.id });
}

/** @param {Unit} u @param {UnitState} state */
function go(u, state) { u.state = state; u.st = 0; u.done = false; u.done2 = false; }

/** @param {Battle} s @param {number} id */
function eggOf(s, id) { for (const e of s.eggs) if (e.id === id && !e.gone) return e; return null; }

/** @param {Battle} s @param {number} id */
function unitOf(s, id) { for (const u of s.units) if (u.id === id && !u.gone) return u; return null; }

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
  if (r.state === 'held') {
    // 구렁이에게 감겼다. 누가 구렁이를 차 주거나 쓰러뜨릴 때까지 꼼짝 못 한다
    const k = unitOf(s, r.by);
    if (k && k.state === 'coil' && k.hold === -1) return;
    r.by = 0; r.state = 'idle'; r.st = 0;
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
  if (p && p.left > 0 && s.feed < s.cap) {
    if (r.state !== 'dig') { r.state = 'dig'; r.st = 0; }
    r.digT += dt * m.dig;
    if (r.digT >= p.time) {
      r.digT = 0; p.left--; s.feed = Math.min(s.cap, s.feed + p.worth); s.dug += p.worth;
      s.events.push({ type: 'worm', x: p.x, n: p.worth, kind: p.kind });
    }
  } else if (r.state !== 'idle') { r.state = 'idle'; r.st = 0; }
}

/** @param {Battle} s @param {number} x @returns {Patch|null} */
export function patchAt(s, x) { for (const p of s.patches) if (Math.abs(p.x - x) <= PATCH_R) return p; return null; }

/** 울음이 닿는 곳의 알이 모두 깨어나고, 폴리시는 깜짝 놀라 내달린다 @param {Battle} s */
function crow(s) {
  const r = s.rooster; let n = 0;
  for (const e of s.eggs) if (!e.gone && Math.abs(e.x - r.x) <= s.mods.crowR) { hatch(s, e); n++; }
  s.woken += n;
  s.events.push({ type: 'crow', x: r.x, n });
  for (const u of s.units) if (u.kind === 'polish' && !u.gone && Math.abs(u.x - r.x) <= s.mods.crowR && (u.state === 'walk' || u.state === 'hit' || u.state === 'idle')) startDash(s, u);
}

/** 깨어난 닭은 그 싸움 동안 다음 모습을 하고 있다 @param {Battle} s @param {Egg} e */
function hatch(s, e) {
  e.gone = true;
  const f = e.by ? unitOf(s, e.by) : null;
  if (f) { f.egg = 0; f.face = -1; f.daze = 0; go(f, 'stun'); }
  const u = spawn(s, 'us', e.breed, Math.min(s.den.x - DEN_R, e.x), Math.min(2, s.mods.form[e.breed] + 1)); u.extra = true;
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
      // 알에서 튀어나오며 곁의 적을 밀쳐 낸다. 다리가 있으면 뛰어올랐다 떨어지며 주변을 밟는다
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
    case 'held': {
      // 구렁이에게 감겨 있다. 구렁이가 놓치거나 쓰러지면 풀려난다
      const k = unitOf(s, u.by);
      if (!k || k.state !== 'coil' || k.hold !== u.id) { u.by = 0; go(u, 'walk'); }
      return;
    }
    case 'dash': stepDash(s, u, dt); return;
    case 'dizzy':
      if (u.st >= PARTS.dizzy) { u.face = 1; go(u, 'walk'); }
      return;
    case 'hit':
      if (!u.done && u.st >= b.hit * 0.45) {
        u.done = true;
        if (kind === 'giant' && u.form >= 1) {
          // 큰 닭의 꼬리: 앞의 천적을 한꺼번에 밀어낸다. 굴이 닿으면 굴도 친다
          sweep(s, u.x + 0.8, PARTS.whipReach, PARTS.whipDmg, PARTS.whipPush, 'whip');
          if (s.den.x - u.x <= b.reach * 1.25 + DEN_R) { s.den.hp -= b.dmg; s.events.push({ type: 'den', x: s.den.x, n: b.dmg }); }
        } else strike(s, u, b.dmg, b.reach * 1.25, kind === 'fighter' ? PARTS.kick : 0);
      }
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

/** 폴리시가 놀라서 내달리기 시작한다 @param {Battle} s @param {Unit} u */
function startDash(s, u) {
  go(u, 'dash'); u.face = 1; u.acc = PARTS.dashFar; u.mark = [];
  s.events.push({ type: 'dash', x: u.x, id: u.id });
}

/** 내달리며 지나가는 천적을 모두 들이받는다. 꼬리가 있으면 몸을 틀어 돌아오며 한 번 더 받는다 @param {Battle} s @param {Unit} u @param {number} dt */
function stepDash(s, u, dt) {
  const d = PARTS.dashSpeed * dt, wall = s.den.x - DEN_R, home = s.coop.x + 2.2;
  u.x += u.face * d; u.acc -= d;
  for (const f of s.units) {
    if (f.side !== 'them' || f.gone || Math.abs(f.x - u.x) > PARTS.dashWide || u.mark.includes(f.id)) continue;
    u.mark.push(f.id); hurt(s, f, PARTS.dashDmg, PARTS.dashPush);
  }
  if (u.face === 1 && u.x >= wall) { u.x = wall; u.acc = 0; s.den.hp -= PARTS.dashDen; s.events.push({ type: 'den', x: s.den.x, n: PARTS.dashDen }); }
  if (u.face === -1 && u.x <= home) { u.x = home; u.acc = 0; }
  if (u.acc > 0) return;
  if (u.face === 1 && u.form >= 1) { u.face = -1; u.acc = PARTS.dashFar * 0.8; u.mark = []; s.events.push({ type: 'turn', x: u.x, id: u.id }); }
  else go(u, 'dizzy');
}

/** 천적 한 마리의 일 @param {Battle} s @param {Unit} u @param {number} dt */
function stepFoe(s, u, dt) {
  const kind = /** @type {FoeKind} */ (u.kind), f = FOES[kind];
  u.st += dt;
  switch (u.state) {
    case 'stun':
      if (u.st >= (u.daze || 1.2)) { u.daze = 0; go(u, 'walk'); }
      return;
    case 'reel':
      u.x = Math.min(s.den.x - 1.4, u.x + u.push * dt);
      if (u.st >= REEL) go(u, u.daze > 0 ? 'stun' : 'walk');
      return;
    case 'grab':
      if (!eggOf(s, u.egg)) { u.egg = 0; go(u, 'walk'); return; }
      if (u.st >= WEASEL.grab) { go(u, 'carry'); u.face = 1; s.events.push({ type: 'grab', x: u.x, id: u.id }); }
      return;
    case 'carry': {
      // 족제비는 알을 굴려 제 굴로 가져간다. 가는 길에 차이거나 잡히면 알을 놓는다
      const e = eggOf(s, u.egg);
      if (!e) { u.egg = 0; u.face = -1; go(u, 'walk'); return; }
      u.x += WEASEL.carry * dt; e.x = u.x + 0.8;
      if (u.x >= s.den.x - 1.4) { e.gone = true; u.gone = true; s.lost++; s.events.push({ type: 'stolen', x: u.x, id: e.id, n: 1 }); }
      return;
    }
    case 'eat': {
      if (kind === 'badger') {
        // 오소리는 밭의 지렁이를 다 파먹을 때까지 비키지 않는다. 그동안에는 싸우지 않는다
        const p = patchAt(s, u.x);
        if (!p || p.left <= 0) { go(u, 'walk'); return; }
        u.acc += dt;
        if (u.acc >= BADGER.bite) { u.acc = 0; p.left--; p.regT = 0; s.events.push({ type: 'chomp', x: p.x, kind: p.kind }); }
        return;
      }
      // 여우는 알을 먹는 동안 싸우지 않는다. 다 먹으면 그 알은 빼앗긴 것이다
      const e = eggOf(s, u.egg);
      if (!e) { u.egg = 0; go(u, 'walk'); return; }
      if (u.st >= FOX.eat) { e.gone = true; u.egg = 0; s.lost++; s.events.push({ type: 'eaten', x: e.x, id: e.id, n: 1 }); go(u, 'walk'); }
      return;
    }
    case 'gulp':
      if (u.st >= SNAKE.gulp) { if (u.belly.length >= SNAKE.belly) u.face = 1; go(u, 'walk'); }
      return;
    case 'coil': {
      // 구렁이는 감은 닭을 조인다. 그동안 다른 닭이 구렁이를 때릴 수 있다
      const r = s.rooster;
      const t = u.hold === -1 ? (r.state === 'held' && r.by === u.id ? r : null) : heldBy(s, u);
      if (!t) { u.hold = 0; go(u, 'walk'); return; }
      u.acc += dt;
      if (u.acc >= SNAKE.squeeze) {
        u.acc = 0; s.events.push({ type: 'squeeze', x: u.x, id: u.id });
        if ('crowCd' in t) hurtRooster(s, t, f.dmg * s.stage.tough); else hurt(s, t, f.dmg * s.stage.tough, 0);
      }
      return;
    }
    case 'hit':
      if (!u.done && u.st >= f.hit * 0.45) { u.done = true; bite(s, u, f); }
      if (u.st >= f.hit) go(u, 'walk');
      return;
  }
  if (kind === 'snake' && u.face === 1) {
    // 알을 삼켜 배가 부른 구렁이는 제 굴로 돌아간다. 굴에 닿으면 삼킨 알을 모두 빼앗긴다
    if (u.state !== 'walk') go(u, 'walk');
    u.x += f.speed * SNAKE.home * dt;
    if (u.x >= s.den.x - 1.4) { u.gone = true; s.lost += u.belly.length; s.events.push({ type: 'stolen', x: u.x, n: u.belly.length }); }
    return;
  }
  if (kind === 'badger') {
    const p = patchAt(s, u.x);
    if (p && p.left > 0) { go(u, 'eat'); u.acc = 0; s.events.push({ type: 'munch', x: u.x, id: u.id, kind }); return; }
  }
  // 여우와 구렁이는 싸우기보다 알부터 챙긴다
  if (s.stage.eggs && (kind === 'fox' || (kind === 'snake' && u.belly.length < SNAKE.belly))) {
    for (const e of s.eggs) {
      if (e.gone || e.by || Math.abs(e.x - u.x) > 1.2) continue;
      if (kind === 'fox') { e.by = u.id; u.egg = e.id; go(u, 'eat'); s.events.push({ type: 'munch', x: u.x, id: u.id, kind }); }
      else { e.gone = true; u.belly.push(e.breed); u.form = 1; go(u, 'gulp'); s.events.push({ type: 'gulp', x: u.x, id: u.id }); }
      return;
    }
  }
  const t = nearBird(s, u.x, f.reach);
  if (kind === 'snake' && t && coil(s, u, t)) return;
  if (t || u.x - s.coop.x <= f.reach + COOP_R) { go(u, 'hit'); return; }
  // 우두머리는 굴 앞을 지킬 뿐 멀리 나오지 않는다
  if (kind === 'boss' && u.x <= s.den.x - BOSS.guard) { if (u.state !== 'idle') go(u, 'idle'); return; }
  if (kind === 'weasel' && s.stage.eggs) {
    for (const e of s.eggs) if (!e.gone && !e.by && Math.abs(e.x - u.x) <= 1.1) { e.by = u.id; u.egg = e.id; go(u, 'grab'); return; }
  }
  if (u.state !== 'walk') go(u, 'walk');
  u.x = Math.max(s.coop.x + COOP_R, u.x - f.speed * dt);
}

/** 구렁이가 감고 있는 닭 @param {Battle} s @param {Unit} u */
function heldBy(s, u) { const t = unitOf(s, u.hold); return t && t.state === 'held' && t.by === u.id ? t : null; }

/** 구렁이가 닭이나 수탉을 감는다. 큰 닭과 내달리는 폴리시는 감지 못한다 @param {Battle} s @param {Unit} u @param {Unit|Rooster} t @returns {boolean} */
function coil(s, u, t) {
  if (t.state === 'held') return false;
  if ('crowCd' in t) {
    if (t.state === 'crow') return false;
    t.state = 'held'; t.st = 0; t.by = u.id; t.digT = 0; u.hold = -1;
  } else {
    if (t.kind === 'giant' || t.state === 'dash' || t.state === 'pop' || t.state === 'lay') return false;
    go(t, 'held'); t.by = u.id; u.hold = t.id;
  }
  go(u, 'coil'); u.acc = 0; u.push = u.x - t.x; u.x = t.x;
  s.events.push({ type: 'coil', x: u.x, id: u.id });
  return true;
}

/** 천적이 무는 순간. 휘둘러 치는 천적은 닿는 닭을 모두 치고 밀어낸다 @param {Battle} s @param {Unit} u @param {FoeStat} f */
function bite(s, u, f) {
  const reach = f.reach * 1.25, dmg = f.dmg * s.stage.tough, raze = f.raze * s.stage.tough;
  if (f.shove <= 0) { strike(s, u, dmg, reach, 0, raze); return; }
  let any = false;
  for (const b of s.units) if (b.side === 'us' && !b.gone && b.state !== 'flee' && Math.abs(b.x - u.x) <= reach) { hurt(s, b, dmg, f.shove); any = true; }
  const r = s.rooster;
  if (up(r) && Math.abs(r.x - u.x) <= reach) { hurtRooster(s, r, dmg); any = true; }
  if (!any && u.x - s.coop.x <= reach + COOP_R) { s.coop.hp -= raze; s.events.push({ type: 'coop', x: s.coop.x, n: raze }); }
  s.events.push({ type: 'swipe', x: u.x, id: u.id, kind: u.kind });
}

/** 때리는 순간. 닿는 상대가 없으면 닭장이나 굴을 친다 @param {Battle} s @param {Unit} u @param {number} dmg @param {number} reach @param {number} push @param {number} [raze] 닭장을 부수는 힘 */
function strike(s, u, dmg, reach, push, raze = dmg) {
  if (u.side === 'us') {
    const t = nearFoe(s, u.x, reach);
    if (t) hurt(s, t, dmg, push);
    else if (s.den.x - u.x <= reach + DEN_R) { s.den.hp -= dmg; s.events.push({ type: 'den', x: s.den.x, n: dmg }); }
  } else {
    const t = nearBird(s, u.x, reach);
    if (t && 'crowCd' in t) hurtRooster(s, t, dmg);
    else if (t) hurt(s, t, dmg, 0);
    else if (u.x - s.coop.x <= reach + COOP_R) { s.coop.hp -= raze; s.events.push({ type: 'coop', x: s.coop.x, n: raze }); }
  }
}

/** 주변의 천적을 한꺼번에 친다 @param {Battle} s @param {number} x @param {number} reach @param {number} dmg @param {number} push @param {string} type */
function sweep(s, x, reach, dmg, push, type) {
  for (const f of s.units) if (f.side === 'them' && !f.gone && Math.abs(f.x - x) <= reach) hurt(s, f, dmg, push);
  s.events.push({ type, x });
}

/**
 * @param {Battle} s @param {Unit} u @param {number} dmg
 * @param {number} push 천적이 맞았을 때는 날아가는 거리, 닭이 맞았을 때는 휘둘러 친 천적이 더 밀어내는 거리
 */
function hurt(s, u, dmg, push) {
  if (u.gone || u.state === 'pop' || u.state === 'flee') return;
  if (!isBird(u)) {
    const kind = /** @type {FoeKind} */ (u.kind), f = FOES[kind];
    // 가죽보다 약한 부리는 아예 듣지 않는다. n 이 1이면 가죽에 튕긴 것이다
    const got = Math.max(0, dmg - f.hide);
    u.hp -= got;
    s.events.push({ type: 'hit', x: u.x, id: u.id, kind, n: got <= 0 ? 1 : 0 });
    if (kind === 'boss') { u.acc += got; while (u.acc >= BOSS.sack) { u.acc -= BOSS.sack; dropSack(s, u); } }
    if (u.hp <= 0) { fall(s, u); return; }
    const d = push * f.weight;
    if (d < 0.05) return;
    // 무거워서 멀리 날아가지 않는 천적은 물려던 것을 멈추지 않는다
    if (d < 1 && u.state === 'hit') return;
    // 차이면 굴리던 알도, 먹던 알도, 감고 있던 닭도 놓친다
    if (u.egg) letGo(s, u);
    u.hold = 0;
    go(u, 'reel'); u.push = d / REEL; u.daze = d >= 1 ? PARTS.daze : 0;
    return;
  }
  u.hp -= dmg;
  s.events.push({ type: 'hit', x: u.x, id: u.id, kind: u.kind });
  if (u.hp <= 0) { fall(s, u); return; }
  if (u.state === 'lay' || u.state === 'held' || u.state === 'dash' || u.state === 'dizzy') return;
  if (u.kind === 'polish') { startDash(s, u); return; }
  // 병아리는 맞으면 튕겨 나간다. 꼬리가 생기면 버틴다. 큰 닭은 꿈쩍도 않는다
  const firm = u.kind === 'giant' || (u.kind === 'chick' && u.form >= 1);
  const d = firm ? 0 : BREEDS[u.kind].push + push;
  if (d > 0) { go(u, 'reel'); u.push = d / REEL; }
}

/** 천적이 굴리거나 먹던 알을 놓는다 @param {Battle} s @param {Unit} u */
function letGo(s, u) {
  const e = eggOf(s, u.egg);
  if (e) { e.by = 0; s.events.push({ type: 'drop', x: e.x, id: e.id }); }
  u.egg = 0;
}

/** 우두머리의 자루에서 훔쳐 둔 알이 하나 떨어진다 @param {Battle} s @param {Unit} u */
function dropSack(s, u) {
  const own = s.mods.breeds.filter((b) => b !== 'hen');
  const breed = own[Math.floor(s.rand() * own.length)] ?? 'chick';
  layEgg(s, u.x - 1.2 - s.rand() * 1.4, breed, 0);
  s.events.push({ type: 'sack', x: u.x, id: u.id });
}

/** @param {Battle} s @param {Rooster} r @param {number} dmg */
function hurtRooster(s, r, dmg) {
  r.hp -= dmg; r.calm = 0;
  s.events.push({ type: 'peck', x: r.x });
  if (r.hp > 0) return;
  r.hp = 0; r.st = 0; r.digT = 0; r.by = 0;
  r.state = s.stage.eggs ? 'down' : 'flee';
  s.events.push({ type: 'down', x: r.x });
}

/** 쓰러진 닭은 그 자리에 알로 남는다. 마당에서는 닭장으로 달아난다 @param {Battle} s @param {Unit} u */
function fall(s, u) {
  if (!isBird(u)) {
    const f = FOES[/** @type {FoeKind} */ (u.kind)];
    if (u.egg) letGo(s, u);
    // 구렁이는 쓰러지면 삼킨 알을 도로 뱉는다
    u.belly.forEach((b, i) => layEgg(s, u.x - 0.5 - i * 0.7, b, 0));
    if (u.belly.length) s.events.push({ type: 'spit', x: u.x, n: u.belly.length });
    s.feed = Math.min(s.cap, s.feed + f.feed); s.kills++;
    s.events.push({ type: 'fall', x: u.x, kind: u.kind, id: u.id, n: f.feed });
    u.gone = true;
    return;
  }
  s.fell++;
  if (s.stage.eggs) {
    u.gone = true;
    s.events.push({ type: 'fall', x: u.x, kind: u.kind, id: u.id });
    layEgg(s, u.x, u.kind, 0);
  } else {
    u.hp = 0; u.face = -1; go(u, 'flee');
    s.events.push({ type: 'flee', x: u.x, kind: u.kind, id: u.id });
  }
}
