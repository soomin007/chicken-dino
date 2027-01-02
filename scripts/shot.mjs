// 게임을 실제 브라우저에 띄워 화면을 찍고, 오류와 글씨 겹침을 잰다.
//   node scripts/shot.mjs [장면 이름...]      장면 이름을 주지 않으면 모두 찍는다
//   SHOT_OUT=폴더 로 그림을 둘 곳을 바꾼다. 기본은 scripts/out/shots/
//   SHOT_PORT=4899 로 포트를 바꾼다. 다른 세션이 함께 돌리고 있을 때 쓴다
// 게임은 가로 화면 하나만 쓴다. phone 은 폰을 세워 든 채라서 화면을 옆으로 돌려 그리는 경우이고, tall 은 세로로 긴 컴퓨터 창이다.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { serve } from './serve.mjs';
import { stale } from './glyphs.mjs';

const OUT = (process.env.SHOT_OUT ?? new URL('./out/shots/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1')).replace(/\\/g, '/').replace(/\/?$/, '/');
mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.SHOT_PORT ?? 4873), KEY = 'chicken-dino-demo-1';
const SIZES = { phone: [390, 844], wide: [844, 390], small: [667, 375], tiny: [568, 320], desk: [1440, 900], tall: [800, 900] };
const TOUCH = { phone: true, wide: true, small: true, tiny: true, desk: false, tall: false };
const seenAll = { intro: true, 'y-move': true, 'y-send': true, 'y-goal': true, 'y-peck': true, 'y-full': true, 'm-egg': true, 'm-crow': true, 'm-steal': true, 'm-rest': true, 'm-down': true, 'w-fat': true,
  'w-badger': true, 'w-eat': true, 's-coil': true, 's-gulp': true, 's-held': true, 'l-grow': true, 'f-bite': true, 'f-egg': true, 'b-many': true, 'h-boss': true, 'u-giant': true, 'u-polish': true, 'l-rush': true, 'l-look': true, 'l-keep': true };
/** 깊은 굴까지 간 사람의 저장. 이긴 굴의 수와 가진 것을 준다 @param {number} n @param {string[]} owned @param {object} [more] */
const far = (n, owned, more = {}) => ({ wins: Object.fromEntries(['yard', 'mouth', 'worms', 'snake', 'long', 'fox', 'badger', 'home'].slice(0, n).map((k) => [k, true])), owned: Object.fromEntries(owned.map((k) => [k, true])), seen: seenAll, ...more });
const KIT = ['chickTail', 'fighterTail', 'hen', 'run', 'giant', 'giantTail'], ALL = [...KIT, 'henTail', 'crowFar', 'dig', 'crowSoon', 'bin', 'trickle', 'sturdy', 'gate', 'polish', 'polishTail'];
/** 싸우는 동안 몇 번 찍어 둔다. 마지막 한 장은 장면의 이름으로 찍힌다 @param {import('playwright').Page} p @param {string} name @param {number[]} waits */
const snaps = async (p, name, waits) => { await p.click('.go'); await p.waitForSelector('.battle'); for (let i = 0; i < waits.length; i++) { await p.waitForTimeout(/** @type {number} */ (waits[i])); if (i < waits.length - 1) await p.screenshot({ path: `${OUT}${name}-${i + 1}.png` }); } };

/** 고른 굴로 싸우러 가서 처음 훑어 보이는 것이 끝날 때까지 기다린다 @param {import('playwright').Page} p @param {number} wait */
const fight = async (p, wait) => { await p.click('.go'); await p.waitForSelector('.battle'); await p.waitForTimeout(wait); };
/** 안내 문구에 이 말이 뜰 때까지 기다린다 @param {import('playwright').Page} p @param {string} text */
const hintHas = (p, text) => p.waitForFunction((t) => { const h = document.querySelector('.hint'); return !!h && !h.hasAttribute('hidden') && (h.textContent ?? '').includes(t); }, text, { timeout: 12000 });
/** 손가락으로 오른쪽 단추를 눌러 지렁이 밭까지 가고, 병아리를 보내고, 오른쪽 단추를 누르고 있어 본다 @param {import('playwright').Page} p */
const touchPlay = async (p) => {
  await fight(p, 2900);
  await p.waitForSelector('.card.gone');
  // 수탉은 7에 서 있고 첫 지렁이 밭은 9에 있다(너비 1.5). 1초에 6.4를 걸으니 0.3초만 누르고 있으면 밭 위에 선다
  await p.locator('.mv-r').dispatchEvent('pointerdown', { pointerId: 5, bubbles: true }); await p.waitForTimeout(300);
  await p.locator('.mv-r').dispatchEvent('pointerup', { pointerId: 5, bubbles: true });
  await hintHas(p, '모이가 모였으면');
  await p.locator('.bird').first().tap(); await p.waitForTimeout(1200); await p.locator('.bird').first().tap();
  await hintHas(p, '오른쪽 끝의');
  const before = await p.evaluate(() => document.querySelector('.mv-r')?.classList.contains('held'));
  await p.locator('.mv-r').dispatchEvent('pointerdown', { pointerId: 7, bubbles: true }); await p.waitForTimeout(400);
  const during = await p.evaluate(() => document.querySelector('.mv-r')?.classList.contains('held'));
  await p.locator('.mv-r').dispatchEvent('pointerup', { pointerId: 7, bubbles: true });
  if (before || !during) throw new Error('오른쪽 단추가 눌린 채로 있지 않음');
};

/**
 * 작은 지도를 손가락으로 누르고 끌어 본다. 화면만 움직이고, 그동안 다른 손가락이 수탉을 움직일 수 있고, 놓으면 수탉에게 돌아오는지 잰다. 주소에 ?dbg 가 있어야 한다.
 * @param {import('playwright').Page} p @param {string} name @param {boolean} [turned] 폰을 세워 들어 화면이 옆으로 누워 있는가
 */
const peekTouch = async (p, name, turned = false) => {
  await fight(p, 2900);
  const cdp = await p.context().newCDPSession(p);
  const now = () => p.evaluate(() => { const d = /** @type {any} */ (window).__dbg; return { cam: d.cam(), x: d.b.rooster.x, len: d.b.stage.length, held: !!document.querySelector('.mini.held') }; });
  const r = await p.locator('.mini').boundingBox(), m = await p.locator('.mv-r').boundingBox(); if (!r || !m) throw new Error('작은 지도가 안 보임');
  /** @param {number} f 지도의 왼쪽 끝에서 몇 할 되는 자리 */
  const on = (f) => (turned ? { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height * f), id: 1 } : { x: Math.round(r.x + r.width * f), y: Math.round(r.y + r.height / 2), id: 1 });
  const go = { x: Math.round(m.x + m.width / 2), y: Math.round(m.y + m.height / 2), id: 2 };
  /** @param {'touchStart'|'touchMove'|'touchEnd'} type @param {object[]} touchPoints @param {number} wait */
  const touch = async (type, touchPoints, wait) => { await cdp.send('Input.dispatchTouchEvent', /** @type {any} */ ({ type, touchPoints })); await p.waitForTimeout(wait); };
  const a = await now();
  await touch('touchStart', [on(0.6)], 500); const b = await now();
  const want = 0.6 * (a.len + 8) - 4; if (Math.abs(b.cam - want) > 1 || !b.held) throw new Error(`지도의 6할 자리를 눌렀는데 화면이 ${want.toFixed(1)} 이 아니라 ${b.cam.toFixed(1)} 을 비춤`);
  await touch('touchMove', [on(0.97)], 500); const c = await now(); if (c.cam < b.cam + 5) throw new Error('오른쪽으로 끌었는데 화면이 따라가지 않음');
  await p.screenshot({ path: `${OUT}${name}-far.png` });
  // 지도를 누른 채로 다른 손가락이 오른쪽 단추를 누른다. 수탉은 걷고 화면은 그대로 있어야 한다
  await touch('touchStart', [on(0.97), go], 700); const d = await now();
  if (d.x < c.x + 2) throw new Error('지도를 누르고 있으면 수탉이 움직이지 않음'); if (Math.abs(d.cam - c.cam) > 0.5) throw new Error('수탉이 걷자 둘러보던 화면이 따라 움직임');
  await touch('touchEnd', [on(0.97)], 100);
  await touch('touchMove', [on(0.02)], 600); const e = await now(); if (e.cam > d.cam - 10) throw new Error('왼쪽 끝으로 끌었는데 화면이 따라가지 않음');
  await touch('touchEnd', [], 1300); const f = await now();
  if (f.held || Math.abs(f.cam - f.x) > 6) throw new Error(`손을 뗐는데 화면이 수탉(${f.x.toFixed(1)})에게 돌아오지 않고 ${f.cam.toFixed(1)} 에 있음`);
};
/** 작은 지도로 둘러볼 수 있다는 안내를 띄운다. 닭 한 마리를 멀리 보내 놓고 시간을 당긴다 @param {import('playwright').Page} p */
const peekHint = async (p) => {
  await fight(p, 2900); await p.locator('.bird').first().dispatchEvent('pointerdown', { button: 0, bubbles: true }); await p.waitForTimeout(300);
  await p.evaluate(() => { const b = /** @type {any} */ (window).__dbg.b; b.t = 21; for (const u of b.units) if (u.side === 'us') u.x = b.rooster.x + 18; });
  await hintHas(p, '작은 지도를'); await p.waitForTimeout(700);
};

/**
 * 싸움에서 이런 개체가 나오는 순간마다 규칙을 멈추고, 화면을 그 개체에 맞춰 찍는다. 끝내 안 나온 것은 건너뛴다.
 * @param {import('playwright').Page} p @param {[string, string][]} list 그림 이름과, 개체 u 를 두고 따지는 조건 @param {number} [timeout]
 */
const states = async (p, list, timeout = 45000) => {
  await p.click('.go'); await p.waitForSelector('.battle');
  for (const [name, cond] of list) {
    try {
      await p.waitForFunction((c) => {
        const d = /** @type {any} */ (window).__dbg; if (!d || d.b.over) return false;
        const u = d.b.units.find((/** @type {any} */ x) => !x.gone && new Function('u', 'return ' + c)(x)); if (!u) return false;
        d.freeze = true; d.look = u.id; return true;
      }, cond, { timeout, polling: 16 });
    } catch { console.log(`  (${name} 은 나오지 않음)`); continue; }
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${OUT}st-${name}.png` });
    await p.evaluate(() => { const d = /** @type {any} */ (window).__dbg; d.freeze = false; d.look = null; });
  }
};

/**
 * 병아리들이 쏟아져 나오는 순간을 찍는다. 아무것도 하지 않는 프로그램을 세워 두고, 족제비 다섯 마리가 나오면 닭장 앞에 데려다 놓은 뒤 닭장의 체력을 절반으로 낮춘다.
 * @param {import('playwright').Page} p @param {string} name @param {number[]} times 장치가 켜진 뒤 찍을 때(밀리초). 마지막 한 장은 안내 팻말이 내려온 뒤 장면의 이름으로 찍힌다
 */
const rush = async (p, name, times) => {
  await p.click('.go'); await p.waitForSelector('.battle');
  await p.waitForFunction(() => { const d = /** @type {any} */ (window).__dbg; return !!d && d.b.units.filter((/** @type {any} */ u) => u.side === 'them' && !u.gone).length >= 5; }, null, { timeout: 60000, polling: 16 });
  await p.evaluate(() => {
    // 화면은 수탉을 따라가므로, 닭장 앞을 비추게 해서 닭장이 보이게 한다
    const d = /** @type {any} */ (window).__dbg, b = d.b; d.speed = 1; d.look = 'coop';
    b.units.filter((/** @type {any} */ u) => u.side === 'them' && !u.gone).forEach((/** @type {any} */ u, /** @type {number} */ i) => { u.x = b.coop.x + 3.4 + i * 1.1; });
    b.coop.hp = b.coop.max * 0.56;
  });
  await p.waitForTimeout(350);
  await p.screenshot({ path: `${OUT}${name}-before.jpg`, type: 'jpeg', quality: 82 });
  await p.evaluate(() => { const b = /** @type {any} */ (window).__dbg.b; b.coop.hp = b.coop.max * 0.5; });
  await p.waitForFunction(() => /** @type {any} */ (window).__dbg.b.rush.used, null, { timeout: 5000, polling: 16 });
  const t0 = Date.now();
  // 때를 놓치지 않게 빨리 찍히는 jpg 로 찍는다
  for (const ms of times) { await p.waitForTimeout(Math.max(0, ms - (Date.now() - t0))); await p.screenshot({ path: `${OUT}${name}-${ms}.jpg`, type: 'jpeg', quality: 82 }); }
  if (!(await p.evaluate(() => document.querySelector('.bar-mark')?.classList.contains('spent')))) throw new Error('닭장 막대의 병아리 표시가 그대로 남아 있음');
  await hintHas(p, '뛰쳐나왔어요');
  await p.waitForTimeout(700);
  // 팻말만 따로 찍어 둔다. 테두리가 끊어져 보이지 않는지 크게 확대해 볼 수 있다
  const r = await p.evaluate(() => { const q = /** @type {Element} */ (document.querySelector('.hint')).getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; });
  await p.screenshot({ path: `${OUT}${name}-sign.png`, clip: { x: Math.max(0, r.x - 14), y: Math.max(0, r.y - 20), width: r.w + 28, height: r.h + 44 } });
};

/**
 * 처음 이야기에서 찍어 볼 때. 이야기 속 장면의 이름(day, night, dawn, den, bone, title)과 그 장면이 시작된 뒤의 초로 적는다.
 * 장면의 길이를 바꿔도 같은 그림이 찍히게 하려는 것이다. 장면이 시작되는 때는 이야기가 알려 준다(game/src/opening.js 의 T).
 * @type {[string, number][]}
 */
const STORY = [['day', 1.2], ['day', 2.6], ['night', 1.3], ['night', 2.3], ['night', 3.7], ['dawn', 0.55], ['dawn', 1.3], ['dawn', 2.9], ['den', 1.4], ['den', 2.8], ['den', 3.7], ['den', 4.4],
  ['bone', 1.6], ['bone', 3.2], ['bone', 4.3], ['bone', 4.75], ['title', 0.25], ['title', 0.8], ['title', 1.9]];
/** 처음 이야기를 그때그때에 멈춰 세워 찍는다. 마지막 한 장은 장면의 이름으로 찍힌다 @param {import('playwright').Page} p @param {string} name @param {[string, number][]} times */
const story = async (p, name, times) => {
  for (let i = 0; i < times.length; i++) {
    const [scene, after] = /** @type {[string, number]} */ (times[i]);
    await p.evaluate(([k, d]) => { const st = /** @type {any} */ (window).__story; if (!(k in st.T)) throw new Error('이야기에 없는 장면: ' + k); st.seek(st.T[k] + d); }, /** @type {[string, number]} */ ([scene, after])); await p.waitForTimeout(450);
    if (i < times.length - 1) await p.screenshot({ path: `${OUT}${name}-${scene}-${String(after).replace('.', '_')}.png` });
  }
};

/** 지금 저장된 것 @param {import('playwright').Page} p @returns {Promise<any>} */
const saved = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), KEY);
/** 지금 화면에서 설정 창을 연다 @param {import('playwright').Page} p */
const openSet = async (p) => { await p.getByRole('button', { name: '설정', exact: true }).click(); await p.waitForSelector('.settings'); await p.waitForTimeout(500); };
/** 도감을 연다 @param {import('playwright').Page} p */
const openBook = async (p) => { await p.getByRole('button', { name: '도감', exact: true }).click(); await p.waitForSelector('.dex'); await p.waitForTimeout(500); };
/** 도감의 열 칸을 하나씩 집어 찍고, 쪽지의 글이 쪽지나 화면을 넘지 않는지 잰다 @param {import('playwright').Page} p @param {string} name */
const leaf = async (p, name) => {
  await openBook(p); const n = await p.locator('.dex .tile').count(), tall = new Set();
  for (let i = 0; i < n; i++) {
    await p.locator('.dex .tile').nth(i).tap(); await p.waitForTimeout(150); await p.screenshot({ path: `${OUT}${name}-${i}.png` });
    const bad = await p.evaluate(measure); if (await p.evaluate(() => { const d = document.querySelector('.dex-detail'), t = d?.lastElementChild; return !!d && !!t && t.getBoundingClientRect().bottom > d.getBoundingClientRect().bottom - 4; })) bad.push('글이 쪽지 아래로 넘침'); if (bad.length) throw new Error(`${i}번째 칸: ${bad[0]}`);
    tall.add(Math.round((await p.locator('.dex').boundingBox())?.height ?? 0));
  }
  if (tall.size > 1) throw new Error('집는 것마다 널판의 키가 달라짐: ' + [...tall].join(', '));
};

/**
 * 장면: 이름, 화면 크기, 미리 넣어 둘 저장, 주소 뒤에 붙일 것, 찍기 전에 할 일.
 * 저장을 넣어 둔 장면은 메인 화면에서 이어하기를 눌러 지도까지 간 다음에 할 일을 한다. main 이 참이면 메인 화면에 그대로 있는다.
 * @type {{ name: string, size: keyof typeof SIZES, save?: object, query?: string, main?: boolean, run: (page: import('playwright').Page) => Promise<void> }[]}
 */
const SCENES = [
  // 메인 화면. 처음 온 사람, 조금 한 사람, 다 키운 사람
  { name: 'main-new-wide', size: 'wide', main: true, run: async (p) => { await p.waitForTimeout(600); } },
  { name: 'main-new-tiny', size: 'tiny', main: true, run: async (p) => { await p.waitForTimeout(600); } },
  { name: 'main-new-desk', size: 'desk', main: true, run: async (p) => { await p.waitForTimeout(600); } },
  { name: 'main-mid-wide', size: 'wide', main: true, save: far(3, ['chickTail', 'hen', 'run'], { bones: 2 }), run: async (p) => { await p.waitForTimeout(900); } },
  { name: 'main-mid-tall', size: 'tall', main: true, save: far(2, ['crowFar'], { bones: 2 }), run: async (p) => { await p.waitForTimeout(900); } },
  { name: 'main-full-wide', size: 'wide', main: true, save: far(8, ALL), run: async (p) => { await p.waitForTimeout(900); } },
  { name: 'main-full-tiny', size: 'tiny', main: true, save: far(8, ALL), run: async (p) => { await p.waitForTimeout(900); } },
  { name: 'main-full-desk', size: 'desk', main: true, save: far(8, ALL), run: async (p) => { await p.waitForTimeout(900); } },
  { name: 'main-full-phone', size: 'phone', main: true, save: far(8, ALL), run: async (p) => { await p.waitForTimeout(900); } },
  // 처음 이야기의 장면들. 그때에 멈춰 세워 놓고 찍는다
  { name: 'story-wide', size: 'wide', query: '?story=1.2', run: (p) => story(p, 'story-wide', STORY) },
  { name: 'story-tiny', size: 'tiny', query: '?story=1.2', run: (p) => story(p, 'story-tiny', [['night', 2.3], ['den', 3.7], ['bone', 1.6], ['title', 0.25], ['title', 1.9]]) },
  { name: 'story-phone', size: 'phone', query: '?story=1.2', run: (p) => story(p, 'story-phone', [['dawn', 1.3], ['bone', 1.6], ['title', 1.9]]) },
  { name: 'story-desk', size: 'desk', query: '?story=1.2', run: (p) => story(p, 'story-desk', [['day', 2.6], ['night', 3.7], ['bone', 1.6], ['title', 0.25], ['title', 1.9]]) },
  // 메인 화면에서 시작해 이야기를 끝까지 듣고 지도로 나간다. 이야기의 첫 순간이 메인 화면과 이어지는지도 찍어 둔다
  { name: 'story-end-wide', size: 'wide', query: '?speed=6', main: true, run: async (p) => {
    await p.locator('.start').tap(); await p.waitForSelector('.opening'); await p.screenshot({ path: `${OUT}story-end-wide-0.png` }); await p.waitForSelector('.logo.slam', { timeout: 15000 }); await p.waitForTimeout(1300);
    await p.screenshot({ path: `${OUT}story-end-wide-1.png` });
    await p.locator('.tale-row .primary:not([hidden])').tap(); await p.waitForSelector('.map'); await p.waitForTimeout(700);
    if (!(await p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').seen?.intro, KEY))) throw new Error('이야기를 들었다는 것이 저장되지 않음');
  } },
  // 건너뛰면 바로 지도로 간다. 지도에서 연 설정으로 다시 볼 수 있고, 다 보거나 건너뛰면 지도로 돌아온다
  { name: 'story-skip-tiny', size: 'tiny', main: true, run: async (p) => {
    await p.locator('.start').tap(); await p.locator('.skip').tap(); await p.waitForSelector('.map'); await p.waitForTimeout(500);
    await p.getByRole('button', { name: '설정' }).tap(); await p.getByRole('button', { name: '이야기 다시 보기' }).tap(); await p.waitForSelector('.opening'); await p.waitForTimeout(1500);
    await p.screenshot({ path: `${OUT}story-skip-tiny-1.png` });
    await p.locator('.skip').tap(); await p.waitForSelector('.map'); await p.waitForTimeout(700);
  } },
  { name: 'map-wide', size: 'wide', save: { wins: { yard: true }, bones: 3, seen: { intro: true } }, run: async () => {} },
  // 끌어서 옆의 굴로 넘긴다. 못 가는 굴은 보기만 하고, 되찾은 굴로 돌아가면 수탉이 달려간다
  { name: 'map-swipe', size: 'wide', save: { wins: { yard: true }, bones: 3, seen: { intro: true } }, run: async (p) => {
    /** @param {number} from @param {number} to */
    const drag = async (from, to) => {
      const b = await p.locator('.map-view').boundingBox(); if (!b) throw new Error('지도가 안 보임');
      const y = b.y + b.height * 0.45;
      await p.mouse.move(b.x + b.width * from, y); await p.mouse.down(); await p.mouse.move(b.x + b.width * to, y, { steps: 6 }); await p.mouse.up();
    };
    await drag(0.7, 0.3); await p.waitForTimeout(600);
    if ((await p.locator('.brief h2').textContent()) !== '지렁이 굴') throw new Error('끌어서 다음 굴로 넘어가지 않음');
    await drag(0.3, 0.7); await p.waitForTimeout(500); await drag(0.3, 0.7); await p.waitForTimeout(430);
    if ((await p.locator('.brief h2').textContent()) !== '농장 마당') throw new Error('끌어서 앞의 굴로 돌아가지 않음');
  } },
  // 통로 한가운데까지 끌어다 놓고 본다. 굴과 통로와 다음 굴이 끊김 없이 이어져야 한다
  ...[['map-hall', 1, 0.5], ['map-hall-two', 2, 0.5]].map(([name, won, far]) => ({ name, size: 'wide', save: { wins: won === 1 ? { yard: true } : { yard: true, mouth: true }, bones: 3, seen: { intro: true } }, run: async (p) => {
    const b = await p.locator('.map-view').boundingBox(); if (!b) throw new Error('지도가 안 보임');
    await p.mouse.move(b.x + 120, b.y + 190); await p.mouse.down(); await p.mouse.move(b.x + 120 + b.width * 0.92 * Number(far), b.y + 190, { steps: 6 }); await p.waitForTimeout(300);
  } })),
  { name: 'map-phone', size: 'phone', save: { seen: { intro: true } }, run: async (p) => { for (let i = 0; i < 8; i++) { await p.locator('.turn.next').tap(); await p.waitForTimeout(250); } await p.waitForTimeout(700); if ((await p.locator('.brief h2').textContent()) !== '더 깊은 굴') throw new Error('단추로 맨 끝 굴까지 넘어가지 않음'); } },
  { name: 'map-desk', size: 'desk', save: { wins: { yard: true, mouth: true }, bones: 5, owned: { chickTail: true }, seen: { intro: true } }, run: async () => {} },
  { name: 'map-tall', size: 'tall', save: { wins: { yard: true, mouth: true, worms: true }, bones: 9, owned: { chickTail: true, hen: true }, seen: { intro: true } }, run: async () => {} },
  // 설정 창. 메인 화면, 지도, 싸움의 멈춤 화면에서 연다
  { name: 'set-main-wide', size: 'wide', main: true, save: far(3, ['chickTail', 'hen', 'run'], { bones: 2 }), run: async (p) => { await openSet(p); } },
  { name: 'set-new-tiny', size: 'tiny', main: true, run: async (p) => {
    await openSet(p); if (await p.getByRole('button', { name: '처음부터 다시 하기' }).count()) throw new Error('처음 온 사람에게 지울 것이 있는 것처럼 보임');
  } },
  { name: 'set-map-wide', size: 'wide', save: { wins: { yard: true }, bones: 3, seen: { intro: true } }, run: async (p) => { await openSet(p); } },
  { name: 'set-map-tiny', size: 'tiny', save: { wins: { yard: true }, bones: 3, seen: { intro: true }, mute: false }, run: async (p) => { await openSet(p); } },
  { name: 'set-map-desk', size: 'desk', save: { wins: { yard: true }, bones: 3, seen: { intro: true }, mute: false, vol: { music: 2, sfx: 10, voice: 0 }, shake: false }, run: async (p) => { await openSet(p); } },
  { name: 'set-map-tall', size: 'tall', save: { seen: { intro: true }, mute: false }, run: async (p) => { await openSet(p); } },
  { name: 'set-sure-tiny', size: 'tiny', save: { wins: { yard: true }, bones: 2, seen: { intro: true } }, run: async (p) => { await openSet(p); await p.getByRole('button', { name: '처음부터 다시 하기' }).tap(); await p.waitForTimeout(300); } },
  // 처음부터 다시 하면 메인 화면으로 돌아가고, 한 것은 지워지지만 설정은 남는다
  { name: 'set-reset-wide', size: 'wide', save: far(3, ['hen'], { bones: 2, vol: { music: 3, sfx: 7, voice: 7 } }), run: async (p) => {
    await openSet(p); await p.getByRole('button', { name: '처음부터 다시 하기' }).tap(); await p.getByRole('button', { name: '지우려면 한 번 더 눌러요' }).tap();
    await p.waitForSelector('.main-screen'); await p.waitForTimeout(800);
    const kept = await saved(p); if (Object.keys(kept.wins).length || Object.keys(kept.owned).length) throw new Error('한 것이 지워지지 않음'); if (kept.vol.music !== 3) throw new Error('설정까지 지워짐');
    if (!(await p.getByRole('button', { name: '시작하기' }).count())) throw new Error('처음 온 사람의 메인 화면이 아님');
  } },
  { name: 'set-home-tiny', size: 'tiny', save: far(4, ['hen', 'run'], { bones: 2 }), run: async (p) => {
    await openSet(p); await p.getByRole('button', { name: '메인 화면으로' }).tap(); await p.waitForSelector('.main-screen'); await p.waitForTimeout(800);
    if (!(await p.getByRole('button', { name: '이어하기' }).count())) throw new Error('이어하기 단추가 없음');
  } },
  // 싸움을 멈추고 설정을 연 모습
  { name: 'set-fight-tiny', size: 'tiny', save: { seen: seenAll, mute: false }, run: async (p) => { await fight(p, 2900); await p.locator('.hud .icon-btn').tap(); await p.waitForSelector('.battle .panel'); await openSet(p); } },
  // Esc 는 크레딧에서 설정으로, 설정에서 멈춤 화면으로, 멈춤 화면에서 싸움으로 한 번에 하나씩 돌아온다
  { name: 'set-fight-back', size: 'desk', save: { seen: seenAll }, run: async (p) => {
    const set = p.getByRole('button', { name: '설정', exact: true });
    await fight(p, 3200); await p.keyboard.press('Escape'); await p.waitForSelector('.battle .panel'); await openSet(p);
    await p.click('.set-credit'); await p.waitForSelector('.credits'); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    if (!(await p.locator('.settings').count())) throw new Error('크레딧에서 Esc 를 누르니 설정으로 돌아오지 않음');
    await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    if (await p.locator('.settings').count()) throw new Error('Esc 로 설정이 닫히지 않음'); if (!(await set.isVisible())) throw new Error('멈춤 화면으로 돌아오지 않음');
    await p.keyboard.press('Escape'); await p.waitForTimeout(600); if (await set.isVisible()) throw new Error('싸움을 이어 가지 않음');
  } },
  // 폰을 세워 든 화면에서 알을 손가락으로 끈다. 화면이 옆으로 돌아가 있어도 손가락을 따라와야 하고, 꺼 둔 소리가 켜지고, 새로 열어도 남아 있어야 한다
  { name: 'set-drag-phone', size: 'phone', save: { seen: { intro: true } }, run: async (p) => {
    await openSet(p);
    const cdp = await p.context().newCDPSession(p), b = await p.locator('.groove').first().boundingBox(); if (!b) throw new Error('홈이 안 보임');
    /** 홈의 왼쪽 끝이 0, 오른쪽 끝이 1. 화면이 돌아가 있어서 왼쪽 끝이 위쪽이다 @param {number} v */
    const spot = (v) => [{ x: b.x + b.width / 2, y: b.y + b.height * v, id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: spot(0.7) });
    for (let v = 0.65; v >= 0.249; v -= 0.05) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: spot(v) }); await p.waitForTimeout(30); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(200);
    const music = p.getByRole('slider', { name: '배경음악 크기' }); if ((await music.inputValue()) !== '2') throw new Error('끌어 놓은 눈금이 2가 아니라 ' + (await music.inputValue()));
    if (!(await p.getByRole('switch', { name: '전체 소리' }).isChecked())) throw new Error('꺼 둔 소리가 켜지지 않음');
    await p.reload(); await p.waitForSelector('.main-screen'); await openSet(p);
    if ((await music.inputValue()) !== '2') throw new Error('새로 열면 크기가 남아 있지 않음');
  } },
  // 글쇠로도 바꿀 수 있다
  { name: 'set-keys-desk', size: 'desk', save: { seen: { intro: true }, mute: false }, run: async (p) => {
    await openSet(p); await p.getByRole('slider', { name: '효과음 크기' }).focus(); for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowLeft');
    await p.getByRole('switch', { name: '화면 흔들림' }).focus(); await p.keyboard.press('Space'); await p.waitForTimeout(300);
    const kept = await saved(p); if (kept.vol.sfx !== 4 || kept.shake !== false) throw new Error('글쇠로 바꾼 것이 저장되지 않음: ' + JSON.stringify([kept.vol, kept.shake]));
  } },
  { name: 'credits-wide', size: 'wide', save: { wins: { yard: true }, bones: 3, seen: { intro: true } }, run: async (p) => { await openSet(p); await p.locator('.set-credit').tap(); await p.waitForTimeout(500); } },
  { name: 'credits-tiny', size: 'tiny', save: { seen: { intro: true } }, run: async (p) => { await openSet(p); await p.locator('.set-credit').tap(); await p.waitForTimeout(500); } },
  { name: 'credits-desk', size: 'desk', save: { wins: { yard: true, mouth: true }, bones: 5, seen: { intro: true } }, run: async (p) => { await openSet(p); await p.click('.set-credit'); await p.waitForTimeout(500); } },
  // 도감. 처음 온 사람(거의 다 그림자), 조금 한 사람, 다 만난 사람, 싸우다 멈춘 화면에서 연 것
  { name: 'dex-new-tiny', size: 'tiny', main: true, run: async (p) => { await openBook(p); await p.locator('.dex .tile').nth(8).tap(); await p.waitForTimeout(300); } },
  { name: 'dex-mid-wide', size: 'wide', main: true, save: far(3, ['chickTail', 'hen', 'run'], { bones: 2 }), run: async (p) => { await openBook(p); if ((await p.locator('.dex .tile.unmet').count()) !== 5) throw new Error('세 판을 이겼으면 그림자가 다섯이어야 함'); await p.locator('.dex .tile').nth(3).tap(); await p.waitForTimeout(300); } },
  { name: 'dex-all-tiny', size: 'tiny', main: true, save: far(8, ALL), run: (p) => leaf(p, 'dex-all-tiny') },
  { name: 'dex-all-wide', size: 'wide', main: true, save: far(8, ALL), run: (p) => leaf(p, 'dex-all-wide') },
  { name: 'dex-all-desk', size: 'desk', main: true, save: far(8, ALL), run: async (p) => { await openBook(p); await p.locator('.dex .tile').nth(7).click(); await p.waitForTimeout(300); } },
  { name: 'dex-all-tall', size: 'tall', main: true, save: far(8, ALL), run: async (p) => { await openBook(p); await p.locator('.dex .tile').nth(9).click(); await p.waitForTimeout(300); } },
  { name: 'dex-all-phone', size: 'phone', main: true, save: far(8, ALL), run: async (p) => { await openBook(p); } },
  // 구렁이를 처음 만난 싸움을 멈추고 연다. 구렁이가 펼쳐져 있어야 하고, Esc 를 누르면 도감만 닫히고 멈춤 화면으로 돌아와야 한다
  { name: 'dex-fight-desk', size: 'desk', save: far(3, ['chickTail', 'fighterTail']), query: '?bot=full&speed=4', run: async (p) => {
    await p.click('.go'); await p.waitForFunction(() => /** @type {any} */ (window).__dbg?.b.units.some((/** @type {any} */ u) => u.kind === 'snake'), null, { timeout: 30000 });
    await p.click('.hud .icon-btn'); await openBook(p);
    if (!((await p.textContent('.dex-detail h3')) ?? '').includes('구렁이')) throw new Error('싸움터에 나온 구렁이가 펼쳐져 있지 않음');
    if (!(await saved(p)).met?.snake) throw new Error('만난 천적이 저장되지 않음');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    if (await p.locator('.dex').count()) throw new Error('Esc 로 도감이 닫히지 않음'); if (!(await p.locator('.result-title').isVisible())) throw new Error('멈춤 화면으로 돌아오지 않음');
    await openBook(p);
  } },
  // 알을 처음 빼앗겼을 때의 안내와, 빼앗긴 알 옆의 뼈
  { name: 'keep-tiny', size: 'tiny', save: far(1, ['chickTail'], { seen: { ...seenAll, 'l-keep': false } }), query: '?dbg', run: async (p) => { await fight(p, 2900); await p.evaluate(() => { const b = /** @type {any} */ (window).__dbg.b; b.lost = 2; b.woken = 3; }); await hintHas(p, '알을 빼앗겼어요'); await p.waitForTimeout(700); if ((await p.locator('.hopes .faded').count()) !== 1) throw new Error('다섯 가운데 둘을 빼앗겼으면 뼈 하나가 바래야 함'); } },
  // 알을 많이 빼앗기고 이긴 화면과, 다시 이겨서 마저 받은 화면
  { name: 'keep-none-tiny', size: 'tiny', save: far(5, ALL, { wins: { yard: true, mouth: true, worms: true } }), query: '?dbg&speed=2', run: async (p) => { await fight(p, 2900); await p.evaluate(() => { const b = /** @type {any} */ (window).__dbg.b; b.lost = 12; b.woken = 7; b.den.hp = 0; }); await p.waitForSelector('.battle .panel'); await p.waitForTimeout(700); const s = await saved(p); if (s.bones !== 3 || s.kept.snake !== 0) throw new Error(`뼈 3개, 지킨 뼈 0 이어야 하는데 ${s.bones}, ${s.kept.snake}`); } },
  { name: 'keep-rest-wide', size: 'wide', save: far(8, ALL, { kept: { home: 1 } }), query: '?dbg', run: async (p) => { await fight(p, 2900); await p.evaluate(() => { const b = /** @type {any} */ (window).__dbg.b; b.lost = 7; b.woken = 70; b.den.hp = 0; }); await p.waitForSelector('.battle .panel'); await p.waitForTimeout(700); const s = await saved(p); if (s.bones !== 2 || s.kept.home !== 2) throw new Error(`뼈 2개, 지킨 뼈 2 여야 하는데 ${s.bones}, ${s.kept.home}`); } },
  { name: 'shop-wide', size: 'wide', save: { wins: { yard: true, mouth: true }, bones: 4, owned: { chickTail: true }, seen: { intro: true } }, run: async (p) => { await p.click('.shop-btn'); await p.waitForTimeout(900); } },
  { name: 'shop-tiny', size: 'tiny', save: { wins: { yard: true }, bones: 2, seen: { intro: true } }, run: async (p) => { await p.click('.shop-btn'); await p.waitForTimeout(900); await p.locator('.tile').nth(1).tap(); await p.waitForTimeout(600); } },
  { name: 'shop-desk', size: 'desk', save: { wins: { yard: true, mouth: true, worms: true }, bones: 6, owned: { chickTail: true, run: true }, seen: { intro: true } }, run: async (p) => { await p.click('.shop-btn'); await p.waitForTimeout(900); await p.click('.tile.can'); await p.click('.buy'); await p.waitForTimeout(300); } },
  { name: 'yard-start-desk', size: 'desk', save: { seen: { intro: true } }, run: (p) => fight(p, 4200) },
  { name: 'yard-start-small', size: 'small', save: { seen: { intro: true } }, run: (p) => fight(p, 4200) },
  { name: 'yard-fight-wide', size: 'wide', save: { seen: seenAll }, query: '?bot=full&speed=4', run: (p) => fight(p, 2600 + 7000) },
  { name: 'mouth-fight-desk', size: 'desk', save: { wins: { yard: true }, owned: { chickTail: true }, seen: { ...seenAll, 'm-crow': false } }, query: '?bot=full&speed=4', run: (p) => fight(p, 2600 + 9000) },
  { name: 'mouth-fight-phone', size: 'phone', save: { wins: { yard: true }, owned: { run: true }, seen: seenAll }, query: '?bot=full&speed=4', run: (p) => fight(p, 2600 + 8000) },
  { name: 'worms-fight-tiny', size: 'tiny', save: { wins: { yard: true, mouth: true }, owned: { chickTail: true, fighterTail: true, hen: true }, seen: seenAll }, query: '?bot=full&speed=4', run: (p) => fight(p, 2600 + 9000) },
  // 깊은 굴: 지도의 쪽지, 가득 찬 닭장, 새 천적이 나오는 싸움
  { name: 'map-fox', size: 'wide', save: far(5, KIT, { bones: 6 }), run: async () => {} },
  { name: 'map-home-tiny', size: 'tiny', save: far(7, KIT, { bones: 2 }), run: async () => {} },
  { name: 'map-end-desk', size: 'desk', save: far(8, ALL, { bones: 3 }), run: async (p) => { await p.click('.turn.next'); await p.waitForTimeout(900); if ((await p.locator('.brief h2').textContent()) !== '더 깊은 굴') throw new Error('맨 끝의 굴이 안 나옴'); } },
  { name: 'shop-full-wide', size: 'wide', save: far(7, KIT, { bones: 9 }), run: async (p) => { await p.click('.shop-btn'); await p.waitForTimeout(900); } },
  { name: 'shop-full-tiny', size: 'tiny', save: far(8, ALL, { bones: 1 }), run: async (p) => { await p.click('.shop-btn'); await p.waitForTimeout(900); } },
  { name: 'worms-badger-wide', size: 'wide', save: far(2, ['chickTail'], { seen: { ...seenAll, 'w-badger': false } }), query: '?bot=full&speed=4', run: (p) => snaps(p, 'worms-badger-wide', [2600 + 5600, 2400]) },
  { name: 'snake-fight-wide', size: 'wide', save: far(3, ['chickTail', 'fighterTail'], { seen: { ...seenAll, 's-coil': false } }), query: '?bot=full&speed=4&look=snake', run: (p) => snaps(p, 'snake-fight-wide', [2600 + 3600, 1000, 2400, 1500]) },
  { name: 'long-fight-desk', size: 'desk', save: far(4, KIT, { seen: { ...seenAll, 'l-grow': false } }), query: '?bot=full&speed=4', run: (p) => snaps(p, 'long-fight-desk', [2600 + 1500, 8000]) },
  { name: 'fox-fight-wide', size: 'wide', save: far(5, KIT), query: '?bot=full&speed=4&look=fox', run: (p) => snaps(p, 'fox-fight-wide', [2600 + 3000, 1000, 2400, 1400]) },
  { name: 'badger-fight-small', size: 'small', save: far(6, [...KIT, 'polish', 'polishTail']), query: '?bot=full&speed=4&look=badger', run: (p) => snaps(p, 'badger-fight-small', [2600 + 2400, 1500, 4000]) },
  { name: 'home-fight-wide', size: 'wide', save: far(7, ALL), query: '?bot=full&speed=6&look=boss', run: (p) => snaps(p, 'home-fight-wide', [2600 + 2000, 9000, 6000]) },
  { name: 'home-win-wide', size: 'wide', save: far(7, ALL), query: '?bot=full&speed=8', run: async (p) => { await p.click('.go'); await p.waitForSelector('.battle .panel', { timeout: 120000 }); await p.waitForTimeout(400); } },
  // 잠깐 스쳐 가는 몸짓을 그 순간에 멈춰 세우고 찍는다
  { name: 'st-snake', size: 'wide', save: far(3, ['chickTail']), query: '?bot=full&speed=3', run: (p) => states(p, [['coil', "u.state === 'coil'"], ['gulp', "u.kind === 'snake' && u.state === 'gulp'"], ['full', "u.kind === 'snake' && u.belly.length > 0 && u.state === 'walk'"], ['snakehit', "u.kind === 'snake' && u.state === 'hit' && u.st > 0.4"]]) },
  { name: 'st-fox', size: 'wide', save: far(5, KIT), query: '?bot=full&speed=3', run: (p) => states(p, [['foxhit', "u.kind === 'fox' && u.state === 'hit' && u.st > 0.6"], ['foxeat', "u.kind === 'fox' && u.state === 'eat'"], ['reel', "u.side === 'them' && u.state === 'reel' && u.st > 0.1 && u.push > 4"]]) },
  { name: 'st-badger', size: 'wide', save: far(6, [...KIT, 'polish', 'polishTail']), query: '?bot=full&speed=3', run: (p) => states(p, [['badgereat', "u.kind === 'badger' && u.state === 'eat'"], ['swipe', "u.kind === 'badger' && u.state === 'hit' && u.st > 0.7"], ['dash', "u.state === 'dash'"], ['dizzy', "u.state === 'dizzy'"], ['whip', "u.kind === 'giant' && u.state === 'hit' && u.st > 0.7"]]) },
  { name: 'st-kick', size: 'wide', save: far(1, []), query: '?bot=full&speed=1', run: (p) => states(p, [['kick-a', "u.kind === 'fighter' && u.state === 'hit' && u.st > 0.18 && u.st < 0.3"], ['kick-b', "u.kind === 'fighter' && u.state === 'hit' && u.st > 0.49 && u.st < 0.6"], ['kick-c', "u.kind === 'fighter' && u.state === 'hit' && u.st > 0.8"]], 60000) },
  { name: 'st-spin', size: 'wide', save: far(2, ['fighterTail']), query: '?bot=full&speed=1', run: (p) => states(p, [['spin-b', "u.kind === 'fighter' && u.state === 'hit' && u.st > 0.49 && u.st < 0.6"], ['spin-c', "u.kind === 'fighter' && u.state === 'hit' && u.st > 0.74 && u.st < 0.86"]], 60000) },
  { name: 'st-home', size: 'wide', save: far(7, ALL), query: '?bot=full&speed=4', run: (p) => states(p, [['boss', "u.kind === 'boss' && u.state === 'hit' && u.st > 0.6"], ['bosshurt', "u.kind === 'boss' && u.hp < u.max * 0.6"]], 90000) },
  // 사람이 하는 조작이 실제 입력으로 되는지 본다
  { name: 'play-keys', size: 'desk', save: { seen: { intro: true } }, run: async (p) => {
    await fight(p, 2900);
    await p.keyboard.down('ArrowRight'); await p.waitForTimeout(300); await p.keyboard.up('ArrowRight');
    await hintHas(p, '모이가 모였으면');                       // 지렁이 밭에 서서 캤다
    await p.keyboard.press('Digit1'); await p.waitForTimeout(1200); await p.keyboard.press('Digit1');
    await hintHas(p, '오른쪽 끝의');                         // 병아리 두 마리를 보냈다
    await p.keyboard.press('Escape'); await p.waitForSelector('.battle .panel');   // 멈춤
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    if (await p.$('.battle .sheet:not([hidden])')) throw new Error('멈춤이 풀리지 않음');
  } },
  { name: 'play-touch-phone', size: 'phone', save: { seen: { intro: true } }, run: touchPlay },
  { name: 'play-touch-wide', size: 'wide', save: { seen: { intro: true } }, run: touchPlay },
  // 오른쪽 단추를 누른 채로 다른 손가락이 병아리를 보낸다
  { name: 'play-multi', size: 'wide', save: { seen: seenAll }, run: async (p) => {
    await fight(p, 2900);
    const cdp = await p.context().newCDPSession(p);
    /** @param {string} sel */
    const mid = async (sel) => { const r = await p.locator(sel).first().boundingBox(); if (!r) throw new Error(sel + ' 가 안 보임'); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; };
    const a = await mid('.mv-r'), c = await mid('.bird');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...a, id: 1 }] });
    await p.waitForTimeout(150);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...a, id: 1 }, { ...c, id: 2 }] });
    await p.waitForTimeout(200);
    const got = await p.evaluate(() => ({ held: !!document.querySelector('.mv-r.held'), sent: !document.querySelector('.bird')?.classList.contains('ready') }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.waitForTimeout(100);
    if (await p.$('.mv-r.held')) throw new Error('손가락을 다 뗐는데 오른쪽 단추가 눌린 채로 있음');
    if (!got.held) throw new Error('다른 손가락이 닿자 오른쪽 단추가 풀림');
    if (!got.sent) throw new Error('오른쪽 단추를 누른 채로는 병아리가 나가지 않음');
  } },
  // 작은 지도를 누르고 끌면 화면만 둘러보고, 놓으면 수탉에게 돌아온다
  { name: 'peek-wide', size: 'wide', save: far(4, KIT), query: '?dbg', run: (p) => peekTouch(p, 'peek-wide') },
  { name: 'peek-phone', size: 'phone', save: far(1, []), query: '?dbg', run: (p) => peekTouch(p, 'peek-phone', true) },
  { name: 'peek-desk', size: 'desk', save: far(4, KIT), query: '?dbg', run: async (p) => {
    await fight(p, 2900);
    const r = await p.locator('.mini').boundingBox(), cam = () => p.evaluate(() => { const d = /** @type {any} */ (window).__dbg; return [d.cam(), d.b.rooster.x]; }); if (!r) throw new Error('작은 지도가 안 보임');
    await p.mouse.move(r.x + r.width * 0.3, r.y + r.height / 2); await p.mouse.down(); await p.mouse.move(r.x + r.width * 0.75, r.y + r.height / 2, { steps: 8 }); await p.waitForTimeout(500);
    const [far1] = await cam(); await p.screenshot({ path: `${OUT}peek-desk-far.png` });
    // 누른 채로 멈추면 둘러보기가 끝나야 한다. 이어서 싸울 때 화면이 엉뚱한 곳에 있으면 안 된다
    await p.keyboard.press('Escape'); await p.waitForSelector('.battle .panel'); if (await p.$('.mini.held')) throw new Error('멈췄는데 지도가 눌린 채로 있음');
    await p.keyboard.press('Escape'); await p.mouse.up(); await p.waitForTimeout(1300);
    const [back, x] = await cam(); if (far1 < 40) throw new Error('마우스로 끌었는데 화면이 따라가지 않음: ' + far1.toFixed(1)); if (Math.abs(back - x) > 6) throw new Error('화면이 수탉에게 돌아오지 않음: ' + back.toFixed(1));
  } },
  { name: 'peek-hint-tiny', size: 'tiny', save: { seen: { ...seenAll, 'l-look': false } }, query: '?dbg', run: peekHint },
  { name: 'peek-hint-desk', size: 'desk', save: { seen: { ...seenAll, 'l-look': false } }, query: '?dbg', run: peekHint },
  { name: 'play-crow', size: 'wide', save: { wins: { yard: true }, seen: seenAll }, run: async (p) => {
    await fight(p, 2900);
    if (!(await p.$('.crow.ready'))) throw new Error('울기 단추가 준비되지 않음');
    await p.locator('.crow').tap(); await p.waitForTimeout(700);
    if (await p.$('.crow.ready')) throw new Error('울었는데 단추가 그대로임');
  } },
  { name: 'pause-tiny', size: 'tiny', save: { seen: seenAll }, run: async (p) => { await fight(p, 2900); await p.locator('.hud .icon-btn').tap(); await p.waitForSelector('.battle .panel'); await p.waitForTimeout(700); } },
  // 보낼 수 있는 닭의 딱지는 서 있는 그림 두 장을 번갈아 보인다. 멈춘 그림으로는 알 수 없으니 여러 번 재서 바뀌는지 본다
  { name: 'beat-wide', size: 'wide', save: { seen: seenAll }, run: async (p) => { await fight(p, 2900); await p.waitForSelector('.bird.ready .beat', { state: 'attached', timeout: 8000 }); const seen = new Set(); for (let i = 0; i < 8; i++) { const v = await p.evaluate(() => { const e = document.querySelector('.bird.ready .beat'); return e ? getComputedStyle(e).visibility : 'none'; }); if (!seen.has(v)) await p.locator('.slots').screenshot({ path: `${OUT}beat-wide-${v}.png` }); seen.add(v); await p.waitForTimeout(130); } if (seen.size < 2) throw new Error('보낼 수 있는 닭의 딱지가 꿈틀거리지 않습니다: ' + [...seen].join(',')); } },
  // 닭장이 절반 부서져 병아리들이 쏟아져 나오는 순간
  { name: 'rush-wide', size: 'wide', save: { wins: { yard: true }, seen: { ...seenAll, 'l-rush': false } }, query: '?bot=neither&speed=6', run: (p) => rush(p, 'rush-wide', [40, 200, 400, 700, 1100, 1600]) },
  { name: 'rush-tiny', size: 'tiny', save: far(3, ['chickTail'], { seen: { ...seenAll, 'l-rush': false } }), query: '?bot=neither&speed=6', run: (p) => rush(p, 'rush-tiny', [450, 1200]) },
  { name: 'rush-desk', size: 'desk', save: far(5, KIT, { seen: { ...seenAll, 'l-rush': false } }), query: '?bot=neither&speed=6', run: (p) => rush(p, 'rush-desk', [450]) },
  // 아무것도 하지 않는 프로그램을 세워 져 본다
  { name: 'lose-wide', size: 'wide', save: { wins: { yard: true }, seen: seenAll }, query: '?bot=neither&speed=8', run: async (p) => { await p.click('.go'); await p.waitForSelector('.battle .sheet:not([hidden])', { timeout: 90000 }); await p.waitForTimeout(900); } },
  { name: 'lose-dust-wide', size: 'wide', save: { wins: { yard: true }, seen: seenAll }, query: '?bot=neither&speed=8', run: async (p) => { await p.click('.go'); await p.waitForSelector('.battle.over', { timeout: 90000 }); const t0 = Date.now(); for (const ms of [150, 500, 900, 1400, 1900]) { await p.waitForTimeout(Math.max(0, ms - (Date.now() - t0))); await p.screenshot({ path: `${OUT}lose-dust-wide-${ms}.png` }); } } },
  { name: 'lose-tiny', size: 'tiny', save: far(4, KIT, { bones: 4 }), query: '?bot=neither&speed=8', run: async (p) => { await p.click('.go'); await p.waitForSelector('.battle .sheet:not([hidden])', { timeout: 90000 }); await p.waitForTimeout(900); } },
  { name: 'win-dust-wide', size: 'wide', save: { wins: {}, seen: seenAll }, query: '?bot=full&speed=8', run: async (p) => { await p.click('.go'); await p.waitForSelector('.battle.over', { timeout: 60000 }); const t0 = Date.now(); for (const ms of [150, 500, 900, 1400, 1900]) { await p.waitForTimeout(Math.max(0, ms - (Date.now() - t0))); await p.screenshot({ path: `${OUT}win-dust-wide-${ms}.png` }); } } },
  { name: 'win-wide', size: 'wide', save: { wins: {}, seen: seenAll }, query: '?bot=full&speed=8', run: async (p) => { await p.click('.go'); await p.waitForSelector('.battle .panel', { timeout: 60000 }); await p.waitForTimeout(400); } },
  { name: 'win-phone', size: 'phone', save: { wins: { yard: true }, owned: { chickTail: true }, seen: seenAll }, query: '?bot=full&speed=8', run: async (p) => { await p.click('.go'); await p.waitForSelector('.battle .panel', { timeout: 90000 }); await p.waitForTimeout(400); } },
];

/** 화면에 보이는 글씨 상자들이 서로 겹치거나 게임 상자 밖으로 나갔는지 잰다 */
const measure = () => {
  const sel = '.tale, .skip, .logo, .tale-row .primary, .main-row button, .set-name, .set-state, .groove, .what, .who, .bar, .mini, .hud .icon-btn, .lost, .hopes, .heads, .hint, .card, .mv, .feed, .grow, .flock, .bird, .crow, .purse, .shop-btn, .map-head .icon-btn, .title h1, .sub, .turn, .brief, .go, .result-title, .panel h2, .panel p, .panel button, .gains li, .shelf h3, .dex-shelf h3, .dex .tile, .dex-stats dt, .dex-stats dd, .shop-detail';
  const sheetOpen = !!document.querySelector('.sheet:not([hidden])');
  /** @type {{ e: Element, r: DOMRect }[]} */
  const boxes = [];
  for (const e of document.querySelectorAll(sel)) {
    if (!(e instanceof HTMLElement) || e.offsetParent === null) continue;
    if (sheetOpen !== !!e.closest('.sheet')) continue;
    const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    const cs = getComputedStyle(e); if (cs.opacity === '0' || cs.visibility === 'hidden') continue;
    boxes.push({ e, r });
  }
  const out = [];
  const app = /** @type {HTMLElement} */ (document.getElementById('app')).getBoundingClientRect();
  const name = (/** @type {Element} */ e) => e.className + ':' + (e.textContent ?? '').trim().slice(0, 14);
  for (const { e, r } of boxes) { if (r.left < app.left - 0.5 || r.right > app.right + 0.5 || r.top < app.top - 0.5 || r.bottom > app.bottom + 0.5) out.push(`상자 밖: ${name(e)} 가로 ${Math.round(r.left)}~${Math.round(r.right)} 세로 ${Math.round(r.top)}~${Math.round(r.bottom)}`); }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j]; if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 1.5 && h > 1.5) out.push(`겹침: ${name(a.e)} 과 ${name(b.e)} (${Math.round(w)}x${Math.round(h)})`);
  }
  // 조각으로 나눠 그리는 부품(border-image)에 transform 이 걸려 있으면 화소 사이에 걸쳐 그려져서, 조각이 만나는 자리로 뒤의 그림이 가는 줄로 샌다. 움직이는 동안은 괜찮다
  for (const e of document.querySelectorAll('#app *')) {
    if (!(e instanceof HTMLElement) || e.offsetParent === null || getComputedStyle(e).borderImageSource === 'none') continue;
    for (let a = /** @type {HTMLElement | null} */ (e); a && a.id !== 'app'; a = a.parentElement) {
      if (getComputedStyle(a).transform !== 'none' && !a.getAnimations().length) { out.push(`조각 그림에 transform 이 걸림: ${name(e)} (걸린 곳 ${a.className})`); break; }
    }
  }
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1 || doc.scrollHeight > doc.clientHeight + 1) out.push(`페이지가 넘침: ${doc.scrollWidth}x${doc.scrollHeight} > ${doc.clientWidth}x${doc.clientHeight}`);
  for (const s of document.querySelectorAll('.sheet:not([hidden])')) if (s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1) out.push(`팻말이 화면보다 큼: ${s.scrollWidth}x${s.scrollHeight} > ${s.clientWidth}x${s.clientHeight}`);
  return out;
};

const want = process.argv.slice(2);
const server = await serve(PORT);
// 대신 싸워 보는 동안 게임 소리가 스피커로 나오지 않게 끈다
const browser = await chromium.launch({ args: ['--mute-audio'] });
let bad = 0;
if (stale()) { console.log('[문제] 글자 목록이 낡았습니다. node scripts/glyphs.mjs 를 돌려 주세요.'); bad++; }
for (const sc of SCENES) {
  if (want.length && !want.some((w) => sc.name.startsWith(w))) continue;
  const [width, height] = SIZES[sc.size], touch = TOUCH[sc.size];
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  /** @type {string[]} */ const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  if (sc.save) await page.addInitScript(([k, v]) => { if (!sessionStorage.getItem('put')) { localStorage.setItem(k, v); sessionStorage.setItem('put', '1'); } }, [KEY, JSON.stringify({ wins: {}, bones: 0, owned: {}, seen: {}, mute: true, runs: 0, ...sc.save })]);
  await page.goto(`http://127.0.0.1:${PORT}/${sc.query ?? ''}`);
  await page.waitForSelector('.main-screen, .opening', { timeout: 20000 });
  // 화면이 뜬 순간에 그 글자의 글꼴 조각이 다 와 있어야 글자가 나중에 몇 개씩 따로 바뀌지 않는다
  const fontsReady = await page.evaluate(() => { const t = document.getElementById('app')?.textContent ?? ''; return document.fonts.check('16px Jua', t) && document.fonts.check('16px "Cafe24 Ssurround"', t); });
  if (!fontsReady) errors.push('글꼴이 덜 온 채로 화면이 떴음 (인터넷이 느릴 때에도 이렇게 나옴)');
  if (!sc.main && sc.save) { await page.click('.start'); await page.waitForSelector('.map'); }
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
