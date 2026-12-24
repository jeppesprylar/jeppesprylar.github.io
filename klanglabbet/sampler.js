/**
 * Klanglabbet — 12-Pad Sample & Soundboard Studio
 * Records short mobile sounds straight into pads with Pitch, Reverse,
 * Trim, Low-Pass Filter, Delay & Reverb sends, and IndexedDB persistence.
 */

(function () {
  const PAD_COUNT = 12;
  const MAX_REC_MS = 6000;
  const DB_NAME = 'klanglabbet-samples-v1';
  const STORE_NAME = 'pads';

  const $ = (id) => document.getElementById(id);
  const gridEl = $('samplerGrid');
  if (!gridEl) return;

  let selectedPad = 0;
  let recArmed = false;
  let recordingPad = -1;
  let mediaRecorder = null;
  let recChunks = [];
  let recStream = null;
  let recTimer = null;
  let db = null;

  const activeSources = new Map();

  const defaultPad = (i) => ({
    id: i,
    name: `Pad ${i + 1}`,
    pitch: 0,         // semitones -12..12
    filter: 18000,    // Hz
    delay: 0,         // 0..1
    reverb: 0.15,     // 0..1
    start: 0,         // 0..0.9
    end: 1,           // 0.1..1
    reverse: false,
    mode: 'oneshot',  // 'oneshot' | 'gate'
    buffer: null,
    revBuffer: null,
    blob: null,
  });

  const pads = Array.from({ length: PAD_COUNT }, (_, i) => defaultPad(i));

  // --- INDEXEDDB PERSISTENCE ---
  function openDB() {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const d = e.target.result;
        if (!d.objectStoreNames.contains(STORE_NAME)) {
          d.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = () => resolve(null);
    });
  }

  function savePadToDB(pad) {
    if (!db) return;
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        id: pad.id,
        name: pad.name,
        pitch: pad.pitch,
        filter: pad.filter,
        delay: pad.delay,
        reverb: pad.reverb,
        start: pad.start,
        end: pad.end,
        reverse: pad.reverse,
        mode: pad.mode,
        blob: pad.blob,
      });
    } catch (_) {}
  }

  function loadAllFromDB() {
    if (!db) return Promise.resolve();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = async () => {
        const rows = req.result || [];
        for (const r of rows) {
          const pad = pads[r.id];
          if (!pad) continue;
          Object.assign(pad, {
            name: r.name || pad.name,
            pitch: r.pitch ?? 0,
            filter: r.filter ?? 18000,
            delay: r.delay ?? 0,
            reverb: r.reverb ?? 0.15,
            start: r.start ?? 0,
            end: r.end ?? 1,
            reverse: !!r.reverse,
            mode: r.mode || 'oneshot',
            blob: r.blob || null,
          });
        }
        renderGrid();
        syncEditor();
        resolve();
      };
      req.onerror = () => resolve();
    });
  }

  function makeReversedBuffer(ctx, srcBuf) {
    const rev = ctx.createBuffer(srcBuf.numberOfChannels, srcBuf.length, srcBuf.sampleRate);
    for (let ch = 0; ch < srcBuf.numberOfChannels; ch++) {
      const src = srcBuf.getChannelData(ch);
      const dst = rev.getChannelData(ch);
      for (let i = 0; i < src.length; i++) {
        dst[i] = src[src.length - 1 - i];
      }
    }
    return rev;
  }

  async function ensureDecoded(pad) {
    const engine = window.klangEngine;
    await engine.ensureContext();
    if (!pad.buffer && pad.blob) {
      try {
        const arr = await pad.blob.arrayBuffer();
        pad.buffer = await engine.ctx.decodeAudioData(arr);
        pad.revBuffer = makeReversedBuffer(engine.ctx, pad.buffer);
      } catch (err) {
        console.warn('Could not decode pad sample:', err);
      }
    }
  }

  // --- RECORDING ---
  async function startRec(idx) {
    const engine = window.klangEngine;
    await engine.ensureContext();
    stopRec();

    try {
      recStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
    } catch (err) {
      alert('Kunde inte starta mikrofonen för inspelning.');
      return;
    }

    recordingPad = idx;
    recChunks = [];
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');

    mediaRecorder = mime ? new MediaRecorder(recStream, { mimeType: mime }) : new MediaRecorder(recStream);
    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recChunks.push(e.data);
    };
    mediaRecorder.onstop = async () => {
      const pad = pads[idx];
      const blob = new Blob(recChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
      if (blob.size > 200) {
        pad.blob = blob;
        try {
          const arr = await blob.arrayBuffer();
          pad.buffer = await engine.ctx.decodeAudioData(arr);
          pad.revBuffer = makeReversedBuffer(engine.ctx, pad.buffer);
        } catch (err) {
          console.warn('Decode failed:', err);
        }
        savePadToDB(pad);
      }
      recordingPad = -1;
      recArmed = false;
      $('samplerRecToggle').classList.remove('on');
      $('samplerRecToggle').textContent = '● SPELA IN';
      if (recStream) {
        recStream.getTracks().forEach((t) => t.stop());
        recStream = null;
      }
      renderGrid();
      syncEditor();
    };

    mediaRecorder.start();
    renderGrid();
    recTimer = setTimeout(() => stopRec(), MAX_REC_MS);
  }

  function stopRec() {
    clearTimeout(recTimer);
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
    }
  }

  // --- PLAYBACK ---
  async function triggerPad(idx) {
    const pad = pads[idx];
    selectedPad = idx;
    syncEditor();
    renderGrid();

    if (!pad.blob && !pad.buffer) return;
    const engine = window.klangEngine;
    await ensureDecoded(pad);
    const buf = pad.reverse ? pad.revBuffer : pad.buffer;
    if (!buf) return;

    stopPadVoice(idx);

    const c = engine.ctx;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.pow(2, pad.pitch / 12);

    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = pad.filter;

    const gain = c.createGain();
    gain.gain.value = 0.92;

    src.connect(lp).connect(gain);
    gain.connect(engine.musicBus);

    if (pad.delay > 0.01 && engine.delayL) {
      const ds = c.createGain();
      ds.gain.value = pad.delay * 0.7;
      gain.connect(ds).connect(engine.delayL);
    }
    if (pad.reverb > 0.01 && engine.reverbPreDelay) {
      const rs = c.createGain();
      rs.gain.value = pad.reverb * 0.65;
      gain.connect(rs).connect(engine.reverbPreDelay);
    }

    const startSec = Math.max(0, Math.min(buf.duration - 0.02, buf.duration * pad.start));
    const endSec = Math.max(startSec + 0.02, Math.min(buf.duration, buf.duration * pad.end));
    src.start(0, startSec, endSec - startSec);
    activeSources.set(idx, { src, gain });

    src.onended = () => {
      if (activeSources.get(idx)?.src === src) activeSources.delete(idx);
    };

    const el = gridEl.querySelector(`.sample-pad[data-idx="${idx}"]`);
    if (el) {
      el.classList.add('hit');
      setTimeout(() => el.classList.remove('hit'), 120);
    }
  }

  function stopPadVoice(idx) {
    const v = activeSources.get(idx);
    if (!v) return;
    try {
      const c = window.klangEngine.ctx;
      v.gain.gain.setTargetAtTime(0, c.currentTime, 0.02);
      v.src.stop(c.currentTime + 0.08);
    } catch (_) {}
    activeSources.delete(idx);
  }

  // --- UI RENDER & BIND ---
  function renderGrid() {
    gridEl.innerHTML = '';
    pads.forEach((pad, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sample-pad';
      btn.dataset.idx = i;
      if (pad.blob || pad.buffer) btn.classList.add('has-sample');
      if (i === selectedPad) btn.classList.add('selected');
      if (recArmed && recordingPad === -1) btn.classList.add('armed');
      if (recordingPad === i) btn.classList.add('recording');

      const badge = recordingPad === i
        ? 'REC'
        : (pad.blob || pad.buffer ? (pad.reverse ? 'REV' : 'OK') : 'TOM');

      btn.innerHTML = `
        <div class="spad-top">
          <span>${String(i + 1).padStart(2, '0')}</span>
          <span>${badge}</span>
        </div>
        <div class="spad-name">${pad.name}</div>
      `;

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (recordingPad === i) {
          stopRec();
          return;
        }
        if (recArmed) {
          selectedPad = i;
          startRec(i);
          return;
        }
        triggerPad(i);
      });

      const release = () => {
        if (pad.mode === 'gate') stopPadVoice(i);
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointerleave', release);
      btn.addEventListener('pointercancel', release);

      gridEl.appendChild(btn);
    });
  }

  function fmtHz(hz) {
    return hz >= 1000 ? `${(hz / 1000).toFixed(1)} kHz` : `${Math.round(hz)} Hz`;
  }

  function syncEditor() {
    const pad = pads[selectedPad];
    $('selPadNum').textContent = selectedPad + 1;
    $('padNameInput').value = pad.name;
    $('padPitch').value = pad.pitch;
    $('valPadPitch').textContent = `${pad.pitch > 0 ? '+' : ''}${pad.pitch} st`;
    $('padFilter').value = pad.filter;
    $('valPadFilter').textContent = fmtHz(pad.filter);
    $('padDelay').value = Math.round(pad.delay * 100);
    $('valPadDelay').textContent = `${Math.round(pad.delay * 100)}%`;
    $('padRev').value = Math.round(pad.reverb * 100);
    $('valPadRev').textContent = `${Math.round(pad.reverb * 100)}%`;
    $('padStart').value = Math.round(pad.start * 100);
    $('valPadStart').textContent = `${Math.round(pad.start * 100)}%`;
    $('padEnd').value = Math.round(pad.end * 100);
    $('valPadEnd').textContent = `${Math.round(pad.end * 100)}%`;
    $('padReverseBtn').classList.toggle('active', pad.reverse);
    $('padModeBtn').textContent = pad.mode === 'gate' ? 'Gate' : 'One-shot';
    $('padModeBtn').classList.toggle('active', pad.mode === 'gate');

    if (pad.buffer) {
      $('padDurReadout').textContent = `${pad.buffer.duration.toFixed(2)} s`;
    } else if (pad.blob) {
      $('padDurReadout').textContent = 'SPARAD';
    } else {
      $('padDurReadout').textContent = 'TOM';
    }
  }

  function bindEditor() {
    $('samplerRecToggle').addEventListener('click', () => {
      if (recordingPad >= 0) {
        stopRec();
        return;
      }
      recArmed = !recArmed;
      $('samplerRecToggle').classList.toggle('on', recArmed);
      $('samplerRecToggle').textContent = recArmed ? 'VÄLJ PAD…' : '● SPELA IN';
      renderGrid();
    });

    $('padNameInput').addEventListener('input', (e) => {
      const pad = pads[selectedPad];
      pad.name = e.target.value || `Pad ${selectedPad + 1}`;
      savePadToDB(pad);
      renderGrid();
    });

    $('padPitch').addEventListener('input', (e) => {
      const pad = pads[selectedPad];
      pad.pitch = parseInt(e.target.value, 10);
      $('valPadPitch').textContent = `${pad.pitch > 0 ? '+' : ''}${pad.pitch} st`;
      savePadToDB(pad);
    });

    $('padFilter').addEventListener('input', (e) => {
      const pad = pads[selectedPad];
      pad.filter = parseFloat(e.target.value);
      $('valPadFilter').textContent = fmtHz(pad.filter);
      savePadToDB(pad);
    });

    $('padDelay').addEventListener('input', (e) => {
      const pad = pads[selectedPad];
      pad.delay = parseFloat(e.target.value) / 100;
      $('valPadDelay').textContent = `${Math.round(pad.delay * 100)}%`;
      savePadToDB(pad);
    });

    $('padRev').addEventListener('input', (e) => {
      const pad = pads[selectedPad];
      pad.reverb = parseFloat(e.target.value) / 100;
      $('valPadRev').textContent = `${Math.round(pad.reverb * 100)}%`;
      savePadToDB(pad);
    });

    $('padStart').addEventListener('input', (e) => {
      const pad = pads[selectedPad];
      pad.start = Math.min(parseFloat(e.target.value) / 100, pad.end - 0.05);
      $('valPadStart').textContent = `${Math.round(pad.start * 100)}%`;
      savePadToDB(pad);
    });

    $('padEnd').addEventListener('input', (e) => {
      const pad = pads[selectedPad];
      pad.end = Math.max(parseFloat(e.target.value) / 100, pad.start + 0.05);
      $('valPadEnd').textContent = `${Math.round(pad.end * 100)}%`;
      savePadToDB(pad);
    });

    $('padReverseBtn').addEventListener('click', () => {
      const pad = pads[selectedPad];
      pad.reverse = !pad.reverse;
      savePadToDB(pad);
      syncEditor();
      renderGrid();
    });

    $('padModeBtn').addEventListener('click', () => {
      const pad = pads[selectedPad];
      pad.mode = pad.mode === 'gate' ? 'oneshot' : 'gate';
      savePadToDB(pad);
      syncEditor();
    });

    $('padClearBtn').addEventListener('click', () => {
      stopPadVoice(selectedPad);
      pads[selectedPad] = defaultPad(selectedPad);
      if (db) {
        try {
          db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).delete(selectedPad);
        } catch (_) {}
      }
      renderGrid();
      syncEditor();
    });
  }

  // Boot
  renderGrid();
  syncEditor();
  bindEditor();
  openDB().then((database) => {
    db = database;
    return loadAllFromDB();
  });
})();
