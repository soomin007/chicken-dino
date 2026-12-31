// @ts-check
// 싸움 밖의 화면. 땅을 옆에서 자른 그림 한 장에 굴들이 통로로 이어져 있다. 옆으로 넘기면 다음 굴이 나오고, 수탉이 통로를 달려 따라온다.
// 닭장에서는 뼈로 업그레이드를 고른다.
import { el, button, put, words, icon, at, josa } from './dom.js';
import { STAGES, UPGRADES, modsOf } from './sim/data.js';
import { save, store, wipe, winCount } from './save.js';
import { draw, drawBg, thumb, px, ready, filesFor, prefetch } from './assets.js';
import { roosterMask, battleLooks, ROOSTER_BIT } from './looks.js';
import * as sound from './sound.js';

/**
 * @typedef {import('./sim/data.js').Upgrade} Upgrade
 * @typedef {import('./sim/data.js').Stage} Stage
 */

const ROOM_TEXT = [
  '닭장이 있는 마당이에요. 풀밭 끝에 족제비가 [굴을 파 놓았지 뭐예요.]',
  '땅속으로 내려가는 길목이에요. 여기서부터는 쓰러진 닭이 [알로 남는답니다.]',
  '지렁이가 통통한 굴이에요. 통통한 밭일수록 [족제비 굴 가까이에 있답니다.]',
];
const GROUPS = /** @type {const} */ ([['rooster', '수탉'], ['flock', '닭'], ['coop', '닭장']]);
/** 닭장에서 업그레이드를 나타낼 그림 @type {Record<string, string>} */
const UP_ART = { chickTail: 'chick.1.idle', fighterTail: 'fighter.1.idle', hen: 'hen.0.idle', henTail: 'hen.1.idle', bin: 'worm.it', trickle: 'patch.mid.full', sturdy: 'coop.it' };
/** 닭장을 다시 열 때 보고 있던 것을 그대로 보이려고 기억해 둔다 */
let lastUp = '';

// 땅속의 생김새. 길이는 싸움터와 같은 단위다
const ROOM_W = 21, ROOM_UP = 7.6, ROOM_DOWN = 1.2;   // 굴 하나의 너비, 바닥줄에서 천장까지, 바닥줄 아래로 보이는 땅
const HALL = 10, HALL_UP = 6.2, HALL_DOWN = 0.9;      // 통로의 길이와 높이. 가장 큰 수탉도 지나갈 만해야 한다
const STEP = ROOM_W + HALL, DROP = 2.2;               // 굴과 굴 사이의 거리, 굴 하나를 내려갈 때마다 깊어지는 만큼
const INK = '#2c1a10', RIM = '#a17650', HOLLOW = '#1b110b', PAPER = '#fbf2d8', YOLK = '#f5c236', LEAF = '#84b749', BOARD = '#d9b57d';
const FONT = 'Jua, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
/** 막힌 통로에 쌓인 흙덩이 @type {[number, number, number][]} 가운데에서 옆으로, 바닥에서 위로, 반지름 */
const CLODS = [[-1.5, 0.9, 1.4], [1.4, 0.8, 1.25], [-0.1, 2.7, 1.5], [0.5, 4.6, 1.2], [0, 0.5, 1]];
/** 맨 끝 굴의 어둠 속에서 깜빡이는 눈 @type {[number, number, number][]} 굴 안에서의 자리(0에서 1)와 크기 */
const EYES = [[0.3, 0.62, 0.34], [0.52, 0.4, 0.42], [0.71, 0.66, 0.3], [0.84, 0.36, 0.26]];
/** 흙에 박힌 돌과 뼈 @type {[number, number, number, number][]} x, y, 크기, 뼈이면 기울기이고 돌이면 0 */
const BURIED = [[-13.4, -2.4, 0.9, -0.5], [-14.8, 0.4, 0.55, 0], [-12.3, -4.6, 0.4, 0], [14.2, -5.4, 0.5, 0], [43.5, -5.6, 0.85, 0.7], [47.8, -5, 0.5, 0], [74.4, -3.6, 0.9, -0.9], [78.6, -3.2, 0.45, 0], [70.8, -2.9, 0.4, 0]];

/**
 * @param {HTMLElement} root
 * @param {{ onFight: (index: number) => void, shop: boolean }} o shop 이 참이면 닭장을 열어 둔 채로 시작한다
 */
export function openMap(root, o) {
  let closed = false, raf = 0;
  const wins = winCount();
  const mods = modsOf(save.owned), mask = roosterMask(save.owned);
  const rooms = STAGES.map((stage, index) => ({ stage, index, won: !!save.wins[stage.id], open: index === 0 || !!save.wins[/** @type {Stage} */ (STAGES[index - 1]).id] }));
  /** 맨 끝에 있는, 아직 만들지 않은 굴의 번호 */
  const last = rooms.length;

  // 머리: 이름, 그리고 구석의 작은 단추들
  const muteBtn = button('icon-btn', '', () => { save.mute = !save.mute; store(); sound.start(); sound.setMuted(save.mute); paintMute(); });
  const paintMute = () => { muteBtn.replaceChildren(icon(save.mute ? 'mute' : 'sound')); muteBtn.setAttribute('aria-label', save.mute ? '소리 켜기' : '소리 끄기'); };
  paintMute();
  let sure = false;
  const resetBtn = button('ghost small', '처음부터 다시 하기', () => {
    if (!sure) { sure = true; resetBtn.textContent = '지우려면 한 번 더 눌러요'; return; }
    wipe(); lastUp = ''; close(); openMap(root, { onFight: o.onFight, shop: false });
  });
  const head = put(el('header', 'map-head'), put(el('div', 'title'), el('h1', '', '닭과 공룡'), words('p', 'sub', '임시 이름이에요. [처음 세 판을] [해 볼 수 있어요.]')), resetBtn, muteBtn);

  // 땅속 그림과, 옆의 굴로 넘기는 단추
  const view = /** @type {HTMLCanvasElement} */ (el('canvas', 'map-view')); view.setAttribute('aria-hidden', 'true');
  const prevBtn = button('icon-btn turn prev', '', () => { sound.start(); sound.play('tap'); pick(picked - 1); }); prevBtn.append(icon('left')); prevBtn.setAttribute('aria-label', '앞의 굴 보기');
  const nextBtn = button('icon-btn turn next', '', () => { sound.start(); sound.play('tap'); pick(picked + 1); }); nextBtn.append(icon('right')); nextBtn.setAttribute('aria-label', '다음 굴 보기');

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

  /** 화면이 보고 있는 곳, 수탉이 있는 곳, 수탉이 가려는 굴. 굴 하나가 1이다 */
  let cam = picked, ru = picked, goal = picked;
  let live = false;   // 화면을 다 짠 뒤에야 참이 된다
  /** 굴을 하나 골라 그 설명을 보인다. 갈 수 있는 굴이면 수탉이 달려간다 @param {number} i */
  function pick(i) {
    picked = Math.max(0, Math.min(last, i));
    const r = rooms[picked];
    if (r && r.open) goal = picked;
    briefName.textContent = r ? r.stage.name : '더 깊은 굴';
    briefState.textContent = !r ? '아직 없는 굴' : r.won ? '되찾은 굴' : r.open ? '족제비가 차지한 굴' : '아직 못 가는 굴';
    briefState.className = 'chip' + (r && r.won ? ' won' : r && r.open ? ' foe' : '');
    const text = !r ? '아직 만들지 않은 굴이에요. 세 판을 해 보신 이야기를 듣고 [이어서 만들게요.]'
      : r.won ? '이제 닭들의 방이 되었어요. 다시 이기면 [뼈를 하나 찾아요.]'
        : r.open ? /** @type {string} */ (ROOM_TEXT[picked]) : '앞의 굴을 되찾으면 [길이 열려요.]';
    briefText.replaceChildren(...words('span', '', text).childNodes);
    goBtn.hidden = !r || !r.open;
    goBtn.textContent = r && r.won ? '다시 싸우기' : '싸우러 가기';
    goBtn.classList.toggle('primary', !(r && r.won)); goBtn.classList.toggle('ghost', !!(r && r.won));
    prevBtn.style.visibility = picked > 0 ? '' : 'hidden'; nextBtn.style.visibility = picked < last ? '' : 'hidden';
    if (live) ahead();
  }
  pick(picked);

  const sheet = el('div', 'sheet'); sheet.hidden = true;
  const screen = put(el('section', 'map'), view, head, prevBtn, nextBtn, put(el('footer', 'map-foot'), put(el('div', 'coop-box'), purse, shopBtn), brief, goBtn), sheet);
  root.replaceChildren(screen);

  // 고른 굴의 싸움에 나올 그림을 조용히 미리 받아 둔다
  const ahead = () => { const r = rooms[picked]; if (r && r.open) prefetch(filesFor(battleLooks(r.stage, save.owned), [r.stage.scene])); };
  ahead(); live = true;

  // 땅속 그림. 굴과 통로를 한 번에 그려서 테두리가 끊기지 않게 한다
  const g = /** @type {CanvasRenderingContext2D} */ (view.getContext('2d'));
  let W = 0, H = 0, rem = 16, unit = 30;
  /** 달릴 때 발밑에 이는 흙먼지 @type {{ x: number, y: number, born: number }[]} */
  const puffs = [];
  /** @param {number} i */
  const roomX = (i) => i * STEP, roomY = (/** @type {number} */ i) => i * DROP;
  /** 수탉이 서는 자리. 마당에서는 닭장 옆이고 굴에서는 들어온 쪽이다 @param {number} i */
  const spotX = (i) => roomX(i) + (i === 0 ? 2 : -5.6);
  /** 그 자리의 바닥 높이. 통로는 비탈이다 @param {number} x */
  const floorAt = (x) => { const i = Math.max(0, Math.min(last, Math.floor((x + ROOM_W / 2) / STEP))); return (i + Math.max(0, Math.min(1, (x - roomX(i) - ROOM_W / 2) / HALL))) * DROP; };
  /** 수탉이 지금 있는 곳 @returns {[number, number]} */
  const roosterSpot = () => { const i = Math.max(0, Math.min(last - 1, Math.floor(ru))), x = spotX(i) + (spotX(i + 1) - spotX(i)) * (ru - i); return [x, floorAt(x) + 0.3]; };

  /** @param {number} t 지금 @param {number} tq 1초에 열두 번만 바뀌는 시각. 점토 인형은 이 시각으로 움직인다 */
  function paint(t, tq) {
    const cw = view.clientWidth, ch = view.clientHeight; if (!cw || !ch) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cw !== W || ch !== H || view.width !== Math.round(cw * dpr)) {
      W = cw; H = ch; view.width = Math.round(W * dpr); view.height = Math.round(H * dpr);
      rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 머리와 아래 단추들 사이에 굴 하나가 가운데 오게 한다
    const top = 3.3 * rem, room = H - top - 5.6 * rem;
    const s = unit = Math.min(room / (ROOM_UP + ROOM_DOWN + 1), W / 28), k = s / px();
    const floor = top + room / 2 + ((ROOM_UP - ROOM_DOWN) / 2) * s;
    const X = (/** @type {number} */ x) => W / 2 + (x - cam * STEP) * s, Y = (/** @type {number} */ y) => floor + (y - cam * DROP) * s;
    const line = Math.max(2, 0.17 * rem), rim = 0.42 * rem, tall = (ROOM_UP + ROOM_DOWN) * s;

    // 흙. 맨 위는 하늘과 풀밭이다
    const soil = g.createLinearGradient(0, 0, 0, H); soil.addColorStop(0, '#7a563c'); soil.addColorStop(0.6, '#4a3324'); soil.addColorStop(1, '#2a1b13');
    g.fillStyle = soil; g.fillRect(0, 0, W, H);
    const grass = Y(1.5 - ROOM_UP);
    if (grass > -rem) {
      g.fillStyle = '#d3edf4'; g.fillRect(0, 0, W, grass - 0.9 * rem);
      g.fillStyle = '#86a84f'; g.fillRect(0, grass - 0.9 * rem, W, 0.9 * rem);
      g.fillStyle = '#5e7f38'; g.fillRect(0, grass - 0.26 * rem, W, 0.26 * rem);
      g.fillStyle = INK; g.fillRect(0, grass - 0.9 * rem - line, W, line);
    }
    for (const [x, y, size, turn] of BURIED) {
      if (turn) { draw(g, 'bone.it', 0, X(x), Y(y), k * size, { rot: turn, lift: 12, alpha: 0.8 }); continue; }
      g.beginPath(); g.ellipse(X(x), Y(y), size * s, size * 0.72 * s, 0.2, 0, 7); g.fillStyle = '#8b7361'; g.fill(); g.lineWidth = line * 0.7; g.strokeStyle = INK; g.stroke();
    }

    // 굴과 통로의 모양을 한 줄로 긋는다. 굵은 먹선, 흙 테, 가는 먹선을 차례로 긋고 속을 채우면 겹친 곳의 안쪽 선은 가려지고 바깥 윤곽만 남는다
    g.beginPath();
    for (let i = 0; i <= last; i++) {
      g.roundRect(X(roomX(i) - ROOM_W / 2), Y(roomY(i) - ROOM_UP), ROOM_W * s, tall, 2.2 * s);
      if (i === last) break;
      const x0 = roomX(i) + ROOM_W / 2 - 1.4, x1 = roomX(i + 1) - ROOM_W / 2 + 1.4, y0 = roomY(i), y1 = roomY(i + 1);
      g.moveTo(X(x0), Y(y0 - HALL_UP)); g.lineTo(X(x1), Y(y1 - HALL_UP)); g.lineTo(X(x1), Y(y1 + HALL_DOWN)); g.lineTo(X(x0), Y(y0 + HALL_DOWN)); g.closePath();
    }
    g.lineJoin = 'round';
    g.strokeStyle = INK; g.lineWidth = (rim + line) * 2; g.stroke();
    g.strokeStyle = RIM; g.lineWidth = rim * 2; g.stroke();
    g.strokeStyle = INK; g.lineWidth = line * 2; g.stroke();
    g.fillStyle = HOLLOW; g.fill();

    // 통로의 바닥과, 아직 못 가는 굴 앞에 쌓인 흙덩이
    for (let i = 0; i < last; i++) {
      const x0 = roomX(i) + ROOM_W / 2, x1 = roomX(i + 1) - ROOM_W / 2, y0 = roomY(i), y1 = roomY(i + 1);
      g.beginPath(); g.moveTo(X(x0), Y(y0)); g.lineTo(X(x1), Y(y1)); g.lineTo(X(x1), Y(y1 + HALL_DOWN)); g.lineTo(X(x0), Y(y0 + HALL_DOWN)); g.closePath();
      g.fillStyle = '#3d2819'; g.fill();
      const next = rooms[i + 1];
      if (next && next.open) continue;
      for (const [dx, up, r] of CLODS) {
        g.beginPath(); g.arc(X((x0 + x1) / 2 + dx), Y((y0 + y1) / 2 + HALL_DOWN * 0.4 - up), r * s, 0, 7);
        g.fillStyle = '#7a563c'; g.fill(); g.lineWidth = line; g.strokeStyle = INK; g.stroke();
      }
    }

    // 굴 속. 싸움터의 한 자락을 그대로 보여 준다
    for (let i = 0; i <= last; i++) {
      const left = X(roomX(i) - ROOM_W / 2), wide = ROOM_W * s, up = Y(roomY(i) - ROOM_UP), gy = Y(roomY(i));
      if (left > W || left + wide < 0) continue;
      g.save(); g.beginPath(); g.roundRect(left, up, wide, tall, 2.2 * s); g.clip();
      const r = rooms[i];
      if (r) {
        // 마당은 닭장이 있는 쪽을, 굴은 족제비 굴이 있는 쪽을 보여 준다
        const stage = r.stage, from0 = i === 0 ? -4 : stage.length - 0.4 - ROOM_W, denX = stage.length - 4;
        const SX = (/** @type {number} */ x) => left + (x - from0) * s;
        drawBg(g, stage.scene, from0 + (W / 2 - left) / s, s, gy, W, H, left, left + wide);
        if (i === 0) draw(g, 'coop.it', 0, SX(3), gy + 0.1 * s, k);
        else if (!r.won) draw(g, 'denIn.it', 0, SX(denX), gy + 0.1 * s, k);
        else draw(g, 'patch.fat.none', 0, SX(denX), gy + 0.1 * s, k * 1.7);
        if (r.open) {
          const from = i === 0 ? 12.5 : from0 + 8.5, to = i === 0 || r.won ? from0 + ROOM_W - 2 : denX - 3;
          /** @type {[string, number][]} 이름과 한 걸음 주기에 가는 거리 */
          const cast = r.won ? [['chick', 1.5], ['fighter', 2.2], ['chick', 1.5], ['fighter', 2.2], ['chick', 1.5]] : i === 0 ? [['weasel', 3]] : [['weasel', 3], ['weasel', 3], ['weasel', 3]];
          if (r.won && save.owned.hen) cast.push(['hen', 1.8]);
          cast.forEach(([kind, stride], j) => {
            const mid = from + ((j + 0.5) / cast.length) * (to - from), amp = Math.max(0.4, Math.min(3.2, (to - from) / 2 - 0.5)), w = 0.22 + (j % 3) * 0.07, ph = j * 2.1 + i;
            const x = mid + amp * Math.sin(tq * w + ph), right = Math.cos(tq * w + ph) > 0, y = gy + (0.15 + (j % 3) * 0.22) * s;
            if (kind === 'weasel') draw(g, 'weasel.0.walk', ((right ? x : -x) / stride) * 8, SX(x), y, k, { flip: right });
            else draw(g, `${kind}.${mods.form[/** @type {import('./sim/data.js').Breed} */ (kind)]}.walk`, ((right ? x : -x) / stride) * 8, SX(x), y, k, { flip: !right });
          });
        } else { g.fillStyle = 'rgba(22, 13, 8, 0.72)'; g.fillRect(left, up, wide, tall); }
      } else {
        // 아직 만들지 않은 굴. 어둠 속에서 눈들만 깜빡인다
        EYES.forEach(([ex, ey, size], j) => {
          const shut = (tq * 0.5 + j * 0.37) % 1 > 0.93, cx = left + ex * wide, cy = up + ey * tall, r = size * s;
          g.fillStyle = '#f3e3a6';
          for (const side of [-1, 1]) { g.beginPath(); g.ellipse(cx + side * r * 1.25, cy, r * 0.62, shut ? r * 0.1 : r * 0.8, 0, 0, 7); g.fill(); }
          if (shut) return;
          g.fillStyle = HOLLOW;
          for (const side of [-1, 1]) { g.beginPath(); g.ellipse(cx + side * r * 1.25 + Math.sin(tq * 0.7 + j) * r * 0.18, cy + r * 0.1, r * 0.2, r * 0.5, 0, 0, 7); g.fill(); }
        });
      }
      // 통로로 이어지는 쪽은 어둑하게 잦아든다
      /** @type {[number, number][]} */ const sides = [];
      if (i > 0) sides.push([left, left + 2.6 * s]);
      if (i < last) sides.push([left + wide, left + wide - 2.6 * s]);
      for (const [x0, x1] of sides) {
        const dim = g.createLinearGradient(x0, 0, x1, 0); dim.addColorStop(0, 'rgba(27, 17, 11, 0.92)'); dim.addColorStop(1, 'rgba(27, 17, 11, 0)');
        g.fillStyle = dim; g.fillRect(Math.min(x0, x1), up, Math.abs(x1 - x0), tall);
      }
      g.restore();
    }

    // 수탉. 가려는 굴이 바뀌면 흙먼지를 일으키며 통로를 달려간다
    for (const p of puffs) {
      const age = (t - p.born) / 0.5; if (age < 0 || age >= 1) continue;
      g.globalAlpha = 0.6 * (1 - age); g.fillStyle = '#ead9b6';
      g.beginPath(); g.arc(X(p.x), Y(p.y - 0.5 - age * 0.9), (0.35 + age * 0.9) * s, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    const [rx, ry] = roosterSpot(), running = ru !== goal, back = running && goal < ru, walk = `rooster.${mask}.walk`;
    if (running && ready(walk, 0)) draw(g, walk, t * 20, X(rx), Y(ry) - Math.abs(Math.sin(t * 20)) * 0.12 * s, k, { flip: back });
    else draw(g, `rooster.${mask}.idle`, running ? 0 : tq * 2, X(rx), Y(ry) - (running ? Math.abs(Math.sin(t * 16)) * 0.5 * s : 0), k, { flip: back });

    // 굴마다 이름표를 붙이고, 되찾은 굴과 못 가는 굴에는 표시를 단다
    g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineCap = 'round';
    for (let i = 0; i <= last; i++) {
      const r = rooms[i], name = r ? r.stage.name : '더 깊은 굴';
      g.font = `${0.98 * rem}px ${FONT}`;
      const tw = g.measureText(name).width + 1.3 * rem, th = 1.6 * rem;
      g.save(); g.translate(X(roomX(i) - ROOM_W / 2) + 1.4 * rem + tw / 2, Y(roomY(i) + ROOM_DOWN) + 0.1 * rem); g.rotate(-0.035);
      g.beginPath(); g.roundRect(-tw / 2, -th / 2, tw, th, 0.3 * rem);
      g.fillStyle = i === picked ? YOLK : PAPER; g.fill(); g.lineWidth = line; g.strokeStyle = INK; g.stroke();
      g.fillStyle = INK; g.fillText(name, 0, 0.06 * rem);
      g.restore();
      if (!r || (r.open && !r.won)) continue;
      const bx = X(roomX(i) + ROOM_W / 2) - 2 * rem, by = Y(roomY(i) - ROOM_UP), b = 0.9 * rem;
      g.beginPath(); g.arc(bx, by, b, 0, 7); g.fillStyle = r.won ? LEAF : BOARD; g.fill(); g.lineWidth = line; g.strokeStyle = INK; g.stroke();
      g.beginPath();
      if (r.won) { g.moveTo(bx - 0.42 * b, by + 0.02 * b); g.lineTo(bx - 0.1 * b, by + 0.34 * b); g.lineTo(bx + 0.46 * b, by - 0.3 * b); g.lineWidth = 0.2 * rem; g.stroke(); }
      else { g.roundRect(bx - 0.4 * b, by - 0.06 * b, 0.8 * b, 0.56 * b, 0.1 * b); g.fillStyle = INK; g.fill(); g.beginPath(); g.arc(bx, by - 0.06 * b, 0.25 * b, Math.PI, 0); g.lineWidth = 0.13 * rem; g.stroke(); }
    }
  }

  // 손가락이나 마우스로 끌어서 옆의 굴로 넘긴다
  /** @type {{ id: number, x: number, cam: number }|null} */
  let drag = null;
  view.addEventListener('pointerdown', (e) => {
    if (drag || e.button !== 0) return;
    drag = { id: e.pointerId, x: at(e, view).x, cam };
    try { view.setPointerCapture(e.pointerId); } catch { /* 붙잡지 못해도 된다 */ }
  });
  view.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const c = drag.cam - (at(e, view).x - drag.x) / (STEP * unit);
    cam = c < 0 ? c * 0.35 : c > last ? last + (c - last) * 0.35 : c;   // 끝에서는 조금만 끌려온다
  });
  /** @param {PointerEvent} e */
  const drop = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = cam - drag.cam, base = Math.round(drag.cam);
    drag = null;
    const to = moved > 0.12 ? Math.max(base + 1, Math.round(cam)) : moved < -0.12 ? Math.min(base - 1, Math.round(cam)) : base;
    if (Math.max(0, Math.min(last, to)) !== picked) { sound.start(); sound.play('tap'); }
    pick(to);
  };
  view.addEventListener('pointerup', drop); view.addEventListener('pointercancel', drop);
  /** @param {KeyboardEvent} e */
  const onKey = (e) => {
    if (!sheet.hidden || e.repeat) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') pick(picked - 1); else if (e.code === 'ArrowRight' || e.code === 'KeyD') pick(picked + 1);
  };
  window.addEventListener('keydown', onKey);

  let lastT = 0, lastF = -1, puffIn = 0;
  /** @param {number} now */
  const loop = (now) => {
    if (closed) return;
    raf = requestAnimationFrame(loop);
    const t = now / 1000, dt = Math.min(0.05, lastT ? t - lastT : 0); lastT = t;
    let busy = !!drag || puffs.length > 0;
    if (!drag && cam !== picked) { cam += (picked - cam) * (1 - Math.exp(-dt * 9)); if (Math.abs(picked - cam) < 0.002) cam = picked; busy = true; }
    if (ru !== goal) {
      const d = goal - ru, go = dt * 1.35;
      ru = Math.abs(d) <= go ? goal : ru + Math.sign(d) * go; busy = true;
      puffIn -= dt;
      if (puffIn <= 0) { puffIn = 0.07; const [x, y] = roosterSpot(); puffs.push({ x: x - Math.sign(d) * 1.3, y, born: t }); }
    }
    while (puffs.length && t - /** @type {{ born: number }} */ (puffs[0]).born > 0.5) puffs.shift();
    // 가만히 있을 때는 점토 인형답게 1초에 열두 장만 바꾼다
    const f = Math.floor(t * 12); if (!busy && f === lastF) return; lastF = f;
    paint(t, f / 12);
  };
  raf = requestAnimationFrame(loop);

  // 닭장: 선반에 놓인 것 가운데 하나를 집어 보고, 뼈로 고른다
  function openShop() {
    const closeBtn = button('icon-btn', '', () => { sheet.hidden = true; }); closeBtn.append(icon('close')); closeBtn.setAttribute('aria-label', '닭장 닫기');
    const shopPurse = put(el('div', 'purse'), thumb('bone.it', 0, 30), el('b', '', String(save.bones)));
    shopPurse.setAttribute('role', 'img'); shopPurse.setAttribute('aria-label', `가진 뼈 ${save.bones}개`);
    const note = words('p', 'note', wins === 0 ? '굴을 하나 되찾으면 [뼈를 찾아와요.] 뼈는 닭의 먼 조상님이 남긴 거라, 닭들이 [옛 모습을 하나씩 되찾는답니다.]'
      : '뼈는 닭의 먼 조상님이 남긴 거예요. [한 번 고르면] [되돌릴 수 없어요.]');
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
        tile.setAttribute('aria-label', `${u.name}, ${st === 'owned' ? '골랐어요' : st === 'shut' ? '아직 고를 수 없어요' : `뼈 ${u.cost}개`}`);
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
      if (st === 'owned') foot = el('p', 'up-state owned', '골랐어요');
      else if (wins < u.from) foot = words('p', 'up-state', `[${/** @type {Stage} */ (STAGES[u.from - 1]).name}에서] 이기면 [고를 수 있어요]`);
      else if (need && !save.owned[need.id]) foot = words('p', 'up-state', `[${josa(need.name, '을', '를')}] 먼저 골라야 해요`);
      else {
        let armed = false;
        const buy = button('primary buy', st === 'cant' ? `뼈 ${u.cost}개가 필요해요` : `뼈 ${u.cost}개로 고르기`, () => {
          if (!armed) { armed = true; buy.classList.add('sure'); buy.textContent = '한 번 더 누르면 골라요'; return; }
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
    sheet.replaceChildren(put(el('div', 'panel intro'), thumb(`rooster.${mask}.idle`, 0, 150), el('h2', '', '알을 되찾으러 가요!'),
      words('p', '', '어느 날 밤, 족제비가 닭장의 알을 몽땅 훔쳐서 [굴속으로 달아났지 뭐예요.]'),
      words('p', '', '수탉 대장은 닭들을 이끌고 [알을 되찾으러 나섰어요.] 그런데 대장은 싸울 줄을 몰라요. 대신 지렁이를 캐서 닭들을 먹이고, 쓰러진 닭의 알을 [꼬끼오 울어서 깨운답니다.]'),
      words('p', '', '땅속에는 닭의 먼 조상님이 남긴 뼈가 [묻혀 있대요.] 뼈를 닭장으로 가져오면 닭들이 [옛 모습을 하나씩 되찾을 거예요.]'),
      put(el('div', 'actions'), start)));
    sheet.hidden = false; start.focus({ preventScroll: true });
  }

  const affordable = UPGRADES.some((u) => !save.owned[u.id] && wins >= u.from && (!u.needs || save.owned[u.needs]) && save.bones >= u.cost);
  shopBtn.classList.toggle('gold', affordable);
  if (!affordable) shopBtn.textContent = '닭장 둘러보기';
  if (o.shop) openShop(); else if (!save.seen.intro) openIntro();

  function close() { closed = true; cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); }
  return { close };
}
