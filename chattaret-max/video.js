import { W, H, draw, length } from './scenes.js?v=5';
import { mux } from './mp4.js?v=5';
const FPS = 30;
const bytes = (c) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); return b; };
const u8 = (d) => (ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength).slice() : new Uint8Array(d));
async function pickVideo(big) {
  if (!window.VideoEncoder) return null;
  for (const [w, h, br] of [...(big ? [[W * 2, H * 2, 32e6]] : []), [W, H, 9e6], [720, 1280, 5e6]]) for (const codec of w > W ? ['avc1.640034', 'avc1.640033'] : ['avc1.640028', 'avc1.4d0028', 'avc1.420028']) {
    const cfg = { codec, width: w, height: h, bitrate: br, framerate: FPS, latencyMode: 'realtime', avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch { /* prova nästa */ }
  }
  return null;
}
const AAC = { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 };
const hasAac = async () => { try { return !!window.AudioEncoder && (await AudioEncoder.isConfigSupported(AAC)).supported; } catch { return false; } };
const drained = (enc, max) => (enc.encodeQueueSize <= max ? null : new Promise((r) => { const go = () => { if (enc.encodeQueueSize <= max) { clearInterval(iv); enc.removeEventListener('dequeue', go); r(); } }, iv = setInterval(go, 60); enc.addEventListener('dequeue', go); }));
const stop = (s) => { if (s?.aborted) throw new DOMException('avbruten', 'AbortError'); };

export const can4k = async () => (await pickVideo(true))?.width > W;
export async function make(P, D, music, onStep, signal, big = false) {
  const v = await pickVideo(big);
  if (v && (!music || (await hasAac()))) try { return await encode(v, P, D, music, onStep, signal); } catch (e) { if (e.name === 'AbortError') throw e; console.warn(e); if (big) return make(P, D, music, onStep, signal); }
  return record(P, D, music, onStep, signal);
}
async function encode(cfg, P, D, music, onStep, signal) {
  const len = length(P), n = Math.round(len * FPS); let err = null;
  const V = { video: true, scale: FPS * 1000, width: cfg.width, height: cfg.height, samples: [] }, A = { scale: 48000, rate: 48000, samples: [] };
  const cv = document.createElement('canvas'); cv.width = cfg.width; cv.height = cfg.height; const g = cv.getContext('2d', { alpha: false });
  const ve = new VideoEncoder({ error: (e) => (err = e), output: (c, m) => { if (m?.decoderConfig?.description) V.config = u8(m.decoderConfig.description); V.samples.push({ data: bytes(c), dur: 1000, key: c.type === 'key' }); } });
  let ae = null;
  try {
    ve.configure(cfg);
    for (let i = 0; i < n; i++) {
      stop(signal); if (err) throw err;
      draw(g, P, D, i / FPS); const fr = new VideoFrame(cv, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      ve.encode(fr, { keyFrame: i % (FPS * 2) === 0 }); fr.close();
      await drained(ve, 6); if (i % 10 === 0) { onStep((i / n) * 0.95); await new Promise((r) => setTimeout(r)); }
    }
    await ve.flush(); if (err) throw err;
    if (V.samples.length !== n || !V.config) throw new Error('bildrutor saknas');
    if (music) {
      ae = new AudioEncoder({ error: (e) => (err = e), output: (c, m) => { if (m?.decoderConfig?.description) A.config = u8(m.decoderConfig.description); A.samples.push({ data: bytes(c), dur: 1024, key: true }); } });
      ae.configure(AAC); const N = 4800, l = music.getChannelData(0), r = music.getChannelData(1);
      for (let o = 0; o < l.length; o += N) { stop(signal); const k = Math.min(N, l.length - o), d = new Float32Array(k * 2); d.set(l.subarray(o, o + k)); d.set(r.subarray(o, o + k), k); const a = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round((o / 48000) * 1e6), data: d }); ae.encode(a); a.close(); await drained(ae, 20); }
      await ae.flush(); if (err) throw err; A.config ||= Uint8Array.of(0x11, 0x90);
    }
  } finally { for (const e of [ve, ae]) if (e && e.state !== 'closed') e.close(); }
  onStep(1); return { blob: mux([V, A]), ext: 'mp4', width: cfg.width };
}
// Reserv för webbläsare utan de nya verktygen: spelar upp och spelar in i realtid.
async function record(P, D, music, onStep, signal) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error('stöds-inte');
  const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  const len = length(P), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { alpha: false }); draw(g, P, D, 0);
  const ac = new AudioContext(), st = cv.captureStream(FPS); let src = null;
  if (music) { const dst = ac.createMediaStreamDestination(); src = ac.createBufferSource(); src.buffer = music; src.connect(dst); st.addTrack(dst.stream.getAudioTracks()[0]); }
  await ac.resume(); const mr = new MediaRecorder(st, { ...(type && { mimeType: type }), videoBitsPerSecond: 8e6 }), parts = []; mr.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = new Promise((r) => (mr.onstop = r)); mr.start(1000); const t0 = ac.currentTime + 0.05; src?.start(t0);
  try { await new Promise((res, rej) => { const f = () => { if (signal?.aborted) return rej(new DOMException('avbruten', 'AbortError')); const t = ac.currentTime - t0; draw(g, P, D, cl(t, len)); onStep(Math.min(1, t / len)); t < len ? requestAnimationFrame(f) : res(); }; f(); }); } finally { mr.stop(); await done; st.getTracks().forEach((t) => t.stop()); ac.close(); }
  const mime = mr.mimeType || type || 'video/webm'; return { blob: new Blob(parts, { type: mime.split(';')[0] }), ext: /mp4/.test(mime) ? 'mp4' : 'webm', width: W };
}
const cl = (t, len) => Math.max(0, Math.min(len - 0.001, t));
