// @ts-check
// 설정 창. 메인 화면, 지도, 싸움의 멈춤 화면에서 같은 창을 연다. 맨 밑에 크레딧 단추가 하나 있다 [사용자 2027-01-01].
// 소리의 크기는 나무틀의 홈을 따라 알을 굴려서 정하고, 켜고 끄는 것도 같은 홈의 짧은 것을 쓴다.
import { el, button, put, icon, at } from './dom.js';
import { draw, frame } from './assets.js';
import { save, store, MIDDLE } from './save.js';
import * as sound from './sound.js';
import { fetchTale, sampleTale } from './opening.js';

/**
 * 크레딧에 적는 것. 무엇을, 어디에서 얻었는지.
 * 음성 줄의 elevenlabs.io 는 ElevenLabs 가 무료 요금제로 만든 소리를 공개할 때 적으라고 한 출처 표시라서 지우지 않는다.
 * 출처는 페이지의 제목이 아니라 여기에 적는다 [사용자 2027-01-01: 크레딧 같은 데에 적으라고]
 */
const CREDITS = /** @type {const} */ ([['음성', 'ElevenLabs (elevenlabs.io)'], ['배경음악', 'Suno'], ['효과음', 'USC Optical Sound Effects Library (CC0)'], ['글꼴', 'Bagel Fat One, Jua']]);
/** 소리의 크기를 고르는 줄 */
const LEVELS = /** @type {const} */ ([['music', '배경음악'], ['sfx', '효과음'], ['voice', '음성']]);
/** 홈을 구르는 알. 한 눈금을 옮길 때마다 이만큼 돈다(도) */
const EGG = 'egg.giant.whole', ROLL = 60;

/** 전체 화면으로 바꿀 수 있는 기기인가. 아이폰이나 다른 페이지 속에 들어 있을 때는 바꿀 수 없어서 그 줄을 보이지 않는다 */
const doc = /** @type {any} */ (document);
const canFull = () => !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
const isFull = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);
/** @param {boolean} on */
function setFull(on) {
  const page = /** @type {any} */ (document.documentElement);
  try {
    const job = on ? (page.requestFullscreen ?? page.webkitRequestFullscreen).call(page) : (doc.exitFullscreen ?? doc.webkitExitFullscreen).call(doc);
    // 폰에서는 전체 화면일 때만 화면을 가로로 묶어 둘 수 있다. 묶지 못하는 기기에서는 그대로 둔다
    Promise.resolve(job).then(() => (on ? /** @type {any} */ (screen.orientation)?.lock?.('landscape') : undefined)).catch(() => {});
  } catch { /* 바꾸지 못하면 그대로 둔다 */ }
}

/**
 * 홈을 구를 알의 그림. 구운 알은 땅에 놓인 모습이라 바닥이 평평하고 풀빛이 비쳐 있어서, 굴리면 알이 아니라 돌멩이처럼 보인다.
 * 그래서 그림 속에 꼭 들어가는 알 모양으로 오려 내고, 풀빛을 덜어 내고, 테두리를 둘러 그린다.
 * @returns {HTMLCanvasElement}
 */
function eggArt() {
  const c = /** @type {HTMLCanvasElement} */ (el('canvas', 'groove-egg')), f = frame(EGG, 0), g = c.getContext('2d', { willReadFrequently: true });
  c.width = c.height = 128; c.setAttribute('aria-hidden', 'true');
  if (!f || !g) return c;
  draw(g, EGG, 0, 64, 117, 106 / f[6]);
  const d = g.getImageData(0, 0, 128, 128), a = d.data;
  for (let p = 0; p < a.length; p += 4) {
    const light = (a[p] ?? 0) * 0.3 + (a[p + 1] ?? 0) * 0.59 + (a[p + 2] ?? 0) * 0.11;
    [1.03, 1.01, 0.94].forEach((tint, i) => { const was = a[p + i] ?? 0; a[p + i] = was + (light * tint - was) * 0.8; });
    // 바닥의 그림자는 비치고 알은 비치지 않는다
    if ((a[p + 3] ?? 0) < 200) a[p + 3] = 0;
  }
  g.putImageData(d, 0, 0);
  const shape = new Path2D(); shape.ellipse(64, 74, 41, 62, 0, Math.PI, 0); shape.ellipse(64, 74, 41, 42, 0, 0, Math.PI); shape.closePath();
  g.globalCompositeOperation = 'destination-in'; g.fill(shape);
  g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#d6d4c8'; g.fill(shape);
  g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink') || '#2b1a10'; g.lineWidth = 10; g.stroke(shape);
  return c;
}

/**
 * 알이 구르는 홈. 누르거나 끄는 자리로 알이 굴러간다. 눈금의 끝이 1이면 켜고 끄는 짧은 홈이고, 누를 때마다 알이 반대쪽으로 굴러간다.
 * 보이지 않는 input 을 함께 두어 글쇠와 화면을 읽어 주는 도구로도 쓸 수 있다.
 * @param {string} name 읽어 줄 이름 @param {number} most 눈금의 끝 @param {number} from 지금 눈금
 * @param {(v: number) => void} onMove 눈금이 바뀔 때마다 @param {(v: number) => void} onDrop 손을 뗐을 때
 */
function groove(name, most, from, onMove, onDrop) {
  const flip = most === 1, input = /** @type {HTMLInputElement} */ (el('input')); input.setAttribute('aria-label', name);
  if (flip) { input.type = 'checkbox'; input.setAttribute('role', 'switch'); } else { input.type = 'range'; input.min = '0'; input.max = String(most); input.step = '1'; }
  const egg = eggArt(), box = put(el('span', flip ? 'groove short' : 'groove'), put(el('i', 'groove-hole'), el('i')), egg, input);
  let v = from;
  const show = () => {
    if (flip) input.checked = v === 1; else input.value = String(v);
    box.style.setProperty('--v', String(v / most));
    egg.style.setProperty('--turn', (flip ? (v - 1) * 2 : v - MIDDLE) * ROLL + 'deg');
  };
  /** @param {number} to */
  const go = (to) => { const n = Math.min(most, Math.max(0, Math.round(to))); if (n === v) return; v = n; show(); onMove(v); };
  show();
  /** @type {number|null} */ let held = null;
  /** @param {PointerEvent} e */
  const follow = (e) => { const r = egg.offsetWidth / 2, x = at(e, box).x; go(((x - r) / Math.max(1, box.offsetWidth - r * 2)) * most); };
  box.addEventListener('pointerdown', (e) => {
    if (held !== null || e.button !== 0) return;
    held = e.pointerId; try { box.setPointerCapture(e.pointerId); } catch { /* 붙잡지 못해도 된다 */ }
    sound.start();
    if (!flip) follow(e);
  });
  box.addEventListener('pointermove', (e) => { if (e.pointerId === held && !flip) follow(e); });
  box.addEventListener('pointerup', (e) => { if (e.pointerId !== held) return; held = null; if (flip) go(1 - v); onDrop(v); });
  box.addEventListener('pointercancel', (e) => { if (e.pointerId === held) { held = null; onDrop(v); } });
  input.addEventListener('input', () => { sound.start(); go(flip ? Number(input.checked) : Number(input.value)); onDrop(v); });
  /** 밖에서 바뀐 것을 보인다 @param {number} to */
  const set = (to) => { if (to !== v) { v = to; show(); } };
  return { box, set };
}

/**
 * 설정 창을 지금 화면 위에 연다. story, reset, main 은 그 화면에서 할 수 있는 일만 준다. 준 것만 단추로 보인다.
 * @param {HTMLElement} root
 * @param {{ story?: () => void, reset?: () => void, main?: () => void, onClose?: () => void }} o 이야기 다시 보기, 처음부터 다시 하기, 메인 화면으로 가기, 창을 그냥 닫았을 때
 */
export function openSettings(root, o) {
  const sheet = el('div', 'sheet'), before = document.activeElement;
  const behind = [...root.children].filter((k) => !k.hasAttribute('inert'));
  for (const k of behind) k.setAttribute('inert', '');
  let open = true;
  /** @type {() => void} 열려 있는 쪽을 닫는 일. 크레딧을 보고 있으면 설정으로 돌아가고, 설정이면 창을 닫는다 */
  let back = () => close();

  function close() {
    if (!open) return; open = false;
    window.removeEventListener('keydown', onKey, true); document.removeEventListener('fullscreenchange', onFull); document.removeEventListener('webkitfullscreenchange', onFull);
    sound.hush(); sheet.remove();
    for (const k of behind) k.removeAttribute('inert');
    if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    o.onClose?.();
  }
  /** 창을 닫고 다른 화면으로 간다 @param {() => void} go */
  const leave = (go) => { sound.start(); sound.play('tap'); close(); go(); };
  /** 창이 떠 있는 동안에는 뒤의 화면이 글쇠를 받지 않는다 @param {KeyboardEvent} e */
  const onKey = (e) => { e.stopPropagation(); if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); back(); } };

  // 소리의 크기 셋
  const rows = el('div', 'set-rows');
  /** @type {{ set: (to: number) => void }|null} */ let all = null;
  /** 소리를 켜거나 끈다 @param {boolean} on */
  const ring = (on) => { save.mute = !on; sound.setMuted(save.mute); rows.classList.toggle('quiet', save.mute); all?.set(on ? 1 : 0); label(allState, on); };
  /** @param {HTMLElement} state @param {boolean} on */
  const label = (state, on) => { state.textContent = on ? '켜짐' : '꺼짐'; state.classList.toggle('on', on); };
  const allState = el('span', 'set-state');
  const levels = el('div', 'set-col');
  for (const [kind, name] of LEVELS) {
    const g = groove(name + ' 크기', 10, save.vol[kind], (v) => {
      save.vol[kind] = v; sound.setLevel(kind, v); store();
      // 소리를 꺼 둔 채로 크기를 옮기면 소리를 켠다
      if (save.mute && v > 0) { ring(true); store(); }
      if (kind === 'sfx') sound.play('cheep');
    }, () => { if (kind === 'voice') { sound.hush(); sampleTale(); } });
    put(levels, put(el('div', 'set-row'), el('span', 'set-name', name), g.box));
  }

  // 켜고 끄는 것들
  const switches = el('div', 'set-col');
  /** @param {string} name @param {HTMLElement} state @param {boolean} on @param {(on: boolean) => void} flip */
  const toggle = (name, state, on, flip) => {
    const g = groove(name, 1, on ? 1 : 0, (v) => { label(state, v === 1); flip(v === 1); store(); }, () => {});
    label(state, on); put(switches, put(el('div', 'set-row'), el('span', 'set-name', name), g.box, state));
    return g;
  };
  all = toggle('전체 소리', allState, !save.mute, (on) => { ring(on); if (on) sound.play('tap'); });
  toggle('화면 흔들림', el('span', 'set-state'), save.shake, (on) => {
    save.shake = on; sound.play('tap');
    // 켜면 창을 한 번 흔들어, 무엇을 켰는지 보여 준다
    panel.classList.remove('jolt'); if (on) { void panel.offsetWidth; panel.classList.add('jolt'); }
  });
  const fullState = el('span', 'set-state');
  const full = canFull() ? toggle('전체 화면', fullState, isFull(), (on) => { sound.play('tap'); setFull(on); }) : null;
  const onFull = () => { full?.set(isFull() ? 1 : 0); label(fullState, isFull()); };
  rows.classList.toggle('quiet', save.mute);
  put(rows, levels, switches);

  // 다른 화면으로 가는 단추들
  const acts = el('div', 'set-acts');
  if (o.story) { const go = o.story; put(acts, button('ghost small', '이야기 다시 보기', () => leave(go))); }
  if (o.reset) {
    const go = o.reset; let sure = false;
    const btn = button('ghost small', '처음부터 다시 하기', () => { if (!sure) { sure = true; btn.textContent = '지우려면 한 번 더 눌러요'; btn.classList.add('gold'); sound.play('tap'); return; } leave(go); });
    put(acts, btn);
  }
  if (o.main) { const go = o.main; put(acts, button('ghost small', '메인 화면으로', () => leave(go))); }

  /** @param {string} title @param {string} hear 닫는 단추를 읽어 줄 말 @returns {HTMLElement} */
  const head = (title, hear) => { const x = button('icon-btn', '', () => { sound.play('tap'); back(); }); x.append(icon('close')); x.setAttribute('aria-label', hear); return put(el('div', 'set-head'), el('h2', '', title), x); };
  const creditBtn = button('ghost small set-credit', '크레딧', () => { sound.start(); sound.play('tap'); credits(); });
  const panel = put(el('div', 'panel settings'), head('설정', '설정 닫기'), rows, acts.childElementCount ? acts : null, creditBtn);

  /** 크레딧: 소리와 글꼴을 어디에서 얻었는지 적은 널판 */
  function credits() {
    const list = el('ul', 'credit-list');
    for (const [what, who] of CREDITS) put(list, put(el('li'), el('span', 'what', what), el('span', 'who', who)));
    const page = put(el('div', 'panel credits'), head('크레딧', '크레딧 닫기'), list);
    back = () => { back = () => close(); sheet.replaceChildren(panel); creditBtn.focus({ preventScroll: true }); };
    sheet.replaceChildren(page); page.querySelector('button')?.focus({ preventScroll: true });
  }

  fetchTale();
  window.addEventListener('keydown', onKey, true); document.addEventListener('fullscreenchange', onFull); document.addEventListener('webkitfullscreenchange', onFull);
  put(sheet, panel); root.append(sheet);
  panel.querySelector('button')?.focus({ preventScroll: true });
  return { close };
}
