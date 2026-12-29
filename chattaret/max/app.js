import { readFiles, whoami } from './data.js?v=6';
import { compute } from './stats.js?v=6';
import { phrases } from './phrases.js?v=6';
import V from './views.js?v=6';
import { h, panel, icon } from './panels.js?v=6';
import { still, can } from './paint.js?v=6';
import { shorten, num } from './fmt.js?v=6';
import { player } from './player.js?v=6';
import { sharer } from './share.js?v=6';
const $ = (id) => document.getElementById(id), DAYMS = 864e5;
const NAV = [['oversikt', 'Översikt', 'home'], ['wrapped', 'Wrapped', 'play'], ['dela', 'Dela', 'share'], ['classic', 'Classic Stats', 'table'], ['personer', 'Personer', 'person'], ['grupper', 'Grupper', 'group'], ['ord', 'Ord och emojis', 'smile'], ['samtal', 'Samtal och ton', 'talk'], ['kuriosa', 'Kuriosa', 'dice'], ['medier', 'Medier', 'image'], ['fame', 'Hall of Fame', 'trophy'], ['rekord', 'Rekord', 'crown'], ['citat', 'Citat', 'quote'], ['tidslinje', 'Tidslinje', 'calendar'], ['jamfor', 'Jämför', 'swap'], ['installningar', 'Inställ\u00adningar', 'gear']];
const ALIAS = 'Glada Grävlingen,Lömska Lodjuret,Trötta Tapiren,Hala Hajen,Busiga Bävern,Fina Fladdermusen,Sura Svanen,Kaxiga Kaninen,Modiga Musen,Pigga Pingvinen,Dansande Delfinen,Vilda Vesslan,Lata Lamadjuret,Rara Räven,Envisa Ekorren,Arga Alpackan,Coola Koalan,Nyfikna Näbbdjuret,Jäktade Jaguaren,Ystra Yaken,Uttråkade Ugglan,Oroliga Ostronet,Tappra Tranan,Heta Hamstern,Ivriga Igelkotten,Mystiska Mården,Sköna Sköldpaddan,Vresiga Vargen,Kloka Krokodilen,Bleka Björnen'.split(',');
let threads = [], cache = new Map(), memo = new Map(), shown = [], first = new Map(), alias = new Map(), tAlias = new Map(), scrubRe = null, play = null, rnd = 1;
const c = { year: 'alla', scope: 'alla', view: 'oversikt', person: null, me: '', lang: 'sv', anon: false, everyday: false, withMe: false, off: new Set(), cmp: { mode: 'ar', a: null, b: null } };
window.addEventListener('error', () => busy(false));

/* ---------- Namn ---------- */
function setNames() {
  c.names = [...new Set(threads.flatMap((t) => [...t.members]))].sort((a, b) => a.localeCompare(b, 'sv')); const one = (n) => n.split(/\s+/)[0], cnt = new Map(); for (const n of c.names) cnt.set(one(n), (cnt.get(one(n)) || 0) + 1);
  first = new Map(c.names.map((n) => [n, cnt.get(one(n)) > 1 ? n : one(n)])); const vol = new Map(); for (const t of threads) for (const p of t.members) vol.set(p, (vol.get(p) || 0) + t.msgs.length);
  alias = new Map(c.names.filter((n) => n !== c.me).sort((a, b) => vol.get(b) - vol.get(a)).map((n, i) => [n, ALIAS[i] || `Person ${i + 1}`])); alias.set(c.me, 'Jag'); let g = 0; tAlias = new Map(threads.map((t) => [t, t.group ? `Grupp ${++g}` : null]));
  const parts = new Map(); for (const n of c.names) for (const w of [n, ...n.split(/[\s._]+/)]) if (w.length > 2) parts.set(w.toLowerCase(), alias.get(n)); for (const t of threads) if (t.group && t.title.length > 2) parts.set(t.title.toLowerCase(), tAlias.get(t));
  c.parts = parts; const l = [...parts.keys()].sort((a, b) => b.length - a.length).slice(0, 4000).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); scrubRe = l.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${l.join('|')})(s?)(?![\\p{L}\\p{N}])`, 'giu') : null;
}
c.nm = (id) => (c.anon ? alias.get(id) || 'Någon' : first.get(id) || id); c.tt = (t) => (t.group ? (c.anon ? tAlias.get(t) : shorten(t.title, 40)) : c.nm([...t.members].find((p) => p !== c.me) || c.me));
c.scrub = (s) => (c.anon ? s.replace(/@[\p{L}\d._]+/gu, '@någon').replace(scrubRe || /$^/, (_, w, e) => c.parts.get(w.toLowerCase()) + e) : s); c.say = (m, n = 160) => shorten(c.scrub(m.text), n); c.seed = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
Object.defineProperty(c, 'hide', { get: () => (c.anon ? new Set([...c.parts.keys()]) : new Set()) });

/* ---------- Urval ---------- */
const inScope = () => (c.scope === 'alla' ? threads : c.scope === 'priv' ? threads.filter((t) => !t.group) : c.scope === 'grupp' ? threads.filter((t) => t.group) : [threads[+c.scope]]);
const stats = (from, to) => { const k = [c.scope, c.me, from, to].join('|'); if (!cache.has(k)) { if (cache.size > 5) cache.delete(cache.keys().next().value); cache.set(k, compute(inScope(), c.me, from, to)); } return cache.get(k); };
const lazy = (k, f) => { k = [c.scope, c.year, c.me, k].join('|'); if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
c.forYear = (y) => stats(+new Date(y, 0, 1), +new Date(y + 1, 0, 1)); c.ever = () => stats(-Infinity, Infinity);
Object.defineProperty(c, 'S', { get: () => (c.year === 'alla' ? c.ever() : c.forYear(c.year)) }); c.prev = () => (c.year !== 'alla' && c.years.includes(c.year - 1) ? c.forYear(c.year - 1) : null);
c.halves = () => lazy('halv', () => { const S = c.S, m = (S.first.t + S.last.t) / 2; return { a: compute(inScope(), c.me, S.from, m), b: compute(inScope(), c.me, m, S.to) }; });
c.phrases = () => lazy('fras', () => phrases(c.S.msgs, [], { minWho: 1, plain: true, max: 12 }));
c.insider = () => lazy('intern', () => { const S = c.S, seen = new Set(), l = S.chats.slice(0, 5).flatMap((x) => { const t = x.th, o = threads.filter((q) => q !== t).flatMap((q) => q.msgs.slice(-6000)); return o.length < 500 ? [] : phrases(t.msgs.filter((m) => m.t >= S.from && m.t < S.to), o, { max: 4 }).map((p) => ({ ...p, th: t })); }); return l.sort((a, b) => b.c - a.c).filter((x) => !seen.has(x.w) && seen.add(x.w)); });
Object.defineProperty(c, 'thread', { get: () => threads[+c.scope] || null }); Object.defineProperty(c, 'single', { get: () => !!threads[+c.scope] });
Object.defineProperty(c, 'scopeName', { get: () => ({ alla: 'alla chattar', priv: 'privata chattar', grupp: 'gruppchattar' })[c.scope] || c.tt(threads[+c.scope]) });

/* ---------- Sidan ---------- */
function busy(on) { $('busy').hidden = !on; }
const later = (f) => { busy(true); setTimeout(() => { try { f(); } finally { busy(false); } }, 40); };
function filters() {
  $('year').innerHTML = h`${c.years.map((y) => h`<option value="${y}">${y}</option>`)}<option value="alla">Hela historiken</option>`; const o = (t) => h`<option value="${threads.indexOf(t)}">${c.tt(t)}</option>`, pr = threads.filter((t) => !t.group), gr = threads.filter((t) => t.group);
  $('scope').innerHTML = h`<option value="alla">Alla chattar</option>${pr.length > 1 && gr.length > 0 && h`<option value="priv">Bara privata</option><option value="grupp">Bara grupper</option>`}${gr.length > 0 && h`<optgroup label="Grupper">${gr.map(o)}</optgroup>`}${pr.length > 0 && h`<optgroup label="Personer">${pr.map(o)}</optgroup>`}`; $('year').value = c.year; $('scope').value = c.scope;
}
function nav() {
  const b = ([id, t, i], cls = '') => h`<button type="button" class="${cls}" data-view="${id}" ${c.view === id ? 'aria-current=page' : ''}>${icon(i)}<span>${t}</span></button>`, main = ['oversikt', 'wrapped', 'fame', 'dela'];
  $('nav').innerHTML = h`${NAV.map((n) => b(n, main.includes(n[0]) ? 'main' : 'rest'))}<button type="button" class="more" id="more" aria-expanded="false" aria-controls="nav" ${main.includes(c.view) ? '' : 'data-on'}>${icon('more')}<span>Mer</span></button>`;
}
function render(top = true) {
  play?.stop(); play = null; nav(); const v = $('view'), S = c.S; v.className = 'v-' + c.view; const title = NAV.find((n) => n[0] === c.view)[1];
  if (!S.n && c.view !== 'installningar' && c.view !== 'jamfor') { shown = []; v.innerHTML = h`<h2>${title}</h2><section class="panel" style="--w:12"><p class="empty">Inga meddelanden här under ${c.year}. Välj en annan period eller chatt.</p></section>`; return; }
  if (c.view === 'dela') { play = sharer(v, c, threads); shown = []; } else if (c.view === 'wrapped') { play = player(v, c, title); shown = []; } else { shown = V[c.view](c).filter(Boolean); if (c.view === 'grupper' && !shown.length) shown = [{ title: 'Gruppchattar', kind: 'rank', data: [], none: 'Inga grupper i det här urvalet.', w: 12 }]; v.innerHTML = h`<h2>${title}</h2>${c.single && c.view === 'oversikt' && h`<p class="send"><button type="button" class="cta" data-view="dela">${icon('share')}Dela ${c.scopeName} ${c.year === 'alla' ? '' : c.year}</button></p>`}<div class="grid">${shown.map(panel)}</div>`; }
  if (top) scrollTo(0, 0);
}
function setScope(s) { c.scope = String(s); c.person = null; c.cmp.a = c.cmp.b = null; const t = c.thread; c.withMe = !!t; if (t && c.year !== 'alla' && !t.msgs.some((m) => m.y === c.year)) c.year = t.msgs[t.msgs.length - 1].y; filters(); }
const go = (view) => { if (view === c.view) return scrollTo(0, 0); c.view = view; $('nav').classList.remove('open'); later(() => { render(); $('view').focus({ preventScroll: true }); }); };
function reset() { cache.clear(); memo.clear(); setNames(); filters(); }

const ERR = { html: 'Filen är i HTML-format. Beställ en ny från Instagram och välj JSON.', tomt: 'Hittade inga meddelanden i filen. Kommer den från Instagram, kontrollera att Meddelanden var valt när du beställde den.', 'inte-whatsapp': 'Textfilen ser inte ut som en exporterad WhatsApp-chatt. Öppna gruppen i WhatsApp och välj Exportera chatt.', 'trasig-zip': 'Filen går inte att öppna. Den kan ha laddats ner halvvägs, så prova att ladda ner den igen.', 'låst-zip': 'Zip-filen är låst med lösenord. Packa upp den och välj message-filerna i stället.' };
let loading = false, have = null; const hub = parent !== window ? parent.chattaret : null;
async function load(files) {
  if (!files.length || loading) return; loading = true; $('status').textContent = 'Läser filen …';
  try { threads = await readFiles([...files], (w, x) => ($('status').textContent = `Läser ${w} … ${Math.round(x * 100)} %`)); } catch (e) { console.warn(e.name); $('status').textContent = ERR[e.message] || 'Något gick fel när filen lästes. Prova att välja den igen.'; loading = false; return; }
  $('status').textContent = 'Räknar …'; await new Promise((r) => setTimeout(r, 30)); loading = false;
  c.me = whoami(threads); const ys = new Set(); c.firstEver = Infinity; for (const t of threads) { c.firstEver = Math.min(c.firstEver, t.msgs[0].t); for (const m of t.msgs) ys.add(m.y); } c.years = [...ys].sort((a, b) => b - a);
  Object.assign(c, { year: c.years[0], scope: 'alla', view: 'oversikt', person: null, off: new Set(), cmp: { mode: 'ar', a: null, b: null } }); rnd = 1 + (Date.now() % 1e6); reset(); $('status').textContent = ''; $('start').hidden = true; have = files; hub?.loaded(files); if (threads.length > 1) pick(); else open(0);
}
function pick() {
  const row = (t) => h`<li><button type="button" data-open="${threads.indexOf(t)}"><b>${c.tt(t)}</b><span>${num(t.msgs.length)} ${t.msgs.length === 1 ? 'meddelande' : 'meddelanden'}</span></button></li>`, g = threads.filter((t) => t.group), p = threads.filter((t) => !t.group);
  $('pick').innerHTML = h`<h2>Vad vill du göra?</h2><button type="button" class="drop all" data-open="alla"><strong>Alla mina chattar</strong><span>Hela statistiken, bara för dig.</span></button>${g.length > 0 && h`<h3>En grupp att dela med medlemmarna</h3><ul>${g.map(row)}</ul>`}${p.length > 0 && h`<details ${g.length ? '' : 'open'}><summary>En chatt mellan två</summary><ul>${p.map(row)}</ul></details>`}`; $('pick').hidden = false; scrollTo(0, 0);
}
function open(s) { setScope(s); c.view = 'oversikt'; later(() => { render(); $('pick').hidden = true; $('app').hidden = $('filter').hidden = false; document.body.classList.add('on'); }); }
$('file').onchange = async (e) => { await load([...e.target.files]); e.target.value = ''; };
for (const n of ['dragover', 'dragleave', 'drop']) addEventListener(n, (e) => { e.preventDefault(); $('drop').classList.toggle('over', n === 'dragover'); if (n === 'drop' && !$('start').hidden) load([...e.dataTransfer.files]); });
$('demo').onclick = async () => { $('status').textContent = 'Hittar på ett konto …'; await new Promise((r) => setTimeout(r, 30)); const { demoFiles } = await import('./demo.js?v=6'); load(demoFiles()); };
$('filter').onsubmit = (e) => e.preventDefault();
$('year').onchange = (e) => { c.year = e.target.value === 'alla' ? 'alla' : +e.target.value; later(() => render(false)); }; $('scope').onchange = (e) => { setScope(e.target.value); later(() => render(false)); };
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.open) open(d.open); else if (d.scope) { setScope(d.scope); later(() => render()); } else if (d.view) go(d.view); else if (d.go) { c.person = d.go; if (c.view === 'personer') later(() => render(false)); else go('personer'); } else if (d.share) saver(shown[+d.share]);
  else if (d.cmp) { c.cmp = { mode: d.cmp, a: null, b: null }; later(() => render(false)); } else if (d.act === 'dice') render(false); else if (d.act === 'restart') { threads = []; have = null; hub?.loaded(null); reset(); $('app').hidden = $('filter').hidden = true; $('start').hidden = false; document.body.classList.remove('on'); $('view').innerHTML = ''; }
  else if (b.id === 'more') b.ariaExpanded = String($('nav').classList.toggle('open')); else if ('close' in d) $('saver').close();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('nav').classList.remove('open'); });
$('view').addEventListener('change', (e) => { const d = e.target.dataset; if (d.opt) { if (d.opt === 'en') c.lang = e.target.checked ? 'en' : 'sv'; else c[d.opt] = e.target.checked; if (d.opt === 'anon') filters(); } else if (d.set === 'me') { c.me = e.target.value; reset(); } else if (d.side) c.cmp[d.side] = c.cmp.mode === 'ar' ? +e.target.value : e.target.value; else return; const f = d.opt ? `[data-opt="${d.opt}"]` : d.side ? `[data-side="${d.side}"]` : '[data-set]'; later(() => { render(false); $('view').querySelector(f)?.focus({ preventScroll: true }); }); });

/* ---------- Spara en ruta som bild ---------- */
let pic = null, size = 1;
const sub = () => `${c.scopeName[0].toUpperCase()}${c.scopeName.slice(1)}, ${c.year === 'alla' ? 'hela historiken' : c.year}`;
function saver(p) { if (!p || !can(p.kind)) return; pic = { ...p, title: p.title || (p.kind === 'awards' ? p.data[0].name : 'I siffror'), sub: sub() }; still($('pic'), pic, 'Chattåret MAX'); $('pstat').textContent = ''; $('psend').hidden = !navigator.canShare?.({ files: [new File(['x'], 'x.png', { type: 'image/png' })] }); $('saver').showModal(); }
async function file() { const cv = document.createElement('canvas'); cv.width = 1080 * size; cv.height = 1920 * size; still(cv, pic, 'Chattåret MAX'); const b = await new Promise((r) => cv.toBlob(r, 'image/png')); cv.width = cv.height = 0; if (!b) throw new Error('bild'); return new File([b], `chattaret-max-${pic.title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bild'}${size > 1 ? '-4k' : ''}.png`, { type: 'image/png' }); }
export const keep = (f) => { const u = URL.createObjectURL(f); Object.assign(document.createElement('a'), { href: u, download: f.name }).click(); setTimeout(() => URL.revokeObjectURL(u), 6e4); };
for (const b of document.querySelectorAll('[data-size]')) b.onclick = () => { size = +b.dataset.size; for (const x of document.querySelectorAll('[data-size]')) x.ariaPressed = String(x === b); };
$('psave').onclick = async () => { try { keep(await file()); $('pstat').textContent = 'Bilden sparas bland dina hämtade filer.'; } catch { $('pstat').textContent = 'Det gick inte att göra bilden. Prova storleken Story.'; } };
$('psend').onclick = async () => { try { await navigator.share({ files: [await file()] }); } catch (e) { if (e.name !== 'AbortError') $('pstat').textContent = 'Det gick inte att dela. Tryck på Spara i stället.'; } };
$('saver').onclick = (e) => { if (e.target === $('saver')) $('saver').close(); };
document.querySelector('.waves').innerHTML = Array.from({ length: 12 }, (_, i) => { let d = 'M0 '; for (let x = 0; x <= 1200; x += 40) d += `${x ? 'L' + x + ' ' : ''}${(170 + Math.sin(x * 0.006 + i * 0.14) * (45 + i * 4) + Math.sin(x * 0.013 + i * 0.1) * 18).toFixed(1)} `; return `<path d="${d}" stroke="hsl(${200 + i * 15} 100% 62%)" opacity="${(0.5 - i * 0.025).toFixed(2)}"/>`; }).join('');
Promise.all(['800 40px "Baloo 2"', '600 16px Inter'].map((f) => document.fonts.load(f, 'Åä1ł')));

// Sidan runt om byter mellan vanlig och MAX och skickar med filen, gruppen och året
globalThis.version = {
  stop: () => { if (play && c.view === 'wrapped') later(() => render(false)); }, get files() { return have; }, get at() { return !$('app').hidden && c.thread ? { title: c.thread.title, year: c.year } : null; },
  async take(files, at) {
    if (files && files !== have) { play?.stop(); play = null; $('app').hidden = $('filter').hidden = $('pick').hidden = true; $('start').hidden = false; document.body.classList.remove('on'); await load(files); }
    if (!at || !threads.length || have !== files) return; const i = threads.findIndex((t) => t.title === at.title); if (i < 0 || (!$('app').hidden && +c.scope === i && c.year === at.year)) return;
    if (threads[i].msgs.some((m) => m.y === at.year)) c.year = at.year; if ($('app').hidden) open(i); else { setScope(i); later(() => render()); }
  },
};
if (hub) { document.documentElement.classList.add('in'); hub.ready(globalThis.version); }
