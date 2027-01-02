// 싸움이 어떻게 흘러가는지 잰다.   node scripts/balance.mjs [판 번호, 쉼표로 여럿]
// play.mjs 는 이기고 지는 것만 본다. 이것은 싸우는 동안 할 일이 있는지, 언제 승부가 정해지는지를 본다.   DIR=폴더 로 다른 게임 폴더를 잰다
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const at = (/** @type {string} */ f) => import(pathToFileURL(resolve(process.env.DIR ?? 'game', 'src/sim', f)).href);
const data = await at('data.js'), { createBattle, step } = await at('battle.js'), { makeBot, POLICIES } = await at('bot.js');
const { STAGES, BREEDS } = data;
for (const [path, v] of Object.entries(JSON.parse(process.env.TUNE ?? '{}'))) { const keys = path.split('.'); let o = data; for (const k of keys.slice(0, -1)) o = o[k]; o[/** @type {string} */ (keys.at(-1))] = v; }
const SEEDS = Number(process.env.SEEDS ?? 32), POL = (process.env.POL ?? 'casual').split(',');
// 그 판에 처음 갔을 때 가진 뼈로 살 수 있는 것들. 앞의 판들을 한 번씩만 이기고 알을 절반쯤 지켰다고 본다
const BUY = ['chickTail', 'hen', 'fighterTail', 'giant', 'run', 'polish', 'giantTail', 'crowSoon', 'roost'];
const owned = (/** @type {number} */ i) => {
  let bones = 0; for (const s of STAGES.slice(0, i)) bones += s.bones.win + Math.min(1, s.bones.keep);
  /** @type {Record<string, boolean>} */ const own = {};
  for (const id of BUY) { const u = data.UPGRADES.find((/** @type {any} */ x) => x.id === id); if (u.from <= i && (!u.needs || own[u.needs]) && u.cost <= bones) { bones -= u.cost; own[id] = true; } }
  return own;
};
const which = process.argv[2] ? process.argv[2].split(',').map(Number) : STAGES.map((/** @type {any} */ _, /** @type {number} */ i) => i);
const pct = (/** @type {number} */ v) => String(Math.round(v * 100)).padStart(3) + '%';
console.log('판마다 세 토막(초반, 중반, 후반)으로 나눈 평균이다\n막힘: 보낼 모이가 있는데 닭 수 한도 때문에 못 보낸 시간   넘침: 모이통이 가득 찬 시간   앞줄: 닭장(0)에서 굴(100)까지 어디서 싸우는가');
for (const pol of POL) for (const i of which) {
  const stage = STAGES[i], own = owned(i), bot = makeBot(POLICIES[pol]);
  let wins = 0, time = 0, sent = 0, woken = 0, fromEgg = 0, decided = 0, low = 0;
  const T = [0, 1, 2].map(() => ({ n: 0, block: 0, full: 0, front: 0, us: 0, them: 0, send: 0 }));
  for (let seed = 1; seed <= SEEDS; seed++) {
    const s = createBattle(stage, own, seed); /** @type {any[]} */ const log = []; let last = 0;
    while (!s.over && s.t < 480) {
      const before = s.sent; step(s, bot(s)); s.events.length = 0;
      let us = 0, them = 0, front = s.coop.x, all = 0, free = 0;
      for (const u of s.units) { if (u.gone) continue; if (u.side === 'us') { if (u.state !== 'flee') { all++; if (!u.extra) free++; us += BREEDS[u.kind].cost; if (u.kind !== 'hen') front = Math.max(front, u.x); } } else them++; }
      const held = s.units.some((/** @type {any} */ u) => 'extra' in u) ? free : all, cheap = Math.min(...s.mods.breeds.map((/** @type {string} */ b) => (s.waits[b] <= 0 ? BREEDS[b].cost : 1e9)));
      if ((front - s.coop.x) / (s.den.x - s.coop.x) < 0.6) last = s.t;
      log.push({ block: s.feed >= cheap && held >= s.mods.most, full: s.feed >= s.cap - 0.5, front: (front - s.coop.x) / (s.den.x - s.coop.x), us: all, them, send: s.sent - before });
    }
    if (s.over === 'win') { wins++; time += s.t; decided += s.t - last; low += s.coop.hp / s.coop.max; }
    sent += s.sent; woken += s.woken;
    log.forEach((r, j) => { const t = /** @type {any} */ (T[Math.min(2, Math.floor((j / log.length) * 3))]); t.n++; t.block += r.block ? 1 : 0; t.full += r.full ? 1 : 0; t.front += r.front; t.us += r.us; t.them += r.them; t.send += r.send; });
  }
  const row = (/** @type {string} */ k, per = 1) => T.map((t) => pct(/** @type {any} */ (t)[k] / t.n * per)).join(' '), num = (/** @type {string} */ k, by = 1) => T.map((t) => (/** @type {any} */ (t)[k] / t.n * by).toFixed(by > 1 ? 0 : 1).padStart(4)).join(' ');
  console.log(`\n${stage.name} (${pol}) 산 것 ${Object.keys(own).join(', ') || '없음'}\n  승 ${wins}/${SEEDS}  ${Math.round(time / (wins || 1))}초  닭장 ${pct(low / (wins || 1))}  보낸 닭 ${(sent / SEEDS).toFixed(0)}  깨운 알 ${(woken / SEEDS).toFixed(0)}  굴 앞까지 밀고 나서 이길 때까지 ${Math.round(decided / (wins || 1))}초`);
  console.log(`  막힘 ${row('block')}   넘침 ${row('full')}   앞줄 ${row('front')}   우리 ${num('us')}   천적 ${num('them')}   1분에 보낸 닭 ${num('send', 1800)}`);
}
