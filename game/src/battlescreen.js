// @ts-check
// 싸움 화면. 규칙을 돌리고, 조작을 받고, 위쪽의 막대와 아래쪽의 단추를 그 상태에 맞춘다.
import { el, button, pressButton, put, words, icon, at, TOUCH } from './dom.js';
import { createView, unitOf, sharp } from './battleview.js';
import { createBattle, step, canSend, growCost, canGrow, sentOut } from './sim/battle.js';
import { TICK, BREEDS, BREED_ORDER, FOES, STAGES, RUSH, bonesFor, keepBones } from './sim/data.js';
import { save, store } from './save.js';
import { fetchAll, filesFor, bake, cool, thumb, badge, UI_BATTLE } from './assets.js';
import { roosterMask, battleLooks, ownerOf, coopLook } from './looks.js';
import { openSettings } from './settings.js';
import { openDex } from './dex.js';
import * as sound from './sound.js';

/**
 * @typedef {import('./sim/battle.js').Battle} Battle
 * @typedef {import('./sim/data.js').Breed} Breed
 * @typedef {{ id: string, text: string, when: (b: Battle) => boolean, done?: (b: Battle) => boolean, ttl?: number }} Hint
 */

/** 처음 겪는 일을 그 자리에서 알려 주는 문구. [대괄호]로 싼 묶음은 줄이 바뀔 때 끊기지 않는다 */
const flags = { grab: false, down: false, peck: false, rush: false, look: false };
/** @type {Record<string, Hint[]>} */
const HINTS = {
  yard: [
    { id: 'y-move', text: TOUCH ? '[세모 단추를 꾹 누르면] 수탉이 걸어가요. [지렁이 밭 위에] 세워 두면 저절로 땅을 헤집어 [모이를 캔답니다.]' : '[방향키로 수탉을 움직여] [지렁이 밭 위에] 세워 보세요. 서 있으면 저절로 땅을 헤집어 [모이를 캔답니다.]', when: (b) => b.t > 0.3, done: (b) => b.dug > 0 },
    { id: 'y-send', text: TOUCH ? '모이가 모였으면 [병아리를 보내 보세요.] 닭들은 씩씩하게 걸어가 [족제비와 싸운답니다.]' : '모이가 모였으면 [병아리를 보내 보세요.] [숫자 1과 2를 눌러도] 돼요. 닭들은 씩씩하게 걸어가 [족제비와 싸운답니다.]', when: (b) => b.dug > 0 || b.t > 12, done: (b) => b.sent >= 2 },
    { id: 'y-goal', text: '[오른쪽 끝의 족제비 굴을] 무너뜨리면 이겨요. 수탉은 싸울 줄 모르니까 족제비가 오면 [얼른 뒤로 물러나세요.]', when: (b) => b.sent >= 2, ttl: 8 },
    { id: 'y-peck', text: '아야, 수탉이 물렸어요! 뒤로 물러나 쉬면 [기운을 되찾는답니다.]', when: () => flags.peck, ttl: 6 },
  ],
  mouth: [
    { id: 'm-egg', text: '여기서부터는 쓰러진 닭이 [알로 남아요.] [알 가까이에서 울면] 알이 다시 깨어난답니다.', when: (b) => b.t > 0.3, done: (b) => b.eggs.length > 0, ttl: 9 },
    { id: 'm-crow', text: TOUCH ? '알이 생겼어요! [둥근 테두리 안에] 알이 들어오게 다가가서 [울기 단추를 눌러 보세요.] 깨어난 닭은 [꼬리를 달고 나온답니다.]' : '알이 생겼어요! [둥근 테두리 안에] 알이 들어오게 다가가서 [스페이스바를 눌러 보세요.] 깨어난 닭은 [꼬리를 달고 나온답니다.]', when: (b) => b.eggs.length > 0, done: (b) => b.woken > 0 },
    { id: 'm-steal', text: '저런, 족제비가 알을 굴려 가요! [굴에 들어가기 전에] 쫓아가서 울면 [알을 되찾을 수 있어요.]', when: () => flags.grab, ttl: 8 },
    { id: 'm-rest', text: '한 번 울고 나면 [숨을 고를 시간이] 필요해요. 알이 여러 개 모였을 때 울면 [한꺼번에 깨어난답니다.]', when: (b) => b.woken > 0, ttl: 8 },
    { id: 'm-down', text: '수탉이 쓰러지면 알이 되어 [닭장 앞으로 데굴데굴 굴러가요.] 그동안은 [울 수 없답니다.]', when: () => flags.down, ttl: 7 },
  ],
  worms: [
    { id: 'w-badger', text: '오소리가 나타났어요! 가죽이 두꺼워서 [병아리의 부리는] [듣지 않는답니다.] [발차기가 센 싸움닭을] [보내 보세요.]', when: (b) => has(b, 'badger'), ttl: 10 },
    { id: 'w-eat', text: '오소리는 지렁이 밭을 만나면 [주저앉아 지렁이를 파먹어요.] 밭이 바닥나기 전에 [얼른 쫓아내세요.]', when: (b) => has(b, 'badger', 'eat'), ttl: 9 },
    { id: 'w-fat', text: '굴 깊은 곳의 밭일수록 [지렁이가 통통해요.] 앞줄이 밀리면 그 밭을 [천적에게 내주게 된답니다.]', when: (b) => b.t > 30, ttl: 9 },
  ],
  snake: [
    { id: 's-coil', text: '구렁이는 닭을 [칭칭 감아 조른답니다.] 감긴 닭은 꼼짝도 못 해요. [값싼 병아리를 먼저 내주고] 그 틈에 다른 닭으로 때려 주세요.', when: (b) => has(b, 'snake'), ttl: 11 },
    { id: 's-gulp', text: '구렁이가 알을 꿀꺽 삼켰어요! [제 굴로 돌아가기 전에] 쓰러뜨리면 알을 [도로 뱉어 낸답니다.]', when: (b) => b.units.some((u) => u.kind === 'snake' && u.belly.length > 0), ttl: 9 },
    { id: 's-held', text: '수탉이 감겼어요! 닭들이 구렁이를 때려 주면 [풀려난답니다.] 울고 있을 때는 [감기지 않아요.]', when: (b) => b.rooster.state === 'held', ttl: 8 },
  ],
  fox: [
    { id: 'f-bite', text: '여우는 날쌔고, [한 입에 닭을 쓰러뜨려요.] 큰 닭이 아니면 버티지 못하니까 [병아리를 미끼로] 앞세워 보세요.', when: (b) => has(b, 'fox'), ttl: 11 },
    { id: 'f-egg', text: '여우가 알을 먹고 있어요! [다 먹기 전에 때려서] 쫓아내세요. 먹는 동안에는 [싸우지 않는답니다.]', when: (b) => has(b, 'fox', 'eat'), ttl: 9 },
  ],
  badger: [
    { id: 'b-many', text: '오소리네 굴이에요. 오소리는 앞발을 휘둘러 [닭들을 한꺼번에 밀어낸답니다.] 밀려나지 않는 [병아리와 큰 닭이] 앞을 지켜 주면 좋아요.', when: (b) => b.t > 0.3, ttl: 11 },
  ],
  home: [
    { id: 'h-boss', text: '우두머리 족제비예요! 굴 앞을 지키면서 [훔친 알 자루를] 지고 있어요. 세게 때릴 때마다 [자루에서 알이 떨어진답니다.]', when: (b) => b.t > 0.3, ttl: 11 },
  ],
};
/** 어느 판에서든 그 일을 처음 겪을 때 알려 주는 문구. 모이통 키우기는 모이통이 처음 가득 찼거나 모이가 넉넉히 남을 때, 닭은 그 닭을 처음 보낼 때 알린다 @type {Hint[]} */
const ANY_HINTS = [
  { id: 'l-rush', text: '닭장이 절반이나 부서지자 [자고 있던 병아리들이] [깜짝 놀라 뛰쳐나왔어요!] [곁의 천적들이] [우당탕 나가떨어졌지만,] [이런 일은] [싸움마다 딱 한 번뿐이랍니다.]', when: () => flags.rush, ttl: 10 },
  { id: 'l-grow', text: TOUCH ? '모이가 넉넉히 모였네요! 모이통 위의 [키우기 단추를 누르면] 모이통이 커지고 [저절로 차는 모이도] 늘어난답니다.' : '모이가 넉넉히 모였네요! [G를 누르면] 모이통이 커지고 [저절로 차는 모이도] 늘어난답니다.', when: (b) => b.bin === 0 && (b.feed >= b.cap - 1 || (b.t > 40 && b.feed >= 60)), done: (b) => b.bin > 0, ttl: 12 },
  // 닭이 화면 밖까지 나가 싸울 때, 작은 지도로 그쪽을 볼 수 있다는 것을 알린다. 끌 수 있다는 것은 그림만 보고는 알 수 없다
  { id: 'l-look', text: TOUCH ? '닭들이 [멀리까지 나갔네요!] 위쪽의 [작은 지도를 누른 채 끌면] [싸움터를 둘러볼 수 있어요.] 손을 떼면 [수탉에게 돌아온답니다.]' : '닭들이 [멀리까지 나갔네요!] 위쪽의 [작은 지도를 누른 채 끌면] [싸움터를 둘러볼 수 있어요.] 마우스를 놓으면 [수탉에게 돌아온답니다.]', when: (b) => !flags.look && b.t > 20 && b.units.some((u) => u.side === 'us' && !u.gone && u.state !== 'flee' && u.x - b.rooster.x > 15), done: () => flags.look, ttl: 10 },
  { id: 'u-giant', text: '큰 닭은 느릿느릿 걷지만 [맞아도 밀려나지 않아요.] 구렁이도 큰 닭은 [감지 못한답니다.]', when: (b) => b.units.some((u) => u.kind === 'giant'), ttl: 9 },
  { id: 'u-polish', text: '폴리시는 깃털이 눈을 가려서 잘 놀라요. 맞거나 수탉이 울면 [앞으로 냅다 내달려서] 지나가는 천적을 [모조리 들이받는답니다.]', when: (b) => b.units.some((u) => u.kind === 'polish'), ttl: 11 },
];
/** 알을 지키면 뼈를 더 받는다는 것을, 처음 알을 빼앗겼을 때 알린다. 더 받을 뼈가 남은 판에서만 나온다 @type {Hint} */
const KEEP_HINT = { id: 'l-keep', text: '알을 빼앗겼어요! [빼앗긴 알이 적을수록] [이겼을 때 뼈를 더 찾는답니다.] [지금 이기면 더 찾을 뼈는] [오른쪽 위에서 볼 수 있어요.]', when: (b) => b.lost > 0, ttl: 10 };
/** 그 천적이 판에 나와 있는가 @param {Battle} b @param {import('./sim/data.js').FoeKind} kind @param {string} [state] */
const has = (b, kind, state) => b.units.some((u) => u.kind === kind && !u.gone && (!state || u.state === state));

/** 어느 싸움에나 나오는 소품 */
const PROPS = ['egg.', 'patch.', 'fx.', 'worm.', 'bone.', 'coop.', 'den.', 'denIn.'];
/** 닭을 보내는 딱지의 칸 수. 닭이 늘어도 칸의 자리는 바뀌지 않는다 */
const SLOTS = 5;

/**
 * 싸움을 연다.
 * @param {HTMLElement} root @param {number} index 판 번호
 * @param {(next: 'map'|'again'|'shop') => void} onDone 싸움이 끝나 화면을 떠날 때
 */
export async function openBattle(root, index, onDone) {
  const stage = /** @type {import('./sim/data.js').Stage} */ (STAGES[index]);
  const mask = roosterMask(save.owned);
  const looks = battleLooks(stage, save.owned), files = filesFor([...looks, ...PROPS], [stage.scene]);
  await fetchAll([...files, ...UI_BATTLE]);
  const melt = () => bake(files, unitOf(root.clientWidth, root.clientHeight) * sharp());
  await melt();
  save.runs++; store();
  const b = createBattle(stage, save.owned, save.runs * 7919 + index * 31 + 1);
  // 확인용: 주소에 ?bot=full 을 붙이면 프로그램이 대신 싸우고, ?speed=4 를 붙이면 빨리 감는다. ?look=fox 를 붙이면 화면이 맨 앞의 여우를 따라간다(front 는 아무 천적이나, coop 은 닭장 앞)
  const query = new URLSearchParams(location.search), speed = Math.max(1, Number(query.get('speed')) || 1);
  /** @type {((s: Battle) => import('./sim/battle.js').Input)|null} */ let bot = null;
  if (query.get('bot')) { const m = await import('./sim/bot.js'); bot = m.makeBot(m.POLICIES[/** @type {keyof typeof m.POLICIES} */ (query.get('bot'))] ?? m.POLICIES.full); }
  // 확인용 손잡이. 프로그램이 대신 싸우거나 주소에 ?dbg 를 붙였을 때만 밖에서 쓸 수 있다: 규칙을 멈추고, 화면이 따라갈 개체(번호)나 천적의 종류를 정하고, 화면이 비추는 자리를 잰다
  const dbg = { b, freeze: false, look: /** @type {string|number|null} */ (query.get('look')), speed, cam: () => 0 };
  if (bot || query.has('dbg')) /** @type {any} */ (window).__dbg = dbg;
  flags.grab = flags.down = flags.peck = flags.rush = flags.look = false;

  // 화면을 짠다
  const world = /** @type {HTMLCanvasElement} */ (el('canvas', 'world'));
  // 작은 지도. 널에 판 전체를 줄여 그리고, 누른 채 끌면 그 자리를 비춘다
  const miniArt = /** @type {HTMLCanvasElement} */ (el('canvas')), mini = put(el('div', 'mini'), miniArt);
  mini.setAttribute('role', 'img'); mini.setAttribute('aria-label', '싸움터 전체를 줄여 보여 주는 작은 지도');
  /** @param {string} cls @param {string} name @param {HTMLElement} art 막대 끝에 세워 둘 그림 */
  const bar = (cls, name, art) => ({ box: put(el('div', 'bar ' + cls), art, put(el('div', 'bar-body'), el('span', 'bar-name', name), put(el('div', 'bar-track'), put(el('div', 'bar-win'), el('i'))))) });
  const owner = ownerOf(stage);
  const ours = bar('ours', '닭장', badge('coop.it', coopLook(save.owned), 56, 54)), theirs = bar('theirs', owner + ' 굴', badge(stage.scene === 'yard' ? 'den.it' : 'denIn.it', 0, 68, 54));
  // 닭장 막대의 절반 자리에 병아리가 앉아 있다. 막대가 거기까지 닳으면 병아리들이 쏟아져 나오고, 그 뒤로는 자리가 빈다
  const rushMark = put(el('i', 'bar-mark'), thumb(`chick.${b.mods.form.chick}.idle`, 0, 24));
  rushMark.style.setProperty('--at', String(RUSH.at));
  ours.box.querySelector('.bar-track')?.append(rushMark);
  const pauseBtn = pressButton('icon-btn', () => pause());
  pauseBtn.append(icon('pause')); pauseBtn.setAttribute('aria-label', '잠깐 멈추기');
  const lostN = el('b', '', '0');
  // 알을 지켜서 더 받을 수 있는 뼈를 그 아래에 늘어놓는다. 알을 많이 빼앗기면 빛이 바래고, 알을 깨워서 만회하면 다시 밝아진다. 전에 이미 받은 뼈는 빼고 보인다
  const got = save.wins[stage.id] ? save.kept[stage.id] ?? 0 : 0, hope = Array.from({ length: Math.max(0, stage.bones.keep - got) }, () => thumb('bone.it', 0, 25));
  const hopes = hope.length ? put(el('p', 'hopes'), '이기면', put(el('span', 'bones'), ...hope)) : null; hopes?.setAttribute('role', 'img');
  const lost = put(el('p', 'lost'), '빼앗긴 알 ', lostN); lost.hidden = !stage.eggs;
  const headsN = el('b', '', '0');
  /** 닭장에서 보내서 나가 있는 닭의 수. 닭장 막대 아래에 늘 보인다 */
  const heads = put(el('p', 'heads'), '닭 ', headsN, ' / ' + b.mods.most);
  const hud = put(el('header', 'hud'), ours.box, mini, theirs.box, pauseBtn, heads, lost, hopes);
  const hint = el('p', 'hint'); hint.setAttribute('role', 'status'); hint.hidden = true;
  const card = put(el('div', 'card'), el('h2', '', stage.name), el('p', '', owner + ' 굴을 무너뜨리면 이겨요'));
  const stageBox = put(el('div', 'stage'), world, hud, hint, card);

  // 움직이는 단추는 세모난 점토라서 모양이 곧 가리키는 쪽이다
  /** @param {string} cls @param {string} label */
  const mover = (cls, label) => { const m = /** @type {HTMLButtonElement} */ (el('button', 'mv ' + cls)); m.type = 'button'; m.setAttribute('aria-label', label); return m; };
  const mvL = mover('mv-l', '왼쪽으로 가기'), mvR = mover('mv-r', '오른쪽으로 가기');
  // 모이통은 움직이는 단추 바로 위에 둔다. 닭이 늘어도 자리가 밀리지 않는다. 모이가 찰수록 통에 지렁이가 늘어난다
  const feedN = el('b', '', '0'), feedCap = el('span', '', '');
  const feed = put(el('div', 'feed'), put(el('span', 'feed-n'), feedN, feedCap));
  feed.setAttribute('role', 'img');
  const flock = el('span', 'flock', '');
  // 닭마다 딱지가 하나씩 있다. 딱지의 자리는 닭마다 정해져 있어서, 닭이 늘어도 자리가 바뀌지 않는다. 아직 없는 닭의 자리는 비워 둔다
  /** @type {{ breed: Breed, btn: HTMLButtonElement }[]} */
  const birds = [];
  const slots = el('div', 'slots');
  BREED_ORDER.slice(0, SLOTS).forEach((breed, n) => {
    if (!b.mods.breeds.includes(breed)) return;
    const btn = pressButton('bird', () => { sendQ = breed; });
    // 그림을 겹친다. 빛바랜 그림 위로, 다시 보낼 수 있게 될수록 제 빛깔의 그림이 발끝에서부터 차오른다.
    // 지금 보낼 수 있는 닭은 서 있는 그림 두 장(lit 과 beat)을 번갈아 보이며 점토 인형처럼 꿈틀거린다 [사용자 2027-01-01: 두 장으로 꿈틀거리면 어떨지 물음]
    const look = `${breed}.${b.mods.form[breed]}.idle`, dim = thumb(look, 0, 58), lit = thumb(look, 0, 58), beat = thumb(look, 1, 58, 0);
    dim.classList.add('dim'); lit.classList.add('lit'); beat.classList.add('lit', 'beat');
    // 딱지 그림 위에 닭을 얹고, 아래쪽 띠에 값을 적는다
    put(btn, el('i', 'bird-plate'), put(el('span', 'bird-art'), dim, lit, beat), put(el('span', 'bird-cost'), thumb('worm.it', 0, 18), String(BREEDS[breed].cost)), TOUCH ? null : el('span', 'key', String(n + 1)));
    btn.setAttribute('aria-label', `${BREEDS[breed].name} 보내기, 모이 ${BREEDS[breed].cost}`);
    btn.dataset.breed = breed; btn.style.setProperty('--n', String(n));
    slots.append(btn); birds.push({ breed, btn });
  });
  // 모이통 키우기. 싸우는 동안 모이를 치러 모이통을 키운다. 다 키우면 단추가 사라진다
  const growN = el('b', '', '');
  const growBtn = pressButton('grow', () => { growQ = true; });
  put(growBtn, el('span', 'grow-name', '키우기'), put(el('span', 'grow-cost'), thumb('worm.it', 0, 18), growN), TOUCH ? null : el('span', 'key', 'G'));
  const crowN = el('b', 'crow-n', '');
  const crowBtn = pressButton('crow', () => { crowBuf = 0.35; });
  put(crowBtn, el('i', 'crow-dim'), el('i', 'crow-lit'), el('span', 'crow-name', '울기'), crowN, TOUCH ? null : el('span', 'key', '스페이스'));
  if (!stage.eggs) { crowBtn.classList.add('off'); crowBtn.disabled = true; }   // 쓰지 않는 판에서도 자리는 남겨 두어 다른 것이 밀리지 않게 한다
  const pad = put(el('div', 'pad'), put(el('div', 'left'), growBtn, feed, put(el('div', 'move'), mvL, mvR)), put(el('div', 'send'), flock, slots), crowBtn);
  const sheet = el('div', 'sheet'); sheet.hidden = true;
  const screen = put(el('section', 'battle'), stageBox, pad, sheet);
  root.replaceChildren(screen);

  const view = createView(world, miniArt);
  view.setMask(mask); view.setCoop(coopLook(save.owned)); view.resize(); view.jump(b);
  await view.warm({ us: looks.filter((l) => l.split('.')[0] in BREEDS).map((l) => l.slice(0, -1)), them: looks.filter((l) => l.split('.')[0] in FOES).flatMap((l) => (l === 'snake.' ? ['snake.0', 'snake.1', 'snake.2'] : l.slice(0, -1))), eggs: b.mods.breeds });
  await view.pave(stage.scene);
  dbg.cam = view.cam;

  // 조작
  /** @type {'intro'|'play'|'paused'|'over'|'closed'} */
  let mode = 'intro';
  let last = performance.now(), acc = 0, introT = 0, raf = 0, crowBuf = 0;
  /** @type {Breed|null} */ let sendQ = null;
  let growQ = false;
  const keys = { left: false, right: false };
  /** @type {number[]} */ const timers = [];

  /** @param {KeyboardEvent} e @param {boolean} down */
  const onKey = (e, down) => {
    if (mode === 'closed') return;
    const c = e.code;
    if (c === 'ArrowLeft' || c === 'KeyA') keys.left = down;
    else if (c === 'ArrowRight' || c === 'KeyD') keys.right = down;
    else if (c === 'Space') { if (down && !e.repeat) { if (mode === 'intro') introT = 99; else crowBuf = 0.35; } }
    else if (down && !e.repeat && /^Digit[1-5]$/.test(c)) { const breed = BREED_ORDER[Number(c.slice(5)) - 1]; if (breed && b.mods.breeds.includes(breed)) sendQ = breed; }
    else if (down && !e.repeat && c === 'KeyG') growQ = true;
    else if (down && !e.repeat && (c === 'Escape' || c === 'KeyP')) { if (mode === 'play') pause(); else if (mode === 'paused') resume(); }
    else return;
    e.preventDefault();
  };
  const keyDown = (/** @type {KeyboardEvent} */ e) => onKey(e, true), keyUp = (/** @type {KeyboardEvent} */ e) => onKey(e, false);
  window.addEventListener('keydown', keyDown); window.addEventListener('keyup', keyUp);
  // 여러 손가락을 따로 센다. 움직이는 단추를 누른 채로 다른 손가락이 닭을 보내거나 울 수 있다
  /** 손가락마다 누르고 있는 쪽. 두 쪽을 함께 누르면 나중에 누른 쪽으로 간다 @type {Map<number, number>} */
  const pads = new Map();
  const padDir = () => { let d = 0; for (const v of pads.values()) d = v; return d; };
  for (const [m, dir] of /** @type {[HTMLButtonElement, number][]} */ ([[mvL, -1], [mvR, 1]])) {
    const mark = () => m.classList.toggle('held', [...pads.values()].includes(dir));
    m.addEventListener('pointerdown', (e) => { try { m.setPointerCapture(e.pointerId); } catch { /* 붙잡지 못해도 누른 것으로 친다 */ } pads.delete(e.pointerId); pads.set(e.pointerId, dir); mark(); e.preventDefault(); });
    /** @param {PointerEvent} e */
    const up = (e) => { pads.delete(e.pointerId); mark(); };
    m.addEventListener('pointerup', up); m.addEventListener('pointercancel', up); m.addEventListener('lostpointercapture', up);
  }
  // 판의 이름이 떠 있을 때 화면을 누르면 소개를 건너뛴다. 땅을 눌러 수탉을 옮기는 길은 뺐다. 세모 단추와 방향키로만 움직인다 [사용자 2026-12-31]
  world.addEventListener('pointerdown', () => { if (mode === 'intro') introT = 99; });
  // 작은 지도를 누른 채 끌면 화면만 그 자리를 비춘다. 싸움과 수탉은 그대로 움직이고, 놓으면 화면이 수탉에게 돌아온다 [사용자 2027-01-01]
  /** 지도를 누르고 있는 손가락. 없으면 -1 */
  let looker = -1;
  /** @param {PointerEvent} e */
  const lookAt = (e) => view.peek(at(e, mini).x, stage.length);
  const lookEnd = () => { if (looker < 0) return; looker = -1; mini.classList.remove('held'); view.peek(null, stage.length); };
  mini.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || looker >= 0 || (mode !== 'intro' && mode !== 'play')) return;
    if (mode === 'intro') introT = 99;
    looker = e.pointerId; try { mini.setPointerCapture(looker); } catch { /* 붙잡지 못하면 지도 밖으로 나갔을 때 놓은 것이 된다 */ }
    mini.classList.add('held'); lookAt(e); e.preventDefault();
    // 스스로 알아낸 사람에게는 안내를 띄우지 않는다
    flags.look = true; if (!save.seen['l-look']) { save.seen['l-look'] = true; store(); }
  });
  mini.addEventListener('pointermove', (e) => { if (e.pointerId === looker) lookAt(e); });
  for (const type of /** @type {const} */ (['pointerup', 'pointercancel', 'lostpointercapture'])) mini.addEventListener(type, (e) => { if (e.pointerId === looker) lookEnd(); });
  /** @type {number|undefined} */ let melting;
  const onResize = () => { view.resize(); clearTimeout(melting); melting = window.setTimeout(() => { if (mode !== 'closed') { melt(); view.pave(stage.scene); } }, 300); };
  window.addEventListener('resize', onResize);
  const onHide = () => { if (document.hidden) { sound.awake(false); if (mode === 'play') pause(); } else sound.awake(true); };
  document.addEventListener('visibilitychange', onHide);

  /** @returns {import('./sim/battle.js').Input} */
  function readInput() {
    const move = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) || padDir();
    const crow = crowBuf > 0 && b.rooster.crowCd <= 0;
    crowBuf = crow ? 0 : Math.max(0, crowBuf - TICK);
    const send = sendQ; sendQ = null;
    if (send && !canSend(b, send)) { const x = birds.find((y) => y.breed === send); if (x) { x.btn.classList.remove('nope'); void x.btn.offsetWidth; x.btn.classList.add('nope'); } }
    const grow = growQ && canGrow(b); growQ = false;
    return { move, crow, send, grow };
  }

  /** 규칙에서 일어난 일에 소리를 붙이고, 안내를 띄울 거리를 적어 둔다 @param {import('./sim/battle.js').Happening} ev */
  function handle(ev) {
    view.onEvent(ev, b);
    switch (ev.type) {
      case 'send': sound.play('send'); break;
      case 'spawn': if (ev.kind && !save.met[ev.kind]) { save.met[ev.kind] = true; store(); } break;
      case 'rush': flags.rush = true; sound.play('rush'); ours.box.classList.remove('bump'); void ours.box.offsetWidth; ours.box.classList.add('bump'); break;
      case 'out': sound.play('cheep'); break;
      case 'hit': sound.play(ev.kind && ev.kind in FOES ? (ev.n === 1 ? 'tink' : 'peck') : 'bite'); break;
      case 'swipe': sound.play('swipe'); break;
      case 'whip': sound.play('whip'); break;
      case 'munch': case 'chomp': sound.play('munch'); break;
      case 'gulp': sound.play('gulp'); break;
      case 'coil': sound.play('coil'); break;
      case 'eaten': sound.play('stolen'); lost.classList.remove('bump'); void lost.offsetWidth; lost.classList.add('bump'); break;
      case 'sack': sound.play('sack'); break;
      case 'dash': sound.play('dash'); break;
      case 'grow': sound.play('grow'); break;
      case 'fall': sound.play('fall'); break;
      case 'egg': sound.play(ev.n ? 'lay' : 'egg'); break;
      case 'hatch': sound.play('hatch'); break;
      case 'crow': sound.play('crow'); break;
      case 'worm': sound.play('worm'); break;
      case 'grab': flags.grab = true; sound.play('grab'); break;
      case 'stolen': sound.play('stolen'); lost.classList.remove('bump'); void lost.offsetWidth; lost.classList.add('bump'); break;
      case 'coop': sound.play('coop'); ours.box.classList.remove('bump'); void ours.box.offsetWidth; ours.box.classList.add('bump'); break;
      case 'den': sound.play('den'); break;
      case 'stomp': sound.play('stomp'); break;
      case 'spin': sound.play('spin'); break;
      case 'peck': flags.peck = true; sound.play('ouch'); break;
      case 'down': flags.down = true; sound.play('down'); break;
    }
  }

  // 안내 문구
  const hints = [...(HINTS[stage.id] ?? []), ...(hope.length ? [KEEP_HINT] : []), ...ANY_HINTS];
  /** @type {{ h: Hint, age: number }|null} */ let cur = null;
  let hintGap = 0.4;
  /** @param {number} dt */
  function tickHints(dt) {
    if (cur) {
      cur.age += dt;
      if ((cur.h.done?.(b) && cur.age > 2.5) || cur.age > (cur.h.ttl ?? 40)) { save.seen[cur.h.id] = true; store(); hint.hidden = true; cur = null; hintGap = 0.7; }
      return;
    }
    hintGap -= dt; if (hintGap > 0) return;
    const h = hints.find((x) => !save.seen[x.id] && x.when(b));
    if (h) { cur = { h, age: 0 }; hint.replaceChildren(...words('span', '', h.text).childNodes); hint.hidden = false; }
  }

  // 위아래 막대와 단추를 지금 상태에 맞춘다. 바뀐 것만 고쳐 쓴다
  /** @type {Record<string, string>} */ const shown = {};
  /** @param {string} key @param {string} v @param {(v: string) => void} set */
  const sync = (key, v, set) => { if (shown[key] !== v) { shown[key] = v; set(v); } };
  function syncHud() {
    sync('coop', Math.max(0, b.coop.hp / b.coop.max).toFixed(3), (v) => { ours.box.style.setProperty('--v', v); });
    sync('den', Math.max(0, b.den.hp / b.den.max).toFixed(3), (v) => { theirs.box.style.setProperty('--v', v); });
    sync('rush', b.rush.used ? '1' : '', (v) => rushMark.classList.toggle('spent', !!v));
    sync('feed', String(Math.floor(b.feed)), (v) => { feedN.textContent = v; });
    sync('cap', String(b.cap), (v) => { feedCap.textContent = ' / ' + v; });
    sync('ff', String(Math.round(Math.min(1, b.feed / b.cap) * 7)), (v) => { feed.style.setProperty('--f', v); });
    sync('full', b.feed >= b.cap - 0.5 ? '1' : '', (v) => feed.classList.toggle('full', !!v));
    sync('gc', String(growCost(b)), (v) => { growBtn.hidden = v === '0'; growN.textContent = v; growBtn.setAttribute('aria-label', `모이통 키우기, 모이 ${v}`); });
    sync('go', canGrow(b) ? '1' : '', (v) => growBtn.classList.toggle('ready', !!v));
    // 규칙이 한도에 거는 것과 같은 수를 보인다. 알에서 깨어난 닭은 들지 않는다
    const n = sentOut(b);
    sync('heads', String(n), (v) => { headsN.textContent = v; });
    sync('heads-full', n >= b.mods.most ? '1' : '', (v) => heads.classList.toggle('full', !!v));
    sync('flock', n >= b.mods.most ? '닭이 가득 나와 있어서 더 못 보내요' : '', (v) => { flock.textContent = v; });
    sync('lost', String(b.lost), (v) => { lostN.textContent = v; });
    if (hopes) sync('hope', String(Math.max(0, keepBones(stage, b.lost, b.woken) - got)), (v) => { hope.forEach((h, i) => h.classList.toggle('faded', i >= Number(v))); hopes.setAttribute('aria-label', `지금 이기면 더 찾는 뼈 ${v}개`); });
    for (const x of birds) {
      const st = BREEDS[x.breed];
      sync('w' + x.breed, Math.min(1, Math.max(0, b.waits[x.breed] / st.wait)).toFixed(2), (v) => { x.btn.style.setProperty('--w', v); });
      sync('p' + x.breed, b.feed < st.cost ? '1' : '', (v) => x.btn.classList.toggle('poor', !!v));
      sync('o' + x.breed, canSend(b, x.breed) ? '1' : '', (v) => x.btn.classList.toggle('ready', !!v));
    }
    if (stage.eggs) {
      const r = b.rooster, up = r.state !== 'down' && r.state !== 'flee';
      let near = 0; if (up) for (const e of b.eggs) if (Math.abs(e.x - r.x) <= b.mods.crowR) near++;
      sync('cw', up ? Math.min(1, Math.max(0, r.crowCd / b.mods.crowRest)).toFixed(2) : '1', (v) => { crowBtn.style.setProperty('--w', v); });
      sync('cn', near ? String(near) : '', (v) => { crowN.textContent = v ? `알 ${v}` : ''; });
      sync('ch', up && r.crowCd <= 0 ? (near ? 'hot' : 'ready') : '', (v) => { crowBtn.classList.toggle('ready', !!v); crowBtn.classList.toggle('hot', v === 'hot'); });
    }
  }

  /** 졌을 때 화면을 닭장 쪽으로 옮기는 데 쓴다: 지난 시간과 떠난 자리 */
  let overT = 0, overFrom = 0;
  /** 요즘 그린 화면 사이의 시간(ms). 오래 느리면 덜 촘촘하게 그린다 @type {number[]} */ const pace = [];
  /** 마지막으로 낮추기 전의 촘촘함과 그때의 속도. 낮춰도 빨라지지 않으면 되돌린다 @type {{ to: number, mid: number }|null} */ let eased = null;
  /** 더 낮춰 볼 것인가 */ let trying = true;
  /**
   * 한 장에 걸린 시간을 적고, 아흔 장의 가운데 값이 26ms 를 넘으면 한 단계 낮춘다. 한두 번 끊긴 것으로는 낮추지 않는다.
   * 낮췄는데도 빨라지지 않으면 기기가 1초에 30장으로 묶어 둔 것이다(아이폰의 저전력 모드). 그때는 흐리게 그릴 이유가 없으니 되돌리고 그만둔다.
   * @param {number} ms
   */
  function watch(ms) {
    if (!trying || pace.push(ms) < 90) return;
    const mid = pace.sort((p, q) => p - q)[45] ?? 0; pace.length = 0;
    if (eased && mid > eased.mid * 0.92) { view.ease(eased.to); eased = null; trying = false; }
    else if (mid > 26 && mid < 200 && sharp() > 1) eased = { to: view.ease(), mid };
    else return;
    view.pave(stage.scene);
  }
  /** @param {number} now */
  function tick(now) {
    if (mode === 'closed') return;
    raf = requestAnimationFrame(tick);
    if (mode === 'play') watch(now - last);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (mode === 'intro') {
      // 굴에서 닭장까지 한 번 훑어 보여 준다
      introT += dt;
      const p = Math.min(1, Math.max(0, (introT - 0.7) / 1.6)), e = p * p * (3 - 2 * p);
      view.setFocus(b.den.x - 3 + (b.rooster.x + 2 - (b.den.x - 3)) * e);
      if (introT >= 2.5) { mode = 'play'; view.setFocus(null); card.classList.add('gone'); }
    } else if (mode === 'play') {
      if (!dbg.freeze) acc += dt * dbg.speed;
      while (acc >= TICK) {
        view.snap(b);
        step(b, bot ? bot(b) : readInput());
        for (const ev of b.events) handle(ev);
        b.events.length = 0;
        acc -= TICK;
        if (b.over) { finish(); break; }
      }
      tickHints(dt);
      if (dbg.look === 'coop') view.setFocus(b.coop.x + 7);
      else if (dbg.look) { let fx = b.den.x; for (const u of b.units) if (!u.gone && (u.id === dbg.look || (u.side === 'them' && (dbg.look === 'front' || u.kind === dbg.look)))) fx = Math.min(fx, u.x); view.setFocus(fx - 1); }
    }
    if (mode === 'over') {
      // 무너지는 쪽이 보이게 화면을 그쪽으로 옮긴다. 수탉이 멀리 있었으면 닭장이나 굴이 꺼지는 것도 못 보고 끝난다
      overT += dt; const p = Math.min(1, overT / 0.7), e = p * p * (3 - 2 * p), to = b.over === 'lose' ? b.coop.x + 4 : b.den.x - 4;
      view.setFocus(overFrom + (to - overFrom) * e);
    }
    view.render(b, mode === 'play' ? acc / TICK : 1, mode === 'paused' ? 0 : dt);
    syncHud();
  }

  function close() {
    mode = 'closed'; cancelAnimationFrame(raf); clearTimeout(melting); cool(); for (const t of timers) clearTimeout(t);
    sound.music(null);
    window.removeEventListener('keydown', keyDown); window.removeEventListener('keyup', keyUp);
    window.removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onHide);
  }
  /** @param {'map'|'again'|'shop'} next */
  const leave = (next) => { sound.play('tap'); close(); onDone(next); };

  /**
   * 결과와 멈춤 화면. 이름은 판의 이름처럼 그림 위에 크게 적고 그 아래에 널판을 둔다.
   * 전에는 이름을 긴 단추 그림 위에 적어서 누르는 단추로 보였다 [사용자 2027-01-01 지적].
   * @param {string} title @param {(HTMLElement|null)[]} body @param {HTMLElement[]} actions
   * 졌을 때(sad)는 이름과 한마디를 위에, 단추를 맨 아래에 두어 가운데로 싸움터가 보이게 한다. 거기서 족제비들이 알을 굴려 달아난다(battleview).
   * @param {''|'glad'|'sad'} [tone]
   */
  function showSheet(title, body, actions, tone = '') {
    const name = el('h2', 'result-title', title), acts = put(el('div', 'actions'), ...actions);
    // 졌을 때는 이름과 한마디를 위에, 단추를 아래에 두어 가운데의 싸움터를 가리지 않는다
    const kids = tone === 'sad' ? [put(el('div', 'result-top'), name, put(el('div', 'panel'), ...body)), acts] : [name, put(el('div', 'panel'), ...body, acts)];
    sheet.classList.toggle('stage', tone === 'sad');
    sheet.replaceChildren(put(el('div', tone ? 'result ' + tone : 'result'), ...kids)); sheet.hidden = false;
    const first = acts.querySelector('button'); if (first instanceof HTMLElement) first.focus({ preventScroll: true });
  }
  function pause() {
    if (mode !== 'play') return;
    mode = 'paused'; lookEnd(); keys.left = keys.right = false; pads.clear(); mvL.classList.remove('held'); mvR.classList.remove('held');
    // 설정 창이 떠 있는 동안에는 멈춤 화면을 치워 두었다가, 창을 닫으면 다시 보인다
    const set = button('ghost', '설정', () => { sound.play('tap'); sheet.hidden = true; openSettings(root, { onClose: () => { sheet.hidden = false; set.focus({ preventScroll: true }); } }); });
    // 도감은 지금 싸움터에 나와 있는 천적 가운데 가장 나중에 만나는 것을 펼쳐 놓고 연다
    const foe = /** @type {import('./sim/data.js').FoeKind[]} */ (Object.keys(FOES)).filter((k) => has(b, k)).pop();
    const dex = button('ghost', '도감', () => { sound.play('tap'); sheet.hidden = true; openDex(root, { pick: foe, onClose: () => { sheet.hidden = false; dex.focus({ preventScroll: true }); } }); });
    showSheet('잠깐 쉬어 가요', [], [button('primary', '계속 싸우기', resume), button('ghost', '처음부터 다시 싸우기', () => leave('again')), button('ghost', '지도로 나가기', () => leave('map')), dex, set]);
  }
  function resume() { if (mode !== 'paused') return; sheet.hidden = true; mode = 'play'; last = performance.now(); }

  function finish() {
    mode = 'over'; lookEnd(); hint.hidden = true;
    // 싸움이 끝나면 단추와 막대를 치워 싸움터가 무대가 되게 한다
    screen.classList.add('over'); overFrom = view.cam();
    const won = b.over === 'win';
    // 싸움이 끝나면 음악을 줄인다. 이긴 가락과 진 소리가 또렷하게 들린다
    sound.music(null);
    sound.play(won ? 'win' : 'lose');
    let gain = 0, first = false;
    if (won) { first = !save.wins[stage.id]; gain = bonesFor(stage, b.lost, b.woken, first, got); save.wins[stage.id] = true; save.kept[stage.id] = Math.max(got, keepBones(stage, b.lost, b.woken)); save.bones += gain; store(); }
    timers.push(window.setTimeout(() => (won ? showWin(gain, first) : showLose()), 2000));
  }

  /** @param {number} gain @param {boolean} first */
  function showWin(gain, first) {
    const list = el('ul', 'gains');
    /** @param {string} text @param {number} n */
    const row = (text, n) => { const li = put(el('li'), words('span', '', text)); if (n > 0) { const bones = el('span', 'bones'); for (let i = 0; i < n; i++) bones.append(thumb('bone.it', 0, 34)); li.append(bones); } list.append(li); };
    const base = first ? stage.bones.win : 1, extra = gain - base;
    row(first ? `굴을 무너뜨리고 [뼈 ${base}개를] 찾았어요.` : '또 이겨서 [뼈 1개를] 찾았어요.', base);
    if (extra > 0) row(b.lost === 0 ? `알을 하나도 빼앗기지 않아서 [뼈 ${extra}개를] 더 찾았어요.` : `알을 ${b.lost}개 빼앗겼지만 [${b.woken}개를 깨워서] [뼈 ${extra}개를] 더 찾았어요.`, extra);
    else if (hope.length && !keepBones(stage, b.lost, b.woken)) row(`깨운 알(${b.woken}개)보다 [빼앗긴 알(${b.lost}개)이] 많아서 [더 찾은 뼈는] 없어요.`, 0);
    // 못 받은 뼈가 남았으면, 다시 싸워서 마저 받을 수 있다고 알린다
    const again = extra < hope.length ? words('p', 'note', '이 굴에서 다시 이길 때 [알을 더 잘 지키면] [못 찾은 뼈를] 마저 찾을 수 있어요.') : null;
    if (first) {
      if (stage.gift) row(`${owner}가 숨겨 둔 [${BREEDS[stage.gift].name}의 알을] 되찾았어요. [닭장에서 깨울 수 있답니다.]`, 0);
    }
    sound.play('bone');
    showSheet(owner + ' 굴이 와르르 무너졌어요!', [list, again, index === STAGES.length - 1 && first ? words('p', 'note', '족제비네 집까지 무너뜨렸어요! [첫 층은 여기까지랍니다.] 더 깊은 층은 [아직 만드는 중이에요.]') : null],
      [button('primary', '닭장에서 뼈 쓰기', () => leave('shop')), button('ghost', '지도로 돌아가기', () => leave('map'))], 'glad');
  }

  function showLose() {
    const rich = save.bones >= 3;
    const tip = rich ? `뼈가 ${save.bones}개 남아 있어요. [닭장에서 닭을 키우고] 다시 오면 [한결 수월하답니다.]`
      : b.dug < 45 ? '지렁이 밭에 서 있던 시간이 짧았어요. 모이가 모자라면 [닭을 보낼 수 없답니다.]'
      : stage.eggs && b.woken < 3 ? '쓰러진 닭의 알을 거의 깨우지 못했어요. [알 가까이에서 울면] 꼬리를 단 닭이 깨어난답니다.'
        : '천적들이 더 셌어요. 이긴 판을 다시 이기면 뼈를 하나씩 더 찾을 수 있고, 그 뼈로 [닭을 더 키울 수 있답니다.]';
    const acts = [button('primary', '다시 싸우기', () => leave('again'))];
    if (rich) acts.push(button('ghost gold', '닭장에서 뼈 쓰기', () => leave('shop')));
    acts.push(button('ghost', '지도로 돌아가기', () => leave('map')));
    // 클래스 이름을 lost 로 주면 위쪽 막대의 '빼앗긴 알' 쪽지(.lost)의 자리 규칙이 걸려 화면이 깨진다
    showSheet('저런, 닭장이 무너졌어요', [words('p', 'note', tip)], acts, 'sad');
  }

  // 싸움의 곡은 판의 이름이 뜰 때 처음부터 나온다
  sound.music('battle');
  raf = requestAnimationFrame(tick);
  return { close };
}
