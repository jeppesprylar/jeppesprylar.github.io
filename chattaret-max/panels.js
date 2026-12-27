import { I, LAUREL } from './icons.js?v=2';
import { num, compact, dayDate, MONTHS, WD } from './fmt.js?v=2';
// All text går genom h``, som gör chattens tecken ofarliga. Bara raw() släpps igenom som html.
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const val = (x) => (x instanceof Raw ? x.s : Array.isArray(x) ? x.map(val).join('') : x == null || x === false ? '' : esc(x));
export const h = (s, ...v) => raw(s.reduce((a, x, i) => a + x + (i < v.length ? val(v[i]) : ''), ''));
export const icon = (n) => raw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`);
const laurel = raw(`<svg class="laurel" viewBox="0 0 100 100" aria-hidden="true"><path d="${LAUREL}"/></svg>`);
const HUES = ['#ff3fb4', '#8b5cff', '#2f9bff', '#ff8a2b', '#19c7a3', '#ffc02e', '#ff5470', '#5b7bff', '#c04bff', '#22b8e6'];
export const hue = (s) => { let x = 7; for (const c of s) x = (x * 31 + c.codePointAt(0)) >>> 0; return HUES[x % HUES.length]; };
export const face = (id, name) => h`<i class="face" style="--c:${hue(id)}" aria-hidden="true">${[...name][0]?.toUpperCase() || '?'}</i>`;
const mix = (i, n) => `color-mix(in oklab, ${i / n < 0.5 ? `#2fc4ff ${Math.round((1 - (i / n) * 2) * 100)}%, #b04bff` : `#b04bff ${Math.round((2 - (i / n) * 2) * 100)}%, #ff8a2b`})`;
const bars = ({ labels, values, step = 1, tips }) => { const mx = Math.max(...values, 1), hi = values.indexOf(Math.max(...values)); return h`<div class="bars" role="img" aria-label="${labels.map((l, i) => `${l}: ${num(values[i])}`).join(', ')}"><div class="axis"><span>${compact(mx)}</span><span>${compact(mx / 2)}</span><span>0</span></div><div class="cols">${values.map((v, i) => h`<div class="col${i === hi ? ' hi' : ''}" title="${(tips?.[i] || labels[i]) + ': ' + num(v)}"><b style="height:${((100 * v) / mx).toFixed(1)}%;background:linear-gradient(${raw(mix(i, values.length))},${raw(mix(i, values.length))} 60%,#5a1fb8)"></b><small>${i % step ? '' : labels[i]}</small></div>`)}</div></div>`; };
const area = ({ labels, values }) => {
  const mx = Math.max(...values, 1), n = values.length, X = (i) => (n > 1 ? (i / (n - 1)) * 100 : 50), Y = (v) => 100 - (v / mx) * 96, step = Math.ceil(n / 12); let d = `M${X(0)} ${Y(values[0])}`;
  for (let i = 1; i < n; i++) { const m = (X(i - 1) + X(i)) / 2; d += `C${m} ${Y(values[i - 1])} ${m} ${Y(values[i])} ${X(i)} ${Y(values[i])}`; }
  return h`<div class="area" role="img" aria-label="${labels.map((l, i) => `${l}: ${num(values[i])}`).join(', ')}"><div class="axis"><span>${compact(mx)}</span><span>${compact(mx / 2)}</span><span>0</span></div><div class="plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff3fb4" stop-opacity=".75"/><stop offset="1" stop-color="#5a1fff" stop-opacity=".12"/></linearGradient></defs><path d="${d}L${X(n - 1)} 100L${X(0)} 100Z" fill="url(#ga)"/><path d="${d}" class="ln"/></svg>${values.map((v, i) => h`<u style="left:${X(i)}%;top:${Y(v)}%" title="${labels[i]}: ${num(v)}"></u>`)}</div><div class="xl">${labels.map((l, i) => (i % step ? '' : h`<span style="left:${X(i)}%">${l}</span>`))}</div></div>`;
};
const heat = ({ map, years }) => { const mx = Math.max(...map.values(), 1); return years.map((y) => { const a = Date.UTC(y, 0, 1) / 864e5, b = Date.UTC(y + 1, 0, 1) / 864e5, off = (a + 3) % 7, cells = []; for (let i = 0; i < off; i++) cells.push(raw('<i class="no"></i>')); for (let d = a; d < b; d++) { const n = map.get(d) || 0, l = n ? 1 + Math.min(4, Math.floor(Math.sqrt(n / mx) * 4.99)) : 0; cells.push(raw(`<i class="l${l}" title="${dayDate(d)}: ${num(n)}"></i>`)); }
  return h`<div class="heat"><h4>${y}</h4><div class="scroll" tabindex="0" role="img" aria-label="Aktivitet dag för dag ${y}"><div class="mon">${MONTHS.map((m, i) => h`<span style="grid-column:${Math.floor((Date.UTC(y, i, 1) / 864e5 - a + off) / 7) + 1}">${m}</span>`)}</div><div class="cells">${cells}</div></div></div>`; }); };
const grid = ({ rows }) => { const mx = Math.max(...rows.flat(), 1); return h`<div class="wh" role="img" aria-label="Aktivitet per veckodag och timme">${rows.map((r, i) => h`<span>${WD[i]}</span>${r.map((n, k) => h`<i style="--a:${(Math.sqrt(n / mx) * 100).toFixed(0)}%" title="${WD[i]} kl ${k}: ${num(n)}"></i>`)}`)}<span></span>${Array.from({ length: 24 }, (_, k) => h`<small>${k % 4 ? '' : k}</small>`)}</div>`; };
const person = (x) => (x.go ? h`<button type="button" class="who" data-go="${x.go}">${x.name}</button>` : x.name);
const KIND = {
  tiles: (d) => h`<div class="tiles">${d.map((x) => h`<div class="tile">${icon(x.icon)}<b>${x.value}</b><span>${x.label}</span>${x.sub && h`<small>${x.sub}</small>`}</div>`)}</div>`,
  rank: (d) => h`<ol class="rank${d.length && !d[0].id ? ' text' : ''}">${d.map((x, i) => h`<li><em class="m${i}">${i + 1}</em>${x.id && face(x.id, x.name)}<div><p><b>${person(x)}</b><span>${x.value}</span></p>${x.sub && h`<small>${x.sub}</small>`}<meter min="0" max="100" value="${x.pct}" aria-label="${x.pct} procent av ettan"></meter></div></li>`)}</ol>`,
  kv: (d) => h`<dl>${d.map(([k, v, s]) => h`<div><dt>${k}</dt><dd>${v}${s && h`<small>${s}</small>`}</dd></div>`)}</dl>`,
  kv3: (d) => h`<table class="t3"><thead><tr><th></th>${d.heads.map((x) => h`<th scope="col">${x}</th>`)}</tr></thead><tbody>${d.rows.map(([k, a, b]) => h`<tr><th scope="row">${k}</th>${[a, b].map((x) => h`<td>${x?.v ?? '–'}${x?.s && h`<small>${x.s}</small>`}</td>`)}</tr>`)}</tbody></table>`,
  bars, area, heat, grid,
  emoji: (d) => h`<ul class="emo">${d.map(([e, n]) => h`<li><b>${e}</b><span>${num(n)}</span></li>`)}</ul>`,
  cloud: (d) => { const mx = d[0]?.[1] || 1, C = ['#2fc4ff', '#ff6a6a', '#b07bff', '#ff8adf', '#ffb03a', '#7df0d0']; const o = d.map((x, i) => ({ x, i })).sort((a, b) => ((a.i * 7) % 11) - ((b.i * 7) % 11)); return h`<ul class="cloud">${o.map(({ x: [w, n], i }) => h`<li style="--s:${(1 + 2.6 * Math.pow(n / mx, 0.8)).toFixed(2)};color:${C[i % C.length]}" title="${num(n)} gånger">${w}</li>`)}</ul>`; },
  quote: (d) => h`<figure class="quote"><blockquote>${d.text}</blockquote><figcaption>${d.by}, ${d.date}${d.extra && h`<br>${d.extra}`}</figcaption></figure>`,
  awards: (d) => h`<ul class="awards">${d.map((x) => h`<li><div class="medal">${laurel}<span>${x.icon}</span></div><b>${x.name}</b><small>${x.what}</small>${x.who ? h`<strong>${person({ name: x.who, go: x.go })}</strong><span>${x.text}</span>` : h`<span>Ingen kvalade in</span>`}${x.rest?.length > 0 && h`<small class="rest">${x.rest.join(' · ')}</small>`}</li>`)}</ul>`,
  bff: (d) => h`<div class="bff"><div class="ring">${laurel}${face(d.id, d.name)}</div><h4>${person(d)}</h4><p>${d.a}<b>${d.value}</b>${d.b}</p></div>`,
  meter: (d) => h`<ul class="topics">${d.map((x) => h`<li><i aria-hidden="true">${x.icon}</i><span>${x.label}</span><meter min="0" max="100" value="${x.bar ?? x.pct}" aria-hidden="true"></meter><b>${x.text ?? x.pct + ' %'}</b></li>`)}</ul>`,
  versus: (d) => h`<div class="vs"><div class="vh"><b>${d.a}</b><i>mot</i><b>${d.b}</b></div>${d.rows.map(([k, a, b, fa, fb]) => { const s = a + b || 1; return h`<div class="vr"><span class="${a > b ? 'w' : ''}">${fa}</span><em>${k}</em><span class="${b > a ? 'w' : ''}">${fb}</span><div><i style="width:${((100 * a) / s).toFixed(1)}%"></i><i style="width:${((100 * b) / s).toFixed(1)}%"></i></div></div>`; })}</div>`,
  html: (d) => d,
};
const empty = (p) => (Array.isArray(p.data) ? !p.data.length : p.data == null || (p.kind === 'area' && !p.data.values.length));
export function panel(p, i) {
  return h`<section class="panel ${p.cls || ''}" style="--w:${p.w || 4}"${p.id && h` id="p-${p.id}"`}>${(p.title || p.sharable) && h`<header>${p.title && h`<h3>${p.title}</h3>`}${!empty(p) && p.kind !== 'html' && !p.noshare && (!p.sharable || p.data[0].who) && h`<button type="button" class="ib" data-share="${i}" aria-label="Spara ${p.title || p.data[0].name} som bild" title="Spara som bild">${icon('share')}</button>`}</header>`}${p.note && h`<p class="note">${p.note}</p>`}${empty(p) ? h`<p class="empty">${p.none || 'För lite att räkna på här.'}</p>` : KIND[p.kind](p.data)}</section>`;
}
