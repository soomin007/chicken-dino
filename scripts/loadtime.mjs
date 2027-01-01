// 느린 인터넷을 흉내 내어, 첫 화면과 첫 싸움이 뜨기까지 걸리는 시간과 받은 양을 잰다.   node scripts/loadtime.mjs
// 그림을 묶는 방법이나 불러오는 차례를 바꿨으면 바꾸기 전과 뒤에 한 번씩 돌려서 비교한다.
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const PORT = 4875, KEY = 'chicken-dino-demo-1';
// 내려받기 4Mbps, 한 번 오가는 데 150ms. 폰 인터넷이 좋지 않을 때쯤이다
const NET = { offline: false, latency: 150, downloadThroughput: 4e6 / 8, uploadThroughput: 1e6 / 8 };
const seen = { intro: true, 'y-move': true, 'y-send': true, 'y-goal': true, 'y-peck': true, 'y-full': true, 'm-egg': true, 'm-crow': true, 'm-steal': true, 'm-rest': true, 'm-down': true, 'w-fat': true };
const won = { wins: { yard: true, mouth: true }, bones: 2, owned: { chickTail: true, run: true }, seen, mute: true, runs: 5 };
/** 지도가 뜬 뒤 싸우러 가기를 누를 때까지 기다리는 시간(ms). 0 은 성급한 사람이고, 5000 은 지도를 잠깐 둘러본 사람이다 */
const CASES = [
  { label: '처음 온 사람, 곧바로', save: null, rest: 0 },
  { label: '처음 온 사람, 5초 뒤', save: null, rest: 5000 },
  { label: '두 판 이긴 사람, 곧바로', save: won, rest: 0 },
  { label: '두 판 이긴 사람, 5초 뒤', save: won, rest: 5000 },
];

const server = await serve(PORT);
// 대신 싸워 보는 동안 게임 소리가 스피커로 나오지 않게 끈다
const browser = await chromium.launch({ args: ['--mute-audio'] });
const sec = (/** @type {number} */ ms) => (ms / 1000).toFixed(1) + '초';
for (const c of CASES) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto('about:blank');   // 브라우저가 처음 켜지는 시간이 섞이지 않게 한다
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', NET);
  let bytes = 0, files = 0, open = 0, tGo = 0;
  /** @type {Map<string, string>} 받고 있는 배경음악 */ const tunes = new Map();
  /** @type {string[]} 배경음악을 다 받은 때 */ const tuneAt = [];
  cdp.on('Network.requestWillBeSent', (e) => { open++; const m = /assets\/music\/(\w+)\.mp3/.exec(e.request.url); if (m) tunes.set(e.requestId, /** @type {string} */ (m[1])); });
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; files++; open--; const n = tunes.get(e.requestId); if (n) tuneAt.push(`${n} ${sec(Date.now() - tGo)}`); });
  cdp.on('Network.loadingFailed', () => { open--; });
  const got = () => `${files}개 ${Math.round(bytes / 1024)}KB`;
  if (c.save) await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(c.save)]);
  tGo = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'commit' });   // 다 받을 때까지 기다리지 않고, 화면이 뜨는 때를 잰다
  await page.waitForSelector('.main-screen, .map, .opening', { timeout: 180000 });
  const tMap = await page.evaluate(() => performance.now()), atMap = got();
  // 메인 화면에서 시작한다. 처음 온 사람에게는 이야기가 나오니 건너뛰고 지도로 간다. 시작을 누르고 지도가 뜰 때까지를 따로 잰다
  const t2 = Date.now();
  if (await page.locator('.main-row .start').count()) { await page.click('.main-row .start'); await page.waitForSelector('.map, .opening', { timeout: 180000 }); }
  const skip = page.locator('.opening .skip');
  if (await skip.count()) { await skip.click(); await page.waitForSelector('.map'); }
  const tStart = Date.now() - t2;
  await page.waitForTimeout(c.rest);
  const t1 = Date.now();
  await page.click('.go');
  await page.waitForSelector('.battle', { timeout: 180000 });
  const tFight = Date.now() - t1, atFight = got();
  // 조용히 미리 받는 그림과 배경음악까지 다 받은 때. 받고 있는 것이 없고 2초 동안 새로 받은 것도 없으면 다 받은 것으로 본다
  let seen = -1, still = 0;
  while (still < 4) { await page.waitForTimeout(500); if (files === seen && open <= 0) still++; else { seen = files; still = 0; } }
  const tAll = await page.evaluate(() => performance.now()) - 2000;
  console.log(`${c.label}: 첫 화면까지 ${sec(tMap)} (${atMap}), 시작을 누르고 지도까지 ${sec(tStart)}, 싸움이 뜨기까지 ${sec(tFight)} (${atFight}), 다 받으면 ${got()}, 들어온 지 ${sec(tAll)} 뒤. 배경음악을 다 받은 때: ${tuneAt.join(', ') || '받지 않음'}`);
  await ctx.close();
}
await browser.close(); server.close();
