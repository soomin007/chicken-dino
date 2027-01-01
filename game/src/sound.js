// @ts-check
// 효과음과 목소리. 처음 누르는 단추에서 start() 를 불러야 소리가 난다.
// 효과음은 녹음한 소리다. 모두 한 파일(assets/sfx.mp3)에 한 줄로 이어져 있고, 이름마다 그 파일의 어느 자리인지는 sfxmap.js 에 적혀 있다.
// 그 파일과 자리표는 scripts/sfx.py 가 만든다. 어느 녹음에서 온 소리인지는 docs/효과음-출처.md 에 있다.
// 목소리는 처음 이야기를 들려주는 줄들이다(say). 효과음과 같은 길로 나가므로 소리를 끄면 함께 꺼진다.
// 목소리가 나오는 동안에는 효과음만 조금 낮춘다. 큰 소리가 울릴 때 말이 묻히지 않게 하려는 것이다.
// 배경음악은 화면이 바라는 곡 하나를 끝없이 되풀이해 튼다(music). 곡의 파일과 되풀이 구간은 musicmap.js 에 적혀 있고 scripts/music.py 가 만든다.
// 배경음악, 효과음, 목소리는 각각 크기를 조절하는 마디(knobs)를 지나간다. 설정 창이 setLevel 로 그 크기를 바꾼다.
import { SFX_URL, MARK, SFX } from './sfxmap.js';
import { MUSIC, MUSIC_RATE } from './musicmap.js';

/** @type {AudioContext|null} */
let ac = null;
/** @type {GainNode|null} */
let out = null;
/** @type {GainNode|null} 효과음만 지나는 길 */
let fx = null;
let muted = false;
/** @typedef {'music'|'sfx'|'voice'} Kind */
/** 설정에서 고른 크기. 1이 소리를 만들 때 맞춰 둔 크기다 @type {Record<Kind, number>} */
const level = { music: 1, sfx: 1, voice: 1 };
/** 배경음악, 효과음, 목소리가 각각 지나가는 길목 @type {Record<Kind, GainNode>|null} */
let knobs = null;
/** @type {Record<string, number>} 같은 소리가 겹쳐 쏟아지지 않게, 마지막으로 낸 때를 적어 둔다 */
const last = {};

export function start() {
  // 다른 앱에 갔다 오면 멈춰 있을 수 있다. 화면을 누를 때마다 불러서 다시 깨운다
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
  try {
    const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    const comp = ac.createDynamicsCompressor();
    out = ac.createGain(); out.gain.value = muted ? 0 : 0.5;
    const a = ac, knob = (/** @type {Kind} */ kind, /** @type {AudioNode} */ to) => { const g = a.createGain(); g.gain.value = level[kind]; g.connect(to); return g; };
    knobs = { music: knob('music', ac.destination), sfx: knob('sfx', out), voice: knob('voice', out) };
    fx = ac.createGain(); fx.connect(knobs.sfx);
    out.connect(comp); comp.connect(ac.destination);
  } catch { ac = null; }
  retune();
}

/** @param {boolean} m */
export function setMuted(m) { muted = m; if (out) out.gain.value = m ? 0 : 0.5; retune(); }

/**
 * 소리의 크기를 바꾼다. 소리가 켜지기 전에도 부를 수 있다.
 * 귀에는 크기가 곱으로 들리므로 눈금을 1.5제곱해서 쓴다. 눈금 7이 만들 때 맞춰 둔 크기(1배)이고, 10이면 1.7배(4.6dB 더 큼), 3이면 0.28배(11dB 작음)다.
 * @param {Kind} kind @param {number} v 눈금. 0에서 10까지
 */
export function setLevel(kind, v) {
  level[kind] = (v / 7) ** 1.5;
  if (!ac || !knobs) return;
  // 뚝뚝 끊기지 않게 아주 잠깐에 걸쳐 바꾼다. 소리가 안 나는 동안에는 브라우저가 이 변화를 미뤄 두었다가 다음 소리가 날 때 시작하므로, 끝난 값을 따로 못 박아 둔다
  const gain = knobs[kind].gain, now = ac.currentTime;
  gain.cancelScheduledValues(now); gain.setTargetAtTime(level[kind], now, 0.015); gain.setValueAtTime(level[kind], now + 0.15);
}

/** 화면이 가려지면 소리를 멈춘다 @param {boolean} on */
export function awake(on) { if (!ac) return; if (on) ac.resume().catch(() => {}); else ac.suspend().catch(() => {}); }

/** 목소리의 크기. 효과음에 묻히면 올리고, 혼자 너무 크면 내린다 */
const VOICE = 1.2;
/** 목소리가 나오는 동안의 효과음 크기. 1이면 낮추지 않는다 */
const UNDER = 0.5;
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
  if (!ac || !knobs) return;
  const a = ac, to = knobs.voice, mine = talk, asked = a.currentTime;
  clip(u).then((b) => {
    if (!b || mine !== talk || a.currentTime - asked > 0.6) return;
    const s = a.createBufferSource(), g = a.createGain();
    s.buffer = b; g.gain.value = VOICE; s.connect(g); g.connect(to); s.onended = () => { speaking.delete(s); duck(); };
    speaking.add(s); s.start(); duck();
  });
}
/** 나오던 목소리를 멈춘다 */
export function hush() {
  talk++;
  for (const s of speaking) { try { s.stop(); } catch { /* 이미 끝난 소리 */ } }
  speaking.clear(); duck();
}

/** @type {AudioBuffer|null} 풀어 둔 효과음 묶음 */
let bank = null;
/** 묶음을 풀었을 때 앞에 덧붙은 빈 시간(초). 브라우저마다 달라서, 묶음 맨 앞에 넣어 둔 표시음이 어디서 나오는지로 잰다 */
let shift = 0;
/** @type {Promise<void>|null} 묶음을 받아 푸는 일 */
let fetching = null;
/** 묶음을 받지 못했을 때 마지막으로 다시 받아 본 때(초) */
let retried = 0;

/** 효과음 묶음을 받아서 풀어 둔다. 단추를 누르기 전에도 부를 수 있다. 다 풀리면(또는 받지 못하면) 끝난다 @returns {Promise<void>} */
export function fetchSfx() {
  if (!fetching) {
    fetching = (async () => {
      try {
        const r = await fetch(new URL(SFX_URL, document.baseURI).href);
        if (!r.ok) throw new Error(String(r.status));
        const data = await r.arrayBuffer();
        const OC = window.OfflineAudioContext || /** @type {any} */ (window).webkitOfflineAudioContext;
        const oc = /** @type {OfflineAudioContext} */ (new OC(1, 1, 44100));
        // 옛 사파리는 약속을 돌려주지 않고 다 풀리면 넘겨준 함수를 부른다
        const b = await /** @type {Promise<AudioBuffer>} */ (new Promise((ok, fail) => { const p = oc.decodeAudioData(data, ok, fail); if (p && p.catch) p.catch(fail); }));
        const d = b.getChannelData(0), n = Math.min(d.length, Math.floor(b.sampleRate * 0.5));
        let i = 0; while (i < n && Math.abs(/** @type {number} */ (d[i])) < 0.2) i++;
        shift = i < n ? i / b.sampleRate - MARK : 0;
        bank = b;
      } catch { fetching = null; }
    })();
  }
  return fetching;
}

/** @type {Record<string, number>} 이름마다 지금까지 몇 번 냈는지. 여러 가지 소리를 차례로 돌려 쓴다 */
const turn = {};
/** 낼 때마다 높이를 조금씩 달리하는 차례. 같은 소리가 이어져도 기계처럼 똑같이 들리지 않게 한다 */
const BEND = [0, 0.6, -0.8, 0.3, -0.4, 1, -0.2, 0.8, -1, 0.5, -0.6];

/** @param {string} name */
export function play(name) {
  if (!ac || !fx || muted) return;
  const s = SFX[name]; if (!s) return;
  const now = ac.currentTime;
  // 아직 받지 못했으면 이번 소리는 넘어간다. 받다가 끊겼으면 가끔 다시 받아 본다
  if (!bank) { if (!fetching && now - retried > 5) { retried = now; fetchSfx(); } return; }
  if (now - (last[name] ?? -9) < s[0]) return;
  last[name] = now;
  const n = turn[name] = (turn[name] ?? -1) + 1, spot = /** @type {[number, number]} */ (s[3][n % s[3].length]);
  const src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = bank; src.playbackRate.value = 1 + s[2] * /** @type {number} */ (BEND[n % BEND.length]); g.gain.value = s[1];
  src.connect(g); g.connect(fx); src.start(0, Math.max(0, spot[0] + shift), spot[1]);
}

// 배경음악. 효과음과 달리 소리를 누르는 장치를 거치지 않고, 크기를 조절하는 길목만 지나서 스피커로 나간다. 큰 효과음이 날 때 음악이 함께 출렁이지 않게 하려는 것이다.
// 곡은 파일 하나를 통째로 풀어 두고 그 안의 한 구간을 되풀이한다. 파일의 앞뒤에는 구간의 끝과 처음이 0.5초씩 덧대어 있어서,
// 브라우저가 mp3 를 풀 때 앞에 빈 시간을 조금 붙여도 이음매가 생기지 않는다.
/** 곡을 끌 때 줄이는 시간, 멈춘 자리에서 이을 때 키우는 시간, 처음부터 틀 때 키우는 시간(초) */
const FADE_OUT = 0.5, FADE_IN = 0.8, FADE_TOP = 0.1;
/** 처음부터 틀 때는 구간의 첫 박보다 이만큼 앞에서 시작한다. 소리를 키우는 사이에 첫 박이 묻히지 않는다 */
const RUN_UP = 0.15;
/** @type {Record<string, AudioBuffer>} 풀어 둔 곡 */
const tunes = {};
/** @type {Record<string, Promise<void>>} 곡을 받아 푸는 일 */
const tuneJobs = {};
/** @type {Set<string>} 받지 못한 곡. 그 곡을 다시 바랄 때 한 번 더 받아 본다 */
const missed = new Set();
/** @type {string|null} 지금 화면이 바라는 곡 */
let wish = null;
/** @type {{ name: string, src: AudioBufferSourceNode, g: GainNode, at: number, from: number, rise: number, vol: number }|null} 지금 나오는 곡 */
let tune = null;
/** @type {Record<string, number>} 곡마다 멈춘 자리(구간의 처음에서 몇 초) */
const left = {};

/** 배경음악 한 곡을 받아서 풀어 둔다. 단추를 누르기 전에도 부를 수 있다. 다 풀리면 바라던 곡을 튼다 @param {string} name @returns {Promise<void>} */
export function fetchMusic(name) {
  const m = MUSIC[name]; if (!m) return Promise.resolve();
  let job = tuneJobs[name];
  if (!job) {
    job = tuneJobs[name] = (async () => {
      try {
        const r = await fetch(new URL(m.url, document.baseURI).href);
        if (!r.ok) throw new Error(String(r.status));
        const data = await r.arrayBuffer();
        const OC = window.OfflineAudioContext || /** @type {any} */ (window).webkitOfflineAudioContext;
        // 곡은 길어서 표본 수를 낮춰 푼다(두 곡에 34MB쯤). 낮은 표본 수를 못 쓰는 옛 브라우저에서는 44100으로 푼다
        /** @type {OfflineAudioContext} */ let oc;
        try { oc = new OC(2, 1, MUSIC_RATE); } catch { oc = new OC(2, 1, 44100); }
        tunes[name] = await new Promise((ok, fail) => { const p = oc.decodeAudioData(data, ok, fail); if (p && p.catch) p.catch(fail); });
        retune();
      } catch { delete tuneJobs[name]; missed.add(name); }
    })();
  }
  return job;
}

/**
 * 배경음악을 바꾼다. null 이면 끈다. 같은 곡이 이미 나오고 있으면 그대로 둔다.
 * 소리가 아직 켜지지 않았거나 곡을 덜 받았으면 바라는 곡만 적어 두었다가, 준비되는 대로 튼다.
 * @param {string|null} name
 */
export function music(name) {
  wish = name;
  if (name && missed.delete(name)) fetchMusic(name);
  retune();
}

/** 바라는 곡과 나오는 곡을 맞춘다 */
function retune() {
  if (!ac || !knobs) return;
  const want = muted ? null : wish, now = ac.currentTime;
  if (tune && tune.name === want) return;
  if (tune) {
    const t = tune, m = MUSIC[t.name];
    // 키우는 중에 꺼질 수도 있으니 지금의 크기를 계산해서 거기서부터 줄인다
    const level = t.vol * Math.min(1, (now - t.at) / t.rise);
    t.g.gain.cancelScheduledValues(now); t.g.gain.setValueAtTime(level, now); t.g.gain.linearRampToValueAtTime(0, now + FADE_OUT);
    try { t.src.stop(now + FADE_OUT + 0.05); } catch { /* 이미 멈춘 곡 */ }
    if (m) left[t.name] = (((t.from + now - t.at) % m.len) + m.len) % m.len;
    tune = null;
  }
  if (!want) return;
  const m = MUSIC[want], b = tunes[want];
  if (!m || !b) return;
  // 멈춘 자리에서 잇는 곡은 천천히 키우고, 처음부터 트는 곡은 첫 박의 조금 앞에서 짧게 키운다
  const kept = m.keep ? left[want] : undefined;
  const from = kept ?? -RUN_UP, rise = kept === undefined ? FADE_TOP : FADE_IN;
  const src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = b; src.loop = true; src.loopStart = m.lead; src.loopEnd = m.lead + m.len;
  g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(m.vol, now + rise);
  src.connect(g); g.connect(knobs.music); src.start(now, m.lead + from);
  tune = { name: want, src, g, at: now, from, rise, vol: m.vol };
}
