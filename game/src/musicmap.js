// @ts-check
// 자동으로 만든 파일이다. scripts/music.py 가 쓴다. 손으로 고치지 않는다.

/**
 * 배경음악. url 은 파일, lead 는 파일에서 되풀이 구간이 시작하는 때(초), len 은 그 구간의 길이(초),
 * vol 은 트는 크기, keep 은 다시 틀 때 멈춘 자리에서 잇는지(아니면 처음부터 튼다)
 * @type {Record<string, { url: string, lead: number, len: number, vol: number, keep: boolean }>}
 */
export const MUSIC = {
  map: { url: 'assets/music/map.mp3', lead: 0.5, len: 89.997, vol: 0.172, keep: true },
  battle: { url: 'assets/music/battle.mp3', lead: 0.5, len: 43.26294, vol: 0.133, keep: false },
};

/** 음악을 풀어 둘 때의 표본 수(1초에). 메모리를 아끼려고 파일과 같은 값으로 낮게 잡는다 */
export const MUSIC_RATE = 32000;
