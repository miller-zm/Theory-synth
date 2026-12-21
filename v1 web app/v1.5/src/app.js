(function () {
  'use strict';

  const T = window.Theory;
  const Audio = window.AudioEngine;
  const Midi = window.MidiBridge;

  const POPUP_DURATION_MS = 2600; // Longer V1.5 pop-up visibility

  // =========================================================
  // APPLICATION STATE (V1.5)
  // =========================================================
  const state = {
    cofIndex: 0,
    rootPc: 0,
    scaleIndex: 0,              // Index into T.SCALE_LIST (0..6)
    scaleId: 'major',
    keyLock: true,
    chordGuide: true,
    whiteKeyMap: false,
    baseOctave: 3,              // C3–B4
    tone: 'rhodes',
    drumStyle: 'metronome',

    autoChord: false,           // New V1.5 Auto diatonic triad mode
    chords: {
      major: false,
      minor: false,
      dim: false,
      seventh: false,
      ninth: false,
      sus4: false,
    },
    inversion: 0,
    playStyle: 'block',
    bpm: 96,
    meter: 4,

    // Unified master beat clock
    clockTimer: null,
    beatCounter: 0,
    metroRunning: false,
    loopProgression: false,
    loopSlotCursor: 0,

    progression: [0, 3, 4, 5],
    activeSlot: null,

    activeHolds: new Map(),
    litByTag: new Map(),
    dimByTag: new Map(),

    // Tap tempo timestamps
    tapTimes: [],

    // Overlay timeout handle (single shared timer)
    overlayTimer: null,

    // Keyboard/MIDI-only Looper state
    looper: {
      mode: 'idle',             // 'idle' | 'recording' | 'playing' | 'overdub' | 'stopped'
      layers: [],               // Array of layers, each is Array<{ type: 'on'|'off', tMs, midis, velocity, style }>
      activeLayerEvents: [],
      loopDurationMs: 0,
      recordStartMs: 0,
      playStartMs: 0,
      playbackTimers: [],
      cycleTimer: null,
      rafId: null,
    },
  };

  const WHITE_OFFSETS = [];
  for (let o = 0; o <= 23; o++) {
    if (!T.isBlackOffset(o)) WHITE_OFFSETS.push(o);
  }

  // DOM Cache
  const el = {
    chordGuideBtn: document.getElementById('chordGuideBtn'),
    keyLockBtn: document.getElementById('keyLockBtn'),
    whiteKeyMapBtn: document.getElementById('whiteKeyMapBtn'),
    midiStatus: document.getElementById('midiStatus'),
    midiStatusText: document.getElementById('midiStatusText'),
    volumeSlider: document.getElementById('volumeSlider'),

    rootDial: document.getElementById('rootDial'),
    rootDialIndicator: document.getElementById('rootDialIndicator'),
    scaleTypeDial: document.getElementById('scaleTypeDial'),
    scaleTypeDialIndicator: document.getElementById('scaleTypeDialIndicator'),

    readoutName: document.getElementById('readoutName'),
    readoutRoman: document.getElementById('readoutRoman'),
    permScaleReadout: document.getElementById('permScaleReadout'),
    readoutFormula: document.getElementById('readoutFormula'),
    oledProgStrip: document.getElementById('oledProgStrip'),

    cofPopup: document.getElementById('cofPopup'),
    cofArcTrack: document.getElementById('cofArcTrack'),
    rolodexPopup: document.getElementById('rolodexPopup'),
    rolodexList: document.getElementById('rolodexList'),
    bpmPopup: document.getElementById('bpmPopup'),
    bpmPopupNum: document.getElementById('bpmPopupNum'),

    progressionDials: document.getElementById('progressionDials'),
    progResetBtn: document.getElementById('progResetBtn'),
    progLoopBtn: document.getElementById('progLoopBtn'),

    looperLed: document.getElementById('looperLed'),
    looperLayerBadge: document.getElementById('looperLayerBadge'),
    loopRecBtn: document.getElementById('loopRecBtn'),
    loopPlayStopBtn: document.getElementById('loopPlayStopBtn'),
    loopPlaySym: document.getElementById('loopPlaySym'),
    loopPlayLbl: document.getElementById('loopPlayLbl'),
    loopUndoBtn: document.getElementById('loopUndoBtn'),
    loopClearBtn: document.getElementById('loopClearBtn'),
    looperProgressBar: document.getElementById('looperProgressBar'),

    beatDots: document.getElementById('beatDots'),
    metroToggleBtn: document.getElementById('metroToggleBtn'),
    metroIcon: document.getElementById('metroIcon'),
    metroBtnLabel: document.getElementById('metroBtnLabel'),
    bpmSlider: document.getElementById('bpmSlider'),
    tapTempoBtn: document.getElementById('tapTempoBtn'),
    drumStyleSelect: document.getElementById('drumStyleSelect'),
    toneSelect: document.getElementById('toneSelect'),

    autoModeBtn: document.getElementById('autoModeBtn'),
    chordGrid: document.getElementById('chordGrid'),
    inversionBtn: document.getElementById('inversionBtn'),
    inversionLabel: document.getElementById('inversionLabel'),
    invDots: document.getElementById('invDots'),

    octDownBtn: document.getElementById('octDownBtn'),
    octUpBtn: document.getElementById('octUpBtn'),
    octRangeBadge: document.getElementById('octRangeBadge'),
    keyboard: document.getElementById('keyboard'),
  };

  const slotElements = new Map();
  const kbdToOffset = new Map();
  T.KEY_BINDINGS.forEach((b) => kbdToOffset.set(b.key, b.offset));

  // =========================================================
  // HELPERS
  // =========================================================
  function getMidiMin() { return (state.baseOctave + 1) * 12; }
  function hasAnyManualChordSelected() {
    const c = state.chords;
    return c.major || c.minor || c.dim || c.seventh || c.ninth || c.sus4;
  }
  function isChordActive() {
    return state.autoChord || hasAnyManualChordSelected();
  }
  function isAnyNotePlaying() { return state.litByTag.size > 0; }

  function getSlotSoundingInfo(offset) {
    const midiMin = getMidiMin();
    const isBlack = T.isBlackOffset(offset);
    if (!state.whiteKeyMap) {
      const midi = midiMin + offset;
      const pc = T.mod12(midi);
      const scalePcs = T.getScalePitchClasses(state.rootPc, state.scaleId);
      const inScale = scalePcs.includes(pc);
      const degIdx = T.getScaleDegreeIndex(pc, state.rootPc, state.scaleId);
      return { offset, midi, pc, isBlack, inScale, degIdx, disabled: state.keyLock && !inScale };
    }
    if (isBlack) return { offset, midi: null, pc: null, isBlack: true, inScale: false, degIdx: -1, disabled: true };
    const whiteIdx = WHITE_OFFSETS.indexOf(offset);
    const sc = T.getScaleDef(state.scaleId);
    const len = sc.intervals.length;
    const octShift = Math.floor(whiteIdx / len);
    const degIdx = whiteIdx % len;
    const midi = midiMin + state.rootPc + octShift * 12 + sc.intervals[degIdx];
    return { offset, midi, pc: T.mod12(midi), isBlack: false, inScale: true, degIdx, disabled: false };
  }

  function getDefaultProgression() {
    const len = T.getScaleDef(state.scaleId).intervals.length;
    if (len >= 7) return [0, 3, 4, 5]; // I - IV - V - vi
    if (len === 6) return [0, 2, 4, 5];
    return [0, 1, 3, 4];
  }

  function getAllLitRoleMap() {
    const map = new Map();
    for (const [, roleMap] of state.litByTag) for (const [midi, role] of roleMap) map.set(midi, role);
    return map;
  }
  function getAllDimPcRoleMap() {
    const map = new Map();
    for (const [, pcMap] of state.dimByTag) for (const [pc, role] of pcMap) if (!map.has(pc)) map.set(pc, role);
    return map;
  }

  function updateOctaveRangeUI() {
    el.octRangeBadge.textContent = `C${state.baseOctave}–B${state.baseOctave + 1}`;
    el.octDownBtn.disabled = state.baseOctave <= 1;
    el.octUpBtn.disabled = state.baseOctave >= 5;
  }

  function updatePermanentScaleReadout() {
    const keyName = T.CIRCLE_OF_FIFTHS[state.cofIndex].label.split('/')[0];
    const scaleName = T.getScaleDef(state.scaleId).name;
    el.permScaleReadout.textContent = `${keyName} ${scaleName}`;
  }

  function attachDragDial(element, { getValue, setValue, stepCount, pxPerStep = 18, onStart }) {
    let dragging = false;
    let startY = 0;
    let startVal = 0;

    element.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      dragging = true;
      startY = e.clientY;
      startVal = getValue();
      try { element.setPointerCapture(e.pointerId); } catch (_) {}
      if (onStart) onStart();
    });

    element.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = startY - e.clientY;
      const deltaSteps = Math.round(dy / pxPerStep);
      const next = ((startVal + deltaSteps) % stepCount + stepCount) % stepCount;
      if (next !== getValue()) setValue(next);
    });

    const stop = () => { dragging = false; };
    element.addEventListener('pointerup', stop);
    element.addEventListener('pointercancel', stop);
  }

  // =========================================================
  // OLED OVERLAYS (Partial-arc CoF, Vertical Rolodex, Temporary BPM)
  // =========================================================
  function hideAllOverlays() {
    el.cofPopup.classList.add('hidden');
    el.rolodexPopup.classList.add('hidden');
    el.bpmPopup.classList.add('hidden');
  }

  function scheduleOverlayHide() {
    if (state.overlayTimer) clearTimeout(state.overlayTimer);
    state.overlayTimer = setTimeout(() => {
      hideAllOverlays();
    }, POPUP_DURATION_MS);
  }

  function showCofArcOverlay() {
    hideAllOverlays();
    el.cofArcTrack.innerHTML = '';
    const offsets = [-2, -1, 0, 1, 2];
    offsets.forEach((off) => {
      const idx = (state.cofIndex + off + 12) % 12;
      const entry = T.CIRCLE_OF_FIFTHS[idx];
      const div = document.createElement('div');
      div.className = `cof-arc-item dist-${Math.abs(off)}`;
      div.textContent = entry.label.split('/')[0];
      el.cofArcTrack.appendChild(div);
    });
    el.cofPopup.classList.remove('hidden');
    scheduleOverlayHide();
  }

  function showRolodexOverlay() {
    hideAllOverlays();
    el.rolodexList.innerHTML = '';
    const len = T.SCALE_LIST.length;
    [-2, -1, 0, 1, 2].forEach((off) => {
      const idx = (state.scaleIndex + off + len) % len;
      const sc = T.SCALE_LIST[idx];
      const div = document.createElement('div');
      div.className = `rolodex-item dist-${Math.abs(off)}`;
      div.textContent = sc.name;
      el.rolodexList.appendChild(div);
    });
    el.rolodexPopup.classList.remove('hidden');
    scheduleOverlayHide();
  }

  function showBpmOverlay() {
    hideAllOverlays();
    el.bpmPopupNum.textContent = String(state.bpm);
    el.bpmPopup.classList.remove('hidden');
    scheduleOverlayHide();
  }

  function updateScaleDialAngles() {
    el.rootDialIndicator.style.transform = `rotate(${state.cofIndex * 30}deg)`;
    el.scaleTypeDialIndicator.style.transform = `rotate(${(state.scaleIndex / T.SCALE_LIST.length) * 300 - 150}deg)`;
  }

  function setRootIndex(nextIdx) {
    Audio.ensureContext();
    state.cofIndex = ((nextIdx % 12) + 12) % 12;
    state.rootPc = T.CIRCLE_OF_FIFTHS[state.cofIndex].pc;
    updateScaleDialAngles();
    updatePermanentScaleReadout();
    renderProgressionSection();
    updateKeyboardUI();
    showCofArcOverlay();
  }

  function setScaleIndex(nextIdx) {
    Audio.ensureContext();
    const len = T.SCALE_LIST.length;
    state.scaleIndex = ((nextIdx % len) + len) % len;
    state.scaleId = T.SCALE_LIST[state.scaleIndex].id;

    const maxLen = T.getScaleDef(state.scaleId).intervals.length;
    state.progression = state.progression.map((d) => (d >= maxLen ? d % maxLen : d));

    updateScaleDialAngles();
    updatePermanentScaleReadout();
    renderProgressionSection();
    updateKeyboardUI();
    showRolodexOverlay();
  }

  // =========================================================
  // PERMANENT OLED PROGRESSION READOUT + SQUASHED 4 KNOBS (no labels under knobs)
  // =========================================================
  function renderProgressionSection() {
    const sc = T.getScaleDef(state.scaleId);
    const stepCount = sc.intervals.length;

    // 1. Permanent readout inside OLED aligned above the 4 knobs
    el.oledProgStrip.innerHTML = '';
    // 2. Squashed 4 rotary dials with NO text underneath
    el.progressionDials.innerHTML = '';

    state.progression.forEach((degIdx, slotIdx) => {
      const info = T.getDiatonicChordInfo(state.rootPc, state.scaleId, degIdx);
      const chord = T.buildChord({
        chordRootPc: info.chordRootPc,
        rootMidi: getMidiMin() + info.chordRootPc,
        baseQuality: info.quality,
        romanBase: info.roman,
        keyRootPc: state.rootPc,
        scaleId: state.scaleId,
        degreeIdx: info.degreeIdx,
        useExplicitChords: false,
      });

      const oledItem = document.createElement('div');
      oledItem.className = 'oled-prog-item' + (state.activeSlot === slotIdx ? ' active' : '');
      oledItem.innerHTML = `<span class="pr-rom">${info.roman}</span><span class="pr-name">${chord.name}</span>`;
      el.oledProgStrip.appendChild(oledItem);

      const cell = document.createElement('div');
      cell.className = 'prog-dial-cell';
      const dial = document.createElement('div');
      dial.className = 'rotary-dial small';
      dial.setAttribute('role', 'slider');
      dial.setAttribute('aria-label', `Progression slot ${slotIdx + 1} knob`);
      dial.title = 'Drag up/down to pick chord';

      const cap = document.createElement('span');
      cap.className = 'dial-cap';
      const ind = document.createElement('span');
      ind.className = 'dial-indicator';
      ind.style.transform = `rotate(${(degIdx / stepCount) * 300 - 150}deg)`;
      cap.appendChild(ind);
      dial.appendChild(cap);

      attachDragDial(dial, {
        getValue: () => state.progression[slotIdx],
        setValue: (nextDeg) => {
          state.progression[slotIdx] = nextDeg;
          renderProgressionSection();
        },
        stepCount,
        pxPerStep: 18,
      });

      cell.appendChild(dial);
      el.progressionDials.appendChild(cell);
    });
  }

  function buildProgressionSlotChord(slotIdx) {
    const info = T.getDiatonicChordInfo(state.rootPc, state.scaleId, state.progression[slotIdx]);
    return T.buildChord({
      chordRootPc: info.chordRootPc,
      rootMidi: getMidiMin() + info.chordRootPc,
      baseQuality: info.quality,
      romanBase: info.roman,
      keyRootPc: state.rootPc,
      scaleId: state.scaleId,
      degreeIdx: info.degreeIdx,
      selectedChords: state.autoChord ? {} : state.chords,
      useExplicitChords: false,
      inversion: state.inversion,
      baseMidiMin: getMidiMin(),
    });
  }

  // =========================================================
  // 24-KEY FROSTED HARDWARE KEYBOARD
  // =========================================================
  function buildKeyboard() {
    el.keyboard.innerHTML = '';
    slotElements.clear();

    const whiteLayer = document.createElement('div');
    whiteLayer.className = 'keys-white-layer';
    WHITE_OFFSETS.forEach((offset) => {
      const btn = document.createElement('button');
      btn.className = 'key white' + (offset === 12 ? ' octave-split' : '');
      btn.dataset.offset = String(offset);
      btn.innerHTML = `<span class="key-badge"></span><span class="key-root-pip"></span>`;
      attachSlotPointerEvents(btn, offset);
      whiteLayer.appendChild(btn);
      slotElements.set(offset, btn);
    });
    el.keyboard.appendChild(whiteLayer);

    const totalWhites = WHITE_OFFSETS.length;
    const whiteWidthPct = 100 / totalWhites;
    const blackWidthPct = whiteWidthPct * 0.60;

    for (let offset = 0; offset <= 23; offset++) {
      if (!T.isBlackOffset(offset)) continue;
      const leftWhiteIdx = WHITE_OFFSETS.indexOf(offset - 1);
      if (leftWhiteIdx < 0) continue;

      const btn = document.createElement('button');
      btn.className = 'key black';
      btn.dataset.offset = String(offset);
      btn.style.width = `${blackWidthPct}%`;
      btn.style.left = `${(leftWhiteIdx + 1) * whiteWidthPct}%`;
      btn.innerHTML = `<span class="key-badge"></span><span class="key-root-pip"></span>`;
      attachSlotPointerEvents(btn, offset);
      el.keyboard.appendChild(btn);
      slotElements.set(offset, btn);
    }
    updateKeyboardUI();
  }

  function attachSlotPointerEvents(btn, offset) {
    const tag = `ptr:${offset}`;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
      pressSlot(offset, tag, 0.86);
    });
    const release = () => releaseTag(tag);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('pointerleave', (e) => { if (e.buttons === 0) release(); });
  }

  function updateKeyboardUI() {
    const litRoles = getAllLitRoleMap();
    const dimPcRoles = getAllDimPcRoleMap();
    const showGuide = state.chordGuide && !state.autoChord && hasAnyManualChordSelected() && !isAnyNotePlaying();
    const guideRoots = showGuide
      ? T.getValidDiatonicRoots(state.rootPc, state.scaleId, state.chords)
      : new Set();

    for (let offset = 0; offset <= 23; offset++) {
      const btn = slotElements.get(offset);
      if (!btn) continue;
      const info = getSlotSoundingInfo(offset);
      const isTonic = info.pc !== null && info.pc === state.rootPc;

      btn.classList.toggle('in-scale', info.inScale);
      btn.classList.toggle('locked', info.disabled);
      btn.classList.toggle('is-tonic', isTonic);
      btn.classList.toggle('guide-root', showGuide && info.pc !== null && guideRoots.has(info.pc));

      btn.classList.remove(
        'lit', 'dim-lit',
        'role-root-lit', 'role-third-lit', 'role-fifth-lit', 'role-ext-lit', 'role-other-lit',
        'role-root-dim', 'role-third-dim', 'role-fifth-dim', 'role-ext-dim', 'role-other-dim'
      );
      const badgeEl = btn.querySelector('.key-badge');
      badgeEl.textContent = '';

      if (info.midi !== null && litRoles.has(info.midi)) {
        const role = litRoles.get(info.midi);
        btn.classList.add('lit', `role-${role}-lit`);
        badgeEl.textContent = T.ROLE_META[role]?.symbol || '■';
      } else if (info.pc !== null && dimPcRoles.has(info.pc)) {
        const role = dimPcRoles.get(info.pc);
        btn.classList.add('dim-lit', `role-${role}-dim`);
        badgeEl.textContent = T.ROLE_META[role]?.symbol || '■';
      }
    }
  }

  // =========================================================
  // PRESS / HOLD / RELEASE ENGINE (+ Auto mode + Looper capture!)
  // =========================================================
  function recordLooperEvent(type, tag, midis, velocity, style) {
    const L = state.looper;
    if (L.mode !== 'recording' && L.mode !== 'overdub') return;
    const now = performance.now();
    const tMs = L.mode === 'recording' ? now - L.recordStartMs : (now - L.playStartMs) % L.loopDurationMs;
    L.activeLayerEvents.push({ type, tag, tMs, midis: [...midis], velocity, style });
  }

  function pressSlot(offset, tag, velocity = 0.85) {
    Audio.ensureContext();
    const info = getSlotSoundingInfo(offset);
    if (info.midi === null || info.disabled) return;

    if (isChordActive()) {
      let chord;
      if (state.autoChord && info.degIdx >= 0) {
        // Auto mode: automatically build diatonic triad rooted on pressed note!
        const dia = T.getDiatonicChordInfo(state.rootPc, state.scaleId, info.degIdx);
        chord = T.buildChord({
          chordRootPc: dia.chordRootPc,
          rootMidi: info.midi,
          baseQuality: dia.quality,
          romanBase: dia.roman,
          keyRootPc: state.rootPc,
          scaleId: state.scaleId,
          degreeIdx: dia.degreeIdx,
          selectedChords: {},
          useExplicitChords: false,
          inversion: state.inversion,
          baseMidiMin: getMidiMin(),
        });
      } else if (state.autoChord && info.degIdx < 0) {
        // Out-of-scale key in Auto mode with Key Lock OFF: play major triad
        chord = T.buildChord({
          chordRootPc: info.pc,
          rootMidi: info.midi,
          baseQuality: 'major',
          romanBase: 'Chr',
          keyRootPc: state.rootPc,
          scaleId: state.scaleId,
          selectedChords: {},
          useExplicitChords: false,
          inversion: state.inversion,
          baseMidiMin: getMidiMin(),
        });
      } else {
        // Manual chord buttons mode
        chord = T.buildChord({
          chordRootPc: info.pc,
          rootMidi: info.midi,
          baseQuality: state.chords.dim ? 'dim' : state.chords.minor ? 'minor' : state.chords.sus4 ? 'sus4' : 'major',
          romanBase: info.degIdx >= 0 ? T.getScaleDef(state.scaleId).romans[info.degIdx] : '',
          keyRootPc: state.rootPc,
          scaleId: state.scaleId,
          degreeIdx: info.degIdx >= 0 ? info.degIdx : null,
          selectedChords: state.chords,
          useExplicitChords: true,
          inversion: state.inversion,
          baseMidiMin: getMidiMin(),
        });
      }

      const midis = chord.notes.map((n) => n.midi);
      const roleByMidi = new Map(chord.notes.map((n) => [n.midi, n.role]));

      state.activeSlot = null;
      state.activeHolds.set(tag, midis);
      state.dimByTag.set(tag, chord.chordPcRoles);
      renderProgressionSection();
      updateReadout(chord);
      recordLooperEvent('on', tag, midis, velocity, state.playStyle);

      if (state.playStyle === 'block') {
        state.litByTag.set(tag, roleByMidi);
        updateKeyboardUI();
        Audio.triggerAttack(midis, { tag, style: 'block', velocity });
      } else if (state.playStyle === 'strum') {
        state.litByTag.set(tag, new Map());
        updateKeyboardUI();
        Audio.triggerAttack(midis, {
          tag, style: 'strum', velocity,
          onNote: (m) => { const rm = state.litByTag.get(tag); if (rm) { rm.set(m, roleByMidi.get(m) || 'root'); updateKeyboardUI(); } },
        });
      } else {
        state.litByTag.set(tag, new Map());
        updateKeyboardUI();
        Audio.triggerAttack(midis, {
          tag, style: 'arp', velocity, bpm: state.bpm,
          onNote: (m) => { state.litByTag.set(tag, new Map([[m, roleByMidi.get(m) || 'root']])); updateKeyboardUI(); },
          onNoteOff: () => { state.litByTag.set(tag, new Map()); updateKeyboardUI(); },
        });
      }
      return;
    }

    // Single-note / free-play mode
    state.activeHolds.set(tag, [info.midi]);
    Audio.triggerAttack([info.midi], { tag, style: 'block', velocity });
    recordLooperEvent('on', tag, [info.midi], velocity, 'block');

    const allHeld = [];
    for (const [, list] of state.activeHolds) allHeld.push(...list);
    const analysis = T.analyzeActiveNotes(allHeld, state.rootPc, state.scaleId);
    if (analysis) {
      state.litByTag.set('__analysis', new Map(analysis.notes.map((n) => [n.midi, n.role])));
      if (analysis.chordPcRoles) state.dimByTag.set('__analysis', analysis.chordPcRoles);
      else state.dimByTag.delete('__analysis');
      updateReadout(analysis);
    }
    updateKeyboardUI();
  }

  function pressRawMidi(midi, tag, velocity = 0.85) {
    Audio.ensureContext();
    const pc = T.mod12(midi);
    if (state.keyLock && !T.getScalePitchClasses(state.rootPc, state.scaleId).includes(pc)) return;

    state.activeHolds.set(tag, [midi]);
    Audio.triggerAttack([midi], { tag, style: 'block', velocity });
    recordLooperEvent('on', tag, [midi], velocity, 'block');

    const allHeld = [];
    for (const [, list] of state.activeHolds) allHeld.push(...list);
    const analysis = T.analyzeActiveNotes(allHeld, state.rootPc, state.scaleId);
    if (analysis) {
      state.litByTag.set('__analysis', new Map(analysis.notes.map((n) => [n.midi, n.role])));
      if (analysis.chordPcRoles) state.dimByTag.set('__analysis', analysis.chordPcRoles);
      else state.dimByTag.delete('__analysis');
      updateReadout(analysis);
    }
    updateKeyboardUI();
  }

  function releaseTag(tag) {
    if (state.activeHolds.has(tag)) {
      recordLooperEvent('off', tag, [], 0, 'block');
    }
    Audio.triggerRelease(tag, 0.22);
    state.activeHolds.delete(tag);
    state.litByTag.delete(tag);
    state.dimByTag.delete(tag);

    if (!isChordActive()) {
      const remaining = [];
      for (const [, list] of state.activeHolds) remaining.push(...list);
      if (remaining.length > 0) {
        const analysis = T.analyzeActiveNotes(remaining, state.rootPc, state.scaleId);
        if (analysis) {
          state.litByTag.set('__analysis', new Map(analysis.notes.map((n) => [n.midi, n.role])));
          if (analysis.chordPcRoles) state.dimByTag.set('__analysis', analysis.chordPcRoles);
          else state.dimByTag.delete('__analysis');
          updateReadout(analysis);
        }
      } else {
        state.litByTag.delete('__analysis');
        state.dimByTag.delete('__analysis');
      }
    }
    updateKeyboardUI();
  }

  function updateReadout(chord) {
    if (!chord) return;
    el.readoutName.textContent = chord.name;
    el.readoutRoman.textContent = chord.roman || '—';

    el.readoutFormula.innerHTML = '';
    chord.formula.forEach((item, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.className = 'formula-sep';
        sep.textContent = '–';
        el.readoutFormula.appendChild(sep);
      }
      const chip = document.createElement('span');
      chip.className = `formula-chip role-${item.role}`;
      const labelPart = item.interval ? ` ${item.interval}` : '';
      chip.innerHTML = `<span class="sym">${item.symbol}</span>${labelPart} <strong>${item.note}</strong>`;
      el.readoutFormula.appendChild(chip);
    });
  }

  function syncChordButtons() {
    el.autoModeBtn.classList.toggle('active', state.autoChord);
    el.autoModeBtn.setAttribute('aria-pressed', String(state.autoChord));

    document.querySelectorAll('.chord-btn').forEach((btn) => {
      const k = btn.dataset.chord;
      const isOn = !state.autoChord && Boolean(state.chords[k]);
      btn.disabled = state.autoChord;
      btn.classList.toggle('active', isOn);
      btn.setAttribute('aria-pressed', String(isOn));
    });

    el.inversionLabel.textContent = ['Root', '1st', '2nd'][state.inversion];
    el.invDots.querySelectorAll('i').forEach((dot, i) => dot.classList.toggle('active', i === state.inversion));
    updateKeyboardUI();
  }

  // =========================================================
  // KEYBOARD/MIDI-ONLY RECORD / LOOPER
  // =========================================================
  function clearLooperTimers() {
    const L = state.looper;
    L.playbackTimers.forEach((id) => clearTimeout(id));
    L.playbackTimers = [];
    if (L.cycleTimer) { clearInterval(L.cycleTimer); L.cycleTimer = null; }
    if (L.rafId) { cancelAnimationFrame(L.rafId); L.rafId = null; }
  }

  function releaseAllLooperVoices() {
    for (let li = 0; li < state.looper.layers.length + 1; li++) {
      for (const tag of Array.from(Audio.sustainedGroups.keys())) {
        if (tag.startsWith('lpr:')) Audio.triggerRelease(tag, 0.05);
      }
      for (const tag of Array.from(Audio.arpLoops.keys())) {
        if (tag.startsWith('lpr:')) Audio.triggerRelease(tag, 0.05);
      }
    }
  }

  function updateLooperUI() {
    const L = state.looper;
    el.looperLayerBadge.textContent = `L${L.layers.length}`;
    el.looperLed.className = 'looper-led';
    el.loopRecBtn.classList.remove('active');
    el.loopPlayStopBtn.classList.remove('active');
    el.looperProgressBar.classList.remove('rec');

    if (L.mode === 'recording' || L.mode === 'overdub') {
      el.looperLed.classList.add('recording');
      el.loopRecBtn.classList.add('active');
      el.looperProgressBar.classList.add('rec');
      el.loopPlaySym.textContent = '■';
      el.loopPlayLbl.textContent = 'Stop';
    } else if (L.mode === 'playing') {
      el.looperLed.classList.add('playing');
      el.loopPlayStopBtn.classList.add('active');
      el.loopPlaySym.textContent = '■';
      el.loopPlayLbl.textContent = 'Stop';
    } else if (L.mode === 'stopped' && L.layers.length > 0) {
      el.looperLed.classList.add('stopped');
      el.loopPlaySym.textContent = '▶';
      el.loopPlayLbl.textContent = 'Play';
    } else {
      el.loopPlaySym.textContent = '▶';
      el.loopPlayLbl.textContent = 'Play';
      el.looperProgressBar.style.width = '0%';
    }
  }

  function scheduleLooperCycle() {
    const L = state.looper;
    if (L.layers.length === 0 || L.loopDurationMs <= 0) return;
    L.playStartMs = performance.now();

    L.layers.forEach((layer, li) => {
      layer.forEach((ev) => {
        const lTag = `lpr:${li}:${ev.tag}`;
        const tid = setTimeout(() => {
          if (L.mode !== 'playing' && L.mode !== 'overdub') return;
          if (ev.type === 'on') {
            Audio.triggerAttack(ev.midis, { tag: lTag, style: ev.style || 'block', velocity: ev.velocity || 0.78, bpm: state.bpm });
          } else {
            Audio.triggerRelease(lTag, 0.16);
          }
        }, Math.max(0, ev.tMs));
        L.playbackTimers.push(tid);
      });
    });
  }

  function animateLooperBar() {
    const L = state.looper;
    if (L.mode === 'recording') {
      const pct = Math.min(100, ((performance.now() - L.recordStartMs) / 8000) * 100);
      el.looperProgressBar.style.width = `${pct}%`;
      L.rafId = requestAnimationFrame(animateLooperBar);
    } else if (L.mode === 'playing' || L.mode === 'overdub') {
      const pct = L.loopDurationMs > 0 ? (((performance.now() - L.playStartMs) % L.loopDurationMs) / L.loopDurationMs) * 100 : 0;
      el.looperProgressBar.style.width = `${pct}%`;
      L.rafId = requestAnimationFrame(animateLooperBar);
    }
  }

  function startLooperPlayback() {
    const L = state.looper;
    if (L.layers.length === 0 || L.loopDurationMs <= 0) return;
    clearLooperTimers();
    releaseAllLooperVoices();
    L.mode = 'playing';
    scheduleLooperCycle();
    L.cycleTimer = setInterval(scheduleLooperCycle, L.loopDurationMs);
    animateLooperBar();
    updateLooperUI();
  }

  function stopLooperPlayback() {
    const L = state.looper;
    if (L.mode === 'recording' && L.activeLayerEvents.length > 0) {
      L.loopDurationMs = Math.max(300, performance.now() - L.recordStartMs);
      L.layers.push(L.activeLayerEvents);
      L.activeLayerEvents = [];
    } else if (L.mode === 'overdub' && L.activeLayerEvents.length > 0) {
      L.layers.push(L.activeLayerEvents);
      L.activeLayerEvents = [];
    }
    clearLooperTimers();
    releaseAllLooperVoices();
    L.mode = L.layers.length > 0 ? 'stopped' : 'idle';
    updateLooperUI();
  }

  function handleLooperRecClick() {
    Audio.ensureContext();
    const L = state.looper;

    if (L.mode === 'idle' || (L.mode === 'stopped' && L.layers.length === 0)) {
      // Start recording Layer 1
      L.mode = 'recording';
      L.activeLayerEvents = [];
      L.recordStartMs = performance.now();
      animateLooperBar();
      updateLooperUI();
    } else if (L.mode === 'recording') {
      // Finish Layer 1 and immediately start looping
      L.loopDurationMs = Math.max(350, performance.now() - L.recordStartMs);
      L.layers.push(L.activeLayerEvents);
      L.activeLayerEvents = [];
      startLooperPlayback();
    } else if (L.mode === 'playing') {
      // Start overdubbing a new layer on top of existing loop
      L.mode = 'overdub';
      L.activeLayerEvents = [];
      updateLooperUI();
    } else if (L.mode === 'overdub') {
      // Finish overdub layer and keep looping all layers together
      if (L.activeLayerEvents.length > 0) {
        L.layers.push(L.activeLayerEvents);
        L.activeLayerEvents = [];
      }
      L.mode = 'playing';
      updateLooperUI();
    } else if (L.mode === 'stopped' && L.layers.length > 0) {
      // Resume playback + overdub from beginning
      startLooperPlayback();
      L.mode = 'overdub';
      L.activeLayerEvents = [];
      updateLooperUI();
    }
  }

  function handleLooperPlayStopClick() {
    const L = state.looper;
    if (L.mode === 'recording' || L.mode === 'playing' || L.mode === 'overdub') {
      stopLooperPlayback();
    } else if (L.mode === 'stopped' && L.layers.length > 0) {
      startLooperPlayback();
    }
  }

  function handleLooperUndo() {
    const L = state.looper;
    if (L.layers.length === 0) return;
    L.layers.pop();
    if (L.layers.length === 0) {
      clearLooperTimers();
      releaseAllLooperVoices();
      L.loopDurationMs = 0;
      L.mode = 'idle';
    } else if (L.mode === 'playing') {
      startLooperPlayback();
    }
    updateLooperUI();
  }

  function handleLooperClear() {
    const L = state.looper;
    clearLooperTimers();
    releaseAllLooperVoices();
    L.layers = [];
    L.activeLayerEvents = [];
    L.loopDurationMs = 0;
    L.mode = 'idle';
    updateLooperUI();
  }

  // =========================================================
  // UNIFIED BEAT-SYNCED MASTER CLOCK + TAP TEMPO
  // =========================================================
  function renderBeatDots() {
    el.beatDots.innerHTML = '';
    for (let i = 0; i < state.meter; i++) {
      const d = document.createElement('span');
      d.className = 'beat-dot';
      el.beatDots.appendChild(d);
    }
  }

  function triggerLoopDownbeat() {
    const slotIdx = state.loopSlotCursor % state.progression.length;
    state.loopSlotCursor = (slotIdx + 1) % state.progression.length;

    state.activeSlot = slotIdx;
    const chord = buildProgressionSlotChord(slotIdx);
    const midis = chord.notes.map((n) => n.midi);
    const roleMap = new Map(chord.notes.map((n) => [n.midi, n.role]));

    renderProgressionSection();
    updateReadout(chord);
    state.litByTag.set('loop', roleMap);
    state.dimByTag.set('loop', chord.chordPcRoles);
    updateKeyboardUI();

    Audio.triggerAttack(midis, {
      tag: 'loop', style: state.playStyle, velocity: 0.78, bpm: state.bpm,
      onNote: (m) => { if (state.playStyle === 'arp') { state.litByTag.set('loop', new Map([[m, roleMap.get(m) || 'root']])); updateKeyboardUI(); } },
      onNoteOff: () => { if (state.playStyle === 'arp') { state.litByTag.set('loop', new Map()); updateKeyboardUI(); } },
    });
  }

  function onMasterBeat() {
    const beatInBar = state.beatCounter % state.meter;
    const isDownbeat = beatInBar === 0;
    if (state.metroRunning) {
      Audio.playMetronomeClick(isDownbeat, beatInBar, state.bpm, state.meter);
      el.beatDots.querySelectorAll('.beat-dot').forEach((d, idx) => {
        d.classList.toggle('active', idx === beatInBar);
        d.classList.toggle('accent', idx === beatInBar && isDownbeat);
      });
    }
    if (state.loopProgression && isDownbeat) triggerLoopDownbeat();
    state.beatCounter += 1;
  }

  function ensureClockRunning() {
    if (state.clockTimer) return;
    state.beatCounter = 0;
    onMasterBeat();
    state.clockTimer = setInterval(onMasterBeat, (60 / state.bpm) * 1000);
  }
  function stopClockIfIdle() {
    if (!state.metroRunning && !state.loopProgression && state.clockTimer) {
      clearInterval(state.clockTimer);
      state.clockTimer = null;
      state.beatCounter = 0;
    }
  }
  function rescheduleClock() {
    if (!state.clockTimer) return;
    clearInterval(state.clockTimer);
    state.clockTimer = setInterval(onMasterBeat, (60 / state.bpm) * 1000);
  }

  function applyBpm(nextBpm) {
    state.bpm = Math.max(30, Math.min(200, Math.round(nextBpm)));
    el.bpmSlider.value = String(state.bpm);
    rescheduleClock();
    showBpmOverlay();
  }

  function handleTapTempo() {
    const now = performance.now();
    // Reset window if gap > 2.5s
    if (state.tapTimes.length > 0 && now - state.tapTimes[state.tapTimes.length - 1] > 2500) {
      state.tapTimes = [];
    }
    state.tapTimes.push(now);
    if (state.tapTimes.length > 6) state.tapTimes.shift();

    if (state.tapTimes.length >= 2) {
      let sum = 0;
      for (let i = 1; i < state.tapTimes.length; i++) sum += state.tapTimes[i] - state.tapTimes[i - 1];
      const avgMs = sum / (state.tapTimes.length - 1);
      if (avgMs > 0) applyBpm(60000 / avgMs);
    } else {
      showBpmOverlay();
    }
  }

  function startMetronome() {
    Audio.ensureContext();
    state.metroRunning = true;
    el.metroToggleBtn.classList.add('active');
    el.metroToggleBtn.setAttribute('aria-pressed', 'true');
    el.metroIcon.textContent = '■';
    el.metroBtnLabel.textContent = 'Stop';
    ensureClockRunning();
  }
  function stopMetronome() {
    state.metroRunning = false;
    el.metroToggleBtn.classList.remove('active');
    el.metroToggleBtn.setAttribute('aria-pressed', 'false');
    el.metroIcon.textContent = '▶';
    el.metroBtnLabel.textContent = 'Start';
    el.beatDots.querySelectorAll('.beat-dot').forEach((d) => d.classList.remove('active', 'accent'));
    stopClockIfIdle();
  }
  function startProgressionLoop() {
    Audio.ensureContext();
    state.loopProgression = true;
    state.loopSlotCursor = 0;
    el.progLoopBtn.classList.add('active');
    el.progLoopBtn.setAttribute('aria-pressed', 'true');
    el.progLoopBtn.textContent = '■ Stop';
    if (!state.clockTimer) ensureClockRunning();
  }
  function stopProgressionLoop({ stopMetro = true } = {}) {
    state.loopProgression = false;
    Audio.triggerRelease('loop', 0.03);
    Audio.clearScheduled();
    state.litByTag.delete('loop');
    state.dimByTag.delete('loop');
    state.activeSlot = null;
    renderProgressionSection();
    updateKeyboardUI();
    el.progLoopBtn.classList.remove('active');
    el.progLoopBtn.setAttribute('aria-pressed', 'false');
    el.progLoopBtn.textContent = '▸ Loop';
    if (stopMetro && state.metroRunning) stopMetronome();
    stopClockIfIdle();
  }

  // =========================================================
  // WIRE EVENTS
  // =========================================================
  function bindEvents() {
    el.chordGuideBtn.addEventListener('click', () => {
      state.chordGuide = !state.chordGuide;
      el.chordGuideBtn.classList.toggle('active', state.chordGuide);
      el.chordGuideBtn.setAttribute('aria-pressed', String(state.chordGuide));
      updateKeyboardUI();
    });
    el.keyLockBtn.addEventListener('click', () => {
      state.keyLock = !state.keyLock;
      el.keyLockBtn.classList.toggle('active', state.keyLock);
      el.keyLockBtn.setAttribute('aria-pressed', String(state.keyLock));
      updateKeyboardUI();
    });
    el.whiteKeyMapBtn.addEventListener('click', () => {
      state.whiteKeyMap = !state.whiteKeyMap;
      el.whiteKeyMapBtn.classList.toggle('active', state.whiteKeyMap);
      el.whiteKeyMapBtn.setAttribute('aria-pressed', String(state.whiteKeyMap));
      Audio.panic(); state.activeHolds.clear(); state.litByTag.clear(); state.dimByTag.clear();
      updateKeyboardUI();
    });
    el.volumeSlider.addEventListener('input', (e) => Audio.setVolume(parseFloat(e.target.value)));

    // Dual unlabeled SCALE rotary knobs
    attachDragDial(el.rootDial, {
      getValue: () => state.cofIndex,
      setValue: (idx) => setRootIndex(idx),
      stepCount: 12,
      pxPerStep: 18,
      onStart: () => showCofArcOverlay(),
    });
    attachDragDial(el.scaleTypeDial, {
      getValue: () => state.scaleIndex,
      setValue: (idx) => setScaleIndex(idx),
      stepCount: T.SCALE_LIST.length,
      pxPerStep: 20,
      onStart: () => showRolodexOverlay(),
    });

    // Tone & Drum Style dropdowns
    el.toneSelect.addEventListener('change', (e) => { state.tone = e.target.value; Audio.setTone(state.tone); });
    el.drumStyleSelect.addEventListener('change', (e) => { state.drumStyle = e.target.value; Audio.setDrumStyle(state.drumStyle); });

    // Octave Shift
    el.octDownBtn.addEventListener('click', () => {
      if (state.baseOctave > 1) {
        state.baseOctave -= 1;
        Audio.panic(); state.activeHolds.clear(); state.litByTag.clear(); state.dimByTag.clear();
        updateOctaveRangeUI(); updateKeyboardUI();
      }
    });
    el.octUpBtn.addEventListener('click', () => {
      if (state.baseOctave < 5) {
        state.baseOctave += 1;
        Audio.panic(); state.activeHolds.clear(); state.litByTag.clear(); state.dimByTag.clear();
        updateOctaveRangeUI(); updateKeyboardUI();
      }
    });

    // Auto mode toggle
    el.autoModeBtn.addEventListener('click', () => {
      state.autoChord = !state.autoChord;
      syncChordButtons();
    });

    // Orchid-style chord buttons
    document.querySelectorAll('.chord-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.autoChord) return;
        const k = btn.dataset.chord;
        const nextVal = !state.chords[k];
        state.chords[k] = nextVal;
        if (nextVal && (k === 'major' || k === 'minor' || k === 'dim' || k === 'sus4')) {
          if (k !== 'major') state.chords.major = false;
          if (k !== 'minor') state.chords.minor = false;
          if (k !== 'dim') state.chords.dim = false;
          if (k !== 'sus4') state.chords.sus4 = false;
        }
        syncChordButtons();
      });
    });

    el.inversionBtn.addEventListener('click', () => {
      state.inversion = (state.inversion + 1) % 3;
      syncChordButtons();
    });

    el.progResetBtn.addEventListener('click', () => {
      state.progression = getDefaultProgression();
      state.activeSlot = null;
      renderProgressionSection();
    });
    el.progLoopBtn.addEventListener('click', () => {
      if (state.loopProgression) stopProgressionLoop({ stopMetro: true });
      else startProgressionLoop();
    });

    // Looper buttons
    el.loopRecBtn.addEventListener('click', handleLooperRecClick);
    el.loopPlayStopBtn.addEventListener('click', handleLooperPlayStopClick);
    el.loopUndoBtn.addEventListener('click', handleLooperUndo);
    el.loopClearBtn.addEventListener('click', handleLooperClear);

    // Drum Beat & Tap Tempo
    el.metroToggleBtn.addEventListener('click', () => { if (state.metroRunning) stopMetronome(); else startMetronome(); });
    document.querySelectorAll('.meter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.meter = Number(btn.dataset.meter);
        state.beatCounter = 0;
        document.querySelectorAll('.meter-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderBeatDots();
      });
    });
    el.bpmSlider.addEventListener('input', (e) => applyBpm(Number(e.target.value)));
    el.tapTempoBtn.addEventListener('click', handleTapTempo);

    document.querySelectorAll('.style-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.playStyle = btn.dataset.style;
        document.querySelectorAll('.style-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    const pressedKbd = new Set();
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (!kbdToOffset.has(k) || pressedKbd.has(k)) return;
      pressedKbd.add(k);
      pressSlot(kbdToOffset.get(k), `kbd:${k}`, 0.85);
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (!kbdToOffset.has(k)) return;
      pressedKbd.delete(k);
      releaseTag(`kbd:${k}`);
    });
    window.addEventListener('blur', () => {
      pressedKbd.clear();
      state.activeHolds.clear(); state.litByTag.clear(); state.dimByTag.clear();
      Audio.panic();
      updateKeyboardUI();
    });
  }

  function initMidi() {
    Midi.init({
      onNoteOn: (midi, vel) => pressRawMidi(midi, `midi:${midi}`, vel),
      onNoteOff: (midi) => releaseTag(`midi:${midi}`),
      onStatusChange: (status, label) => {
        el.midiStatus.classList.toggle('connected', status === 'connected');
        el.midiStatusText.textContent = label.length > 14 ? label.slice(0, 13) + '…' : label;
      },
    });
  }

  // BOOT
  updateScaleDialAngles();
  updatePermanentScaleReadout();
  updateOctaveRangeUI();
  buildKeyboard();
  renderProgressionSection();
  renderBeatDots();
  syncChordButtons();
  updateLooperUI();
  bindEvents();
  initMidi();

  updateReadout(T.buildChord({
    chordRootPc: 0,
    rootMidi: getMidiMin(),
    baseQuality: 'major',
    romanBase: 'I',
    keyRootPc: 0,
    scaleId: 'major',
  }));
})();
