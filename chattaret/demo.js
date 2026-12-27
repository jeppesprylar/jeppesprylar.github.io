// Påhittad grupp i exakt samma format som Instagrams export, så att den går genom samma inläsning.
const bad = (s) => Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join('');
export function demoFiles(year) {
  let s = 20260; const r = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const who = [
    { n: 'Majken Påhitt', w: 30, night: 0.1, reel: 0.04 }, { n: 'Olle Exempel', w: 22, night: 0.5, reel: 0.05 }, { n: 'Samira Låtsas', w: 17, night: 0.08, reel: 0.42 },
    { n: 'Frasse Testsson', w: 12, night: 0.12, reel: 0.03, voice: 0.2 }, { n: 'Tuva Fejk', w: 9, night: 0.05, reel: 0.02, photo: 0.3, emo: 0.6 }, { n: 'Åke Demo', w: 5, night: 0.02, reel: 0.02, long: 1 }, { n: 'Lo Hittepå', w: 0.12, night: 0, reel: 0 }];
  const sum = who.reduce((a, b) => a + b.w, 0), one = () => { let x = r() * sum; return who.find((p) => (x -= p.w) < 0) || who[0]; };
  const lines = ['vem tar med korven', 'padel på torsdag?', 'jag är sen igen', 'grillen är tänd nu', 'vem har min laddare', 'korv igen 🌭', 'det där var inte min idé', 'padel eller bastu?', 'bastu alla dagar i veckan', 'kan nån skjutsa', 'JAG SA JU DET', 'hahaha sluta', 'vi säger åtta så kommer alla nio', 'padelracket till salu, aldrig använt', 'bastun är varm', 'jag dör 😂', 'nej men grillen brinner', 'korven är slut', '❤️❤️', 'vad hände igår egentligen', 'tacos?', 'aldrig mer padel'];
  const long = 'Hej allihop, nu har jag tänkt igenom det här ordentligt och jag tycker att vi bokar stugan redan nu så att vi slipper samma kaos som förra sommaren.';
  const gem = [['Jag har låst in mig i bastun och ni svarar inte 😭', 1, 6], ['Fråga: hur släcker man en grill som egentligen är en soptunna', 0, 5], ['Min mormor slog mig i padel', 3, 5]];
  const ms = [], add = (p, t, o) => ms.push({ sender_name: bad(p.n), timestamp_ms: t, ...o, is_geoblocked_for_viewer: false });
  const start = +new Date(year, 0, 1), now = Math.min(Date.now(), +new Date(year + 1, 0, 1));
  for (let d = 0; d < 365; d++) {
    if (d > 190 && d < 202) continue;
    const base = d === 172 ? 420 : Math.floor(r() * r() * 48 + (d % 7 > 4 ? 14 : 2));
    for (let i = 0; i < base; i++) {
      const p = one(), h = r() < p.night ? r() * 4.8 : 8 + Math.sqrt(r()) * 15.8, t = start + d * 864e5 + h * 36e5;
      if (t > now) continue;
      const x = r(), o = {};
      if (x < p.reel) { o.content = bad(p.n + ' sent an attachment.'); o.share = { link: 'https://www.instagram.com/reel/x' + i + '/' }; }
      else if (r() < (p.voice || 0.01)) o.audio_files = [{ uri: 'a.m4a' }];
      else if (r() < (p.photo || 0.04)) o.photos = [{ uri: 'b.jpg' }];
      else o.content = bad((p.long && r() < 0.6 ? long : pick(lines)) + (r() < (p.emo || 0.04) ? ' ' + pick(['🎉', '🎉', '🎉', '✨', '🥳', '🫶', '🙈', '💃', '🌮']) : ''));
      if (r() < 0.16) o.reactions = [{ reaction: bad(r() < (p.n[0] === 'F' ? 0.95 : 0.45) ? '😂' : pick(['❤️', '🔥', '👍'])), actor: bad(pick(who).n) }];
      add(p, Math.round(t), o);
    }
  }
  gem.forEach(([c, p, n], i) => add(who[p], start + (100 + i * 40) * 864e5 + 72e6, { content: bad(c), reactions: who.slice(0, n).map((q, k) => ({ reaction: bad(k % 3 ? '😂' : '😭'), actor: bad(q.n) })) }));
  add(who[0], start + 5e6, { content: bad('Majken Påhitt named the group Lördagsgänget.') });
  const j = { participants: who.map((p) => ({ name: bad(p.n) })), messages: ms.reverse(), title: bad('Lördagsgänget'), thread_path: 'inbox/demo_1' };
  return [new File([JSON.stringify(j)], 'message_1.json')];
}
