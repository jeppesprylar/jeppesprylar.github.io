// Planschen: kroppen i genomskärning. Tarmen fylls med gas, skinkorna fladdrar med ljudet.
const TAU = Math.PI * 2, INK = '#1e2e2b', RED = '#b8322a', GAS = '#d3a817';
const mix = (a, b, t) => a + (b - a) * t;
export const W = 360, H = 236;

export function plate(cv, S, { change }) {
  const c = cv.getContext('2d'); let k = 1, ox = 0, oy = 0, w = 0, h = 0, puffs = [], flut = 0, charge = 0, need = 0, last = 0, phase = 0, grab = null;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const size = () => { const d = Math.min(3, devicePixelRatio || 1), r = cv.getBoundingClientRect(); w = r.width; h = r.height; if (!w || !h) return; cv.width = w * d; cv.height = h * d; c.setTransform(d, 0, 0, d, 0, 0); k = Math.min(w / W, h / (H - 8)); ox = (w - W * k) / 2; oy = Math.max(0, (h - (H - 8) * k) / 2); };
  new ResizeObserver(size).observe(cv); size();

  const handles = () => { const fat = (S.c - .5) * 26, belly = (S.b - .5) * 14 + charge * 9; return [
    { id: 'b', n: 'Bönor', x: 28 - belly * .6, y: 92, lx: 0, ly: 27 },
    { id: 'c', n: 'Skinkor', x: 292 + fat, y: 126, lx: 0, ly: -20 },
    { id: 'k', n: 'Knip', x: 234, y: 213, lx: 34, ly: 4 }]; };
  const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left - ox) / k, (e.clientY - r.top - oy) / k]; };
  cv.addEventListener('pointerdown', e => { const [x, y] = at(e); let b = null, bd = 34 / Math.min(1, k); for (const q of handles()) { const d = Math.hypot(x - q.x, y - q.y); if (d < bd) { bd = d; b = q; } } if (!b) return; grab = { id: b.id, y: e.clientY, x: e.clientX, v: S[b.id] }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (grab) change(grab.id, Math.max(0, Math.min(1, grab.v + (grab.y - e.clientY + (grab.id === 'c' ? e.clientX - grab.x : grab.id === 'b' ? grab.x - e.clientX : 0)) / 130))); });
  for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { grab = null; });

  const line = (a, lw = 1.4, col = INK) => { c.lineWidth = lw; c.strokeStyle = col; c.stroke(a); };
  const text = (s, x, y, z = 13, al = 'center') => { c.font = `500 ${z / Math.max(.8, Math.min(1, k)) }px "Source Serif 4", Georgia, serif`; c.textAlign = al; c.fillStyle = INK; c.fillText(s, x, y); };

  function draw(t) {
    requestAnimationFrame(draw); if (!w || document.hidden) return;
    const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; const L = S.live;
    flut += (Math.min(1, L.u * 3.2) - flut) * Math.min(1, dt * 26); charge += (S.charge - charge) * Math.min(1, dt * 14);
    phase += dt * TAU * (calm ? 2 : 5 + Math.min(9, L.f / 28));
    const press = Math.max(S.charge, L.P); need += (press - need) * Math.min(1, dt * 12);
    const wob = n => Math.sin(phase + n) * flut * (calm ? 1.5 : 4 + S.c * 9), trem = !calm && S.charge > .97 ? Math.sin(t / 14) * 1.2 : 0;
    const fat = (S.c - .5) * 26 + charge * 3, bel = (S.b - .5) * 14 + charge * 10;
    c.clearRect(0, 0, w, h); c.save(); c.translate(ox + trem * k, oy); c.scale(k, k); c.lineCap = c.lineJoin = 'round';
    const top = -oy / k - 10, bot = (h - oy) / k + 10;

    // kroppens kontur
    const bx = 263 + fat + wob(0), by = 130 + wob(1) * .5, ux = 246 + fat * .7 + wob(1.6), uy = 184 + fat * .15 + wob(2.2) * .6;
    const outl = p => { p.moveTo(94, top); p.lineTo(94, -12); p.bezierCurveTo(82, 18, 52 - bel, 44, 50 - bel, 84); p.bezierCurveTo(48 - bel, 122, 84, 138, 92, 164); p.bezierCurveTo(98, 190, 96, 214, 93, bot); p.lineTo(210, bot); p.bezierCurveTo(207, 214, 208, 198, 222, 192); p.quadraticCurveTo(231, 190, 236, 186); p.bezierCurveTo(ux - 2, uy + 7, bx + 3, by + 34, bx, by); p.bezierCurveTo(bx - 8, by - 44, 184, 90, 169, 66); p.bezierCurveTo(158, 44, 172, 18, 178, -12); p.lineTo(178, top); };
    const skin = new Path2D(); outl(skin); c.fillStyle = '#eec5a5'; c.fill(skin);
    c.save(); c.clip(skin);
    c.lineWidth = 9; c.strokeStyle = '#f6dfbe'; c.stroke(skin);            // fettlagret
    // sätesmuskeln med streck som följer fladdret
    const mu = new Path2D(); mu.moveTo(190, 98); mu.bezierCurveTo(222, 92, bx - 20, by - 34, bx - 11, by); mu.bezierCurveTo(bx - 8, by + 26, ux - 8, uy - 5, 240, 178); mu.bezierCurveTo(226, 166, 212, 128, 190, 98); c.fillStyle = '#c4574a'; c.fill(mu);
    c.save(); c.clip(mu); for (let i = 0; i < 9; i++) { const p = new Path2D(), f = i / 8; p.moveTo(188 + f * 14, 92 + f * 14); p.bezierCurveTo(mix(222, bx, f) - 4, mix(106, by - 34, 1 - f) + wob(i * .5), mix(226, bx - 6, f), by + 10 + wob(i * .4) * .6, mix(228, ux + 2, f), 190); line(p, .9, '#8c2f28'); } c.restore(); line(mu, 1.1);
    // lårben
    const fe = new Path2D(); fe.moveTo(138, bot); fe.bezierCurveTo(140, 214, 132, 200, 128, 188); fe.bezierCurveTo(122, 170, 146, 162, 154, 176); fe.bezierCurveTo(162, 190, 162, 214, 164, bot); c.fillStyle = '#f7efdc'; c.fill(fe); line(fe, 1.1);
    // ryggrad och svans
    const V = [[158, -14, .12], [154, 4, .14], [150, 22, .1], [150, 40, -.05], [154, 58, -.2], [163, 75, -.42], [176, 90, -.66], [189, 104, -.8], [199, 118, -.95], [206, 131, -1.15]];
    V.forEach(([x, y, r], i) => { const z = i < 6 ? 1 : 1 - (i - 5) * .15; c.save(); c.translate(x + 2, y); c.rotate(r); const p = new Path2D(); p.roundRect(-11 * z, -6.5 * z, 21 * z, 13.5 * z, 4 * z); if (i < 6) { p.moveTo(10, -3); p.lineTo(17, 2); p.lineTo(10, 4); } c.fillStyle = '#f7efdc'; c.fill(p); line(p, 1.1); c.restore(); });
    // tunntarmen
    c.save(); c.translate(-bel * .35, 0); const sm = new Path2D(); sm.moveTo(84, 78); for (let i = 0; i < 6; i++) { const y = 80 + i * 9, r = i % 2 ? 84 - i : 118; sm.bezierCurveTo(r + (i % 2 ? -13 : 13), y - 3, r + (i % 2 ? -13 : 13), y + 8, r + (i % 2 ? 6 : -6), y + 8); }
    line(sm, 10, INK); line(sm, 7.6, '#e39a86'); c.restore();
    // tjocktarmen: kontur, vägg, gas, veck
    const co = new Path2D(), q = -bel * .5; co.moveTo(72 + q, 122); co.bezierCurveTo(56 + q, 100, 58 + q, 72, 70 + q, 60); co.bezierCurveTo(84 + q, 46, 122, 46, 130, 62); co.bezierCurveTo(140, 86, 118, 116, 128, 136); co.bezierCurveTo(138, 154, 158, 130, 174, 134); co.bezierCurveTo(194, 139, 198, 164, 234, 184);
    const wd = 14 + need * 6; line(co, wd + 3, INK); line(co, wd, '#f0b9a0');
    const len = 356; c.save(); c.lineCap = 'butt'; c.setLineDash([Math.max(.01, len * Math.min(1, need * .95 + .06)), 9999]); c.save(); 
    const back = new Path2D(); back.moveTo(234, 184); back.bezierCurveTo(198, 164, 194, 139, 174, 134); back.bezierCurveTo(158, 130, 138, 154, 128, 136); back.bezierCurveTo(118, 116, 140, 86, 130, 62); back.bezierCurveTo(122, 46, 84 + q, 46, 70 + q, 60); back.bezierCurveTo(58 + q, 72, 56 + q, 100, 72 + q, 122);
    line(back, wd - 3, GAS); c.restore(); c.setLineDash([1.3, 13]); c.lineDashOffset = -t / 60 * need; line(back, wd - 3, 'rgba(30,46,43,.45)'); c.restore();
    c.restore(); line(skin, 1.8);
    // ringmuskeln
    const open = Math.min(1, flut) * (1.2 - S.k * .7), gap = 1 + open * 6 + Math.sin(phase * 1.7) * open * 2, th = 5 + S.k * 5;
    c.save(); c.translate(235, 185); c.rotate(.62); for (const s of [-1, 1]) { const p = new Path2D(); p.ellipse(0, s * (gap + th / 2 + 1), 7, th / 2 + 1.5, 0, 0, TAU); c.fillStyle = RED; c.fill(p); line(p, 1.2); } c.restore();

    // gasmoln
    if (L.u > .012 && puffs.length < 70 && Math.random() < dt * (14 + L.u * 170)) { const v = 50 + L.u * 330; puffs.push({ x: 241, y: 190, a: .5 + Math.random() * .5, vx: v * (.75 + Math.random() * .5), vy: v * (Math.random() * .6 - .12), r: 2 + Math.random() * 3, g: 13 + Math.random() * 20 * (.4 + L.P), t: 0, d: Math.random() < (S.w - .3) * .9 }); }
    for (const p of puffs) { p.t += dt; if (p.d) { p.vy += 330 * dt; p.x += p.vx * dt; p.y += p.vy * dt; } else { const f = Math.exp(-dt * 2.6); p.vx *= f; p.vy = p.vy * f - 26 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += (p.g - p.r) * dt * 2.2; }
      const al = Math.max(0, 1 - p.t / (p.d ? .8 : 2.1)); c.globalAlpha = Math.min(1, al * 1.6) * (p.d ? 1 : .8); const q = new Path2D(); if (p.d) { q.arc(p.x, p.y, 2.2, 0, TAU); c.fillStyle = '#7f8b2c'; c.fill(q); line(q, .8); } else { q.arc(p.x, p.y, p.r, 0, TAU); c.fillStyle = '#e4c65a'; c.fill(q); const e = new Path2D(); e.arc(p.x, p.y, p.r, p.a * 4, p.a * 4 + 2.6); line(e, 1); } }
    c.globalAlpha = 1; puffs = puffs.filter(p => p.t < (p.d ? .8 : 2.1));

    // manometern
    c.save(); c.translate(312, 46); const di = new Path2D(); di.arc(0, 0, 37, 0, TAU); c.fillStyle = '#fbf7ec'; c.fill(di); line(di, 2.6);
    c.beginPath(); c.arc(0, 0, 29, -.35, .62); c.lineWidth = 5; c.strokeStyle = RED; c.stroke();
    for (let i = 0; i <= 10; i++) { const a = 2.52 + i * .438; c.beginPath(); c.moveTo(Math.cos(a) * 32, Math.sin(a) * 32); c.lineTo(Math.cos(a) * (i % 5 ? 28 : 25), Math.sin(a) * (i % 5 ? 28 : 25)); c.lineWidth = i % 5 ? 1 : 1.8; c.strokeStyle = INK; c.stroke(); }
    const a = 2.52 + Math.min(1.03, need + (L.u ? Math.sin(phase * 2) * flut * .03 : 0)) * 4.38; c.beginPath(); c.moveTo(-Math.cos(a) * 7, -Math.sin(a) * 7); c.lineTo(Math.cos(a) * 26, Math.sin(a) * 26); c.lineWidth = 2.4; c.strokeStyle = INK; c.stroke(); c.beginPath(); c.arc(0, 0, 3.6, 0, TAU); c.fillStyle = INK; c.fill(); text('tryck', 0, 23, 11); c.restore();

    // handtag direkt på kroppen
    for (const q of handles()) { const p = new Path2D(); p.arc(q.x, q.y, 13, 0, TAU); c.fillStyle = grab && grab.id === q.id ? GAS : '#fbf7ec'; c.fill(p); line(p, 1.4); c.beginPath(); c.arc(q.x, q.y, 13, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(.02, S[q.id])); c.lineWidth = 3.6; c.strokeStyle = RED; c.stroke();
      c.beginPath(); c.moveTo(q.x - 4, q.y - 2.5); c.lineTo(q.x, q.y - 7); c.lineTo(q.x + 4, q.y - 2.5); c.moveTo(q.x - 4, q.y + 2.5); c.lineTo(q.x, q.y + 7); c.lineTo(q.x + 4, q.y + 2.5); c.lineWidth = 1.7; c.strokeStyle = INK; c.stroke(); text(q.n, q.x + q.lx, q.y + q.ly); }
    c.restore();
  }
  requestAnimationFrame(draw);
}
