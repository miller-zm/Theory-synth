(function () {
  'use strict';

  const T = window.Theory;
  const Audio = window.AudioEngine;
  const Midi = window.MidiBridge;

  const POPUP_DURATION_MS = 2600;
  const MAX_PROG_SLOTS = 10;
  const PLAY_STYLES = ['block', 'strum', 'arp'];
  const STYLE_LABELS = { block: 'Block', strum: 'Strum', arp: 'Arp' };
  const DRUM_NAMES = [
    'Kick', 'Sub Kick', 'Snare', 'Clap', 'Rim Snare', 'Low Tom',
    'Closed Hat', 'Mid Tom', 'Pedal Hat', 'High Tom', 'Open Hat', 'Rimshot',
    'Crash', 'Ride', 'Cowbell', 'Shaker', 'Clave', 'Lo Block',
    'Hi Block', 'Lo Conga', 'Hi Conga', 'Bongo', 'Tamb', 'Snap',
  ];

  const state = {
    cofIndex: 0,
    rootPc: 0,
    scaleIndex: 0,
    scaleId: 'major',
    keyLock: true,
    chordGuide: true,
    whiteKeyMap: false,
    baseOctave: 3,
    tone: 'rhodes',
    drumStyle: 'metronome',
    drumKitMode: false,

    autoChord: false,
    chords: { major: false, minor: false, dim: false, seventh: false, ninth: false, sus4: false },
    inversion: 0,
    playStyle: 'block',
    bpm: 96,
    meter: 4,

    findMode: false,
    findPlayedPcs: new Set(),

    // Unified master beat clock
    clockTimer: null,
    beatCounter: 0,
    lastBeatAtMs: 0,
    metroRunning: false,
    loopProgression: false,
    loopSlotCursor: 0,

    // Single push-encoder variable-length progression (up to 10 slots; null = blank terminator)
    progression: [0, 3, 4, 5],
    editSlot: 0,
    activeSlot: null,

    // Track held physical slot offsets for SEAMLESS live chord re-voicing!
    heldSlotOffsets: new Map(), // tag -> { offset, velocity }
    activeHolds: new Map(),     // tag -> midis[]
    litByTag: new Map(),        // tag -> Map(midi -> role)
    dimByTag: new Map(),        // tag -> Map(pc -> role)

    tapTimes: [],
    overlayTimer: null,

    looper: {
      mode: 'idle',             // 'idle' | 'countin' | 'recording' | 'playing' | 'overdub' | 'stopped'
      layers: [],
      activeLayerEvents: [],
      loopDurationMs: 0,
      recordStartMs: 0,
      playStartMs: 0,
      countInBeatsLeft: 0,
      countInTimer: null,
      snappingStop: false,
      playbackTimers: [],
      cycleTimer: null,
      rafId: null,
    },
  };

  const WHITE_OFFSETS = [];
  for (let o = 0; o <= 23; o++) if (!T.isBlackOffset(o)) WHITE_OFFSETS.push(o);

  const el = {
    scalePanel: document.getElementById('scalePanel'),
    chordsPanel: document.getElementById('chordsPanel'),
    progressionPanel: document.getElementById('progressionPanel'),

    findScaleBtn: document.getElementById('findScaleBtn'),
    chordGuideBtn: document.getElementById('chordGuideBtn'),
    keyLockBtn: document.getElementById('keyLockBtn'),
    whiteKeyMapBtn: document.getElementById('whiteKeyMapBtn'),
    midiStatus: document.getElementById('midiStatus'),
    midiStatusText: document.getElementById('midiStatusText'),
    volumeSlider: document.getElementById('volumeSlider'),
    drumVolumeSlider: document.getElementById('drumVolumeSlider'),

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
    metricPopup: document.getElementById('metricPopup'),
    metricPopupLabel: document.getElementById('metricPopupLabel'),
    metricPopupNum: document.getElementById('metricPopupNum'),
    metricPopupUnit: document.getElementById('metricPopupUnit'),
    finderPopup: document.getElementById('finderPopup'),
    finderNotes: document.getElementById('finderNotes'),
    finderMatches: document.getElementById('finderMatches'),
    countInPopup: document.getElementById('countInPopup'),
    countInNum: document.getElementById('countInNum'),
    countInUnit: document.getElementById('countInUnit'),

    progEncoder: document.getElementById('progEncoder'),
    progEncoderIndicator: document.getElementById('progEncoderIndicator'),
    progSlotTag: document.getElementById('progSlotTag'),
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
    inversionBtn: document.getElementById('inversionBtn'),
    inversionLabel: document.getElementById('inversionLabel'),
    invDots: document.getElementById('invDots'),

    octDownBtn: document.getElementById('octDownBtn'),
    octUpBtn: document.getElementById('octUpBtn'),
    octRangeBadge: document.getElementById('octRangeBadge'),
    feelCycleBtn: document.getElementById('feelCycleBtn'),
    feelCycleLabel: document.getElementById('feelCycleLabel'),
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
    if (state.drumKitMode || state.findMode) return false;
    return state.autoChord || hasAnyManualChordSelected();
  }
  function isAnyNotePlaying() { return state.litByTag.size > 0; }
  function isBeatClockActive() { return state.metroRunning || state.loopProgression; }

  function clearStuckVisuals() {
    Audio.panic();
    state.heldSlotOffsets.clear();
    state.activeHolds.clear();
    state.litByTag.clear();
    state.dimByTag.clear();
    updateKeyboardUI();
  }

  function getSlotSoundingInfo(offset) {
    const midiMin = getMidiMin();
    const isBlack = T.isBlackOffset(offset);
    if (state.drumKitMode) {
      return { offset, midi: midiMin + offset, pc: T.mod12(offset), isBlack, inScale: true, degIdx: -1, disabled: false };
    }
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
    if (state.drumKitMode) { el.permScaleReadout.textContent = 'Drum Kit'; return; }
    const keyName = T.CIRCLE_OF_FIFTHS[state.cofIndex].label.split('/')[0];
    el.permScaleReadout.textContent = `${keyName} ${T.getScaleDef(state.scaleId).name}`;
  }

  function attachDragDial(element, { getValue, setValue, getStepCount, pxPerStep = 18, onStart, onClick }) {
    let dragging = false;
    let moved = false;
    let startY = 0;
    let startVal = 0;

    element.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      dragging = true;
      moved = false;
      startY = e.clientY;
      startVal = getValue();
      element.classList.add('pressed');
      try { element.setPointerCapture(e.pointerId); } catch (_) {}
      if (onStart) onStart();
    });

    element.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = startY - e.clientY;
      if (Math.abs(dy) >= 6) moved = true;
      const stepCount = getStepCount();
      const deltaSteps = Math.round(dy / pxPerStep);
      const next = ((startVal + deltaSteps) % stepCount + stepCount) % stepCount;
      if (moved && next !== getValue()) setValue(next);
    });

    const stop = () => {
      if (!dragging) return;
      dragging = false;
      element.classList.remove('pressed');
      if (!moved && onClick) onClick();
    };
    element.addEventListener('pointerup', stop);
    element.addEventListener('pointercancel', stop);
  }

  // =========================================================
  // OLED OVERLAYS
  // =========================================================
  function hideTempOverlays() {
    el.cofPopup.classList.add('hidden');
    el.rolodexPopup.classList.add('hidden');
    el.metricPopup.classList.add('hidden');
    el.countInPopup.classList.add('hidden');
    if (!state.findMode) el.finderPopup.classList.add('hidden');
  }
  function scheduleOverlayHide() {
    if (state.overlayTimer) clearTimeout(state.overlayTimer);
    state.overlayTimer = setTimeout(hideTempOverlays, POPUP_DURATION_MS);
  }

  function showCofArcOverlay() {
    hideTempOverlays();
    el.cofArcTrack.innerHTML = '';
    [-2, -1, 0, 1, 2].forEach((off) => {
      const idx = (state.cofIndex + off + 12) % 12;
      const div = document.createElement('div');
      div.className = `cof-arc-item dist-${Math.abs(off)}`;
      div.textContent = T.CIRCLE_OF_FIFTHS[idx].label.split('/')[0];
      el.cofArcTrack.appendChild(div);
    });
    el.cofPopup.classList.remove('hidden');
    scheduleOverlayHide();
  }

  function showRolodexOverlay() {
    hideTempOverlays();
    el.rolodexList.innerHTML = '';
    const len = T.SCALE_LIST.length;
    [-2, -1, 0, 1, 2].forEach((off) => {
      const idx = (state.scaleIndex + off + len) % len;
      const div = document.createElement('div');
      div.className = `rolodex-item dist-${Math.abs(off)}`;
      div.textContent = T.SCALE_LIST[idx].name;
      el.rolodexList.appendChild(div);
    });
    el.rolodexPopup.classList.remove('hidden');
    scheduleOverlayHide();
  }

  function showMetricOverlay(label, value, unit) {
    hideTempOverlays();
    el.metricPopupLabel.textContent = label;
    el.metricPopupNum.textContent = String(value);
    el.metricPopupUnit.textContent = unit;
    el.metricPopup.classList.remove('hidden');
    scheduleOverlayHide();
  }

  function updateFinderOverlay() {
    if (!state.findMode) { el.finderPopup.classList.add('hidden'); return; }
    hideTempOverlays();
    el.finderPopup.classList.remove('hidden');
    const played = Array.from(state.findPlayedPcs);
    if (played.length === 0) {
      el.finderNotes.textContent = 'Play notes…';
      el.finderMatches.textContent = 'Play single notes on the keyboard to detect matching keys & scales.';
      return;
    }
    el.finderNotes.textContent = played.map((p) => T.getNoteName(p, 0)).join(' · ');
    const matches = T.findMatchingScales(state.findPlayedPcs).slice(0, 8);
    el.finderMatches.innerHTML = '';
    if (matches.length === 0) { el.finderMatches.textContent = 'No exact single-scale match for those notes.'; return; }
    matches.forEach((m) => {
      const chip = document.createElement('span');
      chip.className = 'finder-chip';
      chip.textContent = `${m.rootLabel} ${m.shortName}`;
      el.finderMatches.appendChild(chip);
    });
  }

  function toggleFindMode() {
    state.findMode = !state.findMode;
    el.findScaleBtn.classList.toggle('active', state.findMode);
    el.findScaleBtn.setAttribute('aria-pressed', String(state.findMode));
    if (state.findMode) {
      state.keyLock = false;
      el.keyLockBtn.classList.remove('active');
      el.keyLockBtn.setAttribute('aria-pressed', 'false');
      state.autoChord = false;
      state.chords = { major: false, minor: false, dim: false, seventh: false, ninth: false, sus4: false };
      clearStuckVisuals();
      syncChordButtons();
      state.findPlayedPcs.clear();
      updateFinderOverlay();
    } else {
      el.finderPopup.classList.add('hidden');
      updateKeyboardUI();
    }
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
    renderProgressionStrip();
    updateKeyboardUI();
    showCofArcOverlay();
  }

  function setScaleIndex(nextIdx) {
    Audio.ensureContext();
    const len = T.SCALE_LIST.length;
    state.scaleIndex = ((nextIdx % len) + len) % len;
    state.scaleId = T.SCALE_LIST[state.scaleIndex].id;
    state.progression = state.progression.map((d) => (d === null ? null : d >= T.getScaleDef(state.scaleId).intervals.length ? d % T.getScaleDef(state.scaleId).intervals.length : d));
    updateScaleDialAngles();
    updatePermanentScaleReadout();
    updateProgEncoderAngle();
    renderProgressionStrip();
    updateKeyboardUI();
    showRolodexOverlay();
  }

  // =========================================================
  // DRUM KIT MODE (also deselects ALL chord buttons!)
  // =========================================================
  function applyDrumKitMode(enabled) {
    state.drumKitMode = enabled;
    clearStuckVisuals();

    if (enabled) {
      state.autoChord = false;
      state.chords = { major: false, minor: false, dim: false, seventh: false, ninth: false, sus4: false };
      syncChordButtons();
      if (state.findMode) toggleFindMode();
      if (state.loopProgression) stopProgressionLoop({ stopMetro: false });
    }

    el.scalePanel.classList.toggle('kit-dimmed', enabled);
    el.chordsPanel.classList.toggle('kit-dimmed', enabled);
    el.progressionPanel.classList.toggle('kit-dimmed', enabled);
    el.chordGuideBtn.disabled = enabled;
    el.keyLockBtn.disabled = enabled;

    updatePermanentScaleReadout();
    updateKeyboardUI();
  }

  // =========================================================
  // SINGLE PUSH-ENCODER PROGRESSION (Up to 10 chords + blank)
  // =========================================================
  function getEncoderChoicesCount() {
    // Degrees 0..(N-1) plus index N = (blank)
    return T.getScaleDef(state.scaleId).intervals.length + 1;
  }

  function getActiveEditValueIndex() {
    const scLen = T.getScaleDef(state.scaleId).intervals.length;
    const val = state.progression[state.editSlot];
    return val === null || val === undefined ? scLen : val;
  }

  function updateProgEncoderAngle() {
    const count = getEncoderChoicesCount();
    const idx = getActiveEditValueIndex();
    const angle = (idx / count) * 300 - 150;
    el.progEncoderIndicator.style.transform = `rotate(${angle}deg)`;
    el.progSlotTag.textContent = `Slot ${state.editSlot + 1}`;
  }

  function renderProgressionStrip() {
    el.oledProgStrip.innerHTML = '';
    const displayCount = Math.min(MAX_PROG_SLOTS, Math.max(state.progression.length, state.editSlot + 1));

    for (let i = 0; i < displayCount; i++) {
      const degIdx = state.progression[i] ?? null;
      const item = document.createElement('div');
      item.className = 'oled-prog-item';
      if (i === state.editSlot) item.classList.add('editing-slot');
      if (i === state.activeSlot) item.classList.add('playing-slot');

      if (degIdx === null) {
        item.classList.add('blank-slot');
        item.innerHTML = `<span class="pr-rom">—</span><span class="pr-name">(blank)</span>`;
      } else {
        const info = T.getDiatonicChordInfo(state.rootPc, state.scaleId, degIdx);
        const chord = T.buildChord({
          chordRootPc: info.chordRootPc, rootMidi: getMidiMin() + info.chordRootPc,
          baseQuality: info.quality, romanBase: info.roman, keyRootPc: state.rootPc,
          scaleId: state.scaleId, degreeIdx: info.degreeIdx, useExplicitChords: false,
        });
        item.innerHTML = `<span class="pr-rom">${info.roman}</span><span class="pr-name">${chord.name}</span>`;
      }
      el.oledProgStrip.appendChild(item);
    }
    updateProgEncoderAngle();
  }

  function setProgressionSlotChoice(choiceIdx) {
    const scLen = T.getScaleDef(state.scaleId).intervals.length;
    const val = choiceIdx >= scLen ? null : choiceIdx;
    while (state.progression.length <= state.editSlot) state.progression.push(null);
    state.progression[state.editSlot] = val;
    renderProgressionStrip();
  }

  function confirmAndAdvanceProgressionSlot() {
    const curVal = state.progression[state.editSlot] ?? null;
    if (curVal === null) {
      // Selecting (blank) ends the progression immediately after the previous chord!
      state.progression = state.progression.slice(0, state.editSlot);
      if (state.progression.length === 0) state.progression = [0];
      state.editSlot = 0;
    } else if (state.editSlot >= MAX_PROG_SLOTS - 1) {
      state.editSlot = 0;
    } else {
      state.editSlot += 1;
      if (state.editSlot >= state.progression.length) {
        state.progression.push(0);
      }
    }
    renderProgressionStrip();
  }

  function buildProgressionSlotChord(slotIdx) {
    const degIdx = state.progression[slotIdx];
    if (degIdx === null || degIdx === undefined) return null;
    const info = T.getDiatonicChordInfo(state.rootPc, state.scaleId, degIdx);
    return T.buildChord({
      chordRootPc: info.chordRootPc, rootMidi: getMidiMin() + info.chordRootPc,
      baseQuality: info.quality, romanBase: info.roman, keyRootPc: state.rootPc,
      scaleId: state.scaleId, degreeIdx: info.degreeIdx,
      selectedChords: state.autoChord ? {} : state.chords,
      useExplicitChords: false, inversion: state.inversion, baseMidiMin: getMidiMin(),
    });
  }

  // =========================================================
  // 24-KEY UNIFIED-WHITE KEYBOARD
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

    const whiteWidthPct = 100 / WHITE_OFFSETS.length;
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
    const showGuide = !state.drumKitMode && !state.findMode && state.chordGuide && !state.autoChord && hasAnyManualChordSelected() && !isAnyNotePlaying();
    const guideRoots = showGuide ? T.getValidDiatonicRoots(state.rootPc, state.scaleId, state.chords) : new Set();

    for (let offset = 0; offset <= 23; offset++) {
      const btn = slotElements.get(offset);
      if (!btn) continue;
      const info = getSlotSoundingInfo(offset);
      const isTonic = !state.drumKitMode && info.pc !== null && info.pc === state.rootPc;

      btn.classList.toggle('in-scale', info.inScale);
      btn.classList.toggle('locked', info.disabled);
      btn.classList.toggle('is-tonic', isTonic);
      btn.classList.toggle('guide-root', showGuide && info.pc !== null && guideRoots.has(info.pc));
      btn.classList.remove('lit', 'dim-lit', 'role-root-lit', 'role-third-lit', 'role-fifth-lit', 'role-ext-lit', 'role-other-lit', 'role-root-dim', 'role-third-dim', 'role-fifth-dim', 'role-ext-dim', 'role-other-dim');
      const badgeEl = btn.querySelector('.key-badge');
      badgeEl.textContent = '';

      if (info.midi !== null && litRoles.has(info.midi)) {
        const role = litRoles.get(info.midi);
        btn.classList.add('lit', `role-${role}-lit`);
        badgeEl.textContent = state.drumKitMode ? '●' : (T.ROLE_META[role]?.symbol || '■');
      } else if (!state.drumKitMode && info.pc !== null && dimPcRoles.has(info.pc)) {
        const role = dimPcRoles.get(info.pc);
        btn.classList.add('dim-lit', `role-${role}-dim`);
        badgeEl.textContent = T.ROLE_META[role]?.symbol || '■';
      }
    }
  }

  // =========================================================
  // SEAMLESS PLAY / RE-VOICE / RELEASE ENGINE
  // =========================================================
  function recordLooperEvent(type, tag, midis, velocity, style, drumOffset = null) {
    const L = state.looper;
    if (L.mode !== 'recording' && L.mode !== 'overdub') return;
    const now = performance.now();
    const tMs = L.mode === 'recording' ? Math.max(0, now - L.recordStartMs) : (Math.max(0, now - L.playStartMs) % L.loopDurationMs);
    L.activeLayerEvents.push({ type, tag, tMs, midis: [...midis], velocity, style, drumOffset });
  }

  function voiceSlot(offset, tag, velocity, { isRevoice = false } = {}) {
    const info = getSlotSoundingInfo(offset);
    if (info.midi === null || info.disabled) return;

    if (state.drumKitMode) {
      Audio.playDrumKey(offset, velocity);
      state.activeHolds.set(tag, [info.midi]);
      state.litByTag.set(tag, new Map([[info.midi, 'root']]));
      if (!isRevoice) recordLooperEvent('on', tag, [info.midi], velocity, 'block', offset);
      el.readoutName.textContent = DRUM_NAMES[offset] || `Pad ${offset + 1}`;
      el.readoutRoman.textContent = 'KIT';
      el.readoutFormula.innerHTML = '';
      updateKeyboardUI();
      return;
    }

    if (state.findMode && !isRevoice) {
      state.findPlayedPcs.add(info.pc);
      updateFinderOverlay();
    }

    if (isChordActive()) {
      let chord;
      if (state.autoChord && info.degIdx >= 0) {
        const dia = T.getDiatonicChordInfo(state.rootPc, state.scaleId, info.degIdx);
        chord = T.buildChord({
          chordRootPc: dia.chordRootPc, rootMidi: info.midi, baseQuality: dia.quality, romanBase: dia.roman,
          keyRootPc: state.rootPc, scaleId: state.scaleId, degreeIdx: dia.degreeIdx,
          selectedChords: {}, useExplicitChords: false, inversion: state.inversion, baseMidiMin: getMidiMin(),
        });
      } else if (state.autoChord) {
        chord = T.buildChord({
          chordRootPc: info.pc, rootMidi: info.midi, baseQuality: 'major', romanBase: 'Chr',
          keyRootPc: state.rootPc, scaleId: state.scaleId, selectedChords: {},
          useExplicitChords: false, inversion: state.inversion, baseMidiMin: getMidiMin(),
        });
      } else {
        chord = T.buildChord({
          chordRootPc: info.pc, rootMidi: info.midi,
          baseQuality: state.chords.dim ? 'dim' : state.chords.minor ? 'minor' : state.chords.sus4 ? 'sus4' : 'major',
          romanBase: info.degIdx >= 0 ? T.getScaleDef(state.scaleId).romans[info.degIdx] : '',
          keyRootPc: state.rootPc, scaleId: state.scaleId, degreeIdx: info.degIdx >= 0 ? info.degIdx : null,
          selectedChords: state.chords, useExplicitChords: true, inversion: state.inversion, baseMidiMin: getMidiMin(),
        });
      }

      const midis = chord.notes.map((n) => n.midi);
      const roleByMidi = new Map(chord.notes.map((n) => [n.midi, n.role]));

      state.activeSlot = null;
      state.activeHolds.set(tag, midis);
      state.dimByTag.set(tag, chord.chordPcRoles);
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

    // Single-note mode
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

  function pressSlot(offset, tag, velocity = 0.85) {
    Audio.ensureContext();
    state.heldSlotOffsets.set(tag, { offset, velocity });
    voiceSlot(offset, tag, velocity, { isRevoice: false });
  }

  // Seamless live re-voicing when chord buttons/Auto/Inversion are toggled while keys are held!
  function revoiceAllHeldKeys() {
    if (state.heldSlotOffsets.size === 0) {
      state.litByTag.delete('__analysis');
      state.dimByTag.delete('__analysis');
      updateKeyboardUI();
      return;
    }
    state.litByTag.delete('__analysis');
    state.dimByTag.delete('__analysis');
    for (const [tag, { offset, velocity }] of state.heldSlotOffsets) {
      voiceSlot(offset, tag, velocity, { isRevoice: true });
    }
  }

  function pressRawMidi(midi, tag, velocity = 0.85) {
    Audio.ensureContext();
    const pc = T.mod12(midi);
    if (state.drumKitMode) {
      const offset = ((midi - 48) % 24 + 24) % 24;
      Audio.playDrumKey(offset, velocity);
      recordLooperEvent('on', tag, [midi], velocity, 'block', offset);
      return;
    }
    if (state.keyLock && !T.getScalePitchClasses(state.rootPc, state.scaleId).includes(pc)) return;
    if (state.findMode) { state.findPlayedPcs.add(pc); updateFinderOverlay(); }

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
    if (state.activeHolds.has(tag)) recordLooperEvent('off', tag, [], 0, 'block');
    Audio.triggerRelease(tag, 0.22);
    state.heldSlotOffsets.delete(tag);
    state.activeHolds.delete(tag);
    state.litByTag.delete(tag);
    state.dimByTag.delete(tag);

    if (!isChordActive() && !state.drumKitMode) {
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

    document.querySelectorAll('.chord-type-btn').forEach((btn) => {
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
  // BEAT-SNAPPED RECORD / LOOPER
  // =========================================================
  function clearLooperTimers() {
    const L = state.looper;
    L.playbackTimers.forEach((id) => clearTimeout(id));
    L.playbackTimers = [];
    if (L.cycleTimer) { clearInterval(L.cycleTimer); L.cycleTimer = null; }
    if (L.countInTimer) { clearInterval(L.countInTimer); L.countInTimer = null; }
    if (L.rafId) { cancelAnimationFrame(L.rafId); L.rafId = null; }
  }

  function releaseAllLooperVoices() {
    for (const tag of Array.from(Audio.sustainedGroups.keys())) if (tag.startsWith('lpr:')) Audio.triggerRelease(tag, 0.05);
    for (const tag of Array.from(Audio.arpLoops.keys())) if (tag.startsWith('lpr:')) Audio.triggerRelease(tag, 0.05);
  }

  function updateLooperUI() {
    const L = state.looper;
    el.looperLayerBadge.textContent = `L${L.layers.length}`;
    el.looperLed.className = 'looper-led';
    el.loopRecBtn.classList.remove('active');
    el.loopPlayStopBtn.classList.remove('active');
    el.looperProgressBar.classList.remove('rec');

    if (L.mode === 'countin') {
      el.looperLed.classList.add('countin');
      el.loopRecBtn.classList.add('active');
      el.loopPlaySym.textContent = '■'; el.loopPlayLbl.textContent = 'Stop';
    } else if (L.mode === 'recording' || L.mode === 'overdub') {
      el.looperLed.classList.add('recording');
      el.loopRecBtn.classList.add('active');
      el.looperProgressBar.classList.add('rec');
      el.loopPlaySym.textContent = '■'; el.loopPlayLbl.textContent = 'Stop';
    } else if (L.mode === 'playing') {
      el.looperLed.classList.add('playing');
      el.loopPlayStopBtn.classList.add('active');
      el.loopPlaySym.textContent = '■'; el.loopPlayLbl.textContent = 'Stop';
    } else if (L.mode === 'stopped' && L.layers.length > 0) {
      el.looperLed.classList.add('stopped');
      el.loopPlaySym.textContent = '▶'; el.loopPlayLbl.textContent = 'Play';
    } else {
      el.loopPlaySym.textContent = '▶'; el.loopPlayLbl.textContent = 'Play';
      el.looperProgressBar.style.width = '0%';
    }
  }

  function injectHeldNotesAtLoopStart() {
    const L = state.looper;
    for (const [tag, midis] of state.activeHolds) {
      if (midis && midis.length > 0) {
        L.activeLayerEvents.push({ type: 'on', tag, tMs: 0, midis: [...midis], velocity: 0.82, style: state.playStyle });
      }
    }
  }

  function beginLayer1RecordingNow() {
    const L = state.looper;
    el.countInPopup.classList.add('hidden');
    L.mode = 'recording';
    L.snappingStop = false;
    L.activeLayerEvents = [];
    L.recordStartMs = performance.now();
    injectHeldNotesAtLoopStart();
    animateLooperBar();
    updateLooperUI();
  }

  function finishLayer1RecordingNow(snappedDurationMs = null) {
    const L = state.looper;
    const rawMs = Math.max(350, performance.now() - L.recordStartMs);
    L.loopDurationMs = snappedDurationMs ?? rawMs;
    L.snappingStop = false;
    L.layers.push(L.activeLayerEvents);
    L.activeLayerEvents = [];
    startLooperPlayback();
  }

  function startOneMeasureCountIn() {
    const L = state.looper;
    clearLooperTimers();
    L.mode = 'countin';

    if (isBeatClockActive()) {
      // Align cleanly to Beat 1 of a measure with AT LEAST 4 full beats of count-in!
      const beatInBar = state.beatCounter % state.meter;
      let beatsUntilDownbeat = (state.meter - beatInBar) % state.meter;
      while (beatsUntilDownbeat < 4) beatsUntilDownbeat += state.meter;
      L.countInBeatsLeft = beatsUntilDownbeat;
      updateLooperUI();
      return;
    }

    // Standalone count-in (1 measure)
    L.countInBeatsLeft = state.meter;
    updateLooperUI();
    let countBeat = 1;
    const beatMs = (60 / state.bpm) * 1000;
    const tickCount = () => {
      if (L.mode !== 'countin') return;
      if (countBeat > state.meter) {
        clearInterval(L.countInTimer);
        L.countInTimer = null;
        beginLayer1RecordingNow();
        return;
      }
      hideTempOverlays();
      el.countInNum.textContent = String(countBeat);
      el.countInUnit.textContent = `/ ${state.meter}`;
      el.countInPopup.classList.remove('hidden');
      Audio.playMetronomeClick(countBeat === 1, countBeat - 1, state.bpm, state.meter);
      countBeat += 1;
    };
    tickCount();
    L.countInTimer = setInterval(tickCount, beatMs);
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
            if (ev.drumOffset !== null && ev.drumOffset !== undefined) Audio.playDrumKey(ev.drumOffset, ev.velocity || 0.8);
            else Audio.triggerAttack(ev.midis, { tag: lTag, style: ev.style || 'block', velocity: ev.velocity || 0.78, bpm: state.bpm });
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
    el.countInPopup.classList.add('hidden');
    L.snappingStop = false;
    if (L.mode === 'recording' && L.activeLayerEvents.length > 0) {
      L.loopDurationMs = Math.max(350, performance.now() - L.recordStartMs);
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
      startOneMeasureCountIn();
    } else if (L.mode === 'countin') {
      stopLooperPlayback();
    } else if (L.mode === 'recording') {
      if (isBeatClockActive()) {
        // Snap end of recording cleanly to the end of the current measure!
        L.snappingStop = true;
      } else {
        finishLayer1RecordingNow();
      }
    } else if (L.mode === 'playing') {
      L.mode = 'overdub';
      L.activeLayerEvents = [];
      injectHeldNotesAtLoopStart();
      updateLooperUI();
    } else if (L.mode === 'overdub') {
      if (L.activeLayerEvents.length > 0) {
        L.layers.push(L.activeLayerEvents);
        L.activeLayerEvents = [];
      }
      L.mode = 'playing';
      updateLooperUI();
    } else if (L.mode === 'stopped' && L.layers.length > 0) {
      startLooperPlayback();
      L.mode = 'overdub';
      L.activeLayerEvents = [];
      updateLooperUI();
    }
  }

  function handleLooperPlayStopClick() {
    const L = state.looper;
    if (L.mode === 'countin' || L.mode === 'recording' || L.mode === 'playing' || L.mode === 'overdub') stopLooperPlayback();
    else if (L.mode === 'stopped' && L.layers.length > 0) startLooperPlayback();
  }

  function handleLooperUndo() {
    const L = state.looper;
    if (L.layers.length === 0) return;
    L.layers.pop();
    if (L.layers.length === 0) { clearLooperTimers(); releaseAllLooperVoices(); L.loopDurationMs = 0; L.mode = 'idle'; }
    else if (L.mode === 'playing') startLooperPlayback();
    updateLooperUI();
  }

  function handleLooperClear() {
    const L = state.looper;
    clearLooperTimers(); releaseAllLooperVoices();
    el.countInPopup.classList.add('hidden');
    L.snappingStop = false; L.layers = []; L.activeLayerEvents = []; L.loopDurationMs = 0; L.mode = 'idle';
    updateLooperUI();
  }

  // =========================================================
  // UNIFIED MASTER CLOCK & TAP TEMPO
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
    const activeProg = state.progression.filter((d) => d !== null && d !== undefined);
    if (activeProg.length === 0) return;
    const slotIdx = state.loopSlotCursor % activeProg.length;
    state.loopSlotCursor = (slotIdx + 1) % activeProg.length;

    state.activeSlot = slotIdx;
    const chord = buildProgressionSlotChord(slotIdx);
    if (!chord) return;
    const midis = chord.notes.map((n) => n.midi);
    const roleMap = new Map(chord.notes.map((n) => [n.midi, n.role]));

    renderProgressionStrip();
    updateReadout(chord);
    state.litByTag.set('loop', roleMap);
    state.dimByTag.set('loop', chord.chordPcRoles);
    updateKeyboardUI();

    recordLooperEvent('on', 'prog_loop', midis, 0.78, state.playStyle);
    Audio.triggerAttack(midis, {
      tag: 'loop', style: state.playStyle, velocity: 0.78, bpm: state.bpm,
      onNote: (m) => { if (state.playStyle === 'arp') { state.litByTag.set('loop', new Map([[m, roleMap.get(m) || 'root']])); updateKeyboardUI(); } },
      onNoteOff: () => { if (state.playStyle === 'arp') { state.litByTag.set('loop', new Map()); updateKeyboardUI(); } },
    });
  }

  function onMasterBeat() {
    const beatInBar = state.beatCounter % state.meter;
    const isDownbeat = beatInBar === 0;
    state.lastBeatAtMs = performance.now();

    // Handle beat-synced looper count-in (minimum 4 full beats, lands on Beat 1!)
    const L = state.looper;
    if (L.mode === 'countin' && L.countInTimer === null) {
      if (L.countInBeatsLeft <= 0 && isDownbeat) {
        beginLayer1RecordingNow();
      } else {
        hideTempOverlays();
        el.countInNum.textContent = String(L.countInBeatsLeft);
        el.countInUnit.textContent = 'beats';
        el.countInPopup.classList.remove('hidden');
        L.countInBeatsLeft -= 1;
      }
    }

    // Handle snapped recording stop at end of current measure (on next downbeat)
    if (L.mode === 'recording' && L.snappingStop && isDownbeat) {
      const barMs = (60 / state.bpm) * state.meter * 1000;
      const elapsed = Math.max(barMs, performance.now() - L.recordStartMs);
      const bars = Math.max(1, Math.round(elapsed / barMs));
      finishLayer1RecordingNow(bars * barMs);
    }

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
      clearInterval(state.clockTimer); state.clockTimer = null; state.beatCounter = 0;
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
    showMetricOverlay('TEMPO', state.bpm, 'BPM');
  }

  function handleTapTempo() {
    const now = performance.now();
    if (state.tapTimes.length > 0 && now - state.tapTimes[state.tapTimes.length - 1] > 2500) state.tapTimes = [];
    state.tapTimes.push(now);
    if (state.tapTimes.length > 6) state.tapTimes.shift();
    if (state.tapTimes.length >= 2) {
      let sum = 0;
      for (let i = 1; i < state.tapTimes.length; i++) sum += state.tapTimes[i] - state.tapTimes[i - 1];
      const avgMs = sum / (state.tapTimes.length - 1);
      if (avgMs > 0) applyBpm(60000 / avgMs);
    } else showMetricOverlay('TEMPO', state.bpm, 'BPM');
  }

  function startMetronome() {
    Audio.ensureContext();
    state.metroRunning = true;
    el.metroToggleBtn.classList.add('active'); el.metroToggleBtn.setAttribute('aria-pressed', 'true');
    el.metroIcon.textContent = '■'; el.metroBtnLabel.textContent = 'Stop';
    ensureClockRunning();
  }
  function stopMetronome() {
    state.metroRunning = false;
    el.metroToggleBtn.classList.remove('active'); el.metroToggleBtn.setAttribute('aria-pressed', 'false');
    el.metroIcon.textContent = '▶'; el.metroBtnLabel.textContent = 'Start';
    el.beatDots.querySelectorAll('.beat-dot').forEach((d) => d.classList.remove('active', 'accent'));
    stopClockIfIdle();
  }
  function startProgressionLoop() {
    Audio.ensureContext();
    state.loopProgression = true;
    state.loopSlotCursor = 0;
    el.progLoopBtn.classList.add('active'); el.progLoopBtn.setAttribute('aria-pressed', 'true');
    el.progLoopBtn.textContent = '■';
    if (!state.clockTimer) ensureClockRunning();
  }
  function stopProgressionLoop({ stopMetro = true } = {}) {
    state.loopProgression = false;
    Audio.triggerRelease('loop', 0.03);
    Audio.clearScheduled();
    state.litByTag.delete('loop'); state.dimByTag.delete('loop');
    state.activeSlot = null;
    renderProgressionStrip();
    updateKeyboardUI();
    el.progLoopBtn.classList.remove('active'); el.progLoopBtn.setAttribute('aria-pressed', 'false');
    el.progLoopBtn.textContent = '▶';
    if (stopMetro && state.metroRunning) stopMetronome();
    stopClockIfIdle();
  }

  // =========================================================
  // WIRE EVENTS
  // =========================================================
  function bindEvents() {
    el.findScaleBtn.addEventListener('click', toggleFindMode);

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
      clearStuckVisuals();
    });

    el.volumeSlider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      Audio.setVolume(val);
      showMetricOverlay('VOLUME', Math.round(val * 100), '%');
    });

    el.drumVolumeSlider.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      Audio.setDrumVolume(val);
      showMetricOverlay('DRUM VOL', Math.round(val * 100), '%');
    });

    attachDragDial(el.rootDial, {
      getValue: () => state.cofIndex,
      setValue: (idx) => setRootIndex(idx),
      getStepCount: () => 12,
      pxPerStep: 18,
      onStart: () => showCofArcOverlay(),
    });
    attachDragDial(el.scaleTypeDial, {
      getValue: () => state.scaleIndex,
      setValue: (idx) => setScaleIndex(idx),
      getStepCount: () => T.SCALE_LIST.length,
      pxPerStep: 20,
      onStart: () => showRolodexOverlay(),
    });

    // Single Push-Encoder Progression Knob (spin = choose chord or blank; click = lock & advance!)
    attachDragDial(el.progEncoder, {
      getValue: () => getActiveEditValueIndex(),
      setValue: (choiceIdx) => setProgressionSlotChoice(choiceIdx),
      getStepCount: () => getEncoderChoicesCount(),
      pxPerStep: 16,
      onClick: () => confirmAndAdvanceProgressionSlot(),
    });

    el.toneSelect.addEventListener('change', (e) => {
      state.tone = e.target.value;
      const isKit = state.tone === 'drumkit';
      if (!isKit) Audio.setTone(state.tone);
      applyDrumKitMode(isKit);
    });
    el.drumStyleSelect.addEventListener('change', (e) => {
      state.drumStyle = e.target.value;
      Audio.setDrumStyle(state.drumStyle);
    });

    el.octDownBtn.addEventListener('click', () => {
      if (state.baseOctave > 1) { state.baseOctave -= 1; clearStuckVisuals(); updateOctaveRangeUI(); }
    });
    el.octUpBtn.addEventListener('click', () => {
      if (state.baseOctave < 5) { state.baseOctave += 1; clearStuckVisuals(); updateOctaveRangeUI(); }
    });

    // Seamless chord switching while holding keys!
    el.autoModeBtn.addEventListener('click', () => {
      state.autoChord = !state.autoChord;
      syncChordButtons();
      revoiceAllHeldKeys();
    });

    document.querySelectorAll('.chord-type-btn').forEach((btn) => {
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
        revoiceAllHeldKeys();
      });
    });

    el.inversionBtn.addEventListener('click', () => {
      state.inversion = (state.inversion + 1) % 3;
      syncChordButtons();
      revoiceAllHeldKeys();
    });

    el.progLoopBtn.addEventListener('click', () => {
      if (state.loopProgression) stopProgressionLoop({ stopMetro: true });
      else startProgressionLoop();
    });

    el.loopRecBtn.addEventListener('click', handleLooperRecClick);
    el.loopPlayStopBtn.addEventListener('click', handleLooperPlayStopClick);
    el.loopUndoBtn.addEventListener('click', handleLooperUndo);
    el.loopClearBtn.addEventListener('click', handleLooperClear);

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

    el.feelCycleBtn.addEventListener('click', () => {
      const idx = (PLAY_STYLES.indexOf(state.playStyle) + 1) % PLAY_STYLES.length;
      state.playStyle = PLAY_STYLES[idx];
      el.feelCycleLabel.textContent = STYLE_LABELS[state.playStyle];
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
      clearStuckVisuals();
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
  renderProgressionStrip();
  renderBeatDots();
  syncChordButtons();
  updateLooperUI();
  bindEvents();
  initMidi();

  updateReadout(T.buildChord({
    chordRootPc: 0, rootMidi: getMidiMin(), baseQuality: 'major',
    romanBase: 'I', keyRootPc: 0, scaleId: 'major',
  }));
})();
