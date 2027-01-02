// @ts-check
// 저장. 브라우저가 저장을 막아 둔 곳에서도 게임은 그대로 돌아가야 한다.

/**
 * @typedef {import('./sim/data.js').Owned} Owned
 * @typedef {Object} Save
 * @property {Record<string, boolean>} wins   이긴 판
 * @property {number} bones                   가진 뼈
 * @property {Owned} owned                    고른 업그레이드
 * @property {Record<string, boolean>} seen   이미 본 안내
 * @property {Record<string, number>} kept    판마다 알을 지켜서 받은 뼈. 다시 싸워 더 잘 지키면 모자란 만큼을 마저 받는다
 * @property {Record<string, boolean>} met    싸움터에서 만난 천적. 도감에서 그림자가 걷힌다
 * @property {boolean} mute                   소리를 모두 껐는가
 * @property {Volume} vol                     설정에서 고른 소리의 크기
 * @property {boolean} shake                  부딪칠 때 화면을 흔드는가
 * @property {number} runs                    싸운 횟수. 싸움의 씨앗으로 쓴다
 * @typedef {{ music: number, sfx: number, voice: number }} Volume  0에서 10까지. MIDDLE 이 소리를 만들 때 맞춰 둔 크기다
 */

const KEY = 'chicken-dino-demo-1';
/** 소리 크기의 처음 눈금. 소리를 만들 때 맞춰 둔 크기이고, 여기서 더 키울 수도 있다 */
export const MIDDLE = 7;
/** 기기에서 움직임을 줄여 달라고 해 두었으면 화면 흔들림을 처음부터 꺼 둔다 */
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** @returns {Save} */
function fresh() { return { wins: {}, bones: 0, owned: {}, seen: {}, kept: {}, met: {}, mute: false, vol: { music: MIDDLE, sfx: MIDDLE, voice: MIDDLE }, shake: !calm, runs: 0 }; }

/** @type {Save} */
export const save = fresh();

/** @param {unknown} data */
export function adopt(data) {
  if (!data || typeof data !== 'object') return;
  const d = /** @type {Partial<Save>} */ (data), base = fresh();
  // 예전 저장에는 소리의 크기가 없다. 눈금 하나하나를 따로 살펴서, 없거나 이상하면 처음 눈금을 쓴다
  const pick = (/** @type {keyof Volume} */ k) => { const v = Number(d.vol?.[k] ?? MIDDLE); return Number.isFinite(v) ? Math.min(10, Math.max(0, Math.round(v))) : MIDDLE; };
  Object.assign(save, base, d, { vol: { music: pick('music'), sfx: pick('sfx'), voice: pick('voice') } });
}

export function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) adopt(JSON.parse(raw)); } catch { /* 저장을 못 읽어도 새로 시작하면 된다 */ }
}

export function store() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 저장이 막힌 곳 */ }
}

/** 한 것을 모두 지운다. 설정에서 고른 것은 그대로 둔다 */
export function wipe() {
  const { mute, vol, shake } = save;
  Object.assign(save, fresh(), { mute, vol, shake });
  store();
}

/** 이긴 판의 수 */
export function winCount() { return Object.values(save.wins).filter(Boolean).length; }
