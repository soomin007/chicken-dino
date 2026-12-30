// 게임을 실제 브라우저에 띄워 화면을 찍고, 오류와 글씨 겹침을 잰다.
//   node scripts/shot.mjs [장면 이름...]      장면 이름을 주지 않으면 모두 찍는다
//   SHOT_OUT=폴더 로 그림을 둘 곳을 바꾼다. 기본은 scripts/out/shots/
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { serve } from './serve.mjs';

const OUT = (process.env.SHOT_OUT ?? new URL('./out/shots/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1')).replace(/\\/g, '/').replace(/\/?$/, '/');
mkdirSync(OUT, { recursive: true });
const PORT = 4873, KEY = 'chicken-dino-demo-1';
const SIZES = { phone: [390, 844], small: [320, 640], wide: [844, 390], desk: [1440, 900] };
const seenAll = { intro: true, 'y-move': true, 'y-send': true, 'y-goal': true, 'y-peck': true, 'y-full': true, 'm-egg': true, 'm-crow': true, 'm-steal': true, 'm-rest': true, 'm-down': true, 'w-fat': true };

/**
 * 장면: 이름, 화면 크기, 미리 넣어 둘 저장, 주소 뒤에 붙일 것, 찍기 전에 할 일
 * @type {{ name: string, size: keyof typeof SIZES, save?: object, query?: string, run: (page: import('playwright').Page) => Promise<void> }[]}
 */
const SCENES = [
  { name: 'intro-phone', size: 'phone', run: async () => {} },
  { name: 'map-phone', size: 'phone', save: { wins: { yard: true }, bones: 3, seen: { intro: true } }, run: async () => {} },
  { name: 'map-desk', size: 'desk', save: { wins: { yard: true, mouth: true }, bones: 5, owned: { chickTail: true }, seen: { intro: true } }, run: async () => {} },
  { name: 'shop-phone', size: 'phone', save: { wins: { yard: true, mouth: true }, bones: 4, owned: { chickTail: true }, seen: { intro: true } }, run: async (p) => { await p.click('.shop-btn'); await p.waitForTimeout(900); } },
  { name: 'shop-small', size: 'small', save: { wins: { yard: true }, bones: 3, seen: { intro: true } }, run: async (p) => { await p.click('.shop-btn'); await p.waitForTimeout(900); } },
  { name: 'yard-start-desk', size: 'desk', save: { seen: { intro: true } }, run: async (p) => { await p.click('.room.open .primary'); await p.waitForSelector('.battle'); await p.waitForTimeout(4200); } },
  { name: 'yard-start-phone', size: 'phone', save: { seen: { intro: true } }, run: async (p) => { await p.click('.room.open .primary'); await p.waitForSelector('.battle'); await p.waitForTimeout(4200); } },
  { name: 'yard-fight-wide', size: 'wide', save: { seen: seenAll }, query: '?bot=full&speed=4', run: async (p) => { await p.click('.room.open .primary'); await p.waitForSelector('.battle'); await p.waitForTimeout(2600 + 7000); } },
  { name: 'mouth-fight-desk', size: 'desk', save: { wins: { yard: true }, owned: { chickTail: true }, seen: { ...seenAll, 'm-crow': false } }, query: '?bot=full&speed=4', run: async (p) => { await p.click('.room.open .primary'); await p.waitForSelector('.battle'); await p.waitForTimeout(2600 + 9000); } },
  { name: 'mouth-fight-phone', size: 'phone', save: { wins: { yard: true }, owned: { run: true }, seen: seenAll }, query: '?bot=full&speed=4', run: async (p) => { await p.click('.room.open .primary'); await p.waitForSelector('.battle'); await p.waitForTimeout(2600 + 12000); } },
  { name: 'worms-fight-wide', size: 'wide', save: { wins: { yard: true, mouth: true }, owned: { chickTail: true, fighterTail: true, hen: true }, seen: seenAll }, query: '?bot=full&speed=4', run: async (p) => { await p.click('.room.open .primary'); await p.waitForSelector('.battle'); await p.waitForTimeout(2600 + 11000); } },
  // 사람이 하는 조작이 실제 입력으로 되는지 본다
  { name: 'play-keys', size: 'desk', save: { seen: { intro: true } }, run: async (p) => {
    await p.click('.room.open .primary'); await p.waitForSelector('.battle'); await p.waitForTimeout(2900);
    await p.keyboard.down('ArrowRight'); await p.waitForTimeout(300); await p.keyboard.up('ArrowRight');
    await hintHas(p, '모이가 모이면');                       // 지렁이 밭에 서서 캤다
    await p.keyboard.press('Digit1'); await p.waitForTimeout(1200); await p.keyboard.press('Digit1');
    await hintHas(p, '오른쪽 끝의');                         // 병아리 두 마리를 보냈다
    await p.keyboard.press('Escape'); await p.waitForSelector('.battle .panel');   // 멈춤
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    if (await p.$('.battle .sheet:not([hidden])')) throw new Error('멈춤이 풀리지 않음');
  } },
  { name: 'play-touch', size: 'phone', save: { seen: { intro: true } }, run: async (p) => {
    await p.click('.room.open .primary'); await p.waitForSelector('.battle'); await p.waitForTimeout(2900);
    const box = await p.locator('.world').boundingBox(); if (!box) throw new Error('세상이 안 보임');
    await p.touchscreen.tap(box.x + box.width * 0.545, box.y + box.height * 0.8);   // 지렁이 밭이 있는 곳을 누른다
    await hintHas(p, '모이가 모이면');
    await p.locator('.bird').first().tap(); await p.waitForTimeout(1200); await p.locator('.bird').first().tap();
    await hintHas(p, '오른쪽 끝의');
    await p.locator('.mv-r').dispatchEvent('pointerdown', { pointerId: 7, bubbles: true }); await p.waitForTimeout(500);
    await p.locator('.mv-r').dispatchEvent('pointerup', { pointerId: 7, bubbles: true });
  } },
  { name: 'play-crow', size: 'wide', save: { wins: { yard: true }, seen: seenAll }, run: async (p) => {
    await p.click('.room.open .primary'); await p.waitForSelector('.battle'); await p.waitForTimeout(2900);
    if (!(await p.$('.crow.ready'))) throw new Error('울기 단추가 준비되지 않음');
    await p.locator('.crow').tap(); await p.waitForTimeout(700);
    if (await p.$('.crow.ready')) throw new Error('울었는데 단추가 그대로임');
  } },
  { name: 'win-phone', size: 'phone', save: { wins: {}, seen: seenAll }, query: '?bot=full&speed=8', run: async (p) => { await p.click('.room.open .primary'); await p.waitForSelector('.battle .panel', { timeout: 60000 }); await p.waitForTimeout(400); } },
];

/** 안내 문구에 이 말이 뜰 때까지 기다린다 @param {import('playwright').Page} p @param {string} text */
const hintHas = (p, text) => p.waitForFunction((t) => { const h = document.querySelector('.hint'); return !!h && !h.hasAttribute('hidden') && (h.textContent ?? '').includes(t); }, text, { timeout: 12000 });

/** 화면에 보이는 글씨 상자들이 서로 겹치거나 화면 밖으로 나갔는지 잰다 */
const measure = () => {
  const sel = '.bar, .mini, .hud .icon-btn, .lost, .hint, .card, .mv, .feed, .bird, .crow, .purse, .shop-btn, .map-head .icon-btn, .title, .room-text, .room-go, .panel h2, .panel p, .panel button, .gains li, .up-text, .up .buy, .up-state';
  const sheetOpen = !!document.querySelector('.sheet:not([hidden])');
  /** @type {{ e: Element, r: DOMRect }[]} */
  const boxes = [];
  for (const e of document.querySelectorAll(sel)) {
    if (!(e instanceof HTMLElement) || e.offsetParent === null) continue;
    if (sheetOpen !== !!e.closest('.sheet')) continue;
    const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    if (getComputedStyle(e).opacity === '0') continue;
    boxes.push({ e, r });
  }
  const out = [];
  const W = document.documentElement.clientWidth;
  const name = (/** @type {Element} */ e) => e.className + ':' + (e.textContent ?? '').trim().slice(0, 14);
  for (const { e, r } of boxes) { if (r.left < -0.5 || r.right > W + 0.5) out.push(`화면 밖: ${name(e)} ${Math.round(r.left)}~${Math.round(r.right)}`); }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j]; if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 1.5 && h > 1.5) out.push(`겹침: ${name(a.e)} 과 ${name(b.e)} (${Math.round(w)}x${Math.round(h)})`);
  }
  if (document.documentElement.scrollWidth > W + 1) out.push(`가로로 넘침: ${document.documentElement.scrollWidth} > ${W}`);
  return out;
};

const want = process.argv.slice(2);
const server = await serve(PORT);
const browser = await chromium.launch();
let bad = 0;
for (const sc of SCENES) {
  if (want.length && !want.some((w) => sc.name.startsWith(w))) continue;
  const [width, height] = SIZES[sc.size];
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: sc.size === 'desk' ? 1 : 2, hasTouch: sc.size !== 'desk', isMobile: sc.size !== 'desk' });
  const page = await ctx.newPage();
  /** @type {string[]} */ const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  if (sc.save) await page.addInitScript(([k, v]) => { if (!sessionStorage.getItem('put')) { localStorage.setItem(k, v); sessionStorage.setItem('put', '1'); } }, [KEY, JSON.stringify({ wins: {}, bones: 0, owned: {}, seen: {}, mute: true, runs: 0, ...sc.save })]);
  await page.goto(`http://127.0.0.1:${PORT}/${sc.query ?? ''}`);
  await page.waitForSelector('.map', { timeout: 20000 });
  await page.waitForTimeout(700);
  try { await sc.run(page); } catch (e) { errors.push('장면을 만들다 멈춤: ' + String(e).split('\n')[0]); }
  await page.screenshot({ path: `${OUT}${sc.name}.png` });
  const found = await page.evaluate(measure);
  const all = [...errors, ...found];
  console.log(all.length ? `[문제] ${sc.name}\n  ` + all.join('\n  ') : `[좋음] ${sc.name}`);
  bad += all.length;
  await ctx.close();
}
await browser.close(); server.close();
console.log(bad ? `문제 ${bad}건` : '모두 좋음');
process.exit(bad ? 1 : 0);
