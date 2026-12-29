import { num } from './data.js?v=7';
// Varje kort är en ren funktion av tiden, så förhandsvisning och färdig video blir identiska.
export const W = 1080, H = 1920, BEAT = 60 / 140, BAR = BEAT * 4;
const INK = '#17102b', TOMATO = '#ff4b2b', COBALT = '#2a3cff', LIME = '#d6ff3f', PINK = '#ff9be0', LILAC = '#c9b6ff', WHITE = '#fff', GREEN = '#0bbf72', YELLOW = '#ffc91f', NIGHT = '#0d0a2e';
const DOTS = [TOMATO, COBALT, GREEN, '#b13bff', '#ff8a00', '#e6177a', '#0095b8', '#7a5a00', '#4b4b9a', '#c22525', '#00805a', '#5d2fd6'];
const FONT = '"Baloo 2","Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif';

const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const at = (t, a, d) => cl((t - a) / d);
const out = (x) => 1 - (1 - x) ** 3;
const pop = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2);
const rnd = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const kick = (t) => Math.exp(-((t % BEAT) / BEAT) * 5);
const date = (ms, o = { day: 'numeric', month: 'long' }) => new Date(ms).toLocaleDateString('sv-SE', o);

let g;
const fill = (c) => { g.fillStyle = c; g.fillRect(-60, -60, W + 120, H + 120); };
const setFont = (s, w = 800) => { g.font = `${w} ${s}px ${FONT}`; };
function fit(str, max, size, w) { setFont(size, w); const m = g.measureText(str).width; return m > max ? (size * max) / m : size; }
// y är mitten av versalerna
function T(str, x, y, { size = 80, max = 920, color = INK, align = 'center', w = 800, k = 1, rot = 0, a = 1 } = {}) {
  if (k <= 0 || a <= 0) return 0;
  const s = fit(str, max, size, w);
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); g.globalAlpha *= a; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; setFont(s, w);
  g.fillText(str, 0, s * 0.31); g.restore();
  return s;
}
function wrap(str, max) {
  const lines = []; let l = '';
  for (let word of str.replace(/\s+/g, ' ').split(' ')) {
    while (g.measureText(word).width > max) { let n = word.length; while (n > 1 && g.measureText(word.slice(0, n)).width > max) n--; if (l) lines.push(l); l = ''; lines.push(word.slice(0, n)); word = word.slice(n); }
    const x = l ? l + ' ' + word : word;
    if (l && g.measureText(x).width > max) { lines.push(l); l = word; } else l = x;
  }
  if (l) lines.push(l);
  return lines;
}
function block(str, maxW, maxH, size, min = 34) {
  for (let s = size; ; s -= 4) { setFont(s); const l = wrap(str, maxW), whole = s <= min * 1.4 || str.split(/\s+/).every((x) => g.measureText(x).width <= maxW); if ((whole && l.length * s * 1.12 <= maxH) || s <= min) return { l: l.slice(0, Math.max(1, Math.floor(maxH / (s * 1.12)))), s, h: Math.min(l.length * s * 1.12, maxH), w: Math.max(...l.map((x) => g.measureText(x).width)) }; }
}
function lines(b, x, y, color, align = 'center') { b.l.forEach((l, i) => T(l, x, y + (i - (b.l.length - 1) / 2) * b.s * 1.12, { size: b.s, max: 2000, color, align })); }
function bubble(x, y, w, h, color, tail = 0, r = 60) {
  r = Math.min(r, h / 2, w / 2); g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
  if (tail) { const s = Math.min(60, h * 0.4), bx = tail < 0 ? x : x + w; g.beginPath(); g.moveTo(bx - tail * s * 1.5, y + h); g.quadraticCurveTo(bx - tail * s * 0.1, y + h, bx + tail * s * 0.55, y + h + s * 0.35); g.quadraticCurveTo(bx, y + h - s * 0.3, bx, y + h - s * 1.3); g.lineTo(bx - tail * s * 1.5, y + h - s * 1.3); g.fill(); }
}
const scaled = (x, y, k, f, rot = 0) => { if (k <= 0) return; g.save(); g.translate(x, y); g.rotate(rot); g.scale(k, k); f(); g.restore(); };
function avatar(D, p, x, y, r, k = 1) {
  scaled(x, y, k, () => { g.fillStyle = WHITE; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = D.color(p.id); g.beginPath(); g.arc(0, 0, r * 0.9, 0, 7); g.fill(); T([...D.name(p.id)][0]?.toUpperCase() || '?', 0, 0, { size: r * 1.15, color: WHITE, max: r * 1.4 }); });
}
const label = (s, t, color, y = 330) => { const k = pop(at(t, 0, 0.3)); setFont(64); const b = block(s, 880, 170, 72); scaled(W / 2, y, k, () => lines(b, 0, 0, color)); };

const S = {
  intro(t, D) {
    const R = D.R; fill(TOMATO);
    const av = R.people.slice(0, 14), half = Math.ceil(av.length / 2);
    av.forEach((p, i) => { const low = i >= half, n = low ? av.length - half : half, j = low ? i - half : i, gap = Math.min(190, 900 / n); avatar(D, p, W / 2 + (j - (n - 1) / 2) * gap, (low ? 1500 : 330) + Math.sin(t * 5 + i * 1.3) * 22, Math.min(80, gap * 0.45), pop(at(t, 0.15 + i * 0.07, 0.3))); });
    const b = block(D.group, 720, 420, 170, 60), h = Math.max(280, b.h + 150), w = Math.max(460, b.w + 150);
    scaled(W / 2, 730, pop(at(t, 0, 0.35)) + kick(t) * 0.02, () => { bubble(-w / 2, -h / 2, w, h, WHITE, -1, 110); lines(b, 0, 0, INK); }, -0.04);
    [...String(R.year)].forEach((c, i) => T(c, W / 2 + (i - 1.5) * 205, 1130 - 120 * Math.exp(-at(t, BEAT * (i + 2) / 1, 0.6) * 6) + 0, { size: 400, color: LIME, k: pop(at(t, BEAT * (2 + i * 0.5), 0.25)), rot: (rnd(i) - 0.5) * 0.16 }));
    T('Året i chatten', W / 2, 1345, { size: 86, color: WHITE, k: pop(at(t, BEAT * 4, 0.3)) });
  },
  siffror(t, D) {
    const R = D.R; fill(COBALT); label('Så här mycket blev det', t, LILAC);
    T(num(Math.round(R.total * out(at(t, 0.1, BEAT * 3)))), W / 2, 580, { size: 400, max: 940, color: WHITE, k: 1 + kick(t) * 0.025 });
    T(R.total === 1 ? 'meddelande' : 'meddelanden', W / 2, 790, { size: 104, color: WHITE });
    const many = R.reels >= R.shares * 0.7;
    const L = [[R.photos + R.videos, 'bilder och videor', LIME], [R.media, 'bilder och annat', LIME], [R.wa ? R.words : 0, 'ord', WHITE], [R.voice, 'röstmeddelanden', PINK], [R.shares, many ? 'delade reels' : 'delade inlägg', YELLOW], [R.reactions, 'reaktioner', WHITE]].filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 3);
    L.forEach(([n, s, c], i) => {
      const y = 940 + i * 165, side = i % 2 ? 1 : -1, str = num(n) + ' ' + s; setFont(68); const w = Math.min(860, g.measureText(str).width + 100), x = side < 0 ? 90 : W - 90 - w;
      scaled(side < 0 ? x : x + w, y + 130, pop(at(t, BEAT * (2 + i), 0.28)), () => { bubble(side < 0 ? 0 : -w, -130, w, 130, c, side, 60); T(str, (side < 0 ? w : -w) / 2, -65, { size: 68, max: w - 80 }); });
    });
    const d = Math.round(R.total / Math.max(1, R.activeDays));
    T(d > 1 ? `Runt ${num(d)} om dagen när ni väl är igång` : 'Kvalitet före kvantitet', W / 2, 1490, { size: 58, color: WHITE, k: pop(at(t, BEAT * 5.5, 0.3)) });
  },
  topplista(t, D) {
    const R = D.R, P = R.people.filter((p) => p.n).slice(0, 3); fill(LIME); label('Vem kan inte hålla tyst?', t, INK, 300);
    const pos = [[540, 0], [220, 1], [860, 2]], max = P[0]?.n || 1;
    P.forEach((p, i) => {
      const x = pos[i][0], k = out(at(t, BEAT * [3, 1.5, 0.5][i], 0.4)), h = (250 + 400 * (p.n / max)) * k, y = 1390 - h, c = [TOMATO, COBALT, PINK][i];
      if (k <= 0) return;
      bubble(x - 145, y, 290, h, c, 0, 54);
      if (h > 200) { T(String(i + 1), x, y + 105, { size: 170, color: i === 2 ? INK : WHITE }); T(num(p.n), x, 1330, { size: 70, max: 250, color: i === 2 ? INK : WHITE }); }
      avatar(D, p, x, y - 175, i ? 74 : 92, pop(k) * (1 + (i ? 0 : kick(t) * 0.06)));
      T(D.name(p.id), x, y - 52, { size: 72, max: 300, a: k });
      if (!i) scaled(x, y - 300, pop(at(t, BEAT * 4, 0.3)), () => { g.fillStyle = YELLOW; g.strokeStyle = INK; g.lineWidth = 8; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-75, 30); g.lineTo(-88, -55); g.lineTo(-38, -15); g.lineTo(0, -80); g.lineTo(38, -15); g.lineTo(88, -55); g.lineTo(75, 30); g.closePath(); g.fill(); g.stroke(); }, Math.sin(t * 8) * 0.07);
    });
    R.people.filter((p) => p.n).slice(3, 6).forEach((p, i, a) => T(`${i + 4}. ${D.name(p.id)}`, W / 2 + (i - (a.length - 1) / 2) * 310, 1480, { size: 56, max: 290, k: pop(at(t, BEAT * (5 + i * 0.5), 0.25)) }));
  },
  natt(t, D) {
    const p = D.R.night; fill(NIGHT);
    for (let i = 0; i < 70; i++) { g.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 2 + i)); g.fillStyle = WHITE; const s = 3 + rnd(i) * 6; g.beginPath(); g.arc(rnd(i + 99) * W, rnd(i + 300) * H, s, 0, 7); g.fill(); } g.globalAlpha = 1;
    label('Sover aldrig', t, LILAC, 310);
    const cx = W / 2, cy = 780, mx = Math.max(...p.hours, 1);
    p.hours.forEach((n, h) => { const a = (h / 24) * 6.2832 - 1.5708 + 0.13, k = out(at(t, 0.1 + h * 0.04, 0.35)), l = 12 + 150 * (n / mx) * k; g.save(); g.translate(cx, cy); g.rotate(a); g.fillStyle = h < 5 ? YELLOW : '#4a42a8'; g.beginPath(); g.roundRect(225, -20, l, 40, 20); g.fill(); g.restore(); });
    g.fillStyle = YELLOW; g.beginPath(); g.arc(cx, cy, 195, 0, 7); g.fill();
    const blink = t % 1.6 < 0.12 ? 0.08 : 1;
    for (const s of [-1, 1]) { g.fillStyle = WHITE; g.beginPath(); g.ellipse(cx + s * 72, cy - 10, 66, 66 * blink, 0, 0, 7); g.fill(); g.fillStyle = INK; g.beginPath(); g.ellipse(cx + s * 72 + Math.sin(t * 3) * 22, cy - 10, 30, 30 * blink, 0, 0, 7); g.fill(); }
    g.fillStyle = TOMATO; g.beginPath(); g.moveTo(cx - 24, cy + 62); g.lineTo(cx + 24, cy + 62); g.lineTo(cx, cy + 108); g.fill();
    T(D.name(p.id), cx, 1240, { size: 210, color: WHITE, k: pop(at(t, BEAT * 2, 0.35)) });
    T(`${num(p.night)} meddelanden`, cx, 1390, { size: 82, color: YELLOW, k: pop(at(t, BEAT * 3.5, 0.3)) }); T('mellan midnatt och fem', cx, 1485, { size: 62, color: WHITE, k: pop(at(t, BEAT * 3.5, 0.3)) });
  },
  spoke(t, D) {
    const p = D.R.ghost; fill(LILAC); label('Någon är misstänkt tyst', t, INK, 310);
    const y = 740 + Math.sin(t * 2.4) * 30, x = W / 2 + Math.sin(t * 1.3) * 50;
    g.save(); g.translate(x, y); g.scale(pop(at(t, 0.2, 0.5)), pop(at(t, 0.2, 0.5))); g.fillStyle = WHITE; g.beginPath(); g.moveTo(-230, 270); g.lineTo(-230, -40); g.bezierCurveTo(-230, -340, 230, -340, 230, -40); g.lineTo(230, 270);
    for (let i = 0; i < 4; i++) { const a = 230 - i * 115; g.quadraticCurveTo(a - 29, 270 - 90 - Math.sin(t * 6 + i) * 18, a - 57, 260); g.quadraticCurveTo(a - 86, 330 + Math.sin(t * 6 + i) * 18, a - 115, 270); } g.fill();
    g.fillStyle = INK; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 80 + Math.sin(t * 1.3) * 14, -60, 32, 46, 0, 0, 7); g.fill(); } g.beginPath(); g.ellipse(Math.sin(t * 1.3) * 14, 45, 24, 30 + Math.sin(t * 5) * 8, 0, 0, 7); g.fill(); g.restore();
    const on = t > BEAT * 2 && (t > BEAT * 3 || Math.floor(t * 18) % 2);
    if (on) T(D.name(p.id), W / 2, 1190, { size: 210 });
    T(p.n ? `${num(p.n)} ${p.n === 1 ? 'meddelande' : 'meddelanden'} på hela året` : 'Noll meddelanden på hela året', W / 2, 1345, { size: 72, k: pop(at(t, BEAT * 4, 0.3)) });
    T('Vi vet att du läser det här', W / 2, 1455, { size: 62, color: '#5b3fc0', k: pop(at(t, BEAT * 6, 0.3)) });
  },
  rolig(t, D) {
    const p = D.R.funny; fill(YELLOW); g.save(); g.beginPath(); g.rect(-60, 370, W + 120, H); g.clip();
    for (let i = 0; i < 18; i++) { const k = (t * 0.55 + rnd(i)) % 1, a = rnd(i + 50) * 6.283; T('HA', W / 2 + Math.cos(a) * k * 900, 760 + Math.sin(a) * k * 1100, { size: 60 + k * 130, color: i % 2 ? TOMATO : WHITE, rot: (rnd(i + 9) - 0.5) * 0.9, a: Math.min(1, k * 4) }); }
    g.restore();
    const o = 0.55 + 0.45 * kick(t + 0.05), cx = W / 2, cy = 740 - kick(t) * 26;
    g.fillStyle = INK; g.beginPath(); g.arc(cx, cy, 332, 0, 7); g.fill(); g.fillStyle = PINK; g.beginPath(); g.arc(cx, cy, 316, 0, 7); g.fill();
    g.strokeStyle = INK; g.lineWidth = 28; g.lineCap = g.lineJoin = 'round'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 185, cy - 135); g.lineTo(cx + s * 75, cy - 80); g.lineTo(cx + s * 185, cy - 25); g.stroke(); }
    g.save(); g.fillStyle = INK; g.beginPath(); g.moveTo(cx - 180, cy + 35); g.lineTo(cx + 180, cy + 35); g.bezierCurveTo(cx + 170, cy + 35 + 290 * o, cx - 170, cy + 35 + 290 * o, cx - 180, cy + 35); g.fill(); g.clip(); g.fillStyle = TOMATO; g.beginPath(); g.ellipse(cx, cy + 60 + 215 * o, 120, 80, 0, 0, 7); g.fill(); g.fillStyle = WHITE; g.fillRect(cx - 180, cy + 30, 360, 36); g.restore();
    scaled(W / 2, 1290, pop(at(t, BEAT * 2, 0.35)), () => { bubble(-440, -165, 880, 330, INK, 1, 90); T(D.name(p.id), 0, -50, { size: 190, max: 780, color: WHITE }); T(D.R.noReact ? `fick folk att skratta ${num(p.laughs)} gånger` : `fick ${num(p.laughs)} skrattreaktioner`, 0, 95, { size: 66, max: 780, color: YELLOW }); });
    label('Roligast i gruppen', t, INK, 290);
  },
  reels(t, D) {
    const r = D.R.reeler; fill('#7a2bff'); label(`Har delat flest ${r.word}`, t, WHITE, 300);
    const C = [YELLOW, PINK, LIME, TOMATO, WHITE, GREEN], k = pop(at(t, 0.1, 0.35)), b = t / BEAT, s = Math.floor(b) + out(cl((b % 1) / 0.55));
    scaled(W / 2, 755, k, () => {
      g.fillStyle = INK; g.beginPath(); g.roundRect(-215, -350, 430, 700, 64); g.fill(); g.save(); g.beginPath(); g.roundRect(-191, -326, 382, 652, 44); g.clip();
      for (let i = Math.floor(s) - 1; i < s + 2; i++) { const y = (i - s) * 652; g.fillStyle = C[((i % 6) + 6) % 6]; g.fillRect(-191, y - 326, 382, 653); g.fillStyle = INK; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-48, y - 70); g.lineTo(72, y); g.lineTo(-48, y + 70); g.closePath(); g.fill(); g.beginPath(); g.roundRect(-160, y + 230, 190, 24, 12); g.roundRect(-160, y + 270, 120, 24, 12); g.fill(); }
      g.restore();
    }, Math.sin(t * 3) * 0.035);
    T(D.name(r.p.id), W / 2, 1225, { size: 190, color: WHITE, k: pop(at(t, BEAT * 2, 0.35)) });
    T(`${num(Math.round(r.n * out(at(t, BEAT * 3, BEAT * 3))))} ${r.word}`, W / 2, 1365, { size: 108, color: LIME, k: pop(at(t, BEAT * 3, 0.3)) });
    const q = Math.round((100 * r.n) / r.all);
    T(q >= 40 ? `Det är ${q} % av alla i gruppen` : r.second ? `Tvåa: ${D.name(r.second.id)} med ${num(r.second.n)}` : 'Ingen annan var ens nära', W / 2, 1480, { size: 60, color: WHITE, k: pop(at(t, BEAT * 6, 0.3)) });
  },
  meddelande(t, D) {
    const m = D.best(); fill(PINK); label('Årets meddelande', t, INK, 330);
    const b = block(m.text, 780, 660, 104, 40), h = Math.max(190, b.h + 110), w = Math.min(920, Math.max(420, b.w + 130)), y = 830 - h / 2, open = BEAT * 2;
    if (t < open) scaled(80, 930, pop(at(t, 0.15, 0.25)), () => { bubble(0, -160, 330, 160, WHITE, -1, 80); for (let i = 0; i < 3; i++) { g.fillStyle = '#9a8fb5'; g.beginPath(); g.arc(90 + i * 75, -80 - Math.max(0, Math.sin(t * 14 - i)) * 24, 24, 0, 7); g.fill(); } });
    else {
      scaled(80, y + h, pop(at(t, open, 0.3)), () => { bubble(0, -h, w, h, WHITE, -1, 80); lines(b, 65, -h / 2, INK, 'left'); });
      m.e.forEach(([e], i) => scaled(Math.min(80 + w, 960) - 70 - i * 120, y + h + 25, pop(at(t, BEAT * (4 + i * 0.5), 0.25)) * (1 + kick(t) * 0.05), () => { g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 66, 0, 7); g.fill(); T(e, 0, 3, { size: 78 }); }));
      const p = { id: m.by }; avatar(D, p, 160, 1330, 80, pop(at(t, BEAT * 3, 0.3)));
      T(D.name(m.by), 270, 1290, { size: 96, align: 'left', max: 720, k: pop(at(t, BEAT * 3, 0.3)) }); T(`${date(m.t)} · ${m.laughed ? `fick ${m.n} att skratta` : m.n + ' reaktioner'}`, 270, 1385, { size: 58, align: 'left', max: 720, k: pop(at(t, BEAT * 3, 0.3)) });
    }
  },
  ord(t, D) {
    const w = D.words().slice(0, 6); fill(GREEN); label('Orden ni tjatar om', t, WHITE, 300);
    const C = [INK, LIME, WHITE, PINK, YELLOW, LILAC], sz = [170, 140, 120, 104, 92, 84]; let y = 430;
    w.forEach((x, i) => { const s = fit(x.w, 640, sz[i]), side = i % 2 ? 1 : -1; setFont(s); const a = g.measureText(x.w).width, bw = a + 90, h = sz[i] * 1.25, bx = side < 0 ? 80 : W - 80 - bw; const n = num(x.c) + ' ggr';
      scaled(side < 0 ? bx : bx + bw, y + h, pop(at(t, BEAT * (0.5 + i * 0.75), 0.28)), () => { bubble(side < 0 ? 0 : -bw, -h, bw, h, C[i], side, 60); T(x.w, side * -bw / 2, -h / 2, { size: s, max: 2000, color: i ? INK : WHITE }); T(n, -side * (bw + 30), -h / 2, { size: 50, color: WHITE, align: side < 0 ? 'left' : 'right', max: 230 }); }); y += h + 34; });
  },
  uttryck(t, D) {
    const L = D.sayings().slice(0, 4), C = [INK, WHITE, YELLOW, TOMATO], n = L.length; fill(LILAC); label('Gruppens egna uttryck', t, INK, 300);
    const step = Math.min(330, 1100 / Math.max(1, n)), y0 = 960 - (step * n) / 2, room = step - 84;
    L.forEach((x, i) => { const side = i % 2 ? 1 : -1, y = y0 + i * step, b = block('”' + x.w[0].toUpperCase() + x.w.slice(1) + '”', 800, room - 36, [112, 100, 94, 88][i], 44), w = b.w + 110, h = Math.min(room, Math.max(130, b.h + 56)), k = pop(at(t, BEAT * (0.5 + i * 1.25), 0.3));
      scaled(side < 0 ? 80 : W - 80, y + h, k * (1 + kick(t) * 0.012), () => { bubble(side < 0 ? 0 : -w, -h, w, h, C[i], side, 70); lines(b, (-side * w) / 2, -h / 2, i % 3 ? INK : WHITE); });
      T(`${num(x.c)} gånger, mest ${D.name(x.by)}`, side < 0 ? 110 : W - 110, y + h + 48, { size: 50, max: 800, align: side < 0 ? 'left' : 'right', a: at(t, BEAT * (1 + i * 1.25), 0.25) }); });
  },
  emoji(t, D) {
    const r = D.R.emojier, cx = W / 2, cy = 715, L = r.top.length > 1 ? r.top.slice(1) : r.top, n = 8; fill(TOMATO); label('Använde mest emojis', t, WHITE, 290);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 + t * 0.7; T(L[i % L.length], cx + Math.cos(a) * 385, cy + Math.sin(a) * 325, { size: 105, k: pop(at(t, BEAT * (0.5 + i * 0.25), 0.25)), rot: Math.sin(t * 4 + i) * 0.2 }); }
    scaled(cx, cy, pop(at(t, 0.1, 0.35)) * (1 + kick(t) * 0.05), () => { g.fillStyle = YELLOW; g.beginPath(); g.arc(0, 0, 225, 0, 7); g.fill(); T(r.top[0], 0, 0, { size: 270 }); }, Math.sin(t * 3) * 0.08);
    T(D.name(r.p.id), cx, 1180, { size: 180, color: WHITE, k: pop(at(t, BEAT * 2, 0.35)) });
    T(`${num(Math.round(r.n * out(at(t, BEAT * 3, BEAT * 3))))} emojis`, cx, 1310, { size: 100, color: YELLOW, k: pop(at(t, BEAT * 3, 0.3)) });
    if (r.second) T(`Tvåa: ${D.name(r.second.id)} med ${num(r.second.emoji)}`, cx, 1405, { size: 54, color: WHITE, k: pop(at(t, BEAT * 5, 0.3)) });
    const e = D.R.emoji.slice(0, 4), k = pop(at(t, BEAT * 6.5, 0.3)); T('Gruppens favoriter', 130, 1500, { size: 54, color: WHITE, align: 'left', max: 470, k }); e.forEach(([x], i) => T(x, 660 + i * 100, 1500, { size: 78, k }));
  },
  par(t, D) {
    const r = D.R.pair, cx = W / 2, y = 760; fill(PINK); label('Kan inte sluta prata med varandra', t, INK, 300);
    const near = out(at(t, 0.1, BEAT * 2)), sway = Math.sin(t * 3) * 14; [[r.a, -1], [r.b, 1]].forEach(([id, s]) => { avatar(D, { id }, cx + s * (520 - 330 * near) + sway, y + 120, 165, 1); });
    for (let i = 0; i < 6; i++) { const k = ((t / BEAT) * 0.5 + i / 6) % 1, s = i % 2 ? 1 : -1; if (t < BEAT * 2) break; scaled(cx + s * (60 + k * 200), y - 90 - k * 210, Math.sin(k * 3.14) * 1.1, () => { bubble(-62, -44, 124, 88, i % 2 ? COBALT : WHITE, s, 40); for (let j = -1; j < 2; j++) { g.fillStyle = i % 2 ? WHITE : INK; g.beginPath(); g.arc(j * 28, 0, 9, 0, 7); g.fill(); } }); }
    T(`${D.name(r.a)} och ${D.name(r.b)}`, cx, 1195, { size: 150, max: 940, k: pop(at(t, BEAT * 2, 0.35)) });
    T(`svarade varandra ${num(Math.round(r.n * out(at(t, BEAT * 3, BEAT * 3))))} gånger`, cx, 1335, { size: 74, k: pop(at(t, BEAT * 3, 0.3)) });
    if (r.second) T(`Tvåa: ${D.name(r.second.a)} och ${D.name(r.second.b)}, ${num(r.second.n)}`, cx, 1460, { size: 54, color: '#8a1f6a', k: pop(at(t, BEAT * 5.5, 0.3)) });
  },
  jobb(t, D) {
    const r = D.R.work, cx = W / 2, cy = 740; fill(LIME); label('Borde ha gjort något annat', t, INK, 300);
    scaled(cx, cy, pop(at(t, 0.1, 0.35)) * (1 + kick(t) * 0.015), () => { g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 330, 0, 7); g.fill(); g.fillStyle = WHITE; g.beginPath(); g.arc(0, 0, 304, 0, 7); g.fill();
      g.fillStyle = PINK; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 304, 1.5 * Math.PI, 1.5 * Math.PI + 4 / 12 * 6.2832); g.closePath(); g.fill(); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 304, Math.PI, 1.5 * Math.PI); g.closePath(); g.fill();
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; T(String(i || 12), Math.sin(a) * 245, -Math.cos(a) * 245, { size: 62 }); }
      const v = 9 + ((t / BEAT) * 0.9) % 7, hand = (a, l, w, c) => { g.save(); g.rotate(a); g.fillStyle = c; g.beginPath(); g.roundRect(-w / 2, -l, w, l + 24, w / 2); g.fill(); g.restore(); }; hand((v / 12) * 6.2832, 140, 26, INK); hand((v % 1) * 6.2832, 205, 16, TOMATO); g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 24, 0, 7); g.fill(); });
    T(D.name(r.p.id), cx, 1205, { size: 200, k: pop(at(t, BEAT * 2, 0.35)) }); T(`${r.pct} % på arbetstid`, cx, 1350, { size: 92, k: pop(at(t, BEAT * 3, 0.3)) }); T(`${num(r.n)} meddelanden vardagar nio till fyra`, cx, 1450, { size: 60, k: pop(at(t, BEAT * 4, 0.3)) });
  },
  sen(t, D) {
    const r = D.R.late, cx = W / 2; fill(COBALT); label('”Jag är strax där”', t, WHITE, 310);
    g.fillStyle = '#1b2ac8'; g.fillRect(-60, 830, W + 120, 180); for (let i = 0; i < 9; i++) { g.fillStyle = WHITE; g.fillRect(((i * 170 - t * 700) % 1530 + 1530) % 1530 - 170, 912, 90, 14); }
    const x = cx + Math.sin(t * 2) * 60, y = 850 - Math.abs(Math.sin(t * 9)) * 24; for (let i = 0; i < 3; i++) { g.fillStyle = LILAC; const k = (t * 2 + i / 3) % 1; g.globalAlpha = 1 - k; g.beginPath(); g.arc(x - 170 - k * 220, 900 - k * 40, 20 + k * 34, 0, 7); g.fill(); } g.globalAlpha = 1;
    avatar(D, r.p, x, y - 150, 150, pop(at(t, 0.1, 0.35))); g.strokeStyle = WHITE; g.lineCap = 'round'; g.lineWidth = 34; for (const s of [0, 1]) { const a = Math.sin(t * 18 + s * 3.14) * 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * 110, y + Math.cos(a) * 110); g.stroke(); }
    T(D.name(r.p.id), cx, 1180, { size: 200, color: WHITE, k: pop(at(t, BEAT * 2, 0.35)) }); T(`sen eller ”på väg” ${num(r.n)} gånger`, cx, 1325, { size: 80, color: LIME, k: pop(at(t, BEAT * 3, 0.3)) });
    if (r.second) T(`Tvåa: ${D.name(r.second.id)} med ${num(r.second.n)}`, cx, 1445, { size: 56, color: WHITE, k: pop(at(t, BEAT * 5.5, 0.3)) });
  },
  vagg(t, D) {
    const r = D.R.ignored, cx = W / 2; fill(TOMATO); label('Pratar med väggen', t, WHITE, 300);
    for (let i = 0; i < 6; i++) for (let j = -1; j < 5; j++) { const k = pop(at(t, 0.05 + (5 - i) * 0.06, 0.25)); if (k <= 0) continue; const x = 90 + j * 235 + (i % 2) * 117, a = Math.max(90, x), b = Math.min(990, x + 220); if (b - a > 20) { g.fillStyle = (i + j) % 3 ? '#a82412' : '#8d1a0b'; g.beginPath(); g.roundRect(a, 440 + i * 100, b - a, 86 * k, 14); g.fill(); } }
    const q = Math.floor(t / BEAT), s = pop(at(t % (BEAT * 2), 0, 0.25)); scaled(cx, 790, t > BEAT ? s : 0, () => { bubble(-210, -105, 420, 210, WHITE, -1, 90); T(['Hallå?', 'Nån?', 'Ser ni det här?', 'Jaha', 'Ok då'][Math.floor(q / 2) % 5], 0, 0, { size: 92, max: 360 }); }, 0.03);
    T(D.name(r.p.id), cx, 1190, { size: 200, color: WHITE, k: pop(at(t, BEAT * 2, 0.35)) }); T(`${num(r.n)} frågor utan svar`, cx, 1335, { size: 96, color: YELLOW, k: pop(at(t, BEAT * 3, 0.3)) }); T('på minst tre timmar', cx, 1435, { size: 60, color: WHITE, k: pop(at(t, BEAT * 4, 0.3)) });
  },
  anger(t, D) {
    const r = D.R.regret, cx = W / 2; fill('#0095b8'); label('Tog tillbaka det sagda', t, WHITE, 300);
    for (let i = 0; i < 4; i++) { const k = cl((t - BEAT * (0.5 + i * 1.5)) / (BEAT * 2.2)); if (k <= 0) continue; const y = 500 + i * 160, s = i % 2 ? 1 : -1, gone = out(at(k, 0.55, 0.45)); scaled(s < 0 ? 110 : W - 110, y + 60, pop(Math.min(1, k * 5)), () => { const w = [560, 430, 620, 380][i]; bubble(s < 0 ? 0 : -w, -120, w, 120, gone > 0.5 ? '#66bfd1' : WHITE, s, 56); if (gone < 1) { g.fillStyle = '#0095b8'; g.beginPath(); g.roundRect((s < 0 ? 44 : -w + 44), -74, (w - 88) * (1 - gone), 28, 14); g.fill(); } if (gone > 0.6) T('Raderat', (s < 0 ? w : -w) / 2, -60, { size: 58, color: INK }); }); }
    T(D.name(r.p.id), cx, 1220, { size: 190, color: WHITE, k: pop(at(t, BEAT * 2, 0.35)) }); T(`raderade ${num(r.n)} meddelanden`, cx, 1355, { size: 86, color: YELLOW, k: pop(at(t, BEAT * 3, 0.3)) }); T('Gruppen hann säkert läsa', cx, 1460, { size: 58, color: WHITE, k: pop(at(t, BEAT * 6, 0.3)) });
  },
  dodare(t, D) {
    const p = D.R.killer; fill(INK); label('Här dog samtalet', t, WHITE, 330);
    const flat = BEAT * 4, y0 = 740, head = cl(t / (BEAT * 6)) * W;
    g.strokeStyle = t < flat ? GREEN : TOMATO; g.lineWidth = 16; g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.moveTo(-20, y0);
    for (let x = 0; x <= head; x += 6) { const tt = (x / W) * BEAT * 6, q = (tt % BEAT) / BEAT; let v = 0; if (tt < flat) v = q < 0.1 ? 0 : q < 0.2 ? -(q - 0.1) * 2600 : q < 0.35 ? -260 + (q - 0.2) * 2900 : q < 0.45 ? 175 - (q - 0.35) * 1750 : 0; g.lineTo(x, y0 + v); } g.stroke();
    g.fillStyle = WHITE; g.beginPath(); g.arc(head, y0 + 0, 20, 0, 7); if (t >= flat && t < BEAT * 6) g.fill();
    T(D.name(p.id), W / 2, 1130, { size: 220, color: TOMATO, k: pop(at(t, flat, 0.2)) });
    const k = pop(at(t, flat + BEAT * 0.8, 0.3)); T(`skrev sist ${num(p.kills)} gånger`, W / 2, 1300, { size: 84, color: WHITE, k }); T('innan det blev tyst i minst åtta timmar', W / 2, 1400, { size: 56, color: LILAC, k });
  },
  dagen(t, D) {
    const R = D.R, pk = R.peak, n = R.days.length, base = 1130, k = out(at(t, 0.1, BEAT * 3)); fill(WHITE); label('Dagen allt spårade ur', t, INK, 330);
    const mx = pk.n || 1, bw = 920 / n, hit = pop(at(t, BEAT * 3, 0.3));
    for (let i = 0; i < n; i++) { if (i === pk.i || i / n > k) continue; const h = Math.max(4, (R.days[i] / mx) * 560); g.fillStyle = COBALT; g.fillRect(80 + i * bw, base - h, bw + 0.3, h); }
    const px = 80 + pk.i * bw; g.fillStyle = TOMATO; g.fillRect(px - 9, base - 640 * hit, 18 + bw, 640 * hit);
    ['jan', 'apr', 'jul', 'okt', 'dec'].forEach((m, i) => T(m, 100 + i * 220, base + 50, { size: 44, color: '#6d6486' }));
    if (hit > 0) { const s = cl(px, 230, 850); scaled(s, 455, hit, () => { bubble(-150, -55, 300, 110, TOMATO, 0, 55); T(date(pk.date, { day: 'numeric', month: 'short' }), 0, 0, { size: 62, color: WHITE, max: 260 }); }); }
    T(num(pk.n), W / 2, 1310, { size: 240, color: TOMATO, k: hit * (1 + kick(t) * 0.03) }); T(`meddelanden på en enda ${date(pk.date, { weekday: 'long' })}`, W / 2, 1460, { size: 64, k: pop(at(t, BEAT * 4, 0.3)) });
  },
  tyst(t, D) {
    const q = D.R.gap, h = q.ms / 36e5, d = Math.floor(h / 24), big = d >= 2 ? d : Math.round(h), unit = d >= 2 ? 'dagar' : 'timmar'; fill('#e9e6f2');
    T('Och så blev det tyst', W / 2, 560, { size: 64, color: '#8b84a0', a: at(t, 0.2, 0.4) });
    const x = -100 + t * 235, y = 1240; g.strokeStyle = '#8b84a0'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, y + 72); g.lineTo(W, y + 72); g.stroke();
    scaled(x, y - Math.abs(Math.sin(t * 4)) * 40, 1, () => { bubble(-85, -65, 170, 130, WHITE, 0, 65); for (let i = -1; i < 2; i++) { g.fillStyle = '#8b84a0'; g.beginPath(); g.arc(i * 42, 0, 13, 0, 7); g.fill(); } }, t * 3.5);
    T(num(big), W / 2, 830, { size: 420, color: INK, a: at(t, BEAT * 2, 0.5) }); T(unit, W / 2, 1050, { size: 110, color: INK, a: at(t, BEAT * 2, 0.5) });
    T(`${date(q.from)} till ${date(q.to)}`, W / 2, 1410, { size: 58, color: '#5f5779', a: at(t, BEAT * 4, 0.4) }); T(`${D.name(q.broke)} klarade inte mer`, W / 2, 1495, { size: 58, color: '#5f5779', a: at(t, BEAT * 5.5, 0.4) });
  },
  final(t, D) {
    const R = D.R, all = R.people, cut = all.length > 12, L = cut ? all.slice(0, 11) : all; const C = [COBALT, TOMATO, GREEN, '#7a2bff']; fill(C[Math.floor(t / BAR) % 4]);
    T(D.group, W / 2, 275, { size: 120, color: WHITE, max: 900, k: pop(at(t, 0, 0.3)) + kick(t) * 0.02 });
    const n = L.length + (cut ? 1 : 0), step = Math.min(185, 1160 / n), y0 = 370 + (1160 - step * n) / 2;
    L.forEach((p, i) => { const y = y0 + step * i, h = step - 14, k = pop(at(t, BEAT * (0.5 + i * Math.min(0.5, 5 / n)), 0.28)), hop = t > BAR * 2 ? Math.max(0, Math.sin((t / BEAT) * 6.283 - i * 0.7)) * 9 : 0;
      scaled(W / 2, y + h / 2 - hop, k, () => { bubble(-470, -h / 2, 940, h, WHITE, 0, h / 2); avatar(D, p, -470 + h / 2, 0, h * 0.42); const x = -470 + h + 18, m = 940 - h - 70; T(D.name(p.id) + (p.sub ? ', ' + p.sub : ''), x, -h * 0.21, { size: Math.min(48, h * 0.32), align: 'left', max: m, color: '#5f5779' }); T(D.title(p.id), x, h * 0.17, { size: h * 0.46, align: 'left', max: m }); }); });
    if (cut) T(`och ${all.length - 11} till`, W / 2, y0 + step * 11.5, { size: 64, color: WHITE, k: pop(at(t, BEAT * 6, 0.3)) });
  },
};

export const CARDS = [
  { id: 'intro', name: 'Öppningen', bars: 2, mood: 'intro', ok: () => true },
  { id: 'siffror', name: 'Året i siffror', bars: 3, mood: 'full', ok: () => true },
  { id: 'topplista', name: 'Topplistan', bars: 3, mood: 'full', ok: (R) => R.total > 0 },
  { id: 'natt', name: 'Nattugglan', bars: 3, mood: 'night', ok: (R) => !!R.night },
  { id: 'spoke', name: 'Spökaren', bars: 3, mood: 'ghost', ok: (R) => !!R.ghost },
  { id: 'rolig', name: 'Roligast i gruppen', bars: 3, mood: 'full', ok: (R) => !!R.funny },
  { id: 'reels', name: 'Flest reels', bars: 3, mood: 'full', ok: (R) => !!R.reeler },
  { id: 'meddelande', name: 'Årets meddelande', bars: 3, mood: 'light', ok: (R) => R.best.length > 0 },
  { id: 'ord', name: 'Orden ni tjatar om', bars: 3, mood: 'full', ok: (R) => R.words.length > 0 },
  { id: 'uttryck', name: 'Gruppens egna uttryck', bars: 3, mood: 'light', ok: (R) => R.sayings.length > 0 },
  { id: 'par', name: 'Radarparet', bars: 3, mood: 'light', ok: (R) => !!R.pair },
  { id: 'jobb', name: 'Skriver på arbetstid', bars: 3, mood: 'full', ok: (R) => !!R.work },
  { id: 'vagg', name: 'Pratar med väggen', bars: 3, mood: 'light', ok: (R) => !!R.ignored },
  { id: 'sen', name: 'Tidsoptimisten', bars: 3, mood: 'full', ok: (R) => !!R.late },
  { id: 'emoji', name: 'Flest emojis', bars: 3, mood: 'full', ok: (R) => !!R.emojier },
  { id: 'anger', name: 'Ångerköparen', bars: 3, mood: 'full', ok: (R) => !!R.regret },
  { id: 'dodare', name: 'Konversationsdödaren', bars: 3, mood: 'flat', ok: (R) => !!R.killer },
  { id: 'dagen', name: 'Galnaste dagen', bars: 3, mood: 'full', ok: (R) => R.total > 0 },
  { id: 'tyst', name: 'Längsta tystnaden', bars: 3, mood: 'silence', ok: (R) => !!R.gap },
  { id: 'final', name: 'Allas titlar', bars: 4, mood: 'final', ok: () => true },
];
export function plan(R, off) { let s = 0; return CARDS.filter((c) => c.ok(R) && !off.has(c.id)).map((c) => { const x = { ...c, start: s, dur: c.bars * BAR }; s += x.dur; return x; }); }
export const length = (P) => (P.length ? P[P.length - 1].start + P[P.length - 1].dur : 0);
export function draw(ctx, P, D, time) {
  const c = P.findLast((x) => time >= x.start) || P[0]; if (!c) return;
  const t = cl(time - c.start, 0, c.dur - 1e-4);
  g = ctx; g.save(); g.scale(ctx.canvas.width / W, ctx.canvas.height / H); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  const z = 1 + 0.1 * (1 - out(at(t, 0, 0.2))) * (c.mood === 'silence' ? 0 : 1); // hårt klipp med en liten stöt
  g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-W / 2, -H / 2);
  S[c.id](t, D); g.restore();
}
export const colorAt = (i) => DOTS[i % DOTS.length];
