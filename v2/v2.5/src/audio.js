(function () {
  'use strict';

  /**
   * Offline Web Audio API polyphonic synthesizer + synthesized drum patterns.
   * Zero external samples, 100% offline.
   */
  class SynthEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.masterFilter = null;
      this.noiseBuffer = null;

      this.tone = 'rhodes';
      this.drumStyle = 'metronome';
      this.tuningSystem = '12tet';
      this.tuningRootPc = 0;
      this.volume = 0.72;
      this.drumVolume = 0.78;
      this.loopVolume = 0.8;
      this.progVolume = 0.8;
      this.drumGain = null;
      this.loopGain = null;
      this.progGain = null;
      this.reverbNode = null;
      this.reverbFilter = null;
      this.reverbGain = null;
      this.fx = { reverb: 20, delay: 0, chorus: 0, filter: 0, drive: 0 };
      this.fxDriveNode = null;
      this.fxDriveDry = null;
      this.fxDriveWet = null;
      this.fxFilterNode = null;
      this.fxChorusDelay = null;
      this.fxChorusWet = null;
      this.fxChorusLfo = null;
      this.fxChorusLfoGain = null;
      this.fxDelayNode = null;
      this.fxDelayFeedback = null;
      this.fxDelayWet = null;
      this.postFxBus = null;
      this.analyserL = null;
      this.analyserR = null;
      this.scopeSplitter = null;
      this.scopePhaseDelay = null;
      this.recordDest = null;
      this.mediaRecorder = null;
      this.recordedChunks = [];
      this.activeBakedSources = new Set();

      this.sustainedGroups = new Map();
      this.arpLoops = new Map();
      this.scheduledTimeouts = [];
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();

        // Transparent safety compressor/limiter (strictly after lowered per-voice headroom)
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-3, this.ctx.currentTime);
        this.compressor.knee.setValueAtTime(10, this.ctx.currentTime);
        this.compressor.ratio.setValueAtTime(2, this.ctx.currentTime);
        this.compressor.attack.setValueAtTime(0.02, this.ctx.currentTime);
        this.compressor.release.setValueAtTime(0.28, this.ctx.currentTime);

        this.masterFilter = this.ctx.createBiquadFilter();
        this.masterFilter.type = 'lowpass';
        this.masterFilter.frequency.setValueAtTime(18000, this.ctx.currentTime);
        this.masterFilter.Q.setValueAtTime(0.6, this.ctx.currentTime);

        // Single master gain controlling ALL 4 audio sources
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);

        // Clean post-FX bus with gentle makeup gain feeding safety limiter, oscilloscope, and layer baker
        this.postFxBus = this.ctx.createGain();
        this.postFxBus.gain.setValueAtTime(1.35, this.ctx.currentTime);
        this.postFxBus.connect(this.compressor);
        this.compressor.connect(this.masterGain);

        // Post-FX stereo Lissajous / XY vectorscope tap (1.5 ms Y-axis delay in visualizer branch ONLY)
        this.scopeSplitter = this.ctx.createChannelSplitter(2);
        this.scopePhaseDelay = this.ctx.createDelay(0.05);
        this.scopePhaseDelay.delayTime.setValueAtTime(0.0015, this.ctx.currentTime);
        this.analyserL = this.ctx.createAnalyser();
        this.analyserR = this.ctx.createAnalyser();
        this.analyserL.fftSize = 2048;
        this.analyserR.fftSize = 2048;
        this.postFxBus.connect(this.scopeSplitter);
        this.scopeSplitter.connect(this.analyserL, 0);
        this.scopeSplitter.connect(this.scopePhaseDelay, 1);
        this.scopePhaseDelay.connect(this.analyserR);

        if (typeof this.ctx.createMediaStreamDestination === 'function') {
          this.recordDest = this.ctx.createMediaStreamDestination();
          this.postFxBus.connect(this.recordDest);
        }

        // 5-FX Chain: Drive (clean bypass at 0%) -> Filter (log 19.5kHz..240Hz, Q=1.9) -> Dry + Chorus + Delay + Reverb -> postFxBus
        this.fxDriveNode = this.ctx.createWaveShaper();
        this.fxDriveNode.curve = this._createDriveCurve(this.fx.drive);
        this.fxDriveNode.oversample = '2x';
        this.fxDriveDry = this.ctx.createGain();
        this.fxDriveWet = this.ctx.createGain();
        this.fxDriveDry.gain.setValueAtTime(this.fx.drive > 0 ? 0 : 1, this.ctx.currentTime);
        this.fxDriveWet.gain.setValueAtTime(this.fx.drive > 0 ? 1 : 0, this.ctx.currentTime);

        this.fxFilterNode = this.ctx.createBiquadFilter();
        this.fxFilterNode.type = 'lowpass';
        this.fxFilterNode.frequency.setValueAtTime(this._filterFreqFromPct(this.fx.filter), this.ctx.currentTime);
        this.fxFilterNode.Q.setValueAtTime(1.9, this.ctx.currentTime);

        this.fxChorusDelay = this.ctx.createDelay(0.1);
        this.fxChorusDelay.delayTime.setValueAtTime(0.018, this.ctx.currentTime);
        this.fxChorusWet = this.ctx.createGain();
        this.fxChorusWet.gain.setValueAtTime(this._chorusWetFromPct(this.fx.chorus), this.ctx.currentTime);
        this.fxChorusLfo = this.ctx.createOscillator();
        this.fxChorusLfo.type = 'sine';
        this.fxChorusLfo.frequency.setValueAtTime(0.85, this.ctx.currentTime);
        this.fxChorusLfoGain = this.ctx.createGain();
        this.fxChorusLfoGain.gain.setValueAtTime(this._chorusDepthFromPct(this.fx.chorus), this.ctx.currentTime);
        this.fxChorusLfo.connect(this.fxChorusLfoGain);
        this.fxChorusLfoGain.connect(this.fxChorusDelay.delayTime);
        this.fxChorusLfo.start();

        this.fxDelayNode = this.ctx.createDelay(1.2);
        this.fxDelayNode.delayTime.setValueAtTime(0.32, this.ctx.currentTime);
        const delayTone = this.ctx.createBiquadFilter();
        delayTone.type = 'lowpass';
        delayTone.frequency.setValueAtTime(2800, this.ctx.currentTime);
        this.fxDelayFeedback = this.ctx.createGain();
        this.fxDelayFeedback.gain.setValueAtTime(this._delayFeedbackFromPct(this.fx.delay), this.ctx.currentTime);
        this.fxDelayWet = this.ctx.createGain();
        this.fxDelayWet.gain.setValueAtTime(this._delayWetFromPct(this.fx.delay), this.ctx.currentTime);
        this.fxDelayNode.connect(delayTone);
        delayTone.connect(this.fxDelayFeedback);
        this.fxDelayFeedback.connect(this.fxDelayNode);
        delayTone.connect(this.fxDelayWet);

        // Built-in soft algorithmic reverb (sits in live FX bus -> postFxBus)
        this.reverbNode = this.ctx.createConvolver();
        this.reverbNode.buffer = this._createSoftReverbIR(this.ctx, 1.65, 2.8);
        this.reverbFilter = this.ctx.createBiquadFilter();
        this.reverbFilter.type = 'lowpass';
        this.reverbFilter.frequency.setValueAtTime(3400, this.ctx.currentTime);
        this.reverbGain = this.ctx.createGain();
        this.reverbGain.gain.setValueAtTime(this._reverbGainFromPct(this.fx.reverb), this.ctx.currentTime);
        this.reverbNode.connect(this.reverbFilter);
        this.reverbFilter.connect(this.reverbGain);
        this.reverbGain.connect(this.postFxBus);

        // Connect Drive (parallel clean bypass) -> Filter -> Dry + Chorus + Delay + Reverb -> postFxBus
        this.masterFilter.connect(this.fxDriveDry);
        this.masterFilter.connect(this.fxDriveNode);
        this.fxDriveNode.connect(this.fxDriveWet);
        this.fxDriveDry.connect(this.fxFilterNode);
        this.fxDriveWet.connect(this.fxFilterNode);

        this.fxFilterNode.connect(this.postFxBus);
        this.fxFilterNode.connect(this.fxChorusDelay);
        this.fxChorusDelay.connect(this.fxChorusWet);
        this.fxChorusWet.connect(this.postFxBus);
        this.fxFilterNode.connect(this.fxDelayNode);
        this.fxDelayWet.connect(this.postFxBus);
        this.fxFilterNode.connect(this.reverbNode);

        // Metronome Click -> drumGain -> masterGain (SKIPS live FX!)
        this.drumGain = this.ctx.createGain();
        this.drumGain.gain.setValueAtTime(this.drumVolume, this.ctx.currentTime);
        this.drumGain.connect(this.masterGain);

        // Recorded Baked Audio Layers -> loopGain -> masterGain (SKIPS live FX!)
        this.loopGain = this.ctx.createGain();
        this.loopGain.gain.setValueAtTime(this.loopVolume, this.ctx.currentTime);
        this.loopGain.connect(this.masterGain);

        // Progression Loop -> progGain -> masterFilter (USES live FX -> postFxBus -> masterGain!)
        this.progGain = this.ctx.createGain();
        this.progGain.gain.setValueAtTime(this.progVolume, this.ctx.currentTime);
        this.progGain.connect(this.masterFilter);

        // Pre-generate short white-noise buffer for hi-hats & snares
        const len = Math.floor(this.ctx.sampleRate * 0.25);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    _createSoftReverbIR(ctx, durationSec = 1.65, decay = 2.8) {
      const rate = ctx.sampleRate;
      const length = Math.max(1, Math.floor(rate * durationSec));
      const ir = ctx.createBuffer(2, length, rate);
      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < length; i++) {
          const t = i / length;
          const env = Math.pow(1 - t, decay) * Math.min(1, i / (rate * 0.012));
          const white = Math.random() * 2 - 1;
          lp = lp * 0.55 + white * 0.45;
          data[i] = lp * env;
        }
      }
      return ir;
    }

    _reverbGainFromPct(pct) { return Math.max(0, Math.min(1, pct / 100)) * 0.72; }
    _delayWetFromPct(pct) { return Math.max(0, Math.min(1, pct / 100)) * 0.55; }
    _delayFeedbackFromPct(pct) { return Math.max(0, Math.min(1, pct / 100)) * 0.58; }
    _chorusWetFromPct(pct) { return Math.max(0, Math.min(1, pct / 100)) * 0.55; }
    _chorusDepthFromPct(pct) { return Math.max(0, Math.min(1, pct / 100)) * 0.0055; }
    _filterFreqFromPct(pct) {
      const n = Math.max(0, Math.min(1, pct / 100));
      return 19500 * Math.pow(240 / 19500, n);
    }
    _createDriveCurve(pct) {
      const n = Math.max(0, Math.min(1, pct / 100));
      const samples = 1024;
      const curve = new Float32Array(samples);
      const amount = n * 28;
      for (let i = 0; i < samples; i++) {
        const x = (i * 2) / samples - 1;
        curve[i] = amount <= 0.01 ? x : Math.tanh(x * (1 + amount)) / Math.tanh(1 + amount * 0.35);
      }
      return curve;
    }

    setFx(fxId, pct) {
      if (!(fxId in this.fx)) return;
      const clamped = Math.max(0, Math.min(100, Math.round(pct)));
      this.fx[fxId] = clamped;
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const tc = clamped === 0 ? 0.002 : 0.015;
      if (fxId === 'reverb' && this.reverbGain) {
        this.reverbGain.gain.cancelScheduledValues(now);
        this.reverbGain.gain.setTargetAtTime(this._reverbGainFromPct(clamped), now, tc);
      } else if (fxId === 'delay' && this.fxDelayWet && this.fxDelayFeedback) {
        this.fxDelayWet.gain.cancelScheduledValues(now);
        this.fxDelayFeedback.gain.cancelScheduledValues(now);
        this.fxDelayWet.gain.setTargetAtTime(this._delayWetFromPct(clamped), now, tc);
        this.fxDelayFeedback.gain.setTargetAtTime(this._delayFeedbackFromPct(clamped), now, tc);
      } else if (fxId === 'chorus' && this.fxChorusWet && this.fxChorusLfoGain) {
        this.fxChorusWet.gain.cancelScheduledValues(now);
        this.fxChorusLfoGain.gain.cancelScheduledValues(now);
        this.fxChorusWet.gain.setTargetAtTime(this._chorusWetFromPct(clamped), now, tc);
        this.fxChorusLfoGain.gain.setTargetAtTime(this._chorusDepthFromPct(clamped), now, tc);
      } else if (fxId === 'filter' && this.fxFilterNode) {
        this.fxFilterNode.frequency.cancelScheduledValues(now);
        this.fxFilterNode.frequency.setTargetAtTime(this._filterFreqFromPct(clamped), now, 0.012);
      } else if (fxId === 'drive' && this.fxDriveNode) {
        this.fxDriveNode.curve = this._createDriveCurve(clamped);
        if (this.fxDriveDry && this.fxDriveWet) {
          this.fxDriveDry.gain.cancelScheduledValues(now);
          this.fxDriveWet.gain.cancelScheduledValues(now);
          this.fxDriveDry.gain.setTargetAtTime(clamped > 0 ? 0 : 1, now, 0.002);
          this.fxDriveWet.gain.setTargetAtTime(clamped > 0 ? 1 : 0, now, 0.002);
        }
      }
    }

    getVectorscopeData(outX, outY) {
      if (!this.analyserL || !this.analyserR || !outX || !outY) return false;
      this.analyserL.getFloatTimeDomainData(outX);
      this.analyserR.getFloatTimeDomainData(outY);
      return true;
    }

    startLayerAudioBake() {
      this.ensureContext();
      if (!this.recordDest || typeof MediaRecorder === 'undefined') return false;
      try {
        this.recordedChunks = [];
        const mr = new MediaRecorder(this.recordDest.stream);
        mr.ondataavailable = (e) => { if (e.data && e.data.size > 0) this.recordedChunks.push(e.data); };
        this.mediaRecorder = mr;
        mr.start();
        return true;
      } catch (_) {
        this.mediaRecorder = null;
        return false;
      }
    }

    stopLayerAudioBake() {
      return new Promise((resolve) => {
        const mr = this.mediaRecorder;
        this.mediaRecorder = null;
        if (!mr || mr.state === 'inactive') { resolve(null); return; }
        mr.onstop = async () => {
          try {
            const blob = new Blob(this.recordedChunks, { type: mr.mimeType || 'audio/webm' });
            this.recordedChunks = [];
            if (!blob.size || !this.ctx) { resolve(null); return; }
            const arr = await blob.arrayBuffer();
            const audioBuf = await this.ctx.decodeAudioData(arr);
            resolve(audioBuf);
          } catch (_) {
            resolve(null);
          }
        };
        try { mr.stop(); } catch (_) { resolve(null); }
      });
    }

    playBakedBuffer(audioBuffer) {
      if (!audioBuffer || !this.ctx || !this.loopGain) return null;
      const src = this.ctx.createBufferSource();
      src.buffer = audioBuffer;
      src.connect(this.loopGain);
      this.activeBakedSources.add(src);
      src.onended = () => this.activeBakedSources.delete(src);
      try { src.start(0); } catch (_) {}
      return src;
    }

    stopAllBakedSources() {
      for (const src of Array.from(this.activeBakedSources)) {
        try { src.stop(); } catch (_) {}
      }
      this.activeBakedSources.clear();
    }

    getFx(fxId) {
      return this.fx[fxId] ?? 0;
    }

    setTone(toneId) {
      this.tone = toneId;
    }

    setDrumStyle(styleId) {
      this.drumStyle = styleId;
    }

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, v));
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
      }
    }

    setDrumVolume(v) {
      this.drumVolume = Math.max(0, Math.min(1, v));
      if (this.drumGain && this.ctx) {
        this.drumGain.gain.setTargetAtTime(this.drumVolume, this.ctx.currentTime, 0.02);
      }
    }

    setLoopVolume(v) {
      this.loopVolume = Math.max(0, Math.min(1, v));
      if (this.loopGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.loopGain.gain.cancelScheduledValues(now);
        this.loopGain.gain.setTargetAtTime(this.loopVolume, now, 0.015);
      }
    }

    setProgVolume(v) {
      this.progVolume = Math.max(0, Math.min(1, v));
      if (this.progGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.progGain.gain.cancelScheduledValues(now);
        this.progGain.gain.setTargetAtTime(this.progVolume, now, 0.015);
      }
    }

    setTuning(system, rootPc = this.tuningRootPc) {
      this.tuningSystem = system === 'just' ? 'just' : '12tet';
      this.tuningRootPc = ((rootPc % 12) + 12) % 12;
    }

    setTuningRoot(rootPc) {
      this.tuningRootPc = ((rootPc % 12) + 12) % 12;
    }

    midiToFreq(midi) {
      if (this.tuningSystem !== 'just') {
        return 440 * Math.pow(2, (midi - 69) / 12);
      }
      const JI_RATIOS = [
        1 / 1,   // 0: Unison
        16 / 15, // 1: m2
        9 / 8,   // 2: M2
        6 / 5,   // 3: m3
        5 / 4,   // 4: M3
        4 / 3,   // 5: P4
        45 / 32, // 6: Tritone
        3 / 2,   // 7: P5
        8 / 5,   // 8: m6
        5 / 3,   // 9: M6
        9 / 5,   // 10: m7
        15 / 8,  // 11: M7
      ];
      const rootMidi = 60 + this.tuningRootPc;
      const rootBaseFreq = 440 * Math.pow(2, (rootMidi - 69) / 12);
      const diff = midi - rootMidi;
      const octaveDiff = Math.floor(diff / 12);
      const semitone = ((diff % 12) + 12) % 12;
      return rootBaseFreq * JI_RATIOS[semitone] * Math.pow(2, octaveDiff);
    }

    createVoice(midi, velocity = 0.85, startTime = null, destination = null) {
      const ctx = this.ensureContext();
      if (!ctx) return null;

      const t = startTime ?? ctx.currentTime;
      const freq = this.midiToFreq(midi);
      const vel = Math.max(0.18, Math.min(1, velocity));

      const voiceGain = ctx.createGain();
      const noteFilter = ctx.createBiquadFilter();
      noteFilter.type = 'lowpass';
      const oscs = [];

      const addOsc = (type, f, gainVal = 1, detune = 0) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(f, t);
        if (detune) o.detune.setValueAtTime(detune, t);
        if (gainVal !== 1) {
          const g = ctx.createGain();
          g.gain.setValueAtTime(gainVal, t);
          o.connect(g);
          g.connect(noteFilter);
        } else {
          o.connect(noteFilter);
        }
        oscs.push(o);
        return o;
      };

      switch (this.tone) {
        case 'sine': {
          // Pure fundamental sine with flat sustain envelope (zero harmonic/LFO wobble)
          voiceGain.gain.setValueAtTime(0.0001, t);
          voiceGain.gain.linearRampToValueAtTime(0.28 * vel, t + 0.02);
          voiceGain.gain.setValueAtTime(0.28 * vel, t + 0.02);
          noteFilter.frequency.setValueAtTime(18000, t);
          addOsc('sine', freq);
          break;
        }
        case 'bell': {
          voiceGain.gain.setValueAtTime(0.0001, t);
          voiceGain.gain.linearRampToValueAtTime(0.26 * vel, t + 0.005);
          voiceGain.gain.exponentialRampToValueAtTime(0.08 * vel, t + 0.45);
          voiceGain.gain.setTargetAtTime(0.015 * vel, t + 0.5, 0.8);
          noteFilter.frequency.setValueAtTime(7500, t);
          addOsc('sine', freq);
          const o2 = ctx.createOscillator();
          o2.type = 'sine';
          o2.frequency.setValueAtTime(freq * 2.756, t);
          const g2 = ctx.createGain();
          g2.gain.setValueAtTime(0.14 * vel, t);
          g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
          o2.connect(g2);
          g2.connect(noteFilter);
          oscs.push(o2);
          break;
        }
        case 'saw': {
          voiceGain.gain.setValueAtTime(0.0001, t);
          voiceGain.gain.linearRampToValueAtTime(0.18 * vel, t + 0.015);
          voiceGain.gain.setTargetAtTime(0.12 * vel, t + 0.08, 0.6);
          noteFilter.frequency.setValueAtTime(Math.min(4800, freq * 6), t);
          noteFilter.frequency.exponentialRampToValueAtTime(Math.max(700, freq * 2.2), t + 0.45);
          noteFilter.Q.setValueAtTime(2.2, t);
          addOsc('sawtooth', freq, 0.7, -4);
          addOsc('sawtooth', freq, 0.7, 4);
          break;
        }
        case 'pluck': {
          voiceGain.gain.setValueAtTime(0.0001, t);
          voiceGain.gain.linearRampToValueAtTime(0.32 * vel, t + 0.004);
          voiceGain.gain.exponentialRampToValueAtTime(0.08 * vel, t + 0.14);
          voiceGain.gain.setTargetAtTime(0.02 * vel, t + 0.18, 0.4);
          noteFilter.frequency.setValueAtTime(Math.min(6200, freq * 8), t);
          noteFilter.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 1.7), t + 0.22);
          addOsc('sawtooth', freq, 0.8);
          addOsc('triangle', freq * 2, 0.25);
          break;
        }
        case 'organ': {
          voiceGain.gain.setValueAtTime(0.0001, t);
          voiceGain.gain.linearRampToValueAtTime(0.22 * vel, t + 0.01);
          voiceGain.gain.setValueAtTime(0.21 * vel, t + 0.02);
          noteFilter.frequency.setValueAtTime(3400, t);
          addOsc('sine', freq * 0.5, 0.35);
          addOsc('sine', freq, 0.8);
          addOsc('sine', freq * 2, 0.4);
          addOsc('sine', freq * 3, 0.2);
          break;
        }
        case 'pad': {
          voiceGain.gain.setValueAtTime(0.0001, t);
          voiceGain.gain.linearRampToValueAtTime(0.18 * vel, t + 0.18);
          voiceGain.gain.setTargetAtTime(0.15 * vel, t + 0.28, 1.8);
          noteFilter.frequency.setValueAtTime(Math.min(2600, freq * 3.2 + 380), t);
          noteFilter.Q.setValueAtTime(1.4, t);
          addOsc('sawtooth', freq, 0.65, -7);
          addOsc('sawtooth', freq, 0.65, 7);
          addOsc('triangle', freq * 0.5, 0.28);
          break;
        }
        case 'toypiano': {
          voiceGain.gain.setValueAtTime(0.0001, t);
          voiceGain.gain.linearRampToValueAtTime(0.28 * vel, t + 0.003);
          voiceGain.gain.exponentialRampToValueAtTime(0.07 * vel, t + 0.22);
          voiceGain.gain.setTargetAtTime(0.015 * vel, t + 0.25, 0.35);
          noteFilter.frequency.setValueAtTime(6400, t);
          addOsc('square', freq, 0.4);
          addOsc('sine', freq * 2, 0.45);
          addOsc('sine', freq * 4, 0.14);
          break;
        }
        case 'square': {
          voiceGain.gain.setValueAtTime(0.0001, t);
          voiceGain.gain.linearRampToValueAtTime(0.16 * vel, t + 0.008);
          voiceGain.gain.setTargetAtTime(0.11 * vel, t + 0.06, 0.65);
          noteFilter.frequency.setValueAtTime(Math.min(3600, freq * 5), t);
          addOsc('square', freq, 0.75);
          addOsc('square', freq * 0.5, 0.22, 3);
          break;
        }
        case 'subbass': {
          voiceGain.gain.setValueAtTime(0.0001, t);
          voiceGain.gain.linearRampToValueAtTime(0.36 * vel, t + 0.012);
          voiceGain.gain.setTargetAtTime(0.26 * vel, t + 0.08, 0.9);
          noteFilter.frequency.setValueAtTime(Math.max(260, freq * 2.2), t);
          addOsc('sine', freq * 0.5, 0.95);
          addOsc('triangle', freq, 0.25);
          break;
        }
        case 'marimba': {
          voiceGain.gain.setValueAtTime(0.0001, t);
          voiceGain.gain.linearRampToValueAtTime(0.34 * vel, t + 0.004);
          voiceGain.gain.exponentialRampToValueAtTime(0.04 * vel, t + 0.18);
          voiceGain.gain.setTargetAtTime(0.004 * vel, t + 0.22, 0.18);
          noteFilter.frequency.setValueAtTime(3200, t);
          addOsc('sine', freq, 0.95);
          const o4 = ctx.createOscillator();
          o4.type = 'sine';
          o4.frequency.setValueAtTime(freq * 4, t);
          const g4 = ctx.createGain();
          g4.gain.setValueAtTime(0.18 * vel, t);
          g4.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
          o4.connect(g4);
          g4.connect(noteFilter);
          oscs.push(o4);
          break;
        }
        default: {
          // Warm Rhodes
          voiceGain.gain.setValueAtTime(0.0001, t);
          voiceGain.gain.linearRampToValueAtTime(0.28 * vel, t + 0.008);
          voiceGain.gain.exponentialRampToValueAtTime(0.18 * vel, t + 0.25);
          voiceGain.gain.setTargetAtTime(0.11 * vel, t + 0.28, 1.4);
          noteFilter.frequency.setValueAtTime(Math.min(5200, freq * 6 + 900 * vel), t);
          noteFilter.frequency.exponentialRampToValueAtTime(Math.max(1000, freq * 2.5), t + 0.7);
          addOsc('sine', freq, 0.95);
          const o2 = ctx.createOscillator();
          o2.type = 'triangle';
          o2.frequency.setValueAtTime(freq * 2, t);
          const g2 = ctx.createGain();
          g2.gain.setValueAtTime(0.08 * vel, t);
          g2.gain.exponentialRampToValueAtTime(0.02 * vel, t + 0.85);
          o2.connect(g2);
          g2.connect(noteFilter);
          const tine = ctx.createOscillator();
          tine.type = 'sine';
          tine.frequency.setValueAtTime(freq * 7, t);
          const tg = ctx.createGain();
          tg.gain.setValueAtTime(0.05 * vel, t);
          tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
          tine.connect(tg);
          tg.connect(noteFilter);
          oscs.push(o2, tine);
          break;
        }
      }

      // Clean per-voice headroom (0.20 peak scale so 4-5 note chords stay well under 0 dBFS pre-FX/compressor)
      const voiceTrim = ctx.createGain();
      voiceTrim.gain.setValueAtTime(0.20, t);
      noteFilter.connect(voiceGain);
      voiceGain.connect(voiceTrim);
      voiceTrim.connect(destination || this.masterFilter);
      oscs.forEach((o) => o.start(t));

      return { oscs, voiceGain, midi, stopped: false };
    }

    stopVoice(voice, releaseSec = 0.2) {
      if (!voice || voice.stopped || !this.ctx) return;
      voice.stopped = true;
      const now = this.ctx.currentTime;
      const g = voice.voiceGain.gain;
      const rel = this.tone === 'pad' ? Math.max(releaseSec, 0.36) : releaseSec;
      try {
        g.cancelScheduledValues(now);
        g.setTargetAtTime(0.0001, now, Math.max(0.003, rel / 4));
        const stopAt = now + rel + 0.03;
        voice.oscs.forEach((o) => o.stop(stopAt));
      } catch (_) {}
    }

    sustainOnlyMidi(tag, keepMidi, releaseSec = 0.028) {
      if (this.arpLoops.has(tag)) {
        this.triggerRelease(tag, releaseSec);
        return false;
      }
      const group = this.sustainedGroups.get(tag);
      if (!group) return false;
      group.timers.forEach((tid) => clearTimeout(tid));
      group.timers = [];
      let kept = null;
      for (const v of group.voices) {
        if (!kept && !v.stopped && v.midi === keepMidi) {
          kept = v;
        } else {
          this.stopVoice(v, releaseSec);
        }
      }
      if (kept) {
        group.voices = [kept];
        return true;
      }
      this.sustainedGroups.delete(tag);
      return false;
    }

    triggerAttack(midis, { tag = 'default', style = 'block', velocity = 0.82, bpm = 96, releasePrevSec = 0.022, onNote, onNoteOff } = {}) {
      this.ensureContext();
      this.triggerRelease(tag, releasePrevSec);

      const sorted = [...new Set(midis)].sort((a, b) => a - b);
      if (!sorted.length) return;

      if (style === 'arp' && sorted.length > 1) {
        this._startArpLoop(sorted, tag, { velocity, bpm, onNote, onNoteOff });
        return;
      }

      const voices = [];
      const group = { voices, timers: [] };
      this.sustainedGroups.set(tag, group);

      const dest = tag.startsWith('lpr:')
        ? this.loopGain
        : tag === 'loop'
          ? this.progGain
          : this.masterFilter;
      const strumStepMs = style === 'strum' ? 32 : 0;
      sorted.forEach((midi, idx) => {
        const delayMs = idx * strumStepMs;
        const startNote = () => {
          if (this.sustainedGroups.get(tag) !== group) return;
          const v = this.createVoice(midi, velocity, null, dest);
          if (v) voices.push(v);
          if (onNote) onNote(midi);
        };
        if (delayMs === 0) startNote();
        else group.timers.push(setTimeout(startNote, delayMs));
      });
    }

    triggerRelease(tag = 'default', releaseSec = 0.2) {
      const arp = this.arpLoops.get(tag);
      if (arp) {
        clearInterval(arp.timer);
        if (arp.currentVoice) this.stopVoice(arp.currentVoice, 0.09);
        if (arp.onNoteOff && arp.currentMidi !== null) arp.onNoteOff(arp.currentMidi);
        this.arpLoops.delete(tag);
      }

      const group = this.sustainedGroups.get(tag);
      if (group) {
        group.timers.forEach((tid) => clearTimeout(tid));
        group.voices.forEach((v) => this.stopVoice(v, releaseSec));
        this.sustainedGroups.delete(tag);
      }
    }

    // Snappier v1.4 arpeggiator (16th-note feel, brisk & musical)
    _startArpLoop(sortedMidis, tag, { velocity, bpm, onNote, onNoteOff }) {
      const dest = tag.startsWith('lpr:')
        ? this.loopGain
        : tag === 'loop'
          ? this.progGain
          : this.masterFilter;
      const stepMs = Math.max(55, Math.min(185, (60000 / bpm) / 4));
      let idx = 0;
      const arpState = { timer: null, currentVoice: null, currentMidi: null, onNoteOff };
      this.arpLoops.set(tag, arpState);

      const step = () => {
        if (this.arpLoops.get(tag) !== arpState) return;
        if (arpState.currentVoice) {
          this.stopVoice(arpState.currentVoice, 0.08);
          if (onNoteOff && arpState.currentMidi !== null) onNoteOff(arpState.currentMidi);
        }
        const midi = sortedMidis[idx % sortedMidis.length];
        arpState.currentMidi = midi;
        arpState.currentVoice = this.createVoice(midi, velocity * 0.94, null, dest);
        if (onNote) onNote(midi);
        idx += 1;
      };

      step();
      arpState.timer = setInterval(step, stepMs);
    }

    clearScheduled() {
      this.scheduledTimeouts.forEach((id) => clearTimeout(id));
      this.scheduledTimeouts = [];
    }

    // Synthesized drum primitives
    _playKick(t, gainScale = 1) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      g.gain.setValueAtTime(0.42 * gainScale, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(g);
      g.connect(this.drumGain);
      osc.start(t);
      osc.stop(t + 0.2);
    }

    _playSnare(t, gainScale = 1) {
      const ctx = this.ctx;
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filt = ctx.createBiquadFilter();
        filt.type = 'highpass';
        filt.frequency.setValueAtTime(1350, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.24 * gainScale, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        src.connect(filt);
        filt.connect(g);
        g.connect(this.drumGain);
        src.start(t);
        src.stop(t + 0.13);
      }
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(195, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.06);
      g.gain.setValueAtTime(0.18 * gainScale, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      osc.connect(g);
      g.connect(this.drumGain);
      osc.start(t);
      osc.stop(t + 0.1);
    }

    _playHat(t, gainScale = 1) {
      const ctx = this.ctx;
      if (!this.noiseBuffer) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = ctx.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.setValueAtTime(6500, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.095 * gainScale, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);
      src.connect(filt);
      filt.connect(g);
      g.connect(this.drumGain);
      src.start(t);
      src.stop(t + 0.05);
    }

    _playRim(t, gainScale = 1) {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(980, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.025);
      g.gain.setValueAtTime(0.16 * gainScale, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
      osc.connect(g);
      g.connect(this.drumGain);
      osc.start(t);
      osc.stop(t + 0.04);
    }

    playMetronomeClick(accent = false, beatInBar = 0, bpm = 96, meter = 4) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;
      const beatSec = 60 / bpm;

      switch (this.drumStyle) {
        case 'rock': {
          this._playHat(t, 0.9);
          this._playHat(t + beatSec * 0.5, 0.55);
          if (beatInBar === 0 || beatInBar === 2) this._playKick(t, 0.95);
          if (beatInBar === 1 || beatInBar === 3) this._playSnare(t, 0.9);
          break;
        }
        case 'lofi': {
          this._playHat(t, 0.65);
          this._playHat(t + beatSec * 0.56, 0.4); // gentle swing
          if (beatInBar === 0) this._playKick(t, 0.85);
          if (beatInBar === 2) this._playKick(t + beatSec * 0.5, 0.55);
          if (beatInBar === 1 || beatInBar === 3) this._playSnare(t, 0.68);
          break;
        }
        case 'bossa': {
          this._playHat(t, 0.55);
          this._playHat(t + beatSec * 0.5, 0.45);
          if (beatInBar === 0 || beatInBar === 2) this._playKick(t, 0.8);
          if (beatInBar === 0 || beatInBar === 1 || beatInBar === 3) this._playRim(t, 0.75);
          if (beatInBar === 2) this._playRim(t + beatSec * 0.5, 0.75);
          break;
        }
        case 'waltz': {
          if (beatInBar === 0) this._playKick(t, 0.9);
          else this._playHat(t, 0.75);
          if (beatInBar === 1 || beatInBar === 2) this._playRim(t, 0.45);
          break;
        }
        case 'four': {
          this._playKick(t, 0.95);
          this._playHat(t + beatSec * 0.5, 0.85);
          if (beatInBar === 1 || beatInBar === 3) this._playSnare(t, 0.65);
          break;
        }
        case 'halftime': {
          this._playHat(t, 0.7);
          this._playHat(t + beatSec * 0.5, 0.45);
          if (beatInBar === 0) this._playKick(t, 1.0);
          if (beatInBar === 2) this._playSnare(t, 0.95);
          if (beatInBar === 3 && meter === 4) this._playKick(t + beatSec * 0.5, 0.55);
          break;
        }
        default: {
          // Metronome Click
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(accent ? 1320 : 880, t);
          osc.frequency.exponentialRampToValueAtTime(accent ? 640 : 440, t + 0.032);
          gain.gain.setValueAtTime(accent ? 0.22 : 0.11, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
          osc.connect(gain);
          gain.connect(this.drumGain);
          osc.start(t);
          osc.stop(t + 0.055);
          break;
        }
      }
    }

    /**
     * Play one of 24 distinct offline-synthesized percussion sounds mapped across the 24 keys.
     */
    playDrumKey(offset, velocity = 0.85) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;
      const vel = Math.max(0.25, Math.min(1, velocity));
      const idx = ((offset % 24) + 24) % 24;

      const noiseBurst = (freq, type, dur, gainVal) => {
        if (!this.noiseBuffer) return;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filt = ctx.createBiquadFilter();
        filt.type = type;
        filt.frequency.setValueAtTime(freq, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(gainVal * vel, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(filt);
        filt.connect(g);
        g.connect(this.masterGain);
        src.start(t);
        src.stop(t + dur + 0.02);
      };

      const toneHit = (fStart, fEnd, dur, type, gainVal) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(fStart, t);
        if (fEnd !== fStart) osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t + dur);
        g.gain.setValueAtTime(gainVal * vel, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      };

      const DRUM_MAP = [
        () => toneHit(150, 38, 0.24, 'sine', 0.55),                                      // 0: Kick 1
        () => toneHit(110, 32, 0.34, 'sine', 0.6),                                       // 1: Sub Kick
        () => { toneHit(205, 110, 0.1, 'triangle', 0.28); noiseBurst(1400, 'highpass', 0.15, 0.34); }, // 2: Snare 1
        () => { noiseBurst(1200, 'bandpass', 0.09, 0.36); noiseBurst(2400, 'bandpass', 0.13, 0.25); }, // 3: Clap
        () => { toneHit(185, 95, 0.12, 'triangle', 0.22); noiseBurst(2200, 'highpass', 0.12, 0.32); }, // 4: Snare 2
        () => toneHit(115, 58, 0.22, 'sine', 0.44),                                      // 5: Low Tom
        () => noiseBurst(7200, 'highpass', 0.048, 0.2),                                  // 6: Closed Hat
        () => toneHit(155, 78, 0.19, 'sine', 0.42),                                      // 7: Mid Tom
        () => noiseBurst(5800, 'highpass', 0.075, 0.17),                                 // 8: Pedal Hat
        () => toneHit(220, 110, 0.16, 'sine', 0.4),                                      // 9: High Tom
        () => noiseBurst(6400, 'highpass', 0.24, 0.24),                                  // 10: Open Hat
        () => toneHit(980, 420, 0.035, 'triangle', 0.26),                                // 11: Rimshot
        () => { noiseBurst(4800, 'highpass', 0.42, 0.26); noiseBurst(8200, 'bandpass', 0.35, 0.18); }, // 12: Crash
        () => { noiseBurst(8500, 'bandpass', 0.28, 0.16); toneHit(3120, 3100, 0.22, 'square', 0.04); }, // 13: Ride
        () => { toneHit(540, 540, 0.14, 'square', 0.14); toneHit(800, 800, 0.12, 'square', 0.1); },    // 14: Cowbell
        () => noiseBurst(9200, 'highpass', 0.055, 0.18),                                 // 15: Shaker
        () => toneHit(2450, 2200, 0.045, 'sine', 0.24),                                  // 16: Clave
        () => toneHit(760, 620, 0.06, 'sine', 0.28),                                     // 17: Low Woodblock
        () => toneHit(1140, 980, 0.055, 'sine', 0.28),                                   // 18: High Woodblock
        () => toneHit(260, 195, 0.16, 'sine', 0.38),                                     // 19: Low Conga
        () => toneHit(390, 310, 0.13, 'sine', 0.36),                                     // 20: High Conga
        () => toneHit(490, 380, 0.1, 'sine', 0.32),                                      // 21: Bongo
        () => noiseBurst(7800, 'bandpass', 0.11, 0.26),                                  // 22: Tambourine
        () => { noiseBurst(2800, 'bandpass', 0.05, 0.28); toneHit(1600, 800, 0.03, 'triangle', 0.15); }, // 23: Finger Snap
      ];

      DRUM_MAP[idx]();
    }

    panic() {
      this.clearScheduled();
      for (const tag of Array.from(this.arpLoops.keys())) this.triggerRelease(tag, 0.06);
      for (const tag of Array.from(this.sustainedGroups.keys())) this.triggerRelease(tag, 0.08);
    }
  }

  window.AudioEngine = new SynthEngine();
})();
