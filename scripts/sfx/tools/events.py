# 녹음 파일에서 소리가 나는 토막을 찾아 적는다.   python -I events.py <파일> [문턱 dB=-26] [틈 ms=90] [가장 짧은 ms=25]
# 토막마다: 시작(초), 길이(초), 가장 큰 값(dBFS), 평균(dBFS), 소리의 무게 중심(Hz), 가장 큰 값까지 걸린 시간(ms)
import subprocess, sys
import numpy as np

SR = 22050


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def db(v):
    return 20 * np.log10(max(float(v), 1e-7))


def events(x, thr_db=-26.0, gap_ms=90, min_ms=25):
    hop = int(SR * 0.005)
    n = len(x) // hop
    env = np.sqrt(np.mean(x[:n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
    peak = float(np.max(np.abs(x))) if len(x) else 0.0
    floor = float(np.percentile(env, 20))
    thr = max(peak * 10 ** (thr_db / 20), floor * 2.5)
    on = env > thr
    out, i = [], 0
    gap = max(1, int(gap_ms / 5))
    while i < n:
        if not on[i]:
            i += 1
            continue
        j, last = i, i
        while j < n and (on[j] or j - last <= gap):
            if on[j]:
                last = j
            j += 1
        a, b = i, last + 1
        if (b - a) * 5 >= min_ms:
            seg = x[a * hop:b * hop]
            spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg)))) if len(seg) > 64 else np.array([1.0])
            freqs = np.fft.rfftfreq(len(seg), 1 / SR) if len(seg) > 64 else np.array([0.0])
            cen = float(np.sum(spec * freqs) / (np.sum(spec) + 1e-9))
            pk = int(np.argmax(np.abs(seg)))
            out.append((a * hop / SR, (b - a) * hop / SR, db(np.max(np.abs(seg))), db(np.sqrt(np.mean(seg ** 2))), cen, pk / SR * 1000))
        i = j
    return out, peak, floor


if __name__ == '__main__':
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('files', nargs='+')
    ap.add_argument('--thr', type=float, default=-26.0)
    ap.add_argument('--gap', type=float, default=90)
    ap.add_argument('--min', type=float, default=25)
    ap.add_argument('--dur', type=float, nargs=2, default=[0, 99])
    ap.add_argument('--top', type=int, default=12)
    ap.add_argument('--cen', type=float, nargs=2, default=[0, 99999])
    a = ap.parse_args()
    for path in a.files:
        x = load(path)
        if len(x) < SR // 10:
            print('== 아직 없음', path[-7:]); continue
        ev, peak, floor = events(x, a.thr, a.gap, a.min)
        keep = [e for e in ev if a.dur[0] <= e[1] <= a.dur[1] and a.cen[0] <= e[4] <= a.cen[1]]
        keep = sorted(sorted(keep, key=lambda e: -e[2])[:a.top])
        import os
        print(f'== {os.path.basename(path)[:-5]}: {len(x) / SR:.1f}초, 최대 {db(peak):.0f}, 바닥 {db(floor):.0f}, 토막 {len(ev)}개 가운데 {len(keep)}개')
        print('   ' + ' | '.join(f'{s:.2f}+{d:.2f} {p:.0f}/{r:.0f} {c:.0f}Hz {t:.0f}ms' for s, d, p, r, c, t in keep))
