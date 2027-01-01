// @ts-check
// 효과음. 녹음한 소리 없이 그 자리에서 만들어 낸다. 처음 누르는 단추에서 start() 를 불러야 소리가 난다.
// 녹음한 소리는 처음 이야기를 들려주는 목소리뿐이다(say). 효과음과 같은 길로 나가므로 소리를 끄면 함께 꺼진다.
// 목소리가 나오는 동안에는 효과음만 조금 낮춘다. 낮은 소리가 크게 울릴 때 말이 묻히지 않게 하려는 것이다.

/** @type {AudioContext|null} */
let ac = null;
/** @type {GainNode|null} */
let out = null;
/** @type {GainNode|null} 효과음만 지나는 길 */
let fx = null;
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
    fx = ac.createGain(); fx.connect(out);
    out.connect(comp); comp.connect(ac.destination);
  } catch { ac = null; }
}

/** @param {boolean} m */
export function setMuted(m) { muted = m; if (out) out.gain.value = m ? 0 : 0.5; }

/** 화면이 가려지면 소리를 멈춘다 @param {boolean} on */
export function awake(on) { if (!ac) return; if (on) ac.resume().catch(() => {}); else ac.suspend().catch(() => {}); }

/** 목소리의 크기. 효과음에 묻히면 올리고, 혼자 너무 크면 내린다 */
const VOICE = 1.2;
/** 목소리가 나오는 동안의 효과음 크기. 1이면 낮추지 않는다 */
const UNDER = 0.5;
/** 공룡 울음의 크기 */
const ROAR = 0.5;
/** @type {Map<string, Promise<ArrayBuffer | null>>} 받고 있는 목소리 파일 */
const raw = new Map();
/** @type {Map<string, Promise<AudioBuffer | null>>} 틀 수 있게 풀고 있는 목소리 */
const clips = new Map();
/** @type {Set<AudioBufferSourceNode>} 지금 나오고 있는 목소리 */
const speaking = new Set();
/** 목소리를 멈출 때마다 하나씩 오른다. 멈춘 뒤에 뒤늦게 풀린 목소리가 나오지 않게 한다 */
let talk = 0;

/** 목소리 파일을 미리 받는다. 단추를 누르기 전에도 부를 수 있다 @param {string[]} urls */
export function fetchVoice(urls) {
  for (const u of urls) if (!raw.has(u)) raw.set(u, fetch(u).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
}
/** @param {string} u @returns {Promise<AudioBuffer | null>} */
function clip(u) {
  let p = clips.get(u);
  if (!p && ac) {
    const a = ac; fetchVoice([u]);
    p = /** @type {Promise<ArrayBuffer | null>} */ (raw.get(u)).then((b) => (b ? a.decodeAudioData(b.slice(0)) : null)).catch(() => null);
    clips.set(u, p);
  }
  return p ?? Promise.resolve(null);
}
/** 받아 둔 목소리를 틀 수 있게 푼다. start() 뒤에 부른다 @param {string[]} urls */
export function readyVoice(urls) { for (const u of urls) clip(u); }
/** 목소리가 나오는 동안 효과음을 낮추고, 끝나면 천천히 되돌린다 */
function duck() { if (ac && fx) fx.gain.setTargetAtTime(speaking.size ? UNDER : 1, ac.currentTime, speaking.size ? 0.04 : 0.12); }
/** 목소리 한 줄을 튼다. 아직 다 받지 못했으면 조금 기다렸다가 틀고, 너무 늦으면 그 줄은 넘어간다 @param {string} u */
export function say(u) {
  if (!ac || !out) return;
  const a = ac, o = out, mine = talk, asked = a.currentTime;
  clip(u).then((b) => {
    if (!b || mine !== talk || a.currentTime - asked > 0.6) return;
    const s = a.createBufferSource(), g = a.createGain();
    s.buffer = b; g.gain.value = VOICE; s.connect(g); g.connect(o); s.onended = () => { speaking.delete(s); duck(); };
    speaking.add(s); s.start(); duck();
  });
}
/** 나오던 목소리를 멈춘다 */
export function hush() {
  talk++;
  for (const s of speaking) { try { s.stop(); } catch { /* 이미 끝난 소리 */ } }
  speaking.clear(); duck();
}

/**
 * 음 하나. 높이가 f0 에서 f1 로 미끄러진다.
 * @param {OscillatorType} type @param {number} f0 @param {number} f1 @param {number} dur @param {number} vol @param {number} [at] @param {number} [vib]
 */
function tone(type, f0, f1, dur, vol, at = 0, vib = 0) {
  if (!ac || !fx) return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 11; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur); }
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(fx); o.start(t); o.stop(t + dur + 0.02);
}

/** 바스락거리는 소리. @param {number} dur @param {number} vol @param {BiquadFilterType} kind @param {number} freq @param {number} [at] */
function noise(dur, vol, kind, freq, at = 0) {
  if (!ac || !fx) return;
  const t = ac.currentTime + at, n = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  let seed = 12345 + Math.floor(t * 1000);
  for (let i = 0; i < n; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; d[i] = (seed / 2147483648 - 1) * (1 - i / n); }
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = buf; f.type = kind; f.frequency.value = freq; g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(fx); src.start(t);
}

/**
 * 공룡의 울음. 목에서 나는 소리(높이가 어긋난 톱니 소리 둘을 거칠게 떨게 하고 일그러뜨린 것)를 입 모양을 흉내 낸 거름 둘에 통과시킨다.
 * 입을 벌렸다가 오므리듯 거름의 높이가 올랐다 내려가고, 소리의 높이는 살짝 치솟았다가 절반 가까이 길게 내려간다. 거기에 숨소리와 바닥의 울림을 얹는다.
 * 폰의 작은 스피커는 낮은 소리를 거의 못 내므로, 300Hz 위의 소리가 이야기 목소리만큼은 나오게 맞췄다(잰 값은 기획서).
 * 만든 소리라서 진짜 짐승 소리 같지는 않다. 녹음한 파일로 바꾸려면 say 처럼 받아서 틀면 된다.
 */
function roar() {
  if (!ac || !fx) return;
  const a = ac, t = a.currentTime, dur = 1.9;
  const throat = a.createGain(), lfo = a.createOscillator(), depth = a.createGain(), grit = a.createWaveShaper(), body = a.createGain();
  // 목이 거칠게 떨린다. 떨림은 끝으로 갈수록 느려진다
  throat.gain.value = 0.62; lfo.frequency.setValueAtTime(34, t); lfo.frequency.linearRampToValueAtTime(20, t + dur); depth.gain.value = 0.38; lfo.connect(depth); depth.connect(throat.gain);
  const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) curve[i] = Math.tanh(3.2 * (i / 511.5 - 1));
  grit.curve = curve; grit.oversample = '2x';
  for (const [f0, vol] of /** @type {[number, number][]} */ ([[124, 0.6], [176, 0.4]])) {
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * 0.8, t); o.frequency.linearRampToValueAtTime(f0, t + 0.18); o.frequency.exponentialRampToValueAtTime(f0 * 0.52, t + dur);
    g.gain.value = vol; o.connect(g); g.connect(throat); o.start(t); o.stop(t + dur + 0.05);
  }
  throat.connect(grit);
  // 입: 벌렸다가 오므린다
  for (const [f, open, q, vol] of /** @type {[number, number, number, number][]} */ ([[520, 820, 3, 2], [1150, 1700, 4, 1.1]])) {
    const m = a.createBiquadFilter(), g = a.createGain();
    m.type = 'bandpass'; m.Q.value = q; m.frequency.setValueAtTime(f, t); m.frequency.linearRampToValueAtTime(open, t + 0.3); m.frequency.linearRampToValueAtTime(f * 0.8, t + dur);
    g.gain.value = vol; grit.connect(m); m.connect(g); g.connect(body);
  }
  // 몸통의 낮은 울림과 바닥의 울림
  const chest = a.createBiquadFilter(), cg = a.createGain(), sub = a.createOscillator(), sg = a.createGain();
  chest.type = 'lowpass'; chest.frequency.value = 240; cg.gain.value = 0.35; grit.connect(chest); chest.connect(cg); cg.connect(body);
  sub.frequency.setValueAtTime(62, t); sub.frequency.exponentialRampToValueAtTime(38, t + dur); sg.gain.value = 0.25; sub.connect(sg); sg.connect(body); sub.start(t); sub.stop(t + dur + 0.05);
  // 숨소리
  const n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0), air = a.createBufferSource(), af = a.createBiquadFilter(), ag = a.createGain();
  let seed = 24680; for (let i = 0; i < n; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; d[i] = seed / 2147483648 - 1; }
  air.buffer = buf; af.type = 'bandpass'; af.frequency.value = 1400; af.Q.value = 0.7; ag.gain.value = 0.45; air.connect(af); af.connect(ag); ag.connect(body); air.start(t);
  // 확 터져서 0.9초쯤 버티다가 잦아든다
  body.gain.setValueAtTime(0.0001, t); body.gain.exponentialRampToValueAtTime(ROAR, t + 0.12); body.gain.linearRampToValueAtTime(ROAR * 0.85, t + 0.9);
  body.gain.exponentialRampToValueAtTime(ROAR * 0.12, t + 1.5); body.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  body.connect(fx); lfo.start(t); lfo.stop(t + dur + 0.05);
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
  // 처음 이야기: 병아리의 삐약, 살금살금 걷는 족제비, 밤과 아침, 솟아오르는 그림자, 공룡의 울음과 쿵 떨어지는 제목, 그 뒤의 짧은 가락
  cheep: [0.05, () => { tone('sine', 1500, 2100, 0.06, 0.07); tone('sine', 1700, 2300, 0.06, 0.06, 0.1); }],
  sneak: [0.05, () => tone('triangle', 208, 174, 0.09, 0.2)],
  night: [1, () => [659, 523, 392].forEach((f, i) => tone('sine', f, f, 0.5, 0.14, i * 0.22))],
  dawn: [1, () => [392, 494, 587].forEach((f, i) => tone('triangle', f, f, 0.2, 0.14, i * 0.12))],
  loom: [1, () => { tone('sine', 62, 46, 1.1, 0.5); tone('sawtooth', 124, 92, 0.9, 0.1); noise(0.6, 0.16, 'lowpass', 260); tone('triangle', 311, 294, 0.8, 0.1, 0.15); }],
  roar: [1, roar],
  slam: [1, () => { tone('sine', 100, 34, 0.4, 0.6); noise(0.18, 0.26, 'lowpass', 480); noise(0.09, 0.3, 'bandpass', 1300); }],
  fanfare: [1, () => [392, 523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, i === 4 ? 0.5 : 0.16, 0.2, i * 0.1))],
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
