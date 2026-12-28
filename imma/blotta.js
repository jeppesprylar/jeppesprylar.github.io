// Olika sätt att blotta ett kort. Varje funktion får kortet, vad som händer när det är framme och namnen,
// och lämnar tillbaka en funktion som visar kortet direkt.
import { duk, vibrera, slag } from './stamning.js';
function el(k, text = '', tagg = 'div') { const e = document.createElement(tagg); e.className = k; e.textContent = text; if (tagg === 'button') e.type = 'button'; return e; }
const synlig = r => r.classList.remove('dolt');
function avsluta(lager, klart, tid = 550) { let gjort = false; return () => { if (gjort) return; gjort = true; lager.classList.add('borta'); vibrera(35); setTimeout(() => lager.remove(), tid); klart(); }; }
const halvor = l => ['v', 'h'].map(s => { const e = el('tyg ' + s); l.append(e); return e; });

function imma(ruta, klart) { const bort = duk(ruta, klart); ruta.querySelector('canvas').addEventListener('pointerdown', () => synlig(ruta), { once: true }); return bort; }

function hall(ruta, klart) {
  const l = el('lager glas', 'Håll kvar', 'button'); l.setAttribute('aria-label', 'Håll in för att visa kortet'); ruta.append(l); let t = 0;
  const bort = avsluta(l, klart, 0), slapp = () => { clearTimeout(t); l.style.transition = 'opacity .3s'; l.style.opacity = 1; };
  l.onpointerdown = e => { l.setPointerCapture(e.pointerId); synlig(ruta); l.style.transition = 'opacity 1.1s ease-in'; l.style.opacity = 0; vibrera(20); t = setTimeout(bort, 1150); };
  l.onpointerup = l.onpointercancel = slapp; l.oncontextmenu = e => e.preventDefault(); l.onclick = e => { if (e.detail === 0) bort(); };
  return () => { clearTimeout(t); bort(); };
}

function dragkedja(ruta, klart) {
  const l = el('lager kedja'), [v, h] = halvor(l), grepp = el('grepp'), rad = el('ledtext', 'Dra ner'); l.append(grepp, rad); ruta.append(l);
  const bort = avsluta(l, klart); let nere = false, max = 0;
  const satt = y => { max = Math.max(max, y); const w = max * 46; v.style.clipPath = `polygon(0 0, ${100 - w * 2}% 0, 100% ${max * 100}%, 100% 100%, 0 100%)`; h.style.clipPath = `polygon(${w * 2}% 0, 100% 0, 100% 100%, 0 100%, 0 ${max * 100}%)`; grepp.style.top = 4 + max * 88 + '%'; rad.style.opacity = 1 - max * 4; if (max > .9) bort(); };
  const y = e => { const r = l.getBoundingClientRect(); return (e.clientY - r.top) / r.height; }; let fran = 0;
  l.onpointerdown = e => { l.setPointerCapture(e.pointerId); nere = true; synlig(ruta); fran = y(e) - max; };
  l.onpointermove = e => { if (nere) { const f = Math.floor(max * 14); satt(Math.min(1, Math.max(0, (y(e) - fran) * 1.15))); if (Math.floor(max * 14) > f) vibrera(8); } };
  l.onpointerup = l.onpointercancel = () => { nere = false; }; return bort;
}

function knappar(ruta, klart) {
  const l = el('lager knappt'), t = halvor(l), bort = avsluta(l, klart); let n = 0; l.append(el('ledtext', 'Knäpp upp'));
  for (let i = 0; i < 4; i++) { const k = el('knappen', '', 'button'); k.setAttribute('aria-label', `Knapp ${i + 1} av 4`); k.style.top = 14 + i * 24 + '%'; k.onclick = () => { if (k.disabled) return; k.disabled = true; synlig(ruta); vibrera(18); n++; t[0].style.transform = `translateX(${-n * 4}%)`; t[1].style.transform = `translateX(${n * 4}%)`; if (n === 4) setTimeout(bort, 260); }; l.append(k); }
  ruta.append(l); return bort;
}

function ljus(ruta, klart) {
  const l = el('lager morker'), rad = el('ledtext', 'Känn dig fram'); l.append(rad); ruta.append(l); const bort = avsluta(l, klart), sett = new Set(); let nere = false;
  const lys = e => { const r = l.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; l.style.setProperty('--x', x + 'px'); l.style.setProperty('--y', y + 'px'); for (const [a, b] of [[0, 0], [-40, 0], [40, 0], [0, -40], [0, 40]]) { const c = Math.floor((x + a) / r.width * 6), d = Math.floor((y + b) / r.height * 8); if (c >= 0 && c < 6 && d >= 0 && d < 8) sett.add(c * 10 + d); } if (sett.size > 27) bort(); };
  l.onpointerdown = e => { l.setPointerCapture(e.pointerId); nere = true; synlig(ruta); l.classList.add('lyser'); lys(e); }; l.onpointermove = e => { if (nere) lys(e); };
  l.onpointerup = l.onpointercancel = () => { nere = false; l.classList.remove('lyser'); }; return bort;
}

function tillsammans(ruta, klart, namn) {
  const l = el('lager par'), nere = [false, false], bort = avsluta(l, klart); let t = 0;
  const b = halvor(l).map((h, i) => { const k = el('halva', namn[i], 'button'); h.append(k); const satt = v => { nere[i] = v; h.classList.toggle('varm', v); clearTimeout(t); if (nere[0] && nere[1]) { slag(); t = setTimeout(() => { synlig(ruta); bort(); }, 900); } };
    k.onpointerdown = e => { if (e.pointerType === 'mouse') return satt(!nere[i]); k.setPointerCapture(e.pointerId); satt(true); }; k.onpointerup = e => { if (e.pointerType !== 'mouse') satt(false); }; k.onpointercancel = () => satt(false); k.oncontextmenu = e => e.preventDefault(); k.onclick = e => { if (e.detail === 0) satt(!nere[i]); }; return k; });
  l.append(el('ledtext', 'Tryck båda två')); ruta.append(l); return () => { clearTimeout(t); bort(); };
}

function viskning(ruta, klart) {
  const p = ruta.querySelector('.text'), hel = p.textContent, bitar = hel.split(/(?<=[.?!”])\s+/); let i = 0, gjort = false;
  const bort = () => { if (gjort) return; gjort = true; l.remove(); p.textContent = hel; klart(); };
  const nasta = () => { if (gjort) return; synlig(ruta); if (i === 0) p.textContent = ''; l.textContent = ''; const s = el('viskad', bitar[i++] + ' ', 'span'); p.append(s); vibrera(12); if (i >= bitar.length) setTimeout(bort, 700); };
  const l = el('lager viska', 'Tryck, så viskar jag', 'button'); l.setAttribute('aria-label', 'Visa nästa mening'); l.onclick = nasta; ruta.append(l); return bort;
}

const SATT = { imma, hall, dragkedja, knappar, ljus, tillsammans, viskning };
const PASSAR = { bindel: 'ljus', blind: 'ljus', klader: 'knappar', uppvisad: 'dragkedja', tyst: 'viskning', ord: 'viskning', dusch: 'imma', vanta: 'hall', nekad: 'hall' };
let forra = [];
export function blotta(ruta, klart, { namn, amne, text }) {
  let v = PASSAR[amne]; const kan = Object.keys(SATT).filter(k => !forra.includes(k) && (k !== 'viskning' || /[.?!”]\s+\S/.test(text)));
  if (!v || !kan.includes(v)) v = kan[Math.random() * kan.length | 0];
  forra = [v, ...forra].slice(0, 3); ruta.dataset.satt = v; return SATT[v](ruta, klart, namn);
}
