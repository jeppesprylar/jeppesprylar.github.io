// Minimal mp4-fil: H.264-bild och AAC-ljud, med innehållsförteckningen först så att Instagram kan läsa den direkt.
const cat = (a) => { let n = 0; for (const x of a) n += x.length; const o = new Uint8Array(n); n = 0; for (const x of a) { o.set(x, n); n += x.length; } return o; };
const u32 = (...v) => { const o = new Uint8Array(v.length * 4), d = new DataView(o.buffer); v.forEach((x, i) => d.setUint32(i * 4, x)); return o; };
const u16 = (...v) => Uint8Array.from(v.flatMap((x) => [x >> 8 & 255, x & 255]));
const str = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const box = (t, ...p) => { const b = cat(p); return cat([u32(b.length + 8), str(t), b]); };
const MX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
const desc = (tag, b) => cat([Uint8Array.of(tag, 0x80, 0x80, 0x80, b.length), b]);
const rle = (a) => { const r = []; for (const x of a) { const l = r[r.length - 1]; if (l && l[1] === x) l[0]++; else r.push([1, x]); } return r; };

// spår: { video, scale, width, height, config, rate, samples: [{ data, dur, key }] }
export function mux(tracks) {
  tracks = tracks.filter((t) => t.samples.length);
  const order = [];
  for (const t of tracks) { t.chunks = []; let c = null, at = 0; for (const s of t.samples) { if (!c || at - c.at >= t.scale / 2) t.chunks.push(c = { at, time: at / t.scale, s: [], size: 0 }); c.s.push(s.data); c.size += s.data.length; at += s.dur; } t.total = at; order.push(...t.chunks); }
  order.sort((a, b) => a.time - b.time);
  const movie = Math.max(...tracks.map((t) => Math.round((t.total / t.scale) * 1000)));
  const ftyp = box('ftyp', str('isom'), u32(0x200), str('isomiso2avc1mp41'));
  const moov = (base) => {
    let p = base; for (const c of order) { c.pos = p; p += c.size; }
    return box('moov', box('mvhd', u32(0, 0, 0, 1000, movie, 0x10000, 0x01000000, 0, 0), MX, u32(0, 0, 0, 0, 0, 0, tracks.length + 1)), ...tracks.map((t, i) => {
      const entry = t.video
        ? box('avc1', new Uint8Array(6), u16(1), new Uint8Array(16), u16(t.width, t.height), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), box('avcC', t.config), box('colr', str('nclx'), u16(1, 1, 1), Uint8Array.of(0)))
        : box('mp4a', new Uint8Array(6), u16(1), u32(0, 0), u16(2, 16, 0, 0), u32(t.rate * 65536), box('esds', u32(0), desc(3, cat([u16(i + 1), Uint8Array.of(0), desc(4, cat([Uint8Array.of(0x40, 0x15, 0, 0, 0), u32(192000, 192000), desc(5, t.config)])), desc(6, Uint8Array.of(2))]))));
      const stts = rle(t.samples.map((s) => s.dur)), keys = t.samples.flatMap((s, k) => (s.key ? [k + 1] : []));
      const sc = []; t.chunks.forEach((c, k) => { if (!sc.length || sc[sc.length - 1][1] !== c.s.length) sc.push([k + 1, c.s.length, 1]); });
      return box('trak', box('tkhd', u32(3, 0, 0, i + 1, 0, Math.round((t.total / t.scale) * 1000), 0, 0, 0, t.video ? 0 : 0x01000000), MX, u32((t.width || 0) * 65536, (t.height || 0) * 65536)),
        box('mdia', box('mdhd', u32(0, 0, 0, t.scale, t.total), u16(0x55c4, 0)), box('hdlr', u32(0, 0), str(t.video ? 'vide' : 'soun'), u32(0, 0, 0), str('ChattaretMAX\0')),
          box('minf', t.video ? box('vmhd', u32(1, 0, 0)) : box('smhd', u32(0, 0)), box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))),
            box('stbl', box('stsd', u32(0, 1), entry), box('stts', u32(0, stts.length, ...stts.flat())), t.video ? box('stss', u32(0, keys.length, ...keys)) : new Uint8Array(0), box('stsc', u32(0, sc.length, ...sc.flat())), box('stsz', u32(0, 0, t.samples.length, ...t.samples.map((s) => s.data.length))), box('stco', u32(0, t.chunks.length, ...t.chunks.map((c) => c.pos)))))));
    }));
  };
  const head = ftyp.length + moov(0).length + 8, size = order.reduce((a, c) => a + c.size, 0);
  return new Blob([ftyp, moov(head), u32(size + 8), str('mdat'), ...order.flatMap((c) => c.s)], { type: 'video/mp4' });
}
