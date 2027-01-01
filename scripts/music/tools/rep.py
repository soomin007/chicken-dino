# 곡의 어느 자리가 몇 초 뒤에 그대로 다시 나오는지를 찾는다.   python -I -X utf8 rep.py <곡 파일> --beat 0.4507 [--win 14.4] [--len 35 115] [--step 4] [--top 24]
# 음의 높이만 보면 화음이 단순한 곡에서는 어디나 비슷하게 나온다. 그래서 높이 띠 마흔여덟 개마다 "소리가 새로 나는 때"를 적어 두고,
# A에서 win 초 동안의 무늬가 L초 뒤의 무늬와 얼마나 겹치는지를 0.012초 단위로 밀어 가며 잰다. 같은 가락과 같은 박자라야 점수가 높다.
import argparse
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from loops import load, SR
from grid import mag

N, HOP = 1024, 256
FPS = SR / HOP


def onsets(x):
    m = mag(x, N, HOP); f = np.fft.rfftfreq(N, 1 / SR)
    edges = np.geomspace(80, 8000, 49)
    E = np.stack([(m[:, (f >= lo) & (f < hi)] ** 2).sum(axis=1) for lo, hi in zip(edges[:-1], edges[1:])], axis=1)
    lg = np.log1p(E * 100 / (np.median(E) + 1e-12))
    O = np.maximum(0, lg[2:] - lg[:-2])
    O = np.concatenate([np.zeros((2, O.shape[1]), dtype=O.dtype), O])
    return (O / (O.mean(axis=0, keepdims=True) + 1e-9)).astype(np.float32)


def scan(O, a0, wf, lo, hi):
    """a0 에서 wf 조각의 무늬가 lo~hi 조각 뒤의 무늬와 겹치는 정도"""
    T = O[a0:a0 + wf]
    n = len(O)
    size = 1 << int(np.ceil(np.log2(n + wf)))
    F = np.fft.rfft(O, size, axis=0)
    G = np.fft.rfft(T, size, axis=0)
    c = np.fft.irfft(F * np.conj(G), size, axis=0)[:n].sum(axis=1)      # c[p] = sum_t T[t] * O[p + t]
    e = np.concatenate([[0], np.cumsum((O ** 2).sum(axis=1))])
    p = np.arange(a0 + lo, min(a0 + hi, n - wf))
    if len(p) == 0: return np.zeros(0), p
    den = np.sqrt((T ** 2).sum() * (e[p + wf] - e[p]) + 1e-9)
    return c[p] / den, p - a0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('file'); ap.add_argument('--beat', type=float, required=True); ap.add_argument('--first', type=float, default=0.0)
    ap.add_argument('--win', type=float, default=14.4); ap.add_argument('--len', type=float, nargs=2, default=[35, 115])
    ap.add_argument('--step', type=float, default=4, help='A를 몇 박마다 옮겨 볼지'); ap.add_argument('--top', type=int, default=24)
    ap.add_argument('--at', type=float, nargs='*', default=None, help='이 자리들(초)만 자세히 본다')
    a = ap.parse_args()
    st = load(a.file, ch=2); x = ((st[:, 0] + st[:, 1]) / 2).astype(np.float32)
    O = onsets(x)
    wf = int(a.win * FPS); lo, hi = int(a.len[0] * FPS), int(a.len[1] * FPS)
    rows = []
    starts = a.at if a.at else np.arange(a.first, len(x) / SR - a.win - a.len[0], a.step * a.beat)
    for A in starts:
        a0 = int(round(A * FPS))
        sc, lag = scan(O, a0, wf, lo, hi)
        if len(sc) == 0: continue
        order = np.argsort(sc)[::-1]
        got = []
        for i in order:
            if all(abs(lag[i] - g) > 0.3 * FPS for g in got):
                got.append(lag[i])
                # 꼭대기를 포물선으로 다듬는다
                j = int(i); d = 0.0
                if 0 < j < len(sc) - 1:
                    y0, y1, y2 = sc[j - 1], sc[j], sc[j + 1]; d = 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2 - 1e-12)
                rows.append((float(sc[i]), float(A), (lag[i] + d) / FPS))
            if len(got) >= (8 if a.at else 2): break
    if a.at:
        for A in a.at:
            print('A = %.2f초' % A)
            for sc, A2, L in sorted([r for r in rows if r[1] == A], reverse=True):
                print('  %.3f  %7.3f초 뒤 (%.2f박)  B = %.2f' % (sc, L, L / a.beat, A + L))
        return
    rows.sort(reverse=True)
    print('점수, A(초), 길이(초), 박, B(초)')
    for sc, A, L in rows[:a.top]:
        print('%.3f  %6.2f  %7.3f  %7.2f  %6.2f' % (sc, A, L, L / a.beat, A + L))


if __name__ == '__main__':
    main()
