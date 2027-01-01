// @ts-check
// 싸움을 그린다. 규칙(sim)의 상태를 읽기만 하고 바꾸지 않는다.
import { draw, drawBg, px, count, frame } from './assets.js';
import { scale } from './dom.js';
import { BREEDS, FOES, ROOSTER, PARTS, PATCH_R, REEL, WEASEL, SNAKE, RUSH } from './sim/data.js';

/**
 * @typedef {import('./sim/battle.js').Battle} Battle
 * @typedef {import('./sim/battle.js').Unit} Unit
 * @typedef {import('./sim/battle.js').Egg} Egg
 * @typedef {import('./sim/battle.js').Happening} Happening
 * @typedef {import('./sim/data.js').Breed} Breed
 * @typedef {import('./sim/data.js').FoeKind} FoeKind
 * @typedef {{ type: string, x: number, y: number, t: number, life: number, r?: number, text?: string, kind?: string, color?: string, vx?: number, vy?: number, size?: number, soft?: boolean, shape?: number, back?: boolean }} Fx
 * @typedef {{ kind: 'clod'|'shard', i: number, x: number, y: number, z: number, vx: number, vy: number, rot: number, spin: number, size: number, t: number }} Rubble 무너질 때 튀어 올랐다가 땅에 남는 흙덩이와 널 조각
 */

/** 한 걸음 주기에 가는 거리. 발이 미끄러지지 않게 걷는 그림을 간 거리에 맞춘다 */
const STRIDE = { chick: 1.5, fighter: 2.2, hen: 1.8, giant: 2.4, polish: 2.0, weasel: 3.0, badger: 2.2, snake: 2.4, fox: 3.8, boss: 3.2 };
/** 천적의 그림을 얼마나 뒤로 물려 그리는가. 코끝이 때리는 자리에 오게 한다 */
const BACK = { weasel: 0.7, badger: 0.7, snake: 0.3, fox: 0.6, boss: 0.7 };
/** 천적이 쓰러질 때 날리는 먼지의 색 */
const DUST = { weasel: '#8a5f3e', badger: '#9a9792', snake: '#8c9b3a', fox: '#d9762b', boss: '#5b3a29' };
/** @param {string|undefined} kind @returns {FoeKind|null} */
const foeOf = (kind) => (kind && kind in FOES ? /** @type {FoeKind} */ (kind) : null);
const FONT = 'Jua, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const CREAM = '#fbf2d8', INK = '#2c1a10', RED = '#c93a25', GOLD = '#f5c236';

/**
 * @param {HTMLCanvasElement} canvas 세상을 그릴 곳
 * @param {HTMLCanvasElement} mini 위쪽의 작은 지도
 */
export function createView(canvas, mini) {
  const got = canvas.getContext('2d'), gotMini = mini.getContext('2d');
  if (!got || !gotMini) throw new Error('이 브라우저에서는 그림을 그릴 수 없습니다');
  const ctx = got, mctx = gotMini;
  let W = 0, H = 0, dpr = 1, s = 40, gy = 0, k = 1, ui = 1;
  let camX = 0, lead = 0, clock = 0, shake = 0, mask = 0, coop = 0;
  let coopHit = -9, denHit = -9, roosterHit = -9, rushAt = -9, downFrom = 0, endT = -1, prevRooster = 0, lastDirt = 0;
  /** @type {number|null} 가운데에 둘 자리. 판을 시작할 때 굴에서 닭장까지 훑어 보일 때 쓴다 */
  let focus = null;
  /** @type {Map<number, number>} */ const prev = new Map();
  /** @type {Map<number, number>} */ const squash = new Map();
  /** @type {Map<number, number>} */ const born = new Map();
  /** @type {Map<number, number>} 닭장에서 쏟아져 나온 병아리가 문턱을 뛰어넘기 시작한 때 */ const leapt = new Map();
  /** @type {Map<number, number>} 천적이 "끄떡없지!" 하고 마지막으로 말한 때 */ const said = new Map();
  /** @type {Fx[]} */ let fx = [];
  /** @type {Rubble[]} */ let rubble = [];
  let lastDust = 0, thump = false;
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  const sx = (/** @type {number} */ x) => W / 2 + (x - camX) * s;
  const rowY = (/** @type {number} */ row) => (row * 0.38 + 0.12) * s;
  const ROOSTER_ROW = 0.55;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1); ui = scale();
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    // 가로로는 14에서 26단위가 보이게 한다
    s = Math.max(W / 26, Math.min(W / 14, H / 15));
    k = s / px();
    // 아래쪽 단추들이 닭들의 발을 가리지 않게 바닥줄을 넉넉히 올려 둔다
    const below = Math.min(3.9, Math.max(2.8, (H / s) * 0.34));
    gy = Math.round(H - below * s);
    mini.width = Math.max(1, Math.round(mini.clientWidth * dpr)); mini.height = Math.max(1, Math.round(mini.clientHeight * dpr));
  }

  /** 규칙이 한 번 돌기 전에 불러서, 그 사이를 부드럽게 이어 그릴 수 있게 한다 @param {Battle} b */
  function snap(b) {
    prev.clear(); prevRooster = b.rooster.x;
    for (const u of b.units) prev.set(u.id, u.x);
    for (const e of b.eggs) prev.set(e.id, e.x);
  }
  const at = (/** @type {number} */ id, /** @type {number} */ x, /** @type {number} */ a) => { const p = prev.get(id); return p === undefined ? x : p + (x - p) * a; };

  /** 수탉이 보이는 자리. 쓰러지면 알이 되어 닭장 앞으로 굴러 돌아간다 @param {Battle} b @param {number} a */
  function roosterX(b, a) {
    const r = b.rooster;
    if (r.state === 'down' && b.stage.eggs) { const p = Math.min(1, r.st / ROOSTER.down), e = p * p * (3 - 2 * p); return downFrom + (b.coop.x + 3.5 - downFrom) * e; }
    return prevRooster + (r.x - prevRooster) * a;
  }

  /** @param {number} x @param {number} y @param {number} n @param {string} color @param {number} [size] */
  function puff(x, y, n, color, size = 0.22) {
    for (let i = 0; i < n; i++) fx.push({ type: 'blob', x: x + (rnd() - 0.5) * 0.8, y: y + rnd() * 0.4, vx: (rnd() - 0.5) * 3, vy: 1 + rnd() * 2.5, size: size * (0.6 + rnd() * 0.8), color, t: 0, life: 0.35 + rnd() * 0.25 });
  }
  /**
   * 점토로 빚은 먼지 뭉치를 위쪽 반원으로 퍼뜨린다. 부풀었다가 작아지며 사라진다.
   * @param {number} x @param {number} y @param {number} n @param {number} size @param {number} push 퍼지는 세기 @param {boolean} [back] 닭장과 굴보다 뒤에 그리는가
   */
  function cloud(x, y, n, size, push, back = false) {
    for (let i = 0; i < n; i++) {
      const a = ((i + rnd()) / n) * Math.PI;
      fx.push({ type: 'cloud', x: x + (rnd() - 0.5) * 0.8, y: y + rnd() * 0.3, vx: Math.cos(a) * push * (0.6 + rnd() * 0.7), vy: Math.sin(a) * push * 0.4 * (0.5 + rnd()), size: size * (0.7 + rnd() * 0.6), shape: Math.floor(rnd() * 3), t: -rnd() * 0.1, life: 0.9 + rnd() * 0.7, back });
    }
  }
  /** 흙덩이를 튀긴다. 튀어 오른 것은 땅에 떨어져 그대로 남는다 @param {number} x @param {number} n @param {boolean} planks 부서진 널 조각도 섞는가 */
  function fling(x, n, planks) {
    for (let i = 0; i < n; i++) {
      const shard = planks && i % 3 === 2;
      rubble.push({ kind: shard ? 'shard' : 'clod', i: Math.floor(rnd() * 3), x: x + (rnd() - 0.5) * 3, y: 0.3 + rnd() * 1.2, z: rnd(), vx: (rnd() - 0.5) * 11, vy: 5 + rnd() * 6, rot: rnd() * 6.28, spin: (rnd() - 0.5) * 16, size: shard ? 0.8 + rnd() * 0.35 : 0.6 + rnd() * 0.6, t: -rnd() * 0.12 });
    }
  }
  /** 닭장이나 굴이 무너지기 시작할 때: 먼지가 크게 일고 흙덩이가 튄다 @param {number} x @param {boolean} planks */
  function collapse(x, planks) { thump = false; rubble = []; cloud(x, 0.5, 9, 1.5, 5.5); cloud(x, 1.3, 4, 1.7, 3, true); fling(x, planks ? 12 : 8, planks); }
  /** @param {number} x @param {number} y @param {string} text @param {string} [kind] */
  function num(x, y, text, kind) {
    // 같은 자리에 잇달아 뜨면 위로 한 줄씩 비켜 올려서 글이 겹치지 않게 한다
    let up = 0;
    for (const f of fx) if (f.type === 'num' && f.t < 0.4 && Math.abs(f.x - x) < 1.8) up++;
    fx.push({ type: 'num', x, y: y + Math.min(3, up) * 0.62, text, kind, t: 0, life: 0.9 });
  }
  /** @type {Map<string, number>} 같은 말을 마지막으로 띄운 때 */ const spoke = new Map();
  /** 짧은 말을 띄운다. 같은 말이 쏟아지지 않게 사이를 둔다 @param {number} x @param {number} y @param {string} text @param {number} [gap] */
  function say(x, y, text, gap = 0.9) { if (clock - (spoke.get(text) ?? -9) < gap) return; spoke.set(text, clock); num(x, y, text); }

  /** 규칙에서 일어난 일을 그림으로 옮긴다 @param {Happening} ev @param {Battle} b */
  function onEvent(ev, b) {
    switch (ev.type) {
      case 'send': if (ev.id) born.set(ev.id, clock); puff(ev.x - 0.6, 0.1, 3, '#efe3c6', 0.16); break;
      case 'spawn': if (ev.id) born.set(ev.id, clock); break;
      // 닭장 문이 벌컥 열린다: 닭장이 통째로 들썩이고, 문 앞에 먼지가 일고, 밀어내는 힘이 닿는 데까지 땅을 따라 퍼진다
      case 'rush': rushAt = clock; shake = Math.max(shake, 0.32); cloud(b.coop.x + 2.4, 0.3, 7, 1.05, 5.5); fx.push({ type: 'wave', x: b.coop.x, y: 0, r: RUSH.reach, t: 0, life: 0.5 }); break;
      case 'out': if (ev.id) { born.set(ev.id, clock); leapt.set(ev.id, clock); } puff(ev.x - 0.5, 0.1, 3, '#efe3c6', 0.16); break;
      case 'hit': {
        if (ev.id) squash.set(ev.id, clock);
        const foe = foeOf(ev.kind);
        if (foe && ev.n === 1) {
          // 가죽에 튕겼다. 별 대신 잿빛 테가 튀고, 이따금 말로도 알린다
          fx.push({ type: 'tink', x: ev.x - 0.4, y: 0.8 + rnd() * 0.5, t: 0, life: 0.22 });
          if (ev.id && clock - (said.get(ev.id) ?? -9) > 2.4) { said.set(ev.id, clock); say(ev.x, 2.3, '끄떡없지!', 1.2); }
        } else fx.push({ type: 'star', x: ev.x + (foe ? 0.1 : -0.3), y: 0.7 + rnd() * 0.6, t: 0, life: 0.16 });
        break;
      }
      case 'fall': {
        const foe = foeOf(ev.kind), big = foe === 'boss';
        puff(ev.x, 0.3, big ? 16 : 6, foe ? DUST[foe] : '#f3dc9c', big ? 0.4 : 0.22);
        if (foe && ev.n) num(ev.x, 1.4, '+' + ev.n, 'worm');
        if (big) shake = 0.4;
        // 병아리들이 쏟아져 나오는 순간에 쓰러진 천적은 그 자리에서 사라지지 않고 굴 쪽으로 빙글빙글 날아간다
        if (foe && !big && clock === rushAt && count(`${foe}.0.hurt`)) fx.push({ type: 'flung', x: ev.x, y: 0.3, vx: 8 + rnd() * 6, vy: 6.5 + rnd() * 3.5, kind: foe, t: 0, life: 0.8 });
        break;
      }
      case 'flee': puff(ev.x, 0.3, 4, '#f3dc9c'); break;
      case 'hatch': fx.push({ type: 'shell', x: ev.x, y: 0, kind: ev.kind, t: 0, life: 1.6 }); puff(ev.x, 0.3, 5, '#fbf3dc', 0.16); if (ev.id) born.set(ev.id, clock - 1); break;
      case 'crow': fx.push({ type: 'ring', x: ev.x, y: 0, r: b.mods.crowR, t: 0, life: 0.6 }); break;
      case 'worm': num(ev.x, 2.1, '+' + (ev.n ?? 0), 'worm'); break;
      case 'stolen': puff(ev.x, 0.5, 5, '#3a281b'); break;
      case 'coop': coopHit = clock; if (rnd() < 0.5) puff(b.coop.x + 2, 1 + rnd(), 2, '#c8b08a', 0.14); break;
      case 'den': denHit = clock; if (rnd() < 0.6) puff(b.den.x - 1.8, 0.6 + rnd() * 1.4, 2, '#6b4a32', 0.18); break;
      case 'stomp': fx.push({ type: 'wave', x: ev.x, y: 0, r: PARTS.stompReach, t: 0, life: 0.34 }); shake = 0.22; puff(ev.x, 0.1, 8, '#b99a78'); break;
      case 'pop': fx.push({ type: 'wave', x: ev.x, y: 0, r: PARTS.popReach, t: 0, life: 0.26, soft: true }); break;
      case 'spin': fx.push({ type: 'swoosh', x: ev.x, y: 0, r: PARTS.spinReach, t: 0, life: 0.2 }); break;
      case 'whip': fx.push({ type: 'swoosh', x: ev.x, y: 0, r: PARTS.whipReach, t: 0, life: 0.26 }); shake = Math.max(shake, 0.12); break;
      case 'swipe': fx.push({ type: 'swoosh', x: ev.x - 1.2, y: 0, r: 1.9, t: 0, life: 0.22 }); shake = Math.max(shake, ev.kind === 'boss' ? 0.2 : 0.1); break;
      case 'chomp': num(ev.x, 1.5, '-1', 'worm'); break;
      case 'gulp': say(ev.x - 1.2, 1.6, '꿀꺽', 0.4); break;
      case 'coil': say(ev.x, 2.4, '칭칭'); break;
      case 'squeeze': fx.push({ type: 'star', x: ev.x, y: 1.0 + rnd() * 0.5, t: 0, life: 0.16 }); break;
      case 'eaten': fx.push({ type: 'shell', x: ev.x, y: 0, kind: 'chick', t: 0, life: 1.2 }); say(ev.x, 1.6, '냠', 0.4); break;
      case 'spit': puff(ev.x, 0.4, 5, '#ece1a4', 0.18); break;
      case 'sack': shake = Math.max(shake, 0.18); puff(ev.x + 0.6, 2.2, 6, '#cdb98f', 0.2); say(ev.x, 3.6, '알이다!', 1.5); break;
      case 'dash': puff(ev.x - 0.5, 0.15, 5, '#b99a78', 0.2); say(ev.x, 2.3, '꼬꼬댁!', 1.4); break;
      case 'turn': puff(ev.x + 0.4, 0.15, 4, '#b99a78', 0.2); break;
      case 'grow': num(ev.x + 1.5, 3.4, '모이통이 커졌어요'); break;
      case 'peck': roosterHit = clock; fx.push({ type: 'star', x: ev.x, y: 1.8, t: 0, life: 0.2, size: 1.5 }); break;
      case 'down': downFrom = ev.x; puff(ev.x, 1, 8, RED); break;
      case 'back': puff(ev.x, 1, 6, '#efe3c6'); break;
      case 'win': endT = 0; shake = 0.5; for (let i = 0; i < 5; i++) fx.push({ type: 'bone', x: b.den.x - 1, y: 1, vx: -2 - rnd() * 5, vy: 7 + rnd() * 4, t: -i * 0.09, life: 1.5 }); collapse(b.den.x + 0.3, false); break;
      case 'lose': endT = 0; shake = 0.4; collapse(b.coop.x + 0.5, true); break;
    }
  }

  /** @param {number} x @param {number} y @param {number} rx @param {number} ry */
  function oval(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2); }

  /** @param {Battle} b @param {Egg} e @param {number} a @param {number} rx 수탉이 보이는 자리 @param {boolean} ready */
  function drawEgg(b, e, a, rx, ready) {
    const x = at(e.id, e.x, a), X = sx(x), Y = gy + rowY(((e.id * 37) % 7) / 3.5 - 1) * 0.7 + 0.1 * s;
    if (X < -60 || X > W + 60) return;
    const r = b.rooster, up = r.state !== 'down' && r.state !== 'flee';
    const near = up && Math.abs(e.x - r.x) <= b.mods.crowR;
    const winding = r.state === 'crow' && !r.crowed && near;
    const p = prev.get(e.id), moving = p !== undefined && Math.abs(e.x - p) > 0.001;
    if (e.by) { ctx.strokeStyle = RED; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.5 + 0.4 * Math.sin(clock * 12); oval(X, Y - 0.1 * s, 0.62 * s, 0.2 * s); ctx.stroke(); ctx.globalAlpha = 1; }
    else if (near) { ctx.fillStyle = GOLD; ctx.globalAlpha = ready ? 0.34 + 0.2 * Math.sin(clock * 7) : 0.16; oval(X, Y - 0.05 * s, 0.7 * s, 0.2 * s); ctx.fill(); ctx.globalAlpha = 1; }
    const drop = e.age < 0.22 ? (1 - e.age / 0.22) * 0.6 * s : 0;
    draw(ctx, `egg.${e.breed}.${winding ? 'crack' : 'whole'}`, 0, X, Y - drop, k * 1.3, { rot: (moving ? x * 2.4 : 0) + (winding ? Math.sin(clock * 48) * 0.16 : 0) + 0.0001, lift: 15 });
  }

  /** 맞고 날아가는 동안 떠오른 높이 @param {Unit} u */
  const arc = (u) => Math.sin(Math.PI * Math.min(1, u.st / REEL)) * Math.min(1.4, Math.abs(u.push) * REEL * 0.45);
  /** 머리 위의 작은 체력 띠 @param {number} X @param {number} top @param {number} w @param {number} left 남은 정도(0에서 1) */
  function bar(X, top, w, left) {
    ctx.fillStyle = INK; ctx.globalAlpha = 0.75; ctx.fillRect(X - w / 2 - 2, top - 2, w + 4, 10); ctx.globalAlpha = 1;
    ctx.fillStyle = left < 0.4 ? RED : '#9cc46a'; ctx.fillRect(X - w / 2, top, w * Math.max(0, left), 6);
  }

  /** @param {Battle} b @param {Unit} u @param {number} a @param {number} [row] 제 줄이 아닌 줄에 겹쳐 그릴 때 */
  function drawUnit(b, u, a, row = u.row) {
    const x = at(u.id, u.x, a);
    const X0 = sx(x); if (X0 < -420 || X0 > W + 420) return;
    const hit = clock - (squash.get(u.id) ?? -9) < 0.11;
    let name = '', i = 0, flip = false, dx = 0, dy = 0, alpha = Math.min(1, (clock - (born.get(u.id) ?? -9)) / 0.18);
    /** 싸움닭의 발차기 자국이 얼마나 퍼졌는지(0에서 1). 차는 중이 아니면 -1 */
    let kickP = -1;
    /** 몸을 기울인 정도(라디안). 오른쪽을 보는 닭이 뒤로 젖히면 0보다 작다 */
    let tilt = 0;
    /** @type {FoeKind|null} */ let foe = null;
    if (u.side === 'us') {
      const kind = /** @type {Breed} */ (u.kind), base = `${kind}.${u.form}.`;
      const stride = STRIDE[kind] * (u.form >= 2 ? 1.35 : 1);
      switch (u.state) {
        case 'walk': name = base + 'walk'; i = (x / stride) * 8; break;
        case 'hit': {
          const p = Math.min(0.999, u.st / BREEDS[kind].hit); name = base + 'hit'; i = p * count(name);
          if (kind === 'chick' || kind === 'polish') dx = Math.sin(Math.PI * p) * 0.3;
          else if (kind === 'fighter') {
            // 싸움닭은 움츠렸다가 뛰어올라 발로 차고 내려앉는다. 제자리에서 다리만 들면 무리 속에서 안 보인다 [사용자 2026-12-31 지적]
            // 규칙에서는 0.45에 맞는다. 다리를 가장 크게 뻗은 그림이 그 순간에 오도록 그림의 차례를 다시 나눈다
            const n = count(name);
            i = p < 0.3 ? 0 : p < 0.4 ? 1 : p < 0.62 ? 2 : n <= 4 ? 3 : 3 + Math.min(n - 3.001, ((p - 0.62) / 0.38) * (n - 3));
            dx = p < 0.3 ? -0.2 * (p / 0.3) : p < 0.45 ? -0.2 + 0.85 * ((p - 0.3) / 0.15) : 0.65 * (1 - Math.max(0, (p - 0.55) / 0.45));
            dy = p >= 0.3 && p < 0.62 ? Math.sin(((p - 0.3) / 0.32) * Math.PI) * 0.6 : 0;
            // 뛰어오르며 몸을 뒤로 젖혀 발이 먼저 나가게 한다. 발을 앞세운 옆모습이라야 차는 것으로 보인다
            tilt = p < 0.3 ? 0.1 * (p / 0.3) : p < 0.45 ? 0.1 - 0.65 * ((p - 0.3) / 0.15) : p < 0.56 ? -0.55 : -0.55 * Math.max(0, 1 - (p - 0.56) / 0.2);
            if (p >= 0.42 && p < 0.66) kickP = (p - 0.42) / 0.24;
          }
          break;
        }
        case 'reel': name = base + 'hurt'; dy = arc(u); break;
        // 구렁이에게 감겨 바들바들 떤다
        case 'held': name = base + 'hurt'; dx = Math.sin(clock * 38) * 0.05; break;
        case 'dash': name = base + 'dash'; i = ((u.face > 0 ? x : -x) / 2.6) * 6; flip = u.face < 0; break;
        case 'dizzy': name = base + 'dizzy'; i = clock * 5; break;
        case 'lay': name = base + 'lay'; i = u.st < 0.5 ? 0 : 1; break;
        case 'pop': { const tall = u.form >= 2, p = Math.min(1, u.st / (tall ? 0.35 : 0.6)); name = base + 'idle'; dy = Math.sin(Math.PI * p) * (tall ? 2.4 : 0.9); break; }
        case 'flee': name = base + 'walk'; i = (-x / stride) * 10; flip = true; break;
        default: name = base + 'idle'; i = clock * 2 + u.id;
      }
      // 닭장에서 쏟아져 나온 병아리는 문턱을 폴짝 뛰어넘는다
      const lp = clock - (leapt.get(u.id) ?? -9);
      if (lp < 0.42) dy += Math.sin((Math.PI * lp) / 0.42) * 1.1;
      if (b.over === 'win') dy += Math.abs(Math.sin(clock * 9 + u.id)) * 0.4;
      dx -= 0.25;
    } else {
      const kind = foe = /** @type {FoeKind} */ (u.kind), f = FOES[kind];
      // 구렁이는 삼킨 알의 수만큼 배가 불룩하다
      const base = kind === 'snake' ? `snake.${Math.min(2, u.belly.length)}.` : `${kind}.0.`, home = u.face > 0;
      switch (u.state) {
        case 'walk': name = base + (home ? 'home' : 'walk'); i = ((home ? x : -x) / STRIDE[kind]) * 8; break;
        case 'hit': { const p = Math.min(0.999, u.st / f.hit); name = base + 'hit'; i = p * count(name); dx = -Math.sin(Math.PI * p) * 0.35; break; }
        case 'grab': name = base + 'grab'; i = Math.min(1, (u.st / WEASEL.grab) * 2); break;
        case 'carry': name = base + 'carry'; i = (x / STRIDE[kind]) * 8; break;
        case 'eat': name = base + 'eat'; i = clock * 5; break;
        case 'coil': name = base + 'coil'; i = u.acc > SNAKE.squeeze * 0.72 ? 1 : 0; break;
        case 'gulp': name = base + 'gulp'; i = Math.min(1, (u.st / SNAKE.gulp) * 2); break;
        case 'stun': name = base + 'hurt'; dx = Math.sin(clock * 44) * 0.06; break;
        case 'reel': name = base + 'hurt'; dy = arc(u); break;
        default: name = base + 'idle'; i = clock * 2;
      }
      if (!count(name)) name = base + 'idle';
      dx += u.state === 'coil' ? -0.25 : home || u.state === 'carry' ? -0.9 : BACK[kind];
      // 이기면 천적들이 흩어져 사라진다. 지면 닭장이 꺼지며 이는 먼지 속으로 사라졌다가, 알을 굴리며 줄지어 다시 나온다(render 의 끝)
      if (b.over) alpha = Math.max(0, 1 - endT * 1.6);
    }
    const X = X0 + dx * s, Y = gy + rowY(row) - dy * s;
    draw(ctx, name, i, X, Y, k, { flip, sx: hit ? 1.1 : 1, sy: hit ? 0.86 : 1, alpha, rot: tilt });
    // 발차기 자국: 차는 순간 발끝 앞에 초승달 모양으로 번쩍였다가 퍼지며 사라진다. 먹빛 테를 둘러 어느 배경에서도 보인다
    if (kickP >= 0) {
      const R = (0.7 + 0.45 * kickP) * s, cx = X + 0.2 * s, cy = Y - 0.25 * s;
      ctx.lineCap = 'round'; ctx.globalAlpha = alpha * (1 - kickP * kickP);
      for (const [w, c] of /** @type {[number, string][]} */ ([[0.3, '#2c1a10'], [0.18, '#fff6c9']])) { ctx.strokeStyle = c; ctx.lineWidth = w * s * (1 - 0.4 * kickP); ctx.beginPath(); ctx.arc(cx, cy, R, -0.42 * Math.PI, 0.22 * Math.PI); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.lineCap = 'butt';
    }
    const fr = frame(name, i), top = Y - (fr ? fr[6] * k : 2 * s);
    // 어지러운 폴리시의 머리 위로 별이 돈다
    if (u.state === 'dizzy') for (let n = 0; n < 3; n++) {
      const an = clock * 6 + n * 2.1, cx = X + Math.cos(an) * 0.5 * s, cy = top + 0.1 * s + Math.sin(an) * 0.12 * s, r = 0.15 * s;
      ctx.fillStyle = GOLD; ctx.beginPath(); for (let m = 0; m < 8; m++) { const q = (m * Math.PI) / 4, rr = m % 2 ? r * 0.42 : r; ctx.lineTo(cx + Math.cos(q) * rr, cy + Math.sin(q) * rr); } ctx.closePath(); ctx.fill();
    }
    // 오래 버티는 천적은 얼마나 남았는지 보여 준다
    if (foe && FOES[foe].hp >= 90 && u.hp < u.max - 0.5 && !b.over) bar(X - (foe === 'boss' ? 0.6 : 0) * s, top - 12, (foe === 'boss' ? 3 : 1.4) * s, u.hp / u.max);
  }

  /** @param {Battle} b @param {number} x */
  function drawRooster(b, x) {
    const r = b.rooster, base = `rooster.${mask}.`, X = sx(x), Y = gy + rowY(ROOSTER_ROW);
    const stride = mask & 1 ? 3.4 : 2.6, hit = clock - roosterHit < 0.12;
    let name = base + 'idle', i = clock * 2, flip = r.face < 0;
    if (b.over === 'win') { name = base + 'crow'; i = 1 + (Math.floor(clock * 3) % 2); flip = false; }
    else if (b.over === 'lose') { name = base + 'hurt'; i = 0; }
    else switch (r.state) {
      case 'run': name = base + 'walk'; i = ((r.face > 0 ? x : -x) / stride) * 8; break;
      case 'dig': name = base + 'dig'; i = clock * 8; break;
      case 'crow': name = base + 'crow'; i = r.st < ROOSTER.crowWind ? 0 : r.st < ROOSTER.crowWind + 0.12 ? 1 : 2; break;
      case 'flee': name = base + 'walk'; i = (-x / stride) * 8; flip = true; break;
      case 'held': name = base + 'hurt'; i = 0; break;
      case 'down':
        if (b.stage.eggs) draw(ctx, 'egg.rooster.whole', 0, X, Y, k * 1.4, { rot: x * 2.2 + 0.0001, lift: 17 });
        return;
    }
    // 발밑의 둥근 띠로 수탉이 어디 있는지 알린다
    // 발밑의 고리와 머리 위의 세모는 싸우는 동안에만 그린다. 싸움이 끝나면 움직일 수탉이 없으니 찾을 일도 없다
    if (!b.over) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.globalAlpha = 0.7; oval(X, Y, 0.95 * s, 0.24 * s); ctx.stroke(); ctx.globalAlpha = 1; }
    draw(ctx, name, i, X, Y, k, { flip, sx: hit ? 1.08 : 1, sy: hit ? 0.9 : 1 });
    // 머리 위의 세모로 닭들 사이에서 수탉을 찾게 한다
    if (!b.over) { const f = frame(name, i), top = Y - (f ? f[6] * k : 4 * s) - 16 - Math.abs(Math.sin(clock * 3.2)) * 5, w = Math.max(9, s * 0.24);
      ctx.beginPath(); ctx.moveTo(X, top + w * 0.9); ctx.lineTo(X - w, top - w * 0.5); ctx.lineTo(X + w, top - w * 0.5); ctx.closePath();
      ctx.fillStyle = GOLD; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke(); }
    if (r.hp < r.max - 0.5 && !b.over) {
      const f = frame(name, i), top = Y - (f ? f[6] * k : 4 * s) - 44, w = 1.6 * s;
      ctx.fillStyle = INK; ctx.globalAlpha = 0.75; ctx.fillRect(X - w / 2 - 2, top - 2, w + 4, 10); ctx.globalAlpha = 1;
      ctx.fillStyle = r.hp < r.max * 0.4 ? RED : '#9cc46a'; ctx.fillRect(X - w / 2, top, w * Math.max(0, r.hp / r.max), 6);
    }
  }

  /** @param {Fx} f @param {number} dt */
  function drawFx(f, dt) {
    f.t += dt; if (f.t < 0) return;
    const p = Math.min(1, f.t / f.life), X = sx(f.x), Y = gy - f.y * s;
    switch (f.type) {
      case 'blob':
        f.x += (f.vx ?? 0) * dt; f.vy = (f.vy ?? 0) - 7 * dt; f.y = Math.max(0, f.y + f.vy * dt);
        ctx.fillStyle = f.color ?? CREAM; ctx.globalAlpha = 1 - p; oval(X, Y, (f.size ?? 0.2) * (1 - p * 0.5) * s, (f.size ?? 0.2) * (1 - p * 0.5) * s); ctx.fill(); ctx.globalAlpha = 1; break;
      case 'cloud': {
        // 밀려 나가다 느려지고, 부풀었다가 작아지며 사라진다. 모양은 스톱모션처럼 띄엄띄엄 바뀐다.
        // 점토 솜뭉치라서 비쳐 보이게 하지 않고 줄어들게 한다. 아주 작아진 끝에만 옅어진다
        const drag = Math.exp(-dt * 2.6);
        f.x += (f.vx ?? 0) * dt; f.y = Math.max(0.1, f.y + (f.vy ?? 0) * dt); f.vx = (f.vx ?? 0) * drag; f.vy = (f.vy ?? 0) * drag + 0.5 * dt;
        const grow = 1 - Math.pow(1 - Math.min(1, p / 0.18), 3), fade = p > 0.55 ? 1 - (p - 0.55) / 0.45 : 1, sc = (f.size ?? 1) * (0.3 + 0.7 * grow) * (0.3 + 0.7 * fade);
        // 그림의 발 디딘 자리에서 뭉치의 한가운데까지가 1단위다
        draw(ctx, 'fx.puff.it', Math.floor(clock * 7) + (f.shape ?? 0), X, Y + s * sc, k * sc, { alpha: Math.min(1, fade * 3.5) });
        break;
      }
      case 'star': {
        const r = (0.18 + 0.42 * p) * s * (f.size ?? 1);
        ctx.fillStyle = '#fff6c9'; ctx.globalAlpha = 1 - p * p; ctx.beginPath();
        for (let n = 0; n < 8; n++) { const a = (n * Math.PI) / 4 + f.x, rr = n % 2 ? r * 0.38 : r; ctx.lineTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr); }
        ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; break;
      }
      case 'tink': {
        const r = (0.14 + 0.3 * p) * s;
        ctx.strokeStyle = '#e8e4da'; ctx.globalAlpha = 1 - p; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(X, Y, r, -0.9, 0.9); ctx.stroke(); ctx.beginPath(); ctx.arc(X, Y, r, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke(); ctx.globalAlpha = 1; break;
      }
      case 'num': {
        const size = Math.round(Math.max(15, s * 0.62)), y = Y - p * 0.9 * s;
        ctx.font = `${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = p > 0.7 ? (1 - p) / 0.3 : 1;
        ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeText(f.text ?? '', X + size * 0.4, y); ctx.fillStyle = CREAM; ctx.fillText(f.text ?? '', X + size * 0.4, y);
        if (f.kind) draw(ctx, f.kind + '.it', 0, X - size * 0.75, y + size * 0.45, (size / px()) * 0.55);
        ctx.globalAlpha = 1; break;
      }
      case 'ring': {
        // 울음이 땅을 따라 퍼져 나간다
        const e = 1 - (1 - p) * (1 - p), rx = (f.r ?? 6) * s * e;
        ctx.strokeStyle = GOLD; ctx.globalAlpha = (1 - p) * 0.9; ctx.lineWidth = 5; oval(X, gy + rowY(ROOSTER_ROW), rx, rx * 0.14); ctx.stroke();
        ctx.lineWidth = 3; oval(X, gy + rowY(ROOSTER_ROW), rx * 0.66, rx * 0.66 * 0.14); ctx.stroke(); ctx.globalAlpha = 1; break;
      }
      case 'wave': {
        const rx = (f.r ?? 2) * s * (0.3 + 0.7 * p);
        ctx.strokeStyle = f.soft ? CREAM : '#fff6c9'; ctx.globalAlpha = (1 - p) * (f.soft ? 0.6 : 0.95); ctx.lineWidth = f.soft ? 3 : 6; oval(X, gy + 0.2 * s, rx, rx * 0.16); ctx.stroke(); ctx.globalAlpha = 1; break;
      }
      case 'swoosh': {
        const rx = (f.r ?? 2) * s, a0 = -Math.PI * 0.1 + p * Math.PI * 1.2;
        ctx.strokeStyle = '#fff6c9'; ctx.globalAlpha = (1 - p) * 0.9; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.ellipse(X, gy - 0.9 * s, rx, rx * 0.3, 0, a0, a0 + Math.PI * 0.8); ctx.stroke(); ctx.globalAlpha = 1; ctx.lineCap = 'butt'; break;
      }
      case 'shell': draw(ctx, `egg.${f.kind}.shell`, 0, X, gy + 0.15 * s, k * 1.3, { alpha: p > 0.6 ? (1 - p) / 0.4 : 1 }); break;
      case 'flung':
        f.x += (f.vx ?? 0) * dt; f.vy = (f.vy ?? 0) - 17 * dt; f.y = Math.max(0.1, f.y + f.vy * dt);
        draw(ctx, `${f.kind}.0.hurt`, 0, sx(f.x), gy - f.y * s + 0.5 * s, k, { rot: f.t * 11 + 0.0001, lift: 0.5 * px(), alpha: p > 0.7 ? (1 - p) / 0.3 : 1 }); break;
      case 'bone':
        f.x += (f.vx ?? 0) * dt; f.vy = (f.vy ?? 0) - 16 * dt; f.y = Math.max(0.2, f.y + f.vy * dt);
        draw(ctx, 'bone.it', 0, sx(f.x), gy - f.y * s, k * 0.8, { rot: f.t * 9 + 0.0001, lift: 30, alpha: p > 0.8 ? (1 - p) / 0.2 : 1 }); break;
    }
  }

  /** 화면 밖에 있는 알을 가장자리에 알린다. 테이프 쪽지처럼 그린다 @param {Battle} b */
  function edges(b) {
    let l = 0, r = 0, hotL = false, hotR = false;
    for (const e of b.eggs) { const X = sx(e.x); if (X < -10) { l++; hotL ||= !!e.by; } else if (X > W + 10) { r++; hotR ||= !!e.by; } }
    const y = gy - 1.3 * s, u = ui;
    /** @param {number} x @param {number} n @param {boolean} hot @param {number} dir */
    const note = (x, n, hot, dir) => {
      const blink = hot && Math.sin(clock * 10) > 0;
      ctx.lineJoin = 'round'; ctx.lineWidth = 2.6 * u; ctx.strokeStyle = INK; ctx.fillStyle = blink ? RED : CREAM;
      ctx.beginPath(); ctx.moveTo(x - dir * 30 * u, y - 17 * u); ctx.lineTo(x + dir * 28 * u, y - 17 * u); ctx.lineTo(x + dir * 42 * u, y); ctx.lineTo(x + dir * 28 * u, y + 17 * u); ctx.lineTo(x - dir * 30 * u, y + 17 * u); ctx.closePath(); ctx.fill(); ctx.stroke();
      draw(ctx, 'egg.chick.whole', 0, x - dir * 12 * u, y + 11 * u, (22 / 34) * u);
      ctx.font = `${Math.round(18 * u)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = blink ? CREAM : INK; ctx.fillText(String(n), x + dir * 12 * u, y + 1);
    };
    if (l) note(48 * u, l, hotL, -1);
    if (r) note(W - 48 * u, r, hotR, 1);
  }

  /** 판 전체를 끈 한 가닥에 꿴 구슬처럼 줄여 보인다 @param {Battle} b @param {number} rx */
  function drawMini(b, rx) {
    const w = mini.width, h = mini.height; if (w < 8) return;
    const q = dpr * ui, pad = 12 * q, sc = (w - pad * 2) / b.stage.length, mx = (/** @type {number} */ x) => pad + x * sc, base = h - 7 * q;
    mctx.clearRect(0, 0, w, h); mctx.lineJoin = 'round'; mctx.lineCap = 'round';
    /** @param {string} fill @param {number} [line] */
    const inked = (fill, line = 1.5) => { mctx.fillStyle = fill; mctx.fill(); mctx.strokeStyle = INK; mctx.lineWidth = line * q; mctx.stroke(); };
    mctx.strokeStyle = INK; mctx.lineWidth = 5 * q; mctx.beginPath(); mctx.moveTo(pad, base); mctx.lineTo(w - pad, base); mctx.stroke();
    mctx.strokeStyle = '#e6cf9f'; mctx.lineWidth = 2 * q; mctx.beginPath(); mctx.moveTo(pad, base); mctx.lineTo(w - pad, base); mctx.stroke();
    for (const p of b.patches) { const ph = (4 + 5 * (p.left / p.cap)) * q; mctx.beginPath(); mctx.roundRect(mx(p.x - PATCH_R), base - ph, PATCH_R * 2 * sc, ph + 2 * q, 2 * q); inked(p.left > 0 ? '#f0a08f' : '#8b6a55'); }
    // 지금 화면에 보이는 곳
    const half = W / (2 * s), vx = mx(Math.max(0, camX - half)), vw = Math.min(w - pad * 2, half * 2 * sc);
    for (const [col, lw] of /** @type {[string, number][]} */ ([[INK, 4], [CREAM, 1.8]])) { mctx.strokeStyle = col; mctx.lineWidth = lw * q; mctx.beginPath(); mctx.roundRect(vx, 3 * q, vw, h - 6 * q, 4 * q); mctx.stroke(); }
    mctx.beginPath(); mctx.roundRect(mx(b.coop.x) - 5 * q, base - 11 * q, 10 * q, 12 * q, 2 * q); inked('#84b749');
    mctx.beginPath(); mctx.arc(mx(b.den.x), base + q, 7.5 * q, Math.PI, 0); mctx.closePath(); inked('#e06a48');
    for (const u of b.units) { mctx.beginPath(); mctx.arc(mx(u.x), base - (u.side === 'us' ? 3 : 4) * q, (u.kind === 'boss' ? 4.6 : 2.6) * q, 0, 7); inked(u.side === 'us' ? CREAM : '#ff8a66', 1); }
    for (const e of b.eggs) { if (e.by && Math.sin(clock * 12) < 0) continue; mctx.beginPath(); mctx.ellipse(mx(e.x), base - 9 * q, 2.8 * q, 3.6 * q, 0, 0, 7); mctx.fillStyle = '#ffffff'; mctx.fill(); mctx.strokeStyle = e.by ? RED : INK; mctx.lineWidth = 1.3 * q; mctx.stroke(); }
    if (b.rooster.state !== 'down' || b.stage.eggs) { const x = mx(rx), y = base - 13 * q; mctx.beginPath(); mctx.moveTo(x, y + 7 * q); mctx.lineTo(x - 5.5 * q, y - 2.5 * q); mctx.lineTo(x + 5.5 * q, y - 2.5 * q); mctx.closePath(); inked(GOLD); }
  }

  /**
   * 한 장을 그린다.
   * @param {Battle} b @param {number} a 규칙이 마지막으로 돈 뒤 흐른 정도(0에서 1) @param {number} dt 지난 그림 뒤 흐른 시간
   */
  function render(b, a, dt) {
    if (!W || !H) { resize(); if (!W || !H) return; }
    clock += dt; if (endT >= 0) endT += dt;
    const r = b.rooster, rx = roosterX(b, a), half = W / (2 * s);
    const wantLead = r.face * Math.min(2.4, half * 0.2);
    lead += (wantLead - lead) * (1 - Math.exp(-dt * 2.2));
    const goal = focus ?? rx + lead, lo = -4 + half, hi = b.stage.length + 4 - half;
    const clamped = lo < hi ? Math.min(hi, Math.max(lo, goal)) : b.stage.length / 2;
    camX = focus !== null || Math.abs(clamped - camX) > half * 3 ? clamped : camX + (clamped - camX) * (1 - Math.exp(-dt * 6));
    shake = Math.max(0, shake - dt);
    const jolt = shake > 0 ? Math.sin(clock * 90) * shake * 10 : 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, jolt * dpr);
    ctx.imageSmoothingQuality = 'high';
    drawBg(ctx, b.stage.scene, camX, s, gy, W, H);

    // 땅에 놓인 것: 지렁이 밭, 울음이 닿는 테두리, 가라고 누른 자리
    for (const p of b.patches) {
      const X = sx(p.x); if (X < -200 || X > W + 200) continue;
      const part = p.left <= 0 ? 'none' : p.left / p.cap > 0.45 ? 'full' : 'low';
      draw(ctx, `patch.${p.kind}.${part}`, part === 'full' ? clock * 3 : 0, X, gy + 0.05 * s, k);
      const on = r.state === 'dig' && Math.abs(r.x - p.x) <= PATCH_R;
      if (on && clock - lastDirt > 0.14) { lastDirt = clock; puff(r.x + r.face * 0.7, 0.1, 1, '#5d3f2a', 0.14); }
      if (p.left > 0 && !on) draw(ctx, 'worm.it', 0, X, gy - (2.0 + 0.12 * Math.sin(clock * 4 + p.x)) * s, k * 0.62, { alpha: 0.92 });
    }
    const up = r.state !== 'down' && r.state !== 'flee';
    let near = 0; for (const e of b.eggs) if (Math.abs(e.x - r.x) <= b.mods.crowR) near++;
    const ready = b.stage.eggs && up && r.crowCd <= 0 && r.state !== 'crow';
    if (b.stage.eggs && up && !b.over) {
      const R = b.mods.crowR * s, X = sx(rx), Y = gy + rowY(ROOSTER_ROW);
      ctx.setLineDash([10, 9]); ctx.lineDashOffset = -clock * 14; ctx.lineWidth = ready && near ? 3.5 : 2;
      ctx.strokeStyle = ready ? GOLD : CREAM; ctx.globalAlpha = ready ? (near ? 0.6 + 0.3 * Math.sin(clock * 7) : 0.4) : 0.2;
      oval(X, Y, R, R * 0.14); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }

    // 닭장과 굴. 맞으면 흔들리고, 무너지면 땅으로 꺼진다
    const sinkC = b.over === 'lose' ? Math.min(1, endT / 1.2) : 0, sinkD = b.over === 'win' ? Math.min(1, endT / 1.2) : 0;
    if (b.over) {
      // 꺼지는 동안에는 바닥을 따라 먼지가 밀려 나오고, 다 꺼지는 순간 한 번 더 인다. 무너진 닭장에서는 그 뒤로도 가끔 한 뭉치씩 피어오른다
      const cx = b.over === 'lose' ? b.coop.x + 0.5 : b.den.x + 0.3, sink = Math.max(sinkC, sinkD);
      if (sink < 1 && clock - lastDust > 0.08) { lastDust = clock; cloud(cx + (rnd() < 0.5 ? -1 : 1) * (1.2 + rnd() * 1.8), 0.2, 1, 0.85, 2.6); }
      if (sink >= 1 && !thump) { thump = true; shake = Math.max(shake, 0.22); cloud(cx, 0.3, 7, 1.15, 4.6); fling(cx, 5, false); }
      if (sink >= 1 && b.over === 'lose' && clock - lastDust > 0.85) { lastDust = clock; fx.push({ type: 'cloud', x: cx + (rnd() - 0.5) * 3.4, y: 0.7 + rnd() * 0.9, vx: (rnd() - 0.5) * 0.6, vy: 1.1, size: 0.5 + rnd() * 0.3, shape: Math.floor(rnd() * 3), t: 0, life: 1.7 }); }
    }
    for (const f of fx) if (f.back) drawFx(f, dt);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, gy + 0.55 * s); ctx.clip();
    const cs = clock - coopHit < 0.2 ? Math.sin(clock * 70) * 3 * (1 - (clock - coopHit) / 0.2) : 0;
    // 닭장은 다 꺼지지 않고 반쯤 묻힌 채 기울어 남는다. 무엇이 무너졌는지 보여야 한다
    // 병아리들이 쏟아져 나올 때는 닭장이 통째로 들썩인다
    const rs = clock - rushAt, burst = rs < 0.7 ? 1 - rs / 0.7 : 0;
    draw(ctx, 'coop.it', coop, sx(b.coop.x) + cs + Math.sin(clock * 52) * burst * 6 + Math.sin(clock * 60) * sinkC * (1 - sinkC) * 9, gy + 0.1 * s - Math.abs(Math.sin(rs * 15)) * burst * 0.22 * s + sinkC * 0.9 * s, k, { rot: Math.sin(clock * 38) * burst * 0.045 - sinkC * 0.24 - 0.0001, lift: 0 });
    const ds = clock - denHit < 0.2 ? Math.sin(clock * 70) * 3 * (1 - (clock - denHit) / 0.2) : 0;
    draw(ctx, b.stage.scene === 'yard' ? 'den.it' : 'denIn.it', 0, sx(b.den.x) + ds + Math.sin(clock * 60) * sinkD * 4, gy + 0.1 * s + sinkD * 5 * s, k);
    ctx.restore();
    // 꺼진 자리에는 젖은 흙이 밀려 올라와 남는다. 닭장의 잘린 밑동을 가리고, 무엇이 땅을 뒤집어 놓았는지 보여 준다
    if (b.over) {
      const e = 1 - (1 - Math.max(sinkC, sinkD)) ** 2;
      draw(ctx, 'fx.mud.it', 0, sx(b.over === 'lose' ? b.coop.x + 0.5 : b.den.x + 0.3), gy + 0.5 * s, k, { sx: 0.5 + 0.5 * e, sy: 1.5 * e });
    }
    for (const q of rubble) {
      q.t += dt; if (q.t < 0) continue;
      if (q.y > 0 || q.vy > 0) {
        q.x += q.vx * dt; q.vy -= 22 * dt; q.y += q.vy * dt; q.rot += q.spin * dt;
        // 땅에 닿으면 그 자리에 박힌다. 널 조각은 눕는다
        if (q.y <= 0) { q.y = 0; q.vy = 0; q.vx = 0; if (q.kind === 'shard') q.rot = Math.round(q.rot / Math.PI) * Math.PI + (rnd() - 0.5) * 0.5; }
      }
      // mid 는 그림의 발 디딘 자리에서 조각의 한가운데까지, half 는 조각 두께의 반(단위)
      const mid = q.kind === 'clod' ? 0.34 : 0.55, half = q.kind === 'clod' ? 0.14 : 0.09;
      draw(ctx, `fx.${q.kind}.it`, q.i, sx(q.x), gy + (0.16 + q.z * 0.42) * s - (q.y + half * q.size) * s + mid * s * q.size, k * q.size, { rot: q.rot + 0.0001, lift: mid * px() });
    }

    // 알과 닭과 천적. 뒤쪽 줄부터 그린다
    /** @type {{ y: number, fn: () => void }[]} */
    const order = [];
    for (const e of b.eggs) order.push({ y: e.by ? 9 : -9, fn: () => drawEgg(b, e, a, rx, ready) });
    /** @type {Map<number, number>} */ const rows = new Map();
    for (const u of b.units) rows.set(u.id, u.row);
    for (const u of b.units) {
      // 닭을 감은 구렁이는 그 닭이 선 줄에, 닭 바로 다음에 그린다
      const coil = u.state === 'coil', row = coil ? (u.hold === -1 ? ROOSTER_ROW : rows.get(u.hold) ?? u.row) : u.row;
      order.push({ y: row + (coil ? 0.001 : 0), fn: () => drawUnit(b, u, a, row) });
    }
    order.push({ y: ROOSTER_ROW, fn: () => drawRooster(b, rx) });
    order.sort((p, q) => p.y - q.y);
    for (const o of order) o.fn();

    // 졌을 때: 꺼진 닭장에서 족제비들이 알을 한 줄로 굴려 굴 쪽으로 달아난다. 왜 졌는지가 아니라 무엇을 잃었는지를 보여 준다
    if (b.over === 'lose' && endT > 1) {
      const from = b.coop.x + 1.5, go = (endT - 1) * 3.2, gap = 4.2, Y = gy + rowY(ROOSTER_ROW), kinds = b.mods.breeds;
      for (let n = 0; n < 80; n++) {
        const x = from + go - n * gap; if (x < from) break;
        const X = sx(x); if (X < -260 || X > W + 260) continue;
        const alpha = Math.min(1, (x - from) / 1.2);
        // 싸울 때와 같이 알을 족제비 앞에 그린다
        draw(ctx, 'weasel.0.carry', (x / STRIDE.weasel) * 8, X - 0.9 * s, Y, k, { alpha });
        draw(ctx, `egg.${kinds[n % kinds.length]}.whole`, 0, X, Y, k * 1.3, { rot: x * 2.4 + 0.0001, lift: 15, alpha });
      }
    }

    for (const f of fx) if (!f.back) drawFx(f, dt);
    fx = fx.filter((f) => f.t < f.life);
    if (!b.over) edges(b);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMini(b, rx);
  }

  return {
    resize, render, onEvent, snap,
    /** 수탉이 산 것에 따라 몸이 달라진다 @param {number} m */
    setMask(m) { mask = m; },
    /** 닭장의 생김새를 정한다 @param {number} n */
    setCoop(n) { coop = n; },
    /** @param {number|null} x */
    setFocus(x) { focus = x; },
    /** 지금 화면 한가운데에 놓인 자리 */
    cam() { return camX; },
    /** @param {number|null} x */
    /** 그림의 왼쪽 끝에서 잰 가로 자리를 세상의 자리로 바꾼다 @param {number} localX */
    worldX(localX) { return camX + (localX - W / 2) / s; },
    /** 처음 그릴 때 화면을 수탉이 있는 곳에 바로 둔다 @param {Battle} b */
    jump(b) { prevRooster = b.rooster.x; camX = b.rooster.x; },
  };
}
