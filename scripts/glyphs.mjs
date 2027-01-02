// 게임 화면에 나오는 글자를 모아, 글꼴과 미리 받을 파일을 알맞게 적어 둔다.
//   node scripts/glyphs.mjs           다시 만든다
//   node scripts/glyphs.mjs --check   낡았으면 알리고 1로 끝난다 (shot.mjs 도 같은 것을 확인한다)
// 만드는 것은 셋이다.
//   game/src/glyphs.js            화면에 나오는 한글 글자의 목록. main.js 가 화면을 보이기 전에 이 글자들의 글꼴을 기다린다.
//   game/assets/font/title.woff   제목과 숫자의 글꼴(카페24 써라운드)에서 그 글자만 남긴 파일. scripts/font.py 가 만든다(파이썬과 fontTools 가 있어야 한다).
//   game/index.html               머리의 "자동" 줄들. 본문 글꼴은 주소에 쓰는 글자를 적어 보내면 구글이 그 글자만 담은 작은 글꼴을 준다.
//                       그냥 받으면 한글이 조각 수십 개로 나뉘어 와서 느리고, 화면이 뜬 뒤에 글자가 몇 개씩 따로 바뀐다.
//                       모듈과 첫 그림도 여기서 미리 받게 해 둔다. 그러지 않으면 모듈이 서로를 부르는 차례대로 하나씩 받는다.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, join, posix } from 'node:path';

const GAME = fileURLToPath(new URL('../game/', import.meta.url));
const OUT = join(GAME, 'src', 'glyphs.js'), HTML = join(GAME, 'index.html');
const TITLE = 'assets/font/title.woff', CUTTER = fileURLToPath(new URL('./font.py', import.meta.url));
const START = '<!-- 자동: 여기부터 "자동 끝"까지는 node scripts/glyphs.mjs 가 다시 만든다. 손으로 고치지 않는다 -->', END = '<!-- 자동 끝 -->';
/** 화면에 나올 수 있는 영문과 숫자와 문장 부호 */
const ASCII = Array.from({ length: 0x7f - 0x20 }, (_, i) => String.fromCharCode(0x20 + i)).join('');

/** @param {string} f */
const read = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

/** @param {string} dir @returns {string[]} */
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : d.name.endsWith('.js') ? [join(dir, d.name)] : []));
}

/** 지금의 소스에서 뽑은, 화면에 나오는 한글 글자 @returns {string} */
function glyphs() {
  const files = [HTML, ...walk(join(GAME, 'src')).filter((f) => resolve(f) !== resolve(OUT))];
  /** @type {Set<string>} */ const found = new Set();
  for (const f of files) {
    for (const line of read(f).split('\n')) {
      const s = line.trimStart();
      // 주석만 있는 줄과, 페이지의 제목과 설명(화면에 그리지 않는다)의 글자는 뺀다
      if (s.startsWith('//') || s.startsWith('*') || s.startsWith('/*') || s.startsWith('<!--') || s.startsWith('<meta') || s.startsWith('<title')) continue;
      // 줄 끝에 붙은 주석과 줄 가운데의 주석도 뺀다
      const code = line.replace(/\/\*.*?\*\//g, '').replace(/\s\/\/\s.*$/, '');
      for (const ch of code.match(/[\uac00-\ud7a3]/g) ?? []) found.add(ch);
    }
  }
  return [...found].sort().join('');
}

/** 목록 파일의 내용 @returns {string} */
export function build() {
  return [
    '// @ts-check',
    '// 게임 화면에 나오는 한글 글자를 모은 것. main.js 가 화면을 보이기 전에 이 글자들의 글꼴을 기다린다.',
    '// 손으로 고치지 않는다. 화면의 글을 고쳤으면 node scripts/glyphs.mjs 로 다시 만든다.',
    `export const GLYPHS = '${glyphs()}';`,
    '',
  ].join('\n');
}

/** 제목 글꼴의 파일을 다시 만들거나(make), 지금 쓰는 글자가 다 들어 있는지 본다(check) @param {'make'|'check'} job @returns {string} 잘못된 것. 없으면 빈 글 */
function title(job) {
  const r = spawnSync('python', ['-I', '-X', 'utf8', CUTTER, job, join(GAME, TITLE)], { input: ASCII + glyphs(), encoding: 'utf8' });
  return r.status === 0 ? '' : String(r.stderr || r.error || '글꼴 도구가 멈췄습니다').trim();
}

/** main.js 에서 시작해 곧바로 불러오는 모듈들. import() 로 늦게 부르는 것은 들어가지 않는다 @returns {string[]} */
function modules() {
  /** @type {string[]} */ const seen = [];
  /** @param {string} rel */
  const visit = (rel) => {
    if (seen.includes(rel)) return;
    seen.push(rel);
    for (const m of read(join(GAME, rel)).matchAll(/^import\s[^'"]*?['"](\.{1,2}\/[^'"]+)['"]/gm)) visit(posix.join(posix.dirname(rel), /** @type {string} */ (m[1])));
  };
  visit('src/main.js');
  return seen;
}

/** index.html 의 머리에 들어갈 자동 줄들 @returns {string} */
function head() {
  const font = 'https://fonts.googleapis.com/css2?family=Jua&display=block&text=' + encodeURIComponent(ASCII + glyphs());
  return [
    START,
    `<link href="${font.replace(/&/g, '&amp;')}" rel="stylesheet">`,
    `<link rel="preload" as="font" type="font/woff" href="${TITLE}" crossorigin>`,
    ...modules().map((m) => `<link rel="modulepreload" href="${m}">`),
    '<link rel="preload" as="fetch" href="assets/atlas.json" crossorigin>',
    '<link rel="preload" as="image" href="assets/base.webp">',
    END,
  ].join('\n');
}

/** 자동 줄들을 새로 넣은 index.html 의 내용 @returns {string} */
function html() {
  const src = read(HTML), a = src.indexOf(START), z = src.indexOf(END);
  if (a < 0 || z < 0) throw new Error('index.html 에 자동 줄이 들어갈 자리가 없습니다');
  return src.slice(0, a) + head() + src.slice(z + END.length);
}

/** 적어 둔 것이 지금의 소스와 다른가 @returns {boolean} */
export function stale() {
  try { return read(OUT) !== build() || read(HTML) !== html() || title('check') !== ''; } catch { return true; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const old = stale();
    console.log(old ? '글자 목록이 낡았습니다. node scripts/glyphs.mjs 를 돌려 주세요.' : '글자 목록이 소스와 같습니다.');
    process.exit(old ? 1 : 0);
  }
  const wrong = title('make');
  if (wrong) { console.error(wrong); process.exit(1); }
  writeFileSync(OUT, build());
  writeFileSync(HTML, html());
  console.log(`글자 목록과 제목 글꼴과 game/index.html 의 자동 줄을 다시 만들었습니다. 한글 ${glyphs().length}자.`);
}
