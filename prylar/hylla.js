// Hyllan: visar en rad länkar som 3D-prylar i en gemensam rityta. Går 3D inte att köra ligger stillbilderna kvar.
import { Studio, max, min, abs, clamp } from './studio.js?v=1';
const calm = matchMedia('(prefers-reduced-motion:reduce)'), hover = matchMedia('(hover:hover)').matches;
export function hylla(grid, makers, { warm = true } = {}) {
  const canvas = grid.querySelector('canvas'), st = new Studio(canvas), links = [...grid.querySelectorAll('a')], items = [];
  let dpr = min(devicePixelRatio, 2.5), on = false, last = 0, slow = 0, turn = 0;
  const paint = i => { const b = i.box; if (b) st.draw(i.s, b.x, b.y, b.w, b.h); };
  const fit = () => { const g = grid.getBoundingClientRect(); if (!g.width) return; st.size(g.width, g.height, dpr); for (const i of items) { const b = i.pic.getBoundingClientRect(); i.box = { x: b.left - g.left, y: g.bottom - b.bottom, w: b.width, h: b.height }; paint(i); } };
  const frame = now => {
    const raw = (now - last) / 1000, dt = clamp(raw, 0, .05); last = now; let any = false;
    if (raw > .024 && raw < .2) { if (++slow > 20 && dpr > 1.25) { dpr = max(1.25, dpr * .8); slow = 0; fit(); } } else slow = max(0, slow - .5);
    for (const i of items) if (i.on) { let a = i.s.pryl.step(dt); for (const q of [i.s.yaw, i.s.pitch]) { q.step(dt); a = !q.still || a; } paint(i); i.on = a; any = any || a; }
    if (any && !document.hidden) requestAnimationFrame(frame); else on = false;
  };
  const wake = i => { i.on = true; if (!on) { on = true; last = performance.now(); requestAnimationFrame(frame); } };
  const play = i => { if (!calm.matches) { i.s.pryl.play(); wake(i); } };
  const aim = (i, y, p) => { if (abs(y - i.s.yaw.to) + abs(p - i.s.pitch.to) > .004) { i.s.yaw.to = y; i.s.pitch.to = p; wake(i); } };
  makers.forEach((make, n) => {
    const a = links[n], i = { a, pic: a.querySelector('.pic'), s: st.add(make()) }; let ready = !warm; items.push(i);
    if (hover) a.addEventListener('pointerenter', () => play(i));
    a.addEventListener('pointerdown', () => { if (!hover) play(i); if (!ready) { ready = true; document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', href: a.href })); } });
    a.addEventListener('click', e => { if (calm.matches || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); if (hover || !e.detail) play(i); setTimeout(() => { location.href = a.href; }, 420); });
  });
  if (hover) addEventListener('pointermove', e => { if (calm.matches || !canvas.offsetParent) return; for (const i of items) { const b = i.pic.getBoundingClientRect(); aim(i, clamp((e.clientX - b.left - b.width / 2) / innerWidth * 2, -1, 1) * .14, clamp((e.clientY - b.top - b.height / 2) / innerHeight * 2, -1, 1) * .06); } });
  else if (typeof DeviceOrientationEvent !== 'undefined' && !DeviceOrientationEvent.requestPermission) { let b0, g0; addEventListener('deviceorientation', e => { if (e.gamma == null || calm.matches || !canvas.offsetParent) return; b0 ??= e.beta; g0 ??= e.gamma; b0 += (e.beta - b0) * .01; g0 += (e.gamma - g0) * .01; for (const i of items) aim(i, clamp((e.gamma - g0) / 25, -1, 1) * .1, clamp((e.beta - b0) / 25, -1, 1) * .06); }); }
  // Då och då rör sig en av dem lite
  const later = () => setTimeout(() => { if (!document.hidden && !calm.matches && !on && canvas.offsetParent) { turn = (turn + 1 + Math.floor(Math.random() * (items.length - 1))) % items.length; items[turn].s.pryl.nudge(); wake(items[turn]); } later(); }, 6000 + Math.random() * 4000); later();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) items.forEach(wake); });
  new ResizeObserver(fit).observe(grid); fit(); grid.classList.add('live'); return { items, fit, st };
}
