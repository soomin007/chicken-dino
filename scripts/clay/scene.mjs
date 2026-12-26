// 구운 조각을 들판 위에 놓아 싸움 화면 상상도와 네 컷 그림을 만든다
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { OUT as D } from './bake.mjs';
const U = 0.0082; const atlas = JSON.parse(readFileSync(D + 'atlas.json', 'utf8'));
const S = (n, x, y = 0, o = {}) => ({ n, x, y, s: 1, r: 0, ...o });
const near = { bg: 'near', w: 800, h: 500, unit: 10.4 / 800, floor: 1.25, x0: 5.2 }, mid = { bg: 'mid', w: 800, h: 500, unit: 14.4 / 800, floor: 1.5, x0: 7.2 };
const scenes = {
  battle: { bg: 'field', w: 1600, h: 900, unit: 26 / 1600, floor: 3.25, x0: 13, ui: true, items: [
    S('coop', -10.0, 0.95, { s: 1.12 }), S('rooster_n', -10.35, 5.35, { s: 0.88, flat: true }),
    S('den', 10.6, 0.75, { s: 1.10 }),
    S('giant', -5.75, 0.45), S('chick', -7.15, -0.45, { s: 0.92 }),
    S('eggShellB', -2.9, 0.15), S('henT', -2.3, 0.45), S('eggShell', 0.55, -0.72), S('chickT', 0.15, -0.55, { s: 0.95 }), S('fighterT_n', 3.0, 1.30, { r: -0.16 }),
    S('weaselRun', 10.2, 0.25, { s: 0.98 }), S('weaselOh_n', 5.95, 1.5, { r: 0.45 }), S('eggBrown', 2.85, -0.35), S('eggBrown', 6.9, 0.35), S('egg', 4.25, -0.78), S('weaselEat', 6.55, -0.75),
  ] },
  p1: { ...near, items: [S('weaselRun', 2.95, 0), S('henOh_n', -2.05, 0.10, { r: -0.42, a: 0.45, flat: true }), S('eggBrown', -1.95, 0.02, { s: 1.2 })] },
  p2: { ...near, items: [S('chick', -3.9, 0.25), S('eggBrown', -1.6, 0.15), S('eggBrown', 1.22, 0.02), S('weaselEat', 3.15, 0)] },
  p3: { ...mid, wave: true, items: [S('coop', -3.7, 0.45, { s: 0.86 }), S('rooster_n', -3.95, 3.86, { s: 0.80, flat: true }), S('eggCrackB', 1.45, 0.25, { r: 0.10 }), S('eggCrack', 3.25, -0.25, { r: -0.12 }), S('eggCrackB', 5.1, 0.25, { r: 0.14 })] },
  p4: { ...near, items: [S('eggShellB', -2.0, -0.05), S('henT_n', -1.6, 0.75, { r: -0.10 }), S('eggShell', 1.0, -0.25), S('chickT_n', 1.1, 0.55, { r: -0.14 }), S('weaselOh_n', 3.95, 1.25, { r: 0.42 })] },
};
const b = await chromium.launch(); const p = await b.newPage(); await p.setContent('<canvas id=c></canvas>');
const cache = {}; const uri = (n) => (cache[n] ??= 'data:image/png;base64,' + readFileSync(D + n + '.png').toString('base64'));
for (const [name, sc] of Object.entries(scenes)) {
  if (process.argv[2] && !process.argv.slice(2).includes(name)) continue;
  const names = [...new Set([sc.bg, ...sc.items.map((i) => i.n), ...(sc.ui ? ['chick', 'fighter', 'hen', 'giant', 'rooster_n'] : [])])];
  const png = await p.evaluate(async ({ sc, atlas, imgs, U }) => {
    const im = {}; for (const [n, u] of Object.entries(imgs)) { const i = new Image(); i.src = u; await i.decode(); im[n] = i; }
    const K = 2; const c = document.getElementById('c'); c.width = sc.w * K; c.height = sc.h * K; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.scale(K, K);
    const bg = im[sc.bg]; const bh = sc.w * bg.height / bg.width; g.drawImage(bg, 0, sc.h - bh, sc.w, bh);
    for (const i of sc.items) {
      const a = atlas[i.n]; const k = U / sc.unit * i.s; g.save(); g.translate((i.x + sc.x0) / sc.unit, sc.h - (sc.floor + i.y) / sc.unit); 
      g.globalAlpha = i.a ?? 1;
      if (/_n$/.test(i.n) && !i.flat) { const rx = a.w * k * 0.30; g.save(); g.translate(0, i.y / sc.unit); g.scale(1, 0.20); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, 'rgba(10,24,16,.34)'); gr.addColorStop(1, 'rgba(10,24,16,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill(); g.restore(); }
      if (i.r) { const my = a.h * k * 0.33; g.translate(0, -my); g.rotate(i.r); g.translate(0, my); }
      g.drawImage(im[i.n], -a.ax * k, -(a.h - a.ay) * k, a.w * k, a.h * k); g.restore();
    }
    if (sc.wave) { g.save(); g.globalAlpha = 1; g.strokeStyle = 'rgba(255,248,226,.92)'; g.lineCap = 'round'; for (let i = 0; i < 4; i++) { g.lineWidth = 7 - i; g.beginPath(); g.arc(246, 80, 34 + i * 27, -0.42, 0.62); g.stroke(); } g.restore(); }
    if (sc.ui) {
      const ink = '#3a2a1c', cream = '#f6ecd6', edge = '#cdb78f'; const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
      const plate = (x, y, w, h, r) => { g.save(); g.shadowColor = 'rgba(20,30,16,.35)'; g.shadowBlur = 10; g.shadowOffsetY = 4; g.fillStyle = cream; rr(x, y, w, h, r); g.fill(); g.restore(); g.strokeStyle = edge; g.lineWidth = 2; rr(x, y, w, h, r); g.stroke(); };
      const corn = (x, y, on = true) => { g.save(); g.translate(x, y); g.rotate(0.35); g.fillStyle = on ? '#e8aa2c' : '#d9cbab'; g.beginPath(); g.ellipse(0, 0, 6.5, 8.5, 0, 0, 7); g.fill(); g.fillStyle = on ? '#fbdc86' : '#e8dcc2'; g.beginPath(); g.ellipse(-2, -3, 2, 2.6, 0, 0, 7); g.fill(); g.restore(); };
      const font = (px, w = 700) => (g.font = w + ' ' + px + 'px "Pretendard","Malgun Gothic",sans-serif');
      // 모이
      plate(610, 24, 380, 58, 29); font(22); g.fillStyle = ink; g.textBaseline = 'middle'; g.fillText('모이', 636, 54); for (let i = 0; i < 12; i++) corn(700 + i * 23, 53, i < 7);
      // 닭장과 굴의 튼튼한 정도
      const bar = (x, y, w, v, c) => { g.fillStyle = 'rgba(40,28,18,.55)'; rr(x, y, w, 16, 8); g.fill(); g.fillStyle = c; rr(x + 3, y + 3, (w - 6) * v, 10, 5); g.fill(); };
      bar(92, 690, 190, 0.86, '#e9c23f'); bar(1392, 396, 170, 0.62, '#d9553c');
      // 내보낼 닭
      const cards = [['chick', '병아리', 1, 1.25, 0.45], ['fighter', '싸움닭', 3, 1.0, 1.95], ['hen', '암탉', 3, 1.05, 1.45], ['giant', '큰 닭', 6, 0.92, 1.75]];
      cards.forEach(([n, label, cost, z, dy], i) => { const x = 392 + i * 178, y = 776, w = 164, h = 108; plate(x, y, w, h, 16); g.save(); rr(x + 5, y + 5, 78, h - 10, 12); g.fillStyle = '#c9dcd2'; g.fill(); g.clip(); const a = atlas[n]; const k = U / 0.0245 * z; g.drawImage(im[n], x + 40 - a.ax * k - (n === 'chick' ? 2 : 12), y + h - 8 - (a.h - a.ay) * k + (n === 'chick' ? 30 : dy * 34 * z), a.w * k, a.h * k); g.restore();
        g.fillStyle = ink; font(21); g.fillText(label, x + 92, y + 36); for (let c = 0; c < cost; c++) corn(x + 98 + (c % 3) * 19, y + 64 + Math.floor(c / 3) * 22); });
      // 수탉 울리기
      g.save(); g.shadowColor = 'rgba(20,30,16,.4)'; g.shadowBlur = 14; g.shadowOffsetY = 5; g.fillStyle = '#d8432f'; g.beginPath(); g.arc(1476, 806, 76, 0, 7); g.fill(); g.restore(); g.strokeStyle = cream; g.lineWidth = 5; g.beginPath(); g.arc(1476, 806, 70, 0, 7); g.stroke();
      g.save(); g.beginPath(); g.arc(1476, 806, 67, 0, 7); g.clip(); const a = atlas.rooster_n, k = U / 0.0165; g.drawImage(im.rooster_n, 1476 - a.ax * k - 34, 806 - (a.h - a.ay) * k + 134, a.w * k, a.h * k); g.restore();
      g.save(); g.shadowColor = 'rgba(20,30,16,.35)'; g.shadowBlur = 6; g.fillStyle = cream; rr(1418, 852, 116, 34, 17); g.fill(); g.restore(); g.fillStyle = ink; font(20); g.textAlign = 'center'; g.fillText('울리기', 1476, 870); g.textAlign = 'start';
    }
    const o = document.createElement('canvas'); o.width = sc.w; o.height = sc.h; const q = o.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, sc.w, sc.h); return o.toDataURL('image/png');
  }, { sc, atlas, imgs: Object.fromEntries(names.map((n) => [n, uri(n)])), U });
  writeFileSync(D + 'scene_' + name + '.png', Buffer.from(png.split(',')[1], 'base64')); console.log(name);
}
await b.close();
