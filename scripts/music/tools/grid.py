# 곡의 박자 격자와 되풀이 구조를 적는다.   python -I -X utf8 grid.py <곡 파일> [--bpm 96] [--len 40 110] [--win 32] [--down 0]
# 1) 박자 한 번의 길이와 첫 박의 때를 찾고, 곡이 끝날 때까지 그 격자에서 벗어나지 않는지 본다.
# 2) 박마다 음의 높이(12음)와 소리 빛깔(높이 띠 여덟의 크기)을 모아, 몇 박 뒤에 같은 가락이 다시 나오는지 찾는다.
# 3) 네 마디씩 묶어 곡의 생김새를 적는다.
import argparse
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from loops import load, db, SR


def mag(x, n, hop):
    k = 1 + (len(x) - n) // hop
    w = np.hanning(n).astype(np.float32)
    out = np.empty((k, n // 2 + 1), dtype=np.float32)
    for i in range(0, k, 1024):
        j = min(i + 1024, k)
        idx = np.arange(n)[None, :] + hop * np.arange(i, j)[:, None]
        out[i:j] = np.abs(np.fft.rfft(x[idx] * w, axis=1))
    return out


def flux(m):
    lm = np.log1p(m * 20)
    return np.maximum(0, np.diff(lm, axis=0, prepend=lm[:1])).sum(axis=1)


def acorr(e):
    e = e - e.mean()
    n = 1 << int(np.ceil(np.log2(2 * len(e))))
    F = np.fft.rfft(e, n)
    return np.fft.irfft(F * np.conj(F))[:len(e)] / np.arange(len(e), 0, -1)


def peak(a, c, w):
    lo, hi = max(1, int(round(c - w))), min(len(a) - 1, int(round(c + w)) + 1)
    k = lo + int(np.argmax(a[lo:hi]))
    y0, y1, y2 = a[k - 1], a[k], a[k + 1]
    return k + 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2 - 1e-12)


def fold(e, T, lo=0, hi=None, bins=240):
    hi = len(e) if hi is None else hi
    t = np.arange(lo, hi)
    b = ((t % T) / T * bins).astype(int) % bins
    h = np.bincount(b, weights=e[lo:hi], minlength=bins) / np.maximum(1, np.bincount(b, minlength=bins))
    h = (np.roll(h, 1) + h + np.roll(h, -1)) / 3
    return int(np.argmax(h)) / bins * T


def grid(x, bpm=0):
    """박자 한 번의 길이(초), 첫 박의 때(초), 20초마다 격자에서 벗어난 정도(ms)"""
    HOP = 128; fps = SR / HOP
    m = mag(x, 1024, HOP)
    e = flux(m)
    a = acorr(e)
    if bpm: T = 60 / bpm * fps
    else:
        lo, hi = int(0.33 * fps), int(0.75 * fps)
        T = lo + int(np.argmax(a[lo:hi]))
    T = peak(a, T, T * 0.08)
    for k in (4, 16, 64, 128):
        if k * T + 10 < len(a) * 0.8: T = peak(a, k * T, min(T * 0.3, k * T * 0.01 + 2)) / k
    phi = fold(e, T)
    drift = []
    step = int(20 * fps)
    for lo in range(0, len(e) - step + 1, step):
        d = fold(e, T, lo, lo + step) - phi
        drift.append(((d + T / 2) % T - T / 2) / fps * 1000)
    return T / fps, (phi * HOP + 512) / SR, drift, e, fps


def beats(x, T, phi):
    """박마다의 음 높이(12음), 띠 여덟의 크기(dB), 전체 크기(dB)"""
    N, HOP = 4096, 512
    m = mag(x, N, HOP); f = np.fft.rfftfreq(N, 1 / SR); P = m ** 2
    ok = (f >= 55) & (f <= 4200)
    pc = np.round(12 * np.log2(np.maximum(f, 1) / 440.0)).astype(int) % 12
    ch = np.stack([P[:, ok & (pc == k)].sum(axis=1) for k in range(12)], axis=1)
    edges = [0, 100, 200, 400, 800, 1600, 3200, 6400, 11026]
    bd = np.stack([P[:, (f >= lo) & (f < hi)].sum(axis=1) for lo, hi in zip(edges[:-1], edges[1:])], axis=1)
    tc = (np.arange(len(m)) * HOP + N / 2) / SR
    bi = np.floor((tc - phi) / T).astype(int)
    K = int(bi.max())
    keep = bi >= 0
    cnt = np.maximum(1, np.bincount(bi[keep], minlength=K + 1))[:, None]
    C = np.stack([np.bincount(bi[keep], weights=ch[keep, k], minlength=K + 1) for k in range(12)], axis=1) / cnt
    B = np.stack([np.bincount(bi[keep], weights=bd[keep, k], minlength=K + 1) for k in range(8)], axis=1) / cnt
    C = np.log1p(C * 50 / (np.median(C.sum(axis=1)) + 1e-9)); C /= np.linalg.norm(C, axis=1, keepdims=True) + 1e-9
    return C[:K], 10 * np.log10(B[:K] + 1e-9)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('file'); ap.add_argument('--bpm', type=float, default=0); ap.add_argument('--len', type=float, nargs=2, default=[40, 110])
    ap.add_argument('--win', type=int, default=32); ap.add_argument('--top', type=int, default=12); ap.add_argument('--down', type=int, default=-1)
    ap.add_argument('--bar', type=int, default=4)
    a = ap.parse_args()
    st = load(a.file, ch=2)
    mid, side = (st[:, 0] + st[:, 1]) / 2, (st[:, 0] - st[:, 1]) / 2
    print('좌우: 가운데 %.1fdB, 옆 %.1fdB' % (db(np.sqrt(np.mean(mid ** 2))), db(np.sqrt(np.mean(side ** 2)))))
    x = mid.astype(np.float32)
    T, phi, drift, e, fps = grid(x, a.bpm)
    print('박자 한 번 %.5f초(1분에 %.2f번), 첫 박 %.3f초' % (T, 60 / T, phi))
    print('20초마다 격자에서 벗어난 정도(ms): ' + ' '.join('%+.0f' % d for d in drift))
    C, B = beats(x, T, phi)
    K = len(C)
    S = C @ C.T
    # 마디의 첫 박: 낮은 소리가 새로 나는 세기와, 앞 박과 음이 달라진 정도를 박의 번호(0~7)마다 모은다
    m = mag(x, 1024, 128); f = np.fft.rfftfreq(1024, 1 / SR); eb = flux(m[:, f < 200]); del m
    bt = phi + T * np.arange(K)
    fi = ((bt * SR - 512) / 128).astype(int)
    low = np.array([eb[max(0, i - 7):i + 8].max() if i + 8 < len(eb) else 0 for i in fi])
    nov = np.array([0] + [1 - S[k - 1, k] for k in range(1, K)])
    print('박의 번호(8로 나눈 나머지)마다: 낮은 소리의 세기 / 음이 달라진 정도')
    print('  ' + '  '.join('%d: %.0f / %.3f' % (r, low[r::8].mean(), nov[r::8].mean()) for r in range(8)))
    down = a.down if a.down >= 0 else int(np.argmax([low[r::a.bar].mean() for r in range(a.bar)]))
    print('마디의 첫 박으로 본 번호: %d (첫 마디는 %.3f초에 시작)' % (down, bt[down]))
    rms = np.array([np.sqrt(np.mean(x[int(t * SR):int((t + T) * SR)] ** 2)) for t in bt])
    lead = 10 * np.log10((10 ** (B[:, 4:6] / 10)).sum(axis=1))      # 800~3200Hz
    tot = 10 * np.log10((10 ** (B / 10)).sum(axis=1))
    g = a.bar * 4
    print('네 마디마다: 시작(초), 마디, 크기(dB), 200Hz 아래 몫(%), 800~3200Hz 몫(%), 앞 묶음과 빛깔이 달라진 정도(dB)')
    prev = None
    for i in range(down, K - g + 1, g):
        seg = slice(i, i + g)
        lin = 10 ** (B[seg] / 10); tl = lin.sum()
        v = B[seg].mean(axis=0)
        ch = np.abs(v - prev).mean() if prev is not None else 0
        prev = v
        print('%6.2f  %3d  %6.1f  %3.0f  %3.0f  %4.1f' % (bt[i], (i - down) // a.bar, db(np.sqrt(np.mean(rms[seg] ** 2))), 100 * lin[:, :2].sum() / tl, 100 * lin[:, 4:6].sum() / tl, ch))
    # 되풀이: A에서 W박과 A+L에서 W박이 같은 가락인 정도
    W = a.win
    found = []
    for L in range(int(np.ceil(a.len[0] / T)), int(a.len[1] / T) + 1):
        d = np.diagonal(S, L)
        if len(d) < W: break
        c = np.concatenate([[0], np.cumsum(d)])
        sc = (c[W:] - c[:-W]) / W
        for A in np.argsort(sc)[-4:]: found.append((float(sc[A]), int(A), L))
    found.sort(reverse=True)
    kept = []
    for sc, A, L in found:
        if all(abs(A - A2) >= 8 or abs(L - L2) >= 2 for _, A2, L2 in kept): kept.append((sc, A, L))
        if len(kept) >= a.top: break
    print('되풀이 후보(%d박을 비교): 점수, A(초), B(초), 길이(초, 박, 마디), A가 마디의 몇째 박인지, 빛깔 차이(dB), 구간의 크기(dB), 800~3200Hz 몫(%%)' % W)
    for sc, A, L in kept:
        tim = np.abs(B[A:A + W] - B[A + L:A + L + W]).mean()
        lin = 10 ** (B[A:A + L] / 10)
        print('%.3f  %6.2f  %6.2f  %6.2f %3d %5.1f  %d  %4.1f  %6.1f  %3.0f' % (sc, bt[A], bt[A] + L * T, L * T, L, L / a.bar, (A - down) % a.bar, tim, db(np.sqrt(np.mean(rms[A:A + L] ** 2))), 100 * lin[:, 4:6].sum() / lin.sum()))


if __name__ == '__main__':
    main()
