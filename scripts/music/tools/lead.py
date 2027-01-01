# 곡의 박자와, 구간마다 멜로디가 얼마나 바쁜지를 적는다.   python -I -X utf8 lead.py <곡 파일>
# 박자: 소리가 새로 나는 세기의 되풀이 주기. 멜로디: 700~4000Hz 에서 가장 센 음이 1초에 몇 번 바뀌는지와 그 띠의 크기.
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from loops import load, spec, SR, N, HOP, db

x = load(sys.argv[1])
m = spec(x)
f = np.fft.rfftfreq(N, 1 / SR)
fps = SR / HOP
lm = np.log1p(m * 20)
flux = np.maximum(0, np.diff(lm, axis=0, prepend=lm[:1])).sum(axis=1)
flux = flux - np.convolve(flux, np.ones(43) / 43, mode='same')
# 박자: 0.25초에서 1초 사이의 주기 가운데 가장 잘 맞는 것. 곡의 앞, 가운데, 뒤를 따로 본다
def beat(seg):
    a = np.correlate(seg, seg, mode='full')[len(seg) - 1:]
    lo, hi = int(0.25 * fps), int(1.0 * fps)
    k = lo + int(np.argmax(a[lo:hi]))
    # 포물선으로 사이값을 잡는다
    y0, y1, y2 = a[k - 1], a[k], a[k + 1]
    k2 = k + 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2 + 1e-9)
    return k2 / fps
third = len(flux) // 3
print('박자 한 번(초): 앞 %.4f, 가운데 %.4f, 뒤 %.4f, 전체 %.4f' % (beat(flux[:third]), beat(flux[third:2 * third]), beat(flux[2 * third:]), beat(flux)))
band = (f >= 700) & (f <= 4000)
mb = m[:, band]; fb = f[band]
peak = mb.argmax(axis=1)
note = np.round(12 * np.log2(fb[peak] / 440.0)).astype(int)
strong = mb.max(axis=1) > 4 * np.median(mb, axis=1)
hb = (f >= 1500) & (f <= 6000)
hflux = np.maximum(0, np.diff(lm[:, hb], axis=0, prepend=lm[:1, hb])).sum(axis=1)
thr = np.median(hflux) * 1.8
hits = (hflux[1:-1] > thr) & (hflux[1:-1] >= hflux[:-2]) & (hflux[1:-1] > hflux[2:])
print('5초마다: 시작, 700~4000Hz 크기(dB), 센 음이 바뀐 횟수(1초에), 높은 소리가 새로 난 횟수(1초에), 전체 크기(dB)')
step = int(5 * fps)
for i in range(0, len(m) - step + 1, step):
    seg = slice(i, i + step)
    lvl = db(np.sqrt((mb[seg] ** 2).sum() / (step * N)))
    n = note[seg]; s = strong[seg]
    ch = int(np.sum((n[1:] != n[:-1]) & s[1:] & s[:-1]))
    h = int(hits[i:i + step - 2].sum())
    rms = db(np.sqrt(np.mean(x[i * HOP:(i + step) * HOP] ** 2)))
    print('%5.0f  %6.1f  %4.1f  %4.1f  %6.1f' % (i / fps, lvl, ch / 5, h / 5, rms))
