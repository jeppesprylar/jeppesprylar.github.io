import { NIVA, LOCKELSE, SMUGET, SANNING, GOR, GISSA, DUELL, FORBUD, MAKT, TJANST, FINAL, EFTERAT } from './kort.js';
import * as st from './stamning.js';

const $ = id => document.getElementById(id), scen = $('scen'), ark = $('ark'), svart = $('svart');
const KEY = 'imma.v1';
const tom = () => ({ ok: false, namn: [], svar: [{}, {}], hemlig: [{}, {}], extra: [], sparad: null, egna: [], n: {}, minne: {}, val: { ljud: true, vib: true, rost: false }, setup: null, g: null });
let S = tom();
try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* börja om */ }
const spara = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* privat läge */ } };
Object.assign(st.val, S.val);

function h(tag, p, ...barn) {
  const [t, ...k] = tag.split('.'), e = document.createElement(t); if (k.length) e.className = k.join(' '); if (t === 'button') e.type = 'button';
  for (const [n, v] of Object.entries(p || {})) if (v !== undefined && v !== false && v !== null) n.startsWith('on') ? e.addEventListener(n.slice(2), v) : n in e && n !== 'list' ? e[n] = v : e.setAttribute(n, v);
  e.append(...barn.flat().filter(x => x !== null && x !== undefined && x !== false)); return e;
}
const knapp = (t, f, k = '') => h('button.knapp' + k, { onclick: f }, t), tomknapp = (t, f) => knapp(t, f, '.tom'), lank = (t, f) => h('button.lank', { onclick: f }, t);
const fyll = () => h('div.fyll'), slump = a => a[Math.random() * a.length | 0], blanda = a => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
let stopp = null; // städar en pågående timer
function visa(...barn) { stopp?.(); stopp = null; st.tyst(); scen.replaceChildren(h('div.in', {}, ...barn)); scen.scrollTop = 0; topp(); }
function topp() { const g = S.g; $('topp').hidden = !g; st.niva(g ? g.niva : 1); st.varme(g ? Math.min(1, g.hetta / 100) * .75 + g.niva / 24 : .1); if (g) $('niva').textContent = g.slut ? (g.slut.i < g.slut.steg.length ? 'Finalen' : 'Efteråt') : NIVA[g.niva].namn; }
const gen = n => /[sxz]$/i.test(n) ? n : n + 's';
const fmt = (t, a, x = '') => t.replace(/@(as|bs|a|b|x)(?![a-zåäö])/g, (_, k) => ({ a: S.namn[a], b: S.namn[1 - a], as: gen(S.namn[a]), bs: gen(S.namn[1 - a]), x })[k]);
// Dra det som har visats minst gånger, så att inget upprepas i onödan.
function dra(pool, id) { if (!pool.length) return null; const m = Math.min(...pool.map(k => S.n[id(k)] || 0)), v = slump(pool.filter(k => (S.n[id(k)] || 0) === m)); S.n[id(v)] = m + 1; return v; }

/* ---------- Start ---------- */
function start() {
  if (!S.ok) return visa(fyll(), h('h1.titel', {}, 'Imma'), h('p', {}, 'Ett spel för två, om det ni tänker på när ni är tysta.'), fyll(),
    h('p.svag.liten', {}, 'Ni är båda över 18 och vill det här. Säger någon ”stopp” så stannar ni, vad kortet än säger.'),
    knapp('Vi är med', () => { st.vackLjud(); S.ok = true; spara(); start(); }));
  if (S.g) return visa(fyll(), h('h1', {}, 'Ni är inte klara med varandra.'), h('p.svag', {}, S.g.slut ? 'Finalen väntar.' : `Senast var ni på ”${NIVA[S.g.niva].namn}”.`), fyll(),
    knapp('Fortsätt', () => { st.vackLjud(); fortsatt(); }), tomknapp('Avsluta den kvällen', () => { S.g = null; spara(); start(); }));
  if (S.setup) return steg();
  if (S.sparad) return visa(fyll(), h('h1.titel', {}, 'Imma'), h('p', {}, `Välkomna tillbaka, ${S.namn[0]} och ${S.namn[1]}.`), fyll(),
    knapp('Ny kväll, samma svar', () => { st.vackLjud(); S.setup = { steg: [['tak', 0], ['tak', 1]], i: 0, tak: [] }; spara(); steg(); }),
    tomknapp('Ny kväll, svara om', () => { st.vackLjud(); nySvar(); }), h('div.rad', {}, lank('Egna kort', egna), lank('Inställningar', () => meny())));
  namn();
}
function namn() {
  const f = [0, 1].map(i => h('input.falt', { value: S.namn[i] || '', maxLength: 14, autocomplete: 'off', placeholder: i ? 'Den andra' : 'Den ena', 'aria-label': i ? 'Den andras namn' : 'Den enas namn', oninput: () => { k.disabled = !ok(); } }));
  const ok = () => f.every(x => x.value.trim()) && f[0].value.trim() !== f[1].value.trim();
  const k = knapp('Fortsätt', () => { S.namn = f.map(x => x.value.trim()); nySvar(); }); k.disabled = !ok();
  visa(h('h1', {}, 'Vilka är ni ikväll?'), h('p.svag', {}, 'Riktiga namn eller påhittade. Inget lämnar den här mobilen.'), ...f, fyll(), k);
}

/* ---------- Hemliga svar ---------- */
function nySvar() {
  const ids = blanda(LOCKELSE.map(l => l.id)), hall = ids.splice(0, 3);
  S.svar = [{}, {}]; S.hemlig = [{}, {}]; S.extra = []; S.sparad = null;
  S.setup = { steg: [['svar', 0], ['smyg', 0], ['svar', 1], ['smyg', 1], ['tak', 1], ['svar', 0, 1], ['tak', 0]], i: 0, tak: [], hall, ett: ids };
  // Den första svarar i två omgångar, så att en insmugen fråga inte sticker ut.
  spara(); steg();
}
let hos = -1; // vem som har mobilen just nu
function steg() {
  const u = S.setup, s = u.steg[u.i]; if (!s) return svarKlart();
  if (hos !== s[1]) return overlamna(s[1], () => { hos = s[1]; steg(); }, u.i === 0 && s[0] === 'svar');
  if (s[0] === 'svar') svara(s[1], !!s[2]); else if (s[0] === 'smyg') smyg(s[1]); else tak(s[1]);
}
const nasta = () => { S.setup.i++; spara(); steg(); };
function overlamna(vem, klar, forsta) {
  visa(fyll(), h('h1', {}, forsta ? `${S.namn[vem]}, du börjar.` : `Ge mobilen till ${S.namn[vem]}.`),
    h('p.svag', {}, forsta ? `Nu får du frågor som ingen brukar ställa. Svara som om ingen såg. ${S.namn[1 - vem]} ser inget.` : `${S.namn[1 - vem]}, titta bort. Det här vill du inte veta. Inte än.`), fyll(), knapp(`Jag är ${S.namn[vem]}`, klar));
}
function svara(vem, runda2) {
  const u = S.setup, extra = S.extra.filter(x => x.av !== vem), alla = runda2 ? [...u.hall, ...extra.map(x => x.id)] : vem === 0 ? u.ett : [...LOCKELSE.map(l => l.id), ...extra.map(x => x.id)];
  // Fast ordning per person, från mildare till hetare, med insmugna frågor blandade i mitten.
  const tal = s => [...s + S.namn[vem]].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), hetta = id => LOCKELSE.find(x => x.id === id)?.h ?? 3, ordning = [...alla].sort((a, b) => hetta(a) - hetta(b) || tal(a) - tal(b));
  const kvar = ordning.filter(id => !S.svar[vem][id]), id = kvar[0]; if (!id) return nasta();
  const l = LOCKELSE.find(x => x.id === id) || { s: S.extra.find(x => x.id === id).text }, svar = {}, nr = ordning.length - kvar.length + 1;
  const vidare = knapp('Nästa', () => { S.svar[vem][id] = svar; if (hem.getAttribute('aria-checked') === 'true') S.hemlig[vem][id] = 1; spara(); svara(vem, runda2); }); vidare.disabled = true;
  const falt = l.s ? ['s'] : ['g', 'r'];
  const hem = h('button.kryss', { role: 'switch', 'aria-checked': 'false', onclick: () => hem.setAttribute('aria-checked', hem.getAttribute('aria-checked') !== 'true') }, h('i'), h('span', {}, 'Det här har vi aldrig pratat om'));
  hem.style.visibility = 'hidden';
  const fraga = f => { const b = [['Nej', 0], ['Nyfiken', 1], ['Ja', 2]].map(([t, v]) => h('button', { role: 'radio', 'aria-checked': 'false', onclick: () => { svar[f] = v; b.forEach((x, i) => x.setAttribute('aria-checked', i === v)); vidare.disabled = falt.some(y => svar[y] === undefined); const lockar = Object.values(svar).some(y => y > 0); hem.style.visibility = lockar ? '' : 'hidden'; if (!lockar) hem.setAttribute('aria-checked', 'false'); } }, t));
    return h('div.fraga', {}, h('p', {}, l[f]), h('div.tre', { role: 'radiogroup', 'aria-label': l[f] }, b)); };
  visa(h('p.svag.liten', {}, `${S.namn[vem]}, fråga ${nr} av ${ordning.length}`), fyll(), ...falt.map(fraga), hem, fyll(),
    nr === 1 && h('p.svag.liten', {}, 'Bara det ni båda lockas av kommer fram, även att ni aldrig har pratat om det. Resten stannar hos dig.'), vidare);
}
function smyg(vem) {
  const p = S.namn[1 - vem], f = h('textarea', { maxLength: 90, 'aria-label': 'Din egen fråga', placeholder: 'Till exempel: Bli väckt mitt i natten' });
  visa(h('h1', {}, 'Vad tänker du på som inte fanns med?'), h('p.svag', {}, `Skriv det. ${p} får det som en fråga bland de andra. Blir svaret nej nämns det aldrig mer.`), f,
    h('p.svag.liten', {}, 'Håll det kort, som de andra frågorna, så märks det inte att det kom från dig.'), fyll(),
    knapp('Lägg det bland de andra', () => { const t = f.value.trim(); if (!t) return f.focus(); const id = 'x' + Math.random().toString(36).slice(2, 8); S.extra.push({ id, text: t, av: vem }); S.svar[vem][id] = { s: 2 }; nasta(); }), tomknapp('Det behåller jag för mig själv', nasta));
}
function tak(vem) {
  visa(h('h1', {}, 'Hur långt vill du gå ikväll?'), h('p.svag', {}, 'Välj det som känns rätt i kroppen just nu. Den lägsta nivån av era två gäller.'),
    h('div', {}, [6, 5, 4, 3, 2].map(n => h('button.val', { onclick: () => { S.setup.tak[vem] = n; nasta(); } }, h('b', {}, NIVA[n].namn), h('span', {}, NIVA[n].rad)))));
}
function par() { // allt ni har gemensamt
  const ut = [], [a, b] = S.svar;
  for (const l of [...LOCKELSE, ...S.extra.map(x => ({ id: x.id, h: 3, namn: x.text, s: x.text, text: x.text, kort: SMUGET }))]) {
    const p = a[l.id], q = b[l.id]; if (!p || !q) continue; const vem = [];
    if (l.s) { if (p.s && q.s) vem.push(0, 1); } else { if (p.g && q.r) vem.push(0); if (q.g && p.r) vem.push(1); }
    if (vem.length) ut.push({ l, vem, mjuk: [p, q].some(o => Math.max(...Object.values(o)) === 1), hemlig: !!(S.hemlig[0][l.id] || S.hemlig[1][l.id]) });
  }
  return ut;
}
function svarKlart() {
  const max = Math.min(...S.setup.tak), n = par().length; S.setup = null; S.sparad = 1; hos = -1; spara();
  const val = [1, 2, 3].filter(x => x <= max);
  visa(fyll(), h('h1', {}, n ? `Ni har ${n} ${n === 1 ? 'hemlighet' : 'hemligheter'} gemensamt.` : 'Era svar är sparade.'), h('p', {}, n ? 'De kommer fram när ni är varma nog. Inte förr.' : 'Ikväll får ni leta er fram till varandra på vägen.'), fyll(),
    h('p.svag', {}, 'Var vill ni börja?'), h('div', {}, val.map(x => h('button.val', { onclick: () => nyKvall(x, max) }, h('b', {}, NIVA[x].namn), h('span', {}, NIVA[x].rad)))));
}

/* ---------- Kvällen ---------- */
function nyKvall(niva, max) {
  S.g = { niva, max, hetta: 0, tur: Math.random() * 2 | 0, forbud: [], skuld: [0, 0], mott: {}, fas: {}, sedan: 2, antal: 0, slut: null, forra: '', start: Date.now() }; spara(); regler(() => tur());
}
function regler(klar) {
  visa(h('h1', {}, 'Innan ni rör varandra'), h('ul.lista', {}, ['Sanning, Gör eller Chansa. Ni turas om.', 'Varje kort gör er varmare. När det inte går att hålla emot längre väljer ni tillsammans om ni går vidare.', 'Det som är förbjudet kommer ni att vilja ha mest. Den som faller blir skyldig en tjänst, och den krävs in när det är som hetast.', 'Passa när du vill. Ingen frågar varför.', 'Säger någon ”stopp” så stannar ni. Pausknappen uppe till höger släcker skärmen.'].map(x => h('li', {}, x))), fyll(), knapp('Kom närmare', klar));
}
const fortsatt = () => S.g.slut ? final() : tur();
const ny = () => par().filter(p => !S.g.mott[p.l.id] && p.l.h <= S.g.niva);
const vackta = () => par().filter(p => S.g.mott[p.l.id] === 'ja' && (S.g.fas[p.l.id] || 0) < 3);
function lockKort(typ, extra = 0) { // nästa steg i en väckt hemlighet
  const g = S.g, m = Math.min(g.max, g.niva + extra), k = vackta().filter(p => { const f = g.fas[p.l.id] || 0; return Math.min(6, p.l.h + f) <= m && (typ === 'alla' || (typ === 't') === (f === 0)); });
  if (!k.length) return null; const p = slump(k), f = g.fas[p.l.id] || 0, a = p.vem.includes(g.tur) ? g.tur : p.vem[0];
  return { ...p.l.kort[f], a, lock: p.l, not: [f && p.mjuk && 'Ta det långsamt den här gången.', f && p.l.not].filter(Boolean).join(' '), rubrik: p.l.namn };
}
function eget(typ) { const k = dra(S.egna.filter(e => e.typ === typ && e.niva <= S.g.niva && e.niva >= S.g.niva - 1), e => e.id); return k && { x: k.x, a: S.g.tur, t: k.t || 0, rubrik: 'Ert eget kort' }; }
function tur() {
  const g = S.g; spara();
  const slapp = g.forbud.filter(f => f.till <= g.niva); if (slapp.length) { g.forbud = g.forbud.filter(f => f.till > g.niva); return visa(fyll(), h('p.svag', {}, 'Förbudet är hävt'), h('h1', {}, slapp.map(f => fmt(f.x, f.a)).join('. ') + '.'), h('p', {}, 'Ta igen allt ni inte fick.'), fyll(), knapp('Äntligen', tur)); }
  if (g.hetta >= 100) return troskel();
  const n = ny(); if (n.length && g.sedan >= 3) return avsloja(slump(n));
  const val = (t, s, f) => h('button.val', { onclick: f }, h('b', {}, t), h('span', {}, s));
  visa(fyll(), h('h1', {}, `${S.namn[g.tur]}, din tur.`), fyll(),
    h('div', {}, val('Sanning', 'Säg det du brukar svälja', () => sanning()), val('Gör', 'Låt kroppen svara', () => gor()), val('Chansa', 'En hemlighet, en duell, eller något från nivån över', () => chansa())), brickor());
}
function brickor() {
  const g = S.g, b = g.forbud.map(f => h('button.bricka', { onclick: () => brutet(f) }, h('em', {}, 'Förbjudet: '), fmt(f.x, f.a)));
  [0, 1].forEach(i => { if (g.skuld[i]) b.push(h('button.bricka', { onclick: () => losIn(i, tur) }, `${S.namn[i]} är skyldig ${S.namn[1 - i]} `, h('em', {}, g.skuld[i] === 1 ? 'en tjänst' : `${g.skuld[i]} tjänster`))); });
  return b.length ? h('div.brickor', {}, b) : null;
}
function brutet(f) {
  visa(fyll(), h('p.svag', {}, fmt(f.x, f.a)), h('h1', {}, 'Vem kunde inte hålla sig?'), fyll(), ...[0, 1].map(i => knapp(S.namn[i], () => { S.g.skuld[i]++; st.klang(); spara(); skuldsatt(i); })), lank('Ingen, tillbaka', tur));
}
function skuldsatt(i, sen = tur, rad = '') { visa(fyll(), rad && h('p', {}, rad), h('h1', {}, `${S.namn[i]} är nu skyldig ${S.namn[1 - i]} en tjänst.`), h('p.svag', {}, S.g.niva >= Math.min(5, S.g.max) ? 'Den kan lösas in när som helst.' : 'Den blir dyrare ju varmare det blir.'), fyll(), knapp('Fortsätt', sen)); }
function losIn(i, sen) {
  const g = S.g, tid = Math.min(5, g.max);
  if (g.niva < tid) return visa(fyll(), h('h1', {}, 'Inte än.'), h('p', {}, `${S.namn[1 - i]} får lösa in skulden när ni når ”${NIVA[tid].namn}”. Låt ${S.namn[i]} oroa sig lite till.`), fyll(), knapp('Vi väntar', sen));
  const pool = TJANST.filter(t => t.h <= g.niva), v = blanda(pool).sort((a, b) => b.h - a.h).slice(0, 5), tre = blanda(v).slice(0, 3);
  visa(fyll(), h('h1', {}, `${S.namn[1 - i]}, välj din betalning.`), h('p.svag', {}, `${S.namn[i]} får alltid säga nej. Välj då något annat.`), h('div', {}, tre.map(t => h('button.val', { onclick: () => { g.skuld[i]--; spara(); kort({ x: t.x, a: 1 - i, rubrik: `${S.namn[i]} betalar` }, { klar: sen, passa: sen, utanHetta: true }); } }, h('b', {}, t.x)))), fyll(), lank('Spara den till senare', sen));
}
const sanning = () => kort(lockKort('t') || (Math.random() < .35 && eget('t')) || { x: dra(SANNING[S.g.niva].map(x => ({ x })), k => k.x).x, a: S.g.tur });
const gor = () => kort((Math.random() < .5 && lockKort('d')) || (Math.random() < .35 && eget('d')) || { ...dra(GOR[S.g.niva], k => k.x), a: S.g.tur });
function chansa() {
  const g = S.g, v = [['gissa', 3], ['duell', 2]];
  if (g.forbud.length < 2 && FORBUD.some(f => f.h <= g.niva && f.till > g.niva && f.till <= g.max + 1 && !g.forbud.some(x => x.x === f.x))) v.push(['forbud', 3]);
  if (g.niva >= 4) v.push(['makt', 4]); if (ny().length) v.push(['hemlighet', 3]); const over = lockKort('alla', 1); if (over) v.push(['over', 5]);
  const p = v.filter(x => x[0] !== g.forra), vad = slump(p.flatMap(([n, k]) => Array(k).fill(n))); g.forra = vad;
  if (vad === 'gissa') gissa(); else if (vad === 'duell') duell(); else if (vad === 'forbud') forbud(); else if (vad === 'makt') makt(); else if (vad === 'over') kort(over); else avsloja(slump(ny()), true);
}
function klarMedKort(poang = 1) { const g = S.g; g.antal++; g.sedan++; g.hetta = Math.min(100, g.hetta + [0, 17, 17, 17, 20, 25, 25][g.niva] * poang); g.tur = 1 - g.tur; tur(); }

/* Ett kort: imma eller håll in, sedan text, eventuell timer, klart eller passa. */
function kort(k, o = {}) {
  const g = S.g, text = fmt(k.x, k.a, k.lock?.text || '');
  const klar = () => { if (k.lock) g.fas[k.lock.id] = (g.fas[k.lock.id] || 0) + 1; o.klar ? o.klar() : klarMedKort(); };
  const passa = () => { if (k.lock) g.mott[k.lock.id] = 'sen'; if (o.passa) return o.passa(); g.tur = 1 - g.tur; tur(); };
  const ruta = h('div.kort.dolt' + (text.length > 125 ? '.lang' : ''), {}, k.rubrik && h('p.svag', {}, k.rubrik), h('p.text', { tabIndex: -1 }, text), k.not && h('p.svag.liten', {}, k.not));
  const under = h('div.in', { style: 'animation:none;display:flex;flex-direction:column;gap:10px' });
  const fram = () => {
    ruta.classList.remove('dolt'); if (st.val.rost) st.las(text);
    under.replaceChildren(...(k.t ? [knapp(k.dold ? 'Starta hemlig tid' : `Starta ${tidText(k.t)}`, () => timer(k, text, klar)), h('div.rad', {}, tomknapp('Passa', passa), tomknapp('Klart ändå', klar))] : [knapp('Klart', klar), tomknapp('Passa', passa)]), ...(st.rost() ? [lank('Läs upp', () => st.las(text))] : []));
  };
  visa(ruta, under);
  if (o.oppet) return fram();
  let bort;
  if (g.niva >= 5) {
    let t = 0; const hall = h('button.hall', { 'aria-label': 'Håll in för att visa kortet' }, 'Håll kvar'); ruta.append(hall);
    bort = () => { clearTimeout(t); hall.remove(); fram(); };
    const slapp = () => { clearTimeout(t); hall.style.transition = 'opacity .3s'; hall.style.opacity = 1; ruta.classList.add('dolt'); };
    hall.onpointerdown = e => { hall.setPointerCapture(e.pointerId); ruta.classList.remove('dolt'); hall.style.transition = 'opacity 1.1s ease-in'; hall.style.opacity = 0; st.vibrera(20); t = setTimeout(bort, 1150); };
    hall.onpointerup = hall.onpointercancel = slapp; hall.oncontextmenu = e => e.preventDefault(); hall.onclick = e => { if (e.detail === 0) bort(); };
  } else { bort = st.duk(ruta, fram); const c = ruta.querySelector('canvas'); c.addEventListener('pointerdown', () => ruta.classList.remove('dolt'), { once: true }); }
  under.append(lank('Visa kortet', bort));
}
const tidText = s => s % 60 ? s > 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} sekunder` : s === 60 ? '1 minut' : `${s / 60} minuter`;
let pausad = false;
function timer(k, text, klar, knappText = 'Klart i förtid') {
  let kvar = (k.dold ? k.t * (.65 + Math.random() * .7) : k.t) * 1000; const hel = kvar; let sist = performance.now(), slag = 0, las;
  const siffra = h('span', {}, ''), hj = h('div.hjarta', { role: 'timer' }, siffra);
  visa(fyll(), hj, h('p.stor', { style: text.length > 90 ? 'font-size:27px;line-height:1.2' : 'font-size:33px;line-height:1.15' }, text), k.dold && h('p.svag', {}, 'Sluta inte förrän ni hör mig.'), fyll(), tomknapp(knappText, () => klar()));
  const vaken = () => navigator.wakeLock?.request('screen').then(l => { if (id) las = l; else l.release(); }).catch(() => {});
  const id = { v: setInterval(() => {
    const nu = performance.now(); if (pausad) { sist = nu; return; } kvar -= nu - sist; sist = nu;
    if (!k.dold) { const s = Math.max(0, Math.ceil(kvar / 1000)); siffra.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
    if (nu > slag) { slag = nu + 1150 - 600 * (1 - kvar / hel); st.slag(); hj.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' }); }
    if (kvar <= 0) { st.klang(); stopp?.(); stopp = null; siffra.textContent = 'Nu'; scen.querySelector('.knapp').replaceWith(knapp('Vidare', () => klar())); }
  }, 100) };
  vaken(); stopp = () => { clearInterval(id.v); las?.release().catch(() => {}); };
}

/* ---------- Händelser ---------- */
function avsloja(p, chans) {
  const g = S.g; g.sedan = 0; const id = p.l.id; g.mott[id] = 'sen';
  const rubrik = p.hemlig ? 'Ni har tänkt på samma sak. Ingen har sagt det högt.' : 'Ni har tänkt på samma sak.';
  const vad = p.l.s ? p.l.s : p.vem.length === 2 ? `${p.l.g}. Och tvärtom.` : `${S.namn[p.vem[0]]}: ”${p.l.g}.” ${S.namn[1 - p.vem[0]]}: ”${p.l.r}.”`;
  const under = h('div', { style: 'display:flex;flex-direction:column;gap:10px' }), ruta = h('div.kort.dolt', {}, h('p.svag', {}, 'Det lockar er båda'), h('p.text', {}, p.l.text || p.l.namn), !p.l.text && h('p.svag', {}, vad));
  const vag = v => { g.mott[id] = v; S.minne[id] ??= { namn: p.l.namn, v: '' }; chans ? klarMedKort(.6) : tur(); };
  const fram = () => { ruta.classList.remove('dolt'); st.klang(); under.replaceChildren(knapp('Visa oss mer', () => vag('ja')), tomknapp('Inte ikväll', () => vag('sen'))); };
  visa(h('h2', {}, rubrik), ruta, under);
  const bort = st.duk(ruta, fram); ruta.querySelector('canvas').addEventListener('pointerdown', () => ruta.classList.remove('dolt'), { once: true }); under.append(lank('Visa hemligheten', bort));
}
function gissa() {
  const g = S.g, a = g.tur, b = 1 - a, k = dra(GISSA.filter(x => x.h <= g.niva && x.h >= g.niva - 2), x => x.q), lista = f => h('div', {}, k.o.map((o, i) => h('button.val', { onclick: () => f(i) }, h('b', {}, o))));
  visa(h('p.svag', {}, `${S.namn[a]}, svara ärligt. ${S.namn[b]}, titta bort.`), h('h1', {}, k.q), fyll(), lista(ratt => overlamna(b, () =>
    visa(h('p.svag', {}, `Vad svarade ${S.namn[a]}?`), h('h1', {}, k.q), fyll(), lista(i => {
      const tr = i === ratt; if (tr) g.skuld[a]++; else g.skuld[b]++; st.klang();
      visa(fyll(), h('p.svag', {}, `${gen(S.namn[a])} svar`), h('h1', {}, k.o[ratt]), h('p', {}, tr ? `${S.namn[b]} läser dig som en öppen bok. ${S.namn[a]} är skyldig en tjänst.` : `${S.namn[b]} trodde ”${k.o[i]}” och är skyldig en tjänst.`), h('p', {}, `${S.namn[a]}, berätta varför. Eller visa.`), fyll(), knapp('Fortsätt', () => klarMedKort()), tomknapp('Passa skulden', () => { g.skuld[tr ? a : b]--; klarMedKort(); }));
    })))));
}
function duell() {
  const g = S.g, k = dra(DUELL.filter(x => x.h <= g.niva && x.h >= g.niva - 2), x => x.x);
  kort({ x: k.x, a: g.tur, rubrik: 'Duell' }, { klar: () => visa(fyll(), h('h1', {}, 'Vem föll först?'), fyll(), ...[0, 1].map(i => knapp(S.namn[i], () => { g.skuld[i]++; st.klang(); skuldsatt(i, () => klarMedKort()); })), lank('Oavgjort', () => klarMedKort())) });
}
function forbud() {
  const g = S.g, k = dra(FORBUD.filter(f => f.h <= g.niva && f.till > g.niva && f.till <= g.max + 1 && !g.forbud.some(x => x.x === f.x)), x => x.x), a = g.tur;
  kort({ x: k.x + '.', a, rubrik: 'Nytt förbud', not: `Gäller ${k.till <= g.max ? `tills ni når ”${NIVA[k.till].namn}”` : 'ända till finalen'}. Den som bryter det blir skyldig en tjänst.` }, { klar: () => { g.forbud.push({ x: k.x, till: k.till, a }); klarMedKort(); } });
}
function makt(varv = 0) {
  const g = S.g, a = varv ? 1 - g.tur : g.tur, tre = blanda(MAKT[g.niva]).slice(0, 3), vidare = () => varv ? klarMedKort(1.4) : makt(1);
  visa(h('p.svag', {}, varv ? 'Rollerna är ombytta' : 'Maktkort'), h('h1', {}, `${S.namn[a]} bestämmer i två minuter.`), h('p.svag', {}, `Välj en order och säg den högt. ${S.namn[1 - a]} lyder, eller säger stopp.`), fyll(),
    h('div', {}, tre.map(x => h('button.val', { onclick: () => timer({ t: 120 }, x, vidare, 'Avsluta ordern') }, h('b', { style: 'font-size:27px' }, x)))), lank('Passa', vidare));
}
/* Båda håller ett finger på skärmen samtidigt. */
function troskel() {
  const g = S.g, sista = g.niva >= g.max, nere = [false, false]; let t = 0;
  const ok = () => { st.klang(); if (sista) return byggFinal(); g.niva++; g.hetta = 0; spara(); visa(fyll(), h('h1', { style: 'font-size:clamp(56px,17vw,84px)' }, NIVA[g.niva].namn), h('p', {}, NIVA[g.niva].rad), fyll(), knapp('Kom', tur)); };
  const satt = (i, v) => { if (nere[i] === v) return; nere[i] = v; b[i].classList.toggle('nere', v); b[i].setAttribute('aria-pressed', v); clearInterval(t); if (nere[0] && nere[1]) { let n = 0; st.slag(); t = setInterval(() => { st.slag(); if (++n >= 3) { clearInterval(t); ok(); } }, 700); } };
  const b = [0, 1].map(i => h('button', { 'aria-pressed': 'false', onpointerdown: e => { if (e.pointerType === 'mouse') return satt(i, !nere[i]); e.currentTarget.setPointerCapture(e.pointerId); satt(i, true); }, onpointerup: e => e.pointerType !== 'mouse' && satt(i, false), onpointercancel: () => satt(i, false), oncontextmenu: e => e.preventDefault(), onclick: e => { if (e.detail === 0) satt(i, !nere[i]); } }, S.namn[i]));
  visa(h('h1', {}, sista ? 'Redo för finalen?' : `Vill ni vidare till ”${NIVA[g.niva + 1].namn}”?`), h('p.svag', {}, 'Lägg varsitt finger här och håll kvar. Den som vill vänta släpper.'), h('div.tum', {}, b), tomknapp('Vi dröjer oss kvar', () => { g.hetta = 45; tur(); }));
  stopp = () => clearInterval(t);
}

/* ---------- Final och efteråt ---------- */
function byggFinal() {
  const g = S.g, s = [], a = g.tur;
  if (g.forbud.length) s.push({ x: 'Alla förbud är hävda. Gör genast det ni inte fick.', a, t: 90 });
  for (const p of blanda(par().filter(p => g.mott[p.l.id] === 'ja' && (g.fas[p.l.id] || 0) >= 1 && p.l.h + 1 <= g.max)).slice(0, 2)) { const f = p.l.h + 2 <= g.max ? 2 : 1; s.push({ ...p.l.kort[f], a: p.vem.includes(a) ? a : p.vem[0], rubrik: p.l.namn, not: p.l.not, lock: p.l }); }
  if (s.length < 3) s.push({ ...dra(GOR[g.max], k => k.x), a: 1 - a });
  s.push('skuld', { ...FINAL[g.max], a, rubrik: 'Sista kortet' });
  g.forbud = []; g.slut = { steg: s, i: 0 }; g.hetta = 100; spara(); final();
}
function final() {
  const g = S.g, k = g.slut.steg[g.slut.i], vidare = () => { g.slut.i++; spara(); final(); };
  if (!k) return efterat();
  if (k === 'skuld') { const i = g.skuld.findIndex(x => x > 0); if (i < 0) return vidare(); g.skuld[i] = 1; return losIn(i, () => { if (g.skuld[i]) g.skuld[i] = 0; spara(); final(); }); }
  kort(k, { klar: vidare, passa: vidare });
}
function efterat(i = 0, lista = [EFTERAT[0], EFTERAT[1], ...blanda(EFTERAT.slice(2, 4)), EFTERAT[4], EFTERAT[5]]) {
  topp(); st.niva(1); st.varme(.15);
  if (i < lista.length) { visa(fyll(), h('h1', {}, lista[i]), fyll(), knapp(i < lista.length - 1 ? 'Nästa' : 'Klart', () => efterat(i + 1, lista))); st.niva(1); st.varme(.15); return; }
  const g = S.g, ids = Object.keys(g.mott).filter(id => g.mott[id] === 'ja' && S.minne[id]), min = Math.max(1, Math.round((Date.now() - g.start) / 60000));
  const rad = id => { const m = S.minne[id], b = ['Igen', 'Kanske', 'Räcker'].map(t => h('button', { role: 'radio', 'aria-checked': m.v === t, onclick: () => { m.v = t; spara(); b.forEach(x => x.setAttribute('aria-checked', x.textContent === t)); } }, t)); return h('li', {}, h('h2', { style: 'margin-bottom:10px' }, m.namn), h('div.tre', { role: 'radiogroup', 'aria-label': m.namn }, b)); };
  visa(h('h1', {}, ids.length ? 'Det här hittade ni ikväll' : 'Det var er kväll'), h('p.svag', {}, `${g.antal} kort${min < 600 ? ` på ${min} ${min === 1 ? 'minut' : 'minuter'}` : ''}.`), ids.length ? h('ul.lista', {}, ids.map(rad)) : null, fyll(), knapp('God natt', () => { S.g = null; spara(); start(); })); st.niva(1); st.varme(.15);
}

/* ---------- Meny, egna kort, paus ---------- */
const stang = () => { ark.hidden = true; ark.replaceChildren(); };
const oppna = (...b) => { ark.replaceChildren(h('div', {}, ...b)); ark.hidden = false; ark.scrollTop = 0; ark.querySelector('button')?.focus({ preventScroll: true }); };
function meny() {
  const g = S.g, vx = (n, t) => { const b = h('button.kryss', { role: 'switch', 'aria-checked': String(S.val[n]), onclick: () => { S.val[n] = st.val[n] = !S.val[n]; b.setAttribute('aria-checked', S.val[n]); st.vackLjud(); spara(); } }, h('i'), h('span', {}, t)); return b; };
  const kvall = g && !g.slut;
  let sakert = false; const radera = h('button.lank', { onclick: () => { if (!sakert) { sakert = true; radera.textContent = 'Säker? Tryck igen för att radera allt'; return; } localStorage.removeItem(KEY); location.reload(); } }, 'Radera allt från mobilen');
  oppna(h('h1', {}, 'Meny'), h('div', {}, vx('ljud', 'Hjärtslag och ljud'), 'vibrate' in navigator ? vx('vib', 'Vibration') : null, st.rost() ? vx('rost', 'Läs upp korten') : null),
    kvall && tomknapp(g.niva < g.max ? 'Vi vill vidare nu' : 'Vi vill till finalen nu', () => { g.hetta = 100; stang(); tur(); }), kvall && g.niva > 1 && tomknapp('Ta det lugnare', () => { g.niva--; g.hetta = 30; stang(); tur(); }),
    tomknapp('Egna kort', egna), kvall && tomknapp('Avsluta kvällen mjukt', () => { g.slut = { steg: [], i: 0 }; g.forbud = []; g.skuld = [0, 0]; spara(); stang(); final(); }), fyll(), radera, knapp('Stäng', stang));
}
function egna() {
  let typ = 'd', niva = 4;
  const f = h('textarea', { maxLength: 260, 'aria-label': 'Kortets text', placeholder: 'Skriv precis så rakt som ni vill' });
  const infoga = (t, v) => tomknapp(t, () => { f.setRangeText(v, f.selectionStart, f.selectionEnd, 'end'); f.focus(); });
  const grupp = (etikett, val, nu, satt) => { const b = val.map(([v, t]) => h('button', { role: 'radio', 'aria-checked': v === nu, onclick: () => { satt(v); b.forEach((x, i) => x.setAttribute('aria-checked', val[i][0] === v)); } }, t)); return h('div.tre', { role: 'radiogroup', 'aria-label': etikett }, b); };
  const nv = h('select.falt', { 'aria-label': 'Nivå', onchange: () => { niva = +nv.value; } }, [1, 2, 3, 4, 5, 6].map(n => h('option', { value: n, selected: n === niva }, NIVA[n].namn)));
  oppna(h('h1', {}, 'Egna kort'), h('p.svag', {}, 'Korten blandas in i leken och sparas bara i den här mobilen. Texten göms direkt, så att den blir en överraskning.'), f,
    h('div.rad', {}, infoga('Den som drar', '@a'), infoga('Partnern', '@b')), h('p.svag.liten', {}, '@a och @b byts ut mot era namn när kortet dras.'), grupp('Typ', [['d', 'Gör'], ['t', 'Sanning']], typ, v => { typ = v; }), h('label', {}, h('span', {}, 'Dyker upp från och med'), nv),
    knapp('Lägg i leken', () => { const x = f.value.trim(); if (!x) return f.focus(); S.egna.push({ id: 'e' + Date.now(), x, typ, niva }); spara(); egna(); }),
    S.egna.length ? h('ul.lista', {}, S.egna.map((e, i) => h('li.rad', { style: 'align-items:center' }, h('span', {}, `Hemligt kort ${i + 1}, ${NIVA[e.niva].namn}`), h('button.lank', { style: 'flex:none', onclick: () => { S.egna.splice(i, 1); spara(); egna(); } }, 'Ta bort')))) : null, fyll(), knapp('Stäng', stang, '.tom'));
}
let klocka;
function paus() {
  if (!svart.hidden) return; pausad = true; st.frys(true); const tid = h('time'), visaTid = () => { tid.textContent = new Date().toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }); };
  let t; const slapp = () => clearTimeout(t), upp = () => { clearInterval(klocka); svart.hidden = true; pausad = false; st.frys(false); };
  const k = h('button', { onpointerdown: () => { t = setTimeout(upp, 700); }, onpointerup: slapp, onpointerleave: slapp, onpointercancel: slapp, oncontextmenu: e => e.preventDefault(), onclick: e => { if (e.detail === 0) upp(); } }, 'Håll in för att fortsätta');
  visaTid(); klocka = setInterval(visaTid, 5000); svart.replaceChildren(tid, k); svart.hidden = false; k.focus({ preventScroll: true });
}
$('paus').onclick = paus; $('meny').onclick = meny;
document.addEventListener('visibilitychange', () => { if (document.hidden && (S.g || S.setup)) paus(); });
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!ark.hidden) stang(); else if (S.g) paus(); } });
addEventListener('pointerdown', st.vackLjud, { once: true });
start();
