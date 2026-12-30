// @ts-check
// 고른 업그레이드가 닭의 생김새로 어떻게 나타나는지.

/** @typedef {import('./sim/data.js').Owned} Owned */

/** 수탉의 몸. 긴 다리 1, 울음주머니 2, 땅 파는 발톱 4, 긴 꽁지 8 을 더한 값이 그림의 번호다 @param {Owned} owned */
export function roosterMask(owned) {
  return (owned.run ? 1 : 0) | (owned.crowFar ? 2 : 0) | (owned.dig ? 4 : 0) | (owned.crowSoon ? 8 : 0);
}

/** 업그레이드를 샀을 때 수탉의 몸에 더해지는 값 @type {Partial<Record<import('./sim/data.js').UpgradeId, number>>} */
export const ROOSTER_BIT = { run: 1, crowFar: 2, dig: 4, crowSoon: 8 };
