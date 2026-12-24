/**
 * Klanglabbet — UI Controller & Visualizers
 */

(function () {
  const engine = new AudioEngine();
  const NOTES = window.KLANG_NOTES;
  const SCALES = window.KLANG_SCALES;

  const $ = (id) => document.getElementById(id);

  // Studio Presets
  const PRESETS = {
    hardTune: {
      autotune: { enabled: true, retuneSpeed: 2, amount: 1.0, humanize: 0.04 },
      reverb:   { enabled: true, type: 'plate', preDelay: 0.025, damping: 5800, shimmer: 0.24, mix: 0.34 },
      delay:    { enabled: true, sync: true, division: '1/8D', timeMs: 360, feedback: 0.36, tone: 2600, mix: 0.22 },
      harmony:  { enabled: true, interval: -12, mix: 0.0, subMix: 0.14, width: 0.4 },
      tone:     { drive: 0.18, filterCutoff: 18000, filterRes: 1.0, hpCutoff: 80, flutter: 0.08, air: 3.0 },
    },
    studioRap: {
      autotune: { enabled: true, retuneSpeed: 14, amount: 0.9, humanize: 0.15 },
      reverb:   { enabled: true, type: 'room', preDelay: 0.018, damping: 4600, shimmer: 0.0, mix: 0.16 },
      delay:    { enabled: true, sync: true, division: '1/8', timeMs: 260, feedback: 0.24, tone: 2100, mix: 0.14 },
      harmony:  { enabled: true, interval: -12, mix: 0.0, subMix: 0.1, width: 0.22 },
      tone:     { drive: 0.24, filterCutoff: 17000, filterRes: 1.0, hpCutoff: 95, flutter: 0.0, air: 4.0 },
    },
    cathedral: {
      autotune: { enabled: true, retuneSpeed: 26, amount: 0.85, humanize: 0.2 },
      reverb:   { enabled: true, type: 'cathedral', preDelay: 0.045, damping: 6800, shimmer: 0.55, mix: 0.62 },
      delay:    { enabled: true, sync: true, division: '1/4', timeMs: 520, feedback: 0.42, tone: 3200, mix: 0.26 },
      harmony:  { enabled: true, interval: 7, mix: 0.16, subMix: 0.18, width: 0.55 },
      tone:     { drive: 0.1, filterCutoff: 16000, filterRes: 1.0, hpCutoff: 75, flutter: 0.16, air: 3.5 },
    },
    lofi: {
      autotune: { enabled: true, retuneSpeed: 38, amount: 0.72, humanize: 0.25 },
      reverb:   { enabled: true, type: 'plate', preDelay: 0.03, damping: 2600, shimmer: 0.08, mix: 0.42 },
      delay:    { enabled: true, sync: true, division: '1/8D', timeMs: 420, feedback: 0.48, tone: 1400, mix: 0.34 },
      harmony:  { enabled: true, interval: -12, mix: 0.0, subMix: 0.08, width: 0.48 },
      tone:     { drive: 0.44, filterCutoff: 3400, filterRes: 1.8, hpCutoff: 140, flutter: 0.62, air: -2.0 },
    },
    subChoir: {
      autotune: { enabled: true, retuneSpeed: 6, amount: 1.0, humanize: 0.05 },
      reverb:   { enabled: true, type: 'cathedral', preDelay: 0.03, damping: 2800, shimmer: 0.12, mix: 0.46 },
      delay:    { enabled: true, sync: true, division: '1/4', timeMs: 500, feedback: 0.34, tone: 1600, mix: 0.22 },
      harmony:  { enabled: true, interval: -5, mix: 0.22, subMix: 0.52, width: 0.62 },
      tone:     { drive: 0.32, filterCutoff: 7200, filterRes: 1.2, hpCutoff: 65, flutter: 0.18, air: 1.0 },
    },
    rawStudio: {
      autotune: { enabled: false, retuneSpeed: 40, amount: 0.5, humanize: 0.3 },
      reverb:   { enabled: true, type: 'room', preDelay: 0.015, damping: 5400, shimmer: 0.0, mix: 0.12 },
      delay:    { enabled: false, sync: true, division: '1/8', timeMs: 250, feedback: 0.2, tone: 2500, mix: 0.0 },
      harmony:  { enabled: false, interval: -12, mix: 0.0, subMix: 0.0, width: 0.0 },
      tone:     { drive: 0.08, filterCutoff: 18000, filterRes: 1.0, hpCutoff: 80, flutter: 0.0, air: 2.0 },
    },
    space: {
      autotune: { enabled: true, retuneSpeed: 8, amount: 0.96, humanize: 0.08 },
      reverb:   { enabled: true, type: 'space', preDelay: 0.05, damping: 7800, shimmer: 0.68, mix: 0.66 },
      delay:    { enabled: true, sync: true, division: '1/8D', timeMs: 420, feedback: 0.58, tone: 3400, mix: 0.42 },
      harmony:  { enabled: true, interval: 12, mix: 0.12, subMix: 0.2, width: 0.7 },
      tone:     { drive: 0.14, filterCutoff: 15000, filterRes: 1.2, hpCutoff: 85, flutter: 0.26, air: 4.5 },
    },
    dry: {
      autotune: { enabled: false, retuneSpeed: 50, amount: 0.0, humanize: 0.5 },
      reverb:   { enabled: false, type: 'room', preDelay: 0.01, damping: 5000, shimmer: 0.0, mix: 0.0 },
      delay:    { enabled: false, sync: true, division: '1/8', timeMs: 250, feedback: 0.0, tone: 2500, mix: 0.0 },
      harmony:  { enabled: false, interval: -12, mix: 0.0, subMix: 0.0, width: 0.0 },
      tone:     { drive: 0.0, filterCutoff: 18000, filterRes: 1.0, hpCutoff: 60, flutter: 0.0, air: 0.0 },
    },
  };

  // Drum Presets
  const DRUM_PRESETS = {
    four: {
      kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
      snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
      hat:   [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,1],
      clap:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    },
    trap: {
      kick:  [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
      snare: [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
      hat:   [1,1,1,1, 1,0,1,1, 1,1,1,0, 1,1,1,1],
      clap:  [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,1,0],
    },
    boombap: {
      kick:  [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
      snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1],
      hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
      clap:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 1,0,0,0],
    },
    lofi: {
      kick:  [1,0,0,0, 0,0,1,0, 0,0,0,0, 0,1,0,0],
      snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
      hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,0,1],
      clap:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 0,0,1,0],
    },
    clear: {
      kick:  Array(16).fill(0),
      snare: Array(16).fill(0),
      hat:   Array(16).fill(0),
      clap:  Array(16).fill(0),
    },
  };

  let currentVoice = 'pad';

  // --- POPULATE SELECTS ---
  function initSelectors() {
    const keySel = $('keySelect');
    NOTES.forEach((n, i) => {
      const opt = document.createElement('option');
      opt.value = i;
      opt.textContent = n;
      keySel.appendChild(opt);
    });
    keySel.value = engine.state.key;

    const scaleSel = $('scaleSelect');
    Object.entries(SCALES).forEach(([k, v]) => {
      const opt = document.createElement('option');
      opt.value = k;
      opt.textContent = v.name;
      scaleSel.appendChild(opt);
    });
    scaleSel.value = engine.state.scale;

    keySel.addEventListener('change', () => {
      engine.state.key = parseInt(keySel.value, 10);
      engine.applyAllParams();
      if (engine.droneActive) engine.startDroneVoices();
      renderScalePills();
      renderChordPads();
    });

    scaleSel.addEventListener('change', () => {
      engine.state.scale = scaleSel.value;
      engine.applyAllParams();
      if (engine.droneActive) engine.startDroneVoices();
      renderScalePills();
      renderChordPads();
    });

    const bpmRange = $('bpmRange');
    bpmRange.addEventListener('input', () => {
      engine.state.bpm = parseInt(bpmRange.value, 10);
      $('bpmVal').textContent = engine.state.bpm;
      engine.applyAllParams();
    });
  }

  function renderScalePills(activeTargetPitchClass = -1) {
    const container = $('scalePills');
    const sc = SCALES[engine.state.scale] || SCALES.minor;
    const key = engine.state.key;
    const inScaleSet = new Set(sc.intervals.map((iv) => (key + iv) % 12));

    container.innerHTML = '';
    NOTES.forEach((name, idx) => {
      const span = document.createElement('span');
      span.className = 'scale-pill';
      if (inScaleSet.has(idx)) span.classList.add('in-scale');
      if (idx === activeTargetPitchClass) span.classList.add('hit');
      span.textContent = name;
      container.appendChild(span);
    });
  }

  // --- TRANSPORT CONTROLS ---
  function initTransport() {
    const micBtn = $('micBtn');
    const statusLabel = $('statusLabel');

    micBtn.addEventListener('click', async () => {
      try {
        const on = await engine.toggleMic();
        micBtn.classList.toggle('active', on);
        $('micBtnLabel').textContent = on ? 'MICK PÅ' : 'MICK AV';
        statusLabel.textContent = on ? 'LIVE · HÖRLURAR REK.' : 'STANDBY · HÖRLURAR REK.';
        statusLabel.classList.toggle('live', on);
      } catch (err) {
        statusLabel.textContent = 'MIKROFON NEKAD';
        alert('Kunde inte starta mikrofonen. Kontrollera att webbläsaren har tillåtelse att använda mikrofonen.');
      }
    });

    const muteBtn = $('muteBtn');
    muteBtn.addEventListener('click', () => {
      const next = !engine.muted;
      engine.setMuted(next);
      muteBtn.classList.toggle('muted', next);
      muteBtn.querySelector('.btn-txt').textContent = next ? 'MUTE' : 'MON';
    });

    const recBtn = $('recTakeBtn');
    recBtn.addEventListener('click', async () => {
      if (!engine.isRecordingTake) {
        await engine.startTakeRecording();
        recBtn.classList.add('recording');
        $('recTakeLabel').textContent = 'STOP';
      } else {
        const url = await engine.stopTakeRecording();
        recBtn.classList.remove('recording');
        $('recTakeLabel').textContent = 'REC';
        if (url) {
          $('takeAudio').src = url;
          $('takeDownload').href = url;
          $('takeBar').classList.remove('hidden');
        }
      }
    });

    $('takeClose').addEventListener('click', () => {
      $('takeBar').classList.add('hidden');
      $('takeAudio').pause();
    });
  }

  // --- NAVIGATION ---
  function initNav() {
    const btns = document.querySelectorAll('.nav-btn');
    const views = document.querySelectorAll('.view');
    btns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.view;
        btns.forEach((b) => b.classList.toggle('active', b === btn));
        views.forEach((v) => v.classList.toggle('active', v.id === `view-${target}`));
        if (target === 'studio') resizeCanvas();
      });
    });
  }

  // --- FX CONTROLS & SYNC ---
  function fmtHz(hz) {
    return hz >= 1000 ? `${(hz / 1000).toFixed(1)} kHz` : `${Math.round(hz)} Hz`;
  }

  function syncUIFromState() {
    const s = engine.state;

    // Power buttons
    setPowerBtn('toggleAutotune', s.autotune.enabled);
    setPowerBtn('toggleReverb', s.reverb.enabled);
    setPowerBtn('toggleDelay', s.delay.enabled);
    setPowerBtn('toggleHarmony', s.harmony.enabled);

    // Autotune
    $('retuneSpeed').value = s.autotune.retuneSpeed;
    $('valRetune').textContent = `${Math.round(s.autotune.retuneSpeed)} ms`;
    $('tuneAmount').value = Math.round(s.autotune.amount * 100);
    $('valTuneAmt').textContent = `${Math.round(s.autotune.amount * 100)}%`;
    $('tuneHumanize').value = Math.round(s.autotune.humanize * 100);
    $('valHumanize').textContent = `${Math.round(s.autotune.humanize * 100)}%`;

    // Reverb
    document.querySelectorAll('#reverbTypeGroup .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.rv === s.reverb.type);
    });
    $('revMix').value = Math.round(s.reverb.mix * 100);
    $('valRevMix').textContent = `${Math.round(s.reverb.mix * 100)}%`;
    $('revShimmer').value = Math.round(s.reverb.shimmer * 100);
    $('valShimmer').textContent = `${Math.round(s.reverb.shimmer * 100)}%`;
    $('revDamp').value = s.reverb.damping;
    $('valRevDamp').textContent = fmtHz(s.reverb.damping);

    // Delay
    document.querySelectorAll('#delayDivGroup .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.div === s.delay.division);
    });
    $('delayMix').value = Math.round(s.delay.mix * 100);
    $('valDelayMix').textContent = `${Math.round(s.delay.mix * 100)}%`;
    $('delayFeedback').value = Math.round(s.delay.feedback * 100);
    $('valDelayFb').textContent = `${Math.round(s.delay.feedback * 100)}%`;
    $('delayTone').value = s.delay.tone;
    $('valDelayTone').textContent = fmtHz(s.delay.tone);

    // Harmony
    $('harmonyInterval').value = s.harmony.interval;
    $('harmonyMix').value = Math.round(s.harmony.mix * 100);
    $('subMix').value = Math.round(s.harmony.subMix * 100);
    $('valSubMix').textContent = `${Math.round(s.harmony.subMix * 100)}%`;
    $('stereoWidth').value = Math.round(s.harmony.width * 100);
    $('valWidth').textContent = `${Math.round(s.harmony.width * 100)}%`;

    // Tone
    $('toneDrive').value = Math.round(s.tone.drive * 100);
    $('valDrive').textContent = `${Math.round(s.tone.drive * 100)}%`;
    $('filterLP').value = s.tone.filterCutoff;
    $('valLP').textContent = fmtHz(s.tone.filterCutoff);
    $('toneFlutter').value = Math.round(s.tone.flutter * 100);
    $('valFlutter').textContent = `${Math.round(s.tone.flutter * 100)}%`;
    $('toneAir').value = s.tone.air;
    $('valAir').textContent = `${s.tone.air >= 0 ? '+' : ''}${Number(s.tone.air).toFixed(1)} dB`;

    // Gains
    $('inputGain').value = Math.round(s.inputGain * 100);
    $('valInGain').textContent = `${Math.round(s.inputGain * 100)}%`;
    $('masterGain').value = Math.round(s.masterGain * 100);
    $('valOutGain').textContent = `${Math.round(s.masterGain * 100)}%`;
  }

  function setPowerBtn(id, on) {
    const b = $(id);
    b.classList.toggle('on', on);
    b.textContent = on ? 'PÅ' : 'AV';
  }

  function bindFXControls() {
    // Power toggles
    $('toggleAutotune').addEventListener('click', () => {
      engine.state.autotune.enabled = !engine.state.autotune.enabled;
      engine.applyAllParams(); syncUIFromState();
    });
    $('toggleReverb').addEventListener('click', () => {
      engine.state.reverb.enabled = !engine.state.reverb.enabled;
      engine.applyAllParams(); syncUIFromState();
    });
    $('toggleDelay').addEventListener('click', () => {
      engine.state.delay.enabled = !engine.state.delay.enabled;
      engine.applyAllParams(); syncUIFromState();
    });
    $('toggleHarmony').addEventListener('click', () => {
      engine.state.harmony.enabled = !engine.state.harmony.enabled;
      engine.applyAllParams(); syncUIFromState();
    });

    // Range bindings
    const bindRange = (id, fn) => {
      $(id).addEventListener('input', (e) => {
        fn(parseFloat(e.target.value));
        engine.applyAllParams();
      });
    };

    bindRange('retuneSpeed', (v) => {
      engine.state.autotune.retuneSpeed = v;
      $('valRetune').textContent = `${Math.round(v)} ms`;
    });
    bindRange('tuneAmount', (v) => {
      engine.state.autotune.amount = v / 100;
      $('valTuneAmt').textContent = `${Math.round(v)}%`;
    });
    bindRange('tuneHumanize', (v) => {
      engine.state.autotune.humanize = v / 100;
      $('valHumanize').textContent = `${Math.round(v)}%`;
    });

    bindRange('revMix', (v) => {
      engine.state.reverb.mix = v / 100;
      $('valRevMix').textContent = `${Math.round(v)}%`;
    });
    bindRange('revShimmer', (v) => {
      engine.state.reverb.shimmer = v / 100;
      $('valShimmer').textContent = `${Math.round(v)}%`;
    });
    bindRange('revDamp', (v) => {
      engine.state.reverb.damping = v;
      $('valRevDamp').textContent = fmtHz(v);
    });

    bindRange('delayMix', (v) => {
      engine.state.delay.mix = v / 100;
      $('valDelayMix').textContent = `${Math.round(v)}%`;
    });
    bindRange('delayFeedback', (v) => {
      engine.state.delay.feedback = v / 100;
      $('valDelayFb').textContent = `${Math.round(v)}%`;
    });
    bindRange('delayTone', (v) => {
      engine.state.delay.tone = v;
      $('valDelayTone').textContent = fmtHz(v);
    });

    $('harmonyInterval').addEventListener('change', (e) => {
      engine.state.harmony.interval = parseInt(e.target.value, 10);
      engine.applyAllParams();
    });
    bindRange('harmonyMix', (v) => { engine.state.harmony.mix = v / 100; });
    bindRange('subMix', (v) => {
      engine.state.harmony.subMix = v / 100;
      $('valSubMix').textContent = `${Math.round(v)}%`;
    });
    bindRange('stereoWidth', (v) => {
      engine.state.harmony.width = v / 100;
      $('valWidth').textContent = `${Math.round(v)}%`;
    });

    bindRange('toneDrive', (v) => {
      engine.state.tone.drive = v / 100;
      $('valDrive').textContent = `${Math.round(v)}%`;
    });
    bindRange('filterLP', (v) => {
      engine.state.tone.filterCutoff = v;
      $('valLP').textContent = fmtHz(v);
    });
    bindRange('toneFlutter', (v) => {
      engine.state.tone.flutter = v / 100;
      $('valFlutter').textContent = `${Math.round(v)}%`;
    });
    bindRange('toneAir', (v) => {
      engine.state.tone.air = v;
      $('valAir').textContent = `${v >= 0 ? '+' : ''}${v.toFixed(1)} dB`;
    });
    bindRange('inputGain', (v) => {
      engine.state.inputGain = v / 100;
      $('valInGain').textContent = `${Math.round(v)}%`;
    });
    bindRange('masterGain', (v) => {
      engine.state.masterGain = v / 100;
      $('valOutGain').textContent = `${Math.round(v)}%`;
    });

    // Segmented controls
    document.querySelectorAll('#reverbTypeGroup .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.state.reverb.type = btn.dataset.rv;
        engine.applyAllParams();
        syncUIFromState();
      });
    });

    document.querySelectorAll('#delayDivGroup .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        engine.state.delay.division = btn.dataset.div;
        engine.applyAllParams();
        syncUIFromState();
      });
    });

    // Presets
    document.querySelectorAll('.preset-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const p = PRESETS[chip.dataset.preset];
        if (!p) return;
        document.querySelectorAll('.preset-chip').forEach((c) => c.classList.toggle('active', c === chip));
        Object.keys(p).forEach((sec) => {
          Object.assign(engine.state[sec], p[sec]);
        });
        engine.applyAllParams();
        syncUIFromState();
      });
    });
  }

  // --- LIVE X/Y MORPH PAD ---
  function initXYPad() {
    const pad = $('xyPad');
    const cursor = $('xyCursor');
    const assignX = $('xyAssignX');
    const assignY = $('xyAssignY');
    let dragging = false;

    const updateLabels = () => {
      $('xyLabelX').textContent = assignX.options[assignX.selectedIndex].text.replace('X: ', '').toUpperCase();
      $('xyLabelY').textContent = assignY.options[assignY.selectedIndex].text.replace('Y: ', '').toUpperCase();
    };
    assignX.addEventListener('change', updateLabels);
    assignY.addEventListener('change', updateLabels);

    const applyXY = (nx, ny) => {
      // nx: 0..1 (left to right), ny: 0..1 (bottom to top)
      const xMode = assignX.value;
      const yMode = assignY.value;

      if (xMode === 'filter') {
        const freq = 260 * Math.pow(18000 / 260, nx);
        engine.state.tone.filterCutoff = freq;
        engine.state.tone.filterRes = 1.0 + (1 - Math.abs(nx - 0.55) * 1.4) * 3.2;
      } else if (xMode === 'delayMix') {
        engine.state.delay.mix = nx * 0.85;
        engine.state.delay.feedback = 0.2 + nx * 0.56;
      } else if (xMode === 'drive') {
        engine.state.tone.drive = nx;
      }

      if (yMode === 'reverbMix') {
        engine.state.reverb.mix = ny * 0.9;
      } else if (yMode === 'shimmer') {
        engine.state.reverb.shimmer = ny;
      } else if (yMode === 'retune') {
        engine.state.autotune.retuneSpeed = (1 - ny) * 110;
      }

      engine.applyAllParams();
      syncUIFromState();
    };

    const handlePointer = (e) => {
      const rect = pad.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
      cursor.style.left = `${nx * 100}%`;
      cursor.style.top = `${(1 - ny) * 100}%`;
      applyXY(nx, ny);
    };

    pad.addEventListener('pointerdown', (e) => {
      dragging = true;
      pad.setPointerCapture(e.pointerId);
      handlePointer(e);
    });
    pad.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      handlePointer(e);
    });
    const end = () => { dragging = false; };
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', end);
  }

  // --- LOOPER ---
  function initLooper() {
    $('loopBarsSelect').addEventListener('change', (e) => {
      engine.loopBars = parseInt(e.target.value, 10);
    });

    $('metronomeBtn').addEventListener('click', (e) => {
      engine.metronomeEnabled = !engine.metronomeEnabled;
      e.target.classList.toggle('active', engine.metronomeEnabled);
    });

    $('clearAllLoopsBtn').addEventListener('click', () => {
      engine.clearAllTracks();
    });

    engine.onLoopUpdate = renderLooper;
    renderLooper(engine.tracks);
  }

  function renderLooper(tracks) {
    const grid = $('looperGrid');
    grid.innerHTML = '';
    const stateNames = {
      empty: 'TOM',
      recording: 'SPELAR IN',
      overdub: 'OVERDUB',
      playing: 'SPELAR',
    };

    tracks.forEach((tr, i) => {
      const card = document.createElement('div');
      card.className = `loop-card ${tr.state}`;

      const btnTxt = tr.state === 'recording' || tr.state === 'overdub'
        ? 'STOPPA'
        : (tr.buffer ? 'OVERDUB' : 'REC');

      card.innerHTML = `
        <div class="loop-head">
          <span class="loop-name">SPÅR ${i + 1}</span>
          <span class="loop-state">${stateNames[tr.state] || tr.state}</span>
        </div>
        <button class="loop-rec-btn" data-act="rec" type="button">${btnTxt}</button>
        <input type="range" min="0" max="100" value="${Math.round(tr.volume * 100)}" data-act="vol" aria-label="Volym spår ${i + 1}" />
        <div class="loop-actions">
          <button class="loop-mini-btn ${tr.muted ? 'active' : ''}" data-act="mute" type="button">M</button>
          <button class="loop-mini-btn ${tr.solo ? 'active' : ''}" data-act="solo" type="button">S</button>
          <button class="loop-mini-btn" data-act="clear" type="button">CLR</button>
        </div>
      `;

      card.querySelector('[data-act="rec"]').addEventListener('click', () => engine.toggleTrackRecord(i));
      card.querySelector('[data-act="vol"]').addEventListener('input', (e) => {
        tr.volume = parseFloat(e.target.value) / 100;
        engine.updateTrackGains();
      });
      card.querySelector('[data-act="mute"]').addEventListener('click', () => {
        tr.muted = !tr.muted;
        engine.updateTrackGains();
        renderLooper(engine.tracks);
      });
      card.querySelector('[data-act="solo"]').addEventListener('click', () => {
        tr.solo = !tr.solo;
        engine.updateTrackGains();
        renderLooper(engine.tracks);
      });
      card.querySelector('[data-act="clear"]').addEventListener('click', () => engine.clearTrack(i));

      grid.appendChild(card);
    });
  }

  // --- DRUMS & CHORD PADS ---
  function initJam() {
    const playBtn = $('drumPlayBtn');
    playBtn.addEventListener('click', async () => {
      const playing = await engine.toggleDrums();
      playBtn.classList.toggle('on', playing);
      playBtn.textContent = playing ? 'STOPP' : 'SPELA';
      if (!playing) {
        document.querySelectorAll('.drum-step.playhead').forEach((el) => el.classList.remove('playhead'));
      }
    });

    $('drumVol').addEventListener('input', (e) => {
      const v = parseInt(e.target.value, 10);
      engine.drumVolume = v / 100;
      $('valDrumVol').textContent = `${v}%`;
    });

    document.querySelectorAll('.drum-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dp = DRUM_PRESETS[btn.dataset.dp];
        if (!dp) return;
        document.querySelectorAll('.drum-preset-btn').forEach((b) => b.classList.toggle('active', b === btn));
        Object.keys(dp).forEach((k) => {
          engine.drumPatterns[k] = dp[k].slice();
        });
        renderDrumGrid();
      });
    });

    document.querySelectorAll('#synthVoiceGroup .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentVoice = btn.dataset.voice;
        document.querySelectorAll('#synthVoiceGroup .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    engine.onStep = (step) => {
      requestAnimationFrame(() => {
        document.querySelectorAll('.drum-step.playhead').forEach((el) => el.classList.remove('playhead'));
        document.querySelectorAll(`.drum-step[data-step="${step}"]`).forEach((el) => el.classList.add('playhead'));
      });
    };

    renderDrumGrid();
    renderChordPads();
  }

  function renderDrumGrid() {
    const grid = $('drumGrid');
    grid.innerHTML = '';
    const rows = [
      { key: 'kick',  label: 'KICK' },
      { key: 'snare', label: 'SNARE' },
      { key: 'hat',   label: 'HAT' },
      { key: 'clap',  label: 'CLAP' },
    ];
    rows.forEach(({ key, label }) => {
      const row = document.createElement('div');
      row.className = 'drum-row';
      const lbl = document.createElement('div');
      lbl.className = 'drum-label';
      lbl.textContent = label;
      row.appendChild(lbl);

      for (let s = 0; s < 16; s++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'drum-step';
        btn.dataset.step = s;
        if (s % 4 === 0) btn.classList.add('beat-start');
        if (engine.drumPatterns[key][s]) btn.classList.add('on');
        btn.addEventListener('click', () => {
          engine.drumPatterns[key][s] = engine.drumPatterns[key][s] ? 0 : 1;
          btn.classList.toggle('on', !!engine.drumPatterns[key][s]);
        });
        row.appendChild(btn);
      }
      grid.appendChild(row);
    });
  }

  function renderChordPads() {
    const container = $('chordPads');
    container.innerHTML = '';
    const sc = SCALES[engine.state.scale] || SCALES.minor;
    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

    for (let deg = 0; deg < 8; deg++) {
      const iv = sc.intervals[deg % sc.intervals.length];
      const noteName = NOTES[(engine.state.key + iv) % 12];
      const pad = document.createElement('button');
      pad.type = 'button';
      pad.className = 'chord-pad';
      pad.innerHTML = `
        <span class="pad-deg">${roman[deg]}</span>
        <span class="pad-note">${noteName}</span>
      `;
      const start = (e) => {
        e.preventDefault();
        pad.classList.add('pressed');
        engine.playChord(deg, currentVoice);
      };
      const stop = () => {
        pad.classList.remove('pressed');
        engine.stopChord(deg);
      };
      pad.addEventListener('pointerdown', start);
      pad.addEventListener('pointerup', stop);
      pad.addEventListener('pointerleave', stop);
      pad.addEventListener('pointercancel', stop);
      container.appendChild(pad);
    }
  }

  // --- DRONE & TEST TONE ---
  function initTools() {
    const droneBtn = $('droneBtn');
    droneBtn.addEventListener('click', async () => {
      const on = await engine.toggleDrone();
      droneBtn.classList.toggle('on', on);
      droneBtn.textContent = on ? 'PÅ' : 'AV';
    });

    const testBtn = $('testToneBtn');
    testBtn.addEventListener('click', async () => {
      const on = await engine.toggleTestTone();
      testBtn.classList.toggle('on', on);
      testBtn.textContent = on ? 'PÅ' : 'AV';
    });
  }

  // --- PITCH TELEMETRY ---
  let lastPitchClass = -1;
  engine.onPitch = (data) => {
    if (!data || data.confidence < 0.34 || data.rms < 0.008) {
      $('noteIn').textContent = '--';
      $('noteTarget').textContent = '--';
      $('freqReadout').textContent = '0 Hz';
      if (lastPitchClass !== -1) {
        lastPitchClass = -1;
        renderScalePills(-1);
      }
      return;
    }

    const inIdx = Math.round(data.detectedMidi);
    const tgtIdx = Math.round(data.targetMidi);
    const inName = NOTES[((inIdx % 12) + 12) % 12];
    const tgtName = NOTES[((tgtIdx % 12) + 12) % 12];
    const tgtOct = Math.floor(tgtIdx / 12) - 1;

    $('noteIn').textContent = inName;
    $('noteTarget').textContent = `${tgtName}${tgtOct}`;
    $('freqReadout').textContent = `${Math.round(data.freq)} Hz`;

    const centsDiff = (data.detectedMidi - data.targetMidi) * 100;
    const pct = Math.max(5, Math.min(95, 50 + centsDiff * 0.45));
    $('centsNeedle').style.left = `${pct}%`;

    const pc = ((tgtIdx % 12) + 12) % 12;
    if (pc !== lastPitchClass) {
      lastPitchClass = pc;
      renderScalePills(pc);
    }
  };

  // --- CANVAS VISUALIZER & MASTER METER ---
  const canvas = $('vizCanvas');
  const ctx2d = canvas.getContext('2d');
  let timeData = new Uint8Array(512);
  let freqData = new Uint8Array(256);

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 320;
    const h = canvas.clientHeight || 62;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawLoop() {
    const w = canvas.clientWidth || 320;
    const h = canvas.clientHeight || 62;

    ctx2d.clearRect(0, 0, w, h);

    // Subtle centerline
    ctx2d.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx2d.lineWidth = 1;
    ctx2d.beginPath();
    ctx2d.moveTo(0, h / 2);
    ctx2d.lineTo(w, h / 2);
    ctx2d.stroke();

    if (engine.analyserTime && engine.analyserFreq) {
      if (timeData.length !== engine.analyserTime.frequencyBinCount) {
        timeData = new Uint8Array(engine.analyserTime.frequencyBinCount);
        freqData = new Uint8Array(engine.analyserFreq.frequencyBinCount);
      }
      engine.analyserTime.getByteTimeDomainData(timeData);
      engine.analyserFreq.getByteFrequencyData(freqData);

      // Spectrum bars (subtle background)
      const bars = 40;
      const step = Math.floor(freqData.length / bars);
      const barW = w / bars;
      ctx2d.fillStyle = 'rgba(245, 158, 11, 0.22)';
      for (let i = 0; i < bars; i++) {
        const val = freqData[i * step] / 255;
        const bh = val * (h - 6);
        ctx2d.fillRect(i * barW + 1, h - bh, Math.max(1, barW - 2), bh);
      }

      // Crisp waveform + RMS meter
      ctx2d.strokeStyle = '#10b981';
      ctx2d.lineWidth = 1.6;
      ctx2d.beginPath();
      let sumSq = 0;
      const slice = w / timeData.length;
      for (let i = 0; i < timeData.length; i++) {
        const v = (timeData[i] - 128) / 128;
        sumSq += v * v;
        const y = h / 2 + v * (h * 0.44);
        if (i === 0) ctx2d.moveTo(0, y);
        else ctx2d.lineTo(i * slice, y);
      }
      ctx2d.stroke();

      const rms = Math.sqrt(sumSq / timeData.length);
      const meterPct = Math.min(100, Math.pow(rms * 3.1, 0.72) * 100);
      $('masterMeterFill').style.width = `${meterPct}%`;
    }

    requestAnimationFrame(drawLoop);
  }

  // Expose engine for Sampler module
  window.klangEngine = engine;

  // --- BOOT ---
  initSelectors();
  initTransport();
  initNav();
  bindFXControls();
  initXYPad();
  initLooper();
  initJam();
  initTools();
  renderScalePills();
  syncUIFromState();
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  requestAnimationFrame(drawLoop);
})();
