// @ts-check
// 저장. 브라우저가 저장을 막아 둔 곳에서도 게임은 그대로 돌아가야 한다.

/**
 * @typedef {import('./sim/data.js').Owned} Owned
 * @typedef {Object} Save
 * @property {Record<string, boolean>} wins   이긴 판
 * @property {number} bones                   가진 뼈
 * @property {Owned} owned                    고른 업그레이드
 * @property {Record<string, boolean>} seen   이미 본 안내
 * @property {boolean} mute
 * @property {number} runs                    싸운 횟수. 싸움의 씨앗으로 쓴다
 */

const KEY = 'chicken-dino-demo-1';

/** @returns {Save} */
function fresh() { return { wins: {}, bones: 0, owned: {}, seen: {}, mute: false, runs: 0 }; }

/** @type {Save} */
export const save = fresh();

/** @param {unknown} data */
export function adopt(data) {
  if (!data || typeof data !== 'object') return;
  const d = /** @type {Partial<Save>} */ (data);
  Object.assign(save, fresh(), d);
}

export function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) adopt(JSON.parse(raw)); } catch { /* 저장을 못 읽어도 새로 시작하면 된다 */ }
}

export function store() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 저장이 막힌 곳 */ }
}

export function wipe() {
  const mute = save.mute;
  Object.assign(save, fresh(), { mute });
  store();
}

/** 이긴 판의 수 */
export function winCount() { return Object.values(save.wins).filter(Boolean).length; }
