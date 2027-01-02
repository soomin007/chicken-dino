# 꼬꼬질라

알을 도둑맞은 수탉이 닭들을 이끌고 땅을 파 내려가며 공룡의 몸을 되찾는 한 줄 싸움입니다.
수탉을 움직여 지렁이를 캐고, 모은 모이로 닭을 보내서 천적의 굴을 무너뜨립니다. 이기고 받은 뼈로는 닭들을 조금씩 공룡으로 되돌립니다.
지금은 첫 층의 굴 여덟 곳을 해 볼 수 있는 데모입니다.

https://soomin007.github.io/chicken-dino/ 에서 바로 해 볼 수 있습니다. 가로 화면으로 합니다.
폰에서는 화면의 단추를 누르고, 컴퓨터에서는 방향키로 수탉을 움직이고 스페이스바로 울고 숫자 키로 닭을 보냅니다.
화면 위쪽의 작은 지도를 누른 채 끌면 싸움터의 다른 곳을 볼 수 있고, 놓으면 화면이 수탉에게 돌아옵니다.

## 직접 띄워 보기

`npm install` 뒤에 `npm run serve`를 돌리면 http://127.0.0.1:4871/ 에서 열립니다. 게임은 `game/`에 있고 빌드 과정이 없습니다.
기획과 만들면서 정한 것은 [docs/기획서.md](docs/기획서.md)에 있고, 되풀이하면 안 되는 실수는 [known-issues.md](known-issues.md)에 적어 둡니다.

## 소리와 글꼴의 출처

- 이야기의 목소리는 [ElevenLabs](https://elevenlabs.io)(elevenlabs.io)로 만들었습니다.
- 배경음악 두 곡(Cozy Farm Morning, The Villagers' Counter-March)은 [Suno](https://suno.com)로 만들었습니다.
- 효과음은 인터넷 아카이브의 [USC Optical Sound Effects Library](https://archive.org/details/usc-sound-effect-archive)(CC0)에서 잘라 썼습니다. 소리마다의 출처는 [docs/효과음-출처.md](docs/효과음-출처.md)에 있습니다.
- 제목과 숫자에는 [카페24](https://fonts.cafe24.com)가 SIL 오픈 폰트 라이선스로 내놓은 카페24 써라운드를 씁니다. 게임에 나오는 글자만 남긴 파일(`game/assets/font/title.woff`)이며, 라이선스 전문은 [OFL.txt](game/assets/font/OFL.txt)에 있습니다.
- 나머지 글은 Google Fonts의 Jua입니다. 로고는 Google Fonts의 Bagel Fat One으로 쓴 글자를 점토처럼 빚은 그림입니다.

게임에서는 설정 창의 맨 밑에 있는 크레딧 단추를 누르면 같은 출처를 볼 수 있습니다.

이 게임은 광고나 결제 없이 무료로 공개하는 취미 작업입니다.
