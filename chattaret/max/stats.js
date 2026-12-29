import { STOP, COMMON, LAUGH } from './data.js?v=6';
import { TOPICS, isPos, isNeg, swear, isLaugh, isAbbr, isNick, GREET, PRAISE, CONFUSED, HEART } from './lexicon.js?v=6';
import { newFun, addFun } from '../kul.js?v=1';
const MIN = 6e4, HOUR = 36e5, DAY = 864e5;
export const SESSION = HOUR; // ett samtal är slut efter en timmes tystnad
const count = (m, k, n = 1) => m.set(k, (m.get(k) || 0) + n);
export const ranked = (m) => [...m].sort((a, b) => b[1] - a[1]);
const arr = (n) => Array(n).fill(0);
const median = (a) => { if (!a.length) return null; a.sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const maxBy = (l, f) => { let b = null, v = -Infinity; for (const x of l) { const y = f(x); if (y > v) { v = y; b = x; } } return b; };
export const streakOf = (set) => { const a = [...set].sort((x, y) => x - y); let best = { n: 0, from: 0, to: 0 }, s = 0; a.forEach((d, i) => { if (!i || d !== a[i - 1] + 1) s = i; if (i - s + 1 > best.n) best = { n: i - s + 1, from: a[s], to: d }; }); return best; };
export const mondayOf = (d) => d - ((d + 3) % 7);
const newP = (id) => ({ id, n: 0, words: 0, chars: 0, vocab: new Set(), days: new Set(), hours: arr(24), wd: arr(7), lost: 0, photo: 0, video: 0, gif: 0, sticker: 0, voice: 0, sec: 0, reel: 0, link: 0, emoji: 0, emo: new Map(), bag: new Map(), hearts: 0, laughs: 0, made: 0, gives: 0, gets: 0, q: 0, bang: 0, caps: 0, swear: 0, confused: 0, copy: 0, double: 0, starts: 0, ends: 0, unanswered: 0, run: 0, replies: [], slow: 0, back: 0, pos: 0, neg: 0, praise: 0, greet: 0, nick: 0, topics: new Map(), pub: 0, longest: null });

const ZERO = { del: 0, edit: 0, poll: 0, tagged: 0, late: 0, cancel: 0, sorry: 0, work: 0, party: 0, first: 0, closes: 0, ignored: 0, okay: 0, ego: 0, soon: 0, cracks: 0 };
// Allt räknas i en genomgång av meddelandena i tidsordning, plus en per chatt för svarstider och samtal.
export function compute(scope, me, from = -Infinity, to = Infinity) {
  const P = new Map(), person = (id) => { let p = P.get(id); if (!p) P.set(id, (p = newP(id))); return p; }, all = [];
  const T = scope.map((th) => ({ th, n: 0, sent: 0, days: new Set(), first: null, last: null, by: new Map(), sessions: 0, revived: 0 }));
  const fun = newFun(), S = { wa: scope.some((t) => t.wa), lost: 0, n: 0, sent: 0, words: 0, chars: 0, photo: 0, video: 0, gif: 0, sticker: 0, voice: 0, sec: 0, known: 0, reel: 0, link: 0, reactions: 0, hearts: 0, laughEmo: 0, onlyEmoji: 0, q: 0, laughs: 0, swear: 0, praise: 0, caps: 0, pos: 0, neg: 0, revived: 0 };
  const hours = arr(24), wd = arr(7), heat = new Map(), months = new Map(), bag = new Map(), emo = new Map(), re = new Map(), combos = new Map(), hosts = new Map(), swears = new Map(), greets = new Map(), laughW = new Map(), abbr = new Map(), nicks = new Map(), qs = new Map(), topics = new Map(), gridHW = Array.from({ length: 7 }, () => arr(24));
  const replies = [], sessions = [], B = { min: new Map(), hour: new Map(), week: new Map(), year: new Map() };
  let longest = null, shortest = null, mostEmoji = null, mostReact = null, longWord = null, fastest = null, slowest = null, revive = null;

  for (const t of T) {
    const { th } = t, near = (g) => (th.coarse && g < MIN ? 29999 : g); let prev = null, ses = null, run = 0; const lastBy = new Map();
    const close = () => { if (!ses) return; person(ses.last.by).ends++; ses.ms = ses.last.t - ses.first.t; sessions.push(ses); t.sessions++; ses = null; };
    for (const m of th.msgs) {
      if (m.t < from) continue; if (m.t >= to) break;
      all.push(m); const p = person(m.by), g = prev ? m.t - prev.t : Infinity; t.n++; if (m.by === me) t.sent++; t.first ||= m; t.last = m; t.days.add(m.d); count(t.by, m.by);
      if (g > SESSION) { close(); ses = { th, first: m, last: m, n: 0, react: 0 }; p.starts++; }
      ses.last = m; ses.n++; ses.react += m.react.length;
      run = prev?.by === m.by ? run + 1 : 1; p.run = Math.max(p.run, run);
      if (prev && prev.by !== m.by) {
        if (g < DAY) { const q = near(g); replies.push(q); p.replies.push(q); if (q > 0 && (!fastest || q < fastest.ms)) fastest = { ms: q, m }; } if (!slowest || g > slowest.ms) slowest = { ms: g, m }; p.slow = Math.max(p.slow, g);
        if (g < 10 * MIN && m.text.length > 1 && m.text.toLowerCase() === prev.text.toLowerCase()) p.copy++;
        if (g < 2 * MIN && m.w.some(isLaugh)) person(prev.by).made++;
      } else if (prev && g > 10 * MIN && g < 3 * DAY) p.double++;
      if (prev && !th.group && g > DAY && prev.by === m.by) p.unanswered++;
      if (prev && g > 30 * DAY) { t.revived++; S.revived++; }
      if (prev && (!revive || g > revive.ms)) revive = { ms: g, m };
      const lb = lastBy.get(m.by); if (lb) p.back = Math.max(p.back, m.t - lb); lastBy.set(m.by, m.t); prev = m;
    }
    close(); if (prev && !th.group && Math.min(to, Date.now()) - prev.t > DAY) person(prev.by).unanswered++;
  }
  for (const t of T) addFun(fun, t.th.msgs.filter((m) => m.t >= from && m.t < to), { group: t.th.members.size > 2, names: t.th.members, end: Math.min(to, Date.now()) });
  for (const p of P.values()) p.fun = { ...ZERO, ...fun.per.get(p.id) };
  all.sort((a, b) => a.t - b.t);
  const day = new Set();
  for (const m of all) {
    const p = P.get(m.by), mk = m.y * 12 + m.mo; let mo = months.get(mk); if (!mo) months.set(mk, (mo = { k: mk, n: 0, by: new Map(), th: new Map(), bag: new Map(), emo: new Map(), topics: new Map(), pos: 0, neg: 0, words: 0, emoji: 0, laughs: 0, q: 0, first: m }));
    S.n++; p.n++; mo.n++; if (m.by === me) S.sent++; count(mo.by, m.by); count(mo.th, m.th); hours[m.h]++; wd[m.wd]++; gridHW[m.wd][m.h]++; p.hours[m.h]++; p.wd[m.wd]++; count(heat, m.d); day.add(m.d); p.days.add(m.d); if (m.th.group) p.pub++;
    count(B.min, Math.floor(m.t / MIN)); count(B.hour, m.d * 24 + m.h); count(B.week, mondayOf(m.d)); count(B.year, m.y);
    for (const k of ['photo', 'video', 'gif', 'sticker', 'voice', 'sec', 'reel', 'link']) { S[k] += m[k]; p[k] += m[k]; } if (m.lost) { S.lost++; p.lost++; } if (m.sec) S.known += m.voice; if (m.host) count(hosts, m.host);
    if (m.text) {
      const len = [...m.text].length; S.words += m.w.length; S.chars += len; p.words += m.w.length; p.chars += len; mo.words += m.w.length;
      if (!longest || len > longest.len) longest = { len, m }; if (!p.longest || len > p.longest.len) p.longest = { len, m }; if (!shortest || len < shortest.len) shortest = { len, m };
      let laugh = false, pos = 0, neg = 0; const hit = new Set();
      for (const w of m.w) {
        count(bag, w); p.vocab.add(w); if (w.length > 2 && !STOP.has(w) && !COMMON.has(w) && !isLaugh(w)) { count(p.bag, w); count(mo.bag, w); }
        if (swear(w)) { S.swear++; p.swear++; count(swears, w); } if (isLaugh(w)) { laugh = true; count(laughW, w); } if (isAbbr(w)) count(abbr, w); if (isNick(w)) { count(nicks, w); p.nick++; } if (isPos(w)) pos++; if (isNeg(w)) neg++;
        for (const x of TOPICS) if (x.has(w)) hit.add(x);
        if (w.length > (longWord?.w.length || 0) && w.length < 46 && !/(.)\1\1|(..)\2\2/.test(w)) longWord = { w, m };
      }
      for (const x of hit) { count(topics, x); count(mo.topics, x); count(p.topics, x); }
      if (laugh || m.em.some((e) => LAUGH.test(e))) { S.laughs++; p.laughs++; mo.laughs++; }
      if (m.text.includes('?')) { S.q++; p.q++; mo.q++; for (const s of m.text.match(/[^.!?\n]+\?/g) || []) { const k = s.trim().toLowerCase(); if (k.length > 2 && k.length < 60) count(qs, k); } }
      if (m.text.includes('!')) p.bang++; if (/\p{Lu}{3}/u.test(m.text) && m.text === m.text.toUpperCase()) { S.caps++; p.caps++; }
      if (PRAISE.test(m.text)) { S.praise++; p.praise++; } if (CONFUSED.test(m.text)) p.confused++; const gr = m.text.match(GREET); if (gr) { p.greet++; count(greets, gr[0].toLowerCase()); }
      if (m.em.length) {
        p.emoji += m.em.length; mo.emoji += m.em.length; for (const e of m.em) { count(emo, e); count(p.emo, e); count(mo.emo, e); if (HEART.test(e)) { S.hearts++; p.hearts++; } if (LAUGH.test(e)) S.laughEmo++; }
        const set = [...new Set(m.em)]; if (set.length > 1) count(combos, set.slice(0, 3).sort().join('')); if (!m.w.length && !/[\p{L}\p{N}]/u.test(m.text)) S.onlyEmoji++; if (!mostEmoji || m.em.length > mostEmoji.n) mostEmoji = { n: m.em.length, m };
        if (m.em.some((e) => HEART.test(e) || LAUGH.test(e))) pos++;
      }
      if (pos > neg) { S.pos++; p.pos++; mo.pos++; } else if (neg > pos) { S.neg++; p.neg++; mo.neg++; }
    }
    if (m.react.length) { S.reactions += m.react.length; p.gets += m.react.length; if (!mostReact || m.react.length > mostReact.n) mostReact = { n: m.react.length, m }; for (const r of m.react) { count(re, r.e); if (r.by && r.by !== m.by) { const q = P.get(r.by); if (q) q.gives++; if (LAUGH.test(r.e)) p.made++; } } }
  }
  for (const p of P.values()) { p.fast = p.replies.length >= 10 ? median(p.replies) : null; p.nReplies = p.replies.length; p.replies = null; p.vocabN = p.vocab.size; p.vocab = null; p.nDays = p.days.size; }
  const mean = replies.length ? replies.reduce((a, b) => a + b, 0) / replies.length : null, days = [...day].sort((a, b) => a - b);
  let gap = null; for (let i = 1; i < all.length; i++) { const ms = all[i].t - all[i - 1].t; if (!gap || ms > gap.ms) gap = { ms, a: all[i - 1], b: all[i] }; }
  const peak = (m) => { let b = null; for (const [k, n] of m) if (!b || n > b.n) b = { k, n }; return b; }, live = T.filter((t) => t.n);
  const chat = live.map((t) => ({ t, s: streakOf(t.days) })), ses = sessions.filter((s) => s.n > 1);
  return {
    ...S, fun, me, from, to, msgs: all, first: all[0], last: all[all.length - 1], people: [...P.values()].filter((p) => p.n).sort((a, b) => b.n - a.n), P, chats: live.sort((a, b) => b.n - a.n), priv: live.filter((t) => !t.th.group), groups: live.filter((t) => t.th.group),
    hours, wd, gridHW, heat, days, months: [...months.values()].sort((a, b) => a.k - b.k), unique: bag.size, bag, emo: ranked(emo), re: ranked(re), combos: ranked(combos), hosts: ranked(hosts), swears: ranked(swears), greets: ranked(greets), laughW: ranked(laughW), abbr: ranked(abbr), nicks: ranked(nicks), qs: ranked(qs).filter((x) => x[1] > 1), topics: ranked(topics),
    longest, shortest, mostEmoji, mostReact, longWord, reply: { n: replies.length, mean, median: median(replies), fastest, slowest }, sessions: sessions.length, longSession: maxBy(ses, (s) => s.ms), bigSessions: ses.sort((a, b) => b.n + b.react * 2 - a.n - a.react * 2).slice(0, 5), streak: streakOf(day), gap, revive, chatStreak: maxBy(chat, (c) => c.s.n),
    peak: { min: peak(B.min), hour: peak(B.hour), day: peak(heat), week: peak(B.week), month: peak(new Map([...months].map(([k, v]) => [k, v.n]))), year: peak(B.year) },
  };
}
export const topWords = (bag, everyday, n = 40, hide = new Set()) => ranked(bag).filter(([w]) => w.length > (everyday ? 1 : 2) && !hide.has(w) && (everyday || (!STOP.has(w) && !COMMON.has(w) && !isLaugh(w)))).slice(0, n);

// Personliga utmärkelser: id, svenska, engelska, vad som mäts, ikon, värde, text, minsta värde
const per = (k, min = 20) => (p) => (p.n >= min ? p[k] / p.n : 0), pct = (x) => (x * 100 < 10 ? (x * 100).toFixed(1).replace('.', ',') : Math.round(x * 100)) + ' %';
export const AWARDS = [
  ['bestie', 'Bästisen', 'The Bestie', 'Flest meddelanden mellan er', '👑', (p, S) => (p.id === S.me ? 0 : S.priv.find((t) => t.th.members.has(p.id))?.n || 0), (v, f) => f.num(v) + ' meddelanden'],
  ['talk', 'Pratkvarnen', 'The Talkative One', 'Skrev flest meddelanden', '💬', (p) => p.n, (v, f) => f.num(v) + ' meddelanden'],
  ['novel', 'Romanförfattaren', 'The Novelist', 'Längst meddelanden', '📖', (p) => (p.n >= 20 ? p.words / p.n : 0), (v) => v.toFixed(1).replace('.', ',') + ' ord per meddelande'],
  ['silent', 'Musslan', 'The Silent One', 'Skrev minst av alla', '🐚', (p, S) => (S.people.length > 3 ? 1 / p.n : 0), (v, f) => f.num(Math.round(1 / v)) + ' meddelanden'],
  ['night', 'Nattugglan', 'The Night Owl', 'Mest mellan midnatt och fem', '🦉', (p) => (p.n >= 20 ? p.hours.slice(0, 5).reduce((a, b) => a + b) / p.n : 0), (v) => pct(v) + ' på natten'],
  ['early', 'Morgontuppen', 'The Early Bird', 'Mest mellan fem och åtta', '🐓', (p) => (p.n >= 20 ? p.hours.slice(5, 8).reduce((a, b) => a + b) / p.n : 0), (v) => pct(v) + ' på morgonen'],
  ['curious', 'Frågelådan', 'The Curious One', 'Ställer flest frågor', '🔎', per('q'), (v) => pct(v) + ' är frågor'],
  ['swear', 'Svordomsministern', 'The Swear Master', 'Flest svordomar', '🤬', (p) => p.swear, (v, f) => f.num(v) + ' svordomar'],
  ['scream', 'SKRIKHALSEN', 'The Screamer', 'Mest i versaler', '📢', (p) => p.caps, (v, f) => f.num(v) + ' gånger'],
  ['love', 'Hjärtegrynet', 'The Romantic', 'Flest hjärtan', '💖', (p) => p.hearts, (v, f) => f.num(v) + ' hjärtan'],
  ['fun', 'Ståupparen', 'The Comedian', 'Får andra att skratta mest', '😂', (p, S) => (S.wa ? p.fun.cracks : p.made), (v, f) => f.num(v) + ' skratt'],
  ['drama', 'Dramaten', 'The Dramatic One', 'Flest utropstecken', '🎭', per('bang'), (v) => pct(v) + ' med utropstecken'],
  ['lost', 'Vilse i pannkakan', 'The Confused One', 'Fattar minst', '🥞', (p) => p.confused, (v, f) => f.num(v) + ' förvirrade meddelanden'],
  ['spam', 'Kulsprutan', 'The Spammer', 'Flest meddelanden i rad', '🚨', (p) => (p.run > 2 ? p.run : 0), (v, f) => f.num(v) + ' i rad'],
  ['link', 'Länkcentralen', 'The Link Master', 'Delar flest länkar', '🔗', (p) => p.link - p.reel, (v, f) => f.num(v) + ' länkar'],
  ['photo', 'Hovfotografen', 'The Photographer', 'Flest bilder och videor', '📸', (p) => p.photo + p.video || p.lost, (v, f) => f.num(v) + ' bilder och annat'],
  ['reel', 'Reelslangaren', 'The Reel Dealer', 'Delar flest reels', '🎞️', (p) => p.reel, (v, f) => f.num(v) + ' reels'],
  ['ghost', 'Spöket', 'The Ghost', 'Längst svarstid', '👻', (p) => (p.fast > 3e4 ? p.fast : 0), (v, f) => 'svarar efter ' + f.dur(v)],
  ['speed', 'Snabbskytten', 'The Speed Demon', 'Svarar snabbast', '⚡', (p) => (p.fast == null ? 0 : 1 / (p.fast + 1)), (v, f) => 'svarar efter ' + f.dur(1 / v - 1)],
  ['pod', 'Poddaren', 'The Podcaster', 'Flest röstmeddelanden', '🎙️', (p) => p.voice, (v, f) => f.num(v) + ' röstmeddelanden'],
  ['copy', 'Papegojan', 'The Copycat', 'Skriver samma sak som någon just skrev', '🦜', (p) => p.copy, (v, f) => f.num(v) + ' härmningar'],
  ['last', 'Sista ordet', 'The Last Word', 'Avslutar flest samtal', '🎤', (p) => p.ends, (v, f) => f.num(v) + ' samtal'],
  ['ice', 'Isbrytaren', 'The Icebreaker', 'Startar flest samtal', '🧊', (p) => p.starts, (v, f) => f.num(v) + ' samtal'],
  ['emoji', 'Emojifabriken', 'The Emoji King', 'Flest emojis', '🤩', (p) => p.emoji, (v, f) => f.num(v) + ' emojis'],
  ['double', 'Ivrigast', 'The Double Texter', 'Skriver igen innan någon svarat', '📲', (p) => p.double, (v, f) => f.num(v) + ' gånger'],
  ['dict', 'Ordboken', 'The Dictionary', 'Störst ordförråd', '📚', (p) => p.vocabN, (v, f) => f.num(v) + ' olika ord'],
  ['back', 'Zombien', 'The Comeback', 'Tillbaka efter längst tystnad', '🧟', (p) => (p.back > 14 * DAY ? p.back : 0), (v, f) => 'borta i ' + f.dur(v)],
  ['mini', 'Telegrammet', 'The Minimalist', 'Kortast meddelanden', '✂️', (p) => (p.n >= 20 && p.words ? p.n / p.words : 0), (v) => (1 / v).toFixed(1).replace('.', ',') + ' ord per meddelande'],
  ['loyal', 'Trotjänaren', 'The Loyal One', 'Här flest dagar', '🐕', (p) => p.nDays, (v, f) => f.num(v) + ' dagar'],
  ['react', 'Reaktorn', 'The Reactor', 'Ger flest reaktioner', '☢️', (p) => p.gives, (v, f) => f.num(v) + ' reaktioner'],
  ['delete', 'Ångerköparen', 'The Regretter', 'Raderar flest meddelanden', '🫣', (p) => p.fun.del, (v, f) => f.num(v) + ' raderade', 'wa'],
  ['edit', 'Petimätern', 'The Editor', 'Ändrar oftast i efterhand', '✏️', (p) => p.fun.edit, (v, f) => f.num(v) + ' ändrade', 'wa'],
  ['poll', 'Demokraten', 'The Pollster', 'Startar flest omröstningar', '🗳️', (p) => p.fun.poll, (v, f) => f.num(v) + ' omröstningar', 'wa'],
  ['tagged', 'Efterlyst', 'The Wanted One', 'Blir taggad mest', '📣', (p) => p.fun.tagged, (v, f) => f.num(v) + ' taggningar', 'wa'],
  ['late', 'Tidsoptimisten', 'The Late One', 'Oftast sen eller på väg', '🏃', (p) => p.fun.late, (v, f) => f.num(v) + ' gånger'],
  ['cancel', 'Avbokaren', 'The Canceller', 'Hinner, orkar eller kan inte', '🛋️', (p) => p.fun.cancel, (v, f) => f.num(v) + ' gånger'],
  ['sorry', 'Fridstiftaren', 'The Apologizer', 'Ber om ursäkt mest', '🕊️', (p) => p.fun.sorry, (v, f) => f.num(v) + ' ursäkter'],
  ['work', 'Arbetsskygg', 'The Slacker', 'Skriver mest vardagar nio till fyra', '🗂️', (p) => (p.n >= 20 ? p.fun.work / p.n : 0), (v) => pct(v) + ' på arbetstid'],
  ['party', 'Festprissen', 'The Party Animal', 'Skriver mest på helgnätterna', '🪩', (p) => (p.n >= 20 ? p.fun.party / p.n : 0), (v) => pct(v) + ' på helgnätter'],
  ['first', 'Väckarklockan', 'The Alarm Clock', 'Säger dagens första ord oftast', '⏰', (p) => p.fun.first, (v, f) => f.num(v) + ' dagar'],
  ['wall', 'Pratar med väggen', 'The Ignored One', 'Flest frågor utan svar på tre timmar', '🧱', (p) => p.fun.ignored, (v, f) => f.num(v) + ' frågor'],
  ['okay', 'Ok-generalen', 'The OK General', 'Svarar bara ok', '🆗', (p) => p.fun.okay, (v, f) => f.num(v) + ' ok'],
  ['ego', 'Huvudpersonen', 'The Main Character', 'Skriver mest om jag, mig och mitt', '🪞', (p) => (p.n >= 20 ? p.fun.ego / p.n : 0), (v) => pct(v) + ' handlar om mig'],
].map(([id, sv, en, what, icon, f, fmt, only]) => ({ id, sv, en, what, icon, f, fmt, only }));
export function awards(S, f, withMe = true) {
  const act = S.people.filter((p) => withMe || p.id !== S.me);
  return AWARDS.filter((a) => (a.id !== 'bestie' || S.priv.length) && (a.only !== 'wa' || S.wa) && (a.id !== 'react' || S.reactions)).map((a) => { const l = act.map((p) => [p, a.f(p, S)]).filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1] || y[0].n - x[0].n); return { ...a, top: l.slice(0, 3).map(([p, v]) => ({ id: p.id, text: a.fmt(v, f) })) }; });
}
// En egen titel till var och en: den utmärkelse där personen sticker ut mest mot snittet.
export function crew(S, f) {
  const cand = []; for (const a of AWARDS) { if (['bestie', 'silent', 'back'].includes(a.id)) continue; const v = S.people.map((p) => a.f(p, S)), mean = v.reduce((x, y) => x + y, 0) / (v.length || 1); if (mean > 0) S.people.forEach((p, i) => v[i] > 0 && cand.push({ p, a, v: v[i], s: Math.min(v[i] / mean, 5) })); }
  cand.sort((x, y) => y.s - x.s); const used = new Set(), out = new Map(); for (const x of cand) if (!out.has(x.p.id) && !used.has(x.a.id)) { used.add(x.a.id); out.set(x.p.id, { award: x.a, text: x.a.fmt(x.v, f) }); }
  return S.people.map((p) => ({ id: p.id, n: p.n, ...out.get(p.id) }));
}
// Chattpersonlighet: det som skiljer personen mest från snittet av alla i urvalet.
const TRAITS = [['skriver mitt i natten', (p) => p.hours.slice(0, 5).reduce((a, b) => a + b) / p.n], ['är uppe före alla andra', (p) => p.hours.slice(5, 8).reduce((a, b) => a + b) / p.n], ['skriver långa utläggningar', (p) => p.words / p.n], ['håller det kort', (p) => p.n / (p.words + p.n)], ['frågar om allt', (p) => p.q / p.n], ['svär som en borstbindare', (p) => p.swear / p.n], ['skrattar åt det mesta', (p) => p.laughs / p.n], ['får andra att skratta', (p) => p.made / p.n], ['strör hjärtan', (p) => p.hearts / p.n], ['pratar emoji', (p) => p.emoji / p.n], ['SKRIKER GÄRNA', (p) => p.caps / p.n], ['skickar reels i stället för ord', (p) => p.reel / p.n], ['dokumenterar allt med bilder', (p) => (p.photo + p.video) / p.n], ['pratar hellre in än skriver', (p) => p.voice / p.n], ['svarar blixtsnabbt', (p) => (p.fast == null ? 0 : 1 / (p.fast + 20000))], ['tar god tid på sig att svara', (p) => p.fast || 0], ['ger beröm', (p) => p.praise / p.n], ['drar igång samtalen', (p) => p.starts / p.n], ['älskar utropstecken', (p) => p.bang / p.n], ['reagerar på allt', (p) => p.gives / p.n]];
export function personality(p, S) {
  if (p.n < 20) return []; const act = S.people.filter((x) => x.n >= 20);
  return TRAITS.map(([t, f]) => { const mean = act.reduce((a, x) => a + f(x), 0) / act.length; return [t, mean ? f(p) / mean : 0]; }).filter((x) => x[1] > 1.15).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]);
}
