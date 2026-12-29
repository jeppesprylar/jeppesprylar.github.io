import { STOP, COMMON, wordsOf } from './data.js?v=6';
const count = (m, k, n = 1) => m.set(k, (m.get(k) || 0) + n), ranked = (m) => [...m].sort((a, b) => b[1] - a[1]);
const POLITE = /grattis|födelsedag|god jul|gott nytt|god natt|god morgon|trevlig helg|tack (så|för)|tack snälla|hur mår|hur är läget|vad händer|vad gör/;
const parts = (t) => t.replace(/https?:\/\/\S+/g, ' ').split(/[.!?;:()\n]+/).map(wordsOf).filter((a) => a.length);
// Uttryck på två till sex ord som upprepas av minst "minWho" personer. Med jämförelsechattar faller sådant bort som är lika vanligt där.
export function phrases(ms, others = [], { minWho = 2, plain = false, max = 20 } = {}) {
  const docs = ms.filter((m) => m.text).slice(-60000).map((m) => ({ by: m.by, day: m.d, parts: parts(m.text) })), back = others.filter((m) => m.text).slice(-40000).map((m) => parts(m.text));
  const ours = (c, b) => back.length < 500 || c / docs.length > (2 * (b + 1)) / back.length, uni = new Map(), min = Math.max(3, Math.round(docs.length / 2500)), found = new Map();
  for (const d of docs) for (const a of d.parts) for (const w of a) count(uni, w);
  let prev = new Set([...uni].filter(([, c]) => c >= min).map(([w]) => w));
  for (let n = 2; n <= 6 && prev.size; n++) {
    const level = new Map();
    for (const d of docs) { const seen = new Set();
      for (const a of d.parts) for (let i = 0; i + n <= a.length; i++) {
        if (!prev.has(a.slice(i, i + n - 1).join(' ')) || !prev.has(a.slice(i + 1, i + n).join(' '))) continue;
        const k = a.slice(i, i + n).join(' '); if (seen.has(k)) continue; seen.add(k);
        let x = level.get(k); if (!x) level.set(k, (x = { w: k, n, c: 0, whole: 0, by: new Map(), days: new Set() }));
        x.c++; count(x.by, d.by); x.days.add(d.day); if (a.length === n) x.whole++;
      } }
    prev = new Set(); for (const [k, x] of level) if (x.c >= min) { prev.add(k); found.set(k, x); }
  }
  const cand = [...found.values()].filter((x) => { const a = x.w.split(' '), own = a.filter((w) => !STOP.has(w)).length; return new Set(a).size > 1 && x.by.size >= minWho && x.days.size > 2 && own && (plain || ((own > 1 || x.n > 2) && a.some((w) => !STOP.has(w) && !COMMON.has(w)) && !POLITE.test(x.w))); });
  const want = new Set(cand.map((x) => x.w)), sb = new Map();
  if (want.size) for (const p of back) { const s = new Set(); for (const a of p) for (let n = 2; n <= 6; n++) for (let i = 0; i + n <= a.length; i++) { const k = a.slice(i, i + n).join(' '); if (want.has(k)) s.add(k); } for (const k of s) count(sb, k); }
  const score = (x) => { const a = x.w.split(' '), edge = STOP.has(a[0]) + STOP.has(a[a.length - 1]) * 2; return x.c * (1 + (2 * x.whole) / x.c) * (0.6 + x.n * 0.2) * (x.whole > x.c / 2 ? 1 : 0.65 ** edge); }, out = [], has = (a, b) => ` ${a} `.includes(` ${b} `);
  for (const x of cand.filter((x) => ours(x.c, sb.get(x.w) || 0)).map((x) => ({ ...x, s: score(x) })).sort((a, b) => b.s - a.s)) { if (out.some((y) => has(x.w, y.w) || has(y.w, x.w))) continue; const [by, n] = ranked(x.by)[0]; out.push({ w: x.w, c: x.c, by, n }); if (out.length >= max) break; }
  return out;
}
