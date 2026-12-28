/* Klanglabbet – motorn. Ljudgraf, transport, sequencer, loopar, ackord,
   inspelning och lagring. Själva röst-DSP:n ligger i dsp.js.

   mick|demo -> voice -> röstbuss (+ eko, rymd) -> perf 0 -> monitor -> master
   pads, loopar, ackord (+ eget eko, egen rymd) -> perf 1 ----------> master
   Rösten och musiken delar aldrig effekter: i tyst läge är monitorn stängd
   och då finns ingen väg från mikrofonen till högtalaren. */

import { makeKit, chop, trimSingle, STYLES, makeBeat, ROLES, ROLE_LABELS, PAD_COUNT, MIX } from './sampler.js?v=14';
import { KITS, STYLE_KIT, loadKit } from './kits.js?v=14';

const KEY = 'klanglabbet2';
const KIT_SR = 48000;
const STEPS = 16;
const VOICE_FX = ['harm', 'robot', 'body', 'dirt', 'sway', 'pump'];
/* Ekots fyra karaktärer. sec: fast tid, beats: i takt, l/r: styrka på första och andra studsen, pan: bredd, fb: [minst, mest] */
const ECHOS = [
  { sec: 0.105, hp: 240, lp: 6500, l: 2.3, r: 0, pan: 0, fb: [0, 0] },
  { beats: 0.5, hp: 240, lp: 4300, l: 1.3, r: 0.8, pan: 0.3, fb: [0.05, 0.3] },
  { beats: 0.75, hp: 220, lp: 3800, l: 1, r: 1, pan: 0.92, fb: [0.12, 0.45] },
  { beats: 1, hp: 330, lp: 1500, l: 1, r: 0.9, pan: 0.45, fb: [0.32, 0.6] },
];
const PAD_SPACE = ['echo', 'room', 'hall'];
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
const SCALE = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11] };
const DEGREES = { minor: [0, 2, 3, 4, 5, 6], major: [0, 1, 2, 3, 4, 5] };   // utan den förminskade
const GAIN = { voice: 1.5, beat: 0.4, loops: 1, chords: 0.7 };
const MAX_SAMPLE = 8, MAX_BARS = 128, SONG_TRACKS = 6;
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const CLIP_COUNT = 8, MAX_CLIP = 90;         // sångknappar, sekunder per knapp

const clamp = (v, a, b) => Math.min(b, Math.max(a, Number.isFinite(+v) ? +v : a));
const clone = (o) => JSON.parse(JSON.stringify(o));
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const isPad = (i) => Number.isInteger(i) && i >= 0 && i < PAD_COUNT;
const isLoop = (i) => Number.isInteger(i) && i >= 0 && i < 4;
const scaleOf = () => (S.mode === 'major' ? 'major' : 'minor');

/* ---------- Händelser och tillstånd ---------- */

const listeners = {};
function emit(name, data) {
  for (const fn of [...(listeners[name] || [])]) {
    try { fn(data); } catch (e) { console.error(e); }
  }
}
function fail(code, message) { emit('error', { code, message }); return false; }

const padFx = () => ({
  tone: { on: false, amt: 0.5, type: 0 }, filter: { on: false, amt: 0.5, type: 0 },
  space: { on: false, amt: 0.4, type: 0 }, power: { on: false, amt: 0.5, type: 0 },
});
const newPad = (i) => ({
  name: ROLE_LABELS[ROLES[i]] || ROLE_LABELS[i] || ROLES[i], role: ROLES[i], user: false, src: null,                  // src: eget val av set, annars följer padden S.kit
  vol: 1, start: 0, end: 1, rev: false, fx: padFx(),
});
const emptyPattern = () => Array.from({ length: PAD_COUNT }, () => new Array(STEPS).fill(0));

const S = {
  tune: 0.8, key: 9, mode: 'minor',
  fx: {
    harm: { on: true, amt: 0.4, type: 2 }, robot: { on: false, amt: 0.7, type: 0 },
    body: { on: false, amt: 0.7, type: 0 }, dirt: { on: false, amt: 0.45, type: 0 },
    sway: { on: false, amt: 0.5, type: 0 }, pump: { on: false, amt: 0.7, type: 0 },
    echo: { on: true, amt: 0.32, type: 2 }, space: { on: true, amt: 0.32, type: 1 },
  },
  bpm: 140, swing: 0, playing: false, mic: 'off', recording: false, sampling: null, findingKey: false,
  levels: { voice: 1, beat: 1, loops: 1, chords: 1 },
  pads: Array.from({ length: PAD_COUNT }, (_, i) => newPad(i)),
  pattern: emptyPattern(), style: null, liveRec: false,
  kit: 'trap', kitAuto: true,                                // kitAuto: setet följer stilen när man gör ett nytt beat
  loops: [0, 1, 2, 3].map(() => ({ state: 'empty', vol: 0.9, dub: null })), loopBars: 2,
  snapHand: false, beatOff: false, arr: false, canFix: false, canUndo: false,
  clips: Array.from({ length: CLIP_COUNT }, () => ({ state: 'empty', vol: 1, dur: 0 })),
  song: { on: false, pos: 0, snap: true, blocks: [], beat: [] },   // block: {id, a: ljud, t: spår, at: slag, in: s, len: s, vol}
  chord: { sound: { on: true, amt: 0.5, type: 0 }, space: { on: true, amt: 0.22, type: 1 }, lead: { on: true, amt: 0.5, type: 0 } },
};
let autoPattern = true;        // mönstret är maskinens eget, får bytas ut efter sampling

let saveTimer = 0, changeQueued = false;
function changed(save = true) {
  if (save && !saveTimer) saveTimer = setTimeout(() => { saveTimer = 0; saveSettings(); }, 400);
  if (changeQueued) return;
  changeQueued = true;
  queueMicrotask(() => { changeQueued = false; emit('change', S); });
}

/* ---------- Lagring ---------- */

const userData = new Array(PAD_COUNT).fill(null);       // {data, sr}
const padTouched = new Array(PAD_COUNT).fill(false);

const isKit = (id) => KITS.some((k) => k.id === id);
const settings = () => ({
  v: 2, snapHand: S.snapHand,
      tune: S.tune, key: S.key, mode: S.mode, fx: S.fx, bpm: S.bpm, swing: S.swing, levels: S.levels,
      pads: S.pads, pattern: S.pattern, style: S.style, kit: S.kit, kitAuto: S.kitAuto, autoPattern, loopBars: S.loopBars, chord: S.chord,
      song: { snap: S.song.snap, blocks: S.song.blocks, beat: S.song.beat },
});
function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings())); } catch { /* privat läge eller fullt: då sparas inget */ }
}
/* Rummen bytte plats i version 2: Hall och Katedral ett steg upp */
const newSpace = (t) => [0, 2, 2, 3][t] ?? 0;
function newSnd(s) {
  if (!s || s.v === 2 || !s.fx) return s || null;
  const fx = { ...s.fx }; if (fx.space) fx.space = [fx.space[0], newSpace(fx.space[1])];
  return { ...s, fx, v: 2 };
}
function mergeFx(target, src, maxType = 3) {
  if (!src || typeof src !== 'object') return;
  if ('on' in src) target.on = !!src.on;
  if ('amt' in src) target.amt = clamp(src.amt, 0, 1);
  if ('type' in src) target.type = Math.round(clamp(src.type, 0, maxType));
}
function mergePad(p, o) {
  if (typeof o.name === 'string') p.name = o.name.slice(0, 40);
  if (ROLES.includes(o.role)) p.role = o.role;
  if ('src' in o) p.src = isKit(o.src) ? o.src : null;
  if ('vol' in o) p.vol = clamp(o.vol, 0, 1.2);
  if ('start' in o) p.start = clamp(o.start, 0, 0.98);
  if ('end' in o) p.end = clamp(o.end, 0.02, 1);
  if (p.end < p.start + 0.02) { if ('start' in o) p.start = Math.max(0, p.end - 0.02); else p.end = Math.min(1, p.start + 0.02); }
  if ('rev' in o) p.rev = !!o.rev;
  if (o.fx && typeof o.fx === 'object') for (const id in p.fx) mergeFx(p.fx[id], o.fx[id], 2);
}
function readSettings() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; /* trasigt eller spärrat */ } }
function loadSettings(d) {
  if (!d || typeof d !== 'object') return false;
  if ('tune' in d) S.tune = clamp(d.tune, 0, 1);
  if (Number.isInteger(d.key)) S.key = clamp(d.key, 0, 11);
  if (['minor', 'major', 'all'].includes(d.mode)) S.mode = d.mode;
  for (const id in S.fx) mergeFx(S.fx[id], d.fx && d.fx[id]);
  if (d.v !== 2 && d.fx && d.fx.space) S.fx.space.type = newSpace(S.fx.space.type);
  S.snapHand = !!d.snapHand;
  S.kit = isKit(d.kit) ? d.kit : 'original'; S.kitAuto = d.kitAuto !== false;   // äldre låtar behåller sina ljud
  if (d.bpm) S.bpm = clamp(d.bpm, 60, 200);
  S.swing = clamp(d.swing, 0, 0.6);
  for (const n in S.levels) if (d.levels && typeof d.levels === 'object' && n in d.levels) S.levels[n] = clamp(d.levels[n], 0, 1.5);
  // Klangen på egna pads läggs på först när ljudet har hämtats ur databasen
  if (Array.isArray(d.pads)) d.pads.slice(0, PAD_COUNT).forEach((o, i) => { if (o && !o.user) mergePad(S.pads[i], o); });
  if ([1, 2, 4].includes(d.loopBars)) S.loopBars = d.loopBars;
  for (const id in S.chord) mergeFx(S.chord[id], d.chord && d.chord[id], id === 'space' ? 2 : 3);
  if (d.song && typeof d.song === 'object') {
    S.song.snap = d.song.snap !== false;
    if (Array.isArray(d.song.beat)) S.song.beat = d.song.beat.slice(0, MAX_BARS).map(Boolean);
    if (Array.isArray(d.song.blocks)) S.song.blocks = d.song.blocks.filter((b) => b && typeof b.a === 'string' && b.len > 0).map((b) => ({
      id: newId(), a: b.a, t: Math.round(clamp(b.t, 0, SONG_TRACKS - 1)), at: clamp(b.at, 0, MAX_BARS * 4), in: clamp(b.in, 0, 600), len: clamp(b.len, 0.02, 600), vol: clamp(b.vol ?? 1, 0, 1.2),
    }));
  }
  if (STYLES.some((s) => s.id === d.style)) S.style = d.style;
  let ok = false;
  if (Array.isArray(d.pattern) && d.pattern.length === PAD_COUNT) {
    S.pattern = d.pattern.map((r) => Array.from({ length: STEPS }, (_, k) => clamp(r && r[k], 0, 1)));
    autoPattern = d.autoPattern !== false;
    ok = true;
  }
  return ok;
}

let dbPromise = null;
function db() {
  if (!dbPromise) {
    dbPromise = new Promise((res) => {
      try {
        const r = indexedDB.open(KEY, 2);                    // pads: låten man har framme, songs: de andra, meta: listan
        r.onupgradeneeded = () => { for (const n of ['pads', 'songs', 'meta']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); };
        r.onsuccess = () => {
          const d = r.result;
          d.onclose = () => { dbPromise = null; };
          d.onversionchange = () => { d.close(); dbPromise = null; };
          res(d);
        };
        r.onerror = r.onblocked = () => { dbPromise = null; res(null); };
      } catch { res(null); }
    });
  }
  return dbPromise;
}
async function dbPut(i, again) {
  const d = await db(); if (!d) return;
  try {
    const st = d.transaction('pads', 'readwrite').objectStore('pads'), u = userData[i];
    if (u) st.put({ data: u.data, sr: u.sr, pad: clone(S.pads[i]) }, i); else st.delete(i);
  } catch {                                                  // iOS kan stänga databasen i bakgrunden
    dbPromise = null;
    if (!again) return dbPut(i, true);
  }
}
async function loadPads() {
  const d = await db(); if (!d) return;
  await new Promise((res) => {
    try {
      const rq = d.transaction('pads').objectStore('pads').openCursor();
      rq.onerror = res;
      rq.onsuccess = () => {
        const c = rq.result;
        if (!c) return res();
        const i = c.key, v = c.value;
        if (typeof i === 'string' && i.startsWith('clip')) loadClip(+i.slice(4), v);
        if (typeof i === 'string' && i.startsWith('loop')) loadLoop(+i.slice(4), v);
        if (typeof i === 'string' && i.startsWith('a:')) loadAsset(i.slice(2), v);
        if (isPad(i) && !padTouched[i] && v && v.data && v.data.length) {
          userData[i] = { data: v.data, sr: v.sr || KIT_SR };
          mergePad(S.pads[i], v.pad || {});
          S.pads[i].user = true;
        }
        c.continue();
      };
    } catch { res(); }
  });
  await loadList();
  tidySong(); if (ready) sendLoops();
  changed(false);
}

let kitCache = null;
function kit() {
  if (!kitCache) kitCache = makeKit(KIT_SR);
  return kitCache;
}
/* Trumset: hämtas när de behövs, tills dess spelar originalljuden */
const kits = {}, kitWait = {};
function needKit(id) {
  if (id === 'original' || kits[id]) return Promise.resolve(true);
  return kitWait[id] || (kitWait[id] = loadKit(id).then((k) => { kits[id] = k; delete kitWait[id]; changed(false); return true; },
    (e) => { console.warn(e); setTimeout(() => { delete kitWait[id]; }, 8000); return false; }));
}
const kitOf = (i) => S.pads[i].src || S.kit;
const lastHit = {};
/* Ljudet för ett slag. Mjuka slag har egna inspelningar, och samma variant kommer aldrig två gånger i rad. */
function padSource(i, soft = false, pick = false) {
  if (userData[i]) return userData[i];
  const id = kitOf(i), k = kits[id]; if (!k) needKit(id);
  const s = k && k[ROLES[i]]; if (!s) return { data: kit()[i].data, sr: KIT_SR };
  const list = soft && s.soft.length ? s.soft : s.hard; let v = 0;
  if (pick && list.length > 1) { v = Math.floor(Math.random() * (list.length - 1)); if (v >= (lastHit[i] ?? 0)) v++; lastHit[i] = v; }
  return { data: list[v % list.length], sr: KIT_SR, dull: soft && !s.soft.length, real: true };
}
function setDrums() {
  const k = KITS.find((q) => q.id === S.kit); needKit(S.kit); if (!ready) return;
  for (const d of [N.drumSeq, N.drumLive]) d.port.postMessage([k.glue, k.level]);
  to(N.drumRoom.gain, k.room, 0.03); to(N.drumRoomL.gain, k.room, 0.03);
}

/* ---------- Ljudgraf ---------- */

let ctx = null, sr = 48000, ready = false, initPromise = null;
let N = null;                  // alla fasta noder
let lat = 0.03;                // utvägens fördröjning, utjämnad

const now = () => ctx.currentTime;
function to(param, v, tau = 0.02, t = ctx.currentTime) {
  param.cancelScheduledValues(t);
  param.setTargetAtTime(v, t, tau);
}
function gain(v = 1, ...dest) {
  const g = ctx.createGain(); g.gain.value = v;
  dest.forEach((d) => g.connect(d));
  return g;
}
function filter(type, f, q = 0.7, dest) {
  const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q;
  if (dest) b.connect(dest);
  return b;
}
function panner(p, dest) {
  const n = ctx.createStereoPanner(); n.pan.value = p; n.connect(dest);
  return n;
}

/* Begränsare: kompressor och sedan ett mjukt tak, så att det aldrig sprakar */
function limiter(dest) {
  const inp = gain(0.9), c = ctx.createDynamicsCompressor();
  c.threshold.value = -9; c.knee.value = 6; c.ratio.value = 14; c.attack.value = 0.002; c.release.value = 0.14;
  const half = gain(0.36), sh = ctx.createWaveShaper(), n = 4097, cv = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(x);
    cv[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.26 * Math.tanh((a - 0.7) / 0.26));
  }
  sh.curve = cv;
  inp.connect(c); c.connect(half); half.connect(sh); sh.connect(dest);
  return inp;
}

const irs = {};
function impulse(kind) {
  if (irs[kind]) return irs[kind];
  const [dur, pre, bright, dark, early] = {
    room: [0.45, 0.004, 9000, 2500, 0.9], plate: [1.2, 0.002, 13000, 5500, 0.15], hall: [2.3, 0.022, 7500, 1400, 0.5], cathedral: [3.6, 0.035, 6500, 900, 0.25],
  }[kind];
  const len = Math.floor(sr * (dur + pre)), p0 = Math.floor(sr * pre), b = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), soft = kind === 'room' ? 0.002 : 0.012;
    let y = 0, a = 0;
    for (let i = p0; i < len; i++) {
      const t = (i - p0) / sr, x = t / dur;
      if ((i & 63) === 0 || i === p0) a = 1 - Math.exp(-2 * Math.PI * bright * Math.pow(dark / bright, Math.sqrt(x)) / sr);
      y += (Math.random() * 2 - 1 - y) * a;
      d[i] = y * Math.exp(-6.9 * x) * (1 - Math.exp(-t / soft)) * (1 - Math.max(0, x - 0.9) * 10);
    }
    for (let k = 0; k < 7; k++) {
      const at = p0 + Math.floor(sr * (0.003 + 0.011 * k * (0.8 + 0.4 * Math.random())) * (kind === 'room' ? 0.7 : 1.8));
      if (at < len) d[at] += (Math.random() < 0.5 ? -1 : 1) * early * Math.pow(0.75, k);
    }
  }
  return (irs[kind] = b);
}

/* Ett effektställ: pingpongeko i takt och rum som skapas först när de behövs */
class Rack {
  constructor(outs, duck) {
    this.out = gain(duck ? 0 : 1, ...outs); this.ducked = !!duck; this.buses = {}; this.kind = 2; this.fbWant = 0.34;
    if (duck) duck.connect(this.out.gain, 2);               // rösten själv styr hur långt fram ekot får vara
    const e = this.buses.echo = gain(1), hp = this.hp = filter('highpass', 220), lp = this.lp = filter('lowpass', 3800);
    this.dl = ctx.createDelay(3); this.dr = ctx.createDelay(3); this.fb = gain(this.fbWant);
    const mono = gain(1); mono.channelCount = 1; mono.channelCountMode = 'explicit';
    e.connect(mono); mono.connect(hp); hp.connect(lp); lp.connect(this.dl);
    this.pl = panner(-0.92, this.out); this.pr = panner(0.92, this.out); this.gl = gain(1, this.pl); this.gr = gain(1, this.pr);
    this.dl.connect(this.gl); this.dl.connect(this.dr);
    this.dr.connect(this.gr); this.dr.connect(this.fb); this.fb.connect(hp);
    this.time(true);
  }
  style(kind, amt, now0) {
    const e = ECHOS[kind], set = (p, v) => { if (now0) p.value = v; else to(p, v, 0.03); };
    if (this.kind !== kind) {
      this.kind = kind; this.time(now0);
      set(this.hp.frequency, e.hp); set(this.lp.frequency, e.lp); set(this.gl.gain, e.l); set(this.gr.gain, e.r); set(this.pl.pan, -e.pan); set(this.pr.pan, e.pan);
    }
    this.fbWant = e.fb[0] + (e.fb[1] - e.fb[0]) * amt;
    if (now0) this.fb.gain.value = this.fbWant; else if (!this.throwing) to(this.fb.gain, this.fbWant, 0.05);
  }
  bus(kind) {
    if (!this.buses[kind]) {
      const g = this.buses[kind] = gain(1), hp = filter('highpass', { room: 120, plate: 380 }[kind] || 260);
      const c = ctx.createConvolver(); c.buffer = impulse(kind);
      g.connect(hp); hp.connect(c); c.connect(gain(kind === 'room' ? 1.1 : 1.5, this.out));
    }
    return this.buses[kind];
  }
  time(now0) {
    const e = ECHOS[this.kind], t = clamp(e.sec || e.beats * T.spb / sr, 0.02, 2.9);
    for (const d of [this.dl, this.dr]) if (now0) d.delayTime.value = t; else to(d.delayTime, t, 0.05);
  }
  hold(on) {
    this.throwing = on; const t = now();
    if (this.ducked) to(this.out.gain, on ? 0.65 : 0, on ? 0.01 : 0.8);
    if (on) to(this.fb.gain, 0.8, 0.02);
    else { to(this.fb.gain, 0.66, 0.3); this.fb.gain.setTargetAtTime(this.fbWant, t + 1.6, 0.7); }
  }
}

function session(type) {
  try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* saknas utanför Safari */ }
}
let probing = false;
function wake() {
  if (!ctx || ctx.state === 'closed') return;
  if (ctx.state !== 'running') { ctx.resume().catch(() => {}); return; }
  if (probing) return;
  // Safari kan säga 'running' fast klockan står still efter låst skärm (WebKit 263627)
  probing = true; const t = ctx.currentTime;
  setTimeout(() => {
    probing = false;
    if (!document.hidden && ctx.state === 'running' && ctx.currentTime === t) ctx.suspend().then(() => ctx.resume()).catch(() => {});
  }, 300);
}

function init() {
  if (initPromise) { wake(); return initPromise; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !window.AudioWorkletNode) {
    return Promise.resolve(fail('noWorklet', 'Webbläsaren är för gammal för ljudmotorn. Uppdatera den, eller prova Safari eller Chrome.'));
  }
  // Kontexten måste skapas och väckas direkt i tryckningen, före första await
  session('playback');
  try { ctx = ctx || new AC({ latencyHint: 'interactive' }); } catch { return Promise.resolve(fail('noAudio', 'Ljudet gick inte att starta. Ladda om sidan och försök igen.')); }
  if (!ctx.audioWorklet) {
    return Promise.resolve(fail('noWorklet', 'Ljudmotorn kräver en säker sida (https) och en ny webbläsare.'));
  }
  const woke = ctx.resume().catch(() => {});
  initPromise = (async () => {
    try {
      await ctx.audioWorklet.addModule(new URL('./dsp.js?v=14', import.meta.url).href);
      build();
      kit();                                                 // synta trummorna nu, inte mitt i första slaget
    } catch (e) {
      console.error(e);
      initPromise = null;
      return fail('loadFailed', 'Ljudmotorn kunde inte laddas. Kontrollera nätet och försök igen.');
    }
    await Promise.race([woke, new Promise((r) => setTimeout(r, 600))]);
    return true;
  })();
  return initPromise;
}

function build() {
  sr = ctx.sampleRate;
  T.stepF = stepFrames(S.bpm); T.spb = T.stepF * 4;
  const wk = (name, i, outs) => new AudioWorkletNode(ctx, name, {
    numberOfInputs: i, numberOfOutputs: outs.length, outputChannelCount: outs, channelCount: 2, channelInterpretation: 'speakers',
  });
  const n = N = {};
  n.voice = wk('voice', 1, [2, 1, 1]); n.perf = wk('perf', 2, [2, 2]);
  n.looper = wk('looper', 2, [2]); n.tap = wk('tap', 1, [1]);
  n.glue = wk('glue', 3, [2]);
  for (const k of ['voice', 'perf', 'looper', 'tap', 'glue']) {
    n[k].onprocessorerror = () => fail('dsp', 'Ljudmotorn stannade. Ladda om sidan.');
  }

  n.master = gain(1, limiter(ctx.destination));
  n.monitor = gain(0, n.master);
  n.take = gain(1);
  n.perf.connect(n.monitor, 0); n.perf.connect(n.master, 1);
  n.perf.connect(n.take, 0); n.perf.connect(n.take, 1);
  n.sink = gain(0, ctx.destination); n.tap.connect(n.sink);

  // Röst
  n.voiceIn = gain(1, n.voice);
  n.voiceBus = gain(GAIN.voice * S.levels.voice);
  const pres = filter('peaking', 3200, 0.8); pres.gain.value = 4;    // lyfter texten framför beatet
  n.voiceBus.connect(pres); pres.connect(n.perf, 0, 0);
  n.voice.connect(n.voiceBus, 0);
  n.voiceRack = new Rack([n.voiceBus], n.voice);
  n.echoSend = gain(0, n.voiceRack.bus('echo')); n.voice.connect(n.echoSend, 0);
  n.spaceSend = {}; n.shimmer = null;

  // Musik
  n.music = gain(1); n.music.connect(n.glue, 0, 0); pres.connect(n.glue, 0, 2); n.glue.connect(n.perf, 0, 1);
  n.looper.connect(n.loopLevel = gain(GAIN.loops * S.levels.loops, n.music));
  n.seqRack = new Rack([n.music]);
  n.throwSend = gain(0, n.seqRack.bus('echo'));
  n.loopLevel.connect(n.throwSend);

  // Looperns ingång: handspelat fördröjs lika mycket som rösten är sen
  n.voiceLate = ctx.createDelay(1); n.voiceLate.delayTime.value = 0;
  n.handLate = ctx.createDelay(1); n.handLate.delayTime.value = 0.05;
  n.perf.connect(n.voiceLate, 0); n.voiceLate.connect(n.looper, 0, 0); n.handLate.connect(n.looper, 0, 1);
  n.hand = gain(1, n.handLate);                             // allt man spelar för hand
  n.handTap = new AudioWorkletNode(ctx, 'tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 2, processorOptions: { stereo: true } });
  n.hand.connect(n.handTap); n.handTap.connect(n.sink); n.handTap.port.onmessage = ({ data }) => onHandChunk(data);
  n.liveRack = new Rack([n.music, n.hand]);

  n.padSeq = gain(GAIN.beat * S.levels.beat, n.music, n.throwSend);
  n.padLive = gain(GAIN.beat * S.levels.beat, n.music, n.throwSend, n.hand);
  n.padSends = {};
  n.drumSeq = wk('drum', 1, [2]); n.drumSeq.connect(n.padSeq); n.drumLive = wk('drum', 1, [2]); n.drumLive.connect(n.padLive);
  n.padSeq.connect(n.drumRoom = gain(0, n.seqRack.bus('room'))); n.padLive.connect(n.drumRoomL = gain(0, n.liveRack.bus('room')));
  n.chordPump = gain(1);
  n.chords = gain(GAIN.chords * S.levels.chords, n.music, n.throwSend, n.hand);
  n.chordPump.connect(n.chords);
  n.chordEcho = gain(0, n.liveRack.bus('echo')); n.chords.connect(n.chordEcho);
  n.chordHall = null;
  n.click = gain(0.35, n.master);

  // Sångknappar: spelar in rösten med effekter, spelar upp i musiken så att loopar och kast når dem
  n.clipTap = new AudioWorkletNode(ctx, 'tap', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 2, processorOptions: { stereo: true } });
  n.perf.connect(n.clipTap, 0, 0); n.voiceIn.connect(n.clipTap, 0, 1); n.clipTap.connect(n.sink);
  n.clipTap.port.onmessage = ({ data }) => onClipChunk(data);
  n.clips = gain(1, n.throwSend); n.clips.connect(n.glue, 0, 1);

  n.voice.port.onmessage = onPitch;
  n.looper.port.onmessage = ({ data }) => { if (data && 'got' in data) { loopAsk[data.got]?.(data); return; } if (data && 'done' in data) { recDone(data.done, data.peak); } };
  n.tap.port.onmessage = ({ data }) => onTap(data);

  ready = true;
  sendVoice(); sendTransport(); sendLoops(); applyEcho(); setTimeout(setDrums, 0); applySpace(); applyChordSpace();
  setInterval(tick, 25);
  const poke = () => { if (!document.hidden) wake(); };
  for (const ev of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(ev, poke, { capture: true, passive: true });
  document.addEventListener('visibilitychange', poke);
}

/* ---------- Röst ---------- */

function sendVoice() {
  if (!ready) return;
  N.voice.port.postMessage(voiceParams(S.tune, S.fx));
}
function voiceParams(tune, fx) {
  const m = { tune, key: S.key, mode: S.mode, shimmer: fx.space.on && fx.space.type === 3 ? 1 : 0 };
  for (const id of VOICE_FX) { m[id] = fx[id].on ? fx[id].amt : 0; m[id + 'C'] = fx[id].type; }
  return m;
}
const echoLevel = (f) => (f.on ? Math.pow(f.amt, 1.3) * 0.55 : 0);
const SPACES = ['room', 'plate', 'hall', 'cathedral'];
const spaceLevel = (f) => (f.on ? Math.pow(f.amt, 1.2) * [2.2, 1.35, 0.72, 0.42][f.type] : 0);
function applyEcho() {
  if (!ready) return;
  const f = S.fx.echo;
  N.voiceRack.style(f.type, f.amt);
  if (!throwing.echo) to(N.echoSend.gain, echoLevel(f), 0.03);
}
function applySpace() {
  if (!ready) return;
  const f = S.fx.space, want = SPACES[f.type], v = spaceLevel(f);
  if (v && !N.spaceSend[want]) {
    N.spaceSend[want] = gain(0, N.voiceRack.bus(want)); N.voice.connect(N.spaceSend[want], 0);
  }
  for (const k in N.spaceSend) to(N.spaceSend[k].gain, k === want ? v : 0, 0.03);
  if (v && f.type === 3 && !N.shimmer) { N.shimmer = gain(0, N.voiceRack.bus('cathedral')); N.voice.connect(N.shimmer, 1); }
  if (N.shimmer) to(N.shimmer.gain, f.type === 3 ? v * 1.6 : 0, 0.05);
}

let pitchIdle = true;
function onPitch({ data }) {
  if (finding) { if (data.in !== null && data.level > 0.01) finding.push([data.in, data.level]); }
  const live = S.mic !== 'off' || S.findingKey;
  if (!live && pitchIdle) return;
  pitchIdle = !live;
  emit('pitch', live ? data : { in: null, out: null, level: 0 });
}

/* ---------- Mikrofon ---------- */

const mic = { stream: null, src: null, gate: null, opening: null, users: new Set() };
let micToken = 0;

function micError(e) {
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return fail('micDenied', 'Mikrofonen är blockerad. Tillåt den i webbläsarens inställningar för sidan och försök igen.');
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return fail('noMic', 'Hittar ingen mikrofon. Koppla in en, eller prova demosångaren.');
  if (n === 'NotReadableError' || n === 'AbortError') return fail('micBusy', 'Mikrofonen används av en annan app. Stäng den och försök igen.');
  return fail('mic', 'Mikrofonen gick inte att starta. Försök igen.');
}

/* Åker hörlurarna ur stängs micken av: annars hamnar rösten i högtalaren, och högtalaren i looparna */
let devices = null;
const deviceIds = async () => {
  try { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind !== 'videoinput').map((d) => d.kind + d.deviceId); } catch { return null; }
};
async function checkDevices() {
  const d = await deviceIds(), gone = devices && d && devices.some((x) => !d.includes(x));
  devices = d;
  if (!gone || S.mic !== 'live') return;
  monitor(false); micOff();
  fail('unplugged', 'Hörlurarna drogs ur, så micken stängdes av. Tryck MICK för att slå på den igen.');
}
navigator.mediaDevices?.addEventListener?.('devicechange', checkDevices);

/* Flera kan behöva micken samtidigt (sång, sampling, tonartssökning) */
async function openMic(user) {
  if (!(await init())) return false;
  mic.users.add(user);
  if (mic.stream) return true;
  if (!mic.opening) {
    mic.opening = (async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return fail('noMic', 'Webbläsaren ger ingen tillgång till mikrofon. Öppna sidan via https i Safari eller Chrome.');
      }
      session('play-and-record');
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 1 } },
        });
      } catch (e) { session('playback'); return micError(e); }
      wake();
      if (!mic.users.size) { stream.getTracks().forEach((t) => t.stop()); session('playback'); return false; }
      mic.stream = stream;
      mic.src = ctx.createMediaStreamSource(stream);
      mic.gate = gain(0, N.voiceIn);
      mic.src.connect(mic.gate); mic.src.connect(N.tap);
      deviceIds().then((d) => { devices = d; });
      stream.getAudioTracks()[0].onended = () => {
        if (mic.stream !== stream) return;
        if (clipRec) clipStop();
        mic.users.clear(); closeMic();
        if (rec) sampleStop().then((r) => emit('sampleEnd', r));
        if (S.mic === 'live' || S.mic === 'silent') { S.mic = 'off'; changed(false); }
        fail('micLost', 'Mikrofonen kopplades bort. Slå på den igen.');
      };
      return true;
    })().finally(() => { mic.opening = null; });
  }
  const ok = await mic.opening;
  if (!ok) mic.users.delete(user);
  return ok && mic.users.has(user);
}
function closeMic(user) {
  if (user) mic.users.delete(user);
  if (mic.users.size || !mic.stream) return;
  mic.stream.getTracks().forEach((t) => { t.onended = null; t.stop(); });
  mic.src.disconnect(); mic.gate.disconnect();
  mic.stream = mic.src = mic.gate = null;
  session('playback');
}
function monitor(on) {
  const g = N.monitor.gain, t = now();
  to(g, on ? 1 : 0, 0.008);
  if (!on) g.setValueAtTime(0, t + 0.08);
}

async function micOn(live) {
  const token = ++micToken;
  if (!(await openMic('voice')) || token !== micToken) {
    if (token === micToken && S.mic !== 'demo' && S.mic !== 'off') { S.mic = 'off'; changed(false); }
    return false;
  }
  stopDemo();
  monitor(!!live);
  // Vänta tills monitorn säkert är stängd innan micken släpps in
  to(mic.gate.gain, 1, 0.01, now() + (live ? 0 : 0.1));
  N.voiceLate.delayTime.value = 0;
  S.mic = live ? 'live' : 'silent';
  changed(false);
  return true;
}
function micOff() {
  if (clipRec) clipStop();
  micToken++;
  stopDemo();
  if (mic.gate && !S.findingKey) to(mic.gate.gain, 0, 0.005);
  closeMic('voice');
  if (S.mic !== 'off') { S.mic = 'off'; changed(false); }
}

/* ---------- Demosångare: en syntad röst som sjunger lite surt ---------- */

const demo = { src: null, g: null, cache: null, key: '', timer: 0 };
const VOWELS = {
  a: [[730, 1], [1150, 0.55], [2600, 0.22], [3500, 0.12]], o: [[430, 1], [820, 0.5], [2500, 0.12], [3400, 0.07]],
  e: [[480, 1], [1850, 0.4], [2550, 0.25], [3500, 0.12]], i: [[310, 1], [2150, 0.35], [2950, 0.28], [3600, 0.14]],
  u: [[330, 1], [700, 0.4], [2300, 0.08], [3300, 0.05]],
};
// [slag, längd, steg i skalan, vokal] över fyra takter
const TUNE = [
  [0, .5, 4, 'a'], [.5, .5, 4, 'e'], [1, .75, 5, 'a'], [1.75, .25, 4, 'i'], [2, 1.5, 2, 'o'],
  [4, .5, 2, 'e'], [4.5, .5, 3, 'a'], [5, .5, 4, 'o'], [5.5, .5, 3, 'i'], [6, 1.6, 1, 'a'],
  [8, .5, 4, 'a'], [8.5, .5, 4, 'e'], [9, .5, 6, 'a'], [9.5, .5, 7, 'i'], [10, 1.5, 6, 'o'],
  [12, .33, 4, 'e'], [12.33, .33, 3, 'a'], [12.66, .34, 2, 'e'], [13, .5, 1, 'u'], [13.5, 2, 0, 'a'],
];
function renderDemo() {
  const id = [S.key, scaleOf(), T.stepF, sr].join();
  if (demo.key === id) return demo.cache;
  const len = T.spb * 16, b = ctx.createBuffer(1, len, sr), out = b.getChannelData(0);
  const sc = SCALE[scaleOf()], root = 45 + ((S.key + 3) % 12);      // A2 till G#3
  const st = [0, 1, 2, 3].map(() => ({ z1: 0, z2: 0, f: 600, g: 0, b0: 0, a1: 0, a2: 0 }));
  let ph = 0, tilt = 0, prev = root, peak = 0;
  TUNE.forEach(([at, dur, deg, vow], k) => {
    const note = root + (root < 51 ? 12 : 0) + sc[deg % 7] + 12 * Math.floor(deg / 7);
    const off = Math.sin(k * 7.3) * 0.38, s0 = Math.floor(at * T.spb), L = Math.floor(dur * T.spb * 0.94);
    const glide = k && at - TUNE[k - 1][0] <= 1 ? prev - note : -1.6;
    for (let i = 0; i < L && s0 + i < len; i++) {
      const t = i / sr;
      if ((i & 31) === 0) {
        VOWELS[vow].forEach(([f, g], j) => {
          const q = st[j]; q.f += (f - q.f) * 0.06; q.g += (g - q.g) * 0.06;
          const w = 2 * Math.PI * q.f / sr, al = Math.sin(w) / (2 * (5 + j * 3)), a0 = 1 + al;
          q.b0 = al / a0; q.a1 = -2 * Math.cos(w) / a0; q.a2 = (1 - al) / a0;
        });
      }
      const m = note + off + glide * Math.exp(-t / 0.05) + 0.3 * Math.min(1, Math.max(0, t - 0.22) * 4) * Math.sin(2 * Math.PI * 5.4 * t);
      const dt = hz(m) / sr; ph += dt; if (ph >= 1) ph -= 1;
      let v = 2 * ph - 1;
      if (ph < dt) { const u = ph / dt; v -= u + u - u * u - 1; } else if (ph > 1 - dt) { const u = (ph - 1) / dt; v -= u * u + u + u + 1; }
      tilt += (v - tilt) * 0.25;
      const env = Math.min(1, t / 0.025, (L - i) / sr / 0.05);
      const x = tilt * env + (Math.random() * 2 - 1) * (0.02 * env + (k % 3 === 0 && t < 0.035 ? 0.25 : 0));
      let y = x * 0.08;
      for (const q of st) {
        const z = q.b0 * x + q.z1; q.z1 = -q.a1 * z + q.z2; q.z2 = -q.b0 * x - q.a2 * z; y += z * q.g;
      }
      out[s0 + i] = y; peak = Math.max(peak, Math.abs(y));
    }
    prev = note + off;
  });
  for (let i = 0; i < len; i++) out[i] *= 0.5 / (peak || 1);
  demo.key = id; demo.cache = b;
  return b;
}
function startDemo() {
  const buf = renderDemo();
  killDemo();
  const s = ctx.createBufferSource(), g = gain(0, N.voiceIn);
  s.buffer = buf; s.loop = true; s.connect(g);
  const t = now() + 0.02;
  if (S.playing && T.start / sr > t) s.start(T.start / sr);
  else s.start(t, S.playing ? ((t * sr - T.start) % buf.length) / sr : 0);
  g.gain.setTargetAtTime(1, t, 0.01);
  s.onended = () => { s.disconnect(); g.disconnect(); };
  demo.src = s; demo.g = g;
}
function killDemo() {
  if (!demo.src) return;
  to(demo.g.gain, 0, 0.01); demo.src.stop(now() + 0.08);
  demo.src = null;
}
function stopDemo() { clearTimeout(demo.timer); if (ready) killDemo(); }
function refreshDemo(ms = 180) {
  if (S.mic !== 'demo') return;
  clearTimeout(demo.timer);
  if (ms) demo.timer = setTimeout(() => { if (S.mic === 'demo') startDemo(); }, ms); else startDemo();
}
async function demoOn() {
  const token = ++micToken;
  if (!(await init()) || token !== micToken) return false;
  if (S.mic === 'demo') return true;
  if (mic.gate) to(mic.gate.gain, 0, 0.005);
  closeMic('voice');
  monitor(true);
  S.mic = 'demo';
  startDemo();
  changed(false);
  return true;
}

/* ---------- Transport och sequencer ---------- */

const stepFrames = (bpm) => Math.round(sr * 60 / bpm / 4);
const T = { start: 0, stepF: 9000, spb: 36000, next: 0, gen: 0, count: false, skip: null };
T.stepF = stepFrames(S.bpm); T.spb = T.stepF * 4;

const barF = () => T.spb * 4;
const patternEmpty = () => S.pattern.every((r) => r.every((v) => !v));
const frameNow = () => now() * sr;
const heardFrame = () => (now() - lat) * sr;

function measureLatency() {
  const o = ctx.outputLatency, v = clamp((ctx.baseLatency || 0.005) + (o > 0 ? o : 0.02), 0, 0.45);
  lat += (v - lat) * 0.1;
  return lat;
}
function sendTransport() {
  if (!ready) return;
  N.voice.port.postMessage({ start: T.start, spb: T.spb });
  if (S.playing && !S.song.on) N.looper.port.postMessage({ type: 'transport', start: T.start });
}
/* Kör fn när ljudet vid tiden t faktiskt hörs, om transporten inte hunnit stoppas */
function whenHeard(t, fn) {
  const gen = T.gen;
  setTimeout(() => { if (gen === T.gen) fn(); }, Math.max(0, (t + lat - now()) * 1000));
}
const clicks = new Set();
function click(t, strong) {
  const o = ctx.createOscillator(), g = gain(0, N.click);
  o.type = 'triangle'; o.frequency.value = strong ? 1760 : 1175; o.connect(g);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.002); g.gain.setTargetAtTime(0, t + 0.012, 0.014);
  o.start(t); o.stop(t + 0.12);
  clicks.add(o);
  o.onended = () => { clicks.delete(o); o.disconnect(); g.disconnect(); };
}

function start(countIn, from = null) {
  if (S.playing) return;
  if (S.sampling) return;
  T.gen++;
  const t0 = Math.ceil(frameNow() + sr * 0.09);
  T.start = t0 + (countIn ? barF() : 0); T.next = 0; T.count = !!countIn; T.skip = null;
  S.song.on = from !== null;
  if (S.song.on) { T.start = t0 - Math.round(from * T.spb); T.next = Math.ceil(from * 4 - 1e-6); }
  S.playing = true;
  sendTransport();
  if (countIn) {
    for (let k = 0; k < 4; k++) {
      const t = (t0 + k * T.spb) / sr;
      click(t, k === 0);
      whenHeard(t, () => emit('count', 4 - k));
    }
  }
  pump.next = 0;
  refreshDemo(0);
  tick();
  changed(false);
}
async function play() {
  if (!(await init())) return false;
  start(false);
  return S.playing;
}
function stop() {
  if (!S.playing) return;
  if (arr) arrStop();
  if (S.song.on) { S.song.pos = clamp((heardFrame() - T.start) / T.spb, 0, MAX_BARS * 4); songRefresh(); if (exporting) exporting(); }
  S.playing = false; T.gen++; T.count = false; S.song.on = false;
  const t = now();
  for (const v of voices) if (v.seq && v.t > t) v.kill();
  for (const o of clicks) o.stop();
  for (const r of recQ.splice(0)) {
    if (r.sent) N.looper.port.postMessage({ type: 'clear', i: r.slot });
    if (r.dub) S.loops[r.i].dub = null; else S.loops[r.i].state = 'empty';
  }
  N.looper.port.postMessage({ type: 'transport', start: null });   // loopern tonar ut själv
  changed(false);
}

function tick() {
  if (recQ.length) { if (chord) logHand(chord.ev); for (const l of leads) if (l) logHand(l.ev); }   // toner som hålls in genom starten
  measureLatency();
  const t = now(), look = document.hidden ? 1.3 : 0.12;
  schedulePump(t + look);
  if (!S.playing) return;
  if (S.song.on) {
    songSchedule(t + look);
    if (heardFrame() >= T.start + songLen() * T.spb) { stop(); S.song.pos = 0; changed(false); emit('songEnd'); return; }
  }
  while ((T.start + T.next * T.stepF) / sr < t + look) {
    const abs = T.next++, k = abs % STEPS;
    const at = (T.start + abs * T.stepF + (k & 1 ? S.swing * 0.55 * T.stepF : 0)) / sr;
    if (at < t - 0.02) continue;               // fliken sov: hoppa ikapp i stället för att rassla
    for (let i = 0; i < PAD_COUNT; i++) {
      const v = S.pattern[i][k];
      if (!v || (S.song.on ? !S.song.beat[Math.floor(abs / STEPS)] : S.beatOff) || (T.skip && T.skip[i] === abs)) continue;
      hit(i, v, at, true);
      whenHeard(at, () => emit('pad', i));
    }
    if (k % 4 === 0 && recQ.length && patternEmpty()) click(at, k === 0);
    whenHeard(at, () => emit('step', k));
  }
  if (T.count && heardFrame() >= T.start) T.count = false;
  if (arr && (heardFrame() - T.start) / T.spb >= arr.from + MAX_BARS * 4) arrStop();
  const h = heardFrame();
  for (const r of recQ) {
    const L = S.loops[r.i];
    if (r.dub) { if (L.dub === 'armed' && h >= r.at) { L.dub = 'rec'; changed(false); } continue; }
    if (L.state === 'armed' && h >= r.at) { L.state = 'rec'; changed(false); }
    if (L.state === 'rec' && h >= r.at + r.len) { L.state = 'play'; changed(false); }
  }
}

function tempo(bpm) {
  S.bpm = Math.round(clamp(bpm, 60, 200) * 10) / 10;
  const old = T.stepF;
  T.stepF = stepFrames(S.bpm); T.spb = T.stepF * 4;
  if (old !== T.stepF) { undoLoop.length = 0; redo = last = null; S.canUndo = S.canFix = false; }   // gamla varv passar inte i ett nytt tempo
  if (!ready || old === T.stepF) return;
  if (S.playing) T.start += T.next * (old - T.stepF);        // behåll platsen i takten
  pump.next = 0;
  sendTransport(); songRefresh();
  for (const r of [N.voiceRack, N.seqRack, N.liveRack]) r.time();
  if (throwing.stutter !== undefined) N.perf.port.postMessage({ len: stutterLen(throwing.stutter) });
  refreshDemo();
}

/* ---------- Padröster ---------- */

let voices = new Set();
const rendered = new Array(PAD_COUNT).fill(null);
let subBuffer = null;

/* Klipp, baklänges och kraft räknas in i ljudet en gång, sedan är uppspelningen gratis */
function renderPad(i, src) {
  const p = S.pads[i], pw = p.fx.power, dirty = pw.on && pw.type < 2 && pw.amt > 0;
  const id = [p.start, p.end, p.rev, dirty ? pw.type + ':' + pw.amt.toFixed(2) : ''].join();
  let c = rendered[i];
  if (!c || c.id !== id) c = rendered[i] = { id, bufs: new Map() };
  if (c.bufs.has(src.data)) return c.bufs.get(src.data);
  if (c.bufs.size > 12) c.bufs.clear();
  const a = Math.floor(p.start * src.data.length), z = Math.max(a + 64, Math.floor(p.end * src.data.length));
  const d = src.data.slice(a, z), n = d.length;
  if (!n) return null;
  if (p.rev) d.reverse();
  if (dirty && pw.type === 0) {
    const k = 1 + pw.amt * pw.amt * 18, out = 1 - pw.amt * 0.3, wet = Math.min(1, pw.amt * 4);
    for (let j = 0; j < n; j++) d[j] = d[j] * (1 - wet) + Math.tanh(d[j] * k) / Math.tanh(Math.min(k, 3)) * out * wet;
  } else if (dirty) {
    const h = 1 + Math.round(pw.amt * 22 * src.sr / 48000), q = Math.pow(2, 8 - pw.amt * 5.5), wet = Math.min(1, pw.amt * 5);
    let v = 0;
    for (let j = 0; j < n; j++) { if (j % h === 0) v = Math.round(d[j] * q) / q; d[j] = d[j] * (1 - wet) + v * wet * 0.9; }
  }
  const f = Math.min(Math.floor(src.sr * 0.002), n >> 1), fi = a > 0 || p.rev ? f : 0;
  for (let j = 0; j < fi; j++) d[j] *= j / fi;
  for (let j = 0; j < f; j++) d[n - 1 - j] *= j / f;
  const buf = ctx.createBuffer(1, n, src.sr);
  buf.getChannelData(0).set(d);
  c.bufs.set(src.data, buf);
  return buf;
}
function sub() {
  if (subBuffer) return subBuffer;
  const n = Math.floor(sr * 0.55), b = subBuffer = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr; ph += (48 + 95 * Math.exp(-t / 0.028)) / sr;
    d[i] = Math.tanh(1.6 * Math.sin(2 * Math.PI * ph)) * Math.min(1, t / 0.002) * Math.exp(-t / 0.15) * (1 - i / n);
  }
  return b;
}
function padSend(kind, live) {
  const id = kind + (live ? 'L' : 'S');
  if (!N.padSends[id]) N.padSends[id] = gain(GAIN.beat * S.levels.beat, (live ? N.liveRack : N.seqRack).bus(kind));
  return N.padSends[id];
}
/* De inbyggda tonade ljuden är i C och följer tonarten, närmaste vägen */
function keyShift(p) {
  if (p.user || (p.role !== 'bass' && p.role !== 'stab')) return 0;
  return S.key > 6 ? S.key - 12 : S.key;
}

function hit(i, vel, t, seq) {
  // Hur hårt slaget är för just den trumman: mönstrets styrkor är redan mixade per roll
  const p = S.pads[i], fx = p.fx, force = seq ? Math.min(1, vel / (MIX[p.role] || 1)) : vel, from = padSource(i, force < 0.6, true), buf = renderPad(i, from);
  if (!buf || !p.vol || !vel) return;
  // Samma pad (och stängd hatt mot öppen) tystar det som redan ljuder
  for (const v of voices) if (v.t <= t && (v.i === i || (p.role === 'hat' && v.role === 'openhat'))) v.choke(t);
  const mine = voices;
  if (mine.size > 40 && ctx instanceof BaseAudioContext && !ctx.startRendering) mine.values().next().value.kill();

  const semi = (fx.tone.on ? (fx.tone.amt - 0.5) * 24 : 0) + keyShift(p);
  const src = ctx.createBufferSource(), env = gain(0), end = gain(1), nodes = [src, env, end];
  src.buffer = buf; src.playbackRate.value = Math.pow(2, (semi + (from.real && p.role !== 'bass' && p.role !== 'stab' ? (Math.random() - 0.5) * 0.2 : 0)) / 12);
  const g = Math.pow(clamp(vel, 0, 1.2), 1.4) * p.vol;
  env.gain.setValueAtTime(g, t);
  if (fx.tone.on && fx.tone.type === 1) env.gain.setTargetAtTime(0, t + 0.07, 0.045);
  if (fx.tone.on && fx.tone.type === 2) env.gain.setTargetAtTime(0, t + 0.045, 0.005);
  src.connect(env);
  let last = env;
  if (from.dull) { const f = filter('lowpass', 2500 + 13000 * force * force); env.connect(f); last = f; nodes.push(f); }   // svaga slag är mörkare
  if (fx.filter.on) {
    const a = fx.filter.amt, f = filter('lowpass', 1000);
    if (fx.filter.type === 0) { f.frequency.value = 16000 * Math.pow(0.0125, a); f.Q.value = 1 + a * 3; }
    else if (fx.filter.type === 1) { f.type = 'highpass'; f.frequency.value = 60 * Math.pow(90, a); f.Q.value = 1 + a * 2; }
    else {
      const len = clamp(buf.duration / src.playbackRate.value, 0.12, 0.8), top = Math.min(200 * Math.pow(2, 2 + a * 4.5), sr * 0.4);
      f.Q.value = 3 + a * 9;
      f.frequency.setValueAtTime(160, t); f.frequency.exponentialRampToValueAtTime(top, t + len * 0.45);
      f.frequency.exponentialRampToValueAtTime(220, t + len);
    }
    last.connect(f); last = f; nodes.push(f);
  }
  let extra = null;
  if (fx.power.on && fx.power.type === 2 && fx.power.amt > 0) {
    extra = ctx.createBufferSource(); extra.buffer = sub();
    const sg = gain(fx.power.amt * 1.1 * g, end); extra.connect(sg); nodes.push(extra, sg);
  }
  last.connect(end);
  end.connect(seq ? N.drumSeq : N.drumLive);
  if (fx.space.on && fx.space.amt > 0) {
    const s = gain(fx.space.amt * (fx.space.type === 0 ? 0.8 : 1), padSend(PAD_SPACE[fx.space.type], !seq));
    end.connect(s); nodes.push(s);
  }
  let alive = extra ? 2 : 1;
  const v = {
    i, t, seq, role: p.role,
    choke(at) { end.gain.setTargetAtTime(0, at, 0.004); src.stop(at + 0.05); if (extra) extra.stop(at + 0.05); },
    kill() { v.choke(now()); },
  };
  const done = () => { if (--alive) return; mine.delete(v); nodes.forEach((n) => n.disconnect()); };
  src.onended = done; if (extra) extra.onended = done;
  src.start(t); if (extra) extra.start(t);
  mine.add(v);
}

async function padHit(i, vel = 1) {
  if (!isPad(i)) return;
  if (!ready && !(await init())) return;
  wake();
  if (S.sampling) return;
  hit(i, vel, now(), false); logHand({ k: 'pad', i, vel, on: frameNow() });
  emit('pad', i);
  if (S.liveRec && S.playing) {
    const abs = Math.round((heardFrame() - T.start) / T.stepF);
    if (abs < 0) return;
    S.pattern[i][abs % STEPS] = clamp(vel, 0.2, 1);
    if (abs >= T.next) (T.skip = T.skip || {})[i] = abs;     // hörs redan: spela inte dubbelt
    autoPattern = false;
    changed();
  }
}

/* ---------- Loopar ---------- */

const DUB = 4;                 // looperns femte spår: pålägg innan de blandats in
const loopSound = [null, null, null, null];                 // det som hörs på varje spår, och det som sparas
const loopBusy = [null, null, null, null], loopTouched = [false, false, false, false];
const loopAsk = new Array(5).fill(null);
const recQ = [];               // inspelningar i tur och ordning, den första är aktuell
const undoLoop = [];           // {i, c, bars, vol, state}: så såg spåret ut innan
let redo = null, last = null;  // last: senaste inspelningen i delar, så att den går att rätta

function sendRec() {
  const r = recQ[0];
  if (!r || r.sent) return;
  r.sent = true; if (!r.dub) loopSound[r.i] = null;
  const late = clamp(lat + 0.016, 0, 0.6);
  N.handLate.delayTime.value = late;
  N.voiceLate.delayTime.value = S.mic === 'demo' ? lat + 0.01 : 0;  // demorösten är inte sen, den måste försenas
  N.looper.port.postMessage({ type: 'rec', i: r.slot, at: r.at, len: r.len, lat: Math.round(late * sr) });
  N.looper.port.postMessage({ type: 'gain', i: r.slot, v: S.loops[r.i].vol });
}
/* Allt man spelar under en inspelning skrivs också upp, så att det går att rätta efteråt.
   Utan hörlurar hör micken allt som kommer ur högtalaren: beat, andra loopar och ackorden själva.
   Spelar man något för hand får därför bara det vara med i loopen. */
function logHand(ev) {
  const r = recQ[0], f = frameNow();
  if (!r || !r.sent || r.ev.includes(ev) || f < r.at - T.spb / 2 || f > r.at + r.len) return;
  r.ev.push(ev);
  if (r.hand || (S.mic !== 'silent' && S.mic !== 'live')) return;
  r.hand = S.mic; if (S.mic === 'silent') N.looper.port.postMessage({ type: 'only', i: r.slot, v: true });
}
function recDone(slot, peak) {
  const k = recQ.findIndex((r) => r.slot === slot && r.sent);
  if (k < 0) return;
  const [r] = recQ.splice(k, 1), L = S.loops[r.i];
  if (!r.dub && (L.state === 'rec' || L.state === 'armed')) L.state = 'play';
  if (r.dub) L.dub = 'mix';
  loopBusy[r.i] = finishLoop(r, peak).catch((e) => console.error(e));
  if (peak < 0.004) emit('loopSilent', { i: r.i, dub: r.dub });
  else if (r.hand) emit('loopHand', { i: r.i, mic: r.hand === 'live' });
  else if (S.mic === 'silent' && ((!patternEmpty() && !S.beatOff) || S.loops.some((l, j) => (j !== r.i || r.dub) && l.state === 'play'))) emit('loopBleed', r.i);
  changed(false); sendRec();
}
/* Hämtar ljudet ur ljudtråden */
const grab = (slot) => new Promise((res) => {
  const timer = setTimeout(() => { loopAsk[slot] = null; res(null); }, 2500);
  loopAsk[slot] = (v) => { clearTimeout(timer); loopAsk[slot] = null; res(v.len ? v : null); };
  N.looper.port.postMessage({ type: 'get', i: slot });
});
async function finishLoop(r, peak) {
  const L = S.loops[r.i], d = await grab(r.slot);
  if (r.dub) L.dub = null;
  if (!d || L.state === 'empty' || r.gone) { if (r.dub) N.looper.port.postMessage({ type: 'clear', i: DUB }); changed(false); return; }
  if (r.dub && peak < 0.004) { N.looper.port.postMessage({ type: 'clear', i: DUB }); changed(false); return; }
  const base = r.dub ? loopSound[r.i] : null;
  loopKeep(r.i, base, r.dub ? L.state : 'empty');
  const evs = r.ev.map((e) => ({ ...e, on: e.on - r.at, off: (e.off ?? r.at + r.len) - r.at, path: e.path && e.path.map(([f, m]) => [f - r.at, m]) }));
  last = { i: r.i, len: r.len, d, base, only: r.hand === 'silent', ev: evs, lat: lat * sr, fixed: null };
  await compose(r.dub);
  if (r.dub) N.looper.port.postMessage({ type: 'clear', i: DUB });
}
/* Sätter ihop senaste inspelningen: det som låg där förut + rösten + det spelade, rättat eller som det var */
let composing = 0;
async function compose(send) {
  const t = last, me = ++composing; if (!t) return;
  if (S.snapHand && t.ev.length && !t.fixed) t.fixed = await renderHand(t.ev, t.len, t.lat);
  if (t !== last || me !== composing) return;
  const fix = S.snapHand && t.ev.length ? t.fixed : null, n = t.d.L.length, out = [];
  for (const [ch, k] of [[0, 'L'], [1, 'R']]) {
    const o = new Float32Array(n), all = t.d[k], hand = t.d['h' + k], h = fix ? fix[ch] : hand, b = t.base && loopFloat(t.base, n)[ch];
    for (let j = 0; j < n; j++) o[j] = h[j] + (t.only ? 0 : all[j] - hand[j]) + (b ? b[j] : 0);
    out.push(o);
  }
  let top = 1; for (const o of out) for (let j = 0; j < n; j++) top = Math.max(top, Math.abs(o[j]));
  const q = out.map((o) => { const p = new Int16Array(n), g = 32767 / top; for (let j = 0; j < n; j++) p[j] = o[j] * g; return p; });
  if (S.loops[t.i].state === 'empty') return;
  t.out = loopPut(t.i, { id: newId(), l: q[0], r: q[1], sr, loop: t.len / sr, g: top }, send || !!fix || t.sent);
  t.sent = true; loopFlags(); changed(false);
}
/* Ljudet som flyttal i rätt längd för den här telefonens ljudkort */
function loopFloat(c, n) {
  const g = (c.g || 1) / 32767, m = c.l.length;
  return [c.l, c.r].map((s) => {
    const o = new Float32Array(n);
    if (m === n) for (let k = 0; k < n; k++) o[k] = s[k] * g;
    else for (let k = 0; k < n; k++) { const x = k * m / n, j = x | 0; o[k] = (s[j] + (s[(j + 1) % m] - s[j]) * (x - j)) * g; }
    return o;
  });
}
function sendLoop(i) {
  const c = loopSound[i], L = S.loops[i]; if (!ready || !c) return;
  L.len = L.bars * barF();
  const [l, r] = loopFloat(c, Math.ceil(L.len - 1e-6));
  N.looper.port.postMessage({ type: 'load', i, len: L.len, l, r, v: L.state === 'mute' ? 0 : L.vol }, [l.buffer, r.buffer]);
}
const sendLoops = () => loopSound.forEach((c, i) => c && sendLoop(i));
function loopPut(i, c, send = true) {
  if (arr) arrLoop(i, false);
  loopSound[i] = c; assets.set(c.id, c); loopTouched[i] = true;
  if (send) sendLoop(i);
  if (arr && S.loops[i].state === 'play') arrLoop(i, true);
  saveLoop(i); loopFlags(); changed(false);
  return c;
}
const loopRow = (i) => { const c = loopSound[i], L = S.loops[i]; return c && { ...plain(c), id: c.id, bars: L.bars, vol: L.vol, mute: L.state === 'mute' }; };
async function saveLoop(i, again) {
  const d = await db(); if (!d) return;
  try {
    const tx = d.transaction('pads', 'readwrite'), st = tx.objectStore('pads'), v = loopRow(i);
    tx.onabort = () => fail('full', 'Telefonens lagring är full. Loopen finns kvar tills du stänger sidan.');
    if (v) { st.put(v, 'loop' + i); keepStorage(); } else st.delete('loop' + i);
  } catch { dbPromise = null; if (!again) return saveLoop(i, true); }
}
function loadLoop(i, v) {
  if (!isLoop(i) || loopTouched[i] || !v || !v.l || !v.l.length || ![1, 2, 4].includes(v.bars)) return;
  const id = v.id || newId(), c = loopSound[i] = assets.get(id) || { ...plain(v), id, sr: v.sr || KIT_SR };
  assets.set(id, c);
  Object.assign(S.loops[i], { state: v.mute ? 'mute' : 'play', vol: clamp(v.vol ?? 0.9, 0, 1.2), bars: v.bars, len: v.bars * barF(), dub: null });
}

/* Ångra: varje steg minns hur spåret var innan */
function loopFlags() { S.canUndo = undoLoop.length > 0; S.canFix = !!(last && last.ev.length && last.out === loopSound[last.i]); }
function loopKeep(i, c, state) { const L = S.loops[i]; undoLoop.push({ i, c, state, bars: L.bars, vol: L.vol }); if (undoLoop.length > 12) undoLoop.shift(); redo = null; loopFlags(); }
function loopSet(e) {
  const L = S.loops[e.i], was = { i: e.i, c: loopSound[e.i], state: L.state, bars: L.bars, vol: L.vol };
  if (e.c) { Object.assign(L, { state: e.state === 'mute' ? 'mute' : 'play', bars: e.bars, vol: e.vol, dub: null }); loopPut(e.i, e.c); }
  else loopWipe(e.i);
  return was;
}
function loopUndo() {
  if (recQ.length) { const r = recQ[recQ.length - 1]; loopCancel(r); return { i: r.i, stopped: true }; }
  const e = undoLoop.pop(); if (!e || S.loops[e.i].dub) { loopFlags(); return null; }
  redo = loopSet(e); loopFlags(); changed(false);
  return { i: e.i, back: !!e.c };
}
function loopRedo() {
  const e = redo; if (!e) return;
  undoLoop.push(loopSet(e)); redo = null; loopFlags(); changed(false);
}

const loopGain = (i) => { if (ready) N.looper.port.postMessage({ type: 'gain', i, v: S.loops[i].state === 'mute' ? 0 : S.loops[i].vol }); };
let loopSaveT = 0;
const loopSoon = (i) => { clearTimeout(loopSaveT); loopSaveT = setTimeout(() => saveLoop(i), 500); };

const nextBarFrame = () => T.start + Math.max(0, Math.ceil((frameNow() + T.spb * 0.25 - T.start) / barF())) * barF();
function loopRec(i, dub, len) {
  let at;
  if (!S.playing) { start(true); at = T.start; }
  else if (recQ.length) { const r = recQ[recQ.length - 1]; at = r.at + r.len + barF(); }
  else at = nextBarFrame();
  recQ.push({ i, slot: dub ? DUB : i, dub, at, len, sent: false, ev: [], hand: null });
  sendRec();
}
async function loopTap(i) {
  if (!isLoop(i) || !(await init()) || S.sampling) return;
  if (S.song.on) stop();                                     // looparna har sin egen klocka
  if (S.mic === 'live') await checkDevices();                // alla telefoner säger inte till när sladden dras ur
  const L = S.loops[i];
  if (L.state === 'armed' || L.dub === 'armed') return loopCancel(recQ.find((r) => r.i === i));
  if (L.state === 'rec' || L.dub) return;
  if (L.state === 'empty') {
    const len = S.loopBars * barF();
    L.state = 'armed'; L.bars = S.loopBars; L.len = len; loopTouched[i] = true;
    loopRec(i, false, len);
  } else {
    if (!S.playing) { L.state = 'play'; loopGain(i); start(false); }
    else { L.state = L.state === 'play' ? 'mute' : 'play'; loopGain(i); if (arr) arrLoop(i, L.state === 'play'); }
    loopSoon(i);
  }
  changed(false);
}
/* Lägg på: ett varv till ovanpå det som redan finns på spåret */
async function loopDub(i) {
  if (!isLoop(i) || !(await init()) || S.sampling) return false;
  if (S.song.on) stop();
  if (S.mic === 'live') await checkDevices();
  const L = S.loops[i];
  if (!['play', 'mute'].includes(L.state) || S.loops.some((l) => l.dub)) return false;
  await loopBusy[i]; if (!loopSound[i]) return false;
  if (L.state === 'mute') { L.state = 'play'; loopGain(i); if (arr) arrLoop(i, true); }
  L.dub = 'armed'; loopRec(i, true, L.bars * barF()); changed(false);
  return true;
}
function loopCancel(r) {
  if (!r) return;
  const k = recQ.indexOf(r); if (k >= 0) recQ.splice(k, 1);
  r.gone = true;
  if (r.sent) N.looper.port.postMessage({ type: 'clear', i: r.slot });
  if (r.dub) S.loops[r.i].dub = null; else S.loops[r.i].state = 'empty';
  sendRec(); changed(false);
}
function loopWipe(i) {
  if (arr) arrLoop(i, false);
  if (ready) N.looper.port.postMessage({ type: 'clear', i });
  S.loops[i].state = 'empty'; S.loops[i].dub = null; loopSound[i] = null; loopTouched[i] = true;
  if (last && last.i === i) last = null;
  saveLoop(i); loopFlags();
}
function loopClear(i) {
  if (!isLoop(i)) return;
  const L = S.loops[i];
  recQ.filter((r) => r.i === i).forEach(loopCancel);
  if (loopSound[i]) loopKeep(i, loopSound[i], L.state);
  loopWipe(i); changed(false);
}
function loopMic(i, on) {
  if (!last || last.i !== i || last.out !== loopSound[i]) return;
  last.only = !on; compose(true);
}
async function setSnapHand(on) {
  S.snapHand = !!on; changed();
  if (S.canFix) await compose(true);
}

/* ---------- Rätta takten: spelar om det man spelade, på slaget ---------- */

async function renderHand(ev, len, late) {
  const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return null;
  const n = Math.ceil(len - 1e-6), off = new OC(2, Math.ceil(len * 2) + 256, sr), step = T.stepF;
  const snap = (f, g) => { const q = Math.round((f - late) / g) * g; return q >= len - 1 ? q - len : Math.max(0, q); };
  const list = ev.map((e) => {
    if (e.k === 'clip') return { ...e, a: Math.max(0, e.on) };
    const a = snap(e.on, e.k === 'chord' ? step * 2 : step);
    return { ...e, a, z: a + Math.max(step * 0.8, e.off - e.on), way: e.path && e.path.map(([f, m]) => [Math.max(a, snap(f, step)), m]) };
  }).sort((p, q) => p.a - q.a);
  // Ett ackord i taget, och en ton per remsa: nästa klipper av förra
  list.forEach((e, k) => { if (e.k === 'pad' || e.k === 'clip') return; const nx = list.slice(k + 1).find((o) => o.k === e.k && o.row === e.row && o.a > e.a); if (nx) e.z = Math.min(e.z, nx.a); });
  const drums = KITS.find((q) => q.id === S.kit); await off.audioWorklet.addModule(new URL('./dsp.js?v=14', import.meta.url).href);
  const live = ctx, liveN = N, liveV = voices; ctx = off; voices = new Set();
  try {
    const out = gain(1, off.destination), f = S.chord.space, v = f.on ? f.amt : 0, m = N = { padSends: {} };
    m.liveRack = new Rack([out]); m.padLive = gain(GAIN.beat * S.levels.beat, out);
    m.drumLive = new AudioWorkletNode(off, 'drum', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelInterpretation: 'speakers', processorOptions: { set: [drums.glue, drums.level] } });
    m.drumLive.connect(m.padLive); if (drums.room) m.padLive.connect(gain(drums.room, m.liveRack.bus('room')));
    m.chordPump = gain(1); m.chords = gain(GAIN.chords * S.levels.chords, out); m.chordPump.connect(m.chords);
    if (v && f.type < 2) m.chords.connect(gain(f.type ? v : v * 0.8, m.liveRack.bus(f.type ? 'hall' : 'echo')));
    if (v && f.type === 2) for (let b = 0; b * T.spb < len * 2; b++) { const t = b * T.spb / sr; m.chordPump.gain.setTargetAtTime(1 - v * 0.95, t, 0.006); m.chordPump.gain.setTargetAtTime(1, t + 0.05, T.spb / sr * 0.2); }
    // Två varv: det andra tas till vara, då har efterklangen från slutet hunnit runt till början
    for (const lap of [0, len]) for (const e of list) {
      const t = (e.a + lap) / sr;
      if (e.k === 'pad') hit(e.i, e.vel, t, false);
      else if (e.k === 'clip') { const s = off.createBufferSource(); s.buffer = audioOf(e.c); s.connect(gain(e.vol, out)); s.start(t); }
      else if (e.k === 'chord') chordVoice(e, t).release(undefined, (e.z + lap) / sr);
      else { const w = leadVoice(e, e.way[0][1], t); e.way.slice(1).forEach(([p, q]) => w.to(q, (p + lap) / sr)); w.release((e.z + lap) / sr); }
    }
  } finally { ctx = live; N = liveN; voices = liveV; }
  const b = await off.startRendering(), a = Math.round(len);
  return [0, 1].map((c) => b.getChannelData(c).slice(a, a + n));
}

/* ---------- Sångknappar ---------- */

const clipData = new Array(CLIP_COUNT).fill(null);     // {l, r, sr} i Int16, halva minnet
const assets = new Map();                               // id -> ljud, delas av knappar och block i låten
/* Det som sparas. dry: rösten utan effekter, pre: sekunder i dry före ljudets början, ph: slag i takten vid början,
   lv: röstnivån då, snd: ljudet {tune, fx}, wet: dry hade redan effekter */
const plain = (c) => ({ l: c.l, r: c.r, sr: c.sr, loop: c.loop || 0, g: c.g || 1, dry: c.dry || null, dg: c.dg || 1, pre: c.pre || 0, ph: c.ph || 0, lv: c.lv || 1, snd: c.snd ? { ...c.snd, v: 2 } : null, wet: !!c.wet,
  bl: c.bl || null, br: c.br || null, bg: c.bg || 1, paint: c.paint || null });   // b*: ljudet innan man målade på det
function audioOf(c) {
  if (!c.buf) {
    const b = c.buf = ctx.createBuffer(2, c.l.length, c.sr);
    [c.l, c.r].forEach((s, ch) => { const d = b.getChannelData(ch), q = (c.g || 1) / 32767; for (let k = 0; k < d.length; k++) d[k] = s[k] * q; });
  }
  return c.buf;
}
const clipPlay = new Array(CLIP_COUNT).fill(null);
const clipTouched = new Array(CLIP_COUNT).fill(false);
let clipRec = null, clipGone = null;
const isClip = (i) => Number.isInteger(i) && i >= 0 && i < CLIP_COUNT;
const pack = (f) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) o[i] = Math.max(-1, Math.min(1, f[i])) * 32767; return o; };

function loadClip(i, v) {
  if (!isClip(i) || clipTouched[i] || !v || !v.l || !v.l.length) return;
  const id = v.id || newId(); v.snd = newSnd(v.snd);
  clipData[i] = assets.get(id) || { ...plain(v), id, r: v.r || v.l, sr: v.sr || KIT_SR };
  assets.set(id, clipData[i]);
  Object.assign(S.clips[i], { state: 'ready', vol: clamp(v.vol ?? 1, 0, 1.2), dur: v.l.length / clipData[i].sr });
}
async function saveClip(i, again) {
  const d = await db(); if (!d) return;
  try {
    const tx = d.transaction('pads', 'readwrite'), st = tx.objectStore('pads'), c = clipData[i];
    tx.onabort = () => fail('full', 'Telefonens lagring är full. Sången finns kvar tills du stänger sidan.');
    if (c) st.put({ ...plain(c), id: c.id, vol: S.clips[i].vol }, 'clip' + i); else st.delete('clip' + i);
  } catch { dbPromise = null; if (!again) return saveClip(i, true); }
}
/* Klipper bort tystnad i början och slutet, så att knappen svarar direkt. null om inget hördes. */
function setClip(i, l, r, rate, raw) {
  const n = l.length, w = Math.floor(rate * 0.01);
  let top = 0;
  for (let k = 0; k < n; k++) top = Math.max(top, Math.abs(l[k]), Math.abs(r[k]));
  if (top < 0.004) return false;
  const lim = Math.max(0.003, top * 0.03), loud = (k) => Math.abs(l[k]) > lim || Math.abs(r[k]) > lim;
  let a = 0, z = n - 1;
  while (a < n && !loud(a)) a++;
  while (z > a && !loud(z)) z--;
  a = Math.max(0, a - 2 * w); z = Math.min(n, z + 12 * w);
  const x = l.slice(a, z), y = r.slice(a, z), m = x.length, f = Math.min(w, m >> 1);
  for (let k = 0; k < f; k++) { const g = k / f; x[k] *= g; y[k] *= g; x[m - 1 - k] *= g; y[m - 1 - k] *= g; }
  clipQuiet(i);
  const c = clipData[i] = { id: newId(), l: pack(x), r: pack(y), sr: rate };
  if (raw) {
    const p0 = Math.max(0, a - Math.floor(rate * 0.4)), d = raw.dry.slice(p0);
    let dg = 1e-4; for (let k = 0; k < d.length; k++) dg = Math.max(dg, Math.abs(d[k]));
    for (let k = 0; k < d.length; k++) d[k] /= dg;
    Object.assign(c, { dry: pack(d), dg, pre: (a - p0) / rate, ph: raw.beat === null ? 0 : raw.beat + a / T.spb, lv: raw.lv, snd: raw.snd });
  } clipTouched[i] = true;
  assets.set(clipData[i].id, clipData[i]); setClip.cut = a / rate;
  Object.assign(S.clips[i], { state: 'ready', vol: 1, dur: m / rate });
  saveClip(i); changed(false);
  return true;
}
/* Under REC sparas rösten för sig, så att den kan läggas på en sångknapp utan beatet */
let takeVoice = null;
const tapSync = () => N.clipTap.port.postMessage(!!(clipRec || (take && takeVoice)));
function onClipChunk([a, b, c]) {
  const v = take && takeVoice;
  if (v && v.len < MAX_CLIP * 2 * sr) {
    for (let k = 0; k < a.length; k++) v.top = Math.max(v.top, Math.abs(a[k]), Math.abs(b[k]));
    v.l.push(pack(a)); v.r.push(pack(b)); v.d.push(pack(c)); v.len += a.length;
  }
  const r = clipRec; if (!r || r.done) return;
  r.l.push(a); r.r.push(b); r.d.push(c); r.len += a.length;
  if (r.len >= MAX_CLIP * sr) clipStop();
}
/* Tom knapp: spela in. Under inspelning: klar. Annars spela eller stoppa. */
async function clipTap(i) {
  if (!isClip(i)) return;
  if (clipRec) { const same = clipRec.i === i; clipStop(); if (same) return; }
  if (!(await init()) || S.sampling || clipRec) return;
  wake();
  const c = S.clips[i];
  if (c.state === 'play') { clipQuiet(i); changed(false); return; }
  if (c.state === 'ready') { playClip(i); return; }
  if (S.mic === 'off') return fail('needMic', 'Slå på micken först.');
  clipsQuiet();                                              // annars sjunger högtalaren med
  clipRec = { i, l: [], r: [], d: [], len: 0, lv: S.levels.voice, snd: soundNow(), beat: S.playing && (S.song.on || arr) ? ((now() - lat - 0.016) * sr - T.start) / T.spb : null };
  c.state = 'rec'; tapSync(); changed(false);
}
function clipStop() {
  const r = clipRec; if (!r) return;
  clipRec = null; tapSync();
  const join = (p) => { const o = new Float32Array(r.len); let k = 0; for (const c of p) { o.set(c, k); k += c.length; } return o; };
  S.clips[r.i].state = 'empty';
  const ok = r.len > sr * 0.1 && setClip(r.i, join(r.l), join(r.r), sr, { dry: join(r.d), beat: r.beat, lv: r.lv, snd: r.snd });
  // Sjöng man till låten hamnar biten där den sjöngs
  let block = null;
  if (ok && r.beat !== null && arr) arr.list.push({ c: clipData[r.i], vol: 1, at: Math.max(0, r.beat + setClip.cut * sr / T.spb) });
  else if (ok && r.beat !== null && S.song.on) { songMark(); block = songAdd(r.i, null, Math.max(0, r.beat + setClip.cut * sr / T.spb), true); }
  emit('clipDone', { i: r.i, ok, block });
  changed(false);
}
function playClip(i) {
  const c = clipData[i]; if (!c) return;
  const src = ctx.createBufferSource(), g = gain(S.clips[i].vol, N.clips), t = now() + 0.005;
  src.buffer = audioOf(c); src.connect(g);
  if (recQ[0]?.sent) { g.connect(N.handLate); logHand({ k: 'clip', c, vol: S.clips[i].vol, on: t * sr }); }   // det som redan spelade när loopen startade ska inte med
  const p = clipPlay[i] = { src, g, t, c, vol: S.clips[i].vol };
  src.onended = () => { src.disconnect(); g.disconnect(); if (clipPlay[i] === p) { arrClip(p); clipPlay[i] = null; if (S.clips[i].state === 'play') { S.clips[i].state = 'ready'; changed(false); } } };
  src.start(t); S.clips[i].state = 'play'; changed(false);
}
function clipQuiet(i) {
  const p = clipPlay[i]; if (!p) return;
  arrClip(p); clipPlay[i] = null; to(p.g.gain, 0, 0.006); p.src.stop(now() + 0.05);
  if (S.clips[i].state === 'play') S.clips[i].state = 'ready';
}
function clipsQuiet() { for (let i = 0; i < CLIP_COUNT; i++) clipQuiet(i); changed(false); }
function clipClear(i) {
  if (!isClip(i) || !clipData[i]) return;
  clipQuiet(i);
  clipGone = { i, data: clipData[i], vol: S.clips[i].vol };
  clipData[i] = null; clipTouched[i] = true;
  Object.assign(S.clips[i], { state: 'empty', vol: 1, dur: 0 });
  saveClip(i); changed(false);
}
function clipUndo() {
  const g = clipGone; if (!g || S.clips[g.i].state !== 'empty') return;
  clipGone = null; clipData[g.i] = g.data;
  Object.assign(S.clips[g.i], { state: 'ready', vol: g.vol, dur: g.data.l.length / g.data.sr });
  saveClip(g.i); changed(false);
}
let clipVolT = 0;
function clipVol(i, v) {
  if (!isClip(i) || !clipData[i]) return;
  S.clips[i].vol = clamp(v, 0, 1.2);
  if (clipPlay[i]) to(clipPlay[i].g.gain, S.clips[i].vol);
  clearTimeout(clipVolT); clipVolT = setTimeout(() => saveClip(i), 400); changed(false);
}
/* Lägger en färdig tagning på en knapp: bara rösten, eller hela ljudet */
async function clipFromTake(i, blob, whole) {
  if (!isClip(i) || !(await init())) return false;
  if (!whole) {
    const v = takeVoice; if (!v) return false;
    const join = (p) => { const o = new Float32Array(v.len); let k = 0; for (const c of p) for (let q = 0; q < c.length; q++) o[k++] = c[q] / 32767; return o; };
    return setClip(i, join(v.l), join(v.r), sr, { dry: join(v.d), beat: null, lv: v.lv, snd: v.snd });
  }
  try {
    const b = await ctx.decodeAudioData(await blob.arrayBuffer());
    const l = b.getChannelData(0), r = b.getChannelData(b.numberOfChannels > 1 ? 1 : 0), n = Math.min(b.length, MAX_CLIP * 2 * b.sampleRate);
    return setClip(i, l.subarray(0, n), r.subarray(0, n), b.sampleRate);
  } catch (e) { console.error(e); return false; }
}

/* ---------- Byt ljud på något som redan är inspelat ---------- */

const soundNow = () => ({ tune: S.tune, fx: Object.fromEntries(Object.keys(S.fx).filter((id) => S.fx[id].on).map((id) => [id, [S.fx[id].amt, S.fx[id].type]])) });

/* Kör inspelningen genom samma röstkedja som live, fast snabbare än realtid. Ger ett nytt ljud, det gamla rörs inte. */
async function reSound(c, snd) {
  const n = await renderSound(unpainted(c), snd);
  if (!n || !c.paint || !c.paint.length) return n;
  const p = await paintOn(n, c.paint); assets.delete(n.id);
  return p;
}
const unpainted = (c) => (c && c.bl ? { ...c, l: c.bl, r: c.br, g: c.bg, bl: null, br: null, bg: 1, paint: null } : c);
/* Äldre inspelningar, tagningar och loopar har ingen ren röst, då duger ljudet som det är */
function dryOf(c) {
  if (c.dry) return { dry: c.dry, dg: c.dg || 1, pre: c.pre || 0, wet: !!c.wet };
  const dry = new Int16Array(c.l.length); for (let k = 0; k < dry.length; k++) dry[k] = (c.l[k] + c.r[k]) / 2;
  return { dry, dg: c.g || 1, pre: 0, wet: true };
}
async function renderSound(c, snd) {
  const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!c || !OC || !(await init())) return null;
  const { dry, dg, pre, wet } = dryOf(c);
  const fx = {}; for (const id in S.fx) { const f = snd.fx[id]; fx[id] = f ? { on: true, amt: clamp(f[0], 0, 1), type: f[1] } : { on: false, amt: 0, type: 0 }; }
  const loop = c.loop || 0, secs = dry.length / c.sr, lead = wet && !loop ? 0.3 : 0, tail = fx.echo.on || fx.space.on ? 2.5 : 0.1;
  const from = loop ? Math.max(1, Math.ceil(2.5 / loop)) * loop : pre + lead;
  const len = loop ? loop + 0.03 : secs - pre + tail;
  const off = new OC(2, Math.ceil((from + len) * sr) + 256, sr);
  await off.audioWorklet.addModule(new URL('./dsp.js?v=14', import.meta.url).href);
  const live = ctx; ctx = off;                           // byggstenarna nedan skapar noder i ctx
  try {
    const pres = filter('peaking', 3200, 0.8, off.destination); pres.gain.value = 4;
    const bus = gain(GAIN.voice * (c.lv || 1), pres);
    const v = new AudioWorkletNode(off, 'voice', {
      numberOfInputs: 1, numberOfOutputs: 3, outputChannelCount: [2, 1, 1], channelCount: 2, channelInterpretation: 'speakers',
      processorOptions: { p: { ...voiceParams(clamp(snd.tune, 0, 1), fx), spb: T.spb, start: from * sr - (c.ph || 0) * T.spb } },
    });
    v.connect(bus, 0);
    const b = off.createBuffer(1, dry.length, c.sr), d = b.getChannelData(0); for (let k = 0; k < d.length; k++) d[k] = dry[k] / 32767;
    const src = off.createBufferSource(); src.buffer = b; src.connect(gain(dg, v));
    if (loop) { src.loop = true; src.loopStart = 0; src.loopEnd = loop; }
    src.start(lead);
    const send = (level, dest, out) => { const g = gain(level, dest); v.connect(g, out); };
    if (fx.echo.on || fx.space.on) {
      const rack = new Rack([bus], v); rack.style(fx.echo.type, fx.echo.amt, true);
      if (fx.echo.on) send(echoLevel(fx.echo), rack.bus('echo'), 0);
      if (fx.space.on) {
        send(spaceLevel(fx.space), rack.bus(SPACES[fx.space.type]), 0);
        if (fx.space.type === 3) send(spaceLevel(fx.space) * 1.6, rack.bus('cathedral'), 1);
      }
    }
  } finally { ctx = live; }
  const out = await off.startRendering(), a = Math.round(from * sr);
  let L = out.getChannelData(0).slice(a), R = out.getChannelData(1).slice(a), top = 0;
  for (let k = 0; k < L.length; k++) top = Math.max(top, Math.abs(L[k]), Math.abs(R[k]));
  if (!(top > 0.004)) return null;
  if (loop) {
    // Fortsättningen efter varvet tonas in i början, så att skarven försvinner
    const n = Math.ceil(loop * sr - 1e-6), m = Math.round(loop * sr), F = Math.min(Math.floor(sr * 0.02), n >> 1);
    for (const p of [L, R]) for (let k = 0; k < F; k++) { const q = Math.PI / 2 * k / F; p[k] = p[k] * Math.sin(q) + p[m + k] * Math.cos(q); }
    L = L.slice(0, n); R = R.slice(0, n);
  } else {
    const w = Math.floor(sr * 0.01), lim = Math.max(0.003, top * 0.02); let z = L.length - 1;
    while (z > w * 4 && Math.abs(L[z]) < lim && Math.abs(R[z]) < lim) z--;
    z = Math.min(L.length, z + 12 * w); L = L.slice(0, z); R = R.slice(0, z);
    for (const p of [L, R]) for (let k = 0; k < w; k++) { const g = k / w; p[k] *= g; p[z - 1 - k] *= g; }
  }
  let g = 1;
  if (wet) {                                             // rösten höjs i kedjan, håll samma styrka som förut
    const rms = (p, q) => { let e = 0; for (let k = 0; k < p.length; k += 3) e += p[k] * p[k] + q[k] * q[k]; return Math.sqrt(e / p.length); };
    g = clamp(rms(c.l, c.r) / 32767 * (c.g || 1) / (rms(L, R) || 1), 0.1, 4);
  }
  if (top > 1) { for (const p of [L, R]) for (let k = 0; k < p.length; k++) p[k] /= top; g *= top; }
  const n = { id: newId(), l: pack(L), r: pack(R), sr, loop, g, dry, dg, pre, ph: c.ph || 0, lv: c.lv || 1, wet, snd: clone(snd) };
  if (dry && c.sr !== sr) { n.dry = resample(dry, c.sr, sr); }
  assets.set(n.id, n);
  return n;
}
function resample(p, a, b) {
  const o = new Int16Array(Math.floor(p.length * b / a));
  for (let k = 0; k < o.length; k++) { const x = k * a / b, j = x | 0; o[k] = p[j] + ((p[j + 1] ?? p[j]) - p[j]) * (x - j); }
  return o;
}
/* ---------- Måla: effekter på bitar av en inspelning ---------- */

/* marks: [{fx, a, b, amt}], a och b i sekunder från ljudets början */
const PAINT = ['throw', 'reverse', 'stutter', 'tape', 'demon', 'double'];
const STUTTERS = [0.5, 0.25, 0.125];                    // slag per hack
const stutterStep = (amt) => Math.min(2, Math.floor(amt * 3));
async function paintOn(c, list) {
  if (!c || !(await init())) return null;
  const src = unpainted(c), rate = c.sr, n0 = src.l.length, beat = T.spb / sr * rate, loop = !!c.loop, F = Math.floor(rate * 0.005);
  const marks = (list || []).filter((m) => PAINT.includes(m.fx)).map((m) => ({ fx: m.fx, a: clamp(m.a, 0, n0 / rate), b: clamp(m.b, 0, n0 / rate), amt: clamp(m.amt, 0, 1) })).filter((m) => m.b - m.a > 0.03);
  const add = (n) => { n.id = newId(); assets.set(n.id, n); return n; };
  if (!marks.length) return add({ ...plain(src), paint: null });
  const of = (fx) => marks.filter((m) => m.fx === fx).map((m) => ({ ...m, i: Math.floor(m.a * rate), j: Math.floor(m.b * rate) }));
  const tail = !loop && of('throw').length ? Math.ceil(rate * 3) : 0, gg = (src.g || 1) / 32767;
  const X = [src.l, src.r].map((s) => { const o = new Float32Array(n0 + tail); for (let k = 0; k < n0; k++) o[k] = s[k] * gg; return o; });
  const at = (k) => (loop ? ((k % n0) + n0) % n0 : k);
  const cutOut = (m) => X.map((x) => x.slice(m.i, m.j));
  /* Byter ut biten mot fn(kanal, k), med mjuka kanter */
  const swap = (m, fn) => { const n = m.j - m.i; for (let ch = 0; ch < 2; ch++) { const x = X[ch]; for (let k = 0; k < n; k++) { const e = Math.min(1, k / F, (n - 1 - k) / F); x[m.i + k] += (fn(ch, k) - x[m.i + k]) * e; } } };

  const dem = of('demon');
  if (dem.length) {
    const d = await demonOf(src, Math.min(...dem.map((m) => m.a)), Math.max(...dem.map((m) => m.b)));
    if (d) for (const m of dem) {
      const Y = cutOut(m), q = d.g / 32767, read = (ch, k) => (ch ? d.r : d.l)[Math.round(((m.i + k) / rate - d.s0) * d.sr)] * q || 0;
      let e = 0, f = 0; for (let k = 0; k < Y[0].length; k += 3) { e += Y[0][k] ** 2 + Y[1][k] ** 2; f += read(0, k) ** 2 + read(1, k) ** 2; }
      const lift = f > 0 ? clamp(Math.sqrt(e / f) * 1.12, 0.3, 3) : 0;
      if (lift) swap(m, (ch, k) => Y[ch][k] * (1 - m.amt) + read(ch, k) * lift * m.amt);
    }
  }
  for (const m of of('reverse')) {
    const Y = cutOut(m), n = m.j - m.i, W = Math.floor(Math.min(beat * 1.5, loop ? n0 / 2 : m.i));
    if (W > F * 4 && m.amt > 0.02) {
      // Suget: rummets efterklang baklänges, växer fram till ordet
      const s = Math.min(n, Math.floor(rate * 0.5)), wet = await hallOf(Y.map((y) => y.slice(n - s)), W, rate);
      let top = 0, peak = 0; for (let ch = 0; ch < 2; ch++) { for (let k = s; k < s + W; k++) top = Math.max(top, Math.abs(wet[ch][k])); for (const v of Y[ch]) peak = Math.max(peak, Math.abs(v)); }
      const g = top ? m.amt * 0.75 * peak / top : 0;
      for (let ch = 0; ch < 2; ch++) for (let k = 0; k < W; k++) X[ch][at(m.i - 1 - k)] += wet[ch][s + k] * g * (1 - k / W);
    }
    swap(m, (ch, k) => Y[ch][n - 1 - k]);
  }
  for (const m of of('stutter')) {
    const Y = cutOut(m), s = Math.min(m.j - m.i, Math.max(F * 3, Math.round(STUTTERS[stutterStep(m.amt)] * beat))), w = Math.floor(rate * 0.002);
    swap(m, (ch, k) => { const q = k % s; return Y[ch][q] * Math.min(1, q / w, (s - q) / w); });
  }
  for (const m of of('tape')) {
    const Y = cutOut(m), n = m.j - m.i;
    swap(m, (ch, k) => { const u = k / n, p = k - m.amt * k * u / 2, j = p | 0, f = p - j; return (Y[ch][j] * (1 - f) + (Y[ch][j + 1] || 0) * f) * (u > 0.8 ? 1 - m.amt * (u - 0.8) / 0.2 : 1); });
  }
  for (const m of of('double')) {
    const b0 = Math.floor(rate * 0.04), n = m.j - m.i, Z = new Float32Array(b0 + n), Y = cutOut(m);
    for (let k = 0; k < Z.length; k++) { const q = at(m.i - b0 + k); Z[k] = q >= 0 ? (X[0][q] + X[1][q]) / 2 : 0; }
    swap(m, (ch, k) => {
      const t = k / rate, p = b0 + k - rate * (ch ? 0.026 + 0.0045 * Math.sin(3.1 * t + 1) : 0.016 + 0.004 * Math.sin(4.3 * t)), j = p | 0, f = p - j;
      return Y[ch][k] * (1 - 0.2 * m.amt) + (Z[j] * (1 - f) + (Z[j + 1] || 0) * f) * 0.85 * m.amt;
    });
  }
  for (const m of of('throw')) {
    const Y = cutOut(m), n = m.j - m.i, d = Math.round(beat * 0.75), y = new Float32Array(n), back = 0.45 + 0.2 * m.amt;
    for (let k = 0; k < n; k++) y[k] = (Y[0][k] + Y[1][k]) / 2 * Math.min(1, k / F, (n - 1 - k) / F);
    for (let r = 1, g = m.amt * 0.85; r < 16 && g > 0.02; r++, g *= back) {
      let lp = 0, hp = 0; for (let k = 0; k < n; k++) { lp += (y[k] - lp) * 0.45; hp += (lp - hp) * 0.025; y[k] = lp - hp; }   // varje studs blir mörkare och tunnare
      for (let k = 0; k < n; k++) { const q = at(m.i + r * d + k); if (q >= X[0].length) break; X[0][q] += y[k] * g * (r & 1 ? 1.15 : 0.5); X[1][q] += y[k] * g * (r & 1 ? 0.5 : 1.15); }
    }
  }
  let [L, R] = X, top = 0;
  for (let k = 0; k < L.length; k++) top = Math.max(top, Math.abs(L[k]), Math.abs(R[k]));
  if (tail) {
    let z = L.length - 1; while (z > n0 && Math.abs(L[z]) < 0.003 && Math.abs(R[z]) < 0.003) z--;
    L = L.slice(0, z); R = R.slice(0, z);
    const w = Math.min(z, Math.floor(rate * 0.25)); if (z > n0) for (let k = 0; k < w; k++) { L[z - 1 - k] *= Math.min(1, k / w); R[z - 1 - k] *= Math.min(1, k / w); }
  }
  const g = Math.max(1, top); if (top > 1) for (const p of [L, R]) for (let k = 0; k < p.length; k++) p[k] /= top;
  return add({ ...plain(src), l: pack(L), r: pack(R), g, bl: src.l, br: src.r, bg: src.g || 1, paint: marks });
}
/* Monsterrösten räknas bara ut för den bit som behövs, och återanvänds medan man målar */
let demonKeep = null;
async function demonOf(c, a, b) {
  const tune = c.snd ? c.snd.tune : 0, k = demonKeep;
  if (k && k.of === c.l && k.tune === tune && k.key === S.key + S.mode && k.s0 <= a && k.s1 >= b) return k;
  const snd = { tune, fx: { body: [1, 0], dirt: [0.3, 0] } }, rate = c.sr, dur = c.l.length / rate;
  let s0 = 0, s1 = dur, sub = c;
  if (!c.loop) {
    s0 = Math.max(0, a - 0.5); s1 = Math.min(dur, b + 0.5);
    const { dry, dg, pre, wet } = dryOf(c), d0 = Math.max(0, pre + s0 - 0.4), cut = (p, x, y) => p.slice(Math.floor(x * rate), Math.ceil(y * rate));
    sub = { ...plain(c), l: cut(c.l, s0, s1), r: cut(c.r, s0, s1), dry: cut(dry, d0, pre + s1), dg, pre: pre + s0 - d0, wet };
  }
  const n = await renderSound(sub, snd); if (!n) return null;
  assets.delete(n.id);
  return (demonKeep = { of: c.l, tune, key: S.key + S.mode, s0, s1, l: n.l, r: n.r, g: n.g, sr: n.sr });
}
async function hallOf(Y, extra, rate) {
  const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext, n = Y[0].length, off = new OC(2, n + extra + 128, rate);
  const live = ctx; ctx = off;
  try {
    const b = off.createBuffer(2, n, rate); Y.forEach((y, ch) => b.getChannelData(ch).set(y));
    const s = off.createBufferSource(), v = off.createConvolver(); v.normalize = true;
    if (rate === sr) v.buffer = impulse('hall'); else { const i = off.createBuffer(1, rate, rate), d = i.getChannelData(0); for (let k = 0; k < rate; k++) d[k] = (Math.random() * 2 - 1) * Math.exp(-5 * k / rate); v.buffer = i; }
    s.buffer = b; s.connect(v); v.connect(off.destination); s.start(0);
  } finally { ctx = live; }
  const o = await off.startRendering(); return [o.getChannelData(0), o.getChannelData(1)];
}

function clipUse(i, c) {
  if (!isClip(i) || !c) return;
  clipQuiet(i); clipData[i] = c; clipTouched[i] = true;
  Object.assign(S.clips[i], { state: 'ready', dur: c.l.length / c.sr });
  saveClip(i); changed(false);
}
/* Byter ljud i ett block. Följde blocket med till slutet får det nya ekot klinga ut, men inte in i nästa block. */
function songUse(id, c, len) {
  const b = block(id), old = b && assets.get(b.a); if (!b || !c) return;
  const dur = c.l.length / c.sr;
  if (len) b.len = len;
  else if (!c.loop) {
    if (old && b.in + b.len > old.l.length / old.sr - 0.03) {
      const next = Math.min(...S.song.blocks.filter((q) => q !== b && q.t === b.t && q.at >= blockEnd(b) - 0.02).map((q) => (q.at - b.at) * T.spb / sr));
      b.len = Math.min(dur - b.in, Math.max(b.len, next));
    }
    b.len = clamp(b.len, 0.05, Math.max(0.05, dur - b.in));
  }
  b.a = c.id; saveAsset(c); songRefresh(id); changed();
}
async function dropAsset(id) {
  const c = assets.get(id);
  if (!c || clipData.includes(c) || loopSound.includes(c) || S.song.blocks.some((b) => b.a === id)) return;
  assets.delete(id);
  const d = await db(); if (d) try { d.transaction('pads', 'readwrite').objectStore('pads').delete('a:' + id); } catch { /* städas vid nästa start */ }
}
let heard = null;
function hush() { if (heard) { const v = heard; heard = null; killSong(v); } }
/* Provlyssna ett ljud, eller en bit av det */
function hear(c, from = 0, len = 0) {
  if (!ready || !c) return;
  wake(); hush(); clipsQuiet(); if (S.playing) stop();
  const src = ctx.createBufferSource(), g = gain(1, c.loop ? N.loopLevel : N.clips), v = heard = { src, g, from, loop: c.loop, t: now() + 0.005 };
  src.buffer = audioOf(c); src.connect(g);
  if (c.loop) { src.loop = true; src.loopEnd = c.loop; }
  src.onended = () => { src.disconnect(); g.disconnect(); if (heard === v) heard = null; emit('heard'); };
  src.start(now() + 0.005, c.loop ? wrapLoop(from, c.loop) : from, c.loop ? Math.max(c.loop, Math.min(len || c.loop, 8)) : len || c.l.length / c.sr);
}

/* ---------- Låten: block på fyra spår och ett beatspår ---------- */

const songVoices = new Map(), undoSong = [];
const blockEnd = (b) => b.at + b.len * sr / T.spb;      // i slag
const block = (id) => S.song.blocks.find((b) => b.id === id);
const songLen = () => Math.max(0, ...S.song.blocks.map(blockEnd), (S.song.beat.lastIndexOf(true) + 1) * 4);

function loadAsset(id, v) {
  if (!v || !v.l || !v.l.length || assets.has(id)) return;
  v.snd = newSnd(v.snd);
  assets.set(id, { ...plain(v), id, r: v.r || v.l, sr: v.sr || KIT_SR, stored: true });
}
async function saveAsset(c, again) {
  if (c.stored) return;
  const d = await db(); if (!d) return;
  try {
    const tx = d.transaction('pads', 'readwrite');
    tx.objectStore('pads').put(plain(c), 'a:' + c.id); c.stored = true;
    tx.onabort = () => { c.stored = false; fail('full', 'Telefonens lagring är full. Låten finns kvar tills du stänger sidan.'); };
  } catch { dbPromise = null; if (!again) return saveAsset(c, true); }
}
/* Vid start: block utan ljud tas bort, och ljud som ingen använder längre städas ur lagringen */
async function tidySong() {
  S.song.blocks = S.song.blocks.filter((b) => assets.has(b.a));
  const used = new Set(S.song.blocks.map((b) => b.a)), d = await db(); if (!d) return;
  try {
    const st = d.transaction('pads', 'readwrite').objectStore('pads');
    for (const [id, c] of assets) if (c.stored && !used.has(id)) { st.delete('a:' + id); c.stored = false; }
  } catch { /* nästa gång */ }
}
function songMark() {
  undoSong.push(JSON.stringify([S.song.blocks, S.song.beat]));
  if (undoSong.length > 40) undoSong.shift();
}
function songUndo() {
  if (!undoSong.length) return false;
  [S.song.blocks, S.song.beat] = JSON.parse(undoSong.pop());
  songRefresh(); changed(); return true;
}
/* Ett ångrasteg som inte ändrade något ska inte räknas */
function songUnmark() { if (undoSong.at(-1) === JSON.stringify([S.song.blocks, S.song.beat])) undoSong.pop(); }
function freeTrack(at, end, low) {
  // Sång fylls på uppifrån, loopar nerifrån
  for (let k = 0; k < SONG_TRACKS; k++) {
    const t = low ? SONG_TRACKS - 1 - k : k;
    if (!S.song.blocks.some((b) => b.t === t && b.at < end - 0.01 && blockEnd(b) > at + 0.01)) return t;
  }
  return low ? 0 : SONG_TRACKS - 1;
}
function songAdd(i, t, at, marked) {
  return clipData[i] ? songPut(clipData[i], S.clips[i].vol, t, at, marked) : null;
}
/* En loop blir ett block som upprepar sig utan skarv när man drar ut kanten */
async function songAddLoop(i, t, at, marked) {
  const c = await loopAsset(i);
  return c ? songPut(c, S.loops[i].vol, t, at, marked) : null;
}
async function loopAsset(i) {
  if (!isLoop(i) || !['play', 'mute'].includes(S.loops[i].state) || !(await init())) return null;
  await loopBusy[i];
  return loopSound[i];
}
function songPut(c, vol, t, at, marked) {
  if (!marked) songMark();
  const len = c.loop || c.l.length / c.sr, b = { id: newId(), a: c.id, t: 0, at: clamp(at, 0, MAX_BARS * 4 - 1), in: 0, len, vol };
  b.t = t === null || t === undefined ? freeTrack(b.at, blockEnd(b), !!c.loop) : clamp(t, 0, SONG_TRACKS - 1);
  S.song.blocks.push(b); saveAsset(c); songRefresh(); changed();
  return b.id;
}
const wrapLoop = (s, len) => { const v = ((s % len) + len) % len; return len - v < 1e-4 ? 0 : v; };
function songSet(id, p) {
  const b = block(id), c = b && assets.get(b.a); if (!c) return;
  const dur = c.loop ? Infinity : c.l.length / c.sr;
  if ('t' in p) b.t = Math.round(clamp(p.t, 0, SONG_TRACKS - 1));
  if ('at' in p) b.at = clamp(p.at, 0, MAX_BARS * 4 - 1);
  if ('in' in p) b.in = c.loop ? wrapLoop(p.in, c.loop) : clamp(p.in, 0, dur - 0.05);
  if ('len' in p) b.len = p.len;
  b.len = clamp(b.len, 0.05, Math.min(dur - b.in, (MAX_BARS * 4 - b.at) * T.spb / sr));
  songRefresh(id); changed();
}
function songCopy(id) {
  const b = block(id); if (!b) return null;
  songMark();
  const end = blockEnd(b), n = { ...b, id: newId(), at: Math.min(MAX_BARS * 4 - 1, S.song.snap ? Math.ceil(end - 0.05) : end) };
  S.song.blocks.push(n); songRefresh(); changed();
  return n.id;
}
function songDel(id) {
  if (!block(id)) return;
  songMark(); S.song.blocks = S.song.blocks.filter((b) => b.id !== id); songRefresh(); changed();
}
function songSplit(id, beat) {
  const b = block(id); if (!b || beat <= b.at + 0.05 || beat >= blockEnd(b) - 0.05) return null;
  songMark();
  const s = (beat - b.at) * T.spb / sr, n = { ...b, id: newId(), at: beat, in: b.in + s, len: b.len - s };
  const c = assets.get(b.a); if (c && c.loop) n.in = wrapLoop(n.in, c.loop);
  b.len = s; S.song.blocks.push(n); songRefresh(); changed();
  return n.id;
}
function songBeat(bar, on) {
  if (!(bar >= 0 && bar < MAX_BARS)) return;
  while (S.song.beat.length <= bar) S.song.beat.push(false);
  S.song.beat[bar] = !!on; changed();
}
function killSong(v) { to(v.g.gain, 0, 0.004); try { v.src.stop(now() + 0.03); } catch { /* redan slut */ } }
function songRefresh(only) {
  for (const [id, v] of [...songVoices]) if (!only || id === only || !block(id)) { killSong(v); songVoices.delete(id); }
}
function songSchedule(until) {
  const t = now();
  for (const b of S.song.blocks) {
    if (songVoices.has(b.id)) continue;
    const s = (T.start + b.at * T.spb) / sr, e = s + b.len, c = assets.get(b.a);
    if (!c || s >= until || e <= t + 0.02) continue;
    const at = Math.max(s, t + 0.004), src = ctx.createBufferSource(), g = gain(0, c.loop ? N.loopLevel : N.clips);
    src.buffer = audioOf(c); if (c.loop) { src.loop = true; src.loopStart = 0; src.loopEnd = c.loop; } src.connect(g);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(b.vol, at + 0.003);
    g.gain.setValueAtTime(b.vol, Math.max(at + 0.003, e - 0.006)); g.gain.linearRampToValueAtTime(0, Math.max(at + 0.004, e));
    src.onended = () => { src.disconnect(); g.disconnect(); };
    src.start(at, c.loop ? wrapLoop(b.in + at - s, c.loop) : b.in + at - s, e - at + 0.01);
    songVoices.set(b.id, { src, g });
  }
}
async function songPlay(from = S.song.pos) {
  if (!(await init()) || S.sampling) return false;
  const len = songLen(); if (!len) return false;
  if (S.playing) stop();
  clipsQuiet();
  start(false, from >= len - 0.05 ? 0 : from);
  return true;
}
function songSeek(beat) {
  const p = clamp(beat, 0, MAX_BARS * 4);
  if (S.playing && S.song.on) { stop(); S.song.pos = p; songPlay(p); } else { S.song.pos = p; changed(false); }
}
/* Spelar igenom låten och tar upp den. Kasten går att använda under tiden. */
let exporting = null;
async function songExport() {
  if (exporting || !songLen()) return null;
  if (take || !(await init())) return null;
  micOff();
  if (!(await takeStart(true))) return null;
  const ended = new Promise((r) => { exporting = r; });
  if (!(await songPlay(0))) { exporting = null; await takeStop(); return null; }
  await ended; exporting = null;
  await new Promise((r) => setTimeout(r, 1500));            // låt eko och rymd klinga ut
  return takeStop();
}

/* ---------- Spela in låten live: allt man slår av och på hamnar som block ---------- */

let arr = null;                // {from, open: {spår: slag}, list, hand, beat}
const arrBeat = () => Math.round((heardFrame() - T.start) / T.spb * 2) / 2;
async function arrStart() {
  if (arr || !(await init()) || S.sampling || take) return false;
  if (S.song.on) stop();
  let from = 0;
  if (!S.playing) start(false); else from = Math.max(0, Math.ceil((heardFrame() - T.start) / T.spb / 4 - 0.05) * 4);
  arr = { from, open: {}, list: [], hand: [], beat: [[-1, !S.beatOff]] };
  S.arr = true; N.handTap.port.postMessage(true);
  S.loops.forEach((l, i) => { if (l.state === 'play' && loopSound[i]) arr.open[i] = from; });
  changed(false);
  return true;
}
function arrLoop(i, on) {
  const b = Math.max(arr.from, arrBeat()), c = loopSound[i];
  if (on) { if (!(i in arr.open)) arr.open[i] = b; return; }
  if (!(i in arr.open)) return;
  const a = arr.open[i]; delete arr.open[i];
  if (c && b - a >= 0.5) arr.list.push({ c, vol: S.loops[i].vol, at: a, end: b });
}
function arrClip(p) {
  if (!arr) return;
  const at = (p.t * sr - T.start) / T.spb, len = Math.min(now() - p.t, p.c.l.length / p.c.sr);
  if (len > 0.05) arr.list.push({ c: p.c, vol: p.vol, at, len });
}
function onHandChunk([l, r, , f]) {
  if (!arr) return;
  let top = 0; for (let k = 0; k < l.length; k += 4) top = Math.max(top, Math.abs(l[k]), Math.abs(r[k]));
  if (top > 0.0008) arr.hand.push([f, pack(l), pack(r)]);
}
function arrStop() {
  const a = arr; if (!a) return null;
  const end = Math.max(a.from + 4, Math.min(a.from + MAX_BARS * 4, Math.ceil((heardFrame() - T.start) / T.spb / 4 - 0.12) * 4));
  for (const i of Object.keys(a.open)) { const c = loopSound[i]; if (c && end - a.open[i] >= 0.5) a.list.push({ c, vol: S.loops[i].vol, at: a.open[i], end }); }
  clipPlay.forEach((p) => p && arrClip(p));
  arr = null; S.arr = false; N.handTap.port.postMessage(false);

  // Det spelade blir ett block per stycke: mer än en takts tystnad delar
  let piece = null; const pieces = [];
  for (const h of a.hand) {
    if (!piece || h[0] - piece.end > barF()) pieces.push(piece = { at: h[0], end: 0, bits: [] });
    piece.bits.push(h); piece.end = h[0] + h[1].length;
  }
  for (const p of pieces) {
    const n = p.end - p.at; if (n < sr * 0.08) continue;
    const L = new Int16Array(n), R = new Int16Array(n);
    for (const [f, l, r] of p.bits) { L.set(l, f - p.at); R.set(r, f - p.at); }
    a.list.push({ c: { id: newId(), l: L, r: R, sr, g: 1 }, vol: 1, at: (p.at - T.start) / T.spb });
  }

  songMark();
  const base = Math.ceil(songLen() / 4 - 0.02) * 4 - a.from, room = MAX_BARS * 4; let n = 0;
  for (const e of a.list.sort((p, q) => p.at - q.at)) {
    let at = e.at, skip = 0; if (at < a.from) { skip = a.from - at; at = a.from; }
    const c = e.c, dur = c.loop ? (e.end - at) * T.spb / sr : (e.len ?? c.l.length / c.sr) - skip * T.spb / sr;
    if (!(dur > 0.05) || at + base >= room) continue;
    const b = { id: newId(), a: c.id, t: 0, at: at + base, in: c.loop ? wrapLoop(at * T.spb / sr, c.loop) : skip * T.spb / sr, len: Math.min(dur, (room - at - base) * T.spb / sr), vol: e.vol };
    b.t = freeTrack(b.at, blockEnd(b), !!c.loop); assets.set(c.id, c);
    S.song.blocks.push(b); saveAsset(c); n++;
  }
  // Beatet är på i de takter där det var på mer än halva takten
  if (!patternEmpty()) for (let b = a.from; b < end; b += 4) {
    const on = a.beat.filter(([t]) => t <= b + 2).at(-1)[1], bar = (b + base) / 4;
    if (bar < MAX_BARS) { while (S.song.beat.length <= bar) S.song.beat.push(false); S.song.beat[bar] = on; if (on) n++; }
  }
  if (!n) songUnmark();
  S.song.pos = a.from + base; songRefresh(); changed();
  const r = { n, at: a.from + base, bars: (end - a.from) / 4 }; emit('arrDone', r);
  return r;
}

/* ---------- Ackord och melodi ---------- */

const pump = { next: 0, anchor: 0, on: false };
let chord = null, lastNotes = null;

function chordInfo(i) {
  const mode = scaleOf(), sc = SCALE[mode], d = DEGREES[mode][i];
  const pcs = [0, 2, 4].map((k) => (S.key + sc[(d + k) % 7] + 12 * Math.floor((d + k) / 7)) % 12);
  return { pcs, minor: (pcs[1] - pcs[0] + 12) % 12 === 3 };
}
/* Röstföring: ta den omvändning som ligger närmast förra ackordet */
function voicing(pcs) {
  let best = null, cost = 1e9;
  for (let low = 53; low <= 64; low++) {
    const k = pcs.indexOf(low % 12);
    if (k < 0) continue;
    const n = [low];
    for (let j = 1; j < 3; j++) { const pc = pcs[(k + j) % 3]; let m = n[j - 1] + 1; while (m % 12 !== pc) m++; n.push(m); }
    const c = lastNotes ? n.reduce((s, m, j) => s + Math.abs(m - lastNotes[j]), 0) + Math.abs(n[1] - 62) * 0.2 : Math.abs(n[1] - 62);
    if (c < cost) { cost = c; best = n; }
  }
  return (lastNotes = best);
}
const chordCut = () => { const s = S.chord.sound; return 350 * Math.pow(2, (s.on ? s.amt : 0.5) * 5); };

/* Bygger ett ackord. Används både live och när en loop spelas om på slaget. */
function chordVoice({ notes, bass, type, cut }, t) {
  const env = gain(0, N.chordPump), f = filter('lowpass', cut, 0.8, env);
  const nodes = [env, f], oscs = [];
  const osc = (wave, m, cents, level, pan, at = t) => {
    const o = ctx.createOscillator(), g = gain(level), p = panner(pan, f);
    if (typeof wave === 'string') o.type = wave; else o.setPeriodicWave(wave);
    o.frequency.value = hz(m); o.detune.value = cents;
    o.connect(g); g.connect(p); o.start(at);
    oscs.push(o); nodes.push(o, g, p);
  };
  const peak = Math.min(sr * 0.42, cut * 4);
  let rel;
  if (type === 0) {
    notes.forEach((m, k) => { osc('sawtooth', m, -7, 0.1, -0.6 + k * 0.2); osc('sawtooth', m, 7, 0.1, 0.6 - k * 0.2); });
    osc('triangle', notes[0] + 12, 3, 0.07, 0); osc('triangle', bass, 0, 0.26, 0);
    f.frequency.setValueAtTime(cut * 0.45, t); f.frequency.setTargetAtTime(cut, t, 0.35);
    env.gain.setTargetAtTime(1, t, 0.09); rel = 0.32;
  } else if (type === 1) {
    const organ = ctx.createPeriodicWave(new Float32Array(9), new Float32Array([0, 1, 0.8, 0.45, 0.4, 0, 0.18, 0, 0.22]));
    notes.forEach((m, k) => osc(organ, m, k - 1, 0.17, (k - 1) * 0.35));
    osc(organ, bass, 0, 0.17, 0);
    env.gain.setTargetAtTime(0.95, t, 0.008); rel = 0.05;
  } else if (type === 2) {
    [...notes, notes[0] + 12].forEach((m, k) => { osc('sawtooth', m, 4, 0.11, k * 0.4 - 0.6, t + k * 0.014); osc('square', m, -4, 0.06, 0.6 - k * 0.4, t + k * 0.014); });
    osc('triangle', bass, 0, 0.28, 0);
    f.Q.value = 2.5; f.frequency.setValueAtTime(peak, t); f.frequency.setTargetAtTime(cut * 0.35, t + 0.01, 0.12);
    env.gain.setTargetAtTime(1.25, t, 0.004); env.gain.setTargetAtTime(0, t + 0.06, 0.38); rel = 0.12;
  } else {
    notes.forEach((m, k) => { osc('sawtooth', m, -13, 0.085, -0.7); osc('sawtooth', m, 2, 0.085, (k - 1) * 0.3); osc('sawtooth', m, 14, 0.085, 0.7); });
    osc('square', bass, 0, 0.13, 0); osc('triangle', bass, 0, 0.14, 0);
    f.Q.value = 1.6; f.frequency.setValueAtTime(cut * 0.6, t); f.frequency.setTargetAtTime(Math.min(peak, cut * 2), t, 0.03); f.frequency.setTargetAtTime(cut, t + 0.12, 0.2);
    env.gain.setTargetAtTime(1, t, 0.012); rel = 0.09;
  }
  oscs[0].onended = () => nodes.forEach((n) => n.disconnect());
  return {
    f,
    release(tau = rel, at = now()) {
      const r = Math.max(at, t + 0.02);
      env.gain.setTargetAtTime(0, r, tau); if (type === 2) env.gain.setTargetAtTime(0, Math.max(r, t + 0.061), tau);
      oscs.forEach((o) => o.stop(r + tau * 8 + 0.05));
    },
  };
}
function startChord(i) {
  if (chord) chord.release(0.05);
  const { pcs } = chordInfo(i), type = S.chord.sound.on ? S.chord.sound.type : 0;
  let bass = 36 + pcs[0]; if (bass > 45) bass -= 12;
  const t = now() + 0.005, ev = { k: 'chord', notes: voicing(pcs), bass, type, cut: chordCut(), on: t * sr }, v = chordVoice(ev, t);
  const c = chord = { i, type, ev, f: v.f, release(tau) { ev.off = frameNow(); v.release(tau); if (chord === c) chord = null; } };
  if (!S.playing) { pump.anchor = t * sr; pump.next = 0; }
  logHand(ev);
}
const heldChords = new Set();
async function chordOn(i) {
  if (!Number.isInteger(i) || i < 0 || i > 5) return;
  heldChords.add(i);
  if (!ready && !(await init())) return;
  if (!heldChords.has(i) || S.sampling) return;
  wake(); startChord(i);
}
function chordOff(i) { heldChords.delete(i); if (chord && chord.i === i) chord.release(); }

/* Melodi: två remsor, 0 = melodi och 1 = bas. En ton i taget på varje, drar man glider den. */
const leads = [null, null], leadHeld = [null, null];
const leadCut = () => 500 * Math.pow(2, S.chord.lead.amt * 4.6);
/* Steg 0 till 7 i tonarten, från grundton till grundton */
function leadMidi(row, k) {
  const sc = SCALE[scaleOf()], root = row ? (S.key > 9 ? 24 : 36) + S.key : (S.key > 6 ? 48 : 60) + S.key;
  return root + sc[k % 7] + (k > 6 ? 12 : 0);
}
let fuzz = null;
function leadVoice({ row, type, cut }, midi, t) {
  const env = gain(0, N.chordPump), f = filter('lowpass', cut, 1.2, env), nodes = [env, f], oscs = [], glide = 0.022;
  const osc = (wave, off, cents, level, dest = f) => {
    const o = ctx.createOscillator(), g = gain(level, dest);
    o.type = wave; o.frequency.value = hz(midi + off); o.detune.value = cents; o.connect(g); o.start(t);
    oscs.push([o, off]); nodes.push(o, g); return o;
  };
  const bass = row === 1; let rel = 0.09, pluck = null, vib = null;
  if (type === 1) {                                          // Flöjt: ren ton med vibrato som kommer efter en stund
    osc('triangle', 0, 0, bass ? 0.5 : 0.36); osc('sine', 12, 3, 0.08);
    vib = ctx.createOscillator(); const d = gain(0); vib.frequency.value = 5.4; vib.connect(d); oscs.forEach(([o]) => d.connect(o.detune));
    d.gain.setTargetAtTime(bass ? 6 : 16, t + 0.25, 0.2); vib.start(t); nodes.push(vib, d);
    env.gain.setTargetAtTime(1, t, 0.03); rel = 0.12;
  } else if (type === 2) {                                   // Plock: snabbt anslag som dör ut
    osc('sawtooth', 0, 0, 0.24); osc('square', bass ? 0 : 12, 5, bass ? 0.14 : 0.07); if (bass) osc('sine', 0, 0, 0.3);
    f.Q.value = 3; rel = 0.1;
    pluck = (p) => { f.frequency.cancelScheduledValues(p); f.frequency.setTargetAtTime(Math.min(sr * 0.4, cut * 4), p, 0.002); f.frequency.setTargetAtTime(cut * 0.4, p + 0.015, 0.11); env.gain.cancelScheduledValues(p); env.gain.setTargetAtTime(1.1, p, 0.003); env.gain.setTargetAtTime(0.1, p + 0.03, 0.3); };
    pluck(t);
  } else if (type === 3) {                                   // Fuzz: skitig och framåt
    const sh = ctx.createWaveShaper();
    if (!fuzz) { fuzz = new Float32Array(1025); for (let k = 0; k < 1025; k++) fuzz[k] = Math.tanh((k / 512 - 1) * 5) * 0.3; }
    sh.curve = fuzz; sh.connect(f); nodes.push(sh);
    osc('sawtooth', 0, -8, 0.4, sh); osc('sawtooth', bass ? 0 : 7, 8, bass ? 0.4 : 0.22, sh); if (bass) osc('sine', 0, 0, 0.22);
    f.Q.value = 2.5; env.gain.setTargetAtTime(0.85, t, 0.006); rel = 0.06;
  } else {                                                   // Synt: två sågtänder
    osc('sawtooth', 0, -7, 0.17); osc('sawtooth', 0, 7, 0.17); osc(bass ? 'sine' : 'square', bass ? 0 : -12, 0, bass ? 0.36 : 0.07);
    f.frequency.setValueAtTime(Math.min(sr * 0.4, cut * 2.2), t); f.frequency.setTargetAtTime(cut, t, 0.12);
    env.gain.setTargetAtTime(1, t, 0.008);
  }
  oscs[0][0].onended = () => nodes.forEach((n) => n.disconnect());
  return {
    to(m, p = now()) { oscs.forEach(([o, off]) => o.frequency.setTargetAtTime(hz(m + off), p, glide)); pluck?.(p); },
    cut() { if (type !== 2) to(f.frequency, leadCut(), 0.04); },
    release(p = now()) { const r = Math.max(p, t + 0.03); env.gain.cancelScheduledValues(r); env.gain.setTargetAtTime(0, r, rel); for (const o of [...oscs.map((q) => q[0]), vib]) o?.stop(r + rel * 8 + 0.05); },
  };
}
function startNote(row, k) {
  const old = leads[row], m = leadMidi(row, k), t = now() + 0.005; if (old) endNote(row);
  const ev = { k: 'note', row, type: S.chord.lead.on ? S.chord.lead.type : 0, cut: leadCut(), on: t * sr, path: [[t * sr, m]] };
  leads[row] = { ev, k, v: leadVoice(ev, m, t) };
  if (!S.playing) { pump.anchor = t * sr; pump.next = 0; }
  logHand(ev);
}
function endNote(row) { const l = leads[row]; if (!l) return; leads[row] = null; l.ev.off = frameNow(); l.v.release(); }
async function noteOn(row, k) {
  if (row !== 0 && row !== 1) return;
  leadHeld[row] = clamp(k, 0, 7);
  if (!ready && !(await init())) return;
  if (leadHeld[row] === null || S.sampling) return;
  wake(); startNote(row, leadHeld[row]);
}
function noteTo(row, k) {
  if (leadHeld[row] === null) return;
  leadHeld[row] = k = clamp(k, 0, 7);
  const l = leads[row]; if (!l || l.k === k) return;
  l.k = k; const m = leadMidi(row, k); l.ev.path.push([frameNow(), m]); l.v.to(m);
}
function noteOff(row) { leadHeld[row] = null; endNote(row); }

function applyChordSpace() {
  if (!ready) return;
  const f = S.chord.space, v = f.on ? f.amt : 0;
  to(N.chordEcho.gain, f.type === 0 ? v * 0.8 : 0, 0.03);
  if (v && f.type === 1 && !N.chordHall) { N.chordHall = gain(0, N.liveRack.bus('hall')); N.chords.connect(N.chordHall); }
  if (N.chordHall) to(N.chordHall.gain, f.type === 1 ? v : 0, 0.03);
  const on = f.type === 2 && v > 0;
  if (pump.on && !on) to(N.chordPump.gain, 1, 0.03);
  if (!pump.on && on) pump.next = 0;
  pump.on = on;
}
function schedulePump(until) {
  if (!pump.on) return;
  const base = S.playing ? T.start : pump.anchor, spb = T.spb, g = N.chordPump.gain, a = S.chord.space.amt;
  let k = Math.max(pump.next, Math.ceil((frameNow() - base) / spb));
  for (; (base + k * spb) / sr < until; k++) {
    const t = (base + k * spb) / sr;
    g.setTargetAtTime(1 - a * 0.95, t, 0.006); g.setTargetAtTime(1, t + 0.05, spb / sr * 0.2);
  }
  pump.next = k;
}

/* ---------- Kast ---------- */

const throwing = {};           // id -> arg medan det hålls inne
const stutterLen = (arg) => T.spb / [2, 4, 8][Math.round(clamp(arg, 0, 2))];
let perfMode = null;

function throwOn(id, arg = 1) {
  if (!['echo', 'stutter', 'tape', 'lift'].includes(id) || !ready) return;
  const again = id in throwing;
  throwing[id] = arg;
  const port = N.perf.port;
  if (id === 'stutter') { port.postMessage(again ? { len: stutterLen(arg) } : { len: stutterLen(arg), mode: perfMode = 'stutter' }); return; }
  if (again) return;
  if (id === 'tape') port.postMessage({ mode: perfMode = 'tape' });
  if (id === 'lift') port.postMessage({ lift: 1 });
  if (id === 'echo') {
    to(N.echoSend.gain, 1, 0.01); to(N.throwSend.gain, 0.5, 0.01);
    N.voiceRack.hold(true); N.seqRack.hold(true);
  }
}
function throwOff(id) {
  if (!(id in throwing)) return;
  delete throwing[id];
  if (id === perfMode) { perfMode = null; N.perf.port.postMessage({ mode: null }); }
  if (id === 'lift') N.perf.port.postMessage({ lift: 0 });
  if (id === 'echo') {
    to(N.throwSend.gain, 0, 0.02);
    N.voiceRack.hold(false); N.seqRack.hold(false);
    to(N.echoSend.gain, echoLevel(S.fx.echo), 0.02);
  }
}

/* ---------- Sampling ---------- */

let rec = null, samplePromise = null, undoState = null;

const snapshot = () => ({ pads: clone(S.pads), data: [...userData] });
function onTap(chunk) {
  if (!rec || !rec.live) return;
  if (rec.drop > 0) { rec.drop -= chunk.length; return; }
  rec.chunks.push(chunk); rec.len += chunk.length;
  for (let i = 0; i < chunk.length; i++) rec.peak = Math.max(rec.peak, Math.abs(chunk[i]));
  if ((rec.lvl += chunk.length) > sr / 40) { emit('sampleLevel', Math.min(1, rec.peak)); rec.lvl = 0; rec.peak = 0; }
  if (rec.len >= MAX_SAMPLE * sr) sampleStop().then((r) => emit('sampleEnd', r));
}
function sampleStart(kind = 'chop', padIndex = 0) {
  if (rec) return rec.started;
  const r = rec = { kind, pad: isPad(padIndex) ? padIndex : 0, chunks: [], len: 0, peak: 0, lvl: 0, drop: 0, live: false, resume: S.playing };
  samplePromise = null;
  stop(); if (chord) chord.release(0.02);
  if (clipRec) clipStop();
  clipsQuiet();
  S.sampling = kind; changed(false);
  r.started = (async () => {
    const cold = !mic.stream;
    if (!(await openMic('sample'))) { if (rec === r && !samplePromise) { rec = null; S.sampling = null; changed(false); } return false; }
    if (rec !== r || samplePromise) return false;
    to(N.master.gain, 0, 0.01);                              // maskinen ska inte höra sig själv
    r.drop = Math.floor(sr * (cold ? 0.08 : 0.02));
    r.live = true;
    N.tap.port.postMessage(true);
    return true;
  })();
  return r.started;
}
function sampleStop() {
  if (samplePromise) return samplePromise;
  if (!rec) return Promise.resolve({ count: 0 });
  const r = rec;
  samplePromise = (async () => {
    await r.started;
    r.live = false;
    if (ready) { N.tap.port.postMessage(false); to(N.master.gain, 1, 0.01, now() + 0.05); }
    closeMic('sample');
    rec = null; S.sampling = null;
    emit('sampleLevel', 0);
    let result = { count: 0 };
    if (r.len > sr * 0.03) {
      const data = new Float32Array(r.len);
      let o = 0; for (const c of r.chunks) { data.set(c, o); o += c.length; }
      result = r.kind === 'pad' ? fillOne(r.pad, data) : fillChops(data);
    }
    if (result.count && r.kind === 'chop' && (autoPattern || patternEmpty())) { newBeat(); start(false); }
    else if (r.resume) start(false);
    changed();
    return result;
  })();
  return samplePromise;
}
function usePad(i, data, name) {
  const role = S.pads[i].role;
  padTouched[i] = true;
  userData[i] = { data, sr };
  Object.assign(S.pads[i], newPad(i), { role, name, user: true });
  dbPut(i);
}
function fillOne(i, data) {
  const d = trimSingle(data, sr);
  if (!d || !d.length) return { count: 0 };
  undoState = snapshot();
  usePad(i, d, 'Eget ljud');
  return { count: 1, pads: [i] };
}
function fillChops(data) {
  const bits = chop(data, sr, 8);
  if (!bits.length) return { count: 0 };
  undoState = snapshot();
  const pads = [], mine = S.pads.map((p) => p.user);
  let replaced = 0;
  for (const b of bits) {
    // Lediga pads först, så att egna ljud inte skrivs över i onödan
    const find = (ok) => S.pads.findIndex((p, k) => !pads.includes(k) && ok(p, k));
    let i = find((p, k) => p.role === b.role && !mine[k]);
    if (i < 0) i = find((p, k) => !mine[k]);
    if (i < 0) i = find((p) => p.role === b.role);
    if (i < 0) i = find(() => true);
    if (i < 0) break;
    if (mine[i]) replaced++;
    usePad(i, b.data, 'Egen ' + (ROLE_LABELS[b.role] || ROLE_LABELS[ROLES.indexOf(b.role)] || 'bit').toLowerCase());
    pads.push(i);
  }
  return { count: pads.length, pads, replaced };
}
function undoPads() {
  if (!undoState) return false;
  const back = undoState;
  undoState = snapshot();                                    // en gång till gör om
  back.pads.forEach((p, i) => {
    const was = userData[i];
    Object.assign(S.pads[i], p); userData[i] = back.data[i]; padTouched[i] = true;
    if (was !== userData[i]) dbPut(i);
  });
  changed();
  return true;
}

function newBeat(styleId) {
  const st = STYLES.find((s) => s.id === styleId) || STYLES.find((s) => s.id === S.style) || STYLES[0];
  const b = makeBeat(st.id, Math.floor(Math.random() * 1e9), S.pads.filter((p) => p.user).map((p) => p.role));
  usePattern(b); S.style = st.id; if (S.kitAuto) { S.kit = STYLE_KIT[st.id] || 'trap'; setDrums(); }
  if (!S.song.blocks.length) setBpm(b.bpm || st.bpm);      // sång och loopar i låten är inspelade i sitt tempo
  changed();
}
function usePattern(b) {
  S.pattern = Array.from({ length: PAD_COUNT }, (_, i) => Array.from({ length: STEPS }, (_, k) => clamp(b.pattern[i] && b.pattern[i][k], 0, 1)));
  S.swing = clamp(b.swing, 0, 0.6);
  autoPattern = true;
}
function setBpm(v) {
  if (S.loops.some((l) => l.state !== 'empty')) return false;
  tempo(v); changed();
  return true;
}

/* ---------- Ta upp hela mixen ---------- */

let take = null, takeUrl = null;
/* Det som sparas får en egen slutmix: jämnare styrka, fylligare botten, lite luft och ett fast tak */
function buildFinish(src, dest) {
  const f = N.finish = new AudioWorkletNode(ctx, 'finish', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelInterpretation: 'speakers' });
  const low = filter('lowshelf', 110), air = filter('highshelf', 7500), c = ctx.createDynamicsCompressor();
  low.gain.value = 2; air.gain.value = 2;
  c.threshold.value = -17; c.knee.value = 10; c.ratio.value = 2.4; c.attack.value = 0.02; c.release.value = 0.2;
  src.connect(f); f.connect(low); low.connect(air); air.connect(c); c.connect(gain(1.5, limiter(dest)));
}
async function takeStart(song) {
  if (take) return true;
  if (!(await init())) return false;
  if (take) return true;
  if (!window.MediaRecorder || !ctx.createMediaStreamDestination) return fail('noRecorder', 'Webbläsaren kan inte spela in ljud. Uppdatera den och försök igen.');
  if (!N.takeDest) { N.takeDest = ctx.createMediaStreamDestination(); buildFinish(N.take, N.takeDest); }
  N.finish.port.postMessage(0);
  const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported(m));
  try {
    const mr = new MediaRecorder(N.takeDest.stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 256000 });
    const k = take = { mr, chunks: [], done: null };
    mr.ondataavailable = (e) => { if (e.data && e.data.size) k.chunks.push(e.data); };
    k.done = new Promise((res) => { mr.onstop = res; mr.onerror = res; });
    mr.start(1000);
  } catch { take = null; return fail('recorder', 'Inspelningen gick inte att starta. Försök igen.'); }
  takeVoice = song === true ? null : { l: [], r: [], d: [], len: 0, top: 0, lv: S.levels.voice, snd: soundNow() }; tapSync();
  S.recording = true; changed(false);
  return true;
}
async function takeStop() {
  const k = take;
  if (!k) return null;
  take = null; tapSync(); S.recording = false; changed(false);
  if (k.mr.state !== 'inactive') k.mr.stop();
  await k.done;
  const mime = (k.mr.mimeType || (k.chunks[0] && k.chunks[0].type) || 'audio/webm').split(';')[0];
  const blob = new Blob(k.chunks, { type: mime });
  if (!blob.size) { fail('recorder', 'Inspelningen blev tom. Försök igen.'); return null; }
  if (takeUrl) URL.revokeObjectURL(takeUrl);
  takeUrl = URL.createObjectURL(blob);
  return { blob, url: takeUrl, voice: takeVoice ? takeVoice.top > 0.02 : null, ext: mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm' };
}

/* ---------- Hitta tonart ---------- */

let finding = null, findStarted = null;
const PROFILE = {
  major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
};
function findKeyStart() {
  if (S.findingKey) return findStarted;
  S.findingKey = true; finding = null; changed(false);
  return (findStarted = (async () => {
    if (S.mic === 'off') {
      if (!(await openMic('key')) || !S.findingKey) {
        closeMic('key');
        if (S.findingKey) { S.findingKey = false; changed(false); }
        return false;
      }
      monitor(false); to(mic.gate.gain, 1, 0.01, now() + 0.1);
    }
    finding = [];
    return true;
  })());
}
function findKeyStop() {
  if (!S.findingKey) return null;
  S.findingKey = false;
  const got = finding || []; finding = null;
  if (mic.gate && S.mic !== 'live' && S.mic !== 'silent') to(mic.gate.gain, 0, 0.005);
  closeMic('key');
  changed(false);
  if (got.length < 25) return null;
  // Folk nynnar sällan i exakt 440: räkna ut hur snett det ligger och rätta först
  let x = 0, y = 0;
  for (const [m] of got) { x += Math.cos(2 * Math.PI * m); y += Math.sin(2 * Math.PI * m); }
  const off = Math.atan2(y, x) / (2 * Math.PI), h = new Array(12).fill(0);
  for (const [m] of got) { const r = Math.round(m - off); h[((r % 12) + 12) % 12] += Math.max(0, 1 - 2 * Math.abs(m - off - r)); }
  const corr = (p, k) => {
    const mh = h.reduce((a, b) => a + b) / 12, mp = p.reduce((a, b) => a + b) / 12;
    let s = 0, a = 0, b = 0;
    for (let i = 0; i < 12; i++) { const u = h[(i + k) % 12] - mh, v = p[i] - mp; s += u * v; a += u * u; b += v * v; }
    return s / Math.sqrt(a * b + 1e-9);
  };
  let best = null, top = -1;
  for (const mode of ['minor', 'major']) for (let key = 0; key < 12; key++) { const c = corr(PROFILE[mode], key); if (c > top) { top = c; best = { key, mode }; } }
  if (top < 0.3) return null;
  E.setKey(best.key, best.mode);
  return best;
}

/* ---------- Flera låtar ---------- */

/* Låten man har framme ligger i 'pads' och sparas hela tiden. De andra ligger färdigpackade i 'songs'. */
const book = { cur: null, list: [] };                       // list: {id, name, at, bpm, loops, clips, secs}
let bookBusy = false, asked = false;
function keepStorage() { if (asked) return; asked = true; navigator.storage?.persist?.().catch(() => {}); }   // be telefonen att inte städa bort låtarna
const count = () => ({ at: Date.now(), bpm: Math.round(S.bpm), loops: loopSound.filter(Boolean).length, clips: clipData.filter(Boolean).length, secs: songLen() * 60 / S.bpm });
const mine = () => book.list.find((s) => s.id === book.cur);
function freeName() { let n = 1; while (book.list.some((s) => s.name === `Låt ${n}`)) n++; return `Låt ${n}`; }
const meta = () => ({ cur: book.cur, list: book.list });

async function loadList() {
  const d = await db();
  if (d) await new Promise((res) => {
    try { const q = d.transaction('meta').objectStore('meta').get('songs'); q.onerror = res; q.onsuccess = () => { const v = q.result; if (v && Array.isArray(v.list) && v.list.some((s) => s.id === v.cur)) Object.assign(book, v); res(); }; } catch { res(); }
  });
  if (!mine()) { book.cur = newId(); book.list = [{ id: book.cur, name: freeName(), ...count() }]; saveList(); }
  S.title = mine().name; changed(false);
}
async function saveList() {
  const d = await db(); if (!d) return;
  try { d.transaction('meta', 'readwrite').objectStore('meta').put(meta(), 'songs'); } catch { dbPromise = null; }
}
/* Väntar tills allt verkligen är skrivet. false om det inte fick plats. */
const written = (tx) => new Promise((res) => { tx.oncomplete = () => res(true); tx.onabort = tx.onerror = () => res(false); });

function packSong() {
  const used = new Set(S.song.blocks.map((b) => b.a));
  return clone2({
    settings: settings(), loops: loopSound.map((_, i) => loopRow(i)),
    clips: clipData.map((c, i) => c && { ...plain(c), id: c.id, vol: S.clips[i].vol }),
    pads: userData.map((u, i) => u && { data: u.data, sr: u.sr, pad: clone(S.pads[i]) }),
    assets: [...used].filter((id) => assets.has(id)).map((id) => [id, plain(assets.get(id))]),
  });
}
const clone2 = (o) => ({ ...o, settings: clone(o.settings) });   // ljuden ändras aldrig på plats, så de behöver inte kopieras

/* Städar bordet och lägger fram en annan låt */
function layOut(p) {
  if (S.playing) stop(); hush(); if (chord) chord.release(0.02); endNote(0); endNote(1); clipsQuiet();
  if (clipRec) clipStop();
  if (ready) for (let i = 0; i < 5; i++) N.looper.port.postMessage({ type: 'clear', i });
  undoLoop.length = undoSong.length = 0; redo = last = clipGone = undoState = null; composing++;
  assets.clear(); Object.values(padSaves).forEach(clearTimeout); clearTimeout(clipVolT); clearTimeout(loopSaveT);
  for (let i = 0; i < PAD_COUNT; i++) { userData[i] = null; Object.assign(S.pads[i], newPad(i)); padTouched[i] = true; }
  for (let i = 0; i < CLIP_COUNT; i++) { clipData[i] = null; clipTouched[i] = false; Object.assign(S.clips[i], { state: 'empty', vol: 1, dur: 0 }); }
  for (let i = 0; i < 4; i++) { loopSound[i] = null; loopBusy[i] = null; loopTouched[i] = false; Object.assign(S.loops[i], { state: 'empty', vol: 0.9, dub: null }); }
  S.song.blocks = []; S.song.beat = []; S.song.pos = 0; S.beatOff = false; S.pattern = emptyPattern();
  loadSettings(p.settings); setDrums(); T.stepF = stepFrames(S.bpm); T.spb = T.stepF * 4;
  p.pads.forEach((v, i) => { if (v) { userData[i] = { data: v.data, sr: v.sr }; mergePad(S.pads[i], v.pad || {}); S.pads[i].user = true; } });
  p.assets.forEach(([id, v]) => loadAsset(id, { ...v })); p.clips.forEach((v, i) => v && loadClip(i, { ...v })); p.loops.forEach((v, i) => v && loadLoop(i, { ...v }));
  S.song.blocks = S.song.blocks.filter((b) => assets.has(b.a));
  lastNotes = null; pump.next = 0; loopFlags();
  if (ready) {
    sendTransport(); for (const r of [N.voiceRack, N.seqRack, N.liveRack]) r.time();
    sendVoice(); applyEcho(); applySpace(); applyChordSpace(); for (const n in S.levels) setLevel(n, S.levels[n]);
    // Det gamla måste hinna tona ut ur ljudtråden först
    sendLoops();
  }
}
/* Skriver den framlagda låten som arbetsyta, i samma svep som listan */
async function writeDesk(p) {
  const d = await db(); saveSettings(); if (!d) return true;
  const tx = d.transaction(['pads', 'meta'], 'readwrite'), st = tx.objectStore('pads'), ok = written(tx);
  st.clear(); tx.objectStore('meta').put(meta(), 'songs');
  p.pads.forEach((v, i) => v && st.put(v, i)); p.clips.forEach((v, i) => v && st.put(v, 'clip' + i));
  p.loops.forEach((v, i) => v && st.put(v, 'loop' + i)); p.assets.forEach(([id, v]) => st.put(v, 'a:' + id));
  return ok;
}
/* Lägger undan låten man har framme. Går det inte byter vi inte. */
async function putAway() {
  await E.ready; await Promise.all(loopBusy);
  const d = await db(); if (!d) return fail('noStore', 'Webbläsaren sparar inget här (privat läge?), så det går bara att ha en låt.');
  Object.assign(mine(), count());
  const tx = d.transaction(['songs', 'meta'], 'readwrite'), ok = written(tx);
  try { tx.objectStore('songs').put(packSong(), book.cur); tx.objectStore('meta').put(meta(), 'songs'); } catch (e) { console.error(e); return fail('full', 'Låten gick inte att spara. Inget är ändrat.'); }
  return (await ok) || fail('full', 'Telefonens lagring är full, så låten gick inte att lägga undan. Inget är ändrat.');
}
async function swapTo(id, p, name) {
  if (!book.list.some((s) => s.id === id)) book.list.unshift({ id, name, at: Date.now() });
  book.cur = id; layOut(p); S.title = mine().name; Object.assign(mine(), count());
  await writeDesk(p); changed(false); emit('songSwap');
  return true;
}
const oneAtATime = (fn) => async (...a) => { if (bookBusy) return false; bookBusy = true; try { return await fn(...a); } catch (e) { console.error(e); return fail('song', 'Något gick fel med låtarna. Försök igen.'); } finally { bookBusy = false; } };
const calm = () => { if (S.recording || S.sampling) return fail('busy', 'Avsluta inspelningen först.'); if (S.playing) stop(); if (clipRec) clipStop(); return true; };

const songOpen = oneAtATime(async (id) => {
  if (id === book.cur || !book.list.some((s) => s.id === id) || !calm()) return false;
  const d = await db(), p = d && await new Promise((res) => { const q = d.transaction('songs').objectStore('songs').get(id); q.onsuccess = () => res(q.result); q.onerror = () => res(null); });
  if (!p) return fail('noSong', 'Låten gick inte att öppna.');
  return (await putAway()) && swapTo(id, p);
});
/* Ny låt: tomt bord, men samma röstljud, tonart och egna pads */
const songNew = oneAtATime(async () => {
  if (!calm() || !(await putAway())) return false;
  const p = packSong(); Object.assign(p, { loops: [], clips: [], assets: [] }); p.settings.song = { snap: S.song.snap, blocks: [], beat: [] };
  await swapTo(newId(), p, freeName()); newBeat(); return true;
});
const songCopyAll = oneAtATime(async () => {
  if (!calm() || !(await putAway())) return false;
  const base = mine().name.replace(/ \(\d+\)$/, '').slice(0, 24); let n = 2; while (book.list.some((s) => s.name === `${base} (${n})`)) n++;
  return swapTo(newId(), packSong(), `${base} (${n})`);
});
function songName(id, name) {
  const s = book.list.find((q) => q.id === id), v = [...String(name).trim()].slice(0, 28).join(''); if (!s || !v) return false;
  s.name = v; if (id === book.cur) S.title = v; saveList(); changed(false); return true;
}
const songRemove = oneAtATime(async (id) => {
  if (id === book.cur || !book.list.some((s) => s.id === id)) return false;
  book.list = book.list.filter((s) => s.id !== id);
  const d = await db(); if (!d) return false;
  const tx = d.transaction(['songs', 'meta'], 'readwrite'), ok = written(tx); tx.objectStore('songs').delete(id); tx.objectStore('meta').put(meta(), 'songs');
  return ok;
});
const songs = () => { const m = mine(); if (m) Object.assign(m, { ...count(), at: m.at }); return { cur: book.cur, list: book.list.map((s) => ({ ...s })) }; };

/* ---------- Utåt ---------- */

function setLevel(name, v) {
  if (!(name in S.levels)) return;
  S.levels[name] = clamp(v, 0, 1.5);
  if (ready) {
    const g = GAIN[name] * S.levels[name];
    const nodes = { voice: [N.voiceBus], loops: [N.loopLevel], chords: [N.chords], beat: [N.padSeq, N.padLive, ...Object.values(N.padSends)] }[name];
    nodes.forEach((n) => to(n.gain, g));
  }
  changed();
}

function position() {
  const out = { beat: 0, bar: 0, step: 0, count: 0, loopFrac: [0, 0, 0, 0] };
  if (!ready || !S.playing) { out.song = S.song.pos; return out; }
  const h = heardFrame(), beat = (h - T.start) / T.spb;
  if (beat < 0) { out.song = S.song.on ? 0 : S.song.pos; if (T.count) out.count = clamp(Math.ceil(-beat), 1, 4); return out; }
  out.song = S.song.on ? beat : S.song.pos;
  out.beat = beat; out.bar = Math.floor(beat / 4); out.step = Math.floor(beat * 4) % STEPS;
  if (S.song.on) return out;
  S.loops.forEach((L, i) => {
    if (L.state === 'empty' || L.state === 'armed') return;
    const r = L.state === 'rec' && recQ.find((q) => q.i === i);
    out.loopFrac[i] = r ? clamp((h - r.at) / r.len, 0, 1) : ((h - T.start) % L.len) / L.len;
  });
  return out;
}

export const E = {
  state: S,
  on(name, fn) { (listeners[name] = listeners[name] || new Set()).add(fn); return () => E.off(name, fn); },
  off(name, fn) { if (listeners[name]) listeners[name].delete(fn); },
  init,

  setTune(v) { S.tune = clamp(v, 0, 1); sendVoice(); changed(); },
  setKey(key, mode = S.mode) {
    const k = ((Math.round(+key || 0) % 12) + 12) % 12, m = ['minor', 'major', 'all'].includes(mode) ? mode : S.mode;
    if (k === S.key && m === S.mode) return;
    S.key = k; S.mode = m; lastNotes = null;
    sendVoice(); refreshDemo(); changed();
  },
  setFx(id, patch) {
    if (!S.fx[id]) return;
    mergeFx(S.fx[id], patch);
    if (id === 'echo') applyEcho(); else { if (id === 'space') applySpace(); sendVoice(); }
    changed();
  },
  setBpm, setLevel,

  micOn, micOff, demoOn,
  play, stop, toggle() { if (S.playing) { stop(); return Promise.resolve(false); } return play(); },

  padHit,
  setPad(i, patch) { if (!isPad(i) || !patch) return; padTouched[i] = true; mergePad(S.pads[i], patch); savePad(i); changed(); },
  setPadFx(i, id, patch) { if (!isPad(i) || !S.pads[i].fx[id]) return; mergeFx(S.pads[i].fx[id], patch, 2); savePad(i); changed(); },
  kits: KITS, kitOf,
  /* null: följ stilen */
  setKit(id) { S.kitAuto = !id; S.kit = isKit(id) ? id : STYLE_KIT[S.style] || 'trap'; setDrums(); changed(); return needKit(S.kit); },
  /* Byter ljud på en pad, null: följ setet. Ett eget ljud läggs undan i ångra. */
  setPadSound(i, id) {
    if (!isPad(i)) return;
    if (S.pads[i].user) { undoState = snapshot(); userData[i] = null; Object.assign(S.pads[i], newPad(i)); padTouched[i] = true; dbPut(i); }
    S.pads[i].src = isKit(id) ? id : null; changed(); return needKit(kitOf(i));
  },
  /* En takt smakprov av setet när inget annat spelar */
  async kitTaste() {
    if (S.playing || S.sampling || !(await init())) return;
    wake(); const t = now() + 0.03;
    [[0, 0, 1], [2, 0, 0.9], [2, 1, 0.45], [S.kit === 'house' ? 3 : 1, 2, 1], [2, 2, 0.9], [2, 3, 0.45], [0, 3, 0.8], [4, 4, 0.8], [0, 5, 1], [S.kit === 'house' ? 3 : 1, 6, 1], [8, 7, 0.7]].forEach(([i, k, v]) => hit(i, v, t + k * 0.17, false));
  },
  /* Tillbaka till inbyggt ljud, volym och klipp, utan effekter. Beatet rörs inte. */
  resetPads(list) {
    list = list.filter(isPad); if (!list.length) return;
    undoState = snapshot();
    for (const i of list) { padTouched[i] = true; userData[i] = null; Object.assign(S.pads[i], newPad(i)); dbPut(i); }
    changed();
  },
  padData(i) { return isPad(i) ? padSource(i).data : null; },

  sampleStart, sampleStop, undoPads,
  toggleStep(i, step) {
    if (!isPad(i) || !(step >= 0 && step < STEPS)) return;
    S.pattern[i][step] = S.pattern[i][step] ? 0 : 0.9; autoPattern = false; changed();
  },
  clearPattern() { S.pattern.forEach((r) => r.fill(0)); autoPattern = true; changed(); },
  newBeat,
  setLiveRec(on) { S.liveRec = !!on; changed(false); },

  loopTap, loopDub, loopClear, loopMic, loopUndo, loopRedo, setSnapHand, arrStart, arrStop,
  setBeatOff(v) { S.beatOff = !!v; if (arr) arr.beat.push([arrBeat(), !v]); changed(false); },
  songs, songOpen, songNew, songCopyAll, songName, songRemove,
  loopVol(i, v) { if (!isLoop(i)) return; S.loops[i].vol = clamp(v, 0, 1.2); loopGain(i); changed(false); },
  reSound, clipUse, songUse, dropAsset, hear, hush, hearing: () => !!heard, paintOn, unpainted, stutterStep,
  hearTime() { if (!heard) return null; const t = heard.from + Math.max(0, now() - lat - heard.t); return heard.loop ? wrapLoop(t, heard.loop) : t; }, soundNow, clipAsset: (i) => (isClip(i) ? clipData[i] : null),
  songAdd, songAddLoop, songSet, songCopy, songDel, songSplit, songBeat, songMark, songUnmark, songUndo, songPlay, songSeek, songExport, songLen, blockEnd,
  songSnap(on) { S.song.snap = !!on; changed(); }, asset: (id) => assets.get(id) || null,
  clipTap, clipClear, clipUndo, clipVol, clipFromTake, clipsQuiet,
  clipData(i) { return isClip(i) && clipData[i] ? clipData[i].l : null; },
  clipTime(i) { return clipRec && clipRec.i === i ? clipRec.len / sr : clipPlay[i] ? clamp(now() - lat - clipPlay[i].t, 0, S.clips[i].dur) : 0; },
  setLoopBars(n) { if ([1, 2, 4].includes(n)) { S.loopBars = n; changed(); } },

  chordOn, chordOff, noteOn, noteTo, noteOff,
  noteNames: () => Array.from({ length: 8 }, (_, k) => NAMES[(S.key + SCALE[scaleOf()][k % 7]) % 12]),
  chordNames() { return [0, 1, 2, 3, 4, 5].map((i) => { const c = chordInfo(i); return NAMES[c.pcs[0]] + (c.minor ? 'm' : ''); }); },
  setChordFx(id, patch) {
    if (!S.chord[id]) return;
    mergeFx(S.chord[id], patch, id === 'space' ? 2 : 3);
    if (id === 'space') applyChordSpace();
    else if (id === 'lead') leads.forEach((l) => l?.v.cut());
    else if (chord && chord.type !== 2) to(chord.f.frequency, chordCut(), 0.04);
    changed();
  },

  throwOn, throwOff, takeStart, takeStop, findKeyStart, findKeyStop, position,
};

const padSaves = {};
function savePad(i) {
  if (!userData[i]) return;
  clearTimeout(padSaves[i]); padSaves[i] = setTimeout(() => dbPut(i), 500);
}

/* ---------- Uppstart ---------- */

let loaded = false;
try { loaded = loadSettings(readSettings()); } catch (e) { console.error(e); }   // trasig lagring får aldrig stoppa appen
if (!loaded) {
  const trap = STYLES.find((s) => /trap/i.test(s.id + s.name)) || STYLES[0];
  const b = makeBeat(trap.id, 7, []);
  usePattern(b); S.style = trap.id; S.bpm = clamp(b.bpm || trap.bpm, 60, 200);
}
if (!S.style) S.style = STYLES[0].id;
tempo(S.bpm);
needKit(S.kit); E.ready = loadPads();
window.addEventListener('pagehide', () => { if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; saveSettings(); } });
