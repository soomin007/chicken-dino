# 효과음 표(scripts/sfx.py 의 SOUNDS)에 적은 자리가 쓸 만한지 원본 녹음에서 잰다.
#   python -I -X utf8 check.py <저장소> <원본 폴더> [이름…]
# 토막마다: 가장 큰 0.1초(dB), 자르기 직전 60ms, 토막의 첫 8ms, 끝 30ms, 자른 직후 60ms, 그 녹음의 바닥, 무게중심(Hz)
import importlib.util
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from events import load, SR, db

repo, origin, only = sys.argv[1], sys.argv[2], set(sys.argv[3:])
spec = importlib.util.spec_from_file_location('sfx', os.path.join(repo, 'scripts', 'sfx.py'))
sfx = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sfx)
cache = {}


def src(no):
    if no not in cache:
        x = load(os.path.join(origin, f'{no:02d}.flac'))
        n = SR // 100
        env = np.sqrt(np.mean(x[:len(x) // n * n].reshape(-1, n) ** 2, axis=1))
        cache[no] = (x, db(float(np.percentile(env, 20))))
    return cache[no]


def rms(x):
    return db(float(np.sqrt(np.mean(x ** 2)))) if len(x) else -120


for name, s in sfx.SOUNDS.items():
    if only and name not in only:
        continue
    for ti, layers in enumerate(s['takes']):
        for l in layers:
            x, floor = src(l['src'])
            a, b = int(l['start'] * SR), int((l['start'] + l['dur']) * SR)
            seg = x[a:b]
            loud = db(sfx.loudest(seg))
            pre, head, tail, post = rms(x[max(0, a - int(.06 * SR)):a]), rms(seg[:int(.004 * SR)]), rms(seg[-int(.03 * SR):]), rms(x[b:b + int(.06 * SR)])
            spec_ = np.abs(np.fft.rfft(seg)); fr = np.fft.rfftfreq(len(seg), 1 / SR); cen = float(np.sum(spec_ * fr) / (np.sum(spec_) + 1e-12))
            warn = []
            if head > loud - 10 and l.get('fi', 0) < 0.02: warn.append('앞이 잘림')
            if tail > loud - 18 and l.get('fo', 0.03) < 0.1: warn.append('뒤가 잘림')
            if pre > loud - 14: warn.append('앞에 다른 소리')
            if floor > loud - 28: warn.append('잡음')
            print(f'{name:8s}{ti} {l["src"]:02d}@{l["start"]:<6g}+{l["dur"]:<5g} 큰 {loud:4.0f} | 전 {pre:4.0f} 첫 {head:4.0f} 끝 {tail:4.0f} 후 {post:4.0f} | 바닥 {floor:4.0f} | {cen:5.0f}Hz {" ".join(warn)}')
