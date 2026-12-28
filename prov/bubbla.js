// Chattårets pratbubbla: tjock blank plast som lutar på sin spets.
import { T, geo, slab, turned, canvasTex, Spring, run, phys, part, sin, cos, PI, max, min, abs, clamp } from './studio.js?v=16';
const W = 2.75, H = 1.75, R = .74, TH = .78, F = .27, LEAN = .2;
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4; };
const box = (x, y) => { const a = abs(x) - W / 2 + R, b = abs(y) - H / 2 + R; return Math.hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - R; };
const A = [-.62, -.55], B = [-1.06, -1.09]; // svansen smalnar av från A till B
const tail = (x, y) => { const dx = B[0] - A[0], dy = B[1] - A[1], t = clamp(((x - A[0]) * dx + (y - A[1]) * dy) / (dx * dx + dy * dy)); return Math.hypot(x - A[0] - dx * t, y - A[1] - dy * t) - (.44 - .34 * t); };
const sdf = (x, y) => smin(box(x, y), tail(x, y), .2);

function shell() {
  const N = 420, pos = [], nor = [], idx = [], rings = [], m = 12; for (let k = 6; k >= 0; k--) rings.push([F, -TH / 2, 0, -1, k / 6]);
  for (let k = 0; k <= m; k++) { const t = k / m * PI / 2; rings.push([F * (1 - sin(t)), -TH / 2 + F * (1 - cos(t)), sin(t), -cos(t), 0]); } for (let k = 0; k <= m; k++) { const t = k / m * PI / 2; rings.push([F * (1 - cos(t)), TH / 2 - F + F * sin(t), cos(t), sin(t), 0]); } for (let k = 0; k <= 8; k++) rings.push([F, TH / 2, 0, 1, k / 8]);
  const edge = (a, ins) => { let lo = 0, hi = 2.4; for (let i = 0; i < 26; i++) { const r = (lo + hi) / 2; if (sdf(cos(a) * r, sin(a) * r) < -ins) lo = r; else hi = r; } return lo; };
  for (const [ins, z, no, nz, u] of rings) for (let i = 0; i < N; i++) { const a = i / N * PI * 2, r = edge(a, ins), x = cos(a) * r, y = sin(a) * r, e = .004; let gx = sdf(x + e, y) - sdf(x - e, y), gy = sdf(x, y + e) - sdf(x, y - e), l = Math.hypot(gx, gy) || 1; pos.push(x * (1 - u), y * (1 - u), z); nor.push(gx / l * no, gy / l * no, nz); }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; idx.push(a, b, a + N, b, b + N, a + N); } return geo(pos, idx, nor);
}

export function bubbla() {
  const root = new T.Group(), body = new T.Group(), lean = new T.Group(); root.add(body); body.add(lean);
  // vänster stöder på svansens spets, höger på bubblans underkant
  lean.rotation.z = -LEAN; let low = 9; for (let i = 0; i < 720; i++) { const a = i / 720 * PI * 2; let r = 2.4; while (r > 0 && sdf(cos(a) * r, sin(a) * r) > 0) r -= .004; low = min(low, -sin(LEAN) * cos(a) * r + cos(LEAN) * sin(a) * r); } lean.position.y = -low;
  const lilac = phys({ color: 0xc0a8ff, roughness: .2, clearcoat: 1, clearcoatRoughness: .05 }), orange = phys({ color: 0xf2552f, roughness: .24, clearcoat: 1, clearcoatRoughness: .06 }), well = phys({ color: 0x5b3fae, roughness: .5 });
  part(shell(), lilac, null, lean);
  const ao = canvasTex(256, 256, c => { const g = c.createRadialGradient(128, 128, 60, 128, 128, 128); g.addColorStop(0, 'rgba(40,18,110,.75)'); g.addColorStop(.45, 'rgba(40,18,110,.28)'); g.addColorStop(1, 'rgba(40,18,110,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); });
  const am = new T.MeshBasicMaterial({ map: ao, transparent: true, depthWrite: false }), dg = turned([[0, -.1], [.235, -.1], [.235, .075, .07], [0, .115]], { seg: 64 }).rotateX(PI / 2);
  const dots = [-.72, 0, .72].map(x => { const q = part(new T.PlaneGeometry(.74, .74), am, [x, 0, TH / 2 + .002], lean); q.castShadow = false; q.userData.noShadow = true; const w = part(new T.RingGeometry(.2, .262, 64), well, [x, 0, TH / 2 + .004], lean); w.castShadow = false; w.userData.noShadow = true; return { o: part(dg, orange.clone(), [x, 0, TH / 2], lean), s: new Spring(900, .3) }; });
  const S = { t: 9, y: new Spring(300, .22), sq: new Spring(420, .2), tip: new Spring(160, .2), air: 0, vy: 0, h: 0 }, ret = {
    root, yaw: .38, eye: 1.0, zoom: 1.0, air: 0,
    play() { S.t = 0; S.sq.v -= 3.2; S.vy = 0; },
    nudge() { if (S.t > 3) { S.tip.v += .5; dots[1].s.v += 14; } },
    step(dt) {
      S.t += dt; const t = S.t; if (t >= .06 && t - dt < .06) { S.vy = 3.9; S.sq.v += 3; S.tip.v += .9; } if (S.h > 0 || S.vy) { S.h += S.vy * dt; S.vy -= 23 * dt; if (S.h <= 0) { S.h = 0; if (S.vy < -1.6) { S.sq.v += S.vy * 1.15; S.tip.v -= .5; S.vy *= -.22; } else S.vy = 0; } }
      dots.forEach((d, i) => { const a = t - .12 - i * .13, b = a - .62; d.s.to = (a > 0 && a < .15) || (b > 0 && b < .15) ? 1 : 0; });
      const on = run(dt, [S.sq, S.tip, ...dots.map(d => d.s)]); show(); return t < 1.4 || on || S.h > 0;
    }
  };
  const show = () => { const q = clamp(S.sq.x, -.25, .25); body.scale.set(1 - q * .5, 1 + q, 1 - q * .5); body.position.y = S.h; body.rotation.z = S.tip.x * .35; dots.forEach(d => d.o.material.emissive.setRGB(.5 * clamp(d.s.x), .12 * clamp(d.s.x), 0)); dots.forEach(d => d.o.position.z = TH / 2 - min(.062, .05 * d.s.x)); ret.air = S.h / .35; };
  show(); return ret;
}
