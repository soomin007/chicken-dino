# 효과음에 사람의 말소리가 섞였는지 본다.   python -I -X utf8 scripts/sfx/tools/voice.py   의심스러운 것이 있으면 1로 끝난다
# 오래된 녹음에는 진행자가 번호를 부르는 목소리가 앞이나 사이에 들어 있다. 남자 목소리의 높이(80~190Hz)로 울리는 때가 전체의 4분의 1을 넘고
# 소리의 몸통이 그보다 높은 곳(300~3000Hz)에 있으면 의심한다. 쿵 하는 소리는 몸통이 낮아서 걸리지 않는다. 높은 여자 목소리는 이 검사로 찾지 못한다.
import os
import re
import subprocess
import sys

import numpy as np

SR, N = 16000, 640
GAME = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'game')
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(GAME, 'assets', 'sfx.mp3'), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
x = np.frombuffer(raw, np.float32).astype(float)
bad = 0
for name, row in re.findall(r'^  (\w+): (\[.*\]),$', open(os.path.join(GAME, 'src', 'sfxmap.js'), encoding='utf-8').read(), re.M):
    for i, (a, d) in enumerate(eval(row)[3]):
        y = x[int(a * SR):int((a + d) * SR)]
        hits, all_ = 0, 0
        for k in range(0, max(1, len(y) - N), 160):
            f = y[k:k + N] * np.hanning(len(y[k:k + N]))
            all_ += 1
            if np.sqrt((f * f).mean()) < 0.006:
                continue
            c = np.correlate(f, f, 'full')[len(f) - 1:]
            lag = 40 + int(np.argmax(c[40:214]))
            hits += c[lag] > 0.5 * c[0] and 80 <= SR / lag <= 190
        p, hz = np.abs(np.fft.rfft(y)) ** 2, np.fft.rfftfreq(len(y), 1 / SR)
        mid = p[(hz >= 300) & (hz < 3000)].sum() / p.sum()
        if hits / all_ > 0.25 and mid > 0.5:
            bad += 1
            print(f'[의심] {name} {i + 1}번째: 말소리 높이로 울리는 때 {hits / all_:.0%}, 몸통 {mid:.0%}')
print('의심스러운 소리 없음' if not bad else f'{bad}개')
sys.exit(1 if bad else 0)
