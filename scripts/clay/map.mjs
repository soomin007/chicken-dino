// 레벨 선택 화면의 땅을 굽는다.   node scripts/clay/map.mjs [이름…] [--rough]   python scripts/clay/mappack.py
// 그림 하나는 왼쪽 굴의 가운데(x=0)에서 오른쪽 굴의 가운데(x=31)까지다. 앞 그림과 이을 때 섞을 몫으로 왼쪽에 2를 더 굽는다.
// 치수(굴의 너비, 통로의 길이, 내려가는 깊이)는 clay.glsl 의 KIND 12 와 game/src/mapscreen.js 에 같은 값으로 적혀 있다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, ground, OUT } from './bake.mjs';
const args = process.argv.slice(2), rough = args.includes('--rough'), names = args.filter((a) => !a.startsWith('--'));
const PX = rough ? 24 : 64, D = OUT + 'map/'; mkdirSync(D, { recursive: true });
/** 이름: [무엇, 왼쪽 끝, 오른쪽 끝, 아래 끝, 위 끝] */
const ALL = {
  hill: [ground(0, 3), -24, 31, -9.75, 18], tunA: [ground(1, 1), -2, 31, -9.75, 11.25], tunB: [ground(1, 2), -2, 31, -9.75, 11.25],
  soil: [ground(2, 5), 0, 18, 0, 18], plug: [ground(3), -5, 5, -1, 8.5], post: [ground(4), -1, 1, -0.05, 6],
};
const k = await open();
for (const [name, [it, x0, x1, y0, y1]] of Object.entries(ALL)) {
  if (names.length && !names.includes(name)) continue;
  const w = Math.round((x1 - x0) * PX), h = Math.round((y1 - y0) * PX);
  const r = await k.bake({ out: D + name + '.png', height: h, spp: rough ? 20 : 64, unit: 1 / PX, floor: -y0, sprite: true, shadow: 0, exposure: 1.4, cells: [{ it, yaw: 0, w, lookX: (x0 + x1) / 2 }] });
  console.log(name, w, h, r.ms, 'ms');
}
writeFileSync(D + 'meta.json', JSON.stringify({ px: PX, all: Object.fromEntries(Object.entries(ALL).map(([n, a]) => [n, a.slice(1)])) }));
await k.close();
