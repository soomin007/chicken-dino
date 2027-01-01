// 밀리기 시작한 뒤에 잘하면 뒤집히는가. 서투른 프로그램으로 싸우다가 어느 때부터 다 할 줄 아는 프로그램으로 바꿔 본다.
//   node scripts/turn.mjs [판 번호(0부터), 쉼표로 여럿]
// 서투른 프로그램이 끝까지 하면 지는 싸움 가운데, 그때부터 잘해서 이긴 싸움이 몇인지를 적는다.
// 한 가지 프로그램의 성적만 보면 "이 장치는 이 판에서 듣지 않는다"처럼 틀린 말을 하게 된다(known-issues.md).
//   RUSH='{"at":-1}' 로 병아리들이 쏟아져 나오는 장치를 끄고 비교한다. ONLY='닭장이 맞기 시작,닭장 절반' 으로 볼 때만 고른다. SEEDS 로 씨앗 수를 바꾼다.
import * as data from '../game/src/sim/data.js';
import { createBattle, step } from '../game/src/sim/battle.js';
import { makeBot, POLICIES } from '../game/src/sim/bot.js';
const SEEDS = Number(process.env.SEEDS ?? 64), LIMIT = 480;
Object.assign(data.RUSH, JSON.parse(process.env.RUSH ?? '{}'));
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const T2 = { chickTail: true, fighterTail: true }, G = { ...T2, giant: true };
const SETUPS = [
  [1, '없음', {}], [2, '병아리 꼬리', { chickTail: true }], [3, '병아리 꼬리', { chickTail: true }], [4, '꼬리 둘', T2], [5, '꼬리 둘, 큰 닭', G],
  [6, '꼬리 둘, 큰 닭', G], [6, '큰 닭, 폴리시', { ...G, polish: true }], [7, '꼬리 둘, 큰 닭', G], [7, '큰 닭, 폴리시', { ...G, polish: true }],
];
// 언제 바꾸는가. 참을 내주면 그때부터 잘하는 프로그램이 맡는다
const WHEN = {
  '30초': (s) => s.t >= 30, '60초': (s) => s.t >= 60, '90초': (s) => s.t >= 90, '120초': (s) => s.t >= 120,
  '닭장이 맞기 시작': (s) => s.coop.hp / s.coop.max < 0.95, '닭장 3/4': (s) => s.coop.hp / s.coop.max < 0.75, '닭장 절반': (s) => s.coop.hp / s.coop.max < 0.5,
};
const only = process.argv[2] ? process.argv[2].split(',').map(Number) : null;
const med = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : NaN);
function fight(stage, owned, seed, when) {
  const slow = makeBot(POLICIES.casual), good = makeBot(POLICIES.full), s = createBattle(stage, owned, seed);
  let swapped = when === 'full' ? 0 : -1, hitAt = -1, halfAt = -1;
  while (!s.over && s.t < LIMIT) {
    if (swapped < 0 && when && when(s)) swapped = s.t;
    step(s, (swapped >= 0 ? good : slow)(s)); s.events.length = 0;
    if (hitAt < 0 && s.coop.hp / s.coop.max < 0.95) hitAt = s.t;
    if (halfAt < 0 && s.coop.hp / s.coop.max < 0.5) halfAt = s.t;
  }
  return { win: s.over === 'win', t: s.t, swapped, hitAt, halfAt };
}
for (const [si, label, owned] of SETUPS) {
  if (only && !only.includes(si)) continue;
  const stage = data.STAGES[si], base = [], full = [];
  for (let seed = 1; seed <= SEEDS; seed++) { base.push(fight(stage, owned, seed, null)); full.push(fight(stage, owned, seed, 'full')); }
  const lostSeeds = base.map((r, i) => (r.win ? 0 : i + 1)).filter(Boolean);
  const fHit = full.filter((r) => r.hitAt >= 0), fHalf = full.filter((r) => r.halfAt >= 0);
  console.log(`\n${stage.name} (${label})  서투른 ${base.filter((r) => r.win).length}/${SEEDS}, 잘하는 ${full.filter((r) => r.win).length}/${SEEDS}. 서투른 쪽이 진 판 ${lostSeeds.length}개`);
  console.log(`  진 판에서: 닭장이 맞기 시작한 때(가운데 값) ${med(lostSeeds.map((i) => base[i - 1].hitAt).filter((v) => v >= 0)).toFixed(0)}초, 절반이 된 때 ${med(lostSeeds.map((i) => base[i - 1].halfAt).filter((v) => v >= 0)).toFixed(0)}초, 끝난 때 ${med(lostSeeds.map((i) => base[i - 1].t)).toFixed(0)}초`);
  console.log(`  잘하는 쪽: 닭장을 맞은 판 ${fHit.length}개 가운데 이김 ${fHit.filter((r) => r.win).length}, 절반까지 간 판 ${fHalf.length}개 가운데 이김 ${fHalf.filter((r) => r.win).length}`);
  for (const [name, when] of Object.entries(WHEN)) {
    if (ONLY && !ONLY.includes(name)) continue;
    let wins = 0, turned = 0, happened = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const r = fight(stage, owned, seed, when); if (r.win) wins++;
      if (!base[seed - 1].win) { if (r.swapped >= 0) happened++; if (r.win) turned++; }
    }
    console.log(`  ${name.padEnd(10, '　')}부터 잘하면: ${String(wins).padStart(2)}/${SEEDS} 승, 진 판 ${lostSeeds.length}개 가운데 ${turned}개 뒤집음 (바꿀 때가 온 판 ${happened}개)`);
  }
}
