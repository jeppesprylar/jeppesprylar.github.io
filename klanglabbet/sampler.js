// Klanglabbet – sampler: trumkit, anslagshackare och beatmakare.
// Ren logik utan DOM och AudioContext, går att köra i Node.

export const PAD_COUNT = 12;
export const ROLES = ['kick', 'snare', 'hat', 'clap', 'openhat', 'perc', 'tom', 'rim', 'shaker', 'fx', 'bass', 'stab'];
export const ROLE_LABELS = {
  kick: 'Kick', snare: 'Virvel', hat: 'Hihat', clap: 'Klapp', openhat: 'Öppen hihat', perc: 'Perka',
  tom: 'Puka', rim: 'Kant', shaker: 'Shaker', fx: 'Effekt', bass: 'Bas', stab: 'Ackord'
};

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function rng(seed) {
  let a = (Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) ^ 0x5bd1e995) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// RBJ-biquad, filtrerar på plats.
function biquad(x, sr, type, freq, q = 0.707) {
  const w = TAU * Math.min(freq, sr * 0.45) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q);
  let b0, b1, b2;
  if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; }
  else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = (1 + c) / 2; }
  else { b0 = al; b1 = 0; b2 = -al; }
  const n = 1 / (1 + al), a1 = -2 * c * n, a2 = (1 - al) * n;
  b0 *= n; b1 *= n; b2 *= n;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const s = x[i], y = b0 * s + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = s; y2 = y1; y1 = Math.abs(y) < 1e-20 ? 0 : y;
    x[i] = y;
  }
  return x;
}

function peakOf(x) {
  let p = 0;
  for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; }
  return p;
}

function normalize(x, target) {
  const p = peakOf(x);
  if (p > 1e-9) { const g = target / p; for (let i = 0; i < x.length; i++) x[i] *= g; }
  return x;
}

function fades(x, inN, outN) {
  inN = Math.min(inN, x.length >> 2); outN = Math.min(outN, x.length >> 1);
  for (let i = 0; i < inN; i++) x[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / inN);
  for (let i = 0; i < outN; i++) x[x.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / outN);
  return x;
}

/* ---------------------------------------------------------------- KIT */

export function makeKit(sr) {
  const buf = s => new Float32Array(Math.round(s * sr));
  const noise = (s, seed) => { const r = rng(seed), x = buf(s); for (let i = 0; i < x.length; i++) x[i] = r() * 2 - 1; return x; };
  const env = (x, fn) => { for (let i = 0; i < x.length; i++) x[i] *= fn(i / sr); return x; };
  const add = (x, y, g = 1, at = 0) => { const o = Math.round(at * sr); for (let i = 0; i < y.length && i + o < x.length; i++) x[i + o] += y[i] * g; return x; };
  // Mättnad med lite asymmetri: ger både jämna och udda övertoner, så basen hörs i en mobilhögtalare.
  const drive = (x, g, asym = 0) => { const o = Math.tanh(asym); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * g + asym) - o; return x; };
  const sweep = (s, f0, f1, tau, amp, ph0 = 0) => {
    const x = buf(s); let ph = ph0;
    for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] = Math.sin(ph) * amp(t); ph += TAU * (f1 + (f0 - f1) * Math.exp(-t / tau)) / sr; }
    return x;
  };
  // Lyfter övertonerna till registret 200-2000 Hz där små högtalare faktiskt låter.
  const reach = (x, g, d) => {
    const h = x.slice();
    for (let i = 0; i < h.length; i++) h[i] = Math.tanh(h[i] * d + 0.5) - 0.4621;
    biquad(h, sr, 'hp', 190); biquad(h, sr, 'lp', 2200);
    return add(x, h, g);
  };
  const done = (x, level, inS = 0.0003, outS = 0.02) => {
    biquad(x, sr, 'hp', 25);
    fades(x, Math.round(inS * sr), Math.round(outS * sr));
    return normalize(x, level);
  };
  const metal = (s, base, seed) => {
    const x = buf(s), r = rng(seed);
    for (const m of [2, 3, 4.16, 5.43, 6.79, 8.21]) {
      let ph = r(); const d = base * m / sr;
      for (let i = 0; i < x.length; i++) { x[i] += ph < 0.5 ? 0.17 : -0.17; ph += d; if (ph >= 1) ph -= 1; }
    }
    return x;
  };

  const kick = () => {
    const x = sweep(0.62, 230, 50, 0.028, t => Math.exp(-t / 0.2));
    drive(x, 2.6, 0.35);
    add(x, sweep(0.12, 420, 120, 0.02, t => Math.exp(-t / 0.028)), 0.45);
    add(x, env(biquad(noise(0.02, 11), sr, 'bp', 3200, 0.8), t => Math.exp(-t / 0.003)), 0.9);
    reach(x, 3.5, 4);
    return done(drive(x, 1.7), 0.97);
  };
  const snare = () => {
    const x = sweep(0.34, 330, 188, 0.012, t => Math.exp(-t / 0.075));
    add(x, sweep(0.2, 520, 342, 0.01, t => Math.exp(-t / 0.045)), 0.5);
    const n = noise(0.34, 21), crack = noise(0.05, 22);
    biquad(n, sr, 'hp', 1400);
    add(x, env(n, t => 0.75 * Math.exp(-t / 0.075) + 0.12 * Math.exp(-t / 0.18)), 0.85);
    add(x, env(biquad(crack, sr, 'bp', 2600, 0.7), t => Math.exp(-t / 0.008)), 1.3);
    return done(drive(x, 1.9, 0.1), 0.95);
  };
  const clap = () => {
    const x = buf(0.36), taps = [0, 0.0105, 0.0215, 0.033];
    taps.forEach((at, k) => {
      const last = k === 3, n = noise(last ? 0.32 : 0.012, 31 + k);
      add(x, env(n, last ? t => Math.exp(-t / 0.045) + 0.16 * Math.exp(-t / 0.13) : t => Math.exp(-t / 0.0035)), last ? 1 : 0.85 + 0.05 * k, at);
    });
    const body = x.slice();
    biquad(body, sr, 'bp', 1150, 1.3); biquad(x, sr, 'hp', 900); biquad(x, sr, 'lp', 9000);
    add(x, body, 1.6);
    return done(drive(normalize(x, 1), 2), 0.75);
  };
  const hat = (s, tau, seed, base) => {
    const x = metal(s, base, seed);
    add(x, noise(s, seed + 1), 0.55);
    biquad(x, sr, 'hp', 6500); biquad(x, sr, 'hp', 5000);
    env(x, t => 0.75 * Math.exp(-t / tau) + 0.45 * Math.exp(-t / 0.004));
    return done(drive(normalize(x, 1), 1.6), 0.72, 0.0002, s * 0.25);
  };
  const perc = () => { // conga
    const x = sweep(0.3, 470, 318, 0.014, t => Math.exp(-t / 0.075));
    add(x, sweep(0.12, 900, 742, 0.01, t => Math.exp(-t / 0.028)), 0.4);
    add(x, env(biquad(noise(0.03, 51), sr, 'bp', 2400, 1), t => Math.exp(-t / 0.005)), 0.9);
    return done(drive(x, 1.8, 0.15), 0.9);
  };
  const tom = () => {
    const x = sweep(0.5, 210, 104, 0.05, t => Math.exp(-t / 0.15));
    add(x, sweep(0.3, 330, 172, 0.04, t => Math.exp(-t / 0.07)), 0.35);
    add(x, env(biquad(noise(0.04, 61), sr, 'bp', 1800, 0.8), t => Math.exp(-t / 0.007)), 0.7);
    drive(x, 2.2, 0.25);
    reach(x, 0.9, 4);
    return done(drive(x, 1.5), 0.95);
  };
  const rim = () => {
    const x = sweep(0.1, 1900, 1720, 0.004, t => Math.exp(-t / 0.014));
    add(x, sweep(0.1, 620, 505, 0.006, t => Math.exp(-t / 0.02)), 0.8);
    add(x, env(biquad(noise(0.01, 71), sr, 'hp', 3000), t => Math.exp(-t / 0.0015)), 0.6);
    return done(drive(x, 2), 0.9);
  };
  const shaker = () => {
    const x = noise(0.15, 81);
    biquad(x, sr, 'hp', 4200); biquad(x, sr, 'bp', 7200, 0.6);
    env(x, t => (t < 0.022 ? Math.pow(t / 0.022, 1.6) : Math.exp(-(t - 0.022) / 0.028)) + 0.35 * Math.exp(-Math.pow((t - 0.075) / 0.012, 2)));
    return done(x, 0.72, 0.001);
  };
  const fx = () => { // fallande laser med luftsvans
    const n = buf(0.85), r = rng(91); let ph = 0, lp = 0;
    for (let i = 0; i < n.length; i++) {
      const t = i / sr, f = 90 + 2600 * Math.exp(-t / 0.11);
      ph += TAU * f * (1 + 0.012 * Math.sin(TAU * 27 * t)) / sr;
      lp += (r() * 2 - 1 - lp) * clamp(f * 4 / sr, 0.02, 0.9);
      n[i] = (Math.sin(ph) + 0.4 * Math.sin(2 * ph + 0.6)) * Math.exp(-t / 0.2) + lp * 0.7 * Math.exp(-t / 0.24);
    }
    return done(drive(n, 1.8, 0.1), 0.88, 0.0005, 0.1);
  };
  const bass = () => { // 808 i C2: ren grundton + mättnad, tonhöjden är stabil efter 40 ms
    const C2 = 65.406;
    const x = sweep(1.35, 190, C2, 0.009, t => Math.min(1, Math.exp(-(t - 0.12) / 0.5)));
    drive(x, 3.2, 0.42);
    reach(x, 4.5, 5);
    biquad(x, sr, 'lp', 2500);
    add(x, env(biquad(noise(0.015, 101), sr, 'bp', 1500, 0.8), t => Math.exp(-t / 0.003)), 0.35);
    return done(drive(x, 1.6), 0.95, 0.0005, 0.12);
  };
  const stab = () => { // grundton + kvint + oktav: passar både dur och moll
    const s = 0.55, x = buf(s), r = rng(111);
    for (const [f, g] of [[130.813, 0.9], [196, 0.7], [261.626, 0.9], [523.251, 0.4]]) for (const c of [-7, 1, 8]) {
      let ph = r(); const d = f * Math.pow(2, c / 1200) / sr;
      for (let i = 0; i < x.length; i++) {
        let v = 2 * ph - 1; // polyBLEP mot vikning
        if (ph < d) { const u = ph / d; v -= u + u - u * u - 1; } else if (ph > 1 - d) { const u = (ph - 1) / d; v -= u * u + u + u + 1; }
        x[i] += v * g * 0.25; ph += d; if (ph >= 1) ph -= 1;
      }
    }
    let a = 0, b = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / sr, k = 1 - Math.exp(-TAU * Math.min(700 + 6500 * Math.exp(-t / 0.07), sr * 0.4) / sr);
      a += (x[i] - a) * k; b += (a - b) * k;
      x[i] = b * Math.exp(-t / 0.19);
    }
    return done(drive(x, 1.8), 0.88, 0.001, 0.08);
  };

  const data = [kick(), snare(), hat(0.085, 0.02, 41, 548), clap(), hat(0.5, 0.15, 43, 531), perc(), tom(), rim(), shaker(), fx(), bass(), stab()];
  return data.map((d, i) => ({ data: d, name: ROLE_LABELS[ROLES[i]], role: ROLES[i] }));
}

/* ---------------------------------------------------------------- HACKARE */

function makeFFT(n) {
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), rev = new Uint32Array(n), bits = Math.log2(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(TAU * i / n); sin[i] = -Math.sin(TAU * i / n); }
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
  const re = new Float64Array(n), im = new Float64Array(n);
  return (get, power) => {
    for (let i = 0; i < n; i++) { re[rev[i]] = get(i); im[i] = 0; }
    for (let size = 2; size <= n; size <<= 1) {
      const h = size >> 1, st = n / size;
      for (let i = 0; i < n; i += size) for (let j = 0, k = 0; j < h; j++, k += st) {
        const a = i + j, b = a + h, tr = re[b] * cos[k] - im[b] * sin[k], ti = re[b] * sin[k] + im[b] * cos[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    for (let i = 0; i <= n / 2; i++) power[i] = re[i] * re[i] + im[i] * im[i];
  };
}

function quantile(arr, q) {
  if (!arr.length) return 0;
  const s = Float64Array.from(arr).sort();
  return s[clamp(Math.floor(q * s.length), 0, s.length - 1)];
}

// Tar bort trasiga värden, likspänning och muller.
function clean(data, sr) {
  const x = new Float32Array(data.length);
  let m = 0;
  for (let i = 0; i < x.length; i++) { const v = data[i]; x[i] = Number.isFinite(v) ? clamp(v, -4, 4) : 0; m += x[i]; }
  m /= x.length || 1;
  for (let i = 0; i < x.length; i++) x[i] -= m;
  return biquad(x, sr, 'hp', 32);
}

function rmsEnv(x, hop) {
  const e = new Float32Array(Math.floor(x.length / hop));
  for (let k = 0; k < e.length; k++) { let s = 0; for (let i = k * hop, z = i + hop; i < z; i++) s += x[i] * x[i]; e[k] = Math.sqrt(s / hop); }
  return e;
}

const FLOOR = 0.0012; // under detta (ca -58 dBFS i kort RMS) räknas det som tystnad

function findOnsets(x, sr) {
  const N = 1 << Math.round(Math.log2(sr * 0.0213)), hop = Math.round(sr * 0.005);
  const lo = biquad(x.slice(), sr, 'hp', 90), hi = biquad(x.slice(), sr, 'hp', 2500);
  const eLo = rmsEnv(lo, hop), eHi = rmsEnv(hi, hop), F = eLo.length;
  if (F < 6) return null;
  const nLo = Math.max(quantile(eLo, 0.2), 1e-5), nHi = Math.max(quantile(eHi, 0.2), 1e-5);
  let top = 0;
  for (let i = 0; i < F; i++) if (eLo[i] > top) top = eLo[i];
  if (top < FLOOR) return null;

  // Bandvis log-energi relativt rummets eget brus, sedan positiv förändring.
  const B = 20, edges = [], fft = makeFFT(N), pw = new Float64Array(N / 2 + 1), win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(TAU * (i + 0.5) / N);
  const fTop = Math.min(15000, sr * 0.46);
  for (let b = 0, prev = Math.max(1, Math.round(80 * N / sr)); b <= B; b++) {
    const e = Math.max(prev + (b ? 1 : 0), Math.round(80 * Math.pow(fTop / 80, b / B) * N / sr));
    edges.push(e); prev = e;
  }
  const bands = Array.from({ length: B }, () => new Float32Array(F));
  for (let k = 0; k < F; k++) {
    const o = k * hop + (hop >> 1) - (N >> 1);
    fft(i => { const j = o + i; return j >= 0 && j < lo.length ? lo[j] * win[i] : 0; }, pw);
    for (let b = 0; b < B; b++) { let s = 0; for (let j = edges[b]; j < edges[b + 1]; j++) s += pw[j]; bands[b][k] = s / (edges[b + 1] - edges[b]); }
  }
  const flux = new Float32Array(F);
  for (const e of bands) {
    const loud = quantile(e, 0.98), nz = Math.max(Math.min(quantile(e, 0.25), loud / 25), 1e-9);
    for (let k = 0; k < F; k++) e[k] = Math.log1p(e[k] / (5 * nz));
    flux[0] += e[0] / B;
  }
  // Jämför även med grannbanden, så att vibrato och glid i en röst inte räknas som nya slag.
  for (let b = 0; b < B; b++) {
    const e = bands[b], dn = bands[Math.max(0, b - 1)], up = bands[Math.min(B - 1, b + 1)];
    for (let k = 3; k < F; k++) {
      const d = e[k] - Math.max(e[k - 3], dn[k - 3], up[k - 3], 0.9 * e[k - 2]);
      if (d > 0) flux[k] += d / B;
    }
  }
  const base = quantile(flux, 0.5), fMax = quantile(flux, 0.998), out = [];
  const gap = Math.round(0.075 * sr / hop), R = Math.round(0.4 * sr / hop);
  for (let k = 0; k < F; k++) {
    const f = flux[k];
    if (f < 0.16 + base) continue;
    let isMax = true, sum = 0, n = 0;
    for (let j = Math.max(0, k - 5); j <= Math.min(F - 1, k + 5) && isMax; j++) if (flux[j] > f || (flux[j] === f && j < k)) isMax = false;
    if (!isMax) continue;
    for (let j = Math.max(0, k - R); j < Math.min(F, k + R); j++) { sum += flux[j]; n++; }
    if (f < 1.7 * sum / n + 0.06 * fMax) continue;
    // Nivån måste verkligen kliva upp, både mot rummet och mot det som nyss klingade.
    let post = 0, postH = 0, pre = Infinity, preH = Infinity;
    for (let j = Math.max(0, k - 1); j <= Math.min(F - 1, k + 9); j++) { post = Math.max(post, eLo[j]); postH = Math.max(postH, eHi[j]); }
    for (let j = Math.max(0, k - 8); j <= k - 1; j++) { pre = Math.min(pre, eLo[j]); preH = Math.min(preH, eHi[j]); }
    if (pre === Infinity) { pre = nLo; preH = nHi; }
    const okLo = post > 2.8 * nLo && post > 1.7 * pre && post > FLOOR;
    const okHi = postH > 2.8 * nHi && postH > 1.9 * preH && postH > FLOOR * 0.6;
    if (!okLo && !okHi) continue;
    if (post < 0.035 * top) continue;
    const last = out[out.length - 1];
    if (last && k - last.k < gap) { if (post > 3 * last.post) out[out.length - 1] = { k, post }; continue; }
    out.push({ k, post });
  }
  return { onsets: out, hop, lo, nLo };
}

function features(x, sr, noisePow) {
  const N = 2048, fft = makeFFT(N), pw = new Float64Array(N / 2 + 1), sum = new Float64Array(N / 2 + 1);
  const len = Math.min(x.length, Math.round(sr * 0.35));
  let frames = 0;
  for (let o = -N / 4; o < len && frames < 24; o += N / 2, frames++) {
    fft(i => { const j = o + i; return j >= 0 && j < x.length ? x[j] * (0.5 - 0.5 * Math.cos(TAU * i / N)) : 0; }, pw);
    for (let i = 0; i <= N / 2; i++) sum[i] += pw[i];
  }
  let tot = 1e-12, low = 0, high = 0, cent = 0;
  const hz = sr / N, i0 = Math.ceil(40 / hz), i1 = Math.floor(Math.min(16000, sr * 0.46) / hz);
  for (let i = i0; i <= i1; i++) {
    const p = Math.max(0, sum[i] - (noisePow ? noisePow * frames : 0)), f = i * hz;
    sum[i] = p; tot += p;
    if (f < 250) low += p;
    if (f > 4000) high += p;
    cent += p * Math.log2(f);
  }
  // Brusighet: hur brett energin är utspridd inom varje oktav (ton = några få toppar).
  let flat = 0, wsum = 1e-12;
  for (let f = 125; f < i1 * hz; f *= 2) {
    const a = Math.floor(f / hz), b = Math.min(i1, Math.floor(2 * f / hz));
    if (b - a < 4) continue;
    let s = 0, l = 0;
    for (let i = a; i < b; i++) { s += sum[i]; l += Math.log(sum[i] + tot * 1e-9); }
    flat += s * Math.min(1, Math.exp(l / (b - a)) / (s / (b - a) + tot * 1e-9) / 0.56); wsum += s;
  }
  const hop = Math.max(1, Math.round(sr * 0.004)), e = rmsEnv(x, hop);
  let pi = 0;
  for (let i = 0; i < e.length; i++) if (e[i] > e[pi]) pi = i;
  let last = pi;
  for (let i = pi; i < e.length; i++) if (e[i] > e[pi] * 0.12) last = i;
  return {
    low: clamp(low / tot, 0, 1), high: clamp(high / tot, 0, 1), noisy: clamp(flat / wsum, 0, 1),
    decay: (last - pi + 1) * hop / sr,
    bright: clamp((cent / tot - 6.3) / 7.1, 0, 1), // log-tyngdpunkt, 0 = 80 Hz, 1 = 11 kHz
    attack: pi * hop / sr
  };
}

// Målbild per roll: ljushet, brusighet, utklang (s), hur viktig rollen är för ett beat.
const PROTO = {
  kick: [0.16, 0.3, 0.13, 0.3], snare: [0.6, 0.75, 0.16, 0.26], hat: [0.95, 0.75, 0.05, 0.24],
  clap: [0.68, 0.85, 0.09, 0.14], openhat: [0.93, 0.6, 0.35, 0.06], perc: [0.5, 0.4, 0.1, 0.12],
  tom: [0.27, 0.25, 0.24, 0.08], rim: [0.6, 0.45, 0.035, 0.08], shaker: [0.88, 0.8, 0.13, 0.08],
  fx: [0.62, 0.45, 0.8, 0], bass: [0.2, 0.08, 0.6, 0], stab: [0.45, 0.12, 0.45, 0.04]
};
const logDecay = d => Math.log2(clamp(d, 0.02, 1.5) / 0.02) / 6.2;

function roleCost(f, rank, role) {
  const [b, n, d, need] = PROTO[role];
  // Rangordningen inom inspelningen drar lite: den mörkaste blir gärna kick, den ljusaste hihat.
  const bright = f.bright * 0.8 + rank * 0.2;
  let c = 2.4 * Math.abs(bright - b) + 0.7 * Math.abs(f.noisy - n) + 1.1 * Math.abs(logDecay(f.decay) - logDecay(d)) - need;
  if (f.attack > 0.05 && role !== 'fx' && role !== 'stab' && role !== 'bass' && role !== 'shaker') c += 0.5;
  if (f.decay > 0.4 && (role === 'kick' || role === 'hat' || role === 'rim')) c += 0.5;
  // Byt inte ut kitets bas mot något utan ton, eller virvel och hihat mot en dov duns.
  if (role === 'bass' && (f.noisy > 0.35 || f.decay < 0.2 || f.bright > 0.4)) c += 1.2;
  if (role === 'stab' && (f.noisy > 0.5 || f.decay < 0.12)) c += 0.6;
  if (f.low > 0.6 && ['snare', 'clap', 'hat', 'openhat', 'shaker'].includes(role)) c += 0.8;
  return c;
}

// Bästa totala fördelningen med unika roller (dynamisk programmering över delmängder).
function assignRoles(hits) {
  const n = hits.length, order = hits.map((h, i) => i).sort((a, b) => hits[a].f.bright - hits[b].f.bright);
  const rank = []; order.forEach((h, i) => { rank[h] = n > 1 ? i / (n - 1) : hits[h].f.bright; });
  const full = (1 << n) - 1;
  let best = new Array(full + 1).fill(null); best[0] = { c: 0, m: [] };
  for (const role of ROLES) {
    const next = best.slice();
    for (let mask = 0; mask <= full; mask++) {
      if (!best[mask]) continue;
      for (let h = 0; h < n; h++) {
        if (mask & (1 << h)) continue;
        const c = best[mask].c + roleCost(hits[h].f, rank[h], role), t = mask | (1 << h);
        if (!next[t] || c < next[t].c) next[t] = { c, m: [...best[mask].m, [h, role]] };
      }
    }
    best = next;
  }
  for (const [h, role] of best[full].m) hits[h].role = role;
}

const distance = (a, b) => Math.hypot(2 * (a.bright - b.bright), 0.35 * (a.noisy - b.noisy), 0.8 * (logDecay(a.decay) - logDecay(b.decay)), 0.8 * (a.low - b.low));

// Jämnar ut nivån: spetsiga anslag trycks ihop lite så att de låter lika feta som kitet.
function punch(x, sr) {
  normalize(x, 1);
  const e = rmsEnv(x, Math.max(1, Math.round(sr * 0.01)));
  let r = 0;
  for (let i = 0; i < e.length; i++) if (e[i] > r) r = e[i];
  const g = clamp(0.5 / (r + 1e-6), 1, 2.2);
  if (g > 1.02) for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * g);
  return normalize(x, 0.92);
}

export function chop(data, sr, max = 8) {
  max = Math.min(max | 0, ROLES.length);
  if (!data || data.length < sr * 0.04 || max < 1) return [];
  const x = clean(data, sr), det = findOnsets(x, sr);
  if (!det || !det.onsets.length) return [];
  const { onsets, hop, lo } = det, ms = Math.max(1, Math.round(sr / 1000));
  // Toppvärde per millisekund för exakt klippning.
  const E = new Float32Array(Math.ceil(lo.length / ms));
  for (let i = 0; i < lo.length; i++) { const a = Math.abs(lo[i]), k = (i / ms) | 0; if (a > E[k]) E[k] = a; }
  const nPk = quantile(E, 0.2);
  let hits = [];
  for (const { k } of onsets) {
    const c = Math.round((k + 0.5) * hop / ms);
    let p = clamp(c - 12, 0, E.length - 1);
    for (let j = p; j < Math.min(E.length, c + 50); j++) if (E[j] > E[p]) p = j;
    const P = E[p], thr = Math.max(0.045 * P, 1.9 * nPk), stop = Math.max(0, c - 45);
    // Gå bakåt från toppen till tystnad; klingar något redan, ta dalen precis före.
    let s = -1, valley = Math.min(p, c), calm = 0;
    for (let j = p; j >= stop; j--) {
      if (E[j] < E[valley]) valley = j;
      // 8 ms i rad måste vara tysta, annars lurar pausen mellan två stämbandsslag i en röst.
      if (E[j] < thr) { if (++calm === 8 || j === 0) { s = j + calm - 1; break; } } else calm = 0;
    }
    if (s < 0) {
      if (c < 14 && E[0] >= thr) s = 0; // inspelningen börjar mitt i slaget
      else { s = valley; for (let j = p; j > valley; j--) if (E[j] < 1.7 * E[valley] + 0.03 * P) { s = j; break; } }
    }
    s = Math.max(0, s - 2);
    const prev = hits[hits.length - 1];
    if (prev && s - prev.s < 60) { if (P > prev.P * 3) hits.pop(); else continue; }
    hits.push({ s, p, P });
  }
  const loud = hits.reduce((m, h) => Math.max(m, h.P), 0);
  hits = hits.map((h, i) => {
    const lim = Math.min(E.length, h.s + 1500, i + 1 < hits.length ? hits[i + 1].s - 1 : Infinity);
    const thr = Math.max(0.018 * h.P, 1.7 * nPk);
    let end = lim, quiet = 0;
    for (let j = h.p + 1; j < lim; j++) { if (E[j] < thr) { if (++quiet >= 45) { end = j - 25; break; } } else quiet = 0; }
    const a = h.s * ms, b = Math.min(x.length, Math.max(end, Math.min(lim, h.s + 45)) * ms);
    return { a, b, P: h.P, f: null };
  }).filter(h => h.b - h.a >= 0.03 * sr);
  if (!hits.length) return [];

  // Rummets medelspektrum dras av grovt när ljuden bedöms (Hann-fönster: 3/8 * N * varians).
  const noisePow = 0.375 * 2048 * det.nLo * det.nLo * 0.5;
  for (const h of hits) h.f = features(x.subarray(h.a, h.b), sr, noisePow);

  // Starkast först, därefter det som skiljer sig mest. Högst fyra nästan likadana ljud,
  // så att tio knackningar inte också ersätter hihat och virvel.
  const pick = [], pool = hits.slice().sort((p, q) => q.P - p.P);
  while (pick.length < max && pool.length) {
    let bi = -1, bs = -1;
    pool.forEach((h, i) => {
      const ds = pick.map(q => distance(h.f, q.f));
      if (ds.filter(d => d < 0.16).length >= 4) return;
      const s = Math.pow(h.P / loud, 0.4) * (0.12 + (ds.length ? Math.min(...ds) : 1));
      if (s > bs) { bs = s; bi = i; }
    });
    if (bi < 0) break;
    pick.push(pool.splice(bi, 1)[0]);
  }
  pick.sort((p, q) => p.a - q.a);
  assignRoles(pick);
  return pick.map(h => {
    const d = x.slice(h.a, h.b), dur = d.length / sr;
    fades(d, Math.round(0.001 * sr), Math.round(clamp(dur * 0.25, 0.006, 0.07) * sr));
    punch(d, sr);
    const { low, high, noisy, decay } = h.f;
    return { data: d, start: h.a / sr, dur, features: { low, high, noisy, decay }, role: h.role, strength: clamp(h.P / loud, 0, 1) };
  });
}

export function trimSingle(data, sr) {
  if (!data || data.length < sr * 0.03) return null;
  const x = clean(data, sr), ms = Math.max(1, Math.round(sr / 1000)), e = rmsEnv(biquad(x.slice(), sr, 'hp', 60), ms * 5);
  let top = 0;
  for (let i = 0; i < e.length; i++) if (e[i] > top) top = e[i];
  const nz = quantile(e, 0.15);
  // Bara jämnt, svagt rumsbrus = ingenting inspelat.
  if (top < FLOOR || (top < 0.012 && top < 3 * nz)) return null;
  const thr = nz > top * 0.2 ? top * 0.06 : Math.max(top * 0.03, nz * 2.2);
  let a = 0, b = e.length - 1;
  while (a < b && e[a] < thr) a++;
  while (b > a && e[b] < thr) b--;
  const from = Math.max(0, (a * 5 - 6) * ms), to = Math.min(x.length, ((b + 1) * 5 + 40) * ms);
  if (to - from < 0.02 * sr) return null;
  const d = x.slice(from, to);
  fades(d, Math.round(0.0015 * sr), Math.round(0.02 * sr));
  return normalize(d, 0.92);
}

/* ---------------------------------------------------------------- BEATS */

// Rader i 16-delar. X = accent, x = vanlig, o = mjuk, g = spökslag, ? = kanske (mjuk), ! = kanske (stark), - = paus
const BEATS = {
  trap: {
    name: 'Trap', bpm: 140, swing: [0, 0.06],
    kick: ['X-----x---X---?-', 'X--x------X--!--', 'X------x--X-----', 'X-x-------X--x-?', 'X-----X-----x-?-'],
    snare: ['--------X-------', '--------X-----?-', '--------X------g'],
    clap: ['--------x-------'],
    hat: ['x-o-x-o-x-o-x-o-', 'x-o-xoo-x-o-x-oo', 'xoo-x-o-xoo-xxoo', 'x-oox-o-x-o-xoxo'],
    openhat: ['----------------', '------x---------', '--------------x-', '---!------!-----'],
    bass: 'kick',
    colour: { perc: ['---x-----x---?--', '-----x-----x----'], rim: ['---o--o----o--?-', '-----o----?--o--'], stab: ['x---------------', 'x-----x---------'], fx: ['------------x---'] }, picks: [1, 2]
  },
  house: {
    name: 'House', bpm: 124, swing: [0.08, 0.2],
    kick: ['X---X---X---X---', 'X---X---X---X-?-', 'X---X---X--gX---'],
    snare: ['----------------', '----o-------o--?', '-------g-?----g-'],
    clap: ['----X-------X---', '----X-------X--g'],
    hat: ['o-g-o-g-o-g-o-g-', 'ogx-ogx-ogx-ogx-', 'g-xgg-xgg-xgg-xg'],
    openhat: ['--x---x---x---x-', '--x---x---x---xg'],
    bass: ['--x---x---x--x--', '--xx--x---xx--x-', '---x--x----x--x-', '--x--x----x--x-?'],
    colour: { shaker: ['ogxogogxogxogogx', 'o-oxo-oxo-oxo-ox'], stab: ['x--x--x---x--x--', '---x--x----x----', 'x--x----x-x-----'], perc: ['---o--x----o-?x-', '-o-x-----o-x--o-'], rim: ['--o--o--o--o--?-'] }, picks: [2, 3]
  },
  boombap: {
    name: 'Boom bap', bpm: 90, swing: [0.28, 0.42],
    kick: ['X------x--X-----', 'X-x----x--x-----', 'X--x---?-xX---?-', 'X-----x--xx-----'],
    snare: ['----X-------X---', '----X--g----X--g', '----X--g-g--X---', '----X----g--X-g-'],
    clap: ['----------------', '------------o---'],
    hat: ['x-o-x-o-x-o-x-o-', 'x-ogx-o-x-ogx-o-', 'x-o-x-oox-o-x-?-'],
    openhat: ['----------------', '------x---------', '--------------x-'],
    bass: ['x------x--x-----', 'x--o---x--x--o--', 'x-----x--x----o-'],
    colour: { stab: ['x--------x------', '------x-------x-'], perc: ['---o------o--?--'], shaker: ['--o---o---o---o-'], rim: ['-------o--?-----'] }, picks: [1, 2]
  },
  drill: {
    name: 'Drill', bpm: 142, swing: [0, 0.08],
    kick: ['X--x------X-----', 'X-----x---x--x--', 'X--X-------x----', 'X------x---X--?-'],
    snare: ['--------X-----x-', '--------X--x----', '------x-----X---', '--------X--g--x-'],
    clap: ['--------o-------', '----------------'],
    hat: ['x--x--x-x--x--x-', 'x--x--xox--x--xo', 'x-ox--x-xoox--x-', 'x--xoox-x--x-xoo'],
    openhat: ['----------------', '-----x----------', '-------------x--'],
    bass: ['X--x--x---x-----', 'X-----x---x--x--', 'X--x-------x--x-'],
    colour: { rim: ['--o--o----o--o--', '---o-----o---o--'], perc: ['-----x-------x--', '--?--x---x------'], stab: ['x-----x---------'], fx: ['----------x-----'] }, picks: [1, 2]
  },
  reggaeton: {
    name: 'Reggaeton', bpm: 94, swing: [0, 0.1],
    kick: ['X---X---X---X---', 'X---x---X---x-?-', 'X---X---X---X--g'],
    snare: ['---X--X----X--X-', '---x--X----x--X-', '---X--X----X--Xg'],
    clap: ['----------------', '------o-------o-'],
    hat: ['x-o-x-o-x-o-x-o-', 'o-x-o-x-o-x-o-x-', 'xgogxgogxgogxgog'],
    openhat: ['----------------', '--------------x-', '--x-------x-----'],
    bass: ['X--x--x-X--x--x-', 'X-----x-X-----x-', 'X--x----X--x--x-'],
    colour: { perc: ['--x--x----x--x-?', 'x--o--x--o--x-o-'], rim: ['---o--o----o--o-'], shaker: ['ogogogogogogogog'], stab: ['x--x--x---------', '------x-------x-'], tom: ['-------------xxx'] }, picks: [1, 3]
  },
  lofi: {
    name: 'Lo-fi', bpm: 78, swing: [0.34, 0.5],
    kick: ['X------o--x-----', 'X--o------x--o--', 'X-------x-o-----', 'X------x-ox---?-'],
    snare: ['----X-------X---', '----X--g----X---', '----X----g--X--g'],
    clap: ['----------------'],
    hat: ['o-g-o-g-o-g-o-g-', 'o-ogo-g-o-ogo-g-', 'g-o-g-o-g-o-g-og'],
    openhat: ['----------------', '--------------o-', '------g---------'],
    bass: ['x---------o-----', 'x------o--x-----', 'x--o------x-----'],
    colour: { rim: ['----o-------o---', '-------o-----o--'], stab: ['x---------------', 'x---------o-----', '--x-------x-----'], shaker: ['--o---o---o---o-'], perc: ['---o---------o--'] }, picks: [2, 3]
  },
  jungle: {
    name: 'Jungle', bpm: 168, swing: [0, 0.1],
    kick: ['X-x-------x-----', 'X-X-------xx----', 'X-------?-X--x--', 'X-x----?--X-----'],
    snare: ['----X--g-g--X---', '----X--g-x--X--g', '----X--x-g----X-', '-g--X--g-g-gX-g-'],
    clap: ['----------------', '------------o---'],
    hat: ['x-o-x-o-x-o-x-o-', 'x-xox-xox-xox-xo', 'xoo-xoo-xoo-xoo-'],
    openhat: ['----------------', '----------x-----', '--------------x-'],
    bass: ['X-----------x---', 'X--------x------', 'X-----x---x-----'],
    colour: { perc: ['---x--x--x----x-', '-o--o--x--o--o-x'], rim: ['--o--o-o--o--o-?'], shaker: ['ogxgogxgogxgogxg'], stab: ['x--x------------', '------x--x------'], tom: ['-----------x-xx-'] }, picks: [1, 2]
  },
  baile: {
    name: 'Baile funk', bpm: 130, swing: [0, 0.08],
    kick: ['X--x--X---x-----', 'X-----X---X---?-', 'X--X--x---X-----'],
    snare: ['----X--X----X-X-', '---X--X-----X-x-', '----X--x--?-X---'],
    clap: ['----------------', '------------X---'],
    hat: ['--x---x---x---x-', 'o-x-o-x-o-x-o-x-'],
    openhat: ['----------------', '--------------x-'],
    bass: ['X--x--x---x-----', 'X-----x---x-----'],
    colour: { tom: ['x--x--x-x-x-----', '--x--x----x-x-xx'], perc: ['x-xx-xx-x-xx-x--', '--x--x-x--x--x-x'], stab: ['---x--x---------', 'x---------x-----'], rim: ['--o-o--o-o--o-o-'] }, picks: [2, 3]
  }
};

export const STYLES = Object.entries(BEATS).map(([id, b]) => ({ id, name: b.name, bpm: b.bpm }));

const VEL = { X: 0.96, x: 0.76, o: 0.5, g: 0.24 };
// Mixbalans för kitets egna ljud, så att metall inte skär sönder i en mobilhögtalare.
export const MIX = { kick: 1, snare: 0.95, hat: 0.7, clap: 0.8, openhat: 0.62, perc: 0.72, tom: 0.8, rim: 0.66, shaker: 0.55, fx: 0.55, bass: 0.9, stab: 0.62 };

// Rytmer för användarens egna ljud: [steg, ...], första steget är accenten.
const MOTIFS = {
  busy: [[0, 3, 6, 10, 12], [2, 5, 7, 10, 13], [3, 6, 9, 11, 14], [0, 3, 7, 10, 14], [2, 3, 6, 10, 11, 14], [1, 3, 6, 9, 11, 14], [6, 7, 10, 13, 15]],
  mid: [[3, 6, 11], [2, 7, 10], [6, 9, 14], [0, 6, 11], [3, 10, 13], [7, 10, 15], [2, 5, 13], [1, 6, 11, 14]],
  long: [[0, 10], [0, 6], [2, 10], [3, 11], [14, 6], [6, 11], [10, 3], [0, 6, 12]],
  tick: [[2, 6, 10, 14], [0, 2, 3, 6, 8, 10, 11, 14], [1, 3, 5, 7, 9, 11, 13, 15], [2, 3, 6, 7, 10, 11, 14, 15], [0, 3, 6, 8, 11, 14]]
};
const LONG = new Set(['fx', 'stab', 'bass', 'openhat']), TICK = new Set(['hat', 'shaker']);

export function makeBeat(styleId, seed = 1, userRoles = []) {
  const st = BEATS[styleId] || BEATS.trap, id = BEATS[styleId] ? styleId : 'trap';
  let mix = seed >>> 0;
  for (const c of id) mix = Math.imul(mix ^ c.charCodeAt(0), 16777619) >>> 0;
  const r = rng(mix), choose = a => a[Math.floor(r() * a.length)];
  const user = new Set((userRoles || []).filter(x => ROLES.includes(x)));
  const P = Object.fromEntries(ROLES.map(x => [x, new Array(16).fill(0)]));

  const parse = row => Array.from(row, ch => {
    if (ch === '-') return 0;
    if (ch === '?') return r() < 0.45 ? 0.42 : 0;
    if (ch === '!') return r() < 0.5 ? 0.78 : 0;
    return VEL[ch];
  });
  const put = (role, row) => { P[role] = parse(row); };

  for (const role of ['kick', 'snare', 'clap', 'hat', 'openhat']) put(role, choose(st[role]));
  if (st.bass === 'kick') P.bass = P.kick.map((v, i) => (v > 0.6 && (i === 0 || r() < 0.85) ? v : 0));
  else put('bass', choose(st.bass));

  // Små personliga drag per seed: extra kick, spökslag på virveln, hihat-fyllning.
  if (r() < 0.4) { const s = choose([3, 7, 9, 11, 14, 15]); if (!P.snare[s] && !P.kick[s]) P.kick[s] = 0.5; }
  if (r() < 0.45 && id !== 'house') { const s = choose([1, 3, 6, 7, 9, 10, 13, 15]); if (!P.snare[s] && P.kick[s] < 0.6) P.snare[s] = 0.2; }
  if (r() < 0.5) { const s = choose([5, 7, 13, 14, 15]); if (!P.hat[s]) P.hat[s] = 0.34; }
  if (r() < 0.25 && !user.has('hat')) { const s = choose([3, 7, 11]); P.hat[s] = 0; }

  // Kryddor från kitet: färre ju fler egna ljud som ska få plats.
  const colours = Object.keys(st.colour).filter(x => !user.has(x)), want = st.picks[0] + Math.floor(r() * (st.picks[1] - st.picks[0] + 1));
  const n = user.size >= 3 ? 0 : Math.max(0, want - user.size);
  for (let i = 0; i < n && colours.length; i++) {
    const role = colours.splice(Math.floor(r() * colours.length), 1)[0];
    put(role, choose(st.colour[role]));
  }

  // Egna ljud tar över huvudrollen när kitet annars skulle ligga ovanpå.
  const back = P.snare.some(v => v > 0.7) ? 'snare' : 'clap';
  if (user.has('clap') && !user.has('snare')) {
    P.clap = P.clap.map((v, i) => Math.max(v, P.snare[i] > 0.6 ? P.snare[i] : 0));
    P.snare = P.snare.map(v => (v > 0.6 ? 0 : v));
  } else if (user.has('snare')) {
    if (back === 'clap') P.snare = P.clap.map((v, i) => Math.max(v, P.snare[i]));
    if (!user.has('clap')) P.clap.fill(0);
    else { // båda egna: dela upp dem, klappen svarar på sista baktakten
      const hits = P.snare.map((v, i) => (v > 0.7 ? i : -1)).filter(i => i >= 0), last = hits[hits.length - 1];
      P.clap.fill(0); P.clap[last] = 0.92; P.clap[(last + choose([2, 3, 14])) % 16] = 0.7;
      if (hits.length > 1) P.snare[last] = 0;
    }
  }
  if (user.has('openhat') || user.has('shaker')) P.hat = P.hat.map((v, i) => (i % 2 && v < 0.6 ? 0 : v));

  // Övriga egna ljud får en egen figur som flätas in där det finns luft.
  const taken = new Array(16).fill(0);
  for (const x of ['kick', 'snare', 'clap']) P[x].forEach((v, i) => { if (v > 0.6) taken[i] += user.has(x) ? 0.8 : 0.5; });
  const solo = [...user].filter(x => !['kick', 'snare', 'clap', 'hat'].includes(x));
  for (let i = solo.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [solo[i], solo[j]] = [solo[j], solo[i]]; }
  for (const role of solo) {
    const kind = LONG.has(role) ? 'long' : TICK.has(role) ? 'tick' : user.size <= 3 ? 'busy' : 'mid';
    let best = null, bs = Infinity;
    for (const m of MOTIFS[kind]) {
      const s = m.reduce((a, i) => a + taken[i], 0) / m.length + r() * 0.75;
      if (s < bs) { bs = s; best = m; }
    }
    P[role].fill(0);
    best.forEach((i, k) => {
      P[role][i] = k === 0 ? 0.98 : kind === 'tick' ? (i % 4 === 2 ? 0.85 : 0.55) : i % 2 ? 0.74 : 0.86;
      taken[i] += kind === 'tick' ? 0.15 : 0.7;
    });
    if (kind === 'busy' && r() < 0.6) { const g = (best[best.length - 1] + 1) % 16; if (!P[role][g]) P[role][g] = 0.32; }
  }
  // Kitet lämnar plats i samma ögonblick som ett eget ljud slår.
  if (solo.length) for (const role of ROLES) {
    if (user.has(role) || role === 'kick') continue;
    for (let i = 0; i < 16; i++) if (solo.some(s => P[s][i] > 0.7)) P[role][i] *= role === 'snare' || role === 'clap' ? 0.9 : 0.6;
  }

  const pattern = ROLES.map(role => {
    const mine = user.has(role), top = Math.max(...P[role]);
    const g = mine ? (top > 0 ? (role === 'hat' || role === 'shaker' ? 0.9 : 1) / top : 1) : MIX[role] * (user.size ? 0.88 : 1);
    return P[role].map(v => (v > 0 ? Math.round(clamp(v * g * (0.94 + r() * 0.12), 0.08, 1) * 1000) / 1000 : 0));
  });
  const swing = Math.round((st.swing[0] + r() * (st.swing[1] - st.swing[0])) * 100) / 100;
  const bpm = st.bpm + Math.round((r() - 0.5) * 6);
  return { pattern, bpm, swing };
}
