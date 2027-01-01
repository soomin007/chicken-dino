// @ts-check
// 구운 점토 그림을 불러오고 그린다. 그림의 자리는 assets/atlas.json 에 적혀 있다.
// 첫 화면은 소품 한 장(base)만 있으면 뜬다. 나머지 그림은 그 뒤에 조용히 미리 받아 두고(warm.js), 그 전에 쓰이게 된 그림은 그때 바로 받는다.
import { scale } from './dom.js';

/**
 * @typedef {[number, number, number, number, number, number, number]} Frame  장 번호, x, y, 너비, 높이, 발 디딘 자리 x, y
 * @typedef {{ tiles: string[], tile: number, w: number, h: number, floor: number, x0: number }} Bg
 * @typedef {{ px: number, sheets: string[], frames: Record<string, Frame[]>, bg: Record<string, Bg> }} Atlas
 * @typedef {{ p: Promise<HTMLImageElement>, go: () => void, on: boolean }} Job  go 를 불러야 받기 시작한다
 */

/** @type {Atlas} */
let atlas;
/** @type {Map<string, HTMLImageElement>} */
const images = new Map();
/** @type {Map<string, Job>} */
const jobs = new Map();
/** 조용히 받을 차례를 기다리는 그림 @type {string[]} */
const line = [];
/** 지금 급하게 받는 수와 조용히 받는 수. 급한 것이 있는 동안에는 조용한 것을 새로 시작하지 않는다 */
let rush = 0, quiet = 0;
const QUIET_MOST = 2;

/** @param {string} name */
const url = (name) => new URL('assets/' + name, document.baseURI).href;

/**
 * 그림 한 장을 받는다. now 가 참이면 줄을 서지 않고 바로 받는다.
 * @param {string} name @param {boolean} now @returns {Promise<HTMLImageElement>}
 */
function image(name, now) {
  let j = jobs.get(name);
  if (!j) {
    /** @type {() => void} */ let go = () => {};
    const p = /** @type {Promise<HTMLImageElement>} */ (new Promise((ok, fail) => {
      go = () => {
        let again = true;
        const get = () => {
          const im = new Image();
          im.onload = () => { images.set(name, im); ok(im); };
          // 폰 인터넷은 한 번씩 끊긴다. 한 번은 다시 해 본다
          im.onerror = () => { if (again) { again = false; setTimeout(get, 700); } else { jobs.delete(name); fail(new Error('그림을 불러오지 못했습니다: ' + name)); } };
          im.src = url(name);
        };
        get();
      };
    }));
    p.catch(() => {});   // 조용히 받다가 실패한 것은 다음에 쓰일 때 다시 받는다
    j = { p, go, on: false }; jobs.set(name, j);
    if (!now) line.push(name);
  }
  if (now && !j.on) {
    const i = line.indexOf(name); if (i >= 0) line.splice(i, 1);
    j.on = true; rush++;
    const done = () => { rush--; pump(); };
    j.p.then(done, done); j.go();
  } else if (!now) pump();
  return j.p;
}

/**
 * 그림이 아닌 것(효과음 묶음, 배경음악)을 조용히 받는 줄의 맨 앞에 세워 둔다. 세우기만 하고, 차례는 다음에 그림을 받기 시작할 때 온다.
 * 급하게 받는 그림과, 이 뒤에 먼저 받기로 한 그림(prefetch 의 soon)이 이것보다 앞선다. 그림을 받느라 화면이 늦어지지 않게 하려는 것이다.
 * @param {string} name 줄에서 쓸 이름 @param {() => Promise<unknown>} get 받는 일
 * @param {boolean} [now] 세우면서 바로 차례를 살핀다. 급하게 받는 그림이 없고 자리가 비어 있으면 곧바로 받기 시작한다
 * @returns {Promise<unknown>} 다 받으면(또는 받지 못하면) 끝난다
 */
export function queue(name, get, now = false) {
  let j = jobs.get(name);
  if (!j) {
    /** @type {() => void} */ let go = () => {};
    const p = new Promise((ok) => { go = () => { get().then(ok, ok); }; });
    j = { p: /** @type {any} */ (p), go, on: false }; jobs.set(name, j); line.unshift(name);
    if (now) pump();
  }
  return j.p;
}

function pump() {
  while (!rush && quiet < QUIET_MOST && line.length) {
    const j = jobs.get(/** @type {string} */ (line.shift())); if (!j || j.on) continue;
    j.on = true; quiet++;
    const done = () => { quiet--; pump(); };
    j.p.then(done, done); j.go();
  }
}

/** 그림의 자리표를 불러온다. 다른 것은 모두 이것이 있어야 쓸 수 있다 */
export async function loadAtlas() {
  const res = await fetch(url('atlas.json'));
  if (!res.ok) throw new Error('그림 자리표를 불러오지 못했습니다');
  atlas = await res.json();
}

/** 어느 화면에나 쓰는 소품 그림의 파일 @returns {string[]} */
export function baseFiles() { return [...atlas.sheets.filter((n) => n.startsWith('base')), ...UI_BASE]; }
/** 어느 화면에나 나오는 단추와 팻말의 그림. style.css 가 바탕 그림으로 쓰는데, 미리 받아 두어 화면이 뜰 때 한꺼번에 보이게 한다 */
const UI_BASE = ['go-comb-0', 'go-comb-1', 'go-milk-0', 'go-milk-1', 'go-yolk-0', 'go-yolk-1', 'btn-milk', 'board', 'logo'].map((n) => `ui/${n}.webp`);
/** 싸움 화면의 부품 그림 */
export const UI_BATTLE = ['arrow', 'trough', 'slot', 'plank', 'btn-comb', 'bar-0', 'bar-1', 'bar-2', 'sign'].map((n) => `ui/${n}.webp`);

/** 그림 1단위의 화소 수 */
export function px() { return atlas.px; }

/**
 * 이런 그림들을 그리는 데 드는 파일의 이름.
 * @param {string[]} heads 그림 이름의 머리. 'chick.1.' 이면 꼬리 단 병아리의 모든 장면이다
 * @param {string[]} [scenes] 배경의 이름 @returns {string[]}
 */
export function filesFor(heads, scenes = []) {
  /** @type {Set<string>} */ const out = new Set();
  for (const [name, list] of Object.entries(atlas.frames)) if (heads.some((h) => name.startsWith(h))) for (const f of list) out.add(/** @type {string} */ (atlas.sheets[f[0]]));
  for (const s of scenes) for (const t of atlas.bg[s]?.tiles ?? []) out.add(t);
  return [...out];
}

/** @param {string[]} files @returns {boolean} 모두 받아 두었는가 */
export function loaded(files) { return files.every((f) => images.has(f)); }

/**
 * 지금 바로 받는다. 다 받으면 끝난다.
 * @param {string[]} files @param {(done: number, all: number) => void} [onStep]
 */
export async function fetchAll(files, onStep) {
  let done = 0;
  await Promise.all(files.map((f) => image(f, true).then(() => { onStep?.(++done, files.length); })));
}

/**
 * 그림을 조용히 미리 받아 둔다. 적은 차례대로 받는다.
 * @param {string[]} files @param {boolean} [soon] 곧 쓸 그림이면 참. 먼저 줄 서 있던 그림들보다 앞에 세운다
 */
export function prefetch(files, soon = false) {
  const wait = files.filter((f) => !jobs.get(f)?.on);
  if (soon) { const mine = new Set(wait); for (let i = line.length - 1; i >= 0; i--) if (mine.has(/** @type {string} */ (line[i]))) line.splice(i, 1); }
  const rest = soon ? line.splice(0) : [];
  for (const f of wait) { if (!jobs.has(f)) image(f, false); else if (!line.includes(f)) line.push(f); }
  line.push(...rest);
  pump();
}

/** 게임이 쓰는 모든 그림의 파일 @returns {string[]} */
export function everyFile() { return [...new Set([...atlas.sheets, ...Object.values(atlas.bg).flatMap((b) => b.tiles), ...UI_BASE, ...UI_BATTLE])]; }

/** @param {string} name @returns {number} 이 동작의 장 수. 없는 이름이면 0 */
export function count(name) { return atlas.frames[name]?.length ?? 0; }

/** @param {string} name @param {number} i @returns {Frame|null} */
export function frame(name, i) {
  const list = atlas.frames[name]; if (!list || !list.length) return null;
  return list[((Math.floor(i) % list.length) + list.length) % list.length] ?? null;
}

/** @param {string} name @param {number} i @returns {boolean} 이 그림을 지금 그릴 수 있는가 */
export function ready(name, i) { const f = frame(name, i); return !!f && images.has(/** @type {string} */ (atlas.sheets[f[0]])); }

/**
 * 그림 한 장을 그린다. (x, y)는 발 디딘 자리다. 아직 받지 않은 그림이면 받아 두기만 하고 그리지 않는다.
 * @param {CanvasRenderingContext2D} ctx @param {string} name @param {number} i
 * @param {number} x @param {number} y @param {number} k 크기
 * @param {{ flip?: boolean, sx?: number, sy?: number, rot?: number, lift?: number, alpha?: number }} [o] lift 는 돌릴 때의 중심 높이(화소)
 */
export function draw(ctx, name, i, x, y, k, o) {
  const f = frame(name, i); if (!f) return;
  const sheet = /** @type {string} */ (atlas.sheets[f[0]]), im = images.get(sheet);
  if (!im) { image(sheet, false); return; }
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
 * 배경을 그린다. 그림이 닿지 않는 위와 아래는 그림의 끝을 뒤집어 이어 붙인다. 화면에 걸친 조각만 받아서 그린다.
 * @param {CanvasRenderingContext2D} ctx @param {string} scene
 * @param {number} camX 화면 한가운데의 자리 @param {number} s 1단위의 화소 @param {number} gy 바닥줄의 높이 @param {number} W @param {number} H
 * @param {number} [x0] 그릴 곳의 왼쪽 끝. 화면의 한 구석에만 그릴 때 준다 @param {number} [x1] 오른쪽 끝
 */
export function drawBg(ctx, scene, camX, s, gy, W, H, x0 = 0, x1 = W) {
  const b = atlas.bg[scene]; if (!b) return;
  const k = s / atlas.px, top = gy - (b.h - b.floor) * k, bottom = top + b.h * k;
  const left = W / 2 + (b.x0 - camX) * s;
  for (let i = 0; i < b.tiles.length; i++) {
    const x = Math.floor(left + i * b.tile * k), w = Math.ceil(Math.min(b.tile, b.w - i * b.tile) * k) + 1;
    if (x > x1 || x + w < x0) continue;
    const name = /** @type {string} */ (b.tiles[i]), im = images.get(name);
    if (!im) { image(name, false); continue; }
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

/** @type {Map<string, { canvas: HTMLCanvasElement, ax: number, ay: number }>} */
const shades = new Map();
/**
 * 그림 한 장의 몸만 한 가지 색으로 칠한 것. 바닥에 드리운 옅은 그림자는 뺀다. 아직 받지 않은 그림이면 받아 두기만 하고 null 을 준다.
 * @param {string} name @param {number} i @param {string} color '#rrggbb'
 * @returns {{ canvas: HTMLCanvasElement, ax: number, ay: number }|null} ax, ay 는 발 디딘 자리
 */
export function silhouette(name, i, color) {
  const f = frame(name, i); if (!f) return null;
  const key = `${name}.${f[1]}.${f[2]}.${color}`, had = shades.get(key); if (had) return had;
  const sheet = /** @type {string} */ (atlas.sheets[f[0]]), im = images.get(sheet);
  if (!im) { image(sheet, false); return null; }
  const c = document.createElement('canvas'); c.width = f[3]; c.height = f[4];
  const g = c.getContext('2d', { willReadFrequently: true }); if (!g) return null;
  g.drawImage(im, f[1], f[2], f[3], f[4], 0, 0, f[3], f[4]);
  const d = g.getImageData(0, 0, f[3], f[4]), a = d.data, n = parseInt(color.slice(1), 16);
  for (let p = 0; p < a.length; p += 4) {
    const v = Math.min(1, Math.max(0, (/** @type {number} */ (a[p + 3]) / 255 - 0.62) / 0.3));
    a[p] = n >> 16; a[p + 1] = (n >> 8) & 255; a[p + 2] = n & 255; a[p + 3] = Math.round(v * 255);
  }
  g.putImageData(d, 0, 0);
  const out = { canvas: c, ax: f[5], ay: f[6] }; shades.set(key, out); return out;
}

/** @param {string} scene @returns {Bg|null} */
export function bgOf(scene) { return atlas.bg[scene] ?? null; }

/**
 * 단추나 가게에 넣을 작은 그림. 그림이 아직 안 왔으면 오는 대로 그린다.
 * @param {string} name @param {number} i @param {number} size 화면에서의 한 변
 * @param {number} [like] 이 장과 같은 크기와 자리로 그린다. 한 동작의 여러 장을 번갈아 보일 때, 장마다 크기가 달라져 울렁이지 않게 한다
 */
export function thumb(name, i, size, like = i) {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1) * Math.max(1, scale());
  c.width = c.height = Math.round(size * dpr); c.style.width = c.style.height = size / 16 + 'rem'; c.className = 'thumb';
  const f = frame(name, i), r = frame(name, like) ?? f;
  const paint = () => {
    const g = c.getContext('2d'); if (!f || !r || !g) return;
    // 발 디딘 자리를 가운데 아래에 두고 몸이 칸을 채우게 한다. 오른쪽으로 길게 드리운 그림자는 잘려도 된다
    const k = Math.min((c.height * 0.86) / r[6], (c.width * 0.56) / (r[5] * 0.8), (c.width * 0.6) / Math.max(1, (r[3] - r[5]) * 0.7));
    g.clearRect(0, 0, c.width, c.height);
    draw(g, name, i, c.width * 0.54, c.height * 0.92, k);
  };
  if (f) { const sheet = /** @type {string} */ (atlas.sheets[f[0]]); if (images.has(sheet)) paint(); else image(sheet, true).then(paint, () => {}); }
  return c;
}
