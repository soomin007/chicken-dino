// 시작하는 데 필요한 파일이 오지 않을 때 첫 화면이 어떻게 되는지 본다.   node scripts/stuck.mjs
// 파일을 하나씩 일부러 막아 놓고, 게임이 그래도 시작하는지 또는 안내하는 글이 뜨는지 확인한다. 하나라도 어긋나면 1로 끝난다. 30초쯤 걸린다.
// 창을 띄우지 않고 소리도 내지 않는다.
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const PORT = 4884, FAILED = '게임을 불러오지 못했어요', SLOW = '인터넷이 느린가 봐요';
/**
 * 막을 파일과 막는 방법(error 는 서버의 오류, cut 은 끊김, hang 은 끝까지 답이 없음), 그리고 이때 떠야 하는 것.
 * 숫자는 그 초 안에 메인 화면이 떠야 한다는 뜻이고, 글은 그 글이 떠야 한다는 뜻이다.
 * @type {[string, 'error'|'cut'|'hang', number|string][]}
 */
const CASES = [
  ['src/main.js', 'cut', FAILED],
  ['src/looks.js', 'error', FAILED],
  ['src/looks.js', 'hang', SLOW],
  ['assets/atlas.json', 'error', FAILED],
  ['assets/atlas.json', 'hang', SLOW],
  ['assets/ui/logo.webp', 'error', FAILED],
  ['assets/ui/logo.webp', 'hang', SLOW],
  ['assets/font/title.woff', 'error', 5],
  ['assets/font/title.woff', 'hang', 8],
  ['fonts.googleapis.com', 'error', 5],
  ['fonts.googleapis.com', 'hang', 10],
  ['fonts.gstatic.com', 'error', 5],
  ['fonts.gstatic.com', 'hang', 8],
];

const server = await serve(PORT), browser = await chromium.launch({ args: ['--mute-audio'] });
const lines = await Promise.all(CASES.map(async ([file, how, want]) => {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } }), page = await ctx.newPage(), t0 = Date.now();
  await page.route((u) => u.href.includes(file), (r) => (how === 'error' ? r.fulfill({ status: 503, body: '' }) : how === 'cut' ? r.abort('connectionreset') : undefined));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'commit' });
  const sign = typeof want === 'number' ? page.locator('.main-screen') : page.locator('.loading p', { hasText: want });
  const ok = await sign.waitFor({ timeout: typeof want === 'number' ? want * 1000 : 32000 }).then(() => true, () => false);
  const line = `${ok ? '좋음' : '[문제]'} ${file} ${how}: ${typeof want === 'number' ? '메인 화면' : `"${want}"`}${ok ? ` ${((Date.now() - t0) / 1000).toFixed(1)}초` : '이 뜨지 않음'}`;
  await ctx.close();
  return line;
}));
console.log(lines.join('\n'));
await browser.close(); server.close();
process.exit(lines.every((l) => l.startsWith('좋음')) ? 0 : 1);
