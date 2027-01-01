// 게임(game/)에 쓰는 그림을 굽는다. 다 구운 뒤 gamepack.py 가 여백을 잘라 game/assets/ 에 모은다.
//   node scripts/clay/game.mjs            모두
//   node scripts/clay/game.mjs units      닭과 천적만 (props 조각, bg 배경)
//   node scripts/clay/game.mjs rooster    이름이 rooster 로 시작하는 것만
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { open, rig, weasel, beast, snake, egg, coop, den, denIn, field, burrow, patch, icon, debris, OUT } from './bake.mjs';

const D = OUT + 'game/'; mkdirSync(D, { recursive: true });
const PX = 64, U = 1 / PX, FLOOR = 0.5, YAW = 0.42;
const args = process.argv.slice(2);
const want = (group, name) => !args.length || args.includes(group) || args.some((a) => name.startsWith(a));

// 모습: 0 닭, 1 꼬리, 2 꼬리와 긴 다리. 꼬리는 품종마다 갈래가 다르다
const TAIL = { chick: 'b', fighter: 'a', hen: 'b', giant: 'b', polish: 'a' };
const formBack = (breed, form) => (form === 0 ? {} : { tail: 1, ...(form === 2 ? { legs: 1 } : {}), pick: { tail: TAIL[breed], legs: 'a' } });
// 수탉은 산 것에 따라 몸이 바뀐다. 1 긴 다리, 2 울음주머니, 4 땅 파는 발톱, 8 긴 꽁지
const roosterBack = (m) => ({ legs: m & 1 ? 1 : 0, jaw: m & 2 ? 1 : 0, arms: m & 4 ? 1 : 0, tail: m & 8 ? 1 : 0, pick: { legs: 'a', jaw: 'b', arms: 'b', tail: 'a' } });

const walk8 = () => Array.from({ length: 8 }, (_, f) => ({ step: f / 8 }));
const hurt = [{ lean: 0.32, squash: 0.12, open: 1 }];
const idle = [{}, { squash: 0.045 }];
const ANIM = {
  chick: { walk: walk8(), idle, hurt, hit: [{ lean: 0.14, up: 0.5 }, { lean: -0.28, up: -2.6, open: 0.4 }, { lean: -0.50, up: -5.4, open: 0.9 }, { lean: -0.18, up: -1.4 }] },
  fighter: { walk: walk8(), idle, hurt, hit: [{ lean: 0.10, squash: 0.08 }, { lean: 0.30, kick: 0.7 }, { lean: 0.42, kick: 1.35, open: 0.7 }, { lean: 0.16, kick: 0.4 }] },
  hen: { walk: walk8(), idle, hurt, lay: [{ squash: 0.20 }, { squash: 0.32, open: 0.7 }] },
  // 큰 닭은 위에서 내리찍는다
  giant: { walk: walk8(), idle, hurt, hit: [{ lean: 0.12, up: 0.5 }, { lean: -0.20, up: -2.4, open: 0.5 }, { lean: -0.40, up: -4.8, open: 1 }, { lean: -0.14, up: -1.2 }] },
  // 폴리시는 놀라면 고개를 숙이고 내달리고(dash), 달리고 나면 어지러워 비틀거린다(dizzy)
  polish: { walk: walk8(), idle, hurt, hit: [{ lean: 0.14, up: 0.5 }, { lean: -0.26, up: -2.6, open: 0.4 }, { lean: -0.46, up: -5.0, open: 0.9 }, { lean: -0.18, up: -1.4 }],
    dash: Array.from({ length: 6 }, (_, f) => ({ step: f / 6, lean: -0.36, up: -3.6, open: f % 2 ? 0.8 : 0.3 })), dizzy: [{ lean: 0.24, squash: 0.10, up: 0.7 }, { lean: -0.10, squash: 0.05, up: -0.9, open: 0.7 }, { lean: 0.12, squash: 0.13, up: 0.2, open: 0.3 }] },
  rooster: { walk: walk8(), idle, hurt, dig: [0, 0.25, 0.5, 0.75].map((s, i) => ({ step: s, lean: -0.55, up: i % 2 ? -4.4 : -6.2, open: i % 2 ? 0.5 : 0 })), crow: [{ squash: 0.16, lean: -0.10 }, { up: 1, open: 0.9, lean: 0.10 }, { up: 1.15, open: 1, lean: 0.15 }] },
};
// 꼬리가 생긴 싸움닭은 찬 뒤에 몸을 돌려 꼬리로 친다
const spinHit = [...ANIM.fighter.hit.slice(0, 3), { lean: 0.12, yaw: YAW + 2.1 }, { lean: 0.12, yaw: YAW + 4.2 }, { lean: 0.10 }];

// 꼬리가 생긴 큰 닭은 몸을 크게 돌려 꼬리로 앞을 쓸어 낸다
const whipHit = [{ lean: 0.10, squash: 0.08 }, { lean: 0.16, yaw: YAW - 0.9 }, { lean: 0.14, yaw: YAW + 1.6 }, { lean: 0.14, yaw: YAW + 3.6 }, { lean: 0.12, yaw: YAW + 5.2 }, { lean: 0.08 }];

/** 묶음 하나: 같은 몸의 동작들을 같은 크기의 칸으로 굽는다. frames 는 { 동작: 칸[] } */
const groups = [];
for (const breed of ['chick', 'fighter', 'hen', 'giant', 'polish']) for (const form of [0, 1, 2]) {
  const frames = {};
  for (const [anim, poses] of Object.entries(ANIM[breed])) frames[anim] = (form >= 1 && anim === 'hit' && breed === 'fighter' ? spinHit : form >= 1 && anim === 'hit' && breed === 'giant' ? whipHit : poses).map(({ yaw, ...pose }) => ({ breed, back: formBack(breed, form), pose, ...(yaw === undefined ? {} : { yaw, spin: true }) }));
  groups.push({ group: 'units', name: `${breed}.${form}`, frames });
}
for (let m = 0; m < 16; m++) {
  const frames = {};
  for (const [anim, poses] of Object.entries(ANIM.rooster)) frames[anim] = poses.map((pose) => ({ breed: 'rooster', back: roosterBack(m), pose }));
  groups.push({ group: 'units', name: `rooster.${m}`, frames });
}
{
  const L = Math.PI - 0.36, R = 0.36; const w = (o, yaw) => ({ it: weasel(o), yaw });
  groups.push({ group: 'units', name: 'weasel.0', frames: {
    walk: Array.from({ length: 8 }, (_, f) => w({ step: f / 8, gape: 0.25 }, L)),
    carry: Array.from({ length: 8 }, (_, f) => w({ step: f / 8, nod: 0.42, gape: 0.3 }, R)),
    hit: [w({ arch: 0.22, gape: 0.3 }, L), w({ nod: 0.18, gape: 0.95 }, L), w({ nod: 0.05, gape: 0.5 }, L)],
    grab: [w({ nod: 0.45, gape: 0.4 }, L), w({ nod: 0.72, gape: 0.55 }, L)],
    hurt: [w({ arch: 0.35, gape: 0.8 }, L)], idle: [w({}, L)],
  } });
}
{
  // 천적은 왼쪽으로 온다. 제 굴로 돌아가는 구렁이만 오른쪽을 본다
  const L = Math.PI - 0.36, R = 0.36; const walk = (make) => Array.from({ length: 8 }, (_, f) => make(f / 8));
  const b = (kind) => (o) => ({ it: beast(kind, o), yaw: L });
  const bd = b('badger'), fx = b('fox'), bs = b('boss');
  groups.push({ group: 'units', name: 'badger.0', frames: {
    walk: walk((s) => bd({ step: s, gape: 0.12 })),
    hit: [bd({ arch: 0.20, nod: -0.10, gape: 0.4, paw: 0.6 }), bd({ nod: 0.10, gape: 1.0, paw: 1.0 }), bd({ nod: 0.26, gape: 0.6, paw: 0.25 })],
    eat: [bd({ nod: 0.46, gape: 0.55 }), bd({ nod: 0.60, gape: 0.12 })],
    hurt: [bd({ arch: 0.30, nod: -0.12, gape: 0.85 })], idle: [bd({})],
  } });
  groups.push({ group: 'units', name: 'fox.0', frames: {
    walk: walk((s) => fx({ step: s, gape: 0.2 })),
    hit: [fx({ arch: 0.16, nod: -0.16, gape: 0.4 }), fx({ nod: 0.40, gape: 1.0 }), fx({ nod: 0.20, gape: 0.35 })],
    eat: [fx({ nod: 1.10, gape: 0.75 }), fx({ nod: 1.22, gape: 0.2 })],
    hurt: [fx({ arch: 0.30, nod: -0.14, gape: 0.85 })], idle: [fx({})],
  } });
  groups.push({ group: 'units', name: 'boss.0', frames: {
    walk: walk((s) => bs({ step: s, gape: 0.3 })),
    hit: [bs({ arch: 0.20, nod: -0.12, gape: 0.45, paw: 0.7 }), bs({ nod: 0.22, gape: 1.0, paw: 1.0 }), bs({ nod: 0.10, gape: 0.5, paw: 0.2 })],
    hurt: [bs({ arch: 0.30, nod: -0.10, gape: 0.9 })], idle: [bs({ gape: 0.15 }), bs({ arch: 0.04, gape: 0.15 })],
  } });
  // 구렁이: 삼킨 알의 수만큼 배가 불룩하다. 0 빈 배, 1 하나, 2 둘(제 굴로 돌아간다)
  const sn = (o, yaw = L) => ({ it: snake(o), yaw });
  for (const lumps of [0, 1, 2]) {
    const frames = { hurt: [sn({ lumps, up: 0.85, reach: -0.35, look: 0.5, gape: 0.9, wild: 0.5 })], idle: [sn({ lumps, tongue: 0.9 })] };
    if (lumps < 2) {
      frames.walk = walk((s) => sn({ lumps, step: s, tongue: s > 0.2 && s < 0.5 ? 0.9 : 0 }));
      frames.hit = [sn({ lumps, up: 1.05, reach: -0.55, look: 0.30, gape: 0.5 }), sn({ lumps, up: 0.50, reach: 0.62, look: -0.18, gape: 1.1 }), sn({ lumps, up: 0.60, reach: 0.20, gape: 0.3 })];
      frames.coil = [sn({ lumps, coil: 1, look: -0.45, gape: 0.35 }), sn({ lumps, coil: 1, squeeze: 1, look: -0.60, gape: 0.6, tongue: 0.6 })];
    }
    if (lumps > 0) frames.gulp = [sn({ lumps: lumps - 1, up: 0.10, reach: 0.25, look: -0.25, gape: 1.15 }), sn({ lumps: lumps - 1, up: 0.36, look: 0.2, gape: 0.1, gulp: 0.86 })];
    if (lumps === 2) frames.home = walk((s) => sn({ lumps, step: s }, R));
    groups.push({ group: 'units', name: `snake.${lumps}`, frames });
  }
}
const one = (name, it, yaw = 0, o = {}) => groups.push({ group: 'props', name, frames: { it: [{ it, yaw, ...o }] }, pad: o.pad });
for (const [k, color, big] of [['chick', 'f3dc9c'], ['fighter', 'cf9a6e'], ['hen', 'efe2c8'], ['giant', 'f4efe6', 1.22], ['polish', 'c3d2d6']]) {
  const o = big ? { color, w: 0.30 * big, h: 0.39 * big } : { color };
  groups.push({ group: 'props', name: `egg.${k}`, frames: { whole: [{ it: egg(o) }], crack: [{ it: egg({ ...o, crack: 1 }) }], shell: [{ it: egg({ ...o, broken: true }) }] } });
}
groups.push({ group: 'props', name: 'egg.rooster', frames: { whole: [{ it: egg({ color: 'e3b98a', w: 0.42, h: 0.54 }) }] } });
// 닭장은 고른 업그레이드대로 생김새가 넷이다. 장 번호의 1은 뼈로 덧댄 것, 2는 문을 넓힌 것
groups.push({ group: 'props', name: 'coop', frames: { it: [0, 1, 2, 3].map((m) => ({ it: coop({ bones: m & 1, wide: m >> 1 }), yaw: 0.42, pad: 1.2 })) }, pad: 1.2 });
one('den', den(), 0, { pad: 1.2 }); one('denIn', denIn(), 0, { pad: 1.2 });
for (const [k, worms, thick] of [['thin', 2, 0.06], ['mid', 3, 0.075], ['fat', 5, 0.105]]) {
  groups.push({ group: 'props', name: `patch.${k}`, frames: { full: [{ it: patch({ worms, thick }) }, { it: patch({ worms, thick, wig: 0.7 }) }], low: [{ it: patch({ worms: Math.ceil(worms / 3), thick }) }], none: [{ it: patch({ worms: 0, thick }) }] } });
}
one('bone', icon(0)); one('worm', icon(1));
// 닭장이나 굴이 무너질 때: 먼지 뭉치 셋, 진흙 자리, 흙덩이 셋, 부서진 널과 지붕 조각. 공중에 뜨는 것은 바닥 그림자 없이 굽는다   node scripts/clay/game.mjs fx
groups.push({ group: 'props', name: 'fx.puff', shadow: 0, frames: { it: [2, 3, 4].map((v) => ({ it: debris(v, 'd6c19c'), yaw: 0 })) } });
groups.push({ group: 'props', name: 'fx.mud', frames: { it: [{ it: debris(5, '4a3323'), yaw: 0 }] } });
groups.push({ group: 'props', name: 'fx.clod', shadow: 0, frames: { it: [6, 7, 8].map((v) => ({ it: debris(v, '503727'), yaw: 0 })) } });
groups.push({ group: 'props', name: 'fx.shard', shadow: 0, frames: { it: [{ it: debris(9, 'a8402c'), yaw: 0 }, { it: debris(10, '8a7f6b'), yaw: 0 }, { it: debris(9, 'efe3c6'), yaw: 0 }] } });

const metaFile = D + 'meta.json';
const meta = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf8')) : { px: PX, strips: {}, bg: {} };
const k = await open(); const t0 = Date.now(); let n = 0;
for (const g of groups) {
  if (!want(g.group, g.name)) continue;
  // 이 몸의 모든 동작이 들어가는 칸 크기
  let L = 0, R = 0, T = 0;
  for (const cells of Object.values(g.frames)) for (const c of cells) {
    const r = c.it ?? rig(c.breed, c.back, c.pose); const cy = Math.cos(c.yaw ?? YAW);
    if (c.spin) { const e = Math.max(Math.abs(r.left), Math.abs(r.right)); L = Math.min(L, -e); R = Math.max(R, e); }
    else { L = Math.min(L, r.left * cy, r.right * cy); R = Math.max(R, r.left * cy, r.right * cy); }
    T = Math.max(T, r.top);
  }
  const w = Math.round((R - L + (g.pad ?? 0.9)) / U), h = Math.round((T * 1.04 + 0.45 + FLOOR) / U), lookX = (L + R) / 2 + 0.12;
  for (const [anim, cells] of Object.entries(g.frames)) {
    const name = `${g.name}.${anim}`;
    await k.bake({ out: D + name + '.png', height: h, spp: 72, unit: U, yaw: YAW, sprite: true, shadow: g.shadow ?? 1, floor: FLOOR, cells: cells.map(({ spin, ...c }, f) => ({ ...c, w, lookX, boil: (f % 4) * 0.11 })) });
    meta.strips[name] = { n: cells.length, w, h, ax: Math.round(w / 2 - lookX / U), ay: Math.round(FLOOR / U) };
    n += cells.length;
  }
  console.log(g.name, w, h, n, '장', ((Date.now() - t0) / 1000).toFixed(0), '초');
}
// 배경: 판의 가운데가 x=0 이고, 판의 양 끝 밖으로 4씩 더 굽는다. 바닥줄은 아래에서 3.2 위에 있다
const BG = { yard: [44, () => field(4), '7c9850', 'd3edf4', 1.55], mouth: [54, () => burrow(1, 54), '6a5545', 'd3edf4', 1.4], burrow: [62, () => burrow(2, 62), '655142', '1c120c', 1.4],
  snake: [62, () => burrow(3, 62, 'moss', 1), '4f5846', '10140d', 1.4], long: [84, () => burrow(2, 84, 'soil', 2), '655142', '1c120c', 1.4], fox: [66, () => burrow(3, 66, 'sand', 3), '80603f', '21140b', 1.4],
  badger: [70, () => burrow(3, 70, 'slate', 4), '5a5857', '121212', 1.4], home: [74, () => burrow(3, 74, 'straw', 5), '6f5a37', '1d150a', 1.4] };
for (const [name, [len, make, ground, wall, exposure]] of Object.entries(BG)) {
  if (!want('bg', 'bg.' + name)) continue;
  const w = (len + 8) * PX, h = 16 * PX, floor = 3.2;
  const r = await k.bake({ out: D + `bg.${name}.png`, height: h, spp: 48, unit: U, floor, cells: [{ it: make(), yaw: 0, w, lookX: 0 }], ground, wall, exposure });
  meta.bg[name] = { w, h, floor: Math.round(floor * PX), x0: -4 };
  console.log('배경', name, w, h, r.ms, 'ms');
}
writeFileSync(metaFile, JSON.stringify(meta)); await k.close();
console.log('모두', n, '장', ((Date.now() - t0) / 1000).toFixed(0), '초');
