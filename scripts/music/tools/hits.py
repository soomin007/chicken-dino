# 곡의 한 대목에서 소리가 새로 나는 때를 하나하나 적는다.   python -I -X utf8 hits.py <곡 파일> <시작 초> <끝 초> [--beat 0.4507 --first 0.188]
# 때마다 낮은 소리(200Hz 아래), 가운데(200~2000Hz), 높은 소리(2000Hz 위)가 얼마나 새로 났는지를 함께 적는다.
# --beat 와 --first 를 주면 그 박자 격자에서 몇째 박의 어디쯤인지도 적는다(0.00 이 박의 머리, 0.50 이 박의 가운데).
import argparse
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from loops import load

SR = 32000
ap = argparse.ArgumentParser()
ap.add_argument('file'); ap.add_argument('lo', type=float); ap.add_argument('hi', type=float)
ap.add_argument('--beat', type=float, default=0); ap.add_argument('--first', type=float, default=0); ap.add_argument('--min', type=float, default=2.5)
a = ap.parse_args()
st = load(a.file, sr=SR, ch=2); x = ((st[:, 0] + st[:, 1]) / 2).astype(np.float32)
N, H = 512, 32
seg = x[int(a.lo * SR):int(a.hi * SR) + N]
k = 1 + (len(seg) - N) // H
idx = np.arange(N)[None, :] + H * np.arange(k)[:, None]
lg = np.log1p(np.abs(np.fft.rfft(seg[idx] * np.hanning(N)[None, :], axis=1)) * 50)
f = np.fft.rfftfreq(N, 1 / SR)
d = np.maximum(0, lg[4:] - lg[:-4])
bands = [d[:, f < 200].sum(axis=1), d[:, (f >= 200) & (f < 2000)].sum(axis=1), d[:, f >= 2000].sum(axis=1)]
e = d.sum(axis=1)
med = np.median(e)
pk = [i for i in range(3, len(e) - 3) if e[i] == e[i - 3:i + 4].max() and e[i] > med * a.min]
kept = []
for i in sorted(pk, key=lambda i: -e[i]):
    if all(abs(i - g) > 35 for g in kept): kept.append(i)
print('때(초)   세기  낮은/가운데/높은' + ('   박(몇째, 어디쯤)' if a.beat else ''))
for i in sorted(kept):
    t = a.lo + (i + 4) * H / SR + N / 2 / SR
    line = '%7.3f  %4.0f  %3.0f %3.0f %3.0f' % (t, e[i], bands[0][i], bands[1][i], bands[2][i])
    if a.beat:
        b = (t - a.first) / a.beat
        line += '   %4d %.2f' % (int(np.floor(b + 0.02)), (b + 0.02) % 1 - 0.02)
    print(line)
