import { deck } from './views.js?v=6';
import { still } from './paint.js?v=6';
import { h, icon } from './panels.js?v=6';
import { num } from './fmt.js?v=6';
const MAX = 10; // fler bilder än så tar webbläsaren inte i en delning
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chatt';
const TAB = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = TAB[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
// Okomprimerad zip: bilderna är redan komprimerade.
export async function zip(files) {
  const out = [], dir = []; let at = 0; const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5), day = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) { const b = new Uint8Array(await f.arrayBuffer()), n = new TextEncoder().encode(f.name), c = crc(b), head = (sig, extra) => { const v = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : 46)); let o = 0; const u16 = (x) => { v.setUint16(o, x, true); o += 2; }, u32 = (x) => { v.setUint32(o, x, true); o += 4; }; u32(sig); if (extra) u16(20); u16(20); u16(0x800); u16(0); u16(time); u16(day); u32(c); u32(b.length); u32(b.length); u16(n.length); u16(0); if (extra) { u16(0); u16(0); u16(0); u32(0); u32(at); } return new Uint8Array(v.buffer); }; const l = head(0x04034b50, false); dir.push(head(0x02014b50, true), n); out.push(l, n, b); at += l.length + n.length + b.length; }
  const size = dir.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true); return new Blob([...out, ...dir, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
// toDataURL i stället för toBlob: toBlob kan vänta flera sekunder per bild på att webbläsaren ska bli ledig.
const jpeg = (cv) => { const [head, b64] = cv.toDataURL('image/jpeg', 0.92).split(','); return head.includes('jpeg') && b64 ? Uint8Array.from(atob(b64), (x) => x.charCodeAt(0)) : null; };
export function sharer(root, c, threads) {
  if (!c.single) { const g = threads.filter((t) => t.group), l = g.length ? g : threads; root.innerHTML = h`<h2>Dela</h2><p class="note">Välj vilken chatt det gäller. Bara det som skrivits där kommer med.</p><ul class="chats">${l.map((t) => h`<li><button type="button" data-scope="${threads.indexOf(t)}"><b>${c.tt(t)}</b><span>${num(t.msgs.length)} meddelanden</span></button></li>`)}</ul>`; return { stop() {} }; }
  const D = deck(c), files = Array(D.length).fill(null), urls = [], on = D.map((_, i) => i < MAX), when = c.year === 'alla' ? 'hela historiken' : c.year; let dead = false, ready = false;
  root.innerHTML = h`<h2>Dela ${c.scopeName}, ${when}</h2><p class="note">Bara det som skrivits i den här chatten är med. Titta igenom bilderna innan du skickar.</p>
    <div class="bar"><button type="button" class="cta s" disabled>${icon('share')}<span></span></button><button type="button" class="line z" disabled>Spara bilderna</button><button type="button" class="line" data-view="wrapped">${icon('play')}Gör videon</button><label class="sw"><input type="checkbox" data-opt="anon" ${c.anon ? 'checked' : ''}><span>Dölj namn</span></label></div><p class="note m" role="status" aria-live="polite"></p>
    <div class="deck">${D.map((p, i) => h`<label><input type="checkbox" data-n="${i}" ${on[i] ? 'checked' : ''} aria-label="Ta med ${p.name}"><span class="pic"></span><span class="nm">${p.name}</span></label>`)}</div>`;
  const q = (s) => root.querySelector(s), chosen = () => files.filter((f, i) => f && on[i]), say = (s) => (q('.m').textContent = s), can = !!navigator.canShare?.({ files: [new File(['x'], 'x.jpg', { type: 'image/jpeg' })] });
  const ui = () => { const n = on.filter(Boolean).length; q('.s').hidden = !can; q('.s span').textContent = `Dela ${n} ${n === 1 ? 'bild' : 'bilder'}`; q('.s').disabled = !ready || !n; q('.z').disabled = !ready || !n; };
  root.querySelector('.deck').onchange = (e) => { const i = +e.target.dataset.n; if (e.target.checked && on.filter(Boolean).length >= MAX) { e.target.checked = false; say(`Det går att dela ${MAX} bilder åt gången. Bocka ur någon först.`); return; } on[i] = e.target.checked; say(''); ui(); };
  // Bilderna görs färdiga i förväg, eftersom delningsmenyn måste öppnas direkt vid trycket.
  (async () => {
    say('Gör bilderna …'); await document.fonts.ready; const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920;
    for (let i = 0; i < D.length && !dead; i++) { still(cv, { ...D[i], sub: `${c.scopeName}, ${when}` }, 'Chattåret MAX'); const b = jpeg(cv); if (!b) { say('Det gick inte att göra bilderna. Stäng andra flikar och försök igen.'); return; } files[i] = new File([b], `${slug(c.scopeName)}-${String(i + 1).padStart(2, '0')}-${slug(D[i].name)}.jpg`, { type: 'image/jpeg' }); const u = URL.createObjectURL(files[i]); urls.push(u); root.querySelectorAll('.pic')[i].append(Object.assign(new Image(), { src: u, alt: '' })); await new Promise((r) => setTimeout(r)); }
    if (dead) return; ready = true; say(can ? `Tryck på Dela och välj ${c.S.wa ? 'WhatsApp' : 'Instagram'} och gruppen. Finns inte gruppen i menyn sparar du bilderna och lägger in dem i chatten.` : 'Den här webbläsaren kan inte dela bilder direkt. Spara dem och lägg in dem i chatten.'); ui();
  })().catch((e) => { console.warn(e); say('Det gick inte att göra bilderna. Prova att ladda om sidan.'); });
  q('.s').onclick = async () => { try { await navigator.share({ files: chosen() }); } catch (e) { if (e.name !== 'AbortError') say('Det gick inte att dela. Tryck på Spara bilderna i stället.'); } };
  q('.z').onclick = async () => { const l = chosen(), f = l.length === 1 ? l[0] : new File([await zip(l)], `${slug(c.scopeName)}-${slug(String(when))}.zip`, { type: 'application/zip' }), u = URL.createObjectURL(f); Object.assign(document.createElement('a'), { href: u, download: f.name }).click(); setTimeout(() => URL.revokeObjectURL(u), 6e4); say(l.length > 1 ? 'Bilderna sparas i en zip-fil bland dina hämtade filer.' : 'Bilden sparas bland dina hämtade filer.'); };
  ui(); return { stop() { dead = true; urls.forEach((u) => URL.revokeObjectURL(u)); } };
}
