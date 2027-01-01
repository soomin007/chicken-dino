// 처음 이야기의 소리 크기를 잰다. 이야기를 두 번 튼다(한 번은 목소리와 함께, 한 번은 효과음만).
//   node scripts/soundlevel.mjs
// 스피커로 나가기 직전의 소리를 40ms마다 받아서, 줄마다 목소리가 효과음보다 얼마나 큰지와 높이 띠별 크기를 적는다.
// 소리는 꺼 둔 채로 잰다(--mute-audio 는 스피커만 막는다). 숫자는 서로 비교만 할 수 있는 값이다.
// 폰의 작은 스피커는 300Hz 아래를 거의 내지 못하므로 "300Hz 위"를 따로 본다. 꼭 들려야 하는 효과음은 이 값이 목소리와 비슷해야 한다.
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const PORT = 4879, server = await serve(PORT);
const browser = await chromium.launch({ args: ['--mute-audio'] });

/** 이야기를 한 번 틀고 잰 것을 돌려준다 @param {boolean} voice 목소리도 트는가 */
async function run(voice) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  if (!voice) await page.route('**/voice/**', (r) => r.abort());
  await page.addInitScript(() => {
    const w = /** @type {any} */ (window); w.__rows = []; w.__clips = []; w.__title = 0;
    // 제목이 떨어지는 때를 그림 한 장의 오차로 적는다
    const watch = () => { if (document.querySelector('.logo.slam')) w.__title = performance.now(); else requestAnimationFrame(watch); };
    requestAnimationFrame(watch);
    const conn = AudioNode.prototype.connect;
    // 스피커로 가는 길목에 재는 것을 하나 건다
    AudioNode.prototype.connect = /** @this {AudioNode} */ function (/** @type {any} */ dst, /** @type {any[]} */ ...r) {
      if (dst instanceof AudioDestinationNode) {
        const d = /** @type {any} */ (dst);
        if (!d.__tap) {
          const an = dst.context.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0; d.__tap = an;
          const buf = new Float32Array(an.fftSize), fq = new Float32Array(an.frequencyBinCount), hz = dst.context.sampleRate / an.fftSize, EDGE = [0, 150, 300, 600, 1200, 2400, 6000];
          setInterval(() => {
            an.getFloatTimeDomainData(buf); let s = 0, pk = 0; for (const v of buf) { s += v * v; pk = Math.max(pk, Math.abs(v)); }
            an.getFloatFrequencyData(fq); const band = [0, 0, 0, 0, 0, 0];
            for (let i = 1; i < fq.length; i++) { const f = i * hz; for (let b = 0; b < 6; b++) if (f >= /** @type {number} */ (EDGE[b]) && f < /** @type {number} */ (EDGE[b + 1])) band[b] += Math.pow(10, /** @type {number} */ (fq[i]) / 10); }
            w.__rows.push([performance.now(), Math.sqrt(s / buf.length), pk, ...band]);
          }, 40);
        }
        conn.call(this, d.__tap);
      }
      return /** @type {any} */ (conn).call(this, dst, ...r);
    };
    // 1초가 넘는 소리 토막이 언제 나오는지 적는다(목소리와, 울음에 얹는 숨소리)
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = /** @this {AudioBufferSourceNode} */ function (/** @type {any[]} */ ...a) { if (this.buffer && this.buffer.duration > 1) w.__clips.push([performance.now(), this.buffer.duration]); return /** @type {any} */ (start).apply(this, a); };
  });
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await page.waitForSelector('.main-screen'); await page.waitForTimeout(1200);
  const t0 = await page.evaluate(() => performance.now());
  await page.click('.main-row .start');
  await page.waitForSelector('.tale-row .late', { timeout: 40000 }); await page.waitForTimeout(3800);
  const title = (await page.evaluate(() => /** @type {any} */ (window).__title) - t0) / 1000;
  const out = await page.evaluate((t) => { const w = /** @type {any} */ (window); return { rows: w.__rows.map((/** @type {number[]} */ x) => [(/** @type {number} */ (x[0]) - t) / 1000, ...x.slice(1)]), clips: w.__clips.map((/** @type {number[]} */ x) => [(/** @type {number} */ (x[0]) - t) / 1000, x[1]]) }; }, t0);
  await ctx.close(); return { ...out, title };
}

const both = await run(true), fx = await run(false);
const amp = (/** @type {number} */ v) => (v > 0 ? 20 * Math.log10(v) : -120), pow = (/** @type {number} */ v) => (v > 0 ? 10 * Math.log10(v) : -120);
const within = (/** @type {number[][]} */ rows, /** @type {number} */ a, /** @type {number} */ b) => rows.filter((x) => /** @type {number} */ (x[0]) >= a && /** @type {number} */ (x[0]) < b);
const mean = (/** @type {number[][]} */ rows, /** @type {number} */ a, /** @type {number} */ b) => { const r = within(rows, a, b); return r.length ? Math.sqrt(r.reduce((s, x) => s + /** @type {number} */ (x[1]) ** 2, 0) / r.length) : 0; };
const peak = (/** @type {number[][]} */ rows, /** @type {number} */ a, /** @type {number} */ b) => within(rows, a, b).reduce((m, x) => Math.max(m, /** @type {number} */ (x[2])), 0);
const bands = (/** @type {number[][]} */ rows, /** @type {number} */ a, /** @type {number} */ b) => { const r = within(rows, a, b); return [0, 1, 2, 3, 4, 5].map((k) => (r.length ? r.reduce((s, x) => s + /** @type {number} */ (x[3 + k]), 0) / r.length : 0)); };
const high = (/** @type {number[]} */ v) => v.slice(2).reduce((s, x) => s + x, 0), all = (/** @type {number[]} */ v) => v.reduce((s, x) => s + x, 0);
// 효과음만 틀 때에도 나오는 토막은 목소리가 아니다(울음의 숨소리)
const notVoice = new Set(fx.clips.map((x) => /** @type {number} */ (x[1]).toFixed(2))), lines = both.clips.filter((x) => !notVoice.has(/** @type {number} */ (x[1]).toFixed(2)));

console.log(`제목이 떨어진 때: ${both.title.toFixed(2)}초. 목소리 ${lines.length}줄`);
console.log('줄   시작   함께(dB)  효과음만(dB)  차이   가장 큰 값(dBFS)   300Hz 위  전체');
lines.forEach(([at, dur], i) => {
  const a = /** @type {number} */ (at) + 0.05, b = /** @type {number} */ (at) + /** @type {number} */ (dur) - 0.15, m = mean(both.rows, a, b), f = mean(fx.rows, a, b), v = bands(both.rows, a, b);
  console.log(`${String(i + 1).padStart(2)}  ${/** @type {number} */ (at).toFixed(2).padStart(6)}  ${amp(m).toFixed(1).padStart(7)}  ${amp(f).toFixed(1).padStart(9)}  ${(amp(m) - amp(f)).toFixed(1).padStart(6)}  ${amp(peak(both.rows, a, b)).toFixed(1).padStart(10)}  ${pow(high(v)).toFixed(1).padStart(12)}  ${pow(all(v)).toFixed(1).padStart(6)}`);
});
const end = Math.max(...both.rows.map((x) => /** @type {number} */ (x[0])));
console.log(`전체에서 가장 큰 값: 함께 ${amp(peak(both.rows, 0, end)).toFixed(1)} dBFS, 효과음만 ${amp(peak(fx.rows, 0, end)).toFixed(1)} dBFS`);
let loud = [0, 0]; for (let t = 0; t < end - 1; t += 0.25) { const v = mean(fx.rows, t, t + 1); if (v > /** @type {number} */ (loud[1])) loud = [t, v]; }
console.log(`효과음이 가장 큰 1초: ${/** @type {number} */ (loud[0]).toFixed(2)}초부터, ${amp(/** @type {number} */ (loud[1])).toFixed(1)} dB`);

// 공룡의 울음. 띠(Hz)는 150 아래, 300, 600, 1200, 2400, 6000 아래
const T = fx.title;
console.log('\n공룡의 울음(효과음만)         띠 여섯(dB)                          300Hz 위  전체');
for (const [name, a, b] of /** @type {[string, number, number][]} */ ([['터질 때 0~0.3초', 0, 0.3], ['버틸 때 0.3~0.9초', 0.3, 0.9], ['잦아들 때 0.9~1.5초', 0.9, 1.5]])) {
  const v = bands(fx.rows, T + a, T + b);
  console.log(`${name.padEnd(20, '　')} ${v.map((x) => pow(x).toFixed(0).padStart(5)).join(' ')}   ${pow(high(v)).toFixed(1).padStart(7)} ${pow(all(v)).toFixed(1).padStart(7)}`);
}
console.log('제목이 떨어진 뒤 0.1초씩: 효과음만(300Hz 위, 전체, 가장 큰 값 dBFS)   함께(전체, 가장 큰 값 dBFS)');
for (let t = -0.2; t < 3.2; t += 0.1) {
  const v = bands(fx.rows, T + t, T + t + 0.1), u = bands(both.rows, both.title + t, both.title + t + 0.1);
  console.log(`  ${t.toFixed(1).padStart(5)}  ${pow(high(v)).toFixed(1).padStart(7)} ${pow(all(v)).toFixed(1).padStart(7)} ${amp(peak(fx.rows, T + t, T + t + 0.1)).toFixed(1).padStart(7)}    ${pow(all(u)).toFixed(1).padStart(7)} ${amp(peak(both.rows, both.title + t, both.title + t + 0.1)).toFixed(1).padStart(7)}`);
}
await browser.close(); server.close?.(); process.exit(0);
