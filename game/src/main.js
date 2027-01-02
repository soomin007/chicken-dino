// @ts-check
// 처음 뜨는 곳. 그림을 불러오고 메인 화면, 이야기, 지도, 싸움 사이를 오간다.
import { loadAtlas, baseFiles, filesFor, loaded, fetchAll, queue } from './assets.js';
import { load, save, adopt, store, wipe } from './save.js';
import { openMain, mainFiles } from './mainscreen.js';
import { openSettings } from './settings.js';
import { openDex } from './dex.js';
import { openMap, forgetShop } from './mapscreen.js';
import { openBattle } from './battlescreen.js';
import { battleLooks } from './looks.js';
import { openOpening, openingFiles, fetchTale } from './opening.js';
import { STAGES } from './sim/data.js';
import { TOUCH } from './dom.js';
import * as sound from './sound.js';
import { warm, warmNext } from './warm.js';
import { GLYPHS } from './glyphs.js';

const root = /** @type {HTMLElement} */ (document.getElementById('app'));
/** 기다리는 화면. index.html 에 처음부터 적혀 있어서 모듈을 받기 전에도 보인다 */
const waitBox = /** @type {HTMLElement} */ (root.querySelector('.loading'));
const waitText = /** @type {HTMLElement} */ (waitBox.querySelector('p'));
/** index.html 에도 같은 글이 있다. 이 파일을 받지 못했을 때 쓴다 */
const FAILED = '게임을 불러오지 못했어요\n페이지를 새로고침 해주세요';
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

/** 메인 화면. 게임을 열면 가장 먼저 뜨고, 지도에서 연 설정으로도 돌아온다 */
function showMain() {
  current?.close();
  const fresh = !save.seen.intro;
  // 처음 온 사람이 메인 화면을 보는 동안 이야기의 그림과 목소리를 받고, 이어서 효과음을 받는다. 못 받은 것이 있어도 이야기는 시작한다(효과음은 그림을 다 받고 3초까지만 기다린다)
  const ready = fresh ? fetchAll(openingFiles()).catch(() => {}).then(() => Promise.race([sfx, new Promise((done) => setTimeout(done, 3000))])) : Promise.resolve();
  // 메인 화면과 이야기를 보는 동안 게임의 나머지 그림을 조용히 받아 둔다 [사용자 2027-01-01]. 하던 사람은 곧 싸우러 갈 테니 그 싸움의 그림부터 받는다
  if (fresh) fetchTale(); else warmNext();
  warm();
  current = openMain(root, {
    ready,
    onStart: () => { if (fresh) story(() => showMap(false)); else showMap(false); },
    onDex: () => { sound.music('map'); openDex(root); },
    // 아직 아무것도 하지 않은 사람에게는 다시 볼 이야기도, 지울 것도 없다
    onSettings: () => { sound.music('map'); openSettings(root, fresh ? {} : { story: () => story(showMain), reset }); },
  });
  // 처음 온 사람에게는 음악을 틀지 않는다. 시작 단추를 누르면 바로 음악이 없는 이야기로 넘어가서, 잠깐 나오다가 끊기기 때문이다
  sound.music(fresh ? null : 'map');
}

/** @param {boolean} shop 참이면 닭장을 열어 둔 채로 시작한다 */
function showMap(shop) {
  current?.close();
  current = openMap(root, { onFight: fight, onSettings: () => openSettings(root, { story: () => story(() => showMap(false)), reset, main: showMain }), shop });
  sound.music('map');
}

/** 한 것을 모두 지우고 메인 화면으로 돌아간다 */
function reset() { wipe(); forgetShop(); showMain(); }

/** 이야기를 들려준다 @param {() => void} next 이야기가 끝나거나 건너뛰면 갈 화면 */
async function story(next) {
  current?.close(); current = null;
  // 이야기에는 음악을 깔지 않는다. 목소리와 효과음만으로 박자를 맞춰 두었다
  sound.music(null);
  const files = openingFiles();
  if (!loaded(files)) {
    const text = '이야기책을 펴는 중이에요';
    wait(text, 0);
    // 못 받은 그림이 있어도 이야기는 시작한다. 그 그림은 그릴 때 다시 받아 본다
    try { await fetchAll(files, (done, all) => wait(text, done / all)); } catch (e) { console.error(e); }
  }
  current = openOpening(root, () => { save.seen.intro = true; store(); next(); });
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
      const text = '살금살금 굴로 내려가는 중이에요';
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
  sound.setLevel('music', save.vol.music); sound.setLevel('sfx', save.vol.sfx); sound.setLevel('voice', save.vol.voice);
  // 소리는 화면을 처음 누를 때 켜진다. 다른 앱에 갔다 와서 멈춰 있을 때에도 누르면 다시 켜지게, 누를 때마다 부른다
  document.addEventListener('pointerdown', () => sound.start());
  // 화면이 가려지면(다른 탭, 홈 화면, 잠금) 소리를 멈춘다. 배경음악이 뒤에서 혼자 나오지 않게 하려는 것이다
  document.addEventListener('visibilitychange', () => sound.awake(!document.hidden));
  // 받을 것은 글꼴 두 벌, 그림 자리표, 소품 그림, 그리고 메인 화면의 마당과 수탉이다
  let got = 0;
  const step = () => { waitBox.style.setProperty('--p', String(Math.min(1, ++got / 5))); };
  // 화면이 뜬 뒤에 글자의 모양이 바뀌지 않게, 게임이 쓰는 글자의 글꼴을 그림과 함께 기다린다
  const text = GLYPHS + ' 0123456789.,/+!?()';
  /** @param {string} font */
  const font = (font) => (document.fonts ? document.fonts.load(font, text) : Promise.resolve()).then(step, step);
  const fonts = Promise.all([font('20px Jua'), font('20px "Cafe24 Ssurround"')]);
  /** @type {Promise<unknown>|null} */ let first = null;
  try {
    await loadAtlas(); step();
    first = fetchAll(mainFiles()).then(step, step);
    await fetchAll(baseFiles()); step();
  } catch (e) { wait(FAILED, 0, true); console.error(e); return; }
  // 글꼴이나 마당의 그림이 아주 늦으면 기다리지 않고 시작한다
  await Promise.race([Promise.all([fonts, first]), new Promise((done) => setTimeout(done, 3000))]);
  // 효과음은 지금 쓰일 그림 다음에 받는다. 그림을 받느라 화면이 늦어지지 않게 하려는 것이다
  sfx = queue('sfx', () => sound.fetchSfx());
  // 배경음악은 효과음을 다 받은 다음에 지도의 곡, 싸움의 곡 차례로 받는다. 급하게 받는 그림이 있으면 그 뒤로 밀린다
  sfx.then(() => queue('music-map', () => sound.fetchMusic('map'), true)).then(() => queue('music-battle', () => sound.fetchMusic('battle'), true));
  // 너무 오래 걸리면 알리려고 index.html 이 켜 둔 시계를 끈다
  clearTimeout(/** @type {any} */ (window).late);
  // 확인용: 주소에 ?story=7.2 를 붙이면 메인 화면을 거치지 않고 이야기의 그때를 바로 보여 준다
  if (new URLSearchParams(location.search).has('story')) story(showMain); else showMain();
}

// 페이지가 새 판으로 바뀌어 다시 뜰 때, 저장이 막힌 곳에서도 하던 것을 잃지 않게 맡겨 둔다
const hot = /** @type {any} */ (window).claude?.hot;
hot?.snapshot?.(() => ({ save }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
