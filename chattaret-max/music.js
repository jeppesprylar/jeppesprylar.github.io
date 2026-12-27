import { BEAT, BAR, length } from './scenes.js?v=4';
// Egen låt som skrivs efter kortens ordning. Inga inspelningar, så inget att betala rättigheter för.
const f = (n) => 440 * 2 ** ((n - 69) / 12);
const CH = [[50, 57, 65], [46, 58, 62], [53, 57, 60], [48, 55, 64]];
const HOOK = [74, 77, 81, 77, 74, 77, 81, 84, 81, 0, 79, 77, 76, 0, 74, 72];
const sr = 48000, TAIL = 1, done = new Map();
// Ett kort i taget och sparat till nästa gång: mycket snabbare än hela låten på en gång, framför allt i mobilen.
export async function render(P) {
  let bar = 0; const jobs = P.map((card, ci) => { const j = { card: { ...card, start: 0 }, ci, bar, at: Math.round(card.start * sr) }; bar += card.bars; return j; });
  const n = Math.round(length(P) * sr), L = new Float32Array(n), Rr = new Float32Array(n);
  for (const j of jobs) {
    const k = [j.card.id, j.bar % 4, j.ci % 2, !j.ci].join(); if (!done.has(k)) done.set(k, await part(j.card, j.ci, j.bar));
    const b = done.get(k); [L, Rr].forEach((o, c) => { const x = b.getChannelData(c), m = Math.min(x.length, n - j.at); for (let i = 0; i < m; i++) o[j.at + i] += x[i]; });
  }
  let pk = 0; for (const o of [L, Rr]) for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(o[i]));
  const out = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr });
  [L, Rr].forEach((o, c) => { for (let i = 0; i < n; i++) o[i] = Math.tanh((o[i] * 2.4) / (pk || 1)) * 0.9 * Math.min(1, (n - i) / 2400); out.copyToChannel(o, c); });
  return out;
}
async function part(card, ci, bar) {
  const len = card.bars * BAR + TAIL, c = new OfflineAudioContext(2, Math.ceil(len * sr), sr);
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.12; comp.connect(c.destination);
  const noise = c.createBuffer(1, sr * 2, sr), d = noise.getChannelData(0); let s = 7; for (let i = 0; i < d.length; i++) d[i] = ((s = (s * 16807) % 2147483647) / 1073741823.5) - 1;
  const env = (t, a, dur, dest = comp) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(dest); return g; };
  const osc = (type, freq, t, dur, a, cut, to) => { if (t >= len) return; const o = c.createOscillator(), g = env(t, a, dur); o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + Math.min(dur, 0.12)); if (cut) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.Q.value = 5; q.frequency.setValueAtTime(cut, t); q.frequency.exponentialRampToValueAtTime(Math.max(120, cut * 0.25), t + dur); o.connect(q).connect(g); } else o.connect(g); o.start(t); o.stop(t + dur + 0.02); };
  const nz = (type, freq, t, dur, a, q = 1, to) => { if (t >= len) return; const n = c.createBufferSource(), b = c.createBiquadFilter(), g = to ? c.createGain() : env(t, a, dur); if (to) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.01); g.connect(comp); } n.buffer = noise; n.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(freq, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + dur); n.connect(b).connect(g); n.start(t, (t * 7) % 1.5); n.stop(t + dur + 0.03); };
  const kick = (t, a = 0.95) => osc('sine', 170, t, 0.28, a, 0, 46), clap = (t, a = 0.4) => { nz('bandpass', 1700, t, 0.16, a, 0.9); nz('bandpass', 1300, t + 0.012, 0.1, a * 0.7, 0.9); }, hat = (t, a = 0.13, l = 0.05) => nz('highpass', 8500, t, l, a);
  const stab = (t, ch, l, a, cut) => ch.forEach((n) => { osc('sawtooth', f(n + 12) * 1.004, t, l, a, cut); osc('sawtooth', f(n + 12) * 0.996, t, l, a, cut); });
  {
    const m = card.mood;
    if (ci && m !== 'silence') { nz('highpass', 3500, card.start, 0.7, 0.22); osc('sine', 95, card.start, 0.5, 0.6, 0, 34); }
    for (let b = 0; b < card.bars; b++, bar++) {
      const T = card.start + b * BAR, ch = CH[bar % 4], root = ch[0] - 24 + (ch[0] < 50 ? 12 : 0), big = m === 'full' || m === 'final', last = b === card.bars - 1;
      for (let i = 0; i < 16; i++) {
        const t = T + (i * BEAT) / 4, on = i % 4 === 0, h = HOOK[(i + (bar % 2) * 8) % 16];
        if (big || m === 'intro') { if (on && !(m === 'intro' && b === 0 && i > 0)) kick(t); if (i % 4 === 2) hat(t, 0.2, 0.11); }
        if (big) { if (i % 8 === 4) clap(t); hat(t, 0.06); if (!on) osc('sawtooth', f(root + (i % 8 === 7 ? 12 : 0)), t, 0.13, 0.34, 900); if ([0, 3, 6, 10, 13].includes(i)) stab(t, ch, 0.2, 0.05, 3200); if (h && (m === 'final' || ci % 2)) osc('square', f(h), t, 0.16, 0.085, 4200); if (h && m === 'final') osc('triangle', f(h + 12), t, 0.2, 0.1); }
        if (m === 'intro' && [0, 3, 6, 10, 13].includes(i)) stab(t, ch, 0.18, 0.05, 600 + b * 900 + i * 90);
        if (m === 'light') { if (i === 0 || i === 10) kick(t, 0.8); if (i === 8) clap(t, 0.3); if (i % 2 === 0) { hat(t, 0.08); osc('triangle', f(ch[(i / 2) % 3] + 24), t, 0.25, 0.14); } if (i === 0) osc('triangle', f(root), t, 1.2, 0.4); }
        if (m === 'night') { if (i === 0 || i === 7) kick(t, 0.75); if (i === 8) nz('bandpass', 2200, t, 0.09, 0.3, 2); if (i % 3 === 0) osc('sine', f(ch[(i / 3) % 3 | 0] + 24), t, 0.6, 0.14); if (i === 0) osc('triangle', f(root), t, 1.6, 0.45); if (i % 2) hat(t, 0.05); }
        if (m === 'ghost') { if (i === 0) { osc('triangle', f(root), t, 1.6, 0.4); const o = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(), g = c.createGain(); o.frequency.setValueAtTime(f(b ? 79 : 72), t); o.frequency.linearRampToValueAtTime(f(b ? 71 : 77), t + BAR * 0.9); v.frequency.value = 6.5; vg.gain.value = 16; v.connect(vg).connect(o.frequency); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.15, t + 0.15); g.gain.linearRampToValueAtTime(0, t + BAR); o.connect(g).connect(comp); o.start(t); v.start(t); o.stop(t + BAR); v.stop(t + BAR); } if (i % 8 === 4) nz('bandpass', 2600, t, 0.05, 0.35, 4); if (i === 0 || i === 6) kick(t, 0.6); }
        if (m === 'flat' && b === 0 && on) { kick(t, 0.9); osc('sine', 988, t, 0.11, 0.2); }
        if (m === 'silence' && !last && (i === 4 || i === 5 || i === 12 || i === 13)) nz('bandpass', 5200, t, 0.05, 0.1, 22);
      }
      if (m === 'flat' && b === 1) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 988; g.gain.setValueAtTime(0.13, T); g.gain.setValueAtTime(0.13, T + BAR * 0.8); g.gain.linearRampToValueAtTime(0, T + BAR * 0.95); o.connect(g).connect(comp); o.start(T); o.stop(T + BAR); osc('sine', 60, T, 1.1, 0.8, 0, 32); }
      if (last && (m === 'intro' || m === 'silence' || m === 'ghost' || m === 'flat')) nz('bandpass', 400, T + BAR * 0.35, BAR * 0.62, 0.2, 1.5, 7000);
      if (last && m === 'final') { stab(T + BAR * 0.75, CH[0], 0.5, 0.09, 5000); osc('sine', 110, T + BAR * 0.75, 0.42, 0.8, 0, 40); }
    }
  }
  return c.startRendering();
}
// Egen låt: klipps till videons längd, börjar om ifall den är för kort och tonas ut på slutet.
export const decode = async (file) => new OfflineAudioContext(2, 1, sr).decodeAudioData(await file.arrayBuffer());
export function cutSong(b, from, P) {
  const n = Math.round(length(P) * sr), out = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr }), s = Math.round(from * sr), fin = sr * 0.02, fut = sr * 1.5;
  for (let c = 0; c < 2; c++) { const x = b.getChannelData(Math.min(c, b.numberOfChannels - 1)), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = x[(s + i) % x.length] * Math.min(1, i / fin, (n - i) / fut); out.copyToChannel(o, c); }
  return out;
}
