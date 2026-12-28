// Resekassans väska: marinblått läder, mässing och tre mynt.
import { T, tray, slab, loft, geo, turned, canvasTex, Spring, run, phys, part, sin, cos, PI, max, min, clamp } from './studio.js?v=16';
const W = 2.75, D = 1.95, H1 = .62, H2 = .42, R = .26, F = .11, FOOT = .05;

export function vaska() {
  const root = new T.Group(), low = new T.Group(), lid = new T.Group(); low.position.y = FOOT; root.add(low);
  const skin = canvasTex(512, 512, (c, w, h) => { // läderkorn
    c.fillStyle = '#888'; c.fillRect(0, 0, w, h); const N = 34, P = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) P.push([(x + .15 + Math.random() * .7) / N, (y + .15 + Math.random() * .7) / N]);
    const d = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h, gx = u * N | 0, gy = v * N | 0; let a = 9, b = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = gx + i, Y = gy + j, p = P[(Y + N) % N * N + (X + N) % N], q = Math.hypot(p[0] + (X < 0 ? -1 : X >= N ? 1 : 0) - u, p[1] + (Y < 0 ? -1 : Y >= N ? 1 : 0) - v) * N; if (q < a) { b = a; a = q; } else if (q < b) b = q; }
      const k = 60 + 190 * min(1, (b - a) * 2.6), o = (y * w + x) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = k; d.data[o + 3] = 255;
    } c.putImageData(d, 0, 0);
  }, false); skin.wrapS = skin.wrapT = T.RepeatWrapping; skin.repeat.set(.95, .95);
  const navy = phys({ color: 0x15254f, roughness: .42, bumpMap: skin, bumpScale: .8, clearcoat: .18, clearcoatRoughness: .45 }), tan = phys({ color: 0xa8602c, roughness: .5, bumpMap: skin, bumpScale: .6, clearcoat: .2, clearcoatRoughness: .4 });
  const brass = phys({ color: 0xffd690, metalness: 1, roughness: .2 }), lining = phys({ color: 0xd9c7a4, roughness: .9 }), thread = phys({ color: 0xe6d3ab, roughness: .8 });

  const [a, b] = tray(W, D, H1, R, F, .06), [c, d] = tray(W, D, H2, R, F, .06);
  part(a, navy, null, low); part(b, lining, null, low); lid.position.set(0, FOOT + H1, -D / 2); root.add(lid);
  for (const [g, m] of [[c, navy], [d, lining]]) { const o = part(g, m, [0, H2, D / 2], lid); o.rotation.x = PI; }
  // Kantband i ljust läder på båda sidor om springan
  const band = h => loft(W, D, R, [[.03, 0, 0, -1, 0], [-.012, 0, .7, -.7, 0], [-.022, .012, 1, 0, 0], [-.022, h - .012, 1, 0, 0], [-.012, h, .7, .7, 0], [.03, h, 0, 1, 0]]);
  part(band(.075), tan, [0, H1 - .078, 0], low); part(band(.075), tan, [0, .003, D / 2], lid);
  // Beslag i hörnen: samma yta som väskan, en aning utanför
  const cap = (h, up) => {
    const pos = [], idx = [], A = 16, B = 14, L = .15; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) {
      const s = i / A * (2 * L + 1.571 * R) - L, v = j / B * (.19 + 1.571 * F + .15), e = min(1, min(i, A - i) / 1.5) * min(1, min(j, B - j) / 1.5), o = .001 + .017 * e;
      const an = clamp(s / R, 0, PI / 2), nx = cos(an), nz = sin(an); let ins, y, no, ny; if (v < .19) { ins = 0; y = .19 - v + F; no = 1; ny = 0; } else { const t = clamp((v - .19) / F, 0, PI / 2), q = max(0, v - .19 - F * PI / 2); ins = F * (1 - cos(t)) + q; y = F * (1 - sin(t)); no = cos(t); ny = -sin(t); }
      const rr = R - ins; let x = W / 2 - R + nx * max(0, rr), z = D / 2 - R + nz * max(0, rr); if (rr < 0) { x += rr * .7; z += rr * .7; } if (s < 0) z += s; if (s > PI / 2 * R) x -= s - PI / 2 * R;
      pos.push(x + nx * no * o, y + ny * o, z + nz * no * o);
    } for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const k = j * (A + 1) + i; idx.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); } return geo(pos, idx);
  };
  const cm = brass.clone(); cm.side = T.DoubleSide; const cg = cap();
  for (const sx of [1, -1]) for (const sz of [1, -1]) { part(cg, cm, null, low).scale.set(sx, 1, sz); const o = part(cg, cm, [0, H2, D / 2], lid); o.scale.set(sx, -1, sz); }
  // Sömmar på locket och framsidan
  const st = [], path = (w, d, r, y, put) => { const S = [[w - 2 * r, 0], [d - 2 * r, 1]], len = 2 * (S[0][0] + S[1][0]) + 2 * PI * r, n = Math.round(len / .085); for (let i = 0; i < n; i++) { let s = i / n * len; for (let c = 0; c < 4; c++) { const L = c % 2 ? d - 2 * r : w - 2 * r, a0 = c * PI / 2, dx = cos(a0), dz = sin(a0), ox = [-1, 1, 1, -1][c] * (w / 2 - r), oz = [-1, -1, 1, 1][c] * (d / 2 - r); if (s < L) { put(ox + dx * s + sin(a0) * r, y, oz + dz * s - cos(a0) * r, -a0); break; } s -= L; if (s < PI / 2 * r) { const q = a0 + s / r; put(ox + dx * L + sin(q) * r, y, oz + dz * L - cos(q) * r, -q); break; } s -= PI / 2 * r; } } };
  path(W - .42, D - .42, .17, H2 + .003, (x, y, z, r) => st.push([x, y, z + D / 2, r]));
  const im = new T.InstancedMesh(new T.CapsuleGeometry(.011, .038, 3, 8).rotateZ(PI / 2), thread, st.length), M = new T.Matrix4(); st.forEach(([x, y, z, r], i) => im.setMatrixAt(i, M.makeRotationY(r).setPosition(x, y, z))); im.userData.noShadow = true; im.castShadow = true; im.receiveShadow = true; lid.add(im);
  // Handtag
  const hc = new T.CatmullRomCurve3([[-.44, 0, 0], [-.43, -.015, .16], [-.3, -.04, .27], [0, -.05, .30], [.3, -.04, .27], [.43, -.015, .16], [.44, 0, 0]].map(p => new T.Vector3(...p)));
  const hg = new T.TubeGeometry(hc, 60, .062, 16), hd = part(hg, tan, [0, H1 * .56, D / 2 - .01], low);
  for (const x of [-.44, .44]) { part(turned([[0, 0], [.1, 0], [.1, .035, .02], [0, .045]], { seg: 36 }).rotateX(PI / 2), brass, [x, H1 * .56, D / 2], low); const t = part(new T.TorusGeometry(.078, .018, 12, 30), brass, [x, H1 * .56, D / 2 + .075], low); t.rotation.x = .1; }
  // Lås
  const hasps = [-.86, .86].map(x => { part(slab(.30, .22, .03, .05, .015).rotateX(PI / 2), brass, [x, H1 - .17, D / 2], low); part(slab(.22, .13, .03, .04, .015).rotateX(PI / 2), brass, [x, .125, D], lid); const g = new T.Group(); g.position.set(x, H1 - .2, D / 2 + .04); low.add(g); part(slab(.15, .36, .035, .05, .016).rotateX(PI / 2), brass, [0, .155, 0], g); part(turned([[0, -.1], [.03, -.1, .01], [.03, .1, .01], [0, .1]], { seg: 20 }).rotateZ(PI / 2), brass, null, g); return g; });
  for (const x of [-1.05, 1.05]) for (const z of [-.68, .68]) part(turned([[0, 0], [.07, 0, .02], [.09, .06], [0, .06]], { seg: 24 }), brass, [x, 0, z], root);
  // Mynt
  const cg2 = turned([[0, 0], [.215, 0, .012], [.215, .045, .012], [.18, .045], [.17, .034], [0, .034]], { seg: 48 }).translate(0, -.02, 0), gold = phys({ color: 0xffdb80, metalness: 1, roughness: .2 });
  const coins = [[-.5, .15, 6.3, .0], [.08, -.1, 7.1, .06], [.6, .2, 6.6, .11]].map(([x, z, v, at]) => { const o = part(cg2, gold, [x, .2, z], root); o.visible = false; return { o, x, z, v, at }; });

  const S = { t: 9, lid: new Spring(130, .33), lock: new Spring(900, .4), rock: new Spring(500, .3) }; let shut = 0;
  const show = () => { lid.rotation.x = -max(-.004, S.lid.x); hasps.forEach(h => h.rotation.x = max(-.02, S.lock.x)); root.rotation.x = S.rock.x; hd.rotation.x = clamp(-S.rock.x * 6 + S.lid.v * .012, -.3, .25);
    for (const k of coins) { const t = S.t - .13 - k.at; k.o.visible = S.t < 1.6; const y = t < 0 ? .22 : max(.22, .22 + k.v * t - 11.5 * t * t); k.o.position.set(k.x * (1 - .12 * clamp(t)), y, k.z - .12 * sin(PI * clamp(t / .58))); const spin = y > .23 && t > 0 ? t * (15 + k.x * 4) : 0; k.o.rotation.set(spin, 0, spin * .25); } };
  show();
  return {
    root, yaw: .5, eye: .55, zoom: 1.02, env: 1.15,
    play() { S.t = 0; shut = 0; S.lock.to = 2.3; S.rock.v += .12; },
    nudge() { if (S.t > 3) { S.lid.v += .75; S.rock.v += .06; } },
    step(dt) {
      S.t += dt; const t = S.t; if (t < 3) { S.lid.to = t > .05 && t < 1.12 ? .92 : 0; S.lid.k = t > 1.12 ? 60 : 130; S.lid.z = t > 1.12 ? .5 : .42; S.lock.to = t < 1.62 ? 2.3 : 0; }
      if (S.lid.x < 0 && S.lid.v < -.4) { S.lid.x = 0; if (!shut) S.rock.v += .14; shut = 1; S.lid.v *= -.16; }
      const on = run(dt, [S.lid, S.lock, S.rock]); show(); return t < 2 || on;
    }
  };
}
