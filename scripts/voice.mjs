// 처음 이야기의 목소리를 줄마다 잘라 game/assets/voice/ 에 넣는다.    node scripts/voice.mjs <한 번에 뽑은 소리 파일>
// 일곱 줄을 한 번에 읽힌 파일을, 줄 사이의 조용한 자리에서 자른다. 여섯째 줄은 가운데의 쉼에서 한 번 더 잘라 여덟 토막이 된다
// ("A bone of his ancestor." 와 "The dinosaur." 를 따로 놓아야 제목이 쿵 내려오기 전에 말이 끝난다).
// 조용한 자리가 일곱 군데가 아니면 찾은 자리를 보여 주고 멈춘다. 그때는 --gap 으로 조용한 자리의 길이(초)를 바꿔 본다.
// 받은 소리 파일은 이 저장소 밖에 두고 경로만 넘긴다. 이 스크립트는 그 파일을 ffmpeg 로 읽기만 한다.
import { spawnSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 토막의 이름. opening.js 의 VOICE 가 이 이름으로 찾는다 */
const NAMES = ['1', '2', '3', '4', '5', '6a', '6b', '7'];
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'game', 'assets', 'voice');
const args = process.argv.slice(2), src = args.find((a) => !a.startsWith('--'));
const opt = (/** @type {string} */ name, /** @type {number} */ d) => { const i = args.indexOf('--' + name); return i >= 0 ? Number(args[i + 1]) : d; };
// gap: 이만큼 넘게 조용하면 줄이 바뀐 것으로 본다. floor: 이보다 작은 소리는 조용한 것으로 친다(dB). gain: 키우는 크기(dB)
const GAP = opt('gap', 0.3), FLOOR = opt('floor', -38), GAIN = opt('gain', 4);
if (!src) { console.error('쓰는 법: node scripts/voice.mjs <소리 파일> [--gap 0.3] [--floor -38] [--gain 4]'); process.exit(1); }

const run = (/** @type {string[]} */ a) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', ...a], { encoding: 'utf8' }); if (r.error) throw r.error; return r.stderr; };
const probe = run(['-i', src, '-af', `silencedetect=noise=${FLOOR}dB:d=${GAP}`, '-f', 'null', '-']);
const total = (() => { const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(probe); return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0; })();
const starts = [...probe.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Math.max(0, Number(m[1])));
const ends = [...probe.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
// 맨 앞과 맨 끝의 조용한 자리는 줄 사이가 아니다
const gaps = starts.map((s, i) => ({ from: s, to: ends[i] ?? total })).filter((g) => g.from > 0.05 && g.to < total - 0.05);
if (!total || gaps.length !== NAMES.length - 1) {
  console.error(`조용한 자리가 ${NAMES.length - 1}군데여야 하는데 ${gaps.length}군데를 찾았습니다(길이 ${total.toFixed(2)}초).`);
  for (const g of gaps) console.error(`  ${g.from.toFixed(2)} ~ ${g.to.toFixed(2)} (${(g.to - g.from).toFixed(2)}초)`);
  process.exit(1);
}
const head = starts[0] !== undefined && starts[0] <= 0.05 ? (ends[0] ?? 0) : 0;
const tail = starts.length > gaps.length && (starts[starts.length - 1] ?? 0) > (gaps[gaps.length - 1]?.to ?? 0) ? /** @type {number} */ (starts[starts.length - 1]) : total;
const cuts = NAMES.map((name, i) => ({ name, from: i ? /** @type {{ to: number }} */ (gaps[i - 1]).to : head, to: i < gaps.length ? /** @type {{ from: number }} */ (gaps[i]).from : tail }));

mkdirSync(OUT, { recursive: true });
let bytes = 0;
for (const c of cuts) {
  // 말의 앞뒤에 숨 쉴 틈을 조금 남기고, 딱 끊기는 소리가 나지 않게 끝을 줄인다. 크기는 모든 토막을 똑같이 키우고, 넘치는 곳만 눌러 준다
  const a = Math.max(0, c.from - 0.04), b = Math.min(total, c.to + 0.12), len = b - a, file = join(OUT, `tale-${c.name}.mp3`);
  run(['-y', '-ss', a.toFixed(3), '-t', len.toFixed(3), '-i', src, '-af', `afade=t=in:d=0.02,afade=t=out:st=${(len - 0.08).toFixed(3)}:d=0.08,volume=${GAIN}dB,alimiter=limit=0.89:level=disabled`,
    '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1', file]);
  const size = statSync(file).size; bytes += size;
  console.log(`tale-${c.name}.mp3  ${c.from.toFixed(2)} ~ ${c.to.toFixed(2)}  말 ${(c.to - c.from).toFixed(2)}초  파일 ${len.toFixed(2)}초  ${Math.round(size / 1024)} KB`);
}
console.log(`모두 ${cuts.length}개, ${Math.round(bytes / 1024)} KB`);
