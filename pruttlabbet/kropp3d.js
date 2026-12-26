// Kroppen som en lysande 3D-skanning, ritad direkt i WebGL utan bibliotek.
// x = bakåt (höger i bild), y = uppåt, z = mot betraktaren.
const { sin, cos, abs, exp, pow, min, max, PI, sign, sqrt, hypot } = Math, TAU = PI * 2;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => max(a, min(b, x)), step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const X = u => (u - 165) / 50, Y = v => (110 - v) / 50;
const spline = (P, v) => { let i = 0; while (i < P.length - 2 && v > P[i + 1][0]) i++; const p = k => P[clamp(k, 0, P.length - 1)], t = clamp((v - p(i)[0]) / (p(i + 1)[0] - p(i)[0])), a = p(i - 1)[1], b = p(i)[1], c = p(i + 1)[1], d = p(i + 2)[1]; return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };

// ---------- former ----------
class Mesh {
  constructor() { this.v = []; this.i = []; }
  // f(a, b) ger [x, y, z, aux1, aux2]; normalen räknas ur grannarna
  grid(na, nb, f) {
    const s = this.v.length / 8, e = 1e-3;
    for (let a = 0; a <= na; a++) for (let b = 0; b <= nb; b++) {
      const A = a / na, B = b / nb, p = f(A, B), q = f(min(1, A + e), B), q2 = f(max(0, A - e), B), r = f(A, B + e), r2 = f(A, B - e);
      const u = [q[0] - q2[0], q[1] - q2[1], q[2] - q2[2]], w = [r[0] - r2[0], r[1] - r2[1], r[2] - r2[2]]; let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = hypot(...n) || 1;
      this.v.push(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, p[3] || 0, p[4] || 0);
    }
    for (let a = 0; a < na; a++) for (let b = 0; b < nb; b++) { const k = s + a * (nb + 1) + b; this.i.push(k, k + 1, k + nb + 1, k + 1, k + nb + 2, k + nb + 1); }
    return this;
  }
  // rundad låda eller klot: e = 1 klot, mindre = kantigare
  blob(c, r, rot = 0, e = 1, na = 12, nb = 18, aux = 0) {
    const s = x => sign(x) * pow(abs(x), e), co = cos(rot), si = sin(rot);
    return this.grid(na, nb, (a, b) => { const t = lerp(.02, PI - .02, a), q = -b * TAU, x = r[0] * s(sin(t)) * s(cos(q)), y = r[1] * s(cos(t)), z = r[2] * s(sin(t)) * s(sin(q)); return [c[0] + x * co - y * si, c[1] + x * si + y * co, c[2] + z, aux, b]; });
  }
  tube(P, R, na, nb) {
    const at = t => { const f = t * (P.length - 1), i = min(P.length - 2, f | 0), u = f - i, q = k => P[clamp(k, 0, P.length - 1)]; return [0, 1, 2].map(n => { const a = q(i - 1)[n], b = q(i)[n], c = q(i + 1)[n], d = q(i + 2)[n]; return b + .5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a))); }); };
    const N = 200, T = [at(0)], L = [0]; for (let i = 1; i <= N; i++) { T.push(at(i / N)); L.push(L[i - 1] + hypot(T[i][0] - T[i - 1][0], T[i][1] - T[i - 1][1], T[i][2] - T[i - 1][2])); }
    this.len = L[N]; const pos = s => { const d = clamp(s) * L[N]; let i = 1; while (i < N && L[i] < d) i++; const u = (d - L[i - 1]) / (L[i] - L[i - 1] || 1); return [0, 1, 2].map(n => lerp(T[i - 1][n], T[i][n], u)); }; this.pos = pos;
    return this.grid(na, nb, (a, b) => {
      const p = pos(a), q = pos(a + .006), o = pos(a - .006); let t = [q[0] - o[0], q[1] - o[1], q[2] - o[2]]; const l = hypot(...t) || 1; t = t.map(x => x / l);
      const h = hypot(t[0], t[1]) || 1, n = [-t[1] / h, t[0] / h, 0], m = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]], r = typeof R === 'function' ? R(a, this.len) : R, c = cos(b * TAU) * r, s = sin(b * TAU) * r;
      return [p[0] + n[0] * c + m[0] * s, p[1] + n[1] * c + m[1] * s, p[2] + n[2] * c + m[2] * s, a, b];
    });
  }
}
const FRONT = [[-70, 98], [-12, 93], [18, 78], [48, 57], [84, 50], [118, 62], [145, 82], [168, 92], [200, 97], [215, 110]];
const BACK = [[-70, 182], [-12, 178], [18, 171], [48, 162], [66, 168], [90, 198], [110, 240], [135, 264], [160, 259], [184, 238], [200, 212], [215, 190]];
const HALF = [[-70, 66], [-12, 62], [30, 55], [60, 58], [100, 74], [140, 80], [175, 74], [200, 62], [215, 44]];
const SP = (x, e) => sign(x) * pow(abs(x), e);
const skin = () => new Mesh().grid(110, 84, (a, b) => {
  const v = lerp(-70, 215, a), q = b * TAU, f = X(spline(FRONT, v)), k = X(spline(BACK, v)), w = spline(HALF, v) / 50, c = cos(q), s = sin(q), z = w * SP(s, .85); let x = (f + k) / 2 + (k - f) / 2 * SP(c, .9);
  const cl = step(98, 130, v) * (1 - step(196, 212, v)) * step(0, .3, c); x -= cl * .5 * exp(-pow(z / .17, 2)); x += cl * .22 * exp(-pow((abs(z) / w - .55) / .32, 2));
  return [x, Y(v), z, step(-66, -16, v) * (1 - step(178, 212, v)), b];
});
const leg = d => new Mesh().grid(44, 40, (a, b) => { const v = lerp(158, 330, a), q = b * TAU, f = X(lerp(90, 99, a)), k = X(lerp(222, 200, sqrt(a))), g = lerp(1, .82, a); return [(f + k) / 2 + (k - f) / 2 * cos(q) * g, Y(v), d * .76 + .66 * g * sin(q), step(168, 206, v) * (1 - step(236, 318, v)), b]; });
const COLON = [[236, 186, 0], [218, 172, 0], [198, 150, 0], [176, 134, .05], [152, 139, .12], [134, 143, .2], [124, 126, .3], [130, 96, .42], [134, 66, .4], [118, 50, .3], [92, 49, .3], [70, 60, .35], [62, 86, .4], [72, 114, .38], [84, 126, .3]].map(([u, v, z]) => [X(u), Y(v), z]);
const gut = () => { const P = []; for (let i = 0; i <= 90; i++) { const t = i / 90; P.push([X(lerp(98, 104, t) + 20 * sin(t * 41)), Y(lerp(72, 124, t) + 3 * cos(t * 41)), .1 + .42 * cos(t * 23)]); } return new Mesh().tube(P, .115, 420, 10); };
const bones = () => {
  const m = new Mesh(), V = [[160, -62, .1], [160, -42, .12], [160, -22, .13], [158, -2, .14], [154, 18, .1], [152, 38, -.04], [155, 57, -.2], [163, 75, -.42], [176, 90, -.66], [189, 104, -.8], [199, 118, -.95], [206, 131, -1.15]];
  V.forEach(([u, v, r], i) => { const k = i < 8 ? 1 : 1 - (i - 7) * .15, c = [X(u), Y(v), 0]; m.blob(c, [.21 * k, .145 * k, .26 * k], r, .45); if (i < 8) { const p = [.33, -.03].map(x => x), x = c[0] + p[0] * cos(r) - p[1] * sin(r), y = c[1] + p[0] * sin(r) + p[1] * cos(r); m.blob([x, y, 0], [.17, .055, .045], r - .25, .8, 6, 10); for (const d of [-1, 1]) m.blob([c[0] + .1, c[1], d * .32], [.05, .05, .2], r, .8, 6, 8); } });
  for (const d of [-1, 1]) { m.blob([X(141), Y(178), d * .7], [.25, .25, .25], 0, 1, 12, 16); m.tube([[X(141), Y(178), d * .72], [X(146), Y(184), d * .95], [X(150), Y(198), d * 1], [X(150), Y(240), d * .92], [X(149), Y(330), d * .84]], t => .125 + .04 * exp(-t * 14), 40, 12); }
  return m;
};
const hips = () => { const m = new Mesh(); for (const d of [-1, 1]) m.grid(14, 20, (a, b) => { const t = lerp(.05, PI - .05, a), q = b * TAU, x = .72 * sin(t) * cos(q), y = .66 * cos(t); return [X(158) + x * .92 + y * .3, Y(128) + y - x * .25, d * (.62 + .3 * (y + .5) + .06 * sin(t) * sin(q) * 2), 0, b]; }); return m; };
const muscle = () => { const m = new Mesh(); for (const d of [-1, 1]) m.grid(26, 26, (a, b) => { const t = lerp(.03, PI - .03, a), q = b * TAU, y = cos(t), r = sin(t) * (1 - .12 * y), x = r * cos(q) * .52, z = r * sin(q) * .44; return [1.12 + x + (1 - y * y) * .3 - (y > 0 ? y * .42 : -y * -.12), -.52 + y * .86, d * (.66 + z), a, b]; }); return m; };
const ring = () => new Mesh().grid(40, 14, (a, b) => { const q = a * TAU, p = b * TAU, R = .13 + .07 * cos(p); return [.07 * sin(p), R * cos(q), R * sin(q), a, b]; });
const floor = () => new Mesh().grid(1, 1, (a, b) => [(a - .5) * 14, -2.62, (.5 - b) * 14, a - .5, b - .5]);

// ---------- skuggare ----------
const VS = `#version 300 es
precision highp float;precision highp int;layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 a;
uniform mat4 VP;uniform vec3 off;uniform float rz,sc,t,ph,fl,fat,bel,need,swell;uniform int kind;out vec3 N,W;out vec2 A;
void main(){vec3 q=p,m=n;float c=cos(rz),s=sin(rz);
if(kind==2||kind==3){float L=a.x*10.6;float hs=.055*(1.-smoothstep(.0,.06,.06-a.x));float r=1.+hs*2.*sin(L*8.);float gas=1.-smoothstep(need-.04,need+.03,a.x);q+=n*((r-1.)*.12+gas*swell*.07+(kind==3?.09:0.));q.x-=bel*.5*smoothstep(.55,.8,a.x);}
if(kind==4){q=vec3(q.x,q.yz*sc);q=vec3(q.x*c-q.y*s,q.x*s+q.y*c,q.z)+off;m=vec3(m.x*c-m.y*s,m.x*s+m.y*c,m.z);}
if(kind==0||kind==5){vec2 d=(q.xy-vec2(1.72,-.55))/vec2(.8,.95);float wb=exp(-dot(d,d))*smoothstep(.02,.35,abs(q.z));
 float wave=sin(ph-q.y*4.2+sign(q.z)*.8)+.45*sin(ph*1.63+q.y*7.+q.z*3.);q+=m*wb*(fat+fl*wave);q.y+=wb*fl*.6*sin(ph*.9+1.);
 vec2 e=(q.xy-vec2(-2.1,.45))/vec2(.8,1.);q.x-=bel*exp(-dot(e,e));}
if(kind==1&&a.x<0.){q.x-=bel*.35;}
N=m;W=q;A=a;gl_Position=VP*vec4(q,1.);}`;
const FS = `#version 300 es
precision highp float;precision highp int;in vec3 N,W;in vec2 A;out vec4 o;uniform vec3 eye,col;uniform float t,need,power,al,chg;uniform int kind;
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 n=normalize(N),v=normalize(eye-W);float d=abs(dot(n,v)),rim=pow(1.-d,2.6);
if(kind==0){float ln=smoothstep(.93,1.,abs(fract(W.y*5.)*2.-1.))*.16*(1.-d*.6);float y=mod(t*.55,1.)*6.4-3.;float sw=exp(-pow((W.y-y)*5.,2.))*.12;float k=(rim*1.15+ln+sw+.022)*A.x*al;o=vec4(col*k,k*.25);return;}
if(kind==5){float st=.45+.55*smoothstep(.2,.8,abs(fract(A.y*17.)*2.-1.));float k=(rim*.9+.2*st)*al;o=vec4(col*k,k*.55);return;}
if(kind==6){float r=length(A)*14.;float g=smoothstep(.96,1.,abs(fract(r*.9)*2.-1.))*.5+.14*exp(-r*r*.12);float k=g*exp(-r*r*.045)*al;o=vec4(col*k,0.);return;}
if(kind==3){float g=(1.-smoothstep(need-.05,need+.02,A.x));float k=pow(d,2.2)*g*(.16+.3*power);o=vec4(col*k,0.);return;}
vec3 L=normalize(vec3(-.4,.75,.6));float df=.34+.66*max(0.,dot(n,L)*sign(dot(n,v)));
if(kind==2){float g=1.-smoothstep(need-.015,need+.015,A.x);vec2 q=vec2(A.x*34.+t*(1.+power*9.),A.y*5.);float f=ns(q)*.6+ns(q*2.3+7.)*.4;
 vec3 wall=vec3(.62,.36,.34)*df+vec3(.9,.6,.55)*rim*.5;vec3 gas=mix(vec3(.86,.42,.03),vec3(1.,.86,.36),smoothstep(.3,.75,f))*(.62+.5*d+chg*.25+power*.25);o=vec4(mix(wall,gas,g),1.);return;}
o=vec4(col*df+col*rim*.7,1.);if(kind==4)o.rgb+=vec3(.25,.05,.03)*power;}`;
const PV = `#version 300 es
precision highp float;layout(location=0)in vec4 p;layout(location=1)in vec4 c;uniform mat4 VP;uniform float px;out vec4 C;void main(){gl_Position=VP*vec4(p.xyz,1.);gl_PointSize=p.w*px/gl_Position.w;C=c;}`;
const PF = `#version 300 es
precision highp float;in vec4 C;out vec4 o;void main(){float r=length(gl_PointCoord*2.-1.);float k=exp(-r*r*3.2)*smoothstep(1.,.75,r);o=vec4(C.rgb*k,C.a*k);}`;

const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const HUD = '#e6efe6', RED = '#ff5a43', GAS = '#ffb52e', MINT = [.55, .92, .82];

export function plate(cv, S, { change }) {
  const gc = document.createElement('canvas'); gc.className = 'gl'; const gl = gc.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return false; cv.before(gc);
  let G, w = 0, h = 0, dpr = 1, VP, eye, last = 0, phase = 0, flut = 0, chg = 0, need = 0, power = 0, yaw = -.32, pitch = .1, ty = yaw, tp = pitch, grab = null, touched = 0, lost = false, seen = 0, q3 = 1, slowN = 0, frN = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, c = cv.getContext('2d'), NP = 340, parts = [], pbuf = new Float32Array(NP * 8);
  function setup() {
    const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(p, i).name; u[q] = gl.getUniformLocation(p, q); } return { p, u }; };
    const up = m => { const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.v), gl.STATIC_DRAW); [[3, 0], [3, 12], [2, 24]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, o); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.i), gl.STATIC_DRAW); return { a, n: m.i.length }; };
    G = { m: prog(VS, FS), q: prog(PV, PF), skin: up(skin()), l1: up(leg(1)), l2: up(leg(-1)), colon: up(new Mesh().tube(COLON, t => .15 + .05 * step(0, .12, t), 300, 20)), gut: up(gut()), bones: up(bones()), hips: up(hips()), mus: up(muscle()), ring: up(ring()), floor: up(floor()) };
    G.pa = gl.createVertexArray(); gl.bindVertexArray(G.pa); G.pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, G.pb); gl.bufferData(gl.ARRAY_BUFFER, pbuf.byteLength, gl.DYNAMIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); }
  }
  try { setup(); } catch (e) { console.warn(e); gc.remove(); return false; }
  gc.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; }); gc.addEventListener('webglcontextrestored', () => { setup(); lost = false; });
  const size = () => { const r = cv.getBoundingClientRect(); w = r.width; h = r.height; if (!w || !h) return; seen = devicePixelRatio; dpr = min(2, seen || 1) * q3; gc.width = w * dpr; gc.height = h * dpr; const d = min(3, devicePixelRatio || 1); cv.width = w * d; cv.height = h * d; c.setTransform(d, 0, 0, d, 0, 0); };
  new ResizeObserver(size).observe(cv); size();
  function camera() {
    const k = min(w / 372, h / 232) * 50, H = h / k, fov = .42, D = H / 2 / Math.tan(fov / 2), cy = -.12, tx = .28, f = 1 / Math.tan(fov / 2), n = .5, F = D + 12;
    const cp = cos(pitch), z = [sin(yaw) * cp, sin(pitch), cos(yaw) * cp], x = [cos(yaw), 0, -sin(yaw)], y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    eye = [tx + z[0] * D, cy + z[1] * D, z[2] * D]; const dt = v => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2];
    VP = mul(new Float32Array([f * h / w, 0, 0, 0, 0, f, 0, 0, 0, 0, (F + n) / (n - F), -1, 0, 0, 2 * F * n / (n - F), 0]), new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dt(x), -dt(y), -dt(z), 1])); return k;
  }
  const proj = p => { const q = [0, 1, 3].map(r => VP[r] * p[0] + VP[4 + r] * p[1] + VP[8 + r] * p[2] + VP[12 + r]); return [(q[0] / q[2] * .5 + .5) * w, (.5 - q[1] / q[2] * .5) * h]; };
  const fatOf = () => (S.c - .5) * .62 + chg * .05, belOf = () => (S.b - .5) * .34 + chg * .2;
  function handles() {
    const s = clamp(min(w / 372, h / 232), .8, 1.7), put = (id, n, a, dx, dy, lx, ly) => { const [x, y] = proj(a); return { id, n, ax: x, ay: y, x: clamp(x + dx * s, 20 * s, w - 24 * s), y: clamp(y + dy * s, 22 * s, h - 20 * s), lx: lx * s, ly: ly * s, s }; };
    return [put('b', 'Bönor', [-2.25 - belOf(), .5, 0], -34, 4, 0, 28), put('c', 'Skinkor', [1.98 + fatOf(), -.45, .5], 44, -12, 0, 27), put('k', 'Knip', [1.42, -1.52, 0], -6, 34, 34, 5)];
  }
  const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => { if (grab) return; const [x, y] = at(e); let b = null, bd = 32; for (const q of handles()) { const d = hypot(x - q.x, y - q.y); if (d < bd) { bd = d; b = q; } } grab = b ? { id: b.id, y: e.clientY, x: e.clientX, v: S[b.id], p: e.pointerId } : { x: e.clientX, y: e.clientY, yaw: ty, pitch: tp, p: e.pointerId }; touched = performance.now(); cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!grab || e.pointerId !== grab.p) return; const dx = e.clientX - grab.x, dy = grab.y - e.clientY; touched = performance.now(); if (grab.id) change(grab.id, clamp(grab.v + (dy + (grab.id === 'c' ? dx : grab.id === 'b' ? -dx : 0)) / 130)); else { ty = clamp(grab.yaw - dx * .008, -1.15, 1.15); tp = clamp(grab.pitch - dy * .005, -.35, .6); } });
  for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (grab && e.pointerId === grab.p) grab = null; });

  function emit(dt, L) {
    let n = L.u > .012 ? dt * (30 + L.u * 620) : 0; while (n > 0 && parts.length < NP) { if (Math.random() < n) { const v = 1.6 + L.u * 8, wet = Math.random() < (S.w - .3) * .35, sp = Math.random() < .22, a = (Math.random() - .5); parts.push({ x: 1.5, y: -1.58, z: (Math.random() - .5) * .1, vx: v * (.7 + Math.random() * .6), vy: v * (a * .5 - .06), vz: v * (Math.random() - .5) * .75, t: 0, d: wet ? .75 : sp ? .7 + Math.random() * .7 : 1.2 + Math.random() * 1.3, s: wet ? .1 : sp ? .07 : .28, g: wet ? 0 : sp ? 0 : .5 + Math.random() * .8, k: wet ? 2 : sp ? 1 : 0 }); } n--; }
    for (const p of parts) { p.t += dt; if (p.k === 2) p.vy -= 7 * dt; else { const f = exp(-dt * (p.k ? 1.6 : 2.7)); p.vx *= f; p.vz *= f; p.vy = p.vy * f + (p.k ? .25 : .62) * dt; p.vx += sin(p.t * 5 + p.z * 9) * dt * .5; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s += p.g * dt; }
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t >= parts[i].d) parts.splice(i, 1);
    parts.forEach((p, i) => { const q = 1 - p.t / p.d, a = p.k === 1 ? q : p.k === 2 ? .9 : q * min(1, p.t * 9) * .1, C = p.k === 1 ? [1, .85, .45] : p.k === 2 ? [.62, .72, .16] : [1, lerp(.45, .72, q), lerp(.06, .16, q)]; pbuf.set([p.x, p.y, p.z, p.s, C[0] * a, C[1] * a, C[2] * a, p.k === 2 ? .8 : a * 1.1], i * 8); });
  }
  function draw(now) {
    requestAnimationFrame(draw); if (!w || !h || document.hidden || lost) { last = now; return; }
    if (seen !== devicePixelRatio) size();
    // hinner mobilen inte med? rita 3D:n med lägre upplösning
    if (last && now - last < 400) { frN++; if (now - last > 25) slowN++; if (frN >= 45) { if (slowN > 22 && q3 > .4) { q3 *= .72; size(); } frN = slowN = 0; } }
    const dt = min(.05, (now - last) / 1000 || 0), L = S.live, t = now / 1000; last = now;
    flut += (min(1, L.u * 3.4) - flut) * min(1, dt * 24); chg += (S.charge - chg) * min(1, dt * 14); power = flut; const pr = max(S.charge, L.P); need += (pr - need) * min(1, dt * 11); phase += dt * TAU * (calm ? 1.5 : 4.5 + min(8, L.f / 26));
    if (!calm && !grab && now - touched > 2500) ty += (-.32 + sin(t * .45) * .16 - ty) * min(1, dt * .7);
    yaw += (ty - yaw) * min(1, dt * 11); pitch += (tp - pitch) * min(1, dt * 11); const k = camera();
    if (!calm && S.charge > .97) { VP[12] += sin(now / 13) * .02 * VP[15]; }
    gl.viewport(0, 0, gc.width, gc.height); gl.clearColor(.043, .067, .067, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const u = G.m.u; gl.useProgram(G.m.p); gl.uniformMatrix4fv(u.VP, false, VP); gl.uniform3fv(u.eye, eye);
    const fs = { t, ph: phase, fl: flut * (calm ? .02 : .05 + S.c * .13), fat: fatOf(), bel: belOf(), need: .03 + need * .92, swell: need, power, chg, rz: 0, sc: 1 }; for (const n in fs) gl.uniform1f(u[n], fs[n]);
    const go = (g, kind, col, al = 1) => { gl.uniform1i(u.kind, kind); gl.uniform3fv(u.col, col); gl.uniform1f(u.al, al); gl.bindVertexArray(g.a); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0); };
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); go(G.floor, 6, MINT, .55);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    go(G.bones, 1, [.74, .8, .72]); go(G.gut, 1, [.52, .27, .27]); go(G.colon, 2, MINT);
    gl.uniform3f(u.off, 1.41, -1.51, 0); gl.uniform1f(u.rz, -.7); gl.uniform1f(u.sc, .78 - S.k * .34 + flut * (1.1 - S.k * .55) * (.75 + .25 * sin(phase * 1.7))); go(G.ring, 4, [.95, .24, .17]);
    gl.enable(gl.BLEND); gl.depthMask(false); go(G.colon, 3, [1, .62, .12]); go(G.hips, 5, [.6, .68, .6], .3); go(G.mus, 5, [1, .27, .2], .62);
    go(G.skin, 0, MINT, .8); go(G.l1, 0, MINT, .7); go(G.l2, 0, MINT, .4);
    emit(dt, L); if (parts.length) { gl.useProgram(G.q.p); gl.uniformMatrix4fv(G.q.u.VP, false, VP); gl.uniform1f(G.q.u.px, 2 * gc.height / 2 / Math.tan(.21)); gl.bindVertexArray(G.pa); gl.bindBuffer(gl.ARRAY_BUFFER, G.pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pbuf.subarray(0, parts.length * 8)); gl.drawArrays(gl.POINTS, 0, parts.length); }
    gl.depthMask(true); hud();
  }
  function hud() {
    c.clearRect(0, 0, w, h); c.lineCap = 'round'; const s = clamp(min(w / 372, h / 232), .8, 1.7);
    // tryckmätare
    const mx = w - 44 * s, my = 42 * s, R = 29 * s, a0 = 2.4, a1 = a0 + 4.63; c.lineWidth = 4.5 * s; c.strokeStyle = 'rgba(230,239,230,.17)'; c.beginPath(); c.arc(mx, my, R, a0, a1); c.stroke(); c.strokeStyle = need > .82 ? RED : GAS; if (need > .01) { c.beginPath(); c.arc(mx, my, R, a0, a0 + 4.63 * min(1, need)); c.stroke(); }
    c.fillStyle = HUD; c.textAlign = 'center'; c.font = `400 ${17 * s}px Inter, system-ui, sans-serif`; c.fillText(Math.round(need * 100), mx, my + 5 * s); c.font = `400 ${max(12, 11.5 * s)}px Inter, system-ui, sans-serif`; c.fillText('tryck', mx, my + R + 2 * s);
    for (const q of handles()) {
      const r = 13 * s, d = hypot(q.x - q.ax, q.y - q.ay); c.lineWidth = 1; c.strokeStyle = 'rgba(230,239,230,.5)'; if (d > r) { c.beginPath(); c.moveTo(q.ax, q.ay); c.lineTo(q.x - (q.x - q.ax) / d * r, q.y - (q.y - q.ay) / d * r); c.stroke(); c.beginPath(); c.arc(q.ax, q.ay, 2, 0, TAU); c.fillStyle = HUD; c.fill(); }
      const on = grab && grab.id === q.id; c.beginPath(); c.arc(q.x, q.y, r, 0, TAU); c.fillStyle = on ? GAS : 'rgba(16,26,25,.86)'; c.fill(); c.strokeStyle = 'rgba(230,239,230,.35)'; c.stroke(); c.beginPath(); c.arc(q.x, q.y, r, -PI / 2, -PI / 2 + TAU * max(.02, S[q.id])); c.lineWidth = 3 * s; c.strokeStyle = GAS; c.stroke();
      c.beginPath(); for (const e of [-1, 1]) { c.moveTo(q.x - 3.6 * s, q.y + e * 2.6 * s); c.lineTo(q.x, q.y + e * 6.4 * s); c.lineTo(q.x + 3.6 * s, q.y + e * 2.6 * s); } c.lineWidth = 1.6 * s; c.strokeStyle = on ? '#101a19' : HUD; c.stroke();
      c.font = `400 ${max(13, 12.5 * s)}px Inter, system-ui, sans-serif`; c.lineWidth = 4; c.strokeStyle = 'rgba(11,17,17,.8)'; c.strokeText(q.n, q.x + q.lx, q.y + q.ly); c.fillStyle = HUD; c.fillText(q.n, q.x + q.lx, q.y + q.ly);
    }
  }
  cv.handtag = handles; requestAnimationFrame(draw); return true;
}
