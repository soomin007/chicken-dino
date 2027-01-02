// 점토 인형을 굽는 도구. 기획서(docs/기획서.md)의 그림을 모두 이것으로 만들었다.
//
//   rig.mjs       닭, 족제비, 알, 닭장, 굴의 모양을 숫자로 적은 곳. 볏이나 꼬리를 고치려면 여기만 고친다
//   clay.glsl     그 숫자를 점토로 빚어 빛을 비추는 셰이더
//   parts.mjs     장면에 놓을 조각과 들판을 굽는다        node scripts/clay/parts.mjs
//   walk.mjs      네 종이 걷는 그림을 몸마다 굽는다       node scripts/clay/walk.mjs [chick fighter hen giant]
//   scene.mjs     조각을 놓아 싸움 화면과 네 컷을 만든다   node scripts/clay/scene.mjs
//   pack.py       문서와 페이지에 넣을 크기로 묶는다       python scripts/clay/pack.py
//
// 결과는 scripts/clay/out/ 에 쌓이고 git 에는 넣지 않는다. 다른 곳에 두려면 CLAY_OUT 에 폴더를 적는다.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { rig, weasel, beast, snake, egg, coop, den, field, burrow, patch, icon, debris, denIn, ground, hex } from './rig.mjs';
const here = new URL('.', import.meta.url);
export const OUT = (process.env.CLAY_OUT ?? fileURLToPath(new URL('out/', here))).replace(/[\\/]*$/, '/');
mkdirSync(OUT + 'walk', { recursive: true });

export async function open() {
  const b = await chromium.launch({ channel: 'chromium', args: ['--mute-audio', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'] });
  const p = await b.newPage();
  p.on('console', (m) => { if (!m.text().includes('GPU stall')) console.log('  ', m.text().slice(0, 1800)); }); p.on('pageerror', (e) => console.log('오류', e.message.slice(0, 1800)));
  await p.setContent('<canvas id=c width=16 height=16></canvas>');
  await p.evaluate((glsl) => {
    const cv = document.getElementById('c'); const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, premultipliedAlpha: false });
    gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_float_blend'); gl.bindVertexArray(gl.createVertexArray());
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = (v, f) => { const o = gl.createProgram(); gl.attachShader(o, sh(gl.VERTEX_SHADER, v)); gl.attachShader(o, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(o); if (!gl.getProgramParameter(o, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(o)); return o; };
    const vs = '#version 300 es\nout vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }';
    const show = pr(vs, `#version 300 es
      precision highp float; uniform sampler2D t; uniform float n, ex; in vec2 vUv; out vec4 o;
      vec3 tone(vec3 x){ x *= 0.62; vec3 a = x * (2.51 * x + 0.03), b = x * (2.43 * x + 0.59) + 0.14; return clamp(a / b, 0.0, 1.0); }
      void main(){ vec4 c = texelFetch(t, ivec2(gl_FragCoord.xy), 0) / n; float a = c.a; vec3 v = a > 0.0 ? c.rgb / a : vec3(0.0); v = tone(v * ex); v = pow(v, vec3(1.0 / 2.2)); float l = dot(v, vec3(0.3, 0.6, 0.1)); v = clamp(mix(vec3(l), v, 1.08), 0.0, 1.0); o = vec4(v, a); }`);
    const progs = {}; const prog = (k) => (progs[k] ??= pr(vs, glsl.replace('precision highp int;\n', `precision highp int;\n#define KIND ${k}\n`)));
    globalThis.bakeOne = async ({ list, width, height, spp, tilt, sprite, shadow, ground, wall, exposure }) => {
      cv.width = width; cv.height = height; const t0 = performance.now();
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, width, height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (const c of list) {
        const P = prog(c.kind); gl.useProgram(P);
        const set = (n, v) => { const l = gl.getUniformLocation(P, n) ?? gl.getUniformLocation(P, n + '[0]'); if (l === null) return; if (typeof v === 'number') gl.uniform1f(l, v); else if (v.length === 2) gl.uniform2fv(l, v); else if (v.length === 3 || n === 'uP') gl.uniform3fv(l, v); else gl.uniform4fv(l, v); };
        set('uGround', ground); set('uWall', wall); gl.uniform1i(gl.getUniformLocation(P, 'uSprite'), sprite ? 1 : 0); set('uTilt', tilt); set('uShadow', shadow);
        gl.viewport(c.x, 0, c.w, height); gl.scissor(c.x, 0, c.w, height);
        set('uOrigin', [c.x, 0]); set('uCell', [c.w, height]); set('uScale', c.unit); set('uYaw', c.yaw); set('uBoil', c.boil); set('uLook', c.look);
        for (const [k, v] of Object.entries(c.u)) set(k, v);
        // 제목 글자처럼 모양을 그림(거리장)으로 받는 것은 둘째 자리에 그 그림을 건다. 첫째 자리에는 굽는 중인 그림이 걸려 있다
        const sl = gl.getUniformLocation(P, 'uSdf'); if (sl) { gl.uniform1i(sl, 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, (c.tex && globalThis.sdfs?.[c.tex]) || null); gl.activeTexture(gl.TEXTURE0); }
        const fl = gl.getUniformLocation(P, 'uFrame'); const one = new Uint8Array(4);
        for (let i = 0; i < spp; i++) { gl.uniform1i(fl, i); gl.drawArrays(gl.TRIANGLES, 0, 3); if (i % 16 === 15) { gl.flush(); await new Promise((r) => setTimeout(r, 0)); } }
      }
      gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, width, height);
      gl.useProgram(show); gl.uniform1f(gl.getUniformLocation(show, 'n'), spp); gl.uniform1f(gl.getUniformLocation(show, 'ex'), exposure); gl.drawArrays(gl.TRIANGLES, 0, 3);
      const url = cv.toDataURL('image/png'); gl.deleteTexture(tex); gl.deleteFramebuffer(fb); return [url, Math.round(performance.now() - t0), gl.getError()];
    };
  }, readFileSync(new URL('clay.glsl', here), 'utf8').replace(/\r/g, ''));
  /** 칸: { breed, back, pose } 나 { it: weasel()/egg() } */
  const bake = async ({ out, cells, height, spp = 48, unit = 0.0085, yaw = 0.42, tilt = 0.13, sprite = false, shadow = 1, ground = 'a9bf8a', wall = 'b4d0d6', exposure = 1.42, floor = 0.55 }) => {
    let x = 0; const list = cells.map((c) => {
      const r = c.it ?? { kind: 0, ...rig(c.breed, c.back ?? {}, c.pose) }; const yw = c.yaw ?? yaw; const cy = Math.cos(yw); const s = unit / r.size;
      const L = Math.min(r.left * cy, r.right * cy), R = Math.max(r.left * cy, r.right * cy);
      const w = c.w ?? Math.round(((R - L) + (c.pad ?? 0.55)) / s);
      const o = { kind: r.kind, x, w, u: r.u, unit: s, yaw: yw, boil: c.boil ?? 0, look: [c.lookX ?? (L + R) / 2, height * 0.5 * s - (c.floor ?? floor) / r.size], tex: r.tex }; x += w; return o; });
    const [png, ms, err] = await p.evaluate((a) => globalThis.bakeOne(a), { list, width: x, height, spp, tilt, sprite, shadow, ground: hex(ground), wall: hex(wall), exposure });
    writeFileSync(out, Buffer.from(png.split(',')[1], 'base64')); if (err) console.log('gl 오류', err);
    return { width: x, height, ms, cells: list.map((c) => ({ x: c.x, w: c.w, unit: c.unit, look: c.look })) };
  };
  return { bake, page: p, close: () => b.close() };
}
export { rig, weasel, beast, snake, egg, coop, den, field, burrow, patch, icon, debris, denIn, ground };
