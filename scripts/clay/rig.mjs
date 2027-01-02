// 닭의 뼈대. 품종(생김새)과 되돌아간 정도(0에서 1)를 받아서, 점토를 빚을 자리와 굵기를 숫자로 내준다.
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hex = (s) => [0, 2, 4].map((i) => { const v = parseInt(s.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });

/** 품종. fin 은 다 되돌아갔을 때 각각 달라지는 점이다. */
export const BREED = {
  // 병아리: 공처럼 둥글고 머리가 크다
  chick: { body: [0.60, 0.55, 0.54], chest: 0.40, neck: 0.36, neckR: [0.38, 0.36], head: 0.44, beak: [0.24, 0.115, 0.10, 0.05], comb: [0.0, 3, 0.0, 0.0], crest: [1.35, 0], eye: [0.125, 0.0, 0.0, 0.092], eyeP: [0.34, 0.26, 0.80], wing: [0.62, -0.06, 0.18, 0.13], fan: [0.34, 0.75], ruff: [0, 0, 11], legL: 0.36, legR: 0.72, spur: 0, feet: 0,
    fin: { head: 0.96, neck: 1.15, snout: [1.35, 0.50], teeth: 0.034, gape: 0.10, arm: 0.92, armL: 0.95, tail: 1.10, thigh: 0.58, legL: 1.5, comb: 0, sick: 0, wing: 0, body: [1.0, 0.92], beak: 0, stand: 0.62 },
    color: { body: 'f3c23a', belly: 'f8d86c', wing: 'eab22b', fan: 'e8ae28', neck: 'f4c742', leg: 'e88a2c', red: 'c9302c', beak: 'e88b2e' } },
  // 싸움닭: 목과 다리가 길고 꼿꼿하다
  fighter: { body: [0.86, 0.62, 0.58], chest: 0.52, neck: 0.98, neckR: [0.40, 0.235], head: 0.36, beak: [0.36, 0.145, 0.08, 0.12], comb: [0.62, 4, -0.02, 0.60], crest: [1.35, 0.10], eye: [0.145, 0.40, -0.42, 0.062], eyeP: [0.34, 0.30, 0.78], wing: [0.94, -0.08, 0.02, 0.12], fan: [1.12, 0.70], ruff: [0.44, 0.40, 12], legL: 1.02, legR: 1.10, spur: 0.17, feet: 0,
    fin: { head: 1.06, neck: 0.92, snout: [1.95, 0.60], teeth: 0.036, gape: 0.16, arm: 0.95, armL: 1.25, tail: 1.05, thigh: 0.66, legL: 1.12, comb: 1.0, sick: 0.36, wing: 0.0, body: [1.05, 0.98], beak: 0, stand: 0.45 },
    color: { body: '9a3f22', belly: 'b4562f', wing: '74301e', fan: '28403a', neck: 'd9832f', leg: '5f8f83', red: 'cc322c', beak: 'e6b04e' } },
  // 암탉: 통통하고 다리가 짧다
  hen: { body: [0.98, 0.82, 0.78], chest: 0.60, neck: 0.60, neckR: [0.47, 0.31], head: 0.41, beak: [0.36, 0.155, 0.10, 0.10], comb: [0.74, 4, -0.02, 0.85], crest: [1.35, 0.10], eye: [0.165, 0.34, 0.00, 0.070], eyeP: [0.34, 0.30, 0.78], wing: [1.0, -0.10, 0.06, 0.13], fan: [0.92, 0.95], ruff: [0, 0, 13], legL: 0.60, legR: 1.0, spur: 0, feet: 0,
    fin: { head: 1.10, neck: 1.10, snout: [0, 0], teeth: 0, gape: 0, arm: 0.95, armL: 1.15, tail: 0.92, thigh: 0.56, legL: 1.42, comb: 1.65, sick: 0, wing: 0.0, body: [1.0, 0.96], beak: 1.5, stand: 0.7 },
    color: { body: 'b8713a', belly: 'd59a5c', wing: '99592c', fan: '6d4326', neck: 'cf8e4b', leg: 'c9b04a', red: 'cb312c', beak: 'e8ab48' } },
  // 큰 닭: 발까지 깃털이 덮인 흰 덩치
  giant: { body: [1.14, 1.00, 0.96], chest: 0.78, neck: 0.72, neckR: [0.60, 0.40], head: 0.46, beak: [0.38, 0.170, 0.09, 0.11], comb: [0.90, 5, -0.04, 0.98], crest: [1.35, 0.10], eye: [0.170, 0.38, 0.02, 0.070], eyeP: [0.34, 0.30, 0.78], wing: [1.18, -0.12, 0.05, 0.14], fan: [0.96, 1.00], ruff: [0, 0, 14], legL: 0.66, legR: 1.25, spur: 0, feet: 1.0,
    fin: { head: 1.34, neck: 0.95, snout: [1.80, 0.74], teeth: 0.060, gape: 0.26, arm: 0.86, armL: 0.86, tail: 1.0, thigh: 0.62, legL: 1.42, comb: 1.12, sick: 0, wing: 0, body: [1.02, 0.96], beak: 0, stand: 1.0 },
    color: { body: 'efe7d8', belly: 'f5f0e6', wing: 'e6dbc8', fan: 'd9cbb3', neck: 'f3ece0', leg: 'e79f35', red: 'c9302c', beak: 'eaa23a' } },
  // 폴리시: 검은 몸에, 눈 위까지 덮는 흰 깃털 뭉치를 이고 있다. pom 은 뭉치의 크기, 앞뒤 자리, 높이(머리 반지름의 몇 배)
  polish: { body: [0.80, 0.64, 0.60], chest: 0.50, neck: 0.66, neckR: [0.40, 0.26], head: 0.36, beak: [0.32, 0.135, 0.09, 0.10], comb: [0.0, 3, 0.0, 0.46], crest: [1.35, 0], eye: [0.12, 0.30, -0.10, 0.060], eyeP: [0.36, 0.14, 0.80], wing: [0.90, -0.08, 0.04, 0.12], fan: [1.05, 0.80], ruff: [0, 0, 12], legL: 0.74, legR: 0.95, spur: 0, feet: 0, pom: [0.46, 0.04, 0.95],
    fin: { head: 1.05, neck: 1.0, snout: [1.75, 0.58], teeth: 0.034, gape: 0.14, arm: 0.92, armL: 1.1, tail: 1.05, thigh: 0.62, legL: 1.25, comb: 0, sick: 0.2, wing: 0, body: [1.03, 0.97], beak: 0, stand: 0.55 },
    color: { body: '2f2e35', belly: '3f3e46', wing: '25242a', fan: '1c1b21', neck: '38373f', leg: '7d8791', red: 'c9302c', beak: 'd9d2c4', pom: 'f4efe4' } },
  // 수탉: 볏과 꽁지가 크다. 닭장 지붕에서 운다
  rooster: { body: [0.90, 0.72, 0.66], chest: 0.58, neck: 0.88, neckR: [0.46, 0.27], head: 0.38, beak: [0.36, 0.150, 0.10, 0.11], comb: [1.12, 5, -0.04, 1.10], crest: [1.35, 0.06], eye: [0.155, 0.22, -0.12, 0.068], eyeP: [0.34, 0.30, 0.78], wing: [1.0, -0.10, 0.04, 0.13], fan: [1.55, 0.95], ruff: [0.42, 0.36, 13], legL: 0.86, legR: 1.08, spur: 0.15, feet: 0,
    fin: { head: 1.12, neck: 1.05, snout: [1.7, 0.62], teeth: 0.040, gape: 0.2, arm: 0.9, armL: 1.1, tail: 1.1, thigh: 0.62, legL: 1.3, comb: 1.4, sick: 0, wing: 0.0, body: [1.05, 0.96], beak: 0, stand: 0.8 },
    color: { body: '8f3a22', belly: '5a2a20', wing: '3b4a44', fan: '1f4a40', neck: 'e2a03a', leg: 'e5a43c', red: 'd2322c', beak: 'ecb552' } },
};

/** @param {string} breed @param {{tail?:number,legs?:number,arms?:number,jaw?:number,size?:number}} back @param {{step?:number|null, open?:number, lean?:number, up?:number, squash?:number}} [pose] */
export function rig(breed, back, pose = {}) {
  // 부위마다 고른 갈래. 꼬리 a 길고 가늘게 b 굵고 짧게, 다리 a 길게 b 굵게, 앞발 a 큰 손 b 긴 발톱, 턱 a 큰 턱 b 울음주머니
  const pk = { tail: 'b', legs: 'b', arms: 'a', jaw: 'a', ...(back.pick ?? {}) }; const is = (k, v) => (pk[k] === v);
  const b = BREED[breed], F = b.fin; const { tail = 0, legs = 0, arms = 0, jaw = 0, size = 1 } = back;
  const { step = null, open = 0, lean = 0, up = 0, squash = 0, kick = 0 } = pose;   // kick: 앞쪽 다리를 들어 차는 정도
  const sq = 1 - squash; const st = F.stand * clamp(legs * 0.45 + arms * 0.30 + jaw * 0.25, 0, 1);   // 몸을 세운 정도
  const rx = b.body[0] * mix(1, F.body[0], tail) * (1 + squash * 0.4), ry = b.body[1] * mix(1, F.body[1], tail) * sq, rz = b.body[2] * mix(1, F.body[1], tail);
  const legL = b.legL * mix(1, F.legL * (is('legs', 'a') ? 1.62 : 0.94), legs) * mix(1, sq, 0.8); const hipY = legL + 0.10;
  const pitch = mix(0.24, 0.80, st) + lean; const cs = Math.cos(pitch), sn = Math.sin(pitch);
  const bob = step === null ? 0 : Math.abs(Math.sin(step * Math.PI * 2)) * 0.07 * (0.5 + legL * 0.6);
  const C = [mix(0, 0.10, st), hipY + mix(ry * 0.62, rx * 0.60, st) + bob, 0];
  const at = (x, y) => [C[0] + x * cs - y * sn, C[1] + x * sn + y * cs];
  const u = {};
  u.uBodyC = C; u.uBodyR = [rx, ry, rz]; u.uPitch = pitch;
  const ch = at(rx * 0.50, -ry * 0.02); u.uChest = [ch[0], ch[1], 0, b.chest * mix(1, F.body[1], tail) * sq];
  const n0 = at(rx * mix(0.60, 0.72, st), ry * mix(0.36, 0.06, st));
  const na = mix(1.22, 1.12, st) + up * 0.25; const nl = b.neck * mix(1, F.neck, jaw) * sq;
  const n1 = [n0[0] + Math.cos(na) * nl, n0[1] + Math.sin(na) * nl];
  u.uNeck0 = [n0[0], n0[1], 0, b.neckR[0] * mix(1, 1.06, jaw)]; u.uNeck1 = [n1[0], n1[1], 0, b.neckR[1] * mix(1, F.head * 1.04, jaw)];
  const hr = b.head * mix(1, F.head, jaw);
  u.uHead = [n1[0] + 0.05, n1[1] + hr * 0.30, 0, hr]; u.uRuff = b.ruff;
  // 꼬리: 엉덩이 아래에서 굵게 나와 끝이 위로 말린다
  const t0 = at(-rx * mix(0.60, 0.52, st), -ry * mix(0.02, -0.10, st)), L = rx * 1.72 * tail * F.tail * (is('tail', 'a') ? 1.42 : 0.90), tw = is('tail', 'a') ? 0.80 : 1.26;
  const sway = step === null ? 0 : Math.sin(step * Math.PI * 2) * 0.12; const curl = (0.30 + 0.38 * st) * (is('tail', 'a') ? 1.75 : 0.62);
  u.uTail0 = [t0[0], t0[1], 0, tail > 0 ? ry * mix(0.30, 0.62 * mix(1, tw, 0.6), tail) : 0];
  u.uTail1 = [t0[0] - L * 0.38, t0[1] - 0.10 * tail, sway * 0.3, ry * 0.46 * tail * tw];
  u.uTail2 = [t0[0] - L * 0.76, t0[1] + curl * 0.22 * tail * rx, sway * 0.8, ry * 0.30 * tail * tw * (is('tail', 'b') ? 1.18 : 1)];
  u.uTail3 = [t0[0] - L * 1.00, t0[1] + curl * tail * rx * 1.05, sway * 1.6, ry * 0.17 * tail * tw * (is('tail', 'b') ? 1.45 : 0.9)];
  const f0 = at(-rx * 0.78, ry * 0.30); const td = Math.atan2(u.uTail3[1] - u.uTail2[1], u.uTail3[0] - u.uTail2[0]);
  u.uFan = tail > 0.05
    ? [mix(f0[0], u.uTail3[0], clamp(tail * 1.6, 0, 1)), mix(f0[1], u.uTail3[1], clamp(tail * 1.6, 0, 1)), b.fan[0] * mix(1, is('tail', 'a') ? 0.74 : 0.44, tail), mix(Math.PI - b.fan[1], td, clamp(tail * 1.6, 0, 1))]
    : [f0[0], f0[1], b.fan[0], Math.PI - b.fan[1]];
  if (b.fan[0] < 0.5 && tail > 0.05) u.uFan[2] = 0;   // 병아리는 꼬리 끝이 둥글다
  // 다리
  const lr = b.legR * mix(1, is('legs', 'a') ? 0.86 : 1.10, legs); const tk = is('legs', 'a') ? 0.80 : 1.14; const hips = [], knees = [], ankles = [], feet = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? 1 : -1; const z = rz * mix(0.46, 0.62, legs) * s;
    const wv = step === null ? 0 : (step + i * 0.5) * Math.PI * 2;
    const kk = i === 0 ? kick : 0;
    const ph = (step === null ? (i === 0 ? 0.10 : -0.16) : Math.sin(wv) * 0.42 * legL) + kk * 0.85 * legL;
    const lift = (step === null ? 0 : Math.max(0, Math.cos(wv)) * 0.24 * legL) + kk * 0.62 * legL;
    const hp = at(-rx * mix(-0.02, 0.22, st), -ry * mix(0.36, 0.34, st));
    const h = [hp[0], hp[1], z];
    const k = [h[0] + 0.16 + 0.16 * legs * b.body[1] + ph * 0.5, mix(hipY * 0.70, h[1] * 0.62, legs) + lift * 0.6, z * 1.10];
    const a = [k[0] - 0.24 - 0.20 * legs * b.body[1] + ph * 0.4, mix(hipY * 0.36, h[1] * 0.26, legs) + lift, z * 1.10];
    const f = [a[0] + 0.14 + 0.05 * legs + ph * 0.2, 0.075 * lr * mix(1, 1.5, legs) + lift, z * 1.10];
    hips.push([...h, ry * mix(0.36, F.thigh * tk, legs)]); knees.push([...k, mix(0.125, 0.30, legs) * lr]);
    ankles.push([...a, mix(0.062, 0.155, legs) * lr]); feet.push([...f, mix(0.068, 0.165, legs) * lr]);
  }
  u.uHip = hips.flat(); u.uKnee = knees.flat(); u.uAnkle = ankles.flat(); u.uFoot = feet.flat();
  u.uToe = [mix(0.30, 0.46, legs) * lr, mix(0.052, 0.118, legs) * lr, mix(0.05, 0.15, legs) * lr, b.spur * (1 - legs)];
  u.uFeet = b.feet * (1 - legs); u.uSick = F.sick * legs * lr;
  // 앞발
  const sho = [], elb = [], hand = []; const aw = is('arms', 'a') ? 1.22 : 0.96; const A = arms * F.arm * mix(0.75, 1.0, clamp(ry, 0, 1)), AL = arms * F.armL * mix(0.7, 1.0, clamp(ry, 0, 1));
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? 1 : -1; const p = at(rx * 0.46, -ry * 0.52); const z = rz * 0.66 * s;
    sho.push(p[0], p[1], z, 0.185 * A * aw); elb.push(p[0] + 0.20 * AL, p[1] - 0.26 * AL, z * 1.30, 0.135 * A * aw);
    hand.push(p[0] + 0.55 * AL, p[1] - 0.12 * AL, z * 1.26, 0.120 * A * (is('arms', 'a') ? 1.52 : 1.05));
  }
  u.uClaw = is('arms', 'a') ? 0.75 : 2.5;
  u.uSho = sho; u.uElb = elb; u.uHand = hand;
  u.uWing = [b.wing[0] * mix(1, F.wing, arms), b.wing[1], b.wing[2] - (pitch - 0.24) * 0.7, b.wing[3]];
  const keep = F.beak > 0;   // 부리가 턱으로 바뀌지 않고 더 크고 굽은 부리가 되는 녀석
  u.uBeak = keep ? [b.beak[0] * mix(1, F.beak * 0.95, jaw), b.beak[1] * mix(1, F.beak * 1.15, jaw), b.beak[2] + open * 0.6, b.beak[3] * mix(1, 3.2, jaw)] : [b.beak[0] * (1 - jaw), b.beak[1], b.beak[2] + open * 0.6, b.beak[3]];
  u.uSnout = keep ? [0, 0, 0, 0] : [hr * F.snout[0] * jaw * (is('jaw', 'a') ? 1.08 : 0.70), hr * F.snout[1] * jaw * (is('jaw', 'a') ? 1.05 : 0.80), F.gape + open * 0.5 + (is('jaw', 'b') ? 0.22 * jaw : 0), F.teeth * jaw * (is('jaw', 'a') ? 1.1 : 0.55)];
  u.uComb = [b.comb[0] * mix(1, F.comb * (is('jaw', 'b') ? 1.42 : 0.95), jaw), b.comb[1], b.comb[2], b.comb[3] * mix(1, 1.05, jaw)]; u.uCrest = b.crest;
  const sj = keep ? 0 : jaw; const G = u.uSnout[2]; const beakW = [hr * 0.82, -hr * 0.70];
  u.uWat = [mix(beakW[0], hr * 0.28 + u.uSnout[0] * 0.20, sj), mix(beakW[1], -hr * 0.04 - u.uSnout[1] * 1.04 - Math.sin(G) * u.uSnout[0] * 0.22, sj)];
  const ej = keep ? 0 : jaw; u.uEye = [b.eye[0] * mix(1, F.head * 0.92, jaw), b.eye[1], b.eye[2], b.eye[3] * mix(1, F.head * 0.92, jaw)];
  u.uEyeP = [mix(b.eyeP[0], 0.10, ej), mix(b.eyeP[1], 0.44, ej), mix(b.eyeP[2], 0.78, ej)];
  u.uBack = [tail, legs, arms, jaw];
  const pr = is('jaw', 'b') ? hr * 0.92 * jaw * (1 + open * 0.35) : 0; u.uPouch = [u.uHead[0] + hr * 0.46, u.uHead[1] - hr * 0.86 - pr * 0.62, 0, pr];
  u.uPom = b.pom ? [b.pom[0], b.pom[1], b.pom[2], 0] : [0, 0, 0, 0]; u.cPom = hex(b.color.pom ?? 'ffffff');
  for (const [k, v] of Object.entries({ cBody: 'body', cBelly: 'belly', cWing: 'wing', cFan: 'fan', cNeck: 'neck', cLeg: 'leg', cRed: 'red', cBeak: 'beak', cSkin: 'leg' })) u[k] = hex(b.color[v]);
  const fanL = u.uFan[2] * 1.1;
  const left = Math.min(-rx, u.uFan[0] - fanL * Math.abs(Math.cos(u.uFan[3])), u.uTail3[0] - 0.15);
  const right = Math.max(u.uHead[0] + hr + Math.max(u.uBeak[0], u.uSnout[0] * 1.12 + u.uSnout[1] * 0.5 - hr * 0.6), hand[0] + 0.25 + u.uClaw * 0.10 * A, feet[0][0] + u.uToe[0] * 1.6) + 0.06;
  return { u, size, left, right, top: Math.max(u.uHead[1] + hr * 0.7 + u.uComb[0] * 0.62, b.pom ? u.uHead[1] + hr * b.pom[2] + b.pom[0] * 1.2 : 0) };
}

/** 네발 천적의 뼈대. 자리는 [x, y, 굵기]. shape: 귀 크기, 귀 길이, 주둥이 길이, 무늬(0 족제비, 1 오소리, 2 여우).
 * face: 주둥이 굵기, 눈 크기, 눈꼬리. big 은 몸 전체의 크기, bag 은 등에 진 자루, box 는 big 을 곱하기 전의 왼쪽, 오른쪽, 위 끝이다 */
const BEAST = {
  weasel: { hip: [-0.92, 0.66, 0.33], mid: [-0.10, 0.80, 0.285], sho: [0.68, 0.68, 0.32], head: [1.20, 1.10, 0.36],
    tail: [[-1.45, 0.70, 0.17], [-1.98, 0.86, 0.185], [-2.45, 1.16, 0.09]], feet: [0.74, 0.66, -0.86, -0.96], foot: [0.080, 0.20], stride: [0.26, 0.16], hop: 0.10,
    shape: [1, 1, 1, 0], face: [1, 1, 0.38, 0], big: 1, bag: [0, 0, 0, 0], box: [-2.6, 1.85, 1.7], color: { fur: '80543a', cream: 'f0dfc2', mask: '41281b', bag: 'cdb98f' } },
  // 오소리: 낮고 굵은 몸, 흰 얼굴에 눈을 지나는 검은 줄
  badger: { hip: [-0.78, 0.68, 0.50], mid: [-0.05, 0.76, 0.53], sho: [0.64, 0.68, 0.49], head: [1.20, 0.80, 0.40],
    tail: [[-1.32, 0.62, 0.20], [-1.64, 0.66, 0.16], [-1.90, 0.76, 0.08]], feet: [0.74, 0.62, -0.68, -0.82], foot: [0.115, 0.30], stride: [0.20, 0.10], hop: 0.05,
    shape: [0.75, 0.80, 1.22, 1], face: [1.05, 0.78, 0.30, 0], big: 1.12, bag: [0, 0, 0, 0], box: [-2.05, 2.0, 1.44], color: { fur: '8f8c88', cream: 'f1ead9', mask: '2c2827', bag: 'cdb98f' } },
  // 여우: 긴 다리, 뾰족한 귀와 주둥이, 북슬북슬한 꼬리
  fox: { hip: [-0.80, 1.00, 0.30], mid: [-0.05, 1.06, 0.27], sho: [0.62, 1.02, 0.31], head: [1.12, 1.50, 0.33],
    tail: [[-1.32, 0.98, 0.25], [-1.92, 0.94, 0.34], [-2.55, 1.14, 0.13]], feet: [0.72, 0.60, -0.74, -0.88], foot: [0.070, 0.17], stride: [0.34, 0.22], hop: 0.12,
    shape: [1.25, 1.75, 1.38, 2], face: [0.80, 0.95, 0.55, 0], big: 1.05, bag: [0, 0, 0, 0], box: [-2.75, 1.85, 2.3], color: { fur: 'd9762b', cream: 'f6ead6', mask: '35231d', bag: 'cdb98f' } },
  // 우두머리 족제비: 훔친 알을 자루에 넣어 지고 다니는 덩치
  boss: { hip: [-0.92, 0.72, 0.42], mid: [-0.10, 0.88, 0.37], sho: [0.68, 0.78, 0.41], head: [1.24, 1.24, 0.40],
    tail: [[-1.50, 0.78, 0.22], [-2.02, 0.94, 0.23], [-2.48, 1.24, 0.11]], feet: [0.76, 0.66, -0.86, -0.98], foot: [0.100, 0.25], stride: [0.22, 0.13], hop: 0.07,
    shape: [0.9, 0.85, 1.08, 0], face: [1.12, 0.85, 0.62, 0], big: 1.4, bag: [-0.30, 1.62, 0, 0.52], box: [-2.65, 1.95, 2.5], color: { fur: '5b3a29', cream: 'e4d0ae', mask: '26170f', bag: 'cdb98f' } },
};
/** 걷는 정도(step), 몸을 굽힌 정도(arch), 고개(nod: 아래로), 입(gape), 앞발을 든 정도(paw) */
export function beast(kind, { step = null, arch = 0, nod = 0, gape = 0.05, paw = 0, size = 1, color = {} } = {}) {
  const B = BEAST[kind]; const c = { ...B.color, ...color };
  const w = step === null ? 0 : step * Math.PI * 2; const hop = step === null ? 0 : Math.max(0, Math.sin(w)) * B.hop; const cv = arch + (step === null ? 0 : Math.sin(w) * B.hop);
  const at = ([x, y, r], dy) => [x, y + dy, 0, r];
  const hip = at(B.hip, hop * 0.6), mid = at(B.mid, cv * 0.9 + hop), sho = at(B.sho, hop * 0.5 + paw * 0.06);
  const hd = [B.head[0] - nod * 0.05, B.head[1] + hop * 0.4 - nod * 0.72, 0, B.head[2]], ns = [1.7, 1.0, 0, 0.1];
  const t = B.tail.map(([x, y, r]) => [x, y, 0, r]);
  const [fr, fz] = B.foot, [sx, sy] = B.stride;
  const f = B.feet.map((x, i) => { const ph = [0, 0.6, Math.PI, Math.PI + 0.6][i]; const s = step === null ? 0 : Math.sin(w + ph), l = step === null ? 0 : Math.max(0, Math.cos(w + ph)); const up = i === 1 ? paw : 0;   // 왼쪽을 볼 때 보는 사람 쪽에 있는 앞발을 든다
    return [x + s * sx + up * 0.55, fr + 0.005 + l * sy + up * (B.sho[1] - fr) * 0.9, (i % 2 ? -fz : fz) - up * 0.22, fr]; });
  return { kind: 1, size, left: B.box[0] * B.big, right: B.box[1] * B.big, top: B.box[2] * B.big,
    u: { uW: [hip, mid, sho, hd, ns, ...t, ...f].flat(), uFur: hex(c.fur), uCream: hex(c.cream), uMask: hex(c.mask), uGape: gape, uShape: B.shape, uLook2: B.face, uBig: B.big, uBag: B.bag, uBagC: hex(c.bag) } };
}
export const weasel = (o) => beast('weasel', o);

const smooth = (a, b, x) => { const v = clamp((x - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
/** 구렁이. 몸을 따라가는 점 스물넷으로 빚고 끝이 머리다. up 고개를 든 높이, reach 머리를 내민 거리, look 머리의 각도, coil 이 1이면 원점에 선 닭을 감는다(squeeze 조임).
 * lumps 는 삼킨 알의 수, gulp 는 막 삼키는 알이 걸린 자리(0에서 1, 머리 쪽이 1), wild 는 몸부림 */
export function snake({ step = null, up = 0.42, reach = 0, look = -0.08, gape = 0.05, tongue = 0, coil = 0, squeeze = 0, lumps = 0, gulp = 0, wild = 0, size = 1 } = {}) {
  const N = 24, pts = []; const w = step === null ? 0.6 : step * Math.PI * 2;
  for (let i = 0; i < N; i++) {
    const s = i / (N - 1);
    let r = (0.045 + 0.165 * Math.sin(Math.min(1, s * 1.5) * Math.PI / 2)) * (1 - 0.16 * smooth(0.78, 0.93, s));
    for (let k = 0; k < lumps; k++) r += 0.15 * Math.exp(-(((s - (0.50 - k * 0.16)) / 0.05) ** 2));
    if (gulp > 0) r += 0.16 * Math.exp(-(((s - gulp) / 0.045) ** 2));
    let x, y, z;
    if (coil > 0) {
      const a0 = 0.22, a1 = 0.86, rho = 0.56 - squeeze * 0.07, turns = 1.6; const end = Math.PI + Math.PI * 2 * turns;
      if (s < a0) { const q = s / a0; x = mix(-2.3, -rho, q); y = r; z = 0.22 * Math.sin(q * 5 + w) * (1 - q); }
      else if (s <= a1) { const q = (s - a0) / (a1 - a0); const ang = Math.PI + q * Math.PI * 2 * turns; x = Math.cos(ang) * rho; z = Math.sin(ang) * rho; y = r + 0.05 + q * 0.95; }
      else { const q = (s - a1) / (1 - a1); x = mix(Math.cos(end) * rho, 0.62, q); z = mix(Math.sin(end) * rho, 0.12, q); y = mix(r + 1.0, 1.62 - squeeze * 0.06, q) + 0.14 * Math.sin(q * Math.PI); }
    } else {
      const q = smooth(0.62, 1, s);   // 앞쪽 몸은 들린다
      x = -2.45 + 3.6 * s + reach * q * q - up * 0.30 * Math.sin(q * Math.PI);
      y = r + up * q;
      z = Math.sin(s * Math.PI * 3.0 - w) * 0.36 * (1 - q) * Math.min(1, s * 4 + 0.2) * (1 + wild);
    }
    pts.push([x, y, z, r]);
  }
  return { kind: 10, size, left: coil > 0 ? -2.45 : -2.6, right: coil > 0 ? 1.35 : 1.75 + Math.max(0, reach) + tongue * 0.35, top: coil > 0 ? 2.15 : up + 0.78,
    u: { uS: pts.flat(), uHeadS: [look, gape, tongue, 0.26], uP: pal('8c9b3a', '4b5a25', 'ece1a4', 'efe3c6', 'efe3c6', '6f7d2c', 'd8453f', 'f6f2e2') } };
}
export function egg({ w = 0.30, h = 0.39, tilt = 0, color = 'ecdcc0', size = 1, broken = false, crack = 0 } = {}) {
  return { kind: broken ? 3 : 2, size, left: broken ? -0.8 : -w - 0.06, right: broken ? 0.95 : w + 0.06, top: h * 2.1, u: { uEgg: [w, h, tilt, crack], uShell: hex(color) } };
}
export { hex, mix, clamp };
const pal = (...a) => a.flatMap(hex);
/** 닭장, 천적의 굴, 들판 */
/** 닭장. bones 뼈로 덧댔는가, wide 문을 넓혔는가 */
export function coop({ bones = 0, wide = 0 } = {}) { return { kind: 4, size: 1, left: -1.95, right: 3.05, top: 4.3, u: { uP: pal('a8402c', '8a7f6b', 'efe3c6', 'f6f1e0', 'efe3c6', 'efe3c6', 'efe3c6', 'efe3c6'), uCoop: [bones, wide] } }; }
export function den() { return { kind: 5, size: 1, left: -2.6, right: 3.2, top: 3.4, u: { uP: pal('7a5236', '9a948a', '9a948a', '6f8f45', '7c9a4a', '6f8f45', '6f8f45', '6f8f45') } }; }
export function field(wide = 1) { return { kind: 6, size: 1, left: -13, right: 13, top: 14, u: { uP: pal('7fa35a', 'b3aa9c', 'e9dcc0', '86a94c', '93b166', '9fbf8c', 'a9c8b4', 'fbf6ea'), uWide: wide } }; }
/** 굴속 배경. variant 1 굴 입구(왼쪽이 바깥으로 열림), 2 굴속(벽에서 지렁이가 나옴), 3 지렁이가 없는 굴속. len 은 판의 길이, tone 은 흙빛, seed 는 돌과 뿌리가 놓이는 자리 */
const BURROW = {
  soil: ['6b5647', 'aaa398', '4a382c', '6f8f45', '86a94c', '443428', 'e59a8e', '7c9850'],
  moss: ['56614b', '9aa590', '39432f', '6f8f45', '86a94c', '333c2c', 'e59a8e', '7c9850'],    // 구렁이 굴: 축축하고 이끼 낀 돌
  sand: ['8a6644', 'c4b193', '553a26', '6f8f45', '86a94c', '5a3f29', 'e59a8e', '7c9850'],    // 여우 굴: 붉은 모래흙
  slate: ['62605f', '94928f', '3c3634', '6f8f45', '86a94c', '3d3b3a', 'e59a8e', '7c9850'],   // 오소리 굴: 잿빛 진흙과 돌
  straw: ['77603a', 'bcab80', '5e4726', '6f8f45', '86a94c', '4c3b1f', 'e59a8e', '7c9850'],   // 족제비네 집: 짚 빛깔
};
export function burrow(variant, len, tone = 'soil', seed = 0) { return { kind: 7, size: 1, left: -13, right: 13, top: 14, u: { uP: pal(...BURROW[tone]), uVar: variant, uLen: len, uSeed: seed } }; }
/** 지렁이 밭. worms 마릿수, thick 굵기, wig 꿈틀거림 */
export function patch({ worms = 3, thick = 0.07, wig = 0 } = {}) { return { kind: 8, size: 1, left: -1.8, right: 1.8, top: 1.4, u: { uP: pal('4f3423', '6a4630', 'efe3c6', 'efe3c6', 'efe3c6', 'efe3c6', 'e8998c', 'efe3c6'), uWorm: [worms, thick, wig] } }; }
/** 뼈(0)와 지렁이(1) */
export function icon(v) { return { kind: 9, size: 1, left: -1.0, right: 1.0, top: 1.6, u: { uP: pal('efe6cf', 'efe3c6', 'efe3c6', 'efe3c6', 'efe3c6', 'efe3c6', 'e8998c', 'efe3c6'), uVar: v } }; }
/** 닭장이나 굴이 무너질 때 날리고 남는 것. v: 2~4 먼지 뭉치, 5 진흙 자리, 6~8 흙덩이, 9 부서진 널, 10 지붕 조각 */
export function debris(v, color) {
  const wide = v === 5;
  return { kind: 9, size: 1, left: wide ? -3.5 : -1.1, right: wide ? 3.5 : 1.1, top: wide ? 0.8 : v < 5 ? 2.0 : 1.1, u: { uP: pal(color, 'efe3c6', 'efe3c6', 'efe3c6', 'efe3c6', 'efe3c6', 'e8998c', 'efe3c6'), uVar: v } };
}
/** 화면에 놓는 부품. v: 0 둥근 단추, 1 넓은 단추, 2 세모 단추, 3 널판 팻말, 4 막대 틀, 5 막대 속, 6 횃대, 7 모이통, 8 꼬리표
 * w, h 는 반 너비와 반 높이, press 는 눌린 정도, opt 는 팻말의 끈이나 모이통에 담긴 양, colors 는 앞면과 끈(못)과 줄의 색 */
export function ui(v, { w = 1.5, h = 1.5, press = 0, opt = 0, colors = ['f6c634', 'd98f1e', 'e6d6ac'] } = {}) {
  const [a, b2, c2 = 'e6d6ac', d2 = a] = colors, flat = v === 6 || v === 7;
  return { kind: 11, size: 1, left: -w - 0.3, right: w + 0.3, top: flat ? h : 6 + h, u: { uP: pal(a, b2, c2, d2, a, a, 'e8998c', a), uVar: v, uUi: [w, h, press, opt] } };
}
/** 제목. 글자의 모양은 logo.mjs 가 거리장 그림으로 만들어 넘긴다. colors 는 앞 글자, 뒤판, 뒤 글자, 볏의 색 */
export function logo({ w, h, colors }) {
  const [a, b2, c2, d2] = colors;
  return { kind: 11, size: 1, left: -w - 0.3, right: w + 0.3, top: 6 + h, tex: 'logo', u: { uP: pal(a, b2, a, c2, d2, a, 'e8998c', a), uVar: 10, uUi: [w, h, 0, 0] } };
}
/** 굴속에 있는 천적의 굴: 풀 대신 마른 짚이 덮여 있다 */
export function denIn() { return { kind: 5, size: 1, left: -2.6, right: 3.2, top: 3.4, u: { uP: pal('6b4a32', '8f887c', '8f887c', 'c9a85c', 'd2b56a', 'c9a85c', 'c9a85c', 'c9a85c') } }; }
/** 레벨 선택 화면의 땅. variant 0 마당에서 내려가는 언덕, 1 굴과 굴 사이, 2 구멍 없는 흙, 3 통로를 막은 흙더미. 색은 흙, 돌, 뿌리, 풀, 통로의 흙, 다져진 턱, 나무와 등불 */
export function ground(variant, seed = 0) { return { kind: 12, size: 1, left: -13, right: 13, top: 14, u: { uP: pal('7d573c', 'a89c8c', '5b4230', '7f9f4a', '6b5647', 'a87c55', '9a6a3e', 'e6d9bd'), uVar: variant, uSeed: seed } }; }
