// @ts-check
// 효과음과 목소리. 처음 누르는 단추에서 start() 를 불러야 소리가 난다.
// 효과음은 녹음한 소리다. 모두 한 파일(assets/sfx.mp3)에 한 줄로 이어져 있고, 이름마다 그 파일의 어느 자리인지는 sfxmap.js 에 적혀 있다.
// 그 파일과 자리표는 scripts/sfx.py 가 만든다. 어느 녹음에서 온 소리인지는 docs/효과음-출처.md 에 있다.
// 목소리는 처음 이야기를 들려주는 줄들이다(say). 효과음과 같은 길로 나가므로 소리를 끄면 함께 꺼진다.
// 목소리가 나오는 동안에는 효과음만 조금 낮춘다. 큰 소리가 울릴 때 말이 묻히지 않게 하려는 것이다.
import { SFX_URL, MARK, SFX } from './sfxmap.js';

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
