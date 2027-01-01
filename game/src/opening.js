// @ts-check
// 처음 온 사람에게 들려주는 스물일곱 초쯤의 이야기. 싸움 화면과 같은 점토 그림을 같은 방식으로 놓고 움직인다.
// 장면은 다섯이다. 볕 좋은 마당, 밤손님, 꼬끼오, 굴 앞, 조상님의 뼈. 끝에는 잠깐 숨을 죽였다가 카메라가 물러나고, 공룡의 울음과 함께 제목이 쿵 떨어진다.
// 인형은 한 장씩 찍은 것처럼 1초에 열두 번만 움직이고, 카메라는 부드럽게 움직인다.
import { draw, drawBg, px, filesFor, silhouette, bgOf } from './assets.js';
import { el, put, button, words } from './dom.js';
import * as sound from './sound.js';

const FONT = 'Jua, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const CREAM = '#fbf2d8', INK = '#2c1a10', GOLD = '#f5c236';
/**
 * 끝 장면의 박자 [사용자 2027-01-01: 뼈 장면 뒤에 텀을 더 주고, 줌 아웃한 뒤에 울음과 함께 로고가 떨어지게].
 * 뼈 장면이 시작되고 PULL 초 뒤에 카메라가 PULL_LEN 초 동안 물러나고, 다 물러나면 공룡이 울면서 제목이 떨어진다.
 * "The dinosaur." 가 2.9초쯤에 끝나므로 그 뒤 0.9초는 아무 일도 없이 그림자만 숨을 쉰다. 그때부터 울음까지는 소리도 없다.
 * 울음이 잦아드는 CALM 초 뒤에 마지막 자막과 나가는 단추가 뜨고, 제목을 읽는 목소리가 이어진다.
 * 제목 뒤에 나오던 짧은 가락은 뺐다 [사용자 2027-01-01: 로고 나올 때 도리리링 하는 음은 없는 게 낫다].
 */
const PULL = 3.8, PULL_LEN = 1.0, CALM = 1.3;
/**
 * 장면의 길이(초): 낮 마당, 밤손님, 꼬끼오, 굴 앞. 장면마다 말이 끝난 뒤 0.3초에서 0.4초를 쉬고 넘어간다.
 * 전에는 3.6, 4.8, 3.8, 4.6 이어서 말이 끝나자마자 장면이 바뀌거나 말이 다음 장면에 걸쳤다 [사용자 2027-01-01: 오프닝 호흡을 조금만 천천히].
 */
const LEN = { day: 4.1, night: 5.5, dawn: 4.4, den: 5.0 };
/** 장면이 바뀌는 때(초) */
const T = (() => { const night = LEN.day, dawn = night + LEN.night, den = dawn + LEN.dawn, bone = den + LEN.den; return { night, dawn, den, bone, title: bone + PULL + PULL_LEN }; })();
/** 들려주는 말. 때가 되면 아래 팻말의 글이 바뀐다 */
const TALE = [
  { at: 0, text: '옛날 옛날, 볕 좋은 농장 마당에 [수탉네 식구가 살았어요.]' },
  { at: T.night + 0.3, text: '그런데 어느 날 밤, 족제비들이 [살금살금 들어와서는...]' },
  { at: T.night + 2.9, text: '[알을 몽땅 훔쳐] 달아났지 뭐예요!' },
  { at: T.dawn + 0.5, text: '화가 난 수탉 대장이 [꼬끼오!] [닭들을 모두 깨웠어요.]' },
  { at: T.den + 0.2, text: '족제비 굴 앞까지 쫓아가 보니, [땅속에 뭔가 묻혀 있네요?]' },
  { at: T.bone + 0.5, text: '그건 닭의 먼 조상님, [공룡의 뼈였답니다!]' },
  { at: T.title + CALM, text: '뼈를 모아 옛 모습을 되찾고, [알을 찾아오세요!]' },
];
/** 훔쳐 갈 알이 놓인 자리 */
const EGGS = [{ x: 4.5, kind: 'chick' }, { x: 5.25, kind: 'fighter' }, { x: 6.0, kind: 'chick' }];
/** 족제비 셋. 각각 알 하나를 맡는다. in 은 밤이 된 뒤 들어오는 때, stop 은 멈추는 자리 */
const THIEVES = [{ in: 0.1, egg: 2, stop: 7.05 }, { in: 0.4, egg: 1, stop: 6.3 }, { in: 0.7, egg: 0, stop: 5.55 }];
/** 족제비가 나타나는 자리. 가장 넓은 화면에서도 코끝이 보이지 않을 만큼 멀다 */
const THIEF_FROM = 19.5, GRAB = 0.3, STEP = 1.6;
/** 족제비가 살금살금 걷는 법: 0.2초에 한 걸음 떼고 0.1초 멈춘다 */
const tiptoe = (/** @type {number} */ t) => { const n = Math.floor(t / 0.3), f = Math.min(1, (t - n * 0.3) / 0.2); return (n + f * f * (3 - 2 * f)) * STEP; };
/** 그만큼 가는 데 걸리는 시간. 걸음 중간의 빠르기를 거꾸로 풀어 찾는다 */
const tiptoeTime = (/** @type {number} */ d) => {
  const n = Math.floor(d / STEP), r = d / STEP - n; let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (m * m * (3 - 2 * m) < r) lo = m; else hi = m; }
  return n * 0.3 + 0.2 * lo;
};
const ease = (/** @type {number} */ p) => { const q = Math.min(1, Math.max(0, p)); return q * q * (3 - 2 * q); };
const back = (/** @type {number} */ p) => { const q = Math.min(1, Math.max(0, p)) - 1; return 1 + q * q * (2.7 * q + 1.7); };
const mix = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ p) => a + (b - a) * Math.min(1, Math.max(0, p));
/** 소리가 나는 때. 이야기의 시간으로 적는다 */
const CUES = [
  [0.2, 'cheep'], [0.6, 'peck'], [0.85, 'peck'], [1.2, 'worm'], [1.8, 'peck'], [2.05, 'peck'], [2.4, 'worm'], [3.8, 'cheep'],
  [T.night, 'night'], ...[0, 1, 2, 3, 4, 5, 6, 7].map((n) => [T.night + 0.1 + n * 0.3, 'sneak']),
  ...THIEVES.map((w) => [T.night + w.in + tiptoeTime(THIEF_FROM - w.stop), 'grab']),
  [T.night + 3.4, 'stolen'],
  [T.dawn, 'dawn'], [T.dawn + 0.45, 'ouch'], [T.dawn + 1.0, 'crow'], [T.dawn + 2.5, 'cheep'],
  [T.den + 2.62, 'peck'], [T.den + 2.87, 'peck'], [T.den + 3.12, 'peck'], [T.den + 3.37, 'peck'], [T.den + 3.5, 'bone'], [T.den + 4.15, 'tink'],
  [T.bone + 0.75, 'loom'], [T.bone + 0.95, 'cheep'],
  // 울음은 제목이 떨어지기 시작할 때 터져서 제목이 내려앉는 순간(0.14초 뒤)에 가장 커진다
  [T.title, 'roar'], [T.title + 0.14, 'slam'],
].map(([at, name]) => ({ at: /** @type {number} */ (at), name: /** @type {string} */ (name) })).sort((a, b) => a.at - b.at);

/**
 * 들려주는 목소리(영어). 이야기의 시간으로 적는다. 파일은 한 번에 읽힌 소리를 scripts/voice.mjs 가 줄마다 잘라 넣은 것이다.
 * 첫 줄은 마당이 보이고 0.5초 뒤에 나온다. 넷째 줄은 수탉이 다 울고 난 뒤에 나오고, 여섯째 줄은 둘로 잘라서 그림자가 솟은 뒤에 "The dinosaur." 가 나오게 했다. 제목을 읽는 마지막 줄은 공룡의 울음이 잦아든 뒤에 나온다.
 */
const VOICE = [[0.5, '1'], [T.night + 0.5, '2'], [T.night + 3.0, '3'], [T.dawn + 2.2, '4'], [T.den + 0.4, '5'], [T.bone, '6a'], [T.bone + 1.75, '6b'], [T.title + CALM + 0.6, '7']]
  .map(([at, name]) => ({ at: /** @type {number} */ (at), url: new URL(`assets/voice/tale-${name}.mp3`, document.baseURI).href }));

/** 표지가 뜨려면 있어야 하는 그림 파일: 마당과 수탉. 병아리와 싸움닭, 그리고 이야기의 나머지 그림은 표지를 보는 동안 받는다(오는 대로 그려진다) @returns {string[]} */
export function coverFiles() {
  return [...filesFor(['rooster.0.idle']), ...(bgOf('yard')?.tiles.slice(0, 2) ?? [])];
}
/** 이야기에 드는 그림 파일. 첫 판에 쓰는 그림과 거의 같아서, 이야기를 듣고 나면 첫 판이 바로 뜬다 @returns {string[]} */
export function openingFiles() {
  // 표지에 서 있는 병아리와 싸움닭(faces)을 먼저 받는다
  return [...new Set([...coverFiles(), ...filesFor(['chick.0.idle', 'fighter.0.idle']), ...filesFor(['rooster.0.', 'chick.0.', 'fighter.0.', 'weasel.0.', 'rooster.15.idle'], ['yard'])])];
}

/**
 * @param {HTMLElement} root
 * @param {() => void} onDone 이야기가 끝났거나 건너뛰었을 때
 * @param {{ again?: boolean, ready?: Promise<unknown> }} [o] again 은 지도에서 다시 보는 때다. 표지 없이 바로 시작한다. ready 는 이야기의 그림을 다 받으면 끝나는 약속이다
 * @returns {{ close: () => void }}
 */
export function openOpening(root, onDone, o = {}) {
  const canvas = /** @type {HTMLCanvasElement} */ (el('canvas', 'world'));
  const got = canvas.getContext('2d');
  if (!got) throw new Error('이 브라우저에서는 그림을 그릴 수 없습니다');
  const ctx = got;
  const tale = el('p', 'tale'); tale.setAttribute('role', 'status'); tale.hidden = true;
  const skip = button('ghost small skip', '건너뛰기', () => done());
  const logo = el('h1', 'logo'); logo.setAttribute('aria-label', '꼬꼬질라');
  // 표지를 보는 사이에 나머지 그림을 받는다. 아직 덜 왔으면 다 올 때까지 단추를 눌린 채로 둔다
  const startBtn = button('primary', '이야기 듣기', async () => { sound.start(); sound.play('tap'); sound.readyVoice(VOICE.map((v) => v.url)); startBtn.disabled = true; await o.ready; if (!closed) begin(); });
  const goBtn = button('primary', '마당으로 나가기', () => { sound.start(); sound.play('tap'); done(); }); goBtn.hidden = true;
  // 제목은 위에 뜨고, 아래 띠에는 이야기 글의 널과 단추가 놓인다. 표지에는 시작 단추만, 끝에는 마지막 글 옆에 나가는 단추가 온다
  const row = put(el('div', 'tale-row'), tale, startBtn, goBtn);
  const box = put(el('div', 'opening'), canvas, logo, row, skip);
  root.replaceChildren(box);

  let W = 0, H = 0, dpr = 1, s0 = 40, s = 40, gy = 0, k = 1, camX = 5.2;
  /** @type {'cover'|'play'|'title'} */ let mode = 'cover';
  let t = 3.0, clock = 0, last = performance.now(), raf = 0, closed = false, cue = 0, spoken = 0, said = -1, shake = 0;
  /** @type {{ x: number, y: number, vx: number, vy: number, size: number, color: string, t: number, life: number }[]} */ let dust = [];
  /** @type {Set<string>} 한 번만 일어나는 일 가운데 이미 일어난 것 */ const fired = new Set();
  // 확인용: 주소에 ?story=7.2 를 붙이면 이야기의 그때에 멈춰 서고, ?speed=4 를 붙이면 빨리 감는다
  const query = new URLSearchParams(location.search), speed = Math.max(1, Number(query.get('speed')) || 1), hold = query.get('story');
  let seed = 11;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    // 가로로 17에서 21단위가 보이게 한다. 싸움 화면보다 가까이에서 본다
    s0 = Math.max(W / 21, Math.min(W / 17, H / 9.2));
    gy = Math.round(H - 2.75 * s0);
  }

  const sx = (/** @type {number} */ x) => W / 2 + (x - camX) * s;
  const rowY = (/** @type {number} */ row) => (row * 0.38 + 0.12) * s;
  /** 인형이 움직이는 시간. 1초를 열두 장으로 끊는다 */
  const q = (/** @type {number} */ v) => Math.floor(v * 12) / 12;

  /** @typedef {{ flip?: boolean, sx?: number, sy?: number, rot?: number, lift?: number, alpha?: number, up?: number, size?: number }} Pose */
  /** @type {{ row: number, fn: () => void }[]} */ let ops = [];
  /** 발 디딘 자리에 그림을 놓는다. 앞줄에 선 것을 나중에 그려 뒷줄을 가리게 한다 @param {string} name @param {number} i @param {number} x @param {number} row @param {Pose} [p] */
  const actor = (name, i, x, row, p = {}) => { ops.push({ row, fn: () => draw(ctx, name, i, sx(x), gy + rowY(row) - (p.up ?? 0) * s, k * (p.size ?? 1), p) }); };
  /** 그림 위에 적는 짧은 말 @param {string} str @param {number} x @param {number} up 바닥줄에서 위로(단위) @param {number} size 글자 크기(단위) @param {{ color?: string, alpha?: number, rot?: number }} [p] */
  const word = (str, x, up, size, p = {}) => {
    ops.push({ row: 50, fn: () => {
      const px2 = Math.max(12, size * s);
      ctx.save(); ctx.translate(sx(x), gy - up * s); if (p.rot) ctx.rotate(p.rot);
      ctx.font = `${Math.round(px2)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = p.alpha ?? 1;
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, px2 * 0.2); ctx.strokeStyle = INK; ctx.strokeText(str, 0, 0); ctx.fillStyle = p.color ?? CREAM; ctx.fillText(str, 0, 0);
      ctx.restore();
    } });
  };
  /** 잠든 닭의 머리 위로 떠오르는 숨소리 @param {number} x @param {number} up @param {number} off */
  const snore = (x, up, off) => { const p = (clock * 0.5 + off) % 1; word('쿨', x + 0.5 + p * 0.7, up + p * 1.1, 0.45 + p * 0.3, { alpha: Math.sin(Math.PI * p) * 0.95, rot: -0.15 + p * 0.3 }); };
  /** 흙먼지를 날린다 @param {number} x @param {number} y @param {number} n @param {string} color */
  const puff = (x, y, n, color) => { for (let i = 0; i < n; i++) dust.push({ x: x + (rnd() - 0.5) * 0.7, y: y + rnd() * 0.3, vx: (rnd() - 0.5) * 3.4, vy: 1.2 + rnd() * 2.6, size: 0.14 + rnd() * 0.16, color, t: 0, life: 0.35 + rnd() * 0.25 }); };
  /** 이야기에서 한 번만 일어나는 일 @param {string} id @param {number} at @param {() => void} fn */
  const once = (id, at, fn) => { if (mode === 'play' && t >= at && !fired.has(id)) { fired.add(id); fn(); } };

  /** 닭 한 마리가 놀라서 폴짝 뛰는 높이. at 은 놀라는 때 @param {number} v @param {number} at */
  const hop = (v, at) => (v >= at && v < at + 0.32 ? Math.sin((Math.PI * (v - at)) / 0.32) * 0.55 : 0);
  /** 공룡이 우는 세기(0에서 1). 제목이 떨어질 때 확 커졌다가 울음이 잦아들면서 줄어든다. 그림자와 땅이 이만큼 떤다 */
  const roaring = () => { const w = t - T.title; return mode === 'play' && w > 0 ? ease(w / 0.16) * (1 - ease((w - 0.8) / 0.7)) : 0; };

  /** 닭장 앞마당. 낮, 밤, 새벽이 한자리에서 이어진다 */
  function home() {
    const n = t - T.night, d = t - T.dawn, asleep = n > 0.25 && d < 0.45, idle = Math.floor(clock * 2.4);
    actor('coop.it', 0, 0, -0.05);
    // 알 셋. 밤에 족제비가 하나씩 집어 간다
    EGGS.forEach((e, i) => {
      const w = THIEVES.find((x) => x.egg === i);
      if (w && n >= w.in + tiptoeTime(THIEF_FROM - w.stop) + GRAB * 0.5) return;
      actor(`egg.${e.kind}.whole`, 0, e.x, 1.0, { size: 1.3, rot: (n < 0 ? Math.sin(q(clock) * 3 + i * 2) * 0.05 : 0) + 0.0001, lift: 15 });
    });
    // 수탉: 알을 보러 걸어와서 지키고, 밤에는 자고, 새벽에 빈자리를 보고 놀라 운다. 그러고는 굴 쪽으로 나선다
    {
      const row = 0.55; let x = 8.7, name = 'rooster.0.idle', i = idle, flip = true, up = 0, sy = 1;
      if ((t > 0.45 && t < 1.25) || (t > 1.65 && t < 2.45)) { name = 'rooster.0.dig'; i = q(t) * 8; }
      else if (asleep) { i = 0; sy = 0.93 + Math.sin(clock * 2.2) * 0.015; snore(x - 1.1, 3.3, 0); }
      else if (d >= 0.45 && d < 0.95) { name = 'rooster.0.hurt'; i = 0; up = hop(d, 0.45); word('!', x - 0.9, 4.4 + up, 1.1, { color: GOLD, rot: -0.1 }); }
      else if (d >= 0.95 && d < 2.35) { name = 'rooster.0.crow'; flip = false; i = d < 1.05 ? 0 : 1 + (Math.floor(q(d) * 6) % 2); }
      else if (d >= 2.35) { name = 'rooster.0.walk'; flip = false; x = 8.7 + (q(d) - 2.35) * 5.4; i = ((x - 8.7) / 2.6) * 8; }
      actor(name, i, x, row, { flip, up, sy });
      if (d >= 1.05 && d < 2.3) {
        // 울음이 땅을 따라 퍼지고, 소리가 글자로 튀어나온다
        for (const at of [1.05, 1.5]) { const p = (d - at) / 0.75; if (p > 0 && p < 1) ops.push({ row: -5, fn: () => { const e = 1 - (1 - p) * (1 - p), rx = 7.5 * s * e; ctx.strokeStyle = GOLD; ctx.globalAlpha = (1 - p) * 0.9; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(sx(8.7), gy + rowY(row), rx, rx * 0.14, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; } }); }
        const p = (d - 1.05) / 1.25;
        word('꼬끼오!', 11.4 + p * 0.5, 4.2 + Math.sin(q(clock) * 40) * 0.05, 1.05 * back(p * 4), { color: GOLD, rot: -0.12, alpha: p > 0.85 ? (1 - p) / 0.15 : 1 });
      }
    }
    // 병아리 둘과 싸움닭: 낮에는 놀고, 밤에는 자고, 울음에 놀라 깨서 따라나선다
    /** @param {string} kind @param {number} x0 @param {number} row @param {number} wake 놀라 깨는 때 @param {number} go 걷기 시작하는 때 @param {number} stride @param {boolean} left 왼쪽을 보고 있는가 @param {number} off */
    const kin = (kind, x0, row, wake, go, stride, left, off) => {
      const base = `${kind}.0.`; let x = x0, name = base + 'idle', i = idle + off, flip = left, up = 0, sy = 1;
      if (asleep || (d >= 0.45 && d < wake)) { i = 0; sy = 0.92 + Math.sin(clock * 2.2 + off) * 0.015; snore(x - 0.3, kind === 'chick' ? 1.7 : 3.0, 0.3 + off * 0.37); }
      else if (d >= wake && d < go) { name = d < wake + 0.4 ? base + 'hurt' : base + 'idle'; flip = false; up = hop(d, wake); }
      else if (d >= go) { name = base + 'walk'; flip = false; x = x0 + (q(d) - go) * 5.6; i = ((x - x0) / stride) * 8; }
      else if (kind === 'chick' && n < 0) up = Math.abs(Math.sin(q(clock) * 5 + off)) * (off ? 0.1 : 0.22);
      actor(name, i, x, row, { flip, up, sy });
    };
    kin('chick', 3.7, 0.15, 1.12, 2.55, 1.5, false, 0);
    kin('chick', 7.0, 0.95, 1.2, 2.5, 1.5, true, 1);
    kin('fighter', 12.0, 0.3, 1.08, 2.3, 2.2, true, 2);
    // 족제비 셋이 살금살금 들어와 알을 하나씩 집어 들고 달아난다
    if (n > 0 && d < 0) THIEVES.forEach((w, j) => {
      const v = n - w.in; if (v < 0) return;
      const dist = THIEF_FROM - w.stop, arrive = tiptoeTime(dist), row = 0.8 + j * 0.12;
      if (v < arrive) { const g = tiptoe(q(v)); actor('weasel.0.walk', (g / 3.0) * 8, THIEF_FROM - g + 0.7, row, { up: Math.abs(Math.sin((v / 0.3) * Math.PI)) * 0.1 }); }
      else if (v < arrive + GRAB) actor('weasel.0.grab', Math.min(1, ((v - arrive) / GRAB) * 2), w.stop + 0.7, row);
      else { const run = (q(v) - arrive - GRAB) * 13; actor('weasel.0.carry', (run / 3.0) * 8, w.stop + run - 0.9, row); once('run' + j, T.night + w.in + arrive + GRAB, () => puff(w.stop + 0.4, 0.05, 4, '#cdbb8e')); }
    });
  }

  /** 족제비 굴 앞. 닭들이 쫓아와서 땅에 묻힌 뼈를 파낸다 */
  function den() {
    const u = t - T.den, v = t - T.bone, w = t - T.title, idle = Math.floor(clock * 2.4), BX = 32.4, DEN = 37.2;
    // 뼈의 그림자가 굴 위로 솟는다. 닭의 먼 조상인 공룡의 모습이다. 제목이 떨어질 때 몸을 부풀리고 떨면서 한 번 울고는 걷힌다(제목이 그 그림자의 이름이다)
    if (v > 0.7) ops.push({ row: -3, fn: () => {
      const sh = silhouette('rooster.15.idle', 0, '#1b120c'); if (!sh) return;
      const cry = roaring();
      const g = back((v - 0.7) / 0.5), K = k * 1.3 * (0.35 + 0.65 * g) * (1 + Math.sin(clock * 2.4) * 0.012) * (1 + 0.1 * cry);
      ctx.globalAlpha = (0.5 + 0.12 * cry) * Math.min(1, (v - 0.7) / 0.2) * (1 - ease((w - 0.95) / 0.7));
      ctx.drawImage(sh.canvas, sx(DEN - 2.3) - sh.ax * K + Math.sin(clock * 80) * 0.05 * s * cry, gy + rowY(-0.2) - sh.ay * K, sh.canvas.width * K, sh.canvas.height * K);
      ctx.globalAlpha = 1;
    } });
    actor('den.it', 0, DEN, -0.05);
    // 수탉이 앞장서 걸어와 멈추고, 갸웃하다가 땅을 쫀다
    const rx = u < 2.0 ? BX - 7.9 + 3.2 * q(u) : BX - 1.5, row = 0.55;
    {
      let name = 'rooster.0.idle', i = idle, up = 0;
      if (u < 2.0) { name = 'rooster.0.walk'; i = ((rx - 20) / 2.6) * 8; }
      else if (u >= 2.5 && u < 3.5) { name = 'rooster.0.dig'; i = q(u - 2.5) * 8; }
      else if ((v >= 0.75 && v < 1.15) || (w >= 0.14 && w < 0.54)) { name = 'rooster.0.hurt'; i = 0; up = hop(v, 0.75) + hop(w, 0.14); }
      else if (v >= 1.5) { name = 'rooster.0.crow'; i = 0; }
      actor(name, i, rx, row, { up });
      if (u >= 2.0 && u < 2.5) word('?', rx + 1.0, 4.5, 1.0 * back((u - 2.0) * 5), { color: GOLD, rot: 0.12 });
    }
    // 따라온 닭들. 솟아오른 그림자에 깜짝 놀란다
    /** @param {string} kind @param {number} gap @param {number} r @param {number} stride @param {number} off */
    const kin = (kind, gap, r, stride, off) => {
      const base = `${kind}.0.`, x = rx - gap; let name = base + 'idle', i = idle + off, up = 0;
      if (u < 2.0) { name = base + 'walk'; i = ((x - 20) / stride) * 8; }
      else if ((v >= 0.8 + off * 0.06 && v < 1.3 + off * 0.06) || (w >= 0.18 + off * 0.06 && w < 0.68 + off * 0.06)) { name = base + 'hurt'; i = 0; up = hop(v, 0.8 + off * 0.06) + hop(w, 0.18 + off * 0.06); }
      actor(name, i, x, r, { up });
    };
    kin('fighter', 2.9, 0.3, 2.2, 0); kin('chick', 4.6, 0.85, 1.5, 1); kin('chick', 5.7, 0.2, 1.5, 2);
    // 땅에 반쯤 묻힌 뼈. 쪼면 흙이 튀고, 마침내 쑥 뽑혀 나와 앞에 떨어진다
    if (u < 3.5) {
      const jig = u >= 2.5 ? Math.sin(q(u) * 50) * 0.05 : 0;
      ops.push({ row: 0.69, fn: () => { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, gy + rowY(0.7) + 0.02 * s); ctx.clip(); draw(ctx, 'bone.it', 0, sx(BX), gy + rowY(0.7) + 0.35 * s, k * 0.95, { rot: -1.05 + jig, lift: 46 }); ctx.restore(); } });
    } else {
      const p = Math.min(1, (u - 3.5) / 0.65), fly = Math.sin(Math.PI * p) * 2.7;
      actor('bone.it', 0, BX + p * 0.9, 0.98, { size: 0.95, up: fly + (1 - p) * 0.6, rot: -1.05 + p * (1.05 + Math.PI * 2) + 0.0001, lift: 46 });
      if (p >= 1 && v < 0.7) { const tw = (clock * 1.6) % 1; ops.push({ row: 60, fn: () => star(BX + 1.5, 0.75, 0.2 + 0.25 * tw, 1 - tw) }); }
    }
    actor('patch.thin.none', 0, BX, 0.72);
    for (const at of [2.62, 2.87, 3.12, 3.37]) once('peck' + at, T.den + at, () => puff(BX - 0.2, 0.25, 4, '#7a5a3c'));
    once('pop', T.den + 3.5, () => { puff(BX, 0.3, 9, '#7a5a3c'); shake = 0.5; });
    once('loom', T.bone + 0.75, () => { shake = 1; });
  }

  /** 반짝이는 별 @param {number} x @param {number} up @param {number} r @param {number} a */
  function star(x, up, r, a) {
    const X = sx(x), Y = gy - up * s, R = r * s;
    ctx.fillStyle = '#fff6c9'; ctx.globalAlpha = Math.max(0, a); ctx.beginPath();
    for (let m = 0; m < 8; m++) { const an = (m * Math.PI) / 4, rr = m % 2 ? R * 0.36 : R; ctx.lineTo(X + Math.cos(an) * rr, Y + Math.sin(an) * rr); }
    ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
  }

  /** 지금 카메라가 볼 곳과 당겨 보는 정도. 표지에서는 제목이 놓일 하늘이 넓게 보이도록 멀리서 본다 @returns {[number, number]} */
  function shot() {
    if (mode === 'cover') return [6.6, 0.8];
    if (t < T.night) return [mix(6.6, 6.9, t / T.night), mix(0.8, 1.04, ease(t / 1.1))];
    if (t < T.dawn) return [mix(6.9, 7.2, (t - T.night) / (T.dawn - T.night)), 1.04];
    if (t < T.den) { const d = t - T.dawn; return [mix(7.2, 9.0, ease((d - 0.3) / 0.9)), mix(1.04, 1.18, ease((d - 0.4) / 0.6))]; }
    if (t < T.bone) { const u = t - T.den; return [mix(27.4, 33.2, ease(u / 2.3)), 1.0]; }
    // 그림자가 솟을 때 한 번 물러나고, 말이 끝난 뒤 잠깐 멈췄다가 한 번 더 크게 물러난다. 다 물러난 자리에 제목이 떨어진다
    const v = t - T.bone, pull = ease((v - PULL) / PULL_LEN), near = mix(1.0, 0.86, ease((v - 0.55) / 0.6)), b = bgOf('yard');
    // 화면이 세로로 긴 기기에서는 물러나다가 하늘 그림의 위쪽 끝이 보이므로, 그 전까지만 물러난다
    const sky = b ? (gy * px()) / (s0 * (b.h - b.floor)) : 0;
    return [mix(33.2, 33.9, ease(v / 1.2)) - 0.5 * pull, Math.max(near - 0.18 * pull, Math.min(near, sky))];
  }
  /** 배경 그림의 끝이 화면 안으로 들어오지 않게 카메라를 가둔다 @returns {[number, number]} */
  function camera() {
    const [cx, zoom] = shot(), b = bgOf('yard'); if (!b) return [cx, zoom];
    const half = W / (2 * s0 * zoom) + 0.05;
    return [Math.min(b.x0 + b.w / px() - half, Math.max(b.x0 + half, cx)), zoom];
  }

  /** 밤과 새벽의 빛. 흰색이면 낮이다 @returns {[number, number, number]} */
  function light() {
    const night = [78, 98, 168], warm = [255, 212, 168];
    if (mode === 'cover' || t < T.night || t >= T.den) return [255, 255, 255];
    if (t < T.dawn) { const p = ease((t - T.night) / 0.6); return [mix(255, night[0], p), mix(255, night[1], p), mix(255, night[2], p)]; }
    const p = (t - T.dawn) / 0.9;
    if (p < 0.5) return [mix(night[0], warm[0], p * 2), mix(night[1], warm[1], p * 2), mix(night[2], warm[2], p * 2)];
    return [mix(warm[0], 255, p * 2 - 1), mix(warm[1], 255, p * 2 - 1), mix(warm[2], 255, p * 2 - 1)];
  }

  function render() {
    if (!W || !H) { resize(); if (!W || !H) return; }
    const [cx, zoom] = camera(); camX = cx; s = s0 * zoom; k = s / px();
    const quake = shake + 0.22 * roaring(), jolt = quake > 0 ? Math.sin(clock * 95) * 7 * quake : 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, jolt * dpr);
    ctx.clearRect(0, -20, W, H + 40);
    drawBg(ctx, 'yard', camX, s, gy, W, H);
    ops = [];
    if (mode === 'cover' || t < T.den) home(); else den();
    ops.sort((a, b) => a.row - b.row);
    for (const op of ops) op.fn();
    // 흙먼지
    for (const f of dust) {
      const p = Math.min(1, f.t / f.life), r = f.size * (1 - p * 0.5) * s;
      ctx.fillStyle = f.color; ctx.globalAlpha = 1 - p; ctx.beginPath(); ctx.ellipse(sx(f.x), gy - f.y * s, r, r, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    }
    // 밤과 새벽의 빛을 그림 전체에 입힌다
    const [r, g, b] = light();
    if (r < 254 || g < 254 || b < 254) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgb(${r | 0}, ${g | 0}, ${b | 0})`; ctx.fillRect(0, -20, W, H + 40); ctx.globalCompositeOperation = 'source-over'; }
    // 굴로 자리를 옮길 때는 책장을 넘기듯 잠깐 어두워진다
    const dip = mode === 'play' ? 1 - Math.abs(t - T.den) / 0.32 : 0;
    if (dip > 0) { ctx.fillStyle = INK; ctx.globalAlpha = Math.min(1, dip * 1.25); ctx.fillRect(0, -20, W, H + 40); ctx.globalAlpha = 1; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** @param {number} now */
  function tick(now) {
    if (closed) return;
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; clock += dt;
    shake = Math.max(0, shake - dt * 2.6);
    for (const f of dust) { f.t += dt; f.x += f.vx * dt; f.vy -= 7 * dt; f.y = Math.max(0, f.y + f.vy * dt); }
    dust = dust.filter((f) => f.t < f.life);
    if (mode === 'play') {
      if (hold === null) t += dt * speed;
      while (cue < CUES.length && /** @type {{ at: number, name: string }} */ (CUES[cue]).at <= t) { sound.play(/** @type {{ at: number, name: string }} */ (CUES[cue]).name); cue++; }
      // 빨리 감아 볼 때는 목소리가 겹치므로 내지 않는다
      while (spoken < VOICE.length && /** @type {{ at: number, url: string }} */ (VOICE[spoken]).at <= t) { if (speed === 1) sound.say(/** @type {{ at: number, url: string }} */ (VOICE[spoken]).url); spoken++; }
      let line = -1; TALE.forEach((x, i) => { if (t >= x.at) line = i; });
      if (line !== said) { said = line; const x = TALE[line]; if (x) { tale.replaceChildren(...words('span', '', x.text).childNodes); tale.hidden = false; tale.classList.remove('fresh'); void tale.offsetWidth; tale.classList.add('fresh'); } }
      if (t >= T.title && !fired.has('title')) { fired.add('title'); shake = 1.5; showTitle(); }
      if (t >= T.title + CALM && !fired.has('go')) { fired.add('go'); goBtn.hidden = false; goBtn.classList.add('late'); }
    }
    render();
    raf = requestAnimationFrame(tick);
  }

  function begin() {
    mode = 'play'; t = 0; cue = 0; spoken = 0; said = -1; fired.clear(); dust = []; last = performance.now(); sound.hush();
    logo.hidden = true; logo.classList.remove('slam'); startBtn.hidden = true; goBtn.hidden = true; goBtn.classList.remove('late'); skip.hidden = false; tale.hidden = true;
  }
  /** 이야기의 끝. 제목이 쿵 떨어진다. 나가는 단추는 울음이 잦아든 뒤에 마지막 자막과 함께 뜬다 */
  function showTitle() { skip.hidden = true; logo.hidden = false; logo.classList.add('slam'); }
  function done() { if (closed) return; close(); onDone(); }
  function close() { closed = true; sound.hush(); cancelAnimationFrame(raf); window.removeEventListener('resize', resize); window.removeEventListener('keydown', onKey); }
  /** 글쇠로도 넘긴다. 엔터와 스페이스는 지금 보이는 단추를 누르고, Esc 는 건너뛴다 @param {KeyboardEvent} e */
  function onKey(e) {
    if (e.code === 'Escape') { if (!fired.has('go')) done(); return; }
    if (e.code !== 'Enter' && e.code !== 'Space') return;
    const b = mode === 'cover' ? startBtn : fired.has('go') ? goBtn : null;
    if (b && !b.disabled && document.activeElement !== b && document.activeElement !== skip) { e.preventDefault(); b.click(); }
  }

  window.addEventListener('resize', resize);
  window.addEventListener('keydown', onKey);
  resize();
  if (hold !== null) {
    // 멈춰 선 채로 밖에서 때를 옮겨 가며 본다
    const seek = (/** @type {number} */ at) => { begin(); t = at; cue = CUES.length; spoken = VOICE.length; };
    seek(Number(hold) || 0); /** @type {any} */ (window).__story = { seek, T: { day: 0, ...T } };
  } else {
    // 표지를 보는 사이에 목소리를 받아 둔다. 다시 보는 때에는 소리가 이미 켜져 있으니 바로 풀어 둔다
    sound.fetchVoice(VOICE.map((v) => v.url));
    if (o.again) { sound.readyVoice(VOICE.map((v) => v.url)); begin(); }
  }
  raf = requestAnimationFrame(tick);
  return { close };
}
