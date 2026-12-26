// ?v= höjs i index.html och här vid varje ändring, så att webbläsaren aldrig blandar gamla och nya filer
import { TYPES } from './prutt.js?v=10';
import { plate } from './kropp3d.js?v=10';
const $ = q => document.querySelector(q), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const S = { type: 0, b: .5, w: .3, k: .5, c: .5, room: 'Badrum', oct: 48, charge: 0, live: { n: 0, P: 0, u: 0, f: 0 } };
try { const o = JSON.parse(localStorage.getItem('pruttlabbet') || '{}'); for (const n of ['b', 'w', 'k', 'c']) if (o[n] >= 0 && o[n] <= 1) S[n] = o[n]; if (TYPES[o.type]) S.type = o.type; if (['Ute', 'Badrum', 'Hiss', 'Kyrka'].includes(o.room)) S.room = o.room; } catch {}
const save = () => { try { localStorage.setItem('pruttlabbet', JSON.stringify({ type: S.type, b: S.b, w: S.w, k: S.k, c: S.c, room: S.room })); } catch {} };

// ---------- ljud ----------
let ctx, node, band, dry, wet = {}, ready = false;
const say = t => { $('#journal').textContent = t; };
// rummen räknas fram: tidiga studsar plus en svans som mörknar
function room(sec, dark, early, ring) {
  const sr = ctx.sampleRate, n = sec * sr | 0, b = ctx.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const a = b.getChannelData(ch); let l = 0, e = 0;
    for (let i = 0; i < n; i++) { const t = i / n; l += (Math.random() * 2 - 1 - l) * (dark * (1 - t * .8)); a[i] = l * Math.exp(-6.2 * t) * Math.min(1, i / (sr * .004)); }
    for (const [ms, g] of early) { const i = (ms * (1 + ch * .07) / 1000 * sr) | 0; if (i < n) a[i] += g; }
    if (ring) for (let i = 0; i < n; i++) for (const f of ring) a[i] += Math.sin(6.2832 * f * (1 + ch * .004) * i / sr) * .05 * Math.exp(-9 * i / n);
    for (let i = 0; i < n; i++) e += a[i] * a[i]; e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) a[i] *= e;
  }
  const c = ctx.createConvolver(); c.normalize = false; c.buffer = b; return c;
}
const ROOMS = { Ute: [1, 0], Badrum: [.95, .26], Hiss: [.85, .42], Kyrka: [.8, .55] };
async function boot() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  const get = async n => { const r = await fetch(n); if (!r.ok) throw Error(n + ' ' + r.status); return r; };
  const [meta, buf] = await Promise.all([get('fjartar.json?v=10').then(r => r.json()), get('fjartar.bin?v=10').then(r => r.arrayBuffer()), ctx.audioWorklet.addModule('prutt.js?v=10')]);
  node = new AudioWorkletNode(ctx, 'prutt', { numberOfInputs: 0, outputChannelCount: [2] });
  node.port.postMessage({ c: 'bank', meta, buf }, [buf]);
  band = new AudioWorkletNode(ctx, 'band', { numberOfOutputs: 0 });
  const out = ctx.createDynamicsCompressor(); out.threshold.value = -9; out.ratio.value = 9; out.attack.value = .003; out.release.value = .12; out.knee.value = 6;
  const g = ctx.createGain(); g.gain.value = .88;
  dry = ctx.createGain(); node.connect(dry).connect(out); out.connect(g); g.connect(ctx.destination); g.connect(band);
  const defs = { Badrum: room(.75, .75, [[7, .5], [13, .42], [19, .36], [29, .3]]), Hiss: room(.32, .5, [[4, .7], [8, .55], [12, .45], [16, .35]], [172, 344, 517]), Kyrka: room(3.4, .42, [[31, .16], [53, .13]]) };
  for (const [n, c] of Object.entries(defs)) { const a = wet[n] = ctx.createGain(); a.gain.value = 0; node.connect(a).connect(c).connect(out); }
  node.port.onmessage = ({ data: [n, P, u, f] }) => { S.live = { n, P, u, f }; track(); };
  band.port.onmessage = e => tape(e.data);
  ready = true; setRoom(); knobs(); hint();
}
const fine = matchMedia('(pointer: fine)').matches, hint = () => { $('#fire span').textContent = ready ? (fine ? 'Håll in, eller använd mellanslag' : 'Håll in för att bygga tryck') : 'Laddar fjärtar …'; };
hint();
const booted = boot().catch(e => { console.error(e); say('Ljuden gick inte att ladda. Ladda om sidan.'); $('#fire span').textContent = 'Ljuden saknas'; });
const wake = () => { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); };
for (const n of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(n, wake, { capture: true, passive: true });
const send = m => { if (ready) node.port.postMessage(m); };
const knobs = () => send({ c: 'k', k: { b: S.b, w: S.w, k: S.k, c: S.c } });
function setRoom() { if (!ready) return; const [d, w] = ROOMS[S.room], t = ctx.currentTime; dry.gain.setTargetAtTime(d, t, .03); for (const n in wet) wet[n].gain.setTargetAtTime(n === S.room ? w : 0, t, .03); }

// ---------- inspelning av senaste prutten ----------
let clip = null, last = null, quiet = 0;
function tapeOn() { quiet = 0; if (clip || !ready) return; clip = []; band.port.postMessage(true); }
function tape(a) {
  if (!clip) return; clip.push(a); let p = 0; for (let i = 0; i < a.length; i += 3) p = Math.max(p, Math.abs(a[i])); quiet = p < .003 && !S.live.n ? quiet + a.length / 2 / ctx.sampleRate : 0;
  if ((quiet > .45 && !song && !held.size) || clip.length * 2048 / ctx.sampleRate > 90) { band.port.postMessage(false); const c = clip; clip = null; if (c.some(b => b.some(x => Math.abs(x) > .01))) { last = c; $('#share').disabled = false; } }
}
function wav(bl) {
  let n = bl.length * 4096, st = 0; const all = new Float32Array(n); bl.forEach((b, i) => all.set(b, i * 4096));
  while (st < n - 2 && Math.abs(all[st]) < .002) st += 2; while (n > st + 2 && Math.abs(all[n - 1]) < .0015) n -= 2;
  let p = .01; for (let i = st; i < n; i++) p = Math.max(p, Math.abs(all[i])); const g = .95 / p, d = new DataView(new ArrayBuffer(44 + (n - st) * 2)), w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0))), sr = ctx.sampleRate;
  w(0, 'RIFF'); d.setUint32(4, 36 + (n - st) * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, (n - st) * 2, true);
  for (let i = st, o = 44; i < n; i++, o += 2) d.setInt16(o, all[i] * g * 32767, true);
  return new Blob([d], { type: 'audio/wav' });
}
$('#share').onclick = async () => {
  if (!last) return; const f = new File([wav(last)], `prutt-${TYPES[S.type].id}.wav`, { type: 'audio/wav' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); say('Prutten är sparad som ljudfil.');
};

// ---------- journalen ----------
let run = null;
function track() {
  const L = S.live; if (!run || run.done) return;
  if (L.n) { run.t ||= performance.now(); run.f += L.f; run.m++; run.end = performance.now(); run.u = Math.max(run.u, L.u); }
  else if (run.t && performance.now() - run.end > 90) { run.done = true; const s = (run.end - run.t) / 1000, kl = clamp(Math.ceil(s * 1.1 + S.b), 1, 5), R = ['I', 'II', 'III', 'IV', 'V'][kl - 1];
    const D = { 1: ['Knappt en notis', 'Kan skyllas på stolen', 'Hann undan'], 2: ['Fullt frisk', 'Hördes i nästa rum', 'Helt normal lunch'], 3: ['Bör vädras', 'Hunden lämnade rummet', 'Stabil insats'], 4: ['Grannen har ringt', 'Sätet bör bytas', 'Imponerande lungor, fel ände'], 5: ['Journalförs som väder', 'Remiss till sotaren', 'Patienten vägde mindre efteråt'] }[kl];
    say(`${s.toFixed(1).replace('.', ',')} s, ${Math.round(run.f / run.m)} Hz, klass ${R}. ${D[Math.random() * D.length | 0]}.`); }
}

// ---------- sorter, vred, rum ----------
const types = $('#types'), dials = $('#dials');
TYPES.forEach((t, i) => { const b = document.createElement('button'); b.type = 'button'; b.role = 'radio'; b.textContent = t.name; b.onclick = () => { S.type = i; paint(); save(); if (!song && !held.size) go(.38); }; types.append(b); });
const DIAL = { b: 'Bönor', w: 'Fukt', k: 'Knip' }, dial = {};
const arc = (a, b) => { const p = x => [30 + 25 * Math.sin(x), 30 - 25 * Math.cos(x)].map(v => v.toFixed(2)).join(' '); return `M${p(a)}A25 25 0 ${b - a > Math.PI ? 1 : 0} 1 ${p(b)}`; };
for (const id in DIAL) {
  const el = dial[id] = document.createElement('div'); el.className = 'dial'; el.tabIndex = 0; el.setAttribute('role', 'slider'); el.setAttribute('aria-label', DIAL[id]); el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', 100);
  el.innerHTML = `<svg viewBox="0 0 60 60" aria-hidden="true"><path class="tr" d="${arc(-2.35, 2.35)}"/><path class="va"/><circle class="kn" cx="30" cy="30" r="17.5"/><path class="pt" d="M30 24V16"/></svg><span>${DIAL[id]}</span>`;
  let d = null; el.onpointerdown = e => { d = { y: e.clientY, x: e.clientX, v: S[id] }; el.setPointerCapture(e.pointerId); };
  el.onpointermove = e => { if (d) change(id, clamp(d.v + (d.y - e.clientY + (e.clientX - d.x) * .6) / 130)); }; el.onpointerup = el.onpointercancel = () => { d = null; };
  el.onkeydown = e => { const s = { ArrowUp: .05, ArrowRight: .05, ArrowDown: -.05, ArrowLeft: -.05 }[e.key]; if (s) { e.preventDefault(); change(id, clamp(S[id] + s)); } };
  dials.append(el);
}
const rooms = document.createElement('div'); rooms.className = 'rooms'; rooms.setAttribute('role', 'group'); rooms.setAttribute('aria-label', 'Rum'); dials.append(rooms);
for (const n in ROOMS) { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => { S.room = n; setRoom(); paint(); save(); }; rooms.append(b); }
function change(id, v) { S[id] = v; knobs(); paint(); save(); }
function paint() {
  [...types.children].forEach((b, i) => b.setAttribute('aria-checked', i === S.type));
  for (const id in dial) { const a = -2.35 + 4.7 * S[id]; dial[id].querySelector('.va').setAttribute('d', arc(-2.36, a)); dial[id].querySelector('.pt').setAttribute('transform', `rotate(${a * 57.2958} 30 30)`); dial[id].setAttribute('aria-valuenow', Math.round(S[id] * 100)); }
  [...rooms.children].forEach(b => b.setAttribute('aria-pressed', b.textContent === S.room));
}

// ---------- den stora knappen ----------
const fire = $('#fire'); let hold = null;
function go(power) { send({ c: 'go', type: S.type, power }); tapeOn(); run = { t: 0, f: 0, m: 0, u: 0, end: 0 }; }
function down() { if (hold) return; stopSong(); hold = { t: performance.now(), leak: 2900 }; send({ c: 'hold', on: true }); fire.classList.add('ner'); requestAnimationFrame(build); }
function build() {
  if (!hold) return; const t = performance.now() - hold.t; S.charge = clamp(t / 2200); fire.style.setProperty('--c', S.charge); fire.classList.toggle('full', S.charge >= 1);
  if (t > hold.leak) { hold.leak = t + 450 + Math.random() * 1100; send({ c: 'leak', type: S.type, power: Math.random() * .5 }); }
  requestAnimationFrame(build);
}
async function up(fireIt = true) {
  if (!hold) return; const c = clamp((performance.now() - hold.t) / 2200); hold = null; S.charge = 0; fire.style.setProperty('--c', 0); fire.classList.remove('ner', 'full');
  if (!fireIt) return send({ c: 'hold', on: false }); wake(); await booted; if (ready) go(.1 + .9 * Math.pow(c, .8));
  try { navigator.vibrate && navigator.vibrate(c > .6 ? [40, 20, 60, 20, 90] : 30); } catch {}
}
fire.onpointerdown = e => { fire.setPointerCapture(e.pointerId); down(); }; fire.onpointerup = () => up(); fire.onpointercancel = () => up(false); fire.oncontextmenu = e => e.preventDefault();

// ---------- klaviatur ----------
const keys = $('#keys'), held = new Map(), el = {}; const WH = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16], BL = [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6], [13, 8], [15, 9]], NM = ['C', 'Ciss', 'D', 'Diss', 'E', 'F', 'Fiss', 'G', 'Giss', 'A', 'Aiss', 'H'];
for (const [s, c] of [...WH.map(s => [s, 'w']), ...BL.map(([s]) => [s, 's'])]) { const b = el[s] = document.createElement('button'); b.type = 'button'; b.className = c; b.dataset.s = s; b.tabIndex = -1; b.setAttribute('aria-label', NM[s % 12]); if (c === 's') b.style.left = BL.find(x => x[0] === s)[1] * 10 + '%'; keys.append(b); }
// pa: låten vill ha tangenten nu, sen: nästa i tur, ner: du trycker
const lit = (s, on) => el[s] && el[s].classList.toggle('ner', on);
function kOn(id, s) { const h = held.get(id); if (h && h.s === s) return; if (h) kOff(id); const note = S.oct + s; held.set(id, { s, note }); lit(s, true); send({ c: 'on', type: S.type, note, id: 'du' + note }); tapeOn(); }
function kOff(id) { const h = held.get(id); if (!h) return; held.delete(id); if ([...held.values()].some(x => x.note === h.note)) return; lit(h.s, false); send({ c: 'off', note: h.note, id: 'du' + h.note }); }
const hit = e => { const b = document.elementFromPoint(e.clientX, e.clientY); return b && b.parentElement === keys ? +b.dataset.s : null; };
keys.onpointerdown = e => { e.preventDefault(); try { e.target.releasePointerCapture(e.pointerId); } catch {} const s = hit(e); if (s != null) kOn(e.pointerId, s); };
keys.onpointermove = e => { if (!held.has(e.pointerId)) return; const s = hit(e); if (s != null) kOn(e.pointerId, s); };
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => kOff(e.pointerId));
const allOff = () => { for (const id of [...held.keys()]) kOff(id); };

// ---------- låtar (alla fria från upphovsrätt) ----------
const P = s => s.trim().split(/\s+/).map(x => { const [n, b] = x.split(':'); return [+n, +(b || 1)]; });
const SONGS = [
  { n: 'Blinka', bpm: 116, s: P('0 0 7 7 9 9 7:2 5 5 4 4 2 2 0:2 7 7 5 5 4 4 2:2 7 7 5 5 4 4 2:2 0 0 7 7 9 9 7:2 5 5 4 4 2 2 0:3') },
  { n: 'Bjällerklang', bpm: 190, s: P('4 4 4:2 4 4 4:2 4 7 0:1.5 2:.5 4:4 5 5 5:1.5 5:.5 5 4 4 4:.5 4:.5 4 2 2 4 2:2 7:2 4 4 4:2 4 4 4:2 4 7 0:1.5 2:.5 4:4 5 5 5:1.5 5:.5 5 4 4 4:.5 4:.5 7 7 5 2 0:4') },
  { n: 'Glädjen', bpm: 138, s: P('4 4 5 7 7 5 4 2 0 0 2 4 4:1.5 2:.5 2:2 4 4 5 7 7 5 4 2 0 0 2 4 2:1.5 0:.5 0:3') },
  { n: 'Bergakungen', bpm: 150, acc: 1.022, s: P(Array(2).fill('2:.5 4:.5 5:.5 7:.5 9:.5 5:.5 9 8:.5 4:.5 8 7:.5 3:.5 7 2:.5 4:.5 5:.5 7:.5 9:.5 5:.5 9:.5 14:.5 12:.5 9:.5 5:.5 9:.5 12:2').join(' ') + ' 2:3') }];
let song = null;
const bar = $('#songs'), okt = (t, d, l) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'okt'; b.textContent = t; b.setAttribute('aria-label', l); b.onclick = () => { stopSong(); allOff(); S.oct = clamp(S.oct + d, 36, 72); oktav(); }; return b; };
const lo = okt('−', -12, 'En oktav ner'), hi = okt('+', 12, 'En oktav upp'); bar.append(lo);
const oktav = () => { lo.disabled = S.oct <= 36; hi.disabled = S.oct >= 72; }; oktav();
SONGS.forEach((q, i) => { const b = q.el = document.createElement('button'); b.type = 'button'; b.textContent = q.n; b.setAttribute('aria-pressed', false); b.onclick = () => song && song.i === i ? stopSong() : startSong(i); bar.append(b); }); bar.append(hi);
async function startSong(i) {
  stopSong(); wake(); await booted; if (!ready) return; const q = SONGS[i]; let t = ctx.currentTime + .1, spb = 60 / q.bpm; const ev = [];
  for (const [s, b] of q.s) { const d = b * spb, note = S.oct + s; send({ c: 'on', at: t, type: S.type, note }); send({ c: 'off', at: t + d * .84, note }); ev.push([t, t + d * .84, s]); t += d; if (q.acc) spb /= q.acc; }
  song = { i, ev, end: t, timer: setInterval(follow, 20) }; q.el.setAttribute('aria-pressed', true); tapeOn(); follow();
}
function follow() {                                                  // egen klocka, så att lyset inte väntar på 3D-bilden
  if (!song) return; const t = ctx.currentTime - Math.min(.35, ctx.outputLatency || 0); if (t > song.end) return stopSong();
  const now = song.ev.find(([a, b]) => t >= a && t < b), nxt = song.ev.find(([a]) => a > t);
  for (const s in el) { const on = !!now && now[2] === +s; el[s].classList.toggle('pa', on); el[s].classList.toggle('sen', !on && !!nxt && nxt[2] === +s); }
}
function stopSong() { if (!song) return; clearInterval(song.timer); SONGS[song.i].el.setAttribute('aria-pressed', false); song = null; send({ c: 'clear' }); for (const s in el) el[s].classList.remove('pa', 'sen'); }

// ---------- lägen, tangentbord ----------
function mode(m) { $('#app').dataset.mode = m; up(false); if (m === 'prutta') { stopSong(); allOff(); } for (const b of $('#modes').children) b.setAttribute('aria-selected', b.dataset.m === m); }
$('#modes').onclick = e => { const m = e.target.dataset.m; if (m) mode(m); }; mode('prutta');
const KB = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ö: 16 };
addEventListener('keydown', e => { if (e.repeat && (e.code === 'Space' || e.key.toLowerCase() in KB)) return e.preventDefault(); if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.code === 'Space') { e.preventDefault(); down(); } const q = e.key.toLowerCase(); if (q in KB) { kOn('t' + e.code, KB[q]); } });
addEventListener('keyup', e => { if (e.code === 'Space') { e.preventDefault(); up(); } kOff('t' + e.code); });
const quit = () => { up(false); allOff(); stopSong(); }; addEventListener('blur', quit); document.addEventListener('visibilitychange', () => { if (document.hidden) quit(); });
$('#om').onclick = () => $('#kallor').showModal();
$('#kallor').onclick = e => { if (e.target === e.currentTarget || e.target.tagName === 'BUTTON') e.currentTarget.close(); };
paint(); if (!plate($('#cv'), S, { change })) { document.body.classList.add('platt'); import('./body.js?v=10').then(m => m.plate($('#cv'), S, { change })); } // utan WebGL: den tecknade planschen
