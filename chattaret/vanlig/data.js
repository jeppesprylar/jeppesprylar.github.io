import { listZip } from './zip.js?v=7';
import { readWhatsApp, fromZip } from '../wa.js?v=1';
import { newFun, addFun, pairList, hhmm } from '../kul.js?v=1';

/* ---------- Inläsning ---------- */

const strict = new TextDecoder('utf-8', { fatal: true });
// Instagram skriver å, ä, ö och emojis som felkodade tecken. Rätta bara när det verkligen är så.
export function fix(s) {
  if (typeof s !== 'string' || !/[\x80-\xff]/.test(s) || /[^\x00-\xff]/.test(s)) return s || '';
  try { return strict.decode(Uint8Array.from(s, (c) => c.charCodeAt(0))); } catch { return s; }
}

const REACT = /^(liked an? message|gillade (ett|ditt) meddelande|reacted .{1,14} to (your|a|the) message|reagerade (med )?.{1,14} (på|till) .*meddelande.*)\s*\.?$/i;
const ATTACH = /(sent an attachment|sent a (photo|video|voice message|reel|post|story|gif|sticker)|shared a (story|post|reel)|skickade (en|ett) (bilaga|bild|foto|video|röstmeddelande|reel|inlägg|händelse|gif|klistermärke|bilagor))\.?$/i;
const SYSTEM = /(changed the |named the group|created the group|added .+ to the group|removed .+ from the group|left the (group|chat)|joined the (group|call|video chat)|started an? (video chat|audio call|video call|call|poll|live)|(video chat|audio call|call) ended|set (the|your|his|her|their|own) .*nickname|pinned a message|unpinned a message|turned (on|off) |made .+ an? admin|missed an? |ändrade (temat|gruppens|gruppfoto|chatt|smeknamn)|gav gruppen namnet|döpte gruppen|skapade gruppen|la(de)? till .+ i gruppen|tog bort .+ (från|ur) gruppen|lämnade (gruppen|chatten)|gick med i|startade ett? .*(samtal|videochatt|omröstning)|missade ett? |fäste ett meddelande|aktiverade |inaktiverade |avslutade)/i;

function toMessage(m) {
  const by = fix(m.sender_name ?? m.senderName ?? '').trim();
  const t = +(m.timestamp_ms ?? m.timestamp);
  if (!by || !t || m.isUnsent || m.is_unsent) return null;
  let text = fix(m.content ?? m.text ?? '').trim();
  if (!m.wa && REACT.test(text)) return null;
  const media = Array.isArray(m.media) ? m.media.map((x) => String(x.uri || '')) : [];
  const ext = (re) => media.filter((u) => re.test(u)).length;
  const link = String(m.share?.link || (/^https?:\/\/(www\.)?(instagram|tiktok)\.\S+$/i.test(text) ? text : ''));
  const o = {
    by, t, text: '',
    photo: (m.photos?.length || 0) + ext(/\.(jpe?g|png|webp|heic)$/i),
    video: (m.videos?.length || 0) + ext(/\.(mp4|mov|webm)$/i),
    voice: (m.audio_files?.length || 0) + ext(/\.(m4a|aac|mp3|wav|ogg|opus)$/i),
    share: m.share || link ? 1 : 0, reel: /\/reels?\/|tiktok\./i.test(link) ? 1 : 0,
    react: (m.reactions || []).map((r) => ({ e: fix(r.reaction).trim(), by: fix(r.actor).trim() })).filter((r) => r.e),
  };
  if (m.wa) { for (const k of ['photo', 'video', 'voice']) o[k] += m[k] || 0; o.media = m.lost || m.sticker || m.gif ? 1 : 0; for (const k of ['del', 'edit', 'poll', 'tags']) if (m[k]) o[k] = m[k]; o.text = text; return o; }
  const rich = o.photo + o.video + o.voice + o.share;
  if (ATTACH.test(text) && text.length < 90 + by.length) text = '';
  const own = text.toLowerCase().startsWith(by.toLowerCase() + ' ') || /^(you|du) /i.test(text);
  if (m.call_duration !== undefined || (own && !rich && text.length < 200 && SYSTEM.test(text))) return null;
  o.text = text;
  return o;
}

export async function readFiles(files, onStep = () => {}) {
  const entries = [], chats = []; let html = false;
  for (const f of files) {
    if (/\.json$/i.test(f.name)) entries.push({ name: f.webkitRelativePath || f.name, text: () => f.text() });
    else if (/\.html?$/i.test(f.name)) html = true;
    else if (/\.txt$/i.test(f.name) || f.type === 'text/plain') chats.push({ chat: f.name, text: () => f.text() });
    else {
      const l = await listZip(f); chats.push(...fromZip(l, f.name));
      entries.push(...l.filter((e) => /\.json$/i.test(e.name)));
      if (l.some((e) => /message_\d+\.html$/i.test(e.name))) html = true;
    }
  }
  const inbox = entries.filter((e) => /(^|\/)message_\d+\.json$/i.test(e.name));
  const use = [...(inbox.length ? inbox : entries), ...chats];
  const threads = new Map(), seen = new Set();
  for (let i = 0; i < use.length; i++) {
    if (i % 8 === 0) { onStep(i / use.length); await new Promise((r) => setTimeout(r)); }
    let j; try { const s = await use[i].text(); j = use[i].chat ? readWhatsApp(s, use[i].chat) : JSON.parse(s); } catch (e) { if (e.message === 'låst-zip') throw e; continue; }
    if (!j || !Array.isArray(j.messages) || !Array.isArray(j.participants)) continue;
    const people = j.participants.map((p) => fix(typeof p === 'string' ? p : p?.name).trim()).filter(Boolean);
    const title = fix(j.title ?? j.threadName ?? '').replace(/_\d+$/, '').trim();
    const dir = (use[i].name || '').replace(/[^/]*$/, '');
    const key = j.thread_path || (/message_\d+\.json$/i.test(use[i].name) && dir) || title + '|' + people.join();
    let th = threads.get(key);
    if (!th) threads.set(key, th = { key, title: title || people.join(', '), people: new Set(), msgs: [], wa: !!j.wa, coarse: !!j.coarse, isGroup: !!j.group });
    people.forEach((p) => th.people.add(p));
    for (const raw of j.messages) {
      const m = toMessage(raw); if (!m) continue;
      const id = key + '|' + m.t + '|' + m.by + '|' + m.text; // samma fil kan ha lagts in två gånger
      if (seen.has(id)) continue;
      seen.add(id); th.msgs.push(m);
    }
  }
  const list = [...threads.values()].filter((t) => t.msgs.length);
  if (!list.length) throw new Error(html ? 'html' : chats.length ? 'inte-whatsapp' : 'tomt');
  for (const t of list) { t.msgs.sort((a, b) => a.t - b.t); t.group = new Set([...t.people, ...t.msgs.map((m) => m.by)]).size > 2 || t.isGroup; }
  return list.sort((a, b) => b.group - a.group || b.msgs.length - a.msgs.length);
}

export const yearsOf = (th) => {
  const y = new Map();
  for (const m of th.msgs) { const k = new Date(m.t).getFullYear(); y.set(k, (y.get(k) || 0) + 1); }
  return [...y].sort((a, b) => b[0] - a[0]);
};

/* ---------- Statistik ---------- */

const STOP = new Set(`aldrig alltid egentligen iallafall aldri och att det som en ett på är av för med till den har de inte om jag du vi ni han hon hen dom dem sig sin sitt sina min mitt mina din ditt dina vår vårt våra er ert era i å o e så men eller var vad när där här hur då nu man kan ska skall skulle vill ville får fick blir blev bli vara varit hade ha haft gör göra gjorde går gå gick kommer komma kom säger sa säga från upp ut in ner över under efter före vid hos mot mellan utan också bara även än ju väl nog typ liksom alltså kanske ja nej jo aa aha ok okej okay mm hm ah oj yes no nä näe nää jaha jag's mig dig honom henne oss alla allt någon något några ingen inget inga andra annan annat detta denna dessa vilken vilket vilka vem mycket mer mest lite få bra ser se såg tar ta tog finns måste borde lär tror vet veta tycker tänker tänkte känns själv igen redan sen sedan idag imorgon igår väldigt helt lika samma just precis faktiskt iaf iofs asså ba bah the a an and or but to of in on at is are was were be been it its it's this that these those you your we they he she his her i i'm im me my for with not no yes do does did don't dont can can't will would so if as by from up out just like get got have has had what when where who how there here then than too very ok okay all some any one via http https www com något hela lol haha hahaha hahahaha hehe hihi heh ha omg fan`.split(/\s+/));
// Vardagsord som inte säger något om just den här gruppen.
const COMMON = new Set(`måndag tisdag onsdag torsdag fredag lördag söndag måndagen tisdagen onsdagen torsdagen fredagen lördagen söndagen helgen helg vecka veckan veckor månad januari februari mars april maj juni juli augusti september oktober november december morgon morgonen kväll kvällen ikväll natt natten dag dagen dagar dagens år året timme timmar minut minuter minuten klockan tid tiden tider gång gången gånger ett två tre fyra fem sex sju åtta nio tio elva tolv tjugo hundra halv första andra tredje sista nästa förra hej hejsan hallå tjena morrn godmorgon godnatt tack tackar tackor grattis förlåt sorry snälla absolut visst självklart javisst japp jepp jajamen nope nice najs perfekt toppen grymt kul roligt rolig trevligt härligt skönt snyggt snygg fint fin fina bättre bäst bästa dåligt dålig sämre bara riktigt verkligen ganska rätt fel sant sanning klart klar klara färdig säkert säker troligen antagligen möjligt förmodligen ungefär nästan alldeles ens ändå annars dock därför eftersom medan innan sedan tills trots även istället tillsammans ensam borta hemma hem hemåt ute inne uppe nere framme fram tillbaka bort dit hit någonstans överallt alltihop allting ingenting någonting nånting nåt nån några nåra sån sådan såna sådana sånt sådant varandra egen eget egna hela halva båda bägge flera fler många massa massor mindre minst större störst stor stort stora liten litet små lilla lång långt långa kort korta gammal gamla ny nytt nya ung snabbt snabb snart strax direkt nyss tidigt tidigare sent senare senast sena ibland ofta oftast fortfarande hittills länge förut åka åker åkte åkt köra kör körde kört köpa köper köpte köpt äta äter åt ätit dricka dricker sova sover sov sovit jobba jobbar jobbade jobb jobbet skola skolan träffa träffas träffade ses sågs setts hänga hänger hängde hämta hämtar hämtade lämna lämnar lämnade skriva skriver skrev skrivit ringa ringer ringde läsa läser läste kolla kollar kollade kollat titta tittar tittade hitta hittar hittade hittat hör höra hörde hört prata pratar pratade fråga frågar frågade frågan svara svarar svarade svar skicka skickar skickade skickat visa visar visade använda använder börja börjar började börjat sluta slutar slutade slut sluta stanna stannar vänta väntar väntade behöva behöver behövde behövs bruka brukar brukade försöka försöker försökte hinna hinner hann hjälpa hjälper hjälp hoppas tyckte tyckt trodde trott visste mena menar menade betyder glömma glömde glömt minns kunde kunnat skulle velat fått blivit sagt gjort gått kommit tagit tagna gett ger ge gav lägga lägger la lagt sätta sätter satte sitta sitter satt stå står stod ligga ligger låg hålla håller höll låta låter lät känner kände känna leva lever fungerar funkar funkade funka spelar spela passar passa älskar älska gillar gilla vågar orkar orka slipper låta räcker kostar betala betalar folk människor person personer barn barnen mamma pappa kille tjej grej grejer grejen sak saker saken sätt sida bild bilder bilden film video länk länken mat maten kaffe pengar kronor hus huset bil bilen buss tåg telefon mobil mobilen problem idé plan plats platsen stan ställe ställe del delen nog precis exakt speciellt särskilt eventuellt annorlunda enda ena varje varför varifrån vars samt såklart givetvis gärna helst hellre tyvärr kvar igång iväg förbi redo trött sjuk hungrig glad ledsen arg good know think want need see come going time day today people really well yeah thanks thank love back make about could should now more much good only into over because first new right`.split(/\s+/));
const POLITE = /grattis|födelsedag|god jul|gott nytt|god natt|god morgon|trevlig helg|tack (så|för)|tack snälla|hur mår|hur är läget|vad händer|vad gör/;
const LAUGH = /^(😂|🤣|😹|😆|😅|💀|☠)/u;
const PIC = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('sv', { granularity: 'grapheme' }) : null;
const emojis = (s) => (PIC.test(s) ? (seg ? [...seg.segment(s)].map((x) => x.segment) : [...s]).filter((g) => PIC.test(g) && !/^[\d#*©®™]/.test(g)).map(plain) : []);
const plain = (e) => { const x = e.replace(/[\u{1F3FB}-\u{1F3FF}]/gu, ''); return x === '❤' ? '❤️' : x; };
const wordsOf = (s) => s.toLowerCase().replace(/https?:\/\/\S+|@[\p{L}\d._]+/gu, ' ').match(/\p{L}[\p{L}'’-]*/gu) || [];
const HOUR = 36e5, DAY = 864e5;
export const SILENT = 8 * HOUR;
const dayIndex = (t, y) => { const d = new Date(t); return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(y, 0, 1)) / DAY); };
const top = (list, f) => list.reduce((a, b) => (f(b) > f(a) ? b : a), list[0]);
const count = (map, k, n = 1) => map.set(k, (map.get(k) || 0) + n);
const ranked = (map) => [...map].sort((a, b) => b[1] - a[1]);

export function analyse(th, year, others = []) {
  const from = +new Date(year, 0, 1), to = +new Date(year + 1, 0, 1);
  const ms = th.msgs.filter((m) => m.t >= from && m.t < to);
  const P = new Map();
  const person = (n) => {
    if (!P.has(n)) P.set(n, { id: n, n: 0, words: 0, media: 0, photos: 0, voice: 0, shares: 0, reels: 0, night: 0, morning: 0, weekend: 0, laughs: 0, gives: 0, q: 0, caps: 0, emoji: 0, kills: 0, starts: 0, emo: new Map(), quick: [], streak: 0, days: new Set(), hours: Array(24).fill(0) });
    return P.get(n);
  };
  const active = new Set(ms.map((m) => m.by));
  // De som lämnat gruppen ligger kvar som avsändare, de tysta finns bara i deltagarlistan.
  for (const n of [...th.people, ...active]) person(n);

  const nDays = Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / DAY);
  const days = Array(nDays).fill(0), emo = new Map();
  const S = { media: 0, photos: 0, videos: 0, voice: 0, shares: 0, reels: 0, words: 0, reactions: 0 };
  let run = 0, gap = null;
  ms.forEach((m, i) => {
    const p = person(m.by), d = new Date(m.t), h = d.getHours(), w = wordsOf(m.text), prev = ms[i - 1];
    p.n++; p.media += m.media || 0; p.words += w.length; p.photos += m.photo + m.video; p.voice += m.voice; p.shares += m.share; p.reels += m.reel; p.hours[h]++;
    if (h < 5) p.night++; if (h >= 5 && h < 8) p.morning++; if (d.getDay() % 6 === 0) p.weekend++;
    if (m.text.includes('?')) p.q++;
    if (/\p{Lu}{3}/u.test(m.text) && m.text === m.text.toUpperCase()) p.caps++;
    const di = dayIndex(m.t, year); days[di]++; p.days.add(di);
    S.photos += m.photo; S.media += m.media || 0; S.videos += m.video; S.voice += m.voice; S.shares += m.share; S.reels += m.reel; S.words += w.length;
    for (const e of emojis(m.text)) { count(emo, e); count(p.emo, e); p.emoji++; }
    for (const r of m.react) {
      count(emo, plain(r.e)); S.reactions++;
      if (r.by && P.has(r.by)) P.get(r.by).gives++;
      if (LAUGH.test(r.e) && r.by !== m.by) p.laughs++;
    }
    run = prev && prev.by === m.by ? run + 1 : 1; p.streak = Math.max(p.streak, run);
    if (prev) {
      const g = m.t - prev.t;
      if (g >= SILENT) { person(prev.by).kills++; p.starts++; }
      if (g < 2 * HOUR && prev.by !== m.by) p.quick.push(th.coarse && g < 6e4 ? 29999 : g);
      if (!gap || g > gap.ms) gap = { ms: g, from: prev.t, to: m.t, last: prev.by, broke: m.by };
    }
  });
  const people = [...P.values()].sort((a, b) => b.n - a.n);
  for (const p of people) { p.quick.sort((a, b) => a - b); p.reply = p.quick.length >= 10 ? p.quick[p.quick.length >> 1] : null; p.days = p.days.size; }

  const F = addFun(newFun(), ms, { group: P.size > 2, names: new Set(P.keys()), end: Math.min(to, Date.now()) });
  for (const p of people) { Object.assign(p, { fun: F.per.get(p.id) || {} }); if (!S.reactions) p.laughs = p.fun.cracks || 0; }
  const { words, sayings } = language(ms, others.filter((o) => o !== th));
  const best = !S.reactions ? ms.filter((m) => m.hit > 1 && m.text.length > 7 && m.text.length <= 220 && !/https?:/.test(m.text)).sort((a, b) => b.hit - a.hit || a.text.length - b.text.length).slice(0, 12).map((m) => ({ by: m.by, t: m.t, text: m.text, n: m.hit, e: [], laughed: true })) : ms.filter((m) => m.react.length > 1 && m.text && m.text.length <= 220).sort((a, b) => b.react.length - a.react.length || a.text.length - b.text.length).slice(0, 12)
    .map((m) => ({ by: m.by, t: m.t, text: m.text, n: m.react.length, e: ranked(m.react.reduce((k, r) => (count(k, plain(r.e)), k), new Map())).slice(0, 4) }));
  const peak = days.reduce((a, c, i) => (c > days[a] ? i : a), 0);
  const act = people.filter((p) => p.n);
  const night = top(act, (p) => p.night), kill = top(act, (p) => p.kills), fun = top(act, (p) => p.laughs), emo1 = top(act, (p) => p.emoji);
  const champ = (k, min = 3) => { const l = act.filter((p) => p.fun[k] >= min).sort((a, b) => b.fun[k] - a.fun[k]); return l.length ? { p: l[0], n: l[0].fun[k], second: l[1] ? { id: l[1].id, n: l[1].fun[k] } : null } : null; }, pair = P.size > 2 ? pairList(F, 2) : [];
  // Saknar filen länkar till reels räknas alla delade inlägg i stället.
  const isReel = S.reels >= 3, sk = isReel ? 'reels' : 'shares', sharer = top(act, (p) => p[sk]);
  const R = {
    group: th.title, year, wa: !!th.wa, noReact: !S.reactions,
    pair: pair[0]?.n >= 10 ? { ...pair[0], second: pair[1] || null } : null, work: (() => { const p = top(act.filter((p) => p.n >= 20 && p.fun.work >= 10), (p) => p.fun.work / p.n); return p ? { p, n: p.fun.work, pct: Math.round((100 * p.fun.work) / p.n) } : null; })(), late: champ('late'), ignored: champ('ignored'), regret: champ('del', 2), soon: F.sum.soon, haha: F.haha && { ...F.haha, by: F.haha.m.by }, latest: F.latest && { by: F.latest.m.by, at: hhmm(F.latest.v), t: F.latest.m.t }, total: ms.length, people, ...S, days, activeDays: days.filter(Boolean).length,
    night: night?.night >= 5 ? night : null, emojier: emo1?.emoji >= 3 ? { p: emo1, n: emo1.emoji, top: ranked(emo1.emo).slice(0, 7).map((x) => x[0]), second: act.filter((p) => p !== emo1 && p.emoji).sort((a, b) => b.emoji - a.emoji)[0] || null } : null, ghost: people.length > 2 ? people[people.length - 1] : null,
    reeler: sharer?.[sk] >= 3 ? { p: sharer, n: sharer[sk], all: S[sk], word: isReel ? 'reels' : 'inlägg', second: act.filter((p) => p !== sharer && p[sk]).sort((a, b) => b[sk] - a[sk]).slice(0, 1).map((p) => ({ id: p.id, n: p[sk] }))[0] } : null,
    funny: fun?.laughs >= 3 ? fun : null, killer: kill?.kills >= 3 ? kill : null,
    best, words, sayings, emoji: ranked(emo).slice(0, 6), peak: { i: peak, n: days[peak], date: +new Date(year, 0, 1 + peak) }, gap: gap && gap.ms > 6 * HOUR ? gap : null,
  };
  titles(R);
  return R;
}

// Gruppens egna ord och uttryck: sådant som återkommer här men varken är vardagssvenska eller lika vanligt i de andra chattarna.
function language(ms, others) {
  const parts = (text) => text.replace(/https?:\/\/\S+/g, ' ').split(/[.!?;:()\n]+/).map(wordsOf).filter((a) => a.length);
  const docs = ms.filter((m) => m.text).map((m) => ({ by: m.by, day: new Date(m.t).toDateString(), parts: parts(m.text) }));
  const back = others.flatMap((o) => o.msgs.slice(-8000)).filter((m) => m.text).map((m) => parts(m.text));
  // Minst dubbelt så vanligt här som i de andra chattarna, om det finns tillräckligt att jämföra med.
  const ours = (c, b) => back.length < 500 || c / docs.length > (2 * (b + 1)) / back.length;

  const uni = new Map(), who = new Map(), bg = new Map();
  for (const d of docs) for (const a of d.parts) for (const w of a) { count(uni, w); if (!who.has(w)) who.set(w, new Set()); who.get(w).add(d.by); }
  for (const p of back) for (const a of p) for (const w of a) if (uni.has(w)) count(bg, w);
  const min = Math.max(3, Math.round(docs.length / 2500));
  const words = ranked(uni).filter(([w, c]) => c >= min && w.length > 2 && who.get(w).size > 1 && !STOP.has(w) && !COMMON.has(w) && !/^(ha|he|hi|a|h){3,}$/.test(w) && ours(c, bg.get(w) || 0)).slice(0, 40).map(([w, c]) => ({ w, c }));

  // Två till sex ord i följd. En längre följd räknas bara om båda dess kortare delar är vanliga, så att stora chattar inte fyller minnet.
  let prev = new Set([...uni].filter(([, c]) => c >= min).map(([w]) => w)); const found = new Map();
  for (let n = 2; n <= 6 && prev.size; n++) {
    const level = new Map();
    for (const d of docs) {
      const seen = new Set();
      for (const a of d.parts) for (let i = 0; i + n <= a.length; i++) {
        if (!prev.has(a.slice(i, i + n - 1).join(' ')) || !prev.has(a.slice(i + 1, i + n).join(' '))) continue;
        const k = a.slice(i, i + n).join(' '); if (seen.has(k)) continue; seen.add(k);
        let x = level.get(k); if (!x) level.set(k, x = { w: k, n, c: 0, whole: 0, by: new Map(), days: new Set() });
        x.c++; count(x.by, d.by); x.days.add(d.day); if (a.length === n) x.whole++;
      }
    }
    prev = new Set(); for (const [k, x] of level) if (x.c >= min) { prev.add(k); found.set(k, x); }
  }
  const cand = [...found.values()].filter((x) => {
    const a = x.w.split(' '), own = a.filter((w) => !STOP.has(w)).length;
    return own && (own > 1 || x.n > 2) && a.some((w) => !STOP.has(w) && !COMMON.has(w)) && new Set(a).size > 1 && x.by.size > 1 && x.days.size > 2 && !POLITE.test(x.w);
  });
  const want = new Set(cand.map((x) => x.w)), seenBack = new Map();
  if (want.size) for (const p of back) { const s = new Set(); for (const a of p) for (let n = 2; n <= 6; n++) for (let i = 0; i + n <= a.length; i++) { const k = a.slice(i, i + n).join(' '); if (want.has(k)) s.add(k); } for (const k of s) count(seenBack, k); }
  const score = (x) => { const a = x.w.split(' '), edge = STOP.has(a[0]) + STOP.has(a[a.length - 1]) * 2; return x.c * (1 + (2 * x.whole) / x.c) * (0.6 + x.n * 0.2) * (x.whole > x.c / 2 ? 1 : 0.65 ** edge); };
  const sayings = [], has = (a, b) => ` ${a} `.includes(` ${b} `);
  for (const x of cand.filter((x) => ours(x.c, seenBack.get(x.w) || 0)).map((x) => ({ ...x, s: score(x) })).sort((a, b) => b.s - a.s)) {
    if (sayings.some((y) => has(x.w, y.w) || has(y.w, x.w))) continue;
    const top = ranked(x.by)[0]; sayings.push({ w: x.w, c: x.c, by: top[0], n: top[1] }); if (sayings.length >= 20) break;
  }
  return { words, sayings };
}

const nf = new Intl.NumberFormat('sv-SE');
export const num = (n) => nf.format(n).replace(/[\u00a0\u202f]/g, ' ');
const pct = (a, b) => Math.round((100 * a) / b) + ' %';

// Alla får en egen titel: den egenskap där personen sticker ut mest jämfört med resten av gruppen.
function titles(R) {
  const act = R.people.filter((p) => p.n), few = Math.min(25, R.total / R.people.length / 3);
  const T = [
    ['Motorn', (p) => p.n, (p) => num(p.n) + ' meddelanden', 1.1],
    ['Reelsmaskinen', (p) => p.shares, (p) => num(p.shares) + ' delningar', 1.15],
    R.photos + R.videos ? ['Fotografen', (p) => p.photos, (p) => num(p.photos) + ' bilder', 1.1] : ['Fotografen', (p) => p.media, (p) => num(p.media) + ' bilder och annat', 1.1],
    ['Poddaren', (p) => p.voice, (p) => num(p.voice) + ' röstmeddelanden', 1.1],
    ['Skrattmagneten', (p) => p.laughs, (p) => num(p.laughs) + ' skratt', 1.15],
    ...[['Ångerköparen', 'del', 'raderade ', 1.1], ['Tidsoptimisten', 'late', 'sen eller på väg ', 1.05], ['Avbokaren', 'cancel', 'kunde inte ', 1.05], ['Fridstiftaren', 'sorry', 'bad om ursäkt ', 0.95], ['Väckarklockan', 'first', 'först ut ', 0.95], ['Demokraten', 'poll', 'startade omröstning ', 1], ['Petimätern', 'edit', 'ändrade i efterhand ', 0.95], ['Pratar med väggen', 'ignored', 'fick inget svar ', 1]].map(([n, k, s, w]) => [n, (p) => (p.fun[k] >= 3 ? p.fun[k] : 0), (p) => s + num(p.fun[k]) + ' gånger', w]),
    ['Festprissen', (p) => (p.fun.party >= 10 ? p.fun.party / p.n : 0), (p) => pct(p.fun.party, p.n) + ' på helgnätter', 1], ['Arbetsskygg', (p) => (p.fun.work >= 10 ? p.fun.work / p.n : 0), (p) => pct(p.fun.work, p.n) + ' på arbetstid', 0.95],
    ['Hejaklacken', (p) => p.gives, (p) => num(p.gives) + ' reaktioner', 1],
    ['Konversationsdödaren', (p) => p.kills, (p) => 'sist ut ' + num(p.kills) + ' gånger', 1],
    ['Igångsättaren', (p) => p.starts, (p) => 'bröt tystnaden ' + num(p.starts) + ' gånger', 1],
    ['Nattugglan', (p) => p.night / p.n, (p) => pct(p.night, p.n) + ' skrivet på natten', 1, 'night'],
    ['Morgonpiggast', (p) => p.morning / p.n, (p) => pct(p.morning, p.n) + ' före klockan 8', 0.95, 'morning'],
    ['Helgfiraren', (p) => p.weekend / p.n, (p) => pct(p.weekend, p.n) + ' på helgen', 0.9, 'weekend'],
    ['Romanförfattaren', (p) => p.words / p.n, (p) => (p.words / p.n).toFixed(1).replace('.', ',') + ' ord per meddelande', 1.1, 'words'],
    ['Fåordigast', (p) => 1 / (p.words / p.n + 0.5), (p) => (p.words / p.n).toFixed(1).replace('.', ',') + ' ord per meddelande', 0.9, 'words'],
    ['Frågetecknet', (p) => p.q / p.n, (p) => num(p.q) + ' frågor', 1, 'q'],
    ['CAPS LOCK', (p) => p.caps / p.n, (p) => num(p.caps) + ' gånger i versaler', 1, 'caps'],
    ['Emojifabriken', (p) => p.emoji, (p) => num(p.emoji) + ' emojis', 1, 'emoji'],
    ['Snabbskytten', (p) => (p.reply == null ? 0 : 1 / (p.reply + 5000)), (p) => (p.reply === 29999 ? 'svarar inom en minut' : 'svarar på ' + (p.reply < 9e4 ? Math.max(1, Math.round(p.reply / 1000)) + ' sekunder' : Math.round(p.reply / 6e4) + ' minuter')), 0.95],
    ['Monologen', (p) => p.streak, (p) => num(p.streak) + ' meddelanden i rad', 0.9],
    ['Inventarien', (p) => p.days, (p) => 'här ' + num(p.days) + ' dagar', 0.9],
  ];
  const cand = [];
  for (const [name, f, sub, w, rate] of T) {
    const v = act.map(f), mean = v.reduce((a, b) => a + b, 0) / (v.length || 1);
    if (!(mean > 0)) continue;
    act.forEach((p, i) => { if (v[i] > 0 && p.n >= few && (!rate || p.n >= 10) && !(rate && rate !== 'words' && p[rate] < 3)) cand.push({ p, name, sub: sub(p), s: Math.min(v[i] / mean, 5) * w }); });
  }
  cand.sort((a, b) => b.s - a.s);
  const used = new Set();
  for (const c of cand) if (!c.p.title && !used.has(c.name)) { c.p.title = c.name; c.p.sub = c.sub; used.add(c.name); }
  const quiet = ['Spöket', 'Smygläsaren', 'Skuggan', 'Den osynliga handen', 'Tystnadslöftet', 'Möbeln', 'Statisten', 'Fluga på väggen'];
  let q = 0;
  for (const p of [...R.people].reverse()) if (!p.title) { p.title = q < quiet.length ? quiet[q++] : 'Statist nr ' + (++q - quiet.length + 1); p.sub = p.n ? num(p.n) + (p.n === 1 ? ' meddelande' : ' meddelanden') : 'inte ett ljud på hela året'; }
}
