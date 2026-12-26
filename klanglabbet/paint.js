/* Klanglabbet – måla effekter direkt på ljudvågen.
   Dra i sidled: måla. Dra uppåt eller nedåt på en bit: mer eller mindre. Dra i kanten på en vald bit: längre eller kortare.
   Två fingrar zoomar och bläddrar, tryck i tomrum spelar därifrån. */
import { h, clamp, setText, sheet } from './controls.js';

const FX = [
  ['throw', 'Ekokast', '#ff6a55', 0.75], ['reverse', 'Baklänges', '#5fb0ff', 0.7], ['stutter', 'Stutter', '#ecd643', 0.5],
  ['tape', 'Bandstopp', '#ff93bd', 1], ['demon', 'Demon', '#ab90ff', 1], ['double', 'Dubbel', '#52d9a6', 0.8],
];
const DEF = Object.fromEntries(FX.map(([id, name, color, amt]) => [id, { name, color, amt }]));
let tool = 'throw';

/* o: {title, orig, from, to, grid?, use(ljud), restore(), done?()} */
export function paintSheet(o) {
  const { S, E, orig } = o, base = E.unpainted(orig), dur = base.l.length / base.sr, t0 = o.from, t1 = Math.min(o.to, dur), span = t1 - t0;
  let marks = (orig.paint || []).map((m) => ({ ...m })), sel = null, cur = orig, open = true, run = 0, busy = false, timer = 0, note = '';
  const first = JSON.stringify(marks), past = [];
  let W = 0, H = 0, view = t0, sec = span <= 7 ? span : 5, dirty = true, raf = 0, follow = false;
  const cv = h('canvas', { id: 'pw', role: 'img', 'aria-label': 'Ljudvågen. Dra över den för att måla.' }), mini = h('canvas', { id: 'pm', 'aria-hidden': 'true' });
  const g = cv.getContext('2d'), mg = mini.getContext('2d'), css = getComputedStyle(document.documentElement), ink = css.getPropertyValue('--ink').trim(), FONT = getComputedStyle(document.body).fontFamily;
  const X = (t) => (t - view) / sec * W, at = (x) => view + x / W * sec;
  const scroll = (t) => { view = clamp(t, t0, Math.max(t0, t1 - sec)); dirty = true; };
  const snap = (t) => (o.grid && S.song.snap ? clamp(o.grid.t0 + Math.round((t - o.grid.t0) / o.grid.step) * o.grid.step, t0, t1) : t);
  const amount = (m) => (m.fx === 'stutter' ? ['1/8', '1/16', '1/32'][E.stutterStep(m.amt)] : `${Math.round(m.amt * 100)} %`);

  /* ---------- Knappar ---------- */
  const info = h('p', { role: 'status' }), del = h('button', { class: 'key', type: 'button', onclick: () => { if (!sel) return; const m = sel; mark(); marks = marks.filter((q) => q !== m); sel = null; apply(m); } }, 'Ta bort');
  const undo = h('button', { class: 'key', type: 'button', onclick: () => { if (!past.length) return; marks = JSON.parse(past.pop()); sel = null; apply(null); } }, 'Ångra');
  const play = h('button', { class: 'key', type: 'button', onclick: () => { if (E.hearing()) E.hush(); else listen(t0, 0); } }, 'Lyssna');
  const pal = FX.map(([id, name, color]) => h('button', { class: 'key', type: 'button', style: `--c:${color}`, onclick: () => { tool = id; sel = null; text(); } }, h('i'), name));
  function text() {
    const m = sel;
    setText(info, busy ? 'Målar …' : note || (m ? `${DEF[m.fx].name} ${amount(m)}. Dra upp eller ner, eller i kanten.` : marks.length ? 'Tryck på en bit för att ändra den.' : `Dra över ett ord för ${DEF[tool].name.toLowerCase()}.`));
    del.hidden = !m; undo.disabled = !past.length; FX.forEach(([id], i) => pal[i].setAttribute('aria-pressed', String(id === tool)));
    dirty = true; tick();
  }
  const mark = () => { past.push(JSON.stringify(marks)); if (past.length > 40) past.shift(); };

  /* ---------- Ljud ---------- */
  function listen(from, len) {
    follow = !len;                                           // vyn står still när man bara hör det man nyss målade
    const loop = cur.loop, end = loop ? loop : Math.max(t1, 0);
    E.hear(cur, from, len || (loop ? loop : (o.to === Infinity ? cur.l.length / cur.sr : Math.max(end, t1)) - from)); setText(play, 'Stopp'); tick();
  }
  /* Bara den senaste ändringen räknas. near: biten som ska spelas upp när det är klart */
  let near = null, pending = false;
  const settle = () => { if (!open && !pending) { o.done?.(); o.queue(); } };   // stänger man snabbt hinner sista biten ändå med
  function apply(m) { near = m; note = ''; run++; pending = true; clearTimeout(timer); timer = setTimeout(render, 30); text(); }
  async function render() {
    if (busy) { timer = setTimeout(render, 60); return; }
    const me = run, same = JSON.stringify(marks) === first; busy = true; E.hush(); text();
    let c = null; try { c = same ? orig : await E.paintOn(orig, marks); } catch (e) { console.error(e); }
    busy = false;
    if (me !== run) { if (c && c !== orig) E.dropAsset(c.id); return; }
    pending = false;
    if (!c) { settle(); note = 'Det gick inte att måla. Försök igen.'; text(); return; }
    const old = cur; cur = c; if (same) o.restore(); else o.use(c); if (old !== orig && old !== c) E.dropAsset(old.id);
    note = ''; text(); o.queue(); settle();
    if (near && open) { const m = near, a = Math.max(t0, m.a - 0.6), room = cur.l.length / cur.sr - a; listen(a, cur.loop ? cur.loop : Math.max(0.1, Math.min(room, m.b - a + (m.fx === 'throw' ? 1.8 : 0.5)))); }
  }

  /* ---------- Fingrar ---------- */
  const pts = new Map(); let act = null, pinch = null;
  const pos = (el, e) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const hits = (x) => marks.filter((m) => X(m.a) - 5 <= x && X(m.b) + 5 >= x);
  cv.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button) return;
    const p = pos(cv, e); pts.set(e.pointerId, p); try { cv.setPointerCapture(e.pointerId); } catch { /* äldre */ }
    if (pts.size === 2) { cancel(); const [a, b] = [...pts.values()]; pinch = { d: Math.max(24, Math.abs(a.x - b.x)), sec, mid: at((a.x + b.x) / 2) }; return; }
    if (pts.size > 2) return;
    const under = hits(p.x), m = under.includes(sel) ? sel : under.at(-1), w = m ? X(m.b) - X(m.a) : 0, edge = Math.min(20, Math.max(8, w / 3));
    act = { id: e.pointerId, x: p.x, y: p.y, m, under, kind: null, before: JSON.stringify(marks), side: sel && m === sel ? (p.x < X(m.a) + edge ? 'a' : p.x > X(m.b) - edge ? 'b' : null) : null };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return; const p = pos(cv, e); pts.set(e.pointerId, p);
    if (pinch && pts.size >= 2) { const [a, b] = [...pts.values()]; sec = clamp(pinch.sec * pinch.d / Math.max(24, Math.abs(a.x - b.x)), Math.min(0.5, span), span); scroll(pinch.mid - (a.x + b.x) / 2 / W * sec); tick(); return; }
    const a = act; if (!a || a.id !== e.pointerId) return;
    if (!a.kind) {
      const dx = Math.abs(p.x - a.x), dy = Math.abs(p.y - a.y); if (Math.max(dx, dy) < 7) return;
      if (dy > dx && a.m) { a.kind = 'amt'; sel = a.m; a.v = a.m.amt; } else if (a.side) a.kind = 'edge'; else if (dx >= dy) { a.kind = 'paint'; sel = a.n = { fx: tool, a: 0, b: 0, amt: DEF[tool].amt }; marks.push(a.n); } else { a.kind = 'none'; }
      note = '';
    }
    if (a.kind === 'amt') sel.amt = clamp(a.v - (p.y - a.y) / 130, 0.05, 1);
    if (a.kind === 'edge') { const t = clamp(snap(at(p.x)), t0, t1); if (a.side === 'a') sel.a = Math.min(t, sel.b - 0.06); else sel.b = Math.max(t, sel.a + 0.06); }
    if (a.kind === 'paint') { const q = clamp(at(a.x), t0, t1), r = clamp(at(p.x), t0, t1); a.n.a = snap(Math.min(q, r)); a.n.b = Math.max(snap(Math.max(q, r)), a.n.a + 0.001); }
    text();
  });
  function cancel() { if (!act) return; if (act.kind && act.kind !== 'none') { marks = JSON.parse(act.before); sel = null; } act = null; text(); }
  const up = (e, bad) => {
    if (!pts.delete(e.pointerId)) return;
    if (pinch) { if (!pts.size) pinch = null; return; }
    const a = act; if (!a || a.id !== e.pointerId) return;
    if (bad) { cancel(); return; }
    act = null;
    if (!a.kind) {
      if (a.under.length) { sel = a.under[(a.under.indexOf(sel) + 1) % a.under.length]; tool = sel.fx; navigator.vibrate?.(8); } else if (sel) sel = null; else listen(clamp(at(a.x), t0, t1 - 0.05), 0);
      text(); return;
    }
    if (a.kind === 'none') return;
    let m = sel;
    if (a.kind === 'paint' && m.b - m.a < 0.06) { marks = marks.filter((q) => q !== m); sel = null; note = 'Dra lite längre för att måla.'; text(); return; }
    // Samma färg som går ihop blir en enda bit
    if (a.kind !== 'amt') for (const q of [...marks]) if (q !== m && q.fx === m.fx && q.a <= m.b && q.b >= m.a) { m.a = Math.min(m.a, q.a); m.b = Math.max(m.b, q.b); marks = marks.filter((z) => z !== q); }
    past.push(a.before); if (past.length > 40) past.shift();
    apply(m);
  };
  cv.addEventListener('pointerup', (e) => up(e, false)); cv.addEventListener('pointercancel', (e) => up(e, true)); cv.addEventListener('lostpointercapture', (e) => up(e, true));
  cv.addEventListener('wheel', (e) => { e.preventDefault(); if (e.ctrlKey || e.metaKey) { const x = pos(cv, e).x, m = at(x); sec = clamp(sec * Math.exp(e.deltaY * 0.01), Math.min(0.5, span), span); scroll(m - x / W * sec); } else scroll(view + (e.deltaX || e.deltaY) / W * sec); tick(); }, { passive: false });
  const jump = (e) => { if (e.type === 'pointermove' && !e.buttons) return; try { mini.setPointerCapture(e.pointerId); } catch { /* äldre */ } scroll(t0 + pos(mini, e).x / W * span - sec / 2); tick(); };
  mini.addEventListener('pointerdown', jump); mini.addEventListener('pointermove', jump);

  /* ---------- Rita ---------- */
  function peaks(c) {
    if (c.fine) return c.fine;
    const st = c.sr / 200, n = Math.ceil(c.l.length / st), p = new Float32Array(n); let top = 0.03;
    for (let k = 0; k < n; k++) { let m = 0; const e = Math.min(c.l.length, (k + 1) * st); for (let j = Math.floor(k * st); j < e; j += 4) m = Math.max(m, Math.abs(c.l[j]), Math.abs(c.r[j])); p[k] = m / 32767; top = Math.max(top, p[k]); }
    for (let k = 0; k < n; k++) p[k] /= top;
    Object.defineProperty(c, 'fine', { value: p, enumerable: false }); return p;
  }
  const level = (p, a, b) => { let m = 0; for (let k = Math.floor(a * 200); k <= b * 200 && k < p.length; k++) m = Math.max(m, p[k]); return m; };
  function draw() {
    const head = E.hearTime(), p = peaks(cur), mid = H / 2 + 5, half = H / 2 - 14;
    if (follow && head !== null && !act && !pinch && (head > view + sec * 0.95 || head < view)) scroll(head - sec * 0.08);
    g.clearRect(0, 0, W, H);
    if (o.grid) { const s = o.grid.step; for (let k = Math.ceil((view - o.grid.t0) / s); o.grid.t0 + k * s < view + sec; k++) { const big = k % 4 === 0; if (!big && s / sec * W < 9) continue; g.fillStyle = big ? '#4a4c51' : '#2d2f33'; g.fillRect(Math.round(X(o.grid.t0 + k * s)), 0, 1, H); } }
    for (const m of marks) {
      const x = X(m.a), w = Math.max(2, X(m.b) - x), y = 14 + (H - 14) * (1 - m.amt); g.fillStyle = DEF[m.fx].color;
      g.globalAlpha = m === sel ? 0.22 : 0.12; g.fillRect(x, 14, w, H); g.globalAlpha = m === sel ? 0.45 : 0.28; g.fillRect(x, y, w, H - y); g.globalAlpha = 1; g.fillRect(x, y, w, 2);
    }
    for (let x = 1; x < W; x += 4) {
      const t = at(x), v = level(p, t, t + 4 / W * sec), a = Math.max(1, v * half), m = marks.filter((q) => q.a <= t && q.b > t).at(-1);
      g.fillStyle = m ? DEF[m.fx].color : '#a9a79d'; g.fillRect(x, mid - a, 2.5, a * 2);
    }
    // Färgremsor överst, en rad per effekt när de ligger på varandra
    for (const m of marks) { const row = marks.filter((q) => q !== m && q.a < m.b && q.b > m.a && marks.indexOf(q) < marks.indexOf(m)).length % 3; g.fillStyle = DEF[m.fx].color; g.fillRect(X(m.a), row * 4.5, Math.max(3, X(m.b) - X(m.a)), 3.5); }
    if (sel) {
      const x = X(sel.a), e = X(sel.b); g.strokeStyle = DEF[sel.fx].color; g.lineWidth = 2; g.strokeRect(x, 14, e - x, H - 15);
      g.fillStyle = ink; for (const q of [x + 4, e - 7]) if (e - x > 24) g.fillRect(q, H / 2 - 12, 3, 26);
      if (act && act.kind) { g.font = `700 24px ${FONT}`; const s = act.kind === 'amt' ? amount(sel) : DEF[sel.fx].name, w = g.measureText(s).width, q = clamp((x + e) / 2 - w / 2, 6, W - w - 6); g.fillStyle = 'rgba(15,16,17,.82)'; g.fillRect(q - 6, 18, w + 12, 30); g.fillStyle = ink; g.fillText(s, q, 42); }
    }
    if (head !== null) { g.fillStyle = ink; g.fillRect(X(head) - 1, 0, 2, H); }
    const M = (t) => (t - t0) / span * W; mg.clearRect(0, 0, W, 30); mg.fillStyle = '#6d6c66';
    for (let x = 0; x < W; x += 3) { const t = t0 + x / W * span, a = Math.max(0.5, level(p, t, t + 3 / W * span) * 12); mg.fillRect(x, 15 - a, 2, a * 2); }
    for (const m of marks) { mg.fillStyle = DEF[m.fx].color; mg.globalAlpha = 0.75; mg.fillRect(M(m.a), 0, Math.max(2, M(m.b) - M(m.a)), 30); } mg.globalAlpha = 1;
    if (sec < span - 0.01) { mg.strokeStyle = ink; mg.lineWidth = 2; mg.strokeRect(M(view) + 1, 1, sec / span * W - 2, 28); }
    if (head !== null) { mg.fillStyle = ink; mg.fillRect(M(head) - 1, 0, 2, 30); }
  }
  function tick() { if (!raf && open) raf = requestAnimationFrame(() => { raf = 0; if (!W) return; if (dirty || E.hearing()) { dirty = false; draw(); } if (E.hearing()) tick(); }); }
  const ro = new ResizeObserver(() => {
    const r = cv.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1); if (!r.width) return; W = r.width; H = r.height;
    for (const [c, q, y] of [[cv, g, H], [mini, mg, 30]]) { c.width = Math.round(W * d); c.height = Math.round(y * d); q.setTransform(d, 0, 0, d, 0, 0); } dirty = true; tick();
  });

  const off = E.on('heard', () => { if (!E.hearing()) { setText(play, 'Lyssna'); dirty = true; tick(); } });
  sheet(o.title, (close) => [h('div', { class: 'pinfo' }, info, del), cv, mini, h('div', { class: 'pal' }, pal),
    h('div', { class: 'g3 foot' }, undo, play, h('button', { class: 'key sig', type: 'button', onclick: () => close() }, 'Klar'))], () => {
    open = false; cancelAnimationFrame(raf); ro.disconnect(); E.hush(); off(); settle();
  });
  ro.observe(cv); text();
}
