// @ts-check
// 처음 뜨는 곳. 그림을 불러오고 지도와 싸움 사이를 오간다.
import { loadAtlas, ensure } from './assets.js';
import { load, save, adopt } from './save.js';
import { openMap } from './mapscreen.js';
import { openBattle } from './battlescreen.js';
import { el, TOUCH } from './dom.js';
import * as sound from './sound.js';
import { GLYPHS } from './glyphs.js';

const root = /** @type {HTMLElement} */ (document.getElementById('app'));
/** @type {{ close: () => void }|null} */
let current = null;

/**
 * 가로 화면 하나만 쓴다. 폰을 세워 들고 있으면 화면을 옆으로 돌려 그리고, 세로로 긴 컴퓨터 창에서는 가로 상자로 줄여 가운데 둔다.
 * 화면 요소는 이 상자의 크기를 따라 한 몸으로 커지고 줄어든다(html 의 글자 크기를 정해 두고 모든 크기를 rem 으로 적는다).
 */
function fit() {
  const W = window.innerWidth, H = window.innerHeight, doc = document.documentElement;
  const turn = TOUCH && H > W;
  let w = turn ? H : W, h = turn ? W : H, top = 0;
  if (!turn && w < h * 1.3) { const box = Math.round(w / 1.6); top = Math.round((h - box) / 2); h = box; }
  root.style.width = w + 'px'; root.style.height = h + 'px'; root.style.top = top + 'px';
  doc.classList.toggle('turned', turn);
  doc.style.fontSize = (16 * Math.max(0.7, Math.min(1.7, h / 390, w / 760))).toFixed(2) + 'px';
}
fit();
window.addEventListener('resize', fit);
window.addEventListener('orientationchange', fit);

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
  // 글꼴은 글자 묶음별로 조각나 있어서, 그냥 두면 화면이 뜬 뒤에 글자가 몇 개씩 따로 바뀐다. 게임이 쓰는 글자의 조각을 그림과 함께 미리 받는다
  const text = GLYPHS + ' 0123456789.,/+!?()';
  const fonts = Promise.all([document.fonts?.load('20px Jua', text), document.fonts?.load('20px "Bagel Fat One"', text)]).catch(() => {});
  try { await loadAtlas(); } catch (e) { say('그림을 불러오지 못했습니다. 페이지를 새로 고쳐 주세요.'); console.error(e); return; }
  // 처음 이야기에 서 있는 수탉도 함께 받아 둔다. 글꼴이나 그림이 아주 늦으면 기다리지 않고 시작한다
  const first = save.seen.intro ? null : ensure('rooster.0.').catch(() => {});
  await Promise.race([Promise.all([fonts, first]), new Promise((done) => setTimeout(done, 3000))]);
  showMap(false);
}

// 페이지가 새 판으로 바뀌어 다시 뜰 때, 저장이 막힌 곳에서도 하던 것을 잃지 않게 맡겨 둔다
const hot = /** @type {any} */ (window).claude?.hot;
hot?.snapshot?.(() => ({ save }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
