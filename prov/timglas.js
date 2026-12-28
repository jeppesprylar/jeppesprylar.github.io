// Tidskapselns timglas. Sanden räknas ut ur glasets form varje bild den rinner.
import { T, turned, canvasTex, Spring, run, phys, part, sin, cos, PI, max, min, sqrt, exp, abs, clamp } from './studio.js?v=16';
const HALF = 1.02, PL = .15, NECK = .055, MID = PL + HALF, RAD = .66;
const wall = y => { const t = clamp(abs(y) / HALF); const s = t * t * (3 - 2 * t); return NECK + (RAD - NECK) * (t < .72 ? sin(clamp(t / .72) ** 1.25 * PI / 2) : 1 - .10 * ((t - .72) / .28) ** 2) + s * 0; };
const SEG = 56, ROW = 26;

export function timglas() {
  const root = new T.Group(), body = new T.Group(); body.position.y = MID; root.add(body);
  const black = phys({ color: 0x2b2d31, metalness: .85, roughness: .3, clearcoat: .4, clearcoatRoughness: .2 }), steel = phys({ color: 0xc4c8cc, metalness: 1, roughness: .2 });
  const plate = turned([[0, 0], [.86, 0, .03], [.86, PL * .62, .03], [.79, PL * .72, .02], [.77, PL, .02], [0, PL]], { seg: 128 });
  part(plate, black, [0, -MID, 0], body); part(plate, black, [0, MID, 0], body).rotation.x = PI;
  for (const s of [1, -1]) part(new T.TorusGeometry(.66, .016, 10, 96).rotateX(PI / 2), steel, [0, s * (MID + .001), 0], body);
  for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3 + .5; part(turned([[0, -HALF], [.075, -HALF, .02], [.075, -HALF + .09, .02], [.034, -HALF + .12, .02], [.034, HALF - .12, .02], [.075, HALF - .09, .02], [.075, HALF, .02], [0, HALF]], { seg: 28 }), steel, [cos(a) * .765, 0, sin(a) * .765], body); }
  // Glas: nästan osynligt rakt på, tätare i kanten, med rena reflexer
  const pts = []; for (let i = 0; i <= 90; i++) { const y = -HALF + i / 90 * 2 * HALF; pts.push(new T.Vector2(wall(y) + .03, y)); }
  const gg = new T.LatheGeometry(pts, 96), gm = side => { const m = phys({ color: 0x7f97a6, roughness: .04, transparent: true, depthWrite: false, side, envMapIntensity: 1.1 }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float gf=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.4);vec3 gs=reflectedLight.directSpecular+reflectedLight.indirectSpecular;float sp=max(gs.r,max(gs.g,gs.b));outgoingLight=outgoingLight*mix(.8,.75,gf);diffuseColor.a=clamp(mix(.05,.62,gf)+sp*.55,0.,1.);\n#include <opaque_fragment>'); }; return m; };
  for (const [sd, o] of [[T.BackSide, 1], [T.FrontSide, 3]]) { const m = part(gg, gm(sd), null, body); m.castShadow = m.receiveShadow = false; m.userData.noShadow = true; m.renderOrder = o; }
  // Sand
  const grain = canvasTex(256, 256, (c, w, h) => { const d = c.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random(), k = v > .93 ? 255 : 175 + 50 * v; d.data[i] = k * (v > .93 ? 1 : .8); d.data[i + 1] = k * (v > .93 ? 1 : .9); d.data[i + 2] = 255; d.data[i + 3] = 255; } c.putImageData(d, 0, 0); }); grain.wrapS = grain.wrapT = T.RepeatWrapping; grain.repeat.set(5, 3);
  const sand = phys({ color: 0x1187ff, roughness: .85, map: grain, side: T.DoubleSide }), mk = () => { const pos = new Float32Array((SEG + 1) * (ROW + 1) * 3), uv = [], idx = []; for (let j = 0; j <= ROW; j++) for (let i = 0; i <= SEG; i++) uv.push(i / SEG, j / ROW); for (let j = 0; j < ROW; j++) for (let i = 0; i < SEG; i++) { const a = j * (SEG + 1) + i, b = a + SEG + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const o = part(g, sand, null, body); o.frustumCulled = false; return o; };
  const lo = mk(), up = mk(), jet = part(new T.CylinderGeometry(.02, .026, 1, 12), sand, null, body);
  const fill = (o, prof) => { const p = o.geometry.attributes.position; for (let j = 0; j <= ROW; j++) { const [r, y] = prof(j / ROW); for (let i = 0; i <= SEG; i++) { const a = i / SEG * PI * 2; p.setXYZ(j * (SEG + 1) + i, cos(a) * r, y, sin(a) * r); } } p.needsUpdate = true; o.geometry.computeVertexNormals(); };
  // f = andel sand uppe, dent = hur djup gropen är
  const shape = (f, flow, flip) => {
    const top = Math.cbrt(max(.0001, f)) * .80 * HALF, L = -HALF + (1 - f) ** .8 * .60 * HALF, peak = .26 * min(1, (1 - f) * 4), G = flow * .16 + .03;
    fill(lo, u => { if (u < .15) return [wall(-HALF + .01) * u / .15, -HALF + .005]; if (u < .55) { const y = -HALF + .005 + (L + HALF) * (u - .15) / .4; return [wall(y), y]; } const q = (u - .55) / .45, r = wall(L) * (1 - q); return [r, L + peak * (1 - sqrt((r / max(.01, wall(L))) ** 2 + .02)) / .86]; });
    fill(up, u => { if (u < .55) { const y = .005 + (top - .005) * u / .55; return [wall(y), y]; } const q = (u - .55) / .45, r = wall(top) * (1 - q); return [r, max(.01, top - min(G, top * .7) * (1 - r / max(.01, wall(top))))]; });
    up.visible = f > .004; jet.visible = flow > .05; const y1 = L + peak * .9; jet.scale.set(flow, .03 - y1, flow); jet.position.y = (.03 + y1) / 2;
  };
  const REST = .28, S = { t: 9, tilt: new Spring(150, .3), sq: new Spring(420, .25), f: REST, flow: 0, landed: 1 }, FL = .52, RUN = 1.9, ret = {
    root, yaw: .3, eye: 1.17, zoom: .97, air: 0,
    play() { S.t = 0; S.landed = 0; S.f = REST; S.flow = 0; },
    nudge() { if (S.t > 4) { S.tilt.v += .55; } },
    step(dt) {
      S.t += dt; const t = S.t; if (!S.landed && t >= FL) { S.landed = 1; S.tilt.v += .8; S.sq.v -= 1; }
      if (t > FL * .5 && t < FL + RUN + .4) { const u = clamp((t - FL) / RUN); S.f = REST + (1 - 2 * REST) * (1 - u); S.flow = u > 0 && u < 1 ? min(1, u * 12) * min(1, (1 - u) * 12) : 0; } else if (t > FL) { S.f = REST; S.flow = 0; }
      const on = run(dt, [S.tilt, S.sq]); show(); return t < FL + RUN + .45 || on;
    }
  };
  const show = () => { const t = clamp(S.t / FL), e = t < .16 ? -.05 * sin(t / .16 * PI / 2) : -.05 + 1.05 * (1 - (1 - (t - .16) / .84) ** 2.4), lift = S.t < FL ? sin(PI * clamp(t)) * .78 : 0;
    let a = PI * e; if (t >= .5) a -= PI; if (S.t >= FL) a = 0; body.rotation.z = -a + S.tilt.x * .12; body.position.y = MID + lift; body.scale.y = 1 + S.sq.x * .3; ret.air = lift; shape(S.f, S.flow); };
  show(); return ret;
}
