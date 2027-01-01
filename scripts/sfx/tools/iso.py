# 녹음에서 앞뒤가 조용해서 따로 떼어 쓰기 좋은 소리를 찾는다.   python -I -X utf8 iso.py <파일> [--thr -24] [--gap 70] [--dur 0.05 0.6] [--top 8]
# 토막마다: 시작+길이, 가장 큰 값, 가장 큰 0.1초, 앞 80ms, 뒤 80ms, 무게중심
import argparse, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from events import load, SR, db, events
ap = argparse.ArgumentParser(); ap.add_argument('files', nargs='+'); ap.add_argument('--thr', type=float, default=-24); ap.add_argument('--gap', type=float, default=70)
ap.add_argument('--dur', type=float, nargs=2, default=[0.05, 0.6]); ap.add_argument('--top', type=int, default=8); ap.add_argument('--cen', type=float, nargs=2, default=[0, 99999])
a = ap.parse_args()
def rms(x): return db(float(np.sqrt(np.mean(x.astype(np.float64) ** 2)))) if len(x) else -120
for path in a.files:
    x = load(path); ev, peak, floor = events(x, a.thr, a.gap, 20); rows = []
    for s, d, p, r, c, t in ev:
        if not (a.dur[0] <= d <= a.dur[1] and a.cen[0] <= c <= a.cen[1]): continue
        i, j = int(s * SR), int((s + d) * SR); n = min(j - i, SR // 10); seg = x[i:j].astype(np.float64)
        cs = np.concatenate([[0.0], np.cumsum(seg ** 2)]); loud = db(float(np.sqrt(np.max(cs[n:] - cs[:-n]) / n)))
        pre, post = rms(x[max(0, i - int(.09 * SR)):max(0, i - int(.01 * SR))]), rms(x[j + int(.01 * SR):j + int(.09 * SR)])
        rows.append((loud - max(pre, post), s, d, p, loud, pre, post, c))
    rows = sorted(sorted(rows, reverse=True)[:a.top], key=lambda r: r[1])
    print(f'== {os.path.basename(path)[:-5]} {len(x) / SR:.1f}초 바닥 {db(floor):.0f}: ' + ' | '.join(f'{s:.3f}+{d:.2f} {p:.0f}/{l:.0f} 앞{pre:.0f} 뒤{post:.0f} {c:.0f}Hz' for _, s, d, p, l, pre, post, c in rows))
