// 올라간 게임이 실제 주소에서 제대로 뜨는지 본다.   node scripts/live.mjs [주소]
// 처음 온 사람처럼 들어가서 메인 화면에서 시작하고, 이야기를 건너뛰고, 지도에서 설정과 크레딧을 열어 보고, 첫 싸움을 연다. 그동안 받지 못한 파일이나 콘솔 오류가 있으면 적고 1로 끝난다.
// 창을 띄우지 않고 소리도 내지 않는다.
import { chromium } from 'playwright';

const SITE = process.argv[2] || 'https://soomin007.github.io/chicken-dino/';
const browser = await chromium.launch({ args: ['--mute-audio'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
/** @type {string[]} */ const bad = [];
/** @type {Map<string, number>} */ const got = new Map();
/** @type {Set<import('playwright').Request>} */ const open = new Set();
page.on('request', (r) => open.add(r)); page.on('requestfinished', (r) => open.delete(r)); page.on('requestfailed', (r) => open.delete(r));
/** 중간에 멈추면 화면에 적힌 글과 아직 안 온 파일을 적고 끝낸다. 배포 직후에 한 번 메인 화면이 안 떴는데 이유를 적어 두지 않아 찾지 못한 일이 있었다(2027-01-02) */
process.on('uncaughtException', async (e) => {
  console.log('[멈춤] ' + String(e).split('\n')[0]);
  console.log('화면의 글: ' + await page.evaluate(() => document.getElementById('app')?.innerText.slice(0, 200)).catch(() => '(읽지 못함)'));
  console.log([...open].map((r) => '아직 안 옴: ' + r.url().slice(0, 160)).concat(bad.map((b) => '[문제] ' + b)).join('\n'));
  process.exit(1);
});
page.on('console', (m) => { if (m.type() === 'error') bad.push('콘솔 오류: ' + m.text().slice(0, 200)); });
page.on('pageerror', (e) => bad.push('스크립트 오류: ' + String(e).slice(0, 200)));
page.on('requestfailed', (r) => bad.push('받지 못함: ' + r.url()));
page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); else got.set(new URL(r.url()).pathname, r.status()); });

const sec = (/** @type {number} */ ms) => (ms / 1000).toFixed(1) + '초';
const t0 = Date.now();
await page.goto(SITE, { waitUntil: 'commit' });
await page.waitForSelector('.main-screen', { timeout: 60000 });
const tFirst = Date.now() - t0, title = await page.title();
const first = (await page.locator('.main-row .start').textContent()) ?? '';
await page.click('.main-row .start');
await page.waitForSelector('.opening', { timeout: 60000 });
await page.click('.opening .skip');
await page.waitForSelector('.map');
await page.getByRole('button', { name: '설정', exact: true }).click();
await page.waitForSelector('.settings');
const knobs = await page.locator('.settings .groove').count();
await page.click('.set-credit');
const credits = await page.locator('.credit-list li').allTextContents();
if (!credits.some((c) => c.includes('elevenlabs.io'))) bad.push('크레딧에 ElevenLabs 의 출처 표시가 없음');
await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
if (await page.locator('.settings').count()) bad.push('설정 창이 닫히지 않음');
await page.click('.go');
await page.waitForSelector('.battle', { timeout: 60000 });
const tFight = Date.now() - t0;
// 뒤에서 받는 효과음과 배경음악까지 기다린다(길어야 60초)
const base = new URL(SITE).pathname, sounds = ['assets/sfx.mp3', 'assets/music/map.mp3', 'assets/music/battle.mp3'];
if (!got.has(base + 'assets/font/title.woff') || !await page.evaluate(() => document.fonts.check('20px "Cafe24 Ssurround"', '닭'))) bad.push('제목 글꼴을 받지 못함');
for (let i = 0; i < 120 && !sounds.every((s) => got.has(base + s)); i++) await page.waitForTimeout(500);
const tSound = Date.now() - t0;
for (const s of sounds) if (!got.has(base + s)) bad.push('받지 못함: ' + s);

console.log(`주소 ${SITE}`);
console.log(`제목 "${title}", 메인 화면이 뜬 때 ${sec(tFirst)}(단추는 "${first}"), 설정의 홈 ${knobs}개, 크레딧 ${credits.length}줄, 첫 싸움이 뜬 때 ${sec(tFight)}, 소리 파일을 다 받은 때 ${sec(tSound)}, 받은 파일 ${got.size}개`);
console.log(bad.length ? bad.map((b) => '[문제] ' + b).join('\n') : '문제 없음');
await browser.close();
process.exit(bad.length ? 1 : 0);
