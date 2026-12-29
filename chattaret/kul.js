// Den roliga statistiken, gemensam för vanlig och MAX. En chatt i taget, med meddelandena i tidsordning.
const MIN = 6e4, HOUR = 36e5, L = '(?<!\\p{L})', R = '(?!\\p{L})', re = (s) => new RegExp(L + '(?:' + s + ')' + R, 'iu');
export const LATE = re('(?:är|blir) (?:nog |lite |typ |tyvärr |några minuter |\\d+ min(?:uter)? )?(?:sen|sena|försenad|försenade)|(?:på väg|strax där|strax framme|snart där|snart framme)|(?:där|framme|hemma) om (?:\\d+|en|två|tre|fem|tio|femton|tjugo) ?(?:min|minuter|kvart)?|running late|on my way|omw');
export const CANCEL = re('(?:kan|hinner|orkar) (?:tyvärr |nog |verkligen )?inte (?:ikväll|idag|imorgon|komma|följa med|vara med|på)|hinner inte|orkar inte|hoppar? över|måste (?:tyvärr )?(?:avboka|ställa in)|får (?:avboka|ställa in)|(?:det )?blir inget för mig|can\'t make it');
export const SORRY = re('förlåt|sorry|sry|ursäkta|my bad|mitt fel');
export const SOON = re('(?:vi|man) (?:borde|måste|skulle|får) (?:verkligen |snart |typ |ju |väl |faktiskt )*(?:ses|träffas|höras|fika|käka|hitta på|ta en öl|göra om)|vi borde (?:verkligen |snart )*(?:ses|träffas)|borde ses|måste ses');
const OKAY = /^(o?k|okej|okey|oki|okidoki|kk|mm|mhm|jaha|👍)[\s.!👍]*$/iu, EGO = re('jag|mig|mej|min|mitt|mina|i|me|my'), NEWYEAR = /gott nytt|happy new year/i;
const HAHA = /(?<!\p{L})[haejio]*(?:h[aeio]){2,}[haejio]*(?!\p{L})/giu, LAUGH = /😂|🤣|😹|😆|💀|(?<!\p{L})(?:a?(?:h[aeiö]){2,}h?|haha\p{L}*|lo+l|lmf?ao|asg\p{L}*|dör|xd+)(?!\p{L})/iu;
const KEYS = ['late', 'cancel', 'sorry', 'okay', 'ego', 'ignored', 'work', 'party', 'first', 'closes', 'del', 'edit', 'poll', 'tagged', 'soon', 'cracks'];

export function newFun() { return { per: new Map(), pairs: new Map(), haha: null, latest: null, newYear: new Map(), sum: Object.fromEntries(KEYS.map((k) => [k, 0])), chars: 0, words: 0, lost: 0 }; }
export function addFun(F, msgs, { group = true, names = null, end = Date.now() } = {}) {
  const of = (id) => { let p = F.per.get(id); if (!p) F.per.set(id, (p = Object.fromEntries(KEYS.map((k) => [k, 0])))); return p; }, hit = (id, k) => { of(id)[k]++; F.sum[k]++; };
  let prev = null, day = '', ask = null; const recent = [];
  for (const m of msgs) {
    const d = new Date(m.t), h = d.getHours(), wd = d.getDay(), s = m.text;
    if (wd > 0 && wd < 6 && h >= 9 && h < 16) hit(m.by, 'work');
    if (((wd === 5 || wd === 6) && h >= 21) || ((wd === 6 || wd === 0) && h < 4)) hit(m.by, 'party');
    // Ett dygn i chatten börjar klockan fem på morgonen
    const c = new Date(m.t - 5 * HOUR), key = c.getFullYear() + '-' + c.getMonth() + '-' + c.getDate(); if (key !== day) { if (prev) hit(prev.by, 'closes'); hit(m.by, 'first'); day = key; }
    if (h < 5) { const v = h * 60 + d.getMinutes(); if (!F.latest || v > F.latest.v) F.latest = { v, m }; }
    if (m.del) hit(m.by, 'del'); if (m.edit) hit(m.by, 'edit'); if (m.poll) hit(m.by, 'poll'); if (m.lost) F.lost++;
    if (m.tags) for (const t of m.tags) { const id = !names || names.has(t) ? t : [...names].find((n) => n.split(' ')[0] === t.split(' ')[0]); if (id) hit(id, 'tagged'); }
    if (ask && ask.by !== m.by) { if (m.t - ask.t > 3 * HOUR) hit(ask.by, 'ignored'); ask = null; }
    if (s) {
      F.chars += s.length; if (LATE.test(s)) hit(m.by, 'late'); if (CANCEL.test(s)) hit(m.by, 'cancel'); if (SORRY.test(s)) hit(m.by, 'sorry'); if (OKAY.test(s)) hit(m.by, 'okay'); if (EGO.test(s)) hit(m.by, 'ego'); if (SOON.test(s)) hit(m.by, 'soon');
      if (s.includes('?') && !/https?:/.test(s)) ask ||= { by: m.by, t: m.t };
      for (const x of s.match(HAHA) || []) { const n = x.length; if (n > (F.haha?.n || 5)) F.haha = { n, m }; }
      if (NEWYEAR.test(s) && d.getMonth() === 0 && d.getDate() === 1 && !F.newYear.has(d.getFullYear())) F.newYear.set(d.getFullYear(), m);
    }
    // Vem fick folk att skratta? Skrattet går till det senaste som någon annan skrev och som inte självt var ett skratt.
    while (recent.length && m.t - recent[0].m.t > 3 * MIN) recent.shift();
    const laugh = s && LAUGH.test(s), src = laugh ? recent.findLast((x) => x.m.by !== m.by && !x.laugh) : null;
    if (src && !src.by.has(m.by)) { src.by.add(m.by); src.m.hit = src.by.size; hit(src.m.by, 'cracks'); }
    m.hit = 0; recent.push({ m, laugh, by: new Set() }); if (recent.length > 12) recent.shift();
    if (group && prev && prev.by !== m.by && m.t - prev.t < 5 * MIN) { const k = [prev.by, m.by].sort().join('\u0000'); F.pairs.set(k, (F.pairs.get(k) || 0) + 1); }
    prev = m;
  }
  if (prev) hit(prev.by, 'closes'); if (ask && end - ask.t > 3 * HOUR) hit(ask.by, 'ignored');
  return F;
}
export const pairList = (F, n = 5) => [...F.pairs].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => { const [a, b] = k.split('\u0000'); return { a, b, n: v }; });
export const hhmm = (v) => String(Math.floor(v / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0');
