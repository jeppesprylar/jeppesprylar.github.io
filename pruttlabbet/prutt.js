// Pruttmotorn. Allt som låter är riktiga fjärtar (se källorna i index.html), uppmärkta fladder för
// fladder. Motorn spelar dem rakt av när den kan, hoppar mellan fladder som liknar varandra när
// prutten ska bli längre, och ändrar avståndet mellan fladdren när tonen ska ändras.
// Samma kod körs i webbläsarens ljudtråd och i mätningarna.

const SR = 32000, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;

// pool: vilka inspelningar, r: hastighet, dur: sekunder, wob/glid: hur tonen vandrar, bass, lp/hp: filter i Hz,
// shot: [per sekund, längd s, ojämnhet, tonspridning, ökning], g: styrka
export const TYPES = [
  { id: 'klassisk', name: 'Klassisk', pool: 'y62_66 y63_38 y121_04 y110_15 y245_41 y170_61 y54_00 big', dur: 2.1, oct: -12 },
  { id: 'smygaren', name: 'Smygaren', pool: 'y207_29 y155_71 y85_83 y85_39', dur: 2.2, hp: 260, slow: .2, g: .55, oct: 0 },
  { id: 'blot', name: 'Blöt', pool: 'y91_18 y131_52 y252_11 y96_22 y0_00 y214_77 y234_76', dur: 2, wet: .55, oct: -12 },
  { id: 'kulspruta', name: 'Kulspruta', pool: 'y231_75 y252_11 y139_47 y102_67 y128_15', dur: 2.2, oct: -12, rat: 10.5 },
  { id: 'trumpet', name: 'Trumpet', pool: 'y198_97 y106_43 y257_80 y285_54 buzz y80_31', dur: 1.8, r: 1.08, g: .9, ton: 1 },
  { id: 'pipet', name: 'Pipet', pool: 'y257_80 y198_97 y180_66 buzz', dur: 1, r: 1.42, g: .8, ton: 1, oct: 12 },
  { id: 'ballong', name: 'Ballong', pool: 'y180_66 y257_80 y285_54', dur: 2.4, r: 1.2, g: .85, ton: 1, vib: .045 },
  { id: 'mullret', name: 'Mullret', pool: 'y211_56 y223_60 y84_97 y161_47 y280_38 y34_81', dur: 2.6, r: .88, bass: .35, oct: -12 },
  { id: 'popcorn', name: 'Popcorn', pool: 'y45_69 y72_59 y94_25 y143_66 y136_25 y272_13 y107_47', dur: 2.2, oct: 0, stac: .13 },
  { id: 'bubbelbad', name: 'Bubbelbad', pool: 'water y91_18 y131_52', dur: 2.4, r: .95, lp: 3200, wet: .8, bass: .3, g: 1.2, oct: -12 },
  { id: 'pysande', name: 'Pysande', pool: 'y34_09 y193_47 y215_41 y155_71 y46_44', dur: 2, oct: 0 },
  { id: 'jordbavning', name: 'Jordbävning', pool: 'y161_47 y170_61 y231_75 y280_38 y211_56', dur: 4, r: .78, bass: .7, g: 1.15, oct: -24 },
];
const WET = 'water y131_52 y252_11 y96_22'.split(' ');

export function openBank(meta, buf) {
  const i = new Int16Array(buf), x = new Float32Array(i.length + 4); for (let n = 0; n < i.length; n++) x[n] = i[n] / 32768;
  const by = {}; for (const c of meta) {
    by[c.id] = c; c.pk = []; c.en = []; let top = 0;                     // var varje fladder smäller, och hur hårt
    c.e.forEach((e, i) => { const len = (i + 1 < c.e.length ? c.e[i + 1] : c.n) - e; let m = 0, at = 0, q = 0, n = Math.min(len, 640); for (let j = 1; j < n; j++) { const d = Math.abs(x[c.o + e + j] - x[c.o + e + j - 1]); if (d > m && j < Math.max(40, len * .6)) { m = d; at = j; } q += x[c.o + e + j] ** 2; } c.pk.push(at); c.en.push(Math.sqrt(q / n)); top = Math.max(top, c.en[i]); });
    c.hot = c.en.map((v, i) => v > top * .5 && i < c.e.length - 1 ? i : -1).filter(i => i >= 0); c.tone = c.hot.length > 3 ? c.hot : c.e.map((_, i) => i);
  }
  return { x, by, pools: TYPES.map(t => t.pool.split(' ').map(n => by[n]).filter(Boolean)), tones: meta.filter(c => c.t), wet: WET.map(n => by[n]).filter(Boolean) };
}

export class Prutt {
  constructor(sr, seed = 1) {
    this.sr = sr; this.s = (seed * 2654435761) >>> 0 || 1; this.on = false; this.out = 0; this.P = 0; this.f = 0;
    this.gr = Array.from({ length: 12 }, () => ({ on: false, p: 0, end: 0, left: 0, fi: 0, fo: 0, a: 0, da: 0, g: 1, r: 0, w: false }));
  }
  rnd() { let s = this.s; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.s = s >>> 0; return this.s / 4294967296; }
  gau() { return (this.rnd() + this.rnd() + this.rnd() - 1.5) * 1.15; }

  // power 0–1 hur länge man hållit in. note = midinummer om man spelar på klaviaturen.
  start(bank, type, k, { power = .6, note = null, leak = false } = {}) {
    this.b = bank; this.ti = type; const p = this.p = TYPES[type] || TYPES[0];
    this.on = true; this.id = note; this.note = note == null ? null : note + (p.oct || 0); this.ton = !!p.ton; this.end = false; this.vary = 1 + this.gau() * .05; this.scoop = .5 + this.rnd(); this.power = power; this.leak = leak; this.age = 0; this.rel = 0; this.rv = 1; this.gap = 0; this.tail = false;
    this.cur = null; this.lv = 0; this.wob = 0; this.wobt = 0; this.alt = 0; this.lo = this.l1 = this.l2 = this.h1 = this.dc = this.dx = 0; this.tick = 0; this.sg = 1; this.sl = .09; this.ag = 1; this.osc = this.rnd() * 6; this.sincej = 0; this.shotn = 0; this.shotEnd = 1e9; this.nextShot = 0; this.base = null; this.ur = 0;
    this.var = note == null ? Math.pow(2, this.gau() * .13) : 1; this.dv = 1 + this.gau() * .22;
    for (const g of this.gr) g.on = false;
    this.set(k); this.bout(true);
  }
  // b bönor, w fukt, k knip, c skinkor, alla 0–1
  set({ b = .5, w = .3, k = .5, c = .5 }) {
    const p = this.p, t = (k - .5) * 2; this.k = { b, w, k, c };
    this.F = Math.pow(2, t * 1.05);
    this.D = this.leak ? .12 + this.power * .35 : p.dur * this.dv * (.13 + 1.2 * Math.pow(this.power, 1.35)) * (.5 + b);
    this.bass = clamp((p.bass || 0) + (b - .5) * .7 + (c - .5) * 1.5, -.75, 2.4);
    this.drive = .85 + b * .5; this.wet = clamp((p.wet || 0) + Math.max(0, w - .3) * 1.7 - Math.max(0, .3 - w) * (p.wet || 0) * 2.5, 0, 2);
    this.flab = Math.max(0, c - .5) * 1.1;
    this.klp = p.lp ? 1 - Math.exp(-6.283 * p.lp * (1 + t * .4) / this.sr) : 1; this.khp = p.hp ? 1 - Math.exp(-6.283 * p.hp / this.sr) : 0; this.klo = 1 - Math.exp(-6.283 * 210 / this.sr);
  }
  release() {
    const c = this.cur; if (this.note == null || !c || this.rel || this.end || this.age < .05) { this.rel = 1; return; }
    const tl = SR * (.07 + this.rnd() * .13); let i = c.e.findIndex(e => c.n - e < tl); if (i < 0) i = c.e.length - 1;
    this.end = true; this.i = i; this.rem = Math.min(this.rem, 60); this.brk = true; this.fresh = false; this.endT = this.age;
  }
  pick(want) {
    let pool = this.b.pools[this.ti]; if (this.note == null && !this.leak && this.rnd() < (this.k.w - .5) * 1.3) pool = this.b.pools[2];
    if (this.leak) pool = this.b.pools[4];
    if (this.note != null) { if (this.ton) { const own = pool.filter(c => c.t); pool = own.length ? own : this.b.tones; } }
    let best = null, bs = 1e9; const last = this.b.last || (this.b.last = []);
    for (const c of pool) {
      const s = this.note != null ? (this.ton ? Math.abs(Math.log2(440 * Math.pow(2, (this.note - 69) / 12) / (SR / c.t[c.t.length >> 1] * 1.1))) : 0) + (c.hot.length < 6 ? .3 : 0) + this.rnd() * (this.ton ? .5 : 1) + (last.includes(c.id) ? .5 : 0)
        : Math.abs(Math.log2(c.n / SR / (this.p.r || 1) / want)) * .55 + this.rnd() * 1.3 + (last.includes(c.id) ? .8 : 0);
      if (s < bs) { bs = s; best = c; }
    }
    last.push(best.id); if (last.length > Math.min(3, pool.length - 1)) last.shift(); return best;
  }
  // en sammanhängande fjärt; långa pruttar kan bestå av flera
  bout(first) {
    const p = this.p, left = this.D - this.age;
    if (p.shot && this.note == null && !this.leak) { this.shoot(first); return; }
    const c = this.cur = this.pick(Math.max(.15, left)); this.i = 0; this.tail = false; this.bt = 0; this.used = [];
    const nat = c.n / SR / this.rate();
    this.bd = first ? Math.min(left, Math.max(nat * 1.7, .6)) : Math.min(left + .1, nat);
    // slutet av inspelningen: där fladdren glesnar av sig själva
    const tl = Math.min(c.n * .38, SR * .45 * this.rate(), this.bd * .55 * SR * this.rate()); this.ts = c.e.findIndex(e => c.n - e < tl); if (this.ts < 0) this.ts = c.e.length - 1; this.tl = (c.n - c.e[this.ts]) / SR / this.rate();
    if (this.note != null) { this.a0 = Math.min(3, c.e.length >> 3); this.a1 = Math.max(this.a0 + 6, Math.floor(c.e.length * .74)); this.i = this.a0; this.hi = 0; this.rp = 0; if (!this.ton) this.i = c.hot[0]; }
    this.rem = 0; this.fresh = true;
  }
  shoot(first) {
    const [rate, len, j, v, acc] = this.p.shot, x = clamp(this.age / this.D);
    if (!this.base || this.p.id === 'popcorn' || (this.p.id === 'anglok' && this.shotn % 4 === 0)) this.base = this.pick(.4);
    const c = this.cur = this.base, iv = 1 / (rate * (1 + acc * x)) * clamp(1 + this.gau() * j * 1.5, .3, 2.6);
    this.i = this.p.id === 'popcorn' ? c.hot[(this.rnd() * c.hot.length) | 0] : c.hot[(this.rnd() * Math.min(4, c.hot.length)) | 0];
    this.var = Math.pow(2, this.gau() * v * 1.6); this.sg = (1 - .5 * x * x) * clamp(1 + this.gau() * (.1 + j * .35), .4, 1.2);
    this.shotEnd = this.age + Math.min(iv * .72, len * (acc ? 1.25 - .75 * x : 1) * (.8 + this.rnd() * .5)); this.nextShot = this.age + iv; this.rem = 0; this.fresh = true; this.ts = c.e.length; this.shotn++;
  }
  // hur fort inspelningen spelas
  rate() { const p = this.p; if (this.note != null) { const n = 440 * Math.pow(2, (this.note - 69) / 12), c = this.cur; return clamp(Math.pow(n / 85, .3), .72, 1.7) * (p.r ? Math.pow(p.r, .7) : 1) * this.vary * Math.pow(this.F, .4); } return (this.leak ? 1.7 : p.r || 1) * this.var * Math.pow(this.F, .5) * Math.pow(2, this.wob + (p.glid || 0) * (clamp(this.age / this.D) - .3)); }
  grain(p, left, fi, fo, g, r = 0, w = false) { let q = this.gr.find(x => !x.on); if (!q) q = this.gr.reduce((a, b) => a.left < b.left ? a : b); q.on = true; q.p = p; q.left = left; q.a = 0; q.da = 1 / Math.max(1, fi); q.fo = fo; q.g = g; q.r = r; q.w = w; q.z = 1; return q; }
  fade(q, n) { q.left = 0; q.fo = Math.max(1, n); }
  // nästa fladder
  next() {
    const c = this.cur, e = c.e, m = this.note != null, main = this.main && this.main.on && !this.main.w ? this.main : null;
    let i = this.i, jumped = this.fresh; this.sincej++;
    if (!m && !this.p.shot && !this.tail && !this.fresh) {
      const leftS = this.bd - this.bt;
      if (leftS <= this.tl) { this.tail = true; if (i < this.ts) { i = this.ts; jumped = true; } }
      else if (i >= this.ts || (this.sincej > 9 && (c.n - e[Math.min(i, e.length - 1)]) / SR / this.r < leftS * .8 && this.rnd() < .3)) { const j = c.j[Math.min(i, e.length - 1)] || []; const ok = j.filter(x => x < this.ts && !this.used.some(u => Math.abs(u - x) < 7)); if (ok.length) { i = ok[(this.rnd() * ok.length) | 0]; this.used.push(i); jumped = true; this.sincej = 0; } else if (i >= this.ts && this.ts > 5) { i = (this.rnd() * this.ts * .6) | 0; jumped = true; this.sincej = 0; } }
    }
    if (m && !this.ton && !this.end) {                                 // egna fladder: varje smäll hamnar i takt med tonen
      if (this.rp-- <= 0) { this.rp = this.rnd() < .5 ? 1 : 2; if (!this.fresh && ++this.hi >= c.hot.length) this.hi = (this.rnd() * c.hot.length * .5) | 0; }
      i = c.hot[this.hi]; jumped = true;
    }
    if (m && this.ton && !this.end && i >= this.a1) { const j = (c.j[i] || []).filter(x => x >= this.a0 && x < this.a1 - 3); i = j.length ? j[(this.rnd() * j.length) | 0] : this.a0 + ((this.rnd() * (this.a1 - this.a0) * .4) | 0); jumped = true; }
    if (i >= e.length) return false;
    const len = (i + 1 < e.length ? e[i + 1] : c.n) - e[i];
    // avståndet till nästa fladder, räknat i inspelningens sampel
    let step = len, natural = true;
    if (m) { const n = 440 * Math.pow(2, (this.note - 69) / 12); if (this.end) step = len;
      else if (this.ton) { this.ur = n * c.t[i] / SR; this.r = this.ur; step = len; }
      else { this.r = this.ur = this.rate(); step = this.r * SR / n * (1 + this.gau() * .008); natural = false; } }
    else { const s = Math.pow(this.F, -.5); if (Math.abs(s - 1) > .03) { step = len * s; natural = false; } }
    this.alt ^= 1; const g = 1 - this.flab * (this.alt ? .75 : 0) * (.6 + .4 * Math.sin(this.osc));
    if (natural && !jumped && main && Math.abs(main.g - g) < .02 && !this.brk) main.left = len;
    else {
      const x = Math.min(48, len * .2);
      if (main) this.fade(main, natural ? x : clamp(main.over || x, x, step * 1.1));
      const q = this.main = this.grain(c.o + e[i], natural ? len : Math.min(len, m ? Math.max(step, len * .6) : len), this.fresh ? 12 : m ? Math.min(20, step * .15) : x, x * 2, g); q.over = Math.max(x, len - step); if (i + 1 >= e.length) q.left = c.n - e[i]; if (m && !this.ton && !this.end) q.p = c.o + Math.max(0, e[i] + c.pk[i] - 36);
    }
    this.brk = !natural; this.fresh = false; this.i = i + 1; this.rem += step; this.f = this.sr ? this.r * SR / step : 0; return true;
  }
  ctl(n) {
    const dt = n / this.sr, p = this.p, m = this.note != null; this.age += dt; this.bt += dt; this.osc += dt * 23 * (.8 + this.rnd() * .4);
    if (m && this.end && !this.rel) { this.sg = .62; if (this.age - this.endT > .15) this.rel = 1; }
    if (m && p.stac && !this.end && this.age > p.stac) this.release();
    if (this.rel) { this.rv -= dt / (m ? .07 : .045); if (this.rv <= 0) { this.rv = 0; this.on = false; } }
    if (!m && p.wob) { if (this.rnd() < dt * 5) this.wobt = this.gau() * p.wob * 1.6; this.wob += (this.wobt - this.wob) * Math.min(1, dt * 9); }
    this.r = m ? (this.ur || 1) * (this.ton ? (1 - .07 * this.scoop * Math.exp(-this.age / .03)) * (1 + (p.vib || .006) * Math.sin(this.osc * .28)) : 1) : this.rate();
    this.P = m ? .75 : Math.pow(clamp(1 - this.age / (this.D + .1)), .6) * (.45 + .55 * this.power);
    this.env = (p.slow && !m ? clamp(this.age / p.slow) * clamp((this.D - this.age) / .5, .15, 1) : 1);
    if (m && p.rat) this.env = (this.age * p.rat) % 1 < .62 ? 1 : .1;
    if (p.shot && !this.leak) {
      if (m) { const x = (this.age * p.shot[0]) % 1; this.env = x < Math.max(.5, p.shot[0] * p.shot[1]) ? 1 : .08; }
      else if (this.age >= this.shotEnd) { this.shotEnd = 1e9; if (this.main && this.main.on) this.fade(this.main, 260); this.cur = null; }
      if (!m && this.age >= this.nextShot) { if (this.age < this.D) this.shoot(false); else this.nextShot = 1e9; }
      if (!m && this.nextShot === 1e9 && !this.cur && !this.gr.some(g => g.on)) this.on = false;
    } else if (!this.cur && !m) {
      if (this.age > this.D - .12 || this.leak) { if (!this.gr.some(g => g.on)) this.on = false; }
      else if ((this.gap -= dt) <= 0) this.bout(false);
    }
    // smask och bubblor, också de ur riktiga inspelningar
    if (this.wet > .02 && this.lv > .02 && this.rnd() < dt * this.wet * 13) { const c = this.b.wet[(this.rnd() * this.b.wet.length) | 0], l = SR * (.03 + this.rnd() * .09); this.grain(c.o + this.rnd() * Math.max(1, c.n * .8 - l), l, 60, 700, (.35 + .45 * this.rnd()) * Math.min(1.2, .5 + this.wet * .5), (p.r && p.r < 1 ? .8 : 1) * (.85 + this.rnd() * 1), true); }
  }
  run(a, off, n) {
    const X = this.b.x, k = SR / this.sr, p = this.p, vol = (p.g || 1) * (LEVEL[p.id] || 1) * (this.leak ? .5 : this.note != null ? .8 : .7 + .3 * this.power);
    for (let i = 0; i < n; i++) {
      if (this.tick-- <= 0) { this.tick = 31; this.ctl(32); if (!this.on) return; }
      const r = this.r * k;
      if (this.cur) { this.rem -= r; if (this.rem <= 0 && !this.next()) { this.cur = null; this.gap = .04 + this.rnd() * this.rnd() * .3; } }
      let y = 0;
      for (const g of this.gr) if (g.on) {
        const q = g.p | 0, f = g.p - q, v = X[q] + (X[q + 1] - X[q]) * f, s = g.r ? g.r * k : r;
        if (g.a < 1) g.a = Math.min(1, g.a + g.da * s);
        if (g.left <= 0) { g.z -= s / g.fo; if (g.z <= 0) { g.on = false; continue; } }
        y += v * g.g * g.a * g.z * (g.w ? Math.min(1, this.lv * 5) : 1); g.p += s; g.left -= s; if (g.p >= X.length - 3) g.on = false;
      }
      this.lv += (Math.abs(y) - this.lv) * .0012;
      // svaga inspelningar lyfts lite, men slutet får dö ut som det gör på riktigt
      if (this.cur && !this.tail) { this.sl += (Math.abs(y) - this.sl) * .00012; this.ag += (clamp(.105 / (this.sl + .01), .75, 2) - this.ag) * .0002; }
      y *= this.ag;
      if (p.air && this.note == null) { const w = this.rnd() * 2 - 1; this.nz = (this.nz || 0) + (w - (this.nz || 0)) * .35; y += this.nz * this.lv * p.air; }
      this.lo += (y - this.lo) * this.klo; y += this.lo * this.bass;
      if (this.klp < 1) { this.l1 += (y - this.l1) * this.klp; this.l2 += (this.l1 - this.l2) * this.klp; y = this.l2; }
      if (this.khp) { this.h1 += (y - this.h1) * this.khp; y -= this.h1; }
      this.es = (this.es || 0) + ((this.env ?? 1) - (this.es || 0)) * .008;
      const z = Math.tanh(y * this.drive) * vol * this.rv * (p.slow || p.shot || p.rat ? this.es : 1) * (this.note != null || p.shot ? this.sg : 1);
      this.dc = .9975 * (this.dc + z - this.dx); this.dx = z; this.out += (Math.abs(z) - this.out) * .002; a[off + i] += this.dc;
    }
  }
}
export const LEVEL = { klassisk: .9, smygaren: 1.7, blot: .8, bubbelbad: .62, jordbavning: .8, pipet: 1.1, popcorn: 1 };

if (typeof registerProcessor === 'function') {
  registerProcessor('prutt', class extends AudioWorkletProcessor {
    constructor() {
      super(); this.v = Array.from({ length: 7 }, (_, i) => new Prutt(sampleRate, 7 + i * 31 + (Date.now() % 1e6))); this.k = {}; this.q = []; this.t = 0; this.hold = null; this.gu = []; this.gl = 0;
      this.port.onmessage = ({ data: d }) => {
        if (d.c === 'bank') this.b = openBank(d.meta, d.buf);
        else if (d.c === 'k') { this.k = d.k; for (const v of this.v) if (v.on) v.set(this.k); }
        else if (d.c === 'clear') { this.q = []; for (const v of this.v) if (v.on && v.note != null) v.release(); }
        else if (d.at) { this.q.push(d); this.q.sort((a, b) => a.at - b.at); }
        else this.cmd(d);
      };
    }
    cmd(d) {
      if (!this.b) return; const free = this.v.find(v => !v.on) || this.v.reduce((a, b) => a.age > b.age ? a : b);
      if (d.c === 'go') { for (const v of this.v) if (v.on && v.note == null) v.release(); free.start(this.b, d.type, this.k, { power: d.power }); this.hold = null; }
      else if (d.c === 'leak') free.start(this.b, d.type, { ...this.k, k: .8 }, { power: d.power, leak: true });
      else if (d.c === 'hold') { this.hold = d.on ? 0 : null; for (const v of this.v) if (v.on && v.note == null) v.release(); }
      else if (d.c === 'on') { const id = d.id || d.note; for (const v of this.v) if (v.on && v.id === id) v.release(); free.start(this.b, d.type, this.k, { note: d.note }); free.id = id; }
      else if (d.c === 'off') { for (const v of this.v) if (v.on && v.id === (d.id || d.note)) v.release(); }
    }
    process(_, [o]) {
      const a = o[0], n = a.length;
      while (this.q.length && this.q[0].at <= currentTime + n / sampleRate) this.cmd(this.q.shift());
      for (const v of this.v) if (v.on) v.run(a, 0, n);
      // magkurr medan man håller in: undervattensinspelningen, nedsaktad
      if (this.b && this.hold != null) { this.hold = Math.min(1, this.hold + n / sampleRate / 3); if (Math.random() < n / sampleRate * (3 + 9 * this.hold)) { const c = this.b.by.water, l = SR * (.05 + Math.random() * .08); this.gu.push({ p: c.o + Math.random() * (c.n * .6 - l), n: l, i: 0, r: (.4 + .5 * this.hold) * (.7 + Math.random() * .6), g: .25 + .35 * this.hold }); } }
      for (const g of this.gu) for (let i = 0; i < n && g.i < g.n; i++) { const p = g.p + g.i, q = p | 0, w = Math.sin(Math.PI * g.i / g.n); a[i] += (this.b.x[q] + (this.b.x[q + 1] - this.b.x[q]) * (p - q)) * w * g.g; g.i += g.r * SR / sampleRate; }
      if (this.gu.length) this.gu = this.gu.filter(g => g.i < g.n);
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
