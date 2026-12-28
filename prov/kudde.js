// Pruttkudden: en form som är rund kropp, gjutsöm och pip i ett stycke.
import { T, geo, Spring, run, phys, part, sin, cos, PI, max, min, sqrt, abs, exp, clamp } from './studio.js?v=16';
const CX = -.42, R = 1.18, END = 1.72, A = .48;
const smax = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k / 4; };
const neck = x => .19 + .13 * clamp((x - 1.15) / .57) ** 2, rad = (x, r) => sqrt(max(0, r * r - (x - CX) ** 2));
const inner = x => x < CX ? rad(x, R) : smax(rad(x, R), neck(x), .3), outer = x => x < CX ? rad(x, R + .15) : smax(rad(x, R + .15), neck(x) + .09, .3);
const tall = x => smax(A * sqrt(max(0, 1 - ((x - CX) / R) ** 2)), x > CX ? .15 + .03 * clamp((x - 1.2) / .5) : 0, x > CX ? .16 : 1e-6);
const mid = x => A + .05 - (A - .19) * clamp((x - .35) / 1.1) ** 1.5 * (3 - 2 * clamp((x - .35) / 1.1)) ** .5;

function skin(inside) {
  const pos = [], idx = [], NX = inside ? 12 : 150, NP = 128, x0 = CX - R - .15;
  for (let i = 0; i <= NX; i++) {
    const u = i / NX, x = inside ? END - u * .4 : x0 + (END - x0) * (u < .5 ? 1 - cos(u * PI) : 2 * u) * (u < .5 ? .5 : .5), wi = inner(x), wo = outer(x), h = tall(x), y0 = mid(x);
    for (let j = 0; j <= NP; j++) {
      const p = j / NP * PI * 2; let z, y;
      if (inside) { z = cos(p) * (wi - .05) * (1 - u * .3); y = sin(p) * (h - .035) * (1 - u * .3); }
      else {
        z = cos(p) * wo; const q = min(1, abs(z) / max(1e-4, wi)), an = Math.atan2(z, x - CX), f = .028 * min(1, sqrt(max(0, 1 - (abs(z) / max(1e-4, wo)) ** 8)) * 1.2);
        const rho = clamp(Math.hypot(z, x - CX) / R), pleat = x < .7 ? 1 + .035 * sin(an * 30) * rho ** 7 : 1; y = Math.sign(sin(p)) * (f + (q < 1 ? h * pleat * (1 - q ** 2.3) ** .55 : 0)); if (abs(sin(p)) < 1e-6) y = 0;
      }
      pos.push(x, y0 + y, z);
    }
  }
  if (!inside) for (let i = 1; i <= 4; i++) { const u = i / 4, x = END + .03 * sin(u * PI), wi = inner(END), wo = outer(END), h = tall(END); for (let j = 0; j <= NP; j++) { const p = j / NP * PI * 2, a = (NX) * (NP + 1) * 3 + j * 3, z1 = cos(p) * (wi - .05), y1 = mid(END) + sin(p) * (h - .035); pos.push(x, pos[a + 1] + (y1 - pos[a + 1]) * u, pos[a + 2] + (z1 - pos[a + 2]) * u); } }
  const rows = pos.length / 3 / (NP + 1); for (let i = 0; i < rows - 1; i++) for (let j = 0; j < NP; j++) { const a = i * (NP + 1) + j, b = a + NP + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = geo(pos, idx), n = g.attributes.normal; for (let i = 0; i < rows; i++) { const a = i * (NP + 1), b = a + NP, v = new T.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } return g;
}

export function kudde() {
  const root = new T.Group(), body = new T.Group(); root.add(body); root.position.x = -.1; const U = { fl: { value: 0 }, tm: { value: 0 } };
  const bend = m => { m.onBeforeCompile = s => { s.uniforms.fl = U.fl; s.uniforms.tm = U.tm; s.vertexShader = 'uniform float fl,tm;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fk=smoothstep(.75,1.7,position.x);transformed.y+=fl*fk*(.10*sin(position.x*7.-tm*62.)+.09);transformed.z+=fl*fk*.035*sin(tm*47.);transformed.y=mix(transformed.y,transformed.y+sign(position.y-.24)*fl*.05*(1.+sin(tm*90.)),fk);'); }; return m; };
  const rubber = bend(phys({ color: 0xcb2c1a, roughness: .36, clearcoat: .35, clearcoatRoughness: .3 })), dark = bend(phys({ color: 0x3a0906, roughness: .8, side: T.DoubleSide }));
  part(skin(false), rubber, null, body); part(skin(true), dark, null, body);
  // Molnet
  const cloud = new T.Group(), cm = phys({ color: 0xf4f1e6, roughness: .95, sheen: .4 }), balls = [[0, 0, 0, .30], [.27, -.05, .04, .23], [-.27, -.06, .03, .22], [.1, .19, -.05, .23], [-.13, .14, .1, .2], [.05, -.07, .2, .2]].map(([x, y, z, r]) => { const o = part(new T.SphereGeometry(r, 32, 20), cm, [x, y, z], cloud); o.userData.noShadow = true; return o; });
  root.add(cloud); cloud.visible = false;
  const S = { t: 9, sq: new Spring(170, .16), puff: new Spring(150, .45), fl: 0 };
  const show = () => { const q = clamp(S.sq.x, -.3, .75), w = 1 + q * .26; body.scale.set(w, 1 - q * .78, w); body.position.x = -q * .05; U.fl.value = S.fl; U.tm.value = S.t;
    const t = max(0, S.t - .1), p = max(0, S.puff.x); cloud.visible = S.t < 2.2 && p > .01; cloud.position.set(END + .08 + .30 * (1 - exp(-t * 5)), .3 + .95 * (1 - exp(-t * 1.7)), -.1 * t); cloud.scale.setScalar(max(.001, p)); cloud.rotation.set(t * .3, t * .7, 0); };
  show();
  return {
    root, yaw: -.62, eye: .32, zoom: 1.02,
    play() { S.t = 0; S.sq.v += 2; },
    nudge() { if (S.t > 3) S.sq.v += .9; },
    step(dt) {
      S.t += dt; const t = S.t; S.sq.k = t < .5 ? 420 : 170; S.sq.z = t < .5 ? .7 : .16; S.sq.to = t < .5 ? .62 : 0; if (t > 3) S.sq.to = 0; S.fl = t > .04 && t < .85 ? min(1, (t - .04) * 14) * min(1, (.85 - t) * 4) : 0; S.puff.to = t > .08 && t < 1.05 ? 1 : 0; S.puff.k = t > 1.05 ? 40 : 150; S.puff.z = t > 1.05 ? 1 : .45;
      const on = run(dt, [S.sq, S.puff]); show(); return t < 2 || on;
    }
  };
}
