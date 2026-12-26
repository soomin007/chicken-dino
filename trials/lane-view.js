// @ts-check
// 한 줄 싸움의 화면이다. 규칙은 lane.js 에 있고 여기서는 그 상태를 읽어 그리기만 한다.

import { drawCreature } from './creature.js';
import { FOE_BODY, LANE, OUR_BODY, playOurs, stepLane } from './lane.js';

/** @typedef {import('./lane.js').Lane} Lane */
/** @typedef {import('./lane.js').Unit} Unit */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {{ kind:'hit', x:number, y:number, t:number, life:number, size:number, turn:number }} Hit */
/** @typedef {{ kind:'fall', x:number, y:number, vx:number, vy:number, t:number, life:number, turn:number, spin:number, s:number, shape:import('./creature.js').Shape, dir:1|-1 }} Fall */
/** @typedef {{ kind:'wave', x:number, dir:1|-1, t:number, life:number, dark:boolean }} Wave */
/** @typedef {{ kind:'food', x:number, y:number, t:number, life:number, sx:number, sy:number }} Food */

const TAU = Math.PI * 2;
const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

const SKY = '#c9cdca';
const FAR = '#bcc1be';
const NEAR = '#aeb4b1';
const GROUND = '#989f9c';
const EDGE = '#868e8b';

export class LaneView {
  /** @param {Lane} game @param {{ demo?:boolean, calm?:boolean }} [opt] */
  constructor(game, opt = {}) {
    this.game = game;
    this.demo = opt.demo ?? false;
    this.calm = opt.calm ?? false;
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
    /** 땅 길이 1이 화면에서 몇 px 인가 */
    this.k = 1;
    /** 몸 크기 1이 화면에서 몇 px 인가 */
    this.kb = 1;
    this.ground = 0;
    this.room = 0;
    this.top = 0;
    this.pad = 0;
    this.clock = 0;
    this.demoWait = 0.3;
    this.quake = 0;
    this.bark = 0;
    this.alarm = 0;
    this.ended = false;
    /** @type {(Hit|Fall|Wave|Food)[]} */
    this.marks = [];
    /** 먹이가 날아가 닿을 곳. 화면을 배치한 쪽에서 알려 준다. */
    this.larder = { x: 60, y: 0 };
  }

  /** @param {number} w @param {number} h @param {number} top @param {number} bottom @param {number} dpr */
  resize(w, h, top, bottom, dpr) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.top = top;
    this.pad = this.demo ? 0 : Math.max(0, (w - 1500) / 2);
    this.k = (w - this.pad * 2) / LANE;
    const room = h - top - bottom;
    this.room = room;
    // 위아래로 넉넉한 창에서는 몸을 더 키워 빈 하늘을 줄인다.
    const roomy = this.demo ? 0 : Math.min(this.k * 1.5, room / 520);
    this.kb = Math.min(Math.max(this.k * 1.12, this.demo ? 0.5 : 0.68, roomy), room / 290);
    this.ground = top + room * (w < h * 1.25 ? 0.78 : !this.demo && room > 520 ? 0.7 : 0.8);
    this.larder = { x: 60, y: h - bottom + 12 };
  }

  /** 좁은 화면에서는 몸이 땅에 견줘 크다. 규칙 쪽의 몸도 그만큼 키운다. */
  get size() {
    return Math.max(1, this.kb / this.k);
  }

  /** @param {number} x */
  px(x) {
    return this.pad + x * this.k;
  }

  /** @param {number} z */
  py(z) {
    return this.ground + z * 17 * this.kb;
  }

  /** @param {number} dt */
  advance(dt) {
    const g = this.game;
    this.clock += dt;
    if (this.demo && !g.over) {
      this.demoWait -= dt;
      if (this.demoWait <= 0) {
        playOurs(g);
        this.demoWait = 0.6;
      }
    }
    stepLane(g, dt);
    for (const n of g.news) {
      if (n.kind === 'hit') {
        this.marks.push({ kind: 'hit', x: this.px(n.x) + (n.side === 1 ? -9 : 9) * this.kb, y: this.py(n.z) - (18 + g.rnd() * 14) * this.kb, t: 0, life: 0.18, size: (n.big ? 17 : 10) * this.kb, turn: g.rnd() * 3 });
        if (n.big && !this.calm) this.quake = Math.max(this.quake, 0.25);
      } else if (n.kind === 'fall') {
        const away = n.side === 1 ? 1 : -1;
        this.marks.push({
          kind: 'fall', x: this.px(n.x), y: this.py(n.z), vx: away * (110 + g.rnd() * 90), vy: -(230 + g.rnd() * 110),
          t: 0, life: 0.6, turn: 0, spin: away * (6 + g.rnd() * 5), s: { ...OUR_BODY, ...FOE_BODY }[n.shape].r * this.kb, shape: n.shape, dir: n.side === 1 ? -1 : 1,
        });
        if (n.food) {
          for (let i = 0; i < Math.min(6, 1 + n.food / 4); i++) {
            this.marks.push({ kind: 'food', x: this.px(n.x), y: this.py(n.z) - 20, sx: this.px(n.x) + (g.rnd() - 0.5) * 60, sy: this.py(n.z) - 40 - g.rnd() * 50, t: -i * 0.05, life: 0.6 });
          }
        }
      } else if (n.kind === 'roar') {
        this.bark = 1;
        this.marks.push({ kind: 'wave', x: g.homes[0].x, dir: 1, t: 0, life: 0.7, dark: false });
      } else if (n.kind === 'boss') {
        this.alarm = 2.2;
        this.marks.push({ kind: 'wave', x: g.homes[1].x, dir: -1, t: 0, life: 0.6, dark: true });
        if (!this.calm) this.quake = 1;
      } else if (n.kind === 'home' && !this.calm) {
        this.quake = Math.max(this.quake, 0.2);
      }
    }
    g.news.length = 0;
    if (g.over && !this.ended) this.finish(g.over === 'win' ? 1 : 0);
    for (const m of this.marks) {
      m.t += dt;
      if (m.kind === 'fall') {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.vy += 720 * dt;
        m.turn += m.spin * dt;
      }
    }
    this.marks = this.marks.filter((m) => m.t < m.life);
    this.quake = Math.max(0, this.quake - dt * 3);
    this.bark = Math.max(0, this.bark - dt * 1.6);
    this.alarm = Math.max(0, this.alarm - dt);
  }

  /** 집이 무너지면 그 편은 모두 튕겨 나간다. @param {0|1} loser */
  finish(loser) {
    const g = this.game;
    this.ended = true;
    if (!this.calm) this.quake = 1;
    const away = loser === 1 ? 1 : -1;
    for (const u of g.units) {
      if (u.side !== loser) continue;
      this.marks.push({
        kind: 'fall', x: this.px(u.x), y: this.py(u.z), vx: away * (120 + g.rnd() * 200), vy: -(260 + g.rnd() * 220),
        t: 0, life: 0.95, turn: 0, spin: away * (5 + g.rnd() * 6), s: u.body.r * this.kb, shape: u.kind, dir: loser === 1 ? -1 : 1,
      });
    }
    g.units = g.units.filter((u) => u.side !== loser);
    const home = g.homes[loser];
    for (let i = 0; i < 9; i++) {
      this.marks.push({ kind: 'hit', x: this.px(home.x) + (g.rnd() - 0.5) * 120 * this.kb, y: this.ground - g.rnd() * 95 * this.kb, t: -i * 0.07, life: 0.28, size: (16 + g.rnd() * 16) * this.kb, turn: g.rnd() * 3 });
    }
  }

  /** @param {Ctx} c */
  draw(c) {
    const g = this.game;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const q = this.quake * this.quake * 9;
    c.fillStyle = SKY;
    c.fillRect(0, 0, this.w, this.h);
    c.save();
    if (q > 0.05) c.translate(Math.sin(this.clock * 83) * q, Math.cos(this.clock * 71) * q * 0.6);
    this.drawLand(c);
    this.drawDen(c);
    this.drawNest(c);
    for (const m of this.marks) if (m.kind === 'wave') this.drawWave(c, m);
    const units = [...g.units].sort((p, r) => p.z - r.z);
    for (const u of units) this.drawShadow(c, u);
    for (const u of units) this.drawUnit(c, u);
    this.drawShots(c);
    this.drawMarks(c);
    c.restore();
    if (!this.demo) {
      this.drawBars(c);
      if (this.alarm > 0) this.drawAlarm(c);
    }
  }

  /** @param {Ctx} c */
  drawLand(c) {
    const { w, h, ground } = this;
    const u = Math.max(0.6, Math.min(1.4, Math.max(w / 1000, this.room / 620)));
    /** @param {string} color @param {number[][]} hills */
    const range = (color, hills) => {
      c.fillStyle = color;
      for (const [x, r, up] of hills) {
        c.beginPath();
        c.ellipse(/** @type {number} */ (x) * w, ground + 14, /** @type {number} */ (r) * u, /** @type {number} */ (up) * u, 0, Math.PI, TAU);
        c.fill();
      }
    };
    range(FAR, [[0.12, 230, 150], [0.46, 300, 190], [0.83, 260, 165]]);
    range(NEAR, [[-0.02, 190, 78], [0.3, 210, 92], [0.63, 230, 80], [0.97, 210, 98]]);
    c.fillStyle = GROUND;
    c.fillRect(-20, ground - 20 * this.kb, w + 40, h);
    c.fillStyle = EDGE;
    c.fillRect(-20, ground + 34 * this.kb, w + 40, h);
    c.strokeStyle = EDGE;
    c.lineWidth = 2;
    c.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const x = ((i * 0.0731 + 0.02) % 1) * w;
      const y = ground + ((i * 37) % 44 - 12) * this.kb;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 9 * this.kb, y);
      c.stroke();
    }
  }

  /** @param {Ctx} c */
  drawNest(c) {
    const g = this.game;
    const home = g.homes[0];
    const kb = this.kb;
    const shake = this.calm ? 0 : Math.sin(this.clock * 80) * home.shake * 4;
    const x = Math.max(this.px(home.x), 58 * kb) + shake;
    const y = this.ground - 12 * kb;
    const cheer = g.over === 'win';
    const hop = (/** @type {number} */ i) => (this.calm ? 0 : Math.max(0, Math.sin(this.clock * (cheer ? 9 : 2) + i * 1.9)) * (cheer ? 16 : 4) * kb);
    // 우두머리는 둔덕 위에 앉아 있다가 울부짖는다.
    c.beginPath();
    c.ellipse(x, y, 66 * kb, 62 * kb, 0, Math.PI, TAU);
    c.closePath();
    c.fillStyle = '#dfe2df';
    c.strokeStyle = '#5c6462';
    c.lineWidth = 3;
    c.fill();
    c.stroke();
    c.beginPath();
    c.ellipse(x + 14 * kb, y, 27 * kb, 32 * kb, 0, Math.PI, TAU);
    c.closePath();
    c.fillStyle = '#5c6462';
    c.fill();
    drawCreature(c, { x: x - 8 * kb, y: y - 58 * kb - hop(3) * 0.5, s: 19 * kb, dir: 1, shape: 'big', evo: g.evo, step: 0.5, lean: this.bark * 0.8, squash: Math.sin(this.bark * 9) * this.bark * 0.12 });
    // 아직 나가지 않은 무리도 함께 달라진다.
    for (const [i, [dx, dy]] of [[-46, 6], [-24, 14], [-60, 20], [-6, 24]].entries()) {
      const px = x + /** @type {number} */ (dx) * kb;
      if (px < 8) continue;
      drawCreature(c, { x: px, y: y + /** @type {number} */ (dy) * kb - hop(i), s: 11 * kb, dir: 1, shape: i === 1 ? 'spit' : 'small', evo: g.evo, step: this.clock * 2 + i, stride: 0.1 });
    }
  }

  /** @param {Ctx} c */
  drawDen(c) {
    const g = this.game;
    const den = g.homes[1];
    const kb = this.kb;
    const shake = this.calm ? 0 : Math.sin(this.clock * 80) * den.shake * 4;
    const x = Math.min(this.px(den.x), this.w - this.pad - 50 * kb) + shake;
    const y = this.ground - 12 * kb;
    const broken = g.over === 'win' ? 0.32 : 1;
    const up = (/** @type {number} */ v) => y - v * kb * broken;
    c.beginPath();
    c.moveTo(x - 72 * kb, y);
    for (const [dx, dy] of [[-58, 46], [-42, 34], [-26, 92], [-8, 66], [12, 118], [30, 74], [48, 88], [76, 0]]) c.lineTo(x + /** @type {number} */ (dx) * kb, up(/** @type {number} */ (dy)));
    c.closePath();
    c.fillStyle = '#565d5f';
    c.strokeStyle = '#1e2223';
    c.lineWidth = 3;
    c.lineJoin = 'round';
    c.fill();
    c.stroke();
    if (broken < 1) return;
    c.beginPath();
    c.ellipse(x - 14 * kb, y, 27 * kb, 36 * kb, 0, Math.PI, TAU);
    c.closePath();
    c.fillStyle = '#1e2223';
    c.fill();
    if (Math.sin(this.clock * 1.3) > -0.8) {
      c.fillStyle = '#f7f7f4';
      for (const dx of [-22, -8]) {
        c.beginPath();
        c.ellipse(x + dx * kb, y - 17 * kb, 3 * kb, 2.2 * kb, 0, 0, TAU);
        c.fill();
      }
    }
  }

  /** @param {Unit} u */
  high(u) {
    if (!u.air) return 0;
    const p = Math.min(1, Math.max(0, 1 - u.air.left / u.air.total));
    return 4 * p * (1 - p) * u.air.high * this.kb;
  }

  /** @param {Ctx} c @param {Unit} u */
  drawShadow(c, u) {
    c.beginPath();
    c.ellipse(this.px(u.x), this.py(u.z) + 1, (u.r / this.game.size) * this.kb * 0.95, 4.5 * this.kb, 0, 0, TAU);
    c.fillStyle = '#7f8784';
    c.fill();
  }

  /** @param {Ctx} c @param {Unit} u */
  drawUnit(c, u) {
    const g = this.game;
    const ours = u.side === 0;
    // 규칙 쪽의 몸 반지름에는 진화로 커진 몫과 화면 몫이 이미 들어 있어, 원래 몸 크기로 되돌려 그린다.
    const s = u.body.r * this.kb;
    const cheer = this.ended && !this.calm ? Math.abs(Math.sin(this.clock * 8 + u.z * 9 + u.x)) * 17 * this.kb : 0;
    const high = this.high(u) + cheer;
    const age = g.t - u.born;
    const pop = age < 0.25 ? Math.sin((age / 0.25) * Math.PI) * 0.22 : 0;
    const wind = u.wind > 0 ? 1 - u.wind / u.body.wind : 0;
    const flies = ours && g.evo === 'wing' ? 5 * this.kb * (1 + Math.sin(this.clock * 6 + u.z * 5) * 0.4) : 0;
    const pace = u.body.speed / Math.max(12, u.body.r) * 2.1;
    drawCreature(c, {
      x: this.px(u.x), y: this.py(u.z) - high - flies, s, dir: ours ? 1 : -1, shape: u.kind, evo: ours ? g.evo : 'none',
      step: flies || high ? this.clock * 13 + u.z * 9 : u.step * pace, stride: u.wind > 0 ? 0.2 : 1,
      lean: u.lunge * 0.9 - wind * 0.45, squash: high ? -0.08 : pop, flash: u.flash,
    });
    if (u.hp < u.max && (u.body.hp > 90)) {
      const w = s * 2.1;
      const x = this.px(u.x) - w / 2;
      const y = this.py(u.z) - high - s * (u.kind === 'boss' ? 2.55 : 2.6) - 8;
      c.fillStyle = '#25292a';
      c.fillRect(x - 1.5, y - 1.5, w + 3, 7);
      c.fillStyle = ours ? '#ffffff' : '#8e9694';
      c.fillRect(x, y, w * Math.max(0, u.hp / u.max), 4);
    }
  }

  /** @param {Ctx} c */
  drawShots(c) {
    for (const s of this.game.shots) {
      const p = Math.min(1, s.t / s.total);
      const x = this.px(s.from + (s.to - s.from) * p);
      const y = this.py(s.z) - 34 * this.kb * (1 - p * 0.4) - 4 * p * (1 - p) * 34 * this.kb;
      c.beginPath();
      c.arc(x, y, 5.5 * this.kb, 0, TAU);
      c.fillStyle = s.side === 0 ? '#ffffff' : '#25292a';
      c.strokeStyle = s.side === 0 ? '#25292a' : '#8e9694';
      c.lineWidth = 1.6;
      c.fill();
      c.stroke();
    }
  }

  /** @param {Ctx} c @param {Wave} m */
  drawWave(c, m) {
    const p = m.t / m.life;
    c.strokeStyle = m.dark ? '#25292a' : '#ffffff';
    c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const q = p - i * 0.12;
      if (q <= 0) continue;
      const r = q * this.w * (m.dark ? 0.5 : 0.95);
      c.globalAlpha = Math.max(0, 1 - q);
      c.lineWidth = 9 * (1 - q) + 2;
      c.beginPath();
      if (m.dir === 1) c.arc(this.px(m.x), this.ground - 30 * this.kb, r, -0.34, 0.1);
      else c.arc(this.px(m.x), this.ground - 30 * this.kb, r, Math.PI - 0.1, Math.PI + 0.4);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  /** @param {Ctx} c */
  drawMarks(c) {
    for (const m of this.marks) {
      if (m.t < 0) continue;
      const p = m.t / m.life;
      if (m.kind === 'hit') {
        c.save();
        c.translate(m.x, m.y);
        c.rotate(m.turn);
        c.scale(0.6 + p * 0.7, 0.6 + p * 0.7);
        c.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU;
          const r = i % 2 ? m.size * 0.45 : m.size;
          if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r); else c.moveTo(r, 0);
        }
        c.closePath();
        c.fillStyle = '#ffffff';
        c.strokeStyle = '#25292a';
        c.lineWidth = 1.6;
        c.lineJoin = 'round';
        c.fill();
        c.stroke();
        c.restore();
      } else if (m.kind === 'fall') {
        c.save();
        c.globalAlpha = Math.min(1, (1 - p) * 2.2);
        c.translate(m.x, m.y - m.s);
        c.rotate(m.turn);
        drawCreature(c, { x: 0, y: m.s, s: m.s * (1 - p * 0.25), dir: m.dir, shape: m.shape, evo: m.dir === 1 ? this.game.evo : 'none', grow: 0.8, step: m.t * 20, stride: 1 });
        c.restore();
      } else if (m.kind === 'food') {
        const e = Math.min(1, p / 0.35);
        const f = Math.max(0, (p - 0.35) / 0.65) ** 2;
        const x0 = m.x + (m.sx - m.x) * e;
        const y0 = m.y + (m.sy - m.y) * e;
        c.beginPath();
        c.arc(x0 + (this.larder.x - x0) * f, y0 + (this.larder.y - y0) * f, 4.5, 0, TAU);
        c.fillStyle = '#ffffff';
        c.strokeStyle = '#25292a';
        c.lineWidth = 1.5;
        c.fill();
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }

  /** 위쪽 양 끝에 두 집의 남은 힘을 적는다. @param {Ctx} c */
  drawBars(c) {
    const g = this.game;
    const wide = Math.min(320, this.w / 2 - 26);
    const y = this.top + 30;
    c.textBaseline = 'alphabetic';
    c.font = `600 14px ${FONT}`;
    for (const home of g.homes) {
      const ours = home.side === 0;
      const x = ours ? 14 : this.w - 14 - wide;
      c.fillStyle = '#1e2223';
      c.textAlign = ours ? 'left' : 'right';
      c.fillText(ours ? '우리 보금자리' : '천적의 굴', ours ? x : x + wide, y - 7);
      c.beginPath();
      c.roundRect(x, y, wide, 13, 4);
      c.fillStyle = '#7f8784';
      c.fill();
      const p = Math.max(0, home.hp / home.max);
      if (p > 0) {
        c.beginPath();
        c.roundRect(ours ? x : x + wide * (1 - p), y, wide * p, 13, 4);
        c.fillStyle = ours ? '#ffffff' : '#25292a';
        c.fill();
      }
      c.beginPath();
      c.roundRect(x, y, wide, 13, 4);
      c.strokeStyle = '#25292a';
      c.lineWidth = 2;
      c.stroke();
    }
  }

  /** @param {Ctx} c */
  drawAlarm(c) {
    const text = '큰 천적이 굴에서 나왔습니다';
    c.font = `700 17px ${FONT}`;
    const w = c.measureText(text).width + 30;
    const x = this.w / 2;
    const y = this.top + 78;
    c.globalAlpha = Math.min(1, this.alarm * 2);
    c.beginPath();
    c.roundRect(x - w / 2, y - 19, w, 38, 8);
    c.fillStyle = '#25292a';
    c.fill();
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, x, y + 1);
    c.globalAlpha = 1;
  }
}
