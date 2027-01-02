// 싸움이 끊기지 않는지 잰다.   node scripts/smooth.mjs [판 번호(0부터)] [CPU 를 몇 배 느리게 할지]
// 다 키운 닭들로 프로그램이 대신 싸우게 해 놓고, 화면 한 장이 뜨는 사이의 시간과 그동안 무엇에 시간을 썼는지를 적는다.
// 그래픽 카드를 쓰는 크롬으로 재야 한다. 그래픽 카드 없이 재면 사람이 겪는 것과 다른 곳이 느리다.
//   GPU=0 은 그래픽 카드 없이, FROM=0 은 싸움이 시작될 때부터, WARM=0 은 지도에서 기다리지 않고 바로 싸우러 가서 잰다
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
const PORT = Number(process.env.PORT ?? 4891), KEY = 'chicken-dino-demo-1', index = Number(process.argv[2] ?? 7), slow = Number(process.argv[3] ?? 4), SECS = Number(process.env.SECS ?? 20), FROM = Number(process.env.FROM ?? 45);
const ids = ['yard', 'mouth', 'worms', 'snake', 'long', 'fox', 'badger', 'home'];
const ups = ['chickTail', 'fighterTail', 'hen', 'run', 'giant', 'giantTail', 'henTail', 'crowFar', 'dig', 'crowSoon', 'bin', 'trickle', 'sturdy', 'gate', 'polish', 'polishTail', 'roost'];
const save = { wins: Object.fromEntries(ids.slice(0, index).map((k) => [k, true])), owned: Object.fromEntries(ups.map((k) => [k, true])), seen: { intro: true }, bones: 0, mute: true, runs: 3 };
const server = await serve(PORT);
const browser = await chromium.launch({ channel: 'chromium', args: ['--mute-audio', ...(process.env.GPU === '0' ? ['--disable-gpu'] : ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'])] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), page = await ctx.newPage();
await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(save)]);
await page.goto(`http://127.0.0.1:${PORT}/?bot=casual`);
await page.waitForSelector('.main-screen'); await page.click('.start'); await page.waitForSelector('.map'); await page.waitForTimeout(Number(process.env.WARM ?? 6) * 1000);
const cdp = await ctx.newCDPSession(page);
await page.click('.go'); await page.waitForSelector('.battle');
const gpu = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl'), e = g?.getExtension('WEBGL_debug_renderer_info'); return e ? g?.getParameter(e.UNMASKED_RENDERER_WEBGL) : '없음'; });
if (FROM) await page.evaluate(() => { /** @type {any} */ (window).__dbg.speed = 6; });
if (FROM) await page.waitForFunction((t) => /** @type {any} */ (window).__dbg.b.t > t, FROM, { timeout: 120000 });
await page.evaluate(() => { const d = /** @type {any} */ (window).__dbg; d.speed = 1; d.b.coop.hp = d.b.coop.max = 1e6; d.b.den.hp = d.b.den.max = 1e6; });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
if (FROM) await page.waitForTimeout(1500);
await browser.startTracing(page, { categories: ['devtools.timeline', 'cc', 'blink', 'disabled-by-default-devtools.timeline'] });
const r = await page.evaluate((secs) => new Promise((done) => { /** @type {number[]} */ const gaps = []; let last = performance.now(); const end = last + secs * 1000, b = /** @type {any} */ (window).__dbg.b; let most = 0;
  const f = () => { const now = performance.now(); gaps.push(now - last); last = now; most = Math.max(most, b.units.length); if (now < end) requestAnimationFrame(f); else done({ gaps, most }); }; requestAnimationFrame(f); }), SECS);
const trace = JSON.parse((await browser.stopTracing()).toString());
const { gaps, most } = /** @type {{ gaps: number[], most: number }} */ (r), q = [...gaps].sort((a, b) => a - b), at = (/** @type {number} */ p) => (q[Math.floor(p * (q.length - 1))] ?? 0).toFixed(1);
console.log(`잰 폴더: ${process.env.DIR || 'game/'}, 그림을 미리 풀어 두는 코드: ${await page.evaluate(async () => (await (await fetch('src/assets.js')).text()).includes('export async function bake')) ? '있음' : '없음'}`);
console.log(`그래픽: ${gpu}\n${ids[index]}, CPU ${slow}배 느리게, 가장 많을 때 ${most}마리`);
console.log(`1초에 ${(gaps.length / SECS).toFixed(1)}장, 사이 시간(ms) 중앙 ${at(0.5)}, 95% ${at(0.95)}, 99% ${at(0.99)}, 가장 긴 것 ${at(1)}, 33ms 넘게 끊긴 것 ${gaps.filter((g) => g > 33.4).length}번, 100ms 넘게 ${gaps.filter((g) => g > 100).length}번`);
/** @type {Record<string, [number, number]>} */ const sum = {};
for (const e of trace.traceEvents) if (e.ph === 'X' && e.dur) { const s = (sum[e.name] ??= [0, 0]); s[0] += e.dur / 1000; s[1]++; }
for (const [k, [ms, n]] of Object.entries(sum).sort((a, b) => b[1][0] - a[1][0]).slice(0, Number(process.env.TOP ?? 12))) console.log(`${String(Math.round(ms)).padStart(7)}ms ${String(n).padStart(6)}번  ${k}`);
const dec = Object.entries(sum).filter(([k]) => /decode|upload|raster/i.test(k)).map(([k, [ms, n]]) => `${k} ${Math.round(ms)}ms ${n}번`); console.log('그림 풀기와 칠하기: ' + dec.join(', '));
const big = trace.traceEvents.filter((/** @type {any} */ e) => e.ph === 'X' && e.dur > 25000).sort((/** @type {any} */ a, /** @type {any} */ b) => b.dur - a.dur).slice(0, 8).map((/** @type {any} */ e) => `${e.name} ${Math.round(e.dur / 1000)}ms`); console.log('25ms 넘게 걸린 일: ' + (big.join(', ') || '없음'));
await browser.close(); server.close();
