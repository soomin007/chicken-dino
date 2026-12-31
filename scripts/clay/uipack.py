# 구운 화면 부품(out/ui/*.png)을 게임이 쓰는 webp 로 옮긴다.    python scripts/clay/uipack.py
# sheet 는 그림 한 장 그대로 옮기고, split 은 칸마다 잘라 이름 뒤에 번호를 붙인다(한 칸뿐이면 번호 없이).
# 부품마다 둘레에 먹빛 테를 두른다(meta 의 ol 이 굵기). 어느 그림 위에 놓여도 부품의 모양이 도드라지게 하려는 것이다.
import os, json
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'out', 'ui'); DST = os.path.join(HERE, '..', '..', 'game', 'assets', 'ui')
os.makedirs(DST, exist_ok=True)
meta = json.load(open(os.path.join(SRC, 'meta.json'), encoding='utf-8'))
INK = (44, 26, 16)
total = 0; made = []
def outline(im, r, solid):
    """불투명한 곳을 r 화소만큼 넓혀 먹빛으로 칠하고 그 위에 원래 그림을 얹는다. solid 면 바닥의 옅은 그림자는 테에서 뺀다"""
    if r <= 0: return im
    a = np.asarray(im)[:, :, 3].astype(np.float32) / 255
    if solid: a = np.clip((a - 0.62) / 0.3, 0, 1)
    h, w = a.shape; big = np.zeros_like(a); pad = np.pad(a, r)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            d = (dx * dx + dy * dy) ** 0.5
            if d > r + 0.5: continue
            k = min(1.0, r + 0.5 - d)          # 가장자리 한 화소는 부드럽게
            np.maximum(big, pad[r + dy:r + dy + h, r + dx:r + dx + w] * k, out=big)
    ring = np.zeros((h, w, 4), np.uint8); ring[:, :, 0], ring[:, :, 1], ring[:, :, 2] = INK; ring[:, :, 3] = (big * 255).astype(np.uint8)
    out = Image.fromarray(ring, 'RGBA'); out.alpha_composite(im); return out
def put(im, name):
    global total
    out = os.path.join(DST, name + '.webp'); im.save(out, 'WEBP', quality=90, method=6)
    total += os.path.getsize(out); made.append(name + '.webp')
    print(f'{name:12s} {im.width:5d} x {im.height:4d}  {os.path.getsize(out) // 1024:4d} KB')
for name, m in sorted(meta.items()):
    im = Image.open(os.path.join(SRC, name + '.png')).convert('RGBA')
    ol = m.get('ol', 0); ols = ol if isinstance(ol, list) else [ol] * m['cells']
    w = im.width // m['cells']
    cells = [outline(im.crop((i * w, 0, (i + 1) * w, im.height)), ols[i], m.get('solid', 0)) for i in range(m['cells'])]
    if m['mode'] == 'sheet' or m['cells'] == 1:
        whole = Image.new('RGBA', im.size)
        for i, c in enumerate(cells): whole.paste(c, (i * w, 0))
        put(whole, name); continue
    for i, c in enumerate(cells): put(c, f'{name}-{i}')
extra = sorted(f for f in os.listdir(DST) if f.endswith('.webp') and f not in made)
print('모두', len(made), '개,', total // 1024, 'KB', ('/ 쓰지 않는 파일: ' + ', '.join(extra)) if extra else '')
