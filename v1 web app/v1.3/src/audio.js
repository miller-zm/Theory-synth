(function () {
  'use strict';

  /**
   * Offline Web Audio API polyphonic synthesizer with 4 built-in presets:
   *  - 'rhodes' : Warm Rhodes electric piano
   *  - 'sine'   : Soft Sine bell/flute
   *  - 'pluck'  : Snappy Pluck synth
   *  - 'pad'    : Retro analog Pad
   */
  class SynthEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.masterFilter = null;
      this.tone = 'rhodes';
      this.volume = 0.72;

      this.sustainedGroups = new Map();
      this.arpLoops = new Map();
      this.scheduledTimeouts = [];
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();

        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
        this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
        this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
        this.compressor.attack.setValueAtTime(0.006, this.ctx.currentTime);
        this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);

        this.masterFilter = this.ctx.createBiquadFilter();
        this.masterFilter.type = 'lowpass';
        this.masterFilter.frequency.setValueAtTime(4200, this.ctx.currentTime);
        this.masterFilter.Q.setValueAtTime(0.7, this.ctx.currentTime);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);

        this.masterFilter.connect(this.compressor);
        this.compressor.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setTone(toneId) {
      this.tone = toneId;
    }

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, v));
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
      }
    }

    midiToFreq(midi) {
      return 440 * Math.pow(2, (midi - 69) / 12);
    }

    createVoice(midi, velocity = 0.85, startTime = null) {
      const ctx = this.ensureContext();
      if (!ctx) return null;

      const t = startTime ?? ctx.currentTime;
      const freq = this.midiToFreq(midi);
      const vel = Math.max(0.18, Math.min(1, velocity));

      const voiceGain = ctx.createGain();
      const noteFilter = ctx.createBiquadFilter();
      noteFilter.type = 'lowpass';
      const oscs = [];

      if (this.tone === 'sine') {
        // Soft Sine
        voiceGain.gain.setValueAtTime(0.0001, t);
        voiceGain.gain.linearRampToValueAtTime(0.26 * vel, t + 0.022);
        voiceGain.gain.setTargetAtTime(0.18 * vel, t + 0.05, 0.9);
        noteFilter.frequency.setValueAtTime(2600, t);

        const o1 = ctx.createOscillator();
        o1.type = 'sine';
        o1.frequency.setValueAtTime(freq, t);
        const o2 = ctx.createOscillator();
        o2.type = 'sine';
        o2.frequency.setValueAtTime(freq * 2, t);
        const o2g = ctx.createGain();
        o2g.gain.setValueAtTime(0.04 * vel, t);

        o1.connect(noteFilter);
        o2.connect(o2g);
        o2g.connect(noteFilter);
        oscs.push(o1, o2);
      } else if (this.tone === 'pluck') {
        // Snappy Pluck
        voiceGain.gain.setValueAtTime(0.0001, t);
        voiceGain.gain.linearRampToValueAtTime(0.32 * vel, t + 0.004);
        voiceGain.gain.exponentialRampToValueAtTime(0.09 * vel, t + 0.16);
        voiceGain.gain.setTargetAtTime(0.025 * vel, t + 0.2, 0.45);

        noteFilter.frequency.setValueAtTime(Math.min(6000, freq * 8), t);
        noteFilter.frequency.exponentialRampToValueAtTime(Math.max(520, freq * 1.8), t + 0.22);

        const o1 = ctx.createOscillator();
        o1.type = 'sawtooth';
        o1.frequency.setValueAtTime(freq, t);
        const o2 = ctx.createOscillator();
        o2.type = 'triangle';
        o2.frequency.setValueAtTime(freq * 2, t);
        const o2g = ctx.createGain();
        o2g.gain.setValueAtTime(0.16 * vel, t);

        o1.connect(noteFilter);
        o2.connect(o2g);
        o2g.connect(noteFilter);
        oscs.push(o1, o2);
      } else if (this.tone === 'pad') {
        // Retro Pad (detuned dual analog oscillators + slow attack)
        voiceGain.gain.setValueAtTime(0.0001, t);
        voiceGain.gain.linearRampToValueAtTime(0.19 * vel, t + 0.16);
        voiceGain.gain.setTargetAtTime(0.16 * vel, t + 0.25, 1.8);

        noteFilter.frequency.setValueAtTime(Math.min(2800, freq * 3.5 + 400), t);
        noteFilter.Q.setValueAtTime(1.4, t);

        const o1 = ctx.createOscillator();
        o1.type = 'sawtooth';
        o1.frequency.setValueAtTime(freq, t);
        o1.detune.setValueAtTime(-7, t);

        const o2 = ctx.createOscillator();
        o2.type = 'sawtooth';
        o2.frequency.setValueAtTime(freq, t);
        o2.detune.setValueAtTime(7, t);

        const o3 = ctx.createOscillator();
        o3.type = 'triangle';
        o3.frequency.setValueAtTime(freq * 0.5, t);
        const o3g = ctx.createGain();
        o3g.gain.setValueAtTime(0.12 * vel, t);

        o1.connect(noteFilter);
        o2.connect(noteFilter);
        o3.connect(o3g);
        o3g.connect(noteFilter);
        oscs.push(o1, o2, o3);
      } else {
        // Default: Warm Rhodes
        voiceGain.gain.setValueAtTime(0.0001, t);
        voiceGain.gain.linearRampToValueAtTime(0.28 * vel, t + 0.008);
        voiceGain.gain.exponentialRampToValueAtTime(0.18 * vel, t + 0.25);
        voiceGain.gain.setTargetAtTime(0.11 * vel, t + 0.28, 1.4);

        noteFilter.frequency.setValueAtTime(Math.min(5200, freq * 6 + 900 * vel), t);
        noteFilter.frequency.exponentialRampToValueAtTime(Math.max(1000, freq * 2.5), t + 0.7);

        const o1 = ctx.createOscillator();
        o1.type = 'sine';
        o1.frequency.setValueAtTime(freq, t);

        const o2 = ctx.createOscillator();
        o2.type = 'triangle';
        o2.frequency.setValueAtTime(freq * 2, t);
        const o2g = ctx.createGain();
        o2g.gain.setValueAtTime(0.08 * vel, t);
        o2g.gain.exponentialRampToValueAtTime(0.02 * vel, t + 0.85);

        const tine = ctx.createOscillator();
        tine.type = 'sine';
        tine.frequency.setValueAtTime(freq * 7, t);
        const tg = ctx.createGain();
        tg.gain.setValueAtTime(0.05 * vel, t);
        tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

        o1.connect(noteFilter);
        o2.connect(o2g);
        o2g.connect(noteFilter);
        tine.connect(tg);
        tg.connect(noteFilter);
        oscs.push(o1, o2, tine);
      }

      noteFilter.connect(voiceGain);
      voiceGain.connect(this.masterFilter);
      oscs.forEach((o) => o.start(t));

      return { oscs, voiceGain, midi, stopped: false };
    }

    stopVoice(voice, releaseSec = 0.2) {
      if (!voice || voice.stopped || !this.ctx) return;
      voice.stopped = true;
      const now = this.ctx.currentTime;
      const g = voice.voiceGain.gain;
      const rel = this.tone === 'pad' ? Math.max(releaseSec, 0.34) : releaseSec;
      try {
        g.cancelScheduledValues(now);
        g.setValueAtTime(Math.max(0.0001, g.value), now);
        g.exponentialRampToValueAtTime(0.0001, now + rel);
        const stopAt = now + rel + 0.03;
        voice.oscs.forEach((o) => o.stop(stopAt));
      } catch (_) {}
    }

    triggerAttack(midis, { tag = 'default', style = 'block', velocity = 0.82, bpm = 96, onNote, onNoteOff } = {}) {
      this.ensureContext();
      this.triggerRelease(tag, 0.05);

      const sorted = [...new Set(midis)].sort((a, b) => a - b);
      if (!sorted.length) return;

      if (style === 'arp' && sorted.length > 1) {
        this._startArpLoop(sorted, tag, { velocity, bpm, onNote, onNoteOff });
        return;
      }

      const voices = [];
      const group = { voices, timers: [] };
      this.sustainedGroups.set(tag, group);

      const strumStepMs = style === 'strum' ? 36 : 0;
      sorted.forEach((midi, idx) => {
        const delayMs = idx * strumStepMs;
        const startNote = () => {
          if (this.sustainedGroups.get(tag) !== group) return;
          const v = this.createVoice(midi, velocity);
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
        if (arp.currentVoice) this.stopVoice(arp.currentVoice, 0.12);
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

    _startArpLoop(sortedMidis, tag, { velocity, bpm, onNote, onNoteOff }) {
      const stepMs = Math.max(85, Math.min(340, (60000 / bpm) / 2));
      let idx = 0;
      const arpState = { timer: null, currentVoice: null, currentMidi: null, onNoteOff };
      this.arpLoops.set(tag, arpState);

      const step = () => {
        if (this.arpLoops.get(tag) !== arpState) return;
        if (arpState.currentVoice) {
          this.stopVoice(arpState.currentVoice, 0.1);
          if (onNoteOff && arpState.currentMidi !== null) onNoteOff(arpState.currentMidi);
        }
        const midi = sortedMidis[idx % sortedMidis.length];
        arpState.currentMidi = midi;
        arpState.currentVoice = this.createVoice(midi, velocity * 0.94);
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

    playMetronomeClick(accent = false) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(accent ? 1320 : 880, t);
      osc.frequency.exponentialRampToValueAtTime(accent ? 640 : 440, t + 0.032);
      gain.gain.setValueAtTime(accent ? 0.22 : 0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.055);
    }

    panic() {
      this.clearScheduled();
      for (const tag of Array.from(this.arpLoops.keys())) this.triggerRelease(tag, 0.06);
      for (const tag of Array.from(this.sustainedGroups.keys())) this.triggerRelease(tag, 0.08);
    }
  }

  window.AudioEngine = new SynthEngine();
})();
