/* Klanglabbet – gränssnittet. Allt ljud sköts av engine.js. */
import { E } from './engine.js?v=14';
import { STYLES } from './sampler.js?v=14';
import { makeTimeline } from './timeline.js?v=14';
import { paintSheet } from './paint.js';
import { h, setText, clamp, gesture, holdKey, fxTile, knob, sheet, sheetOpen } from './controls.js';

const $ = (id) => document.getElementById(id);
const S = E.state;
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], all: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
const MODES = [['minor', 'Moll'], ['major', 'Dur'], ['all', 'Alla']];
const FX = [
  ['harm', 'KÖR', ['Oktaver', 'Ters', 'Ackord', 'Folkhop']],
  ['robot', 'ROBOT', ['Följer', 'Ackord', 'Maskin']],
  ['body', 'KROPP', ['Monster', 'Mörk', 'Ljus', 'Alien']],
  ['dirt', 'SMUTS', ['Varm', 'Radio', 'Krossad']],
  ['sway', 'SVAJ', ['Bred', 'Jet', 'Band', 'Snurr']],
  ['pump', 'HACK', ['Pump', '1/8', '1/16', 'Galopp']],
  ['echo', 'EKO', ['Slap', 'Takt', 'Pingpong', 'Dub']],
  ['space', 'RYMD', ['Rum', 'Plåt', 'Hall', 'Skimmer']],
];
const PADFX = [
  ['tone', 'TON', ['Hel', 'Kort', 'Klipp']],
  ['filter', 'FILTER', ['Mörkt', 'Tunt', 'Svep']],
  ['space', 'RYMD', ['Eko', 'Rum', 'Hall']],
  ['power', 'KRAFT', ['Fet', 'Krossad', 'Sub']],
];
const THROWS = [['echo', 'EKOKAST'], ['stutter', 'STUTTER'], ['tape', 'BANDSTOPP'], ['lift', 'LYFT']];

/* Färdiga ljud: bara utgångslägen för TUNE och rutorna. id: [mängd, steg] */
const SOUNDS = [
  ['T-Pain', 0.86, { harm: [0.28, 1], sway: [0.4, 0], dirt: [0.18, 0], space: [0.16, 1] }],
  ['Ultra', 1, { harm: [0.7, 3], sway: [0.6, 0], dirt: [0.35, 0], space: [0.22, 3] }],
  ['Midnatt', 0.72, { body: [0.55, 1], dirt: [0.4, 0], sway: [0.5, 2], echo: [0.38, 2], space: [0.25, 2] }],
  ['Vocoder', 1, { robot: [1, 1], sway: [0.5, 0], space: [0.14, 1] }],
  ['Maskin', 0.9, { robot: [1, 2], dirt: [0.4, 1], pump: [0.75, 2] }],
  ['Demon', 0.55, { body: [1, 0], dirt: [0.5, 2], space: [0.4, 0] }],
  ['Sönder', 1, { dirt: [1, 2], pump: [0.9, 3], sway: [0.9, 2] }],
  ['Folkhop', 0.6, { harm: [1, 3], space: [0.5, 0] }],
  ['Katedral', 0.62, { harm: [0.55, 0], space: [0.75, 3] }],
  ['Rave', 1, { body: [0.65, 2], harm: [0.45, 2], pump: [1, 0], sway: [0.7, 1] }],
  ['Radio', 0.45, { dirt: [0.85, 1], echo: [0.4, 0] }],
  ['Dub', 0.7, { sway: [0.35, 0], echo: [0.62, 3] }],
  ['Ren', 0, {}],
].map(([name, tune, fx]) => ({ name, tune, fx }));

/* ---------- Eget minne ---------- */
const STORE = 'klanglabbet2-ui';
const ui = { tab: 'voice', sound: null, dirty: false, sel: 0, own: [], fresh: true, tips: 0, padTip: false };
try { Object.assign(ui, JSON.parse(localStorage.getItem(STORE)) || {}); } catch { /* privat läge */ }
if (!Array.isArray(ui.own)) ui.own = [];
ui.sel = clamp(ui.sel | 0, 0, 11);
ui.clip = clamp(ui.clip | 0, 0, 7);
if (ui.v !== 2) { ui.v = 2; for (const s of ui.own) if (s?.fx?.space) s.fx.space[1] = [0, 2, 2, 3][s.fx.space[1]] ?? 0; }   // rummen bytte plats
let saveT = 0;
const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify({ ...ui, fresh: false })); } catch { /* fullt */ } }, 200); };

/* ---------- Start av ljudet ---------- */
let ready = false, micChosen = null;
async function wake() { try { await E.init(); ready = true; } catch (e) { fail(e); } }
for (const ev of ['pointerup', 'click', 'touchend', 'keydown']) addEventListener(ev, wake, { capture: true, passive: true });
addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') wake(); }, true);
const fail = (e) => { console.error(e); say(e?.message && /[åäö]/i.test(e.message) ? e.message : 'Något gick fel med ljudet. Prova igen.'); };
const attempt = async (fn) => { try { return await fn(); } catch (e) { fail(e); return undefined; } };

/* Inga oavsiktliga zoomningar, menyer eller markeringar. */
for (const ev of ['gesturestart', 'contextmenu', 'dragstart']) document.addEventListener(ev, (e) => e.preventDefault());
document.addEventListener('selectstart', (e) => { if (e.target.nodeName !== 'INPUT') e.preventDefault(); });
$('device').addEventListener('mousedown', (e) => { if (e.target.closest('button,.knob')) e.preventDefault(); });
$('device').addEventListener('touchmove', (e) => { if (!e.target.closest('.key,.tabs,.soft,.msg,.seg')) e.preventDefault(); }, { passive: false });
/* Svep från skärmkanten ska inte kasta looparna: första bakåt stannar kvar här. */
addEventListener('click', (e) => { if (!e.target.closest?.('.back') && !history.state?.kl) history.pushState({ kl: 1 }, ''); }, true);
addEventListener('popstate', () => say('Gå bakåt en gång till för att lämna. Allt är sparat.', null, 4000));
/* Knappar som ska svara även när ett annat finger håller något. */
const press2 = (el, fn) => gesture(el, { axes: [], tap: fn });

/* ---------- Meddelanden på skärmen ---------- */
let sayT = 0;
function say(text, action, ms) {
  const m = $('msg'), kids = [h('span', {}, text)];
  if (action) kids.push(h('button', { type: 'button', onclick: () => { m.classList.remove('show'); action[1](); } }, action[0]));
  m.replaceChildren(...kids); m.classList.add('show');
  clearTimeout(sayT); sayT = setTimeout(() => m.classList.remove('show'), ms || (action ? 7000 : 3200));
}

/* ---------- LCD: tillfällig stor visning ---------- */
let over = null, overT = 0;
const show = (o) => { clearTimeout(overT); over = o; $('lcd').classList.add('ov'); dirty = true; };
const hide = (ms = 650) => { clearTimeout(overT); overT = setTimeout(() => { over = null; $('lcd').classList.remove('ov'); dirty = true; }, ms); };

/* ---------- Röst ---------- */
const zone = (v) => (v <= 0 ? 'AV' : v < 0.35 ? 'PUTSAD' : v < 0.65 ? 'POPP' : v < 0.88 ? 'T-PAIN' : 'ULTRA MAX');
const touched = () => { if (!ui.dirty) { ui.dirty = true; persist(); } queue(); };
const drawKnob = knob($('knob'), {
  get: () => S.tune, zone,
  set: (v) => { E.setTune(v); touched(); },
  show: () => show({ kind: 'tune', v: S.tune }), hide,
  tip: () => say('Dra uppåt för mer. Dubbeltryck ger ULTRA MAX.'),
});
const fxTiles = FX.map(([id, label, types]) => fxTile({
  label, types, get: () => S.fx[id], set: (p) => { E.setFx(id, p); touched(); }, show: (i) => show({ kind: 'xy', ...i }), hide, wake: 0.65,
  turnedOn: () => { if (ui.tips < 3) { ui.tips++; persist(); say(`Dra uppåt för mer. Dra i sidled för ${types.filter((t, k) => k !== S.fx[id].type).slice(0, 2).join(' eller ')}.`, null, 5500); } },
  sideways: () => { if (ui.tips < 3) { ui.tips = 3; persist(); } },
}));
$('fx').append(...fxTiles.map((t) => t.el));

const allSounds = () => [...SOUNDS, ...ui.own];
function applySound(s) {
  E.setTune(s.tune);
  for (const [id] of FX) {
    const f = s.fx[id];
    E.setFx(id, f ? { on: true, amt: f[0], type: f[1] } : { on: false });
  }
  ui.sound = s.name; ui.dirty = false; persist(); queue();
}
function stepSound(d) {
  const all = allSounds(), i = all.findIndex((s) => s.name === ui.sound);
  applySound(all[((i < 0 ? (d > 0 ? -1 : 0) : i) + d + all.length) % all.length]);
}
const current = () => ({ tune: S.tune, fx: Object.fromEntries(FX.filter(([id]) => S.fx[id].on).map(([id]) => [id, [+S.fx[id].amt.toFixed(3), S.fx[id].type]])) });

press2($('sPrev'), () => stepSound(-1));
press2($('sNext'), () => stepSound(1));
$('sName').append(h('span'));
$('sName').onclick = soundSheet;
$('rnd').onclick = () => {
  const pick = [...FX].sort(() => Math.random() - 0.5).slice(0, 2 + Math.floor(Math.random() * 3));
  const fx = {};
  for (const [id, , types] of pick) fx[id] = [0.4 + Math.random() * 0.6, Math.floor(Math.random() * types.length)];
  if (fx.echo) fx.echo[0] = 0.2 + Math.random() * 0.35; if (fx.space) fx.space[0] = 0.15 + Math.random() * 0.4;   // de andra ska höras också
  applySound({ name: 'Slumpat', tune: Math.random() < 0.45 ? 1 : 0.6 + Math.random() * 0.28, fx });
};
$('save').onclick = () => sheet('Spara ljudet', (close) => {
  let n = 1; while (allSounds().some((s) => s.name === `Mitt ljud ${n}`)) n++;
  const inp = h('input', { class: 'name-in', type: 'text', maxlength: '18', value: `Mitt ljud ${n}`, 'aria-label': 'Namn på ljudet', autocomplete: 'off', enterkeyhint: 'done' });
  const go = () => {
    const name = [...inp.value.trim()].slice(0, 18).join('') || `Mitt ljud ${n}`;
    if (SOUNDS.some((s) => s.name.toLowerCase() === name.toLowerCase())) { note.textContent = 'Det namnet är upptaget. Välj ett annat.'; return; }
    ui.own = [...ui.own.filter((s) => s.name !== name), { name, ...current() }];
    ui.sound = name; ui.dirty = false; persist(); queue(); close(); say(`"${name}" är sparat.`);
  };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  inp.addEventListener('focus', () => inp.select());
  const note = h('p', { role: 'status' }, 'Det hamnar bland dina ljud på den här telefonen.');
  return [inp, note, h('button', { class: 'key sig', type: 'button', onclick: go }, 'Spara')];
});

function soundSheet() {
  sheet('Välj ljud', (close) => {
    const pick = (s) => () => { applySound(s); close(); };
    const box = h('div', { class: 'sbody', style: 'padding:0;margin:0' });
    const fill = () => box.replaceChildren(
      h('div', { class: 'g3' }, SOUNDS.map((s) => h('button', { class: 'key', type: 'button', 'aria-pressed': String(s.name === ui.sound), onclick: pick(s) }, s.name))),
      h('h3', {}, 'Mina ljud'),
      ...(ui.own.length ? ui.own.map((s) => h('div', { class: 'own' },
        h('button', { class: 'key', type: 'button', 'aria-pressed': String(s.name === ui.sound), onclick: pick(s) }, h('span', {}, s.name)),
        sure(h('button', { class: 'key', type: 'button', 'aria-label': `Ta bort ${s.name}` }), '×', '?', () => { ui.own = ui.own.filter((o) => o !== s); if (ui.sound === s.name) ui.dirty = true; persist(); queue(); fill(); }),
      )) : [h('p', {}, 'Vrid ihop något eget och tryck SPARA, så hamnar det här.')]));
    fill();
    return [box];
  });
}
/* Två tryck för att ta bort något. */
function sure(btn, label, ask, fn) {
  let t = 0; btn.textContent = label;
  btn.addEventListener('click', () => {
    if (t) { clearTimeout(t); t = 0; btn.textContent = label; btn.classList.remove('sure', 'sig'); fn(); return; }
    btn.textContent = ask; btn.classList.add('sure'); if (btn.classList.contains('key')) btn.classList.add('sig');
    t = setTimeout(() => { t = 0; btn.textContent = label; btn.classList.remove('sure', 'sig'); }, 2500);
  });
  return btn;
}

/* Mick */
const MIC = { off: 'MICK', live: 'HÖRLURAR', silent: 'UTAN LURAR', demo: 'DEMORÖST' };
async function startMic(kind, quiet) {
  micChosen = kind;
  const ok = await attempt(() => (kind === 'demo' ? E.demoOn() : E.micOn(kind === 'live')));
  if (!ok) micChosen = null;
  else if (kind === 'silent' && !quiet && !S.recording && ui.tab !== 'song') say('Du hörs inte i högtalaren. Spela in på en knapp och lyssna efteråt.', ['SÅNG', () => setTab('song')], 9000);
  queue();
}
let micHold = 0, micLong = false;
$('mic').addEventListener('pointerdown', () => { micLong = false; clearTimeout(micHold); micHold = setTimeout(() => { micLong = true; micSheet(); }, 600); });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('mic').addEventListener(ev, () => clearTimeout(micHold));
$('mic').onclick = async () => {
  if (micLong) { micLong = false; return; }
  if (S.mic !== 'off') { await attempt(() => E.micOff()); queue(); } else if (micChosen) startMic(micChosen); else micSheet();
};
function micSheet() {
  sheet('Hur lyssnar du?', (close) => {
    const opt = (kind, a, b, cls = '') => h('button', { class: 'key opt ' + cls, type: 'button', 'aria-pressed': S.mic === kind ? 'true' : null, onclick: async () => { const i = clipWait; close(); await startMic(kind, i !== null); if (i !== null && S.mic !== 'off') tapClip(i); } }, a, h('small', {}, b));
    return [
      opt('live', 'Hörlurar i', 'Hör rösten direkt', S.mic === 'off' ? 'sig' : ''),
      opt('silent', 'Utan hörlurar', 'Du hör dig när du spelar upp'),
      opt('demo', 'Testa med demoröst', 'Ingen mick behövs'),
      h('p', {}, 'Utan hörlurar kan högtalaren tjuta (rundgång). Hörlurar med sladd är bäst, bluetooth gör att rösten kommer sent.'),
    ];
  }, () => { clipWait = null; });
}

/* Tonart */
$('key').onclick = () => {
  let timer = 0, raf = 0, listening = false, gone = false;
  sheet('Tonart', () => {
    const white = [0, 2, 4, 5, 7, 9, 11], black = [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6]];
    const piano = h('div', { class: 'piano', role: 'group', 'aria-label': 'Grundton' }), modes = h('div', { class: 'seg', role: 'group', 'aria-label': 'Skala' });
    const status = h('p', { role: 'status' }, 'Tonerna du inte väljer blir omöjliga att sjunga. "Alla" släpper igenom allt.');
    const bar = h('i'), find = h('button', { class: 'key bone', type: 'button' }, 'Hitta min tonart');
    const set = (k, m) => { E.setKey(k, m); draw(); queue(); };
    const btn = (n, cls, style) => h('button', { type: 'button', class: cls, style, 'aria-pressed': String(S.key === n), onclick: () => set(n, S.mode) }, NOTES[n]);
    const draw = () => {
      piano.replaceChildren(...white.map((n) => btn(n)), ...black.map(([n, x]) => btn(n, 'blk', `left:${x / 7 * 100}%`)));
      modes.replaceChildren(...MODES.map(([id, l]) => h('button', { type: 'button', 'aria-pressed': String(S.mode === id), onclick: () => set(S.key, id) }, l)));
    };
    find.onclick = async () => {
      find.disabled = true; status.textContent = 'Slår på micken…';
      const ok = await attempt(() => E.findKeyStart());
      if (gone) { if (ok) E.findKeyStop(); return; }
      if (ok === false) { find.disabled = false; status.textContent = 'Micken gick inte att starta. Tillåt mikrofonen i webbläsaren och försök igen.'; return; }
      listening = true; const t0 = performance.now(); status.textContent = 'Nynna eller sjung en melodi du gillar.';
      const tick = () => {
        const f = clamp((performance.now() - t0) / 5000); bar.style.transform = `scaleX(${f})`; find.textContent = `Lyssnar ${Math.ceil(5 - f * 5)}`;
        if (f < 1 && listening) raf = requestAnimationFrame(tick);
      };
      tick();
      timer = setTimeout(async () => {
        listening = false; cancelAnimationFrame(raf);
        const r = await attempt(() => E.findKeyStop());
        find.disabled = false; find.textContent = 'Försök igen'; bar.style.transform = 'scaleX(0)';
        if (r) { set(r.key, r.mode); status.textContent = `Det lät som ${NOTES[r.key]} ${label(r.mode)}. Den är vald nu.`; } else status.textContent = 'Hörde ingen tydlig ton. Sjung lite högre och håll ut tonerna.';
      }, 5000);
    };
    draw();
    return [piano, modes, find, h('div', { class: 'meter', 'aria-hidden': 'true' }, bar), status];
  }, () => { gone = true; clearTimeout(timer); cancelAnimationFrame(raf); if (listening) { listening = false; attempt(() => E.findKeyStop()); } });
};
const label = (m) => (MODES.find((x) => x[0] === m) || MODES[2])[1].toLowerCase();

/* ---------- Pads ---------- */
const pads = Array.from({ length: 12 }, (_, i) => {
  const nm = h('span', { class: 'nm' }), el = h('button', { class: 'pad', type: 'button' }, h('span', { class: 'nr' }, String(i + 1)), nm, h('span', { class: 'vol' }, h('i')));
  let v0 = 1, offT = 0, late = false;
  const flash = () => { el.classList.add('hit'); clearTimeout(offT); offT = setTimeout(() => el.classList.remove('hit'), 110); };
  const hit = () => { if (ui.sel !== i) { ui.sel = i; persist(); queue(); } if (!sampling) E.padHit(i, 1); flash(); };
  gesture(el, {
    axes: ['y'], threshold: 14,
    down: () => { late = !ready; hit(); v0 = S.pads[i].vol; },
    tap: (kb) => { if (kb) hit(); else if (late) E.init().then(() => E.padHit(i, 1)); },
    move: (_, __, dy) => { E.setPad(i, { vol: clamp(v0 - dy / 110, 0, 1.2) }); showVol(`PAD ${i + 1}`, S.pads[i].name, S.pads[i].vol, 1.2); },
    end: (m) => m && hide(),
  });
  el.addEventListener('keydown', (e) => { const d = { ArrowUp: 0.1, ArrowDown: -0.1 }[e.key]; if (d) { e.preventDefault(); E.setPad(i, { vol: clamp(S.pads[i].vol + d, 0, 1.2) }); showVol(`PAD ${i + 1}`, S.pads[i].name, S.pads[i].vol, 1.2); hide(); } });
  return { el, nm, flash };
});
$('pads').append(...pads.map((p) => p.el));
/* Egna ljud syns på färgen, så ordet "Egen" får ta plats bara på skärmen. */
const padName = (s) => (s.user ? s.name.replace(/^Egen (.)/, (_, c) => c.toUpperCase()) : s.name);
const showVol = (title, sub, v, max) => show({ kind: 'bar', title, sub, v: v / max, value: Math.round(v * 100) + ' %', one: 1 / max });

const semis = (v) => { const n = Math.round((v - 0.5) * 24); return (n > 0 ? '+' : '') + n; };
const padTiles = PADFX.map(([id, l, types]) => fxTile({
  label: l, types, center: id === 'tone', text: id === 'tone' ? semis : undefined, wake: id === 'tone' ? 19 / 24 : 0.6,
  get: () => S.pads[ui.sel].fx[id], set: (p) => { E.setPadFx(ui.sel, id, p); queue(); },
  show: (i) => show({ kind: 'xy', ...i }), hide: () => { hide(); if (!S.playing) E.padHit(ui.sel, 1); },
}));
$('padfx').append(...padTiles.map((t) => t.el));

/* Steg: tryck eller dra över flera. */
const steps = Array.from({ length: 16 }, (_, i) => h('button', { class: 'step' + (i % 4 === 0 ? ' q' : ''), type: 'button', 'data-i': String(i) }));
$('steps').append(...steps);
let paint = null;
const paintStep = (i) => { if (paint.seen.has(i)) return; paint.seen.add(i); if ((S.pattern[ui.sel][i] > 0) !== paint.to) E.toggleStep(ui.sel, i); queue(); };
$('steps').addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.step'); if (!b || paint) return;
  try { $('steps').setPointerCapture(e.pointerId); } catch { /* äldre */ }
  paint = { id: e.pointerId, to: !(S.pattern[ui.sel][+b.dataset.i] > 0), seen: new Set() }; paintStep(+b.dataset.i);
});
$('steps').addEventListener('pointermove', (e) => { if (paint?.id !== e.pointerId) return; const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('.step'); if (b) paintStep(+b.dataset.i); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('steps').addEventListener(ev, (e) => { if (paint?.id === e.pointerId) paint = null; });
$('steps').addEventListener('click', (e) => { const b = e.target.closest('.step'); if (b && e.detail === 0) { E.toggleStep(ui.sel, +b.dataset.i); queue(); } });

/* Inspelning till pads */
let sampling = null, sampleLevel = 0, levelHist = [];
async function sample(kind) {
  if (sampling) { if (sampling.t0) finishSample(await attempt(() => E.sampleStop())); return; }
  clearTimeout(sayT); $('msg').classList.remove('show');
  sampling = { kind, t0: 0 }; levelHist = []; sampleLevel = 0; queue();
  try { const ok = await E.sampleStart(kind, ui.sel); if (ok === false) sampling = null; else if (sampling) sampling.t0 = performance.now(); } catch (e) { sampling = null; fail(e); }
  queue();
}
function finishSample(r) {
  if (!sampling) return;
  const { kind } = sampling; sampling = null; queue();
  if (!r || !r.count) { say('Hörde inget tydligt ljud. Slå hårdare eller håll telefonen närmare.', null, 5000); return; }
  if (r.pads?.length) ui.sel = r.pads[0];
  persist();
  say(kind === 'chop' ? `${r.count} nya ljud på dina pads${r.replaced ? `, ${r.replaced} gamla ersattes` : ''}.` : `Ljudet ligger på pad ${ui.sel + 1}.`, ['ÅNGRA', async () => { await attempt(() => E.undoPads()); queue(); }], 9000);
}
$('chop').onclick = () => sample('chop');
$('onepad').onclick = () => sample('pad');
const beat = (id) => attempt(async () => { await E.newBeat(id); if (!S.playing) await E.play(); queue(); });
$('newbeat').onclick = () => beat();
$('style').onclick = () => sheet('Stil', (close) => [
  h('div', { class: 'g2' }, STYLES.map((s) => h('button', { class: 'key', type: 'button', 'aria-pressed': String(S.style === s.id), onclick: () => { close(); beat(s.id); } }, s.name))),
  sure(h('button', { class: 'key', type: 'button' }), 'Töm hela beatet', 'Säker? Tryck igen', () => { E.clearPattern(); close(); queue(); }),
]);
$('live').onclick = () => {
  const v = !S.liveRec;
  E.setLiveRec(v);
  if (v) { if (!S.playing) attempt(() => E.play()); say('Spela på paddarna. Slagen läggs in i beatet.'); }
  queue();
};

/* ---------- Loop ---------- */
let dubbing = false;                                        // väntar på vilket spår man vill lägga på
const LOOPTXT = { empty: 'Spela in', armed: 'Gör dig redo', rec: 'Spelar in', play: 'Loopar', mute: 'Tyst' };
const tracks = [0, 1, 2, 3].map((i) => {
  const face = (c) => { const em = h('em'); return { em, el: h('span', { class: 'in ' + c, 'aria-hidden': 'true' }, h('b', {}, String(i + 1)), em) }; };
  const a = face('base'), b = face('inv');
  const el = h('button', { class: 'track', type: 'button' }, a.el, b.el, h('span', { class: 'vol' }, h('i')), h('span', { class: 'wipe' }));
  let v0 = 1;
  const clear = () => { if (S.loops[i].state === 'empty') return; E.loopClear(i); say(`Spår ${i + 1} är tömt.`, ['ÅNGRA', () => { E.loopUndo(); queue(); }]); queue(); };
  gesture(el, {
    axes: ['y'], canHold: () => S.loops[i].state !== 'empty', holdMs: 750, hold: clear,
    down: () => { v0 = S.loops[i].vol; },
    tap: () => attempt(async () => { if (dubbing && filled(i)) { dubbing = false; await E.loopDub(i); } else { dubbing = false; await E.loopTap(i); } queue(); }),
    move: (_, __, dy) => { E.loopVol(i, clamp(v0 - dy / 130, 0, 1.2)); showVol(`SPÅR ${i + 1}`, 'Volym', S.loops[i].vol, 1.2); queue(); },
    end: (m) => m && hide(),
  });
  el.addEventListener('keydown', (e) => {
    const d = { ArrowUp: 0.1, ArrowDown: -0.1 }[e.key];
    if (d) { e.preventDefault(); E.loopVol(i, clamp(S.loops[i].vol + d, 0, 1.2)); showVol(`SPÅR ${i + 1}`, 'Volym', S.loops[i].vol, 1.2); hide(); queue(); } else if (e.key === 'Delete' || e.key === 'Backspace') clear();
  });
  return { el, a, b };
});
$('tracks').append(...tracks.map((t) => t.el));
const filled = (i) => ['play', 'mute'].includes(S.loops[i].state);
press2($('dub'), () => {
  const has = [0, 1, 2, 3].filter(filled);
  if (dubbing) { dubbing = false; $('msg').classList.remove('show'); queue(); return; }
  if (S.loops.some((l) => l.dub)) { say('Vänta tills varvet är klart.'); return; }
  if (!has.length) { say('Spela in en loop först, sen kan du lägga på mer.'); return; }
  if (has.length === 1) { attempt(() => E.loopDub(has[0])).then(queue); say(`Lägger på spår ${has[0] + 1}. Spela eller sjung ett varv till.`); return; }
  dubbing = true; say('Tryck på spåret du vill lägga på.', null, 6000); queue();
});
press2($('fix'), () => attempt(async () => { const on = !S.snapHand; await E.setSnapHand(on); say(on ? 'Ackord, melodi och pads dras till takten. Rösten rörs inte.' : 'Det du spelar behålls som du spelade det.'); queue(); }));
press2($('lundo'), () => {
  const r = E.loopUndo(); if (!r) { say('Det finns inget att ångra.'); return; }
  say(r.stopped ? 'Inspelningen är avbruten.' : r.back ? `Spår ${r.i + 1} är som innan.` : `Senaste loopen på spår ${r.i + 1} är borta.`, r.stopped ? null : ['GÖR OM', () => { E.loopRedo(); queue(); }]); queue();
});
press2($('beat'), () => { E.setBeatOff(!S.beatOff); queue(); });
press2($('inst'), () => { ui.inst = ui.inst === 'lead' ? 'chord' : 'lead'; persist(); queue(); if (ui.inst === 'lead' && !ui.leadTip) { ui.leadTip = true; persist(); say('Dra fingret över remsan. Alla toner passar tonarten.', null, 5000); } });
const barBtns = [1, 2, 4].map((n) => h('button', { type: 'button' }, String(n), h('small', {}, n === 1 ? 'takt' : 'takter')));
barBtns.forEach((b, i) => press2(b, () => { E.setLoopBars([1, 2, 4][i]); queue(); }));
$('bars').append(...barBtns);
const chordTiles = [['sound', 'LJUD', ['Sväv', 'Orgel', 'Pluck', 'Synt']], ['space', 'RYMD', ['Eko', 'Hall', 'Pump']]].map(([id, l, types]) => fxTile({
  label: l, types, get: () => S.chord[id], set: (p) => { E.setChordFx(id, p); queue(); }, show: (i) => show({ kind: 'xy', ...i }), hide,
}));
const leadTile = fxTile({ label: 'LJUD', types: ['Synt', 'Flöjt', 'Plock', 'Fuzz'], get: () => S.chord.lead, set: (p) => { E.setChordFx('lead', { ...p, on: true }); queue(); }, show: (i) => show({ kind: 'xy', ...i }), hide });
chordTiles.push(leadTile);
$('chordfx').append(chordTiles[0].el, leadTile.el, chordTiles[1].el);
const chords = Array.from({ length: 6 }, (_, i) => { const el = h('button', { class: 'chord', type: 'button' }); holdKey(el, () => E.chordOn(i), () => E.chordOff(i)); return el; });
$('chords').append(...chords);
/* Två remsor att dra fingret över. Flera fingrar går bra, sista fingret på varje remsa bestämmer tonen. */
const strips = [['MELODI', 0], ['BAS', 1]].map(([label, row]) => {
  const keys = Array.from({ length: 8 }, () => h('button', { class: 'nkey', type: 'button' }, h('span')));
  const el = h('div', { class: 'strip8', role: 'group', 'aria-label': label }, h('i', { 'aria-hidden': 'true' }, label), keys);
  const down = new Map(); let lit = -1;
  const mark = (k) => { if (k === lit) return; keys[lit]?.classList.remove('lit'); keys[k]?.classList.add('lit'); lit = k; };
  const at = (e) => { const r = el.getBoundingClientRect(); return clamp(Math.floor((e.clientX - r.left) / r.width * 8), 0, 7); };
  const off = (e) => { if (!down.delete(e.pointerId)) return; const rest = [...down.values()].at(-1); if (rest === undefined) { E.noteOff(row); mark(-1); } else { E.noteTo(row, rest); mark(rest); } };
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button) return; try { el.setPointerCapture(e.pointerId); } catch { /* äldre */ } const k = at(e); down.set(e.pointerId, k); if (down.size > 1) E.noteTo(row, k); else E.noteOn(row, k); mark(k); });
  el.addEventListener('pointermove', (e) => { if (!down.has(e.pointerId)) return; const k = at(e); if (down.get(e.pointerId) === k) return; down.set(e.pointerId, k); E.noteTo(row, k); mark(k); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, off);
  keys.forEach((b, k) => {
    b.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { E.noteOn(row, k); mark(k); } if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); });
    for (const ev of ['keyup', 'blur']) b.addEventListener(ev, () => { if (lit === k && !down.size) { E.noteOff(row); mark(-1); } });
  });
  return { el, keys, label };
});
$('strips').append(...strips.map((s) => s.el));

/* ---------- Byt ljud på en inspelning ---------- */
const sndKey = (s) => JSON.stringify([+(+s.tune).toFixed(2), FX.map(([id]) => (s.fx[id] ? [+(+s.fx[id][0]).toFixed(2), s.fx[id][1]] : 0))]);
const soundName = (s) => (s ? allSounds().find((q) => sndKey(q) === sndKey(s))?.name || 'Eget' : '');
/* target: {title, note, asset(), use(ljud), restore(), from, len} */
function reSoundSheet(target) {
  const orig = target.asset(); if (!orig) return;
  const st = Object.fromEntries(FX.map(([id]) => { const f = orig.snd?.fx[id]; return [id, { on: !!f, amt: f ? f[0] : 0.6, type: f ? f[1] : 0 }]; }));
  let tune = orig.snd ? orig.snd.tune : 0, cur = orig, timer = 0, run = 0, busy = false, open = true;
  const now = () => ({ tune, fx: Object.fromEntries(FX.filter(([id]) => st[id].on).map(([id]) => [id, [st[id].amt, st[id].type]])) });
  const layered = !orig.dry || orig.wet;
  const idle = layered ? 'Inspelad utan ren röst, så effekterna läggs ovanpå.' : target.note;
  const note = h('p', { role: 'status' }, idle);
  const listen = () => { E.hear(cur, target.from, target.len); play.textContent = 'Stopp'; };
  const play = h('button', { class: 'key', type: 'button', onclick: () => { if (E.hearing()) E.hush(); else listen(); } }, 'Lyssna');
  const back = h('button', { class: 'key', type: 'button', disabled: true, onclick: () => {
    run++; clearTimeout(timer); const old = cur; cur = orig; target.restore(); if (old !== orig) E.dropAsset(old.id);
    if (orig.snd) load(orig.snd); else load({ tune: 0, fx: {} });
    back.disabled = true; note.textContent = idle; listen(); queue();
  } }, 'Som det var');
  /* Väntar tills fingret är stilla, gör om ljudet och spelar upp det. Bara den senaste ändringen räknas. */
  const plan = (ms = 350) => { run++; clearTimeout(timer); timer = setTimeout(render, ms); };
  async function render() {
    if (busy) { timer = setTimeout(render, 120); return; }
    const me = run; busy = true; note.textContent = 'Gör om ljudet …'; E.hush();
    let c = null; try { c = await E.reSound(orig, now()); } catch (e) { console.error(e); }
    busy = false;
    if (me !== run || !open) { if (c) E.dropAsset(c.id); return; }
    if (!c) { note.textContent = 'Det blev tyst eller gick inte att göra om. Prova ett annat ljud.'; return; }
    const old = cur; cur = c; target.use(c); if (old !== orig) E.dropAsset(old.id);
    back.disabled = false; note.textContent = idle; listen(); queue();
  }
  const tiles = [['tune', 'TUNE', ['']], ...FX].map(([id, label, types]) => {
    const isTune = id === 'tune';
    const t = fxTile({
      label, types, wake: isTune ? 0.86 : 0.65, sub: isTune ? () => zone(tune) : undefined,
      get: () => (isTune ? { on: tune > 0.005, amt: tune, type: 0 } : st[id]),
      set: (p) => { if (isTune) { if (p.on === false) tune = 0; else if (p.amt !== undefined) tune = p.amt; } else Object.assign(st[id], p); draw(); plan(); },
    });
    if (isTune) t.el.classList.add('one');
    return t;
  });
  const sounds = allSounds(), chips = sounds.map((s) => h('button', { class: 'key', type: 'button', onclick: () => { load(s); plan(0); } }, s.name));
  chips.unshift(h('button', { class: 'key', type: 'button', onclick: () => { load(current()); plan(0); } }, 'Som på RÖST'));
  function load(s) { tune = s.tune; for (const [id] of FX) { const f = s.fx[id]; if (f) Object.assign(st[id], { on: true, amt: f[0], type: f[1] }); else st[id].on = false; } draw(); }
  function draw() { const k = sndKey(now()); tiles.forEach((t) => t.update()); sounds.forEach((s, i) => chips[i + 1].setAttribute('aria-pressed', String((!layered || cur !== orig || timer) && sndKey(s) === k))); }
  const heardOff = E.on('heard', () => { if (!E.hearing()) play.textContent = 'Lyssna'; });
  sheet(target.title, (close) => [note, h('div', { class: 'strip' }, chips), h('div', { class: 'fxs' }, tiles.map((t) => t.el)),
    h('div', { class: 'g3 foot' }, back, play, h('button', { class: 'key sig', type: 'button', onclick: () => close() }, 'Klar'))], () => {
    // Stänger man innan det är klart gäller det man hörde sist
    open = false; clearTimeout(timer); E.hush(); if (typeof heardOff === 'function') heardOff(); target.done?.(cur !== orig); queue();
  });
  draw(); requestAnimationFrame(draw);
}
function reSoundClip(i) {
  const orig = E.clipAsset(i); if (!orig) { say('Spela in på en knapp först.'); return; }
  reSoundSheet({ title: `Byt ljud på knapp ${i + 1}`, note: 'Välj ett ljud eller dra i rutorna.', asset: () => orig, use: (c) => E.clipUse(i, c), restore: () => E.clipUse(i, orig) });
}
function paintClip(i) {
  const orig = E.clipAsset(i); if (!orig) { say('Spela in på en knapp först.'); return; }
  E.clipsQuiet();
  paintSheet({ S, E, queue, title: `Måla på knapp ${i + 1}`, orig, from: 0, to: Infinity, use: (c) => E.clipUse(i, c), restore: () => E.clipUse(i, orig) });
}
function paintBlock(id) {
  const b = S.song.blocks.find((q) => q.id === id), orig = b && E.asset(b.a); if (!orig) return;
  const len = b.len, spb = 60 / S.bpm; if (S.playing) E.stop(); E.songMark();
  paintSheet({
    S, E, queue, title: 'Måla på blocket', orig, from: orig.loop ? 0 : b.in, to: orig.loop ? orig.loop : b.in + len, grid: { t0: b.in - b.at * spb, step: spb / 4 },
    use: (c) => E.songUse(id, c), restore: () => E.songUse(id, orig, len), done: () => E.songUnmark(),
  });
}
function reSoundBlock(id) {
  const b = S.song.blocks.find((q) => q.id === id), orig = b && E.asset(b.a); if (!orig) return;
  const len = b.len; if (S.playing) E.stop(); E.songMark();
  reSoundSheet({
    title: 'Byt ljud på blocket', note: 'Bara det här blocket ändras.', asset: () => orig, from: b.in, len: orig.loop ? len : 0,
    use: (c) => E.songUse(id, c), restore: () => E.songUse(id, orig, len), done: () => E.songUnmark(),
  });
}

/* ---------- Sång: åtta knappar som spelar in och spelar upp ---------- */
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let clipWait = null;                                        // knappen som väntar på att micken väljs
const recClip = () => S.clips.findIndex((c) => c.state === 'rec');
async function tapClip(i) {
  ui.clip = i; persist();
  if (S.clips[i].state === 'empty' && S.mic === 'off') {
    if (!micChosen) { clipWait = i; micSheet(); return; }
    await startMic(micChosen, true);
    if (S.mic === 'off') return;
  }
  await attempt(() => E.clipTap(i)); queue();
}
const clips = S.clips.map((_, i) => {
  const face = (c) => { const em = h('em'); return { em, el: h('span', { class: 'in ' + c, 'aria-hidden': 'true' }, h('b', {}, String(i + 1)), em) }; };
  const a = face('base'), b = face('inv');
  const el = h('button', { class: 'track', type: 'button' }, a.el, b.el, h('span', { class: 'vol' }, h('i')), h('span', { class: 'wipe' }));
  const has = () => ['ready', 'play'].includes(S.clips[i].state);
  let v0 = 1;
  const clear = () => { if (!has()) return; E.clipClear(i); say(`Knapp ${i + 1} är tömd.`, ['ÅNGRA', () => { E.clipUndo(); queue(); }]); queue(); };
  const vol = (v) => { E.clipVol(i, clamp(v, 0, 1.2)); showVol(`KNAPP ${i + 1}`, 'Volym', S.clips[i].vol, 1.2); queue(); };
  gesture(el, {
    axes: ['y'], threshold: 14, canHold: has, holdMs: 750, hold: clear,
    down: () => { v0 = S.clips[i].vol; }, tap: () => tapClip(i),
    move: (_, __, dy) => { if (has()) vol(v0 - dy / 130); }, end: (m) => m && hide(),
  });
  el.addEventListener('keydown', (e) => {
    const d = { ArrowUp: 0.1, ArrowDown: -0.1 }[e.key];
    if (d && has()) { e.preventDefault(); vol(S.clips[i].vol + d); hide(); } else if (e.key === 'Delete' || e.key === 'Backspace') clear();
  });
  return { el, a, b };
});
$('clips').append(...clips.map((t) => t.el));
E.on('clipDone', ({ i, ok, block }) => { queue(); if (!ok) say('Hörde ingen sång. Kom närmare micken och försök igen.', null, 5000); else if (block) { line.select(block); say(`Lagd där du sjöng den. Den finns också på knapp ${i + 1}.`); } else if (ui.tab !== 'song' && ui.tab !== 'arr') say(`Sången ligger på knapp ${i + 1}.`); });

/* ---------- Låt: tidslinje ---------- */
const line = makeTimeline({ canvas: $('tl'), srcs: $('srcs'), S, E, queue: () => queue(), say: (...a) => say(...a), tapClip, clock, toLoop: () => setTab('loop') });

/* ---------- Kast ---------- */
$('throws').append(...THROWS.map(([id, l]) => {
  const el = h('button', { class: 'throw', type: 'button' }, l);
  let arg = 1;
  const disp = () => show(id === 'stutter' ? { kind: 'xy', title: 'STUTTER', types: ['1/8', '1/16', '1/32'], type: arg, amt: 1, on: true, value: ['1/8', '1/16', '1/32'][arg] } : { kind: 'throw', title: l });
  holdKey(el, () => { arg = 1; E.throwOn(id, id === 'stutter' ? arg : undefined); disp(); }, () => { E.throwOff(id); hide(120); if (!S.playing && S.mic === 'off') say('Kasten förvandlar det som låter. Tryck SPELA eller MICK först.'); },
    id === 'stutter' ? (axis, dx, dy) => { const d = axis === 'x' ? dx : -dy, n = clamp(1 + Math.round(d / 45), 0, 2); if (n !== arg) { arg = n; E.throwOn(id, arg); disp(); } } : undefined);
  return el;
}));

/* ---------- Topprad ---------- */
press2($('play'), () => attempt(async () => { if (ui.tab !== 'arr' || S.playing) await E.toggle(); else if (!(await E.songPlay())) say('Låten är tom. Lägg dit en sångknapp eller lite beat först.'); queue(); }));
let takeT0 = 0, takeBusy = false;
$('rec').onclick = async () => {
  if (takeBusy) { if (S.recording && S.song.on) E.stop(); return; } takeBusy = true;
  if (!S.recording) { await attempt(() => E.takeStart()); takeT0 = performance.now(); if (S.recording) { if (S.mic === 'off' && !S.playing) say('Spelar in, men inget låter än. Tryck MICK eller SPELA.', null, 6000); else say('Spelar in både rösten och beatet. Tryck REC igen när du är klar.'); } } else { const t = await attempt(() => E.takeStop()); if (t?.blob) takeSheet(t); }
  takeBusy = false; queue();
};
function takeSheet(t, title = 'Tagningen är klar') {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  const name = `klanglabbet-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.${t.ext}`;
  const url = t.url || URL.createObjectURL(t.blob), length = (performance.now() - takeT0) / 1000;
  const au = new Audio(url); au.preload = 'auto';
  let raf = 0, kept = false, whole = !t.voice;
  const note = h('p', { role: 'status' }, 'Tagningen försvinner när du stänger, om du inte lägger den på en knapp, sparar eller delar den.');
  sheet(title, (close) => {
    const bar = h('i'), time = h('div', { class: 't' }, clock(length)), btn = h('button', { class: 'key bone', type: 'button' }, 'Lyssna');
    const total = () => (Number.isFinite(au.duration) && au.duration > 0 ? au.duration : length);
    const tick = () => { bar.style.transform = `scaleX(${clamp(au.currentTime / total())})`; time.textContent = `${clock(au.currentTime)} av ${clock(total())}`; if (!au.paused) raf = requestAnimationFrame(tick); };
    btn.onclick = () => { if (au.paused) { if (S.playing) E.stop(); E.clipsQuiet(); au.play().then(tick, fail); } else au.pause(); };
    au.onplay = () => { btn.textContent = 'Paus'; }; au.onpause = au.onended = () => { btn.textContent = 'Lyssna'; };
    let file = null; try { file = new File([t.blob], name, { type: t.blob.type }); } catch { /* går inte att dela */ }
    const can = file && navigator.canShare?.({ files: [file] });
    return [
      h('div', { class: 'wave' }, btn, h('div', {}, time, h('div', { class: 'meter', 'aria-hidden': 'true' }, bar))),
      h('div', { class: can ? 'g2' : '' , style: can ? null : 'display:grid' },
        h('a', { class: 'key ' + (can ? '' : 'sig'), href: url, download: name, onclick: () => { kept = true; note.textContent = 'Sparad. Titta bland dina hämtade filer.'; } }, 'Spara'),
        can && h('button', { class: 'key sig', type: 'button', onclick: () => navigator.share({ files: [file], title: 'Klanglabbet' }).then(() => { kept = true; note.textContent = 'Delad.'; }, (e) => { if (e.name !== 'AbortError') note.textContent = 'Det gick inte att dela. Tryck Spara i stället.'; }) }, 'Dela')),
      h('h3', {}, 'Lägg på en knapp i SÅNG'),
      t.voice ? (() => {
        const b = [['Bara rösten', false], ['Rösten och beatet', true]].map(([x, v]) => h('button', { class: 'key', type: 'button', onclick: () => { whole = v; mark(); } }, x));
        const mark = () => b.forEach((e, k) => e.setAttribute('aria-pressed', String(!!k === whole)));
        mark(); return h('div', { class: 'g2 what' }, ...b);
      })() : t.voice === false && h('p', {}, 'Ingen röst hördes i tagningen, så knappen får hela ljudet.'),
      h('div', { class: 'slots' }, S.clips.map((c, i) => {
        const full = c.state !== 'empty', b = h('button', { class: 'key', type: 'button', 'aria-label': `Lägg på knapp ${i + 1}${full ? ', ersätter det som ligger där' : ''}` });
        const text = () => b.replaceChildren(String(i + 1), h('small', {}, full ? clock(c.dur) : 'Tom'));
        let ask = 0;
        b.onclick = async () => {
          if (full && !ask) { b.replaceChildren('Ersätt?'); ask = setTimeout(() => { ask = 0; text(); }, 2800); return; }
          clearTimeout(ask); ask = 0; b.disabled = true;
          const ok = await attempt(() => E.clipFromTake(i, t.blob, whole)); b.disabled = false; text();
          if (!ok) { note.textContent = 'Tagningen gick inte att lägga på knappen. Är den tyst?'; return; }
          kept = true; ui.clip = i; close(); setTab('song'); say(`Ligger på knapp ${i + 1}. Tryck på den för att spela.`);
        };
        text(); return b;
      })),
      note,
    ];
  }, () => { cancelAnimationFrame(raf); au.pause(); setTimeout(() => URL.revokeObjectURL(url), 60000); }, () => !kept);
}

$('bpm').onclick = () => sheet('Tempo', () => {
  const out = h('output', {}, String(Math.round(S.bpm))), msg = h('p', { role: 'status' }, 'Tryck i takt med musiken minst fyra gånger.');
  const free = h('button', { class: 'key', type: 'button', hidden: true, onclick: () => { [0, 1, 2, 3].forEach((i) => E.loopClear(i)); free.hidden = true; msg.textContent = 'Looparna är tömda. Nu går tempot att ändra.'; queue(); } }, 'Töm looparna');
  const set = (v) => {
    if (E.setBpm(clamp(Math.round(v), 60, 200)) === false) { msg.textContent = 'Dina loopar är inspelade i det här tempot. Töm dem för att byta.'; free.hidden = false; } else if (S.song.blocks.length) msg.textContent = 'Obs! Sången och looparna i LÅT följer inte med när tempot ändras.';
    out.textContent = String(Math.round(S.bpm)); queue();
  };
  const rep = (el, d) => { let t = 0; gesture(el, { down: () => { set(S.bpm + d); t = setTimeout(function go() { set(S.bpm + d); t = setTimeout(go, 70); }, 420); }, end: () => clearTimeout(t), tap: (kb) => kb && set(S.bpm + d) }); return el; };
  let taps = [];
  const tapB = h('button', { class: 'key bone big', type: 'button' }, 'Tryck takten');
  const tap = (now) => {
    if (taps.length && now - taps.at(-1) > 2000) taps = [];
    taps.push(now); taps = taps.slice(-6);
    if (taps.length >= 3) set(60000 * (taps.length - 1) / (taps.at(-1) - taps[0]));
  };
  tapB.addEventListener('pointerdown', (e) => tap(e.timeStamp));
  tapB.addEventListener('click', (e) => { if (e.detail === 0) tap(e.timeStamp); });
  return [h('div', { class: 'tempo' }, rep(h('button', { class: 'key', type: 'button', 'aria-label': 'Långsammare' }, '−'), -1), out, rep(h('button', { class: 'key', type: 'button', 'aria-label': 'Snabbare' }, '+'), 1)), tapB, msg, free];
});

let levelTiles = [];
$('mix').onclick = () => sheet('Nivåer', () => {
  levelTiles = [['voice', 'RÖST'], ['beat', 'BEAT'], ['loops', 'LOOPAR'], ['chords', 'TONER']].map(([id, l]) => {
    const t = fxTile({
      label: l, types: [''], sub: () => Math.round(S.levels[id] * 100) + ' %', get: () => ({ on: S.levels[id] > 0.005, amt: S.levels[id] / 1.5, type: 0 }), wake: 1 / 1.5, text: (v) => Math.round(v * 150) + ' %',
      set: (p) => { if (p.on === false) E.setLevel(id, 0); else if (p.amt !== undefined) E.setLevel(id, p.amt * 1.5); up(); },
    });
    const up = () => { t.update(); const s = Math.round(S.levels[id] * 100) + ' %'; t.el.setAttribute('aria-label', `${l}, ${s}. Dra upp eller ner.`); };
    up(); return { el: t.el, up };
  });
  return [h('div', { class: 'levels' }, levelTiles.map((t) => t.el)), h('p', {}, 'Dra upp eller ner. Tryck för att tysta.')];
}, () => { levelTiles = []; });

async function saveSong() {
  if (takeBusy || S.recording) { say('Avsluta inspelningen först.'); return; }
  if (!E.songLen()) { say('Låten är tom än.'); return; }
  takeBusy = true; takeT0 = performance.now();
  const p = attempt(() => E.songExport());
  say('Spelar igenom låten och sparar den. Du kan använda kasten under tiden.', null, 6000);
  const t = await p; takeBusy = false; queue();
  if (t?.blob) takeSheet(t, 'Låten är klar');
}

/* ---------- Låtlistan ---------- */
$('songs').onclick = () => sheet('Dina låtar', (close) => {
  const box = h('div', { class: 'sbody', style: 'padding:0;margin:0' }), note = h('p', { role: 'status' }, 'Allt sparas av sig självt på den här telefonen.');
  let busy = false;
  const run = (text, fn, after) => async () => {
    if (busy) return; busy = true; const was = note.textContent; note.textContent = text;
    const ok = await attempt(fn); busy = false; note.textContent = was;
    if (ok) { ui.sound = soundName(current()); if (ui.sound === 'Eget') ui.sound = null; ui.dirty = false; persist(); line.check(); queue(); after?.(); } else if (ok === false) note.textContent = 'Det gick inte. Inget är ändrat.';
  };
  const many = (n, a, b) => (n ? `${n} ${n > 1 ? b : a}` : '');
  const fill = () => {
    const { cur, list } = E.songs(), me = list.find((s) => s.id === cur); if (!me) { box.replaceChildren(h('p', {}, 'Låtarna läses in.')); return; }
    const inp = h('input', { class: 'name-in', type: 'text', maxlength: '28', value: me.name, 'aria-label': 'Låtens namn', autocomplete: 'off', enterkeyhint: 'done' });
    inp.addEventListener('change', () => { if (!E.songName(cur, inp.value)) inp.value = me.name; queue(); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') inp.blur(); });
    const info = (s) => [`${s.bpm} bpm`, many(s.loops, 'loop', 'loopar'), many(s.clips, 'sång', 'sånger'), s.secs ? clock(s.secs) : ''].filter(Boolean).join(', ');
    const others = list.filter((s) => s.id !== cur).sort((a, b) => b.at - a.at);
    box.replaceChildren(
      h('h3', {}, 'Öppen nu'), inp, h('p', { class: 'dimt' }, info(me)),
      h('div', { class: 'g2' },
        h('button', { class: 'key sig', type: 'button', onclick: run('Gör en ny låt …', () => E.songNew(), () => { close(); say('Ny låt. Dina pads och ditt röstljud är kvar.'); }) }, 'Ny låt'),
        h('button', { class: 'key', type: 'button', onclick: run('Kopierar …', () => E.songCopyAll(), () => { close(); say('Du är i kopian nu. Originalet ligger kvar.'); }) }, 'Gör en kopia')),
      ...(others.length ? [h('h3', {}, 'Andra låtar'), ...others.map((s) => h('div', { class: 'own songrow' },
        h('button', { class: 'key', type: 'button', onclick: run('Öppnar …', () => E.songOpen(s.id), () => { close(); say(`"${s.name}" är öppen.`); }) }, h('span', {}, s.name, h('small', {}, info(s)))),
        sure(h('button', { class: 'key', type: 'button', 'aria-label': `Ta bort ${s.name}` }), '×', '?', () => { attempt(() => E.songRemove(s.id)).then(fill); }),
      ))] : []));
  };
  fill(); return [box, note];
});

/* ---------- Flikar ---------- */
const tabBtns = [...document.querySelectorAll('[data-t]')];
function setTab(t, focus) {
  if (!['voice', 'song', 'pads', 'loop', 'arr'].includes(t)) t = 'voice';
  if (sampling && t !== 'pads') sample();                      // byter man flik är inspelningen klar
  $('msg').classList.remove('show'); ui.tab = t; $('device').dataset.tab = t; persist();
  for (const b of tabBtns) { const on = b.dataset.t === t; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; $('p-' + b.dataset.t).hidden = !on; if (on && focus) b.focus(); }
  softKeys(); queue();
  if (t === 'pads' && !ui.padTip && !S.pads.some((p) => p.user)) { ui.padTip = true; persist(); say('Tryck SPELA IN LJUD och slå på saker runt dig. Du får ett beat direkt.', null, 9000); }
}
tabBtns.forEach((b, i) => {
  press2(b, () => setTab(b.dataset.t));
  b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); setTab(tabBtns[(i + d + tabBtns.length) % tabBtns.length].dataset.t, true); } };
});

/* Trumset och ljud per pad. Rutan ligger kvar så att man kan jämföra medan beatet går. */
const KITNAME = (id) => E.kits.find((k) => k.id === id)?.name || '';
function pickList(rows, pick) {
  const box = h('div', { class: 'picks' }); let token = 0;
  const fill = () => box.replaceChildren(...rows().map(([id, name, info, on]) => h('button', { class: 'key', type: 'button', 'aria-pressed': String(on), onclick: async (e) => {
    const me = ++token, focus = [...box.children].indexOf(e.currentTarget);
    const wait = pick(id); fill(); box.children[Math.min(focus, box.children.length - 1)]?.focus(); queue();
    const ok = await wait; if (me !== token || !sheetOpen()) return;
    if (ok === false) say('Ljuden gick inte att hämta. Kolla nätet och försök igen.'); else if (ok?.play) ok.play();
  } }, h('b', {}, name), h('small', {}, info))));
  fill(); return box;
}
const kitSheet = () => sheet('Trumset', () => [
  pickList(() => [[null, 'Följ stilen', 'Byter set när du byter stil', S.kitAuto], ...E.kits.map((k) => [k.id, k.name, k.info, !S.kitAuto && S.kit === k.id])],
    (id) => attempt(async () => (await E.setKit(id)) && { play: () => attempt(() => E.kitTaste()) })),
  h('p', {}, 'Egna inspelade ljud och pads där du har valt ljud själv ändras inte.'),
]);
const padSoundSheet = () => {
  const i = ui.sel; let had = S.pads[i].user;
  return sheet(`Ljud på pad ${i + 1}`, () => [
    h('p', {}, had ? 'Väljer du ett annat ljud tas din inspelning bort från padden.' : `${padName(S.pads[i])} ur varje set.`),
    pickList(() => [
      ...(had ? [['own', 'Ditt eget ljud', S.pads[i].user ? 'Ligger på padden nu' : 'Lägg tillbaka det', S.pads[i].user]] : []),
      [null, 'Som setet', KITNAME(S.kit), !S.pads[i].user && !S.pads[i].src],
      ...E.kits.map((k) => [k.id, k.name, k.info, !S.pads[i].user && S.pads[i].src === k.id])],
    (id) => attempt(async () => {
      const play = { play: () => E.padHit(i, 1) };
      if (id === 'own') { if (!S.pads[i].user) E.undoPads(); return play; }
      return (await E.setPadSound(i, id)) && play;
    })),
  ]);
};

/* Tillbaka till de inbyggda ljuden */
const resetSheet = () => sheet('Återställ pads', (close) => {
  const i = ui.sel, own = S.pads.filter((p) => p.user).length;
  const go = (list, text) => { E.resetPads(list); close(); queue(); say(text, ['ÅNGRA', () => { E.undoPads(); queue(); }], 8000); };
  return [
    h('p', {}, `Du får tillbaka ljudet ur setet ${KITNAME(S.kit)}, utan effekter och med vanlig volym. Beatet ligger kvar.`),
    h('button', { class: 'key', type: 'button', onclick: () => go([i], `Pad ${i + 1} är som från början.`) }, `Bara pad ${i + 1}, ${padName(S.pads[i])}`),
    sure(h('button', { class: 'key', type: 'button' }), 'Alla tolv pads', own ? `${own} ${own > 1 ? 'egna ljud' : 'eget ljud'} tas bort. Tryck igen` : 'Säker? Tryck igen', () => go(S.pads.map((_, k) => k), 'Alla pads är som från början.')),
  ];
});

/* Spelar in hur man slår av och på looparna. Blir block i LÅT. */
async function liveSong() {
  if (S.arr) { E.arrStop(); return; }
  if (S.recording) { say('Avsluta REC först.'); return; }
  if (!S.loops.some((_, i) => filled(i)) && S.pattern.every((r) => r.every((v) => !v))) { say('Spela in en loop eller gör ett beat först.'); return; }
  if (await attempt(() => E.arrStart())) say('Slå av och på loopar och beat, spela och sjung. Tryck KLAR när låten är slut.', null, 7000);
  queue();
}
E.on('arrDone', ({ n, at, bars }) => {
  queue(); if (!n) { say('Inget hann spelas in.'); return; }
  setTimeout(() => { if (S.playing) E.stop(); setTab('arr'); line.show(at); say(`${bars} ${bars > 1 ? 'takter' : 'takt'} ligger i låten.`, ['ÅNGRA', () => { E.songUndo(); line.check(); queue(); }], 8000); }, 0);
});
E.on('songSwap', () => { dubbing = false; line.check(); queue(); });

/* Skärmknappar under LCD-innehållet */
let soft = {};
function softKeys() {
  soft = {};
  const b = (id, text, fn) => (soft[id] = h('button', { type: 'button', onclick: fn }, text));
  const sets = {
    voice: () => [b('mode', '', micSheet)],
    arr: () => [
      b('fx', 'LJUD', () => reSoundBlock(line.selected())), b('paint', 'MÅLA', () => paintBlock(line.selected())), b('copy', 'KOPIERA', line.copy), b('cut', 'DELA', line.split), b('del', 'TA BORT', line.remove),
      b('undo', 'ÅNGRA', () => { if (!E.songUndo()) say('Det finns inget mer att ångra.'); line.check(); queue(); }),
      b('snap', '', () => { E.songSnap(!S.song.snap); say(S.song.snap ? 'Blocken fäster mot takten.' : 'Blocken går att lägga helt fritt.'); queue(); }), h('span', { class: 'gap' }),
      b('out', 'SPARA LÅT', saveSong)],
    song: () => [b('mode', '', () => (S.mic === 'off' && micChosen ? startMic(micChosen, true) : micSheet())), b('fx', 'BYT LJUD', () => reSoundClip(ui.clip)), b('paint', 'MÅLA', () => paintClip(ui.clip)), h('span', { class: 'gap' }), b('hush', 'TYST', () => E.clipsQuiet())],
    pads: () => [
      b('kit', 'TRUMSET', kitSheet), b('snd', 'BYT LJUD', padSoundSheet),
      b('rev', 'BAKLÄNGES', () => { E.setPad(ui.sel, { rev: !S.pads[ui.sel].rev }); E.padHit(ui.sel, 1); queue(); }),
      h('span', { class: 'gap' }),
      b('reset', 'ÅTERSTÄLL', resetSheet),
    ],
    loop: () => [b('live', '', liveSong), b('mic', 'SLÅ PÅ MICK', () => (micChosen ? startMic(micChosen) : micSheet())),
      b('song', 'LÄGG I LÅT', () => attempt(async () => {
        const n = await line.addPlaying(); if (!n) { say('Spela in en loop först.'); return; }
        if (S.playing) E.stop(); setTab('arr'); say(`${n > 1 ? `${n} loopar ligger` : 'Loopen ligger'} i låten. Dra i högra kanten för fler varv.`, ['ÅNGRA', () => { E.songUndo(); line.check(); queue(); }], 6000);
      })), h('span', { class: 'gap' }), (soft.all = sure(h('button', { type: 'button' }), 'TÖM ALLA', 'SÄKER?', () => { [0, 1, 2, 3].forEach((i) => E.loopClear(i)); queue(); say('Alla loopar är borta.', ['ÅNGRA', () => { for (let k = 0; k < 4; k++) if (S.canUndo) E.loopUndo(); queue(); }]); }))],
  };
  $('soft').replaceChildren(...sets[ui.tab]());
}

/* ---------- Rita om DOM ---------- */
let queued = false, dirty = true;
function queue() { dirty = true; if (!queued) { queued = true; requestAnimationFrame(render); } }
function press(el, on) { el.setAttribute('aria-pressed', String(!!on)); }
function render() {
  queued = false; dirty = true;
  setText($('songT'), S.title || 'Låt 1'); $('songs').setAttribute('aria-label', `Låt: ${S.title || 'Låt 1'}. Visa alla låtar`);
  setText($('bpm').firstChild, String(Math.round(S.bpm)));
  $('bpm').setAttribute('aria-label', `Tempo ${Math.round(S.bpm)} slag i minuten`);
  press($('play'), S.playing); setText($('play').lastElementChild, S.playing ? 'STOPP' : 'SPELA');
  press($('rec'), S.recording); $('rec').setAttribute('aria-label', S.recording ? 'Avsluta inspelningen' : 'Spela in en tagning');
  if (!S.recording) setText($('rec').lastElementChild, 'REC');
  const keyName = `${NOTES[S.key]} ${label(S.mode)}`;
  levelTiles.forEach((t) => t.up());
  $('lcd').classList.toggle('max', ui.tab === 'voice' && S.tune >= 0.88);

  if (ui.tab === 'voice') {
    drawKnob(); fxTiles.forEach((t) => t.update());
    press($('mic'), S.mic !== 'off'); setText($('mic').lastElementChild, S.mic === 'off' ? 'MICK' : 'MICK PÅ');
    setText($('key'), keyName); $('key').setAttribute('aria-label', `Tonart ${keyName}`);
    const nm = ui.sound ? ui.sound + (ui.dirty ? ' *' : '') : 'Eget';
    setText($('sName').firstChild, nm); $('sName').setAttribute('aria-label', `Ljud: ${ui.sound || 'eget'}${ui.dirty ? ', ändrat' : ''}. Visa alla ljud`);
    setText($('lcdL'), nm); setText($('lcdM'), S.tune >= 0.88 ? 'ULTRA MAX' : S.tune > 0 ? `TUNE ${Math.round(S.tune * 100)}` : 'TUNE AV'); setText($('lcdR'), S.mic === 'off' ? keyName : '');
    if (soft.mode) { soft.mode.hidden = S.mic === 'off'; setText(soft.mode, MIC[S.mic] + ' ▾'); soft.mode.setAttribute('aria-label', `Lyssningsläge: ${MIC[S.mic].toLowerCase()}. Byt`); }
    setText($('tip'), S.mic === 'off' ? 'Tryck MICK och sjung. Tryck på rutorna: dra uppåt för mer, i sidled för ny karaktär.' : '');
  } else if (ui.tab === 'pads') {
    const p = S.pads[ui.sel];
    pads.forEach((q, i) => {
      const s = S.pads[i]; setText(q.nm, padName(s)); q.el.classList.toggle('sel', i === ui.sel); q.el.classList.toggle('user', !!s.user);
      q.el.style.setProperty('--v', clamp(s.vol / 1.2)); q.el.setAttribute('aria-label', `Pad ${i + 1}, ${s.name}${s.user ? ', eget ljud' : ''}`);
    });
    padTiles.forEach((t) => t.update());
    steps.forEach((b, i) => { const v = S.pattern[ui.sel][i]; b.classList.toggle('on', v > 0); press(b, v > 0); b.setAttribute('aria-label', `Steg ${i + 1}`); });
    const rec = (k) => sampling?.kind === k;
    $('chop').classList.toggle('recording', rec('chop')); setText($('chop').firstChild, rec('chop') ? 'KLAR' : 'SPELA IN\nLJUD');
    $('onepad').classList.toggle('recording', rec('pad')); setText($('onepad'), rec('pad') ? 'KLAR' : `BARA\nPAD ${ui.sel + 1}`);
    $('onepad').setAttribute('aria-label', `Spela in ett ljud till pad ${ui.sel + 1}`); $('chop').setAttribute('aria-label', rec('chop') ? 'Klar med inspelningen' : 'Spela in ljud som delas upp på paddarna');
    $('chop').disabled = rec('pad'); $('onepad').disabled = rec('chop'); $('newbeat').disabled = $('style').disabled = $('live').disabled = !!sampling;
    setText($('style'), (STYLES.find((s) => s.id === S.style)?.name || 'Stil').toUpperCase()); $('style').setAttribute('aria-label', 'Välj stil');
    press($('live'), S.liveRec); $('live').classList.toggle('live-on', !!S.liveRec);
    setText($('lcdL'), sampling ? 'SPELAR IN' : `PAD ${ui.sel + 1}`); setText($('lcdM'), sampling ? '' : p.name); setText($('lcdR'), sampling ? '' : p.user ? 'Eget ljud' : KITNAME(E.kitOf(ui.sel)));
    setText($('tip'), ''); $('soft').hidden = !!sampling; press(soft.rev, p.rev);
  } else if (ui.tab === 'arr') {
    line.update();
    const sel = line.selected(), any = E.songLen() > 0;
    setText($('lcdL'), 'LÅT'); setText($('lcdM'), sel ? 'Block valt' : ''); setText($('lcdR'), any ? clock(E.songLen() * 60 / S.bpm) : '');
    setText($('tip'), any ? '' : S.clips.some((c) => c.state === 'ready') ? 'Tryck på en siffra så hamnar sången i låten. Tryck på översta raden för beat.' : 'Tryck på en siffra och sjung. Tryck igen när du är klar, och en gång till för att lägga den i låten.');
    for (const k of ['fx', 'paint', 'copy', 'cut', 'del']) soft[k].hidden = !sel;
    soft.undo.hidden = !any && !sel; soft.snap.hidden = !!sel || !any; soft.out.hidden = !!sel || !any;
    setText(soft.snap, S.song.snap ? 'FÄST PÅ' : 'FÄST AV'); press(soft.snap, S.song.snap);
  } else if (ui.tab === 'song') {
    clips.forEach((t, i) => {
      const c = S.clips[i], txt = c.state === 'empty' ? 'Spela in' : c.state === 'rec' ? 'Klar' : clock(Math.max(1, Math.round(c.dur)));
      t.el.dataset.s = c.state; setText(t.a.em, txt); setText(t.b.em, txt); t.el.style.setProperty('--v', clamp(c.vol / 1.2));
      const say2 = { empty: 'tom, tryck för att spela in', rec: 'spelar in, tryck när du är klar', ready: `${txt}, tryck för att spela`, play: 'spelar, tryck för att stoppa' }[c.state];
      t.el.setAttribute('aria-label', `Sångknapp ${i + 1}: ${say2}`);
    });
    const r = recClip();
    setText($('lcdL'), r >= 0 ? 'SPELAR IN' : 'SÅNG'); setText($('lcdM'), r >= 0 ? `Knapp ${r + 1}` : '');
    const its = r < 0 && E.clipAsset(ui.clip); setText($('lcdR'), its ? soundName(its.snd) : ui.sound || '');
    setText($('tip'), S.clips.every((c) => c.state === 'empty') ? 'Tryck på en knapp och sjung. Tryck igen när du är klar, sen spelar den upp.' : '');
    setText(soft.mode, S.mic === 'off' ? 'SLÅ PÅ MICK' : MIC[S.mic] + ' ▾'); soft.mode.hidden = r >= 0; soft.fx.hidden = soft.paint.hidden = r >= 0 || !['ready', 'play'].includes(S.clips[ui.clip].state); soft.hush.hidden = !S.clips.some((c) => c.state === 'play');
  } else {
    tracks.forEach((t, i) => {
      const l = S.loops[i], txt = l.dub ? { armed: 'Gör dig redo', rec: 'Lägger på', mix: 'Lägger på' }[l.dub] : dubbing && filled(i) ? 'Lägg på här' : LOOPTXT[l.state]; t.el.dataset.s = l.dub ? (l.dub === 'armed' ? 'armed' : 'rec') : dubbing && filled(i) ? 'armed' : l.state; setText(t.a.em, txt); setText(t.b.em, txt);
      t.el.style.setProperty('--v', clamp(l.vol / 1.2)); t.el.setAttribute('aria-label', `Spår ${i + 1}: ${txt}. Håll inne för att tömma.`);
    });
    barBtns.forEach((b, i) => press(b, S.loopBars === [1, 2, 4][i]));
    chordTiles.forEach((t) => t.update());
    const lead = ui.inst === 'lead', nn = E.noteNames();
    $('chords').hidden = lead; $('strips').hidden = !lead; chordTiles[0].el.hidden = lead; leadTile.el.hidden = !lead; setText($('inst'), lead ? 'ACKORD' : 'MELODI');
    strips.forEach((s) => s.keys.forEach((k, i) => { setText(k.firstChild, nn[i]); k.setAttribute('aria-label', `${s.label} ${nn[i]}`); }));
    press($('dub'), dubbing || S.loops.some((l) => l.dub)); press($('fix'), S.snapHand); press($('beat'), !S.beatOff); $('lundo').disabled = !S.canUndo && !S.loops.some((l) => l.state === 'armed' || l.state === 'rec' || l.dub);
    const names = E.chordNames(); chords.forEach((c, i) => { setText(c, names[i] || ''); c.setAttribute('aria-label', `Ackord ${names[i]}, håll inne`); });
    const empty = S.loops.every((l) => l.state === 'empty');
    setText($('lcdL'), S.arr ? 'SPELAR IN LÅTEN' : 'LOOP'); setText($('lcdM'), S.arr ? '' : S.mic === 'off' ? 'Micken är av' : '');
    setText(soft.live, S.arr ? 'KLAR' : 'SPELA IN LÅT'); press(soft.live, S.arr); setText($('lcdR'), keyName);
    setText($('tip'), empty ? S.mic === 'off' ? 'Slå på micken och sjung, eller tryck på spår 1 och spela ackord.' : 'Tryck på spår 1 och sjung. Det loopar av sig självt.' : '');
    if (soft.all) soft.all.hidden = empty || S.arr; if (soft.song) soft.song.hidden = S.arr || !S.loops.some((l) => l.state === 'play' || l.state === 'mute'); if (soft.mic) soft.mic.hidden = S.mic !== 'off' || S.arr || !empty;
  }
  $('soft').hidden = ui.tab === 'pads' && !!sampling;
  $('note').style.display = ui.tab === 'voice' && S.mic !== 'off' ? 'flex' : 'none';
  wakeLock();
}

/* ---------- LCD-ritning ---------- */
const cv = $('cv'), g = cv.getContext('2d');
const css = getComputedStyle(document.documentElement);
const INK = css.getPropertyValue('--lcd-ink').trim(), PAPER = css.getPropertyValue('--lcd').trim(), FONT = getComputedStyle(document.body).fontFamily;
let W = 0, H = 0;
new ResizeObserver(() => {
  const r = cv.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1);
  W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0); dirty = true;
}).observe(cv);
const type = (px, w = 700) => { g.font = `${w} ${px}px ${FONT}`; };
const text = (s, x, y, al = 'left') => { g.textAlign = al; g.fillText(s, x, y); };
/* Krymper texten tills den ryms. */
const fit = (s, x, y, px, max, al) => { type(px); const w = g.measureText(s).width; if (w > max) type(px * max / w); text(s, x, y, al); };

const HIST = 260; let hist = [], pitch = { in: null, out: null, level: 0 }, center = 60, pitchAt = 0;
E.on('pitch', (p) => { pitch = p; pitchAt = performance.now(); });

function drawVoice() {
  const right = S.mic === 'off' ? W : W - 116, top = 26, bot = H, span = 13, y = (m) => top + (bot - top) * (0.5 - (m - center) / span);
  const live = S.mic !== 'off';
  if (live) {
    hist.push([pitch.in, pitch.out]); if (hist.length > HIST) hist.shift();
    const ref = pitch.out ?? pitch.in; if (ref !== null && ref !== undefined && Math.abs(ref - center) > 3.5) center += (ref - center) * 0.08;
  } else if (hist.length) hist = [];
  const sc = SCALES[S.mode] || SCALES.all;
  let lastY = Infinity;
  for (let m = Math.ceil(center - span / 2); m <= center + span / 2; m++) {
    const pc = ((m % 12) + 12) % 12; if (!sc.includes((pc - S.key + 12) % 12)) continue;
    const yy = Math.round(y(m)); if (yy < top + 5) continue;
    g.globalAlpha = live ? (pc === S.key ? 0.55 : 0.24) : 0.12; g.fillRect(live ? 26 : 0, yy, (live ? right : W) - (live ? 26 : 0), pc === S.key ? 2 : 1);
    if (live && lastY - yy >= 12 && yy < bot - 5) { lastY = yy; g.globalAlpha = 0.8; type(12, 600); text(NOTES[pc], 7, yy + 4); }
  }
  g.globalAlpha = 1;
  if (!live) return;
  const x = (i) => 26 + (right - 26) * (i + HIST - hist.length) / HIST;
  g.save(); g.beginPath(); g.rect(26, top, right - 26, bot - top); g.clip();
  g.lineJoin = 'round'; g.lineWidth = 1.5; g.beginPath(); let pen = false;
  hist.forEach(([a], i) => { if (a === null) { pen = false; return; } if (pen) g.lineTo(x(i), y(a)); else g.moveTo(x(i), y(a)); pen = true; }); g.stroke();
  g.lineJoin = 'miter'; g.lineWidth = 6; g.beginPath(); pen = false; let py = 0;
  hist.forEach(([, b], i) => { if (b === null) { pen = false; return; } const yy = y(b); if (pen) { if (Math.abs(yy - py) > 3) g.lineTo(x(i), py); g.lineTo(x(i), yy); } else g.moveTo(x(i), yy); pen = true; py = yy; }); g.stroke(); g.restore();
  const fresh = performance.now() - pitchAt < 400, o = fresh ? pitch.out : null, n = fresh ? pitch.in : null;
  const name = (m) => NOTES[((Math.round(m) % 12) + 12) % 12], oct = (m) => Math.floor(Math.round(m) / 12) - 1;
  setText($('note').querySelector('b'), o === null ? '–' : name(o)); setText($('note').querySelector('sub'), o === null ? '' : String(oct(o)));
  const cents = n === null ? 0 : Math.round((n - Math.round(n)) * 100);
  setText($('note').querySelector('.nin'), n === null ? (S.mic === 'silent' && !S.recording ? 'Tryck REC' : 'Sjung!') : `in ${name(n)}${oct(n)} ${cents >= 0 ? '+' : '−'}${Math.abs(cents)}`);
  const lv = clamp(pitch.level * 1.6); g.globalAlpha = 0.2; g.fillRect(W - 5, 30, 3, H - 36); g.globalAlpha = 1; g.fillRect(W - 5, 30 + (H - 36) * (1 - lv), 3, (H - 36) * lv);
}

/* Vågform med drag i start och slut */
const wave = { key: null, peaks: null, sec: 0 };
function peaks() {
  const p = S.pads[ui.sel], d = E.padData(ui.sel), n = Math.max(40, Math.floor((W - 28) / 3));
  if (wave.key === d && wave.n === n && wave.sel === ui.sel) return p;
  Object.assign(wave, { key: d, n, sel: ui.sel, peaks: new Float32Array(n) });
  if (d?.length) for (let i = 0; i < n; i++) { let m = 0; const a = Math.floor(i * d.length / n), b = Math.max(a + 1, Math.floor((i + 1) * d.length / n)), st = Math.max(1, (b - a) >> 6); for (let j = a; j < b; j += st) m = Math.max(m, Math.abs(d[j])); wave.peaks[i] = m; }
  return p;
}
const WX = 14, waveBox = () => ({ x: WX, w: W - 2 * WX, t: 30, b: H - 40 });
function drawPads(pos) {
  if (sampling) return drawSampling();
  const p = peaks(), { x, w, t, b } = waveBox(), mid = (t + b) / 2, half = (b - t) / 2 - 2, n = wave.n;
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n, k = p.rev ? n - 1 - i : i, a = Math.max(1, wave.peaks[k] * half);
    g.globalAlpha = f >= p.start && f <= p.end ? 1 : 0.22; g.fillRect(x + i * w / n, mid - a, Math.max(1.5, w / n - 1), a * 2);
  }
  g.globalAlpha = 1;
  for (const [v, s] of [[p.start, 1], [p.end, -1]]) { const hx = x + v * w; g.fillRect(hx - 1.5, t, 3, b - t); g.beginPath(); g.moveTo(hx, t); g.lineTo(hx + s * 12, t); g.lineTo(hx, t + 13); g.fill(); g.beginPath(); g.moveTo(hx, b); g.lineTo(hx + s * 12, b); g.lineTo(hx, b - 13); g.fill(); }
}
function drawSampling() {
  const left = sampling.t0 ? Math.max(0, 8 - (performance.now() - sampling.t0) / 1000) : 8;
  levelHist.push(sampleLevel); const x0 = 104, n = Math.floor((W - x0 - 10) / 4); if (levelHist.length > n) levelHist.shift();
  type(Math.min(96, H * 0.62)); text(sampling.t0 ? String(Math.ceil(left)) : '…', 48, 30 + (H - 34) * 0.68, 'center'); type(14, 600); text('sekunder', 48, H - 10, 'center');
  const mid = 24 + (H - 62) / 2, half = (H - 78) / 2;
  levelHist.forEach((v, i) => { const a = Math.max(1, clamp(v) * half); g.fillRect(x0 + i * 4, mid - a, 3, a * 2); });
  fit(!sampling.t0 ? 'Slår på micken…' : sampling.kind === 'chop' ? 'Slå, knäpp, smäll! Paus mellan ljuden.' : 'Gör ett ljud.', x0, H - 19, 16, W - x0 - 10);
  g.fillRect(x0, H - 11, (W - x0 - 10) * left / 8, 5);
}
let grab = null;
cv.addEventListener('pointerdown', (e) => {
  if (ui.tab !== 'pads' || sampling) return;
  const r = cv.getBoundingClientRect(), b = waveBox(), f = (e.clientX - r.left - b.x) / b.w, p = S.pads[ui.sel];
  const dS = Math.abs(f - p.start), dE = Math.abs(f - p.end);
  grab = { id: e.pointerId, side: dS < dE || (dS === dE && f < p.start) ? 'start' : 'end', off: 0, i: ui.sel };
  grab.off = Math.min(dS, dE) * b.w < 34 ? p[grab.side] - f : 0;
  try { cv.setPointerCapture(e.pointerId); } catch { /* äldre */ } moveGrab(e);
});
function moveGrab(e) {
  if (grab?.id !== e.pointerId) return;
  const r = cv.getBoundingClientRect(), b = waveBox(), p = S.pads[grab.i], f = clamp((e.clientX - r.left - b.x) / b.w + grab.off);
  E.setPad(grab.i, grab.side === 'start' ? { start: Math.min(f, p.end - 0.03) } : { end: Math.max(f, p.start + 0.03) }); dirty = true;
}
cv.addEventListener('pointermove', moveGrab);
for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, (e) => { if (grab?.id !== e.pointerId) return; const i = grab.i; grab = null; if (ev === 'pointerup' && !S.playing) E.padHit(i, 1); });

/* Hela låten i miniatyr */
function drawSongMap(pos) {
  const len = E.songLen(); if (!len) return;
  const p = pos.song || 0, x0 = 110, w = W - x0 - 12, top = 33, hh = H - top - 42, row = hh / 7, X = (b) => x0 + w * Math.min(1, b / len);
  type(Math.min(46, H * 0.32)); text(clock(p * 60 / S.bpm), 10, top + hh * 0.62); type(14, 600); text(`takt ${Math.floor(p / 4) + 1}`, 10, top + hh * 0.62 + 18);
  g.globalAlpha = 0.14; g.fillRect(x0, top, w, hh); g.globalAlpha = 0.45;
  S.song.beat.forEach((on, i) => { if (on) g.fillRect(X(i * 4), top, X(i * 4 + 4) - X(i * 4) - 1, row - 2); });
  for (const b of S.song.blocks) { g.globalAlpha = b.id === line.selected() ? 1 : 0.7; g.fillRect(X(b.at), top + (b.t + 1) * row, Math.max(2, X(E.blockEnd(b)) - X(b.at) - 1), row - 2); }
  g.globalAlpha = 1; g.fillRect(X(p) - 1.5, top - 3, 3, hh + 6);
}

/* Senaste knappens vågform med spelhuvud, eller klocka och nivå under inspelning */
const clipWave = { key: null, peaks: [] };
function drawSong() {
  const r = recClip();
  if (r >= 0) {
    const lv = performance.now() - pitchAt < 400 ? clamp(pitch.level * 1.6) : 0;
    levelHist.push(lv); const n = Math.floor((W - 124) / 4); while (levelHist.length > n) levelHist.shift();
    type(Math.min(52, H * 0.36)); text(clock(E.clipTime(r)), 10, H * 0.62); type(14, 600); text('Tryck på knappen när du är klar.', 10, H - 12);
    const mid = 26 + (H - 60) / 2, half = (H - 74) / 2; levelHist.forEach((v, i) => { const a = Math.max(1, v * half); g.fillRect(114 + i * 4, mid - a, 3, a * 2); });
    return;
  }
  const p = S.clips.findIndex((c) => c.state === 'play'), i = p >= 0 && S.clips[ui.clip]?.state !== 'play' ? p : ui.clip, d = E.clipData(i); if (!d) return;
  const x0 = 50, w = W - x0 - 12, n = Math.floor(w / 3), mid = 26 + (H - 64) / 2, half = (H - 76) / 2;
  if (clipWave.key !== d || clipWave.peaks.length !== n) { clipWave.key = d; clipWave.peaks = Array.from({ length: n }, (_, k) => { let m = 0; const a = Math.floor(k * d.length / n), b = Math.floor((k + 1) * d.length / n), st = Math.max(1, (b - a) >> 7); for (let j = a; j < b; j += st) m = Math.max(m, Math.abs(d[j])); return m / 32767; }); }
  const f = S.clips[i].state === 'play' ? E.clipTime(i) / S.clips[i].dur : 1;
  type(40); text(String(i + 1), 12, mid + 14);
  clipWave.peaks.forEach((v, k) => { const a = Math.max(1, v * half); g.globalAlpha = k / n <= f ? 1 : 0.3; g.fillRect(x0 + k * 3, mid - a, 2, a * 2); }); g.globalAlpha = 1;
}

function drawLoop(pos) {
  if (S.loops.every((l) => l.state === 'empty')) return;
  const x0 = 96, w = W - x0 - 12, top = 32, row = (H - top - 40) / 4;
  type(Math.min(62, H * 0.42)); text(`${(pos.bar | 0) % S.loopBars + 1}.${(Math.floor(pos.beat) % 4) + 1}`, 10, top + (H - top - 34) * 0.62); type(14, 600); text('takt . slag', 10, H - 14);
  S.loops.forEach((l, i) => {
    const y = top + i * row, hh = Math.max(4, row - 5), f = clamp(pos.loopFrac?.[i] || 0);
    g.globalAlpha = 0.16; g.fillRect(x0, y, w, hh); g.globalAlpha = 1;
    if (l.state === 'rec') g.fillRect(x0, y, w * f, hh);
    else if (l.state === 'play' || l.state === 'mute') { g.globalAlpha = l.state === 'play' ? 0.5 : 0.16; g.fillRect(x0, y, w, hh); g.globalAlpha = 1; g.fillRect(x0 + (w - 5) * f, y - 1, 5, hh + 2); }
    else if (l.state === 'armed' && Math.floor(performance.now() / 250) % 2) g.strokeRect(x0 + 1, y + 1, w - 2, hh - 2);
  });
}

function drawOver(o) {
  const L = Math.min(150, W * 0.38), base = H * 0.66;
  if (o.kind === 'throw') { g.fillRect(0, 0, W, H); g.fillStyle = PAPER; fit(o.title, W / 2, H / 2 + H * 0.15, H * 0.46, W - 30, 'center'); g.fillStyle = INK; return; }
  if (o.kind === 'tune') {
    const v = o.v, ultra = v >= 0.88;
    if (ultra) { g.fillRect(0, 0, W, H); g.fillStyle = g.strokeStyle = PAPER; }
    const num = String(Math.round(v * 100)); type(H * 0.4); const nw = g.measureText(num).width; text(num, W - 12, H * 0.5, 'right'); fit(zone(v), 12, H * 0.5, H * 0.4, W - nw - 42);
    const x = 12, w = W - 24, y = H * 0.64, bh = H * 0.15; g.lineWidth = 1.5; g.strokeRect(x, y, w, bh); g.fillRect(x, y, w * v, bh);
    type(13, 600); [[0, 'PUTSAD'], [0.35, 'POPP'], [0.65, 'T-PAIN'], [0.88, 'ULTRA']].forEach(([a, n]) => { g.fillRect(x + w * a, y + bh, 1.5, 6); text(n, x + w * a + (a ? 4 : 3), y + bh + 15); });
    g.fillStyle = g.strokeStyle = INK; return;
  }
  type(17); text(o.title, 12, 25);
  if (o.kind === 'bar') {
    type(15, 600); fit(o.sub, 12, 44, 15, L - 14); fit(o.value, 12, base + 12, H * 0.32, L - 16);
    const x = L + 6, w = W - L - 18, y = H * 0.28, bh = H * 0.44; g.lineWidth = 1.5; g.strokeRect(x, y, w, bh); g.fillRect(x, y, w * clamp(o.v), bh);
    g.fillRect(x + w * o.one, y - 8, 1.5, 6); type(12, 600); text('100', x + w * o.one, y - 11, 'center'); return;
  }
  fit(o.value, 12, base, H * 0.38, L - 18); if (o.types[o.type] !== o.value) fit(o.types[o.type], 12, H - 13, 19, L - 18);
  const x = L + 2, y = 10, w = W - x - 10, hh = H - 36, c = w / o.types.length, a = clamp(o.amt), yy = y + hh * (1 - a);
  g.lineWidth = 1.5; g.strokeRect(x, y, w, hh); g.globalAlpha = 0.3;
  for (let i = 1; i < o.types.length; i++) g.fillRect(x + i * c, y, 1, hh); for (let i = 1; i < 4; i++) g.fillRect(x, y + hh * i / 4, w, 1);
  g.globalAlpha = o.on ? 1 : 0.25; const cy = o.center ? y + hh / 2 : y + hh; g.fillRect(x + o.type * c, Math.min(yy, cy), c, Math.max(2, Math.abs(cy - yy)));
  g.globalAlpha = 1; g.fillRect(x, yy - 1, w, 2);
  o.types.forEach((n, i) => { const cx = x + (i + 0.5) * c; if (i === o.type) { g.fillRect(x + i * c, H - 23, c, 17); g.fillStyle = PAPER; } fit(n, cx, H - 10, 13, c - 4, 'center'); g.fillStyle = INK; });
}

/* Inräkning före första loopen */
function drawCount(n) { g.fillRect(0, 26, W, H); g.fillStyle = PAPER; type(H * 0.62); text(String(5 - n), W / 2, H * 0.78, 'center'); type(15, 600); text('snart', 12, H - 12); g.fillStyle = INK; }

/* ---------- Bildloop ---------- */
let lastStep = -1;
function frame() {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const pos = E.position?.() || { beat: 0, bar: 0, step: -1, loopFrac: [0, 0, 0, 0] };
  const step = S.playing ? pos.step : -1;
  if (ui.tab === 'pads' && step !== lastStep) { steps[lastStep]?.classList.remove('now'); steps[step]?.classList.add('now'); }
  lastStep = step;
  if (S.recording) setText($('rec').lastElementChild, clock((performance.now() - takeT0) / 1000));
  if (ui.tab === 'arr') line.draw(pos);
  if (ui.tab === 'song') clips.forEach((t, i) => { const c = S.clips[i]; t.el.style.setProperty('--p', c.state === 'rec' ? 1 : c.state === 'play' ? clamp(E.clipTime(i) / c.dur).toFixed(3) : 0); });
  if (ui.tab === 'loop') tracks.forEach((t, i) => t.el.style.setProperty('--p', S.loops[i].state === 'empty' ? 0 : clamp(pos.loopFrac?.[i] || 0).toFixed(3)));
  const moving = over || sampling || pos.count || (ui.tab === 'voice' && S.mic !== 'off') || (ui.tab === 'loop' && S.playing) || (ui.tab === 'arr' && S.playing) || (ui.tab === 'song' && S.clips.some((c) => c.state === 'rec' || c.state === 'play'));
  if (!(dirty || moving) || !W) return;
  dirty = false; g.clearRect(0, 0, W, H); g.fillStyle = g.strokeStyle = INK; g.globalAlpha = 1;
  if (over) drawOver(over); else if (pos.count) drawCount(pos.count); else if (ui.tab === 'voice') drawVoice(); else if (ui.tab === 'pads') drawPads(pos); else if (ui.tab === 'song') drawSong(); else if (ui.tab === 'arr') drawSongMap(pos); else drawLoop(pos);
}

/* ---------- Skärmen vaken när den används ---------- */
let lock = null, asking = false;
async function wakeLock() {
  const need = !document.hidden && (S.playing || S.recording || S.mic !== 'off' || !!sampling || S.clips.some((c) => c.state === 'play'));
  if (!navigator.wakeLock || asking) return;
  if (need && !lock) { asking = true; try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch { /* strömsparläge */ } asking = false; } else if (!need && lock) { lock.release(); lock = null; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { wakeLock(); queue(); } });

/* ---------- Händelser från motorn ---------- */
E.on('change', queue);
E.on('pad', (i) => pads[typeof i === 'object' ? i.i : i]?.flash());
E.on('sampleLevel', (v) => { sampleLevel = v; });
E.on('sampleEnd', finishSample);
E.on('loopSilent', ({ i, dub }) => (dub ? say('Det kom inget ljud, så inget lades på.') : say(`Spår ${i + 1} blev tyst. Slå på micken eller spela ackord.`, ['TÖM', () => { E.loopClear(i); queue(); }], 7000)));
E.on('loopHand', ({ i, mic }) => say(`Spår ${i + 1}: ${mic ? 'micken kom också med.' : 'bara det du spelade kom med, inte micken.'}`, [mic ? 'TA BORT MICKEN' : 'TA MED MICKEN', () => E.loopMic(i, !mic)], 6000));
let bleedTold = false;
E.on('loopBleed', () => { if (!bleedTold) say('Micken hörde även det som spelades i högtalaren. Med hörlurar kommer bara rösten med.', null, 7000); bleedTold = true; });
E.on('error', (e) => { if (e?.code === 'unplugged' || e?.code === 'micLost') micChosen = null; say(e?.message || 'Något gick fel med ljudet.', null, 5000); queue(); });

/* Tangentbord på dator: 1234 QWER ASDF spelar pads, mellanslag startar och stoppar. */
const KEYS = '1234qwerasdf';
addEventListener('keydown', (e) => {
  if (sheetOpen() || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.nodeName === 'INPUT') return;
  const i = KEYS.indexOf(e.key.toLowerCase());
  if (i >= 0 && e.key.length === 1) { ui.sel = i; if (!sampling) E.padHit(i, 1); pads[i].flash(); queue(); } else if (e.key === ' ' && !e.target.closest('button,a,.knob')) { e.preventDefault(); $('play').click(); }
});

if (ui.fresh) applySound(SOUNDS[0]);
setTab(ui.tab);
render();
frame();
