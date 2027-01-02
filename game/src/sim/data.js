// @ts-check
// 싸움에 쓰는 숫자는 모두 여기에만 적는다. 화면, 가게, 대신 싸워 보는 프로그램이 같은 표를 읽는다.
// 거리의 단위는 점토 인형을 빚을 때 쓰는 단위와 같다. 병아리 몸길이가 1쯤이다.

/** 규칙이 한 번 도는 시간(초) */
export const TICK = 1 / 30;

/**
 * @typedef {'chick'|'fighter'|'hen'|'giant'|'polish'} Breed
 * @typedef {'weasel'|'badger'|'snake'|'fox'|'boss'} FoeKind
 * @typedef {{ name: string, cost: number, wait: number, hp: number, dmg: number, hit: number, reach: number, speed: number, push: number }} BreedStat
 */

/**
 * 닭. cost 모이 값, wait 다시 보낼 때까지, hp 체력, dmg 한 번 때리는 힘, hit 한 번 때리는 데 걸리는 시간,
 * reach 닿는 거리, speed 걸음, push 맞았을 때 밀려나는 거리
 * @type {Record<Breed, BreedStat>}
 */
export const BREEDS = {
  // 병아리는 싸게 여럿이 나가 앞을 막는다. 부리는 약하다
  chick: { name: '병아리', cost: 10, wait: 1.0, hp: 34, dmg: 3, hit: 0.75, reach: 1.0, speed: 3.0, push: 1.0 },
  // 싸움닭은 발로 차서 천적을 뒤로 날려 보낸다(PARTS.kick)
  fighter: { name: '싸움닭', cost: 25, wait: 2.5, hp: 60, dmg: 11, hit: 1.05, reach: 1.3, speed: 2.5, push: 0.3 },
  hen: { name: '암탉', cost: 30, wait: 6.0, hp: 56, dmg: 0, hit: 1, reach: 0, speed: 2.0, push: 0.3 },
  // 큰 닭은 느리고 비싸지만 맞아도 꿈쩍하지 않고, 구렁이도 감지 못한다
  giant: { name: '큰 닭', cost: 45, wait: 8.0, hp: 230, dmg: 8, hit: 1.3, reach: 1.4, speed: 2.2, push: 0 },
  // 폴리시는 맞거나 수탉이 곁에서 울면 놀라서 내달려, 지나가는 천적을 모두 들이받는다
  polish: { name: '폴리시', cost: 20, wait: 4.0, hp: 44, dmg: 5, hit: 0.8, reach: 1.0, speed: 2.7, push: 0.3 },
};

/** 닭 딱지가 놓이는 차례. 화면의 자리는 가진 닭이 늘어도 바뀌지 않는다 @type {Breed[]} */
export const BREED_ORDER = ['chick', 'fighter', 'hen', 'giant', 'polish'];

/** 암탉: lay 알 하나를 낳는 데 걸리는 시간, keep 앞줄에서 떨어져 서는 거리, most 한 마리가 깔아 둘 수 있는 알 */
export const HEN = { lay: 8, keep: 5, most: 3 };

/** 꼬리와 다리가 하는 일 */
export const PARTS = {
  spinReach: 1.9, spinDmg: 4, spinPush: 0.6,      // 싸움닭의 꼬리: 찬 뒤에 돌면서 곁의 적까지 친다
  stompReach: 2.1, stompDmg: 10, stompPush: 1.3,   // 다리: 알에서 뛰어올랐다 떨어지며 주변을 밟는다
  popReach: 1.5, popDmg: 4, popPush: 1.2,          // 알에서 튀어나올 때 곁의 적을 밀쳐 낸다
  legSpeed: 1.25,                                  // 다리: 걸음이 빨라진다
  rollSpeed: 2.6, rollStop: 1.4,                   // 암탉의 꼬리: 낳은 알을 수탉 곁으로 굴려 보낸다
  kick: 1.6, daze: 0.5,                            // 싸움닭의 발차기: 맞은 천적이 이만큼 날아가고(무거운 천적은 덜 날아간다), 멀리 날아간 천적은 이만큼 나가떨어져 있다
  whipReach: 2.4, whipDmg: 6, whipPush: 1.5,       // 큰 닭의 꼬리: 크게 휘둘러 앞의 천적을 한꺼번에 밀어낸다
  dashSpeed: 9, dashFar: 7, dashWide: 0.9, dashDmg: 8, dashPush: 1.2, dashDen: 12, dizzy: 1.4,   // 폴리시: 내달리는 걸음과 거리, 들이받는 폭과 힘, 굴을 들이받는 힘, 어지러운 시간
};

/**
 * 천적. raze 닭장을 한 번 칠 때 부수는 힘, hide 가죽(맞을 때마다 이만큼 덜 닳는다. 이보다 약한 부리는 아예 듣지 않는다), weight 밀려나는 정도(1이면 그대로, 0이면 꿈쩍도 않는다),
 * shove 휘둘러 치면 닿는 닭이 모두 맞고 이만큼 밀려난다(0이면 한 마리만 문다), feed 잡으면 들어오는 모이,
 * gap 한 마리가 나온 뒤 다음 천적이 나올 때까지(가장 짧을 때와 더 벌어지는 폭)
 * @typedef {{ name: string, hp: number, dmg: number, raze: number, hit: number, reach: number, speed: number, hide: number, weight: number, shove: number, feed: number, gap: [number, number] }} FoeStat
 * @type {Record<FoeKind, FoeStat>}
 */
export const FOES = {
  // 족제비: 약하지만 빠르고 여럿이 몰려온다. 알을 굴려 제 굴로 가져간다
  weasel: { name: '족제비', hp: 30, dmg: 5, raze: 5, hit: 0.7, reach: 1.0, speed: 3.6, hide: 0, weight: 1, shove: 0, feed: 2, gap: [0.2, 0.25] },
  // 오소리: 가죽이 두꺼워 부리는 거의 듣지 않는다. 지렁이 밭을 만나면 다 파먹을 때까지 비키지 않는다
  badger: { name: '오소리', hp: 130, dmg: 9, raze: 12, hit: 1.25, reach: 1.4, speed: 1.6, hide: 3, weight: 0.3, shove: 1.4, feed: 8, gap: [1.2, 0.6] },
  // 구렁이: 맨 앞의 닭 하나를 감아 꼼짝 못 하게 한다. 알은 삼켰다가 쓰러지면 도로 뱉는다
  snake: { name: '구렁이', hp: 120, dmg: 6, raze: 5, hit: 0.9, reach: 1.4, speed: 1.4, hide: 0, weight: 0.6, shove: 0, feed: 6, gap: [1.0, 0.6] },
  // 여우: 빠르고, 한 번 물면 큰 닭이 아니고는 누구든 쓰러진다. 알을 보면 싸움을 멈추고 먹는다
  fox: { name: '여우', hp: 70, dmg: 60, raze: 8, hit: 1.3, reach: 1.2, speed: 4.4, hide: 0, weight: 0.6, shove: 0, feed: 5, gap: [0.8, 0.5] },
  // 우두머리 족제비: 훔친 알 자루를 지고 굴 앞을 지킨다. 맞을 때마다 자루에서 알이 떨어진다
  boss: { name: '우두머리 족제비', hp: 800, dmg: 14, raze: 18, hit: 1.2, reach: 1.9, speed: 1.2, hide: 2, weight: 0, shove: 1.8, feed: 40, gap: [0.5, 0] },
};
/** 족제비: carry 알을 굴려 갈 때의 걸음, grab 알을 물어 굴리기 시작할 때까지 */
export const WEASEL = { carry: 1.6, grab: 0.9 };
/** 오소리: bite 지렁이 한 마리를 파먹는 시간 */
export const BADGER = { bite: 0.45 };
/** 구렁이: squeeze 한 번 조이는 사이, belly 삼킬 수 있는 알, gulp 알 하나를 삼키는 시간, home 배가 불러 돌아갈 때 걸음이 느려지는 정도 */
export const SNAKE = { squeeze: 0.6, belly: 2, gulp: 0.7, home: 0.8 };
/** 여우: eat 알 하나를 먹는 시간 */
export const FOX = { eat: 2.5 };
/** 우두머리 족제비: sack 이만큼 맞을 때마다 자루에서 알이 하나 떨어진다, guard 굴에서 이만큼 떨어진 곳까지만 나온다 */
export const BOSS = { sack: 80, guard: 8 };

/** 싸우는 중에 모이를 들여 모이통을 키운다. 어느 판에서나 할 수 있다 [사용자 2027-01-01]. cost 단계마다 드는 모이, cap 늘어나는 모이통, trickle 늘어나는 저절로 차는 모이(초당) */
export const BIN = { cost: [40, 80], cap: 50, trickle: 1.5 };

/**
 * 수탉. mend 쉬면 차오르는 체력(초당), calm 맞지 않고 지나야 차오르기 시작하는 시간,
 * crowWind 숨을 들이쉬는 시간, crowTime 우는 동안 서 있는 시간, down 쓰러진 뒤 돌아오기까지
 */
export const ROOSTER = { hp: 40, mend: 4, calm: 3, crowWind: 0.45, crowTime: 0.95, down: 5 };

/** 지렁이 밭. cap 지렁이 수, worth 한 마리의 모이, time 한 마리 캐는 시간, regrow 한 마리 다시 차는 시간 */
export const PATCH = {
  thin: { cap: 10, worth: 3, time: 0.6, regrow: 4 },
  mid: { cap: 16, worth: 4, time: 0.55, regrow: 3 },
  fat: { cap: 26, worth: 7, time: 0.55, regrow: 2.2 },
};
/** 밭 한가운데에서 이만큼 안에 서 있으면 헤집는다 */
export const PATCH_R = 1.5;

/** 닭장과 굴에 닿은 것으로 치는 거리, 맞고 밀려나는 시간 */
export const COOP_R = 2.4;
export const DEN_R = 1.6;
export const REEL = 0.25;
/**
 * 닭장이 절반 넘게 부서지면 자고 있던 병아리들이 놀라 우르르 쏟아져 나오며 곁의 천적을 밀어낸다. 싸움마다 한 번뿐이다 [사용자 2027-01-01: 넣기로 함].
 * at 닭장의 체력이 이 비율 아래로 처음 떨어질 때, reach 닭장에서 이만큼 안에 있는 천적이 맞고 밀려난다, dmg 맞는 힘,
 * push 밀려나는 거리(무거운 천적도 똑같이 밀려난다), daze 밀려난 천적이 나가떨어져 있는 시간, chicks 쏟아져 나오는 병아리의 수, gap 한 마리씩 나오는 사이(초).
 * 병아리 다섯 마리에 모이 30을 얹어 주는 것과 병아리 일곱 마리만 나오는 것이 씨앗 64개에서 같은 성적이어서, 눈에 다 보이는 쪽(일곱 마리)으로 정했다.
 */
export const RUSH = { at: 0.5, reach: 10, dmg: 30, push: 6, daze: 0.9, chicks: 7, gap: 0.14 };
/** 한 번에 싸움터에 나가 있을 수 있는 닭의 수. 닭장 가게에서 긴 횃대를 고르면 more 만큼 늘어난다 [사용자 2027-01-01: 닭 수는 판 중간이 아니라 닭장에서 뼈로 늘린다] */
export const FLOCK = { base: 14, more: 4 };

/**
 * @typedef {{ x: number, kind: keyof typeof PATCH }} PatchSpot
 * @typedef {Object} Stage
 * @property {string} id
 * @property {string} name
 * @property {string} scene      배경 그림
 * @property {number} length      판의 길이
 * @property {boolean} eggs       쓰러진 닭이 알로 남는가. 마당에서는 닭장으로 달아난다
 * @property {number} den         굴의 튼튼함
 * @property {number} tough       이 판의 천적이 얼마나 센가. 체력과 힘에 곱한다
 * @property {number} coop        닭장의 튼튼함
 * @property {number} feed        들고 시작하는 모이
 * @property {PatchSpot[]} patches
 * @property {([number, number]|[number, number, FoeKind])[]} waves   [나오는 때(초), 마릿수, 천적]. 천적을 적지 않으면 족제비다
 * @property {{ from: number, every: number, n: number, grow: number, max: number, extra?: [FoeKind, number][] }} loop  정해 둔 무리가 끝난 뒤 되풀이해 나오는 족제비 무리. extra 는 [천적, 몇 번째 무리마다 한 마리씩 끼는가]
 * @property {{ step: number, n: number }} rally  굴이 step(0에서 1)만큼 부서질 때마다 족제비 n마리가 지키러 나온다
 * @property {{ win: number, keep: number }} bones  이기면 받는 뼈와 알을 지켰을 때 더 받는 뼈
 * @property {Breed|null} gift    처음 이겼을 때 되찾는 알
 */

/** @type {Stage[]} */
export const STAGES = [
  {
    id: 'yard', name: '농장 마당', scene: 'yard', length: 44, eggs: false, den: 400, tough: 0.75, coop: 240, feed: 20,
    patches: [{ x: 9, kind: 'thin' }, { x: 22, kind: 'mid' }],
    waves: [[5, 1], [14, 1], [23, 2], [33, 3]],
    loop: { from: 44, every: 14, n: 4, grow: 0.5, max: 7 },
    rally: { step: 0.2, n: 3 },
    bones: { win: 3, keep: 0 }, gift: null,
  },
  {
    id: 'mouth', name: '굴 입구', scene: 'mouth', length: 54, eggs: true, den: 800, tough: 1, coop: 260, feed: 30,
    patches: [{ x: 9, kind: 'thin' }, { x: 27, kind: 'mid' }],
    waves: [[4, 2], [12, 3], [21, 6], [33, 7]],
    loop: { from: 46, every: 16, n: 8, grow: 1, max: 14 },
    rally: { step: 0.1, n: 4 },
    bones: { win: 3, keep: 2 }, gift: 'hen',
  },
  {
    id: 'worms', name: '지렁이 굴', scene: 'burrow', length: 62, eggs: true, den: 1050, tough: 0.97, coop: 260, feed: 30,
    patches: [{ x: 9, kind: 'thin' }, { x: 24, kind: 'mid' }, { x: 45, kind: 'fat' }],
    waves: [[5, 3], [13, 4], [17, 1, 'badger'], [27, 5], [38, 6], [44, 1, 'badger']],
    loop: { from: 53, every: 15, n: 7, grow: 1, max: 12, extra: [['badger', 2]] },
    rally: { step: 0.1, n: 4 },
    bones: { win: 3, keep: 2 }, gift: null,
  },
  {
    id: 'snake', name: '구렁이 굴', scene: 'snake', length: 62, eggs: true, den: 900, tough: 1, coop: 280, feed: 40,
    patches: [{ x: 9, kind: 'thin' }, { x: 24, kind: 'mid' }, { x: 41, kind: 'mid' }],
    waves: [[5, 3], [11, 1, 'snake'], [19, 4], [25, 2, 'snake'], [33, 5], [39, 2, 'snake'], [46, 2, 'snake']],
    loop: { from: 54, every: 16, n: 7, grow: 0.75, max: 12, extra: [['snake', 1]] },
    rally: { step: 0.1, n: 3 },
    bones: { win: 3, keep: 2 }, gift: 'giant',
  },
  {
    id: 'long', name: '긴 굴', scene: 'long', length: 84, eggs: true, den: 1000, tough: 1, coop: 320, feed: 40,
    patches: [{ x: 9, kind: 'thin' }, { x: 24, kind: 'mid' }, { x: 44, kind: 'mid' }, { x: 64, kind: 'fat' }],
    waves: [[5, 3], [14, 4], [21, 1, 'badger'], [29, 5], [36, 1, 'snake'], [44, 6], [50, 1, 'badger']],
    loop: { from: 60, every: 16, n: 6, grow: 0.75, max: 12, extra: [['badger', 2], ['snake', 3]] },
    rally: { step: 0.1, n: 3 },
    bones: { win: 3, keep: 2 }, gift: null,
  },
  {
    id: 'fox', name: '여우 굴', scene: 'fox', length: 66, eggs: true, den: 900, tough: 1, coop: 320, feed: 40,
    patches: [{ x: 9, kind: 'thin' }, { x: 25, kind: 'mid' }, { x: 44, kind: 'fat' }],
    waves: [[5, 3], [11, 1, 'fox'], [19, 4], [25, 1, 'fox'], [32, 5], [37, 2, 'fox'], [44, 2, 'fox'], [50, 1, 'badger']],
    loop: { from: 57, every: 16, n: 6, grow: 0.75, max: 11, extra: [['fox', 1]] },
    rally: { step: 0.1, n: 3 },
    bones: { win: 3, keep: 2 }, gift: 'polish',
  },
  {
    id: 'badger', name: '오소리 굴', scene: 'badger', length: 70, eggs: true, den: 1100, tough: 1, coop: 320, feed: 40,
    patches: [{ x: 9, kind: 'thin' }, { x: 22, kind: 'mid' }, { x: 36, kind: 'fat' }, { x: 52, kind: 'fat' }],
    waves: [[5, 1, 'badger'], [10, 3], [18, 1, 'snake'], [25, 2, 'badger'], [31, 5], [37, 1, 'fox'], [45, 2, 'badger'], [51, 1, 'snake']],
    loop: { from: 62, every: 17, n: 7, grow: 0.75, max: 12, extra: [['badger', 1], ['fox', 2], ['snake', 3]] },
    rally: { step: 0.1, n: 4 },
    bones: { win: 3, keep: 2 }, gift: null,
  },
  {
    id: 'home', name: '족제비네 집', scene: 'home', length: 74, eggs: true, den: 1200, tough: 1, coop: 340, feed: 50,
    patches: [{ x: 9, kind: 'thin' }, { x: 23, kind: 'mid' }, { x: 38, kind: 'fat' }, { x: 53, kind: 'mid' }],
    waves: [[2, 1, 'boss'], [8, 3], [18, 4], [28, 5], [34, 1, 'fox'], [42, 6], [48, 1, 'badger']],
    loop: { from: 58, every: 16, n: 7, grow: 0.75, max: 13, extra: [['fox', 2], ['badger', 3]] },
    rally: { step: 0.1, n: 4 },
    bones: { win: 4, keep: 2 }, gift: null,
  },
];

/**
 * @typedef {'chickTail'|'run'|'fighterTail'|'hen'|'crowFar'|'henTail'|'dig'|'crowSoon'|'bin'|'trickle'|'sturdy'|'roost'|'giant'|'giantTail'|'gate'|'polish'|'polishTail'} UpgradeId
 * @typedef {Object} Upgrade
 * @property {UpgradeId} id
 * @property {'rooster'|'flock'|'coop'} group  수탉, 닭, 닭장 가운데 어디를 키우는가
 * @property {string} name
 * @property {string} text    고르면 달라지는 일. 가게에 그대로 보인다. [대괄호]로 싼 묶음은 줄이 바뀔 때 끊기지 않는다
 * @property {number} cost    뼈
 * @property {number} from    이긴 판이 이만큼 되어야 가게에 나온다
 * @property {UpgradeId} [needs]  먼저 사 두어야 하는 것
 */

/** @type {Upgrade[]} */
export const UPGRADES = [
  { id: 'chickTail', group: 'flock', name: '병아리의 꼬리', cost: 3, from: 1, text: '맞아도 [튕겨 나가지 않아요.] 꼬리로 꿋꿋이 버티고 서서 [천적을 막아 준답니다.] 오소리가 휘둘러도 [밀려나지 않아요.]' },
  { id: 'run', group: 'rooster', name: '수탉의 긴 다리', cost: 3, from: 1, text: '수탉이 훨씬 [빨리 달려요.] 알이 떨어진 곳까지 [금방 갈 수 있어요.]' },
  { id: 'fighterTail', group: 'flock', name: '싸움닭의 꼬리', cost: 4, from: 2, text: '발로 뻥 찬 다음 몸을 빙글 돌려 꼬리로 [한 번 더 쳐요.] 곁에 있는 천적도 [함께 맞는답니다.]' },
  { id: 'hen', group: 'flock', name: '암탉 깨우기', cost: 3, from: 2, text: '되찾은 알에서 [암탉이 깨어나요.] 암탉은 뒤에 서서 [알을 낳고,] 수탉이 울면 그 알이 [병아리로 깨어난답니다.]' },
  { id: 'henTail', group: 'flock', name: '암탉의 꼬리', cost: 4, from: 2, needs: 'hen', text: '낳은 알을 꼬리로 밀어서 수탉이 있는 곳까지 [데굴데굴 굴려 보내요.]' },
  { id: 'crowFar', group: 'rooster', name: '울음주머니', cost: 4, from: 2, text: '울음소리가 훨씬 [멀리 닿아요.] 뒤에서도 알을 [깨울 수 있어요.]' },
  { id: 'dig', group: 'rooster', name: '땅 파는 발톱', cost: 4, from: 3, text: '지렁이를 훨씬 [빨리 캐요.]' },
  { id: 'crowSoon', group: 'rooster', name: '긴 꽁지', cost: 4, from: 3, text: '한 번 울고 나서 숨을 고르는 [시간이 줄어들어요.]' },
  { id: 'roost', group: 'coop', name: '긴 횃대', cost: 4, from: 2, text: '횃대가 길어져서 닭이 [네 마리 더] 싸우러 나갈 수 있어요. [열여덟 마리까지] 나가 있을 수 있답니다.' },
  { id: 'bin', group: 'coop', name: '큰 모이통', cost: 3, from: 3, text: '모이를 더 많이 [담아 둘 수 있어요.]' },
  { id: 'trickle', group: 'coop', name: '모이 주는 통', cost: 4, from: 3, text: '캐지 않아도 저절로 차는 [모이가 늘어나요.]' },
  { id: 'sturdy', group: 'coop', name: '뼈로 덧댄 닭장', cost: 3, from: 3, text: '닭장이 [더 오래 버텨요.]' },
  { id: 'giant', group: 'flock', name: '큰 닭 깨우기', cost: 4, from: 4, text: '되찾은 알에서 [큰 닭이 깨어나요.] 느릿느릿 걷지만 맞아도 [꿈쩍하지 않고,] 구렁이도 큰 닭은 [감지 못한답니다.]' },
  { id: 'giantTail', group: 'flock', name: '큰 닭의 꼬리', cost: 5, from: 4, needs: 'giant', text: '굵은 꼬리를 크게 휘둘러서 앞에 있는 천적을 [한꺼번에 밀어내요.]' },
  { id: 'gate', group: 'coop', name: '넓은 닭장 문', cost: 4, from: 5, text: '닭들이 [더 빨리 나와요.] 다시 보낼 때까지 기다리는 [시간이 줄어든답니다.]' },
  { id: 'polish', group: 'flock', name: '폴리시 깨우기', cost: 4, from: 6, text: '되찾은 알에서 [폴리시가 깨어나요.] 깃털이 눈을 가려서 [잘 놀라는데,] 놀라면 앞뒤 없이 내달려 천적을 [들이받는답니다.] 수탉이 곁에서 울어도 [깜짝 놀라요.]' },
  { id: 'polishTail', group: 'flock', name: '폴리시의 꼬리', cost: 5, from: 6, needs: 'polish', text: '들이받고 나서 꼬리로 몸을 홱 틀어요. 돌아오는 길에 [한 번 더 들이받는답니다.]' },
];

/** @typedef {Partial<Record<UpgradeId, boolean>>} Owned */

/**
 * 산 것을 싸움에 쓰는 숫자로 바꾼다.
 * @param {Owned} owned
 */
export function modsOf(owned) {
  const breeds = BREED_ORDER.filter((b) => b === 'chick' || b === 'fighter' || owned[b]);
  return {
    speed: owned.run ? 9.2 : 6.4,           // 수탉의 걸음
    crowR: owned.crowFar ? 10.5 : 6.5,      // 울음이 닿는 거리
    crowRest: owned.crowSoon ? 4.5 : 7.5,   // 다시 울 때까지
    dig: owned.dig ? 1.7 : 1,               // 캐는 빠르기
    cap: owned.bin ? 150 : 100,             // 모이통
    trickle: owned.trickle ? 3.5 : 2,     // 저절로 차는 모이(초당)
    coop: owned.sturdy ? 1.6 : 1,           // 닭장의 튼튼함
    wait: owned.gate ? 0.7 : 1,             // 닭을 다시 보낼 때까지 기다리는 시간에 곱한다
    most: FLOCK.base + (owned.roost ? FLOCK.more : 0),   // 한 번에 나가 있을 수 있는 닭
    /** @type {Record<Breed, number>} 보낼 때의 모습. 0 닭, 1 꼬리 */
    form: { chick: owned.chickTail ? 1 : 0, fighter: owned.fighterTail ? 1 : 0, hen: owned.henTail ? 1 : 0, giant: owned.giantTail ? 1 : 0, polish: owned.polishTail ? 1 : 0 },
    breeds,
  };
}

/**
 * 알을 지켜서 더 받는 뼈를 정하는 기준. 깨운 알과 빼앗긴 알을 더한 것 가운데 빼앗긴 알이 all 이하이면 다 받고, some 이하이면 하나 덜 받는다.
 * 전에는 빼앗긴 알의 개수(0개, 2개 이하)로 정했다. 판마다 나오는 알이 일곱 개에서 아흔다섯 개까지 달라서, 뒤쪽 판에서는 아무도 받지 못했다 [사용자 2027-01-02: 비율로 바꾸기로 함]
 */
export const KEEP = { all: 0.2, some: 0.5 };
/** 알을 지켜서 더 받는 뼈 @param {Stage} stage @param {number} lost 천적에게 빼앗긴 알 @param {number} woken 수탉이 깨운 알 */
export function keepBones(stage, lost, woken) {
  const part = lost / Math.max(1, lost + woken);
  return part <= KEEP.all ? stage.bones.keep : part <= KEEP.some ? Math.max(0, stage.bones.keep - 1) : 0;
}
/**
 * 이겼을 때 받는 뼈. 다시 이긴 판은 하나만 받는데, 전보다 알을 잘 지켰으면 전에 못 받은 만큼을 마저 받는다.
 * @param {Stage} stage @param {number} lost @param {number} woken @param {boolean} first 처음 이겼는가 @param {number} [got] 이 판에서 알을 지켜서 이미 받은 뼈
 */
export function bonesFor(stage, lost, woken, first, got = 0) {
  return (first ? stage.bones.win : 1) + Math.max(0, keepBones(stage, lost, woken) - got);
}

/** 이 판에 나오는 천적들. 굴을 고를 때 얼굴을 보여 주고, 싸움에 쓸 그림을 받는 데 쓴다 @param {Stage} stage @returns {FoeKind[]} */
export function foesOf(stage) {
  /** @type {Set<FoeKind>} */
  const seen = new Set(['weasel']);
  for (const w of stage.waves) seen.add(w[2] ?? 'weasel');
  for (const e of stage.loop.extra ?? []) seen.add(e[0]);
  return /** @type {FoeKind[]} */ (Object.keys(FOES)).filter((k) => seen.has(k));
}
