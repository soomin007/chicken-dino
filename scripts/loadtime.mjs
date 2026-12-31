// 느린 인터넷을 흉내 내어, 첫 화면과 첫 싸움이 뜨기까지 걸리는 시간과 받은 양을 잰다.   node scripts/loadtime.mjs
// 그림을 묶는 방법이나 불러오는 차례를 바꿨으면 바꾸기 전과 뒤에 한 번씩 돌려서 견준다.
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const PORT = 4875, KEY = 'chicken-dino-demo-1';
// 내려받기 4Mbps, 한 번 오가는 데 150ms. 폰 인터넷이 좋지 않을 때쯤이다
const NET = { offline: false, latency: 150, downloadThroughput: 4e6 / 8, uploadThroughput: 1e6 / 8 };
const seen = { intro: true, 'y-move': true, 'y-send': true, 'y-goal': true, 'y-peck': true, 'y-full': true, 'm-egg': true, 'm-crow': true, 'm-steal': true, 'm-rest': true, 'm-down': true, 'w-fat': true };
const CASES = [
  { label: '처음 온 사람', save: null },
  { label: '두 판을 이긴 사람', save: { wins: { yard: true, mouth: true }, bones: 2, owned: { chickTail: true, run: true }, seen, mute: true, runs: 5 } },
];

const server = await serve(PORT);
const browser = await chromium.launch();
const sec = (/** @type {number} */ ms) => (ms / 1000).toFixed(1) + '초';
for (const c of CASES) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', NET);
  let bytes = 0, files = 0;
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; files++; });
  const got = () => `${files}개 ${Math.round(bytes / 1024)}KB`;
  if (c.save) await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(c.save)]);
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'commit' });   // 다 받을 때까지 기다리지 않고, 화면이 뜨는 때를 잰다
  await page.waitForSelector('.map', { timeout: 180000 });
  const tMap = Date.now() - t0, atMap = got();
  // 처음 이야기가 떠 있으면 닫고, 곧바로 싸우러 간다 (성급한 사람의 경우)
  const start = page.locator('.intro .primary');
  if (await start.count()) await start.click();
  const t1 = Date.now();
  await page.click('.go');
  await page.waitForSelector('.battle', { timeout: 180000 });
  const tFight = Date.now() - t1, atFight = got();
  await page.waitForLoadState('networkidle');
  console.log(`${c.label}: 첫 화면까지 ${sec(tMap)} (${atMap}), 곧바로 싸우러 가면 ${sec(tFight)} 더 (${atFight}), 다 받으면 ${got()}`);
  await ctx.close();
}
await browser.close(); server.close();
