// Chattåret MAX: guldpokal på mörklila sockel.
import { T, slab, turned, Spring, run, phys, part, sin, cos, PI, max, clamp } from './studio.js?v=16';
export function pokal() {
  const root = new T.Group(), cup = new T.Group(), gold = phys({ color: 0xffc655, metalness: 1, roughness: .13 }), satin = phys({ color: 0xffbe50, metalness: 1, roughness: .36 }), plum = phys({ color: 0x211058, roughness: .28, clearcoat: 1, clearcoatRoughness: .08 });
  part(slab(1.5, 1.5, .2, .16, .05), plum, null, root); part(slab(1.24, 1.24, .42, .13, .06), plum, [0, .19, 0], root);
  // Stjärna på sockeln
  const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i * PI / 5, r = i % 2 ? .062 : .14; s[i ? 'lineTo' : 'moveTo'](sin(a) * r, cos(a) * r); } s.closePath();
  part(new T.ExtrudeGeometry(s, { depth: .02, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 3 }), gold, [0, .39, .62], root);
  cup.position.y = .61; root.add(cup);
  part(turned([[0, 0], [.46, 0, .02], [.47, .07, .03], [.36, .115, .05], [.13, .2, .1], [.1, .34]], { seg: 96 }), satin, null, cup);
  part(turned([[.1, .30], [.1, .36, .03], [.185, .40, .05], [.185, .47, .05], [.1, .51, .03], [.12, .58, .05]], { seg: 96 }), gold, null, cup);
  part(turned([[.1, .55], [.2, .62, .08], [.60, .78, .26], [.72, 1.25, .3], [.78, 1.60, .03], [.86, 1.63, .03], [.86, 1.70, .03], [.79, 1.70, .02], [.70, 1.55, .1], [.64, 1.22, .3], [.5, .86, .2], [0, .78]], { seg: 128 }), gold, null, cup);
  part(turned([[.70, 1.02], [.735, 1.02, .02], [.75, 1.09, .02], [.70, 1.09]], { seg: 128 }), satin, null, cup);
  const hc = new T.CatmullRomCurve3([[.735, 1.47, 0], [.9, 1.53, 0], [1.13, 1.45, 0], [1.2, 1.24, 0], [1.08, 1.02, 0], [.86, .88, 0], [.61, .84, 0]].map(p => new T.Vector3(...p))), hg = new T.TubeGeometry(hc, 80, .062, 20);
  part(hg, gold, null, cup); part(hg, gold, null, cup).rotation.y = PI;
  const S = { t: 9, hop: new Spring(260, .3), rock: new Spring(300, .2) }, D = 1.35, ret = {
    root, yaw: .32, eye: 1.12, env: 1.5, zoom: .98, gleam: 0,
    play() { S.t = 0; S.hop.v += .9; },
    nudge() { if (S.t > 3) S.n = 1.2; },
    step(dt) { S.t += dt; if (S.n > 0) S.n -= dt; if (S.t >= D && S.t - dt < D) S.rock.v += .1; const on = run(dt, [S.hop, S.rock]); show(); return S.t < D || on || S.n > 0; }
  };
  const show = () => { const t = clamp(S.t / D), b = .07, a = t < b ? -.22 * sin(t / b * PI / 2) : -.22 + (PI * 2 + .22) * (1 - (1 - (t - b) / (1 - b)) ** 3.2); cup.rotation.y = t >= 1 ? 0 : a; cup.position.y = .61 + max(0, S.hop.x); root.rotation.z = S.rock.x * .3; ret.gleam = t < 1 ? 5.2 * (t * t * (3 - 2 * t)) % (PI * 2) * 1.2083 : S.n > 0 ? .9 * sin(clamp(1 - S.n / 1.2) * PI) : 0; };
  show(); return ret;
}
