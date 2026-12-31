// 게임 화면에 나오는 한글 글자를 모아 game/src/glyphs.js 에 적는다.
//   node scripts/glyphs.mjs           목록을 다시 만든다
//   node scripts/glyphs.mjs --check   목록이 낡았으면 알리고 1로 끝난다 (shot.mjs 도 같은 것을 확인한다)
// 글꼴(Jua, Bagel Fat One)은 글자 묶음별로 조각나 있어서 쓰이는 조각만 그때그때 받아 온다.
// 그대로 두면 화면이 뜬 뒤에 글자가 몇 개씩 따로 바뀌므로, 게임이 쓰는 글자의 조각을 미리 받으려고 이 목록을 둔다.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';

const GAME = fileURLToPath(new URL('../game/', import.meta.url));
const OUT = join(GAME, 'src', 'glyphs.js');

/** @param {string} dir @returns {string[]} */
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : d.name.endsWith('.js') ? [join(dir, d.name)] : []));
}

/** 지금의 소스에서 뽑은 목록 파일의 내용 @returns {string} */
export function build() {
  const files = [join(GAME, 'index.html'), ...walk(join(GAME, 'src')).filter((f) => resolve(f) !== resolve(OUT))];
  /** @type {Set<string>} */ const found = new Set();
  for (const f of files) {
    for (const line of readFileSync(f, 'utf8').split('\n')) {
      const s = line.trimStart();
      if (s.startsWith('//') || s.startsWith('*') || s.startsWith('/*')) continue;   // 주석만 있는 줄의 글자는 화면에 나오지 않는다
      for (const ch of line.match(/[\uac00-\ud7a3]/g) ?? []) found.add(ch);
    }
  }
  return [
    '// @ts-check',
    '// 게임 화면에 나오는 한글 글자를 모은 것. main.js 가 화면을 보이기 전에 이 글자들의 글꼴 조각을 미리 받는다.',
    '// 손으로 고치지 않는다. 화면의 글을 고쳤으면 node scripts/glyphs.mjs 로 다시 만든다.',
    `export const GLYPHS = '${[...found].sort().join('')}';`,
    '',
  ].join('\n');
}

/** 적어 둔 목록이 지금의 소스와 다른가 @returns {boolean} */
export function stale() {
  try { return readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') !== build(); } catch { return true; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const old = stale();
    console.log(old ? '글자 목록이 낡았습니다. node scripts/glyphs.mjs 를 돌려 주세요.' : '글자 목록이 소스와 같습니다.');
    process.exit(old ? 1 : 0);
  }
  writeFileSync(OUT, build());
  console.log('game/src/glyphs.js 를 다시 만들었습니다.');
}
