// @ts-check
// 싸움 밖의 화면. 땅을 옆에서 자른 그림 위에 굴 세 곳이 왼쪽 위에서 오른쪽 아래로 내려가고, 이긴 굴은 닭들의 방이 된다.
// 닭장에서는 뼈로 업그레이드를 고른다.
import { el, button, put, words, icon } from './dom.js';
import { STAGES, UPGRADES, modsOf } from './sim/data.js';
import { save, store, wipe, winCount } from './save.js';
import { draw, drawBg, thumb, px, filesFor, prefetch } from './assets.js';
import { roosterMask, battleLooks, ROOSTER_BIT } from './looks.js';
import * as sound from './sound.js';

/**
 * @typedef {import('./sim/data.js').Upgrade} Upgrade
 * @typedef {import('./sim/data.js').Stage} Stage
 */

const ROOM_TEXT = [
  '닭장이 있는 마당입니다. 족제비가 풀밭 끝에 [굴을 파 놓았습니다.]',
  '땅속으로 들어가는 길목입니다. 여기서부터는 쓰러진 닭이 [알로 남습니다.]',
  '지렁이가 굵은 굴입니다. 굵은 밭일수록 [족제비 굴에 가깝습니다.]',
];
const GROUPS = /** @type {const} */ ([['rooster', '수탉'], ['flock', '닭'], ['coop', '닭장']]);
/** 닭장에서 업그레이드를 나타낼 그림 @type {Record<string, string>} */
const UP_ART = { chickTail: 'chick.1.idle', fighterTail: 'fighter.1.idle', hen: 'hen.0.idle', henTail: 'hen.1.idle', bin: 'worm.it', trickle: 'patch.mid.full', sturdy: 'coop.it' };
/** 흙 속에 묻힌 뼈의 자리. 굴이 없는 빈 흙에만 둔다 @type {[number, number, number][]} 왼쪽 %, 위 %, 기울기 */
const RELICS = [[10, 70, -24], [21, 88, 38], [45, 86, -12], [74, 20, 64], [94, 38, -40]];
/** 닭장을 다시 열 때 보고 있던 것을 그대로 보이려고 기억해 둔다 */
let lastUp = '';

/**
 * @param {HTMLElement} root
 * @param {{ onFight: (index: number) => void, shop: boolean }} o shop 이 참이면 닭장을 열어 둔 채로 시작한다
 */
export function openMap(root, o) {
  let closed = false, raf = 0;
  const wins = winCount();
  const mods = modsOf(save.owned), mask = roosterMask(save.owned);
  const rooms = STAGES.map((stage, index) => ({ stage, index, won: !!save.wins[stage.id], open: index === 0 || !!save.wins[/** @type {Stage} */ (STAGES[index - 1]).id] }));

  // 머리: 이름, 그리고 구석의 작은 단추들
  const muteBtn = button('icon-btn', '', () => { save.mute = !save.mute; store(); sound.start(); sound.setMuted(save.mute); paintMute(); });
  const paintMute = () => { muteBtn.replaceChildren(icon(save.mute ? 'mute' : 'sound')); muteBtn.setAttribute('aria-label', save.mute ? '소리 켜기' : '소리 끄기'); };
  paintMute();
  let sure = false;
  const resetBtn = button('ghost small', '처음부터 다시 하기', () => {
    if (!sure) { sure = true; resetBtn.textContent = '지우려면 한 번 더 누르세요'; return; }
    wipe(); lastUp = ''; close(); openMap(root, { onFight: o.onFight, shop: false });
  });
  const head = put(el('header', 'map-head'), put(el('div', 'title'), el('h1', '', '닭과 공룡'), words('p', 'sub', '임시 이름입니다. [처음 세 판을] [해 볼 수 있습니다.]')), resetBtn, muteBtn);

  // 땅속: 굴 세 곳과 그 사이의 통로
  /** @type {{ c: HTMLCanvasElement, index: number }[]} */
  const views = [];
  /** @type {HTMLButtonElement[]} */
  const roomBtns = [];
  const dig = el('div', 'dig');
  for (const [x, y, turn] of RELICS) {
    const bone = thumb('bone.it', 0, 26); bone.classList.add('relic'); bone.setAttribute('aria-hidden', 'true');
    bone.style.left = x + '%'; bone.style.top = y + '%'; bone.style.transform = `rotate(${turn}deg)`;
    dig.append(bone);
  }
  /** @param {number} i 몇 번째 굴로 들어가는 통로인가 */
  const tunnel = (i) => { const t = el('i', 'tunnel'); t.style.setProperty('--i', String(i)); return t; };
  for (const r of rooms) {
    const c = /** @type {HTMLCanvasElement} */ (el('canvas', 'room-view')); c.setAttribute('aria-hidden', 'true');
    views.push({ c, index: r.index });
    const btn = button('room ' + (r.won ? 'won' : r.open ? 'open' : 'locked'), '', () => { sound.start(); sound.play('tap'); pick(r.index); });
    btn.style.setProperty('--i', String(r.index));
    btn.setAttribute('aria-label', `${r.stage.name}, ${r.won ? '이긴 굴' : r.open ? '족제비가 지키는 굴' : '잠긴 굴'}`);
    const mark = r.won ? put(el('span', 'room-mark'), icon('check')) : r.open ? el('i', 'pointer') : put(el('span', 'room-mark shut'), icon('lock'));
    put(btn, c, el('span', 'room-sign', r.stage.name), mark);
    if (r.index > 0) dig.append(tunnel(r.index));
    dig.append(btn); roomBtns.push(btn);
  }
  const deepBtn = button('room deep', '', () => { sound.start(); sound.play('tap'); pick(STAGES.length); });
  deepBtn.style.setProperty('--i', String(STAGES.length));
  put(deepBtn, el('span', 'room-sign', '더 깊은 굴'));
  put(dig, tunnel(STAGES.length), deepBtn);

  // 아래: 가진 뼈와 닭장, 고른 굴의 설명, 싸우러 가는 단추
  const purse = put(el('div', 'purse'), thumb('bone.it', 0, 30), el('b', '', String(save.bones)));
  purse.setAttribute('role', 'img'); purse.setAttribute('aria-label', `가진 뼈 ${save.bones}개`);
  const shopBtn = button('ghost shop-btn', '닭장에서 뼈 쓰기', () => { sound.start(); sound.play('tap'); openShop(); });
  const briefName = el('h2'), briefState = el('span', 'chip'), briefText = el('p');
  const brief = put(el('div', 'brief'), put(el('div', 'brief-top'), briefName, briefState), briefText);
  brief.setAttribute('role', 'status');
  let picked = rooms.findIndex((r) => r.open && !r.won);
  if (picked < 0) picked = rooms.length - 1;
  const goBtn = button('primary go', '', () => { sound.start(); sound.play('tap'); o.onFight(picked); });

  let live = false;   // 화면을 다 짠 뒤에야 참이 된다
  /** 굴을 하나 골라 그 설명을 보인다 @param {number} i */
  function pick(i) {
    picked = i;
    roomBtns.forEach((b, j) => b.classList.toggle('picked', j === i));
    deepBtn.classList.toggle('picked', i === rooms.length);
    const r = rooms[i];
    briefName.textContent = r ? r.stage.name : '더 깊은 굴';
    briefState.textContent = !r ? '아직 없는 굴' : r.won ? '이긴 굴' : r.open ? '족제비가 지키는 굴' : '잠긴 굴';
    briefState.className = 'chip' + (r && r.won ? ' won' : r && r.open ? ' foe' : '');
    const text = !r ? '아직 만들지 않았습니다. 세 판을 해 보신 느낌을 듣고 [이어서 만들겠습니다.]'
      : r.won ? '닭들의 방이 되었습니다. 다시 이기면 [뼈를 하나 찾습니다.]'
        : r.open ? /** @type {string} */ (ROOM_TEXT[i]) : '앞의 굴을 이기면 [길이 열립니다.]';
    briefText.replaceChildren(...words('span', '', text).childNodes);
    goBtn.hidden = !r || !r.open;
    goBtn.textContent = r && r.won ? '다시 싸우기' : '싸우러 가기';
    goBtn.classList.toggle('primary', !(r && r.won)); goBtn.classList.toggle('ghost', !!(r && r.won));
    if (live) ahead();
  }
  pick(picked);

  const sheet = el('div', 'sheet'); sheet.hidden = true;
  const screen = put(el('section', 'map'), head, dig, put(el('footer', 'map-foot'), put(el('div', 'coop-box'), purse, shopBtn), brief, goBtn), sheet);
  root.replaceChildren(screen);

  // 굴마다 작은 그림을 움직인다. 점토 인형답게 1초에 열두 장만 바꾼다
  // 고른 굴의 싸움에 나올 그림을 조용히 미리 받아 둔다
  const ahead = () => { const r = rooms[picked]; if (r && r.open) prefetch(filesFor(battleLooks(r.stage, save.owned), [r.stage.scene])); };
  ahead(); live = true;
  /** @param {{ c: HTMLCanvasElement, index: number }} v @param {number} t */
  function paint(v, t) {
    const stage = /** @type {Stage} */ (STAGES[v.index]), c = v.c, W = c.clientWidth, H = c.clientHeight;
    if (!W || !H) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d'); if (!g) return;
    const s = Math.max(H / 6.2, W / 22), k = s / px(), gy = H - 1.5 * s, half = W / (2 * s);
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

  // 닭장: 선반에 놓인 것 가운데 하나를 집어 보고, 뼈로 고른다
  function openShop() {
    const closeBtn = button('icon-btn', '', () => { sheet.hidden = true; }); closeBtn.append(icon('close')); closeBtn.setAttribute('aria-label', '닭장 닫기');
    const shopPurse = put(el('div', 'purse'), thumb('bone.it', 0, 30), el('b', '', String(save.bones)));
    shopPurse.setAttribute('role', 'img'); shopPurse.setAttribute('aria-label', `가진 뼈 ${save.bones}개`);
    const note = words('p', 'note', wins === 0 ? '굴을 하나 이기면 [뼈를 찾아옵니다.] 뼈는 닭의 먼 조상이 남긴 것이라, 닭들이 [옛 모습을 하나씩 되찾습니다.]'
      : '뼈는 닭의 먼 조상이 남긴 것입니다. [한 번 고른 것은] [되돌릴 수 없습니다.]');
    const top = put(el('div', 'shop-top'), el('h2', '', '닭장'), note, shopPurse, closeBtn);
    const board = el('div', 'shop-board'), detail = el('div', 'shop-detail');
    /** @param {Upgrade} u @returns {'owned'|'shut'|'cant'|'can'} */
    const stateOf = (u) => save.owned[u.id] ? 'owned' : wins < u.from || (u.needs && !save.owned[u.needs]) ? 'shut' : save.bones < u.cost ? 'cant' : 'can';
    /** @param {Upgrade} u @param {number} size */
    const artOf = (u, size) => { const bit = ROOSTER_BIT[u.id]; return bit ? thumb(`rooster.${mask | bit}.idle`, 0, size) : thumb(/** @type {string} */ (UP_ART[u.id]), 0, size); };
    /** @type {{ u: Upgrade, tile: HTMLButtonElement }[]} */
    const tiles = [];
    for (const [group, title] of GROUPS) {
      const row = el('div', 'tiles');
      for (const u of UPGRADES.filter((x) => x.group === group)) {
        const st = stateOf(u);
        const tile = button('tile ' + st, '', () => { sound.play('tap'); show(u); });
        const tag = st === 'owned' ? put(el('span', 'tile-tag done'), icon('check')) : st === 'shut' ? put(el('span', 'tile-tag shut'), icon('lock')) : put(el('span', 'tile-tag'), thumb('bone.it', 0, 18), String(u.cost));
        put(tile, artOf(u, 52), tag);
        tile.setAttribute('aria-label', `${u.name}, ${st === 'owned' ? '골랐습니다' : st === 'shut' ? '아직 고를 수 없습니다' : `뼈 ${u.cost}개`}`);
        tiles.push({ u, tile }); row.append(tile);
      }
      put(board, put(el('div', 'shelf'), el('h3', '', title), row));
    }

    /** 하나를 집어 자세히 보인다 @param {Upgrade} u */
    function show(u) {
      lastUp = u.id;
      for (const t of tiles) t.tile.classList.toggle('picked', t.u === u);
      const st = stateOf(u), need = u.needs ? UPGRADES.find((x) => x.id === u.needs) : undefined;
      /** @type {HTMLElement} */ let foot;
      if (st === 'owned') foot = el('p', 'up-state owned', '골랐습니다');
      else if (wins < u.from) foot = words('p', 'up-state', `[${/** @type {Stage} */ (STAGES[u.from - 1]).name}에서] 이기면 [고를 수 있습니다]`);
      else if (need && !save.owned[need.id]) foot = words('p', 'up-state', `[${need.name}를] 먼저 골라야 합니다`);
      else {
        let armed = false;
        const buy = button('primary buy', st === 'cant' ? `뼈 ${u.cost}개가 필요합니다` : `뼈 ${u.cost}개로 고르기`, () => {
          if (!armed) { armed = true; buy.classList.add('sure'); buy.textContent = '한 번 더 누르면 고릅니다'; return; }
          save.bones -= u.cost; save.owned[u.id] = true; store(); sound.play('buy');
          close(); openMap(root, { onFight: o.onFight, shop: true });
        });
        buy.disabled = st === 'cant';
        foot = buy;
      }
      detail.replaceChildren(put(el('div', 'detail-top'), artOf(u, 84), el('h3', '', u.name)), words('p', 'detail-text', u.text), foot);
    }
    const first = tiles.find((t) => t.u.id === lastUp) ?? tiles.find((t) => stateOf(t.u) === 'can') ?? tiles.find((t) => stateOf(t.u) === 'cant') ?? tiles[0];
    if (first) show(first.u);
    sheet.replaceChildren(put(el('div', 'panel shop'), top, put(el('div', 'shop-main'), board, detail)));
    sheet.hidden = false; closeBtn.focus({ preventScroll: true });
  }

  // 처음 온 사람에게 까닭을 들려준다
  function openIntro() {
    const start = button('primary', '마당으로 나가기', () => { sound.start(); sound.play('tap'); save.seen.intro = true; store(); sheet.hidden = true; });
    sheet.replaceChildren(put(el('div', 'panel intro'), thumb(`rooster.${mask}.idle`, 0, 150), el('h2', '', '알을 되찾으러 갑니다'),
      words('p', '', '족제비가 닭장의 알을 훔쳐 [굴속으로 달아났습니다.] 수탉은 닭들을 데리고 [알을 되찾으러 내려갑니다.]'),
      words('p', '', '수탉은 싸우지 못합니다. 대신 지렁이를 캐서 닭들을 먹이고, 쓰러진 닭의 알을 [울음으로 다시 깨웁니다.]'),
      words('p', '', '땅속에는 닭의 먼 조상이 남긴 뼈가 [묻혀 있습니다.] 뼈를 닭장으로 가져오면 닭들이 [옛 모습을 하나씩 되찾습니다.]'),
      put(el('div', 'actions'), start)));
    sheet.hidden = false; start.focus({ preventScroll: true });
  }

  const affordable = UPGRADES.some((u) => !save.owned[u.id] && wins >= u.from && (!u.needs || save.owned[u.needs]) && save.bones >= u.cost);
  shopBtn.classList.toggle('gold', affordable);
  if (!affordable) shopBtn.textContent = '닭장 둘러보기';
  if (o.shop) openShop(); else if (!save.seen.intro) openIntro();

  function close() { closed = true; cancelAnimationFrame(raf); }
  return { close };
}
