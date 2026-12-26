// 장면에 놓을 조각들을 투명 배경으로 굽고, 바닥에 닿는 자리를 함께 적어 둔다
import { open, weasel, egg, coop, den, field, OUT as D } from './bake.mjs';
import { writeFileSync, readFileSync } from 'node:fs';
const U = 0.0082;
const full = { tail: 1, legs: 1, arms: 1, jaw: 1 }; const A = { tail: 'a', legs: 'a', arms: 'b', jaw: 'b' }, B = { tail: 'b', legs: 'b', arms: 'a', jaw: 'a' };
const T = { tail: 1, pick: { tail: 'a' } }, TB = { tail: 1, pick: { tail: 'b' } };
const list = {
  rooster: { breed: 'rooster', back: {}, pose: { up: 1, open: 0.9 } }, roosterStand: { breed: 'rooster', back: {} }, roosterFull: { breed: 'rooster', back: { ...full, pick: A }, pose: { open: 0.8 } },
  chick: { breed: 'chick', back: {}, pose: { step: 0.1 } }, chick2: { breed: 'chick', back: {}, pose: { step: 0.6 }, boil: 0.3 }, chickT: { breed: 'chick', back: T, pose: { step: 0.2, open: 0.7 } }, chickT2: { breed: 'chick', back: T, pose: { step: 0.7 }, boil: 0.2 },
  fighter: { breed: 'fighter', back: {}, pose: { step: 0.12 } }, fighterT: { breed: 'fighter', back: T, pose: { step: 0.62, open: 0.6, lean: -0.1 } },
  hen: { breed: 'hen', back: {}, pose: { step: 0.1 } }, henOh: { breed: 'hen', back: {}, pose: { open: 1 } }, henT: { breed: 'hen', back: T, pose: { step: 0.15, open: 0.8 } }, giant: { breed: 'giant', back: {}, pose: { step: 0.12 } }, giantT: { breed: 'giant', back: T, pose: { step: 0.14 } },
  weasel: { it: weasel({ step: 0.05 }), yaw: Math.PI - 0.36 }, weaselRun: { it: weasel({ step: 0.30, gape: 0.4 }), yaw: Math.PI - 0.36 }, weaselEat: { it: weasel({ nod: 0.72, gape: 0.55 }), yaw: Math.PI - 0.36 }, weaselOh: { it: weasel({ arch: 0.35, gape: 0.8 }), yaw: Math.PI - 0.36 },
  egg: { it: egg({ color: 'efe2c8' }) }, eggBrown: { it: egg({ color: 'cf9a6e', tilt: 0.25 }) }, eggSide: { it: egg({ color: 'efe2c8', tilt: 1.15, h: 0.39 }) }, eggCrack: { it: egg({ color: 'efe2c8', crack: 1 }) }, eggCrackB: { it: egg({ color: 'cf9a6e', crack: 1, tilt: 0.12 }) }, eggShell: { it: egg({ color: 'efe2c8', broken: true }) }, eggShellB: { it: egg({ color: 'cf9a6e', broken: true }) },
  coop: { it: coop(), yaw: 0.42 }, den: { it: den(), yaw: 0 },
};
const k = await open(); const atlas = {}; let ms = 0;
const only = process.argv.slice(2).filter((v) => v !== 'nofield'); if (only.length) Object.assign(atlas, JSON.parse(readFileSync(D + 'atlas.json', 'utf8')));
for (const [name, c] of Object.entries(list).filter(([n]) => !only.length || only.some((o) => n.startsWith(o)))) for (const shadow of name.startsWith('weaselOh') || name.startsWith('rooster') || name === 'henOh' || /T2?$/.test(name) ? [1, 0] : [1]) {
  const floor = 0.62; const tall = { coop: 4.9, den: 4.0, roosterFull: 5.2, rooster: 3.7, roosterStand: 3.7, giant: 3.9, giantT: 3.9, fighter: 3.8, fighterT: 3.8 }[name] ?? 3.1;
  const r = await k.bake({ out: D + name + (shadow ? '' : '_n') + '.png', cells: [{ ...c, pad: { coop: 5.0, den: 3.4 }[name] ?? 2.6 }], height: Math.round((tall + floor) / U), spp: 144, unit: U, sprite: true, shadow, floor }); ms += r.ms;
  const q = r.cells[0]; atlas[name + (shadow ? '' : '_n')] = { w: q.w, h: r.height, ax: Math.round(q.w / 2 - q.look[0] / q.unit), ay: Math.round(floor / U) };
}
console.log('조각', Object.keys(atlas).length, '장', ms, 'ms');
for (const [n, h, w, f, x] of [['field', 1800, 3200, 3.25, 0]].filter(() => !process.argv.includes('nofield'))) console.log(n, (await k.bake({ out: D + n + '.png', height: h, spp: 64, unit: 26 / w, floor: f, cells: [{ it: field(), yaw: 0, w, lookX: x }], ground: '7c9850', wall: 'd3edf4', exposure: 1.55 })).ms);
if (!process.argv.includes('nofield')) console.log('near', (await k.bake({ out: D + 'near.png', height: 1000, spp: 64, unit: 10.4 / 1600, floor: 1.25, cells: [{ it: field(), yaw: 0, w: 1600, lookX: 1.6 }], ground: '7c9850', wall: 'd3edf4', exposure: 1.55 })).ms);
if (!only.length) console.log('mid', (await k.bake({ out: D + 'mid.png', height: 1000, spp: 64, unit: 14.4 / 1600, floor: 1.5, cells: [{ it: field(), yaw: 0, w: 1600, lookX: 3.2 }], ground: '7c9850', wall: 'd3edf4', exposure: 1.55 })).ms);
writeFileSync(D + 'atlas.json', JSON.stringify(atlas, null, 1)); await k.close();
