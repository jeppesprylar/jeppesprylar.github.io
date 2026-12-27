// Påhittat konto i samma format som Instagrams export, så att det går genom samma inläsning.
const bad = (s) => Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join('');
export function demoFiles(end = Date.now()) {
  let s = 4711; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(r() * a.length)];
  const ME = { n: 'Kim Demosson', style: 'kort', em: ['😂', '🙌', '❤️'], e: 0.2 };
  const who = {
    maj: { n: 'Majken Påhitt', em: ['❤️', '🥰', '😂', '🫶'], e: 0.5, h: 'kväll' }, olle: { n: 'Olle Exempel', em: ['💀', '😂', '🔥'], e: 0.2, h: 'natt', swear: 0.12 }, sam: { n: 'Samira Låtsas', em: ['🤣', '😭'], e: 0.25, reel: 0.35 }, fra: { n: 'Frasse Testsson', em: ['🎧', '😅'], e: 0.1, voice: 0.18 }, tuva: { n: 'Tuva Fejk', em: ['✨', '🎉', '💃', '😍'], e: 0.7, photo: 0.2 },
    ake: { n: 'Åke Demo', em: ['👍'], e: 0.05, long: 0.5, h: 'morgon' }, lo: { n: 'Lo Hittepå', em: ['👻'], e: 0.1 }, nor: { n: 'Noor Bluff', em: ['🔥', '💪', '😎'], e: 0.3, caps: 0.15 }, bo: { n: 'Bo Skugga', em: ['🙏'], e: 0.05, link: 0.2 }, isa: { n: 'Isa Påhittad', em: ['😅', '🤔', '🌮'], e: 0.3, q: 0.3 },
  };
  const L = ['vem tar med korven', 'padel på torsdag?', 'jag är sen igen', 'grillen är tänd nu', 'vem har min laddare', 'det där var inte min idé', 'bastu alla dagar i veckan', 'kan nån skjutsa', 'hahaha sluta', 'vi säger åtta så kommer alla nio', 'jag dör', 'nej men grillen brinner', 'tacos ikväll?', 'aldrig mer padel', 'okej', 'okej vi kör', 'haha', 'hahaha', 'ska vi ta en fika imorgon', 'jobbet är segt idag', 'mötet blev flyttat igen', 'har du sett nya säsongen', 'bokade flyget nu äntligen', 'det regnar igen', 'gymmet klockan sju?', 'saknar dig', 'vad kostade den', 'ses på lördag', 'så himla bra jobbat', 'stressad och trött idag', 'vilken underbar dag', 'jag hittade en låt till festen', 'mormor slog mig i padel', 'hej hej', 'godnatt', 'tja läget', 'iaf bättre än sist', 'skål', 'glömde nycklarna hemma', 'kan du swisha mig', 'köpte nya skor', 'den här veckan tar aldrig slut', 'åh vad mysigt', 'typ halv sju', 'bastun är varm'];
  const Q = ['vad gör du?', 'när ses vi?', 'va??', 'fattar inte, vad menar du?', 'har du ätit?', 'vem är det?'], SW = ['fan vad sent det blev', 'jävla regn', 'helvete vad kallt'], LONG = 'Hej, nu har jag tänkt igenom det här ordentligt och jag tycker att vi bokar stugan redan nu så att vi slipper samma kaos som förra sommaren när ingen visste vem som hade nycklarna.';
  const start = +new Date(new Date(end).getFullYear() - 2, 0, 1), files = [], days = Math.floor((end - start) / 864e5);
  const chat = (id, title, ppl, rate, from = 0, holes = [], insider = []) => {
    const ms = [], all = [ME, ...ppl], add = (p, t, o) => t < end && ms.push({ sender_name: bad(p.n), timestamp_ms: Math.round(t), ...o, is_geoblocked_for_viewer: false });
    for (let d = from; d <= days; d++) {
      if (holes.some(([a, b]) => d >= a && d < b)) continue; const yr = d / 365, burst = d === days - 175 && ppl.length > 1 ? 9 : 1;
      let n = Math.floor(r() * r() * rate * 3.2 * (0.6 + yr * 0.3) * (d % 7 > 4 ? 1.4 : 1) * burst); let p = pick(all), t = 0, left = 0;
      while (n-- > 0) {
        if (left-- <= 0) { left = 3 + r() * 14; const h = p.h === 'natt' && r() < 0.45 ? r() * 4.5 : p.h === 'morgon' && r() < 0.5 ? 5.5 + r() * 2.4 : 8 + Math.sqrt(r()) * 15.5; t = start + d * 864e5 + h * 36e5; } else t += (r() < 0.7 ? 8 + r() * 80 : 100 + r() * 1100) * 1e3 * (p.n[0] === 'L' ? 5 : 1);
        if (r() < 0.72) p = pick(all); const o = {}, x = r();
        if (x < (p.reel || 0.03)) { o.content = bad(p.n + ' sent an attachment.'); o.share = { link: 'https://www.instagram.com/reel/x' + n + '/' }; } else if (r() < (p.voice || 0.01)) o.audio_files = [{ uri: 'a.m4a' }]; else if (r() < (p.photo || 0.03)) o.photos = [{ uri: 'b.jpg' }];
        else if (r() < (p.link || 0.01)) o.content = pick(['https://www.youtube.com/watch?v=abc', 'https://open.spotify.com/track/1', 'https://www.blocket.se/annons/2']); else if (r() < 0.01) o.sticker = { uri: 's.webp' };
        else { let c = r() < (p.long || 0) ? LONG : r() < (p.q || 0.04) ? pick(Q) : r() < (p.swear || 0.01) ? pick(SW) : insider.length && r() < 0.05 ? pick(insider) : pick(L); if (r() < (p.caps || 0.01)) c = c.toUpperCase() + '!'; if (r() < p.e) c += ' ' + pick(p.em) + (r() < 0.25 ? pick(p.em) : ''); if (r() < 0.02) c = pick(p.em); o.content = bad(c); }
        if (r() < 0.14) { const q = all.filter((a) => a !== p); o.reactions = Array.from({ length: Math.min(q.length, 1 + Math.floor(r() * r() * 5)) }, (_, i) => ({ reaction: bad(pick(['❤️', '😂', '😂', '🔥', '👍'])), actor: bad(q[i].n) })); }
        add(p, t, o);
      }
    }
    files.push(new File([JSON.stringify({ participants: all.map((p) => ({ name: bad(p.n) })), messages: ms.sort((a, b) => b.timestamp_ms - a.timestamp_ms), title: bad(title), thread_path: 'inbox/' + id })], `message_${files.length + 1}.json`));
  };
  const w = who;
  chat('g1', 'Lördagsgänget', [w.maj, w.olle, w.sam, w.fra, w.tuva, w.ake, w.lo], 13, 0, [[840, 846]], ['klassisk göran', 'full gurka i kanalen']); chat('g2', 'Padelpanik', [w.nor, w.olle, w.isa], 6, 200, [], ['det var out']); chat('g3', 'Stugan 2026', [w.ake, w.maj, w.bo, w.tuva], 3, 760);
  for (const [k, rate, from, holes] of [['maj', 14, 0], ['olle', 6, 0], ['sam', 7, 30], ['tuva', 5, 120], ['nor', 4, 210], ['fra', 2, 0], ['isa', 5, 740], ['ake', 1, 0], ['bo', 1.2, 0, [[90, 800]]], ['lo', 0.6, 300]]) chat('p' + k, w[k].n, [w[k]], rate, from, holes);
  return files;
}
