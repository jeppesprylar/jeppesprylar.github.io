// Klanglabbets synt.
import { T, slab, turned, canvasTex, Spring, sin, cos, PI, max, min, abs, clamp } from './studio.js?v=16';
const W = 3.4, D = 2.5, FRONT = .42, BACK = .86, BASE = .11, A = Math.atan((BACK - FRONT) / D);
const KNOB = [.9, -.43], DISP = [-.7, -.62, 1.42, .72], LED = i => [-1.32 + i * .177, -.04], PAD = i => [-1.11 + (i % 4) * .74, i < 4 ? .385 : .83];
const REST = -2.3 + .52 * 4.6;

export function synt() {
  const root = new T.Group(), top = new T.Group(), mesh = (g, m, p, parent = top) => { const o = new T.Mesh(g, m); if (p) o.position.set(...p); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  const phys = o => new T.MeshPhysicalMaterial(o);
  const metal = phys({ color: 0x72757b, metalness: .92, roughness: .36, clearcoat: .25, clearcoatRoughness: .35 });
  const under = phys({ color: 0x17181a, metalness: .1, roughness: .7 }), alu = phys({ color: 0xc9cbce, metalness: 1, roughness: .27, anisotropy: .6 }), steel = phys({ color: 0xb4b7bb, metalness: .9, roughness: .5 }), rim = phys({ color: 0x3a3c40, metalness: .8, roughness: .34 });

  // Kropp: kilformad låda ovanpå en mörk bottenplatta med springa emellan
  const g = slab(W, D, .5, .3, .075, { n: 14, m: 9, foot: .03 }), p = g.attributes.position, n = g.attributes.normal, v = new T.Vector3();
  const hz = z => (BACK + FRONT) / 2 - z * (BACK - FRONT) / D;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i), s = (hz(z) - BASE) / .5, ds = -(BACK - FRONT) / D / .5; p.setY(i, BASE + y * s); v.set(n.getX(i), n.getY(i) / s, n.getZ(i) - y * ds / s * n.getY(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  mesh(g, metal, null, root); mesh(slab(W - .07, D - .07, .1, .27, .02), under, [0, .03, 0], root);
  for (const x of [-1.35, 1.35]) for (const z of [-.95, .95]) mesh(turned([[0, 0], [.13, 0, .02], [.13, .05], [0, .05]], { seg: 32 }), under, [x, 0, z], root);
  top.position.y = (BACK + FRONT) / 2; top.rotation.x = A; root.add(top);

  // Tryck och mörkning i springorna, målat på panelen
  const PX = 1600, U = PX / W, H = Math.round(D * U), X = x => (x + W / 2) * U, Z = z => (z + D / 2) * U;
  const print = canvasTex(PX, H, c => {
    const rr = (x, z, w, d, r) => { c.beginPath(); c.roundRect(X(x - w / 2), Z(z - d / 2), w * U, d * U, r * U); };
    c.fillStyle = '#000'; c.shadowColor = 'rgba(0,0,0,.95)';
    for (const b of [.16, .05]) { c.shadowBlur = b * U; for (let i = 0; i < 8; i++) { const [x, z] = PAD(i); rr(x, z, .70, .41, .09); c.fill(); } rr(DISP[0], DISP[1], DISP[2], DISP[3], .1); c.fill(); }
    c.shadowBlur = .2 * U; c.shadowOffsetX = .05 * U; c.shadowOffsetY = .04 * U; c.beginPath(); c.arc(X(KNOB[0]), Z(KNOB[1]), .5 * U, 0, 7); c.fill(); c.shadowOffsetX = c.shadowOffsetY = 0;
    c.shadowBlur = .03 * U; for (let i = 0; i < 8; i++) { const [x, z] = LED(i); rr(x, z, .13, .1, .05); c.fill(); }
    c.shadowBlur = 0; c.lineCap = 'round';
    for (let i = 0; i <= 22; i++) { const a = -2.3 + i / 22 * 4.6, big = i % 11 === 0, r0 = .6, r1 = big ? .73 : .695; c.strokeStyle = '#ff5a1f'; c.lineWidth = (big ? .034 : .024) * U; c.beginPath(); c.moveTo(X(KNOB[0] + sin(a) * r0), Z(KNOB[1] - cos(a) * r0)); c.lineTo(X(KNOB[0] + sin(a) * r1), Z(KNOB[1] - cos(a) * r1)); c.stroke(); }
  });
  const pl = mesh(new T.PlaneGeometry(W, D).rotateX(-PI / 2), phys({ map: print, transparent: true, roughness: .55, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 }), [0, .0015, 0]); pl.castShadow = false; pl.userData.noShadow = true;

  // Skruvar
  for (const x of [-1.5, 1.5]) for (const z of [-1.06, 1.06]) { mesh(turned([[.024, -.01], [.024, .01], [.047, .01, .007], [.047, -.01]], { seg: 32 }), steel, [x, .004, z]); mesh(new T.CircleGeometry(.026, 6).rotateX(-PI / 2), under, [x, .003, z]); }

  // Ratt
  const knob = new T.Group(); knob.position.set(KNOB[0], 0, KNOB[1]); top.add(knob);
  mesh(turned([[0, 0], [.53, 0], [.53, .045, .02], [.47, .06], [0, .06]]), rim, null, knob);
  mesh(turned([[.45, .05], [.45, .20], [.44, .38, .05], [.36, .40]], { seg: 288, flute: .022, teeth: 36, from: .06, to: .36 }), rim, null, knob);
  mesh(turned([[.375, .385], [.375, .412, .014], [.33, .412], [.06, .403], [0, .402]]), alu, null, knob);
  mesh(slab(.055, .23, .014, .027, .006), phys({ color: 0xff5a1f, roughness: .4 }), [0, .404, -.215], knob);

  // Skärm
  const wave = document.createElement('canvas'); wave.width = 512; wave.height = 240; const wc = wave.getContext('2d'), wt = new T.CanvasTexture(wave); wt.colorSpace = T.SRGBColorSpace; wt.anisotropy = 8;
  mesh(slab(DISP[2], DISP[3], .04, .1, .022), phys({ color: 0x0b0c0d, roughness: .3, metalness: .2 }), [DISP[0], 0, DISP[1]]);
  const sc = mesh(new T.PlaneGeometry(DISP[2] - .15, DISP[3] - .15).rotateX(-PI / 2), phys({ map: wt, emissiveMap: wt, emissive: 0xffffff, emissiveIntensity: .16, roughness: .5, clearcoat: 1, clearcoatRoughness: .06 }), [DISP[0], .0415, DISP[1]]); sc.castShadow = false;
  const drawWave = (amp, ph) => {
    wc.fillStyle = '#d0d4c3'; wc.fillRect(0, 0, 512, 240); wc.fillStyle = 'rgba(30,34,24,.10)'; for (let y = 0; y < 240; y += 8) wc.fillRect(0, y, 512, 1.5);
    wc.fillStyle = '#23261d'; for (let i = 0; i < 30; i++) { const u = i / 29, e = sin(u * PI) ** .8, h = 10 + (52 + amp * 145) * e * abs(.55 * sin(u * 9 + ph) + .3 * sin(u * 23 - ph * 1.7) + .25 * sin(u * 4 + 1 + ph * .6)); wc.beginPath(); wc.roundRect(23 + i * 15.8, 120 - h / 2, 9, h, 4.5); wc.fill(); }
    wt.needsUpdate = true;
  };

  // Lampor
  const leds = [...Array(8)].map((_, i) => { const [x, z] = LED(i), c = i < 5 ? 0xff8a1c : i < 7 ? 0xff4a0c : 0xff1206, m = phys({ color: new T.Color(c).multiplyScalar(.16), emissive: c, emissiveIntensity: 0, roughness: .22, clearcoat: 1 }); mesh(slab(.115, .078, .034, .039, .03), m, [x, 0, z]); return m; });

  // Knappar
  const pad = slab(.655, .365, .15, .085, .05, { dome: -.014 }), pads = [...Array(8)].map((_, i) => { const [x, z] = PAD(i), o = i === 7 ? 0xff5a1f : 0xc9c3b3, m = phys({ color: o, roughness: .5, emissive: i === 7 ? 0xff3a08 : 0xffa050, emissiveIntensity: 0 }); return { o: mesh(pad, m, [x, -.012, z]), m, s: new Spring(2600, .42) }; });

  const S = { knob: new Spring(95, .36, REST), rock: new Spring(420, .28), lvl: 0, t: 9, nudge: 0, ph: 0 }, order = [0, 5, 2, 7, 4, 1, 6, 3], hit = i => .03 + i * .075;
  S.lvl = 2; let fired = 0;
  const show = () => {
    knob.rotation.y = -S.knob.x; root.rotation.x = S.rock.x;
    pads.forEach(q => { q.o.position.y = -.012 - .085 * q.s.x; q.m.emissiveIntensity = (q === pads[7] ? .12 : .22) * clamp(q.s.x); });
    leds.forEach((m, i) => m.emissiveIntensity = 1.05 * clamp(S.lvl - i)); drawWave(clamp((S.lvl - 2) / 6), S.ph);
  };
  show();
  return {
    root, yaw: .42, eye: .3,
    play() { S.t = 0; fired = 0; S.knob.to = REST - .35; },
    nudge() { if (S.t > 3) { S.knob.v += 1.1; S.nudge = 1; } },
    // true så länge något rör sig
    step(dt) {
      S.t += dt; const t = S.t;
      if (t < 1.35) S.knob.to = t < .07 ? REST - .35 : 2.2; else S.knob.to = REST;
      while (fired < 8 && t >= hit(fired)) { S.rock.v += .05; fired++; }
      pads.forEach((q, i) => { const k = order.indexOf(i), a = t - hit(k); q.s.to = a >= 0 && a < .10 ? 1 : 0; });
      S.nudge *= exp2(dt * 5);
      const goal = t < 1.15 ? min(8, 2 + max(0, t - .02) * 15) + (t > .42 ? -1.1 * abs(sin(t * 21)) : 0) : 2 + 1.6 * S.nudge;
      S.lvl += (goal - S.lvl) * (1 - exp2(dt * (goal > S.lvl ? 30 : 5))); if (t < 2.4) S.ph += dt * 14 * clamp((S.lvl - 2) / 4);
      const all = [S.knob, S.rock, ...pads.map(q => q.s)], n = max(1, Math.ceil(dt / .004)); for (let i = 0; i < n; i++) all.forEach(s => s.step(dt / n));
      show(); return t < 2.4 || abs(S.lvl - 2) > .01 || S.nudge > .02 || !all.every(s => s.still);
    }
  };
}
const exp2 = x => Math.exp(-x);
