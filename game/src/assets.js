// @ts-check
// 구운 점토 그림을 불러오고 그린다. 그림의 자리는 assets/atlas.json 에 적혀 있다.
import { scale } from './dom.js';

/**
 * @typedef {[number, number, number, number, number, number, number]} Frame  장 번호, x, y, 너비, 높이, 발 디딘 자리 x, y
 * @typedef {{ tiles: string[], tile: number, w: number, h: number, floor: number, x0: number }} Bg
 * @typedef {{ px: number, sheets: string[], frames: Record<string, Frame[]>, bg: Record<string, Bg> }} Atlas
 */

/** @type {Atlas} */
let atlas;
/** @type {Map<string, HTMLImageElement>} */
const images = new Map();
/** @type {Map<string, Promise<HTMLImageElement>>} */
const loading = new Map();

/** @param {string} name */
const url = (name) => new URL('assets/' + name, document.baseURI).href;

/** @param {string} name @returns {Promise<HTMLImageElement>} */
function image(name) {
  let p = loading.get(name);
  if (!p) {
    p = new Promise((ok, fail) => {
      const im = new Image();
      im.onload = () => { images.set(name, im); ok(im); };
      im.onerror = () => fail(new Error('그림을 불러오지 못했습니다: ' + name));
      im.src = url(name);
    });
    loading.set(name, p);
  }
  return p;
}

/** 자리표와, 어느 싸움에나 쓰는 그림을 불러온다 */
export async function loadAtlas() {
  const res = await fetch(url('atlas.json'));
  if (!res.ok) throw new Error('그림 자리표를 불러오지 못했습니다');
  atlas = await res.json();
  await Promise.all(atlas.sheets.filter((n) => n.startsWith('sheet')).map(image));
}

/** 그림 1단위의 화소 수 */
export function px() { return atlas.px; }

/** 이름이 이렇게 시작하는 그림들이 든 장을 불러온다. 수탉의 몸은 싸움마다 하나만 쓰므로 그때 불러온다 @param {string} prefix */
export async function ensure(prefix) {
  /** @type {Set<number>} */ const need = new Set();
  for (const [name, list] of Object.entries(atlas.frames)) if (name.startsWith(prefix)) for (const f of list) need.add(f[0]);
  await Promise.all([...need].map((i) => image(/** @type {string} */ (atlas.sheets[i]))));
}

/** @param {string} scene */
export async function ensureBg(scene) {
  const b = atlas.bg[scene]; if (!b) throw new Error('배경이 없습니다: ' + scene);
  await Promise.all(b.tiles.map(image));
}

/** @param {string} name @returns {number} 이 동작의 장 수. 없는 이름이면 0 */
export function count(name) { return atlas.frames[name]?.length ?? 0; }

/** @param {string} name @param {number} i @returns {Frame|null} */
export function frame(name, i) {
  const list = atlas.frames[name]; if (!list || !list.length) return null;
  return list[((Math.floor(i) % list.length) + list.length) % list.length] ?? null;
}

/**
 * 그림 한 장을 그린다. (x, y)는 발 디딘 자리다.
 * @param {CanvasRenderingContext2D} ctx @param {string} name @param {number} i
 * @param {number} x @param {number} y @param {number} k 크기
 * @param {{ flip?: boolean, sx?: number, sy?: number, rot?: number, lift?: number, alpha?: number }} [o] lift 는 돌릴 때의 중심 높이(화소)
 */
export function draw(ctx, name, i, x, y, k, o) {
  const f = frame(name, i); if (!f) return;
  const im = images.get(/** @type {string} */ (atlas.sheets[f[0]])); if (!im) return;
  const kx = k * (o?.sx ?? 1) * (o?.flip ? -1 : 1), ky = k * (o?.sy ?? 1);
  const a = o?.alpha ?? 1; if (a <= 0) return;
  if (a < 1) ctx.globalAlpha = a;
  if (o?.rot) {
    // 발 디딘 자리에서 lift 만큼 위에 있는 점을 가운데로 돌린다
    const lift = o.lift ?? 0;
    ctx.save(); ctx.translate(x, y - lift * ky); ctx.rotate(o.rot); ctx.scale(kx, ky);
    ctx.drawImage(im, f[1], f[2], f[3], f[4], -f[5], lift - f[6], f[3], f[4]);
    ctx.restore();
  } else if (kx < 0) {
    ctx.translate(x, y); ctx.scale(kx, ky);
    ctx.drawImage(im, f[1], f[2], f[3], f[4], -f[5], -f[6], f[3], f[4]);
    ctx.scale(1 / kx, 1 / ky); ctx.translate(-x, -y);
  } else {
    ctx.drawImage(im, f[1], f[2], f[3], f[4], x - f[5] * kx, y - f[6] * ky, f[3] * kx, f[4] * ky);
  }
  if (a < 1) ctx.globalAlpha = 1;
}

/**
 * 배경을 그린다. 그림이 닿지 않는 위와 아래는 그림의 끝을 뒤집어 이어 붙인다.
 * @param {CanvasRenderingContext2D} ctx @param {string} scene
 * @param {number} camX 화면 한가운데의 자리 @param {number} s 1단위의 화소 @param {number} gy 바닥줄의 높이 @param {number} W @param {number} H
 */
export function drawBg(ctx, scene, camX, s, gy, W, H) {
  const b = atlas.bg[scene]; if (!b) return;
  const k = s / atlas.px, top = gy - (b.h - b.floor) * k, bottom = top + b.h * k;
  const left = W / 2 + (b.x0 - camX) * s;
  for (let i = 0; i < b.tiles.length; i++) {
    const im = images.get(/** @type {string} */ (b.tiles[i])); if (!im) continue;
    const x = Math.floor(left + i * b.tile * k), w = Math.ceil(im.width * k) + 1;
    if (x > W || x + w < 0) continue;
    ctx.drawImage(im, x, top, w, b.h * k);
    const strip = Math.min(im.height, 256), sh = strip * k;
    for (let y = top, n = 0; y > 0; y -= sh, n++) {
      // 위로 한 번씩 뒤집어 가며 잇는다
      ctx.save(); ctx.translate(x, y); ctx.scale(1, n % 2 ? 1 : -1);
      ctx.drawImage(im, 0, 0, im.width, strip, 0, n % 2 ? -sh : 0, w, sh); ctx.restore();
    }
    for (let y = bottom, n = 0; y < H; y += sh, n++) {
      ctx.save(); ctx.translate(x, y); ctx.scale(1, n % 2 ? 1 : -1);
      ctx.drawImage(im, 0, im.height - strip, im.width, strip, 0, n % 2 ? 0 : -sh, w, sh); ctx.restore();
    }
  }
}

/** @param {string} scene @returns {Bg|null} */
export function bgOf(scene) { return atlas.bg[scene] ?? null; }

/**
 * 단추나 가게에 넣을 작은 그림. 그림이 아직 안 왔으면 오는 대로 그린다.
 * @param {string} name @param {number} i @param {number} size 화면에서의 한 변 @param {string} [need] 먼저 불러올 그림 묶음
 */
export function thumb(name, i, size, need) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1) * Math.max(1, scale());
  c.width = c.height = Math.round(size * dpr); c.style.width = c.style.height = size / 16 + 'rem'; c.className = 'thumb';
  const paint = () => {
    const f = frame(name, i), g = c.getContext('2d'); if (!f || !g) return;
    // 발 디딘 자리를 가운데 아래에 두고 몸이 칸을 채우게 한다. 오른쪽으로 길게 드리운 그림자는 잘려도 된다
    const k = Math.min((c.height * 0.86) / f[6], (c.width * 0.56) / (f[5] * 0.8), (c.width * 0.6) / Math.max(1, (f[3] - f[5]) * 0.7));
    g.clearRect(0, 0, c.width, c.height);
    draw(g, name, i, c.width * 0.54, c.height * 0.92, k);
  };
  if (need) ensure(need).then(paint, () => {}); else paint();
  return c;
}
