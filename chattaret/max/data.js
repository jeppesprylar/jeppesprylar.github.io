import { listZip } from './zip.js?v=6';
import { readWhatsApp, fromZip } from '../wa.js?v=1';
const strict = new TextDecoder('utf-8', { fatal: true });
// Instagram skriver å, ä, ö och emojis som felkodade tecken. Rätta bara när det verkligen är så.
export function fix(s) {
  if (typeof s !== 'string' || !/[\x80-\xff]/.test(s) || /[^\x00-\xff]/.test(s)) return s || '';
  try { return strict.decode(Uint8Array.from(s, (c) => c.charCodeAt(0))); } catch { return s; }
}

const REACT = /^(liked an? message|gillade (ett|ditt) meddelande|reacted .{1,14} to (your|a|the) message|reagerade (med )?.{1,14} (på|till) .*meddelande.*)\s*\.?$/i;
const ATTACH = /(sent an attachment|sent a (photo|video|voice message|reel|post|story|gif|sticker)|shared a (story|post|reel)|skickade (en|ett) (bilaga|bild|foto|video|röstmeddelande|reel|inlägg|händelse|gif|klistermärke|bilagor))\.?$/i;
const SYSTEM = /(changed the |named the group|created the group|added .+ to the group|removed .+ from the group|left the (group|chat)|joined the (group|call|video chat)|started an? (video chat|audio call|video call|call|poll|live)|(video chat|audio call|call) ended|set (the|your|his|her|their|own) .*nickname|pinned a message|unpinned a message|turned (on|off) |made .+ an? admin|missed an? |ändrade (temat|gruppens|gruppfoto|chatt|smeknamn)|gav gruppen namnet|döpte gruppen|skapade gruppen|la(de)? till .+ i gruppen|tog bort .+ (från|ur) gruppen|lämnade (gruppen|chatten)|gick med i|startade ett? .*(samtal|videochatt|omröstning)|missade ett? |fäste ett meddelande|aktiverade |inaktiverade |avslutade)/i;


const HOUR = 36e5, DAY = 864e5;
export const STOP = new Set(`aldrig alltid egentligen iallafall aldri och att det som en ett på är av för med till den har de inte om jag du vi ni han hon hen dom dem sig sin sitt sina min mitt mina din ditt dina vår vårt våra er ert era i å o e så men eller var vad när där här hur då nu man kan ska skall skulle vill ville får fick blir blev bli vara varit hade ha haft gör göra gjorde går gå gick kommer komma kom säger sa säga från upp ut in ner över under efter före vid hos mot mellan utan också bara även än ju väl nog typ liksom alltså kanske ja nej jo aa aha ok okej okay mm hm ah oj yes no nä näe nää jaha jag's mig dig honom henne oss alla allt någon något några ingen inget inga andra annan annat detta denna dessa vilken vilket vilka vem mycket mer mest lite få bra ser se såg tar ta tog finns måste borde lär tror vet veta tycker tänker tänkte känns själv igen redan sen sedan idag imorgon igår väldigt helt lika samma just precis faktiskt iaf iofs asså ba bah the a an and or but to of in on at is are was were be been it its it's this that these those you your we they he she his her i i'm im me my for with not no yes do does did don't dont can can't will would so if as by from up out just like get got have has had what when where who how there here then than too very ok okay all some any one via http https www com något hela lol haha hahaha hahahaha hehe hihi heh ha omg fan`.split(/\s+/));
// Vardagsord som inte säger något om just den här gruppen.
export const COMMON = new Set(`måndag tisdag onsdag torsdag fredag lördag söndag måndagen tisdagen onsdagen torsdagen fredagen lördagen söndagen helgen helg vecka veckan veckor månad januari februari mars april maj juni juli augusti september oktober november december morgon morgonen kväll kvällen ikväll natt natten dag dagen dagar dagens år året timme timmar minut minuter minuten klockan tid tiden tider gång gången gånger ett två tre fyra fem sex sju åtta nio tio elva tolv tjugo hundra halv första andra tredje sista nästa förra hej hejsan hallå tjena morrn godmorgon godnatt tack tackar tackor grattis förlåt sorry snälla absolut visst självklart javisst japp jepp jajamen nope nice najs perfekt toppen grymt kul roligt rolig trevligt härligt skönt snyggt snygg fint fin fina bättre bäst bästa dåligt dålig sämre bara riktigt verkligen ganska rätt fel sant sanning klart klar klara färdig säkert säker troligen antagligen möjligt förmodligen ungefär nästan alldeles ens ändå annars dock därför eftersom medan innan sedan tills trots även istället tillsammans ensam borta hemma hem hemåt ute inne uppe nere framme fram tillbaka bort dit hit någonstans överallt alltihop allting ingenting någonting nånting nåt nån några nåra sån sådan såna sådana sånt sådant varandra egen eget egna hela halva båda bägge flera fler många massa massor mindre minst större störst stor stort stora liten litet små lilla lång långt långa kort korta gammal gamla ny nytt nya ung snabbt snabb snart strax direkt nyss tidigt tidigare sent senare senast sena ibland ofta oftast fortfarande hittills länge förut åka åker åkte åkt köra kör körde kört köpa köper köpte köpt äta äter åt ätit dricka dricker sova sover sov sovit jobba jobbar jobbade jobb jobbet skola skolan träffa träffas träffade ses sågs setts hänga hänger hängde hämta hämtar hämtade lämna lämnar lämnade skriva skriver skrev skrivit ringa ringer ringde läsa läser läste kolla kollar kollade kollat titta tittar tittade hitta hittar hittade hittat hör höra hörde hört prata pratar pratade fråga frågar frågade frågan svara svarar svarade svar skicka skickar skickade skickat visa visar visade använda använder börja börjar började börjat sluta slutar slutade slut sluta stanna stannar vänta väntar väntade behöva behöver behövde behövs bruka brukar brukade försöka försöker försökte hinna hinner hann hjälpa hjälper hjälp hoppas tyckte tyckt trodde trott visste mena menar menade betyder glömma glömde glömt minns kunde kunnat skulle velat fått blivit sagt gjort gått kommit tagit tagna gett ger ge gav lägga lägger la lagt sätta sätter satte sitta sitter satt stå står stod ligga ligger låg hålla håller höll låta låter lät känner kände känna leva lever fungerar funkar funkade funka spelar spela passar passa älskar älska gillar gilla vågar orkar orka slipper låta räcker kostar betala betalar folk människor person personer barn barnen mamma pappa kille tjej grej grejer grejen sak saker saken sätt sida bild bilder bilden film video länk länken mat maten kaffe pengar kronor hus huset bil bilen buss tåg telefon mobil mobilen problem idé plan plats platsen stan ställe ställe del delen nog precis exakt speciellt särskilt eventuellt annorlunda enda ena varje varför varifrån vars samt såklart givetvis gärna helst hellre tyvärr kvar igång iväg förbi redo trött sjuk hungrig glad ledsen arg good know think want need see come going time day today people really well yeah thanks thank love back make about could should now more much good only into over because first new right`.split(/\s+/));
const POLITE = /grattis|födelsedag|god jul|gott nytt|god natt|god morgon|trevlig helg|tack (så|för)|tack snälla|hur mår|hur är läget|vad händer|vad gör/;
export const LAUGH = /^(😂|🤣|😹|😆|😅|💀|☠)/u;
const PIC = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('sv', { granularity: 'grapheme' }) : null;
export const emojis = (s) => (PIC.test(s) ? (seg ? [...seg.segment(s)].map((x) => x.segment) : [...s]).filter((g) => PIC.test(g) && !/^[\d#*©®™]/.test(g)).map(plain) : []);
export const plain = (e) => { const x = e.replace(/[\u{1F3FB}-\u{1F3FF}]/gu, ''); return x === '❤' ? '❤️' : x; };
export const wordsOf = (s) => s.toLowerCase().replace(/https?:\/\/\S+|@[\p{L}\d._]+/gu, ' ').match(/\p{L}[\p{L}'’-]*/gu) || [];

const pool = new Map(), intern = (w) => { const x = pool.get(w); if (x) return x; pool.set(w, w); return w; };
const NONE = [];
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^(www|m|l|vm|vt)\./, ''); } catch { return ''; } };
function toMessage(m) {
  const by = fix(m.sender_name ?? m.senderName ?? '').trim(), t = +(m.timestamp_ms ?? m.timestamp);
  if (!by || !t || m.isUnsent || m.is_unsent) return null;
  let text = fix(m.content ?? m.text ?? '').trim();
  if (!m.wa && REACT.test(text)) return null;
  const media = Array.isArray(m.media) ? m.media.map((x) => String(x.uri || '')) : [], pics = [...(m.photos || []).map((x) => String(x.uri || '')), ...media.filter((u) => /\.(jpe?g|png|webp|heic|gif)$/i.test(u))];
  const url = String(m.share?.link || text.match(/https?:\/\/[^\s<>"]+/i)?.[0] || ''), host = url && hostOf(url), giphy = /(^|\.)(giphy|tenor)\.com$/.test(host);
  const voices = [...(m.audio_files || []).map((x) => String(x.uri || '')), ...media.filter((u) => /\.(m4a|aac|mp3|wav|ogg|opus)$/i.test(u))];
  const gif = (m.gifs?.length || 0) + pics.filter((u) => /\.gif$/i.test(u)).length + (giphy ? 1 : 0);
  const o = {
    by, t, text: '', gif, sticker: m.sticker ? 1 : 0, photo: pics.filter((u) => !/\.gif$/i.test(u)).length, video: (m.videos?.length || 0) + media.filter((u) => /\.(mp4|mov|webm)$/i.test(u)).length,
    voice: voices.length, uris: voices.length ? voices : null, sec: 0, host: giphy ? '' : host, reel: /\/reels?\/|tiktok\./i.test(url) ? 1 : 0, link: host && !giphy ? 1 : 0, share: m.share && !giphy ? 1 : 0,
    react: m.reactions?.length ? m.reactions.map((r) => ({ e: plain(fix(r.reaction).trim()), by: fix(r.actor).trim() })).filter((r) => r.e) : NONE,
  };
  if (m.wa) { for (const k of ['photo', 'video', 'voice', 'gif', 'sticker']) o[k] += m[k] || 0; for (const k of ['lost', 'del', 'edit', 'poll', 'tags']) if (m[k]) o[k] = m[k]; o.text = text; return o; }
  const rich = o.photo + o.video + o.voice + o.share + o.link + o.gif + o.sticker;
  if (ATTACH.test(text) && text.length < 90 + by.length) text = '';
  const own = text.toLowerCase().startsWith(by.toLowerCase() + ' ') || /^(you|du) /i.test(text);
  if (m.call_duration !== undefined || (own && !rich && text.length < 200 && SYSTEM.test(text))) return null;
  o.text = text;
  return o;
}
// Räknar fram det som används om och om igen, en gång per meddelande.
function enrich(m, th) {
  const d = new Date(m.t); m.th = th; m.h = d.getHours(); m.y = d.getFullYear(); m.mo = d.getMonth(); m.d = Math.round(Date.UTC(m.y, m.mo, d.getDate()) / DAY); m.wd = (m.d + 3) % 7;
  const w = m.text ? wordsOf(m.text) : NONE; m.w = w.length ? w.map(intern) : NONE; const e = m.text ? emojis(m.text) : NONE; m.em = e.length ? e.map(intern) : NONE;
}

// Längden på ett röstmeddelande står i ljudfilens huvud. Går den inte att läsa räknas den som okänd.
export function audioSeconds(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), tag = (o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  if (b.length > 44 && tag(0) === 'RIFF') { const rate = v.getUint32(28, true); for (let o = 12; o + 8 < b.length;) { const n = v.getUint32(o + 4, true); if (tag(o) === 'data') return rate ? n / rate : 0; o += 8 + n + (n & 1); } return 0; }
  for (let i = 4; i + 32 < b.length; i++) if (b[i] === 0x6d && b[i + 1] === 0x76 && b[i + 2] === 0x68 && b[i + 3] === 0x64) { const one = b[i + 4] === 1, s = v.getUint32(i + (one ? 24 : 16)), n = one ? Number(v.getBigUint64(i + 28)) : v.getUint32(i + 20); return s && n / s < 36e3 ? n / s : 0; }
  return 0;
}

export async function readFiles(files, onStep = () => {}) {
  const entries = [], chats = []; let html = false; const sounds = new Map();
  const tail = (u) => u.split('/').slice(-3).join('/');
  for (const f of files) {
    if (/\.json$/i.test(f.name)) entries.push({ name: f.webkitRelativePath || f.name, text: () => f.text() });
    else if (/\.html?$/i.test(f.name)) html = true;
    else if (/\.txt$/i.test(f.name) || f.type === 'text/plain') chats.push({ chat: f.name, text: () => f.text() });
    else {
      const l = await listZip(f); chats.push(...fromZip(l, f.name));
      for (const e of l) if (/\.json$/i.test(e.name)) entries.push(e); else if (/\/audio\/|\.(m4a|aac|wav)$/i.test(e.name)) sounds.set(tail(e.name), e);
      if (l.some((e) => /message_\d+\.html$/i.test(e.name))) html = true;
    }
  }
  const inbox = entries.filter((e) => /(^|\/)message_\d+\.json$/i.test(e.name)), use = [...(inbox.length ? inbox : entries), ...chats], threads = new Map(), seen = new Set();
  for (let i = 0; i < use.length; i++) {
    if (i % 8 === 0) { onStep('chattar', i / use.length); await new Promise((r) => setTimeout(r)); }
    let j; try { const s = await use[i].text(); j = use[i].chat ? readWhatsApp(s, use[i].chat) : JSON.parse(s); } catch (e) { if (e.message === 'låst-zip') throw e; continue; }
    if (!j || !Array.isArray(j.messages) || !Array.isArray(j.participants)) continue;
    const people = j.participants.map((p) => fix(typeof p === 'string' ? p : p?.name).trim()).filter(Boolean), title = fix(j.title ?? j.threadName ?? '').replace(/_\d+$/, '').trim(), dir = (use[i].name || '').replace(/[^/]*$/, '');
    const key = j.thread_path || (/message_\d+\.json$/i.test(use[i].name) && dir) || title + '|' + people.join();
    let th = threads.get(key); if (!th) threads.set(key, th = { key, title: title || people.join(', '), people: new Set(), msgs: [], wa: !!j.wa, coarse: !!j.coarse, isGroup: !!j.group });
    people.forEach((p) => th.people.add(p));
    for (const raw of j.messages) { const m = toMessage(raw); if (!m) continue; const id = key + '|' + m.t + '|' + m.by + '|' + m.text; if (seen.has(id)) continue; seen.add(id); enrich(m, th); th.msgs.push(m); }
  }
  seen.clear(); pool.clear();
  const list = [...threads.values()].filter((t) => t.msgs.length);
  if (!list.length) throw new Error(html ? 'html' : chats.length ? 'inte-whatsapp' : 'tomt');
  for (const t of list) { t.msgs.sort((a, b) => a.t - b.t); t.members = new Set([...t.people, ...t.msgs.map((m) => m.by)]); t.group = t.members.size > 2 || t.isGroup; }
  const voice = list.flatMap((t) => t.msgs.filter((m) => m.uris && sounds.size)); let k = 0;
  await Promise.all(Array.from({ length: 6 }, async () => { while (k < voice.length) { const m = voice[k++]; if (k % 40 === 0) onStep('röstmeddelanden', k / voice.length); for (const u of m.uris) { const e = sounds.get(tail(u)); if (e && e.size < 5e7) try { m.sec += audioSeconds(await e.bytes()); } catch { /* okänd längd */ } } } }));
  return list.sort((a, b) => b.msgs.length - a.msgs.length);
}

// Du är den som finns med i flest chattar.
export function whoami(threads) {
  const c = new Map(), n = new Map();
  for (const t of threads) { for (const p of t.members) c.set(p, (c.get(p) || 0) + 1); for (const m of t.msgs) n.set(m.by, (n.get(m.by) || 0) + 1); }
  return [...c].sort((a, b) => b[1] - a[1] || (n.get(b[0]) || 0) - (n.get(a[0]) || 0))[0][0];
}
