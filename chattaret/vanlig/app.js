import { readFiles, yearsOf, analyse, num } from './data.js?v=7';
import { CARDS, plan, length, draw, colorAt } from './scenes.js?v=7';
import { render, decode, cutSong } from './music.js?v=7';
import { make } from './video.js?v=7';
const $ = (id) => document.getElementById(id);
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
let threads = [], th = null, R = null, P = [], off = new Set(), names = new Map(), titles = new Map(), bestAt = 0, noWord = new Set(), group = '';
let ac = null, song = null, songKey = '', src = null, t0 = 0, pos = 1.6, playing = false, job = null, result = null, url = '', wantPlay = 0;
const D = { get R() { return R; }, get group() { return group || 'Gruppen'; }, name: (id) => names.get(id) || id, title: (id) => titles.get(id) || R.people.find((p) => p.id === id)?.title || '', color: (id) => colorAt(Math.max(0, R.people.findIndex((p) => p.id === id))), best: () => R.best[bestAt % R.best.length], words: () => R.words.filter((w) => !noWord.has(w.w)), sayings: () => R.sayings.filter((w) => !noWord.has(w.w)) };
const show = (id) => { for (const s of ['start', 'pick', 'edit']) $(s).hidden = s !== id; $('restart').hidden = id === 'start'; scrollTo(0, 0); };
const ERR = { html: 'Filen är i HTML-format. Beställ en ny från Instagram och välj JSON.', tomt: 'Hittade inga meddelanden i filen. Kommer den från Instagram, kontrollera att Meddelanden var valt när du beställde den.', 'inte-whatsapp': 'Textfilen ser inte ut som en exporterad WhatsApp-chatt. Öppna gruppen i WhatsApp och välj Exportera chatt.', 'trasig-zip': 'Filen går inte att öppna. Den kan ha laddats ner halvvägs, så prova att ladda ner den igen.', 'låst-zip': 'Zip-filen är låst med lösenord. Packa upp den och välj message-filerna i stället.' };

async function load(files) {
  if (!files.length) return;
  $('status').textContent = 'Läser filen …';
  try { threads = await readFiles([...files], (x) => ($('status').textContent = `Läser chattarna … ${Math.round(x * 100)} %`)); } catch (e) { console.warn(e.name); $('status').textContent = ERR[e.message] || 'Något gick fel när filen lästes. Prova att välja den igen.'; return; }
  $('status').textContent = ''; have = files; hub?.loaded(files);
  if (threads.length === 1) return open(threads[0]);
  const item = (t) => el('li', {}, el('button', { type: 'button', onclick: () => open(t) }, el('b', { textContent: t.title }), el('span', { textContent: `${num(t.msgs.length)} ${t.msgs.length === 1 ? 'meddelande' : 'meddelanden'}` })));
  const a = threads.filter((t) => t.group), b = threads.filter((t) => !t.group);
  $('threads').replaceChildren(...a.map(item), ...(b.length ? [el('li', { className: 'sub', textContent: 'Chattar mellan två' }), ...b.map(item)] : []));
  show('pick');
}
function open(t) {
  th = t; group = t.title.length > 60 ? t.title.slice(0, 57) + '…' : t.title; names = new Map(); titles = new Map(); off = new Set();
  const ids = [...new Set([...t.people, ...t.msgs.map((m) => m.by)])], first = (n) => n.split(/\s+/)[0];
  for (const id of ids) names.set(id, ids.filter((x) => first(x) === first(id)).length > 1 ? id : first(id));
  const y = yearsOf(t); $('year').replaceChildren(...y.map(([v]) => el('option', { value: v, textContent: v }))); $('gname').value = group;
  show('edit'); setYear(y[0][0]);
}
function setYear(y) { pause(); bestAt = 0; noWord = new Set(); titles = new Map(); R = analyse(th, +y, threads); pos = 1.6; lists(); changed(); }
function changed() {
  P = plan(R, off); pos = Math.min(pos, length(P) - 0.05); job?.abort(); result = null; $('done').hidden = true; $('mstat').textContent = ''; $('make').hidden = false;
  $('segs').replaceChildren(...P.map((c) => el('button', { type: 'button', ariaLabel: c.name, onclick: () => jump(P.indexOf(c)) }, el('i')))); 
  if (playing && key() !== songKey) pause();
  paint();
}
function lists() {
  $('cards').replaceChildren(...CARDS.map((c) => {
    if (!c.ok(R)) return el('li', { className: 'none' }, el('span', { textContent: c.name }), el('small', { textContent: 'för lite att gå på' }));
    const li = el('li', {}, el('input', { type: 'checkbox', checked: !off.has(c.id), ariaLabel: `Ta med ${c.name}`, onchange: (e) => { if (!e.target.checked && P.length < 2) { e.target.checked = true; return; } e.target.checked ? off.delete(c.id) : off.add(c.id); changed(); } }), el('button', { type: 'button', className: 'see', textContent: c.name, onclick: () => goto(c.id) }));
    if (c.id === 'meddelande' && R.best.length > 1) li.append(el('button', { type: 'button', className: 'swap', textContent: 'Byt meddelande', onclick: () => { bestAt++; changed(); goto(c.id); } }));
    if (c.id === 'ord' || c.id === 'uttryck') { const [get, max] = c.id === 'ord' ? [D.words, 6] : [D.sayings, 4], w = el('div', { className: 'words' }), up = () => w.replaceChildren(...get().slice(0, max).map((x) => el('button', { type: 'button', className: 'swap', textContent: x.w + ' ✕', ariaLabel: `Ta bort ${x.w}`, onclick: () => { noWord.add(x.w); up(); changed(); goto(c.id); } }))); up(); li.append(w); }
    return li;
  }));
  $('people').replaceChildren(...R.people.map((p, i) => { const dot = el('i', { textContent: [...D.name(p.id)][0]?.toUpperCase() || '?', ariaHidden: 'true' }); dot.style.background = colorAt(i);
    return el('li', {}, dot, el('input', { value: D.name(p.id), maxLength: 30, ariaLabel: `Namn för ${p.id}`, oninput: (e) => { names.set(p.id, e.target.value.trim() || p.id); dot.textContent = [...D.name(p.id)][0].toUpperCase(); changed(); } }), el('input', { value: D.title(p.id), maxLength: 40, ariaLabel: `Titel för ${p.id}`, oninput: (e) => { titles.set(p.id, e.target.value.trim()); changed(); } })); }));
}
const goto = (id) => { const c = P.find((x) => x.id === id); if (c) { seek(c.start + Math.min(3.2, c.dur - 0.1)); if (innerWidth < 820) $('cv').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } };
function seek(t) { pos = t; if (playing) { cut(); go(); } paint(); }
function paint() { if (!R) return; draw($('cv').getContext('2d'), P, D, pos); [...$('segs').children].forEach((b, i) => b.firstChild.style.setProperty('--p', Math.max(0, Math.min(1, (pos - P[i].start) / P[i].dur)) * 100 + '%')); }

let have = null; const hub = parent !== window ? parent.chattaret : null;
let own = null, ownId = 0, loading = 0;
const mus = () => { const v = document.querySelector('[name=mus]:checked').value; return v === 'own' && !own ? 'app' : v; };
const key = () => P.map((c) => c.id).join() + (mus() === 'own' ? `|${ownId}|${$('from').value}` : '');
async function getSong() { const k = key(); if (songKey !== k) { const s = mus() === 'own' ? cutSong(own, +$('from').value, P) : await render(P); song = s; songKey = k; } return song; }
const cut = () => { if (src) { src.onended = null; try { src.stop(); } catch { /* redan stoppad */ } src = null; } };
function go() { cut(); src = ac.createBufferSource(); src.buffer = song; const v = ac.createGain(); v.gain.value = mus() === 'none' ? 0 : 1; src.connect(v).connect(ac.destination); src.start(0, pos); t0 = ac.currentTime - pos; }
async function play() { const w = ++wantPlay; ac ||= new AudioContext(); ac.resume(); if (songKey !== key()) $('mstat').textContent = 'Gör musiken …'; let s; do { s = key(); await getSong(); } while (s !== key()); if ($('mstat').textContent === 'Gör musiken …') $('mstat').textContent = ''; if (w !== wantPlay || $('edit').hidden) return; if (pos > length(P) - 0.3 || pos === 1.6) pos = 0; playing = true; $('play').classList.add('on'); $('play').ariaLabel = 'Pausa'; go(); requestAnimationFrame(tick); }
function pause() { wantPlay++; playing = false; cut(); $('play').classList.remove('on'); $('play').ariaLabel = 'Spela'; }
function tick() { if (!playing) return; pos = ac.currentTime - t0; if (pos >= length(P)) { pos = length(P) - 0.05; pause(); } paint(); if (playing) requestAnimationFrame(tick); }

async function create() {
  pause(); const my = (job = new AbortController()); $('make').hidden = true; $('prog').hidden = false; $('prog').value = 0; $('mstat').textContent = 'Skapar videon. Håll sidan öppen.';
  let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch { /* går bra ändå */ }
  try {
    const r = await make(P, D, mus() === 'none' ? null : await getSong(), (x) => { if (!my.signal.aborted) $('prog').value = x; }, my.signal);
    if (my.signal.aborted) return;
    const name = `${group.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'chattaret'}-${R.year}.${r.ext}`;
    result = new File([r.blob], name, { type: r.blob.type }); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(result); $('save').href = url; $('save').download = name;
    $('share').hidden = !(navigator.canShare && navigator.canShare({ files: [result] })); $('done').hidden = false;
    $('mstat').textContent = `Klar! ${(result.size / 1e6).toFixed(0)} MB.` + (r.ext === 'webm' ? ' Din webbläsare gjorde en webm-fil, som Instagram kan neka. Prova Chrome för mp4.' : '');
  } catch (e) { if (my.signal.aborted) return; console.warn(e); $('make').hidden = false; $('mstat').textContent = e.message === 'stöds-inte' ? 'Webbläsaren kan inte skapa video. Prova i Chrome.' : 'Videon blev inte klar. Stäng andra flikar och försök igen.'; }
  finally { lock?.release?.(); if (job === my) $('prog').hidden = true; }
}
$('file').onchange = async (e) => { await load([...e.target.files]); e.target.value = ''; };
for (const n of ['dragover', 'dragleave', 'drop']) addEventListener(n, (e) => { e.preventDefault(); $('drop').classList.toggle('over', n === 'dragover'); if (n === 'drop' && !$('start').hidden) load([...e.dataTransfer.files]); });
$('demo').onclick = async () => { const { demoFiles } = await import('./demo.js?v=7'); load(demoFiles(new Date().getMonth() < 2 ? new Date().getFullYear() - 1 : new Date().getFullYear())); };
$('restart').onclick = () => { pause(); job?.abort(); if (!$('edit').hidden && threads.length > 1) show('pick'); else { threads = []; th = R = null; have = null; hub?.loaded(null); show('start'); } };
// Som en story: tryck på sidorna för att bläddra, håll kvar för att pausa.
const now = () => Math.max(0, P.findLastIndex((c) => pos >= c.start));
function jump(i) { i = Math.max(0, Math.min(P.length - 1, i)); pos = P[i].start; paint(); if (playing) go(); else play(); }
let hold = 0, held = false;
for (const [id, d] of [['prev', -1], ['next', 1]]) {
  const b = $(id), up = () => { clearTimeout(hold); if (held && !playing) play(); };
  b.onpointerdown = () => { held = false; clearTimeout(hold); hold = setTimeout(() => { if (playing) { held = true; pause(); } }, 280); };
  b.onpointerup = b.onpointercancel = b.onpointerleave = up;
  b.oncontextmenu = (e) => e.preventDefault();
  b.onclick = () => { if (held) { held = false; return; } const i = now() + d; if (i < P.length) jump(i); };
}
addEventListener('keydown', (e) => { if ($('edit').hidden || /INPUT|SELECT/.test(e.target.tagName)) return; if (e.key === 'ArrowRight') $('next').click(); if (e.key === 'ArrowLeft') $('prev').click(); });
$('play').onclick = () => (playing ? pause() : play()); $('make').onclick = create;
const redo = (p = playing) => { pause(); changed(); if (p) play(); };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
for (const r of document.querySelectorAll('[name=mus]')) r.onchange = () => { $('own').hidden = r.value !== 'own'; redo(); };
$('songpick').onclick = () => $('song').click();
$('song').onchange = async (e) => {
  const f = e.target.files[0], my = ++loading; e.target.value = ''; if (!f) return;
  $('songinfo').textContent = 'Läser låten …';
  let b = null; try { b = await decode(f); } catch { /* fel format */ }
  if (my !== loading) return;
  if (!b?.length) { $('songinfo').textContent = 'Den filen går inte att spela. Prova en mp3, m4a eller wav.' + (own ? ' Den förra låten är kvar.' : ''); return; }
  own = b; ownId++; const max = Math.max(0, Math.floor(b.duration - 10)); $('from').max = max; $('from').value = 0; $('fromrow').hidden = !max; $('fromtext').textContent = 'Börja vid 0:00';
  $('songinfo').textContent = `${f.name} (${clock(b.duration)})`; $('songpick').textContent = 'Byt ljudfil'; redo();
};
$('from').oninput = (e) => ($('fromtext').textContent = `Börja vid ${clock(+e.target.value)}`);
$('from').onchange = () => { pause(); pos = 0; redo(true); };
$('gname').oninput = (e) => { group = e.target.value.trim(); changed(); }; $('year').onchange = (e) => setYear(e.target.value);
$('share').onclick = () => navigator.share({ files: [result] }).catch((e) => { if (e.name !== 'AbortError') $('mstat').textContent = 'Det gick inte att dela. Tryck på Spara i stället.'; });
document.addEventListener('visibilitychange', () => document.hidden && playing && pause());
Promise.all(['800 40px "Baloo 2"', '600 16px Inter'].map((f) => document.fonts.load(f, 'Åä1ł'))).then(paint);

// Sidan runt om byter mellan vanlig och MAX och skickar med filen, gruppen och året
globalThis.version = {
  stop: pause, get files() { return have; }, get at() { return $('edit').hidden ? null : { title: th.title, year: +$('year').value }; },
  async take(files, at) { if (files && files !== have) { pause(); job?.abort(); show('start'); await load(files); } if (!at || !threads.length || have !== files) return; const t = threads.find((x) => x.title === at.title); if (!t) return; if (t !== th || $('edit').hidden) open(t); if (yearsOf(t).some(([y]) => +y === at.year) && +$('year').value !== at.year) { $('year').value = at.year; setYear(at.year); } },
};
if (hub) { document.documentElement.classList.add('in'); hub.ready(globalThis.version); }
