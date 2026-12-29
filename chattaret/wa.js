// WhatsApp: gör om en exporterad chatt (.txt) till samma form som Instagrams filer, så att resten av appen kan läsa den.
// Formatet skiljer sig mellan Android och iPhone, och följer telefonens språk och datumformat.
const HEAD = /^(\d{1,4})[/.\-](\d{1,2})[/.\-](\d{1,4})\.?,?\s+(?:kl\.?\s*)?(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*(?:([ap])\.?\s?m\.?|(fm|em))?/i;
const MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const GONE = /^(this message was deleted|you deleted this message|(det här |detta )?meddelande(t)? (har )?(raderats|raderades|tagits bort|togs bort)|du (har )?(raderade|raderat|tog bort|tagit bort) (det här |detta )?meddelandet)(\b|\s|\.|$)/i;
const EDITED = /\s*<[^<>\n]*(edited|redigera)[^<>\n]*>\s*$/i;
const LOST = /^(?:<[^<>\n]*(?:omitted|utel[aä]mna|media|medie)[^<>\n]*>|<[^<>\n:]{4,45}>$)/i, LOST_IOS = /^(.{2,30}?) (omitted|utel[aä]mna\p{L}*|utel[aä]mnats)$/iu;
const FILE = /^(?:<[^<>:\n]{3,20}:\s*([^<>\n]+\.\w{2,5})>|([^\s<>][^<>\n]{0,120}?\.\w{2,5}) \([^()\n]{4,40}\))/;
const POLL = /^(poll|omröstning):\s*/i, PLACE = /^(live location|location|plats|liveplats)\b.*(maps\.google|google\.\w+\/maps|shared|delad)/i;
const NEWS = /(^|\s)(changed|created|added|removed|joined|left|ändrade|ändrat|skapade|bytte|lade till|la till|tog bort|gick med|lämnade)(\s|$)/i;
const num4 = (s) => s.replace(/\D/g, '');

export const isChatName = (n) => /(^|\/)(_chat|[^/]*whats\s?app[^/]*)\.txt$/i.test(n);
const titleOf = (n) => { let s = n.replace(/^.*\//, '').replace(/\.(txt|zip)$/i, '').replace(/\s*\(\d+\)$/, '').normalize('NFC'); if (/^_?chat$/i.test(s)) return ''; const w = /^whats\s?app/i.test(s); s = s.replace(/^whats\s?app[\s_-]*(chatten|chatt|chat)?[\s_-]*(?:(?:with|med|mit)\s)?[\s_-]*/i, ''); return w || !/^\d+$/.test(s) ? s.replace(/_/g, ' ').trim() : ''; };

function kindOf(name) {
  const e = name.split('.').pop().toLowerCase();
  if (/STK|STICKER/.test(name)) return 'sticker'; if (/GIF/.test(name) || e === 'gif') return 'gif'; if (/PTT|AUDIO/.test(name) || /^(opus|m4a|aac|mp3|ogg|wav)$/.test(e)) return 'voice'; if (/^(jpe?g|png|webp|heic)$/.test(e)) return 'photo'; if (/^(mp4|mov|3gp|webm)$/.test(e)) return 'video'; return 'media';
}
const wordKind = (w) => (/image|photo|bild|foto/i.test(w) ? 'photo' : /video/i.test(w) ? 'video' : /audio|voice|ljud|röst/i.test(w) ? 'voice' : /sticker|klister|dekal/i.test(w) ? 'sticker' : /gif/i.test(w) ? 'gif' : /document|dokument|contact|kontakt|media/i.test(w) ? 'media' : '');

// Ger null om texten inte är en WhatsApp-chatt.
export function readWhatsApp(text, name = '') {
  const rows = []; let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/[\u202f\u00a0]/g, ' '), bare = line.replace(/^[\u200e\u200f\ufeff\s]+/, ''), ios = bare[0] === '[', m = HEAD.exec(ios ? bare.slice(1) : bare);
    let rest = null;
    if (m) { const a = bare.slice(m[0].length + (ios ? 1 : 0)), q = ios ? /^\s*\] ?/.exec(a) : /^\s*[-–] /.exec(a); if (q) rest = a.slice(q[0].length); }
    if (rest === null) { if (cur) cur.s += '\n' + line; continue; }
    cur = { d: m.slice(1, 9), s: rest, ios }; rows.push(cur);
  }
  if (!rows.length) return null;

  // Dag/månad eller månad/dag? Ett tal över 12 avgör, annars den ordning där tiden går framåt.
  const some = (f) => rows.some(({ d }) => f(d)), ymd = some((d) => d[0].length === 4 || +d[0] > 31), ampm = some((d) => d[6]);
  const at = ({ d }, us) => { let [a, b, c, h, min, s] = d; let y, mo, da; if (ymd) [y, mo, da] = [a, b, c]; else if (us) [mo, da, y] = [a, b, c]; else [da, mo, y] = [a, b, c]; y = +y < 100 ? 2000 + +y : +y; h = +h; const pm = d[6] ? /p/i.test(d[6]) : d[7] ? /em/i.test(d[7]) : null; if (pm !== null) h = (h % 12) + (pm ? 12 : 0); return +new Date(y, +mo - 1, +da, h, +min, +(s || 0)); };
  let us = false;
  if (!ymd) { if (some((d) => +d[0] > 12)) us = false; else if (some((d) => +d[1] > 12)) us = true; else { const back = (u) => { let n = 0, p = -Infinity; for (const r of rows) { const t = at(r, u); if (t < p - 36e5) n++; p = t; } return n; }, x = back(false), y = back(true); us = x === y ? ampm : y < x; } }

  const msgs = [], joined = new Set(), left = new Set(), names = new Map(), taken = new Map(), exact = rows.some((r) => r.d[5] !== undefined); let title = '', group = false, last = 0, step = 0;
  // Den som inte finns i adressboken står som telefonnummer. Fyra siffror räcker för att känna igen den.
  const who = (s) => { s = s.replace(MARKS, '').replace(/^~\s*/, '').replace(/\s+/g, ' ').trim(); if (!/^\+?[\d\s()-]{7,}$/.test(s)) return s; const n = num4(s); if (!names.has(n)) { let l = '…' + n.slice(-4); if (taken.has(l)) l = '+' + n; taken.set(l, n); names.set(n, l); } return names.get(n); };
  const list = (s) => s.replace(MARKS, '').replace(/\.$/, '').split(/,\s+|\s+(?:and|och|&)\s+/).map(who).filter((x) => x && x.length < 40 && !/^(you|du|dig|\d+ .*)$/i.test(x));
  const news = (s) => {
    s = s.replace(MARKS, '').trim(); let q;
    if (/(group|grupp)/i.test(s) && !/end-to-end|totalsträckskrypt|ändpunkt/i.test(s)) group = true;
    if ((q = /(?:created group|skapade gruppen|created the group)\s+["“”](.+)["“”]/i.exec(s))) title = q[1]; else if ((q = /["“”]([^"“”]+)["“”]\.?$/.exec(s)) && /(subject|group name|changed the group|gruppnamn|gruppens namn|ämne)/i.test(s)) title = q[1];
    if ((q = /^(.+?) (?:added|lade till|la till) (.+)$/i.exec(s))) for (const p of list(q[2])) { joined.add(p); left.delete(p); group = true; }
    else if ((q = /^(.+?) (?:joined|gick med)\b/i.exec(s))) for (const p of list(q[1])) { joined.add(p); left.delete(p); group = true; }
    else if ((q = /^(.+?) (?:left|lämnade)( gruppen| the group)?\.?$/i.exec(s))) for (const p of list(q[1])) { left.add(p); group = true; }
    else if ((q = /^(.+?) (?:removed|tog bort) (.+)$/i.exec(s))) for (const p of list(q[2])) { left.add(p); group = true; }
  };
  for (const r of rows) {
    const q = /^([^:\n]{1,70}?):(?: |$)/.exec(r.s);
    if (!q || (!r.ios && NEWS.test(q[1]))) { news(r.s); continue; }
    const by = who(q[1]), raw = r.s.slice(q[0].length), marked = raw[0] === '\u200e';
    const tags = [...raw.matchAll(/@\u2068([^\u2069\n]{1,60})\u2069/g)].map((x) => who(x[1]));
    let s = raw.replace(/@\u2068([^\u2069\n]{1,60})\u2069/g, (_, n) => '@' + who(n).split(' ')[0]).replace(MARKS, '').trim(); if (!by) continue;
    const o = { sender_name: by, wa: 1 };
    const e = s.replace(EDITED, ''); if (e !== s) { o.edit = 1; s = e; }
    let f, k;
    if (GONE.test(s) && s.length < 90) { o.del = 1; s = ''; }
    else if ((f = LOST.exec(s))) { o.lost = 1; s = s.slice(f[0].length).trim(); }
    else if (s.length < 40 && (f = LOST_IOS.exec(s)) && (k = wordKind(f[1]))) { if (k === 'media') o.lost = 1; else o[k] = 1; s = ''; }
    else if ((f = FILE.exec(s))) { k = kindOf(f[1] || f[2]); if (k === 'media') o.lost = 1; else o[k] = 1; s = s.slice(f[0].length).trim(); }
    else if (POLL.test(s) && s.includes('\n')) { o.poll = 1; s = s.replace(POLL, '').trim().split('\n')[0]; }
    else if (PLACE.test(s)) { o.lost = 1; s = ''; }
    else if (s === 'null' || s === '') { o.lost = 1; s = ''; }
    else if (marked && /end-to-end|krypt/i.test(s)) { title ||= by; continue; }
    else if (marked || (r.ios && /^(missed )?(voice|video) call/i.test(s))) { news(s); continue; }
    if (tags.length) o.tags = tags;
    // Android anger bara minuten. Meddelanden i samma minut får behålla sin ordning med en tusendel emellan.
    let t = at(r, us); if (!Number.isFinite(t)) continue; if (t === last) step++; else { last = t; step = 0; } o.timestamp_ms = t + Math.min(step, 999); o.content = s; msgs.push(o);
  }
  if (!msgs.length) return null;
  const people = [...new Set([...msgs.map((m) => m.sender_name), ...[...joined].filter((p) => !left.has(p))])];
  title = titleOf(name) || title || people.join(', ');
  return { title, participants: people.map((n) => ({ name: n })), messages: msgs, thread_path: 'whatsapp/' + title.toLowerCase(), wa: true, coarse: !exact, group: group || people.length > 2 };
}

// Hittar chattarna i en zip: iPhone kallar filen _chat.txt och lägger gruppens namn i zip-filens namn.
export const fromZip = (list, zipName) => { const txt = list.filter((e) => /\.txt$/i.test(e.name) && !/__MACOSX/.test(e.name)), hit = txt.filter((e) => isChatName(e.name)); return (hit.length ? hit : /whats\s?app/i.test(zipName) ? txt : []).map((e) => ({ name: e.name, chat: titleOf(e.name) ? e.name : zipName, text: () => e.text() })); };
