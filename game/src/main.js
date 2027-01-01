// @ts-check
// 처음 뜨는 곳. 그림을 불러오고 지도와 싸움 사이를 오간다.
import { loadAtlas, baseFiles, filesFor, loaded, fetchAll, queue } from './assets.js';
import { load, save, adopt, store } from './save.js';
import { openMap } from './mapscreen.js';
import { openBattle } from './battlescreen.js';
import { battleLooks } from './looks.js';
import { openOpening, openingFiles, coverFiles } from './opening.js';
import { STAGES } from './sim/data.js';
import { TOUCH } from './dom.js';
import * as sound from './sound.js';
import { warm } from './warm.js';
import { GLYPHS } from './glyphs.js';

const root = /** @type {HTMLElement} */ (document.getElementById('app'));
/** 기다리는 화면. index.html 에 처음부터 적혀 있어서 모듈을 받기 전에도 보인다 */
const waitBox = /** @type {HTMLElement} */ (root.querySelector('.loading'));
const waitText = /** @type {HTMLElement} */ (waitBox.querySelector('p'));
const FAILED = '그림을 불러오지 못했어요. 페이지를 새로 고쳐 주세요.';
/** @type {{ close: () => void }|null} */
let current = null;
/** 효과음 묶음을 다 받으면 끝난다 @type {Promise<unknown>} */
let sfx = Promise.resolve();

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

/**
 * 기다리는 화면을 보인다. 알 속이 차오른 만큼이 받은 만큼이다.
 * @param {string} text @param {number} part 0에서 1까지 @param {boolean} [stuck] 더 기다려도 소용없을 때
 */
function wait(text, part, stuck = false) {
  waitText.textContent = text; waitBox.style.setProperty('--p', String(part)); waitBox.classList.toggle('stuck', stuck);
  if (root.firstElementChild !== waitBox || root.childElementCount !== 1) root.replaceChildren(waitBox);
}

/** @param {boolean} shop */
function showMap(shop) {
  current?.close();
  current = openMap(root, { onFight: fight, onStory: () => story(true), shop });
  sound.music('map');
}

/** 처음 이야기를 들려준다. 끝나면 지도로 간다 @param {boolean} again 지도에서 다시 보는 때. 표지 없이 바로 시작한다 */
async function story(again) {
  current?.close(); current = null;
  // 이야기에는 음악을 깔지 않는다. 목소리와 효과음만으로 박자를 맞춰 두었다
  sound.music(null);
  const files = openingFiles();
  if (again && !loaded(files)) {
    const text = '이야기책을 펴는 중이에요.';
    wait(text, 0);
    try { await fetchAll(files, (done, all) => wait(text, done / all)); } catch (e) { wait(FAILED, 0, true); console.error(e); return; }
  }
  // 처음 온 사람은 표지를 보는 동안 나머지 그림을 받고, 이어서 효과음을 받는다. 못 받은 것이 있어도 이야기는 시작한다(효과음은 그림을 다 받고 3초까지만 기다린다)
  const ready = fetchAll(files).catch(() => {}).then(() => Promise.race([sfx, new Promise((done) => setTimeout(done, 3000))]));
  // 이야기를 보는 동안에는 게임의 나머지 그림을 조용히 받아 둔다 [사용자 2027-01-01]
  warm();
  current = openOpening(root, () => { save.seen.intro = true; store(); showMap(false); }, { again, ready });
}

/** @param {number} index */
async function fight(index) {
  sound.start();
  const stage = /** @type {import('./sim/data.js').Stage} */ (STAGES[index]);
  const files = filesFor(battleLooks(stage, save.owned), [stage.scene]);
  current?.close(); current = null;
  try {
    // 지도를 보는 동안 미리 받아 두므로 보통은 기다리지 않는다
    if (!loaded(files)) {
      const text = '살금살금 굴로 내려가는 중이에요.';
      wait(text, 0);
      await fetchAll(files, (done, all) => wait(text, done / all));
    }
    current = await openBattle(root, index, (next) => { if (next === 'again') fight(index); else showMap(next === 'shop'); });
  } catch (e) {
    wait(FAILED, 0, true);
    console.error(e);
  }
}

/** @param {{ save?: unknown }} kept 페이지가 새 판으로 바뀌기 직전에 맡겨 둔 것 */
async function boot(kept) {
  load();
  if (kept && kept.save) adopt(kept.save);
  sound.setMuted(save.mute);
  // 소리는 화면을 처음 누를 때 켜진다. 다른 앱에 갔다 와서 멈춰 있을 때에도 누르면 다시 켜지게, 누를 때마다 부른다
  document.addEventListener('pointerdown', () => sound.start());
  // 화면이 가려지면(다른 탭, 홈 화면, 잠금) 소리를 멈춘다. 배경음악이 뒤에서 혼자 나오지 않게 하려는 것이다
  document.addEventListener('visibilitychange', () => sound.awake(!document.hidden));
  // 받을 것은 글꼴 두 벌, 그림 자리표, 소품 그림, 그리고 처음 온 사람에게는 이야기의 표지에 드는 그림이다
  let got = 0;
  const fresh = !save.seen.intro, all = fresh ? 5 : 4;
  const step = () => { waitBox.style.setProperty('--p', String(Math.min(1, ++got / all))); };
  // 화면이 뜬 뒤에 글자의 모양이 바뀌지 않게, 게임이 쓰는 글자의 글꼴을 그림과 함께 기다린다
  const text = GLYPHS + ' 0123456789.,/+!?()';
  /** @param {string} font */
  const font = (font) => (document.fonts ? document.fonts.load(font, text) : Promise.resolve()).then(step, step);
  const fonts = Promise.all([font('20px Jua'), font('20px "Bagel Fat One"')]);
  /** @type {Promise<unknown>|null} */ let first = null;
  try {
    await loadAtlas(); step();
    if (fresh) first = fetchAll(coverFiles()).then(step, step);
    await fetchAll(baseFiles()); step();
  } catch (e) { wait(FAILED, 0, true); console.error(e); return; }
  // 글꼴이나 표지의 그림이 아주 늦으면 기다리지 않고 시작한다
  await Promise.race([Promise.all([fonts, first]), new Promise((done) => setTimeout(done, 3000))]);
  // 효과음은 지금 쓰일 그림 다음에 받는다. 그림을 받느라 화면이 늦어지지 않게 하려는 것이다
  sfx = queue('sfx', () => sound.fetchSfx());
  // 배경음악은 효과음을 다 받은 다음에 지도의 곡, 싸움의 곡 차례로 받는다. 급하게 받는 그림이 있으면 그 뒤로 밀린다
  sfx.then(() => queue('music-map', () => sound.fetchMusic('map'), true)).then(() => queue('music-battle', () => sound.fetchMusic('battle'), true));
  if (fresh) story(false); else showMap(false);
}

// 페이지가 새 판으로 바뀌어 다시 뜰 때, 저장이 막힌 곳에서도 하던 것을 잃지 않게 맡겨 둔다
const hot = /** @type {any} */ (window).claude?.hot;
hot?.snapshot?.(() => ({ save }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
