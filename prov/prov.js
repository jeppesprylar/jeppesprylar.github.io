import { T, Studio, Spring, max, min, clamp } from './studio.js';
import { synt } from './synt.js';
const $ = id => document.getElementById(id), canvas = $('c'), small = $('s'), sx = small.getContext('2d'), calm = matchMedia('(prefers-reduced-motion:reduce)');
let st; try { st = new Studio(canvas); } catch (e) { document.body.classList.add('still'); throw e; }
const pryl = synt(), hold = new T.Group(), YAW = .42;
hold.rotation.y = YAW; hold.add(pryl.root); st.scene.add(hold); st.ground(hold);
const yaw = new Spring(70, .9), pitch = new Spring(70, .9);
let W = 0, H = 0, dpr = min(devicePixelRatio, 2.5), run = false, last = 0, slow = 0, idle = 0;
function fit() {
  const b = canvas.getBoundingClientRect(); W = b.width; H = b.height; if (!W) return;
  const el = .66, dist = max(13.2, 13.2 * 1.42 / (W / H)); st.cam.position.set(0, Math.sin(el) * dist + .3, Math.cos(el) * dist); st.cam.lookAt(0, .3, .05); st.size(W, H, dpr); draw();
}
function draw() {
  hold.rotation.set(pitch.x, YAW + yaw.x, 0); st.draw();
  const s = min(W * 1, H * 1.42) * dpr, sw = s, sh = s * 359 / 510; sx.clearRect(0, 0, 510, 359); sx.drawImage(canvas, (W * dpr - sw) / 2, (H * dpr - sh) / 2, sw, sh, 0, 0, 510, 359);
}
function frame(now) {
  const raw = (now - last) / 1000, dt = clamp(raw, 0, .05); last = now;
  if (raw > .024 && raw < .2) { if (++slow > 20 && dpr > 1.25) { dpr = max(1.25, dpr * .8); slow = 0; fit(); } } else slow = max(0, slow - .5);
  let on = pryl.step(dt); for (const s of [yaw, pitch]) { s.step(dt); on = !s.still || on; } draw();
  if (on && !document.hidden) requestAnimationFrame(frame); else run = false;
}
const wake = () => { if (!run) { run = true; last = performance.now(); requestAnimationFrame(frame); } };
const play = () => { if (calm.matches) return; pryl.play(); wake(); };
$('big').addEventListener('pointerdown', play); $('big').addEventListener('keydown', e => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) play(); });
const tile = $('tile'); let warm;
tile.addEventListener('pointerdown', () => { if (!warm) { warm = document.createElement('link'); warm.rel = 'prefetch'; warm.href = tile.href; document.head.append(warm); } });
tile.addEventListener('click', e => { if (calm.matches || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); play(); setTimeout(() => location.href = tile.href, 420); });
if (matchMedia('(hover:hover)').matches) {
  tile.addEventListener('pointerenter', play);
  addEventListener('pointermove', e => { if (calm.matches) return; yaw.to = clamp(e.clientX / innerWidth * 2 - 1, -1, 1) * .14; pitch.to = clamp(e.clientY / innerHeight * 2 - 1, -1, 1) * .07; wake(); });
} else if (typeof DeviceOrientationEvent !== 'undefined' && !DeviceOrientationEvent.requestPermission) {
  let b0, g0; addEventListener('deviceorientation', e => {
    if (e.gamma == null || calm.matches) return; b0 ??= e.beta; g0 ??= e.gamma; b0 += (e.beta - b0) * .01; g0 += (e.gamma - g0) * .01;
    const y = clamp((e.gamma - g0) / 25, -1, 1) * .1, p = clamp((e.beta - b0) / 25, -1, 1) * .07; if (Math.abs(y - yaw.to) + Math.abs(p - pitch.to) > .004) { yaw.to = y; pitch.to = p; wake(); }
  });
}
const later = () => { clearTimeout(idle); idle = setTimeout(() => { if (!document.hidden && !calm.matches) { pryl.nudge(); wake(); } later(); }, 6000 + Math.random() * 4000); }; later();
new ResizeObserver(fit).observe(canvas); fit(); document.body.classList.add('live');
globalThis.prov = { pryl, draw, st, fit };
