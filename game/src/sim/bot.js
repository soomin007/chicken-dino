// @ts-check
// 사람 대신 싸워 보는 프로그램. 이길 수 있는지, 울거나 캐지 않으면 얼마나 힘든지를 재는 데 쓴다.
import { BREEDS, FOES, foesOf } from './data.js';
import { canSend, canGrow, growCost } from './battle.js';

/**
 * @typedef {import('./battle.js').Battle} Battle
 * @typedef {import('./battle.js').Input} Input
 * @typedef {import('./data.js').Breed} Breed
 * @typedef {{ crow: boolean, dig: boolean }} Policy  울 줄 아는가, 캘 줄 아는가
 */

/** @type {Record<string, Policy>} */
export const POLICIES = {
  full: { crow: true, dig: true },
  noCrow: { crow: false, dig: true },
  noDig: { crow: true, dig: false },
  neither: { crow: false, dig: false },
};

/** @param {Battle} s @returns {Breed|null} */
function pickSend(s) {
  /** @type {Record<Breed, number>} */
  const n = { chick: 0, fighter: 0, hen: 0, giant: 0, polish: 0 };
  let foes = 0;
  for (const u of s.units) { if (u.gone) continue; if (u.side === 'them') foes++; else if (u.state !== 'flee') n[/** @type {Breed} */ (u.kind)]++; }
  const has = (/** @type {Breed} */ b) => s.mods.breeds.includes(b);
  // 암탉은 앞줄이 서고 나서 보낸다. 여우가 나오는 판에서는 낳은 알이 여우 밥이 되므로 보내지 않는다
  if (s.stage.eggs && !foesOf(s.stage).includes('fox') && canSend(s, 'hen') && n.hen < 2 && n.fighter + n.giant >= 2) return 'hen';
  // 큰 닭은 한 마리를 늘 앞에 세워 둔다. 앞줄이 서 있고 모이가 거의 모였으면 다른 닭을 아낀다
  if (has('giant') && n.giant < 1 && s.waits.giant <= 0 && n.fighter + n.chick >= 3) { if (canSend(s, 'giant')) return 'giant'; if (s.feed >= 25) return null; }
  if (has('polish') && n.polish < 2 && foes >= 3 && canSend(s, 'polish')) return 'polish';
  // 여우와 구렁이가 보이면 병아리를 미끼로 앞세운다. 오소리에게는 부리가 듣지 않으니 병아리를 아낀다
  let bait = 0;
  for (const u of s.units) if (u.side === 'them' && !u.gone) bait = Math.max(bait, u.kind === 'fox' ? 3 : u.kind === 'snake' ? 2 : 0);
  if (n.chick < bait && canSend(s, 'chick')) return 'chick';
  if (canSend(s, 'fighter')) return 'fighter';
  // 싸움닭이 아직 못 나올 때 모이가 남으면 병아리를 더 보낸다
  return s.waits.fighter > 0.5 && s.feed >= BREEDS.fighter.cost + 10 && canSend(s, 'chick') ? 'chick' : null;
}

/** @param {Policy} policy @returns {(s: Battle) => Input} */
export function makeBot(policy) {
  return (s) => {
    const r = s.rooster, m = s.mods;
    /** @type {Input} */
    const out = { move: 0, crow: false, send: pickSend(s), grow: false };
    // 모이가 넉넉할 때 모이통을 키운다
    if (canGrow(s) && s.feed >= growCost(s) + 20) { out.grow = true; out.send = null; }
    if (r.state === 'down' || r.state === 'flee' || r.state === 'crow' || r.state === 'held') return out;
    let foeX = s.den.x, ourX = s.coop.x + 2, any = false, front = false;
    for (const u of s.units) {
      if (u.gone) continue;
      if (u.side === 'them') { any = true; if (!u.egg && u.x < foeX) foeX = u.x; }
      else if (u.kind !== 'hen' && u.state !== 'flee' && u.x > ourX) { ourX = u.x; front = true; }
    }
    // 앞줄이 싸우는 중이고 곧 울 수 있으면, 캐러 멀리 가지 않고 앞줄 뒤에서 기다린다
    const hover = policy.crow && s.stage.eggs && front && r.crowCd <= 2.5 && (foeX - ourX < 4 || s.den.x - ourX < 6);
    // 기본은 앞줄 뒤에 서 있는 것이다
    let goal = Math.min(ourX - 3, foeX - 5);
    let diving = false;
    const count = (/** @type {number} */ x) => { let c = 0; for (const e of s.eggs) if (!e.gone && Math.abs(e.x - x) <= m.crowR) c++; return c; };
    if (policy.crow && s.stage.eggs && s.eggs.length > 0 && r.crowCd <= 1.2) {
      // 가장 많은 알에 닿는 자리 가운데 가장 뒤쪽으로 간다
      let best = 0, at = r.x;
      for (const e of s.eggs) {
        if (e.gone) continue;
        const c = Math.max(s.coop.x + 2, e.x - m.crowR + 0.6), k = count(c);
        if (k > best || (k === best && c < at)) { best = k; at = c; }
      }
      if (count(r.x) >= best && best > 0) { if (r.crowCd <= 0) out.crow = true; return out; }
      if (best > 0) { goal = at; diving = true; }
    }
    if (hover && !diving) goal = Math.min(ourX - 2.5, foeX - 3.5);
    if (!diving && policy.dig && s.feed < s.cap - 8) {
      // 천적에게서 떨어져 있는 밭 가운데 지렁이가 가장 굵은 곳
      let pick = null;
      for (const p of s.patches) if (p.left > 0 && p.x < foeX - 4 && (p.x < ourX + 1 || !any) && (!hover || Math.abs(p.x - goal) < 5) && (!pick || p.worth > pick.worth)) pick = p;
      if (pick) goal = pick.x;
    }
    // 천적이 닿을 만큼 가까이 오면 물러선다. 오소리가 밭을 파먹는 동안에는 물지 않는다
    if (!diving) for (const u of s.units) if (u.side === 'them' && !u.gone && !u.egg && u.state !== 'eat' && Math.abs(u.x - r.x) < FOES[/** @type {import('./data.js').FoeKind} */ (u.kind)].reach * 1.25 + 1) { goal = Math.min(goal, r.x - 3); break; }
    const dx = goal - r.x;
    if (Math.abs(dx) > 0.35) out.move = dx > 0 ? 1 : -1;
    return out;
  };
}

/** 닭의 값(가게와 화면에서도 쓴다) @param {Breed} b */
export function costOf(b) { return BREEDS[b].cost; }
