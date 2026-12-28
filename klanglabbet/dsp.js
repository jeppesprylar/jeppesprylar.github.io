/* Klanglabbet – ljudmotorns hjärta. Körs i ljudtråden (AudioWorklet).
   voice  : Auto-Tune, stämmor, robot, kropp, smuts, svaj, hack
   perf   : stutter, bandstopp och lyft på hela mixen
   looper : fyra spår i exakt takt, och ett femte för pålägg
   glue   : beat och loopar viker sig lite när någon sjunger
   finish : jämnar ut styrkan i det som sparas
   tap    : skickar rått mikrofonljud till samplern */

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const flush = (v) => (v < 1e-20 && v > -1e-20 ? 0 : v);   // denormala tal är mycket långsamma
const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

class Biquad {
  constructor(type, f, q) { this.z1 = this.z2 = 0; this.set(type, f, q); }
  set(type, f, q) {
    const w = TAU * Math.min(f, sampleRate * 0.45) / sampleRate;
    const c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    if (type === 'lp') { this.b0 = this.b2 = (1 - c) / 2 / a0; this.b1 = (1 - c) / a0; }
    else if (type === 'hp') { this.b0 = this.b2 = (1 + c) / 2 / a0; this.b1 = -(1 + c) / a0; }
    else { this.b0 = al / a0; this.b1 = 0; this.b2 = -al / a0; }
    this.a1 = -2 * c / a0; this.a2 = (1 - al) / a0;
  }
  run(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
  rest() { this.z1 = flush(this.z1); this.z2 = flush(this.z2); }
}

const TANH = new Float32Array(2050);
for (let i = 0; i < 2050; i++) TANH[i] = Math.tanh((i - 1024) / 170);
function tanh(x) {
  const q = x * 170 + 1024;
  if (!(q > 0)) return q <= 0 ? -1 : 0;                   // NaN blir tyst
  if (q >= 2048) return 1;
  const j = q | 0;
  return TANH[j] + (TANH[j + 1] - TANH[j]) * (q - j);
}
const SQUASH = new Float32Array(2050);                    // tryckets förstärkning, comp 0..4
for (let i = 0; i < 2050; i++) SQUASH[i] = i / 512 > 0.12 ? Math.pow(i / 512 / 0.12, -0.68) : 1;

const BLOCK = 128, GUARD = 1024, GRAINS = 24;

/* En sångröst: lägger ut korta bitar av rösten (två perioder) med nytt avstånd.
   Avståndet bestämmer tonhöjden exakt, uppspelningsfarten bestämmer röstkroppen.
   Räknar ett helt block åt gången, bit för bit, utan att skapa objekt. */
class Singer {
  constructor() {
    this.next = 0; this.count = 0;
    this.a = new Float64Array(GRAINS); this.s = new Float64Array(GRAINS);
    this.l = new Float64Array(GRAINS); this.r = new Float64Array(GRAINS);
    this.f = new Float64Array(GRAINS); this.g = new Float64Array(GRAINS);
  }
  /* Fyller out[0..len). level = styrka för nya bitar; 0: låt pågående klinga ut, starta inga nya. */
  render(o, n0, len, midi, formant, level, out) {
    for (let i = 0; i < len; i++) out[i] = 0;
    if (level > 0) {
      const T = o.T, Tp = o.Tp, P = T * clamp(1 / formant, 0.6, 1.8);
      const Ts = midi === null ? T : sampleRate / midiHz(midi);
      const gain = level * Math.min(1.5, Math.sqrt(Ts / T) * Math.sqrt(Math.min(1, formant)));
      const soft = clamp(P * 0.35, 24, 96);
      const back = Math.abs(formant - 1) * P + 2;
      if (this.next < n0 - 1) this.next = n0 + P;
      while (this.next - P < n0 + len && this.count < GRAINS) {
        let s = this.next;
        if (s < n0 + soft) s = n0 + soft;
        const j = this.count++;
        this.a[j] = o.mark + Math.floor((s - back - o.mark) / Tp) * Tp;
        this.s[j] = s; this.f[j] = formant; this.g[j] = gain * 0.5;
        this.l[j] = Math.min(P, s - n0 + 1);              // startar biten sent får den kortare intoning, aldrig ett klick
        this.r[j] = P;
        this.next = s + Ts;
      }
    }
    for (let j = this.count - 1; j >= 0; j--) {
      const s = this.s[j] - n0, l = this.l[j], r = this.r[j];
      const from = Math.max(0, Math.floor(s - l) + 1), end = Math.ceil(s + r);
      const top = Math.max(0, Math.min(len, Math.ceil(s))), to = Math.min(len, end);
      if (from < top) this.lay(o, out, from, top, s, l, this.a[j], this.f[j], this.g[j]);
      const from2 = Math.max(from, top);
      if (from2 < to) this.lay(o, out, from2, to, s, r, this.a[j], this.f[j], this.g[j]);
      if (end <= len) {
        const k = --this.count;
        this.a[j] = this.a[k]; this.s[j] = this.s[k]; this.l[j] = this.l[k];
        this.r[j] = this.r[k]; this.f[j] = this.f[k]; this.g[j] = this.g[k];
      }
    }
  }
  // En halva av en bit. Cosinusfönstret räknas fram rekursivt.
  lay(o, out, from, to, s, width, a, f, g) {
    const b = o.buf, th = Math.PI / width, k = 2 * Math.cos(th);
    let c0 = Math.cos(th * (from - 1 - s)), c1 = Math.cos(th * (from - s));
    const pos = a + (from - s) * f, whole = Math.floor(pos);
    let q = (whole - 1) & o.mask, x = pos - whole;
    if (f === 1) {
      const x2 = x * x, x3 = x2 * x;
      const h0 = 0.5 * (-x3 + 2 * x2 - x), h1 = 1.5 * x3 - 2.5 * x2 + 1, h2 = -1.5 * x3 + 2 * x2 + 0.5 * x, h3 = 0.5 * (x3 - x2);
      for (let i = from; i < to; i++, q++) {
        out[i] += (h0 * b[q] + h1 * b[q + 1] + h2 * b[q + 2] + h3 * b[q + 3]) * (1 + c1) * g;
        const c = k * c1 - c0; c0 = c1; c1 = c;
      }
      return;
    }
    for (let i = from; i < to; i++) {
      const y0 = b[q], y1 = b[q + 1], y2 = b[q + 2], y3 = b[q + 3];
      const k1 = 0.5 * (y2 - y0), k2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3, k3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
      out[i] += (((k3 * x + k2) * x + k1) * x + y1) * (1 + c1) * g;
      const c = k * c1 - c0; c0 = c1; c1 = c;
      x += f;
      while (x >= 1) { x -= 1; q++; }
    }
  }
}

const HARMONY = [[-7, 7], [2], [2, 4, -3], [0, 0, 0, 7]];   // steg i skalan. Kör: många som sjunger samma ton
const HARMONY_SEMI = { '-7': -12, '-3': -5, 0: 0, 2: 4, 4: 7, 7: 12 };   // när alla toner är tillåtna
const PENT = { minor: [0, 3, 5, 7, 10], major: [0, 2, 4, 7, 9] };
const FULL = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11] };
const GALLOP = [1, 0, 1, 1, 0, 1, 1, 0];
const PAN = [0.2, 0.8, 0.35, 0.65];
const CROWD_PAN = [0.05, 0.95, 0.5, 0.3], CROWD_CENT = [-0.19, 0.17, 0.09, -0.12], CROWD_BODY = [0.84, 1.17, 0.93, 1.08];
const FORMANT = [-0.72, -0.62, 0.5, 0.7];
/* Uppmätt utjämning så att varje effekt ligger nära den torra röstens styrka */
const BODY_DB = [[2, 0.3], [0.2, 1.8], [0.2, 2.2], [0.3, 5]];   // [direkt, vid fullt utslag]
const BODY_GAIN = (type, a) => (a === 0 ? 1 : Math.pow(10, (BODY_DB[type][0] * Math.min(1, a * 10) + BODY_DB[type][1] * a) / 20));
const FX = ['harm', 'robot', 'body', 'dirt', 'sway', 'pump'];
const PUMP_GAIN = [0.3, 0.33, 0.33, 0.25];
const ROBOT_GAIN = [0.82, 0.88, 1.03];
const PREDICT = 7;                                        // hopp framåt
const DIRT_GAIN = (type, a) => (type === 0 ? (0.95 - a * 0.35) * (1 - 0.63 * Math.min(1, a * 4))
  : type === 1 ? 0.9 * (1 - 0.52 * Math.min(1, a * 2.5) - 0.07 * a) : 0.75);
const BANDS = 18, WIN = 384, LAGS = 200;                  // WIN och LAGS i fjärdedels takt

class VoiceProcessor extends AudioWorkletProcessor {
  constructor(o) {
    super();
    this.p = {
      tune: 0.8, key: 9, mode: 'minor', gain: 1, spb: sampleRate * 0.6, start: 0,
      harm: 0, harmC: 1, robot: 0, robotC: 0, body: 0, bodyC: 0, dirt: 0, dirtC: 0,
      sway: 0, swayC: 0, pump: 0, pumpC: 0, shimmer: 0,
    };
    this.s = { harm: 0, robot: 0, body: 0, dirt: 0, sway: 0, pump: 0 };
    this.s0 = { harm: 0, robot: 0, body: 0, dirt: 0, sway: 0, pump: 0 };
    this.darkK = this.darkL = this.darkR = 0;
    this.dirtC = 0; this.swayC = 0; this.duck = 1;
    this.port.onmessage = (e) => Object.assign(this.p, e.data);
    if (o && o.processorOptions && o.processorOptions.p) Object.assign(this.p, o.processorOptions.p);

    this.N = 16384; this.mask = this.N - 1;
    this.buf = new Float32Array(this.N + GUARD);          // början speglas efter slutet
    this.w = this.N;
    this.hp = new Biquad('hp', 75, 0.7);
    this.level = 0; this.agc = 1; this.gate = 0; this.open = false; this.gain = 1; this.floor = 0.001;

    this.dl1 = new Biquad('lp', 1700, 0.54); this.dl2 = new Biquad('lp', 1700, 1.3);
    this.dN = 1024; this.d = new Float64Array(this.dN * 2); this.dw = this.dN; this.dc = 0; this.dseen = this.dN;
    this.maxLag = Math.min(LAGS - 2, Math.floor(sampleRate / 4 / 72));
    this.minLag = Math.max(4, Math.floor(sampleRate / 4 / 1500));
    this.ac = new Float64Array(LAGS); this.ns = new Float64Array(LAGS);
    this.hop = 0;

    this.T = sampleRate / 200; this.Tp = this.T; this.mark = this.w;
    this.hist = new Float64Array(8); this.histN = 0;
    this.voiced = false; this.midi = 0; this.note = null; this.corr = 0;
    this.out = null; this.fresh = true; this.miss = 0; this.held = 0;

    this.lead = new Singer(); this.dblL = new Singer(); this.dblR = new Singer(); this.sub = new Singer();
    this.choir = [0, 1, 2, 3].map(() => new Singer());
    this.shimmer = new Singer();
    this.choirNotes = [null, null, null, null];

    this.bb0 = new Float64Array(BANDS); this.ba1 = new Float64Array(BANDS); this.ba2 = new Float64Array(BANDS);
    for (let i = 0; i < BANDS; i++) {
      const q = new Biquad('bp', 130 * Math.pow(7800 / 130, i / (BANDS - 1)), 5);
      this.bb0[i] = q.b0; this.ba1[i] = q.a1; this.ba2[i] = q.a2;
    }
    this.bz = new Float64Array(BANDS * 9);
    this.car = new Float64Array([0, 0.3, 0.6, 0.9]); this.carNotes = [57, 60, 64, 45];
    this.sib = new Biquad('hp', 5500, 0.7);
    this.ring = 0; this.ringHz = 300;

    this.comp = 0;
    this.radioHP = [new Biquad('hp', 480, 0.9), new Biquad('hp', 480, 0.9)];
    this.radioLP = [new Biquad('lp', 2700, 1.1), new Biquad('lp', 2700, 1.1)];
    this.holdL = 0; this.holdR = 0; this.holdC = 0;
    this.airL = new Biquad('hp', 4500, 0.7); this.airR = new Biquad('hp', 4500, 0.7);

    this.cbL = new Float32Array(4096); this.cbR = new Float32Array(4096); this.cw = 0; this.lfo = 0;
    this.fbL = 0; this.fbR = 0; this.pumpG = 1; this.rep = 0;

    this.x = new Float32Array(BLOCK); this.l = new Float64Array(BLOCK); this.r = new Float64Array(BLOCK);
    this.v = new Float64Array(BLOCK); this.cv = new Float64Array(BLOCK); this.ringG = 0; this.bodyG = 1; this.robotG = 1; this.harmK = 0.25;
  }

  /* Tonhöjd: normerad autokorrelation över 32 ms. Summorna rullas fram med bara de nya
     samplen, så kostnaden är låg och lika stor i varje block. d är avrundat till 2^-20,
     därför blir summorna exakta och kan aldrig driva. */
  detect() {
    const d = this.d, dN = this.dN, ac = this.ac, ns = this.ns, maxLag = this.maxLag, minLag = this.minLag;
    const fresh = this.dw - this.dseen;
    this.dseen = this.dw;
    // Rakt minnesläge: d är dubbelskriven, så [hi-dN, hi) är alltid sammanhängande
    const hi = ((this.dw - 1) & (dN - 1)) + 1 + dN, add = hi - fresh, cut = add - WIN;
    for (let t = 0; t <= maxLag; t++) {
      let r = 0;
      for (let i = 0; i < fresh; i++) r += d[add + i] * d[add + i - t] - d[cut + i] * d[cut + i + t];
      ac[t] += r;
    }
    const e = ac[0];
    let best = -1, top = 0;
    if (Math.sqrt(Math.max(0, e) / WIN) > 0.006) {
      const lo = hi - WIN;
      let m = 2 * e, neg = false;
      for (let t = 1; t <= maxLag; t++) {
        const a = d[lo + t - 1], b = d[hi - t];
        m -= a * a + b * b;
        let v = m > 1e-9 ? 2 * ac[t] / m : 0;
        if (v < 0) neg = true;
        else if (!neg) v = 0;                             // hoppa över första kullen
        ns[t] = v;
        if (t >= minLag && v > top) top = v;
      }
      // Kullarnas verkliga höjd mellan mätpunkterna: avgörande för ljusa röster
      let peak = top;
      for (let t = minLag + 1; t < maxLag; t++) {
        if (ns[t] > 0.8 * top && ns[t] >= ns[t - 1] && ns[t] >= ns[t + 1]) peak = Math.max(peak, this.hill(t));
      }
      for (let t = minLag + 1; t < maxLag; t++) {
        if (ns[t] > 0.7 * top && ns[t] >= ns[t - 1] && ns[t] >= ns[t + 1] && this.hill(t) > 0.92 * peak) { best = t; break; }
      }
      // Skydd mot oktavhopp: håll kvar en kort stund om den gamla perioden passar klart bättre.
      // (Dubbla perioden passar alltid, så utan villkoren fastnar man en oktav för lågt.)
      const old = Math.round(this.T / 4), q = best / old;
      if (this.voiced && best > 0 && old > minLag && old < maxLag - 1 && (q > 1.7 || q < 0.6)) {
        const o = ns[old - 1] > ns[old] ? old - 1 : ns[old + 1] > ns[old] ? old + 1 : old;
        if (ns[o] > 0.85 * top && (q > 1 || ns[o] > ns[best] + 0.04) && ++this.held < 12) best = o;
      } else this.held = 0;
    }
    if (!(best > 0 && top > (this.voiced ? 0.6 : 0.78))) {
      this.histN = 0; this.Tp = this.T;
      if (++this.miss > 4) { this.voiced = false; this.fresh = true; }
      return;
    }
    this.miss = 0;
    const a = ns[best - 1], b = ns[best], c = ns[best + 1], den = a - 2 * b + c;
    const T = 4 * (best + (Math.abs(den) > 1e-9 ? clamp(0.5 * (a - c) / den, -0.5, 0.5) : 0));
    if (this.histN && Math.abs(T / this.T - 1) > 0.05) this.histN = 0;
    this.T = T; this.voiced = true;
    this.midi = 69 + 12 * Math.log2(sampleRate / T / 440);
    this.predict(T);
  }

  hill(t) {
    const ns = this.ns, a = ns[t - 1], b = ns[t], c = ns[t + 1], den = a - 2 * b + c;
    return den < -1e-9 ? b - 0.125 * (a - c) * (a - c) / den : b;
  }

  /* Mätningen är ungefär 18 ms gammal när den används. Vid glid och vibrato räknas
     perioden fram till nu, annars svajar den stämda tonen i takt med vibratot. */
  predict(T) {
    const h = this.hist, n = this.histN;
    if (n === 8) { for (let i = 1; i < 8; i++) h[i - 1] = h[i]; h[7] = T; } else h[this.histN++] = T;
    this.Tp = T;
    if (this.histN < 8) return;
    let k = 0;
    for (let i = 0; i < 8; i++) k += (i - 3.5) * h[i];
    k /= 42;                                              // lutning per hopp om 128 sampel
    this.Tp = T + clamp(k * PREDICT, -0.03 * T, 0.03 * T);
  }

  // Följ röstens egna pulser så att bitarna alltid klipps på samma ställe
  track() {
    if (this.w - this.mark > 6 * this.T) this.mark = this.w - 3 * this.T;
    while (this.mark + 1.6 * this.T + 4 < this.w) {
      if (!this.voiced) { this.mark += this.T; continue; }
      const T = this.T, h = Math.floor(T / 2), base = Math.round(this.mark), L0 = Math.round(T);
      const R = Math.max(2, Math.ceil(T * 0.05)), st = T > 160 ? 2 : 1;
      const from = base - h, to = from + L0;
      let bi = -R, bv = -Infinity;
      // Långa perioder: varannan förskjutning först, sedan grannarna till den bästa
      for (let k = -R; k <= R; k += st) {
        const c = this.match(from, to + k, 2 * h, st);
        if (c > bv) { bv = c; bi = k; }
      }
      let l = this.match(from, to + bi - 1, 2 * h, st), r = this.match(from, to + bi + 1, 2 * h, st);
      if (st === 2) {
        if (l > bv && l >= r) { r = bv; bv = l; bi--; l = this.match(from, to + bi - 1, 2 * h, st); }
        else if (r > bv) { l = bv; bv = r; bi++; r = this.match(from, to + bi + 1, 2 * h, st); }
      }
      const den = l - 2 * bv + r;
      const fr = Math.abs(bi) < R && Math.abs(den) > 1e-9 ? clamp(0.5 * (l - r) / den, -0.5, 0.5) : 0;
      this.mark += Math.abs(bi) < R ? L0 + bi + fr : T;
    }
  }

  match(p, q, n, st) {
    const b = this.buf, i0 = p & this.mask, j0 = q & this.mask;   // GUARD räcker för hela biten
    let c = 0, e = 1e-9;
    for (let i = 0; i < n; i += st) { const y = b[j0 + i]; c += b[i0 + i] * y; e += y * y; }
    return c / Math.sqrt(e);
  }

  quantize() {
    const { tune, key, mode, harmC, robotC } = this.p;
    const set = mode === 'all' ? null : tune > 0.95 ? PENT[mode] : FULL[mode];
    const base = Math.round(this.midi);
    let best = base, bd = 99;
    for (let n = base - 3; n <= base + 3; n++) {
      if (set && !set.includes((((n - key) % 12) + 12) % 12)) continue;
      let d = Math.abs(n - this.midi);
      if (n === this.note) d -= tune >= 0.88 ? 0.35 : 0.2;                   // liten tröghet mot fladder
      if (d < bd) { bd = d; best = n; }
    }
    this.note = best;
    const amount = Math.min(1, tune / 0.45);
    const ms = tune >= 0.88 ? 0 : tune > 0.65 ? 14 * (0.88 - tune) / 0.23 : 14 + 190 * Math.pow(1 - tune / 0.65, 2);
    const k = ms < 0.5 || this.fresh ? 1 : 1 - Math.exp(-128 / (ms * 0.001 * sampleRate));
    const want = (best - this.midi) * amount;
    this.corr = tune < 0.02 ? 0 : this.corr + (want - this.corr) * k;
    this.fresh = false;
    this.out = this.midi + this.corr;

    const steps = HARMONY[harmC];
    for (let i = 0; i < 4; i++) this.choirNotes[i] = i < steps.length ? this.step(best, steps[i]) : null;
    // Robotens toner
    const root = robotC === 2 ? 48 + key - (key > 7 ? 12 : 0) : best;
    this.carNotes[0] = root; this.carNotes[1] = robotC === 0 ? root - 12 : this.step(root, 2);
    this.carNotes[2] = robotC === 0 ? root + 0.09 : this.step(root, 4); this.carNotes[3] = root - 12.06;
  }

  step(note, steps) {
    const { mode, key } = this.p;
    if (mode === 'all') return note + HARMONY_SEMI[steps];
    const sc = FULL[mode], rel = note - key, oct = Math.floor(rel / 12);
    let i = sc.indexOf(((rel % 12) + 12) % 12);
    if (i < 0) i = 0;
    const j = i + steps;
    return key + (oct + Math.floor(j / 7)) * 12 + sc[((j % 7) + 7) % 7];
  }

  // Vocoder: 18 band, ett band i taget över hela blocket
  robot(n) {
    const x = this.x, v = this.v, cv = this.cv, z = this.bz, sib = this.sib;
    for (let i = 0; i < n; i++) { cv[i] = 0; v[i] = sib.run(x[i]) * 1.2; }
    sib.rest();
    for (let j = 0; j < 4; j++) {
      const dt = midiHz(this.carNotes[j]) / sampleRate;
      let ph = this.car[j];
      for (let i = 0; i < n; i++) {
        ph += dt; if (ph >= 1) ph -= 1;
        let s = 2 * ph - 1;
        if (ph < dt) { const t = ph / dt; s -= t + t - t * t - 1; }
        else if (ph > 1 - dt) { const t = (ph - 1) / dt; s -= t * t + t + t + 1; }
        cv[i] += s * 0.3;
      }
      this.car[j] = ph;
    }
    for (let j = 0; j < BANDS; j++) {
      const lift = 26 * (1 + j * 0.4), b0 = this.bb0[j], a1 = this.ba1[j], a2 = this.ba2[j], q = j * 9;
      let m1 = z[q], m2 = z[q + 1], m3 = z[q + 2], m4 = z[q + 3], c1 = z[q + 4], c2 = z[q + 5], c3 = z[q + 6], c4 = z[q + 7], env = z[q + 8];
      for (let i = 0; i < n; i++) {
        const u = b0 * x[i], y = u + m1; m1 = m2 - a1 * y; m2 = -u - a2 * y;
        const u2 = b0 * y, y2 = u2 + m3; m3 = m4 - a1 * y2; m4 = -u2 - a2 * y2;
        const e = y2 < 0 ? -y2 : y2;
        env += (e - env) * (e > env ? 0.012 : 0.0016);
        const w = b0 * cv[i], k = w + c1; c1 = c2 - a1 * k; c2 = -w - a2 * k;
        const w2 = b0 * k, k2 = w2 + c3; c3 = c4 - a1 * k2; c4 = -w2 - a2 * k2;
        v[i] += k2 * env * lift;
      }
      z[q] = flush(m1); z[q + 1] = flush(m2); z[q + 2] = flush(m3); z[q + 3] = flush(m4);
      z[q + 4] = c1; z[q + 5] = c2; z[q + 6] = c3; z[q + 7] = c4; z[q + 8] = flush(env);
    }
  }

  process(inputs, outputs) {
    const inp = inputs[0] && inputs[0][0], L = outputs[0][0], R = outputs[0][1] || L;
    const Sh = outputs[1] && outputs[1][0], D = outputs[2] && outputs[2][0], n = L.length;
    let at = 0;
    while (at < n) {
      const len = Math.min(n - at, BLOCK - this.hop);
      this.block(inp, L, R, Sh, at, len);
      at += len;
    }
    // Ekot och rummet tar ett steg tillbaka medan man sjunger och kommer fram i pauserna
    if (D) {
      let q = this.duck;
      for (let i = 0; i < n; i++) {
        const a = Math.abs(L[i]) + Math.abs(R[i]), to = 1 - 0.65 * (a > 0.24 ? 1 : a / 0.24);
        q += (to - q) * (to < q ? 0.004 : 0.00016); D[i] = q;
      }
      this.duck = q;
    }
    this.rep += n;
    if (this.rep > sampleRate / 40) {
      this.rep = 0;
      this.port.postMessage({ in: this.voiced ? this.midi : null, out: this.voiced ? this.out : null, level: this.level * this.agc * this.gate });
    }
    return true;
  }

  // Mjuka reglage. Byte av karaktär sker när effekten hunnit tona ner, så att det inte klickar.
  glide() {
    const p = this.p, s = this.s, s0 = this.s0;
    for (let i = 0; i < 6; i++) {
      const k = FX[i];
      let to = p[k], rate = 0.08;
      if (k === 'dirt' && this.dirtC !== p.dirtC) { to = 0; rate = 0.35; if (s.dirt === 0) this.dirtC = p.dirtC; }
      if (k === 'sway' && this.swayC !== p.swayC) { to = 0; rate = 0.35; if (s.sway === 0) { this.swayC = p.swayC; this.fbL = this.fbR = 0; } }
      s0[k] = s[k];
      s[k] += (to - s[k]) * rate;
      if (to === 0 && s[k] < 0.001) s[k] = 0;
    }
  }

  block(inp, L, R, Sh, at, len) {
    const p = this.p, s = this.s, s0 = this.s0, x = this.x, l = this.l, r = this.r, v = this.v;
    this.glide();

    // --- In: rensa muller, jämna ut nivån, stäng när det är tyst ---
    const b = this.buf, mask = this.mask, d = this.d, dN = this.dN, dl1 = this.dl1, dl2 = this.dl2, hp = this.hp;
    let level = this.level, agc = this.agc, gate = this.gate, gain = this.gain, w = this.w;
    // Grinden lär sig rummets brus, men bara när ingen ton hörs, så att en lång ton aldrig stängs
    if (level < this.floor) this.floor += (level - this.floor) * 0.02;
    else if (!this.voiced) this.floor += (level - this.floor) * 0.002;
    const openAt = clamp(this.floor * 1.8, 0.0015, 0.02);
    for (let i = 0; i < len; i++) {
      gain += (p.gain - gain) * 0.005;
      let y = hp.run((inp ? inp[at + i] : 0) * gain);
      const ax = y < 0 ? -y : y;
      level += (ax - level) * (ax > level ? 0.004 : 0.00012);
      if (level > openAt) this.open = true; else if (level < openAt * 0.77 && !this.voiced) this.open = false;
      if (level > 0.0015) agc += (clamp(0.16 / level, 0.5, 16) - agc) * 0.0001;
      gate += this.open ? (1 - gate) * 0.01 : -gate * 0.0004;
      y *= agc * gate;
      x[i] = y;
      const q = w & mask;
      b[q] = y; if (q < GUARD) b[q + this.N] = y;
      w++;
      const dx = dl2.run(dl1.run(y));
      if (++this.dc === 4) {
        this.dc = 0;
        const e = Math.round(dx * 1048576) / 1048576, j = this.dw & (dN - 1);
        d[j] = d[j + dN] = e; this.dw++;
      }
    }
    if (!this.open && gate < 1e-6) gate = 0;
    this.level = flush(level); this.agc = agc; this.gate = gate; this.gain = gain; this.w = w;
    hp.rest(); dl1.rest(); dl2.rest();
    this.hop += len;
    if (this.hop === BLOCK) {
      this.hop = 0; this.detect(); this.track();
      if (this.voiced) this.quantize(); else { this.note = null; this.out = null; }
    }

    // --- Ton och kropp ---
    const t = w - len, bc = p.bodyC, step = 1 / len;
    const oct = s.body > 0.05 ? (bc === 0 ? -12 : bc === 3 ? 12 : 0) : 0;
    const form = s.body === 0 ? 1 : Math.pow(2, s.body * FORMANT[bc]);
    const lead = this.out === null ? null : this.out + oct;
    const deep = clamp((s.body - 0.4) / 0.6, 0, 1);
    this.lead.render(this, t, len, lead, form, 1, v);
    for (let i = 0; i < len; i++) l[i] = r[i] = v[i];
    const under = bc === 0 ? deep * 0.75 : 0;
    if (under > 0 || this.sub.count) {                    // Monster: en röst till, ännu en oktav ner
      this.sub.render(this, t, len, lead === null ? null : lead - 12, form, under, v);
      for (let i = 0; i < len; i++) { l[i] += v[i]; r[i] += v[i]; }
    }
    const g0 = this.ringG, g1 = this.ringG = flush(g0 + ((bc === 3 ? deep * 0.65 : 0) - g0) * 0.2);
    if (g1 > 1e-4) {                                      // Alien: ringmodulering som följer tonen
      if (this.out !== null) this.ringHz = midiHz(this.out) * 1.5;
      const dt = this.ringHz / sampleRate;
      for (let i = 0; i < len; i++) {
        this.ring += dt; if (this.ring >= 1) this.ring -= 1;
        const g = g0 + (g1 - g0) * i * step, m = 1 - g + g * 1.5 * Math.sin(TAU * this.ring);
        l[i] *= m; r[i] *= m;
      }
    }
    const wide = Math.max(0, p.tune - 0.88) / 0.12 * 0.35;
    if (wide > 0 || this.dblL.count || this.dblR.count) {
      this.dblL.render(this, t, len, lead === null ? null : lead + 0.08, form * 1.03, wide, v);
      for (let i = 0; i < len; i++) l[i] += v[i];
      this.dblR.render(this, t, len, lead === null ? null : lead - 0.08, form * 0.97, wide, v);
      for (let i = 0; i < len; i++) r[i] += v[i];
    }
    const parts = s.harm > 0 ? HARMONY[p.harmC].length : 0, crowd = p.harmC === 3;
    const dev = lead === null ? 0 : this.out - this.note;
    for (let c = 0; c < 4; c++) {
      const on = c < parts, note = this.choirNotes[c];
      if (!on && !this.choir[c].count) continue;
      this.choir[c].render(this, t, len, lead === null || note === null ? null : note + dev + oct + (crowd ? CROWD_CENT[c] : c & 1 ? 0.05 : -0.05), form * (crowd ? CROWD_BODY[c] : c & 1 ? 1.05 : 0.95), on ? 1 : 0, v);
      const k = lead === null ? 0.25 : 0.95, g1 = this.harmK;
      const pan = crowd ? CROWD_PAN[c] : PAN[c], gl = (1 - pan) * 1.3, gr = pan * 1.3;
      for (let i = 0; i < len; i++) {
        const g = (s0.harm + (s.harm - s0.harm) * i * step) * (g1 + (k - g1) * i * step), y = v[i] * g;
        l[i] += y * gl; r[i] += y * gr;
      }
    }
    this.harmK = lead === null ? 0.25 : 0.95;
    if (s.robot > 0 || s0.robot > 0) {
      this.robot(len);
      const r0 = this.robotG, r1 = this.robotG = r0 + (ROBOT_GAIN[p.robotC] - r0) * 0.2, w0 = Math.min(1, s0.robot * 1.15), w1 = Math.min(1, s.robot * 1.15);
      for (let i = 0; i < len; i++) {
        const wet = w0 + (w1 - w0) * i * step, y = v[i] * (r0 + (r1 - r0) * i * step);
        l[i] += (y - l[i]) * wet; r[i] += (y - r[i]) * wet;
      }
    }
    if (Sh) {
      if (p.shimmer || this.shimmer.count) {
        this.shimmer.render(this, t, len, this.out === null ? null : this.out + 12, 1.2, p.shimmer ? 1 : 0, v);
        for (let i = 0; i < len; i++) Sh[at + i] = v[i];
      } else for (let i = 0; i < len; i++) Sh[at + i] = 0;
    }

    // --- Tryck: håll rösten långt fram ---
    const b0 = this.bodyG, b1 = this.bodyG = b0 + (BODY_GAIN(bc, s.body) - b0) * 0.2;
    let comp = this.comp;
    for (let i = 0; i < len; i++) {
      const a = Math.abs(l[i]), c = Math.abs(r[i]), pk = a > c ? a : c;
      comp += (pk - comp) * (pk > comp ? 0.006 : 0.0002);
      const q = comp < 3.99 ? comp * 512 : 2043, j = q | 0;
      const g = (SQUASH[j] + (SQUASH[j + 1] - SQUASH[j]) * (q - j)) * 1.9 * (b0 + (b1 - b0) * i * step);
      const y = l[i] * g, z = r[i] * g;
      l[i] = y + this.airL.run(y) * 0.35; r[i] = z + this.airR.run(z) * 0.35;
    }
    this.comp = flush(comp); this.airL.rest(); this.airR.rest();

    const k0 = this.darkK, k1 = this.darkK = flush(k0 + ((bc === 1 ? s.body * 0.8 : 0) - k0) * 0.2);
    if (k1 > 1e-4) {                                      // Mörk: diskanten läggs undan
      const f = 1 - Math.exp(-TAU * 1100 / sampleRate); let a = this.darkL, c = this.darkR;
      for (let i = 0; i < len; i++) { const k = k0 + (k1 - k0) * i * step, u = 1 + k * 0.45; a += (l[i] - a) * f; c += (r[i] - c) * f; l[i] = (l[i] + (a - l[i]) * k) * u; r[i] = (r[i] + (c - r[i]) * k) * u; }
      this.darkL = flush(a); this.darkR = flush(c);
    }
    if (s.dirt > 0 || s0.dirt > 0) this.dirt(len);
    this.sway(len);

    // --- Hack i takt ---
    if (s.pump > 0) {
      let pg = this.pumpG;
      const a = s.pump, type = p.pumpC, make = 1 + a * PUMP_GAIN[type];
      const beat0 = (currentFrame + at - p.start) / p.spb + 1024, db = 1 / p.spb;
      for (let i = 0; i < len; i++) {
        const beat = beat0 + i * db;
        let g;
        if (type === 0) { const f = 1 - (beat - Math.floor(beat)); g = 1 - a * f * f * (0.8 + 0.2 * f); }
        else {
          const q = beat * (type === 1 ? 2 : 4), h = Math.floor(q);
          g = (type === 3 ? GALLOP[h & 7] : q - h < 0.52) ? 1 : (1 - a) * (1 - a);
        }
        pg += (g * make - pg) * 0.012;
        l[i] *= pg; r[i] *= pg;
      }
      this.pumpG = pg;
    } else this.pumpG = 1;

    for (let i = 0; i < len; i++) { L[at + i] = tanh(l[i] * 0.9); R[at + i] = tanh(r[i] * 0.9); }
  }

  dirt(len) {
    const l = this.l, r = this.r, a0 = this.s0.dirt, a1 = this.s.dirt, type = this.dirtC;
    const w0 = Math.min(1, a0 * 4), w1 = Math.min(1, a1 * 4), step = 1 / len;
    const k0 = DIRT_GAIN(type, a0), k1 = DIRT_GAIN(type, a1);
    if (type === 2) {
      const make = k1, q = Math.pow(2, 9 - a1 * 6.5), hold = 1 + a1 * 16;
      for (let i = 0; i < len; i++) {
        if (this.holdC === 0) {
          this.holdL = Math.round(clamp(l[i] * 1.5, -1, 1) * q) / q * make;
          this.holdR = Math.round(clamp(r[i] * 1.5, -1, 1) * q) / q * make;
        }
        if (++this.holdC > hold) this.holdC = 0;
        const wet = w0 + (w1 - w0) * i * step;
        l[i] += (this.holdL - l[i]) * wet; r[i] += (this.holdR - r[i]) * wet;
      }
      return;
    }
    const hl = this.radioHP[0], hr = this.radioHP[1], ll = this.radioLP[0], lr = this.radioLP[1];
    for (let i = 0; i < len; i++) {
      const m = i * step, a = a0 + (a1 - a0) * m, wet = w0 + (w1 - w0) * m, make = k0 + (k1 - k0) * m;
      let y, z;
      if (type === 0) { const g = 1 + a * 14; y = tanh(l[i] * g) * make; z = tanh(r[i] * g) * make; }
      else {
        const g = 2 + a * 14;
        y = clamp(ll.run(hl.run(l[i])) * g, -0.55, 0.55) * make; z = clamp(lr.run(hr.run(r[i])) * g, -0.55, 0.55) * make;
      }
      l[i] += (y - l[i]) * wet; r[i] += (z - r[i]) * wet;
    }
    hl.rest(); hr.rest(); ll.rest(); lr.rest();
  }

  sway(len) {
    const l = this.l, r = this.r, cl = this.cbL, cr = this.cbR, type = this.swayC;
    const a0 = this.s0.sway, a1 = this.s.sway, step = 1 / len, k = sampleRate / 1000;
    let cw = this.cw;
    if (a0 === 0 && a1 === 0) {
      for (let i = 0; i < len; i++) { cl[cw] = l[i]; cr[cw] = r[i]; cw = (cw + 1) & 4095; }
      this.cw = cw; this.fbL = this.fbR = 0;
      return;
    }
    // LFO:n räknas ut i blockets ändar och dras rakt emellan
    const p0 = this.lfo;
    let p1 = p0 + (type === 0 ? 0.7 : type === 1 ? 0.18 : type === 2 ? 1.1 + a1 * 3 : 1 + a1 * 7) * len / sampleRate;
    const s0 = Math.sin(TAU * p0), c0 = Math.cos(TAU * p0), ds = (Math.sin(TAU * p1) - s0) * step, dc = (Math.cos(TAU * p1) - c0) * step;
    this.lfo = p1 > 1 ? p1 - 1 : p1;
    for (let i = 0; i < len; i++) {
      const a = a0 + (a1 - a0) * i * step, s1 = s0 + ds * i, s2 = c0 + dc * i;
      let x = l[i], y = r[i];
      cl[cw] = x + this.fbL; cr[cw] = y + this.fbR;
      {
        const ml = type === 0 ? 14 + 5 * s1 : type === 1 ? 3.2 + 2.9 * s1 : type === 3 ? 1.2 + 0.9 * a * s2 : 6 + 5 * a * s1;
        const mr = type === 0 ? 19 + 5 * s2 : type === 1 ? 3.2 + 2.9 * s2 : type === 3 ? 1.2 - 0.9 * a * s2 : ml;
        const q = cw - ml * k + 4096, j = q | 0, f = q - j, e = cw - mr * k + 4096, h = e | 0, g = e - h;
        const u = cl[j & 4095] * (1 - f) + cl[(j + 1) & 4095] * f, z = cr[h & 4095] * (1 - g) + cr[(h + 1) & 4095] * g;
        if (type === 0) { l[i] = x * (1 - a * 0.3) + u * a * 0.8; r[i] = y * (1 - a * 0.3) + z * a * 0.8; }
        else if (type === 1) {
          this.fbL = clamp(u * a * 0.78, -1, 1); this.fbR = clamp(z * a * 0.78, -1, 1);
          const d = 1 - 0.36 * a; l[i] = (x + u * a) * d; r[i] = (y + z * a) * d;
        } else if (type === 3) {                          // Snurr: roterande högtalare, tonen böjs när den svänger förbi
          const m = Math.min(1, a * 8), g = 1 + a * 0.55, v = Math.min(1, a * 1.25) * 0.43;
          l[i] = (x + (u - x) * m) * g * (1 - v * (1 + s1)); r[i] = (y + (z - y) * m) * g * (1 - v * (1 - s1));
        } else { const m = Math.min(1, a * 8); l[i] = x + (u - x) * m; r[i] = y + (z - y) * m; }
      }
      cw = (cw + 1) & 4095;
    }
    this.cw = cw;
    if (type !== 1) this.fbL = this.fbR = 0;
  }
}

/* Kast på hela mixen. in0/ut0 = röst, in1/ut1 = musik. Allt av: ut är exakt in. */
class PerfProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.N = 1 << 17; this.b = [0, 1, 2, 3].map(() => new Float32Array(this.N));
    this.M = 1 << 16; this.shot = [0, 1, 2, 3].map(() => new Float32Array(this.M));   // fryst kopia till stutter
    this.w = this.N; this.mode = null; this.len = 6000; this.t = 0; this.pos = 0; this.mix = 0; this.last = null;
    this.lift = 0; this.liftT = 0; this.z0 = new Float64Array(4); this.z1 = new Float64Array(4);
    this.wet = new Float64Array(4); this.off = new Float64Array(4); this.jump = false;
    this.src = [null, null, null, null]; this.dst = [null, null, null, null];
    this.port.onmessage = ({ data: d }) => {
      if ('len' in d) {
        const len = clamp(Math.round(d.len) || 6000, 400, this.M);
        if (len !== this.len && this.mix > 0.001 && this.last === 'stutter') { this.t = 0; this.jump = true; }
        this.len = len;
      }
      if ('mode' in d) {
        this.mode = d.mode;
        if (d.mode) {
          this.last = d.mode; this.t = 0; this.pos = this.w - 3; this.jump = true;
          if (d.mode === 'stutter') this.freeze();
        }
      }
      if ('lift' in d) this.lift = d.lift;
    };
  }
  freeze() {
    const e = this.w & (this.N - 1), M = this.M;
    for (let c = 0; c < 4; c++) {
      const b = this.b[c], o = this.shot[c];
      if (e >= M) o.set(b.subarray(e - M, e));
      else { o.set(b.subarray(this.N - M + e), 0); o.set(b.subarray(0, e), M - e); }
    }
  }
  process(inputs, outputs) {
    const n = outputs[0][0].length, m = this.N - 1, src = this.src, dst = this.dst;
    for (let c = 0; c < 4; c++) {
      const s = inputs[c >> 1];
      src[c] = s && s.length ? s[c & 1] || s[0] : null;
      dst[c] = outputs[c >> 1][c & 1] || null;
    }
    const throwing = this.mode || this.mix > 0, lifting = this.lift || this.liftT > 0;
    if (!throwing && !lifting) {
      for (let c = 0; c < 4; c++) {
        const b = this.b[c], x = src[c], y = dst[c];
        let w = this.w;
        for (let i = 0; i < n; i++) { const v = x ? x[i] : 0; b[w++ & m] = v; if (y) y[i] = v; }
      }
      this.w += n;
      return true;
    }
    const cut = (t) => 2 * Math.sin(Math.PI * 25 * Math.pow(130, t) / sampleRate);
    const up = 1 / (sampleRate * 2.2);
    let f = 0, df = 0;
    if (lifting) { f = cut(this.liftT); df = (cut(this.lift ? Math.min(1, this.liftT + n * up) : this.liftT * Math.pow(0.997, n)) - f) / n; }
    for (let i = 0; i < n; i++) {
      this.mix += ((this.mode ? 1 : 0) - this.mix) * 0.01;
      if (!this.mode && this.mix < 0.0005) this.mix = 0;
      const mix = this.mix, on = mix > 0, stutter = this.last === 'stutter';
      let env = 1, j = 0, k = 0;
      if (on) {
        if (stutter) {
          const q = this.t % this.len;
          j = this.M - this.len + q;
          env = Math.min(1, q / 90, (this.len - q) / 90);
        } else {
          const rate = Math.max(0, 1 - this.t / (sampleRate * 0.75));
          this.pos += rate; j = Math.floor(this.pos); k = this.pos - j; env = Math.min(1, rate * 6);
        }
        this.t++;
      }
      if (this.lift) this.liftT = Math.min(1, this.liftT + up);
      else { this.liftT *= 0.997; if (this.liftT < 1e-5) this.liftT = 0; }
      const lm = Math.min(1, this.liftT * 25);
      for (let c = 0; c < 4; c++) {
        const x = src[c] ? src[c][i] : 0, b = this.b[c];
        b[this.w & m] = x;
        let y = x;
        if (on) {
          let v = (stutter ? this.shot[c][j] : b[j & m] * (1 - k) + b[(j + 1) & m] * k) * env;
          if (this.jump) this.off[c] = this.wet[c] - v;    // omstart mitt i ett kast: tona bort hoppet
          v += this.off[c]; this.off[c] = flush(this.off[c] * 0.98);
          this.wet[c] = v;
          y = x + (v - x) * mix;
        } else this.wet[c] = this.off[c] = 0;
        if (lifting) {
          const lo = this.z0[c] + f * this.z1[c], hi = y - lo - 0.75 * this.z1[c];
          this.z0[c] = flush(lo); this.z1[c] = flush(this.z1[c] + f * hi);
          y += (hi - y) * lm;
        }
        if (dst[c]) dst[c][i] = y;
      }
      if (on) this.jump = false;
      f += df;
      this.w++;
    }
    if (!this.liftT) { this.z0.fill(0); this.z1.fill(0); }
    return true;
  }
}

/* Fyra spår mot samma nolla (start). len får vara bråktal: läget räknas alltid från start,
   så looparna glider aldrig ifrån trumman. Skarven tonas mot ljudet strax före inspelningen,
   därför är första anslaget orört och en hållen ton går runt utan glapp.
   Ingång 0 är rösten, ingång 1 det handspelade. Varje spår sparar dels allt (L, R), dels bara det
   handspelade (hL, hR): only väljer vilket som hörs, så micken kan lämnas utanför och hämtas tillbaka. */
const SEAM = 256;
class LooperProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.start = null; this.pending = null; this.stopping = false; this.master = 0;
    this.tr = [0, 1, 2, 3, 4].map(() => this.blank());     // 4: pålägg, innan de blandats in
    this.port.onmessage = ({ data: d }) => {
      if (d.type === 'transport') {
        if (d.start === null || d.start === undefined) {
          this.cancel(); this.pending = null; this.stopping = this.start !== null;
        } else if (this.stopping) this.pending = d.start;      // låt förra tona klart först
        else {
          if (this.start !== null && !this.stopping && d.start !== this.start) this.cancel();
          this.start = d.start; this.stopping = false; this.master = 0;
        }
      }
      if (d.type === 'rec') {
        const t = this.tr[d.i] = this.blank(), cap = Math.ceil(d.len - 1e-6);
        t.len = d.len; t.L = new Float32Array(cap); t.R = new Float32Array(cap);
        t.hL = new Float32Array(cap); t.hR = new Float32Array(cap);
        t.p = [0, 1, 2, 3].map(() => new Float32Array(SEAM));
        t.rec = true; t.at = Math.round(d.at); t.lat = Math.round(d.lat || 0); t.n = Math.floor(d.len + 1e-6);
      }
      if (d.type === 'clear') { const t = this.tr[d.i]; if (t.rec) this.tr[d.i] = this.blank(); else t.want = 0; t.dying = true; }
      if (d.type === 'only') this.tr[d.i].only = !!d.v;
      if (d.type === 'load') {                             // färdigt ljud: det gamla tonar ut medan det nya tonar in
        const o = this.tr[d.i], t = this.tr[d.i] = this.blank();
        t.len = d.len; t.L = t.hL = d.l; t.R = t.hR = d.r; t.want = d.v;
        if (this.start !== null && o.len && !o.rec && o.g > 0.001) t.old = { L: o.only ? o.hL : o.L, R: o.only ? o.hR : o.R, len: o.len, g: o.g };
      }
      if (d.type === 'get') {
        const t = this.tr[d.i], ok = t.len && !t.rec && !t.dying;
        const m = { got: d.i, len: ok ? t.len : 0 };
        if (ok) for (const k of ['L', 'R', 'hL', 'hR']) m[k] = t[k].slice();
        this.port.postMessage(m, ok ? [m.L.buffer, m.R.buffer, m.hL.buffer, m.hR.buffer] : []);
      }
      if (d.type === 'gain') { const t = this.tr[d.i]; if (!t.dying) t.want = d.v; }
    };
  }
  blank() { return { len: 0, L: null, R: null, hL: null, hR: null, p: null, only: false, x: 0, g: 0, want: 0.9, rec: false, old: null, at: 0, lat: 0, n: 0, peak: 0, dying: false }; }
  // Stoppas takten mitt i en inspelning kastas det halva varvet
  cancel() {
    for (let i = 0; i < this.tr.length; i++) if (this.tr[i].rec) { this.tr[i] = this.blank(); this.port.postMessage({ cancelled: i }); }
  }
  process(inputs, outputs) {
    const o = outputs[0], n = o[0].length;
    const start = this.start;
    if (start === null) return true;
    const oL = o[0], oR = o[1] || o[0], M = this.tr.length;
    for (let j = 0; j < M; j++) {
      const t = this.tr[j];
      if (t.rec) this.write(t, j, inputs[0], inputs[1], n);
    }
    const from = Math.max(0, Math.ceil(start - currentFrame));
    for (let j = 0; j < M; j++) {
      const t = this.tr[j], w = t.old;
      if (w) {
        let k = (currentFrame + from - start) % w.len;
        for (let i = from; i < n && w.g > 0; i++) {
          const q = Math.min(w.L.length - 1, (k + 1e-6) | 0); w.g -= 1 / 256; if (w.g < 0) w.g = 0;
          oL[i] += w.L[q] * w.g; if (oR !== oL) oR[i] += w.R[q] * w.g;
          k += 1; if (k >= w.len - 1e-6) k -= w.len;
        }
        if (w.g <= 0) t.old = null;
      }
      if (!t.len) continue;
      const { L, R, hL, hR, len } = t, open = t.n ? t.at + t.n : 0;   // spelas först när varvet är klart
      const first = Math.max(from, open - currentFrame);
      if (first >= n) continue;
      let k = (currentFrame + first - start) % len, g = t.g, x = t.x;
      const only = t.only ? 1 : 0;
      const cap = L.length, rate = currentFrame + first < open + 256 ? 0.2 : 0.02;   // första varvet: släpp fram ettan direkt
      for (let i = first; i < n; i++) {
        g += (t.want - g) * rate;
        const q = Math.min(cap - 1, (k + 1e-6) | 0);
        x += (only - x) * 0.01;
        oL[i] += (L[q] + (hL[q] - L[q]) * x) * g; if (oR !== oL) oR[i] += (R[q] + (hR[q] - R[q]) * x) * g;
        k += 1; if (k >= len - 1e-6) k -= len;
      }
      t.g = g; t.x = x;
      if (t.dying && g < 0.0005) this.tr[j] = this.blank();
    }
    let m = this.master;
    for (let i = from; i < n; i++) {
      m = this.stopping ? Math.max(0, m - 1 / 256) : Math.min(1, m + 1 / 64);
      oL[i] *= m; if (oR !== oL) oR[i] *= m;
    }
    this.master = m;
    if (this.stopping && (m === 0 || from >= n)) { this.start = this.pending; this.pending = null; this.stopping = false; this.master = 0; }
    return true;
  }
  write(t, j, voice, hand, n) {
    const { L, R, hL, hR, len } = t, [p0, p1, p2, p3] = t.p, cap = L.length, N = t.n;
    const vL = voice[0], vR = voice[1] || vL, iL = hand[0], iR = hand[1] || iL;
    if (currentFrame < t.at + N) t.x = t.only ? 1 : 0;
    const q0 = currentFrame - t.at - t.lat;
    let base = (t.at - this.start) % len; if (base < 0) base += len;
    if (len - base < 1) base = 0;
    for (let i = Math.max(0, -SEAM - q0); i < n; i++) {
      const q = q0 + i;
      let u = iL ? iL[i] : 0, v = iR ? iR[i] : 0, x = u + (vL ? vL[i] : 0), y = v + (vR ? vR[i] : 0);
      if (q < 0) { const k = q + SEAM; p0[k] = x; p1[k] = y; p2[k] = u; p3[k] = v; continue; }
      if (q >= N) { t.rec = false; t.p = null; this.port.postMessage({ done: j, peak: t.peak }); return; }
      t.peak = Math.max(t.peak, x < 0 ? -x : x, y < 0 ? -y : y);
      const e = q - (N - SEAM);
      if (e >= 0) {
        const a = Math.PI / 2 * (e + 1) / (SEAM + 1), c = Math.cos(a), s = Math.sin(a);
        x = x * c + p0[e] * s; y = y * c + p1[e] * s; u = u * c + p2[e] * s; v = v * c + p3[e] * s;
      }
      let k = base + q; if (k >= len - 1e-6) k -= len;
      k = Math.min(cap - 1, (k + 1e-6) | 0);
      L[k] = x; R[k] = y; hL[k] = u; hR[k] = v;
      // Bråktalslängd: en plats blir över, fyll den med grannen
      if (cap > N && (k === cap - 2 || (q === N - 1 && k + 1 < (base | 0)))) { L[k + 1] = x; R[k + 1] = y; hL[k + 1] = u; hR[k + 1] = v; }
    }
  }
}

class TapProcessor extends AudioWorkletProcessor {
  constructor(o) { super(); this.on = false; this.stereo = !!(o && o.processorOptions && o.processorOptions.stereo); this.port.onmessage = (e) => { this.on = e.data; }; }
  process(inputs) {
    if (this.on && this.stereo) {
      const a = inputs[0][0] ? inputs[0][0].slice() : new Float32Array(128), b = inputs[0][1] ? inputs[0][1].slice() : a.slice();
      const c = inputs[1] && inputs[1][0] ? inputs[1][0].slice() : new Float32Array(128);   // rösten utan effekter
      this.port.postMessage([a, b, c, currentFrame], [a.buffer, b.buffer, c.buffer]);
    } else if (this.on && inputs[0][0]) { const c = inputs[0][0].slice(); this.port.postMessage(c, [c.buffer]); }
    return true;
  }
}

/* in0: beat, loopar och ackord. in1: inspelad sång. in2: live-rösten, bara som signal. Sänker in0 upp till 3 dB under sång. */
class GlueProcessor extends AudioWorkletProcessor {
  constructor() { super(); this.e = 0; this.g = 1; }
  process([bed, clips, voice], [out]) {
    const n = out[0].length, cl = clips[0], cr = clips[1] || cl, v = voice[0], bl = bed[0], br = bed[1] || bl;
    let { e, g } = this;
    for (let i = 0; i < n; i++) {
      const a = Math.max(cl ? Math.max(Math.abs(cl[i]), Math.abs(cr[i])) : 0, v ? Math.abs(v[i]) : 0);
      e += (a - e) * (a > e ? 0.01 : 0.0001);
      const to = 1 - 0.3 * Math.min(1, e / 0.15); g += (to - g) * 0.0015;
      out[0][i] = (bl ? bl[i] * g : 0) + (cl ? cl[i] : 0); if (out[1]) out[1][i] = (br ? br[i] * g : 0) + (cr ? cr[i] : 0);
    }
    this.e = flush(e); this.g = g;
    return true;
  }
}
/* Trumbussen: limmar ihop paddarna utan fördröjning. Anslaget släpps fram, kroppen hålls ihop. amt 0 = orört. */
class DrumProcessor extends AudioWorkletProcessor {
  constructor(o) { super(); [this.to, this.vol] = o.processorOptions?.set || [0, 1]; this.amt = this.to; this.v = this.vol; this.e = 0; this.port.onmessage = ({ data }) => { [this.to, this.vol] = data; }; }
  process([inp], [out]) {
    const n = out[0].length, l = inp[0], r = inp[1] || l, up = 1 - Math.exp(-1 / (0.007 * sampleRate)), dn = 1 - Math.exp(-1 / (0.11 * sampleRate));
    if (!l) { this.e *= 0.95; this.amt = this.to; this.v = this.vol; return true; }
    for (let i = 0; i < n; i++) {
      this.amt += (this.to - this.amt) * 0.001; this.v += (this.vol - this.v) * 0.001;
      const a = this.amt, p = Math.max(Math.abs(l[i]), Math.abs(r[i]));
      this.e += (p - this.e) * (p > this.e ? up : dn);
      const g = (this.e > 0.25 ? Math.pow(this.e / 0.25, -0.6) : 1) * 1.45, k = 1 + (g - 1) * a, d = 0.5 * a;
      const x = l[i] * k, y = r[i] * k;
      out[0][i] = (x + (Math.tanh(x * 1.25) / 1.1 - x) * d) * this.v; if (out[1]) out[1][i] = (y + (Math.tanh(y * 1.25) / 1.1 - y) * d) * this.v;
    }
    this.e = flush(this.e);
    return true;
  }
}
/* Långsam hand på volymen: svaga partier upp, starka ner. Står still när det är tyst. */
class FinishProcessor extends AudioWorkletProcessor {
  constructor() { super(); this.reset(); this.port.onmessage = () => this.reset(); }
  reset() { this.p = 0; this.g = 1; this.t = 0; }
  process([inp], [out]) {
    const n = out[0].length, l = inp[0], r = inp[1] || l;
    if (!l) return true;
    let s = 0; for (let i = 0; i < n; i++) s += l[i] * l[i] + r[i] * r[i];
    s /= 2 * n; const dt = n / sampleRate;
    if (s > 1e-5) {
      this.t += dt; this.p += (s - this.p) * Math.min(1, dt / Math.min(0.8, 0.05 + this.t));
      const to = clamp(0.17 / Math.sqrt(this.p), 0.6, 2.4), k = Math.min(1, dt / (this.t < 1.5 ? 0.35 : 2.5));
      this.gn = this.g + (to - this.g) * k;
    } else this.gn = this.g;
    for (let i = 0; i < n; i++) { const g = this.g + (this.gn - this.g) * i / n; out[0][i] = l[i] * g; if (out[1]) out[1][i] = r[i] * g; }
    this.g = this.gn;
    return true;
  }
}

registerProcessor('drum', DrumProcessor);
registerProcessor('glue', GlueProcessor);
registerProcessor('finish', FinishProcessor);
registerProcessor('voice', VoiceProcessor);
registerProcessor('perf', PerfProcessor);
registerProcessor('looper', LooperProcessor);
registerProcessor('tap', TapProcessor);
