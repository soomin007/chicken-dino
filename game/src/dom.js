// @ts-check
// 화면을 짜는 데 쓰는 작은 도구들.

/**
 * 요소를 하나 만든다.
 * @param {string} tag @param {string} [cls] @param {string} [text] @returns {HTMLElement}
 */
export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** @param {string} cls @param {string} text @param {() => void} onTap @returns {HTMLButtonElement} */
export function button(cls, text, onTap) {
  const b = /** @type {HTMLButtonElement} */ (el('button', cls, text));
  b.type = 'button';
  b.addEventListener('click', onTap);
  return b;
}

/**
 * 싸움 중에 누르는 단추. 손가락이 닿는 순간 눌린 것으로 치므로, 다른 손가락이 다른 단추를 누르고 있어도 눌린다.
 * @param {string} cls @param {() => void} onPress @returns {HTMLButtonElement}
 */
export function pressButton(cls, onPress) {
  const b = /** @type {HTMLButtonElement} */ (el('button', cls));
  b.type = 'button';
  b.addEventListener('pointerdown', (e) => { if (e.button === 0) onPress(); });
  b.addEventListener('click', (e) => { if (e.detail === 0) onPress(); });   // 글쇠로 누른 때. 손가락과 마우스는 위에서 이미 받았다
  return b;
}

/**
 * 낱말의 끝소리에 맞는 조사를 붙인다. josa('암탉', '을', '를') 은 '암탉을' 이다.
 * @param {string} word @param {string} closed 받침이 있을 때 @param {string} open 받침이 없을 때
 */
export function josa(word, closed, open) {
  const c = word.charCodeAt(word.length - 1);
  return word + (c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? closed : open);
}

/** @param {HTMLElement} parent @param {...(Element|string|null)} kids @returns {HTMLElement} */
export function put(parent, ...kids) {
  for (const k of kids) if (k !== null) parent.append(k);
  return parent;
}

/** 글 속에서 끊기면 안 되는 짧은 묶음은 [대괄호]로 싸서 적는다. @param {string} tag @param {string} cls @param {string} text */
export function words(tag, cls, text) {
  const e = el(tag, cls);
  for (const part of text.split(/(\[[^\]]+\])/)) {
    if (part.startsWith('[')) e.append(el('span', 'nw', part.slice(1, -1))); else if (part) e.append(part);
  }
  return e;
}

const SVG = 'http://www.w3.org/2000/svg';
const ICONS = {
  left: 'M15 5 L8 12 L15 19',
  right: 'M9 5 L16 12 L9 19',
  pause: 'M8 5 V19 M16 5 V19',
  close: 'M6 6 L18 18 M18 6 L6 18',
  lock: 'M8 11 V8 A4 4 0 0 1 16 8 V11 M6.5 11 H17.5 V19.5 H6.5 Z',
  check: 'M5 12.5 L10 17.5 L19 7',
  gear: 'M10.3 5.1 L10.5 2.2 L13.5 2.2 L13.7 5.1 L15.7 5.9 L17.8 4.0 L20.0 6.2 L18.1 8.3 L18.9 10.3 L21.8 10.5 L21.8 13.5 L18.9 13.7 L18.1 15.7 L20.0 17.8 L17.8 20.0 L15.7 18.1 L13.7 18.9 L13.5 21.8 L10.5 21.8 L10.3 18.9 L8.3 18.1 L6.2 20.0 L4.0 17.8 L5.9 15.7 L5.1 13.7 L2.2 13.5 L2.2 10.5 L5.1 10.3 L5.9 8.3 L4.0 6.2 L6.2 4.0 L8.3 5.9 Z M15.3 12 A3.3 3.3 0 1 0 8.7 12 A3.3 3.3 0 1 0 15.3 12 Z',
};

/** 글자 대신 쓰는 작은 그림. @param {keyof typeof ICONS} name @returns {SVGSVGElement} */
export function icon(name) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.classList.add('ico');
  const p = document.createElementNS(SVG, 'path');
  // 톱니만 속을 채운 모양이고, 다른 것은 굵은 선이다
  const solid = name === 'gear';
  p.setAttribute('d', ICONS[name]); p.setAttribute('fill', solid ? 'currentColor' : 'none'); p.setAttribute('fill-rule', 'evenodd'); p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', solid ? '1.5' : '3'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  s.append(p);
  return s;
}

/**
 * 눌린 자리를 그 요소의 왼쪽 위에서 잰다. 폰을 세워 들어 화면을 돌려 그린 때에도 맞는 자리를 돌려준다.
 * @param {{ clientX: number, clientY: number }} e @param {Element} elem
 */
export function at(e, elem) {
  const r = elem.getBoundingClientRect();
  return document.documentElement.classList.contains('turned') ? { x: e.clientY - r.top, y: r.right - e.clientX } : { x: e.clientX - r.left, y: e.clientY - r.top };
}

/** 화면 요소를 키우는 배율. main.js 가 가로 화면의 크기에 맞춰 html 의 글자 크기로 정해 둔다 */
export function scale() { return (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16; }

/** 손가락으로 쓰는 화면인가. 글쇠 안내를 보일지 정할 때 쓴다 */
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
