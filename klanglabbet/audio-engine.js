/**
 * Klanglabbet — Live Web Audio Studio Engine
 * Real-time pitch-quantized Auto-Tune (AudioWorklet), Shimmer Reverb,
 * Stereo Ping-Pong Tape Delay, Sub/Harmony Doubler, 4-Track Synced Looper,
 * Synthesized Drum Machine, Scale-Locked Chord Pads & Ambient Drone.
 */

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const SCALES = {
  minor:      { name: 'Moll',          intervals: [0, 2, 3, 5, 7, 8, 10] },
  major:      { name: 'Dur',           intervals: [0, 2, 4, 5, 7, 9, 11] },
  pentMinor:  { name: 'Pent. moll',    intervals: [0, 3, 5, 7, 10] },
  pentMajor:  { name: 'Pent. dur',     intervals: [0, 2, 4, 7, 9] },
  dorian:     { name: 'Dorisk',        intervals: [0, 2, 3, 5, 7, 9, 10] },
  phrygian:   { name: 'Frygisk (Trap)',intervals: [0, 1, 3, 5, 7, 8, 10] },
  harmonic:   { name: 'Harm. moll',    intervals: [0, 2, 3, 5, 7, 8, 11] },
  chromatic:  { name: 'Kromatisk',     intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
};

const AUTOTUNE_WORKLET_CODE = `
class AutoTuneProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'enabled', defaultValue: 1, minValue: 0, maxValue: 1 },
      { name: 'retuneSpeed', defaultValue: 12, minValue: 0, maxValue: 150 }, // ms
      { name: 'amount', defaultValue: 1, minValue: 0, maxValue: 1 },
      { name: 'harmonyInterval', defaultValue: -12, minValue: -12, maxValue: 12 }, // semitones
      { name: 'harmonyMix', defaultValue: 0, minValue: 0, maxValue: 1 },
      { name: 'subMix', defaultValue: 0, minValue: 0, maxValue: 1 },
      { name: 'key', defaultValue: 0, minValue: 0, maxValue: 11 },
      { name: 'humanize', defaultValue: 0, minValue: 0, maxValue: 1 },
    ];
  }

  constructor() {
    super();
    this.sr = sampleRate;

    // Circular buffer for pitch detection & pitch shifting
    this.bufSize = 4096;
    this.bufMask = this.bufSize - 1;
    this.buf = new Float32Array(this.bufSize);
    this.writeIdx = 0;

    // Pitch detection analysis params
    this.winLen = 768;
    this.hopSize = 128;
    this.hopCount = 0;
    this.minLag = Math.max(20, Math.floor(this.sr / 720));  // ~720 Hz max
    this.maxLag = Math.min(this.winLen - 4, Math.floor(this.sr / 72)); // ~72 Hz min
    this.yinBuf = new Float32Array(this.maxLag + 2);

    // Tracking state
    this.detectedFreq = 0;
    this.detectedMidi = 60;
    this.targetMidi = 60;
    this.currentMidi = 60;
    this.confidence = 0;
    this.currentRatio = 1.0;
    this.smoothRms = 0;

    // Scale intervals (updated via port)
    this.scaleIntervals = [0, 2, 3, 5, 7, 8, 10]; // Minor

    // Dual-tap Hann-windowed pitch shifters (delay lines)
    this.shiftWin = Math.floor(this.sr * 0.034); // ~34ms window (snappy & warm)
    if (this.shiftWin < 512) this.shiftWin = 512;
    this.phaseMain = 0;
    this.phaseHarm = 0;
    this.phaseSub = 0;

    // Telemetry throttling
    this.reportCounter = 0;
    this.reportInterval = Math.floor(this.sr * 0.03); // ~33 fps

    this.port.onmessage = (e) => {
      if (e.data && Array.isArray(e.data.intervals)) {
        this.scaleIntervals = e.data.intervals;
      }
    };
  }

  readInterp(pos) {
    let p = pos;
    while (p < 0) p += this.bufSize;
    const i0 = Math.floor(p) & this.bufMask;
    const i1 = (i0 + 1) & this.bufMask;
    const frac = p - Math.floor(p);
    return this.buf[i0] + (this.buf[i1] - this.buf[i0]) * frac;
  }

  // Dual-tap overlap-add pitch shifter sample
  shiftSample(ratio, phase) {
    const win = this.shiftWin;
    const p1 = phase;
    const p2 = (phase + 0.5) % 1.0;

    // Offset backwards from current write index
    const d1 = 64 + p1 * win;
    const d2 = 64 + p2 * win;

    const w1 = 0.5 * (1.0 - Math.cos(6.283185307179586 * p1));
    const w2 = 0.5 * (1.0 - Math.cos(6.283185307179586 * p2));

    const s1 = this.readInterp(this.writeIdx - d1);
    const s2 = this.readInterp(this.writeIdx - d2);

    let nextPhase = phase + (1.0 - ratio) / win;
    nextPhase = nextPhase - Math.floor(nextPhase);
    if (nextPhase < 0) nextPhase += 1.0;

    return { sample: s1 * w1 + s2 * w2, nextPhase };
  }

  quantizeMidi(midi, key) {
    const intervals = this.scaleIntervals;
    const rel = midi - key;
    const octave = Math.floor(rel / 12);
    const noteInOct = ((rel % 12) + 12) % 12;

    let bestDist = 999;
    let bestNote = noteInOct;
    for (let i = 0; i < intervals.length; i++) {
      const iv = intervals[i];
      // Check current, previous, and next octave boundary
      for (let off = -12; off <= 12; off += 12) {
        const dist = Math.abs((iv + off) - noteInOct);
        if (dist < bestDist) {
          bestDist = dist;
          bestNote = iv + off;
        }
      }
    }
    return octave * 12 + bestNote + key;
  }

  detectPitch() {
    const W = this.winLen;
    const maxL = this.maxLag;
    const minL = this.minLag;
    const start = this.writeIdx - W - maxL;

    // 1. Check energy (RMS)
    let energy = 0;
    for (let i = 0; i < W; i += 2) {
      const s = this.buf[(start + i) & this.bufMask];
      energy += s * s;
    }
    const rms = Math.sqrt(energy / (W * 0.5));
    this.smoothRms = this.smoothRms * 0.65 + rms * 0.35;

    if (rms < 0.008) {
      this.confidence *= 0.7;
      return;
    }

    // 2. YIN difference function (decimated by 2 for low CPU)
    const yin = this.yinBuf;
    yin[0] = 1.0;
    let runningSum = 0;
    let bestTau = -1;
    let minVal = 1.0;
    const thresh = 0.24;

    for (let tau = 1; tau <= maxL; tau++) {
      let diff = 0;
      for (let j = 0; j < W; j += 2) {
        const a = this.buf[(start + j) & this.bufMask];
        const b = this.buf[(start + j + tau) & this.bufMask];
        const d = a - b;
        diff += d * d;
      }
      runningSum += diff;
      const cmnd = runningSum > 0 ? (diff * tau) / runningSum : 1.0;
      yin[tau] = cmnd;

      if (tau >= minL && cmnd < minVal) {
        minVal = cmnd;
      }
      if (tau >= minL && bestTau === -1 && cmnd < thresh) {
        // Local minimum search
        if (tau > minL && cmnd > yin[tau - 1]) {
          bestTau = tau - 1;
        }
      }
    }

    if (bestTau === -1) {
      // Fallback to global minimum in vocal range if clear enough
      if (minVal < 0.34) {
        for (let tau = minL; tau <= maxL; tau++) {
          if (yin[tau] === minVal) {
            bestTau = tau;
            break;
          }
        }
      } else {
        this.confidence *= 0.8;
        return;
      }
    }

    // 3. Parabolic interpolation
    let tauFinal = bestTau;
    if (bestTau > 1 && bestTau < maxL) {
      const s0 = yin[bestTau - 1];
      const s1 = yin[bestTau];
      const s2 = yin[bestTau + 1];
      const denom = 2 * (s0 - 2 * s1 + s2);
      if (Math.abs(denom) > 1e-6) {
        tauFinal = bestTau + (s0 - s2) / denom;
      }
    }

    const freq = this.sr / tauFinal;
    if (freq > 70 && freq < 750) {
      const midi = 69 + 12 * Math.log2(freq / 440);
      this.detectedFreq = freq;
      this.detectedMidi = midi;
      this.confidence = Math.max(0, Math.min(1, 1.0 - yin[bestTau]));
    }
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const outMain = outputs[0];
    const outHarm = outputs[1];
    if (!outMain || outMain.length === 0) return true;

    const inCh = input && input[0] ? input[0] : null;
    const outMainL = outMain[0];
    const outMainR = outMain[1] || outMainL;
    const outHarmL = outHarm && outHarm[0] ? outHarm[0] : null;
    const outHarmR = outHarm && outHarm[1] ? outHarm[1] : outHarmL;

    const enabled = parameters.enabled[0] > 0.5;
    const retuneMs = parameters.retuneSpeed[0];
    const amount = parameters.amount[0];
    const harmInterval = parameters.harmonyInterval[0];
    const harmMix = parameters.harmonyMix[0];
    const subMix = parameters.subMix[0];
    const key = Math.round(parameters.key[0]);
    const humanize = parameters.humanize[0];

    // Calculate smoothing coefficient for retune speed
    const retuneCoeff = retuneMs <= 1.5
      ? 0.0
      : Math.exp(-1.0 / ((retuneMs * 0.001) * this.sr));

    const harmRatio = Math.pow(2, harmInterval / 12);
    const subRatio = 0.5; // -1 octave

    for (let i = 0; i < outMainL.length; i++) {
      const x = inCh ? inCh[i] : 0;

      // Store input into ring buffer
      this.buf[this.writeIdx] = x;

      // Periodic pitch detection
      this.hopCount++;
      if (this.hopCount >= this.hopSize) {
        this.hopCount = 0;
        this.detectPitch();

        if (this.confidence > 0.35 && this.detectedFreq > 0) {
          this.targetMidi = this.quantizeMidi(this.detectedMidi, key);
        } else {
          this.targetMidi = this.detectedMidi;
        }
      }

      // Compute instantaneous pitch correction ratio
      let goalMidi = this.targetMidi;
      if (humanize > 0 && this.confidence > 0.35) {
        const diff = this.detectedMidi - this.targetMidi;
        goalMidi = this.targetMidi + diff * humanize * 0.45;
      }

      if (retuneCoeff === 0.0) {
        this.currentMidi = goalMidi;
      } else {
        this.currentMidi = this.currentMidi * retuneCoeff + goalMidi * (1.0 - retuneCoeff);
      }

      let rawRatio = 1.0;
      if (enabled && this.confidence > 0.32 && this.detectedFreq > 0) {
        const semiDiff = Math.max(-7, Math.min(7, this.currentMidi - this.detectedMidi));
        rawRatio = Math.pow(2, (semiDiff * amount) / 12);
      }

      // Smooth ratio slightly to eliminate zipper noise
      this.currentRatio = this.currentRatio * 0.92 + rawRatio * 0.08;

      let mainSample = x;
      if (enabled && amount > 0.01 && Math.abs(this.currentRatio - 1.0) > 0.002) {
        const res = this.shiftSample(this.currentRatio, this.phaseMain);
        this.phaseMain = res.nextPhase;
        // Blend slightly with dry when ratio is near 1 for ultra-clean transient clarity
        const blend = Math.min(1, Math.abs(this.currentRatio - 1.0) * 18);
        mainSample = x * (1 - blend) + res.sample * blend;
      } else {
        // Keep phase drifting gently in sync
        const res = this.shiftSample(1.0, this.phaseMain);
        this.phaseMain = res.nextPhase;
      }

      outMainL[i] = mainSample;
      if (outMainR !== outMainL) outMainR[i] = mainSample;

      // Harmony & Sub outputs (always computed from input/pitched bus)
      if (outHarmL) {
        let hOut = 0;
        if (harmMix > 0.005) {
          const hr = this.shiftSample(harmRatio, this.phaseHarm);
          this.phaseHarm = hr.nextPhase;
          hOut += hr.sample * harmMix;
        }
        if (subMix > 0.005) {
          const sr = this.shiftSample(subRatio, this.phaseSub);
          this.phaseSub = sr.nextPhase;
          hOut += sr.sample * subMix;
        }
        outHarmL[i] = hOut;
        if (outHarmR !== outHarmL) outHarmR[i] = hOut;
      }

      this.writeIdx = (this.writeIdx + 1) & this.bufMask;

      // Telemetry
      this.reportCounter++;
      if (this.reportCounter >= this.reportInterval) {
        this.reportCounter = 0;
        this.port.postMessage({
          freq: this.detectedFreq,
          detectedMidi: this.detectedMidi,
          targetMidi: this.targetMidi,
          confidence: this.confidence,
          rms: this.smoothRms,
          ratio: this.currentRatio,
        });
      }
    }

    return true;
  }
}

class ShimmerProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bufSize = 4096;
    this.bufMask = this.bufSize - 1;
    this.buf = new Float32Array(this.bufSize);
    this.writeIdx = 0;
    this.win = Math.floor(sampleRate * 0.065);
    this.phase = 0;
  }
  readInterp(pos) {
    let p = pos;
    while (p < 0) p += this.bufSize;
    const i0 = Math.floor(p) & this.bufMask;
    const i1 = (i0 + 1) & this.bufMask;
    const f = p - Math.floor(p);
    return this.buf[i0] + (this.buf[i1] - this.buf[i0]) * f;
  }
  process(inputs, outputs) {
    const inp = inputs[0] && inputs[0][0] ? inputs[0][0] : null;
    const out = outputs[0] && outputs[0][0] ? outputs[0][0] : null;
    if (!out) return true;
    const win = this.win;
    const ratio = 2.0; // +1 octave ethereal shimmer
    for (let i = 0; i < out.length; i++) {
      this.buf[this.writeIdx] = inp ? inp[i] : 0;
      const p1 = this.phase;
      const p2 = (p1 + 0.5) % 1.0;
      const s1 = this.readInterp(this.writeIdx - (128 + p1 * win));
      const s2 = this.readInterp(this.writeIdx - (128 + p2 * win));
      const w1 = 0.5 * (1 - Math.cos(6.283185307179586 * p1));
      const w2 = 0.5 * (1 - Math.cos(6.283185307179586 * p2));
      out[i] = s1 * w1 + s2 * w2;
      this.phase += (1 - ratio) / win;
      this.phase -= Math.floor(this.phase);
      if (this.phase < 0) this.phase += 1;
      this.writeIdx = (this.writeIdx + 1) & this.bufMask;
    }
    return true;
  }
}

class LoopCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.recording = false;
    this.port.onmessage = (e) => {
      if (e.data && typeof e.data.recording === 'boolean') {
        this.recording = e.data.recording;
      }
    };
  }
  process(inputs) {
    if (!this.recording || !inputs[0] || !inputs[0][0]) return true;
    const copy = new Float32Array(inputs[0][0]);
    this.port.postMessage(copy, [copy.buffer]);
    return true;
  }
}

registerProcessor('autotune-processor', AutoTuneProcessor);
registerProcessor('shimmer-processor', ShimmerProcessor);
registerProcessor('loop-capture-processor', LoopCaptureProcessor);
`;

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.workletReady = false;
    this.micStream = null;
    this.micSource = null;
    this.micActive = false;
    this.muted = false;
    this.testToneActive = false;
    this.testToneTimer = null;
    this.droneActive = false;
    this.droneNodes = null;

    // Telemetry callbacks
    this.onPitch = null;
    this.onLoopUpdate = null;
    this.onStep = null;

    // State parameters
    this.state = {
      key: 0, // C
      scale: 'minor',
      bpm: 112,
      inputGain: 1.0,
      masterGain: 0.85,
      autotune: {
        enabled: true,
        retuneSpeed: 4,    // ms (0 = hard snap!)
        amount: 1.0,
        humanize: 0.08,
      },
      harmony: {
        enabled: true,
        interval: -12,     // semitones (-12, -5, +3, +4, +7, +12)
        mix: 0.0,
        subMix: 0.12,
        width: 0.35,       // stereo chorus/double
      },
      tone: {
        drive: 0.18,       // tape warmth saturation
        filterCutoff: 18000, // Hz
        filterRes: 1.0,
        hpCutoff: 80,      // Hz
        flutter: 0.1,      // vinyl/tape drift
        air: 2.5,          // dB high-shelf boost
      },
      delay: {
        enabled: true,
        sync: true,
        division: '1/8D',  // 1/4, 1/8, 1/8D, 1/16
        timeMs: 360,
        feedback: 0.38,
        tone: 2400,        // Hz warm analog cutoff
        mix: 0.22,
      },
      reverb: {
        enabled: true,
        type: 'plate',     // room, plate, cathedral, space
        preDelay: 0.025,
        damping: 5200,
        shimmer: 0.22,
        mix: 0.34,
      },
    };

    // Cached IR buffers
    this.irBuffers = {};

    // Recording (Live Take)
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.isRecordingTake = false;

    // 4-Track Live Looper
    this.loopBars = 2;
    this.tracks = Array.from({ length: 4 }, (_, i) => ({
      id: i,
      buffer: null,
      volume: 0.85,
      muted: false,
      solo: false,
      state: 'empty', // empty, recording, playing, overdub
      source: null,
      gainNode: null,
    }));
    this.activeRecTrack = -1;
    this.recChunks = [];
    this.recLength = 0;
    this.loopStartTime = 0;
    this.loopPlaying = false;
    this.metronomeEnabled = false;

    // Drum Sequencer
    this.drumPlaying = false;
    this.drumStep = 0;
    this.drumNextTime = 0;
    this.drumTimer = null;
    this.drumPatterns = {
      kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
      snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
      hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,1],
      clap:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1],
    };
    this.drumVolume = 0.65;

    // Active chord voices
    this.activeVoices = new Map();
  }

  async ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx({ latencyHint: 'interactive' });

    // Load AudioWorklet via Blob URL (works cleanly on GitHub Pages & localhost)
    try {
      const blob = new Blob([AUTOTUNE_WORKLET_CODE], { type: 'application/javascript' });
      const url = URL.createObjectURL(blob);
      await this.ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      this.workletReady = true;
    } catch (err) {
      console.warn('AudioWorklet fallback active:', err);
      this.workletReady = false;
    }

    this.buildGraph();
    this.generateAllIRs();
    this.applyAllParams();
  }

  buildGraph() {
    const c = this.ctx;

    // --- INPUT BUS ---
    this.inputGain = c.createGain();
    this.inputGain.gain.value = this.state.inputGain;

    this.preHP = c.createBiquadFilter();
    this.preHP.type = 'highpass';
    this.preHP.frequency.value = 75;
    this.preHP.Q.value = 0.7;

    this.presenceEQ = c.createBiquadFilter();
    this.presenceEQ.type = 'peaking';
    this.presenceEQ.frequency.value = 3100;
    this.presenceEQ.gain.value = 2.5;
    this.presenceEQ.Q.value = 1.2;

    this.inputGain.connect(this.preHP);
    this.preHP.connect(this.presenceEQ);

    // --- AUTOTUNE & HARMONY WORKLET ---
    this.vocalSum = c.createGain();
    this.vocalSum.gain.value = 1.0;

    this.harmonyGain = c.createGain();
    this.harmonyGain.gain.value = 0.85;

    this.harmonyLP = c.createBiquadFilter();
    this.harmonyLP.type = 'lowpass';
    this.harmonyLP.frequency.value = 2600;

    if (this.workletReady) {
      this.autotuneNode = new AudioWorkletNode(c, 'autotune-processor', {
        numberOfInputs: 1,
        numberOfOutputs: 2,
        outputChannelCount: [2, 2],
      });
      this.autotuneNode.port.onmessage = (e) => {
        if (this.onPitch) this.onPitch(e.data);
      };
      this.presenceEQ.connect(this.autotuneNode);
      this.autotuneNode.connect(this.vocalSum, 0);
      this.autotuneNode.connect(this.harmonyLP, 1);
      this.harmonyLP.connect(this.harmonyGain);
      this.harmonyGain.connect(this.vocalSum);
    } else {
      this.presenceEQ.connect(this.vocalSum);
    }

    // --- STEREO MICRO-DOUBLER / WIDTH + FLUTTER ---
    this.doublerDry = c.createGain();
    this.doublerWetL = c.createGain();
    this.doublerWetR = c.createGain();
    this.doublerDelayL = c.createDelay(0.1);
    this.doublerDelayR = c.createDelay(0.1);
    this.doublerDelayL.delayTime.value = 0.015;
    this.doublerDelayR.delayTime.value = 0.023;
    this.doublerPanL = c.createStereoPanner();
    this.doublerPanR = c.createStereoPanner();
    this.doublerPanL.pan.value = -0.85;
    this.doublerPanR.pan.value = 0.85;

    this.flutterLfoL = c.createOscillator();
    this.flutterLfoR = c.createOscillator();
    this.flutterLfoL.frequency.value = 0.65;
    this.flutterLfoR.frequency.value = 0.83;
    this.flutterDepthL = c.createGain();
    this.flutterDepthR = c.createGain();
    this.flutterLfoL.connect(this.flutterDepthL).connect(this.doublerDelayL.delayTime);
    this.flutterLfoR.connect(this.flutterDepthR).connect(this.doublerDelayR.delayTime);
    this.flutterLfoL.start();
    this.flutterLfoR.start();

    this.doublerOut = c.createGain();
    this.vocalSum.connect(this.doublerDry).connect(this.doublerOut);
    this.vocalSum.connect(this.doublerDelayL).connect(this.doublerWetL).connect(this.doublerPanL).connect(this.doublerOut);
    this.vocalSum.connect(this.doublerDelayR).connect(this.doublerWetR).connect(this.doublerPanR).connect(this.doublerOut);

    // --- TAPE SATURATION / WARMTH ---
    this.drivePre = c.createGain();
    this.driveShaper = c.createWaveShaper();
    this.driveShaper.oversample = '2x';
    this.driveOut = c.createGain();
    this.updateDriveCurve(this.state.tone.drive);

    this.airEQ = c.createBiquadFilter();
    this.airEQ.type = 'highshelf';
    this.airEQ.frequency.value = 6500;
    this.airEQ.gain.value = this.state.tone.air;

    // --- DJ SWEEP FILTER (LP + HP) ---
    this.filterHP = c.createBiquadFilter();
    this.filterHP.type = 'highpass';
    this.filterHP.frequency.value = this.state.tone.hpCutoff;
    this.filterHP.Q.value = 0.9;

    this.filterLP = c.createBiquadFilter();
    this.filterLP.type = 'lowpass';
    this.filterLP.frequency.value = this.state.tone.filterCutoff;
    this.filterLP.Q.value = this.state.tone.filterRes;

    this.doublerOut.connect(this.drivePre);
    this.drivePre.connect(this.driveShaper);
    this.driveShaper.connect(this.driveOut);
    this.driveOut.connect(this.airEQ);
    this.airEQ.connect(this.filterHP);
    this.filterHP.connect(this.filterLP);

    // --- VOCAL COMPRESSOR ---
    this.vocalComp = c.createDynamicsCompressor();
    this.vocalComp.threshold.value = -20;
    this.vocalComp.knee.value = 18;
    this.vocalComp.ratio.value = 4.2;
    this.vocalComp.attack.value = 0.008;
    this.vocalComp.release.value = 0.14;
    this.filterLP.connect(this.vocalComp);

    // --- STEREO PING-PONG TAPE DELAY ---
    this.delaySend = c.createGain();
    this.delayL = c.createDelay(2.0);
    this.delayR = c.createDelay(2.0);
    this.delayFbL = c.createGain();
    this.delayFbR = c.createGain();
    this.delayToneL = c.createBiquadFilter();
    this.delayToneR = c.createBiquadFilter();
    this.delayToneL.type = 'lowpass';
    this.delayToneR.type = 'lowpass';
    this.delayPanL = c.createStereoPanner();
    this.delayPanR = c.createStereoPanner();
    this.delayPanL.pan.value = -0.7;
    this.delayPanR.pan.value = 0.7;
    this.delayWet = c.createGain();

    this.vocalComp.connect(this.delaySend);
    this.delaySend.connect(this.delayL);
    this.delayL.connect(this.delayToneL).connect(this.delayFbL).connect(this.delayR);
    this.delayR.connect(this.delayToneR).connect(this.delayFbR).connect(this.delayL);
    this.delayToneL.connect(this.delayPanL).connect(this.delayWet);
    this.delayToneR.connect(this.delayPanR).connect(this.delayWet);

    // --- SHIMMER & HALL REVERB ---
    this.reverbSend = c.createGain();
    this.reverbPreDelay = c.createDelay(0.25);
    this.reverbConvolver = c.createConvolver();
    this.reverbDamp = c.createBiquadFilter();
    this.reverbDamp.type = 'lowpass';
    this.reverbDamp.frequency.value = this.state.reverb.damping;
    this.reverbWet = c.createGain();

    this.vocalComp.connect(this.reverbSend);
    this.delayWet.connect(this.reverbSend); // Feed echo slightly into reverb
    this.reverbSend.connect(this.reverbPreDelay);
    this.reverbPreDelay.connect(this.reverbConvolver);
    this.reverbConvolver.connect(this.reverbDamp);
    this.reverbDamp.connect(this.reverbWet);

    if (this.workletReady) {
      this.shimmerNode = new AudioWorkletNode(c, 'shimmer-processor');
      this.shimmerHP = c.createBiquadFilter();
      this.shimmerHP.type = 'highpass';
      this.shimmerHP.frequency.value = 900;
      this.shimmerGain = c.createGain();
      this.shimmerGain.gain.value = 0;
      this.reverbDamp.connect(this.shimmerNode);
      this.shimmerNode.connect(this.shimmerHP);
      this.shimmerHP.connect(this.shimmerGain);
      this.shimmerGain.connect(this.reverbPreDelay);
      this.shimmerGain.connect(this.reverbWet);
    }

    // --- PROCESSED VOCAL BUS (for Looper capture & Mix) ---
    this.vocalBus = c.createGain();
    this.vocalComp.connect(this.vocalBus);
    this.delayWet.connect(this.vocalBus);
    this.reverbWet.connect(this.vocalBus);

    // Looper capture tap
    if (this.workletReady) {
      this.loopCapture = new AudioWorkletNode(c, 'loop-capture-processor');
      this.loopCapture.port.onmessage = (e) => {
        if (this.activeRecTrack >= 0) {
          this.recChunks.push(e.data);
          this.recLength += e.data.length;
        }
      };
      this.vocalBus.connect(this.loopCapture);
    }

    // --- LOOPER, DRUMS & SYNTH BUS ---
    this.musicBus = c.createGain();
    this.musicBus.gain.value = 0.9;

    this.synthReverbSend = c.createGain();
    this.synthReverbSend.gain.value = 0.25;
    this.synthReverbSend.connect(this.reverbPreDelay);

    // --- MASTER BUS + SAFETY LIMITER ---
    this.masterGain = c.createGain();
    this.masterGain.gain.value = this.state.masterGain;

    this.monitorGain = c.createGain();
    this.monitorGain.gain.value = this.muted ? 0 : 1;

    this.limiter = c.createDynamicsCompressor();
    this.limiter.threshold.value = -2.5;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 18;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.08;

    this.analyserTime = c.createAnalyser();
    this.analyserTime.fftSize = 1024;
    this.analyserFreq = c.createAnalyser();
    this.analyserFreq.fftSize = 512;
    this.analyserFreq.smoothingTimeConstant = 0.82;

    this.vocalBus.connect(this.masterGain);
    this.musicBus.connect(this.masterGain);
    this.masterGain.connect(this.limiter);
    this.limiter.connect(this.analyserTime);
    this.limiter.connect(this.analyserFreq);
    this.limiter.connect(this.monitorGain);
    this.monitorGain.connect(c.destination);

    // Recording destination (always gets full audio even if monitor is muted)
    this.recordDest = c.createMediaStreamDestination();
    this.limiter.connect(this.recordDest);
  }

  // --- IMPULSE RESPONSE GENERATOR ---
  generateAllIRs() {
    this.irBuffers.room = this.createIR(0.85, 3.2, 0.25);
    this.irBuffers.plate = this.createIR(2.1, 2.5, 0.4);
    this.irBuffers.cathedral = this.createIR(4.6, 2.0, 0.55);
    this.irBuffers.space = this.createIR(6.5, 1.45, 0.72);
    this.reverbConvolver.buffer = this.irBuffers[this.state.reverb.type] || this.irBuffers.plate;
  }

  createIR(duration, decay, stereoSpread) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * duration);
    const buf = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // Soft attack envelope to avoid harsh spike
        const env = Math.pow(1 - t, decay) * Math.min(1, i / (sr * 0.015));
        const white = Math.random() * 2 - 1;
        // Gentle darkening over time
        const damp = 0.35 + 0.55 * (1 - t);
        lp = lp + damp * (white - lp);
        data[i] = (lp * 0.8 + white * (ch === 0 ? 0.12 : -0.12) * stereoSpread) * env;
      }
    }
    return buf;
  }

  updateDriveCurve(amount) {
    const k = 1 + amount * 14;
    const samples = 512;
    const curve = new Float32Array(samples);
    const norm = Math.tanh(k);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * k) / norm;
    }
    this.driveShaper.curve = curve;
    this.drivePre.gain.value = 1 + amount * 0.65;
    this.driveOut.gain.value = 1 / (1 + amount * 0.25);
  }

  divisionToSeconds(div, bpm) {
    const beat = 60 / bpm;
    switch (div) {
      case '1/4':  return beat;
      case '1/8':  return beat * 0.5;
      case '1/8D': return beat * 0.75;
      case '1/16': return beat * 0.25;
      default:     return beat * 0.5;
    }
  }

  applyAllParams() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = this.state;

    this.inputGain.gain.setTargetAtTime(s.inputGain, t, 0.02);
    this.masterGain.gain.setTargetAtTime(s.masterGain, t, 0.02);

    if (this.autotuneNode) {
      const p = this.autotuneNode.parameters;
      p.get('enabled').setValueAtTime(s.autotune.enabled ? 1 : 0, t);
      p.get('retuneSpeed').setTargetAtTime(s.autotune.retuneSpeed, t, 0.01);
      p.get('amount').setTargetAtTime(s.autotune.amount, t, 0.015);
      p.get('humanize').setTargetAtTime(s.autotune.humanize, t, 0.02);
      p.get('key').setValueAtTime(s.key, t);
      p.get('harmonyInterval').setValueAtTime(s.harmony.interval, t);
      p.get('harmonyMix').setTargetAtTime(s.harmony.enabled ? s.harmony.mix : 0, t, 0.02);
      p.get('subMix').setTargetAtTime(s.harmony.enabled ? s.harmony.subMix : 0, t, 0.02);

      const scaleObj = SCALES[s.scale] || SCALES.minor;
      this.autotuneNode.port.postMessage({ intervals: scaleObj.intervals });
    }

    // Doubler / Width & Tape Flutter
    const w = s.harmony.enabled ? s.harmony.width : 0;
    this.doublerDry.gain.setTargetAtTime(1.0 - w * 0.25, t, 0.02);
    this.doublerWetL.gain.setTargetAtTime(w * 0.55, t, 0.02);
    this.doublerWetR.gain.setTargetAtTime(w * 0.55, t, 0.02);
    this.flutterDepthL.gain.setTargetAtTime(0.0005 + s.tone.flutter * 0.0055, t, 0.03);
    this.flutterDepthR.gain.setTargetAtTime(0.0005 + s.tone.flutter * 0.0062, t, 0.03);

    // Tone & Filter
    this.updateDriveCurve(s.tone.drive);
    this.airEQ.gain.setTargetAtTime(s.tone.air, t, 0.02);
    this.filterLP.frequency.setTargetAtTime(Math.max(180, Math.min(20000, s.tone.filterCutoff)), t, 0.025);
    this.filterLP.Q.setTargetAtTime(s.tone.filterRes, t, 0.025);
    this.filterHP.frequency.setTargetAtTime(Math.max(20, Math.min(4000, s.tone.hpCutoff)), t, 0.025);

    // Stereo Tape Delay
    const dSec = s.delay.sync
      ? this.divisionToSeconds(s.delay.division, s.bpm)
      : Math.max(0.04, Math.min(1.6, s.delay.timeMs / 1000));
    this.delayL.delayTime.setTargetAtTime(dSec, t, 0.04);
    this.delayR.delayTime.setTargetAtTime(dSec * 0.995, t, 0.04);
    const fb = s.delay.enabled ? Math.min(0.84, s.delay.feedback) : 0;
    this.delayFbL.gain.setTargetAtTime(fb, t, 0.025);
    this.delayFbR.gain.setTargetAtTime(fb, t, 0.025);
    this.delayToneL.frequency.setTargetAtTime(s.delay.tone, t, 0.025);
    this.delayToneR.frequency.setTargetAtTime(s.delay.tone, t, 0.025);
    this.delayWet.gain.setTargetAtTime(s.delay.enabled ? s.delay.mix * 0.85 : 0, t, 0.025);

    // Shimmer & Hall Reverb
    const targetIR = this.irBuffers[s.reverb.type];
    if (targetIR && this.reverbConvolver.buffer !== targetIR) {
      this.reverbConvolver.buffer = targetIR;
    }
    this.reverbPreDelay.delayTime.setTargetAtTime(s.reverb.preDelay, t, 0.025);
    this.reverbDamp.frequency.setTargetAtTime(s.reverb.damping, t, 0.025);
    this.reverbWet.gain.setTargetAtTime(s.reverb.enabled ? s.reverb.mix * 1.15 : 0, t, 0.025);
    if (this.shimmerGain) {
      const sh = s.reverb.enabled ? Math.min(0.46, s.reverb.shimmer * 0.46) : 0;
      this.shimmerGain.gain.setTargetAtTime(sh, t, 0.04);
    }
  }

  // --- MICROPHONE CONTROL ---
  async toggleMic() {
    await this.ensureContext();
    if (this.micActive) {
      this.stopMic();
      return false;
    }
    try {
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          latency: 0,
        },
      });
      this.micSource = this.ctx.createMediaStreamSource(this.micStream);
      this.micSource.connect(this.inputGain);
      this.micActive = true;
      return true;
    } catch (err) {
      console.error('Mic error:', err);
      throw err;
    }
  }

  stopMic() {
    if (this.micSource) {
      this.micSource.disconnect();
      this.micSource = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((tr) => tr.stop());
      this.micStream = null;
    }
    this.micActive = false;
  }

  setMuted(mute) {
    this.muted = mute;
    if (this.monitorGain && this.ctx) {
      this.monitorGain.gain.setTargetAtTime(mute ? 0 : 1, this.ctx.currentTime, 0.015);
    }
  }

  // --- TEST-SÅNGARE (test effects without microphone!) ---
  async toggleTestTone() {
    await this.ensureContext();
    if (this.testToneActive) {
      this.stopTestTone();
      return false;
    }
    this.testToneActive = true;
    const scaleObj = SCALES[this.state.scale] || SCALES.minor;
    const baseMidi = 48 + this.state.key; // C3..B3 range (nice vocal register)
    const melodyPattern = [0, 2, 3, 4, 2, 4, 5, 3];
    let step = 0;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const sub = this.ctx.createOscillator();
    sub.type = 'triangle';
    const formant1 = this.ctx.createBiquadFilter();
    formant1.type = 'bandpass';
    formant1.frequency.value = 720;
    formant1.Q.value = 3.2;
    const formant2 = this.ctx.createBiquadFilter();
    formant2.type = 'bandpass';
    formant2.frequency.value = 1480;
    formant2.Q.value = 4.0;
    const vEnv = this.ctx.createGain();
    vEnv.gain.value = 0;

    osc.connect(formant1).connect(vEnv);
    osc.connect(formant2).connect(vEnv);
    sub.connect(vEnv);
    vEnv.connect(this.inputGain);
    osc.start();
    sub.start();

    const triggerNote = () => {
      if (!this.testToneActive) return;
      const now = this.ctx.currentTime;
      const deg = melodyPattern[step % melodyPattern.length];
      const iv = scaleObj.intervals[deg % scaleObj.intervals.length];
      // Deliberately detune slightly so you can HEAR the Auto-Tune snapping it!
      const detuneDrift = (Math.sin(step * 1.9) * 0.38);
      const midi = baseMidi + iv + detuneDrift;
      const freq = 440 * Math.pow(2, (midi - 69) / 12);

      osc.frequency.setTargetAtTime(freq, now, 0.045);
      sub.frequency.setTargetAtTime(freq * 0.5, now, 0.045);
      formant1.frequency.setTargetAtTime(620 + (step % 3) * 190, now, 0.08);
      vEnv.gain.cancelScheduledValues(now);
      vEnv.gain.setValueAtTime(0.001, now);
      vEnv.gain.linearRampToValueAtTime(0.24, now + 0.05);
      vEnv.gain.exponentialRampToValueAtTime(0.09, now + 0.52);
      vEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      step++;
    };

    triggerNote();
    this.testToneTimer = setInterval(triggerNote, 780);
    this.testToneNodes = { osc, sub, vEnv };
    return true;
  }

  stopTestTone() {
    this.testToneActive = false;
    if (this.testToneTimer) {
      clearInterval(this.testToneTimer);
      this.testToneTimer = null;
    }
    if (this.testToneNodes) {
      const { osc, sub, vEnv } = this.testToneNodes;
      const now = this.ctx.currentTime;
      vEnv.gain.setTargetAtTime(0, now, 0.03);
      setTimeout(() => {
        try { osc.stop(); sub.stop(); } catch (_) {}
      }, 150);
      this.testToneNodes = null;
    }
  }

  // --- AMBIENT KEY DRONE (sing autotune over a warm root pad!) ---
  async toggleDrone() {
    await this.ensureContext();
    if (this.droneActive) {
      this.stopDrone();
      return false;
    }
    this.droneActive = true;
    this.startDroneVoices();
    return true;
  }

  startDroneVoices() {
    if (!this.droneActive) return;
    this.stopDroneVoicesOnly();
    const c = this.ctx;
    const now = c.currentTime;
    const scaleObj = SCALES[this.state.scale] || SCALES.minor;
    const rootMidi = 36 + this.state.key; // C2..B2
    const thirdIv = scaleObj.intervals[2] || 3;
    const fifthIv = scaleObj.intervals[4] || 7;
    const notes = [rootMidi, rootMidi + fifthIv, rootMidi + 12 + thirdIv];

    const gain = c.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 1.2);

    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 580;
    lp.Q.value = 1.4;

    const lfo = c.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = c.createGain();
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain).connect(lp.frequency);
    lfo.start();

    const oscs = notes.map((m, idx) => {
      const o = c.createOscillator();
      o.type = idx === 0 ? 'sawtooth' : 'triangle';
      o.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
      o.detune.value = (idx - 1) * 7;
      o.connect(lp);
      o.start();
      return o;
    });

    lp.connect(gain);
    gain.connect(this.musicBus);
    gain.connect(this.synthReverbSend);
    this.droneNodes = { gain, oscs, lfo };
  }

  stopDroneVoicesOnly() {
    if (this.droneNodes) {
      const { gain, oscs, lfo } = this.droneNodes;
      const now = this.ctx.currentTime;
      gain.gain.setTargetAtTime(0, now, 0.25);
      setTimeout(() => {
        oscs.forEach((o) => { try { o.stop(); } catch (_) {} });
        try { lfo.stop(); } catch (_) {}
      }, 900);
      this.droneNodes = null;
    }
  }

  stopDrone() {
    this.droneActive = false;
    this.stopDroneVoicesOnly();
  }

  // --- LIVE CHORD / SYNTH PADS ---
  async playChord(degree, voiceType = 'pad') {
    await this.ensureContext();
    this.stopChord(degree);

    const c = this.ctx;
    const now = c.currentTime;
    const scaleObj = SCALES[this.state.scale] || SCALES.minor;
    const len = scaleObj.intervals.length;

    const rootMidi = 48 + this.state.key;
    const buildNote = (d) => {
      const oct = Math.floor(d / len);
      const iv = scaleObj.intervals[((d % len) + len) % len];
      return rootMidi + oct * 12 + iv;
    };
    const chordNotes = [
      buildNote(degree),
      buildNote(degree + 2),
      buildNote(degree + 4),
      buildNote(degree + 6),
    ];

    const out = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';

    if (voiceType === 'keys') {
      lp.frequency.setValueAtTime(2400, now);
      lp.frequency.exponentialRampToValueAtTime(900, now + 0.9);
      out.gain.setValueAtTime(0.001, now);
      out.gain.linearRampToValueAtTime(0.18, now + 0.015);
      out.gain.exponentialRampToValueAtTime(0.09, now + 0.6);
    } else if (voiceType === 'sub') {
      lp.frequency.value = 320;
      out.gain.setValueAtTime(0.001, now);
      out.gain.linearRampToValueAtTime(0.28, now + 0.04);
    } else {
      lp.frequency.value = 1150;
      lp.Q.value = 0.8;
      out.gain.setValueAtTime(0.001, now);
      out.gain.linearRampToValueAtTime(0.15, now + 0.25);
    }

    const oscs = chordNotes.map((m, idx) => {
      if (voiceType === 'sub' && idx > 0) return null;
      const o = c.createOscillator();
      o.type = voiceType === 'keys' ? 'triangle' : (voiceType === 'sub' ? 'sine' : 'sawtooth');
      const midi = voiceType === 'sub' ? m - 12 : m;
      o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
      o.detune.value = voiceType === 'pad' ? (idx - 1.5) * 9 : (idx % 2 === 0 ? -3 : 3);
      o.connect(lp);
      o.start(now);
      return o;
    }).filter(Boolean);

    lp.connect(out);
    out.connect(this.musicBus);
    if (voiceType !== 'sub') out.connect(this.synthReverbSend);
    this.activeVoices.set(degree, { out, oscs });
  }

  stopChord(degree) {
    const v = this.activeVoices.get(degree);
    if (!v || !this.ctx) return;
    const now = this.ctx.currentTime;
    v.out.gain.cancelScheduledValues(now);
    v.out.gain.setTargetAtTime(0, now, 0.22);
    setTimeout(() => {
      v.oscs.forEach((o) => { try { o.stop(); } catch (_) {} });
    }, 800);
    this.activeVoices.delete(degree);
  }

  // --- RECORD LIVE TAKE (MediaRecorder) ---
  async startTakeRecording() {
    await this.ensureContext();
    this.recordedChunks = [];
    const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';
    this.mediaRecorder = new MediaRecorder(this.recordDest.stream, { mimeType: mime });
    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.recordedChunks.push(e.data);
    };
    this.mediaRecorder.start(100);
    this.isRecordingTake = true;
  }

  stopTakeRecording() {
    return new Promise((resolve) => {
      if (!this.mediaRecorder || !this.isRecordingTake) {
        resolve(null);
        return;
      }
      this.mediaRecorder.onstop = () => {
        this.isRecordingTake = false;
        const blob = new Blob(this.recordedChunks, { type: this.mediaRecorder.mimeType });
        resolve(URL.createObjectURL(blob));
      };
      this.mediaRecorder.stop();
    });
  }

  // --- 4-TRACK SYNCED LOOPER ---
  getLoopDuration() {
    return (60 / this.state.bpm) * 4 * this.loopBars;
  }

  async toggleTrackRecord(trackIdx) {
    await this.ensureContext();
    const tr = this.tracks[trackIdx];
    if (!tr) return;

    if (this.activeRecTrack === trackIdx) {
      // Stop recording immediately and bake buffer
      this.finishTrackRecording();
      return;
    }

    if (this.activeRecTrack >= 0) {
      this.finishTrackRecording();
    }

    // Start recording this track
    this.activeRecTrack = trackIdx;
    this.recChunks = [];
    this.recLength = 0;
    tr.state = tr.buffer ? 'overdub' : 'recording';

    if (!this.loopPlaying) {
      this.loopStartTime = this.ctx.currentTime;
      this.loopPlaying = true;
    }

    if (this.loopCapture) {
      this.loopCapture.port.postMessage({ recording: true });
    }

    const durMs = this.getLoopDuration() * 1000;
    clearTimeout(this.loopRecTimer);
    this.loopRecTimer = setTimeout(() => {
      if (this.activeRecTrack === trackIdx) {
        this.finishTrackRecording();
      }
    }, durMs);

    if (this.onLoopUpdate) this.onLoopUpdate(this.tracks);
  }

  finishTrackRecording() {
    clearTimeout(this.loopRecTimer);
    const idx = this.activeRecTrack;
    if (idx < 0) return;
    if (this.loopCapture) {
      this.loopCapture.port.postMessage({ recording: false });
    }
    const tr = this.tracks[idx];
    this.activeRecTrack = -1;

    if (this.recLength > 0) {
      const sr = this.ctx.sampleRate;
      const targetLen = Math.max(this.recLength, Math.floor(this.getLoopDuration() * sr));
      const newBuf = this.ctx.createBuffer(1, targetLen, sr);
      const data = newBuf.getChannelData(0);

      // Copy existing buffer if overdubbing
      if (tr.buffer) {
        const old = tr.buffer.getChannelData(0);
        for (let i = 0; i < Math.min(old.length, targetLen); i++) {
          data[i] = old[i];
        }
      }

      let offset = 0;
      for (const chunk of this.recChunks) {
        for (let i = 0; i < chunk.length && offset < targetLen; i++) {
          data[offset] = Math.max(-1, Math.min(1, data[offset] + chunk[i]));
          offset++;
        }
      }

      tr.buffer = newBuf;
      tr.state = 'playing';
      this.restartTrackPlayback(idx);
    } else {
      tr.state = tr.buffer ? 'playing' : 'empty';
    }

    this.recChunks = [];
    this.recLength = 0;
    if (this.onLoopUpdate) this.onLoopUpdate(this.tracks);
  }

  restartTrackPlayback(idx) {
    const tr = this.tracks[idx];
    if (tr.source) {
      try { tr.source.stop(); } catch (_) {}
      tr.source = null;
    }
    if (!tr.buffer || !this.ctx) return;
    if (!tr.gainNode) {
      tr.gainNode = this.ctx.createGain();
      tr.gainNode.connect(this.musicBus);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = tr.buffer;
    src.loop = true;
    src.connect(tr.gainNode);
    const dur = tr.buffer.duration;
    const elapsed = (this.ctx.currentTime - this.loopStartTime) % dur;
    src.start(0, Math.max(0, elapsed));
    tr.source = src;
    this.updateTrackGains();
  }

  updateTrackGains() {
    if (!this.ctx) return;
    const anySolo = this.tracks.some((t) => t.solo);
    this.tracks.forEach((tr) => {
      if (!tr.gainNode) return;
      const audible = anySolo ? tr.solo : !tr.muted;
      tr.gainNode.gain.setTargetAtTime(audible ? tr.volume : 0, this.ctx.currentTime, 0.015);
    });
  }

  clearTrack(idx) {
    const tr = this.tracks[idx];
    if (!tr) return;
    if (this.activeRecTrack === idx) {
      clearTimeout(this.loopRecTimer);
      if (this.loopCapture) this.loopCapture.port.postMessage({ recording: false });
      this.activeRecTrack = -1;
    }
    if (tr.source) {
      try { tr.source.stop(); } catch (_) {}
      tr.source = null;
    }
    tr.buffer = null;
    tr.state = 'empty';
    tr.muted = false;
    tr.solo = false;
    if (this.onLoopUpdate) this.onLoopUpdate(this.tracks);
  }

  clearAllTracks() {
    this.tracks.forEach((_, i) => this.clearTrack(i));
  }

  // --- SYNTHESIZED DRUM MACHINE ---
  async toggleDrums() {
    await this.ensureContext();
    if (this.drumPlaying) {
      this.drumPlaying = false;
      clearInterval(this.drumTimer);
      this.drumTimer = null;
      return false;
    }
    this.drumPlaying = true;
    this.drumStep = 0;
    this.drumNextTime = this.ctx.currentTime + 0.04;
    this.drumTimer = setInterval(() => this.scheduleDrums(), 25);
    return true;
  }

  scheduleDrums() {
    if (!this.drumPlaying || !this.ctx) return;
    const secPerStep = (60 / this.state.bpm) * 0.25; // 16th note
    while (this.drumNextTime < this.ctx.currentTime + 0.1) {
      const s = this.drumStep;
      const t = this.drumNextTime;
      if (this.drumPatterns.kick[s])  this.playKick(t);
      if (this.drumPatterns.snare[s]) this.playSnare(t);
      if (this.drumPatterns.hat[s])   this.playHat(t);
      if (this.drumPatterns.clap[s])  this.playClap(t);
      if (this.metronomeEnabled && s % 4 === 0) {
        this.playClick(t, s === 0);
      }
      if (this.onStep) this.onStep(s);
      this.drumNextTime += secPerStep;
      this.drumStep = (this.drumStep + 1) % 16;
    }
  }

  playKick(t) {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(145, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.14);
    g.gain.setValueAtTime(0.95 * this.drumVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    o.connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.36);
  }

  playSnare(t) {
    const c = this.ctx;
    const buf = c.createBuffer(1, c.sampleRate * 0.15, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = c.createBufferSource();
    n.buffer = buf;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1100;
    const g = c.createGain();
    g.gain.setValueAtTime(0.42 * this.drumVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    n.connect(hp).connect(g).connect(this.musicBus);
    n.start(t);

    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(210, t);
    o.frequency.exponentialRampToValueAtTime(110, t + 0.08);
    const og = c.createGain();
    og.gain.setValueAtTime(0.32 * this.drumVolume, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(og).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.11);
  }

  playHat(t) {
    const c = this.ctx;
    const buf = c.createBuffer(1, c.sampleRate * 0.055, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = c.createBufferSource();
    n.buffer = buf;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;
    const g = c.createGain();
    g.gain.setValueAtTime(0.2 * this.drumVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    n.connect(hp).connect(g).connect(this.musicBus);
    n.start(t);
  }

  playClap(t) {
    const c = this.ctx;
    [0, 0.012, 0.024].forEach((off, idx) => {
      const buf = c.createBuffer(1, c.sampleRate * 0.1, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const n = c.createBufferSource();
      n.buffer = buf;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1450;
      bp.Q.value = 1.6;
      const g = c.createGain();
      g.gain.setValueAtTime((idx === 2 ? 0.34 : 0.2) * this.drumVolume, t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + (idx === 2 ? 0.14 : 0.04));
      n.connect(bp).connect(g).connect(this.musicBus);
      n.start(t + off);
    });
  }

  playClick(t, downbeat) {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = downbeat ? 1120 : 760;
    g.gain.setValueAtTime(downbeat ? 0.22 : 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    o.connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.05);
  }
}

window.KLANG_NOTES = NOTE_NAMES;
window.KLANG_SCALES = SCALES;
window.AudioEngine = AudioEngine;
