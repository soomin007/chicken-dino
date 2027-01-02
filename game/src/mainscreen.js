// @ts-check
// 메인 화면. 게임을 열면 가장 먼저 뜬다 [사용자 2027-01-01: 게임 첫 접속용 메인 화면도 하나 만들 것].
// 닭장 앞마당에 지금까지 키운 수탉과 데리고 있는 닭들이 나와 있고, 되찾은 굴의 수만큼 알이 닭장 앞에 놓인다.
// 처음 온 사람에게는 이야기의 첫 장면과 똑같이 보인다. 시작 단추를 누르면 그 마당에서 이야기가 그대로 시작된다.
import { draw, drawBg, px, count, filesFor, bgOf, softShadow } from './assets.js';
import { el, put, button } from './dom.js';
import { EGGS, FIRST_SHOT, fitYard, keepInYard } from './opening.js';
import { modsOf } from './sim/data.js';
import { save, winCount } from './save.js';
import { roosterMask, coopLook } from './looks.js';
import * as sound from './sound.js';

/**
 * @typedef {import('./sim/data.js').Breed} Breed
 * @typedef {{ name: string, x: number, row: number, left?: boolean, hop?: number }} Spot  row 는 클수록 화면 앞쪽이다. hop 은 폴짝거리는 높이
 */
/** 하던 사람의 마당에서 닭마다 서 있는 자리. 암탉은 알 곁에 있고, 나머지는 수탉을 보고 있다. 가장 좁은 화면에서는 17까지만 보인다 @type {Record<Breed, { x: number, row: number, left?: boolean, hop?: number }[]>} */
const YARD = {
  chick: [{ x: 6.6, row: 1.0, hop: 0.22 }, { x: 11.4, row: 1.0, left: true, hop: 0.12 }],
  fighter: [{ x: 12.4, row: 0.1, left: true }],
  hen: [{ x: 4.9, row: 0.45, left: true }],
  giant: [{ x: 15.6, row: 0.4, left: true }],
  polish: [{ x: 14.0, row: 0.9, left: true }],
};
/** 되찾은 굴마다 하나씩 놓이는 알. 놓이는 차례대로 @type {Breed[]} */
const SAVED = ['chick', 'fighter', 'hen', 'chick', 'polish', 'fighter', 'hen', 'giant'];

/** 메인 화면이 뜨려면 있어야 하는 그림 파일: 마당과 수탉. 다른 닭들은 메인 화면을 보는 동안 오는 대로 그려진다 @returns {string[]} */
export function mainFiles() {
  return [...filesFor([`rooster.${save.seen.intro ? roosterMask(save.owned) : 0}.idle`]), ...(bgOf('yard')?.tiles.slice(0, 2) ?? [])];
}

/**
 * @param {HTMLElement} root
 * @param {{ ready: Promise<unknown>, onStart: () => void, onDex: () => void, onSettings: () => void }} o ready 가 끝나야 시작할 수 있다. 그 전에 시작 단추를 누르면 눌린 채로 기다린다
 * @returns {{ close: () => void }}
 */
export function openMain(root, o) {
  const canvas = /** @type {HTMLCanvasElement} */ (el('canvas', 'world')); canvas.setAttribute('aria-hidden', 'true');
  const got = canvas.getContext('2d');
  if (!got) throw new Error('이 브라우저에서는 그림을 그릴 수 없습니다');
  const ctx = got, fresh = !save.seen.intro;
  const logo = el('h1', 'logo'); logo.setAttribute('aria-label', '꼬꼬질라');
  const startBtn = button('primary start', fresh ? '시작하기' : '이어하기', async () => {
    sound.start(); sound.play('tap'); startBtn.disabled = true;
    // 인터넷이 느려서 금방 시작하지 못하면 단추에 알린다
    const late = setTimeout(() => { startBtn.textContent = '불러오는 중'; }, 300);
    await o.ready; clearTimeout(late); if (!closed) o.onStart();
  });
  const dexBtn = button('ghost', '도감', () => { sound.start(); sound.play('tap'); o.onDex(); });
  const setBtn = button('ghost', '설정', () => { sound.start(); sound.play('tap'); o.onSettings(); });
  root.replaceChildren(put(el('section', 'main-screen'), canvas, logo, put(el('div', 'main-row'), startBtn, dexBtn, setBtn)));

  // 마당에 나와 있는 것들. 수탉과 닭장은 뼈로 고른 모습 그대로다
  /** @type {Spot[]} */ const cast = [];
  /** @type {{ x: number, row: number, kind: string }[]} */ let eggs = [];
  if (fresh) {
    // opening.js 의 home() 이 이야기를 시작할 때 세우는 자리와 같다
    cast.push({ name: 'rooster.0.idle', x: 8.7, row: 0.55, left: true }, { name: 'chick.0.idle', x: 3.7, row: 0.15, hop: 0.22 }, { name: 'chick.0.idle', x: 7.0, row: 0.95, left: true, hop: 0.1 }, { name: 'fighter.0.idle', x: 12.0, row: 0.3, left: true });
    eggs = EGGS.map((e) => ({ x: e.x, row: 1.0, kind: e.kind }));
  } else {
    const mods = modsOf(save.owned);
    cast.push({ name: `rooster.${roosterMask(save.owned)}.idle`, x: 9.0, row: 0.5 });
    for (const breed of mods.breeds) for (const spot of YARD[breed]) cast.push({ name: `${breed}.${mods.form[breed]}.idle`, ...spot });
    eggs = SAVED.slice(0, winCount()).map((kind, i) => ({ x: -1.6 + i * 0.78, row: 1.0 + (i % 2) * 0.35, kind }));
  }
  const coop = fresh ? 0 : coopLook(save.owned);
  /** @type {Map<string, { canvas: HTMLCanvasElement, ax: number, ay: number }>} */ const pics = new Map();

  let W = 0, H = 0, s0 = 40, gy = 0, dpr = 1, closed = false, raf = 0, lastF = -1;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight; lastF = -1;
    if (!W || !H) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ({ s0, gy } = fitYard(W, H));
  }

  /** @param {number} clock 1초에 열두 번만 바뀌는 시각. 점토 인형은 한 장씩 찍은 것처럼 움직인다 */
  function paint(clock) {
    const s = s0 * FIRST_SHOT[1], k = s / px(), camX = keepInYard(FIRST_SHOT[0], s, W), idle = Math.floor(clock * 2.4);
    /** @type {{ row: number, fn: () => void }[]} */ const ops = [];
    const sx = (/** @type {number} */ x) => W / 2 + (x - camX) * s, sy = (/** @type {number} */ row, up = 0) => gy + (row * 0.38 + 0.12 - up) * s;
    /** 닭장과 닭. 그림자의 끝을 부드럽게 지운 그림을 한 번씩 만들어 두고 쓴다 @param {string} name @param {number} i @param {number} x @param {number} row @param {number} up @param {boolean} left */
    const actor = (name, i, x, row, up, left) => {
      const key = name + (i % Math.max(1, count(name))); let pic = pics.get(key);
      if (!pic) { const made = softShadow(name, i); if (!made) return; pics.set(key, pic = made); }
      const { canvas: im, ax, ay } = pic;
      ops.push({ row, fn: () => { ctx.save(); ctx.translate(sx(x), sy(row, up)); ctx.scale(left ? -k : k, k); ctx.drawImage(im, -ax, -ay); ctx.restore(); } });
    };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBg(ctx, 'yard', camX, s, gy, W, H);
    actor('coop.it', coop, 0, -0.05, 0, false);
    eggs.forEach((e, i) => ops.push({ row: e.row, fn: () => draw(ctx, `egg.${e.kind}.whole`, 0, sx(e.x), sy(e.row), k * 1.3, { rot: Math.sin(clock * 3 + i * 2) * 0.05 + 0.0001, lift: 15 }) }));
    cast.forEach((c, i) => actor(c.name, idle + i, c.x, c.row, c.hop ? Math.abs(Math.sin(clock * 5 + i)) * c.hop : 0, !!c.left));
    ops.sort((a, b) => a.row - b.row);
    for (const op of ops) op.fn();
  }
  /** @param {number} now */
  function tick(now) {
    if (closed) return;
    raf = requestAnimationFrame(tick);
    if (!W || !H) { resize(); if (!W || !H) return; }
    const f = Math.floor((now / 1000) * 12); if (f === lastF) return; lastF = f;
    paint(f / 12);
  }

  /** 엔터와 스페이스는 시작 단추를 누른다 @param {KeyboardEvent} e */
  function onKey(e) {
    if ((e.code !== 'Enter' && e.code !== 'Space') || e.repeat || startBtn.disabled || document.activeElement instanceof HTMLButtonElement) return;
    e.preventDefault(); startBtn.click();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', onKey);
  resize();
  raf = requestAnimationFrame(tick);
  return { close() { closed = true; cancelAnimationFrame(raf); window.removeEventListener('resize', resize); window.removeEventListener('keydown', onKey); } };
}
