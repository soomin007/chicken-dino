# 구운 땅(out/map/*.png)을 레벨 선택 화면이 쓰는 webp 로 옮긴다.    python scripts/clay/mappack.py
# 그림과 그림이 만나는 세로줄이 보이지 않게, 한 그림의 오른쪽 끝 2단위를 다음 그림의 왼쪽 2단위로 서서히 바꾼다. 다음 그림은 DROP 만큼 아래에 있다.
# 위와 아래의 끝은 서서히 투명해진다. 그 너머에는 되풀이해서 까는 흙(soil)이 비친다.
import json
import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC, DST = os.path.join(HERE, 'out', 'map'), os.path.join(HERE, '..', '..', 'game', 'assets', 'map')
os.makedirs(DST, exist_ok=True)
meta = json.load(open(os.path.join(SRC, 'meta.json'), encoding='utf-8'))
PX, DROP, JOIN = meta['px'], 2.25, 2


def load(name):
    """색에 투명도를 미리 곱해 둔 그림"""
    a = np.asarray(Image.open(os.path.join(SRC, name + '.png')).convert('RGBA')).astype(np.float32) / 255
    a = a.copy(); a[:, :, :3] *= a[:, :, 3:]; return a


def ease(t):
    t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)


def put(a, name):
    al = np.maximum(a[:, :, 3:], 1e-4); b = np.concatenate([a[:, :, :3] / al, a[:, :, 3:]], 2)
    out = os.path.join(DST, name + '.webp')
    Image.fromarray((np.clip(b, 0, 1) * 255).round().astype(np.uint8)).save(out, 'WEBP', quality=80, alpha_quality=85, method=6)
    print(f'{name:8s} {a.shape[1]:5d} x {a.shape[0]:4d}  {os.path.getsize(out) // 1024:4d} KB')


def fade(a, name):
    """위아래 끝을 2단위에 걸쳐 투명하게 한다. 언덕은 위가 하늘이라, 다음 그림과 만나는 오른쪽 끝만 위를 지운다"""
    x0, x1, y0, y1 = meta['all'][name]; h, w = a.shape[:2]
    y = y1 - (np.arange(h) + 0.5) / PX; x = x0 + (np.arange(w) + 0.5) / PX
    # 지우는 줄도 땅처럼 오른쪽으로 DROP 만큼 내려간다. 그래야 다음 그림의 지우는 줄과 맞는다
    Y = y[:, None] + DROP * x[None, :] / 31
    m = ease((Y + 7.5) / 2); up = ease((11.25 - Y) / 2)
    m = m * (1 - (1 - up) * ease((x - 26) / 4.5)[None, :] if name == 'hill' else up)
    return a * m[:, :, None]


parts = {n: fade(load(n), n) for n in ('hill', 'tunA', 'tunB')}
join = JOIN * PX
for name, after in (('hill', 'tunA'), ('tunA', 'tunB'), ('tunB', 'tunA')):
    a, b = parts[name].copy(), parts[after]; y1, y2 = meta['all'][name][3], meta['all'][after][3]
    # 다음 그림의 맨 위 줄이 이 그림의 몇 번째 줄인가
    off = round((y1 - (y2 - DROP)) * PX); side = np.zeros((a.shape[0], join, 4), np.float32)
    lo, hi = max(0, off), min(a.shape[0], off + b.shape[0]); side[lo:hi] = b[lo - off:hi - off, :join]
    t = ease((np.arange(join) + 0.5) / join)[None, :, None]
    a[:, -join:] = a[:, -join:] * (1 - t) + side * t
    if name == 'hill': put(a[:, :a.shape[1] // 2], 'hill-0'); put(a[:, a.shape[1] // 2:], 'hill-1')
    else: put(a[:, join:], name)
# 되풀이해서 까는 흙. 오른쪽과 아래의 남는 몫을 맞은편에 섞어 이음매를 없앤다
s = load('soil'); n = s.shape[0] - join; t = ease((np.arange(join) + 0.5) / join)
s[:, :join] = s[:, :join] * t[None, :, None] + s[:, n:] * (1 - t)[None, :, None]; s = s[:, :n]
s[:join] = s[:join] * t[:, None, None] + s[n:] * (1 - t)[:, None, None]; s = s[:n]; s[:, :, 3] = 1
Image.fromarray((np.clip(s[:, :, :3], 0, 1) * 255).round().astype(np.uint8)).save(os.path.join(DST, 'soil.webp'), 'WEBP', quality=78, method=6)
print('soil', n, os.path.getsize(os.path.join(DST, 'soil.webp')) // 1024, 'KB')
put(load('plug'), 'plug'); put(load('post'), 'post')
