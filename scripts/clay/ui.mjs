// 화면에 놓는 부품(단추, 팻말, 막대, 횃대, 모이통)을 굽는다.    node scripts/clay/ui.mjs [이름 머리…]
// 결과는 out/ui/ 에 쌓이고, python scripts/clay/uipack.py 가 game/assets/ui/ 로 옮긴다.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { open, OUT } from './bake.mjs';
import { ui } from './rig.mjs';
const D = OUT + 'ui/'; mkdirSync(D, { recursive: true });
const U = 1 / 72, M = 0.34, want = process.argv.slice(2);
const WOOD = ['b9834f', '4a3424', 'd8c9a0'], PINE = ['dcae6e', '5a3d25', 'cdbb8e'], YOLK = ['f6c634', 'd98f1e'], COMB = ['dc4a32', '9a2414'], MILK = ['f4ead0', 'c9b68a'], LEAF = ['8dbb4c', '4f7f2a'], FOE = ['e2603f', '8f2a14'];
const two = (v, o) => [0, 1].map((press) => ui(v, { ...o, press }));
/** 세워 놓고 올려다보며 굽는 부품. sheet 는 여러 장을 한 그림에 나란히 두고, split 은 장마다 따로 둔다(가장자리를 남기고 가운데만 늘여 쓰는 것들) */
const parts = {
  'btn-comb': { mode: 'sheet', w: 1.5, h: 1.5, cells: two(0, { w: 1.5, colors: COMB }) },
  'btn-yolk': { mode: 'sheet', w: 1.5, h: 1.5, cells: two(0, { w: 1.5, colors: YOLK }) },
  'btn-milk': { mode: 'sheet', w: 1.5, h: 1.5, cells: two(0, { w: 1.5, colors: MILK }) },
  'arrow': { mode: 'sheet', w: 1.75, h: 1.6, cells: [...two(2, { w: 1.7, colors: MILK }), ...two(2, { w: 1.7, opt: 1, colors: MILK })] },
  'go-yolk': { mode: 'split', w: 3.3, h: 1.0, cells: two(1, { w: 3.3, h: 1.0, colors: YOLK }) },
  'go-comb': { mode: 'split', w: 3.3, h: 1.0, cells: two(1, { w: 3.3, h: 1.0, colors: COMB }) },
  'go-milk': { mode: 'split', w: 3.3, h: 1.0, cells: two(1, { w: 3.3, h: 1.0, colors: MILK }) },
  'go-leaf': { mode: 'split', w: 3.3, h: 1.0, cells: two(1, { w: 3.3, h: 1.0, colors: LEAF }) },
  'sign': { mode: 'split', w: 7.4, h: 1.35, up: 3.8, cells: [ui(3, { w: 7.4, h: 1.35, opt: 1, colors: PINE })] },
  'board': { mode: 'split', w: 5.6, h: 1.35, cells: [ui(3, { w: 5.6, h: 1.35, colors: PINE })] },
  'plank': { mode: 'split', w: 4.2, h: 0.8, cells: [ui(3, { w: 4.2, h: 0.8, colors: PINE })] },
  'bar': { mode: 'split', w: 4.4, h: 0.62, cells: [ui(4, { w: 4.4, h: 0.62, colors: WOOD }), ui(5, { w: 4.4, h: 0.62, colors: LEAF }), ui(5, { w: 4.4, h: 0.62, colors: FOE })] },
  'tag': { mode: 'split', w: 0.86, h: 0.6, up: 0.2, cells: [ui(8, { w: 0.86, h: 0.6, colors: ['ecd29c', 'ecd29c', 'cdbb8e'] })] },
};
/** 바닥에 놓고 닭처럼 굽는 것 */
const props = {
  'perch': { mode: 'sheet', w: 5.6, top: 1.5, cells: [ui(6, { w: 5.6, h: 1.5, colors: WOOD })] },
  'trough': { mode: 'sheet', w: 3.0, top: 1.3, cells: [0, 1, 2, 3, 4, 5, 6, 7].map((n) => ui(7, { w: 3.0, h: 1.3, opt: n / 7, colors: ['a8713f', '5b3b26'] })) },
};
const metaFile = D + 'meta.json', meta = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf8')) : {};
const k = await open(); const hit = (n) => !want.length || want.some((x) => n.startsWith(x));
for (const [name, o] of Object.entries(parts)) {
  if (!hit(name)) continue;
  const up = o.up ?? 0, wpx = Math.round((2 * o.w + 2 * M) / U), hpx = Math.round((2 * o.h + 2 * M + 0.42 + up) / U);
  // 가운데(높이 6)가 칸의 가운데보다 조금 위에 오게 해서 아래로 두께가 보일 자리를 남긴다
  const r = await k.bake({ out: D + name + '.png', height: hpx, spp: 96, unit: U, tilt: -0.42, sprite: true, shadow: 0, ground: '7a5a3c', floor: hpx * U / 2 - 6 - (up - 0.3) / 2, cells: o.cells.map((it) => ({ it, yaw: 0, w: wpx, lookX: 0 })) });
  meta[name] = { mode: o.mode, cells: o.cells.length, w: wpx, h: hpx }; console.log(name, r.width, hpx, r.ms);
}
for (const [name, o] of Object.entries(props)) {
  if (!hit(name)) continue;
  const wpx = Math.round((2 * o.w + 0.7) / U), hpx = Math.round((o.top + 0.75) / U);
  const r = await k.bake({ out: D + name + '.png', height: hpx, spp: 96, unit: U, sprite: true, shadow: 1, floor: 0.45, cells: o.cells.map((it) => ({ it, yaw: 0, w: wpx, lookX: 0 })) });
  meta[name] = { mode: o.mode, cells: o.cells.length, w: wpx, h: hpx }; console.log(name, r.width, hpx, r.ms);
}
writeFileSync(metaFile, JSON.stringify(meta, null, 1));
await k.close();
