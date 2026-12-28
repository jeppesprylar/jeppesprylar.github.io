// Fotostudion: ljus, reflexer, skuggor och verktyg som alla prylar delar.
import * as T from '../lib/three/three.module.min.js';
export { T };
export const { sin, cos, PI, min, max, abs, exp, sqrt, atan2 } = Math;
export const clamp = (x, a = 0, b = 1) => max(a, min(b, x));

// Fjäder: k = styvhet, z = dämpning (1 = ingen efterdallring)
export class Spring {
  constructor(k = 200, z = .5, x = 0) { this.k = k; this.z = z; this.x = this.to = x; this.v = 0; }
  step(dt) { this.v += (-this.k * (this.x - this.to) - 2 * this.z * sqrt(this.k) * this.v) * dt; this.x += this.v * dt; return this.x; }
  get still() { return abs(this.v) < 1e-3 && abs(this.x - this.to) < 1e-3; }
}

// Platta med rundade hörn (R) och rundad överkant (r). dome > 0 buktar uppåt, < 0 inåt.
export function slab(w, d, h, R, r, { dome = 0, n = 10, m = 7, foot = .015 } = {}) {
  const pos = [], nor = [], idx = [], rings = [];
  foot = min(foot, r);
  for (let k = 0; k <= 3; k++) { const t = k / 3 * PI / 2; rings.push([foot * (1 - sin(t)), foot * (1 - cos(t)), sin(t), -cos(t), 0]); }
  for (let k = 0; k <= m; k++) { const t = k / m * PI / 2; rings.push([r * (1 - cos(t)), h - r + r * sin(t), cos(t), sin(t), 0]); }
  for (let k = 0; k <= 6; k++) rings.push([r, h, 0, 1, k / 6]);
  const N = 4 * (n + 1);
  for (const [inset, y, no, ny, u] of rings) for (let c = 0; c < 4; c++) for (let k = 0; k <= n; k++) {
    const a = (c + k / n) * PI / 2, q = c * PI / 2 + PI / 4, sx = Math.sign(cos(q)), sz = Math.sign(sin(q));
    const x = (sx * (w / 2 - R) + cos(a) * (R - inset)) * (1 - u), z = (sz * (d / 2 - R) + sin(a) * (R - inset)) * (1 - u);
    pos.push(x, y + dome * (1 - (1 - u) ** 2), z);
    const s = 4 * dome * (1 - u) * (ny > .999 ? 1 : 0), nx = cos(a) * no + s * x / (w * w / 2), nz = sin(a) * no + s * z / (d * d / 2), l = Math.hypot(nx, ny, nz);
    nor.push(nx / l, ny / l, nz / l);
  }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + (i + 1) % N; idx.push(a, a + N, b, b, a + N, b + N); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}

// Svarvad form av hörnpunkter [radie, höjd, avrundning]; flute = räfflor runt om
export function turned(P, { seg = 96, flute = 0, teeth = 0, from = 0, to = 0 } = {}) {
  const pts = [];
  P.forEach(([x, y, b = 0], i) => {
    if (!b || !i || i === P.length - 1) { pts.push([x, y]); return; }
    const u = P[i - 1], v = P[i + 1], A = [u[0] - x, u[1] - y], B = [v[0] - x, v[1] - y], la = Math.hypot(...A), lb = Math.hypot(...B), q = min(b, la * .49, lb * .49);
    for (let k = 0; k <= 6; k++) { const t = k / 6, p = (1 - t) ** 2 * q / la, s = t * t * q / lb; pts.push([x + A[0] * p + B[0] * s, y + A[1] * p + B[1] * s]); }
  });
  const g = new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), seg);
  if (flute) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), R = Math.hypot(x, z); if (y < from || y > to || R < 1e-4) continue;
      const e = clamp(min(y - from, to - y) / .03), k = 1 - flute / R * e * (.5 + .5 * cos(atan2(z, x) * teeth)) ** 2; p.setXYZ(i, x * k, y, z * k);
    }
    g.computeVertexNormals();
    const n = g.attributes.normal, c = pts.length; for (let j = 0; j < c; j++) { const b = seg * c + j, v = new T.Vector3(n.getX(j) + n.getX(b), n.getY(j) + n.getY(b), n.getZ(j) + n.getZ(b)).normalize(); n.setXYZ(j, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  }
  return g;
}

export function canvasTex(w, h, draw, srgb = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new T.CanvasTexture(cv); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}

function room() {
  const s = new T.Scene(), add = (c, w, h, p) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c, c, c * 1.02), side: T.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new T.Mesh(new T.SphereGeometry(20, 32, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){float u=p.y;vec3 c=mix(vec3(.62,.64,.68),vec3(.30,.32,.36),smoothstep(-.1,.5,u));c=mix(c,vec3(.5),smoothstep(-.05,-.5,u));gl_FragColor=vec4(c,1.);}' })));
  add(7, 7, 5, [-7, 9, 2]);        // stort huvudljus, snett uppifrån vänster
  add(4.5, 2.4, 10, [10, 4, -5]);  // kantljus till höger
  add(3.4, 12, 1.4, [2, 8, -9]);   // smal remsa bakifrån, ger rena linjer i metallen
  add(1.7, 13, 2.6, [3, 1.6, 11]); // låg utfyllnad framifrån, så att framsidan får form
  add(.03, 6, 5, [7, 7, 6]);       // mörk skärm, så att speglingarna får kontrast
  return s;
}

export class Studio {
  constructor(canvas) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.setClearColor(0, 0);
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(17, 1, 1, 60);
    const pm = new T.PMREMGenerator(r); this.scene.environment = pm.fromScene(room(), .02).texture; pm.dispose();
    const L = this.key = new T.DirectionalLight(0xfff4e6, 1.75); L.position.set(-4.4, 8, 3.4); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); L.shadow.radius = 5; L.shadow.bias = -.0004; L.shadow.normalBias = .012;
    Object.assign(L.shadow.camera, { left: -2.8, right: 2.8, top: 2.8, bottom: -2.8, near: 2, far: 18 }); this.scene.add(L);
  }
  // Skuggan på bordet: samma pryl plattas ut från många ljuspunkter och läggs ihop. Ger tät skugga vid foten och mjuk utåt.
  ground(root, size = 7.4) {
    root.updateMatrixWorld(true); const pos = [], idx = [], v = new T.Vector3();
    root.traverse(o => { if (!o.isMesh || o.userData.noShadow) return; const p = o.geometry.attributes.position, b = pos.length / 3; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z); } const q = o.geometry.index; if (q) for (let i = 0; i < q.count; i++) idx.push(b + q.getX(i)); else for (let i = 0; i < p.count; i++) idx.push(b + i); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const N = 512, o = { type: T.HalfFloatType, depthBuffer: false }, mask = new T.WebGLRenderTarget(N, N, { depthBuffer: false }), sum = new T.WebGLRenderTarget(N, N, o), cam = new T.Camera(), r = this.r;
    const flat = new T.ShaderMaterial({ side: T.DoubleSide, depthTest: false, uniforms: { L: { value: v.clone() }, S: { value: size / 2 } }, vertexShader: 'uniform vec3 L;uniform float S;void main(){vec3 p=position;p-=L*(max(p.y,0.)/L.y);gl_Position=vec4(p.x/S,-p.z/S,0.,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(1.);}' });
    const add = new T.ShaderMaterial({ depthTest: false, transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { m: { value: mask.texture }, w: { value: new T.Vector3() } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D m;uniform vec3 w;varying vec2 u;void main(){gl_FragColor=vec4(texture2D(m,u).r*w,1.);}' });
    const s1 = new T.Scene(), s2 = new T.Scene(), M = new T.Mesh(g, flat); M.frustumCulled = false; s1.add(M); s2.add(new T.Mesh(new T.PlaneGeometry(2, 2), add));
    const A = r.autoClear, tm = r.toneMapping; r.autoClear = false; r.toneMapping = T.NoToneMapping; r.setRenderTarget(sum); r.clear();
    const K = this.key.position.clone().normalize(), ax = new T.Vector3(1, 0, 0).cross(K).normalize(), ay = K.clone().cross(ax), nk = 110, nd = 320, go = Math.PI * (3 - sqrt(5));
    for (let i = 0; i < nk + nd; i++) {
      const key = i < nk, j = key ? i : i - nk, q = (j + .5) / (key ? nk : nd), a = j * go, L = flat.uniforms.L.value;
      if (key) L.copy(K).addScaledVector(ax, cos(a) * sqrt(q) * .34).addScaledVector(ay, sin(a) * sqrt(q) * .34); else L.set(sqrt(q) * cos(a), sqrt(1 - q) + .05, sqrt(q) * sin(a));
      add.uniforms.w.value.set(key ? 1 / nk : 0, key ? 0 : 1 / nd, 0);
      r.setRenderTarget(mask); r.clear(); r.render(s1, cam); r.setRenderTarget(sum); r.render(s2, cam);
    }
    r.setRenderTarget(null); r.autoClear = A; r.toneMapping = tm; mask.dispose(); g.dispose(); flat.dispose(); add.dispose();
    const P = new T.Mesh(new T.PlaneGeometry(size, size), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { m: { value: sum.texture } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform sampler2D m;varying vec2 u;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){vec2 s=texture2D(m,u).rg*2.;float r=mix(.016,.003,clamp(s.g*1.2,0.,1.));for(int i=0;i<12;i++){float f=float(i),a=f*2.39996;s+=texture2D(m,u+r*sqrt((f+.5)/12.)*vec2(cos(a),sin(a))).rg;}s/=14.;
      s.g=max(0.,s.g-.035);float a=1.-(1.-.40*s.r)*(1.-.88*pow(s.g,1.05));float e=1.-smoothstep(.26,.44,length(u-.5));a=max(0.,a*e+(h(gl_FragCoord.xy)-.5)/200.*step(.002,a*e));gl_FragColor=vec4(vec3(.055,.065,.09)*a,a);}`, premultipliedAlpha: true }));
    P.material.blending = T.CustomBlending; P.material.blendSrc = T.OneFactor; P.material.blendDst = T.OneMinusSrcAlphaFactor; P.rotation.x = -PI / 2; P.position.y = .001; P.renderOrder = -1; this.scene.add(P); return P;
  }
  size(w, h, dpr) { this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  draw() { this.r.render(this.scene, this.cam); }
}
