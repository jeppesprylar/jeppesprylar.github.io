import { Studio, max, min, abs, clamp } from './studio.js?v=16';
import { vaska } from './vaska.js?v=16';
import { synt } from './synt.js?v=16';
import { kudde } from './kudde.js?v=16';
import { bubbla } from './bubbla.js?v=16';
import { pokal } from './pokal.js?v=16';
import { timglas } from './timglas.js?v=16';
const canvas = document.getElementById('c'), grid = document.getElementById('grid'), calm = matchMedia('(prefers-reduced-motion:reduce)'), go = document.getElementById('go');
const st = new Studio(canvas), links = [...grid.querySelectorAll('a')], items = [];
let dpr = min(devicePixelRatio, 2.5), W = 0, H = 0, on = false, last = 0, slow = 0, idle = 0;
const paint = i => { const b = i.box; if (b) st.draw(i.s, b.x, b.y, b.w, b.h); };
function fit() {
  const g = grid.getBoundingClientRect(); W = g.width; H = g.height; if (!W) return; st.size(W, H, dpr);
  for (const i of items) { const b = i.pic.getBoundingClientRect(); i.box = { x: b.left - g.left, y: g.bottom - b.bottom, w: b.width, h: b.height }; paint(i); }
}
function frame(now) {
  const raw = (now - last) / 1000, dt = clamp(raw, 0, .05); last = now; let any = false;
  if (raw > .024 && raw < .2) { if (++slow > 20 && dpr > 1.25) { dpr = max(1.25, dpr * .8); slow = 0; fit(); } } else slow = max(0, slow - .5);
  for (const i of items) if (i.on) { let a = i.s.pryl.step(dt); for (const q of [i.s.yaw, i.s.pitch]) { q.step(dt); a = !q.still || a; } paint(i); i.on = a; any = any || a; }
  if (any && !document.hidden) requestAnimationFrame(frame); else on = false;
}
const wake = i => { i.on = true; if (!on) { on = true; last = performance.now(); requestAnimationFrame(frame); } };
const play = i => { if (!calm.matches) { i.s.pryl.play(); wake(i); } };
const aim = (i, y, p) => { if (abs(y - i.s.yaw.to) + abs(p - i.s.pitch.to) > .004) { i.s.yaw.to = y; i.s.pitch.to = p; wake(i); } };
for (const [n, make] of [vaska, synt, kudde, bubbla, pokal, timglas].entries()) {
  const a = links[n], i = { a, pic: a.querySelector('.pic'), s: st.add(make()) }; items.push(i); const hover = matchMedia('(hover:hover)').matches; let warm;
  if (hover) a.addEventListener('pointerenter', () => play(i));
  a.addEventListener('pointerdown', () => { if (!hover) play(i); if (!warm) { warm = document.createElement('link'); warm.rel = 'prefetch'; warm.href = a.href; document.head.append(warm); } });
  a.addEventListener('click', e => { if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; if (!go.checked) { e.preventDefault(); if (hover || !e.detail) play(i); return; } if (calm.matches) return; e.preventDefault(); if (!e.detail) play(i); setTimeout(() => location.href = a.href, 420); });
}
if (matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => { if (calm.matches) return; for (const i of items) { const b = i.pic.getBoundingClientRect(); aim(i, clamp((e.clientX - b.left - b.width / 2) / innerWidth * 2, -1, 1) * .14, clamp((e.clientY - b.top - b.height / 2) / innerHeight * 2, -1, 1) * .06); } });
else if (typeof DeviceOrientationEvent !== 'undefined' && !DeviceOrientationEvent.requestPermission) { let b0, g0; addEventListener('deviceorientation', e => { if (e.gamma == null || calm.matches) return; b0 ??= e.beta; g0 ??= e.gamma; b0 += (e.beta - b0) * .01; g0 += (e.gamma - g0) * .01; for (const i of items) aim(i, clamp((e.gamma - g0) / 25, -1, 1) * .1, clamp((e.beta - b0) / 25, -1, 1) * .06); }); }
let turn = 0; const later = () => { clearTimeout(idle); idle = setTimeout(() => { if (!document.hidden && !calm.matches && !on) { turn = (turn + 1 + (Math.random() * 5 | 0)) % 6; items[turn].s.pryl.nudge(); wake(items[turn]); } later(); }, 6000 + Math.random() * 4000); }; later();
document.addEventListener('visibilitychange', () => { if (!document.hidden) for (const i of items) wake(i); });
new ResizeObserver(fit).observe(grid); fit(); document.body.classList.add('live'); globalThis.prov = { items, paint, st, fit };
