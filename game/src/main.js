// @ts-check
// 처음 뜨는 곳. 그림을 불러오고 지도와 싸움 사이를 오간다.
import { loadAtlas } from './assets.js';
import { load, save, adopt } from './save.js';
import { openMap } from './mapscreen.js';
import { openBattle } from './battlescreen.js';
import { el } from './dom.js';
import * as sound from './sound.js';

const root = /** @type {HTMLElement} */ (document.getElementById('app'));
/** @type {{ close: () => void }|null} */
let current = null;

/** @param {string} text */
function say(text) { root.replaceChildren(el('p', 'loading', text)); }

/** @param {boolean} shop */
function showMap(shop) {
  current?.close();
  current = openMap(root, { onFight: fight, shop });
}

/** @param {number} index */
async function fight(index) {
  sound.start();
  current?.close(); current = null;
  say('굴로 가는 중입니다.');
  try {
    current = await openBattle(root, index, (next) => { if (next === 'again') fight(index); else showMap(next === 'shop'); });
  } catch (e) {
    say('그림을 불러오지 못했습니다. 페이지를 새로 고쳐 주세요.');
    console.error(e);
  }
}

/** @param {{ save?: unknown }} kept 페이지가 새 판으로 바뀌기 직전에 맡겨 둔 것 */
async function boot(kept) {
  load();
  if (kept && kept.save) adopt(kept.save);
  sound.setMuted(save.mute);
  document.addEventListener('pointerdown', () => sound.start(), { once: true });
  try { await loadAtlas(); } catch (e) { say('그림을 불러오지 못했습니다. 페이지를 새로 고쳐 주세요.'); console.error(e); return; }
  // 글꼴이 늦게 와도 기다리지 않는다. 싸움 화면의 숫자는 글꼴이 오는 대로 바뀐다
  document.fonts?.load('20px Jua').catch(() => {});
  showMap(false);
}

// 페이지가 새 판으로 바뀌어 다시 뜰 때, 저장이 막힌 곳에서도 하던 것을 잃지 않게 맡겨 둔다
const hot = /** @type {any} */ (window).claude?.hot;
hot?.snapshot?.(() => ({ save }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
