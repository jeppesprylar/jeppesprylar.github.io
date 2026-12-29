import { cover, W, H, T, back, head, paint, pop, at, out, cl } from './paint.js?v=6';
import { awardList, bff, topics, quotes } from './views.js?v=6';
import { duos, oddities, members, topQuote, cloud, tiles, ranks, records, HOURS } from './views.js?v=6';
import { num } from './fmt.js?v=6';
export { W, H };
export const BEAT = 60 / 140, BAR = BEAT * 4;
// Varje kort: rubrik, vad som ritas och vilken stämning musiken har.
export function plan(c) {
  const S = c.S; if (!S.n) return []; const y = c.year === 'alla' ? 'Hela historiken' : String(c.year), night = S.hours.slice(0, 5).reduce((a, b) => a + b, 0) / S.n, q = quotes(c).special, best = topQuote(c) || q[0], aw = awardList(c).filter((a) => a.who), pick = (ids) => ids.map((i) => aw.find((a) => a.id === i)).filter(Boolean), w = cloud(c, 24), pk = S.hours.indexOf(Math.max(...S.hours)), yr = c.year === 'alla' ? S.last.y : c.year;
  const L = [
    { id: 'intro', name: 'Öppningen', bars: 2, mood: 'intro', draw(g, t) { if (c.single) { cover({ name: c.scopeName, year: y }, t); return; } T('Chattåret', W / 2, 640, { size: 190, slant: 0.12, k: pop(at(t, 0, 0.35)) }); T('MAX', W / 2, 850, { size: 330, slant: 0.12, color: '#ff7acb', k: pop(at(t, BEAT, 0.3)) + 0.03 * Math.exp(-((t % BEAT) / BEAT) * 5) }); T(y, W / 2, 1100, { size: 170, max: 900, color: '#ffc24d', slant: 0.12, k: pop(at(t, BEAT * 3, 0.3)) }); T(c.scopeName, W / 2, 1270, { size: 64, color: '#c3b8ea', a: at(t, BEAT * 4, 0.4) }); } },
    { id: 'antal', name: 'Meddelandena', bars: 3, mood: 'full', title: 'Så mycket skrevs det', draw(g, t) { T(num(S.n * out(at(t, 0.1, 1.5))), W / 2, 850, { size: 400, max: 950, k: pop(at(t, 0, 0.3)) }); T(S.n === 1 ? 'meddelande' : 'meddelanden', W / 2, 1080, { size: 100, color: '#c3b8ea' }); T(c.single ? `från ${num(S.people.length)} personer` : `${num(S.sent)} från dig, ${num(S.n - S.sent)} från alla andra`, W / 2, 1290, { size: 56, a: at(t, 1.7, 0.3) }); T(`Runt ${num(S.n / S.days.length)} per aktiv dag`, W / 2, 1390, { size: 56, color: '#ffc24d', a: at(t, 2.4, 0.3) }); } },
    bff(c) && { id: 'bff', name: 'Bästisen', bars: 3, mood: 'light', title: S.priv.length > 1 ? 'Din bästis i chatten' : 'Flitigast i chatten', kind: 'bff', data: bff(c) },
    ranks(c, 6).length > 1 && { id: 'topp', name: 'Topplistan', bars: 3, mood: 'full', title: 'Mest aktiva', kind: 'rank', data: ranks(c, 6) },
    { id: 'delat', name: 'Allt ni delade', bars: 3, mood: 'full', title: 'Allt ni delade', kind: 'tiles', data: tiles(c).slice(3) .filter((x) => x.value !== '0') },
    { id: 'timmar', name: 'Dygnet runt', bars: 3, mood: 'night', title: 'När ni är vakna', sub: night > 0.08 ? `${Math.round(night * 100)} % skrevs mitt i natten` : `Mest liv är det klockan ${pk}`, kind: 'bars', data: { labels: HOURS, values: S.hours, step: 4 } },
    { id: 'kal', name: 'Kalendern', bars: 3, mood: 'full', title: `${yr} dag för dag`, sub: `${num(S.days.length)} aktiva dagar`, kind: 'heat', data: { map: S.heat, years: [yr] } },
    S.emo.length > 2 && { id: 'emoji', name: 'Emojis', bars: 3, mood: 'full', title: 'Toppemojis', kind: 'emoji', data: S.emo.slice(0, 9) },
    w.length > 4 && { id: 'ord', name: 'Orden', bars: 3, mood: 'full', title: 'Orden ni tjatar om', kind: 'cloud', data: w },
    S.topics.length > 2 && { id: 'amnen', name: 'Ämnena', bars: 3, mood: 'light', title: 'Det ni pratar om', kind: 'meter', data: topics(c, S, 6) },
    best && { id: 'citat', name: 'Citatet', bars: 3, mood: 'light', title: 'Årets citat', kind: 'quote', data: best.q },
    pick(['talk', 'night', 'speed', 'reel', 'love', 'fun', 'emoji', 'ice']).length > 1 && { id: 'fame', name: 'Hall of Fame', bars: 4, mood: 'full', title: 'Hall of Fame', kind: 'awards', data: pick(['talk', 'night', 'speed', 'reel', 'love', 'fun', 'emoji', 'ice']) },
    c.single && { id: 'alla', name: 'Alla i chatten', bars: 4, mood: 'full', title: 'Alla i chatten', kind: 'kv', data: members(c).slice(0, 11) },
    c.single && duos(c).length > 1 && { id: 'par', name: 'Radarparen', bars: 3, mood: 'light', title: 'Radarparen', sub: 'Svarar varandra inom fem minuter', kind: 'rank', data: duos(c, 5) },
    pick(['late', 'wall', 'work', 'delete', 'cancel', 'party', 'first', 'sorry']).length > 1 && { id: 'fame2', name: 'Fler utmärkelser', bars: 4, mood: 'full', title: 'Ingen bad om de här', kind: 'awards', data: pick(['late', 'wall', 'work', 'delete', 'cancel', 'party', 'first', 'sorry']).slice(0, 8) },
    oddities(c).length > 3 && { id: 'kuriosa', name: 'Kuriosa', bars: 3, mood: 'full', title: 'Bra att veta', kind: 'kv', data: oddities(c).slice(0, 8) },
    { id: 'rekord', name: 'Rekorden', bars: 3, mood: 'full', title: 'Rekordboken', kind: 'kv', data: records(c, S).filter((_, i) => [0, 1, 2, 4, 7, 8, 10, 11].includes(i)) },
    { id: 'final', name: 'Avslutningen', bars: 4, mood: 'final', draw(g, t) { const n = [[num(S.n), 'meddelanden'], [num(S.words), 'ord'], [num(S.days.length), 'aktiva dagar'], S.reactions ? [num(S.reactions), 'reaktioner'] : [num(S.emo.reduce((a, x) => a + x[1], 0)), 'emojis']]; T('Det var', W / 2, 330, { size: 90, color: '#c3b8ea', k: pop(at(t, 0, 0.3)) }); T(y, W / 2, 500, { size: 220, max: 920, slant: 0.12, color: '#ffc24d', k: pop(at(t, BEAT, 0.3)) }); n.forEach(([a, b], i) => { const k = pop(at(t, BEAT * (2.5 + i), 0.3)); T(a, W / 2, 740 + i * 215, { size: 140, k }); T(b, W / 2, 840 + i * 215, { size: 50, color: '#ff9fdc', k }); }); } },
  ].filter((x) => x && !c.off.has(x.id) && !(x.kind && Array.isArray(x.data) && !x.data.length));
  let s = 0; return L.map((x, i) => { const o = { ...x, tone: i, start: s, dur: x.bars * BAR }; s += o.dur; return o; });
}
export const length = (P) => (P.length ? P[P.length - 1].start + P[P.length - 1].dur : 0);
export function draw(g, P, D, time) {
  const c = P.findLast((x) => time >= x.start) || P[0]; if (!c) return; const t = cl(time - c.start, 0, c.dur - 1e-4);
  g.save(); g.scale(g.canvas.width / W, g.canvas.height / H); back(g, time, c.tone); const z = 1 + 0.08 * (1 - out(at(t, 0, 0.2))); g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-W / 2, -H / 2);
  if (c.title) head(c.title, c.sub, t); if (c.kind) paint(g, c.kind, c.data, t); else c.draw(g, t); g.restore();
}
