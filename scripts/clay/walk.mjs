// 닭 네 종, 고를 수 있는 몸 서른한 가지, 걷는 동작 여덟 장. 몸 하나가 가로로 이어 붙인 그림 한 장이다
import { open, rig, OUT } from './bake.mjs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const D = OUT + 'walk/'; const N = 8, U = 0.0125, floor = 0.42, yaw = 0.42;
const parts = ['tail', 'legs', 'arms', 'jaw']; const states = [''];
for (let i = 0, from = 0; i < 4; i++) { const to = states.length; for (let j = from; j < to; j++) states.push(states[j] + 'a', states[j] + 'b'); from = to; }
const backOf = (s) => { const b = { pick: {} }; [...s].forEach((c, i) => { b[parts[i]] = 1; b.pick[parts[i]] = c; }); return b; };
// 땅에 닿은 발이 뒤로 밀리는 폭이 곧 한 걸음이다. 배경을 이만큼 흘려야 발이 미끄러지지 않는다
const strideOf = (breed, s) => { let d = 0; for (let f = 0; f < 64; f++) { const a = rig(breed, backOf(s), { step: f / 64 }).u.uFoot, b = rig(breed, backOf(s), { step: (f + 1) / 64 }).u.uFoot; if (a[1] < 0.2 && a[0] > b[0]) d += a[0] - b[0]; } return +(d * 2 * Math.cos(yaw)).toFixed(3); };
// 몇 종만 다시 구우면 나머지 종의 기록은 그대로 둔다
const old = existsSync(D + 'walk.json') ? JSON.parse(readFileSync(D + 'walk.json', 'utf8')) : {}; const pickBreeds = process.argv.slice(2);
const k = await open(); const info = { frames: N, unit: U, floor, states, breeds: pickBreeds.length ? { ...old.breeds } : {}, stride: pickBreeds.length ? { ...old.stride } : {} }; const t0 = Date.now(); let n = 0;
for (const breed of pickBreeds.length ? pickBreeds : ['chick', 'fighter', 'hen', 'giant']) {
  let L = 0, R = 0, T = 0; for (const s of states) for (let f = 0; f < N; f++) { const r = rig(breed, backOf(s), { step: f / N }); L = Math.min(L, r.left * Math.cos(yaw)); R = Math.max(R, r.right * Math.cos(yaw)); T = Math.max(T, r.top); }
  const w = Math.round((R - L + 0.9) / U), h = Math.round((T * 0.99 + 0.35 + floor) / U), lookX = (L + R) / 2 + 0.12;
  info.stride[breed] = { 0: strideOf(breed, ''), a: strideOf(breed, 'ba'), b: strideOf(breed, 'bb') };
  info.breeds[breed] = { w, h, ax: Math.round(w / 2 - lookX / U), ay: Math.round(floor / U) };
  for (const s of states) { await k.bake({ out: D + `${breed}_${s || '0'}.png`, height: h, spp: 72, unit: U, yaw, sprite: true, shadow: 1, floor, cells: Array.from({ length: N }, (_, f) => ({ breed, back: backOf(s), pose: { step: f / N }, w, lookX, boil: (f % 4) * 0.11 })) }); n += N; }
  console.log(breed, w, h, n, '장', ((Date.now() - t0) / 1000).toFixed(1), '초');
}
console.log('모두', n, '장', (Date.now() - t0) / 1000, '초'); writeFileSync(D + 'walk.json', JSON.stringify(info)); await k.close();
