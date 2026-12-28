/* Klanglabbet – tidslinjen. Som i ett filmprogram: block på spår, tiden går åt höger.
   Dra ett block för att flytta, i kanten för att klippa. Dra i tomrum för att bläddra, nyp för att zooma. */
import { h, clamp, gesture, setText } from './controls.js';

const RULER = 24, EDGE = 18, TRACKS = 6;

export function makeTimeline({ canvas: cv, srcs, S, E, queue, say, tapClip, clock, toLoop }) {
  const g = cv.getContext('2d'), css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue(n).trim();
  const C = { ink: v('--ink'), dim: v('--dim'), bone: v('--bone'), dark: v('--dark'), sig: v('--sig'), lcd: v('--lcd') };
  const FONT = getComputedStyle(document.body).fontFamily;
  let W = 0, H = 0, x0 = 0, z = 22, sel = null, dirty = true, ghost = null, wasPos = -1;
  const row = () => (H - RULER) / (TRACKS + 0.72), beatH = () => row() * 0.72;
  const X = (b) => (b - x0) * z, B = (x) => x0 + x / z;
  const yT = (t) => RULER + beatH() + t * row();
  const trackAt = (y) => Math.floor((y - RULER - beatH()) / row());
  const maxX = () => Math.max(0, E.songLen() + 16 - W / z);
  const scroll = (b) => { x0 = clamp(b, 0, maxX()); dirty = true; };
  const block = (id) => S.song.blocks.find((b) => b.id === id);
  const snap = (b, step = 1) => (S.song.snap ? Math.round(b / step) * step : b);
  const buzz = () => navigator.vibrate?.(8);
  new ResizeObserver(() => {
    const r = cv.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1); if (!r.width) return;
    if (!W) z = Math.max(12, r.width / 16);
    W = r.width; H = r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); g.setTransform(d, 0, 0, d, 0, 0); dirty = true;
  }).observe(cv);

  const select = (id) => { sel = id; dirty = true; const b = block(id); if (b && (X(b.at) < 0 || X(b.at) > W - 30)) scroll(b.at - 2); queue(); };
  const check = () => { if (sel && !block(sel)) sel = null; dirty = true; };
  const copy = () => { const id = sel && E.songCopy(sel); if (id) { select(id); buzz(); } };
  const remove = () => { if (!sel) return; E.songDel(sel); sel = null; dirty = true; queue(); };
  const split = () => {
    const id = sel && E.songSplit(sel, E.position().song);
    if (id) { select(id); buzz(); } else say('Ställ strecket mitt i blocket först: tryck på siffrorna högst upp.');
  };

  /* ---------- Fingrar ---------- */
  const pts = new Map();
  let act = null, pinch = null, lastTap = { t: 0, id: null };
  const at = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function pick(x, y) {
    const t = trackAt(y); let hit = null;
    for (const b of S.song.blocks) {
      if (b.t !== t) continue;
      const a = X(b.at), e = X(E.blockEnd(b)); if (x < a - 8 || x > e + 8) continue;
      if (!hit || b.id === sel) hit = { b, a, e };
    }
    if (!hit) return null;
    const w = hit.e - hit.a, edge = hit.b.id === sel || w > 60 ? Math.min(EDGE, w / 3) : 0;   // små block: välj först, klipp sen
    return { b: hit.b, part: x < hit.a + edge ? 'in' : x > hit.e - edge ? 'out' : 'move' };
  }
  function endAct(cancelled) {
    if (!act) return; const a = act; act = null; clearTimeout(a.hold); cancelAnimationFrame(a.raf);
    if (a.marked) { if (cancelled) E.songUndo(); else E.songUnmark(); }
    dirty = true; queue();
  }
  cv.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button) return;
    const p = at(e); pts.set(e.pointerId, p);
    try { cv.setPointerCapture(e.pointerId); } catch { /* äldre */ }
    if (pts.size === 2) {
      endAct(true); const [a, b] = [...pts.values()];
      pinch = { d: Math.max(20, Math.abs(a.x - b.x)), z, mid: B((a.x + b.x) / 2) }; return;
    }
    if (pts.size > 2) return;
    const hit = p.y < RULER ? null : pick(p.x, p.y);
    act = { id: e.pointerId, x: p.x, y: p.y, moved: false, x0, kind: p.y < RULER ? 'seek' : p.y < RULER + beatH() ? 'beat' : hit ? hit.part : 'pan' };
    if (hit) {
      act.b = hit.b.id; act.o = { ...hit.b }; act.grab = B(p.x) - hit.b.at;
      act.hold = setTimeout(() => { if (!act || act.moved) return; const id = act.b; endAct(); buzz(); E.songDel(id); check(); say('Blocket är borttaget.', ['ÅNGRA', () => { E.songUndo(); queue(); }]); queue(); }, 750);
    }
  });
  function drag(p) {
    const a = act, spb = 60 / S.bpm;
    if (a.kind === 'pan' || a.kind === 'beat') { scroll(a.x0 - (p.x - a.x) / z); return; }
    if (!a.b || !block(a.b)) return;
    const o = a.o, b = B(p.x);
    if (a.kind === 'move') E.songSet(a.b, { at: Math.max(0, snap(b - a.grab)), t: clamp(trackAt(p.y), 0, TRACKS - 1) });
    else if (a.kind === 'out') E.songSet(a.b, { len: (Math.max(o.at + 0.1, snap(b, 0.25)) - o.at) * spb });
    else {
      const loop = E.asset(o.a)?.loop, end = o.at + o.len / spb, na = clamp(snap(b, 0.25), loop ? 0 : Math.max(0, o.at - o.in / spb), end - 0.1);
      E.songSet(a.b, { at: na, in: o.in + (na - o.at) * spb, len: (end - na) * spb });
    }
    dirty = true;
  }
  /* Nära kanten bläddrar tidslinjen av sig själv */
  function edgeScroll() {
    if (!act || !act.b || !act.moved) return;
    const p = act.p, d = p.x > W - 26 ? 1 : p.x < 26 ? -1 : 0;
    if (d) { x0 = Math.max(0, x0 + d * 3 / z); drag(p); }
    act.raf = requestAnimationFrame(edgeScroll);
  }
  cv.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return; const p = at(e); pts.set(e.pointerId, p);
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()]; z = clamp(pinch.z * Math.max(20, Math.abs(a.x - b.x)) / pinch.d, 4, 120);
      scroll(pinch.mid - (a.x + b.x) / 2 / z); return;
    }
    if (!act || act.id !== e.pointerId) return;
    if (!act.moved) {
      if (Math.hypot(p.x - act.x, p.y - act.y) < 8) return;
      act.moved = true; clearTimeout(act.hold);
      if (act.b) { E.songMark(); act.marked = true; sel = act.b; act.p = p; act.raf = requestAnimationFrame(edgeScroll); queue(); }
    }
    act.p = p;
    if (act.kind === 'seek') { act.seek = Math.max(0, B(p.x)); dirty = true; } else drag(p);
  });
  const up = (e, cancelled) => {
    if (!pts.delete(e.pointerId)) return;
    if (pinch) { if (!pts.size) pinch = null; return; }
    if (!act || act.id !== e.pointerId) return;
    const a = act, p = at(e);
    if (!cancelled && a.kind === 'seek') E.songSeek(snap(Math.max(0, B(a.moved ? p.x : a.x)), 0.25));
    else if (!cancelled && !a.moved) {
      if (a.b) {
        const now = e.timeStamp, dbl = lastTap.id === a.b && now - lastTap.t < 340;
        lastTap = { t: dbl ? 0 : now, id: a.b };
        clearTimeout(a.hold); act = null;
        if (dbl) { sel = a.b; copy(); } else { sel = a.b; dirty = true; queue(); }
        return;
      }
      if (a.kind === 'beat') { const bar = Math.floor(B(p.x) / 4); E.songMark(); E.songBeat(bar, !S.song.beat[bar]); buzz(); } else { sel = null; E.songSeek(snap(Math.max(0, B(p.x)))); }
    }
    endAct(cancelled);
  };
  cv.addEventListener('pointerup', (e) => up(e, false));
  cv.addEventListener('pointercancel', (e) => up(e, true));
  cv.addEventListener('lostpointercapture', (e) => up(e, true));
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) { const m = B(at(e).x), px = at(e).x; z = clamp(z * Math.exp(-e.deltaY * 0.01), 4, 120); scroll(m - px / z); } else scroll(x0 + (e.deltaX || e.deltaY) / z);
  }, { passive: false });
  cv.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key], t = { ArrowUp: -1, ArrowDown: 1 }[e.key], b = block(sel);
    if (e.key === 'Enter') { const l = [...S.song.blocks].sort((p, q) => p.at - q.at || p.t - q.t); if (l.length) select(l[(l.findIndex((q) => q.id === sel) + 1) % l.length].id); } else if (d || t) {
      if (b) { E.songMark(); E.songSet(sel, { at: b.at + (d || 0), t: b.t + (t || 0) }); E.songUnmark(); } else if (d) E.songSeek(E.position().song + d);
    } else if (e.key === 'Delete' || e.key === 'Backspace') remove(); else if (e.key.toLowerCase() === 'c' && !e.metaKey && !e.ctrlKey) copy(); else return;
    e.preventDefault(); dirty = true; queue();
  });

  /* ---------- Sångknapparna under ---------- */
  const keys = S.clips.map((_, i) => {
    const sm = h('small'), el = h('button', { class: 'src', type: 'button' }, String(i + 1), sm);
    let over = null, px = 0, py = 0;
    el.addEventListener('pointerdown', (e) => { px = e.clientX; py = e.clientY; });
    const full = () => ['ready', 'play'].includes(S.clips[i].state);
    gesture(el, {
      threshold: 10,
      tap: () => {
        if (!full()) { if (S.clips[i].state === 'empty' && S.playing && S.mic === 'silent') say('Utan hörlurar hörs musiken med i inspelningen.', null, 4000); tapClip(i); return; }
        const id = E.songAdd(i, null, snap(E.position().song)); if (id) { select(id); buzz(); if (!S.playing) E.songSeek(S.song.snap ? Math.ceil(E.blockEnd(block(id)) - 0.05) : E.blockEnd(block(id))); }
      },
      move: (_, dx, dy) => {
        if (!full()) return;
        const r = cv.getBoundingClientRect(), x = px + dx - r.left, y = py + dy - r.top;
        over = y > 0 && y < H ? { t: clamp(trackAt(y), 0, TRACKS - 1), at: Math.max(0, snap(B(x - 20))), beats: S.clips[i].dur * S.bpm / 60 } : null;
        ghost = over; dirty = true;
      },
      end: (moved, cancelled) => { ghost = null; dirty = true; if (moved && !cancelled && over) { const id = E.songAdd(i, over.t, over.at); if (id) { select(id); buzz(); } } over = null; },
    });
    return { el, sm };
  });

  /* ---------- Looparna, samma rad ---------- */
  let loops = false;
  const hasLoop = (i) => ['play', 'mute'].includes(S.loops[i].state);
  const nextBar = (b) => (S.song.snap ? Math.ceil(b / 4 - 0.02) * 4 : b);
  async function addLoop(i, t, at) {
    const id = await E.songAddLoop(i, t, at);
    if (!id) { say('Loopen gick inte att hämta. Försök igen.'); return null; }
    buzz(); return id;
  }
  const loopKeys = S.loops.map((_, i) => {
    const sm = h('small'), el = h('button', { class: 'src lp', type: 'button' }, String(i + 1), sm);
    let over = null, px = 0, py = 0;
    el.addEventListener('pointerdown', (e) => { px = e.clientX; py = e.clientY; });
    gesture(el, {
      threshold: 10,
      tap: async () => {
        if (!hasLoop(i)) { toLoop(); say(S.loops[i].state === 'empty' ? `Spela in en loop på spår ${i + 1} först.` : 'Loopen spelas in. Vänta tills den är klar.'); return; }
        const id = await addLoop(i, null, nextBar(E.position().song)); if (id) { select(id); tip(); }
      },
      move: (_, dx, dy) => {
        if (!hasLoop(i)) return;
        const r = cv.getBoundingClientRect(), x = px + dx - r.left, y = py + dy - r.top;
        over = y > 0 && y < H ? { t: clamp(trackAt(y), 0, TRACKS - 1), at: Math.max(0, snap(B(x - 20), 4)), beats: S.loops[i].bars * 4 } : null;
        ghost = over; dirty = true;
      },
      end: async (moved, cancelled) => { const o = over; over = ghost = null; dirty = true; if (moved && !cancelled && o) { const id = await addLoop(i, o.t, o.at); if (id) { select(id); tip(); } } },
    });
    return { el, sm };
  });
  let tips = 0;
  const tip = () => { if (tips++ < 2) say('Dra i blockets högra kant så upprepas loopen.', null, 5000); };
  const swap = h('button', { class: 'src swap', type: 'button', onclick: () => { show(!loops); queue(); } });
  function show(l) {
    loops = l; setText(swap, l ? 'SÅNG' : 'LOOP'); swap.setAttribute('aria-label', l ? 'Visa sångknapparna' : 'Visa looparna');
    srcs.classList.toggle('loops', l); srcs.replaceChildren(swap, ...(l ? loopKeys : keys).map((k) => k.el));
  }
  /* Lägger alla loopar som spelar under varandra vid strecket */
  async function addPlaying() {
    let list = S.loops.map((_, i) => i).filter((i) => S.loops[i].state === 'play');
    if (!list.length) list = S.loops.map((_, i) => i).filter(hasLoop);
    if (!list.length) return 0;
    const at = nextBar(E.position().song); E.songMark(); let last = null, n = 0;
    for (const i of list) { const id = await E.songAddLoop(i, null, at, true); if (id) { last = id; n++; } }
    E.songUnmark(); if (last) { sel = null; loops = true; show(true); scroll(at - 2); }
    return n;
  }

  /* ---------- Rita ---------- */
  function peaks(c) {
    if (c.peaks) return c.peaks;
    const n = Math.ceil(c.l.length / c.sr * 50), o = c.peaks = new Float32Array(n), st = c.sr / 50; let top = 0.05;
    for (let k = 0; k < n; k++) { let m = 0; const e = Math.min(c.l.length, (k + 1) * st); for (let j = Math.floor(k * st); j < e; j += 8) { const q = Math.abs(c.l[j]); if (q > m) m = q; } o[k] = m / 32767; top = Math.max(top, o[k]); }
    for (let k = 0; k < n; k++) o[k] /= top;
    return o;
  }
  const font = (px, w = 700) => { g.font = `${w} ${px}px ${FONT}`; };
  function draw(pos) {
    if (!W) return;
    const p = act?.seek ?? (pos.song || 0);
    if (S.playing && S.song.on && !act && !pinch && (X(p) > W * 0.92 || X(p) < 0)) { x0 = Math.max(0, p - W / z * 0.12); dirty = true; }
    if (!dirty && p === wasPos) return; dirty = false; wasPos = p;
    g.clearRect(0, 0, W, H);
    const rh = row(), bh = beatH(), every = z * 4 < 26 ? 4 : z * 4 < 46 ? 2 : 1;
    // Rutnät
    for (let t = 0; t < TRACKS; t++) { g.fillStyle = t % 2 ? '#212225' : '#26272a'; g.fillRect(0, yT(t), W, rh); }
    for (let b = Math.floor(x0); b <= B(W); b++) {
      const bar = b % 4 === 0; if (!bar && z < 14) continue;
      g.fillStyle = bar ? '#4a4c51' : '#313337'; g.fillRect(Math.round(X(b)), bar ? 0 : RULER + bh, 1, H);
      if (bar && (b / 4) % every === 0) { g.fillStyle = C.dim; font(13, 600); g.textAlign = 'left'; g.fillText(String(b / 4 + 1), X(b) + 5, 17); }
    }
    // Beat
    for (let i = Math.floor(x0 / 4); i <= B(W) / 4; i++) {
      const x = X(i * 4) + 1.5, w = z * 4 - 2, on = S.song.beat[i];
      g.fillStyle = on ? '#8b897e' : '#1a1b1d'; g.beginPath(); g.roundRect ? g.roundRect(x, RULER + 1, w, bh - 3, 4) : g.rect(x, RULER + 1, w, bh - 3); g.fill();
      if (on) { g.fillStyle = C.dark; const n = w > 40 ? 16 : 4; for (let k = 0; k < n; k++) { const s = k * 16 / n, m = Math.max(S.pattern[0][s], S.pattern[1][s], S.pattern[2][s] * 0.5); if (m) g.fillRect(x + 4 + (w - 8) * k / n, RULER + bh - 5 - (bh - 11) * m, Math.max(1.5, (w - 8) / n - 2), (bh - 11) * m); } }
    }
    if (!S.song.beat.some(Boolean)) { g.fillStyle = C.dim; font(13, 600); g.textAlign = 'left'; g.fillText('Tryck här för beat', 9, RULER + bh / 2 + 4); }
    // Block
    const rect = (x, y, w, hh, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, hh, r); else g.rect(x, y, w, hh); };
    for (const b of [...S.song.blocks].sort((q) => (q.id === sel ? 1 : -1))) {
      const x = X(b.at), w = Math.max(5, X(E.blockEnd(b)) - x - 1), y = yT(b.t) + 2, hh = rh - 4; if (x > W || x + w < 0) continue;
      const on = b.id === sel, c = E.asset(b.a);
      g.fillStyle = on ? C.sig : c?.loop ? C.lcd : C.bone; rect(x, y, w, hh, 5); g.fill();
      if (c) {
        const pk = peaks(c), a = Math.max(0, x), e = Math.min(W, x + w), mid = y + hh / 2; g.fillStyle = on ? '#1c0800' : C.dark; g.globalAlpha = 0.8;
        for (let q = a + 2; q < e - 2; q += 3) { const k = pk[Math.floor((c.loop ? (b.in + (q - x) / w * b.len) % c.loop : b.in + (q - x) / w * b.len) * 50)] || 0, m = Math.max(1, k * (hh / 2 - 5)); g.fillRect(q, mid - m, 2, m * 2); }
        g.globalAlpha = 1;
        if (c.loop) for (let s = c.loop - b.in; s < b.len - 0.02; s += c.loop) { const q = x + s / b.len * w; g.fillRect(q - 1, y, 1.5, 6); g.fillRect(q - 1, y + hh - 6, 1.5, 6); }   // här börjar nästa varv
      }
      if (on && w > 34) { g.fillStyle = '#1c0800'; for (const q of [x + 5, x + w - 8]) g.fillRect(q, y + hh * 0.25, 3, hh * 0.5); }
    }
    if (ghost) { g.globalAlpha = 0.7; g.fillStyle = C.sig; rect(X(ghost.at), yT(ghost.t) + 2, Math.max(8, ghost.beats * z), rh - 4, 5); g.fill(); g.globalAlpha = 1; }
    // Spelhuvud
    const px = X(p); g.fillStyle = C.sig; g.fillRect(px - 1, 0, 2, H); g.beginPath(); g.moveTo(px - 7, 0); g.lineTo(px + 7, 0); g.lineTo(px, 11); g.fill();
  }

  show(false);
  return {
    show(at) { sel = null; show(true); z = Math.min(z, Math.max(6, W / 34)); scroll(at - 1); queue(); }, addPlaying, draw, select, check, copy, remove, split, selected: () => (block(sel) ? sel : null),
    update() {
      dirty = true;
      keys.forEach(({ el, sm }, i) => {
        const c = S.clips[i], s = c.state; el.dataset.s = s;
        setText(sm, s === 'empty' ? 'tom' : s === 'rec' ? 'klar' : clock(Math.max(1, Math.round(c.dur))));
        el.setAttribute('aria-label', s === 'empty' ? `Knapp ${i + 1} är tom, tryck för att spela in` : s === 'rec' ? `Knapp ${i + 1} spelar in, tryck när du är klar` : `Lägg knapp ${i + 1} i låten`);
      });
      loopKeys.forEach(({ el, sm }, i) => {
        const l = S.loops[i], s = l.state, n = l.bars || S.loopBars; el.dataset.s = s;
        setText(sm, s === 'empty' ? 'tom' : hasLoop(i) ? `${n} ${n > 1 ? 'takter' : 'takt'}` : 'spelar in');
        el.setAttribute('aria-label', hasLoop(i) ? `Lägg loop ${i + 1} i låten` : `Loop ${i + 1} är tom, gå till LOOP`);
      });
    },
  };
}
