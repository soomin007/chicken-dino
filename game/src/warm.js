// @ts-check
// 앞으로 쓰일 그림을 조용히 미리 받아 둔다. 메인 화면과 처음 이야기와 지도를 보는 동안에 받아서,
// 가게의 그림이나 다음 굴의 배경, 싸움에 나올 닭이 그때 가서 늦게 뜨지 않게 한다 [사용자 2027-01-01].
import { everyFile, filesFor, prefetch, UI_BATTLE, UI_MAP } from './assets.js';
import { STAGES, BREED_ORDER, foesOf, modsOf } from './sim/data.js';
import { roosterMask, battleLooks } from './looks.js';
import { save } from './save.js';

/**
 * 이 굴의 싸움에 나올 그림을 가장 먼저 받는다. 줄 서 있는 효과음과 배경음악보다도 앞선다.
 * @param {import('./sim/data.js').Stage} stage @param {string[]} [before] 이보다도 먼저 받을 그림 파일
 */
export function warmStage(stage, before = []) {
  prefetch([...new Set([...before, ...filesFor(battleLooks(stage, save.owned), [stage.scene]), ...UI_BATTLE])], true);
}
/** 하던 사람이 메인 화면을 보는 동안, 마당에 나와 있는 닭들과 다음에 싸울 굴의 그림을 받는다 */
export function warmNext() {
  const { breeds, form } = modsOf(save.owned), next = STAGES.find((s) => !save.wins[s.id]) ?? STAGES[STAGES.length - 1];
  if (next) warmStage(next, [...filesFor(breeds.map((breed) => `${breed}.${form[breed]}.idle`)), ...UI_MAP]);
}

/**
 * 곧 쓰일 것부터 받는다. 지금 모습의 수탉, 굴마다의 배경과 천적, 닭들, 그리고 나머지 차례다.
 * 수탉의 모습은 열여섯 가지인데 업그레이드를 하나 살 때마다 하나씩만 바뀐다. 그래서 지금 모습과 하나 더 사면 되는 모습까지만 받고,
 * 사고 나서 다시 부르면 그다음 모습들을 받는다. 다 받으면 받을 것의 3분의 1쯤인 수탉 그림을 쓰기도 전에 받게 되기 때문이다.
 * 이미 받았거나 받고 있는 그림은 다시 받지 않으므로 여러 번 불러도 된다.
 */
export function warm() {
  const mask = roosterMask(save.owned);
  const near = [0, 1, 2, 4, 8].filter((bit) => !(mask & bit)).map((bit) => `rooster.${mask | bit}.`);
  const roosters = new Set(filesFor(['rooster.'])), keep = new Set(filesFor(near));
  const first = [
    ...filesFor([`rooster.${mask}.`]),
    ...UI_MAP,
    ...UI_BATTLE,
    ...STAGES.flatMap((stage) => filesFor(foesOf(stage).map((foe) => (foe === 'snake' ? 'snake.' : `${foe}.0.`)), [stage.scene])),
    ...filesFor(BREED_ORDER.map((breed) => `${breed}.`)),
    ...keep,
  ];
  prefetch([...new Set([...first, ...everyFile()])].filter((f) => !roosters.has(f) || keep.has(f)));
}
