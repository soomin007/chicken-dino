// 배경음악이 브라우저에서 제대로 되풀이되는지와 스피커로 나가기 직전에 얼마나 큰지 잰다.   node scripts/musiclevel.mjs
// 게임의 sound.js 를 그대로 불러서 곡을 틀고, 나가는 소리를 통째로 받아 적는다(소리는 꺼 둔 채로 잰다).
// 곡마다 적는 것
//   풀린 모양: 브라우저가 파일을 풀었을 때의 표본 수, 채널 수, 길이
//   앞뒤가 같은가: 되풀이 구간의 끝 주변과 처음 주변의 소리가 같은 정도(곡의 크기에 비한 차이, dB). 작을수록 이음매가 없다
//   크기: 구간 전체의 크기에 트는 크기를 곱한 값(dB)과, 실제로 5초 동안 나온 소리의 크기가 계산한 값과 맞는지
//   이음매: 구간의 끝 3초 앞에서 틀어서 끝을 지나가게 하고, 넘어간 앞뒤 0.2초가 파일의 끝과 처음 그대로인지(1에 가까울수록 같다)와 소리가 비는 곳이 없는지.
//           앞과 뒤가 어긋난 시간이 0이면 끝에서 처음으로 넘어갈 때 시간이 비거나 겹치지 않은 것이다
//   다시 틀기: 껐다가 다시 틀 때 파일의 어디에서 시작하는지. 멈춘 자리에서 잇는 곡은 이어지고, 아닌 곡은 처음(첫 박의 0.15초 앞)에서 시작해야 한다
//   소리 끄기: 소리를 끄면 0.7초 뒤에 조용한지, 다시 켜면 나오는지
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const PORT = 4883, server = await serve(PORT);
const browser = await chromium.launch({ args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
await page.addInitScript(() => {
  const w = /** @type {any} */ (window); w.__starts = []; w.__near = 0;
  const conn = AudioNode.prototype.connect;
  // 스피커로 가는 소리를 모두 한 곳(hub)에 모은다. 거기에 받아 적는 장치를 단다
  AudioNode.prototype.connect = /** @this {AudioNode} */ function (/** @type {any} */ dst, /** @type {any[]} */ ...r) {
    if (!(dst instanceof AudioDestinationNode)) return /** @type {any} */ (conn).call(this, dst, ...r);
    const c = /** @type {any} */ (dst.context);
    if (!c.__hub) { c.__hub = c.createGain(); conn.call(c.__hub, dst); }
    return conn.call(this, c.__hub);
  };
  // 받아 적는 장치는 소리를 만드는 쪽에서 돈다(AudioWorklet). 화면 쪽에서 받아 적으면(ScriptProcessor) 조각이 빠지거나 몇 ms 씩 밀려서 이음매를 잴 수 없었다
  w.__tap = async (/** @type {any} */ ctx) => {
    const code = `class Tap extends AudioWorkletProcessor {
      constructor() { super(); this.f = []; this.l = []; this.r = []; this.port.onmessage = () => { this.port.postMessage({ f: this.f, l: this.l, r: this.r }); this.f = []; this.l = []; this.r = []; }; }
      process(inputs) { const i = inputs[0]; if (i && i.length) { this.f.push(currentFrame); this.l.push(i[0].slice()); this.r.push((i[1] || i[0]).slice()); } return true; }
    }
    registerProcessor('tap', Tap);`;
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    const node = new AudioWorkletNode(ctx, 'tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2] });
    const off = ctx.createGain(); off.gain.value = 0;
    conn.call(ctx.__hub, node); conn.call(node, off); conn.call(off, ctx.destination);
    w.__take = () => new Promise((ok) => { node.port.onmessage = (/** @type {any} */ e) => ok(e.data); node.port.postMessage(0); });
  };
  // 되풀이하는 소리가 어디서 시작하는지 적어 두고, 시키면 구간의 끝 가까이에서 시작하게 바꾼다
  const begin = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = /** @this {AudioBufferSourceNode} */ function (/** @type {any} */ when, /** @type {any} */ offset, /** @type {any} */ dur) {
    if (!this.loop) return dur === undefined ? begin.call(this, when, offset) : begin.call(this, when, offset, dur);
    if (w.__near) offset = this.loopEnd - w.__near;
    w.__starts.push({ when, offset, node: this });
    return begin.call(this, when, offset);
  };
  const AC = window.AudioContext; w.__ctx = null;
  window.AudioContext = /** @type {any} */ (function () { const c = new AC(); w.__ctx = c; return c; });
});
// 게임 화면은 띄우지 않는다. 화면을 그리느라 바쁘면 받아 적는 소리에 빈 곳이 생긴다. 같은 주소의 없는 페이지에서 소리 모듈만 불러 쓴다
await page.goto(`http://127.0.0.1:${PORT}/blank.html`).catch(() => {});
await page.waitForTimeout(300);

const rows = await page.evaluate(async (dump) => {
  const w = /** @type {any} */ (window); w.__dump = dump;
  const sound = await import(new URL('src/sound.js', document.baseURI).href);
  const { MUSIC } = await import(new URL('src/musicmap.js', document.baseURI).href);
  sound.setMuted(false); sound.start();
  const ctx = /** @type {AudioContext} */ (w.__ctx), sr = ctx.sampleRate;
  await w.__tap(ctx);
  const sleep = (/** @type {number} */ s) => new Promise((ok) => setTimeout(ok, s * 1000));
  const db = (/** @type {number} */ v) => (v > 0 ? 20 * Math.log10(v) : -120);
  /** 받아 적은 소리를 한 줄로 편다(두 채널). 조각마다 몇째 표본인지가 적혀 있어서 제자리에 놓인다. 소리가 없던 동안은 비어 있다 */
  const tape = async () => {
    const d = /** @type {{ f: number[], l: Float32Array[], r: Float32Array[] }} */ (await w.__take()), f0 = /** @type {number} */ (d.f[0]);
    const n = /** @type {number} */ (d.f[d.f.length - 1]) + 128 - f0, l = new Float32Array(n), r = new Float32Array(n);
    d.f.forEach((f, i) => { l.set(/** @type {Float32Array} */ (d.l[i]), f - f0); r.set(/** @type {Float32Array} */ (d.r[i]), f - f0); });
    return { f0, l, r };
  };
  /** 두 채널의 크기 @param {Float32Array} l @param {Float32Array} r @param {number} a @param {number} b */
  const rms = (l, r, a, b) => { let s = 0; for (let i = a; i < b; i++) s += /** @type {number} */ (l[i]) ** 2 + /** @type {number} */ (r[i]) ** 2; return Math.sqrt(s / (2 * Math.max(1, b - a))); };
  // 먼저 두 곡을 모두 틀어 보며 받아 적고, 계산은 다 끝난 뒤에 한다(계산하느라 화면이 바쁘면 받아 적는 조각이 빠진다)
  /** @type {any[]} */ const marks = [];
  for (const name of Object.keys(MUSIC)) {
    await sound.fetchMusic(name);
    // 처음부터 틀고 6초
    w.__starts.length = 0; sound.music(name); await sleep(6.4);
    const first = w.__starts[0];
    // 껐다가 다시 튼다
    const stopped = ctx.currentTime; sound.music(null); await sleep(0.9);
    w.__starts.length = 0; sound.music(name); await sleep(0.4); const again = w.__starts[0];
    // 소리를 껐다 켠다
    sound.setMuted(true); await sleep(0.8); const q0 = ctx.currentTime; await sleep(0.4); const q1 = ctx.currentTime;
    sound.setMuted(false); await sleep(1.5); const p1 = ctx.currentTime;
    sound.music(null); await sleep(0.9);
    // 구간의 끝 3초 앞에서 틀어 끝을 지나가게 한다
    w.__near = 3; w.__starts.length = 0; sound.music(name); await sleep(6.3); const wrap = w.__starts[0]; w.__near = 0;
    sound.music(null); await sleep(0.9);
    marks.push({ name, first, again, stopped, q0, q1, p1, wrap });
  }
  const { f0, l, r } = await tape(), at = (/** @type {number} */ t) => Math.round(t * sr) - f0;
  const out = [];
  for (const { name, first, again, stopped, q0, q1, p1, wrap } of marks) {
    const m = MUSIC[name], buf = /** @type {AudioBuffer} */ (first.node.buffer), L = buf.getChannelData(0), R = buf.getChannelData(1), br = buf.sampleRate;
    // 앞뒤가 같은가
    const span = Math.round(0.4 * br), a0 = Math.round(m.lead * br), b0 = Math.round((m.lead + m.len) * br);
    let e = 0, s = 0; for (let u = -span; u < span; u++) { e += (/** @type {number} */ (L[b0 + u]) - /** @type {number} */ (L[a0 + u])) ** 2; s += /** @type {number} */ (L[a0 + u]) ** 2; }
    // 계산한 크기
    const whole = rms(L, R, a0, b0) * m.vol;
    const o = Math.round((first.offset + 1.2) * br), want5 = rms(L, R, o, o + Math.round(5 * br)) * m.vol, got5 = rms(l, r, at(first.when + 1.2), at(first.when + 6.2));
    // 이음매: 넘어간 때는 튼 때에서 3초 뒤다. 소리는 시킨 때보다 몇 ms 늦게 나오기 시작한다
    const iw = at(wrap.when + 3), k = Math.round(0.2 * sr);
    /**
     * 나온 소리와 파일의 한 대목이 같은 정도. 0.05초 안에서 밀어 가며 가장 잘 맞는 자리를 찾는다.
     * @param {number} i0 나온 소리의 자리 @param {number} f0 파일의 자리(초) @returns {[number, number]} 같은 정도와 밀린 표본 수
     */
    const same = (i0, f0) => {
      const y = new Float32Array(k); let yy = 0;
      for (let i = 0; i < k; i++) { const p = (f0 + i / sr) * br, j = Math.floor(p), fr = p - j; y[i] = /** @type {number} */ (L[j]) * (1 - fr) + /** @type {number} */ (L[j + 1]) * fr; yy += /** @type {number} */ (y[i]) ** 2; }
      let best = -2, lag = 0;
      for (let d = -Math.round(0.005 * sr); d <= Math.round(0.05 * sr); d++) { let xy = 0, xx = 0; for (let i = 0; i < k; i++) { const x = /** @type {number} */ (l[i0 + d + i]); xy += x * /** @type {number} */ (y[i]); xx += x * x; } const c = xy / Math.sqrt(xx * yy + 1e-20); if (c > best) { best = c; lag = d; } }
      return [best, lag];
    };
    const [before, lagA] = same(iw - k, m.lead + m.len - 0.2), [after, lagB] = same(iw, m.lead);
    // 넘어간 자리 앞뒤 0.02초에서 가장 조용한 0.002초를, 앞뒤 0.1초의 가운데 값과 비교한다
    const win = Math.round(0.002 * sr), mid = iw + lagB, lv = [];
    for (let i = mid - Math.round(0.1 * sr); i < mid + Math.round(0.1 * sr); i += win) lv.push(rms(l, r, i, i + win));
    const sorted = [...lv].sort((x, y) => x - y), med = /** @type {number} */ (sorted[sorted.length >> 1]);
    let low = 1e9; for (let i = (lv.length >> 1) - 10; i < (lv.length >> 1) + 10; i++) low = Math.min(low, /** @type {number} */ (lv[i]));
    out.push({
      name, rate: br, ch: buf.numberOfChannels, dur: buf.duration, ends: db(Math.sqrt(e / (s + 1e-20))), whole: db(whole), want5: db(want5), got5: db(got5),
      before, after, late: lagB / sr * 1000, slip: (lagA - lagB) / sr * 1000, gap: db(low / (med + 1e-20)),
      firstAt: first.offset - m.lead, againAt: again.offset - m.lead, played: stopped - first.when,
      quiet: db(rms(l, r, at(q0), at(q1))), back: db(rms(l, r, at(p1 - 0.5), at(p1))),
      dump: w.__dump ? Array.from(l.subarray(mid - sr, mid + sr)) : null,
    });
  }
  return { sr, out };
}, process.argv.includes('--dump'));
// --dump 을 주면 넘어간 자리 앞뒤 1초씩의 소리를 scripts/out/music/ 에 적어 둔다(왼쪽 채널, 32비트 실수). 이음매가 이상할 때 파이썬으로 들여다보려는 것이다
if (process.argv.includes('--dump')) { const { writeFileSync } = await import('node:fs'); for (const x of rows.out) if (x.dump) writeFileSync(new URL(`./out/music/${x.name}-wrap-${rows.sr}.f32`, import.meta.url), Buffer.from(new Float32Array(x.dump).buffer)); }

console.log(`브라우저의 표본 수 ${rows.sr}`);
for (const x of rows.out) {
  console.log(`[${x.name}]`);
  console.log(`  풀린 모양: ${x.rate}Hz, ${x.ch}채널, ${x.dur.toFixed(2)}초 (${(x.rate * x.ch * 4 * x.dur / 1048576).toFixed(1)}MB)`);
  console.log(`  앞뒤가 같은가: 구간의 끝 주변과 처음 주변의 차이 ${x.ends.toFixed(1)}dB (곡의 크기에 비해)`);
  console.log(`  크기: 구간 전체 ${x.whole.toFixed(1)}dB. 5초 동안 나온 소리 ${x.got5.toFixed(1)}dB, 계산한 값 ${x.want5.toFixed(1)}dB`);
  console.log(`  이음매: 넘어가기 앞 ${x.before.toFixed(3)}, 넘어간 뒤 ${x.after.toFixed(3)}, 앞과 뒤가 어긋난 시간 ${x.slip.toFixed(3)}ms, 가장 조용한 0.002초는 주변보다 ${x.gap.toFixed(1)}dB (소리는 시킨 때보다 ${x.late.toFixed(1)}ms 늦게 나옴)`);
  console.log(`  다시 틀기: 처음에는 구간의 ${x.firstAt.toFixed(2)}초에서, ${x.played.toFixed(1)}초 듣고 끈 뒤에는 ${x.againAt.toFixed(2)}초에서 시작`);
  console.log(`  소리 끄기: 끈 동안 ${x.quiet.toFixed(1)}dB, 다시 켠 뒤 ${x.back.toFixed(1)}dB`);
}
await browser.close(); server.close?.(); process.exit(0);
