// Ljus, imma, ljud, vibration och uppläsning.
const lugn = matchMedia('(prefers-reduced-motion: reduce)').matches;
const c = document.getElementById('ljus'), g = c.getContext('2d');
const FARG = [null, [124, 31, 51], [150, 34, 56], [184, 66, 46], [214, 84, 44], [232, 58, 44], [255, 62, 42]];
let farg = [...FARG[1]], mal = FARG[1], W, H, sist = 0, slagT = -9, stilla = false;
const lampor = Array.from({ length: 17 }, (_, i) => ({ x: (i * .618) % 1, y: .06 + ((i * .37) % 1) * .72, r: .05 + ((i * 7) % 5) * .022, f: i * 1.7, k: i % 4 === 0 }));
function matt() { W = c.width = Math.ceil(innerWidth / 2); H = c.height = Math.ceil(innerHeight / 2); if (lugn) rita(0); }
addEventListener('resize', matt);
function rita(t) {
  farg = farg.map((v, i) => v + (mal[i] - v) * (lugn ? 1 : .02));
  g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
  const s = Math.max(W, H), puls = Math.max(0, 1 - (t - slagT) * 2.2);
  for (const l of lampor) {
    const x = (l.x + Math.sin(t * .05 + l.f) * .05) * W, y = (l.y + Math.cos(t * .04 + l.f) * .035) * H, r = l.r * s * (1 + puls * .12);
    const [a, b, d] = l.k ? [farg[0], farg[1] * 1.7 + 26, farg[2] * .8] : farg;
    const al = .2 + .07 * Math.sin(t * .3 + l.f) + puls * .1, q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, `rgba(${a},${b},${d},${al})`); q.addColorStop(.82, `rgba(${a},${b},${d},${al * .8})`); q.addColorStop(1, `rgba(${a},${b},${d},0)`);
    g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
matt();
if (!lugn) requestAnimationFrame(function loop(ms) { requestAnimationFrame(loop); if (stilla || ms - sist < 33) return; sist = ms; rita(ms / 1000); });
export function niva(n) { mal = FARG[n]; document.documentElement.dataset.n = n; if (lugn) rita(0); }
export function varme(v) { document.documentElement.style.setProperty('--varm', v); }
export function frys(v) { stilla = v; if (v) { tyst(); ac?.suspend(); } else ac?.resume(); }

export const val = { ljud: true, vib: true, rost: false };
let ac;
export function vackLjud() { try { ac ??= new AudioContext(); if (!stilla) ac.resume(); } catch { /* ljud saknas */ } }
function ton(f, start, langd, styrka, till = f) {
  if (!val.ljud || !ac || ac.state !== 'running') return;
  const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + start;
  o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(till, t + langd);
  v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(styrka, t + .015); v.gain.exponentialRampToValueAtTime(.0001, t + langd);
  o.connect(v).connect(ac.destination); o.start(t); o.stop(t + langd + .05);
}
export function vibrera(m) { if (val.vib && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(m); }
export function slag() { slagT = performance.now() / 1000; ton(78, 0, .2, .5, 46); ton(66, .22, .22, .32, 40); vibrera([28, 150, 20]); }
export function klang() { ton(220, 0, 2.2, .16); ton(331, .06, 1.9, .08); ton(442, .12, 1.4, .04); vibrera([90, 70, 160]); }
export function rost() { return globalThis.speechSynthesis?.getVoices().find(r => /^sv/i.test(r.lang) && r.localService); }
globalThis.speechSynthesis?.getVoices();
export function las(text) { const r = rost(); if (!r) return false; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.voice = r; u.lang = r.lang; u.rate = .84; u.pitch = .85; speechSynthesis.speak(u); return true; }
export function tyst() { globalThis.speechSynthesis?.cancel(); if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(0); }

// Imma över ett kort som torkas bort med fingret.
export function duk(kort, klart) {
  const d = document.createElement('canvas'), k = Math.min(devicePixelRatio || 1, 2); d.setAttribute('aria-hidden', 'true'); kort.append(d);
  const r = d.getBoundingClientRect(), b = kort.clientWidth, h = kort.clientHeight; d.width = b * k; d.height = h * k;
  const p = d.getContext('2d'); p.scale(k, k);
  const q = p.createLinearGradient(0, 0, b * .4, h); q.addColorStop(0, '#c9a7a0'); q.addColorStop(.55, '#a5706b'); q.addColorStop(1, '#7d3d40'); p.fillStyle = q; p.fillRect(0, 0, b, h);
  for (let i = 0; i < 900; i++) { const x = Math.random() * b, y = Math.random() * h, s = Math.random() ** 4 * 3.6 + .5; p.fillStyle = `rgba(255,236,228,${.08 + Math.random() * .2})`; p.beginPath(); p.arc(x, y, s, 0, 7); p.fill(); if (s > 2) { p.fillStyle = 'rgba(70,18,22,.28)'; p.beginPath(); p.arc(x + .6, y + .9, s * .7, 0, 7); p.fill(); } }
  p.font = 'italic 400 30px Newsreader, serif'; p.textAlign = 'center'; p.fillStyle = 'rgba(48,10,14,.88)'; p.fillText('Torka bort imman', b / 2, h / 2);
  p.globalCompositeOperation = 'destination-out'; p.lineCap = 'round';
  const KX = 10, KY = 12, sett = new Set(); let f = null, fardig = false; const droppar = [];
  const spar = (x, y) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = Math.floor(x / b * KX) + i * .6 | 0, o = Math.floor(y / h * KY) + j * .6 | 0; if (a >= 0 && a < KX && o >= 0 && o < KY) sett.add(a * 100 + o); } };
  const sudda = (x, y) => { const [x0, y0] = f ?? [x, y]; for (const [w, al] of [[64, .35], [46, 1]]) { p.strokeStyle = `rgba(0,0,0,${al})`; p.lineWidth = w; p.beginPath(); p.moveTo(x0, y0); p.lineTo(x + .1, y); p.stroke(); } const n = Math.ceil(Math.hypot(x - x0, y - y0) / 14) || 1; for (let i = 0; i <= n; i++) spar(x0 + (x - x0) * i / n, y0 + (y - y0) * i / n); f = [x, y]; if (!lugn && Math.random() < .06) droppar.push({ x, y: y + 20, v: .3 + Math.random(), l: 50 + Math.random() * 110 }); if (sett.size > KX * KY * .42) bort(); };
  const pos = e => { const o = d.getBoundingClientRect(); return [e.clientX - o.left, e.clientY - o.top]; };
  function bort() { if (fardig) return; fardig = true; d.style.opacity = 0; d.style.pointerEvents = 'none'; setTimeout(() => d.remove(), 700); klart(); }
  d.onpointerdown = e => { d.setPointerCapture(e.pointerId); f = null; sudda(...pos(e)); };
  d.onpointermove = e => { if (f) for (const x of e.getCoalescedEvents?.() ?? [e]) sudda(...pos(x)); };
  d.onpointerup = d.onpointercancel = () => { f = null; };
  (function rinn() { if (fardig || !d.isConnected) return; for (const o of droppar) if (o.l > 0) { p.fillStyle = '#000'; p.beginPath(); p.arc(o.x, o.y, 2.4, 0, 7); p.fill(); o.y += o.v; o.l -= o.v; } requestAnimationFrame(rinn); })();
  return bort;
}
