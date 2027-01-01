// 화면에 놓는 부품(단추, 팻말, 막대, 횃대, 모이통)을 굽는다.    node scripts/clay/ui.mjs [이름 머리…]
// 결과는 out/ui/ 에 쌓이고, python scripts/clay/uipack.py 가 game/assets/ui/ 로 옮긴다.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { open, OUT } from './bake.mjs';
import { ui, logo } from './rig.mjs';
import { LOGO, logoSdf } from './logo.mjs';
const D = OUT + 'ui/'; mkdirSync(D, { recursive: true });
const U = 1 / 72, M = 0.34, want = process.argv.slice(2);
// 글씨를 적는 판은 울타리처럼 밝게 칠한 나무다(PAINT). 그래야 풀밭에서도 갈색 굴에서도 도드라지고, 먹빛 글씨가 또렷하다
const WOOD = ['b9834f', '4a3424', 'd8c9a0'], PAINT = ['f3e8cb', '6b4a2e', 'd9c79c'], YOLK = ['f6c634', 'd98f1e'], COMB = ['dc4a32', '9a2414'], MILK = ['f4ead0', 'c9b68a'], LEAF = ['8dbb4c', '4f7f2a'], FOE = ['e2603f', '8f2a14'];
const two = (v, o) => [0, 1].map((press) => ui(v, { ...o, press }));
/** 세워 놓고 올려다보며 굽는 부품. sheet 는 여러 장을 한 그림에 나란히 두고, split 은 장마다 따로 둔다(가장자리를 남기고 가운데만 늘여 쓰는 것들).
    ol 은 묶을 때 가장자리에 두르는 먹빛 테의 굵기(구운 그림의 화소)다. 칸마다 다르면 배열로 적는다.
    rings 는 테를 여러 겹으로 두를 때 안쪽부터 [굵기, 색]을 적는다. trim 은 가장자리의 빈 곳을 그만큼만 남기고 잘라 낸다. unit 은 1화소의 크기(작을수록 크게 굽는다) */
const parts = {
  'btn-comb': { mode: 'sheet', ol: 8, w: 1.5, h: 1.5, cells: two(0, { w: 1.5, colors: COMB }) },
  'btn-yolk': { mode: 'sheet', ol: 8, w: 1.5, h: 1.5, cells: two(0, { w: 1.5, colors: YOLK }) },
  'btn-milk': { mode: 'sheet', ol: 8, w: 1.5, h: 1.5, cells: two(0, { w: 1.5, colors: MILK }) },
  'arrow': { mode: 'sheet', ol: 8, w: 1.75, h: 1.6, cells: [...two(2, { w: 1.7, colors: MILK }), ...two(2, { w: 1.7, opt: 1, colors: MILK })] },
  // 긴 단추. 글씨가 놓이는 안쪽 면이 글씨 키의 한 배 반은 되어야 글씨가 테에 붙어 보이지 않는다 [사용자 2027-01-01: 세로 높이가 너무 작아서 글씨가 위에 붙어버린 느낌]
  'go-yolk': { mode: 'split', ol: 8, w: 3.3, h: 1.3, cells: two(1, { w: 3.3, h: 1.3, colors: YOLK }) },
  'go-comb': { mode: 'split', ol: 8, w: 3.3, h: 1.3, cells: two(1, { w: 3.3, h: 1.3, colors: COMB }) },
  'go-milk': { mode: 'split', ol: 8, w: 3.3, h: 1.3, cells: two(1, { w: 3.3, h: 1.3, colors: MILK }) },
  'go-leaf': { mode: 'split', ol: 8, w: 3.3, h: 1.3, cells: two(1, { w: 3.3, h: 1.3, colors: LEAF }) },
  'sign': { mode: 'split', ol: 7, w: 7.4, h: 1.35, up: 3.8, cells: [ui(3, { w: 7.4, h: 1.35, opt: 3, colors: PAINT })] },
  'board': { mode: 'split', ol: 5, w: 5.6, h: 1.35, cells: [ui(3, { w: 5.6, h: 1.35, opt: 2, colors: PAINT })] },
  'plank': { mode: 'split', ol: 7, w: 4.2, h: 0.62, cells: [ui(3, { w: 4.2, h: 0.62, opt: 2, colors: PAINT })] },
  'bar': { mode: 'split', ol: [7, 0, 0], w: 4.4, h: 0.62, cells: [ui(4, { w: 4.4, h: 0.62, colors: WOOD }), ui(5, { w: 4.4, h: 0.62, colors: LEAF }), ui(5, { w: 4.4, h: 0.62, colors: FOE })] },
  // 제목: 노른자 빛 "꼬꼬"와 청록빛 "질라"를 밤색 뒤판에 얹는다. 밝은 테와 먹빛 테를 두 겹으로 둘러 어느 그림 위에서도 도드라지게 한다
  'logo': { mode: 'sheet', rings: [[9, 'fbf2d8'], [4, '2c1a10']], trim: 3, unit: 1 / 100, w: LOGO.w, h: LOGO.h, before: (page) => logoSdf(page, D + 'logo-shape.png'),
    cells: [logo({ w: LOGO.w, h: LOGO.h, colors: ['f8ca36', '4f2d1b', '3fc4ae', 'e5482e'] })] },
  'slot': { mode: 'sheet', ol: 6, w: 1.2, h: 1.42, cells: two(9, { w: 1.2, h: 1.42, colors: [...PAINT, '5f9fc8'] }) },
};
/** 바닥에 놓고 닭처럼 굽는 것 */
const props = {
  'trough': { mode: 'sheet', ol: 7, w: 3.0, top: 1.3, cells: [0, 1, 2, 3, 4, 5, 6, 7].map((n) => ui(7, { w: 3.0, h: 1.3, opt: n / 7, colors: ['a8713f', '5b3b26'] })) },
};
const metaFile = D + 'meta.json', meta = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf8')) : {};
const k = await open(); const hit = (n) => !want.length || want.some((x) => n.startsWith(x));
for (const [name, o] of Object.entries(parts)) {
  if (!hit(name)) continue;
  if (o.before) console.log(name, JSON.stringify(await o.before(k.page)));
  const unit = o.unit ?? U, up = o.up ?? 0, wpx = Math.round((2 * o.w + 2 * M) / unit), hpx = Math.round((2 * o.h + 2 * M + 0.42 + up) / unit);
  // 가운데(높이 6)가 칸의 가운데보다 조금 위에 오게 해서 아래로 두께가 보일 자리를 남긴다
  const r = await k.bake({ out: D + name + '.png', height: hpx, spp: 96, unit, tilt: -0.42, sprite: true, shadow: 0, ground: '7a5a3c', floor: hpx * unit / 2 - 6 - (up - 0.3) / 2, cells: o.cells.map((it) => ({ it, yaw: 0, w: wpx, lookX: 0 })) });
  meta[name] = { mode: o.mode, cells: o.cells.length, w: wpx, h: hpx, ol: o.ol ?? 0 }; console.log(name, r.width, hpx, r.ms);
}
for (const [name, o] of Object.entries(props)) {
  if (!hit(name)) continue;
  const wpx = Math.round((2 * o.w + 0.7) / U), hpx = Math.round((o.top + 0.75) / U);
  const r = await k.bake({ out: D + name + '.png', height: hpx, spp: 96, unit: U, sprite: true, shadow: 1, floor: 0.45, cells: o.cells.map((it) => ({ it, yaw: 0, w: wpx, lookX: 0 })) });
  meta[name] = { mode: o.mode, cells: o.cells.length, w: wpx, h: hpx, ol: o.ol ?? 0, solid: 1 }; console.log(name, r.width, hpx, r.ms);
}
// 굽지 않게 된 부품은 목록에서도 뺀다
for (const n of Object.keys(meta)) if (!parts[n] && !props[n]) delete meta[n];
// 굽지 않고 테의 굵기만 바꿔도 묶을 때 따라가게 한다
for (const [n, o] of Object.entries({ ...parts, ...props })) if (meta[n]) { meta[n].ol = o.ol ?? 0; if (props[n]) meta[n].solid = 1; if (o.rings) meta[n].rings = o.rings; else delete meta[n].rings; if (o.trim) meta[n].trim = o.trim; else delete meta[n].trim; }
writeFileSync(metaFile, JSON.stringify(meta, null, 1));
await k.close();
