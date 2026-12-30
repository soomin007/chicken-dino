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

/** @param {HTMLElement} parent @param {...(HTMLElement|string|null)} kids @returns {HTMLElement} */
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
  sound: 'M4 10 H8 L13 6 V18 L8 14 H4 Z M16.5 9 Q19 12 16.5 15',
  mute: 'M4 10 H8 L13 6 V18 L8 14 H4 Z M16 9.5 L21 14.5 M21 9.5 L16 14.5',
};

/** 글자 대신 쓰는 작은 그림. @param {keyof typeof ICONS} name @returns {SVGSVGElement} */
export function icon(name) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.classList.add('ico');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', ICONS[name]); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', '3'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  s.append(p);
  return s;
}

/** 손가락으로 쓰는 화면인가. 글쇠 안내를 보일지 정할 때 쓴다 */
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
