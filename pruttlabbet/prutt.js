// Pruttmotorn. Ingen inspelning någonstans: ett tryck pressar luft genom en muskel som
// fladdrar, skinkorna gungar med i sin egen takt och fukten blir till bubblor och smask.
// Samma kod körs i webbläsarens ljudtråd och i mätningarna.

const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;

// f grundton, jit ojämn takt, shim ojämn styrka, sub varannan svagare, oq hur länge den står öppen,
// buzz skärpa, br luft i varje fladder, hiss läckande luft, ch skinkgung, wet fukt,
// F klangrum [Hz, Q, nivå], lp ljusaste tonen, dur sekunder, ev plötsliga knip, bend startknuff
const BASE = { f: 110, jit: .07, shim: .2, sub: .25, oq: .55, buzz: 1, br: .5, hiss: .02, ch: .4, chf: 17, wet: .12,
  F: [[215, 1.9, .8], [590, 3, 2], [1380, 3.5, 1.5]], lp: 5600, dir: .3, dur: 1.5, ev: .7, wob: .08, bend: 1.25, fall: .5, drive: 1.6, g: 1, gate: null };

export const TYPES = [
  { id: 'klassisk', name: 'Klassisk' },
  { id: 'smygaren', name: 'Smygaren', f: 118, br: 1.7, buzz: .5, hiss: .22, ch: .1, jit: .16, shim: .55, sub: .1, dir: .1, F: [[420, 1.8, 1], [1400, 1.5, 1], [3100, 1.4, .7]], lp: 7500, dur: 2.5, ev: .2, bend: 1, fall: .3, drive: 1, g: .62 },
  { id: 'blot', name: 'Blöt', f: 74, wet: .85, jit: .2, shim: .45, sub: .35, ch: .6, chf: 13, br: .8, F: [[185, 2, .8], [480, 3.2, 1.7], [1080, 4, 1.5]], lp: 3600, dur: 1.7, ev: .7 },
  { id: 'kulspruta', name: 'Kulspruta', f: 128, jit: .05, ch: .15, oq: .45, F: [[260, 2, .7], [780, 3, 2], [1900, 3, 1.4]], dur: 1.8, ev: .15, fall: .3, gate: { r: 13, d: .55, j: .08, v: .05, acc: 0 } },
  { id: 'trumpet', name: 'Trumpet', f: 196, jit: .018, shim: .06, sub: .04, oq: .5, buzz: 1.5, br: .16, ch: .08, wet: 0, F: [[480, 2.4, 1], [1150, 3.2, 1.2], [2300, 3, .7]], lp: 7500, dur: 1.6, ev: .8, wob: .035, bend: .72, fall: .25, drive: 1.3, g: .85 },
  { id: 'pipet', name: 'Pipet', f: 370, jit: .03, shim: .12, sub: .1, oq: .42, buzz: .9, br: .35, ch: .06, wet: 0, F: [[640, 3, 1], [1500, 4, 1.1], [3100, 4, .6]], lp: 8000, dur: 1, ev: 1, wob: .13, bend: .7, fall: -.35, drive: 1, g: .7 },
  { id: 'ballong', name: 'Ballong', f: 300, jit: .045, shim: .2, sub: .55, oq: .62, buzz: 1.2, br: .4, ch: .3, chf: 31, wet: 0, F: [[520, 4, 1], [1250, 6, 1.3], [2700, 5, .9]], lp: 8500, dur: 2.7, ev: .9, wob: .3, bend: 1.1, fall: .75, drive: 1.4, g: .75 },
  { id: 'mullret', name: 'Mullret', f: 44, jit: .1, shim: .25, sub: .2, oq: .5, buzz: 1.2, br: .55, ch: .55, chf: 9, F: [[135, 1.6, .8], [360, 2.4, 2], [860, 3, 2]], lp: 4200, dur: 2.7, ev: .3, bend: 1.15, drive: 2.4 },
  { id: 'popcorn', name: 'Popcorn', f: 150, jit: .1, ch: .1, oq: .4, br: .45, F: [[330, 3, 1], [900, 4, 1], [2100, 4, .5]], dur: 2.3, ev: 0, fall: .15, gate: { r: 7.5, d: .26, j: .75, v: .42, acc: 0 } },
  { id: 'bubbelbad', name: 'Bubbelbad', f: 58, wet: 1.5, buzz: .35, br: .4, jit: .3, shim: .6, ch: .5, chf: 8, dir: .5, F: [[200, 2.4, 1], [430, 4, 1], [800, 5, .6]], lp: 2100, dur: 2.7, ev: .4, drive: 1.3, g: 1.1 },
  { id: 'anglok', name: 'Ånglok', f: 66, br: 2.1, buzz: .7, hiss: .1, jit: .12, ch: .1, F: [[240, 1.6, 1], [900, 1.3, .9], [2600, 1.2, .7]], lp: 7000, dur: 3.4, ev: 0, fall: .1, bend: 1, gate: { r: 3.2, d: .6, j: .02, v: .03, acc: 2.4 } },
  { id: 'jordbavning', name: 'Jordbävning', f: 29, jit: .16, shim: .35, sub: .3, oq: .42, buzz: 1.7, br: .8, ch: .75, chf: 5.5, F: [[95, 1.5, .8], [290, 2, 2], [720, 2.6, 2.2]], lp: 3800, dur: 4.2, ev: .4, bend: 1.3, drive: 3.4, g: 1.05 },
].map(t => ({ ...BASE, ...t }));

export class Prutt {
  constructor(sr, seed = 1) {
    this.sr = sr; this.s = (seed * 2654435761) >>> 0 || 1; this.on = false;
    this.svf = [0, 1, 2].map(() => ({ a: 0, b: 0, g: 0, k: 1, h: 0, v: 0 }));
    this.bub = Array.from({ length: 14 }, () => ({ a: 0, d: 0, p: 0, f: 0, r: 1 }));
  }
  rnd() { let s = this.s; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.s = s >>> 0; return this.s / 4294967296; }
  gau() { return (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.15; }

  // power 0–1 hur länge man hållit in. note = midinummer om man spelar på klaviaturen.
  start(type, k, { power = .6, note = null, leak = false } = {}) {
    const p = this.p = TYPES[type] || TYPES[0];
    this.note = note; this.on = true; this.id = note; this.rel = 0; this.relv = 1; this.age = 0; this.x = 0; this.out = 0; this.idle = 0;
    this.power = power; this.leak = leak;
    this.var = note == null ? Math.pow(2, this.gau() * .22) : 1;
    this.dvar = 1 + this.gau() * .3;
    this.ph = 1; this.amp = 0; this.alt = 0; this.per = 1; this.cph = this.rnd(); this.cper = 1; this.u1 = 0;
    this.wob = 0; this.evm = 1; this.evt = 1; this.eva = 1; this.evl = 1; this.evn = .1 + this.rnd() * .3; this.slap = 0; this.slk = .99;
    this.gph = 0; this.gper = 1; this.gmul = 1; this.gamp = 1; this.genv = p.gate ? 0 : 1; this.lp1 = this.lp2 = this.nl = this.hp = this.hx = 0; this.env = 0; this.tick = 0;
    this.pops = note == null && !leak && power > .3 ? 1 + (this.rnd() * 3 | 0) : 0; this.popt = 0;
    for (const s of this.svf) s.a = s.b = 0;
    for (const b of this.bub) b.a = 0;
    this.set(k);
  }
  // b bönor, w fukt, k knip, c skinkor, alla 0–1
  set({ b = .5, w = .3, k = .5, c = .5 }) {
    const p = this.p, m = this.note != null; this.k = { b, w, k, c };
    const t = k * 2 - 1;
    this.ten = m ? 1 : Math.pow(2, t * 1.15);
    this.form = Math.pow(2, t * .42) * Math.pow(2, (.5 - c) * .5);
    this.wet = clamp(p.wet * (.35 + w * 1.6) + Math.max(0, w - .25) * 1.1, 0, 1.8);
    this.ch = clamp(p.ch * (.15 + c * 1.75) * (1.15 - k * .35), 0, .95); this.chf = p.chf * Math.pow(2, (.5 - c) * 1.1);
    this.oq = clamp(p.oq * (1.18 - k * .36), .2, .85);
    this.buzz = p.buzz * (.75 + k * .5) * (1.12 - Math.min(1, this.wet) * .4);
    this.jit = p.jit * (.65 + b * .7) * (m ? .18 : 1); this.sub = p.sub * (m ? .35 : 1);
    this.br = p.br * (.7 + b * .6) * (m ? .5 : 1); this.hiss = p.hiss * (m ? .3 : 1); this.drive = p.drive * (.65 + b * .8);
    this.dur = this.leak ? .16 + this.power * .3 : p.dur * this.dvar * (.18 + 1.5 * Math.pow(this.power, 1.4)) * (.55 + b * 1.05);
    this.lpc = 1 - Math.exp(-TAU * Math.min(p.lp * (1.25 - Math.min(1, this.wet) * .55) * (.8 + k * .4), this.sr * .4) / this.sr);
  }
  release() { this.rel = 1; }
  bubble(a, lo, hi) {
    const b = this.bub.find(q => q.a < .002); if (!b) return;
    b.f = lo * Math.pow(hi / lo, this.rnd()); b.p = 0; b.a = a * (.4 + this.rnd() * .6);
    b.d = Math.exp(-1 / (this.sr * (.006 + 6 / b.f))); b.r = Math.pow(2, (.3 + this.rnd() * .9) / (this.sr * .05));
  }
  // styrsignaler var 32:a sampel
  ctl(n) {
    const p = this.p, dt = n / this.sr, m = this.note != null; this.age += dt;
    let P;
    if (m) { P = .8; if (this.rel) { this.relv -= dt / .07; if (this.relv <= 0) { this.on = false; this.relv = 0; } } }
    else {
      // luften räcker en viss tid; med spärr (kulspruta m.fl.) går den åt långsammare mellan skotten
      this.x += dt / this.dur;
      if (this.rel) { this.relv -= dt / .05; if (this.relv <= 0) this.on = false; }
      P = Math.pow(clamp(1 - this.x), .55) * (.45 + .55 * this.power);
      if (this.x >= 1) {                                            // de sista små efterpysen
        if (this.pops > 0) { this.popt -= dt; if (this.popt < -.05 - this.rnd() * .05) { this.pops--; this.popt = .05 + this.rnd() * .22; } P = this.popt < 0 ? .2 : 0; }
        else if ((this.idle += dt) > .12) this.on = false;
      }
    }
    this.P = P;
    this.wob += (-this.wob * 5 + this.gau() * 9 / Math.sqrt(dt) * .35) * dt; this.wob = clamp(this.wob, -1.6, 1.6);
    if (!m && p.ev && (this.evn -= dt) < 0) { this.evn = .07 + this.rnd() * .42; this.evt = this.rnd() < .4 ? 1 : Math.pow(2, this.gau() * p.ev * .9); this.eva = this.rnd() < .5 ? 1 : .45 + this.rnd() * .7; }
    this.evm += (this.evt - this.evm) * Math.min(1, dt / .022);
    this.evl += (this.eva - this.evl) * Math.min(1, dt / .03);
    let f;
    if (m) f = 440 * Math.pow(2, (this.note - 69) / 12) * (1 + this.wob * p.wob * .07) * (1 - .1 * Math.exp(-this.age / .022));
    else f = p.f * this.var * this.ten * (1 + (p.bend - 1) * Math.exp(-this.age / .06)) * this.evm * (1 + this.wob * p.wob) * (1 - p.fall * clamp(this.x) * clamp(this.x)) * (.72 + .35 * P);
    if (p.gate) {
      const g = p.gate, r = g.r * (1 + g.acc * (m ? .6 : clamp(this.x))) * (m ? 1 : .85 + this.power * .3);
      this.gph += dt * r * this.gper;
      if (this.gph >= 1) { this.gph -= 1; this.gper = clamp(1 + this.gau() * g.j * 1.6, .35, 3); this.gmul = m ? 1 : Math.pow(2, this.gau() * g.v * 1.7); this.gamp = clamp(1 + this.gau() * (.2 + g.j * .5), .35, 1.25); this.ph = 1; }
      const q = this.gph / g.d; this.gtgt = q < 1 ? this.gamp * (1 - .55 * q) : 0; f *= this.gmul * (m ? 1 : 1.12 - .24 * Math.min(1, q));
    } else this.gtgt = 1;
    this.f = clamp(f, 14, 1800);
    // klangrummen öppnar sig med trycket och gungar med skinkorna
    const sw = 1 + this.ch * .22 * Math.sin(TAU * this.cph) + (P - .5) * .22;
    for (let i = 0; i < 3; i++) { const s = this.svf[i], F = p.F[i], ff = Math.min(F[0] * this.form * sw, this.sr * .42); s.g = Math.tan(Math.PI * ff / this.sr); s.k = 1 / F[1]; s.h = 1 / (1 + s.g * (s.g + s.k)); s.v = F[2]; }
    // fria bubblor
    if (this.wet > .05 && this.gtgt > 0 && P > .05 && this.rnd() < this.wet * dt * (22 + 40 * P)) this.bubble(.3 * Math.min(1.2, this.wet), 170, 900);
  }
  // lägger till n sampel i a
  run(a, off, n) {
    const p = this.p, sr = this.sr;
    for (let i = 0; i < n; i++) {
      if (!this.on) return;
      if (this.tick-- <= 0) { this.tick = 31; this.ctl(32); }
      const P = this.P;
      this.ph += this.f * this.per / sr;
      if (this.ph >= 1) {                                          // ny fladdring
        this.ph -= this.ph | 0; this.alt ^= 1;
        const low = clamp((.3 - P) / .3), m = this.note != null;
        this.per = clamp(1 + this.gau() * (this.jit + low * .35), .4, 2.4);
        this.amp = clamp(1 + this.gau() * p.shim * 1.6, .15, 1.7) * (this.alt ? 1 - this.sub : 1);
        if (!m && this.rnd() < low * .35 + this.jit * .15) this.amp *= .12;
        this.slap = this.amp * (.25 + this.wet * .5); this.slk = Math.exp(-1 / (sr * (.0012 + this.wet * .005)));
        if (this.rnd() < this.wet * .33) this.bubble(.36 * Math.min(1.1, this.wet), 260, 1500);
      }
      this.cph += this.chf * this.cper / sr; if (this.cph >= 1) { this.cph -= 1; this.cper = clamp(1 + this.gau() * .5, .5, 1.8); }
      const cheek = 1 - this.ch * (.5 - .5 * Math.cos(TAU * this.cph));
      this.genv += (this.gtgt - this.genv) * (this.gtgt > this.genv ? 260 : 95) / sr;
      const lvl = P * 1.15 * this.evl * cheek * this.genv * this.relv;
      // öppnar mjukt, smäller igen
      const q = this.ph / this.oq, o = q < .68 ? .5 - .5 * Math.cos(Math.PI * q / .68) : q < 1 ? Math.cos((q - .68) / .32 * Math.PI / 2) : 0;
      const u = o * this.amp * lvl, d = (u - this.u1) * sr / this.f * .16; this.u1 = u;
      const w = this.rnd() * 2 - 1; this.nl += (w - this.nl) * .55;
      this.slap *= this.slk;
      let e = clamp(d, -1.6, 1.6) * this.buzz + u * .25 + this.nl * (u * this.br * .75 + this.hiss * lvl * 1.5 + this.slap * lvl * .5);
      let y = e * p.dir;
      for (const s of this.svf) { const v3 = e - s.b, v1 = s.h * (s.a + s.g * v3), v2 = s.b + s.g * v1; s.a = 2 * v1 - s.a; s.b = 2 * v2 - s.b; y += v1 * s.v * s.k * 1.7; }
      let bb = 0; for (const b of this.bub) if (b.a > .002) { b.p += b.f / sr; b.f *= b.r; bb += Math.sin(TAU * b.p) * b.a; b.a *= b.d; }
      y += bb * Math.min(1, .25 + lvl) * this.relv;
      y = Math.tanh(y * this.drive) / Math.sqrt(this.drive);
      this.lp1 += (y - this.lp1) * this.lpc; this.lp2 += (this.lp1 - this.lp2) * this.lpc;
      this.hp = .9965 * (this.hp + this.lp2 - this.hx); this.hx = this.lp2;
      this.env += (1 - this.env) * 500 / sr;
      const z = this.hp * this.env * p.g * (LEVEL[p.id] || 1) * (this.leak ? .5 : this.note != null ? .8 : .72 + .28 * this.power);
      this.out += (Math.abs(z) - this.out) * .002;
      a[off + i] += z;
    }
  }
}
// uppmätt utjämning, så att ingen sort är mycket svagare än de andra
export const LEVEL = { klassisk: .64, smygaren: .85, blot: .88, kulspruta: .72, trumpet: .46, pipet: .52, ballong: .7, mullret: .9, popcorn: .85, bubbelbad: .98, anglok: .8, jordbavning: 1.05 };

if (typeof registerProcessor === 'function') {
  registerProcessor('prutt', class extends AudioWorkletProcessor {
    constructor() {
      super(); this.v = Array.from({ length: 7 }, (_, i) => new Prutt(sampleRate, 7 + i * 31 + (Date.now() % 1e6))); this.k = {}; this.q = []; this.t = 0; this.hold = null; this.g = new Prutt(sampleRate, Date.now() % 99991 + 3); this.g.start(2, {}); this.gn = 0;
      this.port.onmessage = ({ data: d }) => {
        if (d.c === 'k') { this.k = d.k; for (const v of this.v) if (v.on) v.set(this.k); }
        else if (d.c === 'clear') { this.q = []; for (const v of this.v) if (v.on && v.note != null) v.release(); }
        else if (d.at) { this.q.push(d); this.q.sort((a, b) => a.at - b.at); }
        else this.cmd(d);
      };
    }
    cmd(d) {
      const free = this.v.find(v => !v.on) || this.v.reduce((a, b) => a.age > b.age ? a : b);
      if (d.c === 'go') { for (const v of this.v) if (v.on && v.note == null) v.release(); free.start(d.type, this.k, { power: d.power, leak: d.leak }); this.hold = null; }
      else if (d.c === 'leak') free.start(d.type, { ...this.k, k: .92 }, { power: d.power, leak: true });
      else if (d.c === 'hold') { this.hold = d.on ? 0 : null; for (const v of this.v) if (v.on && v.note == null) v.release(); }
      else if (d.c === 'on') { for (const v of this.v) if (v.on && v.id === d.note) v.release(); free.start(d.type, this.k, { note: d.note }); }
      else if (d.c === 'off') { for (const v of this.v) if (v.on && v.id === d.note) v.release(); }
    }
    process(_, [o]) {
      const a = o[0], n = a.length;
      while (this.q.length && this.q[0].at <= currentTime + n / sampleRate) this.cmd(this.q.shift());
      for (const v of this.v) if (v.on) v.run(a, 0, n);
      // magkurr medan man håller in
      const g = this.g;
      if (this.hold != null) { this.hold = Math.min(1, this.hold + n / sampleRate / 3); if (g.rnd() < n / sampleRate * (5 + 22 * this.hold)) g.bubble(.13 + .16 * this.hold, 70 + 60 * this.hold, 240 + 260 * this.hold); }
      for (let i = 0; i < n; i++) { let s = 0; for (const b of g.bub) if (b.a > .002) { b.p += b.f / sampleRate; b.f *= b.r; s += Math.sin(TAU * b.p) * b.a; b.a *= b.d; } a[i] = Math.tanh((a[i] + s) * .9); }
      if (o[1]) o[1].set(a);
      if ((this.t += n) >= sampleRate / 60) { this.t = 0; let P = 0, u = 0, f = 0, c = 0; for (const v of this.v) if (v.on) { c++; u += v.out; if (v.P > P) { P = v.P; f = v.f; } } this.port.postMessage([c, P, u, f]); }
      return true;
    }
  });
  // spelar in det som hörs, så att prutten kan sparas och skickas
  registerProcessor('band', class extends AudioWorkletProcessor {
    constructor() { super(); this.on = false; this.a = new Float32Array(4096); this.i = 0; this.port.onmessage = e => { this.on = e.data; this.i = 0; }; }
    process([x]) {
      if (this.on) { const l = x[0], r = x[1] || l; for (let i = 0; i < 128; i++) { this.a[this.i++] = l ? l[i] : 0; this.a[this.i++] = l ? r[i] : 0; } if (this.i >= 4096) { this.port.postMessage(this.a.slice()); this.i = 0; } }
      return true;
    }
  });
}
