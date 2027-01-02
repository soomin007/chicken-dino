// 프로그램이 사람 대신 싸워 본다.   node scripts/play.mjs [판 번호(0부터), 쉼표로 여럿]
// 볼 것은 두 가지다. 다 할 줄 아는 프로그램이 이기는가, 울거나 캐지 않으면 눈에 띄게 힘든가.
// 숫자를 바꿔 보려면 TUNE 에 적는다.   TUNE='{"FOES.weasel.hp":30,"STAGES.1.den":1500}' node scripts/play.mjs 1
import * as data from '../game/src/sim/data.js';
import { createBattle, step, canSend } from '../game/src/sim/battle.js';
import { makeBot, POLICIES } from '../game/src/sim/bot.js';
const { STAGES, bonesFor } = data;

for (const [path, v] of Object.entries(JSON.parse(process.env.TUNE ?? '{}'))) {
  const keys = path.split('.'); let o = data; for (const k of keys.slice(0, -1)) o = o[k]; o[keys.at(-1)] = v;
}
const SEEDS = Number(process.env.SEEDS ?? 16), LIMIT = 480;
// 닭 한 종류만 보내 보려면 ONLY 에 적는다.   ONLY=chick node scripts/play.mjs
// 한 종류만 보내도 다 이기는 판은 닭을 고르게 하지 못하는 판이다.
const ONLY = process.env.ONLY;
// 아는 것을 골라 재려면 POL 에 쉼표로 적는다.   POL=full,casual node scripts/play.mjs 3
const POL = process.env.POL ? process.env.POL.split(',') : null;
// 그 판에 올 때쯤 사 두었을 만한 것들
const T2 = { chickTail: true, fighterTail: true };
const setups = [
  [0, '처음', {}],
  [1, '아무것도 안 삼', {}],
  [1, '병아리 꼬리', { chickTail: true }],
  [2, '병아리 꼬리', { chickTail: true }],
  [2, '싸움닭 꼬리', { fighterTail: true }],
  [2, '꼬리 둘', T2],
  [3, '병아리 꼬리', { chickTail: true }],
  [3, '꼬리 둘', T2],
  [3, '꼬리 둘, 암탉', { ...T2, hen: true }],
  [4, '꼬리 둘', T2],
  [4, '꼬리 둘, 큰 닭', { ...T2, giant: true }],
  [4, '큰 닭과 꼬리, 긴 다리', { ...T2, giant: true, giantTail: true, run: true }],
  [5, '꼬리 둘, 큰 닭', { ...T2, giant: true }],
  [5, '큰 닭과 꼬리, 암탉', { ...T2, giant: true, giantTail: true, hen: true }],
  [6, '꼬리 둘, 큰 닭', { ...T2, giant: true }],
  [6, '큰 닭, 폴리시', { ...T2, giant: true, polish: true }],
  [6, '큰 닭과 폴리시와 꼬리', { ...T2, giant: true, giantTail: true, polish: true, polishTail: true }],
  [7, '꼬리 둘, 큰 닭', { ...T2, giant: true }],
  [7, '큰 닭, 폴리시', { ...T2, giant: true, polish: true }],
  [7, '닭은 다 삼', { ...T2, giant: true, giantTail: true, polish: true, polishTail: true, hen: true, henTail: true }],
];
const only = process.argv[2] === undefined ? null : process.argv[2].split(',').map(Number);
const pad = (v, n) => String(v).padStart(n);
console.log('판       산 것                  아는 것   승     시간  닭장  쓰러짐 뺏긴알 깨운알 잡음  캔모이 보냄  뼈');
setups.forEach(([si, label, owned]) => {
  if (only && !only.includes(si)) return;
  const stage = STAGES[si];
  for (const [pname, policy] of Object.entries(POLICIES)) {
    if (!stage.eggs && (pname === 'noCrow' || pname === 'neither')) continue;
    if (POL && !POL.includes(pname)) continue;
    const bot = makeBot(policy); let wins = 0, time = 0, coop = 0, lost = 0, woken = 0, dug = 0, sent = 0, bones = 0, fell = 0, kills = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const s = createBattle(stage, owned, seed);
      while (!s.over && s.t < LIMIT) { const input = bot(s); if (ONLY) input.send = canSend(s, ONLY) ? ONLY : null; step(s, input); s.events.length = 0; }
      if (s.over === 'win') { wins++; time += s.t; bones += bonesFor(stage, s.lost, s.woken, true); }
      coop += Math.max(0, s.coop.hp) / s.coop.max; lost += s.lost; woken += s.woken; dug += s.dug; sent += s.sent; fell += s.fell; kills += s.kills;
    }
    const a = (v) => (v / SEEDS).toFixed(1);
    console.log(`${stage.name.padEnd(5, '　')} ${label.padEnd(13, '　')} ${pname.padEnd(8)} ${pad(wins, 2)}/${SEEDS} ${pad(wins ? Math.round(time / wins) : '-', 5)}초 ${pad(Math.round(coop / SEEDS * 100), 4)}% ${pad(a(fell), 6)} ${pad(a(lost), 6)} ${pad(a(woken), 6)} ${pad(a(kills), 5)} ${pad(Math.round(dug / SEEDS), 6)} ${pad(a(sent), 5)} ${pad(wins ? (bones / wins).toFixed(1) : '-', 4)}`);
  }
});
