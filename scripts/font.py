# 제목 글꼴 파일을 만든다.   node scripts/glyphs.mjs 가 부르므로 따로 부를 일은 없다.
#   python -I -X utf8 scripts/font.py make <만들 파일>   표준 입력으로 받은 글자만 남긴 글꼴을 만든다
#   python -I -X utf8 scripts/font.py check <볼 파일>    그 글자가 모두 들어 있는지 본다. 빠진 글자가 있으면 1로 끝난다
#
# 원본은 카페24가 SIL 오픈 폰트 라이선스로 내놓은 카페24 써라운드다(scripts/font/). 한글 11,122자가 들어 있어 398KB나 되므로
# 게임에 나오는 글자만 남겨 50KB로 줄인다. 저작권 안내와 라이선스 전문은 만든 파일 속에도 남기고, 옆의 OFL.txt 에도 적어 둔다.
import io
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'font', 'Cafe24Ssurround.woff')
# 1em 을 몇 단위로 볼지(원본은 1000)와, 글줄의 위아래. 전에 쓰던 글꼴과 글자의 키와 세로 자리가 같아지게 맞춘 값이라서
# 글꼴을 바꿔도 단추와 팻말의 글씨가 위아래로 움직이지 않는다.
# style.css 의 ascent-override 로도 맞출 수 있지만 사파리는 27.3부터 알아듣는다. 파일에 넣으면 어느 브라우저에서나 같다.
EM, UP, DOWN = 1018, 1088, 385


def missing(font, text):
    """글꼴에 없는 글자"""
    have = font.getBestCmap()
    return ''.join(sorted({c for c in text if ord(c) not in have}))


def make(text, out):
    opt = subset.Options()
    opt.hinting = False  # 작은 글씨를 다듬는 정보. 있을 때와 없을 때가 똑같이 보여서 뺀다
    opt.layout_features = ['kern']
    opt.name_IDs, opt.name_languages = ['*'], [0x409, 0x412]
    opt.notdef_outline = True
    opt.drop_tables += ['VDMX', 'GlyphOrder']
    font = subset.load_font(SRC, opt)
    lost = missing(font, text)
    if lost:
        return f'카페24 써라운드에 없는 글자입니다: {lost}'
    cut = subset.Subsetter(opt)
    cut.populate(text=text)
    cut.subset(font)
    font['head'].unitsPerEm = EM
    line, os2 = font['hhea'], font['OS/2']
    line.ascent, line.descent, line.lineGap = UP, -DOWN, 0
    os2.sTypoAscender, os2.sTypoDescender, os2.sTypoLineGap = UP, -DOWN, 0
    os2.usWinAscent, os2.usWinDescent = UP, DOWN
    font.flavor = 'woff'
    buf = io.BytesIO()
    font.save(buf)
    with open(out, 'wb') as f:
        f.write(buf.getvalue())
    return ''


def check(text, path):
    if not os.path.exists(path):
        return f'{path} 가 없습니다'
    lost = missing(TTFont(path), text)
    return f'제목 글꼴에 빠진 글자가 있습니다: {lost}' if lost else ''


if __name__ == '__main__':
    job, path = {'make': make, 'check': check}[sys.argv[1]], sys.argv[2]
    wrong = job(sys.stdin.read(), path)
    if wrong:
        sys.exit(wrong)
