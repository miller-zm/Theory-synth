(function () {
  'use strict';

  /**
   * Warm Rhodes-like polyphonic electric piano synthesizer built purely
   * with the native Web Audio API. Zero external samples, 100% offline.
   *
   * v2: True sustain-while-held (triggerAttack / triggerRelease) and
   * continuous arpeggiator loop while keys are held.
   */
  class RhodesSynth {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.tremoloGain = null;
      this.tremoloLfo = null;
      this.masterFilter = null;

      // Map tag -> array of active voice handles
      this.sustainedGroups = new Map();
      // Map tag -> { timer, currentVoice, currentMidi }
      this.arpLoops = new Map();
      this.scheduledTimeouts = [];
      this.volume = 0.72;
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

        this.tremoloGain = this.ctx.createGain();
        this.tremoloGain.gain.setValueAtTime(0.95, this.ctx.currentTime);

        this.tremoloLfo = this.ctx.createOscillator();
        this.tremoloLfo.type = 'sine';
        this.tremoloLfo.frequency.setValueAtTime(3.6, this.ctx.currentTime);
        const lfoDepth = this.ctx.createGain();
        lfoDepth.gain.setValueAtTime(0.045, this.ctx.currentTime);
        this.tremoloLfo.connect(lfoDepth);
        lfoDepth.connect(this.tremoloGain.gain);
        this.tremoloLfo.start();

        this.masterFilter = this.ctx.createBiquadFilter();
        this.masterFilter.type = 'lowpass';
        this.masterFilter.frequency.setValueAtTime(3800, this.ctx.currentTime);
        this.masterFilter.Q.setValueAtTime(0.7, this.ctx.currentTime);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);

        this.masterFilter.connect(this.tremoloGain);
        this.tremoloGain.connect(this.compressor);
        this.compressor.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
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

      // Warm sustained Rhodes envelope: holds smoothly until triggerRelease
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.0001, t);
      voiceGain.gain.linearRampToValueAtTime(0.28 * vel, t + 0.008);
      voiceGain.gain.exponentialRampToValueAtTime(0.18 * vel, t + 0.25);
      // Gentle natural electric-piano sustain plateau
      voiceGain.gain.setTargetAtTime(0.11 * vel, t + 0.28, 1.4);

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, t);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, t);
      const osc2Gain = ctx.createGain();
      osc2Gain.gain.setValueAtTime(0.08 * vel, t);
      osc2Gain.gain.exponentialRampToValueAtTime(0.02 * vel, t + 0.85);

      const tine = ctx.createOscillator();
      tine.type = 'sine';
      tine.frequency.setValueAtTime(freq * 7, t);
      const tineGain = ctx.createGain();
      tineGain.gain.setValueAtTime(0.05 * vel, t);
      tineGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);

      const noteFilter = ctx.createBiquadFilter();
      noteFilter.type = 'lowpass';
      noteFilter.frequency.setValueAtTime(Math.min(5200, freq * 6 + 900 * vel), t);
      noteFilter.frequency.exponentialRampToValueAtTime(Math.max(1000, freq * 2.5), t + 0.7);

      osc1.connect(noteFilter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(noteFilter);
      tine.connect(tineGain);
      tineGain.connect(noteFilter);

      noteFilter.connect(voiceGain);
      voiceGain.connect(this.masterFilter);

      osc1.start(t);
      osc2.start(t);
      tine.start(t);

      return { osc1, osc2, tine, voiceGain, midi, stopped: false };
    }

    stopVoice(voice, releaseSec = 0.2) {
      if (!voice || voice.stopped || !this.ctx) return;
      voice.stopped = true;
      const now = this.ctx.currentTime;
      const g = voice.voiceGain.gain;
      try {
        g.cancelScheduledValues(now);
        g.setValueAtTime(Math.max(0.0001, g.value), now);
        g.exponentialRampToValueAtTime(0.0001, now + releaseSec);
        const stopAt = now + releaseSec + 0.03;
        voice.osc1.stop(stopAt);
        voice.osc2.stop(stopAt);
        voice.tine.stop(stopAt);
      } catch (_) {}
    }

    /**
     * Sustain one or more MIDI notes continuously until triggerRelease(tag) is called.
     */
    triggerAttack(midis, { tag = 'default', style = 'block', velocity = 0.82, bpm = 96, onNote, onNoteOff } = {}) {
      this.ensureContext();
      this.triggerRelease(tag, 0.05);

      const sorted = [...new Set(midis)].sort((a, b) => a - b);
      if (sorted.length === 0) return;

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
          // Abort if already released before strum finished
          if (this.sustainedGroups.get(tag) !== group) return;
          const v = this.createVoice(midi, velocity);
          if (v) voices.push(v);
          if (onNote) onNote(midi);
        };
        if (delayMs === 0) {
          startNote();
        } else {
          const tid = setTimeout(startNote, delayMs);
          group.timers.push(tid);
        }
      });
    }

    /**
     * Immediately release all sustained voices and stop any arpeggiator loop for `tag`.
     */
    triggerRelease(tag = 'default', releaseSec = 0.22) {
      // Stop arp if running on this tag
      const arp = this.arpLoops.get(tag);
      if (arp) {
        clearInterval(arp.timer);
        if (arp.currentVoice) this.stopVoice(arp.currentVoice, 0.14);
        if (arp.onNoteOff && arp.currentMidi !== null) arp.onNoteOff(arp.currentMidi);
        this.arpLoops.delete(tag);
      }

      // Stop sustained group voices & pending strum timers
      const group = this.sustainedGroups.get(tag);
      if (group) {
        group.timers.forEach((tid) => clearTimeout(tid));
        group.voices.forEach((v) => this.stopVoice(v, releaseSec));
        this.sustainedGroups.delete(tag);
      }
    }

    _startArpLoop(sortedMidis, tag, { velocity, bpm, onNote, onNoteOff }) {
      const stepMs = Math.max(95, Math.min(340, (60000 / bpm) / 2));
      let idx = 0;

      const arpState = {
        timer: null,
        currentVoice: null,
        currentMidi: null,
        onNoteOff,
      };
      this.arpLoops.set(tag, arpState);

      const step = () => {
        if (this.arpLoops.get(tag) !== arpState) return;
        if (arpState.currentVoice) {
          this.stopVoice(arpState.currentVoice, 0.12);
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

    noteOn(midi, velocity = 0.85, tag = 'manual') {
      this.triggerAttack([midi], { tag: `${tag}:${midi}`, style: 'block', velocity });
    }

    noteOff(midi, tag = 'manual') {
      this.triggerRelease(`${tag}:${midi}`, 0.24);
    }

    playOneShot(midi, durationSec = 0.65, velocity = 0.8) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const v = this.createVoice(midi, velocity, ctx.currentTime);
      if (!v) return;
      setTimeout(() => this.stopVoice(v, 0.22), Math.max(160, durationSec * 1000));
    }

    clearScheduled() {
      this.scheduledTimeouts.forEach((id) => clearTimeout(id));
      this.scheduledTimeouts = [];
    }

    /**
     * Timed chord playback (used for progression auto-loop and Ear Check prompts).
     */
    playChord(midis, { style = 'block', durationSec = 1.0, velocity = 0.8, bpm = 96, onNote } = {}) {
      this.ensureContext();
      const sorted = [...midis].sort((a, b) => a - b);
      let stepMs = 0;
      if (style === 'strum') stepMs = 34;
      else if (style === 'arp') stepMs = Math.max(95, Math.min(240, (60000 / bpm) / 2));

      sorted.forEach((midi, idx) => {
        const delayMs = idx * stepMs;
        if (delayMs === 0) {
          this.playOneShot(midi, durationSec, velocity);
          if (onNote) onNote(midi);
        } else {
          const id = setTimeout(() => {
            this.playOneShot(midi, Math.max(0.4, durationSec - idx * 0.06), velocity * 0.94);
            if (onNote) onNote(midi);
          }, delayMs);
          this.scheduledTimeouts.push(id);
        }
      });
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
      for (const tag of Array.from(this.arpLoops.keys())) {
        this.triggerRelease(tag, 0.06);
      }
      for (const tag of Array.from(this.sustainedGroups.keys())) {
        this.triggerRelease(tag, 0.08);
      }
    }
  }

  window.AudioEngine = new RhodesSynth();
})();
