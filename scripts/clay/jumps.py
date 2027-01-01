# 구운 화면 부품(out/ui/*.png)의 윤곽에서 갑자기 꺾이는 자리(턱)를 찾는다.    python scripts/clay/jumps.py [이름 머리…]
# 양옆은 완만한데 한 칸 사이에서만 3화소 넘게 뛰는 자리를 적는다. 끈이 시작되는 자리, 세모의 모서리, 글자 사이처럼 모양이 본래 꺾이는 곳도 함께 나오므로,
# 널판의 곧은 가장자리에서 나온 것만 진짜 턱으로 본다(known-issues 의 '울퉁불퉁함을 만드는 값이 격자점 하나에서 어긋난다').
import sys, os, json
import numpy as np
from PIL import Image
src = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'ui'); want = sys.argv[1:]
meta = json.load(open(os.path.join(src, 'meta.json'), encoding='utf-8'))
def edge(al, axis, first):
    """열(axis 0)이나 행(axis 1)마다 처음이나 마지막으로 불투명해지는 자리. 없으면 -1"""
    m = al > 128; n = m.shape[0] if axis == 0 else m.shape[1]
    any_ = m.any(axis=axis)
    idx = m.argmax(axis=axis) if first else n - 1 - np.flip(m, axis=axis).argmax(axis=axis)
    return np.where(any_, idx, -1)
def jumps(e):
    out = []
    for i in range(2, len(e) - 3):
        a, b, c, d = e[i - 1], e[i], e[i + 1], e[i + 2]
        if min(a, b, c, d) < 0: continue
        # 양옆은 완만한데 한 칸 사이에서만 3화소 넘게 뛰는 자리
        if abs(c - b) >= 3 and abs(b - a) <= 1 and abs(d - c) <= 1: out.append((i, int(b), int(c)))
    return out
for name, m in sorted(meta.items()):
    if want and not any(name.startswith(w) for w in want): continue
    im = Image.open(os.path.join(src, name + '.png')).convert('RGBA'); al = np.asarray(im)[:, :, 3]
    w = im.width // m['cells']; found = []
    for ci in range(m['cells']):
        cell = al[:, ci * w:(ci + 1) * w]
        for label, axis, first in (('위', 0, True), ('아래', 0, False), ('왼쪽', 1, True), ('오른쪽', 1, False)):
            for j in jumps(edge(cell, axis, first)): found.append((ci, label) + j)
    print(f'{name:10s} {im.width}x{im.height} 칸 {m["cells"]}: ', found if found else '턱 없음')
