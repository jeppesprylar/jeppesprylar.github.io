// Läser enstaka filer ur en zip utan att ladda hela i minnet: Instagrams export kan vara flera gigabyte.
const buf = async (blob, a, b) => new DataView(await blob.slice(a, b).arrayBuffer());
const big = (v, o) => Number(v.getBigUint64(o, true));

export async function listZip(blob) {
  const tailAt = Math.max(0, blob.size - 65557);
  const tail = await buf(blob, tailAt, blob.size);
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('trasig-zip');
  let count = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), at = tail.getUint32(e + 16, true);
  if (count === 0xffff || size === 0xffffffff || at === 0xffffffff) {
    const loc = await buf(blob, tailAt + e - 20, tailAt + e);
    if (loc.getUint32(0, true) !== 0x07064b50) throw new Error('trasig-zip');
    const p = big(loc, 8), z = await buf(blob, p, p + 56);
    if (z.getUint32(0, true) !== 0x06064b50) throw new Error('trasig-zip');
    count = big(z, 32); size = big(z, 40); at = big(z, 48);
  }
  if (at + size > blob.size) throw new Error('trasig-zip');
  const d = await buf(blob, at, at + size), out = [], dec = new TextDecoder();
  for (let o = 0, i = 0; i < count && o + 46 <= d.byteLength && d.getUint32(o, true) === 0x02014b50; i++) {
    const n = d.getUint16(o + 28, true), x = d.getUint16(o + 30, true), c = d.getUint16(o + 32, true);
    const f = { name: dec.decode(new Uint8Array(d.buffer, o + 46, n)), locked: !!(d.getUint16(o + 8, true) & 1), method: d.getUint16(o + 10, true), csize: d.getUint32(o + 20, true), size: d.getUint32(o + 24, true), at: d.getUint32(o + 42, true) };
    for (let q = o + 46 + n, end = q + x; q + 4 <= end;) {
      const id = d.getUint16(q, true), len = d.getUint16(q + 2, true);
      if (id === 1) {
        let r = q + 4;
        if (f.size === 0xffffffff) { f.size = big(d, r); r += 8; }
        if (f.csize === 0xffffffff) { f.csize = big(d, r); r += 8; }
        if (f.at === 0xffffffff) f.at = big(d, r);
      }
      q += 4 + len;
    }
    f.text = async () => (await readEntry(blob, f)).text(); f.bytes = async () => new Uint8Array(await (await readEntry(blob, f)).arrayBuffer());
    out.push(f);
    o += 46 + n + x + c;
  }
  return out;
}

async function readEntry(blob, f) {
  if (f.locked) throw new Error('låst-zip');
  const h = await buf(blob, f.at, f.at + 30);
  if (h.getUint32(0, true) !== 0x04034b50) throw new Error('trasig-zip');
  const s = f.at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
  const raw = blob.slice(s, s + f.csize);
  if (f.method === 0) return raw;
  if (f.method !== 8) throw new Error('trasig-zip');
  return new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw')));
}
