(function () {
  'use strict';

  const T = window.Theory;
  const Audio = window.AudioEngine;
  const Midi = window.MidiBridge;

  const state = {
    rootPc: 0, scale: 'major', keyLock: true, scaffolding: 'reveal', manualHints: false,
    modifiers: { minor: false, seventh: false, sus4: false, ninth: false },
    inversion: 0, playStyle: 'block', bpm: 96, meter: 4, metroRunning: false, metroTimer: null, currentBeat: 0,
    progression: [0, 4, 5, 3], activeSlot: null, loopProgression: false, loopSlotCursor: 0,
    lastChordSpec: { chordRootPc: 0, baseQuality: 'major', romanBase: 'I', nashvilleBase: '1', degreeIdx: 0 },
    heldMidis: new Set(), litMap: new Map(), litClearTimer: null,
    diffAdded: new Set(), diffShared: new Set(), diffTimer: null,
    ear: { active: false, round: 0, type: 'tonic', targetMidis: [], targetPc: 0, progress: [], solved: false },
  };

  const el = {
    audioLed: document.getElementById('audioLed'), keyLockBtn: document.getElementById('keyLockBtn'), keyLockState: document.getElementById('keyLockState'),
    manualHintsBtn: document.getElementById('manualHintsBtn'), midiStatus: document.getElementById('midiStatus'), midiStatusText: document.getElementById('midiStatusText'),
    volumeSlider: document.getElementById('volumeSlider'), cofSvg: document.getElementById('cofSvg'), cofCurrentKey: document.getElementById('cofCurrentKey'),
    cofCurrentScale: document.getElementById('cofCurrentScale'), keySigBadge: document.getElementById('keySigBadge'), keyDiffBanner: document.getElementById('keyDiffBanner'),
    whyPanel: document.getElementById('whyPanel'), readoutName: document.getElementById('readoutName'), readoutRoman: document.getElementById('readoutRoman'),
    readoutNashville: document.getElementById('readoutNashville'), readoutFormula: document.getElementById('readoutFormula'), readoutDelta: document.getElementById('readoutDelta'),
    progressionSlots: document.getElementById('progressionSlots'), progResetBtn: document.getElementById('progResetBtn'), progLoopBtn: document.getElementById('progLoopBtn'),
    beatDots: document.getElementById('beatDots'), metroToggleBtn: document.getElementById('metroToggleBtn'), metroBtnLabel: document.getElementById('metroBtnLabel'),
    bpmSlider: document.getElementById('bpmSlider'), bpmValue: document.getElementById('bpmValue'),
    earPanel: document.getElementById('earPanel'), earTag: document.getElementById('earTag'), earPrompt: document.getElementById('earPrompt'),
    earStartBtn: document.getElementById('earStartBtn'), earStartLabel: document.getElementById('earStartLabel'),
    earReplayBtn: document.getElementById('earReplayBtn'), earRevealBtn: document.getElementById('earRevealBtn'),
    clearModsBtn: document.getElementById('clearModsBtn'), inversionBtn: document.getElementById('inversionBtn'), inversionLabel: document.getElementById('inversionLabel'),
    invDots: document.getElementById('invDots'), keyboard: document.getElementById('keyboard'), lowerOctMode: document.getElementById('lowerOctMode'),
  };

  const keyElements = new Map();
  const kbdToMidi = new Map();
  const midiToKbdLabel = new Map();
  T.KEY_BINDINGS.forEach((b) => { kbdToMidi.set(b.key, b.midi); midiToKbdLabel.set(b.midi, b.label); });

  function wakeAudioLed() { Audio.ensureContext(); el.audioLed.classList.add('on'); }
  function isChordModeForMidi(midi) { return !state.ear.active && state.scaffolding !== 'manual' && midi >= 48 && midi <= 59; }
  function shouldHideLabels() { return (state.ear.active && !state.ear.solved) || (state.scaffolding === 'manual' && !state.manualHints); }

  function polarToXY(cx, cy, r, angleDeg) { const rad = ((angleDeg - 90) * Math.PI) / 180; return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }; }
  function arcWedgePath(cx, cy, rOuter, rInner, s, e) {
    const p1 = polarToXY(cx, cy, rOuter, s), p2 = polarToXY(cx, cy, rOuter, e), p3 = polarToXY(cx, cy, rInner, e), p4 = polarToXY(cx, cy, rInner, s);
    return `M ${p1.x} ${p1.y} A ${rOuter} ${rOuter} 0 0 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${rInner} ${rInner} 0 0 0 ${p4.x} ${p4.y} Z`;
  }

  function renderCircleOfFifths() {
    const svgNS = 'http://www.w3.org/2000/svg';
    el.cofSvg.innerHTML = '';
    const activeIdx = T.CIRCLE_OF_FIFTHS.findIndex((k) => k.pc === state.rootPc);
    T.CIRCLE_OF_FIFTHS.forEach((entry, idx) => {
      const start = idx * 30 - 15, end = start + 30, mid = idx * 30;
      const g = document.createElementNS(svgNS, 'g');
      g.classList.add('cof-wedge');
      if (idx === activeIdx) g.classList.add('active');
      if (Math.min((idx - activeIdx + 12) % 12, (activeIdx - idx + 12) % 12) === 1) g.classList.add('neighbor');
      const path = document.createElementNS(svgNS, 'path'); path.setAttribute('d', arcWedgePath(120, 120, 114, 72, start, end)); g.appendChild(path);
      const lp = polarToXY(120, 120, 93, mid); const text = document.createElementNS(svgNS, 'text');
      text.setAttribute('x', lp.x); text.setAttribute('y', lp.y); text.textContent = entry.label.replace('♯', '#').replace('♭', 'b').split('/')[0]; g.appendChild(text);
      g.addEventListener('click', () => changeKey(entry.pc, state.scale)); el.cofSvg.appendChild(g);

      const gi = document.createElementNS(svgNS, 'g'); gi.classList.add('cof-inner-wedge'); if (idx === activeIdx) gi.classList.add('active');
      const ip = document.createElementNS(svgNS, 'path'); ip.setAttribute('d', arcWedgePath(120, 120, 70, 42, start, end)); gi.appendChild(ip);
      const ipos = polarToXY(120, 120, 56, mid); const itext = document.createElementNS(svgNS, 'text');
      itext.classList.add('cof-inner-text'); itext.setAttribute('x', ipos.x); itext.setAttribute('y', ipos.y); itext.textContent = entry.relMinor.replace('♯', '#').replace('♭', 'b'); gi.appendChild(itext);
      el.cofSvg.appendChild(gi);
    });
    const entry = T.getKeyEntry(state.rootPc);
    el.cofCurrentKey.textContent = entry.label.split('/')[0]; el.cofCurrentScale.textContent = T.SCALES[state.scale].name; el.keySigBadge.textContent = entry.sharpsOrFlats;
  }

  function changeKey(nextRootPc, nextScale) {
    wakeAudioLed(); if (state.rootPc === nextRootPc && state.scale === nextScale) return;
    const diff = T.computeScaleDiff(state.rootPc, state.scale, nextRootPc, nextScale);
    state.rootPc = nextRootPc; state.scale = nextScale;
    const maxLen = T.SCALES[state.scale].intervals.length;
    state.progression = state.progression.map((d) => (d >= maxLen ? d % maxLen : d));
    state.diffAdded = new Set(diff.added); state.diffShared = new Set(diff.shared);
    if (state.diffTimer) clearTimeout(state.diffTimer);
    state.diffTimer = setTimeout(() => { state.diffAdded.clear(); state.diffShared.clear(); updateKeyboardUI(); }, 1500);
    el.keyDiffBanner.textContent = diff.summary;
    document.querySelectorAll('.scale-btn').forEach((b) => b.classList.toggle('active', b.dataset.scale === state.scale));
    renderCircleOfFifths(); renderProgressionRibbon(); updateKeyboardUI();
  }

  function buildKeyboard() {
    el.keyboard.innerHTML = ''; keyElements.clear();
    const whites = []; for (let m = T.MIDI_MIN; m <= T.MIDI_MAX; m++) if (!T.isBlackKey(m)) whites.push(m);
    whites.forEach((m) => {
      const btn = document.createElement('button'); btn.className = 'key white' + (m === 60 ? ' octave-split' : '');
      btn.innerHTML = `<span class="key-kbd-label">${midiToKbdLabel.get(m) || ''}</span><span class="key-badge"></span><span class="key-in-scale-dot"></span><span class="key-note-label"></span><span class="key-degree-label"></span>`;
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); handleNotePress(m, 0.85, 'pointer'); });
      btn.addEventListener('pointerup', () => handleNoteRelease(m, 'pointer'));
      el.keyboard.appendChild(btn); keyElements.set(m, btn);
    });
    const wPct = 100 / whites.length, bPct = wPct * 0.62;
    for (let m = T.MIDI_MIN; m <= T.MIDI_MAX; m++) {
      if (!T.isBlackKey(m)) continue;
      const idx = whites.indexOf(m - 1); if (idx < 0) continue;
      const btn = document.createElement('button'); btn.className = 'key black';
      btn.style.width = `${bPct}%`; btn.style.left = `calc(${(idx + 1) * wPct}% - ${bPct / 2}%)`;
      btn.innerHTML = `<span class="key-kbd-label">${midiToKbdLabel.get(m) || ''}</span><span class="key-badge"></span><span class="key-in-scale-dot"></span><span class="key-note-label"></span><span class="key-degree-label"></span>`;
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); handleNotePress(m, 0.85, 'pointer'); });
      btn.addEventListener('pointerup', () => handleNoteRelease(m, 'pointer'));
      el.keyboard.appendChild(btn); keyElements.set(m, btn);
    }
    updateKeyboardUI();
  }

  function updateKeyboardUI() {
    const scalePcs = new Set(T.getScalePitchClasses(state.rootPc, state.scale));
    const sc = T.SCALES[state.scale]; const hide = shouldHideLabels();
    for (let m = T.MIDI_MIN; m <= T.MIDI_MAX; m++) {
      const btn = keyElements.get(m); if (!btn) continue;
      const pc = T.mod12(m), inScale = scalePcs.has(pc), deg = T.getScaleDegreeIndex(pc, state.rootPc, state.scale);
      btn.classList.toggle('in-scale', inScale); btn.classList.toggle('out-of-key', !inScale); btn.classList.toggle('locked', state.keyLock && !inScale);
      btn.classList.toggle('is-tonic', pc === state.rootPc); btn.classList.toggle('hide-labels', hide);
      btn.classList.toggle('diff-added', state.diffAdded.has(pc)); btn.classList.toggle('diff-shared', state.diffShared.has(pc) && !state.diffAdded.has(pc));
      btn.classList.remove('lit', 'role-root-lit', 'role-third-lit', 'role-fifth-lit', 'role-ext-lit');
      const badge = btn.querySelector('.key-badge'); badge.textContent = '';
      if (state.litMap.has(m)) { const r = state.litMap.get(m); btn.classList.add('lit', `role-${r}-lit`); badge.textContent = T.ROLE_META[r].symbol; }
      else if (state.heldMidis.has(m)) { btn.classList.add('lit', 'role-root-lit'); badge.textContent = '●'; }
      btn.querySelector('.key-note-label').textContent = T.getNoteName(pc, state.rootPc);
      btn.querySelector('.key-degree-label').textContent = deg >= 0 ? sc.romans[deg] : '';
    }
    el.lowerOctMode.textContent = state.scaffolding === 'manual' ? '· Manual Bass' : '· Chord Trigger';
    el.whyPanel.classList.toggle('dimmed', hide);
  }

  function updateReadout(chord) {
    if (!chord) return;
    el.readoutName.textContent = chord.name; el.readoutRoman.textContent = chord.roman || '—'; el.readoutNashville.textContent = chord.nashville ? `#${chord.nashville}` : '—';
    el.readoutFormula.innerHTML = '';
    chord.formula.forEach((item, i) => {
      if (i > 0) { const s = document.createElement('span'); s.className = 'formula-sep'; s.textContent = '–'; el.readoutFormula.appendChild(s); }
      const c = document.createElement('span'); c.className = `formula-chip role-${item.role}`; c.innerHTML = `<span class="sym">${item.symbol}</span> ${item.interval} <strong>${item.note}</strong>`; el.readoutFormula.appendChild(c);
    });
    el.readoutDelta.innerHTML = chord.delta;
  }

  function playChordObject(chord, durationSec = 1.15) {
    Audio.clearScheduled();
    const midis = chord.notes.map((n) => n.midi);
    const roles = new Map(chord.notes.map((n) => [n.midi, n.role]));
    state.litMap.clear();
    if (state.playStyle === 'block') { chord.notes.forEach((n) => state.litMap.set(n.midi, n.role)); updateKeyboardUI(); }
    Audio.playChord(midis, { style: state.playStyle, durationSec, velocity: 0.82, bpm: state.bpm, onNote: (m) => { state.litMap.set(m, roles.get(m) || 'root'); updateKeyboardUI(); } });
    if (state.litClearTimer) clearTimeout(state.litClearTimer);
    state.litClearTimer = setTimeout(() => { state.litMap.clear(); updateKeyboardUI(); }, durationSec * 1000 + 250);
    updateReadout(chord);
  }

  function handleNotePress(midi, vel = 0.85, source = 'pointer') {
    wakeAudioLed(); const pc = T.mod12(midi);
    if (state.keyLock && !state.ear.active && !T.getScalePitchClasses(state.rootPc, state.scale).includes(pc)) return;
    if (state.ear.active && !state.ear.solved) { Audio.playOneShot(midi, 0.55, vel); handleEarGuess(midi); return; }
    if (isChordModeForMidi(midi) && source !== 'midi') {
      const deg = T.getScaleDegreeIndex(pc, state.rootPc, state.scale);
      const info = deg >= 0 ? T.getDiatonicChordInfo(state.rootPc, state.scale, deg) : { chordRootPc: pc, quality: 'major', roman: 'Chr', nashville: '—', degreeIdx: null };
      state.lastChordSpec = { chordRootPc: info.chordRootPc, baseQuality: info.quality, romanBase: info.roman, nashvilleBase: info.nashville, degreeIdx: info.degreeIdx };
      playChordObject(T.buildChord({ ...state.lastChordSpec, keyRootPc: state.rootPc, scaleId: state.scale, modifiers: state.modifiers, inversion: state.inversion }));
      return;
    }
    state.heldMidis.add(midi); Audio.noteOn(midi, vel, source);
    updateReadout(T.analyzeActiveNotes(Array.from(state.heldMidis), state.rootPc, state.scale));
    updateKeyboardUI();
  }

  function handleNoteRelease(midi, source = 'pointer') { if (source !== 'midi' && isChordModeForMidi(midi)) return; state.heldMidis.delete(midi); Audio.noteOff(midi, source); updateKeyboardUI(); }

  function renderProgressionRibbon() {
    const sc = T.SCALES[state.scale]; el.progressionSlots.innerHTML = '';
    state.progression.forEach((degIdx, slotIdx) => {
      const info = T.getDiatonicChordInfo(state.rootPc, state.scale, degIdx);
      const chord = T.buildChord({ chordRootPc: info.chordRootPc, baseQuality: info.quality, romanBase: info.roman, keyRootPc: state.rootPc, scaleId: state.scale });
      const slot = document.createElement('div'); slot.className = 'prog-slot' + (state.activeSlot === slotIdx ? ' active' : '');
      slot.innerHTML = `<div class="prog-slot-top"><span class="prog-roman">${info.roman}</span><span class="prog-chord">${chord.name}</span></div>`;
      const sel = document.createElement('select'); sel.className = 'prog-select';
      sc.intervals.forEach((_, d) => { const oi = T.getDiatonicChordInfo(state.rootPc, state.scale, d); const opt = document.createElement('option'); opt.value = String(d); opt.textContent = oi.roman; if (d === degIdx) opt.selected = true; sel.appendChild(opt); });
      sel.addEventListener('click', (e) => e.stopPropagation());
      sel.addEventListener('change', (e) => { state.progression[slotIdx] = Number(e.target.value); renderProgressionRibbon(); triggerSlot(slotIdx); });
      slot.appendChild(sel); slot.addEventListener('click', () => triggerSlot(slotIdx)); el.progressionSlots.appendChild(slot);
    });
  }

  function triggerSlot(slotIdx) {
    wakeAudioLed(); state.activeSlot = slotIdx;
    const info = T.getDiatonicChordInfo(state.rootPc, state.scale, state.progression[slotIdx]);
    state.lastChordSpec = { chordRootPc: info.chordRootPc, baseQuality: info.quality, romanBase: info.roman, nashvilleBase: info.nashville, degreeIdx: info.degreeIdx };
    renderProgressionRibbon();
    playChordObject(T.buildChord({ ...state.lastChordSpec, keyRootPc: state.rootPc, scaleId: state.scale, modifiers: state.modifiers, inversion: state.inversion }));
  }

  function renderBeatDots() { el.beatDots.innerHTML = ''; for (let i = 0; i < state.meter; i++) { const d = document.createElement('span'); d.className = 'beat-dot'; el.beatDots.appendChild(d); } }
  function tickMetronome() {
    const beat = state.currentBeat % state.meter; Audio.playMetronomeClick(beat === 0);
    el.beatDots.querySelectorAll('.beat-dot').forEach((d, idx) => { d.classList.toggle('active', idx === beat); d.classList.toggle('accent', idx === beat && beat === 0); });
    if (state.loopProgression && beat === 0) { triggerSlot(state.loopSlotCursor % state.progression.length); state.loopSlotCursor = (state.loopSlotCursor + 1) % state.progression.length; }
    state.currentBeat = (beat + 1) % state.meter;
  }

  function startEar() {
    wakeAudioLed(); state.ear.active = true; state.ear.solved = false; state.ear.targetPc = state.rootPc;
    const ch = T.buildChord({ chordRootPc: state.rootPc, baseQuality: state.scale === 'minor' ? 'minor' : 'major', keyRootPc: state.rootPc, scaleId: state.scale });
    state.ear.targetMidis = ch.notes.map((n) => n.midi);
    el.earPanel.classList.add('active'); el.earStartLabel.textContent = 'Exit Ear Check'; el.earReplayBtn.classList.remove('hidden'); el.earRevealBtn.classList.remove('hidden');
    el.earPrompt.innerHTML = 'Labels hidden. Click the <strong>"home" (tonic)</strong> note.'; updateKeyboardUI(); Audio.playChord(state.ear.targetMidis, { style: 'strum' });
  }
  function handleEarGuess(midi) {
    if (T.mod12(midi) === state.ear.targetPc) { state.ear.solved = true; el.earPrompt.className = 'ear-prompt good'; el.earPrompt.innerHTML = `Nice ear! <strong>${T.getNoteName(midi, state.rootPc)}</strong> is home.`; updateKeyboardUI(); }
    else { el.earPrompt.className = 'ear-prompt retry'; el.earPrompt.textContent = 'Try finding the stable home note.'; }
  }
  function exitEar() { state.ear.active = false; state.ear.solved = false; el.earPanel.classList.remove('active'); el.earStartLabel.textContent = 'Start Ear Check'; el.earReplayBtn.classList.add('hidden'); el.earRevealBtn.classList.add('hidden'); el.earPrompt.className = 'ear-prompt'; el.earPrompt.textContent = 'Hides labels, plays a tonic chord or short motif, and invites you to find it by ear.'; updateKeyboardUI(); }

  function bindEvents() {
    document.querySelectorAll('.mode-btn').forEach((b) => b.addEventListener('click', () => { state.scaffolding = b.dataset.mode; document.querySelectorAll('.mode-btn').forEach((x) => x.classList.toggle('active', x === b)); el.manualHintsBtn.classList.toggle('hidden', state.scaffolding !== 'manual'); updateKeyboardUI(); }));
    el.manualHintsBtn.addEventListener('click', () => { state.manualHints = !state.manualHints; el.manualHintsBtn.classList.toggle('active', state.manualHints); updateKeyboardUI(); });
    el.keyLockBtn.addEventListener('click', () => { state.keyLock = !state.keyLock; el.keyLockBtn.classList.toggle('active', state.keyLock); el.keyLockState.textContent = state.keyLock ? 'ON' : 'OFF'; updateKeyboardUI(); });
    el.volumeSlider.addEventListener('input', (e) => Audio.setVolume(parseFloat(e.target.value)));
    document.querySelectorAll('.scale-btn').forEach((b) => b.addEventListener('click', () => changeKey(state.rootPc, b.dataset.scale)));
    document.querySelectorAll('.mod-btn').forEach((b) => b.addEventListener('click', () => {
      const m = b.dataset.mod; state.modifiers[m] = !state.modifiers[m];
      if (m === 'sus4' && state.modifiers.sus4) state.modifiers.minor = false;
      if (m === 'minor' && state.modifiers.minor) state.modifiers.sus4 = false;
      document.querySelectorAll('.mod-btn').forEach((x) => x.classList.toggle('active', Boolean(state.modifiers[x.dataset.mod])));
      playChordObject(T.buildChord({ ...state.lastChordSpec, keyRootPc: state.rootPc, scaleId: state.scale, modifiers: state.modifiers, inversion: state.inversion, lastChange: m }));
    }));
    el.clearModsBtn.addEventListener('click', () => { state.modifiers = { minor: false, seventh: false, sus4: false, ninth: false }; state.inversion = 0; document.querySelectorAll('.mod-btn').forEach((x) => x.classList.remove('active')); el.inversionLabel.textContent = 'Root'; el.invDots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('active', i === 0)); });
    el.inversionBtn.addEventListener('click', () => { state.inversion = (state.inversion + 1) % 3; el.inversionLabel.textContent = ['Root', '1st Inv', '2nd Inv'][state.inversion]; el.invDots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('active', i === state.inversion)); playChordObject(T.buildChord({ ...state.lastChordSpec, keyRootPc: state.rootPc, scaleId: state.scale, modifiers: state.modifiers, inversion: state.inversion, lastChange: 'inversion' })); });
    el.progResetBtn.addEventListener('click', () => { state.progression = [0, 4, 5, 3]; renderProgressionRibbon(); });
    el.progLoopBtn.addEventListener('click', () => { state.loopProgression = !state.loopProgression; el.progLoopBtn.classList.toggle('active', state.loopProgression); if (state.loopProgression && !state.metroRunning) { state.metroRunning = true; tickMetronome(); state.metroTimer = setInterval(tickMetronome, (60 / state.bpm) * 1000); } });
    el.metroToggleBtn.addEventListener('click', () => { if (state.metroRunning) { state.metroRunning = false; clearInterval(state.metroTimer); el.metroBtnLabel.textContent = 'Start'; el.metroToggleBtn.classList.remove('active'); } else { state.metroRunning = true; state.currentBeat = 0; el.metroBtnLabel.textContent = 'Stop'; el.metroToggleBtn.classList.add('active'); tickMetronome(); state.metroTimer = setInterval(tickMetronome, (60 / state.bpm) * 1000); } });
    document.querySelectorAll('.meter-btn').forEach((b) => b.addEventListener('click', () => { state.meter = Number(b.dataset.meter); document.querySelectorAll('.meter-btn').forEach((x) => x.classList.toggle('active', x === b)); renderBeatDots(); }));
    el.bpmSlider.addEventListener('input', (e) => { state.bpm = Number(e.target.value); el.bpmValue.textContent = String(state.bpm); if (state.metroRunning) { clearInterval(state.metroTimer); state.metroTimer = setInterval(tickMetronome, (60 / state.bpm) * 1000); } });
    document.querySelectorAll('.style-btn').forEach((b) => b.addEventListener('click', () => { state.playStyle = b.dataset.style; document.querySelectorAll('.style-btn').forEach((x) => x.classList.toggle('active', x === b)); }));
    el.earStartBtn.addEventListener('click', () => (state.ear.active ? exitEar() : startEar()));
    el.earReplayBtn.addEventListener('click', () => Audio.playChord(state.ear.targetMidis, { style: 'strum' }));
    el.earRevealBtn.addEventListener('click', () => { state.ear.solved = true; el.earPrompt.textContent = `Answer: ${T.getNoteName(state.ear.targetPc, state.rootPc)}`; updateKeyboardUI(); });
    const pressed = new Set();
    window.addEventListener('keydown', (e) => { if (e.repeat || ['INPUT', 'SELECT'].includes(e.target.tagName)) return; const k = e.key.toLowerCase(); if (kbdToMidi.has(k) && !pressed.has(k)) { pressed.add(k); handleNotePress(kbdToMidi.get(k), 0.85, 'kbd'); } });
    window.addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); if (kbdToMidi.has(k)) { pressed.delete(k); handleNoteRelease(kbdToMidi.get(k), 'kbd'); } });
  }

  renderCircleOfFifths(); buildKeyboard(); renderProgressionRibbon(); renderBeatDots(); bindEvents();
  Midi.init({ onNoteOn: (m, v) => handleNotePress(m, v, 'midi'), onNoteOff: (m) => handleNoteRelease(m, 'midi'), onStatusChange: (s, l) => { el.midiStatus.classList.toggle('connected', s === 'connected'); el.midiStatusText.textContent = l; } });
  updateReadout(T.buildChord({ ...state.lastChordSpec, keyRootPc: state.rootPc, scaleId: state.scale }));
})();
