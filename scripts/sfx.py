# 효과음 묶음을 만든다.   python -I -X utf8 scripts/sfx.py [--from <원본 녹음 폴더>]
#
# 효과음은 남이 녹음해 CC0 로 내놓은 소리를 잘라 쓴다(출처는 docs/효과음-출처.md, 이 파일이 다시 쓴다).
# 아래 SOUNDS 표가 어느 녹음의 어느 자리를 어떻게 다듬어 쓰는지 정한다. 이 파일은 그 표대로
#   scripts/sfx/clips/   녹음에서 잘라 둔 토막(FLAC). 저장소에 넣어 두므로 원본 없이도 다시 만들 수 있다
#   game/assets/sfx.mp3  모든 효과음을 한 줄로 이은 파일. 게임은 이 파일 하나만 받는다
#   game/src/sfxmap.js   이름마다 파일의 어느 자리에 있는지 적은 자리표
# 를 만든다. 표에서 자르는 자리를 바꾸면 그 토막은 원본에서 다시 잘라야 하므로 --from 으로 원본 폴더를 준다.
# 원본은 저장소에 넣지 않는다. scripts/sfx/sources.tsv 에 번호마다 어느 모음의 어느 파일인지 적혀 있다.
import io
import json
import os
import subprocess
import sys
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CLIPS = os.path.join(HERE, 'sfx', 'clips')
SR = 44100
GAP = 0.1       # 묶음 안에서 소리와 소리 사이의 빈 시간
LOUD = -15      # 묶음에 담는 크기(dBFS). 소리마다 가장 큰 0.1초의 평균을 이 값에 맞춘다
MARK = 0.05     # 묶음 맨 앞의 표시음이 시작하는 때. 게임이 이것을 찾아서, 파일을 풀 때 앞에 덧붙은 빈 시간을 잰다


def L(src, start, dur, **o):
    """녹음 src 번의 start 초부터 dur 초. rate 빠르기(높이도 함께 바뀐다), gain dB, at 섞을 때 늦추는 시간, fi fo 앞뒤를 줄이는 시간, hp lp 거르는 높이(hp 를 적지 않으면 HP 표를 따른다), rev 거꾸로"""
    return dict(src=src, start=start, dur=dur, **o)


# 이름: dict(gap 다시 낼 수 있을 때까지의 사이, vol 게임에서 트는 크기, bend 낼 때마다 높이를 흔드는 폭, loud 묶음에 담는 크기 dBFS, takes 여러 가지 가운데 돌아가며 쓸 소리들)
# takes 의 하나하나는 겹쳐 섞을 토막들의 목록이다.
# 녹음마다 이 높이(Hz) 아래를 걸러 낸다. 오래된 녹음에는 웅웅거리는 소리와 바람 소리가 깔려 있는데, 쓰려는 소리보다 낮은 곳만 잘라 낸다.
# 쿵 하는 소리와 짐승의 울음은 낮은 소리가 몸통이라서 거의 그대로 둔다.
HP = {2: 800, 5: 60, 7: 120, 8: 200, 10: 300, 11: 350, 13: 1200, 14: 250, 15: 350, 16: 350, 17: 350, 18: 500, 19: 350, 20: 350, 23: 1800, 24: 1500, 26: 250,
      27: 80, 28: 80, 30: 60, 31: 80, 32: 200, 35: 500, 38: 200, 39: 300, 41: 300, 42: 300, 43: 300, 44: 100, 45: 200, 50: 150, 51: 60, 52: 200, 53: 300, 55: 150, 56: 50}
BELL = (41, 8.76)   # 유리 종 한 번. 높이는 솔(802Hz)이다. 빠르기를 바꿔서 다른 음으로 쓴다
DO, MI, SOL, DO2 = 0.667, 0.841, 1.0, 1.335


def bell(rate, dur, at=0.0, gain=0.0):
    return L(BELL[0], BELL[1], round(dur * rate, 3), rate=rate, at=at, gain=gain, fo=min(0.5, dur * 0.7))


SOUNDS = {
    # 단추
    'tap': dict(gap=0.03, vol=0.225, bend=0.03, takes=[[L(55, 6.923, 0.15)], [L(55, 7.15, 0.16)]]),
    'buy': dict(gap=0.1, vol=0.445, takes=[[bell(SOL, 0.45), bell(DO2, 1.0, at=0.11)]]),
    'bone': dict(gap=0.08, vol=0.33, bend=0.04, takes=[[L(53, 18.862, 0.26)], [L(53, 25.2, 0.22)], [L(53, 37.205, 0.2)]]),
    # 닭들
    'send': dict(gap=0.05, vol=0.247, bend=0.04, takes=[[L(15, 0.366, 0.42)], [L(17, 0.121, 0.4)], [L(20, 11.188, 0.32)], [L(15, 6.031, 0.4)]]),
    'peck': dict(gap=0.07, vol=0.286, bend=0.06, takes=[[L(31, 8.498, 0.15, rate=1.25)], [L(31, 9.977, 0.15, rate=1.25)], [L(31, 12.969, 0.15, rate=1.25)], [L(31, 24.481, 0.15, rate=1.25)]]),
    'tink': dict(gap=0.09, vol=0.28, bend=0.04, takes=[[L(43, 1.391, 0.42, fo=0.15)]]),
    'bite': dict(gap=0.1, vol=0.28, bend=0.05, takes=[[L(44, 2.401, 0.33)], [L(44, 4.88, 0.29)], [L(44, 7.937, 0.25)], [L(44, 12.024, 0.28)]]),
    'fall': dict(gap=0.08, vol=0.353, bend=0.05, takes=[[L(30, 2.579, 0.38)], [L(30, 1.876, 0.3)], [L(51, 0.031, 0.5, fo=0.1)]]),
    'egg': dict(gap=0.08, vol=0.35, bend=0.04, takes=[[L(45, 0.137, 0.26)]]),
    'lay': dict(gap=0.2, vol=0.353, bend=0.03, takes=[[L(15, 0.942, 0.25, gain=-3), L(45, 0.137, 0.26, at=0.19)]]),
    'hatch': dict(gap=0.05, vol=0.366, bend=0.03, takes=[[L(35, 41.239, 0.36), L(23, 3.141, 0.085, rate=0.8, at=0.2, gain=-2), L(23, 3.404, 0.09, rate=0.8, at=0.32, gain=-2)]]),
    'cheep': dict(gap=0.05, vol=0.225, bend=0.05, takes=[[L(23, 3.141, 0.085, rate=0.8), L(23, 3.404, 0.09, rate=0.8, at=0.12)], [L(23, 2.767, 0.085, rate=0.86), L(23, 3.404, 0.09, rate=0.86, at=0.11)], [L(23, 3.404, 0.09, rate=0.74), L(23, 3.141, 0.085, rate=0.74, at=0.13)]]),
    'crow': dict(gap=0.4, vol=0.5, takes=[[L(19, 0.447, 1.5, fo=0.4)]]),
    'ouch': dict(gap=0.2, vol=0.396, bend=0.03, takes=[[L(20, 3.336, 0.42)], [L(17, 5.307, 0.38)]]),
    'down': dict(gap=0.5, vol=0.55, takes=[[L(20, 12.635, 0.7), L(5, 4.63, 0.95, at=0.45, gain=-2)]]),
    'dash': dict(gap=0.2, vol=0.42, takes=[[L(11, 1.256, 1.12, fo=0.2), L(42, 3.291, 0.8, gain=-4, fo=0.25)]]),
    'stomp': dict(gap=0.1, vol=0.71, bend=0.04, takes=[[L(56, 0.691, 0.5, fo=0.2)], [L(56, 3.785, 0.5, fo=0.2)]]),
    'spin': dict(gap=0.1, vol=0.353, bend=0.05, takes=[[L(38, 1.63, 0.24)], [L(38, 18.243, 0.26)]]),
    'whip': dict(gap=0.12, vol=0.456, bend=0.04, takes=[[L(10, 3.223, 0.3, fo=0.08)], [L(10, 6.26, 0.3, fo=0.08)], [L(10, 12.164, 0.3, fo=0.08)]]),
    'rush': dict(gap=1, vol=0.73, takes=[[L(28, 0.554, 0.9, fo=0.3), L(18, 4.091, 2.1, at=0.25, gain=-3, fi=0.1, fo=0.5)]]),
    'grow': dict(gap=0.2, vol=0.42, takes=[[L(7, 5.857, 0.8, fo=0.35)]]),
    'worm': dict(gap=0.05, vol=0.29, bend=0.05, takes=[[L(8, 13.642, 0.24)], [L(8, 14.711, 0.16)], [L(8, 38.472, 0.12)]]),
    # 천적들
    'swipe': dict(gap=0.12, vol=0.45, bend=0.04, takes=[[L(38, 11.973, 0.22), L(31, 17.161, 0.2, at=0.1)]]),
    'grab': dict(gap=0.2, vol=0.348, takes=[[L(26, 11.703, 0.25, fi=0.02, fo=0.06)]]),
    'stolen': dict(gap=0.2, vol=0.392, takes=[[L(26, 21.17, 1, fo=0.2)]]),
    'gulp': dict(gap=0.2, vol=0.42, takes=[[L(8, 4.22, 0.34, rate=0.75, fi=0.02)]]),
    'coil': dict(gap=0.2, vol=0.32, takes=[[L(2, 15.854, 0.78, fi=0.03, fo=0.2)]]),
    'munch': dict(gap=0.12, vol=0.317, bend=0.05, takes=[[L(39, 0.118, 0.22)], [L(39, 5.603, 0.13)], [L(39, 6.82, 0.14)], [L(39, 7.421, 0.15)]]),
    'sack': dict(gap=0.2, vol=0.4, takes=[[L(52, 0.042, 0.26)]]),
    'coop': dict(gap=0.12, vol=0.362, bend=0.04, takes=[[L(27, 12.551, 0.2)], [L(27, 13.195, 0.19)], [L(27, 15.017, 0.3)], [L(27, 16.156, 0.3)]]),
    'den': dict(gap=0.1, vol=0.333, bend=0.05, takes=[[L(50, 0.1, 0.18)], [L(50, 2.891, 0.12)], [L(50, 3.217, 0.14)], [L(50, 4.456, 0.18)]]),
    # 싸움이 끝났을 때. 결과가 뜨는 때에 맞춰 조금 늦게 나온다
    'win': dict(gap=1, vol=0.5, takes=[[bell(DO, 0.3, at=0.6), bell(MI, 0.3, at=0.73), bell(SOL, 0.3, at=0.86), bell(DO2, 0.9, at=0.99), L(19, 0.447, 1.98, rate=1.06, at=1.15, gain=2)]]),
    'lose': dict(gap=1, vol=0.5, takes=[[L(26, 30.211, 1.45, at=0.3, fi=0.03, fo=0.1), L(30, 2.579, 0.38, at=1.75, gain=-2)]]),
    # 처음 이야기
    'sneak': dict(gap=0.05, vol=0.264, takes=[[L(32, 13.245, 0.22, rate=0.7)], [L(32, 20.364, 0.22, rate=0.56)]]),
    'night': dict(gap=1, vol=0.355, takes=[[L(24, 3.243, 2.9, fi=0.3, fo=0.8, gain=-7), L(14, 2.599, 2.5, at=0.3, fi=0.03, fo=0.4)]]),
    'dawn': dict(gap=1, vol=0.365, takes=[[L(13, 2.614, 1.9, fi=0.15, fo=0.6)]]),
    'loom': dict(gap=1, vol=0.38, takes=[[L(47, 0.678, 0.78, fi=0.1, fo=0.25), L(49, 20.573, 1.1, fi=0.2, fo=0.4, gain=-3)]]),
    'roar': dict(gap=1, vol=1.0, loud=-11, takes=[[L(48, 3.755, 1.5, fi=0.002, fo=0.5), L(47, 1.856, 1.75, fi=0.03, fo=0.5, gain=-2)]]),
    'slam': dict(gap=1, vol=0.9, loud=-11, takes=[[L(56, 2.223, 0.62, fi=0.001, fo=0.3)]]),
    'fanfare': dict(gap=1, vol=0.45, takes=[[bell(0.5, 0.25), bell(DO, 0.25, at=0.1), bell(MI, 0.25, at=0.2), bell(SOL, 0.25, at=0.3), bell(DO2, 1.2, at=0.4)]]),
}

SOURCES = {}
with io.open(os.path.join(HERE, 'sfx', 'sources.tsv'), encoding='utf-8') as f:
    for line in f:
        no, item, name = line.rstrip('\n').split('\t')
        SOURCES[int(no)] = (item, name)


def clip_path(src, start, dur):
    return os.path.join(CLIPS, f'{src:02d}-{round(start * 1000):06d}-{round(dur * 1000):05d}.flac')


def clip(src, start, dur, origin):
    """원본에서 잘라 둔 토막의 경로. 없으면 원본에서 자른다."""
    p = clip_path(src, start, dur)
    if not os.path.exists(p):
        if not origin:
            sys.exit(f'토막이 없습니다: {os.path.basename(p)}. --from 으로 원본 폴더를 주세요 (scripts/sfx/sources.tsv 의 {src}번)')
        raw = os.path.join(origin, f'{src:02d}.flac')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{start:.3f}', '-t', f'{dur:.3f}', '-i', raw, '-ac', '1', '-ar', str(SR), '-sample_fmt', 's16', p], check=True)
    return p


def render(layer, origin):
    p = clip(layer['src'], layer['start'], layer['dur'], origin)
    af = []
    rate = layer.get('rate', 1)
    if rate != 1:
        af += [f'asetrate={SR * rate:.0f}', f'aresample={SR}']
    hp = layer.get('hp', HP.get(layer['src']))
    if hp:
        af += [f'highpass=f={hp}'] * 2
    if layer.get('lp'):
        af.append(f"lowpass=f={layer['lp']}")
    if layer.get('rev'):
        af.append('areverse')
    cmd = ['ffmpeg', '-v', 'error', '-i', p] + (['-af', ','.join(af)] if af else []) + ['-ac', '1', '-ar', str(SR), '-f', 'f32le', '-']
    x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, dtype=np.float32).astype(np.float64)
    fi, fo = int(layer.get('fi', 0.004) * SR), int(layer.get('fo', 0.03) * SR)
    fi, fo = min(fi, len(x) // 2), min(fo, len(x) // 2)
    if fi:
        x[:fi] *= np.linspace(0, 1, fi)
    if fo:
        x[-fo:] *= np.linspace(1, 0, fo) ** 2
    return x * 10 ** (layer.get('gain', 0) / 20)


def take(layers, origin):
    """토막들을 겹쳐 섞은 소리 하나. 크기는 아직 맞추지 않았다."""
    parts = [(int(l.get('at', 0) * SR), render(l, origin)) for l in layers]
    n = max(at + len(x) for at, x in parts)
    mix = np.zeros(n)
    for at, x in parts:
        mix[at:at + len(x)] += x
    return mix


def loudest(x, win=0.1):
    """가장 큰 0.1초의 평균 크기. 짧게 튀는 소리와 길게 이어지는 소리를 같은 자로 잰다."""
    n = min(len(x), int(win * SR))
    c = np.concatenate([[0.0], np.cumsum(x ** 2)])
    return float(np.sqrt(np.max(c[n:] - c[:-n]) / n)) if n else 0.0


def level(takes, loud_db):
    """돌려 쓰는 소리들을 모두 같은 크기로 맞춘다. 가장 큰 값이 넘치는 소리가 하나라도 있으면 그 소리가 낼 수 있는 크기로 모두 낮추고,
    낮춘 만큼(dB)을 함께 돌려준다. 게임에서는 그만큼 키워서 튼다."""
    reach = min([loud_db] + [20 * np.log10(loudest(x) * 0.89 / float(np.max(np.abs(x)))) for x in takes])
    return [x * (10 ** (reach / 20) / loudest(x)) for x in takes], loud_db - reach


def main():
    origin = sys.argv[sys.argv.index('--from') + 1] if '--from' in sys.argv else None
    os.makedirs(CLIPS, exist_ok=True)
    out = [np.zeros(int(MARK * SR)), 0.5 * np.sin(2 * np.pi * 1000 * np.arange(int(0.005 * SR)) / SR), np.zeros(int(0.3 * SR))]
    at = sum(len(x) for x in out)
    table, used, rows = {}, set(), []
    for name, s in SOUNDS.items():
        spots = []
        mixes, short = level([take(layers, origin) for layers in s['takes']], s.get('loud', LOUD))
        for layers, x in zip(s['takes'], mixes):
            spots.append([round(at / SR, 4), round(len(x) / SR, 4)])
            out += [x, np.zeros(int(GAP * SR))]
            at += len(x) + int(GAP * SR)
            for l in layers:
                used.add(clip_path(l['src'], l['start'], l['dur']))
                rows.append((name, l['src'], l['start'], l['dur'], l.get('rate', 1)))
        table[name] = [s.get('gap', 0.1), round(s.get('vol', 0.5) * 10 ** (short / 20), 3), s.get('bend', 0), spots]
    pcm = np.concatenate(out)
    wav = os.path.join(HERE, 'out', 'sfx.wav')
    os.makedirs(os.path.dirname(wav), exist_ok=True)
    with wave.open(wav, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(pcm, -1, 1) * 32767).astype('<i2').tobytes())
    mp3 = os.path.join(ROOT, 'game', 'assets', 'sfx.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-vn', '-c:a', 'libmp3lame', '-b:a', '96k', '-ac', '1', '-ar', str(SR), '-map_metadata', '-1', mp3], check=True)
    lines = ['// @ts-check', '// 자동: python scripts/sfx.py 가 만든다. 손으로 고치지 않는다.',
             '// 효과음은 모두 assets/sfx.mp3 한 파일에 한 줄로 이어져 있다. 이름마다 그 파일의 어느 자리에 있는지 적는다.', '',
             "export const SFX_URL = 'assets/sfx.mp3';",
             '/** 파일 맨 앞의 표시음이 시작하는 때(초). 풀어 낸 소리에서 이 표시음이 더 늦게 나오면 그만큼 자리를 늦춰 읽는다 */',
             f'export const MARK = {MARK};', '',
             '/** @type {Record<string, [number, number, number, [number, number][]]>} 이름마다 [다시 낼 수 있을 때까지의 사이(초), 크기, 높이를 흔드는 폭, [시작, 길이](초) 여러 개] */',
             'export const SFX = {']
    for name, t in table.items():
        lines.append(f'  {name}: {json.dumps(t)},')
    lines += ['};', '']
    io.open(os.path.join(ROOT, 'game', 'src', 'sfxmap.js'), 'w', encoding='utf-8', newline='\n').write('\n'.join(lines))
    # 쓰지 않게 된 토막은 지운다
    for f in os.listdir(CLIPS):
        if os.path.join(CLIPS, f) not in used:
            os.remove(os.path.join(CLIPS, f))
    credits(rows)
    size = os.path.getsize(mp3)
    print(f'효과음 {len(table)}가지, 소리 {sum(len(t[3]) for t in table.values())}개, 길이 {len(pcm) / SR:.1f}초, {size / 1024:.0f}KB, 토막 {len(used)}개')


ITEM_NAME = {'Red_Library': 'Red Library', 'GOLD_TAPE': 'Gold Tape', 'SSE_Library': 'SSE Library'}


def credits(rows):
    """어느 소리가 어느 녹음에서 왔는지를 docs/효과음-출처.md 의 표로 쓴다."""
    path = os.path.join(ROOT, 'docs', '효과음-출처.md')
    head = io.open(path, encoding='utf-8').read().split('<!-- 자동 -->')[0] if os.path.exists(path) else '# 효과음의 출처\n\n'
    by = {}
    for name, src, start, dur, rate in rows:
        by.setdefault((name, src), []).append(f'{start:g}초' + (f'(빠르기 {rate:g}배)' if rate != 1 else ''))
    lines = ['<!-- 자동 -->', '', '| 게임의 소리 | 원본 녹음 | 모음 | 자른 자리 |', '|---|---|---|---|']
    for (name, src), spots in by.items():
        item, file = SOURCES[src]
        title = os.path.basename(file).rsplit('.', 1)[0].replace('_CS_USC', '').replace('_CHS_USC', '').replace('|', ',')
        lines.append(f'| `{name}` | {title} | [{item}](https://archive.org/details/{item}) | {", ".join(dict.fromkeys(spots))} |')
    io.open(path, 'w', encoding='utf-8', newline='\n').write(head + '\n'.join(lines) + '\n')


if __name__ == '__main__':
    main()
