# 곡에서 되풀이해 틀기 좋은 구간을 찾는다.   python -I -X utf8 loops.py <곡 파일> [--len 40 100] [--top 8]
# 곡의 어느 두 곳(A와 B)이 같은 가락인지를 음의 높이(12음)로 비교한다. B에서 A로 돌아가도 이어서 들리려면 A 뒤와 B 뒤가 같은 가락이어야 한다.
# 먼저 5초마다 곡의 생김새(크기, 높이 띠별 몫, 소리가 새로 나는 횟수)를 적고, 이어서 후보를 점수순으로 적는다.
import argparse
import subprocess
import sys
import numpy as np

SR = 22050
N, HOP = 4096, 1024


def load(path, sr=SR, ch=1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vn', '-ac', str(ch), '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32)
    return x.reshape(-1, ch) if ch > 1 else x


def spec(x):
    n = 1 + (len(x) - N) // HOP
    idx = np.arange(N)[None, :] + HOP * np.arange(n)[:, None]
    return np.abs(np.fft.rfft(x[idx] * np.hanning(N)[None, :], axis=1)).astype(np.float32)


def features(x):
    m = spec(x)
    f = np.fft.rfftfreq(N, 1 / SR)
    ok = (f >= 55) & (f <= 4200)
    pc = np.round(12 * np.log2(np.maximum(f, 1) / 440.0)).astype(int) % 12
    ch = np.stack([(m[:, ok & (pc == k)] ** 2).sum(axis=1) for k in range(12)], axis=1)
    ch = np.log1p(ch * 50)
    ch /= np.linalg.norm(ch, axis=1, keepdims=True) + 1e-9
    lm = np.log1p(m * 20)
    flux = np.maximum(0, np.diff(lm, axis=0, prepend=lm[:1])).sum(axis=1)
    return m, f, ch.astype(np.float32), flux


def db(v):
    return 20 * np.log10(v + 1e-9)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('file'); ap.add_argument('--len', type=float, nargs=2, default=[40, 100]); ap.add_argument('--top', type=int, default=8)
    ap.add_argument('--win', type=float, default=6.0); ap.add_argument('--tail', type=float, default=6.0)
    a = ap.parse_args()
    x = load(a.file)
    dur = len(x) / SR
    m, f, ch, flux = features(x)
    fps = SR / HOP
    print('길이 %.1f초' % dur)
    print('5초마다: 시작, 크기(dB), 띠별 몫(%%) 200Hz 아래/200~800/800~3000/3000 위, 새로 나는 소리의 세기')
    p = m ** 2
    bands = [(0, 200), (200, 800), (800, 3000), (3000, 99999)]
    step = int(5 * fps)
    for i in range(0, len(m) - step + 1, step):
        seg = p[i:i + step]; tot = seg.sum() + 1e-9
        rms = np.sqrt(np.mean(x[i * HOP:(i + step) * HOP] ** 2))
        share = [100 * seg[:, (f >= lo) & (f < hi)].sum() / tot for lo, hi in bands]
        print('%5.0f  %6.1f  %3.0f %3.0f %3.0f %3.0f  %5.1f' % (i / fps, db(rms), *share, flux[i:i + step].mean()))
    # 두 곳이 같은 가락인 정도. A 뒤 win 초와 B 뒤 win 초를 같은 자리끼리 비교해 평균을 낸다
    S = ch @ ch.T
    W = int(a.win * fps)
    lo, hi = int(a.len[0] * fps), int(a.len[1] * fps)
    last = len(ch) - int(a.tail * fps) - W
    found = []
    for L in range(lo, hi):
        d = np.diagonal(S, L)
        if len(d) < W + 1: break
        c = np.concatenate([[0], np.cumsum(d)])
        sc = (c[W:] - c[:-W]) / W
        sc = sc[:max(0, last - L)]
        if len(sc) == 0: continue
        for A in np.argsort(sc)[-3:]:
            found.append((float(sc[A]), int(A), L))
    found.sort(reverse=True)
    kept = []
    for sc, A, L in found:
        if all(abs(A - A2) > 2 * fps or abs(L - L2) > 2 * fps for _, A2, L2 in kept):
            kept.append((sc, A, L))
        if len(kept) >= a.top: break
    print('후보: 점수, A(초), B(초), 길이(초), A 뒤와 B 뒤의 크기 차이(dB)')
    for sc, A, L in kept:
        ra = np.sqrt(np.mean(x[A * HOP:(A + W) * HOP] ** 2)); rb = np.sqrt(np.mean(x[(A + L) * HOP:(A + L + W) * HOP] ** 2))
        print('%.3f  %6.2f  %6.2f  %6.2f  %+.1f' % (sc, A / fps, (A + L) / fps, L / fps, db(rb) - db(ra)))


if __name__ == '__main__':
    main()
