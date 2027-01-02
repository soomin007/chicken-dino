// @ts-check
// 싸움 화면 위쪽의 작은 지도. 닭장에서 굴까지 싸움터 전체를 한 줄로 줄여, 싸움터에 나오는 그림을 그대로 작게 세워 보인다 [사용자 2027-01-01: 더 직관적으로].
// 밝은 널에 그리고, 지금 화면에 보이는 곳만 환하게 둔다. 널을 누른 채 끌면 그 자리를 비춘다(battlescreen.js).
import { cutout, frame, px } from './assets.js';
import { PATCH_R } from './sim/data.js';

/** 카메라는 닭장과 굴에서 이만큼 더 바깥까지 간다. 배경 그림도 여기까지 그려져 있다 */
export const EDGE = 4;
const INK = '#2c1a10', CREAM = '#fff8e2', RED = '#c93a25', GOLD = '#f5c236';
/** 천적에게는 붉은 테를 둘러서, 닭과 뒤엉켜 있어도 어디까지가 천적인지 보이게 한다 */
const FOE = '#8e1d0c';
/** 땅의 빛깔. 그 굴의 바닥과 같은 빛깔을 밝게 한 것이다 @type {Record<string, string>} */
const GROUND = { yard: '#86b84c', mouth: '#9a6a44', burrow: '#9a6a44', snake: '#6f8a4e', long: '#9a6a44', fox: '#c2733a', badger: '#8f8b88', home: '#b8923f' };
/** 작게 줄이면 어두운 털빛이 뭉개진다. 짙은 갈색인 족제비는 더 밝게 한다 @type {Record<string, number>} */
const LIT = { weasel: 1.75, boss: 1.75, badger: 1.3, snake: 1.3, fox: 1.3 };

/** @typedef {{ canvas: HTMLCanvasElement, ax: number, ay: number }} Doll */

/** @param {HTMLCanvasElement} canvas */
export function createMini(canvas) {
  const got = canvas.getContext('2d'); if (!got) throw new Error('이 브라우저에서는 그림을 그릴 수 없습니다');
  const g = got;
  /** 1rem 을 16으로 나눈 것이 화면에서 차지하는 화소 */
  let q = 1;
  /** @type {Map<string, Doll>} */ const dolls = new Map();

  /** 오려 낸 그림을 한 번만 만들어 간직해 둔다 @param {string} name @param {number} i @param {number} k @param {string} color @param {number} [lit] @returns {Doll|null} */
  function doll(name, i, k, color, lit = 1.2) {
    const key = `${name}.${i}.${k.toFixed(4)}.${color}`, had = dolls.get(key); if (had) return had;
    const d = cutout(name, i, k, Math.max(1, 1.15 * q), color, lit); if (d) dolls.set(key, d);
    return d;
  }
  /** 발 디딘 자리를 (x, y)에 두고 세운다 @param {Doll|null} d @param {number} x @param {number} y @param {boolean} [flip] */
  function stand(d, x, y, flip = false) {
    if (!d) return;
    if (flip) { g.save(); g.translate(x, y); g.scale(-1, 1); g.drawImage(d.canvas, -d.ax, -d.ay); g.restore(); } else g.drawImage(d.canvas, x - d.ax, y - d.ay);
  }

  const lookOf = (/** @type {import('./sim/battle.js').Unit} */ u) => (u.side === 'us' ? `${u.kind}.${u.form}` : `${u.kind}.${u.kind === 'snake' ? Math.min(2, u.belly.length) : 0}`);
  /** 닭이나 천적 하나를 지도에 세울 크기로 오려 낸다 @param {string} look @param {boolean} us */
  const pawn = (look, us) => doll(look + '.idle', 0, ((4.7 * q) / px()) * (us ? 1 : 1.1), us ? INK : FOE, us ? undefined : LIT[/** @type {keyof typeof LIT} */ (look.split('.')[0])]);

  return {
    /** 처음 나오는 순간에 오려 내느라 화면이 멈추지 않게, 나올 것들을 미리 오려 둔다 @param {{ us: string[], them: string[], eggs: string[] }} looks */
    async warm(looks) {
      const rest = () => new Promise((ok) => setTimeout(ok));
      for (const [list, us] of /** @type {[string[], boolean][]} */ ([[looks.us, true], [looks.them, false]])) for (const look of list) { pawn(look, us); await rest(); }
      for (const breed of looks.eggs) { for (const c of [INK, RED]) doll(`egg.${breed}.whole`, 0, (7.5 * q) / px(), c); await rest(); }
      doll('egg.rooster.whole', 0, (8 * q) / px(), INK);
    },
    /** @param {number} dpr @param {number} ui */
    resize(dpr, ui) {
      q = dpr * ui; dolls.clear();
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr)); canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    },
    /** 널의 왼쪽 끝에서 잰 자리를 싸움터의 자리로 바꾼다 @param {number} localX @param {number} length 판의 길이 */
    worldX(localX, length) { return (localX / Math.max(1, canvas.clientWidth)) * (length + EDGE * 2) - EDGE; },
    /**
     * @param {import('./sim/battle.js').Battle} b
     * @param {{ rx: number, from: number, to: number, held: boolean, clock: number, mask: number, coop: number }} o
     * rx 는 수탉의 자리, from 과 to 는 지금 화면에 보이는 왼쪽 끝과 오른쪽 끝, held 는 지도를 누르고 있는가, mask 와 coop 은 수탉과 닭장의 생김새
     */
    paint(b, o) {
      const w = canvas.width, h = canvas.height; if (w < 8) return;
      const sc = w / (b.stage.length + EDGE * 2), mx = (/** @type {number} */ x) => (x + EDGE) * sc;
      // 자리는 판의 길이에 맞춰 줄이고, 그림의 크기는 어느 판에서나 같게 한다
      const base = h - 7 * q, big = (5.6 * q) / px();
      g.clearRect(0, 0, w, h); g.lineJoin = 'round'; g.lineCap = 'butt';
      g.fillStyle = GROUND[b.stage.scene] ?? '#9a6a44'; g.fillRect(0, base, w, h - base);
      // 지금 화면에 보이는 곳은 환하게, 나머지는 그늘지게. 둥근 테두리와 같은 모양으로 나눈다
      const x0 = Math.max(0, mx(o.from)), x1 = Math.min(w, mx(o.to)), t = 2 * q, seen = new Path2D(), rest = new Path2D();
      seen.roundRect(x0 + t, t, Math.max(0, x1 - x0 - t * 2), h - t * 2, 4 * q); rest.addPath(seen); rest.rect(0, 0, w, h);
      g.fillStyle = 'rgba(74, 46, 24, 0.36)'; g.fill(rest, 'evenodd');
      g.save(); g.clip(seen); g.fillStyle = 'rgba(255, 252, 238, 0.45)'; g.fillRect(x0, 0, x1 - x0, base); g.restore();
      g.strokeStyle = INK; g.lineWidth = 1.3 * q; g.beginPath(); g.moveTo(0, base); g.lineTo(w, base); g.stroke();

      stand(doll('coop.it', o.coop, big, INK), mx(b.coop.x), base + 1.5 * q);
      stand(doll(b.stage.scene === 'yard' ? 'den.it' : 'denIn.it', 0, big, INK), mx(b.den.x), base + 1.5 * q);
      // 지렁이 밭에는 캘 지렁이가 남아 있는 동안 지렁이를 얹어 둔다
      for (const p of b.patches) {
        g.beginPath(); g.ellipse(mx(p.x), base + q, PATCH_R * sc + q, 2.4 * q, 0, 0, 7); g.fillStyle = '#5d3f2a'; g.fill(); g.lineWidth = q; g.strokeStyle = INK; g.stroke();
        if (p.left > 0) stand(doll('worm.it', 0, (8 * q) / px(), INK, 1.25), mx(p.x), base - q);
      }

      // 닭과 천적과 수탉. 싸움터와 같이 뒤쪽 줄부터 그린다
      /** @type {{ y: number, fn: () => void }[]} */ const order = [];
      for (const u of b.units) {
        if (u.gone) continue;
        const us = u.side === 'us';
        order.push({ y: u.row, fn: () => stand(pawn(lookOf(u), us), mx(u.x), base + (1.4 + u.row * 1.3) * q, us ? u.face < 0 : u.face > 0) });
      }
      // 천적이 굴려 가는 알은 붉게 깜박인다
      for (const e of b.eggs) if (!e.by || Math.sin(o.clock * 12) >= 0) order.push({ y: 2, fn: () => stand(doll(`egg.${e.breed}.whole`, 0, (7.5 * q) / px(), e.by ? RED : INK), mx(e.x), base + 2.5 * q) });
      // 수탉은 산 것에 따라 몸집이 크게 달라진다. 머리 위에 세모가 놓일 자리를 늘 남겨 둔다
      const r = b.rooster, down = r.state === 'down', shown = !down || b.stage.eggs, me = down ? 'egg.rooster.whole' : `rooster.${o.mask}.idle`, tall = frame(me, 0)?.[6] ?? 1;
      const mk = down ? (8 * q) / px() : Math.min(big, (20 * q) / tall), rx = mx(o.rx);
      if (shown) order.push({ y: 0.55, fn: () => stand(doll(me, 0, mk, INK), rx, base + 2 * q, r.face < 0) });
      order.sort((a, c) => a.y - c.y); for (const p of order) p.fn();

      // 지금 화면에 보이는 곳의 테두리. 누르고 있는 동안에는 노른자 빛이 된다
      for (const [color, line] of /** @type {[string, number][]} */ ([[INK, 4.2], [o.held ? GOLD : CREAM, 2]])) { g.strokeStyle = color; g.lineWidth = line * q; g.stroke(seen); }
      // 수탉을 가리키는 세모. 싸움터에서 수탉의 머리 위에 떠 있는 것과 같다
      if (shown) {
        const y = Math.max(5 * q, base - tall * mk - 3.4 * q);
        g.beginPath(); g.moveTo(rx, y + 3.6 * q); g.lineTo(rx - 4.4 * q, y - 3.2 * q); g.lineTo(rx + 4.4 * q, y - 3.2 * q); g.closePath();
        g.fillStyle = GOLD; g.fill(); g.lineWidth = 1.3 * q; g.strokeStyle = INK; g.stroke();
      }
    },
  };
}
