# 녹음의 한 구간에서 음의 높이가 어떻게 흐르는지 적는다.   python -I notes.py <파일> <시작> <길이> [프레임 ms=40]
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from events import load, SR

NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']


def note(f):
    n = round(12 * np.log2(f / 440) + 69)
    return f'{NAMES[n % 12]}{n // 12 - 1}'


def track(x, frame_ms=40):
    n = int(SR * frame_ms / 1000)
    out = []
    peak = np.max(np.abs(x)) + 1e-9
    for i in range(0, len(x) - n, n // 2):
        seg = x[i:i + n]
        if np.sqrt(np.mean(seg ** 2)) < peak * 0.03:
            out.append(None)
            continue
        spec = np.abs(np.fft.rfft(seg * np.hanning(n), 8192))
        freqs = np.fft.rfftfreq(8192, 1 / SR)
        lo, hi = np.searchsorted(freqs, 150), np.searchsorted(freqs, 5000)
        k = lo + int(np.argmax(spec[lo:hi]))
        out.append(float(freqs[k]))
    return out


if __name__ == '__main__':
    x = load(sys.argv[1])
    a, d = float(sys.argv[2]), float(sys.argv[3])
    ms = float(sys.argv[4]) if len(sys.argv) > 4 else 40
    t = track(x[int(a * SR):int((a + d) * SR)], ms)
    runs, prev = [], None
    for i, f in enumerate(t):
        nm = note(f) if f else '-'
        if nm == prev:
            runs[-1][1] += 1
        else:
            runs.append([nm, 1, f])
        prev = nm
    print(' '.join(f'{nm}({c * ms / 2000:.2f}s{"," + str(round(f)) if f else ""})' for nm, c, f in runs if c * ms / 2000 >= 0.04 or nm != '-'))
