// @ts-check
// 고른 업그레이드가 닭의 생김새로 어떻게 나타나는지.

import { modsOf, foesOf } from './sim/data.js';

/** @typedef {import('./sim/data.js').Owned} Owned */

/** 수탉의 몸. 긴 다리 1, 울음주머니 2, 땅 파는 발톱 4, 긴 꽁지 8 을 더한 값이 그림의 번호다 @param {Owned} owned */
export function roosterMask(owned) {
  return (owned.run ? 1 : 0) | (owned.crowFar ? 2 : 0) | (owned.dig ? 4 : 0) | (owned.crowSoon ? 8 : 0);
}

/**
 * 이 판의 싸움에 나오는 그림 이름의 머리들. 알에서는 옛 모습을 하나 더 되찾은 닭이 깨어나므로 그 모습도 든다.
 * @param {import('./sim/data.js').Stage} stage @param {Owned} owned @returns {string[]}
 */
export function battleLooks(stage, owned) {
  const mods = modsOf(owned), out = [`rooster.${roosterMask(owned)}.`];
  // 구렁이는 삼킨 알의 수만큼 모습이 여럿이다
  for (const foe of foesOf(stage)) out.push(foe === 'snake' ? 'snake.' : `${foe}.0.`);
  for (const breed of mods.breeds) {
    const form = mods.form[breed];
    out.push(`${breed}.${form}.`);
    if (stage.eggs && form < 2) out.push(`${breed}.${form + 1}.`);
  }
  return out;
}

/** 닭장의 생김새. 뼈로 덧댄 닭장 1, 넓은 닭장 문 2 를 더한 값이 그림의 장 번호다 @param {Owned} owned */
export function coopLook(owned) { return (owned.sturdy ? 1 : 0) | (owned.gate ? 2 : 0); }

/** 그 굴을 차지한 천적의 이름. 굴의 이름표와 문구에 쓴다 @param {import('./sim/data.js').Stage} stage */
export function ownerOf(stage) { return stage.id === 'snake' ? '구렁이' : stage.id === 'fox' ? '여우' : stage.id === 'badger' ? '오소리' : '족제비'; }

/** 업그레이드를 샀을 때 수탉의 몸에 더해지는 값 @type {Partial<Record<import('./sim/data.js').UpgradeId, number>>} */
export const ROOSTER_BIT = { run: 1, crowFar: 2, dig: 4, crowSoon: 8 };
/** 업그레이드를 샀을 때 닭장의 장 번호에 더해지는 값 @type {Partial<Record<import('./sim/data.js').UpgradeId, number>>} */
export const COOP_BIT = { sturdy: 1, gate: 2 };
