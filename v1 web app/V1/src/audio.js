(function () {
  'use strict';

  class RhodesSynth {
    constructor() {
      this.ctx = null; this.masterGain = null; this.compressor = null; this.tremoloGain = null; this.tremoloLfo = null;
      this.activeVoices = new Map(); this.volume = 0.72; this.scheduledTimeouts = [];
    }
    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
        this.tremoloGain = this.ctx.createGain();
        this.tremoloGain.gain.setValueAtTime(0.95, this.ctx.currentTime);
        this.tremoloLfo = this.ctx.createOscillator();
        this.tremoloLfo.type = 'sine';
        this.tremoloLfo.frequency.setValueAtTime(3.6, this.ctx.currentTime);
        const lfoDepth = this.ctx.createGain();
        lfoDepth.gain.setValueAtTime(0.045, this.ctx.currentTime);
        this.tremoloLfo.connect(lfoDepth); lfoDepth.connect(this.tremoloGain.gain); this.tremoloLfo.start();
        this.masterFilter = this.ctx.createBiquadFilter();
        this.masterFilter.type = 'lowpass'; this.masterFilter.frequency.setValueAtTime(3800, this.ctx.currentTime);
        this.masterGain = this.ctx.createGain(); this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
        this.masterFilter.connect(this.tremoloGain); this.tremoloGain.connect(this.compressor);
        this.compressor.connect(this.masterGain); this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }
    setVolume(v) { this.volume = Math.max(0, Math.min(1, v)); if (this.masterGain && this.ctx) this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02); }
    midiToFreq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
    createVoice(midi, velocity = 0.85, startTime = null) {
      const ctx = this.ensureContext(); if (!ctx) return null;
      const t = startTime ?? ctx.currentTime; const freq = this.midiToFreq(midi); const vel = Math.max(0.18, Math.min(1, velocity));
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.0001, t);
      voiceGain.gain.linearRampToValueAtTime(0.28 * vel, t + 0.008);
      voiceGain.gain.exponentialRampToValueAtTime(0.14 * vel, t + 0.32);
      voiceGain.gain.exponentialRampToValueAtTime(0.055 * vel, t + 2.1);
      const osc1 = ctx.createOscillator(); osc1.type = 'sine'; osc1.frequency.setValueAtTime(freq, t);
      const osc2 = ctx.createOscillator(); osc2.type = 'triangle'; osc2.frequency.setValueAtTime(freq * 2, t);
      const osc2Gain = ctx.createGain(); osc2Gain.gain.setValueAtTime(0.08 * vel, t);
      const tine = ctx.createOscillator(); tine.type = 'sine'; tine.frequency.setValueAtTime(freq * 7, t);
      const tineGain = ctx.createGain(); tineGain.gain.setValueAtTime(0.055 * vel, t); tineGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
      osc1.connect(voiceGain); osc2.connect(osc2Gain); osc2Gain.connect(voiceGain); tine.connect(tineGain); tineGain.connect(voiceGain);
      voiceGain.connect(this.masterFilter);
      osc1.start(t); osc2.start(t); tine.start(t);
      return { osc1, osc2, tine, voiceGain };
    }
    stopVoice(voice, releaseSec = 0.24) {
      if (!voice || !this.ctx) return;
      const now = this.ctx.currentTime; const g = voice.voiceGain.gain;
      try {
        g.cancelScheduledValues(now); g.setValueAtTime(Math.max(0.0001, g.value), now);
        g.exponentialRampToValueAtTime(0.0001, now + releaseSec);
        const stopAt = now + releaseSec + 0.03;
        voice.osc1.stop(stopAt); voice.osc2.stop(stopAt); voice.tine.stop(stopAt);
      } catch (_) {}
    }
    noteOn(midi, velocity = 0.85, tag = 'manual') {
      const key = `${tag}:${midi}`;
      if (this.activeVoices.has(key)) this.stopVoice(this.activeVoices.get(key), 0.06);
      const v = this.createVoice(midi, velocity); if (v) this.activeVoices.set(key, v);
    }
    noteOff(midi, tag = 'manual') { const key = `${tag}:${midi}`; const v = this.activeVoices.get(key); if (v) { this.stopVoice(v, 0.28); this.activeVoices.delete(key); } }
    playOneShot(midi, durationSec = 0.7, velocity = 0.8) { const v = this.createVoice(midi, velocity); if (v) setTimeout(() => this.stopVoice(v, 0.26), Math.max(180, durationSec * 1000)); }
    clearScheduled() { this.scheduledTimeouts.forEach((id) => clearTimeout(id)); this.scheduledTimeouts = []; }
    playChord(midis, { style = 'block', durationSec = 1.05, velocity = 0.8, bpm = 100, onNote } = {}) {
      this.ensureContext();
      const sorted = [...midis].sort((a, b) => a - b);
      const stepMs = style === 'strum' ? 34 : style === 'arp' ? Math.max(95, Math.min(260, (60000 / bpm) / 2)) : 0;
      sorted.forEach((midi, idx) => {
        const delayMs = idx * stepMs;
        if (delayMs === 0) { this.playOneShot(midi, durationSec, velocity); if (onNote) onNote(midi); }
        else this.scheduledTimeouts.push(setTimeout(() => { this.playOneShot(midi, Math.max(0.45, durationSec - idx * 0.08), velocity * 0.94); if (onNote) onNote(midi); }, delayMs));
      });
    }
    playMetronomeClick(accent = false) {
      const ctx = this.ensureContext(); if (!ctx) return; const t = ctx.currentTime;
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = 'triangle'; osc.frequency.setValueAtTime(accent ? 1320 : 880, t); osc.frequency.exponentialRampToValueAtTime(accent ? 640 : 440, t + 0.032);
      gain.gain.setValueAtTime(accent ? 0.22 : 0.11, t); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      osc.connect(gain); gain.connect(this.masterGain); osc.start(t); osc.stop(t + 0.055);
    }
    panic() { this.clearScheduled(); for (const [, v] of this.activeVoices) this.stopVoice(v, 0.08); this.activeVoices.clear(); }
  }
  window.AudioEngine = new RhodesSynth();
})();
