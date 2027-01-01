// @ts-check
// 효과음. 녹음한 소리 없이 그 자리에서 만들어 낸다. 처음 누르는 단추에서 start() 를 불러야 소리가 난다.

/** @type {AudioContext|null} */
let ac = null;
/** @type {GainNode|null} */
let out = null;
let muted = false;
/** @type {Record<string, number>} 같은 소리가 겹쳐 쏟아지지 않게, 마지막으로 낸 때를 적어 둔다 */
const last = {};

export function start() {
  if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
  try {
    const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    const comp = ac.createDynamicsCompressor();
    out = ac.createGain(); out.gain.value = muted ? 0 : 0.5;
    out.connect(comp); comp.connect(ac.destination);
  } catch { ac = null; }
}

/** @param {boolean} m */
export function setMuted(m) { muted = m; if (out) out.gain.value = m ? 0 : 0.5; }

/** 화면이 가려지면 소리를 멈춘다 @param {boolean} on */
export function awake(on) { if (!ac) return; if (on) ac.resume().catch(() => {}); else ac.suspend().catch(() => {}); }

/**
 * 음 하나. 높이가 f0 에서 f1 로 미끄러진다.
 * @param {OscillatorType} type @param {number} f0 @param {number} f1 @param {number} dur @param {number} vol @param {number} [at] @param {number} [vib]
 */
function tone(type, f0, f1, dur, vol, at = 0, vib = 0) {
  if (!ac || !out) return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 11; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur); }
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
}

/** 바스락거리는 소리. @param {number} dur @param {number} vol @param {BiquadFilterType} kind @param {number} freq @param {number} [at] */
function noise(dur, vol, kind, freq, at = 0) {
  if (!ac || !out) return;
  const t = ac.currentTime + at, n = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  let seed = 12345 + Math.floor(t * 1000);
  for (let i = 0; i < n; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; d[i] = (seed / 2147483648 - 1) * (1 - i / n); }
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = buf; f.type = kind; f.frequency.value = freq; g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(out); src.start(t);
}

/** @type {Record<string, [number, () => void]>} 이름마다 [다시 낼 수 있을 때까지의 사이, 소리] */
const SOUNDS = {
  tap: [0.03, () => tone('triangle', 660, 520, 0.05, 0.12)],
  send: [0.05, () => { tone('square', 620, 880, 0.06, 0.07); tone('square', 760, 1040, 0.07, 0.07, 0.07); }],
  peck: [0.07, () => noise(0.04, 0.16, 'highpass', 2400)],
  kick: [0.09, () => { tone('sine', 170, 60, 0.11, 0.3); noise(0.05, 0.1, 'lowpass', 900); }],
  bite: [0.08, () => noise(0.06, 0.2, 'bandpass', 700)],
  fall: [0.06, () => tone('triangle', 420, 160, 0.14, 0.16)],
  egg: [0.08, () => { tone('sine', 520, 300, 0.12, 0.2); noise(0.03, 0.08, 'highpass', 3000, 0.1); }],
  lay: [0.2, () => tone('sine', 380, 560, 0.1, 0.14)],
  worm: [0.05, () => tone('triangle', 540, 820, 0.08, 0.17)],
  crow: [0.4, () => { tone('sawtooth', 520, 560, 0.11, 0.16); tone('sawtooth', 700, 760, 0.11, 0.17, 0.12); tone('sawtooth', 900, 860, 0.34, 0.2, 0.24, 16); tone('sawtooth', 840, 540, 0.24, 0.15, 0.58, 10); }],
  hatch: [0.05, () => { noise(0.04, 0.24, 'highpass', 1800); tone('square', 480, 1250, 0.1, 0.1, 0.03); }],
  stomp: [0.1, () => { tone('sine', 110, 38, 0.24, 0.5); noise(0.12, 0.2, 'lowpass', 500); }],
  spin: [0.1, () => noise(0.13, 0.13, 'bandpass', 1500)],
  grab: [0.2, () => { tone('square', 300, 240, 0.09, 0.08); tone('square', 240, 190, 0.12, 0.08, 0.1); }],
  stolen: [0.2, () => { tone('triangle', 392, 370, 0.16, 0.2); tone('triangle', 294, 262, 0.3, 0.2, 0.17); }],
  coop: [0.12, () => { tone('square', 190, 120, 0.07, 0.14); noise(0.05, 0.14, 'lowpass', 1200); }],
  den: [0.1, () => noise(0.1, 0.2, 'lowpass', 420)],
  ouch: [0.2, () => tone('sawtooth', 700, 330, 0.16, 0.14)],
  down: [0.5, () => { tone('sawtooth', 600, 200, 0.4, 0.18); }],
  win: [1, () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, 0.2, 0.6 + i * 0.13))],
  lose: [1, () => [392, 330, 262].forEach((f, i) => tone('triangle', f, f * 0.97, 0.34, 0.2, 0.3 + i * 0.24))],
  buy: [0.1, () => { tone('triangle', 660, 660, 0.09, 0.18); tone('triangle', 880, 880, 0.09, 0.18, 0.09); tone('triangle', 1320, 1320, 0.2, 0.16, 0.18); }],
  bone: [0.08, () => tone('triangle', 880, 1100, 0.07, 0.14)],
  // 가죽에 튕긴 부리, 오소리의 앞발, 큰 닭의 꼬리
  tink: [0.09, () => tone('square', 1500, 1200, 0.04, 0.05)],
  swipe: [0.12, () => { noise(0.16, 0.2, 'bandpass', 600); tone('sine', 140, 70, 0.14, 0.25); }],
  whip: [0.12, () => noise(0.2, 0.18, 'bandpass', 900)],
  // 구렁이가 삼키고 감는 소리, 오소리와 여우가 먹는 소리
  gulp: [0.2, () => { tone('sine', 300, 120, 0.16, 0.24); tone('sine', 160, 90, 0.1, 0.2, 0.14); }],
  coil: [0.2, () => tone('sawtooth', 220, 330, 0.22, 0.08, 0, 14)],
  munch: [0.15, () => { noise(0.05, 0.16, 'bandpass', 1200); noise(0.05, 0.16, 'bandpass', 1000, 0.09); }],
  // 놀라 내달리는 폴리시, 우두머리의 자루에서 떨어지는 알, 커지는 모이통
  dash: [0.2, () => { tone('sawtooth', 620, 980, 0.16, 0.13, 0, 18); noise(0.12, 0.08, 'highpass', 2000); }],
  sack: [0.2, () => { tone('triangle', 700, 500, 0.08, 0.18); tone('triangle', 900, 700, 0.1, 0.16, 0.08); }],
  grow: [0.2, () => { tone('triangle', 440, 660, 0.1, 0.18); tone('triangle', 660, 990, 0.14, 0.18, 0.1); }],
  // 닭장 문이 벌컥 열리고 병아리들이 쏟아져 나온다. 병아리마다 삐약(cheep)이 뒤따른다
  rush: [1, () => { tone('sine', 160, 52, 0.2, 0.5); noise(0.14, 0.24, 'lowpass', 800); [659, 784, 988, 1319].forEach((f, i) => tone('triangle', f, f, i === 3 ? 0.26 : 0.09, 0.18, 0.1 + i * 0.08)); }],
  // 처음 이야기: 병아리의 삐약, 살금살금 걷는 족제비, 밤과 아침, 솟아오르는 그림자, 쿵 내려앉는 제목
  cheep: [0.05, () => { tone('sine', 1500, 2100, 0.06, 0.07); tone('sine', 1700, 2300, 0.06, 0.06, 0.1); }],
  sneak: [0.05, () => tone('triangle', 208, 174, 0.09, 0.2)],
  night: [1, () => [659, 523, 392].forEach((f, i) => tone('sine', f, f, 0.5, 0.14, i * 0.22))],
  dawn: [1, () => [392, 494, 587].forEach((f, i) => tone('triangle', f, f, 0.2, 0.14, i * 0.12))],
  loom: [1, () => { tone('sine', 62, 46, 1.1, 0.5); tone('sawtooth', 124, 92, 0.9, 0.1); noise(0.6, 0.16, 'lowpass', 260); tone('triangle', 311, 294, 0.8, 0.1, 0.15); }],
  title: [1, () => { tone('sine', 100, 36, 0.3, 0.55); noise(0.14, 0.22, 'lowpass', 500); [392, 523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, i === 4 ? 0.5 : 0.16, 0.2, 0.22 + i * 0.1)); }],
};

/** @param {keyof typeof SOUNDS} name */
export function play(name) {
  if (!ac || muted) return;
  const s = SOUNDS[name]; if (!s) return;
  const now = ac.currentTime;
  if (now - (last[name] ?? -9) < s[0]) return;
  last[name] = now;
  s[1]();
}
