# 배경음악을 게임에서 끝없이 되풀이해 틀 수 있게 자른다.   python -I -X utf8 scripts/music.py
#
# 원곡은 사용자가 Suno 로 뽑은 mp3 다. 저장소에는 넣지 않고 scripts/out/music/ 에 두고 쓴다(그 폴더는 git 이 무시한다).
# 곡마다 아래 TRACKS 에 적은 자리(at)에서 시작해 박자 몇 번(beats) 뒤에 같은 자리로 돌아오게 자른다.
# 자리와 길이는 scripts/music/tools/ 의 도구로 찾았다(grid.py 박자, parts.py 구간의 경계, rep.py 같은 가락이 다시 나오는 간격).
#
# 자르는 방법
#   1. 돌아오는 간격을 다듬는다. at 주변의 "소리가 새로 나는 때"와 at + 간격 주변의 그것이 가장 잘 겹치도록 0.08초 안에서 민다.
#   2. at 근처에서 소리가 가장 세게 새로 나는 때(첫 박을 치는 소리)를 찾아, 그 0.015초 앞을 구간의 처음으로 삼는다.
#   3. 구간의 끝 0.03초는 원곡에서 구간 바로 앞에 있던 소리로 넘어가면서 끝난다. 그래서 끝에서 처음으로 돌아갈 때 소리가 끊기지 않는다.
#   4. 파일의 앞뒤에 구간의 끝과 처음을 0.5초씩 덧댄다. 브라우저마다 mp3 앞에 붙는 빈 시간이 달라도
#      "0.5초부터 구간의 길이만큼"을 되풀이하면 이음매가 생기지 않는다.
# 만든 뒤에는 mp3 를 다시 풀어서 이음매의 소리가 원래대로 이어지는지 재고, 구간의 크기를 재서 트는 크기(vol)를 정한다.
#
# Suno 가 곡에 적어 둔 태그(제목, 만든 계정, "made with suno"와 만든 날짜와 곡의 번호)는 잘라 낸 파일에도 그대로 둔다.
# Suno 의 약관은 곡이 어디서 만들어졌는지를 감추려고 그런 표시를 지우는 일을 금지한다(https://suno.com/terms, 2026-08-10 판).
# 표지 그림은 옮기지 않는다. 어디서 만들었는지는 태그에 적혀 있고, 그림은 게임이 쓰지 않는다.
import os
import subprocess
import sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'scripts', 'out', 'music')
OUT = os.path.join(ROOT, 'game', 'assets', 'music')
MAP = os.path.join(ROOT, 'game', 'src', 'musicmap.js')
SR = 32000        # 파일과, 게임이 풀어 둘 때의 표본 수. 높은 소리는 16kHz 까지 남는다
PAD = 0.5         # 파일 앞뒤에 덧대는 길이(초)
FADE = 0.03       # 이음매에서 섞는 길이(초)
LEADIN = 0.015    # 첫 박을 치는 소리보다 얼마나 앞에서 자르는가(초)
KBPS = 128        # 96으로 줄이면 1~4kHz 의 소리가 원래와 3dB쯤 더 달라진다(두 곡을 합쳐 0.5MB 를 아끼는 값)

# at: 구간이 시작하는 마디의 첫 박(초, 어림), beat: 박자 한 번(초), beats: 구간의 박 수,
# loud: 스피커 앞에서의 크기(LUFS. 귀에 들리는 크기에 가깝게 높이마다 무게를 달리해 잰 값), keep: 다시 틀 때 멈춘 자리에서 잇는가
TRACKS = {
    # 지도와 닭장 가게(Cozy Farm Morning, 153초, 1분에 96박). 곡은 0.19초에 시작하고 네 박이 한 마디다.
    # 머리 네 마디(10초)를 지나 낮은 악기가 들어오는 다섯째 마디에서 시작해 서른여섯 마디를 쓴다.
    # 끝나는 자리(100.2초)는 원곡에서 가락이 다시 크게 들어오기 바로 앞이다. 그 뒤의 50초는 쓰지 않는다
    'map': dict(src='map.mp3', at=10.20, beat=0.62498, beats=144, loud=-31.0, keep=True),
    # 싸움(The Villagers' Counter-March, 150초, 1분에 133박). 곡은 0.19초에 시작하고 두 박이 한 마디다.
    # 머리(13.7초)가 끝나고 시작하는 조용한 구간 마흔여덟 마디만 쓴다. 원곡은 그 뒤(57초부터)에 같은 가락을
    # 악기를 늘려 3dB쯤 크게 되풀이한다. 사용자가 이 곡의 멜로디가 요란하다고 해서 큰 쪽은 쓰지 않는다 [사용자 2027-01-01]
    'battle': dict(src='battle.mp3', at=13.71, beat=0.45070, beats=96, loud=-34.0, keep=False),
}


def db(v):
    return 20 * np.log10(v + 1e-12)


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vn', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2)


def flux(seg):
    """소리가 새로 나는 세기. 0.001초마다 하나"""
    N, H = 512, SR // 1000
    k = 1 + (len(seg) - N) // H
    idx = np.arange(N)[None, :] + H * np.arange(k)[:, None]
    lg = np.log1p(np.abs(np.fft.rfft(seg[idx] * np.hanning(N)[None, :], axis=1)) * 50)
    return np.maximum(0, lg[4:] - lg[:-4]).sum(axis=1)


def lag(mono, A, L0, before=1.0, after=2.5, reach=0.08):
    """A 주변과 A + L0 주변의 박자가 가장 잘 겹치는 간격. (다듬은 값 - L0, 겹치는 정도)"""
    a = flux(mono[int((A - before) * SR):int((A + after) * SR)])
    b = flux(mono[int((A + L0 - before - reach) * SR):int((A + L0 + after + reach) * SR)])
    n = len(a); a = a - a.mean()
    best = []
    for d in range(0, len(b) - n + 1):
        w = b[d:d + n]; w = w - w.mean()
        best.append(float(a @ w / (np.linalg.norm(a) * np.linalg.norm(w) + 1e-9)))
    best = np.array(best); i = int(np.argmax(best)); off = 0.0
    if 0 < i < len(best) - 1:
        y0, y1, y2 = best[i - 1], best[i], best[i + 1]; off = 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2 - 1e-12)
    return (i + off) / 1000 - reach, float(best[i])


def onset(mono, at, reach=0.06):
    """at 근처에서 소리가 가장 세게 새로 나는 때(초)와 그 세기.
    짧은 조각의 크기가 커지는 때로 찾으면 안 된다. 낮은 음은 한 번 떠는 데 0.01초가 넘게 걸려서, 떨림의 마루를 새 소리로 잘못 잡는다."""
    N, H = 512, SR // 1000
    lo = int((at - reach) * SR) - N // 2 - 4 * H
    e = flux(mono[lo:lo + int(2 * reach * SR) + N + 4 * H])
    i = int(np.argmax(e))
    return (lo + (i + 4) * H + N / 2) / SR, float(e[i])


def hits(mono, at, reach=0.5, top=6):
    """at 주변에서 소리가 새로 나는 센 자리들. (at 에서 떨어진 초, 세기)"""
    e = flux(mono[int((at - reach) * SR):int((at + reach) * SR)])
    pk = [i for i in range(2, len(e) - 2) if e[i] >= e[i - 1] and e[i] > e[i + 1] and e[i] > np.median(e) * 3]
    pk.sort(key=lambda i: -e[i])
    got = []
    for i in pk:
        if all(abs(i - g) > 40 for g in got): got.append(i)
        if len(got) >= top: break
    return ['%+.3f(%.0f)' % ((i + 8 + 2) / 1000 - reach, e[i]) for i in sorted(got)]


def save(path, x, fmt, tags=None):
    """소리를 파일로 쓴다. tags 에 원곡의 경로를 주면 그 파일의 태그를 옮겨 적는다"""
    args = ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-']
    if tags: args += ['-i', tags, '-map', '0:a', '-map_metadata', '1', '-id3v2_version', '3']
    else: args += ['-map_metadata', '-1']
    subprocess.run(args + fmt + [path], input=np.ascontiguousarray(x, dtype=np.float32).tobytes(), check=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    rows = []
    for name, t in TRACKS.items():
        src = os.path.join(SRC, t['src'])
        if not os.path.exists(src):
            print('원곡이 없습니다: ' + src); sys.exit(1)
        x = load(src); mono = x.mean(axis=1)
        L0 = t['beat'] * t['beats']
        d, fit = lag(mono, t['at'], L0)
        on, rise = onset(mono, t['at'])
        s = int(round((on - LEADIN) * SR)); Ln = int(round((L0 + d) * SR)); X = int(FADE * SR); Pn = int(PAD * SR)
        loop = x[s:s + Ln].copy()
        w = ((np.arange(X) + 0.5) / X)[:, None]
        loop[Ln - X:] = x[s + Ln - X:s + Ln] * np.cos(w * np.pi / 2) + x[s - X:s] * np.sin(w * np.pi / 2)
        out = np.concatenate([loop[Ln - Pn:], loop, loop[:Pn]])
        rms = db(np.sqrt(np.mean(loop ** 2))); top = db(np.abs(loop).max())
        path = os.path.join(OUT, name + '.mp3')
        save(path, out, ['-c:a', 'libmp3lame', '-b:a', '%dk' % KBPS, '-ar', str(SR), '-ac', '2'], tags=os.path.join(SRC, t['src']))
        log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-vn', '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
        lufs = float(log.rsplit('I:', 1)[1].split('LUFS')[0])
        vol = 10 ** ((t['loud'] - lufs) / 20)
        # 이음매를 귀로 들어 볼 수 있게, 구간의 끝 8초와 처음 8초를 이어 붙인 것을 따로 둔다
        save(os.path.join(SRC, name + '-seam.wav'), np.concatenate([loop[Ln - 8 * SR:], loop[:8 * SR]]), ['-c:a', 'pcm_s16le'])
        # 다시 풀어서 확인한다
        dec = load(path).mean(axis=1); ref = out.mean(axis=1)
        c0 = len(ref) // 2; chunk = ref[c0:c0 + SR]
        shifts = range(-3000, 3001)
        cc = [float(chunk @ dec[c0 + k:c0 + k + SR]) if 0 <= c0 + k and c0 + k + SR <= len(dec) else -1e9 for k in shifts]
        off = shifts[int(np.argmax(cc))]
        W = SR // 4; seams = []
        for e in (0, int(0.034 * SR), -int(0.034 * SR)):
            p = off + Pn + e
            joined = np.concatenate([dec[p + Ln - W:p + Ln], dec[p:p + W]])
            want = np.concatenate([ref[Pn + e + Ln - W:Pn + e + Ln], ref[Pn + e:Pn + e + W]])
            err = joined - want
            near = np.sqrt(np.mean(err[W - SR // 200:W + SR // 200] ** 2)); far = np.sqrt(np.mean(err ** 2))
            step = abs(joined[W] - joined[W - 1]); usual = np.percentile(np.abs(np.diff(joined)), 99)
            seams.append('%+.0fms: 이음매 %.1fdB, 주변 %.1fdB, 한 표본 사이의 차이 %.4f(주변의 큰 값 %.4f)' % (e / SR * 1000, db(near), db(far), step, usual))
        kind = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', path], capture_output=True, text=True).stdout.split()
        note = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format_tags=title,comment', '-of', 'default=nw=1:nk=1', path], capture_output=True, text=True, encoding='utf-8').stdout.split('\n')
        A = s / SR; L = Ln / SR
        print('[%s] 시작 %.3f초, 길이 %.5f초(%d박), 끝 %.3f초' % (name, A, L, t['beats'], A + L))
        print('  간격을 %+.1fms 다듬음(겹치는 정도 %.2f), 첫 박을 치는 소리 %.3f초(세기 %.0f)' % (d * 1000, fit, on, rise))
        print('  시작 주변의 센 소리: ' + ' '.join(hits(mono, on)))
        print('  끝 주변의 센 소리:   ' + ' '.join(hits(mono, on + L)))
        blocks = np.concatenate([loop[Ln - SR:], loop[:SR]]).reshape(8, SR // 4, 2)
        print('  이음매 앞 1초와 뒤 1초의 크기(0.25초마다 dB): ' + ' '.join('%.1f' % db(np.sqrt(np.mean(b ** 2))) for b in blocks))
        print('  구간의 크기 %.1fdB(%.1f LUFS), 가장 큰 값 %.1fdBFS, 트는 크기 %.3f (스피커 앞에서 %.1f LUFS, %.1fdB)' % (rms, lufs, top, vol, t['loud'], rms + 20 * np.log10(vol)))
        print('  파일 %dKB, %.2f초, 들어 있는 것 %s, 풀었을 때 %d표본 밀림' % (os.path.getsize(path) // 1024, len(out) / SR, '+'.join(kind), off))
        print('  옮겨 적은 태그: ' + ' / '.join(x.strip() for x in note if x.strip()))
        for line in seams: print('  ' + line)
        rows.append("  %s: { url: 'assets/music/%s.mp3', lead: %s, len: %s, vol: %.3f, keep: %s }," % (name, name, ('%.5f' % PAD).rstrip('0').rstrip('.'), ('%.5f' % L).rstrip('0').rstrip('.'), vol, 'true' if t['keep'] else 'false'))
    js = ['// @ts-check', '// 자동으로 만든 파일이다. scripts/music.py 가 쓴다. 손으로 고치지 않는다.', '',
          '/**', ' * 배경음악. url 은 파일, lead 는 파일에서 되풀이 구간이 시작하는 때(초), len 은 그 구간의 길이(초),',
          ' * vol 은 트는 크기, keep 은 다시 틀 때 멈춘 자리에서 잇는지(아니면 처음부터 튼다)', ' * @type {Record<string, { url: string, lead: number, len: number, vol: number, keep: boolean }>}', ' */',
          'export const MUSIC = {'] + rows + ['};', '', '/** 음악을 풀어 둘 때의 표본 수(1초에). 메모리를 아끼려고 파일과 같은 값으로 낮게 잡는다 */', 'export const MUSIC_RATE = %d;' % SR, '']
    with open(MAP, 'w', encoding='utf-8', newline='\n') as f: f.write('\n'.join(js))


if __name__ == '__main__':
    main()
