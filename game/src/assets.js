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

/**
 * 싸우는 동안 쓸 그림. 압축을 풀어 화면에 보일 크기로 줄여 둔 것이다(baked 참고).
 * @type {Map<string, { c: ImageBitmap, q: number, at: Map<Frame, [number, number]> }>}
 */
const hot = new Map();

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
/** 어느 화면에나 나오는 단추와 팻말, 그리고 설정 창의 막대 그림. style.css 가 바탕 그림으로 쓰는데, 미리 받아 두어 화면이 뜰 때 한꺼번에 보이게 한다 */
const UI_BASE = ['go-comb-0', 'go-comb-1', 'go-milk-0', 'go-milk-1', 'go-yolk-0', 'go-yolk-1', 'btn-milk', 'board', 'logo', 'bar-0', 'bar-1'].map((n) => `ui/${n}.webp`);
/** 싸움 화면의 부품 그림 */
export const UI_BATTLE = ['arrow', 'trough', 'slot', 'plank', 'btn-comb', 'bar-2', 'sign'].map((n) => `ui/${n}.webp`);

/** 레벨 선택 화면의 땅 그림. scripts/clay/map.mjs 가 굽는다. 처음에는 앞의 셋만 있으면 된다 */
export const UI_MAP = ['soil', 'hill-0', 'hill-1', 'tunA', 'tunB', 'plug', 'post'].map((n) => `map/${n}.webp`);
/** 파일 하나가 그대로 그림 한 장인 것을 꺼낸다. 아직 받지 않았으면 받아 두기만 하고 null 을 준다 @param {string} file */
export function whole(file) { const im = images.get(file); if (!im) image(file, false); return im ?? null; }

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

/** 그림 파일 하나를 화면을 멈추지 않고 푼다. 이미 받은 파일이라 다시 내려받지 않는다 @param {string} name @returns {Promise<ImageBitmap|HTMLImageElement>} */
async function unpack(name) {
  try { return await createImageBitmap(await (await fetch(url(name), { cache: 'force-cache' })).blob()); } catch { return image(name, true); }
}
/**
 * 싸움에 나올 그림을 미리 풀어서, 화면에 보일 크기로 줄여 둔다. 그러지 않으면 새 닭이나 천적이 처음 나오는 순간마다 브라우저가 압축을 푸느라 화면이 0.1초 넘게 멈춘다.
 * 줄여 두면 그림이 차지하는 메모리도 절반 아래로 줄어서, 메모리가 작은 폰에서 풀어 둔 그림이 밀려났다가 다시 풀리는 일도 막는다.
 * @param {string[]} files @param {number} size 화면에서 1단위가 차지할 화소 수
 */
export async function bake(files, size) {
  // 그림보다 크게 보이는 화면에서는 줄이지 않고 풀어 두기만 한다
  const q = Math.min(1, size / atlas.px);
  await Promise.all(files.filter((name) => atlas.sheets.includes(name)).map(async (name) => {
    const had = hot.get(name); if (had && Math.abs(had.q - q) < 0.02) return;
    const im = await unpack(name), c = document.createElement('canvas'), n = atlas.sheets.indexOf(name);
    /** @type {Map<Frame, [number, number]>} */ const at = new Map();
    {
      // 한 장씩 떼어 다시 늘어놓는다. 통째로 줄이면 옆 그림의 가장자리가 번져 든다
      const list = [...new Set(Object.values(atlas.frames).flat().filter((f) => f[0] === n))].sort((a, b) => b[4] - a[4]), wide = Math.max(Math.round(im.width * q), ...list.map((f) => Math.ceil(f[3] * q) + 2));
      let x = 0, y = 0, tall = 0;
      for (const f of list) { const w = Math.ceil(f[3] * q) + 2, h = Math.ceil(f[4] * q) + 2; if (x + w > wide) { x = 0; y += tall; tall = 0; } at.set(f, [x, y]); x += w; tall = Math.max(tall, h); }
      c.width = wide; c.height = y + tall;
    }
    const g = c.getContext('2d'); if (!g) return;
    g.imageSmoothingQuality = 'high';
    for (const [f, [x, y]] of at) g.drawImage(im, f[1], f[2], f[3], f[4], x, y, f[3] * q, f[4] * q);
    if ('close' in im) im.close();
    // 캔버스째로 두고 쓰면 그릴 때마다 덤으로 드는 일이 커서, 바뀌지 않는 그림으로 굳혀 둔다
    const still = await createImageBitmap(c); c.width = c.height = 0;
    hot.get(name)?.c.close(); hot.set(name, { c: still, q, at });
  }));
}
/** 싸움이 끝나면 풀어 둔 그림을 비운다. close 를 불러야 메모리를 바로 돌려준다 */
export function cool() { for (const h of hot.values()) h.c.close(); hot.clear(); if (wall) for (const c of wall.cols) c.close(); wall = null; }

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
export function everyFile() { return [...new Set([...atlas.sheets, ...Object.values(atlas.bg).flatMap((b) => b.tiles), ...UI_BASE, ...UI_MAP, ...UI_BATTLE])]; }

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
  const sheet = /** @type {string} */ (atlas.sheets[f[0]]), h = hot.get(sheet), spot = h?.at.get(f), im = h && spot ? h.c : images.get(sheet);
  if (!im) { image(sheet, false); return; }
  const q = h && spot ? h.q : 1, u = spot ? spot[0] : f[1], v = spot ? spot[1] : f[2], uw = f[3] * q, vh = f[4] * q;
  const kx = k * (o?.sx ?? 1) * (o?.flip ? -1 : 1), ky = k * (o?.sy ?? 1);
  const a = o?.alpha ?? 1; if (a <= 0) return;
  if (a < 1) ctx.globalAlpha = a;
  if (o?.rot) {
    // 발 디딘 자리에서 lift 만큼 위에 있는 점을 가운데로 돌린다
    const lift = o.lift ?? 0;
    ctx.save(); ctx.translate(x, y - lift * ky); ctx.rotate(o.rot); ctx.scale(kx, ky);
    ctx.drawImage(im, u, v, uw, vh, -f[5], lift - f[6], f[3], f[4]);
    ctx.restore();
  } else if (kx < 0) {
    ctx.translate(x, y); ctx.scale(kx, ky);
    ctx.drawImage(im, u, v, uw, vh, -f[5], -f[6], f[3], f[4]);
    ctx.scale(1 / kx, 1 / ky); ctx.translate(-x, -y);
  } else {
    ctx.drawImage(im, u, v, uw, vh, x - f[5] * kx, y - f[6] * ky, f[3] * kx, f[4] * ky);
  }
  if (a < 1) ctx.globalAlpha = 1;
}

/**
 * 싸움 화면의 배경을 미리 다 칠해 둔 것. 화면과 같은 화소로, 화면 높이만큼 칠해 둔 조각들이다.
 * @type {{ scene: string, s: number, gy: number, H: number, dpr: number, x: number[], cols: ImageBitmap[] }|null}
 */
let wall = null;
/** 화면이 흔들려도 위아래에 빈 줄이 보이지 않게 더 칠해 두는 높이 */
const SPARE = 8;
/**
 * 배경을 화면 크기로 미리 칠해 둔다. 배경은 화면을 통째로 덮어서, 싸우는 동안 한 장마다 늘이고 뒤집어 그리면 다른 것을 모두 합친 것만큼 무겁다.
 * @param {string} scene @param {number} s @param {number} gy @param {number} H @param {number} dpr
 */
export async function pave(scene, s, gy, H, dpr) {
  const b = atlas.bg[scene]; if (!b || (wall && wall.scene === scene && wall.s === s && wall.gy === gy && wall.H === H && wall.dpr === dpr)) return;
  const k = s / atlas.px, x = [...b.tiles.map((_, i) => Math.round(i * b.tile * k * dpr)), Math.round(b.w * k * dpr)];
  const cols = await Promise.all(b.tiles.map(async (name, i) => {
    const im = await unpack(name), c = document.createElement('canvas'); c.width = Math.max(1, (x[i + 1] ?? 0) - (x[i] ?? 0)); c.height = Math.round((H + SPARE * 2) * dpr);
    const g = c.getContext('2d'); if (!g) throw new Error('이 브라우저에서는 그림을 그릴 수 없습니다');
    g.imageSmoothingQuality = 'high'; g.setTransform(dpr, 0, 0, dpr, 0, SPARE * dpr);
    column(g, im, b, 0, c.width / dpr, k, gy, H);
    if ('close' in im) im.close();
    const still = await createImageBitmap(c); c.width = c.height = 0; return still;
  }));
  if (wall) for (const c of wall.cols) c.close();
  wall = { scene, s, gy, H, dpr, x, cols };
}
/** 미리 칠해 둔 배경을 그대로 옮겨 찍는다. 화소를 맞춰 찍어야 늘이는 일이 생기지 않는다 @param {CanvasRenderingContext2D} ctx @param {string} scene @param {number} camX @param {number} s @param {number} gy @param {number} W @param {number} H @param {number} dpr @returns {boolean} 지금 화면에 맞는 배경이 있었는가 */
export function drawWall(ctx, scene, camX, s, gy, W, H, dpr) {
  const b = atlas.bg[scene], w = wall; if (!b || !w || w.scene !== scene || w.s !== s || w.gy !== gy || w.H !== H || w.dpr !== dpr) return false;
  const was = ctx.getTransform(), left = Math.round((W / 2 + (b.x0 - camX) * s) * dpr), wide = W * dpr;
  ctx.setTransform(1, 0, 0, 1, 0, Math.round(was.f));
  for (let i = 0; i < w.cols.length; i++) { const c = /** @type {ImageBitmap} */ (w.cols[i]), x = left + (w.x[i] ?? 0); if (x < wide && x + c.width > 0) ctx.drawImage(c, x, -Math.round(SPARE * dpr)); }
  ctx.setTransform(was); return true;
}

/** 배경 그림의 맨 아래 몇 줄에는 구운 땅의 끝이 걸려서 까만 자국이 있다. 그 줄들은 빼고 그린다. 그대로 그리면 화면 아래쪽에 가로로 긴 얼룩이 줄지어 보인다 */
const TRIM = 12;
/**
 * 배경을 그린다. 그림이 닿지 않는 위와 아래는 그림의 끝을 뒤집어 이어 붙인다. 화면에 걸친 조각만 받아서 그린다.
 * @param {CanvasRenderingContext2D} ctx @param {string} scene
 * @param {number} camX 화면 한가운데의 자리 @param {number} s 1단위의 화소 @param {number} gy 바닥줄의 높이 @param {number} W @param {number} H
 * @param {number} [x0] 그릴 곳의 왼쪽 끝. 화면의 한 구석에만 그릴 때 준다 @param {number} [x1] 오른쪽 끝
 */
export function drawBg(ctx, scene, camX, s, gy, W, H, x0 = 0, x1 = W) {
  const b = atlas.bg[scene]; if (!b) return;
  const k = s / atlas.px, left = W / 2 + (b.x0 - camX) * s;
  for (let i = 0; i < b.tiles.length; i++) {
    const x = Math.floor(left + i * b.tile * k), w = Math.ceil(Math.min(b.tile, b.w - i * b.tile) * k) + 1;
    if (x > x1 || x + w < x0) continue;
    const name = /** @type {string} */ (b.tiles[i]), im = images.get(name);
    if (!im) { image(name, false); continue; }
    column(ctx, im, b, x, w, k, gy, H);
  }
}
/** 배경 그림 한 조각을 화면 위에서 아래까지 그린다 @param {CanvasRenderingContext2D} ctx @param {ImageBitmap|HTMLImageElement} im @param {Bg} b @param {number} x @param {number} w @param {number} k @param {number} gy @param {number} H */
function column(ctx, im, b, x, w, k, gy, H) {
  const top = gy - (b.h - b.floor) * k, tall = (b.h - TRIM) * k, strip = Math.min(im.height, 256), sh = strip * k;
  ctx.drawImage(im, 0, 0, im.width, im.height - TRIM, x, top, w, tall);
  for (let y = top, n = 0; y > -SPARE; y -= sh, n++) {
    // 위로 한 번씩 뒤집어 가며 잇는다
    ctx.save(); ctx.translate(x, y); ctx.scale(1, n % 2 ? 1 : -1);
    ctx.drawImage(im, 0, 0, im.width, strip, 0, n % 2 ? -sh : 0, w, sh); ctx.restore();
  }
  for (let y = top + tall, n = 0; y < H + SPARE; y += sh, n++) {
    ctx.save(); ctx.translate(x, y); ctx.scale(1, n % 2 ? 1 : -1);
    ctx.drawImage(im, 0, im.height - TRIM - strip, im.width, strip, 0, n % 2 ? 0 : -sh, w, sh); ctx.restore();
  }
}

/**
 * 그림 한 장에서 바닥 그림자의 끝을 부드럽게 지운 것. 아직 받지 않은 그림이면 받아 두기만 하고 null 을 준다.
 * 구운 그림은 칸의 끝에서 그림자가 자로 자른 듯 끊긴다. 싸움에서는 닭이 움직여서 보이지 않지만, 가만히 서 있는 메인 화면에서는 그 세로줄이 눈에 띈다.
 * @param {string} name @param {number} i @returns {{ canvas: HTMLCanvasElement, ax: number, ay: number }|null} ax, ay 는 발 디딘 자리
 */
export function softShadow(name, i) {
  const f = frame(name, i); if (!f) return null;
  const sheet = /** @type {string} */ (atlas.sheets[f[0]]), im = images.get(sheet);
  if (!im) { image(sheet, false); return null; }
  const w = f[3], h = f[4], c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); if (!g) return null;
  g.drawImage(im, f[1], f[2], w, h, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h), a = d.data, FADE = 40;
  // 몸은 불투명하고 그림자는 비친다. 비치는 화소만 칸의 왼쪽과 오른쪽 끝으로 갈수록 옅게 한다
  for (let y = 0, p = 3; y < h; y++) for (let x = 0; x < w; x++, p += 4) {
    const v = /** @type {number} */ (a[p]), edge = Math.min(x, w - 1 - x); if (!v || v > 200 || edge >= FADE) continue;
    const t = edge / FADE; a[p] = Math.round(v * t * t * (3 - 2 * t));
  }
  g.putImageData(d, 0, 0);
  return { canvas: c, ax: f[5], ay: f[6] };
}

const INK = '#2c1a10';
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
    const v = solid(/** @type {number} */ (a[p + 3]));
    a[p] = n >> 16; a[p + 1] = (n >> 8) & 255; a[p + 2] = n & 255; a[p + 3] = Math.round(v * 255);
  }
  g.putImageData(d, 0, 0);
  const out = { canvas: c, ax: f[5], ay: f[6] }; shades.set(key, out); return out;
}

/**
 * 그림 한 장을 k 배로 그려 화소를 읽는다. 아직 받지 않은 그림이면 받아 두기만 하고 null 을 준다.
 * @param {string} name @param {number} i @param {number} k @returns {{ f: Frame, d: ImageData }|null}
 */
function pixels(name, i, k) {
  const f = frame(name, i); if (!f) return null;
  const sheet = /** @type {string} */ (atlas.sheets[f[0]]), im = images.get(sheet); if (!im) { image(sheet, false); return null; }
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(f[3] * k)); c.height = Math.max(1, Math.ceil(f[4] * k));
  const g = c.getContext('2d', { willReadFrequently: true }); if (!g) return null;
  g.imageSmoothingQuality = 'high'; g.drawImage(im, f[1], f[2], f[3], f[4], 0, 0, f[3] * k, f[4] * k);
  return { f, d: g.getImageData(0, 0, c.width, c.height) };
}
/** 비치는 정도(0에서 255)를 보고 몸인지 잰다. 몸은 1, 바닥에 드리운 그림자는 0 이다 @param {number} v */
const solid = (v) => Math.min(1, Math.max(0, (v / 255 - 0.62) / 0.3));
/**
 * 그림 한 장을 작게 오려 낸 것. 바닥에 드리운 그림자를 빼고 몸에 테를 두른다. 작은 지도와 체력 막대의 끝에 세워 둔다.
 * 매번 새로 만드므로 쓰는 쪽에서 간직해 둔다. 아직 받지 않은 그림이면 null 이다.
 * @param {string} name @param {number} i @param {number} k 크기 @param {number} edge 테의 굵기 @param {string} color 테의 색 '#rrggbb' @param {number} [lit] 몸을 이만큼 밝게 한다
 * @returns {{ canvas: HTMLCanvasElement, ax: number, ay: number }|null} ax, ay 는 발 디딘 자리
 */
export function cutout(name, i, k, edge, color, lit = 1) {
  // 만들 크기의 두 배로 줄여 놓고 오린다. 원래 크기로 오리면 느린 폰에서 한 장에 0.02초가 넘게 걸린다
  const k2 = Math.min(1, k * 2), got = pixels(name, i, k2); if (!got) return null;
  const { f, d } = got, a = d.data, n = parseInt(color.slice(1), 16), r = new ImageData(d.width, d.height), b = r.data;
  for (let p = 0; p < a.length; p += 4) {
    const v = solid(/** @type {number} */ (a[p + 3]));
    b[p] = n >> 16; b[p + 1] = (n >> 8) & 255; b[p + 2] = n & 255; b[p + 3] = Math.round(v * 255);
    for (let m = 0; m < 3; m++) a[p + m] = Math.min(255, /** @type {number} */ (a[p + m]) * lit + (lit - 1) * 22);
    a[p + 3] = /** @type {number} */ (b[p + 3]);
  }
  /** @param {ImageData} x */
  const hold = (x) => { const c = document.createElement('canvas'); c.width = x.width; c.height = x.height; c.getContext('2d')?.putImageData(x, 0, 0); return c; };
  const body = hold(d), rim = hold(r), w = (d.width / k2) * k, h = (d.height / k2) * k, pad = Math.ceil(edge + 1);
  const c = document.createElement('canvas'); c.width = Math.ceil(w) + pad * 2; c.height = Math.ceil(h) + pad * 2;
  const g = c.getContext('2d'); if (!g) return null;
  g.imageSmoothingQuality = 'high';
  for (let m = 0; m < 16; m++) g.drawImage(rim, pad + Math.cos((m * Math.PI) / 8) * edge, pad + Math.sin((m * Math.PI) / 8) * edge, w, h);
  g.drawImage(body, pad, pad, w, h);
  return { canvas: c, ax: pad + f[5] * k, ay: pad + f[6] * k };
}
/**
 * 그림자를 뺀 몸이 잘리지 않고 통째로 들어간 작은 그림. 발 디딘 곳을 맨 아래에 맞추고 먹빛 테를 두른다. 체력 막대의 끝에 세워 두는 닭장과 굴에 쓴다.
 * 그림이 아직 안 왔으면 오는 대로 그린다.
 * @param {string} name @param {number} i @param {number} w 화면에서의 너비 @param {number} h 높이 @returns {HTMLCanvasElement}
 */
export function badge(name, i, w, h) {
  const c = document.createElement('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1) * Math.max(1, scale());
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w / 16 + 'rem'; c.style.height = h / 16 + 'rem'; c.className = 'thumb';
  const paint = () => {
    // 몸이 차지하는 칸을 잰다. 넷에 하나씩만 보아도 넉넉하다
    const S = 0.25, got = pixels(name, i, S), g = c.getContext('2d'); if (!got || !g) return;
    const { f, d } = got; let x0 = d.width, x1 = -1, y0 = d.height, y1 = -1;
    for (let y = 0, p = 3; y < d.height; y++) for (let x = 0; x < d.width; x++, p += 4) if (solid(/** @type {number} */ (d.data[p])) > 0.35) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
    if (x1 < 0) return;
    const edge = 1.5 * dpr, k = Math.min((c.width - edge * 2 - 2) / ((x1 - x0) / S), (c.height - edge * 2 - 2) / ((y1 - y0) / S)), cut = cutout(name, i, k, edge, INK); if (!cut) return;
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(cut.canvas, c.width / 2 - ((x0 + x1) / 2 / S - f[5]) * k - cut.ax, c.height - edge - 1 - (y1 / S - f[6]) * k - cut.ay);
  };
  const f = frame(name, i); if (!f) return c;
  const sheet = /** @type {string} */ (atlas.sheets[f[0]]);
  if (images.has(sheet)) paint(); else image(sheet, true).then(paint, () => {});
  return c;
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
