// 제목 "꼬꼬질라"의 글자 모양을 만든다. ui.mjs 가 제목을 구울 때 부른다.
// 처음에 제목 글꼴로 쓰던 Bagel Fat One으로 한 자씩 삐뚤빼뚤 쓰고, 첫 글자에는 수탉의 볏을, 끝 글자에는 꼬리를 단다.
// 그 모양을 "가장 가까운 테두리까지의 거리"를 적은 그림(거리장)으로 바꿔 셰이더에 넘기면, 셰이더(clay.glsl 의 제목 갈래)가 두껍게 빚는다.
import { writeFileSync } from 'node:fs';

/** 제목이 차지하는 반 너비와 반 높이(점토 단위) */
export const LOGO = { w: 6.2, h: 2.2 };
const TEXT = '꼬꼬질라';

/**
 * @param {import('playwright').Page} page 굽는 쪽(bake.mjs)의 페이지
 * @param {string} [shape] 모양을 눈으로 확인할 그림을 적어 둘 곳
 */
export async function logoSdf(page, shape) {
  const css = 'https://fonts.googleapis.com/css2?family=Bagel+Fat+One&display=block&text=' + encodeURIComponent(TEXT);
  const got = await page.evaluate(async ({ css, TEXT, W, H }) => {
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = css;
    await new Promise((ok, fail) => { link.onload = ok; link.onerror = () => fail(new Error('글꼴 목록을 받지 못했습니다')); document.head.append(link); });
    const faces = await document.fonts.load('200px "Bagel Fat One"', TEXT);
    if (!faces.length) throw new Error('제목 글꼴을 받지 못했습니다');
    // 1단위를 100화소로 적되, 두 배로 크게 그렸다가 줄여서 테두리를 매끈하게 한다
    const PPU = 100, SS = 2, S = PPU * SS, cw = Math.round(2 * W * S), ch = Math.round(2 * H * S), EM = 2.62 * S;
    const layer = () => {
      const v = document.createElement('canvas'); v.width = cw; v.height = ch;
      const g = /** @type {CanvasRenderingContext2D} */ (v.getContext('2d', { willReadFrequently: true }));
      g.fillStyle = '#fff'; g.font = `${EM}px "Bagel Fat One"`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; return g;
    };
    // 켜 셋: 앞 글자(꼬꼬), 뒤 글자와 꼬리(질라), 볏
    const L = [layer(), layer(), layer()];
    // 글자마다 놓는 법: 기울기(도), 아래로 비킨 정도(단위), 크기
    const POSE = [[-8, 0.06, 1.0], [6, -0.15, 0.95], [-5, 0.12, 1.0], [7, -0.06, 1.04]];
    const GAP = 0.0 * S, TAIL = 1.5 * S;
    const ms = [...TEXT].map((chr, i) => {
      const m = L[0].measureText(chr), k = /** @type {number[]} */ (POSE[i])[2];
      return { chr, k, adv: m.width * k, asc: m.actualBoundingBoxAscent * k, desc: m.actualBoundingBoxDescent * k, l: m.actualBoundingBoxLeft * k, r: m.actualBoundingBoxRight * k, cx: 0, cy: 0 };
    });
    const total = ms.reduce((s, m) => s + m.adv, 0) + GAP * (ms.length - 1);
    let x = (cw - total - TAIL) / 2;
    const rotate = (/** @type {number} */ deg, /** @type {number} */ px, /** @type {number} */ py) => { const a = (deg * Math.PI) / 180; return [px * Math.cos(a) - py * Math.sin(a), px * Math.sin(a) + py * Math.cos(a)]; };
    ms.forEach((m, i) => {
      const [deg, dy] = /** @type {number[]} */ (POSE[i]), g = /** @type {CanvasRenderingContext2D} */ (L[i < 2 ? 0 : 1]);
      // (cx, cy)는 글자의 한가운데다. 볏을 얹을 자리를 남기려고 조금 아래에 쓴다
      m.cx = x + m.adv / 2; m.cy = ch / 2 + 0.22 * S + dy * S;
      g.save(); g.translate(m.cx, m.cy); g.rotate((deg * Math.PI) / 180); g.scale(m.k, m.k); g.fillText(m.chr, (m.l - m.r) / 2 / m.k, (m.asc - m.desc) / 2 / m.k); g.restore();
      x += m.adv + GAP;
    });
    // 볏: 첫 글자의 머리 위에 봉우리 셋
    {
      const m = /** @type {typeof ms[0]} */ (ms[0]), deg = /** @type {number[]} */ (POSE[0])[0], top = -(m.asc + m.desc) / 2, g = /** @type {CanvasRenderingContext2D} */ (L[2]);
      for (const [bx, by, br] of [[-0.215, -0.02, 0.125], [0.0, -0.095, 0.16], [0.215, -0.015, 0.12]]) {
        const [px, py] = rotate(deg, /** @type {number} */ (bx) * EM, top + /** @type {number} */ (by) * EM);
        g.beginPath(); g.arc(m.cx + /** @type {number} */ (px), m.cy + /** @type {number} */ (py), /** @type {number} */ (br) * EM, 0, Math.PI * 2); g.fill();
      }
    }
    // 꼬리: 끝 글자 'ㅏ'의 곁줄기(오른쪽으로 내민 짧은 획)가 그대로 길게 뻗어 꼬리가 된다.
    // 전에는 글자의 오른쪽 아래에서 따로 나와서 곁줄기가 둘인 '랴'처럼 읽혔다 [사용자 2026-12-31 지적]
    {
      const m = /** @type {typeof ms[0]} */ (ms[3]), deg = /** @type {number[]} */ (POSE[3])[0], g = /** @type {CanvasRenderingContext2D} */ (L[1]);
      // 곁줄기를 글자의 화소에서 찾는다: 가장 오른쪽까지 닿는 줄들의 가운데가 곁줄기의 높이다
      const c = document.createElement('canvas'); c.width = c.height = Math.ceil(EM * 1.6);
      const q = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }));
      q.fillStyle = '#fff'; q.font = `${EM}px "Bagel Fat One"`; q.textAlign = 'center'; q.textBaseline = 'alphabetic';
      const mm = q.measureText(m.chr), ox = c.width / 2, oy = c.height / 2;
      q.fillText(m.chr, ox + (mm.actualBoundingBoxLeft - mm.actualBoundingBoxRight) / 2, oy + (mm.actualBoundingBoxAscent - mm.actualBoundingBoxDescent) / 2);
      const d = q.getImageData(0, 0, c.width, c.height).data, ink = (/** @type {number} */ x2, /** @type {number} */ y2) => /** @type {number} */ (d[(y2 * c.width + x2) * 4 + 3]) > 127;
      let maxX = 0; const right = new Int32Array(c.height).fill(-1);
      for (let y2 = 0; y2 < c.height; y2++) for (let x2 = c.width - 1; x2 >= 0; x2--) if (ink(x2, y2)) { right[y2] = x2; if (x2 > maxX) maxX = x2; break; }
      let y0 = -1, y1 = -1;
      for (let y2 = 0; y2 < c.height; y2++) if (/** @type {number} */ (right[y2]) >= maxX - 0.03 * EM) { if (y0 < 0) y0 = y2; y1 = y2; }
      const yc = Math.round((y0 + y1) / 2), xs = Math.round(maxX - 0.09 * EM);
      // 곁줄기의 굵기는 둥근 끝에서 조금 들어온 곳에서 잰다
      let up = yc, dn = yc; while (up > 0 && ink(xs, up - 1)) up--; while (dn < c.height - 1 && ink(xs, dn + 1)) dn++;
      const r0 = ((dn - up) / 2) * m.k, tx = (maxX - ox) * m.k, ty = ((up + dn) / 2 - oy) * m.k;
      // 곁줄기의 끝에서 그 방향 그대로 뻗다가 살짝 처지고, 끝이 위로 말린다. 곁줄기를 다 덮을 때까지는 같은 굵기이고 그 뒤로 가늘어진다
      const P = [[-0.3, 0], [0.62, 0], [1.5, 0.56], [1.42, -0.5]].map(([a, b]) => { const [px, py] = rotate(deg, tx + /** @type {number} */ (a) * S, ty + /** @type {number} */ (b) * S); return [m.cx + /** @type {number} */ (px), m.cy + /** @type {number} */ (py)]; });
      for (let n = 0; n <= 160; n++) {
        const t = n / 160, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        const px = w.reduce((s, k, i) => s + k * /** @type {number[]} */ (P[i])[0], 0), py = w.reduce((s, k, i) => s + k * /** @type {number[]} */ (P[i])[1], 0);
        const v = Math.max(0, (t - 0.2) / 0.8); g.beginPath(); g.arc(px, py, 1.04 * r0 - (1.04 * r0 - 0.05 * S) * Math.pow(v, 0.9), 0, Math.PI * 2); g.fill();
      }
    }
    /** 가장 가까운 "안쪽" 점까지의 거리 @param {Uint8Array} inside @param {number} w @param {number} h */
    const edt = (inside, w, h) => {
      const INF = 1e20, n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(w * h);
      const cut = (/** @type {number} */ q, /** @type {number} */ p) => (f[q] + q * q - (f[p] + p * p)) / (2 * q - 2 * p);
      const pass = (/** @type {number} */ len) => {
        let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
        for (let q = 1; q < len; q++) { let s = cut(q, v[k]); while (s <= z[k]) { k--; s = cut(q, v[k]); } k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
        k = 0;
        for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + f[p]; }
      };
      for (let i = 0; i < w * h; i++) g[i] = inside[i] ? 0 : INF;
      for (let x2 = 0; x2 < w; x2++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x2]; pass(h); for (let y = 0; y < h; y++) g[y * w + x2] = d[y]; }
      for (let y = 0; y < h; y++) { for (let x2 = 0; x2 < w; x2++) f[x2] = g[y * w + x2]; pass(w); for (let x2 = 0; x2 < w; x2++) g[y * w + x2] = d[x2]; }
      for (let i = 0; i < w * h; i++) g[i] = Math.sqrt(g[i]);
      return g;
    };
    const tw = cw / SS, th = ch / SS, data = new Float32Array(tw * th * 4);
    L.forEach((g, c) => {
      const a = g.getImageData(0, 0, cw, ch).data, inn = new Uint8Array(cw * ch), out = new Uint8Array(cw * ch);
      for (let i = 0; i < cw * ch; i++) { const on = a[i * 4 + 3] > 127; inn[i] = on ? 1 : 0; out[i] = on ? 0 : 1; }
      const dOut = edt(inn, cw, ch), dIn = edt(out, cw, ch);
      // 줄이면서 위아래를 뒤집는다. 셰이더에서는 위가 +다
      for (let y = 0; y < th; y++) for (let x2 = 0; x2 < tw; x2++) {
        let s = 0;
        for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) { const k = (y * SS + j) * cw + x2 * SS + i; s += dOut[k] > 0 ? dOut[k] - 0.5 : 0.5 - dIn[k]; }
        data[((th - 1 - y) * tw + x2) * 4 + c] = s / (SS * SS) / S;
      }
    });
    const gl = /** @type {WebGL2RenderingContext} */ (/** @type {HTMLCanvasElement} */ (document.getElementById('c')).getContext('webgl2'));
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, tw, th, 0, gl.RGBA, gl.FLOAT, data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, /** @type {number} */ (k), /** @type {number} */ (v));
    /** @type {any} */ (globalThis).sdfs = { .../** @type {any} */ (globalThis).sdfs, logo: tex };
    // 눈으로 확인할 그림
    const see = document.createElement('canvas'); see.width = cw / 2; see.height = ch / 2;
    const sg = /** @type {CanvasRenderingContext2D} */ (see.getContext('2d')); sg.fillStyle = '#3a2a20'; sg.fillRect(0, 0, see.width, see.height);
    [[2, '#dc4a32'], [0, '#f6c634'], [1, '#2fa596']].forEach(([i, col]) => {
      const g = /** @type {CanvasRenderingContext2D} */ (L[/** @type {number} */ (i)]); g.globalCompositeOperation = 'source-in'; g.fillStyle = /** @type {string} */ (col); g.fillRect(0, 0, cw, ch);
      sg.drawImage(g.canvas, 0, 0, see.width, see.height);
    });
    return { png: see.toDataURL('image/png'), info: { tw, th, err: gl.getError() } };
  }, { css, TEXT, W: LOGO.w, H: LOGO.h });
  if (shape) writeFileSync(shape, Buffer.from(got.png.split(',')[1], 'base64'));
  return got.info;
}
