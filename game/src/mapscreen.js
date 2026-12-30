// @ts-check
// 싸움 밖의 화면. 땅속을 위에서 아래로 쌓은 지도이고, 이긴 굴은 닭들의 방이 된다. 닭장에서는 뼈로 업그레이드를 고른다.
import { el, button, put, words, icon } from './dom.js';
import { STAGES, UPGRADES, modsOf } from './sim/data.js';
import { save, store, wipe, winCount } from './save.js';
import { draw, drawBg, ensure, ensureBg, thumb, px } from './assets.js';
import { roosterMask, ROOSTER_BIT } from './looks.js';
import * as sound from './sound.js';

/** @typedef {import('./sim/data.js').Upgrade} Upgrade */

const ROOM_TEXT = [
  '닭장이 있는 마당입니다. 족제비가 풀밭 끝에 [굴을 파 놓았습니다.]',
  '땅속으로 들어가는 길목입니다. 여기서부터는 쓰러진 닭이 [알로 남습니다.]',
  '지렁이가 굵은 굴입니다. 굵은 밭일수록 [족제비 굴에 가깝습니다.]',
];
const GROUPS = /** @type {const} */ ([['rooster', '수탉'], ['flock', '닭'], ['coop', '닭장']]);
/** 가게에서 업그레이드 곁에 보일 그림 @type {Record<string, string>} */
const UP_ART = { chickTail: 'chick.1.idle', fighterTail: 'fighter.1.idle', hen: 'hen.0.idle', henTail: 'hen.1.idle', bin: 'worm.it', trickle: 'patch.mid.full', sturdy: 'coop.it' };

/**
 * @param {HTMLElement} root
 * @param {{ onFight: (index: number) => void, shop: boolean }} o shop 이 참이면 닭장을 열어 둔 채로 시작한다
 */
export function openMap(root, o) {
  let closed = false, raf = 0;
  const purseN = el('b', '', String(save.bones));
  const purse = put(el('div', 'purse'), thumb('bone.it', 0, 34), purseN, el('span', '', '뼈'));
  purse.setAttribute('aria-label', `가진 뼈 ${save.bones}개`);
  const shopBtn = button('primary shop-btn', '닭장에서 뼈 쓰기', () => { sound.start(); sound.play('tap'); openShop(); });
  const muteBtn = button('icon-btn', '', () => { save.mute = !save.mute; store(); sound.start(); sound.setMuted(save.mute); paintMute(); });
  const paintMute = () => { muteBtn.replaceChildren(icon(save.mute ? 'mute' : 'sound')); muteBtn.setAttribute('aria-label', save.mute ? '소리 켜기' : '소리 끄기'); };
  paintMute();
  const head = put(el('header', 'map-head'), put(el('div', 'title'), el('h1', '', '닭과 공룡'), words('p', 'sub', '임시 이름입니다. [처음 세 판을] [해 볼 수 있습니다.]')), purse, shopBtn, muteBtn);

  /** @type {{ c: HTMLCanvasElement, index: number }[]} */
  const views = [];
  const rooms = el('div', 'rooms');
  STAGES.forEach((stage, index) => {
    const won = !!save.wins[stage.id], open = index === 0 || !!save.wins[/** @type {import('./sim/data.js').Stage} */ (STAGES[index - 1]).id];
    const c = /** @type {HTMLCanvasElement} */ (el('canvas', 'room-view')); c.setAttribute('role', 'img');
    c.setAttribute('aria-label', won ? `${stage.name}, 닭들이 돌아다니는 방` : `${stage.name}, 족제비가 지키는 굴`);
    views.push({ c, index });
    const state = won ? '이긴 굴입니다. 닭들의 방이 되었습니다.' : open ? '족제비가 지키고 있습니다.' : '앞의 굴을 이기면 길이 열립니다.';
    const text = put(el('div', 'room-text'), el('h2', '', stage.name), words('p', '', /** @type {string} */ (ROOM_TEXT[index])), el('p', 'room-state', state));
    const go = !open ? null : button(won ? 'ghost' : 'primary', won ? '다시 싸우기' : '싸우러 가기', () => { sound.start(); sound.play('tap'); o.onFight(index); });
    const again = won ? el('p', 'room-again', '다시 이기면 뼈를 하나 찾습니다.') : null;
    const room = put(el('article', 'room' + (won ? ' won' : open ? ' open' : ' locked')), c, put(el('div', 'room-body'), text, put(el('div', 'room-go'), go, again)));
    if (index > 0) rooms.append(el('div', 'shaft'));
    rooms.append(room);
  });
  rooms.append(el('div', 'shaft'), put(el('article', 'room deep'), put(el('div', 'room-body'), put(el('div', 'room-text'), el('h2', '', '더 깊은 굴'), words('p', '', '아직 만들지 않았습니다. 세 판을 해 보신 느낌을 듣고 [이어서 만들겠습니다.]')))));

  let sure = false;
  const resetBtn = button('ghost small', '처음부터 다시 하기', () => {
    if (!sure) { sure = true; resetBtn.textContent = '지우려면 한 번 더 누르세요'; return; }
    wipe(); close(); openMap(root, { onFight: o.onFight, shop: false });
  });
  const sheet = el('div', 'sheet'); sheet.hidden = true;
  const screen = put(el('section', 'map'), head, rooms, put(el('footer', 'map-foot'), resetBtn), sheet);
  root.replaceChildren(screen);

  // 방마다 작은 그림을 움직인다. 점토 인형답게 1초에 열두 장만 바꾼다
  const mods = modsOf(save.owned), mask = roosterMask(save.owned);
  ensure(`rooster.${mask}.`).catch(() => {});
  for (const s of STAGES) ensureBg(s.scene).catch(() => {});
  /** @param {{ c: HTMLCanvasElement, index: number }} v @param {number} t */
  function paint(v, t) {
    const stage = /** @type {import('./sim/data.js').Stage} */ (STAGES[v.index]), c = v.c, W = c.clientWidth, H = c.clientHeight;
    if (!W || !H) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d'); if (!g) return;
    const s = Math.max(H / 7.5, W / 22), k = s / px(), gy = H - 1.4 * s, half = W / (2 * s);
    const won = !!save.wins[stage.id], denX = stage.length - 4;
    const camX = v.index === 0 ? Math.max(-4 + half, half - 0.4) : Math.min(stage.length + 4 - half, denX + 3.6 - half);
    const X = (/** @type {number} */ x) => W / 2 + (x - camX) * s;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBg(g, stage.scene, camX, s, gy, W, H);
    if (v.index === 0) { draw(g, 'coop.it', 0, X(3), gy + 0.1 * s, k); draw(g, `rooster.${mask}.idle`, t * 2, X(7.4), gy + 0.3 * s, k); }
    else if (!won) draw(g, 'denIn.it', 0, X(denX), gy + 0.1 * s, k);
    else draw(g, 'patch.fat.none', 0, X(denX), gy + 0.1 * s, k * 1.7);
    const lo = camX - half + 2, hi = camX + half - 2, from = v.index === 0 ? Math.max(lo, 10.5) : lo, to = v.index === 0 || won ? hi : denX - 3;
    /** @type {[string, number][]} 이름과 한 걸음 주기에 가는 거리 */
    const cast = won ? [['chick', 1.5], ['fighter', 2.2], ['chick', 1.5], ['fighter', 2.2], ['chick', 1.5]] : v.index === 0 ? [['weasel', 3]] : [['weasel', 3], ['weasel', 3], ['weasel', 3]];
    if (won && save.owned.hen) cast.push(['hen', 1.8]);
    cast.forEach(([kind, stride], j) => {
      const mid = from + ((j + 0.5) / cast.length) * (to - from), amp = Math.min(3.2, (to - from) / 2 - 0.5), w = 0.22 + (j % 3) * 0.07, ph = j * 2.1 + v.index;
      const x = mid + amp * Math.sin(t * w + ph), right = Math.cos(t * w + ph) > 0, y = gy + (0.15 + (j % 3) * 0.22) * s;
      if (kind === 'weasel') draw(g, 'weasel.0.walk', ((right ? x : -x) / stride) * 8, X(x), y, k, { flip: right });
      else draw(g, `${kind}.${mods.form[/** @type {import('./sim/data.js').Breed} */ (kind)]}.walk`, ((right ? x : -x) / stride) * 8, X(x), y, k, { flip: !right });
    });
  }
  let lastPaint = -1;
  /** @param {number} now */
  const loop = (now) => {
    if (closed) return;
    raf = requestAnimationFrame(loop);
    const f = Math.floor(now / (1000 / 12)); if (f === lastPaint) return; lastPaint = f;
    for (const v of views) paint(v, f / 12);
  };
  raf = requestAnimationFrame(loop);

  // 닭장: 뼈로 업그레이드를 고른다
  function openShop() {
    const wins = winCount();
    const count = el('b', '', String(save.bones));
    const closeBtn = button('icon-btn', '', () => { sheet.hidden = true; }); closeBtn.append(icon('close')); closeBtn.setAttribute('aria-label', '닭장 닫기');
    const top = put(el('div', 'shop-top'), el('h2', '', '닭장'), put(el('div', 'purse'), thumb('bone.it', 0, 34), count, el('span', '', '뼈')), closeBtn);
    const body = el('div', 'shop-body');
    const note = wins === 0 ? '굴을 하나 이기면 뼈를 찾아옵니다. 뼈는 닭의 먼 조상이 남긴 것이라, 닭들이 [옛 모습을 하나씩 되찾습니다.]'
      : '뼈는 닭의 먼 조상이 남긴 것입니다. [한 번 고른 것은] [되돌릴 수 없습니다.]';
    body.append(words('p', 'note', note));
    /** @type {HTMLButtonElement|null} */ let armed = null;
    for (const [group, title] of GROUPS) {
      const list = el('ul', 'ups');
      for (const u of UPGRADES.filter((x) => x.group === group)) list.append(item(u));
      put(body, el('h3', '', title), list);
    }
    /** @param {Upgrade} u */
    function item(u) {
      const bit = ROOSTER_BIT[u.id];
      const art = bit ? thumb(`rooster.${mask | bit}.idle`, 0, 72, `rooster.${mask | bit}.`) : thumb(/** @type {string} */ (UP_ART[u.id]), 0, 72);
      const text = put(el('div', 'up-text'), el('h4', '', u.name), words('p', '', u.text));
      const li = put(el('li', 'up'), art, text);
      const need = u.needs ? UPGRADES.find((x) => x.id === u.needs) : undefined;
      if (save.owned[u.id]) { li.classList.add('owned'); li.append(el('span', 'up-state', '골랐습니다')); }
      else if (wins < u.from) { li.classList.add('shut'); li.append(words('span', 'up-state', `[${/** @type {import('./sim/data.js').Stage} */ (STAGES[u.from - 1]).name}에서] 이기면 [고를 수 있습니다]`)); }
      else if (need && !save.owned[need.id]) { li.classList.add('shut'); li.append(words('span', 'up-state', `[${need.name}를] 먼저 골라야 합니다`)); }
      else {
        const buy = button('primary buy', '', () => {
          if (save.bones < u.cost) return;
          if (armed !== buy) { if (armed) disarm(armed); armed = buy; buy.classList.add('sure'); label.textContent = '한 번 더 누르면 고릅니다'; return; }
          save.bones -= u.cost; save.owned[u.id] = true; store(); sound.play('buy');
          close(); openMap(root, { onFight: o.onFight, shop: true });
        });
        const label = el('span', '', `뼈 ${u.cost}개로 고르기`);
        buy.append(label); buy.dataset.label = `뼈 ${u.cost}개로 고르기`;
        if (save.bones < u.cost) { buy.disabled = true; label.textContent = `뼈 ${u.cost}개가 필요합니다`; }
        li.append(buy);
      }
      return li;
    }
    /** @param {HTMLButtonElement} bt */
    function disarm(bt) { bt.classList.remove('sure'); const sp = bt.querySelector('span'); if (sp) sp.textContent = bt.dataset.label ?? ''; }
    sheet.replaceChildren(put(el('div', 'panel shop'), top, body));
    sheet.hidden = false; closeBtn.focus({ preventScroll: true });
  }

  // 처음 온 사람에게 까닭을 들려준다
  function openIntro() {
    const start = button('primary', '마당으로 나가기', () => { sound.start(); sound.play('tap'); save.seen.intro = true; store(); sheet.hidden = true; });
    sheet.replaceChildren(put(el('div', 'panel intro'), el('h2', '', '알을 되찾으러 갑니다'),
      words('p', '', '족제비가 닭장의 알을 훔쳐 [굴속으로 달아났습니다.] 수탉은 닭들을 데리고 [알을 되찾으러 내려갑니다.]'),
      words('p', '', '수탉은 싸우지 못합니다. 대신 지렁이를 캐서 닭들을 먹이고, 쓰러진 닭의 알을 [울음으로 다시 깨웁니다.]'),
      words('p', '', '땅속에는 닭의 먼 조상이 남긴 뼈가 [묻혀 있습니다.] 뼈를 닭장으로 가져오면 닭들이 [옛 모습을 하나씩 되찾습니다.]'),
      put(el('div', 'actions'), start)));
    sheet.hidden = false; start.focus({ preventScroll: true });
  }

  const affordable = UPGRADES.some((u) => !save.owned[u.id] && winCount() >= u.from && (!u.needs || save.owned[u.needs]) && save.bones >= u.cost);
  shopBtn.classList.toggle('quiet', !affordable);
  if (!affordable) shopBtn.textContent = '닭장 둘러보기';
  if (o.shop) openShop(); else if (!save.seen.intro) openIntro();

  function close() { closed = true; cancelAnimationFrame(raf); }
  return { close };
}
