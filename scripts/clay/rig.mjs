// 닭의 뼈대. 품종(생김새)과 되돌아간 정도(0에서 1)를 받아서, 점토를 빚을 자리와 굵기를 숫자로 내준다.
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hex = (s) => [0, 2, 4].map((i) => { const v = parseInt(s.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });

/** 품종. fin 은 다 되돌아갔을 때 저마다 달라지는 점이다. */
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
  for (const [k, v] of Object.entries({ cBody: 'body', cBelly: 'belly', cWing: 'wing', cFan: 'fan', cNeck: 'neck', cLeg: 'leg', cRed: 'red', cBeak: 'beak', cSkin: 'leg' })) u[k] = hex(b.color[v]);
  const fanL = u.uFan[2] * 1.1;
  const left = Math.min(-rx, u.uFan[0] - fanL * Math.abs(Math.cos(u.uFan[3])), u.uTail3[0] - 0.15);
  const right = Math.max(u.uHead[0] + hr + Math.max(u.uBeak[0], u.uSnout[0] * 1.12 + u.uSnout[1] * 0.5 - hr * 0.6), hand[0] + 0.25 + u.uClaw * 0.10 * A, feet[0][0] + u.uToe[0] * 1.6) + 0.06;
  return { u, size, left, right, top: u.uHead[1] + hr * 0.7 + u.uComb[0] * 0.62 };
}

/** 족제비. 걷는 정도(step), 몸을 굽힌 정도(arch), 고개(nod: 아래로), 입(gape) */
export function weasel({ step = null, arch = 0, nod = 0, gape = 0.05, size = 1, color = {} } = {}) {
  const c = { fur: '80543a', cream: 'f0dfc2', mask: '41281b', ...color };
  const w = step === null ? 0 : step * Math.PI * 2; const hop = step === null ? 0 : Math.max(0, Math.sin(w)) * 0.10; const cv = arch + (step === null ? 0 : Math.sin(w) * 0.10);
  const hip = [-0.92, 0.66 + hop * 0.6, 0, 0.33], mid = [-0.10, 0.80 + cv * 0.9 + hop, 0, 0.285], sho = [0.68, 0.68 + hop * 0.5, 0, 0.32];
  const hd = [1.20 - nod * 0.05, 1.10 + hop * 0.4 - nod * 0.72, 0, 0.36], ns = [1.7, 1.0, 0, 0.1];
  const t = [[-1.45, 0.70, 0, 0.17], [-1.98, 0.86, 0, 0.185], [-2.45, 1.16, 0, 0.09]];
  const fx = (base, ph) => { const s = step === null ? 0 : Math.sin(w + ph); const l = step === null ? 0 : Math.max(0, Math.cos(w + ph)); return [base + s * 0.26, 0.085 + l * 0.16]; };
  const f = [[0.74, 0], [0.66, 0.6], [-0.86, Math.PI], [-0.96, Math.PI + 0.6]].map(([x, ph], i) => { const [a, y] = fx(x, ph); return [a, y, i % 2 ? -0.20 : 0.20, 0.080]; });
  return { kind: 1, size, left: -2.6, right: 1.85, top: 1.7, u: { uW: [hip, mid, sho, hd, ns, ...t, ...f].flat(), uFur: hex(c.fur), uCream: hex(c.cream), uMask: hex(c.mask), uGape: gape } };
}
export function egg({ w = 0.30, h = 0.39, tilt = 0, color = 'ecdcc0', size = 1, broken = false, crack = 0 } = {}) {
  return { kind: broken ? 3 : 2, size, left: broken ? -0.8 : -w - 0.06, right: broken ? 0.95 : w + 0.06, top: h * 2.1, u: { uEgg: [w, h, tilt, crack], uShell: hex(color) } };
}
export { hex, mix, clamp };
const pal = (...a) => a.flatMap(hex);
/** 닭장, 천적의 굴, 들판 */
export function coop() { return { kind: 4, size: 1, left: -1.95, right: 3.05, top: 4.1, u: { uP: pal('a8402c', '8a7f6b', 'efe3c6', 'efe3c6', 'efe3c6', 'efe3c6', 'efe3c6', 'efe3c6') } }; }
export function den() { return { kind: 5, size: 1, left: -2.6, right: 3.2, top: 3.4, u: { uP: pal('7a5236', '9a948a', '9a948a', '6f8f45', '7c9a4a', '6f8f45', '6f8f45', '6f8f45') } }; }
export function field(wide = 1) { return { kind: 6, size: 1, left: -13, right: 13, top: 14, u: { uP: pal('7fa35a', 'b3aa9c', 'e9dcc0', '86a94c', '93b166', '9fbf8c', 'a9c8b4', 'fbf6ea'), uWide: wide } }; }
/** 굴속 배경. variant 1 굴 입구(왼쪽이 바깥으로 열림), 2 굴속. len 은 판의 길이 */
export function burrow(variant, len) { return { kind: 7, size: 1, left: -13, right: 13, top: 14, u: { uP: pal('6b5647', 'aaa398', '4a382c', '6f8f45', '86a94c', '443428', 'e59a8e', '7c9850'), uVar: variant, uLen: len } }; }
/** 지렁이 밭. worms 마릿수, thick 굵기, wig 꿈틀거림 */
export function patch({ worms = 3, thick = 0.07, wig = 0 } = {}) { return { kind: 8, size: 1, left: -1.8, right: 1.8, top: 1.4, u: { uP: pal('4f3423', '6a4630', 'efe3c6', 'efe3c6', 'efe3c6', 'efe3c6', 'e8998c', 'efe3c6'), uWorm: [worms, thick, wig] } }; }
/** 뼈(0)와 지렁이(1) */
export function icon(v) { return { kind: 9, size: 1, left: -1.0, right: 1.0, top: 1.6, u: { uP: pal('efe6cf', 'efe3c6', 'efe3c6', 'efe3c6', 'efe3c6', 'efe3c6', 'e8998c', 'efe3c6'), uVar: v } }; }
/** 굴속에 있는 천적의 굴: 풀 대신 마른 짚이 덮여 있다 */
export function denIn() { return { kind: 5, size: 1, left: -2.6, right: 3.2, top: 3.4, u: { uP: pal('6b4a32', '8f887c', '8f887c', 'c9a85c', 'd2b56a', 'c9a85c', 'c9a85c', 'c9a85c') } }; }
