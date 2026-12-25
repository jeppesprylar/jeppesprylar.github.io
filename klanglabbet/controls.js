/* Klanglabbet – reglagen. En gest överallt: tryck, dra upp/ner, dra i sidled. */

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/* Bygger element. Text blir alltid text, aldrig HTML. */
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}

export function setText(el, s) { if (el.textContent !== s) el.textContent = s; }

/* Släpp allt som hålls om fönstret tappar fokus. */
const held = new Set();
const releaseAll = () => { for (const f of [...held]) f(); };
addEventListener('blur', releaseAll);
addEventListener('pagehide', releaseAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

/* Grundgesten. axis låses när fingret rört sig förbi tröskeln.
   o: down, tap, start(axis), move(axis,dx,dy), end(moved), hold, holdMs, threshold, axes */
export function gesture(el, o) {
  let id = null, x0 = 0, y0 = 0, axis = null, timer = 0, longed = false;
  const th = o.threshold || 9;
  const finish = (cancelled) => {
    if (id === null) return;
    const pid = id; id = null;
    clearTimeout(timer); held.delete(abort);
    el.classList.remove('down', 'holding');
    try { el.releasePointerCapture(pid); } catch { /* redan släppt */ }
    if (!cancelled && !axis && !longed) o.tap?.();
    o.end?.(!!axis, cancelled);
  };
  const abort = () => finish(true);
  el.addEventListener('pointerdown', (e) => {
    if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY; axis = null; longed = false;
    try { el.setPointerCapture(id); } catch { /* äldre webbläsare */ }
    held.add(abort);
    el.classList.add('down');
    o.down?.(e);
    if (o.hold && (!o.canHold || o.canHold())) {
      el.classList.add('holding');
      timer = setTimeout(() => { longed = true; el.classList.remove('holding'); o.hold(); }, o.holdMs || 700);
    }
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id || longed) return;
    let dx = e.clientX - x0, dy = e.clientY - y0;
    if (!axis) {
      if (Math.hypot(dx, dy) < th) return;
      const want = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (o.axes && !o.axes.includes(want)) return;
      axis = want; clearTimeout(timer); el.classList.remove('holding');
      x0 = e.clientX; y0 = e.clientY; dx = dy = 0;
      o.start?.(axis);
    }
    o.move?.(axis, dx, dy);
  });
  el.addEventListener('pointerup', (e) => { if (e.pointerId === id) finish(false); });
  el.addEventListener('pointercancel', (e) => { if (e.pointerId === id) finish(true); });
  el.addEventListener('lostpointercapture', (e) => { if (e.pointerId === id) finish(true); });
  /* Tangentbord ger click utan pekare (detail 0). */
  if (o.tap) el.addEventListener('click', (e) => { if (e.detail === 0) o.tap(true); });
}

/* Hålls inne: on vid tryck, off vid släpp, vad som än händer. */
export function holdKey(el, on, off, move) {
  let active = false;
  const start = () => { if (!active) { active = true; el.classList.add('lit'); on(); } };
  const stop = () => { if (active) { active = false; el.classList.remove('lit'); off(); } };
  gesture(el, { down: start, end: stop, move, threshold: 14 });
  const kill = () => { held.delete(kill); stop(); };
  el.addEventListener('keydown', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault(); if (!e.repeat) { held.add(kill); start(); }
  });
  el.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); kill(); } });
  el.addEventListener('blur', kill);
}

/* Effektruta: knapp och dragyta i ett.
   o: label, types, get()->{on,amt,type}, set(patch), center, text(amt), wake (nivå vid första tryck), show(info), hide() */
export function fxTile(o) {
  const name = h('b', {}, o.label), kind = h('em'), dots = h('span', { class: 'dots' }, o.types.map(() => h('i')));
  const el = h('button', { class: 'tile', type: 'button' }, h('i', { class: 'lvl' }), h('span', { class: 'face', 'aria-hidden': 'true' }, name, kind, dots));
  const text = o.text || ((v) => Math.round(v * 100) + ' %');
  let s0 = null, last = null;
  const info = () => { const s = o.get(); return { title: o.label, types: o.types, type: s.type, amt: s.amt, on: s.on, center: o.center, value: s.on ? text(s.amt) : 'AV' }; };
  const show = () => o.show?.(info());
  const neutral = o.center ? 0.5 : 0;
  const tap = (kb) => {
    const s = o.get(), was = s.on;
    if (was) o.set({ on: false });
    else o.set({ on: true, amt: Math.abs(s.amt - neutral) < 0.03 ? (o.wake ?? 0.6) : s.amt });
    show(); o.hide?.();
    if (!was) o.turnedOn?.();
    if (kb) update();
  };
  gesture(el, {
    tap,
    start(axis) {
      const s = o.get(); s0 = { ...s, from: s.on ? s.amt : neutral };
      if (axis === 'x' && !s.on) o.set({ on: true, amt: Math.abs(s.amt - neutral) < 0.03 ? (o.wake ?? 0.6) : s.amt });
      show();
    },
    move(axis, dx, dy) {
      if (axis === 'y') {
        let v = clamp(s0.from - dy / 150);
        if (o.center && Math.abs(v - 0.5) < 0.02) v = 0.5;
        o.set({ on: o.center ? true : v > 0.01, amt: v });
      } else {
        const t = clamp(s0.type + Math.round(dx / 42), 0, o.types.length - 1);
        if (t !== o.get().type) { o.set({ type: t }); o.sideways?.(); navigator.vibrate?.(8); }
      }
      show();
    },
    end(moved) {
      if (!moved) return;
      /* Neddragen till noll = av, men kom ihåg en användbar nivå till nästa tryck. */
      const s = o.get();
      if (Math.abs(s.amt - neutral) < 0.02) o.set({ on: o.center ? s.type > 0 : false, amt: o.center ? 0.5 : (s0.amt > 0.05 ? s0.amt : 0.6) });
      o.hide?.();
    },
  });
  el.addEventListener('keydown', (e) => {
    const s = o.get(), d = { ArrowUp: 0.05, ArrowDown: -0.05 }[e.key], t = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) { const v = clamp((s.on ? s.amt : neutral) + d); o.set({ on: o.center || v > 0.01, amt: v }); }
    else if (t) o.set({ on: true, type: clamp(s.type + t, 0, o.types.length - 1) });
    else return;
    e.preventDefault(); show(); o.hide?.();
  });
  function update() {
    const s = o.get(), H = el.clientHeight, sig = [s.on, s.amt, s.type, H].join();
    if (sig === last) return; last = sig;
    const lo = o.center ? Math.min(0.5, s.amt) : 0, hi = o.center ? Math.max(0.5, s.amt) : s.amt;
    el.classList.toggle('on', !!s.on);
    setText(kind, o.sub ? o.sub() : o.types[s.type]);
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i === s.type));
    /* Fyllnadens kant får aldrig skära en text: den flyttas till radens närmaste kant. Skärmen visar exakt värde. */
    const rows = [name, kind, dots].map((t) => ({ t, a: t.offsetTop - 1, b: t.offsetTop + t.offsetHeight + 1 }));
    const snap = (v) => { const y = (1 - v) * H, r = rows.find((q) => y > q.a && y < q.b); return !r || v <= 0 || v >= 1 ? y : y - r.a < r.b - y ? r.a : r.b; };
    const yT = snap(hi), yB = snap(lo);
    el.style.setProperty('--top', yT.toFixed(1) + 'px'); el.style.setProperty('--bot', (H - yB).toFixed(1) + 'px');
    for (const { t, a, b } of rows) { const y = (a + b) / 2; t.classList.toggle('inv', !!s.on && y > yT && y < yB); }
    el.setAttribute('aria-pressed', String(!!s.on));
    el.setAttribute('aria-label', `${o.label}, ${o.types[s.type]}, ${text(s.amt)}. Pil upp och ner ändrar mängd, vänster och höger byter karaktär.`);
  }
  update();
  new ResizeObserver(update).observe(el);
  return { el, update };
}

/* Det stora vredet. */
export function knob(host, o) {
  const NS = 'http://www.w3.org/2000/svg', N = 33;
  const s = (tag, at, ...k) => { const e = document.createElementNS(NS, tag); for (const n in at) e.setAttribute(n, at[n]); e.append(...k); return e; };
  const pt = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [100 + Math.cos(a) * r, 100 + Math.sin(a) * r]; };
  const ticks = [];
  const mix = (t) => { const a = [255, 178, 48], b = [255, 44, 20]; return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`; };
  for (let i = 0; i < N; i++) {
    const d = -135 + 270 * i / (N - 1), [x1, y1] = pt(d, 82), [x2, y2] = pt(d, 97);
    const l = s('line', { x1, y1, x2, y2, class: 'tick' }); l.style.setProperty('--c', mix(Math.pow(i / (N - 1), 1.4))); ticks.push(l);
  }
  const hand = s('g', { class: 'hand' }, s('line', { x1: 100, y1: 31, x2: 100, y2: 41 }));
  const num = s('text', { x: 100, y: 112, class: 'num' }), name = s('text', { x: 100, y: 134, class: 'zone' }), cap = s('text', { x: 100, y: 72, class: 'cap' });
  cap.textContent = 'TUNE';
  host.append(s('svg', { viewBox: '0 0 200 200', 'aria-hidden': 'true' }, ...ticks,
    s('circle', { cx: 100, cy: 102, r: 73, class: 'shade' }), s('circle', { cx: 100, cy: 100, r: 72, class: 'body' }), s('circle', { cx: 100, cy: 100, r: 60, class: 'dish' }), hand, cap, num, name));
  Object.entries({ role: 'slider', tabindex: 0, 'aria-label': 'Tune', 'aria-valuemin': 0, 'aria-valuemax': 100 }).forEach(([k, v]) => host.setAttribute(k, v));
  let last = -1, tapAt = 0, prev = 0.8, tipT = 0, px = 0, py = 0, id = null, moved = false, v0 = 0;
  const set = (v) => { o.set(clamp(v)); o.show?.(); };
  const release = () => { if (id === null) return; id = null; held.delete(release); host.classList.remove('down'); o.hide?.(); };
  host.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    id = e.pointerId; px = e.clientX; py = e.clientY; moved = false; v0 = o.get(); held.add(release);
    try { host.setPointerCapture(id); } catch { /* äldre webbläsare */ }
    host.classList.add('down');
  });
  host.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const d = (e.clientX - px) - (e.clientY - py);
    if (!moved) { if (Math.hypot(e.clientX - px, e.clientY - py) < 6) return; moved = true; px = e.clientX; py = e.clientY; return; }
    set(v0 + d / 190);
  });
  host.addEventListener('pointerup', (e) => {
    if (e.pointerId !== id) return;
    if (!moved) {
      clearTimeout(tipT);
      if (e.timeStamp - tapAt < 340) {
        tapAt = 0; navigator.vibrate?.(20);
        if (o.get() >= 0.995) set(prev); else { prev = o.get(); set(1); }
      } else { tapAt = e.timeStamp; tipT = setTimeout(() => o.tip?.(), 360); }
    }
    release();
  });
  host.addEventListener('pointercancel', release);
  host.addEventListener('lostpointercapture', release);
  host.addEventListener('keydown', (e) => {
    const d = { ArrowUp: 0.02, ArrowRight: 0.02, ArrowDown: -0.02, ArrowLeft: -0.02, PageUp: 0.1, PageDown: -0.1 }[e.key];
    if (d) set(o.get() + d); else if (e.key === 'Home') set(0); else if (e.key === 'End' || e.key === 'Enter') set(1); else return;
    e.preventDefault(); o.hide?.();
  });
  return function update() {
    const v = o.get(); if (v === last) return; last = v;
    ticks.forEach((t, i) => t.classList.toggle('on', v > 0 && i / (N - 1) <= v + 0.001));
    hand.style.transform = `rotate(${-135 + 270 * v}deg)`;
    setText(num, String(Math.round(v * 100))); setText(name, o.zone(v));
    host.classList.toggle('ultra', v >= 0.88);
    host.setAttribute('aria-valuenow', Math.round(v * 100));
    host.setAttribute('aria-valuetext', `${Math.round(v * 100)}, ${o.zone(v)}`);
  };
}

/* Ark underifrån. build(close) ger innehållet. */
let onClose = null, keep = null, sureT = 0;
const dlg = document.getElementById('sheet');
/* Städa direkt vid stängning: webbläsarens close-händelse kommer senare och kan annars tömma nästa ark. */
function closeSheet() { const f = onClose; onClose = keep = null; clearTimeout(sureT); sureT = 0; if (dlg.open) dlg.close(); dlg.replaceChildren(); f?.(); }
/* Innehåll som skulle gå förlorat kräver ett andra tryck. */
function tryClose() {
  if (!keep?.() || sureT) { closeSheet(); return; }
  const x = dlg.querySelector('.x'), icon = [...x.childNodes];
  x.replaceChildren('Släng?'); x.classList.add('ask');
  sureT = setTimeout(() => { sureT = 0; x.replaceChildren(...icon); x.classList.remove('ask'); }, 2800);
}
dlg.addEventListener('cancel', (e) => { e.preventDefault(); tryClose(); });
dlg.addEventListener('close', () => { if (!dlg.open && dlg.firstChild) closeSheet(); });
/* Trycket som öppnade arket ger ofta ett klick strax efteråt. Det får varken stänga arket eller välja något. */
let openedAt = 0;
dlg.addEventListener('click', (e) => { if (e.detail && performance.now() - openedAt < 300) { e.stopPropagation(); e.preventDefault(); } }, true);
dlg.addEventListener('click', (e) => { if (e.target === dlg && !keep?.()) closeSheet(); });
export function sheet(title, build, closed, guard) {
  if (dlg.open) { const f = onClose; onClose = null; f?.(); }
  const close = closeSheet;
  const x = h('button', { class: 'key x', type: 'button', 'aria-label': 'Stäng', onclick: tryClose });
  x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  dlg.replaceChildren(h('div', { class: 'sheet' }, h('header', {}, h('h2', { id: 'sheetT', tabindex: '-1' }, title), x), h('div', { class: 'sbody' }, build(close))));
  dlg.setAttribute('aria-labelledby', 'sheetT');
  onClose = closed || null; keep = guard || null; clearTimeout(sureT); sureT = 0;
  if (!dlg.open) { dlg.showModal(); openedAt = performance.now(); }
  dlg.querySelector('h2').focus();
  return close;
}
export const sheetOpen = () => dlg.open;
