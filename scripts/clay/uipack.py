# 구운 화면 부품(out/ui/*.png)을 게임이 쓰는 webp 로 옮긴다.    python scripts/clay/uipack.py
# sheet 는 그림 한 장 그대로 옮기고, split 은 칸마다 잘라 이름 뒤에 번호를 붙인다(한 칸뿐이면 번호 없이).
import os, json
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'out', 'ui'); DST = os.path.join(HERE, '..', '..', 'game', 'assets', 'ui')
os.makedirs(DST, exist_ok=True)
meta = json.load(open(os.path.join(SRC, 'meta.json'), encoding='utf-8'))
total = 0; made = []
def put(im, name):
    global total
    out = os.path.join(DST, name + '.webp'); im.save(out, 'WEBP', quality=90, method=6)
    total += os.path.getsize(out); made.append(name + '.webp')
    print(f'{name:12s} {im.width:5d} x {im.height:4d}  {os.path.getsize(out) // 1024:4d} KB')
for name, m in sorted(meta.items()):
    im = Image.open(os.path.join(SRC, name + '.png')).convert('RGBA')
    if m['mode'] == 'sheet' or m['cells'] == 1: put(im, name); continue
    w = im.width // m['cells']
    for i in range(m['cells']): put(im.crop((i * w, 0, (i + 1) * w, im.height)), f'{name}-{i}')
extra = sorted(f for f in os.listdir(DST) if f.endswith('.webp') and f not in made)
print('모두', len(made), '개,', total // 1024, 'KB', ('/ 쓰지 않는 파일: ' + ', '.join(extra)) if extra else '')
