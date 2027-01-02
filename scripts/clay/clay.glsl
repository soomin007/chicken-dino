#version 300 es
precision highp float;
precision highp int;
#ifndef KIND
#define KIND 0
#endif

uniform vec2 uOrigin;     // 이 그림 칸의 왼쪽 아래 화소
uniform vec2 uCell;       // 칸 크기(화소)
uniform float uScale;     // 화소 하나가 몇 단위인가
uniform vec2 uLook;       // 화면 가운데에 놓을 자리(가로, 세로)
uniform float uTilt;      // 카메라가 내려다보는 각도
uniform float uYaw;       // 몸이 보는 사람 쪽으로 돌아선 각도
uniform int uFrame;
uniform int uSprite;      // 1이면 바닥과 뒤 배경 없이 몸만
uniform float uBoil;      // 점토를 매만질 때마다 달라지는 표면
uniform float uShadow;    // 투명하게 구울 때 바닥 그림자의 세기

// 뼈대: 자리와 굵기. 자바스크립트가 채운다.
uniform vec3 uBodyC, uBodyR; uniform float uPitch;
uniform vec4 uChest, uNeck0, uNeck1, uHead;
uniform vec4 uTail0, uTail1, uTail2, uTail3;
uniform vec4 uHip[2], uKnee[2], uAnkle[2], uFoot[2];
uniform vec4 uToe;        // 앞발가락 길이, 굵기, 발톱 길이, 뒷발톱
uniform vec4 uSho[2], uElb[2], uHand[2];
uniform vec4 uWing;       // 크기, 앞뒤 자리, 각도, 두께
uniform vec4 uFan;        // 꽁지깃: x, y, 크기, 각도
uniform vec4 uBeak;       // 길이, 굵기, 벌림, 처짐
uniform vec4 uSnout;      // 턱: 길이, 굵기, 벌림, 이빨
uniform vec4 uComb;       // 볏: 크기, 갈래, 앞뒤, 육수 크기
uniform vec4 uEye;        // 눈: 반지름, 눈꺼풀, 화난 각도, 눈동자
uniform vec3 uEyeP;       // 눈 자리(머리 반지름의 몇 배)
uniform vec2 uWat;        // 육수가 달리는 자리
uniform vec3 cBody, cWing, cFan, cNeck, cLeg, cRed, cBeak, cBelly, cSkin;
uniform vec4 uBack;       // 꼬리, 다리, 앞발, 턱이 되돌아간 정도
uniform vec3 uRuff;       // 목깃: 크기, 자리, 갈래 수
uniform float uFeet;      // 발에 난 깃털
uniform float uSick;      // 갈고리발톱
uniform float uClaw;      // 앞발톱 길이
uniform vec4 uPouch;      // 부푼 울음주머니
uniform vec2 uCrest;      // 볏의 납작함, 뒤로 누운 정도
uniform vec4 uPom; uniform vec3 cPom;   // 머리에 인 깃털 뭉치: 크기, 앞뒤 자리, 높이
uniform vec3 uGround, uWall;
uniform vec3 uP[8];       // 물건마다 쓰는 색

in vec2 vUv;
layout(location=0) out vec4 oCol;

const float PI = 3.14159265;
#define ZERO min(uFrame, 0)

uint gSeed;
uint pcg(uint v){ uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rnd(){ gSeed = pcg(gSeed); return float(gSeed) / 4294967296.0; }

float hash3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
// 울퉁불퉁함을 만드는 격자점의 값. 화면 부품은 정수로 센다.
// 소수로 세는 hash3 은 마지막 fract 직전의 값이 정수에 아주 가까운 격자점(예: (-10, 17, 0) 은 7011.999)에서, 양옆 칸이 같은 격자점을 0.999 와 0.0 으로 다르게 읽는다.
// 그 자리에서 표면이 끊겨 팻말과 널판의 위쪽 가장자리에 4화소짜리 턱이 생겼다(known-issues). 다른 것들은 이미 구운 그림과 같은 모양이 나오게 예전 값을 그대로 쓴다.
#if KIND == 11 || KIND == 12
float lat(vec3 i){ ivec3 q = ivec3(i); return float(pcg(uint(q.x) + pcg(uint(q.y) + pcg(uint(q.z)))) >> 8u) / 16777216.0; }
#else
float lat(vec3 i){ return hash3(i); }
#endif
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(lat(i), lat(i + vec3(1,0,0)), f.x), mix(lat(i + vec3(0,1,0)), lat(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(lat(i + vec3(0,0,1)), lat(i + vec3(1,0,1)), f.x), mix(lat(i + vec3(0,1,1)), lat(i + vec3(1,1,1)), f.x), f.y), f.z);
}

mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float ell(vec3 p, vec3 r){ float k0 = length(p / r); float k1 = length(p / (r * r)); return k0 < 1e-4 ? -min(r.x, min(r.y, r.z)) : k0 * (k0 - 1.0) / k1; }
// 양 끝 굵기가 다른 막대(iq)
float cone(vec3 p, vec4 a, vec4 b){
  vec3 ba = b.xyz - a.xyz; float l2 = max(dot(ba, ba), 1e-6); float rr = a.w - b.w; float a2 = l2 - rr * rr; float il2 = 1.0 / l2;
  vec3 pa = p - a.xyz; float y = dot(pa, ba); float z = y - l2; vec3 q = pa * l2 - ba * y; float x2 = dot(q, q);
  float y2 = y * y * l2; float z2 = z * z * l2; float k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - b.w;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - a.w;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - a.w;
}

// 재질: 1 몸, 2 빨강, 3 다리, 4 눈 흰자, 5 눈동자, 6 발톱과 이빨, 7 날개, 8 꽁지, 9 바닥, 10 벽, 11 입속, 12 부리, 13 목
vec2 un(vec2 a, vec2 b){ return a.x < b.x ? a : b; }

float leg(vec3 p, int i, out float shank, out float claw){
  vec4 h = uHip[i], k = uKnee[i], a = uAnkle[i], f = uFoot[i];
  float thigh = cone(p, h, k);
  float shin = cone(p, vec4(k.xyz, k.w * 0.86), a);
  float meta = cone(p, a, f);
  shank = smin(shin, meta, 0.06);
  float toes = 1e3; claw = 1e3;
  float L = uToe.x, r = uToe.y;
  for (int j = 0; j < 3; j++){
    float ang = (float(j) - 1.0) * 0.52 + (i == 0 ? 0.12 : -0.12);
    vec3 d = vec3(cos(ang), 0.0, sin(ang));
    float len = L * (j == 1 ? 1.12 : 0.94);
    vec3 e = f.xyz + d * len; e.y = r * 0.95;
    toes = smin(toes, cone(p, vec4(f.xyz, f.w), vec4(e, r)), 0.05);
    vec3 c0 = e + d * r * 0.55 + vec3(0.0, r * 0.25, 0.0);
    claw = min(claw, cone(p, vec4(c0, r * 0.62), vec4(e + d * (r * 0.8 + uToe.z) + vec3(0.0, -r * 0.45, 0.0), r * 0.16)));
  }
  vec3 b = f.xyz + vec3(-L * 0.55, 0.0, 0.0); b.y = r * 0.9;
  toes = smin(toes, cone(p, vec4(f.xyz, f.w * 0.9), vec4(b, r * 0.7)), 0.05);
  if (uToe.w > 0.0){
    vec3 s0 = mix(a.xyz, f.xyz, 0.45) - vec3(a.w * 0.6, 0.0, 0.0);
    claw = min(claw, cone(p, vec4(s0, a.w * 0.62), vec4(s0 + vec3(-uToe.w, uToe.w * 0.35, 0.0), 0.012)));
  }
  if (uSick > 0.0){
    float sg = i == 0 ? 1.0 : -1.0;
    vec3 a0 = f.xyz + vec3(L * 0.46, r * 0.9, sg * r * 1.7), a1 = a0 + vec3(uSick * 0.10, uSick * 0.52, 0.0), a2 = a1 + vec3(uSick * 0.42, uSick * 0.20, 0.0), a3 = a2 + vec3(uSick * 0.34, -uSick * 0.26, 0.0);
    toes = smin(toes, cone(p, vec4(f.xyz, f.w * 0.8), vec4(a0, r * 1.05)), 0.05); toes = smin(toes, cone(p, vec4(a0, r * 1.05), vec4(a1, r * 0.95)), 0.05);
    claw = min(claw, smin(cone(p, vec4(a1, r * 0.80), vec4(a2, r * 0.58)), cone(p, vec4(a2, r * 0.58), vec4(a3, 0.016)), 0.04));
  }
  shank = smin(shank, toes, 0.07);
  if (uFeet > 0.0){
    float fl = ell(p - (f.xyz + vec3(0.02, 0.16, 0.0)), vec3(0.30, 0.2, 0.24) * uFeet);
    thigh = min(thigh, fl);
    thigh = smin(thigh, cone(p, vec4(k.xyz, k.w * 1.5), vec4(mix(a.xyz, f.xyz, 0.4), a.w * 2.2)), 0.15);
  }
  return thigh;
}

vec2 creature(vec3 p){
  vec2 res = vec2(1e3, 0.0);
  // 몸통
  vec3 q = p - uBodyC; q.xy = rot(uPitch) * q.xy;
  float body = ell(q, uBodyR);
  body = smin(body, length(p - uChest.xyz) - uChest.w, 0.45);
  float skin = 1e3;
  if (uTail0.w > 0.02){
    float t = cone(p, uTail0, uTail1); t = smin(t, cone(p, uTail1, uTail2), 0.16); t = smin(t, cone(p, uTail2, uTail3), 0.12);
    skin = min(skin, t);
  }
  float neck = cone(p, uNeck0, uNeck1);
  float head = length(p - uHead.xyz) - uHead.w;

  // 다리
  float shank = 1e3, claw = 1e3;
  for (int i = ZERO; i < 2; i++){
    float s, c; float th = leg(p, i, s, c);
    if (uBack.y > 0.5) skin = min(skin, smin(th, s, 0.10)); else { body = smin(body, th, 0.16); shank = min(shank, s); }
    claw = min(claw, c);
  }
  // 앞발
  if (uSho[0].w > 0.01){
    for (int i = ZERO; i < 2; i++){
      float ar = smin(cone(p, uSho[i], uElb[i]), cone(p, uElb[i], uHand[i]), 0.05);
      skin = min(skin, ar);
      for (int j = 0; j < 3; j++){
        float a = (float(j) - 1.0) * 0.55;
        vec3 d = normalize(vec3(cos(a) * 0.9, sin(a) * 0.75 - 0.35, 0.12 * (i == 0 ? 1.0 : -1.0)));
        float r = uHand[i].w;
        skin = min(skin, cone(p, vec4(uHand[i].xyz, r * 0.62), vec4(uHand[i].xyz + d * r * 1.55, r * 0.46))); claw = min(claw, cone(p, vec4(uHand[i].xyz + d * r * 1.6, r * (0.40 + 0.05 * uClaw)), vec4(uHand[i].xyz + d * r * (1.7 + 0.85 * uClaw) - vec3(0.0, r * 0.16 * uClaw * uClaw, 0.0), r * (0.09 + 0.03 * uClaw))));
      }
    }
  }
  // 턱: 부리가 길어지고 두꺼워져서 된다
  float hd = head;
  vec3 h = p - uHead.xyz;
  float R = uHead.w;
  float beak = 1e3, mouth = 1e3, teeth = 1e3;
  if (uSnout.x > 0.02){
    float L = uSnout.x, T = uSnout.y, G = uSnout.z, tr = uSnout.w;
    vec3 u = h - vec3(R * 0.28, -R * 0.04, 0.0);
    vec3 uu = u; uu.xy = rot(G * 0.35) * uu.xy;                       // 위턱은 살짝 들린다
    float up = cone(uu * vec3(1.0, 1.0, 0.88), vec4(0.0, T * 0.16, 0.0, T), vec4(L, T * 0.02, 0.0, T * 0.60));
    up = smin(up, length((uu - vec3(L * 1.02, T * 0.46, 0.0)) * vec3(1.0, 1.0, 0.8)) - T * 0.26, 0.12);   // 콧등
    up = max(up, -(uu.y + T * 0.34));
    vec3 ul = u - vec3(-R * 0.05, -T * 0.40, 0.0); ul.xy = rot(-G) * ul.xy;                                // 아래턱은 벌어진다
    float lo = cone(ul * vec3(1.0, 1.0, 0.90), vec4(0.0, 0.0, 0.0, T * 0.74), vec4(L * 0.92, 0.0, 0.0, T * 0.46));
    lo = max(lo, ul.y - T * 0.02);
    vec3 nn = vec3(uu.x - L * 1.12, uu.y - T * 0.50, abs(uu.z) - T * 0.24); up = max(up, -(length(nn) - T * 0.10));
    beak = min(up, lo) - 0.015;
    vec3 um = u; um.xy = rot(-G * 0.32) * um.xy;
    mouth = cone(um * vec3(1.0, 1.0, 1.10), vec4(0.0, -T * 0.32, 0.0, T * 0.62), vec4(L * 0.62, -T * 0.32, 0.0, T * 0.26));
    if (tr > 0.0){
      float st = L / 5.6; float xi = clamp(floor((uu.x - st * 0.4) / st), 0.0, 5.0); float cx = st * (0.9 + xi);
      float w = mix(T, T * 0.60, cx / L) / 0.88 * 0.80;
      vec3 t = vec3(uu.x - cx, uu.y + T * 0.32, abs(uu.z) - w);
      teeth = cone(t, vec4(0.0, 0.02, 0.0, tr), vec4(0.0, -tr * 1.8, 0.0, tr * 0.30));
      float xl = clamp(floor((ul.x - st * 0.7) / st), 0.0, 4.0); float cl = st * (1.2 + xl);
      float wl = mix(T * 0.74, T * 0.46, cl / (L * 0.92)) / 0.90 * 0.76;
      vec3 tl = vec3(ul.x - cl, ul.y - T * 0.02, abs(ul.z) - wl);
      teeth = min(teeth, cone(tl, vec4(0.0, -0.02, 0.0, tr * 0.86), vec4(0.0, tr * 1.5, 0.0, tr * 0.28)));
    }
  }
  if (uBeak.x > 0.02){
    vec3 u = h - vec3(R * 0.78, -R * 0.08, 0.0);
    vec3 uu = u; uu.xy = rot(uBeak.z * 0.35) * uu.xy;
    float up = cone(uu * vec3(1.0, 1.0, 0.9), vec4(0.0, uBeak.y * 0.25, 0.0, uBeak.y), vec4(uBeak.x, -uBeak.w, 0.0, 0.035));
    vec3 ul = u - vec3(0.0, -uBeak.y * 0.45, 0.0); ul.xy = rot(-uBeak.z) * ul.xy;
    float lo = cone(ul, vec4(0.0, 0.0, 0.0, uBeak.y * 0.62), vec4(uBeak.x * 0.72, -uBeak.w * 0.4, 0.0, 0.03));
    beak = min(beak, min(up, lo));
    if (uBeak.z > 0.15) mouth = min(mouth, cone(u, vec4(0.0, -uBeak.y * 0.2, 0.0, uBeak.y * 0.55), vec4(uBeak.x * 0.5, -uBeak.y * 0.3, 0.0, 0.02)));
  }

  float neckHead = smin(neck, hd, 0.22);
  body = smin(body, neckHead, 0.30);
  float isNeck = min(neck, head + 0.02);

  float id = 1.0;
  if (isNeck < body + 0.10 && p.y > uNeck0.y - uNeck0.w * 0.15) id = 13.0;
  res = un(res, vec2(body, id));
  res = un(res, vec2(skin, 14.0));
  res = un(res, vec2(shank, 3.0));
  res = un(res, vec2(claw, 6.0));
  res = un(res, vec2(beak, 12.0));
  res = un(res, vec2(mouth, 11.0));
  res = un(res, vec2(teeth, 6.0));

  if (uRuff.x > 0.01){
    vec3 ax = normalize(uNeck1.xyz - uNeck0.xyz); vec3 o = mix(uNeck0.xyz, uNeck1.xyz, uRuff.y); vec3 v = p - o;
    float y = dot(v, ax); vec3 sd = normalize(vec3(-ax.y, ax.x, 0.0)); float a1 = atan(v.z, dot(v, sd));
    float n = uRuff.z; float cell = 2.0 * PI / n; float rf = 1e3;
    for (int j = -1; j < 2; j++){
      float id = floor(a1 / cell + 0.5) + float(j); float th = id * cell;
      vec3 dir = sd * cos(th) + vec3(0.0, 0.0, 1.0) * sin(th);
      float rr = mix(uNeck0.w, uNeck1.w, uRuff.y) * 1.02;
      vec3 q0 = o + dir * rr * 0.92, q1 = o + dir * (rr + uRuff.x * 0.34) - ax * uRuff.x * 1.05;
      vec3 m = p - (q0 + q1) * 0.5; vec3 L = normalize(q1 - q0); float along = dot(m, L); vec3 tn = normalize(cross(L, dir)); float side = dot(m, tn); vec3 nn = cross(tn, L); float out1 = dot(m, nn);
      rf = min(rf, ell(vec3(along, side, out1), vec3(length(q1 - q0) * 0.64, rr * cell * 0.60, uRuff.x * 0.30)));
    }
    res = un(res, vec2(rf * 0.9, 13.0));
  }
  // 날개: 몸에 눌러 붙인 납작한 점토 조각
  if (uWing.x > 0.02){
    vec3 w = p - uBodyC; w.z = abs(w.z); w.xy = rot(-uWing.z) * (w.xy - vec2(uWing.y, 0.06));
    float S = uWing.x;
    w.z -= uBodyR.z * 0.90; w.yz = rot(-0.12) * w.yz;
    float wg = ell(w - vec3(0.12 * S, 0.0, 0.0), vec3(0.46, 0.34, uWing.w) * S);
    for (int j = 0; j < 3; j++){
      float f = float(j);
      vec3 v = w - vec3(-0.30 - 0.05 * f, 0.10 - 0.15 * f, 0.01 * f) * S; v.xy = rot(0.30 - 0.16 * f) * v.xy;
      wg = smin(wg, ell(v, vec3(0.36 - 0.05 * f, 0.105, uWing.w * 0.72) * S), 0.035 * S);
    }
    res = un(res, vec2(wg, 7.0));
  }
  // 꽁지깃
  if (uFan.z > 0.02){
    float S = uFan.z; vec3 v0 = p - vec3(uFan.xy, 0.0);
    float fan = 1e3;
    for (int j = 0; j < 5; j++){
      float f = float(j) - 2.0;
      vec3 v = v0; v.z -= f * 0.055 * S; v.xy = rot(uFan.w + f * 0.25) * v.xy; v.yz = rot(f * 0.10) * v.yz;
      float L = (0.62 - abs(f - 0.6) * 0.055) * S;
      v.x -= L * 0.72; v.y -= v.x * v.x * 0.16 / S * -1.0;
      fan = smin(fan, ell(v, vec3(L, 0.135 * S, 0.06 * S)), 0.025 * S);
    }
    res = un(res, vec2(fan, 8.0));
  }
  // 볏과 육수
  if (uComb.x > 0.02){
    float S = uComb.x; float cb = 1e3; float fl = uCrest.x;
    vec3 v = h - vec3(uComb.z, R * 0.70, 0.0); vec3 w = v * vec3(1.0, 1.0, fl);
    for (int j = 0; j < 6; j++){
      float f = float(j); if (f >= uComb.y) break;
      float t = f / max(uComb.y - 1.0, 1.0);
      float ang = mix(2.75, 0.85, t) + uCrest.y; float len = (0.30 + 0.17 * sin(t * PI * 0.95 + 0.35)) * S;
      vec2 c0 = vec2(mix(-0.12, 0.16, t), 0.02) * S; vec2 c1 = c0 + vec2(cos(ang), sin(ang)) * len;
      cb = smin(cb, cone(w, vec4(c0, 0.0, 0.085 * S), vec4(c1, 0.0, 0.135 * S)), 0.028 * S);
    }
    res = un(res, vec2(cb / fl, 2.0));
  }
  if (uComb.w > 0.02){
    float S = uComb.w; vec3 v = h - vec3(uWat, 0.0); v.z = abs(v.z) - 0.060 * S;
    float wt = cone(v * vec3(1.0, 1.0, 1.25), vec4(0.0, 0.0, 0.0, 0.075 * S), vec4(-0.02 * S, -0.24 * S, 0.0, 0.130 * S)) / 1.25;
    res = un(res, vec2(wt, 2.0));
  }
  if (uPouch.w > 0.02){
    float pc = ell(p - uPouch.xyz, uPouch.w * vec3(0.92, 1.12, 0.98));
    res = un(res, vec2(pc, 2.0));
  }
  // 머리에 인 깃털 뭉치: 작은 공 여럿을 뭉쳐 눈 위까지 덮는다
  if (uPom.x > 0.02){
    float S = uPom.x; vec3 v = h - vec3(uPom.y, R * uPom.z, 0.0);
    float pm = length(v) - S * 0.78;
    for (int j = 0; j < 8; j++){ float f = float(j); float a = f * 0.785 + 0.3; vec3 o = vec3(cos(a) * 0.58, 0.10 + 0.30 * sin(f * 2.4), sin(a) * 0.58) * S; pm = smin(pm, length(v - o) - S * 0.46, 0.08 * S); }
    res = un(res, vec2(pm, 15.0));
  }
  // 눈
  {
    vec3 v = h; v.z = abs(v.z); float r = uEye.x;
    vec3 c = uEyeP * R;
    vec3 e = v - c;
    float ball = length(e) - r;
    res = un(res, vec2(ball, 4.0));
    vec3 g = normalize(vec3(0.42, -0.02, 0.90));
    float pu = ell(e - g * r * 0.90, vec3(uEye.w, uEye.w, uEye.w * 0.55));
    res = un(res, vec2(pu, 5.0));
    // 눈꺼풀: 눈알보다 조금 큰 공을 비스듬히 잘라 얹는다
    vec3 l = e; l.xy = rot(uEye.z) * l.xy;
    float lid = max(length(e) - r * 1.17, -(l.y - r * (1.0 - 2.0 * uEye.y)));
    res = un(res, vec2(lid - 0.008, 13.0));
  }
  return res;
}

vec3 toBody(vec3 p){ p.xz = rot(uYaw) * p.xz; return p; }

#if KIND == 1
uniform vec4 uW[12];      // 네발 천적: 엉덩이, 허리, 어깨, 머리, 코끝, 꼬리 셋, 다리 끝 넷
uniform vec3 uFur, uCream, uMask;
uniform float uGape;
uniform vec4 uShape;      // 귀 크기, 귀 길이, 주둥이 길이, 무늬(0 족제비, 1 오소리, 2 여우)
uniform vec4 uLook2;      // 주둥이 굵기, 눈 크기, 눈꼬리
uniform float uBig;       // 몸 전체의 크기
uniform vec4 uBag; uniform vec3 uBagC;   // 등에 진 자루
vec2 thing(vec3 p){
  p /= uBig;
  vec4 hip = uW[0], mid = uW[1], sho = uW[2], hd = uW[3];
  float body = smin(cone(p, hip, mid), cone(p, mid, sho), 0.20);
  float tail = smin(cone(p, vec4(hip.xyz + vec3(-hip.w * 0.55, 0.02, 0.0), hip.w * 0.42), uW[5]), smin(cone(p, uW[5], uW[6]), cone(p, uW[6], uW[7]), 0.10), 0.12);
  float head = ell(p - hd.xyz, vec3(hd.w * 1.16, hd.w * 0.96, hd.w * 0.98));
  body = smin(body, cone(p, vec4(sho.xyz, sho.w * 0.92), vec4(hd.xyz - vec3(hd.w * 0.3, hd.w * 0.15, 0.0), hd.w * 0.78)), 0.20);
  body = smin(body, head, 0.14); body = smin(body, tail, 0.10);
  for (int i = ZERO; i < 4; i++){
    vec4 f = uW[8 + i]; vec4 b0 = i < 2 ? sho : hip; vec3 top = vec3(b0.x + (i < 2 ? -0.02 : 0.04), b0.y - b0.w * 0.25, f.z * 0.9);
    vec3 kn = mix(top, f.xyz, 0.55) + vec3(i < 2 ? -0.05 : 0.08, 0.0, 0.0);
    float lg = smin(cone(p, vec4(top, b0.w * 0.52), vec4(kn, f.w * 1.35)), cone(p, vec4(kn, f.w * 1.35), vec4(f.xyz, f.w)), 0.06);
    lg = smin(lg, cone(p, vec4(f.xyz, f.w), vec4(f.xyz + vec3(f.w * 1.9, -f.w * 0.10, 0.0), f.w * 0.86)), 0.04);
    body = smin(body, lg, 0.08);
  }
  vec2 res = vec2(body, 1.0);
  // 주둥이: 크림색 덩어리 둘과 코. 주둥이가 길면 턱과 이와 코가 함께 앞으로 나간다
  vec3 u = p - hd.xyz; float R = hd.w; float ml = (uShape.z - 1.0) * R * 1.04, mw = uLook2.x;
  float muz = ell(vec3(u.x - R * 0.92 - ml * 0.5, u.y + R * 0.20, abs(u.z) - R * 0.20 * mw), vec3(R * 0.52 + ml * 0.5, R * 0.30, R * 0.34 * mw));
  vec3 lj = u - vec3(R * 0.62, -R * 0.46, 0.0); lj.xy = rot(-uGape) * lj.xy;
  float jaw = cone(lj, vec4(0.0, 0.0, 0.0, R * 0.26 * mw), vec4(R * 0.62 + ml, 0.0, 0.0, R * 0.17 * mw));
  res = un(res, vec2(smin(muz, jaw, 0.03), 7.0));
  if (uGape > 0.12) res = un(res, vec2(ell(u - vec3(R * 0.86 + ml * 0.5, -R * 0.42, 0.0), vec3(R * 0.42 + ml * 0.5, R * 0.20, R * 0.26 * mw)), 11.0));
  vec3 tt = vec3(u.x - R * 1.26 - ml, u.y + R * 0.46, abs(u.z) - R * 0.12 * mw);
  res = un(res, vec2(cone(tt, vec4(0.0, 0.03, 0.0, R * 0.085), vec4(0.0, -R * 0.20, 0.0, R * 0.030)), 6.0));
  res = un(res, vec2(ell(u - vec3(R * 1.42 + ml, R * 0.00, 0.0), vec3(R * 0.17, R * 0.14, R * 0.20)), 5.0));
  // 귀: 길쭉한 귀는 끝이 뾰족하다
  float es = uShape.x, et = uShape.y;
  vec3 e = vec3(u.x + R * 0.36, u.y - R * (0.86 + 0.30 * (es * et - 1.0)), abs(u.z) - R * 0.62); e.yz = rot(0.35) * e.yz;
  vec3 er = vec3(R * 0.20 * es, R * 0.36 * es * et, R * 0.30 * es);
  float tp = 1.0 + (et - 1.0) * 0.8 * clamp(e.y / er.y, -1.0, 1.0); vec3 e2 = vec3(e.x * tp, e.y, e.z * tp);
  float ear = max(ell(e2, er), -(ell(e2 - vec3(er.x * 0.85, R * 0.02, 0.0), vec3(er.x * 0.80, er.y * 0.70, er.z * 0.667)))) / max(1.0, 1.0 + (et - 1.0) * 0.8);
  res = un(res, vec2(ear, 14.0));
  // 눈
  vec3 c = vec3(R * 0.52, R * 0.36, R * 0.60); vec3 v = vec3(u.xy, abs(u.z)) - c; float r = R * 0.29 * uLook2.y;
  res = un(res, vec2(length(v) - r, 4.0));
  vec3 g = normalize(vec3(0.55, -0.08, 0.82)); res = un(res, vec2(ell(v - g * r * 0.90, vec3(r * 0.46, r * 0.46, r * 0.26)), 5.0));
  vec3 l = v; l.xy = rot(-uLook2.z) * l.xy; res = un(res, vec2(max(length(v) - r * 1.18, -(l.y - r * 0.30)) - 0.006, 13.0));
  // 등에 진 자루: 속에 든 알들이 불룩불룩 비치고, 주둥이는 끈으로 묶었다
  if (uBag.w > 0.01){
    vec3 q = p - uBag.xyz; float S = uBag.w;
    float bag = ell(q, vec3(S * 1.05, S * 0.95, S * 0.90));
    bag = smin(bag, length(q - vec3(S * 0.55, S * 0.25, S * 0.35)) - S * 0.42, 0.10);
    bag = smin(bag, length(q - vec3(-S * 0.55, S * 0.10, -S * 0.20)) - S * 0.45, 0.10);
    bag = smin(bag, length(q - vec3(0.0, -S * 0.20, S * 0.50)) - S * 0.44, 0.10);
    vec3 k = q - vec3(-S * 0.10, S * 0.95, 0.0);
    bag = smin(bag, cone(k, vec4(0.0, -S * 0.10, 0.0, S * 0.20), vec4(S * 0.05, S * 0.22, 0.0, S * 0.10)), 0.06);
    bag = smin(bag, cone(k, vec4(S * 0.05, S * 0.22, 0.0, S * 0.10), vec4(-S * 0.12, S * 0.42, 0.0, S * 0.19)), 0.03);
    res = un(res, vec2(bag, 15.0));
    res = un(res, vec2(length(vec2(length(k.xz - vec2(S * 0.03, 0.0)) - S * 0.115, k.y - S * 0.20)) - S * 0.035, 13.0));
  }
  res.x *= uBig;
  return res;
}
#elif KIND == 2
uniform vec4 uEgg;        // 너비, 높이, 기울기, 금 간 정도
uniform vec3 uShell;
vec2 thing(vec3 p){
  vec3 q = p - vec3(0.0, uEgg.y * 0.97, 0.0); q.xy = rot(uEgg.z) * q.xy;
  float k = 1.0 + 0.16 * q.y / uEgg.y; q.xz *= k;
  return vec2(ell(q, vec3(uEgg.x, uEgg.y, uEgg.x)) * 0.86, 1.0);
}
#elif KIND == 3
uniform vec4 uEgg; uniform vec3 uShell;
float shell(vec3 q, float side, float ph){
  vec3 b = q; float k = 1.0 + 0.16 * b.y / uEgg.y; b.xz *= k;
  float o = ell(b, vec3(uEgg.x, uEgg.y, uEgg.x)), i = ell(b, vec3(uEgg.x, uEgg.y, uEgg.x) - 0.055);
  float a = atan(q.z, q.x); float zig = abs(fract(a * 1.45 + ph) - 0.5) * 0.30 - 0.075;
  return max(max(o, -i), side * (q.y + zig)) * 0.62;
}
vec2 thing(vec3 p){
  vec3 q = p - vec3(-0.42 * uEgg.x, uEgg.y * 0.90, 0.0); q.xy = rot(-0.30) * q.xy;
  float d = shell(q, 1.0, 0.0);
  vec3 w = p - vec3(uEgg.x * 1.65, uEgg.x * 0.92, 0.25); w.xy = rot(1.95) * w.xy;
  d = min(d, shell(w, -1.0, 0.3));
  vec3 c = p - vec3(-uEgg.x * 1.9, 0.05, 0.4); c.xy = rot(0.3) * c.xy; d = min(d, ell(c, vec3(0.16, 0.035, 0.12)));
  return vec2(d, 1.0);
}
#endif


#if KIND >= 4
float box(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
#endif
#if KIND == 4
// 닭장: 붉은 널판, 크림색 테두리, 둥근 문, 오르내리는 널다리
uniform vec2 uCoop;       // 뼈로 덧댔는가, 문을 넓혔는가
// 뼈 하나. 가운데 대의 양 끝에 둥근 마디가 둘씩 달린다. side 는 마디가 벌어지는 쪽
float boneAt(vec3 p, vec3 a, vec3 b, vec3 side, float r){
  float d = cone(p, vec4(a, r), vec4(b, r));
  for (int i = 0; i < 4; i++){ vec3 o = (i < 2 ? a : b) + side * ((i % 2 == 0) ? 1.0 : -1.0) * r * 1.15; d = smin(d, length(p - o) - r * 1.5, r * 0.6); }
  return d;
}
vec2 thing(vec3 p){
  float gw = 0.44 + 0.30 * uCoop.y, ac = 0.46 - 0.20 * uCoop.y;   // 문의 반 너비, 둥근 윗부분이 시작하는 높이
  vec3 q = p - vec3(0.0, 1.62, 0.0); float gr = abs(fract(q.x * 1.9 + 0.5) - 0.5); float gz = abs(fract(q.z * 1.9 + 0.5) - 0.5);
  float groove = 0.055 * smoothstep(0.10, 0.0, mix(gz, gr, step(1.02, abs(q.z))));
  float wall = box(q, vec3(1.50, 1.10, 1.10), 0.07) + groove;
  vec3 g = p - vec3(0.0, 2.70, 0.0); float gab = max(max(box(g - vec3(0.0, 0.32, 0.0), vec3(1.46, 0.75, 1.06), 0.05), dot(vec2(abs(g.z), g.y), normalize(vec2(0.92, 1.12))) - 0.72), -g.y);
  wall = min(wall, gab);
  vec3 d = p - vec3(1.50, 1.12, 0.0); vec3 db = d - vec3(0.0, (ac - 0.46) * 0.5, 0.0); float hole = min(box(db, vec3(0.50, (ac + 0.46) * 0.5, gw), 0.05), max(length((d - vec3(0.0, ac, 0.0)).yz) - gw, abs(d.x) - 0.5));
  wall = max(wall, -hole);
  vec2 res = vec2(wall, 1.0);
  vec3 w = p - vec3(-0.30, 1.86, 1.10); float win = length(w.xy); res = un(res, vec2(max(max(win - 0.42, 0.28 - win), abs(w.z) - 0.10) - 0.03, 3.0));
  res = un(res, vec2(max(win - 0.32, abs(w.z) - 0.02), 11.0));
  res = un(res, vec2(min(box(w, vec3(0.05, 0.34, 0.07), 0.03), box(w, vec3(0.34, 0.05, 0.07), 0.03)), 3.0));
  float fr = min(max(length((d - vec3(0.0, ac, 0.0)).yz) - gw - 0.12, -(d.y - ac)), box(db, vec3(0.05, (ac + 0.46) * 0.5, gw + 0.12), 0.02)); fr = max(max(fr, -hole), abs(d.x - 0.02) - 0.07); res = un(res, vec2(fr, 3.0));
  vec3 dk = p - vec3(1.10, 1.15 + 0.20 * uCoop.y, 0.0); res = un(res, vec2(box(dk, vec3(0.05, 0.60 + 0.22 * uCoop.y, gw + 0.08), 0.02), 11.0));
  // 지붕: 겹쳐 얹은 널
  vec3 r0 = vec3(p.x, p.y - 3.82, abs(p.z)); r0.yz = rot(-0.88) * r0.yz; float row = floor(clamp((r0.y + 0.0) * -2.6, 0.0, 4.0));
  float roof = 1e3; for (int j = -1; j < 2; j++){ float k = clamp(row + float(j), 0.0, 4.0); vec3 t = r0 - vec3(0.0, -(k + 0.5) / 2.6, 0.07 - 0.0 * k); t.yz = rot(0.10) * t.yz; roof = min(roof, box(t, vec3(1.78, 0.26, 0.055), 0.04)); }
  vec3 r1 = vec3(p.x, p.y - 3.86, p.z); roof = min(roof, box(r1, vec3(1.82, 0.10, 0.13), 0.06)); res = un(res, vec2(roof, 2.0));
  // 기둥과 널다리
  vec3 c = vec3(abs(p.x) - 1.28, p.y - 0.30, abs(p.z) - 0.90); res = un(res, vec2(box(c, vec3(0.13, 0.34, 0.13), 0.05), 3.0));
  vec3 m = p - vec3(2.12, 0.36, 0.0); m.xy = rot(-0.50) * m.xy; float ra = box(m, vec3(0.86, 0.055, gw - 0.04), 0.03); float ru = abs(fract(m.x * 2.4) - 0.5) / 2.4; ra = min(ra, max(max(max(ru - 0.05, abs(m.z) - gw + 0.06), abs(m.y - 0.07) - 0.045), abs(m.x) - 0.84)); res = un(res, vec2(ra * 0.9, 3.0));
  if (uCoop.x > 0.5){
    // 뼈로 덧댄 닭장: 앞벽 아래를 가로지른 뼈, 창 옆에 엇갈려 댄 뼈 둘, 용마루에 얹은 큰 뼈
    float bn = boneAt(p, vec3(-1.18, 0.88, 1.19), vec3(1.18, 0.88, 1.19), vec3(0.0, 1.0, 0.0), 0.085);
    bn = min(bn, boneAt(p, vec3(0.44, 1.38, 1.19), vec3(1.20, 2.34, 1.19), normalize(vec3(-1.0, 0.8, 0.0)), 0.075));
    bn = min(bn, boneAt(p, vec3(1.20, 1.38, 1.22), vec3(0.44, 2.34, 1.22), normalize(vec3(1.0, 0.8, 0.0)), 0.075));
    bn = min(bn, boneAt(p, vec3(-1.50, 4.06, 0.0), vec3(1.50, 4.06, 0.0), vec3(0.0, 0.0, 1.0), 0.10));
    res = un(res, vec2(bn, 6.0));
  }
  return res;
}
#elif KIND == 5
float denHole(vec3 p){ vec3 h = p - vec3(-1.10, 0.98, 1.28); h.xz = rot(-0.30) * h.xz; return ell(h, vec3(0.92, 0.98, 1.25)); }
// 천적의 굴: 흙더미, 어두운 구멍, 돌, 물고 온 깃털
vec2 thing(vec3 p){
  float m = ell(p - vec3(0.45, 0.05, -0.1), vec3(2.25, 3.05, 1.35)); m = smin(m, ell(p - vec3(-0.75, 0.05, 0.20), vec3(1.65, 2.05, 1.30)), 0.6); m = smin(m, ell(p - vec3(1.95, 0.0, 0.15), vec3(1.25, 1.55, 1.15)), 0.5);
  m += (vnoise(p * 1.5) - 0.5) * 0.36 + (vnoise(p * 4.0) - 0.5) * 0.06;
  float hole = denHole(p); m = smin(m, max(hole - 0.24, m - 0.16), 0.12); m = max(m, -hole);
  vec2 res = vec2(m, 1.0);
  for (int j = 0; j < 5; j++){ float f = float(j); vec3 o = vec3(-2.30 + f * 1.02 + hash3(vec3(f, 1.0, 2.0)) * 0.3, 0.10, 1.42 + 0.12 * sin(f * 2.1)); float r = 0.17 + 0.13 * hash3(vec3(f, 4.0, 9.0)); res = un(res, vec2(ell(p - o, vec3(r * 1.25, r * 0.85, r)), 3.0)); }
  // 풀
  for (int j = 0; j < 7; j++){ float f = float(j); float a = -0.75 + f * 0.27; vec3 o = vec3(0.35 + sin(a) * 1.55, 2.55 + cos(a) * 0.42 - abs(a) * 0.45, 0.25 * sin(f * 3.0)); res = un(res, vec2(cone(p, vec4(o, 0.10), vec4(o + vec3(sin(a) * 0.30 + 0.05, 0.50, 0.0), 0.03)), 7.0)); }
  return res;
}
#elif KIND == 6
// 들판: 땅, 겹겹의 언덕, 구름, 울타리, 풀
uniform float uWide;
float hill(vec3 p, float z, float base, float amp, float fq, float ph){ float h = base + amp * (sin(p.x * fq + ph) + 0.5 * sin(p.x * fq * 2.3 + ph * 1.7)); vec3 q = vec3(p.x, p.y - h, p.z - z); return smin(max(q.y, abs(q.z) - 0.55), length(vec2(max(q.y + 0.3, 0.0), q.z)) - 0.55, 0.3) * 0.62; }
vec2 thing(vec3 p){
  vec2 res = vec2(1e3, 1.0);
  res = un(res, vec2(hill(p, -5.2, 2.2, 0.55, 0.32, 0.6), 7.0));
  res = un(res, vec2(hill(p, -8.0, 4.2, 0.85, 0.22, 2.4), 8.0));
  res = un(res, vec2(hill(p, -11.0, 6.3, 1.15, 0.17, 4.4), 13.0));
  // 울타리
  { float px = clamp(floor(p.x / 1.7 + 0.5), -9.0 * uWide, 9.0 * uWide) * 1.7; float tl = (hash3(vec3(px, 3.0, 1.0)) - 0.5) * 0.16; vec3 q = p - vec3(px, 0.78, -3.0); q.xy = rot(tl) * q.xy; float f = box(q, vec3(0.15, 0.82, 0.08), 0.06);
    vec3 r = p - vec3(0.0, 0.62 + 0.03 * sin(p.x * 1.1), -2.92); f = min(f, max(length(r.yz * vec2(1.0, 1.7)) - 0.10, abs(p.x) - 16.0 * uWide)); r.y -= 0.52; f = min(f, max(length(r.yz * vec2(1.0, 1.7)) - 0.10, abs(p.x) - 16.0 * uWide)); res = un(res, vec2(f * 0.8, 3.0)); }
  // 구름
  vec3 pc = p; if (uWide > 1.5) pc.x = mod(p.x + 14.2, 28.4) - 14.2;   // 넓게 구울 때는 구름이 되풀이된다
  for (int j = 0; j < 4; j++){ float f = float(j); vec3 o = vec3(-10.5 + f * 7.1 + 1.2 * sin(f * 5.0), 9.55 + 0.75 * sin(f * 2.7), -13.4); vec3 q = pc - o; if (length(q * vec3(0.5, 1.0, 1.0)) > 2.6){ res = un(res, vec2(length(q * vec3(0.5, 1.0, 1.0)) - 1.9, 4.0)); continue; }
    float c = ell(q, vec3(1.55, 0.62, 0.6)); c = smin(c, ell(q - vec3(-0.75, 0.28, 0.1), vec3(0.75, 0.62, 0.55)), 0.18); c = smin(c, ell(q - vec3(0.35, 0.46, 0.1), vec3(0.9, 0.78, 0.6)), 0.18); res = un(res, vec2(c, 4.0)); }
  // 풀 포기와 돌
  { float zc = -1.9; for (int k = 0; k < 2; k++){ float zz = k == 0 ? -2.35 : 2.55; float id = floor(p.x / 0.92 + 0.5); float jx = hash3(vec3(id, float(k), 7.0)); vec3 q = p - vec3(id * 0.92 + (jx - 0.5) * 0.4, 0.0, zz + (hash3(vec3(id, 2.0, float(k))) - 0.5) * 0.6);
      if (jx > 0.34){ float h = 0.26 + 0.24 * hash3(vec3(id, 9.0, float(k))); float g = 1e3; for (int m = 0; m < 3; m++){ float a = (float(m) - 1.0) * 0.42; g = min(g, cone(q, vec4(a * 0.16, 0.0, 0.0, 0.075), vec4(a * h * 1.1, h, 0.02, 0.022))); } res = un(res, vec2(g * 0.7, 6.0)); }
      else if (jx < 0.10) res = un(res, vec2(ell(q, vec3(0.24, 0.15, 0.19)) * 0.7, 2.0)); else res = un(res, vec2(0.42 + q.y * 0.3, 6.0)); } }
  return res;
}
#elif KIND == 7
// 굴속: 흙바닥, 울퉁불퉁한 뒷벽, 낮은 천장, 박힌 돌, 늘어진 뿌리. uVar 1 이면 왼쪽 끝이 바깥으로 열려 있고, 2 면 벽에서 지렁이가 나오고, 3 이면 지렁이가 없다
uniform float uVar, uLen, uSeed;
float outside(float x){ return uVar < 1.5 ? smoothstep(-uLen * 0.5 + 15.0, -uLen * 0.5 + 8.0, x) : 0.0; }
float hill(vec3 p, float z, float base, float amp, float fq, float ph){ float h = base + amp * (sin(p.x * fq + ph) + 0.5 * sin(p.x * fq * 2.3 + ph * 1.7)); vec3 q = vec3(p.x, p.y - h, p.z - z); return smin(max(q.y, abs(q.z) - 0.55), length(vec2(max(q.y + 0.3, 0.0), q.z)) - 0.55, 0.3) * 0.62; }
float roofY(float x){ return 6.5 + 0.45 * sin(x * 0.37 + uSeed * 1.7) + 0.25 * sin(x * 0.91 + 1.3 + uSeed * 2.9) + outside(x) * 10.0; }
vec2 thing(vec3 p){
  float op = outside(p.x);
  float n = (vnoise(p * 0.55 + uSeed * 3.1) - 0.5) * 0.9 + (vnoise(p * 1.7 + 7.0) - 0.5) * 0.3;
  float back = p.z + 2.7 + n * 0.8 + op * 15.0;
  float top = max(roofY(p.x) - p.y + n * 0.5, p.z - 1.2);
  vec2 res = vec2(smin(back, top, 1.1) * 0.7, 1.0);
  if (uVar < 1.5){ res = un(res, vec2(hill(p, -5.2, 2.2, 0.55, 0.32, 0.6), 7.0)); res = un(res, vec2(hill(p, -8.0, 4.2, 0.85, 0.22, 2.4), 6.0)); }
  // 벽에 박힌 돌
  { float id = floor(p.x / 2.6); float h1 = hash3(vec3(id + uSeed * 13.0, 3.0, 1.0)), h2 = hash3(vec3(id + uSeed * 13.0, 5.0, 2.0)); if (h1 > 0.3){ vec3 o = vec3((id + 0.5) * 2.6 + (h2 - 0.5) * 1.0, 0.9 + h1 * 4.2, -2.55 + (h2 - 0.5) * 0.3 - op * 15.0); float r = 0.30 + 0.34 * h2; res = un(res, vec2(ell(p - o, vec3(r * 1.3, r * 0.85, r)) * 0.8, 2.0)); } }
  // 바닥에 구르는 돌
  { float id = floor(p.x / 1.9 + 0.3); float h1 = hash3(vec3(id + uSeed * 13.0, 8.0, 4.0)); if (h1 > 0.55){ vec3 o = vec3((id + 0.2) * 1.9, 0.02, (h1 > 0.78 ? 2.6 : -1.9) + (h1 - 0.7) * 1.2); float r = 0.14 + 0.2 * hash3(vec3(id + uSeed * 13.0, 1.0, 6.0)); res = un(res, vec2(ell(p - o, vec3(r * 1.3, r * 0.8, r)) * 0.8, 2.0)); } }
  // 천장에서 늘어진 뿌리
  { float id = floor(p.x / 3.3); float h1 = hash3(vec3(id + uSeed * 13.0, 2.0, 9.0)), h2 = hash3(vec3(id + uSeed * 13.0, 6.0, 3.0)); float x0 = (id + 0.5) * 3.3 + (h1 - 0.5) * 1.6; float ry = roofY(x0);
    if (ry < 9.0){ float z0 = -1.9 + h2 * 2.4; float len = 1.1 + 2.0 * h2; vec3 a = vec3(x0, ry + 0.5, z0), m = vec3(x0 + (h1 - 0.5) * 0.7, ry - len * 0.55, z0 + 0.1), e = vec3(x0 + (h2 - 0.5) * 1.1, ry - len, z0 + 0.25);
      float rt = smin(cone(p, vec4(a, 0.16), vec4(m, 0.09)), cone(p, vec4(m, 0.09), vec4(e, 0.03)), 0.06);
      rt = min(rt, cone(p, vec4(m, 0.06), vec4(m + vec3((h2 - 0.5) * 1.3, -0.55, 0.15), 0.02))); res = un(res, vec2(rt * 0.8, 3.0)); } }
  // 벽에서 고개를 내민 지렁이
  if (uVar > 1.5 && uVar < 2.5){ float id = floor(p.x / 4.7 + 0.4); float h1 = hash3(vec3(id + uSeed * 13.0, 4.0, 7.0)), h2 = hash3(vec3(id + uSeed * 13.0, 9.0, 5.0)); vec3 o = vec3((id + 0.1) * 4.7 + h1, 1.4 + h2 * 2.4, -2.45);
    vec3 k = o + vec3(0.1, 0.25, 0.55), e = o + vec3(0.28 + (h1 - 0.5) * 0.5, -0.12, 0.85); res = un(res, vec2(smin(cone(p, vec4(o, 0.17), vec4(k, 0.16)), cone(p, vec4(k, 0.16), vec4(e, 0.12)), 0.08) * 0.8, 13.0)); }
  return res;
}
#elif KIND == 8
// 지렁이 밭: 헤집은 흙더미와 고개를 내민 지렁이. uWorm 은 마릿수, 굵기, 꿈틀거림
uniform vec3 uWorm;
vec2 thing(vec3 p){
  float m = ell(p - vec3(0.0, -0.10, 0.0), vec3(1.55, 0.42, 0.95));
  m = smin(m, ell(p - vec3(-0.7, 0.0, 0.3), vec3(0.6, 0.30, 0.5)), 0.2); m = smin(m, ell(p - vec3(0.75, -0.02, -0.25), vec3(0.65, 0.34, 0.5)), 0.2);
  m += (vnoise(p * 3.2) - 0.5) * 0.16;
  vec2 res = vec2(m, 1.0);
  for (int j = 0; j < 5; j++){ float f = float(j); vec3 o = vec3(-1.2 + f * 0.6 + hash3(vec3(f, 2.0, 5.0)) * 0.3, 0.16 + 0.1 * hash3(vec3(f, 7.0, 1.0)), 0.55 * sin(f * 2.4)); res = un(res, vec2(ell(p - o, vec3(0.16, 0.11, 0.13)), 2.0)); }
  for (int j = 0; j < 6; j++){ if (float(j) >= uWorm.x) break; float f = float(j);
    vec3 o = vec3(-1.05 + f * 0.42 + 0.2 * sin(f * 3.7), 0.16, 0.42 * sin(f * 1.9 + 1.0)); float a = (hash3(vec3(f, 3.0, 8.0)) - 0.5) * 1.6 + uWorm.z * sin(f * 2.0 + 1.0); float h = 0.42 + 0.25 * hash3(vec3(f, 5.0, 2.0)); float r = uWorm.y;
    vec3 k = o + vec3(sin(a) * 0.10, h * 0.6, 0.0), e = o + vec3(sin(a) * 0.36, h, 0.06);
    res = un(res, vec2(smin(cone(p, vec4(o, r), vec4(k, r)), cone(p, vec4(k, r), vec4(e, r * 0.8)), 0.04), 13.0)); }
  return res;
}
#elif KIND == 9
// 화면과 가게에 쓰는 작은 것. uVar 0 뼈, 1 지렁이. 닭장이나 굴이 무너질 때 쓰는 것: 2~4 먼지 뭉치, 5 진흙 자리, 6~8 흙덩이, 9 부서진 널, 10 지붕 조각
uniform float uVar;
vec2 thing(vec3 p){
  if (uVar < 0.5){ vec3 q = p - vec3(0.0, 0.78, 0.0); q.xy = rot(0.6) * q.xy; float d = cone(q, vec4(-0.55, 0.0, 0.0, 0.13), vec4(0.55, 0.0, 0.0, 0.13));
    for (int i = 0; i < 4; i++){ vec3 o = vec3(i < 2 ? -0.6 : 0.6, (i % 2 == 0) ? 0.15 : -0.15, 0.0); d = smin(d, length(q - o) - 0.19, 0.08); } return vec2(d, 1.0); }
  if (uVar > 1.5 && uVar < 4.5){
    // 먼지 뭉치: 솜을 뜯어 뭉친 것처럼 둥근 덩이 여럿이 한데 붙었다
    float v = uVar - 2.0, d = 1e3;
    for (int i = 0; i < 7; i++){ float f = float(i); vec3 h = vec3(hash3(vec3(f, v, 1.0)), hash3(vec3(f, v, 2.0)), hash3(vec3(f, v, 3.0)));
      float a = f * 0.9 + v * 2.1 + h.z; vec3 o = vec3(cos(a) * (0.22 + 0.34 * h.x), 1.0 + sin(a) * (0.16 + 0.30 * h.y), (h.z - 0.5) * 0.45);
      d = smin(d, length(p - o) - (0.27 + 0.20 * h.y), 0.16); }
    return vec2(d, 1.0);
  }
  if (uVar > 4.5 && uVar < 5.5){
    // 진흙 자리: 꺼진 닭장 둘레로 밀려 올라온 젖은 흙. 가장자리가 울퉁불퉁하게 솟는다
    float m = ell(p - vec3(0.0, -0.16, 0.0), vec3(3.0, 0.50, 1.0));
    for (int i = 0; i < 10; i++){ float f = float(i); vec3 h = vec3(hash3(vec3(f, 4.0, 1.0)), hash3(vec3(f, 4.0, 2.0)), hash3(vec3(f, 4.0, 3.0)));
      float a = f * 0.628 + 0.3 * h.z; vec3 o = vec3(cos(a) * (2.35 + 0.45 * h.x), 0.0, sin(a) * 0.72);
      m = smin(m, ell(p - o, vec3(0.42 + 0.30 * h.x, 0.22 + 0.26 * h.y, 0.30 + 0.16 * h.z)), 0.2); }
    m += (vnoise(p * 2.6) - 0.5) * 0.13;
    return vec2(m, 1.0);
  }
  if (uVar > 5.5 && uVar < 8.5){
    // 흙덩이: 튀어 오른 진흙 한 줌
    float v = uVar - 6.0, d = 1e3;
    for (int i = 0; i < 3; i++){ float f = float(i); vec3 h = vec3(hash3(vec3(f, v, 6.0)), hash3(vec3(f, v, 7.0)), hash3(vec3(f, v, 8.0)));
      vec3 o = vec3((h.x - 0.5) * 0.34, 0.34 + (h.y - 0.5) * 0.2, (h.z - 0.5) * 0.2); d = smin(d, ell(p - o, vec3(0.16 + 0.12 * h.y, 0.13 + 0.08 * h.z, 0.15 + 0.06 * h.x)), 0.08); }
    return vec2(d, 1.0);
  }
  if (uVar > 8.5){
    // 부서진 널과 지붕 조각: 한쪽 끝이 비스듬히 부러졌다
    vec3 q = p - vec3(0.0, 0.55, 0.0); q.xy = rot(uVar > 9.5 ? -0.25 : 0.35) * q.xy;
    float d = box(q, uVar > 9.5 ? vec3(0.62, 0.06, 0.26) : vec3(0.70, 0.13, 0.06), 0.03);
    vec3 c = q - vec3(0.74, 0.0, 0.0); c.xy = rot(0.9) * c.xy; d = max(d, -box(c, vec3(0.18, 0.5, 0.5), 0.02));
    return vec2(d, 1.0);
  }
  float d = 1e3; vec3 a = vec3(-0.7, 0.22, 0.0);
  for (int i = 1; i <= 6; i++){ float s = float(i) / 6.0; vec3 b = vec3(-0.7 + 1.4 * s, 0.22 + 0.22 * sin(s * 6.283) + 0.3 * s * s, 0.12 * sin(s * 9.0)); d = smin(d, cone(p, vec4(a, 0.15), vec4(b, 0.15 - 0.03 * s)), 0.05); a = b; }
  return vec2(d, 13.0);
}
#elif KIND == 11
// 화면에 놓는 부품. 닭과 같은 점토로 빚어 같은 빛을 받게 한다.
// 단추와 팻말은 높이 띄워 세워 놓고 아래에서 올려다보며 굽는다. 그래야 밝은 앞면 아래로 어두운 두께가 보인다.
// 횃대와 모이통(uVar 6, 7)은 닭처럼 바닥에 놓고 굽는다.
uniform float uVar;       // 0 둥근 단추, 1 넓은 단추, 2 세모 단추, 3 널판 팻말, 4 막대 틀, 5 막대 속, 6 횃대, 7 모이통, 8 꼬리표, 9 닭 딱지, 10 제목
uniform highp sampler2D uSdf;      // 제목 글자의 거리장. R 앞 글자, G 뒤 글자와 꼬리, B 볏. 값은 단위 길이다
uniform vec4 uUi;         // 반 너비, 반 높이, 눌린 정도, 갈래(팻말의 끈, 모이통에 담긴 양)
float rbox2(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
// 납작한 모양을 앞뒤로 두껍게 한다. 모서리는 둥글린다
float ext(float d2, float z, float hz, float r){ vec2 w = vec2(d2 + r, abs(z) - hz + r); return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - r; }
float h11(float n){ return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
vec2 thing(vec3 p){
  float W = uUi.x, H = uUi.y;
  if (uVar > 5.5 && uVar < 6.5){
    // 횃대: 두 기둥에 가로로 묶어 놓은 나무 막대
    float d = cone(p, vec4(-W, 0.88, 0.0, 0.17), vec4(W, 0.92, 0.0, 0.16));
    vec2 res = vec2(d, 1.0);
    for (int i = 0; i < 2; i++){ float x = (i == 0 ? -1.0 : 1.0) * (W - 0.55);
      res = un(res, vec2(cone(p, vec4(x + 0.03, -0.5, -0.16, 0.20), vec4(x, 1.26, -0.16, 0.17)), 1.0));
      vec3 k = p - vec3(x, 0.90, -0.06); k.xy = rot(0.5) * k.xy; res = un(res, vec2(ell(k, vec3(0.13, 0.33, 0.33)), 3.0));
      k = p - vec3(x, 0.90, -0.06); k.xy = rot(-0.5) * k.xy; res = un(res, vec2(ell(k, vec3(0.13, 0.33, 0.33)), 3.0)); }
    return res;
  }
  if (uVar > 6.5 && uVar < 7.5){
    // 모이통: 짧은 다리가 달린 나무 구유. 담긴 만큼 흙과 지렁이가 보인다
    vec3 q = p - vec3(0.0, 0.50, 0.0);
    float d = max(box(q, vec3(W, 0.36, 0.56), 0.07), -box(q - vec3(0.0, 0.20, 0.0), vec3(W - 0.15, 0.36, 0.42), 0.05));
    d += 0.035 * smoothstep(0.05, 0.0, abs(q.y + 0.02));
    vec2 res = vec2(d * 0.9, 1.0);
    for (int i = 0; i < 2; i++){ float x = (i == 0 ? -1.0 : 1.0) * (W - 0.6); res = un(res, vec2(box(p - vec3(x, 0.09, 0.0), vec3(0.17, 0.15, 0.62), 0.06), 1.0)); }
    if (uUi.w > 0.01){
      res = un(res, vec2(ell(p - vec3(0.0, 0.54, 0.0), vec3(W - 0.22, 0.22 + 0.16 * uUi.w, 0.40)), 2.0));
      float wd = 1e3;
      for (int i = 0; i < 7; i++){ float fi = float(i); if (fi > uUi.w * 7.0 - 0.5) break;
        vec3 a = vec3(-W + 0.45 + fi * (2.0 * W - 1.7) / 6.0, 0.77 + 0.14 * uUi.w + 0.05 * sin(fi * 2.3), 0.20 * sin(fi * 1.7)); vec3 pr = a;
        for (int j = 1; j <= 4; j++){ float s = float(j) / 4.0; vec3 c = a + vec3(0.8 * s, 0.09 * sin(s * 6.283 + fi) + 0.10 * s * (1.0 - s) * 4.0, 0.18 * sin(s * 5.0 + fi * 2.1)); wd = smin(wd, cone(p, vec4(pr, 0.105), vec4(c, 0.105 - 0.02 * s)), 0.04); pr = c; } }
      res = un(res, vec2(wd, 13.0));
    }
    return res;
  }
  vec3 q = p - vec3(0.0, 6.0, 0.0);
  float hz = mix(0.50, 0.20, uUi.z); q.z += 0.50 - hz;      // 눌리면 얇아지며 뒤로 들어간다
  if (uVar > 1.5 && uVar < 2.5 && uUi.w > 0.5) q.x = -q.x;      // 왼쪽을 가리키는 세모
  if (uVar < 2.5){
    float d2;
    if (uVar < 0.5) d2 = length(q.xy) - W;
    else if (uVar < 1.5) d2 = rbox2(q.xy, vec2(W, H), min(H, 0.66));
    else { float e1 = -q.x - 0.62 * W, e2 = dot(vec2(q.x - 0.98 * W, abs(q.y)), vec2(0.5, 0.866)); d2 = -smin(-e1, -e2, 0.5 * W); }
    vec2 res = vec2(ext(d2, q.z, hz, 0.15), 1.0);
    // 둘레에 두른 점토 끈
    float rim = length(vec2(d2 + 0.21, q.z - hz + 0.03)) - 0.175;
    return un(res, vec2(rim, 2.0));
  }
  if (uVar < 3.5){
    // 널판 팻말: 가로 널 몇 장을 못으로 이어 붙였다. uUi.w 가 홀수면 끈으로 매달고, 2 이상이면 한 장짜리다.
    // 글씨를 적는 판은 한 장으로 켠다. 여러 장이면 널 사이의 이음매가 글씨를 가로지른다
    float rope = mod(uUi.w, 2.0), one = step(1.5, uUi.w);
    float n = one > 0.5 ? 1.0 : max(1.0, floor(2.0 * H / 0.9 + 0.5)), ph = 2.0 * H / n, fy = (q.y + H) / ph, iy = clamp(floor(fy), 0.0, n - 1.0);
    float ox = one > 0.5 ? 0.0 : (h11(iy) - 0.5) * 0.22, bd = min(fract(fy), 1.0 - fract(fy)) * ph;
    float d2 = rbox2(vec2(q.x - ox, q.y), vec2(W, H), 0.12);
    float d = ext(d2, q.z, 0.22, 0.07) + 0.05 * smoothstep(0.075, 0.0, bd) * step(0.5, n - 0.5) * step(abs(q.y), H - 0.1);
    vec2 res = vec2(d * 0.85, 1.0);
    if (one > 0.5){ float cy = H > 0.9 ? H - 0.30 : 0.0;      // 한 장짜리는 네 귀퉁이에(낮은 판은 양 끝 가운데에) 못을 친다
      res = un(res, vec2(length(vec3(abs(q.x) - (W - 0.30), abs(q.y) - cy, q.z - 0.22)) - 0.09, 2.0)); }
    else for (int i = 0; i < 6; i++){ float fi = float(i); if (fi > n - 0.5) break; float cy = -H + (fi + 0.5) * ph, o = (h11(fi) - 0.5) * 0.22;
      res = un(res, vec2(length(vec3(abs(q.x - o) - (W - 0.30), q.y - cy, q.z - 0.22)) - 0.09, 2.0)); }
    if (rope > 0.5){ vec3 s = vec3(abs(q.x) - W * 0.72, q.y, q.z + 0.05); res = un(res, vec2(cone(s, vec4(0.0, H - 0.25, 0.0, 0.055), vec4(0.0, H + 6.0, 0.0, 0.055)), 3.0));
      res = un(res, vec2(length(s - vec3(0.0, H - 0.25, 0.26)) - 0.11, 3.0)); }
    return res;
  }
  if (uVar < 4.5){
    // 막대 틀: 가운데를 길게 파낸 널
    float d2 = rbox2(q.xy, vec2(W, H), 0.16), ch = rbox2(q.xy, vec2(W - 0.20, H - 0.17), H - 0.17);
    float d = max(ext(d2, q.z, 0.26, 0.08), -ext(ch, q.z - 0.26, 0.15, 0.03));
    return vec2(d, ch < 0.03 && q.z < 0.2 ? 11.0 : 1.0);      // 파낸 홈의 바닥은 어둡다
  }
  if (uVar < 5.5){
    // 막대 속: 틀의 홈에 꼭 맞는 점토 가래
    float d2 = rbox2(q.xy, vec2(W - 0.26, H - 0.23), H - 0.23);
    return vec2(ext(d2, q.z - 0.20, 0.10, 0.09), 1.0);
  }
  if (uVar > 9.5){
    // 제목: 글꼴로 쓴 글자의 모양을 거리장 그림으로 받아 두껍게 빚는다. 넓적한 뒤판 위에 글자와 볏을 얹는다
    vec3 g = p - vec3(0.0, 6.0, 0.0);
    float far = length(max(abs(g.xy) - vec2(W, H), 0.0));      // 그림 밖에서는 그림 끝까지의 거리를 더한다
    vec3 s = textureLod(uSdf, clamp(g.xy / (2.0 * vec2(W, H)) + 0.5, 0.0, 1.0), 0.0).rgb + far;
    vec2 res = vec2(ext(min(s.r, min(s.g, s.b)) - 0.27, g.z + 0.17, 0.20, 0.10), 2.0);
    res = un(res, vec2(ext(s.b, g.z - 0.13, 0.25, 0.13), 7.0));
    res = un(res, vec2(ext(s.r, g.z - 0.21, 0.31, 0.12), 1.0));
    res = un(res, vec2(ext(s.g, g.z - 0.21, 0.31, 0.12), 6.0));
    return res;
  }
  if (uVar > 8.5){
    // 닭 딱지: 밝게 칠한 나무 딱지. 위쪽은 얕게 파내어 하늘빛으로 칠한 창이고(닭이 여기 보인다), 아래쪽 띠에는 값을 적는다
    vec3 g = p - vec3(0.0, 6.0, 0.0); float t = mix(0.30, 0.15, uUi.z); g.z += 0.30 - t;
    float lab = 0.82, d2 = rbox2(g.xy, vec2(W, H), 0.24);
    float win = rbox2(g.xy - vec2(0.0, lab * 0.5), vec2(W - 0.15, H - 0.15 - lab * 0.5), 0.17);
    float d = max(ext(d2, g.z, t, 0.08), -ext(win, g.z - t, 0.13, 0.03));
    return vec2(d, win < 0.02 && g.z < t - 0.06 ? 6.0 : 1.0);
  }
  // 꼬리표: 구멍에 끈을 꿴 작은 나무 조각
  vec3 g = q; g.xy = rot(0.07) * g.xy;
  float d2 = rbox2(g.xy, vec2(W, H), 0.17);
  float d = max(ext(d2, g.z, 0.13, 0.06), -(length(g.xy - vec2(0.0, H - 0.26)) - 0.09));
  vec2 res = vec2(d, 1.0);
  return un(res, vec2(cone(q, vec4(0.0, H - 0.22, 0.02, 0.045), vec4(0.06, H + 6.0, 0.0, 0.045)), 3.0));
}
#elif KIND == 12
// 레벨 선택 화면의 땅. 앞에 선 두꺼운 흙판에 굴과 통로가 파여 있다. 왼쪽 굴의 가운데가 x=0, 오른쪽 굴의 가운데가 x=31 이고 2.25 아래에 있다
// uVar 0 마당에서 첫 굴로 내려가는 언덕, 1 굴과 굴 사이, 2 구멍 없는 흙(되풀이해서 깐다), 3 통로를 막은 흙더미, 4 마당에 세운 말뚝
// 굴 속은 비워 두고 그 둘레에 그늘만 드리운다. 거기에는 싸움터 배경이 비친다. 통로는 벽과 바닥까지 여기서 굽는다
uniform float uVar, uSeed;
float fl(float x){ return -2.25 * smoothstep(0.0, 1.0, (x - 10.5) / 10.0); }
float rb(vec2 p, vec2 b, float r){ r = p.y < 0.0 ? 1.3 : r; vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }
/** 통로만. lo 는 바닥에서 아래로 더 파인 만큼 */
float hall(vec2 p, float lo){ float y = p.y - fl(p.x); return smax(smax(y - 6.1 - 0.16 * sin(p.x * 1.7 + uSeed), -lo - y, 0.8), abs(p.x - 15.5) - 7.5, 0.3); }
float hole(vec2 p){
  if (uVar > 1.5) return 50.0;
  // 끝과 끝이 이어지게 물결은 모두 31 에 맞아떨어지는 주기로 준다
  float k = 0.202683; float w = 0.15 * sin(p.x * k * 5.0 + 0.7) + 0.11 * sin(p.x * k * 9.0 + 2.1) + 0.07 * sin(p.x * k * 17.0) ;
  float w2 = w + 0.13 * sin((p.y + 2.25 * p.x / 31.0) * 1.9 + 1.0);
  float R = rb(p - vec2(31.0, 3.2 - 2.25), vec2(10.5, 4.4), 2.9), L;
  if (uVar < 0.5){
    float d2 = dot(p - vec2(11.0, 7.0), vec2(0.69, -0.725)), d3 = p.x - 11.0;
    L = smax(-1.15 - p.y, smin(d2, d3, 2.2), 0.6);
  } else L = rb(p - vec2(0.0, 3.2), vec2(10.5, 4.4), 2.9);
  return smin(min(L, R), hall(p, 0.9), 1.7) + w2;
}
/** 언덕의 겉(풀이 덮인 곳)까지의 거리. 통로 속은 치지 않는다 */
float turf(vec2 p){ float d2 = dot(p - vec2(11.0, 7.0), vec2(0.69, -0.725)), d3 = p.x - 11.0; return max(-1.15 - p.y, smin(d2, d3, 2.2)); }
float logs(vec3 p, vec3 a, vec3 b, float r){ return cone(p, vec4(a, r), vec4(b, r * 0.92)); }
vec2 thing(vec3 p){
  vec2 res = vec2(1e3, 0.0);
  if (uVar > 3.5) return vec2((logs(p, vec3(0.0, -0.3, 0.0), vec3(0.06, 5.4, 0.0), 0.30) + 0.035 * sin(atan(p.z, p.x) * 7.0)) * 0.8, 13.0);
  if (uVar > 2.5){
    // 통로를 막은 흙더미와 돌
    float d = 1e3;
    for (int i = ZERO; i < 15; i++){ float f = float(i), a = fract(sin(f * 12.9898 + 3.1) * 43758.5453), b = fract(sin(f * 78.233 + 1.7) * 43758.5453), lay = floor(f / 4.0);
      vec3 o = vec3((mod(f, 4.0) - 1.5) * (2.15 - lay * 0.30) + (a - 0.5) * 0.9, 0.75 + lay * 1.62 + b * 0.4, (b - 0.5) * 1.2); float q = 1.15 + 0.35 * a; vec3 e = p - o; e.xy = rot(a * 3.0) * e.xy;
      float g = ell(e, vec3(q * 1.12, q * 0.9, q)); if (i == 5 || i == 10 || i == 3) res = un(res, vec2((g + 0.25) * 0.8, 2.0)); else d = smin(d, g, 0.28); }
    d = smin(d, ell(p - vec3(0.0, 3.3, -0.4), vec3(3.0, 3.2, 1.1)), 0.3); d += (vnoise(p * 1.4) - 0.5) * 0.35; res = un(res, vec2(d * 0.7, 1.0));
    // 흙더미에 비스듬히 박힌 널빤지 둘
    { vec3 q = p - vec3(0.1, 3.5, 2.05); q.xy = rot(0.42) * q.xy; res = un(res, vec2(box(q, vec3(3.9, 0.42, 0.16), 0.10) * 0.9, 13.0)); }
    { vec3 q = p - vec3(0.0, 3.3, 2.40); q.xy = rot(-0.36) * q.xy; res = un(res, vec2(box(q, vec3(3.8, 0.40, 0.16), 0.10) * 0.9, 13.0)); }
    return res;
  }
  vec3 s = p + vec3(uSeed * 17.0, uSeed * 5.0, 0.0);
  float lump = (vnoise(s * vec3(0.55, 0.7, 0.5)) - 0.5) * 0.75 + (vnoise(s * vec3(1.5, 1.9, 1.5) + 7.0) - 0.5) * 0.34;
  float h = hole(p.xy), R = 0.75;
  // 앞에 선 흙판
  { float zf = p.z - 1.7 - lump; vec2 q = vec2(-h + R, zf + R); float d = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - R; d = max(d, -0.4 - p.z);
    float id = 1.0; if (uVar < 0.5){ float t = turf(p.xy); float thin = p.y < 3.0 ? 1.7 * smoothstep(7.5, 11.2, p.x) : 0.0; if (t < 0.62 - thin + 0.34 * abs(sin(p.x * 1.9 + p.y * 1.3)) + 0.16 * sin(p.x * 4.3 + 1.0)) id = 6.0; }
    res = vec2(d * 0.62, id); }
  if (uVar < 1.5){
    // 통로의 벽과 천장과 바닥. 바닥은 앞쪽으로 조금 기울어 흙판의 아래 턱과 이어진다
    float hb = hall(p.xy + vec2(0.0, 0.45 * max(p.z + 0.5, 0.0)), 0.0) + lump * 0.25; float back = p.z + 2.7 + lump * 1.1;
    float d = min(-hb, back); d = max(d, p.z - 1.0); d = max(d, abs(p.x - 15.5) - 7.2); res = un(res, vec2(d * 0.6, 7.0));
    // 통로를 받친 통나무 둘과 그 위에 가로지른 통나무
    float xa = 12.3, xb = 18.7, ya = fl(xa), yb = fl(xb);
    float lg = logs(p, vec3(xa, ya - 0.2, -1.5), vec3(xa + 0.12, ya + 5.25, -1.5), 0.36);
    lg = min(lg, logs(p, vec3(xb, yb - 0.2, -1.5), vec3(xb - 0.12, yb + 5.25, -1.5), 0.36));
    lg = min(lg, logs(p, vec3(xa - 1.2, fl(xa) + 5.05, -1.45), vec3(xb + 1.2, fl(xb) + 5.05, -1.45), 0.42));
    lg += 0.035 * sin(atan(p.z + 1.5, p.x - xa) * 7.0) * step(p.y, ya + 5.0); res = un(res, vec2(lg * 0.8, 13.0));
    // 가로지른 통나무에 매단 등불
    vec3 o = vec3(15.5, fl(15.5) + 3.45, -0.75); vec3 q = p - o;
    float rope = cone(p, vec4(o + vec3(0.0, 0.5, 0.0), 0.05), vec4(o + vec3(0.0, 1.45, -0.3), 0.05)); res = un(res, vec2(rope, 3.0));
    res = un(res, vec2(ell(q, vec3(0.40, 0.48, 0.40)) * 0.8, 8.0));
    float cap = min(cone(q, vec4(0.0, 0.42, 0.0, 0.34), vec4(0.0, 0.62, 0.0, 0.12)), box(q - vec3(0.0, -0.48, 0.0), vec3(0.34, 0.11, 0.34), 0.08)); res = un(res, vec2(cap * 0.9, 13.0));
  }
  // 흙에 박힌 돌
  { vec2 g = p.xy / vec2(3.1, 2.7); vec2 id = floor(g); float h1 = hash3(vec3(id + uSeed * 13.0, 3.0)), h2 = hash3(vec3(id + uSeed * 7.0, 9.0)), h3 = hash3(vec3(id + uSeed * 3.0, 21.0));
    vec2 c = (id + 0.5 + (vec2(h2, h3) - 0.5) * 0.35) * vec2(3.1, 2.7); float rr = 0.22 + 0.42 * h3 * h3;
    if (h1 > 0.45 && hole(c) > 0.95 + rr && (uVar > 0.5 || turf(c) > 2.0)){ vec3 e = p - vec3(c, 1.55); e.xy = rot(h2 * 3.0) * e.xy; res = un(res, vec2(ell(e, vec3(rr * 1.35, rr, rr * 1.1)) * 0.8, 2.0)); } }
  // 굴 천장의 턱에서 늘어진 뿌리
  if (uVar < 1.5) for (int i = ZERO; i < 5; i++){ float f = float(i), a = fract(sin(f * 12.9898 + uSeed * 4.1) * 43758.5453), b = fract(sin(f * 78.233 + uSeed * 9.7) * 43758.5453);
    float x0 = i == 0 ? 4.0 + a * 3.0 : i == 1 ? 10.6 + a : i == 2 ? 13.6 + a * 1.5 : i == 3 ? 20.0 + a : 24.0 + a * 3.0; if (uVar < 0.5 && i < 2) continue;
    float y0 = (i == 0 ? 7.9 : i == 4 ? 5.65 : fl(x0) + 6.5), ln = 0.9 + 1.1 * b; vec3 A = vec3(x0, y0 + 0.9, 1.5), M = vec3(x0 + (a - 0.5) * 0.7, y0 - ln * 0.35, 1.75), E = vec3(x0 + (b - 0.5) * 1.3, y0 - ln, 1.6);
    float rt = smin(cone(p, vec4(A, 0.17), vec4(M, 0.10)), cone(p, vec4(M, 0.10), vec4(E, 0.03)), 0.08); rt = min(rt, cone(p, vec4(M, 0.07), vec4(M + vec3((a - 0.5) * 1.6, -0.5, 0.1), 0.02))); res = un(res, vec2(rt * 0.8, 3.0)); }
  // 흙에 묻힌 것. 한 굴에는 소라 화석과 뼈, 다른 굴에는 등뼈와 갈비뼈가 있다
  if (uVar > 0.5 && uVar < 1.5){
    if (uSeed < 1.5){
      vec3 q = p - vec3(11.9, 8.5, 1.85); float rr = length(q.xy), an = atan(q.y, q.x) / 6.2831853; float tn = clamp(floor(log(max(rr, 0.08) / 1.15) / log(1.75) - an + 0.5), -3.0, -1.0) ; float d = 1e3;
      for (int i = 0; i < 2; i++){ float rc = 1.15 * pow(1.75, tn + float(i) + an); if (rc < 1.3) d = min(d, length(vec2(rr - rc, q.z)) - rc * 0.27 - 0.018 * sin(an * 150.0)); }
      res = un(res, vec2(d * 0.55, 4.0));
      vec3 b = p - vec3(18.3, 6.9, 2.05); b.xy = rot(0.55) * b.xy; float bn = cone(b, vec4(-0.9, 0.0, 0.0, 0.17), vec4(0.9, 0.0, 0.0, 0.17));
      for (int i = 0; i < 2; i++){ float e = i == 0 ? -1.0 : 1.0; bn = smin(bn, min(length(b - vec3(e, 0.2, 0.0)), length(b - vec3(e, -0.2, 0.0))) - 0.27, 0.08); } res = un(res, vec2(bn * 0.9, 4.0));
    } else {
      float d = 1e3; for (int i = ZERO; i < 9; i++){ float f = float(i); vec3 o = vec3(10.6 + f * 0.82, 9.9 - f * 0.20 - 0.022 * f * f, 2.05); float q = 0.44 - 0.022 * f; d = min(d, ell(p - o, vec3(q * 1.15, q, q)));
        d = min(d, cone(p, vec4(o, 0.11), vec4(o + vec3(-0.1, q + 0.28, 0.0), 0.05)));
        if (i > 0 && i < 7){ float l = 1.55 * sin((f + 0.6) * 0.42); vec3 m = o + vec3(0.20, -l * 0.6, 0.20), e = o + vec3(0.16, -l * 1.2, 0.12); d = min(d, min(cone(p, vec4(o, 0.14), vec4(m, 0.13)), cone(p, vec4(m, 0.13), vec4(e, 0.07)))); } }
      res = un(res, vec2(d * 0.8, 4.0));
    }
  }
  return res;
}
#elif KIND == 10
// 구렁이: 몸을 따라가는 점 스물넷을 이어 빚는다. 마지막 점에 머리가 달린다
uniform vec4 uS[24];
uniform vec4 uHeadS;      // 머리의 각도, 입 벌림, 혀 길이, 머리 크기
vec2 thing(vec3 p){
  float body = 1e3;
  for (int i = ZERO; i < 23; i++) body = smin(body, cone(p, uS[i], uS[i + 1]), 0.05);
  float R = uHeadS.w; vec3 u = p - uS[23].xyz; u.xy = rot(uHeadS.x) * u.xy;
  float head = ell(u - vec3(R * 0.55, R * 0.05, 0.0), vec3(R * 1.30, R * 0.74, R * 1.02));
  vec2 res = vec2(smin(body, head, 0.10), 1.0);
  // 아래턱과 입속, 송곳니
  vec3 lj = u - vec3(-R * 0.10, -R * 0.30, 0.0); lj.xy = rot(-uHeadS.y) * lj.xy;
  res = un(res, vec2(ell(lj - vec3(R * 0.80, -R * 0.02, 0.0), vec3(R * 0.98, R * 0.26, R * 0.86)), 3.0));
  if (uHeadS.y > 0.15) res = un(res, vec2(ell(u - vec3(R * 0.75, -R * 0.34, 0.0), vec3(R * 0.85, R * 0.20, R * 0.72)), 11.0));
  if (uHeadS.y > 0.30){ vec3 tt = vec3(u.x - R * 1.45, u.y + R * 0.50, abs(u.z) - R * 0.38); res = un(res, vec2(cone(tt, vec4(0.0, 0.04, 0.0, R * 0.09), vec4(0.0, -R * 0.34, 0.0, R * 0.025)), 6.0)); }
  // 끝이 갈라진 혀
  if (uHeadS.z > 0.01){ float L = uHeadS.z * R * 1.6; vec3 t0 = vec3(R * 1.65, -R * 0.42, 0.0), t1 = t0 + vec3(L, -L * 0.12, 0.0);
    float tg = cone(u, vec4(t0, R * 0.13), vec4(t1, R * 0.11)); vec3 uu = vec3(u.xy, abs(u.z));
    tg = min(tg, cone(uu, vec4(t1, R * 0.10), vec4(t1 + vec3(L * 0.5, L * 0.08, L * 0.34), R * 0.055)));
    res = un(res, vec2(tg, 13.0)); }
  // 눈: 머리 위 양옆으로 불거졌고 눈동자가 세로로 길다
  vec3 v = vec3(u.xy, abs(u.z)) - vec3(R * 0.80, R * 0.52, R * 0.66); float r = R * 0.40;
  res = un(res, vec2(length(v) - r, 4.0));
  vec3 g = normalize(vec3(0.50, -0.05, 0.86)); res = un(res, vec2(ell(v - g * r * 0.88, vec3(r * 0.26, r * 0.54, r * 0.24)), 5.0));
  vec3 l = v; l.xy = rot(-0.32) * l.xy; res = un(res, vec2(max(length(v) - r * 1.16, -(l.y - r * 0.42)) - 0.006, 8.0));
  return res;
}
#endif

vec2 map(vec3 p){
  vec3 b = toBody(p);
  // 멀리 있을 때는 큰 상자까지의 거리만 잰다
#if KIND == 0
  vec3 bc = vec3(-0.75, uHead.y * 0.55, 0.0), bs = vec3(4.2, uHead.y * 0.62 + 0.8, 1.5);
#else
#if KIND == 6 || KIND == 7 || KIND == 12
  vec3 bc = vec3(0.0, 6.0, -5.0), bs = vec3(60.0, 30.0, 30.0);
#elif KIND == 11
  bool low = uVar > 5.5 && uVar < 7.5;      // 바닥에 놓는 횃대와 모이통. 나머지는 높이 띄워 세운다
  vec3 bc = low ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 6.6, 0.0), bs = low ? vec3(6.4, 1.7, 1.2) : vec3(8.8, 5.8, 1.3);
#elif KIND >= 4
  vec3 bc = vec3(0.0, 1.8, 0.0), bs = vec3(3.4, 2.6, 1.8);
#else
  vec3 bc = vec3(0.0, 1.0, 0.0), bs = vec3(3.2, 1.6, 1.1);
#if KIND == 1
  bc *= uBig; bs *= uBig;
#endif
#endif
#endif
  vec3 bq = abs(b - bc) - bs; float bx = length(max(bq, 0.0)) + min(max(bq.x, max(bq.y, bq.z)), 0.0);
  vec2 r;
  if (bx > 0.6) r = vec2(bx, 0.0);
  else {
#if KIND == 0
    r = creature(b);
#else
    r = thing(b);
#endif
    if (r.x < 0.12 && r.y != 5.0 && !(KIND == 10 && r.y == 13.0) && !(KIND == 11 && r.y == 3.0)){
      // 손으로 주무른 울퉁불퉁함
      vec3 s = b + uBoil * 7.3;
      r.x += (vnoise(b * 2.3) - 0.5) * 0.066 + (vnoise(b * 5.2 + 3.0) - 0.5) * 0.026 + (vnoise(s * 3.1) - 0.5) * 0.020 + (vnoise(s * 8.0) - 0.5) * 0.012;
    }
    r.x *= 0.80;
  }
#if KIND == 12
  return r;
#endif
#if KIND == 6 || KIND == 7
  float g6 = p.y + (vnoise(vec3(p.xz * 0.9, 2.0)) - 0.5) * 0.10 + (vnoise(vec3(p.xz * 3.0, 5.0)) - 0.5) * 0.03; r = un(r, vec2(g6 * 0.9, 9.0)); r = un(r, vec2(p.z + 16.0, 10.0));
  return r;
#endif
  if (uSprite == 0){
    float g = p.y + (vnoise(vec3(p.xz * 1.3, 2.0)) - 0.5) * 0.02;
    r = un(r, vec2(g, 9.0));
    float w = p.z + 3.4; w = smin(g, w, 2.2);
    r = un(r, vec2(w, 10.0));
  } else {
    r = un(r, vec2(p.y, 9.0));
  }
  return r;
}

// 손가락 자국: 여기저기 찍힌 둥근 결
float prints(vec3 p){
  float s = 0.0;
  vec3 c = floor(p * 1.7);
  for (int i = 0; i < 2; i++){
    vec3 cell = floor(p * 1.7 + float(i) * 0.5);
    float h = hash3(cell + 3.0 + float(i) * 17.0 + floor(uBoil * 13.0));
    if (h > 0.45){
      vec3 o = (cell + 0.5 + (vec3(hash3(cell + 1.0), hash3(cell + 2.0), hash3(cell + 5.0)) - 0.5) * 0.4) / 1.7 - float(i) * 0.5 / 1.7;
      vec3 d = p - o; float a = h * 40.0; d.xy = rot(a) * d.xy;
      float e = length(d * vec3(1.0, 1.45, 1.2));
      float ridges = sin(e * 95.0 + vnoise(p * 5.0) * 4.0);
      s += ridges * smoothstep(0.27, 0.10, e) * (h - 0.35);
    }
  }
  return s;
}

vec3 normalAt(vec3 p, float id){
  vec3 n = vec3(0.0); float e = 0.0022;
  for (int i = ZERO; i < 4; i++){
    vec3 k = 0.5773 * (2.0 * vec3((((i + 3) >> 1) & 1), ((i >> 1) & 1), (i & 1)) - 1.0);
    n += k * map(p + k * e).x;
  }
  n = normalize(n);
  if (id > 0.5 && id < 16.0 && id != 5.0 && id != 9.0 && id != 10.0){
    vec3 b = toBody(p); float h = 0.004;
    float a0 = prints(b) ;
    vec3 g = vec3(prints(b + vec3(h,0,0)) - a0, prints(b + vec3(0,h,0)) - a0, prints(b + vec3(0,0,h)) - a0) / h;
    float m0 = vnoise(b * 34.0);
    vec3 g2 = vec3(vnoise((b + vec3(h,0,0)) * 34.0) - m0, vnoise((b + vec3(0,h,0)) * 34.0) - m0, vnoise((b + vec3(0,0,h)) * 34.0) - m0) / h;
    vec3 gg = g * 0.0034 + g2 * 0.0040; gg.xz = rot(-uYaw) * gg.xz;
    gg -= n * dot(gg, n);
    n = normalize(n - gg);
  }
  return n;
}

vec3 albedo(vec3 p, float id, out float gloss){
  gloss = 0.32; vec3 b = toBody(p); vec3 c = cBody;
#if KIND == 1
  b /= uBig;
  if (id == 1.0){ c = uFur; vec3 u = b - uW[3].xyz; float R = uW[3].w;
    if (uShape.w < 0.5){
      // 족제비: 눈가와 꼬리 끝이 짙다
      float m = smoothstep(R * 0.95, R * 0.35, length((u - vec3(R * 0.62, R * 0.22, 0.0)) * vec3(1.0, 1.35, 0.55)));
      c = mix(c, uMask, m);
      c = mix(c, uMask, smoothstep(uW[6].x + 0.1, uW[7].x, b.x) * 0.9);
    } else if (uShape.w < 1.5){
      // 오소리: 흰 얼굴에 코에서 눈을 지나 귀로 가는 검은 줄, 배와 다리는 검다
      float inHead = smoothstep(R * 1.50, R * 1.20, length(u * vec3(0.85, 1.0, 1.0)));
      c = mix(c, uCream, inHead);
      float line = u.y - (R * 0.36 - 0.42 * (u.x - R * 0.52));
      c = mix(c, uMask, smoothstep(R * 0.27, R * 0.17, abs(line)) * smoothstep(R * 0.20, R * 0.34, abs(u.z)) * inHead);
      c = mix(c, uMask, smoothstep(0.36, 0.22, b.y));
    } else {
      // 여우: 뺨과 가슴과 꼬리 끝은 희고, 발과 귀 끝은 검다
      float inHead = smoothstep(R * 1.50, R * 1.20, length(u));
      c = mix(c, uCream, inHead * smoothstep(R * 0.02, -R * 0.26, u.y));
      vec3 s = b - uW[2].xyz; float sw = uW[2].w;
      c = mix(c, uCream, smoothstep(sw * 1.15, sw * 0.65, length((s - vec3(sw * 0.60, -sw * 0.50, 0.0)) * vec3(1.0, 0.8, 0.9))));
      c = mix(c, uCream, smoothstep(uW[7].x + 0.60, uW[7].x + 0.28, b.x));
      c = mix(c, uMask, smoothstep(0.44, 0.30, b.y));
    }
  }
  else if (id == 14.0){ vec3 u = b - uW[3].xyz; float R = uW[3].w; c = uShape.w > 1.5 ? mix(uFur, uMask, smoothstep(R * 1.40, R * 1.80, u.y)) : uShape.w > 0.5 ? uMask : uFur; }
  else if (id == 7.0) c = uCream; else if (id == 13.0) c = uMask; else if (id == 15.0) c = uBagC;
#elif KIND >= 4
  c = uP[0]; gloss = 0.30;
#if KIND == 9
  if (uVar > 4.5 && uVar < 8.5) gloss = 0.4;   // 젖은 진흙은 번들거린다
#endif
#if KIND == 7
  if (id == 1.0){ c = mix(uP[0], uP[5], smoothstep(0.9, 1.15, b.z)); c *= 0.92 + 0.10 * sin(b.y * 2.6 + vnoise(b * 0.8) * 5.0); }
#endif
#if KIND == 12
  // 흙은 켜켜이 빛깔이 조금씩 다르고, 파낸 자리의 턱은 다져져서 밝다
  if (id == 1.0 && uVar < 2.5){ float w = (b.y + 2.25 * b.x / 31.0) * 1.15 + vnoise(vec3(b.xy * 0.35, 3.0)) * 3.0; c *= 0.93 + 0.13 * sin(w) ; c = mix(c, uP[5], 0.85 * smoothstep(0.95, 0.15, hole(b.xy))); }
#endif
#if KIND == 5
  if (id == 1.0) c = mix(c, vec3(0.012, 0.008, 0.007), smoothstep(0.02, -0.02, denHole(b) - 0.02) * smoothstep(1.55, 0.75, b.z));
#endif
#if KIND == 11
  if (id == 1.0 && uVar > 2.5 && uVar < 9.5 && (uVar < 4.5 || uVar > 5.5)) c *= 0.90 + 0.13 * sin(b.y * 9.0 + vnoise(b * vec3(0.5, 3.0, 3.0)) * 5.0);
#endif
#if KIND == 10
  if (id == 1.0){
    // 가장 가까운 마디를 찾아 몸을 따라 띠를 두르고, 배는 밝게 칠한다
    float best = 1e3, al = 0.0; vec3 pc = b;
    for (int i = ZERO; i < 23; i++){ vec3 a = uS[i].xyz, d = uS[i + 1].xyz - a; float h = clamp(dot(b - a, d) / max(dot(d, d), 1e-5), 0.0, 1.0); vec3 q = a + d * h; float e = length(b - q) - mix(uS[i].w, uS[i + 1].w, h); if (e < best){ best = e; al = float(i) + h; pc = q; } }
    float band = smoothstep(0.27, 0.40, abs(fract(al * 0.42) - 0.5)) * step(al, 21.5);
    c = mix(uP[0], uP[1], band);
    c = mix(c, uP[2], smoothstep(-0.03, -0.11, b.y - pc.y));
  }
#endif
  if (id == 2.0) c = uP[1]; else if (id == 3.0) c = uP[2]; else if (id == 6.0) c = uP[3]; else if (id == 7.0) c = uP[4]; else if (id == 8.0) c = uP[5]; else if (id == 13.0) c = uP[6]; else if (id == 4.0) c = uP[7]; else if (id == 11.0){ c = vec3(0.020, 0.014, 0.012); gloss = 0.05; }
#if KIND == 7
  else if (id == 9.0){ c = mix(uGround, uP[7], outside(b.x)); gloss = 0.10; }
#endif
  else if (id == 9.0){ c = uGround; gloss = 0.10; } else if (id == 10.0){ c = mix(uWall, uWall * vec3(0.80, 0.90, 1.0), clamp(p.y / 14.0, 0.0, 1.0)); gloss = 0.02; }
#if KIND == 10
  if (id == 5.0){ gloss = 0.95; return vec3(0.012, 0.011, 0.012); } if (id == 4.0){ gloss = 0.6; return c; }
#endif
#if KIND == 12
  if (id == 8.0){ gloss = 0.5; return vec3(0.95, 0.60, 0.13); }
#endif
  { float m = vnoise(b * 1.3 + 4.0) * 0.6 + vnoise(b * 5.0 + 9.0) * 0.4; if (id != 10.0) c *= 0.86 + 0.26 * m; }
  return c;
#elif KIND >= 2
  c = uShell; float fr = smoothstep(0.70, 0.76, vnoise(b * 13.0)); c = mix(c, c * vec3(0.72, 0.55, 0.42), fr * 0.5); gloss = 0.38;
  if (id == 9.0){ c = uGround; gloss = 0.05; } else if (id == 10.0){ c = uWall; gloss = 0.03; }
#if KIND == 2
  if (uEgg.w > 0.0){ vec3 q = b - vec3(0.0, uEgg.y * 0.97, 0.0); q.xy = rot(uEgg.z) * q.xy; float a = atan(q.z, q.x); float zig = (abs(fract(a * 1.45) - 0.5) * 0.34 - 0.085) + 0.03 * sin(a * 9.0);
    c = mix(c, vec3(0.05, 0.03, 0.02), smoothstep(0.026, 0.010, abs(q.y - uEgg.y * 0.12 + zig)) * uEgg.w); }
#endif
  if (id != 9.0 && id != 10.0){ return c * (0.94 + 0.10 * vnoise(b * 4.0)); }
#endif
#if KIND == 1
  if (id == 1.0 || id == 7.0 || id == 13.0 || id == 14.0 || id == 15.0) {} else
#endif
  if (id == 1.0){ float under = smoothstep(0.10, -0.55, (b.y - uBodyC.y) / max(uBodyR.y, 0.01)); c = mix(cBody, cBelly, under * 0.85); }
  else if (id == 13.0) c = cNeck;
  else if (id == 2.0){ c = cRed; gloss = 0.42; }
  else if (id == 3.0) c = cLeg;
  else if (id == 14.0){ c = cSkin; gloss = 0.36; float sp = smoothstep(0.56, 0.66, vnoise(b * vec3(3.4, 3.0, 2.2) + 11.0)); c = mix(c, c * vec3(0.72, 0.60, 0.52), sp * 0.55); }
  else if (id == 12.0){ c = cBeak; gloss = 0.40; }
  else if (id == 4.0){ c = vec3(0.90, 0.89, 0.85); gloss = 0.6; }
  else if (id == 5.0){ c = vec3(0.012, 0.011, 0.012); gloss = 0.95; }
  else if (id == 6.0){ c = vec3(0.86, 0.80, 0.66); gloss = 0.45; }
  else if (id == 7.0) c = cWing;
  else if (id == 8.0) c = cFan;
  else if (id == 11.0) c = vec3(0.30, 0.035, 0.04);
  else if (id == 15.0) c = cPom;
  else if (id == 9.0){ c = uGround; gloss = 0.05; }
  else if (id == 10.0){ c = uWall; gloss = 0.03; }
  if (id != 9.0 && id != 10.0 && id != 5.0 && id != 4.0){
    // 다른 색 점토가 조금 섞여 든 얼룩
    float m = vnoise(b * 1.9 + 4.0) * 0.6 + vnoise(b * 6.0 + 9.0) * 0.4;
    c *= 0.90 + 0.18 * m;
    c = mix(c, c * vec3(1.05, 0.97, 0.90), vnoise(b * 3.1 + 20.0));
  }
  return c;
}

float march(vec3 ro, vec3 rd, float far, out float id){
  float t = 0.0; id = 0.0;
  for (int i = ZERO; i < 170; i++){
    vec2 r = map(ro + rd * t);
    if (r.x < 0.0011){ id = r.y; return t; }
    t += r.x; if (t > far) break;
  }
  return -1.0;
}

vec3 sky(vec3 d){
  // 방 안의 부드러운 빛: 위는 조금 차고 아래는 따뜻하다
  float k = 0.5 + 0.5 * d.y;
  vec3 c = mix(vec3(0.42, 0.36, 0.31), vec3(0.60, 0.68, 0.80), k) * 0.62;
#if KIND == 12
  return c;   // 흙더미의 가장자리에 흰 점이 끼지 않게 테두리 빛을 뺀다
#endif
  c += vec3(1.0, 0.94, 0.86) * 1.3 * smoothstep(0.80, 0.97, dot(d, normalize(vec3(-0.85, 0.35, -0.35))));   // 뒤에서 드는 테두리 빛
  return c;
}

vec3 cosDir(vec3 n){
  float a = rnd() * 2.0 * PI, u = rnd() * 2.0 - 1.0; vec3 s = vec3(sqrt(max(0.0, 1.0 - u * u)) * vec2(cos(a), sin(a)), u);
  return normalize(n + s * 0.999);
}

#if KIND == 12
/** 언덕 위의 하늘인가. 통로의 천장 뒤쪽이 하늘에 비치지 않게 가려낸다 */
bool open12(vec2 p){ return uVar < 0.5 && (p.y > fl(p.x) + 8.5 || (p.y > fl(p.x) + 5.3 && turf(p) < 0.25 && p.x < 20.0)); }
/** 흙판이 굴 속에 드리우는 그늘. 빛이 왼쪽 위에서 오므로 천장 쪽이 더 짙다. 마당에는 드리우지 않는다 */
float shade12(vec2 p){ if (uVar > 1.5 || open12(p)) return 0.0; float d = -hole(p + vec2(-0.45, 1.0)), e = -hole(p); return (0.50 * smoothstep(1.5, -0.3, d) + 0.34 * smoothstep(3.6, 0.0, e)) * (uVar < 0.5 ? smoothstep(11.6, 13.0, p.x) : 1.0); }
#endif

void main(){
  vec2 px = gl_FragCoord.xy - uOrigin;
  gSeed = uint(gl_FragCoord.x) * 1973u + uint(gl_FragCoord.y) * 9277u + uint(uFrame) * 26699u + 1u; gSeed = pcg(gSeed);
  vec2 jit = vec2(rnd() + rnd(), rnd() + rnd()) * 0.75 - 0.75 + 0.5;
  vec2 xy = (px + jit - uCell * 0.5) * uScale;
  vec3 fw = normalize(vec3(0.0, -sin(uTilt), -cos(uTilt))), up = vec3(0.0, cos(uTilt), -sin(uTilt)), rt = vec3(1.0, 0.0, 0.0);
  vec3 ro = vec3(uLook, 0.0) + rt * xy.x + up * xy.y - fw * (KIND == 6 || KIND == 7 || KIND == 12 ? 24.0 : (KIND == 11 ? 5.0 : 14.0)), rd = fw;

  vec3 col = vec3(0.0), thr = vec3(1.0); float alpha = 1.0;
#if KIND == 12
  // 이어 붙이는 그림이라 어디서나 빛이 같아야 한다. 등을 화소마다 같은 자리에 데리고 다닌다
  vec3 LC = vec3(ro.x - 15.0, ro.y + 22.0, 30.0); float LR = 5.0; vec3 LE = vec3(1.0, 0.89, 0.74) * 92.0;
#elif KIND == 7
  vec3 LC = vec3(-12.0, 17.0, 24.0); float LR = 5.0; vec3 LE = vec3(1.0, 0.86, 0.68) * 62.0;
#elif KIND == 6
  vec3 LC = vec3(-18.0, 38.0, 31.0); float LR = 6.0; vec3 LE = vec3(1.0, 0.90, 0.76) * 58.0;
#else
  vec3 LC = vec3(-3.6, 7.6, 6.2) * 1.6; float LR = 2.6; vec3 LE = vec3(1.0, 0.90, 0.76) * 33.0;
#endif
  for (int b = ZERO; b < 4; b++){
    float id; float t = march(ro, rd, KIND == 6 || KIND == 7 ? 80.0 : KIND == 12 ? 34.0 : 40.0, id);
    if (t < 0.0){ 
#if KIND == 12
      if (b == 0){ alpha = shade12(ro.xy + rd.xy * (ro.z / -rd.z)); break; }
#endif
      if (b == 0 && uSprite == 1) alpha = 0.0; col += thr * sky(rd); break; }
    vec3 p = ro + rd * t;
#if KIND == 12
    if (b == 0 && id == 7.0){ float k = (uVar < 0.5 ? smoothstep(11.75, 12.15, p.x + (vnoise(p * 2.2) - 0.5) * 0.7) : smoothstep(9.2, 11.9, p.x)) * smoothstep(21.8, 19.1, p.x); vec2 q = ro.xy + rd.xy * (ro.z / -rd.z); if (rnd() > k || open12(q)){ alpha = shade12(q); break; } }
#endif
    if (b == 0 && uSprite == 1 && id == 9.0){
      if (uShadow < 0.01){ alpha = 0.0; break; }
      float an = rnd() * 2.0 * PI, uu = rnd() * 2.0 - 1.0; vec3 q = LC + LR * vec3(sqrt(1.0 - uu * uu) * vec2(cos(an), sin(an)), uu) - p; float ql = length(q);
      float i0, i1; float s0 = march(p + vec3(0.0, 0.012, 0.0), q / ql, ql - 0.1, i0); float s1 = march(p + vec3(0.0, 0.012, 0.0), cosDir(vec3(0.0, 1.0, 0.0)), 2.6, i1);
      alpha = clamp((s0 >= 0.0 ? 0.42 : 0.0) + (s1 >= 0.0 ? 0.46 * exp(-s1 * 1.1) : 0.0), 0.0, 1.0) * uShadow; col = vec3(0.012, 0.020, 0.026); break;
    }
    vec3 n = normalAt(p, id); float gloss; vec3 a = albedo(p, id, gloss);
    // 큰 등 하나를 직접 겨눈다
    float ang = rnd() * 2.0 * PI, u = rnd() * 2.0 - 1.0; vec3 lp = LC + LR * vec3(sqrt(1.0 - u * u) * vec2(cos(ang), sin(ang)), u);
    vec3 l = lp - p; float d2 = dot(l, l); float ld = sqrt(d2); l /= ld;
    float nl = dot(n, l);
    if (nl > 0.0){
      float sid; float st = march(p + n * 0.012, l, ld - 0.1, sid);
      if (st < 0.0){
        vec3 E = LE * (LR * LR) / d2 * 1.0;
        vec3 hv = normalize(l - rd); float sp = pow(max(dot(n, hv), 0.0), mix(6.0, 240.0, gloss * gloss)) * mix(0.02, 0.55, gloss * gloss);
        float fr = 0.04 + 0.96 * pow(1.0 - max(dot(hv, l), 0.0), 5.0);
        col += thr * E * nl * (a / PI + sp * fr * 6.0);
      }
    }
    // 점토는 빛이 살짝 스민다: 그늘 쪽 색을 조금 데운다
    if (id != 9.0 && id != 10.0) a = mix(a, pow(a, vec3(0.86)), 0.35);
    // 튕겨 나가는 빛
    float f0 = 0.04 + 0.5 * pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
    if (rnd() < f0 * gloss * 1.4 && b < 2){ vec3 r = reflect(rd, n); rd = normalize(mix(cosDir(n), r, clamp(gloss * 1.05, 0.0, 0.985))); if (dot(rd, n) <= 0.0) rd = r; }
    else { rd = cosDir(n); thr *= a; }
    ro = p + n * 0.012;
    float mx = max(thr.r, max(thr.g, thr.b)); if (b > 1){ if (rnd() > mx) break; thr /= mx; }
  }
  oCol = vec4(min(col, vec3(12.0)) * alpha, alpha);
}
