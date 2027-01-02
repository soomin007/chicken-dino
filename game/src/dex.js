// @ts-check
// 도감. 닭과 천적의 힘과 하는 일을 찾아본다. 메인 화면과 싸우다 멈춘 화면에서 같은 창을 연다 [사용자 2027-01-02].
// 아직 되찾지 못한 닭과 만나지 못한 천적은 그림자로 두고, 어디에서 만나는지만 알려 준다.
// 숫자는 따로 적지 않고 싸움이 쓰는 표(sim/data.js)에서 읽는다.
import { el, button, put, words, icon } from './dom.js';
import { BREEDS, BREED_ORDER, FOES, HEN, SNAKE, BOSS, STAGES, foesOf, modsOf } from './sim/data.js';
import { badge } from './assets.js';
import { save } from './save.js';
import * as sound from './sound.js';

/**
 * @typedef {import('./sim/data.js').Breed} Breed
 * @typedef {import('./sim/data.js').FoeKind} FoeKind
 */
const FOE_ORDER = /** @type {FoeKind[]} */ (Object.keys(FOES));

/** 하는 일과 다루는 방법. [대괄호]로 싼 묶음은 줄이 바뀔 때 끊기지 않는다 @type {Record<Breed|FoeKind, string>} */
const ABOUT = {
  chick: '값이 싸고 [금방 또 보낼 수 있어요.] 여럿이 나가서 [앞을 막아 준답니다.] [부리가 약해서] [가죽이 두꺼운 천적에게는] [잘 듣지 않아요.]',
  fighter: '발로 뻥 차서 천적을 [뒤로 날려 보내요.] [차인 천적은] [굴리던 알도 놓친답니다.] [무거운 천적은] [조금만 밀려나요.]',
  hen: `싸우지 않고 [뒤에 서서 알을 낳아요.] [수탉이 알 가까이에서] 울면 [병아리가 깨어난답니다.] [알은 한 번에] [${HEN.most}개까지] 깔아 둘 수 있어요.`,
  giant: '느릿느릿 걷지만 맞아도 [밀려나지 않아요.] 구렁이도 큰 닭은 [감지 못하고,] 여우에게 물려도 [거뜬히 버틴답니다.]',
  polish: '깃털이 눈을 가려서 잘 놀라요. 맞거나 [수탉이 곁에서 울면] [앞으로 냅다 내달려서] [지나가는 천적을] [모조리 들이받는답니다.]',
  weasel: '약하지만 빠르고 [여럿이 몰려와요.] [떨어진 알을] 굴려서 [제 굴로 가져간답니다.] [굴에 들어가기 전에] [쓰러뜨리거나] [알 가까이에서 우세요.]',
  badger: `가죽이 두꺼워서 [맞을 때마다 ${FOES.badger.hide}만큼] 덜 아파해요. 알은 건드리지 않지만 [지렁이 밭을 파먹는답니다.] [발차기가 센 싸움닭을] 보내세요.`,
  snake: `닭을 [칭칭 감아 조른답니다.] 알을 [${SNAKE.belly}개 삼키면] [제 굴로 돌아가요.] [그 전에 쓰러뜨리면] [도로 뱉는답니다.] [값싼 병아리를] [먼저 내주세요.]`,
  fox: '날쌔고, 큰 닭이 아니면 [한 입에 쓰러뜨려요.] [알을 보면] 멈춰 서서 [먹어 버린답니다.] [병아리를 미끼로 앞세우고,] 알을 먹는 [동안 얼른 때리세요.]',
  boss: `훔친 알 자루를 지고 [굴 앞을 지켜요.] [체력이 ${BOSS.sack} 닳을 때마다] 자루에서 [알이 떨어진답니다.] 떨어진 알을 깨워서 [함께 싸우세요.]`,
};

/** 걸음을 말로 옮긴다. 거리의 단위는 게임 속에서만 쓰는 것이라 숫자로는 알 수 없다 @param {number} v */
const pace = (v) => (v < 2.3 ? '느림' : v < 2.9 ? '보통' : v < 4 ? '빠름' : '아주 빠름');
/** @param {number} v */
const secs = (v) => `${Number(v.toFixed(2))}초`;

/** @param {Breed|FoeKind} kind @returns {kind is Breed} */
const isBreed = (kind) => kind in BREEDS;
/** 그림자가 걷혔는가. 닭은 알을 되찾으면, 천적은 싸움터에서 만나면 걷힌다 @param {Breed|FoeKind} kind */
function known(kind) {
  if (isBreed(kind)) { const from = STAGES.find((s) => s.gift === kind); return !from || !!save.owned[/** @type {import('./sim/data.js').UpgradeId} */ (kind)] || !!save.wins[from.id]; }
  // 만난 천적을 적어 두기 전에 이긴 판도 친다. 족제비는 처음 이야기에서 벌써 봤다
  return !!save.met[kind] || (kind === 'weasel' && !!save.seen.intro) || STAGES.some((s) => save.wins[s.id] && foesOf(s).includes(kind));
}
/** 어디에서 만나는지 @param {Breed|FoeKind} kind */
function where(kind) {
  const stage = isBreed(kind) ? STAGES.find((s) => s.gift === kind) : STAGES.find((s) => foesOf(s).includes(kind));
  return isBreed(kind) ? `[${stage?.name}에서 이기면] [알을 되찾을 수 있어요]` : `[${stage?.name}에서] 만날 수 있어요`;
}
/** 이름 아래에 늘어놓는 숫자들 @param {Breed|FoeKind} kind @returns {[string, string][]} */
function stats(kind) {
  if (isBreed(kind)) {
    const b = BREEDS[kind];
    return [['체력', String(b.hp)], ['공격력', b.dmg ? String(b.dmg) : '없음'], kind === 'hen' ? ['알 낳기', secs(HEN.lay)] : ['공격 간격', secs(b.hit)],
      ['걸음', pace(b.speed)], ['모이 값', String(b.cost)], ['다시 보내기', secs(b.wait * modsOf(save.owned).wait)]];
  }
  const f = FOES[kind];
  return [['체력', String(f.hp)], ['공격력', String(f.dmg)], kind === 'snake' ? ['조르는 간격', secs(SNAKE.squeeze)] : ['공격 간격', secs(f.hit)],
    ['걸음', pace(f.speed)], ['가죽', f.hide ? String(f.hide) : '없음'], ['잡으면 모이', String(f.feed)]];
}

/** 마지막으로 본 것. 다시 열면 여기에서 이어 본다 @type {Breed|FoeKind} */
let last = 'chick';

/**
 * 도감을 지금 화면 위에 연다.
 * @param {HTMLElement} root @param {{ pick?: Breed|FoeKind|null, onClose?: () => void }} [o] pick 은 처음에 펼쳐 둘 것
 */
export function openDex(root, o = {}) {
  const sheet = el('div', 'sheet'), before = document.activeElement;
  const behind = [...root.children].filter((k) => !k.hasAttribute('inert'));
  for (const k of behind) k.setAttribute('inert', '');
  let open = true;
  function close() {
    if (!open) return; open = false;
    window.removeEventListener('keydown', onKey, true); sheet.remove();
    for (const k of behind) k.removeAttribute('inert');
    if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    o.onClose?.();
  }
  /** 창이 떠 있는 동안에는 뒤의 화면이 글쇠를 받지 않는다 @param {KeyboardEvent} e */
  const onKey = (e) => { e.stopPropagation(); if (e.code === 'Escape' && !e.repeat) { e.preventDefault(); close(); } };

  const form = modsOf(save.owned).form;
  /** 닭은 지금까지 키운 모습으로 보인다 @param {Breed|FoeKind} kind @param {number} w @param {number} h */
  const art = (kind, w, h) => badge(`${kind}.${isBreed(kind) ? form[kind] : 0}.idle`, 0, w, h);

  const board = el('div', 'dex-board'), detail = el('div', 'shop-detail dex-detail');
  /** @type {{ kind: Breed|FoeKind, tile: HTMLButtonElement }[]} */ const tiles = [];
  for (const [title, kinds] of /** @type {[string, (Breed|FoeKind)[]][]} */ ([['닭', BREED_ORDER], ['천적', FOE_ORDER]])) {
    const row = el('div', 'tiles');
    for (const kind of kinds) {
      const tile = button('tile' + (known(kind) ? '' : ' unmet'), '', () => { sound.play('tap'); show(kind); });
      tile.append(art(kind, 50, 52)); tile.setAttribute('aria-label', known(kind) ? nameOf(kind) : isBreed(kind) ? '아직 되찾지 못한 닭' : '아직 만나지 못한 천적');
      tiles.push({ kind, tile }); row.append(tile);
    }
    put(board, put(el('div', 'dex-shelf'), el('h3', '', title), row));
  }
  /** 하나를 집어 자세히 보인다 @param {Breed|FoeKind} kind */
  function show(kind) {
    last = kind;
    for (const t of tiles) { t.tile.classList.toggle('picked', t.kind === kind); t.tile.setAttribute('aria-pressed', String(t.kind === kind)); }
    const met = known(kind), pic = put(el('div', 'dex-pic' + (met ? '' : ' unmet')), art(kind, met ? 104 : 140, met ? 60 : 90));
    detail.classList.toggle('unmet-page', !met);
    if (!met) { detail.replaceChildren(pic, el('h3', '', isBreed(kind) ? '아직 되찾지 못했어요' : '아직 만나지 못했어요'), words('p', 'up-state', where(kind))); return; }
    const list = el('dl', 'dex-stats');
    for (const [what, v] of stats(kind)) put(list, put(el('div'), el('dt', '', what), el('dd', '', v)));
    detail.replaceChildren(put(el('div', 'detail-top'), pic, el('h3', '', nameOf(kind))), list, words('p', 'detail-text', ABOUT[kind]));
  }

  const closeBtn = button('icon-btn', '', () => { sound.play('tap'); close(); }); closeBtn.append(icon('close')); closeBtn.setAttribute('aria-label', '도감 닫기');
  show(o.pick ?? last);
  put(sheet, put(el('div', 'panel shop dex'), put(el('div', 'set-head'), el('h2', '', '도감'), closeBtn), put(el('div', 'dex-main'), board, detail)));
  root.append(sheet); window.addEventListener('keydown', onKey, true);
  closeBtn.focus({ preventScroll: true });
  return { close };
}

/** @param {Breed|FoeKind} kind */
function nameOf(kind) { return isBreed(kind) ? BREEDS[kind].name : FOES[kind].name; }
