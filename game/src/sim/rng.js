// @ts-check
// 씨앗이 같으면 늘 같은 수가 나오는 주사위. 싸움 규칙 안에서는 Math.random 을 쓰지 않는다.

/** @param {number} seed @returns {() => number} 0 이상 1 미만 */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
