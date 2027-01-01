# 곡이 어디서 달라지는지를 박 단위로 찾는다.   python -I -X utf8 parts.py <곡 파일> --beat 0.4507 --first 0.188 [--span 8] [--top 14]
# 박마다 앞 span 박과 뒤 span 박의 소리 빛깔(높이 띠 여덟의 크기)을 비교한다. 차이가 큰 박이 구간의 경계다.
# 이어서 두 박마다의 크기와 띠별 몫을 적는다(--table 을 주면).
import argparse
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from loops import load, db, SR
from grid import beats

ap = argparse.ArgumentParser()
ap.add_argument('file'); ap.add_argument('--beat', type=float, required=True); ap.add_argument('--first', type=float, default=0.0)
ap.add_argument('--span', type=int, default=8); ap.add_argument('--top', type=int, default=14); ap.add_argument('--table', type=float, nargs=2, default=None)
a = ap.parse_args()
st = load(a.file, ch=2); x = ((st[:, 0] + st[:, 1]) / 2).astype(np.float32)
C, B = beats(x, a.beat, a.first)
K = len(B); n = a.span
nov = np.zeros(K)
for k in range(n, K - n):
    nov[k] = np.abs(B[k - n:k].mean(axis=0) - B[k:k + n].mean(axis=0)).mean() + 6 * (1 - float(C[k - n:k].mean(axis=0) @ C[k:k + n].mean(axis=0)) / (np.linalg.norm(C[k - n:k].mean(axis=0)) * np.linalg.norm(C[k:k + n].mean(axis=0)) + 1e-9))
pk = [k for k in range(1, K - 1) if nov[k] >= nov[k - 1] and nov[k] > nov[k + 1]]
pk.sort(key=lambda k: -nov[k])
got = []
for k in pk:
    if all(abs(k - g) >= n for g in got): got.append(k)
    if len(got) >= a.top: break
print('달라지는 자리(센 것부터): 박 번호, 때(초), 세기')
print('  ' + '  '.join('%d: %.2f (%.1f)' % (k, a.first + k * a.beat, nov[k]) for k in got))
print('때 순서: ' + ' '.join('%.2f' % (a.first + k * a.beat) for k in sorted(got)))
if a.table:
    print('두 박마다: 때(초), 박 번호, 크기(dB), 200Hz 아래/200~800/800~3200/3200 위 몫(%)')
    for k in range(0, K - 1, 2):
        t = a.first + k * a.beat
        if t < a.table[0] or t > a.table[1]: continue
        lin = 10 ** (B[k:k + 2] / 10); tl = lin.sum()
        rms = np.sqrt(np.mean(x[int(t * SR):int((t + 2 * a.beat) * SR)] ** 2))
        print('%7.2f %4d  %6.1f  %3.0f %3.0f %3.0f %3.0f' % (t, k, db(rms), 100 * lin[:, :2].sum() / tl, 100 * lin[:, 2:4].sum() / tl, 100 * lin[:, 4:6].sum() / tl, 100 * lin[:, 6:].sum() / tl))
