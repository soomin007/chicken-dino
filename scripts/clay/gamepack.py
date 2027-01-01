# 구운 그림(out/game/)의 여백을 잘라 game/assets/ 에 모은다.   python scripts/clay/gamepack.py
# 배경의 이름을 주면(python scripts/clay/gamepack.py yard) 그 배경의 조각만 다시 자르고 다른 그림은 건드리지 않는다.
# 결과: 묶음마다 한 장씩인 그림, 배경 조각 bg-이름-번호.webp, 그리고 자리표 atlas.json
#   frames[이름] = [[장 번호, x, y, 너비, 높이, 발 디딘 자리 x, y], ...]  발 디딘 자리는 잘라 낸 그림의 왼쪽 위에서 잰다
# 묶음은 "한꺼번에 필요한 것끼리" 나눈다. 첫 화면은 base 한 장만 받으면 뜨고, 나머지는 쓰일 때 받는다
#   base             소품(닭장, 굴, 밭, 알, 뼈, 지렁이). 어느 화면에나 쓰인다
#   faces            닭과 족제비가 서 있는 모습 한 장씩. 닭장의 작은 그림은 이것만 있으면 된다
#   chick-0 ...      닭 한 종류의 한 모습이 움직이는 장면. 싸움에 그 닭이 나올 때만 받는다
#   rooster-3-idle   수탉의 몸 하나가 서 있는 모습. 닭장에서 고르기 전에 보여 줄 때는 이것만 있으면 된다
#   rooster-3        그 몸이 움직이는 장면. 수탉은 한 싸움에 몸 하나만 나온다
from PIL import Image
import json, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
O = (os.environ.get('CLAY_OUT') or os.path.join(HERE, 'out')).replace('\\', '/').rstrip('/') + '/game/'
A = os.path.normpath(os.path.join(HERE, '..', '..', 'game', 'assets')).replace('\\', '/') + '/'
os.makedirs(A, exist_ok=True)
meta = json.load(open(O + 'meta.json'))
SIZE, TILE = 2048, 1024

def mend(im, floor):
    """풀밭에 남은 가늘고 검은 금을 메운다. 땅의 주름이 구운 그림에 까만 줄로 남은 것이다. 위나 아래로 다섯 줄 떨어진 풀을 덧댄다"""
    a = np.asarray(im).astype(float); L = a @ [.299, .587, .114]; h = a.shape[0]; n = 0
    for y in range(h - floor + 8, h - 8):
        xs = np.where(L[y] < np.median(L[y - 10:y + 10], axis=0) * 0.72)[0]
        for run in np.split(xs, np.where(np.diff(xs) > 2)[0] + 1):
            if len(run) < 4: continue
            x0, x1 = max(0, run[0] - 4), min(a.shape[1], run[-1] + 5)
            for d in (-2, -1, 0, 1, 2): a[y + d, x0:x1] = a[y + d + (5 if y + 9 < h else -5), x0:x1]
            n += 1
    print('풀밭의 금', n, '곳을 메움'); return Image.fromarray(a.round().astype('uint8'))

def cut(name, b):
    """배경 한 장을 조각으로 자른다"""
    im = Image.open(O + f'bg.{name}.png').convert('RGB'); tiles = []
    if name == 'yard': im = mend(im, b['floor'])
    for i in range(0, im.width, TILE):
        n = f'bg-{name}-{i // TILE}.webp'; im.crop((i, 0, min(im.width, i + TILE), im.height)).save(A + n, 'WEBP', quality=80, method=6); tiles.append(n)
    print('배경', name, im.size, len(tiles), '조각')
    return {'tiles': tiles, 'tile': TILE, 'w': im.width, 'h': im.height, 'floor': b['floor'], 'x0': b['x0']}

if sys.argv[1:]:
    for name in sys.argv[1:]: cut(name, meta['bg'][name])
    sys.exit()

UNITS = ('chick', 'fighter', 'hen', 'giant', 'polish', 'weasel', 'badger', 'snake', 'fox', 'boss')

def group_of(name, f):
    part = name.split('.')
    if part[0] == 'rooster': return f'rooster-{part[1]}-idle' if part[2] == 'idle' else f'rooster-{part[1]}'
    if part[0] in UNITS: return 'faces' if part[2] == 'idle' and f == 0 else f'{part[0]}-{part[1]}'
    return 'base'

# 앞서 만든 묶음은 이름이 달라졌을 수 있으니 지우고 시작한다
for old in os.listdir(A):
    if old.endswith('.webp') and not old.startswith('bg-'): os.remove(A + old)

frames, items = {}, []
for name, s in meta['strips'].items():
    im = Image.open(O + name + '.png').convert('RGBA')
    frames[name] = [None] * s['n']
    for f in range(s['n']):
        c = im.crop((f * s['w'], 0, (f + 1) * s['w'], s['h']))
        bb = c.split()[3].point(lambda v: 255 if v > 3 else 0).getbbox() or (0, 0, 1, 1)
        t = c.crop(bb)
        group = group_of(name, f)
        items.append((group, t.height, name, f, t, s['ax'] - bb[0], (s['h'] - s['ay']) - bb[1]))

# 묶음마다 키 큰 것부터 선반에 채운다
total = 0; names = []
for group in sorted({i[0] for i in items}, key=lambda g: (g not in ('base', 'faces'), g.split('-')[0], len(g), g)):
    mine = sorted([i for i in items if i[0] == group], key=lambda i: (-i[1], i[2], i[3]))
    sheets, used = [], []
    cur = None; x = y = rowh = 0
    for _, h, name, f, t, ax, ay in mine:
        if cur is None or x + t.width + 2 > SIZE:
            if cur is not None: y += rowh + 2
            x = 0; rowh = 0
        if cur is None or y + t.height + 2 > SIZE:
            cur = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0)); sheets.append(cur); used.append(0); x = y = rowh = 0
        cur.paste(t, (x, y)); frames[name][f] = [len(names) + len(sheets) - 1, x, y, t.width, t.height, ax, ay]
        x += t.width + 2; rowh = max(rowh, t.height); used[-1] = max(used[-1], y + t.height)
    for i, (im, hh) in enumerate(zip(sheets, used)):
        n = f'{group}.webp' if len(sheets) == 1 else f'{group}.{i}.webp'
        wide = max(f[1] + f[3] for f2 in frames.values() for f in f2 if f and f[0] == len(names))
        im.crop((0, 0, wide, hh)).save(A + n, 'WEBP', quality=82, alpha_quality=88, method=6)
        names.append(n); total += os.path.getsize(A + n)
        if not group.startswith('rooster') or group.startswith('rooster-0'): print(f'{n:22}{wide:5} x{hh:5}{os.path.getsize(A + n) // 1024:5} KB')

bg = {}
for name, b in meta['bg'].items():
    if not os.path.exists(O + f'bg.{name}.png'): continue
    bg[name] = cut(name, b); total += sum(os.path.getsize(A + n) for n in bg[name]['tiles'])

json.dump({'px': meta['px'], 'sheets': names, 'frames': frames, 'bg': bg}, open(A + 'atlas.json', 'w'), separators=(',', ':'))
print('그림', len(items), '장,', len(names), '묶음, 모두', total // 1024, 'KB')
