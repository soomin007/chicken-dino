// 효과음 하나하나가 스피커로 나가기 직전에 얼마나 큰지 잰다.
//   node scripts/sfxlevel.mjs [--module src/다른파일.js] [이름…]
// 게임의 sound.js 를 그대로 불러서 이름마다 소리를 내고, 나가는 소리를 통째로 받아 적는다(소리는 꺼 둔 채로 잰다).
// 이름마다: 가장 큰 0.1초의 평균(dB), 그 가운데 300Hz 위만, 가장 큰 값(dBFS), 소리가 이어진 길이(초).
// 돌려 쓰는 소리가 여럿이면 그 수만큼 내서 가장 작은 것과 가장 큰 것을 함께 적는다(크기가 고른지 보려는 것이다).
// 숫자는 서로 비교만 할 수 있는 값이다. 소리를 바꾸기 전과 뒤를 이것으로 잰다.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const args = process.argv.slice(2), at = args.indexOf('--module'), module = at >= 0 ? /** @type {string} */ (args.splice(at, 2)[1]) : 'src/sound.js';
const PORT = module === 'src/sound.js' ? 4881 : 4882, server = await serve(PORT);
const map = readFileSync(new URL('../game/src/sfxmap.js', import.meta.url), 'utf8');
// 이름마다 돌려 쓰는 소리의 수와 가장 긴 길이를 자리표에서 읽는다
const all = [...map.matchAll(/^ {2}(\w+): (\[.*\]),$/gm)].map((m) => { const t = JSON.parse(/** @type {string} */ (m[2])); return { name: /** @type {string} */ (m[1]), gap: /** @type {number} */ (t[0]), takes: /** @type {number[][]} */ (t[3]).length, len: Math.max(.../** @type {number[][]} */ (t[3]).map((x) => /** @type {number} */ (x[1]))) }; });
const list = args.length ? all.filter((s) => args.includes(s.name)) : all;

const browser = await chromium.launch({ args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
await page.addInitScript(() => {
  const w = /** @type {any} */ (window); w.__chunks = [];
  const conn = AudioNode.prototype.connect;
  // 스피커로 가는 길목에서 소리를 통째로 받아 둔다
  AudioNode.prototype.connect = /** @this {AudioNode} */ function (/** @type {any} */ dst, /** @type {any[]} */ ...r) {
    if (dst instanceof AudioDestinationNode && !(/** @type {any} */ (dst).__tap)) {
      const sp = dst.context.createScriptProcessor(4096, 1, 1); /** @type {any} */ (dst).__tap = sp;
      sp.onaudioprocess = (e) => { w.__chunks.push([e.playbackTime, new Float32Array(e.inputBuffer.getChannelData(0))]); };
      conn.call(sp, dst); w.__sp = sp;
    }
    if (dst instanceof AudioDestinationNode) conn.call(this, /** @type {any} */ (dst).__tap);
    return /** @type {any} */ (conn).call(this, dst, ...r);
  };
  const AC = window.AudioContext; w.__ctx = null;
  window.AudioContext = /** @type {any} */ (function () { const c = new AC(); w.__ctx = c; return c; });
});
await page.goto(`http://127.0.0.1:${PORT}/blank.html`).catch(() => {});
await page.goto(`http://127.0.0.1:${PORT}/`);
await page.waitForTimeout(600);

const rows = await page.evaluate(async ({ names, module }) => {
  const w = /** @type {any} */ (window);
  const sound = await import(new URL(module, document.baseURI).href);
  sound.setMuted(false); sound.start();
  if (sound.fetchSfx) await sound.fetchSfx();
  const ctx = /** @type {AudioContext} */ (w.__ctx);
  const sleep = (/** @type {number} */ s) => new Promise((ok) => setTimeout(ok, s * 1000));
  await sleep(0.5);
  /** @type {{ name: string, at: number, len: number }[]} */ const marks = [];
  for (const { name, gap, takes, len: longest } of names) {
    const len = Math.max(gap + 0.05, longest + 0.5);
    for (let i = 0; i < takes; i++) { marks.push({ name, at: ctx.currentTime, len }); sound.play(name); await sleep(len); }
  }
  await sleep(0.3);
  // 받아 둔 소리 조각을 저마다 제 시간에 놓는다(조각이 빠진 곳은 비워 둔다)
  const chunks = /** @type {[number, Float32Array][]} */ (w.__chunks), sr = ctx.sampleRate, t0 = /** @type {[number, Float32Array]} */ (chunks[0])[0];
  const x = new Float32Array(Math.round((/** @type {[number, Float32Array]} */ (chunks[chunks.length - 1])[0] - t0) * sr) + 4096);
  for (const [t, d] of chunks) x.set(d, Math.round((t - t0) * sr));
  // 300Hz 위만 남긴 것(두 번 거른다)
  const hp = new Float32Array(x.length); { const w0 = 2 * Math.PI * 300 / sr, al = Math.sin(w0) / (2 * 0.7071), c = Math.cos(w0), a0 = 1 + al, b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0; let src = x; for (let pass = 0; pass < 2; pass++) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < src.length; i++) { const v = /** @type {number} */ (src[i]), y = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; hp[i] = y; } src = hp; } }
  const n = Math.round(sr * 0.1);
  const loud = (/** @type {Float32Array} */ s, /** @type {number} */ a, /** @type {number} */ b) => { let sum = 0, best = 0; for (let i = a; i < b; i++) { sum += /** @type {number} */ (s[i]) ** 2; if (i - a >= n) sum -= /** @type {number} */ (s[i - n]) ** 2; if (i - a >= n - 1 && sum > best) best = sum; } return Math.sqrt(best / n); };
  return marks.map((m) => {
    const a = Math.max(0, Math.round((m.at - t0) * sr)), b = Math.min(x.length, a + Math.round((m.len - 0.03) * sr));
    let pk = 0, first = -1, last = -1; for (let i = a; i < b; i++) { const v = Math.abs(/** @type {number} */ (x[i])); if (v > pk) pk = v; }
    for (let i = a; i < b; i++) if (Math.abs(/** @type {number} */ (x[i])) > pk * 0.03) { if (first < 0) first = i; last = i; }
    return { name: m.name, loud: loud(x, a, b), high: loud(hp, a, b), peak: pk, dur: first < 0 ? 0 : (last - first) / sr, wait: first < 0 ? 0 : (first - a) / sr };
  });
}, { names: list, module });

const db = (/** @type {number} */ v) => (v > 0 ? 20 * Math.log10(v) : -120);
console.log('이름       가장 큰 0.1초(dB)   300Hz 위(dB)   가장 큰 값(dBFS)   길이(초)   늦게 나온 시간(초)');
for (const { name } of list) {
  const r = rows.filter((x) => x.name === name), lo = Math.min(...r.map((x) => db(x.loud))), hi = Math.max(...r.map((x) => db(x.loud)));
  const range = (/** @type {number[]} */ v) => (Math.max(...v) - Math.min(...v) < 0.05 ? Math.max(...v).toFixed(2) : `${Math.min(...v).toFixed(2)}~${Math.max(...v).toFixed(2)}`);
  console.log(`${name.padEnd(9)} ${(hi - lo < 0.5 ? hi.toFixed(1) : `${lo.toFixed(1)}~${hi.toFixed(1)}`).padStart(13)}   ${Math.max(...r.map((x) => db(x.high))).toFixed(1).padStart(10)}   ${Math.max(...r.map((x) => db(x.peak))).toFixed(1).padStart(12)}   ${range(r.map((x) => x.dur)).padStart(12)}   ${range(r.map((x) => x.wait)).padStart(10)}`);
}
await browser.close(); server.close?.(); process.exit(0);
