(function () {
  'use strict';

  const T = window.Theory;
  const Audio = window.AudioEngine;
  const Midi = window.MidiBridge;

  const POPUP_DURATION_MS = 2600;
  const MAX_PROG_SLOTS = 10;
  const PLAY_STYLES = ['block', 'strum', 'arp'];
  const STYLE_LABELS = { block: 'Block', strum: 'Strum', arp: 'Arp' };
  const FEEL_SVGS = {
    block: '<svg width="18" height="14" viewBox="0 0 18 14" fill="currentColor"><rect x="2" y="2" width="14" height="2.4" rx="1.2"/><rect x="2" y="5.8" width="14" height="2.4" rx="1.2"/><rect x="2" y="9.6" width="14" height="2.4" rx="1.2"/></svg>',
    strum: '<svg width="18" height="14" viewBox="0 0 18 14" fill="currentColor"><rect x="1.5" y="9.5" width="7" height="2.2" rx="1.1"/><rect x="5" y="5.9" width="7" height="2.2" rx="1.1"/><rect x="8.5" y="2.3" width="7.5" height="2.2" rx="1.1"/></svg>',
    arp:   '<svg width="18" height="14" viewBox="0 0 18 14" fill="currentColor"><circle cx="3.5" cy="10.5" r="2"/><circle cx="9" cy="7" r="2"/><circle cx="14.5" cy="3.5" r="2"/></svg>',
  };

  const TONE_LIST = [
    { id: 'rhodes',   name: 'Warm Rhodes' },
    { id: 'sine',     name: 'Soft Sine' },
    { id: 'bell',     name: 'Glass Bell' },
    { id: 'saw',      name: 'Analog Saw' },
    { id: 'pluck',    name: 'Plucked Key' },
    { id: 'organ',    name: 'Electric Organ' },
    { id: 'pad',      name: 'Mellow Pad' },
    { id: 'toypiano', name: 'Toy Piano' },
    { id: 'square',   name: 'Retro Square' },
    { id: 'subbass',  name: 'Sub Bass' },
    { id: 'marimba',  name: 'Marimba' },
    { id: 'drumkit',  name: 'Drum Kit' },
  ];

  const DRUM_STYLE_LIST = [
    { id: 'metronome', name: 'Metronome Click' },
    { id: 'rock',      name: 'Basic 4/4 Rock' },
    { id: 'lofi',      name: 'Lo-Fi Chill' },
    { id: 'bossa',     name: 'Bossa / Syncopated' },
    { id: 'waltz',     name: 'Waltz 3/4' },
    { id: 'four',      name: 'Four-on-the-Floor' },
    { id: 'halftime',  name: 'Half-Time' },
  ];

  const FX_LIST = [
    { id: 'reverb', name: 'Reverb' },
    { id: 'delay',  name: 'Delay' },
    { id: 'chorus', name: 'Chorus' },
    { id: 'filter', name: 'Filter' },
    { id: 'drive',  name: 'Drive' },
  ];

  const TIME_SIGNATURES = [
    { label: '2/4',  beats: 2 },
    { label: '3/4',  beats: 3 },
    { label: '4/4',  beats: 4 },
    { label: '5/4',  beats: 5 },
    { label: '6/8',  beats: 6 },
    { label: '7/8',  beats: 7 },
    { label: '12/8', beats: 12 },
  ];

  const DEFAULT_CHORD_MODS = [
    ['`',   'major'],
    ['tab', 'minor'],
    ['1',   'dim'],
    ['q',   'seventh'],
    ['2',   'ninth'],
    ['w',   'sus4'],
  ];
  const CHORD_MOD_META = [
    { id: 'major',   label: 'M' },
    { id: 'minor',   label: 'm' },
    { id: 'dim',     label: '°' },
    { id: 'seventh', label: '7' },
    { id: 'ninth',   label: '9' },
    { id: 'sus4',    label: 'sus4' },
  ];
  let KBD_CHORD_MODS = new Map(DEFAULT_CHORD_MODS);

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
    toneIndex: 0,
    tone: 'rhodes',
    drumStyleIndex: 0,
    drumStyle: 'metronome',
    drumKitMode: false,

    masterVolPct: 72,
    drumVolPct: 78,
    loopVolPct: 80,
    progVolPct: 80,
    timeSigIndex: 2, // 4/4
    fxIndex: 0,      // Reverb
    fxEditMode: false,

    keyLock: true,
    chordGuide: true,
    whiteKeyMap: false,
    scaleHighlight: false,
    scopeEnabled: true,
    inspectMode: false,
    baseOctave: 3,

    autoChord: false,
    chords: { major: false, minor: false, dim: false, seventh: false, ninth: false, sus4: false },
    heldChordSources: {
      major: new Set(),
      minor: new Set(),
      dim: new Set(),
      seventh: new Set(),
      ninth: new Set(),
      sus4: new Set(),
    },
    inversion: 0,
    playStyle: 'block',
    bpm: 96,
    meter: 4,

    findMode: false,
    findPlayedPcs: new Set(),

    clockTimer: null,
    beatCounter: 0,
    metroRunning: false,
    loopProgression: false,
    pendingProgStart: false,
    pendingLoopPlay: false,
    loopSlotCursor: 0,

    progression: [0, 1, 2, 3, 4, 5, 6],
    editSlot: 0,
    activeSlot: null,

    heldSlotOffsets: new Map(),
    activeHolds: new Map(),
    litByTag: new Map(),
    dimByTag: new Map(),

    tapTimes: [],
    overlayTimer: null,

    looper: {
      mode: 'idle',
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

    helpOpenBtn: document.getElementById('helpOpenBtn'),
    helpCloseBtn: document.getElementById('helpCloseBtn'),
    helpModal: document.getElementById('helpModal'),
    settingsOpenBtn: document.getElementById('settingsOpenBtn'),
    settingsCloseBtn: document.getElementById('settingsCloseBtn'),
    settingsModal: document.getElementById('settingsModal'),
    keybindsOpenBtn: document.getElementById('keybindsOpenBtn'),
    keybindsCloseBtn: document.getElementById('keybindsCloseBtn'),
    keybindsResetBtn: document.getElementById('keybindsResetBtn'),
    keybindsModal: document.getElementById('keybindsModal'),
    keybindsStatus: document.getElementById('keybindsStatus'),
    miniChordsGrid: document.getElementById('miniChordsGrid'),
    miniKeyboard: document.getElementById('miniKeyboard'),
    fullscreenBtn: document.getElementById('fullscreenBtn'),
    fullscreenIcon: document.getElementById('fullscreenIcon'),
    scopeToggleBtn: document.getElementById('scopeToggleBtn'),
    inspectToggleBtn: document.getElementById('inspectToggleBtn'),
    inspectPopup: document.getElementById('inspectPopup'),
    inspectName: document.getElementById('inspectName'),
    inspectDesc: document.getElementById('inspectDesc'),
    inspectConn: document.getElementById('inspectConn'),
    chassis: document.getElementById('chassis'),

    findScaleBtn: document.getElementById('findScaleBtn'),
    chordGuideBtn: document.getElementById('chordGuideBtn'),
    keyLockBtn: document.getElementById('keyLockBtn'),
    whiteKeyMapBtn: document.getElementById('whiteKeyMapBtn'),
    scaleHighlightBtn: document.getElementById('scaleHighlightBtn'),
    oledScopeCanvas: document.getElementById('oledScopeCanvas'),
    midiStatus: document.getElementById('midiStatus'),
    midiStatusText: document.getElementById('midiStatusText'),

    masterVolDial: document.getElementById('masterVolDial'),
    masterVolDialIndicator: document.getElementById('masterVolDialIndicator'),
    drumVolDial: document.getElementById('drumVolDial'),
    drumVolDialIndicator: document.getElementById('drumVolDialIndicator'),
    loopVolDial: document.getElementById('loopVolDial'),
    loopVolDialIndicator: document.getElementById('loopVolDialIndicator'),
    progVolDial: document.getElementById('progVolDial'),
    progVolDialIndicator: document.getElementById('progVolDialIndicator'),
    timeSigDial: document.getElementById('timeSigDial'),
    timeSigDialIndicator: document.getElementById('timeSigDialIndicator'),
    bpmDial: document.getElementById('bpmDial'),
    bpmDialIndicator: document.getElementById('bpmDialIndicator'),

    rootDial: document.getElementById('rootDial'),
    rootDialIndicator: document.getElementById('rootDialIndicator'),
    scaleTypeDial: document.getElementById('scaleTypeDial'),
    scaleTypeDialIndicator: document.getElementById('scaleTypeDialIndicator'),
    toneDial: document.getElementById('toneDial'),
    toneDialIndicator: document.getElementById('toneDialIndicator'),
    fxDial: document.getElementById('fxDial'),
    fxDialIndicator: document.getElementById('fxDialIndicator'),
    drumStyleDial: document.getElementById('drumStyleDial'),
    drumStyleDialIndicator: document.getElementById('drumStyleDialIndicator'),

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
    metricPopupBarTrack: document.getElementById('metricPopupBarTrack'),
    metricPopupBarFill: document.getElementById('metricPopupBarFill'),
    finderPopup: document.getElementById('finderPopup'),
    finderNotes: document.getElementById('finderNotes'),
    finderMatches: document.getElementById('finderMatches'),
    countInPopup: document.getElementById('countInPopup'),
    countInNum: document.getElementById('countInNum'),
    countInUnit: document.getElementById('countInUnit'),

    progEncoder: document.getElementById('progEncoder'),
    progEncoderIndicator: document.getElementById('progEncoderIndicator'),
    progLoopBtn: document.getElementById('progLoopBtn'),

    loopRecBtn: document.getElementById('loopRecBtn'),
    loopPlayStopBtn: document.getElementById('loopPlayStopBtn'),
    loopPlaySym: document.getElementById('loopPlaySym'),
    loopUndoBtn: document.getElementById('loopUndoBtn'),
    loopClearBtn: document.getElementById('loopClearBtn'),
    looperBarTrack: document.getElementById('looperBarTrack'),
    looperProgressBar: document.getElementById('looperProgressBar'),

    metroToggleBtn: document.getElementById('metroToggleBtn'),
    metroIcon: document.getElementById('metroIcon'),
    tapTempoBtn: document.getElementById('tapTempoBtn'),

    autoModeBtn: document.getElementById('autoModeBtn'),
    inversionBtn: document.getElementById('inversionBtn'),
    inversionLabel: document.getElementById('inversionLabel'),

    octDownBtn: document.getElementById('octDownBtn'),
    octUpBtn: document.getElementById('octUpBtn'),
    feelCycleBtn: document.getElementById('feelCycleBtn'),
    feelCycleIcon: document.getElementById('feelCycleIcon'),
    keyboard: document.getElementById('keyboard'),
  };

  const slotElements = new Map();
  let kbdToOffset = new Map();
  T.KEY_BINDINGS.forEach((b) => kbdToOffset.set(b.key, b.offset));

  let listeningTarget = null;

  function formatKeyLabel(k) {
    if (!k) return '—';
    if (k === 'tab') return 'Tab';
    if (k === ' ') return 'Space';
    if (k.length === 1) return k.toUpperCase();
    return k.charAt(0).toUpperCase() + k.slice(1);
  }

  function loadCustomKeybinds() {
    try {
      const savedChords = JSON.parse(localStorage.getItem('ti_chord_binds') || 'null');
      if (Array.isArray(savedChords)) KBD_CHORD_MODS = new Map(savedChords);
      const savedNotes = JSON.parse(localStorage.getItem('ti_note_binds') || 'null');
      if (Array.isArray(savedNotes)) kbdToOffset = new Map(savedNotes);
    } catch (_) {}
  }

  function saveCustomKeybinds() {
    try {
      localStorage.setItem('ti_chord_binds', JSON.stringify(Array.from(KBD_CHORD_MODS.entries())));
      localStorage.setItem('ti_note_binds', JSON.stringify(Array.from(kbdToOffset.entries())));
    } catch (_) {}
  }

  function getBoundKeyForChord(modId) {
    for (const [k, v] of KBD_CHORD_MODS) if (v === modId) return k;
    return null;
  }

  function getBoundKeyForOffset(offset) {
    const keys = [];
    for (const [k, off] of kbdToOffset) if (off === offset) keys.push(k);
    return keys.length > 0 ? keys[keys.length - 1] : null;
  }

  function renderKeybindsModel() {
    if (!el.miniChordsGrid || !el.miniKeyboard) return;

    // Mini Chords Buttons
    el.miniChordsGrid.innerHTML = '';
    CHORD_MOD_META.forEach((m) => {
      const bound = getBoundKeyForChord(m.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-chord-btn';
      const isListen = listeningTarget && listeningTarget.type === 'chord' && listeningTarget.id === m.id;
      if (isListen) btn.classList.add('listening');
      btn.innerHTML = `<span class="mc-lbl">${m.label}</span><span class="mc-key">${isListen ? '...' : formatKeyLabel(bound)}</span>`;
      btn.addEventListener('click', () => {
        listeningTarget = { type: 'chord', id: m.id, label: m.label };
        if (el.keybindsStatus) el.keybindsStatus.textContent = `Press any key for chord "${m.label}" (Esc to cancel)...`;
        renderKeybindsModel();
      });
      el.miniChordsGrid.appendChild(btn);
    });

    // Mini 24-Key Keyboard Bed
    el.miniKeyboard.innerHTML = '';
    const whiteLayer = document.createElement('div');
    whiteLayer.className = 'mini-white-layer';
    WHITE_OFFSETS.forEach((offset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-key white';
      const bound = getBoundKeyForOffset(offset);
      const isListen = listeningTarget && listeningTarget.type === 'note' && listeningTarget.offset === offset;
      if (isListen) btn.classList.add('listening');
      if (!bound && !isListen) btn.classList.add('unbound');
      btn.innerHTML = `<span class="mk-cap">${isListen ? '...' : formatKeyLabel(bound)}</span>`;
      btn.addEventListener('click', () => {
        listeningTarget = { type: 'note', offset };
        if (el.keybindsStatus) el.keybindsStatus.textContent = 'Press any key for this piano key (Esc to cancel)...';
        renderKeybindsModel();
      });
      whiteLayer.appendChild(btn);
    });
    el.miniKeyboard.appendChild(whiteLayer);

    const whiteW = 100 / WHITE_OFFSETS.length;
    const blackW = whiteW * 0.62;
    for (let offset = 0; offset <= 23; offset++) {
      if (!T.isBlackOffset(offset)) continue;
      const leftIdx = WHITE_OFFSETS.indexOf(offset - 1);
      if (leftIdx < 0) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-key black';
      btn.style.width = `${blackW}%`;
      btn.style.left = `${(leftIdx + 1) * whiteW}%`;
      const bound = getBoundKeyForOffset(offset);
      const isListen = listeningTarget && listeningTarget.type === 'note' && listeningTarget.offset === offset;
      if (isListen) btn.classList.add('listening');
      if (!bound && !isListen) btn.classList.add('unbound');
      btn.innerHTML = `<span class="mk-cap">${isListen ? '...' : formatKeyLabel(bound)}</span>`;
      btn.addEventListener('click', () => {
        listeningTarget = { type: 'note', offset };
        if (el.keybindsStatus) el.keybindsStatus.textContent = 'Press any key for this piano key (Esc to cancel)...';
        renderKeybindsModel();
      });
      el.miniKeyboard.appendChild(btn);
    }
  }

  function applyRebind(keyLower) {
    if (!listeningTarget) return;
    // Remove any existing binding using this physical key
    KBD_CHORD_MODS.delete(keyLower);
    kbdToOffset.delete(keyLower);

    if (listeningTarget.type === 'chord') {
      for (const [k, v] of Array.from(KBD_CHORD_MODS.entries())) {
        if (v === listeningTarget.id) KBD_CHORD_MODS.delete(k);
      }
      KBD_CHORD_MODS.set(keyLower, listeningTarget.id);
    } else if (listeningTarget.type === 'note') {
      for (const [k, off] of Array.from(kbdToOffset.entries())) {
        if (off === listeningTarget.offset) kbdToOffset.delete(k);
      }
      kbdToOffset.set(keyLower, listeningTarget.offset);
    }

    saveCustomKeybinds();
    listeningTarget = null;
    if (el.keybindsStatus) el.keybindsStatus.textContent = `Bound "${formatKeyLabel(keyLower)}" successfully. Click another button or key to remap.`;
    renderKeybindsModel();
  }

  function loadFullScaleProgression() {
    const sc = T.getScaleDef(state.scaleId);
    state.progression = sc.intervals.map((_, i) => i);
    state.editSlot = 0;
  }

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
  function isBeatClockActive() {
    return state.metroRunning || state.loopProgression || isLooperClockActive();
  }
  function isLooperClockActive() {
    const m = state.looper.mode;
    return m === 'countin' || m === 'recording' || m === 'playing' || m === 'overdub';
  }

  function clearAllChordModifiers() {
    Object.keys(state.heldChordSources).forEach((k) => {
      state.heldChordSources[k].clear();
      state.chords[k] = false;
    });
  }

  function recomputeChordFlags() {
    Object.keys(state.chords).forEach((k) => {
      state.chords[k] = state.heldChordSources[k].size > 0;
    });
  }

  const QUALITY_MODS = new Set(['major', 'minor', 'dim']);

  function pressChordModifier(modKey, sourceId) {
    if (state.drumKitMode || state.findMode) return;
    if (state.autoChord && QUALITY_MODS.has(modKey)) return;
    if (!state.heldChordSources[modKey]) return;
    state.heldChordSources[modKey].add(sourceId);
    recomputeChordFlags();
    syncChordButtons();
    revoiceAllHeldKeys();
  }

  function releaseChordModifier(modKey, sourceId) {
    if (!state.heldChordSources[modKey]) return;
    if (!state.heldChordSources[modKey].has(sourceId)) return;
    state.heldChordSources[modKey].delete(sourceId);
    recomputeChordFlags();
    syncChordButtons();
    revoiceAllHeldKeys();
  }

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
    el.octDownBtn.disabled = state.baseOctave <= 1;
    el.octUpBtn.disabled = state.baseOctave >= 5;
  }

  function updatePermanentScaleReadout() {
    if (state.drumKitMode) { el.permScaleReadout.textContent = 'Drum Kit'; return; }
    const keyName = T.CIRCLE_OF_FIFTHS[state.cofIndex].label.split('/')[0];
    el.permScaleReadout.textContent = `${keyName} ${T.getScaleDef(state.scaleId).name}`;
  }

  // Reversed drag & wheel polarity on ALL rotary knobs!
  function attachDragDial(element, { getValue, setValue, getStepCount, min = 0, max = null, wrap = true, pxPerStep = 18, onStart, onClick }) {
    let dragging = false;
    let moved = false;
    let startY = 0;
    let startVal = 0;

    const clampOrWrap = (val) => {
      if (wrap) {
        const stepCount = getStepCount();
        return ((val % stepCount) + stepCount) % stepCount;
      }
      const hi = max !== null ? max : getStepCount() - 1;
      return Math.max(min, Math.min(hi, val));
    };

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
      const dy = e.clientY - startY; // Inverted polarity: drag DOWN => +step, drag UP => -step
      if (Math.abs(dy) >= 6) moved = true;
      const deltaSteps = Math.round(dy / pxPerStep);
      const next = clampOrWrap(startVal + deltaSteps);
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

    element.addEventListener('wheel', (e) => {
      e.preventDefault();
      const dir = e.deltaY > 0 ? -1 : 1; // Inverted polarity
      const next = clampOrWrap(getValue() + dir);
      if (onStart) onStart();
      if (next !== getValue() || wrap) setValue(next);
    }, { passive: false });
  }

  // =========================================================
  // OLED OVERLAYS (CoF Arc, Shared Vertical Rolodex, Metric, Finder, Count-In)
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

  function showRolodexOverlay(items, activeIdx) {
    hideTempOverlays();
    el.rolodexList.innerHTML = '';
    const len = items.length;
    [-2, -1, 0, 1, 2].forEach((off) => {
      const idx = (activeIdx + off + len) % len;
      const div = document.createElement('div');
      div.className = `rolodex-item dist-${Math.abs(off)}`;
      div.textContent = items[idx].name;
      el.rolodexList.appendChild(div);
    });
    el.rolodexPopup.classList.remove('hidden');
    scheduleOverlayHide();
  }

  function showMetricOverlay(label, value, unit, { isText = false, barPct = null } = {}) {
    hideTempOverlays();
    const valStr = String(value);
    el.metricPopupLabel.textContent = label || '';
    el.metricPopupNum.textContent = valStr;
    el.metricPopupNum.classList.toggle('text-mode', isText);
    el.metricPopupUnit.textContent = unit || '';
    if (el.metricPopupBarTrack && el.metricPopupBarFill) {
      const showBar = barPct !== null && barPct !== undefined;
      el.metricPopupBarTrack.classList.toggle('hidden', !showBar);
      if (showBar) el.metricPopupBarFill.style.width = `${Math.max(0, Math.min(100, barPct))}%`;
    }
    el.metricPopup.classList.remove('hidden');
    scheduleOverlayHide();
  }

  function fitChassisToViewport() {
    if (!el.chassis) return;
    const baseW = 1360;
    const baseH = 742;
    const padX = document.fullscreenElement ? 24 : 28;
    const padY = document.fullscreenElement ? 20 : 24;
    const scale = Math.min(
      (window.innerWidth - padX) / baseW,
      (window.innerHeight - padY) / baseH
    );
    const safeScale = Math.max(0.45, Math.min(scale, 1.35));
    el.chassis.style.transform = `scale(${safeScale.toFixed(4)})`;
  }

  function updateFullscreenIcon() {
    if (!el.fullscreenBtn || !el.fullscreenIcon) return;
    const active = Boolean(document.fullscreenElement);
    el.fullscreenBtn.setAttribute('aria-pressed', String(active));
    el.fullscreenIcon.innerHTML = active
      ? '<path d="M6 2v4H2M10 2v4h4M14 10h-4v4M2 10h4v4" />'
      : '<path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" />';
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  function updateFinderOverlay() {
    if (!state.findMode) { el.finderPopup.classList.add('hidden'); return; }
    hideTempOverlays();
    el.finderPopup.classList.remove('hidden');
    const played = Array.from(state.findPlayedPcs);
    if (played.length === 0) {
      el.finderNotes.textContent = '';
      el.finderMatches.textContent = 'Play single notes on the keyboard to detect matching keys & scales.';
      return;
    }
    el.finderNotes.textContent = played.map((p) => T.getNoteName(p, 0)).join(' · ');
    const matches = T.findMatchingScales(state.findPlayedPcs).slice(0, 8);
    el.finderMatches.innerHTML = '';
    if (matches.length === 0) { el.finderMatches.textContent = 'No exact single-scale match for those notes.'; return; }
    matches.forEach((m, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.className = 'finder-sep';
        sep.textContent = '|';
        el.finderMatches.appendChild(sep);
      }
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
      el.keyLockBtn.classList.remove('active'); el.keyLockBtn.setAttribute('aria-pressed', 'false');
      state.autoChord = false;
      clearAllChordModifiers();
      clearStuckVisuals();
      syncChordButtons();
      state.findPlayedPcs.clear();
      updateFinderOverlay();
    } else {
      el.finderPopup.classList.add('hidden');
      updateKeyboardUI();
    }
  }

  function updateAllDialAngles() {
    el.rootDialIndicator.style.transform = `rotate(${state.cofIndex * 30}deg)`;
    el.scaleTypeDialIndicator.style.transform = `rotate(${(state.scaleIndex / T.SCALE_LIST.length) * 300 - 150}deg)`;
    el.toneDialIndicator.style.transform = `rotate(${(state.toneIndex / TONE_LIST.length) * 300 - 150}deg)`;
    if (el.fxDialIndicator) {
      if (state.fxEditMode) {
        const amt = Audio.getFx(FX_LIST[state.fxIndex].id);
        el.fxDialIndicator.style.transform = `rotate(${(amt / 100) * 270 - 135}deg)`;
      } else {
        el.fxDialIndicator.style.transform = `rotate(${(state.fxIndex / FX_LIST.length) * 300 - 150}deg)`;
      }
    }
    el.drumStyleDialIndicator.style.transform = `rotate(${(state.drumStyleIndex / DRUM_STYLE_LIST.length) * 300 - 150}deg)`;
    el.masterVolDialIndicator.style.transform = `rotate(${(state.masterVolPct / 100) * 270 - 135}deg)`;
    el.drumVolDialIndicator.style.transform = `rotate(${(state.drumVolPct / 100) * 270 - 135}deg)`;
    el.loopVolDialIndicator.style.transform = `rotate(${(state.loopVolPct / 100) * 270 - 135}deg)`;
    el.progVolDialIndicator.style.transform = `rotate(${(state.progVolPct / 100) * 270 - 135}deg)`;
    el.bpmDialIndicator.style.transform = `rotate(${((state.bpm - 30) / 170) * 270 - 135}deg)`;
    el.timeSigDialIndicator.style.transform = `rotate(${(state.timeSigIndex / (TIME_SIGNATURES.length - 1)) * 270 - 135}deg)`;
  }

  function setRootIndex(nextIdx) {
    Audio.ensureContext();
    state.cofIndex = ((nextIdx % 12) + 12) % 12;
    state.rootPc = T.CIRCLE_OF_FIFTHS[state.cofIndex].pc;
    Audio.setTuningRoot(state.rootPc);
    loadFullScaleProgression();
    updateAllDialAngles();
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
    loadFullScaleProgression();
    updateAllDialAngles();
    updatePermanentScaleReadout();
    updateProgEncoderAngle();
    renderProgressionStrip();
    updateKeyboardUI();
    showRolodexOverlay(T.SCALE_LIST, state.scaleIndex);
  }

  function setToneIndex(nextIdx) {
    Audio.ensureContext();
    state.toneIndex = ((nextIdx % TONE_LIST.length) + TONE_LIST.length) % TONE_LIST.length;
    state.tone = TONE_LIST[state.toneIndex].id;
    const isKit = state.tone === 'drumkit';
    if (!isKit) Audio.setTone(state.tone);
    applyDrumKitMode(isKit);
    updateAllDialAngles();
    showRolodexOverlay(TONE_LIST, state.toneIndex);
  }

  function setDrumStyleIndex(nextIdx) {
    Audio.ensureContext();
    state.drumStyleIndex = ((nextIdx % DRUM_STYLE_LIST.length) + DRUM_STYLE_LIST.length) % DRUM_STYLE_LIST.length;
    state.drumStyle = DRUM_STYLE_LIST[state.drumStyleIndex].id;
    Audio.setDrumStyle(state.drumStyle);
    updateAllDialAngles();
    showRolodexOverlay(DRUM_STYLE_LIST, state.drumStyleIndex);
  }

  function setTimeSigIndex(nextIdx) {
    Audio.ensureContext();
    const len = TIME_SIGNATURES.length;
    state.timeSigIndex = ((nextIdx % len) + len) % len;
    state.meter = TIME_SIGNATURES[state.timeSigIndex].beats;
    state.beatCounter = 0;
    updateAllDialAngles();
    showMetricOverlay('', TIME_SIGNATURES[state.timeSigIndex].label, '');
  }

  function setMasterVolumePct(pct) {
    Audio.ensureContext();
    state.masterVolPct = Math.max(0, Math.min(100, Math.round(pct)));
    Audio.setVolume(state.masterVolPct / 100);
    updateAllDialAngles();
    showMetricOverlay('', state.masterVolPct, '');
  }

  function setDrumVolumePct(pct) {
    Audio.ensureContext();
    state.drumVolPct = Math.max(0, Math.min(100, Math.round(pct)));
    Audio.setDrumVolume(state.drumVolPct / 100);
    updateAllDialAngles();
    showMetricOverlay('', state.drumVolPct, '');
  }

  function setLoopVolumePct(pct) {
    Audio.ensureContext();
    state.loopVolPct = Math.max(0, Math.min(100, Math.round(pct)));
    Audio.setLoopVolume(state.loopVolPct / 100);
    updateAllDialAngles();
    showMetricOverlay('', state.loopVolPct, '');
  }

  function setProgVolumePct(pct) {
    Audio.ensureContext();
    state.progVolPct = Math.max(0, Math.min(100, Math.round(pct)));
    Audio.setProgVolume(state.progVolPct / 100);
    updateAllDialAngles();
    showMetricOverlay('', state.progVolPct, '');
  }

  function applyDrumKitMode(enabled) {
    state.drumKitMode = enabled;
    clearStuckVisuals();
    if (enabled) {
      state.autoChord = false;
      clearAllChordModifiers();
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
  // SINGLE PUSH-ENCODER PROGRESSION (Up to 10 chords + '-')
  // =========================================================
  function getEncoderChoicesCount() { return T.getScaleDef(state.scaleId).intervals.length + 1; }
  function getActiveEditValueIndex() {
    const scLen = T.getScaleDef(state.scaleId).intervals.length;
    const val = state.progression[state.editSlot];
    return val === null || val === undefined ? scLen : val;
  }
  function updateProgEncoderAngle() {
    el.progEncoderIndicator.style.transform = `rotate(${(getActiveEditValueIndex() / getEncoderChoicesCount()) * 300 - 150}deg)`;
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
        item.innerHTML = `<span class="pr-rom">—</span><span class="pr-name">-</span>`;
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
      state.progression = state.progression.slice(0, state.editSlot);
      if (state.progression.length === 0) state.progression = [0];
      state.editSlot = 0;
    } else if (state.editSlot >= MAX_PROG_SLOTS - 1) {
      state.editSlot = 0;
    } else {
      state.editSlot += 1;
      if (state.editSlot >= state.progression.length) state.progression.push(0);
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
  // SEAMLESS 24-KEY KEYBOARD
  // =========================================================
  function buildKeyboard() {
    el.keyboard.innerHTML = '';
    slotElements.clear();
    const whiteLayer = document.createElement('div');
    whiteLayer.className = 'keys-white-layer';
    WHITE_OFFSETS.forEach((offset) => {
      const btn = document.createElement('button');
      btn.className = 'key white';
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
      btn.classList.toggle('scale-highlight', !state.drumKitMode && state.scaleHighlight && info.inScale && !info.disabled);
      btn.classList.toggle('guide-root', showGuide && info.pc !== null && guideRoots.has(info.pc));
      btn.classList.remove('lit', 'dim-lit', 'role-root-lit', 'role-third-lit', 'role-fifth-lit', 'role-ext-lit', 'role-other-lit', 'role-root-dim', 'role-third-dim', 'role-fifth-dim', 'role-ext-dim', 'role-other-dim');
      const badgeEl = btn.querySelector('.key-badge');
      badgeEl.textContent = '';

      if (info.midi !== null && litRoles.has(info.midi)) {
        const role = litRoles.get(info.midi);
        btn.classList.add('lit', `role-${role}-lit`);
        if (!state.drumKitMode && role === 'fifth') {
          const sz = info.isBlack ? 13 : 16;
          badgeEl.innerHTML = `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.4L21.5 9.3L17.9 20.6H6.1L2.5 9.3Z" fill="currentColor" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/></svg>`;
        } else {
          badgeEl.textContent = state.drumKitMode ? '●' : (T.ROLE_META[role]?.symbol || '■');
        }
      } else if (!state.drumKitMode && info.pc !== null && dimPcRoles.has(info.pc)) {
        const role = dimPcRoles.get(info.pc);
        btn.classList.add('dim-lit', `role-${role}-dim`);
        if (role === 'fifth') {
          const sz = info.isBlack ? 13 : 16;
          badgeEl.innerHTML = `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.4L21.5 9.3L17.9 20.6H6.1L2.5 9.3Z" fill="currentColor" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/></svg>`;
        } else {
          badgeEl.textContent = T.ROLE_META[role]?.symbol || '■';
        }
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

  function triggerManualNoteVoice(midi, tag, velocity) {
    state.activeHolds.set(tag, [midi]);
    const allHeld = [];
    for (const [, list] of state.activeHolds) allHeld.push(...list);
    const uniqueHeld = Array.from(new Set(allHeld)).sort((a, b) => a - b);

    const analysis = T.analyzeActiveNotes(uniqueHeld, state.rootPc, state.scaleId);
    const roleByMidi = analysis ? new Map(analysis.notes.map((n) => [n.midi, n.role])) : new Map();

    if (uniqueHeld.length > 1 && (state.playStyle === 'strum' || state.playStyle === 'arp')) {
      // Stop any prior individual single-note voices so Strum/Arp owns all held notes cleanly
      for (const hTag of state.activeHolds.keys()) Audio.triggerRelease(hTag, 0.025);
      // Clear single-note analysis LED so the first held note does not stay stuck lit
      state.litByTag.delete('__analysis');
      state.dimByTag.delete('__analysis');

      if (state.playStyle === 'strum') {
        state.litByTag.set('__manual_feel', new Map());
        if (analysis?.chordPcRoles) state.dimByTag.set('__analysis', analysis.chordPcRoles);
        updateReadout(analysis);
        updateKeyboardUI();
        Audio.triggerAttack(uniqueHeld, {
          tag: '__manual_feel',
          style: 'strum',
          velocity,
          bpm: state.bpm,
          releasePrevSec: 0.014,
          onNote: (m) => {
            const rm = state.litByTag.get('__manual_feel');
            if (rm) { rm.set(m, roleByMidi.get(m) || 'root'); updateKeyboardUI(); }
          },
        });
      } else {
        state.litByTag.set('__manual_feel', new Map());
        if (analysis?.chordPcRoles) state.dimByTag.set('__analysis', analysis.chordPcRoles);
        updateReadout(analysis);
        updateKeyboardUI();
        Audio.triggerAttack(uniqueHeld, {
          tag: '__manual_feel',
          style: 'arp',
          velocity,
          bpm: state.bpm,
          releasePrevSec: 0.014,
          onNote: (m) => {
            state.litByTag.set('__manual_feel', new Map([[m, roleByMidi.get(m) || 'root']]));
            updateKeyboardUI();
          },
          onNoteOff: () => {
            state.litByTag.set('__manual_feel', new Map());
            updateKeyboardUI();
          },
        });
      }
      recordLooperEvent('on', tag, [midi], velocity, 'block');
      return;
    }

    // Block mode or single note
    Audio.triggerRelease('__manual_feel', 0.04);
    state.litByTag.delete('__manual_feel');
    Audio.triggerAttack([midi], { tag, style: 'block', velocity });
    recordLooperEvent('on', tag, [midi], velocity, 'block');

    if (analysis) {
      state.litByTag.set('__analysis', new Map(analysis.notes.map((n) => [n.midi, n.role])));
      if (analysis.chordPcRoles) state.dimByTag.set('__analysis', analysis.chordPcRoles);
      else state.dimByTag.delete('__analysis');
      updateReadout(analysis);
    }
    updateKeyboardUI();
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

    if (state.findMode && !isRevoice) { state.findPlayedPcs.add(info.pc); updateFinderOverlay(); }

    if (isChordActive()) {
      let chord;
      if (state.autoChord) {
        chord = T.buildAutoDiatonicChord({
          chordRootPc: info.pc,
          rootMidi: info.midi,
          keyRootPc: state.rootPc,
          scaleId: state.scaleId,
          selectedChords: state.chords,
          inversion: state.inversion,
          baseMidiMin: getMidiMin(),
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

      const prevReleaseSec = isRevoice ? 0.014 : 0.022;
      if (state.playStyle === 'block') {
        state.litByTag.set(tag, roleByMidi);
        updateKeyboardUI();
        Audio.triggerAttack(midis, { tag, style: 'block', velocity, releasePrevSec: prevReleaseSec });
      } else if (state.playStyle === 'strum') {
        state.litByTag.set(tag, new Map());
        updateKeyboardUI();
        Audio.triggerAttack(midis, {
          tag, style: 'strum', velocity, releasePrevSec: prevReleaseSec,
          onNote: (m) => { const rm = state.litByTag.get(tag); if (rm) { rm.set(m, roleByMidi.get(m) || 'root'); updateKeyboardUI(); } },
        });
      } else {
        state.litByTag.set(tag, new Map());
        updateKeyboardUI();
        Audio.triggerAttack(midis, {
          tag, style: 'arp', velocity, bpm: state.bpm, releasePrevSec: prevReleaseSec,
          onNote: (m) => { state.litByTag.set(tag, new Map([[m, roleByMidi.get(m) || 'root']])); updateKeyboardUI(); },
          onNoteOff: () => { state.litByTag.set(tag, new Map()); updateKeyboardUI(); },
        });
      }
      return;
    }

    if (isRevoice) {
      // Chord modifier released while holding a key: clear chord LEDs and keep root note sustaining without re-hitting
      state.litByTag.delete(tag);
      state.dimByTag.delete(tag);
      const keptSustaining = Audio.sustainOnlyMidi(tag, info.midi, 0.028);
      state.activeHolds.set(tag, [info.midi]);
      if (!keptSustaining) {
        Audio.triggerAttack([info.midi], { tag, style: 'block', velocity, releasePrevSec: 0.014 });
      }
      const allHeld = [];
      for (const [, list] of state.activeHolds) allHeld.push(...list);
      const uniqueHeld = Array.from(new Set(allHeld)).sort((a, b) => a - b);
      const analysis = T.analyzeActiveNotes(uniqueHeld, state.rootPc, state.scaleId);
      if (analysis) {
        state.litByTag.set('__analysis', new Map(analysis.notes.map((n) => [n.midi, n.role])));
        if (analysis.chordPcRoles) state.dimByTag.set('__analysis', analysis.chordPcRoles);
        else state.dimByTag.delete('__analysis');
        updateReadout(analysis);
      }
      updateKeyboardUI();
      return;
    }

    triggerManualNoteVoice(info.midi, tag, velocity);
  }

  function pressSlot(offset, tag, velocity = 0.85) {
    Audio.ensureContext();
    state.heldSlotOffsets.set(tag, { offset, velocity });
    voiceSlot(offset, tag, velocity, { isRevoice: false });
  }

  function revoiceAllHeldKeys() {
    if (state.heldSlotOffsets.size === 0) {
      state.litByTag.delete('__analysis'); state.dimByTag.delete('__analysis');
      updateKeyboardUI();
      return;
    }
    state.litByTag.delete('__analysis'); state.dimByTag.delete('__analysis');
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

    triggerManualNoteVoice(midi, tag, velocity);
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
      const uniqueRem = Array.from(new Set(remaining)).sort((a, b) => a - b);
      if (uniqueRem.length > 1 && state.playStyle === 'arp') {
        const analysis = T.analyzeActiveNotes(uniqueRem, state.rootPc, state.scaleId);
        const roleByMidi = analysis ? new Map(analysis.notes.map((n) => [n.midi, n.role])) : new Map();
        state.litByTag.delete('__analysis');
        if (analysis?.chordPcRoles) state.dimByTag.set('__analysis', analysis.chordPcRoles);
        updateReadout(analysis);
        Audio.triggerAttack(uniqueRem, {
          tag: '__manual_feel',
          style: 'arp',
          velocity: 0.82,
          bpm: state.bpm,
          onNote: (m) => { state.litByTag.set('__manual_feel', new Map([[m, roleByMidi.get(m) || 'root']])); updateKeyboardUI(); },
          onNoteOff: () => { state.litByTag.set('__manual_feel', new Map()); updateKeyboardUI(); },
        });
      } else if (uniqueRem.length > 0) {
        Audio.triggerRelease('__manual_feel', 0.14);
        state.litByTag.delete('__manual_feel');
        const analysis = T.analyzeActiveNotes(uniqueRem, state.rootPc, state.scaleId);
        if (analysis) {
          state.litByTag.set('__analysis', new Map(analysis.notes.map((n) => [n.midi, n.role])));
          if (analysis.chordPcRoles) state.dimByTag.set('__analysis', analysis.chordPcRoles);
          else state.dimByTag.delete('__analysis');
          updateReadout(analysis);
        }
      } else {
        Audio.triggerRelease('__manual_feel', 0.16);
        state.litByTag.delete('__manual_feel');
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
      if (idx > 0) { const s = document.createElement('span'); s.className = 'formula-sep'; s.textContent = '–'; el.readoutFormula.appendChild(s); }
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
      const isQualityLocked = state.autoChord && QUALITY_MODS.has(k);
      const isOn = !isQualityLocked && Boolean(state.chords[k]);
      btn.disabled = isQualityLocked;
      btn.classList.toggle('active', isOn);
      btn.setAttribute('aria-pressed', String(isOn));
    });
    el.inversionLabel.textContent = 'Inv';
    updateKeyboardUI();
  }

  // =========================================================
  // BEAT-SNAPPED RECORD / LOOPER
  // =========================================================
  function clearLooperTimers() {
    const L = state.looper;
    L.playbackTimers.forEach((id) => clearTimeout(id)); L.playbackTimers = [];
    if (L.cycleTimer) { clearInterval(L.cycleTimer); L.cycleTimer = null; }
    if (L.countInTimer) { clearInterval(L.countInTimer); L.countInTimer = null; }
    if (L.rafId) { cancelAnimationFrame(L.rafId); L.rafId = null; }
  }
  function releaseAllLooperVoices() {
    Audio.stopAllBakedSources();
    for (const tag of Array.from(Audio.sustainedGroups.keys())) if (tag.startsWith('lpr:')) Audio.triggerRelease(tag, 0.05);
    for (const tag of Array.from(Audio.arpLoops.keys())) if (tag.startsWith('lpr:')) Audio.triggerRelease(tag, 0.05);
  }
  function updateLooperUI() {
    const L = state.looper;
    const showBar = L.mode === 'recording' || L.mode === 'overdub' || L.mode === 'playing';
    el.looperBarTrack.classList.toggle('hidden', !showBar);

    el.loopRecBtn.classList.remove('active');
    el.loopPlayStopBtn.classList.remove('active');
    el.looperProgressBar.classList.remove('rec');

    if (L.mode === 'countin') { el.loopRecBtn.classList.add('active'); el.loopPlaySym.textContent = '■'; }
    else if (L.mode === 'recording' || L.mode === 'overdub') { el.loopRecBtn.classList.add('active'); el.looperProgressBar.classList.add('rec'); el.loopPlaySym.textContent = '■'; }
    else if (L.mode === 'playing') { el.loopPlayStopBtn.classList.add('active'); el.loopPlaySym.textContent = '■'; }
    else if (L.mode === 'stopped' && L.layers.length > 0) { el.loopPlaySym.textContent = '▶'; }
    else { el.loopPlaySym.textContent = '▶'; el.looperProgressBar.style.width = '0%'; }
  }

  function injectHeldNotesAtLoopStart() {
    const L = state.looper;
    for (const [tag, midis] of state.activeHolds) {
      if (midis && midis.length > 0) L.activeLayerEvents.push({ type: 'on', tag, tMs: 0, midis: [...midis], velocity: 0.82, style: state.playStyle });
    }
  }
  function beginLayer1RecordingNow() {
    const L = state.looper;
    el.countInPopup.classList.add('hidden');
    L.mode = 'recording'; L.snappingStop = false; L.activeLayerEvents = []; L.recordStartMs = performance.now();
    Audio.startLayerAudioBake();
    injectHeldNotesAtLoopStart(); animateLooperBar(); updateLooperUI();
  }
  async function finishLayer1RecordingNow(snappedDurationMs = null) {
    const L = state.looper;
    const duration = snappedDurationMs ?? Math.max(350, performance.now() - L.recordStartMs);
    const eventsCopy = [...L.activeLayerEvents];
    L.loopDurationMs = duration;
    L.snappingStop = false;
    L.activeLayerEvents = [];
    const audioBuffer = await Audio.stopLayerAudioBake();
    L.layers.push({ events: eventsCopy, audioBuffer });
    startLooperPlayback();
  }
  function startOneMeasureCountIn() {
    const L = state.looper;
    clearLooperTimers();
    L.mode = 'countin';

    // V1.13: Auto-start metronome & master clock if off, playing 1 full measure count-in
    if (!state.metroRunning) {
      L.countInBeatsLeft = state.meter;
      updateLooperUI();
      startMetronome();
      return;
    }

    const beatInBar = state.beatCounter % state.meter;
    let beatsUntilDownbeat = (state.meter - beatInBar) % state.meter;
    if (beatsUntilDownbeat === 0) beatsUntilDownbeat = state.meter;
    L.countInBeatsLeft = beatsUntilDownbeat;
    updateLooperUI();
  }
  function scheduleLooperCycle() {
    const L = state.looper;
    if (L.layers.length === 0 || L.loopDurationMs <= 0) return;
    L.playStartMs = performance.now();
    L.layers.forEach((layer, li) => {
      // V1.19: Primary baked audio path (independent Voice + FX, skips live FX, goes through Record Vol -> Master)
      if (layer && layer.audioBuffer) {
        Audio.playBakedBuffer(layer.audioBuffer);
        return;
      }
      const evList = Array.isArray(layer) ? layer : (layer?.events || []);
      evList.forEach((ev) => {
        const lTag = `lpr:${li}:${ev.tag}`;
        const tid = setTimeout(() => {
          if (L.mode !== 'playing' && L.mode !== 'overdub') return;
          if (ev.type === 'on') {
            if (ev.drumOffset !== null && ev.drumOffset !== undefined) Audio.playDrumKey(ev.drumOffset, ev.velocity || 0.8);
            else Audio.triggerAttack(ev.midis, { tag: lTag, style: ev.style || 'block', velocity: ev.velocity || 0.78, bpm: state.bpm });
          } else Audio.triggerRelease(lTag, 0.16);
        }, Math.max(0, ev.tMs));
        L.playbackTimers.push(tid);
      });
    });
  }
  function animateLooperBar() {
    const L = state.looper;
    if (L.mode === 'recording') { el.looperProgressBar.style.width = `${Math.min(100, ((performance.now() - L.recordStartMs) / 8000) * 100)}%`; L.rafId = requestAnimationFrame(animateLooperBar); }
    else if (L.mode === 'playing' || L.mode === 'overdub') { el.looperProgressBar.style.width = `${L.loopDurationMs > 0 ? (((performance.now() - L.playStartMs) % L.loopDurationMs) / L.loopDurationMs) * 100 : 0}%`; L.rafId = requestAnimationFrame(animateLooperBar); }
  }
  function startLooperPlayback({ forceImmediate = false } = {}) {
    const L = state.looper;
    if (L.layers.length === 0 || L.loopDurationMs <= 0) return;
    clearLooperTimers();
    releaseAllLooperVoices();
    state.pendingLoopPlay = false;

    const otherRunning = state.metroRunning || state.loopProgression;
    if (!forceImmediate && otherRunning && state.clockTimer && (state.beatCounter % state.meter !== 0)) {
      L.mode = 'playing';
      state.pendingLoopPlay = true;
      updateLooperUI();
      return;
    }

    L.mode = 'playing';
    scheduleLooperCycle();
    L.cycleTimer = setInterval(scheduleLooperCycle, L.loopDurationMs);
    animateLooperBar();
    updateLooperUI();
    ensureClockRunning();
  }
  function stopLooperPlayback() {
    const L = state.looper;
    el.countInPopup.classList.add('hidden');
    L.snappingStop = false;
    state.pendingLoopPlay = false;
    if (L.mode === 'recording' && L.activeLayerEvents.length > 0) { L.loopDurationMs = Math.max(350, performance.now() - L.recordStartMs); L.layers.push(L.activeLayerEvents); L.activeLayerEvents = []; }
    else if (L.mode === 'overdub' && L.activeLayerEvents.length > 0) { L.layers.push(L.activeLayerEvents); L.activeLayerEvents = []; }
    clearLooperTimers(); releaseAllLooperVoices();
    L.mode = L.layers.length > 0 ? 'stopped' : 'idle';
    updateLooperUI();
    stopClockIfIdle();
  }
  async function handleLooperRecClick() {
    Audio.ensureContext();
    const L = state.looper;
    if (L.mode === 'idle' || (L.mode === 'stopped' && L.layers.length === 0)) startOneMeasureCountIn();
    else if (L.mode === 'countin') stopLooperPlayback();
    else if (L.mode === 'recording') { if (isBeatClockActive()) L.snappingStop = true; else await finishLayer1RecordingNow(); }
    else if (L.mode === 'playing') { L.mode = 'overdub'; L.activeLayerEvents = []; Audio.startLayerAudioBake(); injectHeldNotesAtLoopStart(); updateLooperUI(); }
    else if (L.mode === 'overdub') {
      const evCopy = [...L.activeLayerEvents];
      L.activeLayerEvents = [];
      const audioBuffer = await Audio.stopLayerAudioBake();
      if (audioBuffer || evCopy.length > 0) L.layers.push({ events: evCopy, audioBuffer });
      L.mode = 'playing';
      updateLooperUI();
    }
    else if (L.mode === 'stopped' && L.layers.length > 0) { startLooperPlayback(); L.mode = 'overdub'; L.activeLayerEvents = []; Audio.startLayerAudioBake(); updateLooperUI(); }
  }
  function handleLooperPlayStopClick() {
    const L = state.looper;
    if (['countin', 'recording', 'playing', 'overdub'].includes(L.mode)) stopLooperPlayback();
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
    clearLooperTimers(); releaseAllLooperVoices(); el.countInPopup.classList.add('hidden');
    L.snappingStop = false; L.layers = []; L.activeLayerEvents = []; L.loopDurationMs = 0; L.mode = 'idle'; updateLooperUI();
  }

  // =========================================================
  // UNIFIED MASTER CLOCK & TAP TEMPO
  // =========================================================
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
    renderProgressionStrip(); updateReadout(chord);
    state.litByTag.set('loop', roleMap); state.dimByTag.set('loop', chord.chordPcRoles); updateKeyboardUI();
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
    const L = state.looper;

    // Shared Beat 1 phase-locking for newly started systems
    if (isDownbeat && state.pendingLoopPlay && L.mode === 'playing') {
      state.pendingLoopPlay = false;
      startLooperPlayback({ forceImmediate: true });
    }
    if (isDownbeat && state.pendingProgStart) {
      state.pendingProgStart = false;
      state.loopProgression = true;
    }

    if (L.mode === 'countin' && L.countInTimer === null) {
      if (L.countInBeatsLeft <= 0 && isDownbeat) beginLayer1RecordingNow();
      else { hideTempOverlays(); el.countInNum.textContent = String(L.countInBeatsLeft); el.countInUnit.textContent = 'beats'; el.countInPopup.classList.remove('hidden'); L.countInBeatsLeft -= 1; }
    }
    if (L.mode === 'recording' && L.snappingStop && isDownbeat) {
      const barMs = (60 / state.bpm) * state.meter * 1000;
      const bars = Math.max(1, Math.round(Math.max(barMs, performance.now() - L.recordStartMs) / barMs));
      finishLayer1RecordingNow(bars * barMs);
    }
    if (state.metroRunning) {
      Audio.playMetronomeClick(isDownbeat, beatInBar, state.bpm, state.meter);
    }
    if (state.loopProgression && isDownbeat) triggerLoopDownbeat();
    state.beatCounter += 1;
  }
  function ensureClockRunning() { if (state.clockTimer) return; state.beatCounter = 0; onMasterBeat(); state.clockTimer = setInterval(onMasterBeat, (60 / state.bpm) * 1000); }
  function stopClockIfIdle() { if (!state.metroRunning && !state.loopProgression && !state.pendingProgStart && !isLooperClockActive() && state.clockTimer) { clearInterval(state.clockTimer); state.clockTimer = null; state.beatCounter = 0; } }
  function rescheduleClock() { if (!state.clockTimer) return; clearInterval(state.clockTimer); state.clockTimer = setInterval(onMasterBeat, (60 / state.bpm) * 1000); }
  function applyBpm(nextBpm) {
    state.bpm = Math.max(30, Math.min(200, Math.round(nextBpm)));
    updateAllDialAngles();
    rescheduleClock();
    showMetricOverlay('TEMPO', state.bpm, 'BPM');
  }
  function handleTapTempo() {
    const now = performance.now();
    if (state.tapTimes.length > 0 && now - state.tapTimes[state.tapTimes.length - 1] > 2500) state.tapTimes = [];
    state.tapTimes.push(now); if (state.tapTimes.length > 6) state.tapTimes.shift();
    if (state.tapTimes.length >= 2) {
      let sum = 0; for (let i = 1; i < state.tapTimes.length; i++) sum += state.tapTimes[i] - state.tapTimes[i - 1];
      applyBpm(60000 / (sum / (state.tapTimes.length - 1)));
    } else showMetricOverlay('TEMPO', state.bpm, 'BPM');
  }
  function startMetronome() {
    Audio.ensureContext();
    state.metroRunning = true;
    el.metroToggleBtn.classList.add('active');
    el.metroToggleBtn.setAttribute('aria-pressed', 'true');
    el.metroIcon.textContent = '■';
    ensureClockRunning();
  }
  function stopMetronome() {
    state.metroRunning = false;
    el.metroToggleBtn.classList.remove('active');
    el.metroToggleBtn.setAttribute('aria-pressed', 'false');
    el.metroIcon.textContent = '▶';
    stopClockIfIdle();
  }
  function startProgressionLoop() {
    Audio.ensureContext();
    state.loopSlotCursor = 0;
    el.progLoopBtn.classList.add('active');
    el.progLoopBtn.setAttribute('aria-pressed', 'true');
    el.progLoopBtn.textContent = '■';
    if (state.clockTimer && (state.beatCounter % state.meter !== 0)) {
      state.pendingProgStart = true;
      return;
    }
    state.loopProgression = true;
    state.pendingProgStart = false;
    if (!state.clockTimer) ensureClockRunning();
    else triggerLoopDownbeat();
  }
  function stopProgressionLoop({ stopMetro = true } = {}) {
    state.loopProgression = false;
    state.pendingProgStart = false;
    Audio.triggerRelease('loop', 0.03);
    Audio.clearScheduled();
    state.litByTag.delete('loop');
    state.dimByTag.delete('loop');
    state.activeSlot = null;
    renderProgressionStrip();
    updateKeyboardUI();
    el.progLoopBtn.classList.remove('active');
    el.progLoopBtn.setAttribute('aria-pressed', 'false');
    el.progLoopBtn.textContent = '▶';
    if (stopMetro && state.metroRunning) stopMetronome();
    stopClockIfIdle();
  }

  // =========================================================
  // WIRE EVENTS
  // =========================================================
  function bindEvents() {
    // Built-in Guide Modal + Live Search Filter
    el.helpOpenBtn.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
    el.helpCloseBtn.addEventListener('click', () => el.helpModal.classList.add('hidden'));
    el.helpModal.addEventListener('click', (e) => { if (e.target === el.helpModal) el.helpModal.classList.add('hidden'); });

    // Interactive ? Hover Inspect Mode (synth stays 100% functional while hovering explains controls on OLED)
    const INSPECT_MAP = {
      helpOpenBtn: { name: 'Guide', desc: 'Opens the searchable 10-section reference manual with full explanations of every control and workflow.', conn: 'Works alongside the ? button next to it for hands-on hover learning.' },
      inspectToggleBtn: { name: '? Inspect Mode', desc: 'Keeps the entire synth playable while showing live explanations on this OLED screen whenever you hover over any control.', conn: 'Click again to turn off and return to chord/note readouts.' },
      keybindsOpenBtn: { name: 'Keybinds', desc: 'Click any chord pad or piano key inside the modal, then press a laptop key to assign your own shortcut.', conn: 'Connects to the Chords pads (M, m, °, 7, 9, sus4) and the 24-key keyboard.' },
      settingsOpenBtn: { name: 'Settings', desc: 'Switch between 12-TET and Just Intonation tuning, pick Pastel, Dark, or Vibrant Dark themes, or build a custom color scheme.', conn: 'Just Intonation automatically locks to your selected Root key.' },
      fullscreenBtn: { name: 'Fullscreen', desc: 'Expands the synth to fill your screen for distraction-free playing.', conn: 'Press Esc or click again to exit fullscreen.' },
      scopeToggleBtn: { name: 'Vectorscope Toggle', desc: 'Shows or hides the live post-FX Lissajous XY phase loop behind the OLED text without affecting audio.', conn: 'Reacts live to FX (Reverb, Delay, Chorus, Filter, Drive) and Tuning (12-TET vs. Just Intonation).' },
      masterVolDial: { name: 'Master Volume', desc: 'Drag up/down or scroll to control overall output loudness after the FX chain and bus compressor.', conn: 'Balances together with Progression Vol, Loop Vol, and Metronome Vol.' },
      toneDial: { name: 'Voice Preset', desc: 'Drag or scroll to pick from 12 built-in sounds (Warm Rhodes, Soft Sine, Glass Bell, Saw, Pad, Drum Kit, and more).', conn: 'Soft Sine is ideal for hearing 12-TET vs. Just Intonation beating. Layers recorded in Record bake their own Voice.' },
      fxDial: { name: 'FX Push-Encoder', desc: 'Twist to cycle Reverb, Delay, Chorus, Filter, and Drive. Click to enter edit mode, twist to set amount (0–100%), click again to lock.', conn: 'Warps the live OLED vectorscope and bakes into newly recorded Loop layers.' },
      rootDial: { name: 'Root Key', desc: 'Drag or scroll around the Circle of Fifths to choose the key center (C, G, D, etc.).', conn: 'Updates tonic key pips, reloads diatonic chords in the Progression strip, and re-centers Just Intonation ratios.' },
      scaleTypeDial: { name: 'Scale Type', desc: 'Drag or scroll to switch scales and modes (Major, Minor, Dorian, Lydian, Pentatonic, and more).', conn: 'Controls which keys Key Lock allows, what White-Key Map plays, and which chords Auto builds.' },
      findScaleBtn: { name: 'Detect Scale', desc: 'Click to temporarily unlock all keys and play single notes. The OLED lists matching keys and scales live.', conn: 'Temporarily overrides Key Lock so you can play freely to detect any melody.' },
      loopRecBtn: { name: 'Record / Overdub', desc: 'Starts a 1-bar count-in (if metronome is off), then records Layer 1. Press during playback to overdub another layer.', conn: 'Syncs directly to Metronome BPM & Time Signature. Each layer bakes its active Voice and FX.' },
      loopPlayStopBtn: { name: 'Loop Play / Stop', desc: 'Starts or stops playback of all recorded layers from Beat 1.', conn: 'Locks to the master Metronome clock alongside the Progression loop.' },
      loopUndoBtn: { name: 'Undo Layer', desc: 'Deletes only the most recently recorded layer without clearing earlier takes.', conn: 'Works with the Record / Overdub stack.' },
      loopClearBtn: { name: 'Clear Loop', desc: 'Erases all recorded layers and stops the looper immediately.', conn: 'Resets the loop length so your next Record starts fresh.' },
      loopVolDial: { name: 'Loop Volume', desc: 'Drag or scroll to adjust playback loudness of recorded layers independently of live playing.', conn: 'Mixed into the Master Volume output.' },
      progEncoder: { name: 'Progression Chord Knob', desc: 'Twist to pick any diatonic chord for the active slot (or "-" to end). Click to lock it in and advance to the next slot (up to 10).', conn: 'Populates the chord tile row at the bottom of the OLED and feeds the Progression ▶ player.' },
      progLoopBtn: { name: 'Progression Play / Stop', desc: 'Loops automatically through the chord tiles along the bottom of the OLED.', conn: 'Locks to Beat 1 of the Metronome and pairs with Chord Guide on the keyboard.' },
      progVolDial: { name: 'Progression Volume', desc: 'Drag or scroll to balance the backing chord loop independently from your live playing.', conn: 'Feeds into the FX chain and Master Volume.' },
      metroToggleBtn: { name: 'Metronome Play / Stop', desc: 'Starts or stops the master clock and click/drum groove.', conn: 'Drives sync for the Record count-in, Loop playback, and Progression loop.' },
      tapTempoBtn: { name: 'Tap Tempo', desc: 'Click repeatedly in rhythm to set the BPM automatically from your tapping speed.', conn: 'Updates BPM, Arp speed, Progression speed, and Record count-in.' },
      timeSigDial: { name: 'Time Signature', desc: 'Drag or scroll to pick meter from 2/4 up to 12/8 (default 4/4).', conn: 'Sets bar length for Metronome accents, Progression switches, and Record count-in.' },
      bpmDial: { name: 'Tempo (BPM)', desc: 'Drag or scroll to set tempo from 30 to 200 BPM.', conn: 'Controls Metronome, Arp note speed, Progression pace, and Record count-in.' },
      drumVolDial: { name: 'Metronome Volume', desc: 'Drag or scroll to set loudness of the click or drum pattern.', conn: 'Independent of synth Voice and Master FX.' },
      drumStyleDial: { name: 'Click Pattern', desc: 'Drag or scroll to pick from 7 rhythm patterns (Metronome Click, Rock, Lo-Fi, Bossa, Waltz, Four-on-the-Floor, Half-Time).', conn: 'Follows your chosen Time Signature and BPM.' },
      autoModeBtn: { name: 'Auto Diatonic Chords', desc: 'Toggle on so every in-scale key plays its natural chord automatically.', conn: 'Locks M, m, and ° while keeping 7, 9, and sus4 active for diatonic extensions.' },
      inversionBtn: { name: 'Inversion', desc: 'Click to cycle chord voicings: Root position → 1st Inversion → 2nd Inversion.', conn: 'Affects live chords played with M, m, °, 7, 9, sus4, or Auto mode.' },
      octDownBtn: { name: 'Octave Down (<)', desc: 'Shifts the 24-key keyboard down one full octave for deeper bass voicings.', conn: 'Pairs with > (Octave Up).' },
      octUpBtn: { name: 'Octave Up (>)', desc: 'Shifts the 24-key keyboard up one full octave for brighter melodies.', conn: 'Pairs with < (Octave Down).' },
      feelCycleBtn: { name: 'Play Feel (Block / Strum / Arp)', desc: 'Cycles chord playback between simultaneous Block chords, brushed Strums, and tempo-synced 16th-note Arpeggios.', conn: 'Applies to chord pads, Auto chords, and multi-note holds; Arp speed follows BPM.' },
      chordGuideBtn: { name: 'Chord Guide', desc: 'Softly lights the notes of the active chord across the keyboard so you can improvise melodies that always fit.', conn: 'Highlights update live from chords you play or the Progression loop.' },
      keyLockBtn: { name: 'Key Lock', desc: 'Locks out-of-scale keys so every note you press fits cleanly inside your selected Root and Scale.', conn: 'Temporarily bypassed when Detect Scale mode is active.' },
      whiteKeyMapBtn: { name: 'White-Key Map', desc: 'Maps only the notes of your current scale onto the white keys for effortless one-hand playing in any key.', conn: 'Follows your chosen Root and Scale.' },
      scaleHighlightBtn: { name: 'Scale Highlight', desc: 'Adds a soft luminous glow to all in-scale keys across both octaves without blocking outside notes.', conn: 'Great alternative to Key Lock when you want freedom with visual guidance.' },
      keyboard: { name: '24-Key Keyboard', desc: 'Click, drag, or multi-touch keys to play live. Release a chord pad while holding a key to keep the root note ringing cleanly.', conn: 'Connects to Key Lock, White-Key Map, Chord Guide, USB MIDI, and custom Keybinds.' },
      whyPanel: { name: 'OLED Output Screen', desc: 'Displays live chords, Roman numerals, scale info, active vectorscope wave, and parameter changes as you turn knobs or press buttons.', conn: 'Reacts live to every control on the synth. Toggle the wave with the scope icon in the top bar.' },
    };

    const getInspectEntry = (target) => {
      if (!target || !target.closest) return null;
      const modBtn = target.closest('.chord-type-btn');
      if (modBtn) {
        const chordId = modBtn.dataset.chord;
        const names = { major: 'Major (M)', minor: 'Minor (m)', dim: 'Diminished (°)', seventh: '7th (7)', ninth: '9th (9)', sus4: 'Suspended 4th (sus4)' };
        return {
          name: `Chord Pad: ${names[chordId] || chordId}`,
          desc: 'Hold via mouse, touch, or laptop key while playing notes to build this chord live. Release to sustain only the root note.',
          conn: 'Stacks with Inversion, Block/Strum/Arp feel, and Keybinds (remap in the top bar).',
        };
      }
      const progTile = target.closest('.prog-tile, .oled-prog-tile, .oled-prog-item');
      if (progTile) {
        return {
          name: 'Progression Chord Tile',
          desc: 'Shows a chord slot in your current progression. Use the Progression Chord knob to edit each slot (up to 10 chords).',
          conn: 'Plays automatically with Progression ▶ and lights up Chord Guide.',
        };
      }
      for (const id of Object.keys(INSPECT_MAP)) {
        const node = document.getElementById(id);
        if (node && node.contains(target)) return INSPECT_MAP[id];
      }
      return null;
    };

    const showInspect = (entry) => {
      if (!el.inspectPopup || !entry) return;
      // Avoid flickering/re-triggering when already displaying this exact entry
      if (!el.inspectPopup.classList.contains('hidden') && el.inspectName.textContent === entry.name) return;
      hideTempOverlays();
      el.inspectName.textContent = entry.name;
      el.inspectDesc.textContent = entry.desc;
      if (entry.conn) {
        el.inspectConn.textContent = entry.conn;
        el.inspectConn.classList.remove('hidden');
      } else {
        el.inspectConn.classList.add('hidden');
      }
      el.inspectPopup.classList.remove('hidden');
    };

    const hideInspect = () => {
      if (el.inspectPopup) el.inspectPopup.classList.add('hidden');
    };

    if (el.inspectToggleBtn) {
      el.inspectToggleBtn.addEventListener('click', () => {
        state.inspectMode = !state.inspectMode;
        el.inspectToggleBtn.classList.toggle('active', state.inspectMode);
        el.inspectToggleBtn.setAttribute('aria-pressed', String(state.inspectMode));
        if (!state.inspectMode) hideInspect();
        else showInspect(INSPECT_MAP.inspectToggleBtn);
      });
    }

    if (el.chassis) {
      let lastInteracted = null;
      el.chassis.addEventListener('pointerover', (e) => {
        if (!state.inspectMode) return;
        const entry = getInspectEntry(e.target);
        if (lastInteracted && entry && lastInteracted === entry.name) return;
        lastInteracted = null;
        if (entry) showInspect(entry);
        else hideInspect();
      });
      el.chassis.addEventListener('pointerdown', (e) => {
        if (!state.inspectMode) return;
        // Let the engaged control show its normal OLED output instead of the explanation
        if (e.target.closest('#inspectToggleBtn')) return;
        const entry = getInspectEntry(e.target);
        if (entry) {
          lastInteracted = entry.name;
          hideInspect();
        }
      });
      el.chassis.addEventListener('wheel', (e) => {
        if (!state.inspectMode) return;
        const entry = getInspectEntry(e.target);
        if (entry) {
          lastInteracted = entry.name;
          hideInspect();
        }
      }, { passive: true });
      el.chassis.addEventListener('pointerleave', () => {
        lastInteracted = null;
        if (state.inspectMode) hideInspect();
      });
    }
    const helpSearchInput = document.getElementById('helpSearchInput');
    const helpNoResults = document.getElementById('helpNoResults');
    if (helpSearchInput) {
      const accordions = Array.from(document.querySelectorAll('#helpBody .help-accordion'));
      helpSearchInput.addEventListener('input', () => {
        const q = helpSearchInput.value.trim().toLowerCase();
        let matches = 0;
        accordions.forEach((det) => {
          if (!q) {
            det.classList.remove('hidden');
            det.open = det.dataset.defaultOpen === 'true';
            matches++;
          } else {
            const hay = det.textContent.toLowerCase();
            const hit = hay.includes(q);
            det.classList.toggle('hidden', !hit);
            if (hit) {
              det.open = true;
              matches++;
            }
          }
        });
        if (helpNoResults) helpNoResults.classList.toggle('hidden', matches > 0);
      });
    }

    // Tuning System toggle (12-TET / Just Intonation)
    const tuning12Btn = document.getElementById('tuning12TetBtn');
    const tuningJustBtn = document.getElementById('tuningJustBtn');
    const applyTuningSystem = (sys) => {
      const normalized = sys === 'just' ? 'just' : '12tet';
      Audio.setTuning(normalized, state.rootPc);
      if (tuning12Btn) { tuning12Btn.classList.toggle('active', normalized === '12tet'); tuning12Btn.setAttribute('aria-pressed', String(normalized === '12tet')); }
      if (tuningJustBtn) { tuningJustBtn.classList.toggle('active', normalized === 'just'); tuningJustBtn.setAttribute('aria-pressed', String(normalized === 'just')); }
      try { localStorage.setItem('ti_tuning_system', normalized); } catch (_) {}
    };
    let savedTuning = '12tet';
    try { savedTuning = localStorage.getItem('ti_tuning_system') || '12tet'; } catch (_) {}
    applyTuningSystem(savedTuning);
    if (tuning12Btn) tuning12Btn.addEventListener('click', () => applyTuningSystem('12tet'));
    if (tuningJustBtn) tuningJustBtn.addEventListener('click', () => applyTuningSystem('just'));

    // Settings & Appearance Modal + Custom Appearance Builder
    const isValidHex = (h) => /^#[0-9a-fA-F]{6}$/.test(h);
    const relativeLuminance = (hex) => {
      if (!isValidHex(hex)) return 0.5;
      const toLin = (c) => {
        const v = c / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      };
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
    };
    const contrastInkForHex = (hex) => (relativeLuminance(hex) > 0.36 ? '#231F26' : '#F4F2EE');

    const customDefaults = {
      topBar: '#E6DFF2',
      mainBody: '#F2EEF8',
      buttons: '#EFEBF6',
      knobFinish: 'light',
      accentColor: '#FF8C24',
      bgColor: '#DCD6E6',
    };
    let customState = { ...customDefaults };

    const custEls = {
      topBarColor: document.getElementById('custTopBarColor'),
      topBarHex: document.getElementById('custTopBarHex'),
      bodyColor: document.getElementById('custBodyColor'),
      bodyHex: document.getElementById('custBodyHex'),
      btnColor: document.getElementById('custBtnColor'),
      btnHex: document.getElementById('custBtnHex'),
      accentColor: document.getElementById('custAccentColor'),
      accentHex: document.getElementById('custAccentHex'),
      bgColor: document.getElementById('custBgColor'),
      bgHex: document.getElementById('custBgHex'),
      knobLight: document.getElementById('knobFinishLight'),
      knobDark: document.getElementById('knobFinishDark'),
    };

    const syncCustomInputs = () => {
      if (!custEls.topBarColor) return;
      custEls.topBarColor.value = customState.topBar;
      custEls.topBarHex.value = customState.topBar.toUpperCase();
      custEls.bodyColor.value = customState.mainBody;
      custEls.bodyHex.value = customState.mainBody.toUpperCase();
      custEls.btnColor.value = customState.buttons;
      custEls.btnHex.value = customState.buttons.toUpperCase();
      custEls.accentColor.value = customState.accentColor;
      custEls.accentHex.value = customState.accentColor.toUpperCase();
      custEls.bgColor.value = customState.bgColor;
      custEls.bgHex.value = customState.bgColor.toUpperCase();
      custEls.knobLight.classList.toggle('active', customState.knobFinish === 'light');
      custEls.knobDark.classList.toggle('active', customState.knobFinish === 'dark');
    };

    const applyCustomAppearance = () => {
      const root = document.documentElement;
      root.dataset.theme = 'custom';
      root.dataset.knobFinish = customState.knobFinish;
      root.style.setProperty('--cust-hood', customState.topBar);
      root.style.setProperty('--cust-hood-ink', contrastInkForHex(customState.topBar));
      root.style.setProperty('--cust-body', customState.mainBody);
      root.style.setProperty('--cust-body-ink', contrastInkForHex(customState.mainBody));
      root.style.setProperty('--cust-btn', customState.buttons);
      root.style.setProperty('--btn-bg', customState.buttons);
      root.style.setProperty('--cust-btn-ink', contrastInkForHex(customState.buttons));
      root.style.setProperty('--cust-bg', customState.bgColor);
      root.style.setProperty('--accent-color', customState.accentColor);
      root.style.setProperty('--accent-amber', customState.accentColor);
      root.style.setProperty('--accent-orange', customState.accentColor);
      root.style.setProperty('--ink-primary', contrastInkForHex(customState.mainBody));
      const bodyLum = relativeLuminance(customState.mainBody);
      root.style.setProperty('--modal-surface', bodyLum > 0.36 ? 'rgba(0, 0, 0, 0.05)' : 'rgba(255, 255, 255, 0.08)');
      root.style.setProperty('--modal-surface-alt', bodyLum > 0.36 ? 'rgba(255, 255, 255, 0.78)' : 'rgba(255, 255, 255, 0.14)');
      root.style.setProperty('--modal-border', bodyLum > 0.36 ? 'rgba(0, 0, 0, 0.14)' : 'rgba(255, 255, 255, 0.2)');
      root.style.setProperty('--modal-code-bg', bodyLum > 0.36 ? 'rgba(0, 0, 0, 0.07)' : 'rgba(255, 255, 255, 0.14)');
      root.style.setProperty('--modal-code-border', bodyLum > 0.36 ? 'rgba(0, 0, 0, 0.16)' : 'rgba(255, 255, 255, 0.24)');
      document.body.dataset.customBg = '1';
      document.querySelectorAll('.theme-swatch').forEach((b) => b.classList.remove('active'));
      try {
        localStorage.setItem('ti_theme', 'custom');
        localStorage.setItem('ti_custom_appearance', JSON.stringify(customState));
      } catch (_) {}
    };

    const applyTheme = (themeId) => {
      const root = document.documentElement;
      if (themeId === 'custom') { applyCustomAppearance(); return; }
      delete document.body.dataset.customBg;
      delete root.dataset.knobFinish;
      ['--cust-hood', '--cust-hood-ink', '--cust-body', '--cust-body-ink', '--cust-btn', '--btn-bg', '--cust-btn-ink', '--cust-bg', '--ink-primary', '--modal-surface', '--modal-surface-alt', '--modal-border', '--modal-code-bg', '--modal-code-border'].forEach((k) => root.style.removeProperty(k));
      root.dataset.theme = themeId;
      document.querySelectorAll('.theme-swatch').forEach((b) => b.classList.toggle('active', b.dataset.theme === themeId));
      try { localStorage.setItem('ti_theme', themeId); } catch (_) {}
    };
    const applyAccent = (accentId) => {
      const root = document.documentElement;
      root.style.removeProperty('--accent-color');
      root.style.removeProperty('--accent-amber');
      root.style.removeProperty('--accent-orange');
      root.dataset.accent = accentId;
      document.querySelectorAll('.accent-swatch').forEach((b) => b.classList.toggle('active', b.dataset.accent === accentId));
      try { localStorage.setItem('ti_accent', accentId); } catch (_) {}
    };

    let savedTheme = 'pastel-purple';
    let savedAccent = 'orange';
    try {
      savedTheme = localStorage.getItem('ti_theme') || 'pastel-purple';
      savedAccent = localStorage.getItem('ti_accent') || 'orange';
      const rawCustom = JSON.parse(localStorage.getItem('ti_custom_appearance') || 'null');
      if (rawCustom && typeof rawCustom === 'object') customState = { ...customDefaults, ...rawCustom };
    } catch (_) {}
    syncCustomInputs();
    applyAccent(savedAccent);
    applyTheme(savedTheme);

    const bindCustomColorPair = (colorInput, hexInput, key) => {
      if (!colorInput || !hexInput) return;
      colorInput.addEventListener('input', () => {
        const val = colorInput.value.toUpperCase();
        hexInput.value = val;
        customState[key] = val;
        applyCustomAppearance();
      });
      hexInput.addEventListener('input', () => {
        let val = hexInput.value.trim();
        if (val && !val.startsWith('#')) val = '#' + val;
        if (isValidHex(val)) {
          colorInput.value = val;
          customState[key] = val.toUpperCase();
          applyCustomAppearance();
        }
      });
    };
    bindCustomColorPair(custEls.topBarColor, custEls.topBarHex, 'topBar');
    bindCustomColorPair(custEls.bodyColor, custEls.bodyHex, 'mainBody');
    bindCustomColorPair(custEls.btnColor, custEls.btnHex, 'buttons');
    bindCustomColorPair(custEls.accentColor, custEls.accentHex, 'accentColor');
    bindCustomColorPair(custEls.bgColor, custEls.bgHex, 'bgColor');
    if (custEls.knobLight) custEls.knobLight.addEventListener('click', () => { customState.knobFinish = 'light'; syncCustomInputs(); applyCustomAppearance(); });
    if (custEls.knobDark) custEls.knobDark.addEventListener('click', () => { customState.knobFinish = 'dark'; syncCustomInputs(); applyCustomAppearance(); });

    if (el.settingsOpenBtn) el.settingsOpenBtn.addEventListener('click', () => el.settingsModal.classList.remove('hidden'));
    if (el.settingsCloseBtn) el.settingsCloseBtn.addEventListener('click', () => el.settingsModal.classList.add('hidden'));
    if (el.settingsModal) el.settingsModal.addEventListener('click', (e) => { if (e.target === el.settingsModal) el.settingsModal.classList.add('hidden'); });
    document.querySelectorAll('.theme-swatch').forEach((btn) => btn.addEventListener('click', () => applyTheme(btn.dataset.theme)));
    document.querySelectorAll('.accent-swatch').forEach((btn) => btn.addEventListener('click', () => applyAccent(btn.dataset.accent)));

    // Interactive Keybinds Modal
    if (el.keybindsOpenBtn) {
      el.keybindsOpenBtn.addEventListener('click', () => {
        listeningTarget = null;
        if (el.keybindsStatus) el.keybindsStatus.textContent = 'Click any chord button or key below, then press a laptop key to assign it.';
        renderKeybindsModel();
        el.keybindsModal.classList.remove('hidden');
      });
    }
    if (el.keybindsCloseBtn) {
      el.keybindsCloseBtn.addEventListener('click', () => {
        listeningTarget = null;
        el.keybindsModal.classList.add('hidden');
      });
    }
    if (el.keybindsModal) {
      el.keybindsModal.addEventListener('click', (e) => {
        if (e.target === el.keybindsModal) { listeningTarget = null; el.keybindsModal.classList.add('hidden'); }
      });
    }
    if (el.keybindsResetBtn) {
      el.keybindsResetBtn.addEventListener('click', () => {
        listeningTarget = null;
        KBD_CHORD_MODS = new Map(DEFAULT_CHORD_MODS);
        kbdToOffset = new Map();
        T.KEY_BINDINGS.forEach((b) => kbdToOffset.set(b.key, b.offset));
        saveCustomKeybinds();
        if (el.keybindsStatus) el.keybindsStatus.textContent = 'Restored default keybinds.';
        renderKeybindsModel();
      });
    }

    window.addEventListener('keydown', (e) => {
      if (listeningTarget) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
          listeningTarget = null;
          if (el.keybindsStatus) el.keybindsStatus.textContent = 'Rebind cancelled.';
          renderKeybindsModel();
          return;
        }
        applyRebind(e.key.toLowerCase());
        return;
      }
      if (e.key === 'Escape') {
        el.helpModal.classList.add('hidden');
        if (el.settingsModal) el.settingsModal.classList.add('hidden');
        if (el.keybindsModal) el.keybindsModal.classList.add('hidden');
      }
    }, true);

    // Comprehensive Help Manual Tabs
    const helpBody = document.getElementById('helpBody');
    document.querySelectorAll('.help-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        document.querySelectorAll('.help-tab').forEach((t) => t.classList.toggle('active', t === tab));
        document.querySelectorAll('.help-section').forEach((sec) => {
          sec.classList.toggle('hidden', target !== 'all' && sec.dataset.section !== target);
        });
        if (helpBody) helpBody.scrollTop = 0;
      });
    });

    if (el.fullscreenBtn) el.fullscreenBtn.addEventListener('click', toggleFullscreen);
    if (el.scopeToggleBtn) {
      el.scopeToggleBtn.addEventListener('click', () => {
        state.scopeEnabled = !state.scopeEnabled;
        el.scopeToggleBtn.classList.toggle('active', state.scopeEnabled);
        el.scopeToggleBtn.setAttribute('aria-pressed', String(state.scopeEnabled));
        if (el.oledScopeCanvas) el.oledScopeCanvas.classList.toggle('hidden', !state.scopeEnabled);
        try { localStorage.setItem('ti_scope_enabled', state.scopeEnabled ? '1' : '0'); } catch (_) {}
        showMetricOverlay('', state.scopeEnabled ? 'Scope On' : 'Scope Off', '', { isText: true });
      });
    }
    document.addEventListener('fullscreenchange', () => { updateFullscreenIcon(); fitChassisToViewport(); });
    window.addEventListener('resize', fitChassisToViewport);

    el.findScaleBtn.addEventListener('click', toggleFindMode);
    el.chordGuideBtn.addEventListener('click', () => {
      state.chordGuide = !state.chordGuide;
      el.chordGuideBtn.classList.toggle('active', state.chordGuide);
      el.chordGuideBtn.setAttribute('aria-pressed', String(state.chordGuide));
      updateKeyboardUI();
      showMetricOverlay('', state.chordGuide ? 'Chord Guide On' : 'Chord Guide Off', '', { isText: true });
    });
    el.keyLockBtn.addEventListener('click', () => {
      state.keyLock = !state.keyLock;
      el.keyLockBtn.classList.toggle('active', state.keyLock);
      el.keyLockBtn.setAttribute('aria-pressed', String(state.keyLock));
      updateKeyboardUI();
      showMetricOverlay('', state.keyLock ? 'Key Lock On' : 'Key Lock Off', '', { isText: true });
    });
    el.whiteKeyMapBtn.addEventListener('click', () => {
      state.whiteKeyMap = !state.whiteKeyMap;
      el.whiteKeyMapBtn.classList.toggle('active', state.whiteKeyMap);
      el.whiteKeyMapBtn.setAttribute('aria-pressed', String(state.whiteKeyMap));
      clearStuckVisuals();
      showMetricOverlay('', state.whiteKeyMap ? 'White-Key Map On' : 'White-Key Map Off', '', { isText: true });
    });
    if (el.scaleHighlightBtn) {
      el.scaleHighlightBtn.addEventListener('click', () => {
        state.scaleHighlight = !state.scaleHighlight;
        el.scaleHighlightBtn.classList.toggle('active', state.scaleHighlight);
        el.scaleHighlightBtn.setAttribute('aria-pressed', String(state.scaleHighlight));
        updateKeyboardUI();
        showMetricOverlay('', state.scaleHighlight ? 'Scale Highlight On' : 'Scale Highlight Off', '', { isText: true });
      });
    }

    // All Rotary Knobs (reversed polarity in attachDragDial)
    attachDragDial(el.rootDial, { getValue: () => state.cofIndex, setValue: setRootIndex, getStepCount: () => 12, pxPerStep: 18, onStart: () => showCofArcOverlay() });
    attachDragDial(el.scaleTypeDial, { getValue: () => state.scaleIndex, setValue: setScaleIndex, getStepCount: () => T.SCALE_LIST.length, pxPerStep: 20, onStart: () => showRolodexOverlay(T.SCALE_LIST, state.scaleIndex) });
    attachDragDial(el.toneDial, { getValue: () => state.toneIndex, setValue: setToneIndex, getStepCount: () => TONE_LIST.length, pxPerStep: 18, onStart: () => showRolodexOverlay(TONE_LIST, state.toneIndex) });

    // FX Two-State Push-Encoder (Browse Mode <-> Edit Amount Mode)
    if (el.fxDial) {
      let fxDragging = false;
      let fxMoved = false;
      let fxStartY = 0;
      let fxStartVal = 0;

      const showCurrentFxOverlay = () => {
        const fx = FX_LIST[state.fxIndex];
        if (state.fxEditMode) {
          const amt = Audio.getFx(fx.id);
          showMetricOverlay(fx.name.toUpperCase(), amt, '%', { barPct: amt });
        } else {
          showRolodexOverlay(FX_LIST, state.fxIndex);
        }
      };

      el.fxDial.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        Audio.ensureContext();
        fxDragging = true;
        fxMoved = false;
        fxStartY = e.clientY;
        fxStartVal = state.fxEditMode ? Audio.getFx(FX_LIST[state.fxIndex].id) : state.fxIndex;
        el.fxDial.classList.add('pressed');
        try { el.fxDial.setPointerCapture(e.pointerId); } catch (_) {}
        showCurrentFxOverlay();
      });

      el.fxDial.addEventListener('pointermove', (e) => {
        if (!fxDragging) return;
        const dy = e.clientY - fxStartY; // Same reversed polarity as all knobs
        if (Math.abs(dy) >= 6) fxMoved = true;
        if (!fxMoved) return;

        if (state.fxEditMode) {
          const fx = FX_LIST[state.fxIndex];
          const nextAmt = Math.max(0, Math.min(100, Math.round(fxStartVal + dy / 2.2)));
          if (nextAmt !== Audio.getFx(fx.id)) {
            Audio.setFx(fx.id, nextAmt);
            updateAllDialAngles();
            showMetricOverlay(fx.name.toUpperCase(), nextAmt, '%', { barPct: nextAmt });
          }
        } else {
          const len = FX_LIST.length;
          const nextIdx = ((fxStartVal + Math.round(dy / 18)) % len + len) % len;
          if (nextIdx !== state.fxIndex) {
            state.fxIndex = nextIdx;
            updateAllDialAngles();
            showRolodexOverlay(FX_LIST, state.fxIndex);
          }
        }
      });

      const stopFx = () => {
        if (!fxDragging) return;
        fxDragging = false;
        el.fxDial.classList.remove('pressed');
        if (!fxMoved) {
          // Press toggles between Browse Mode and Edit Amount Mode (Lock & Return on 2nd press)
          state.fxEditMode = !state.fxEditMode;
          updateAllDialAngles();
          showCurrentFxOverlay();
        }
      };
      el.fxDial.addEventListener('pointerup', stopFx);
      el.fxDial.addEventListener('pointercancel', stopFx);

      el.fxDial.addEventListener('wheel', (e) => {
        e.preventDefault();
        Audio.ensureContext();
        const dir = e.deltaY > 0 ? -1 : 1; // Reversed polarity
        if (state.fxEditMode) {
          const fx = FX_LIST[state.fxIndex];
          const nextAmt = Math.max(0, Math.min(100, Audio.getFx(fx.id) + dir * 2));
          Audio.setFx(fx.id, nextAmt);
          updateAllDialAngles();
          showMetricOverlay(fx.name.toUpperCase(), nextAmt, '%', { barPct: nextAmt });
        } else {
          const len = FX_LIST.length;
          state.fxIndex = ((state.fxIndex + dir) % len + len) % len;
          updateAllDialAngles();
          showRolodexOverlay(FX_LIST, state.fxIndex);
        }
      }, { passive: false });
    }
    attachDragDial(el.drumStyleDial, { getValue: () => state.drumStyleIndex, setValue: setDrumStyleIndex, getStepCount: () => DRUM_STYLE_LIST.length, pxPerStep: 18, onStart: () => showRolodexOverlay(DRUM_STYLE_LIST, state.drumStyleIndex) });
    attachDragDial(el.progEncoder, { getValue: getActiveEditValueIndex, setValue: setProgressionSlotChoice, getStepCount: getEncoderChoicesCount, pxPerStep: 16, onClick: confirmAndAdvanceProgressionSlot });

    attachDragDial(el.masterVolDial, { getValue: () => state.masterVolPct, setValue: setMasterVolumePct, min: 0, max: 100, wrap: false, pxPerStep: 3, onStart: () => showMetricOverlay('', state.masterVolPct, '') });
    attachDragDial(el.drumVolDial, { getValue: () => state.drumVolPct, setValue: setDrumVolumePct, min: 0, max: 100, wrap: false, pxPerStep: 3, onStart: () => showMetricOverlay('', state.drumVolPct, '') });
    attachDragDial(el.loopVolDial, { getValue: () => state.loopVolPct, setValue: setLoopVolumePct, min: 0, max: 100, wrap: false, pxPerStep: 3, onStart: () => showMetricOverlay('', state.loopVolPct, '') });
    attachDragDial(el.progVolDial, { getValue: () => state.progVolPct, setValue: setProgVolumePct, min: 0, max: 100, wrap: false, pxPerStep: 3, onStart: () => showMetricOverlay('', state.progVolPct, '') });
    attachDragDial(el.bpmDial, { getValue: () => state.bpm, setValue: applyBpm, min: 30, max: 200, wrap: false, pxPerStep: 2, onStart: () => showMetricOverlay('TEMPO', state.bpm, 'BPM') });
    attachDragDial(el.timeSigDial, { getValue: () => state.timeSigIndex, setValue: setTimeSigIndex, getStepCount: () => TIME_SIGNATURES.length, pxPerStep: 18, onStart: () => showMetricOverlay('', TIME_SIGNATURES[state.timeSigIndex].label, '') });

    el.octDownBtn.addEventListener('click', () => { if (state.baseOctave > 1) { state.baseOctave -= 1; clearStuckVisuals(); updateOctaveRangeUI(); } });
    el.octUpBtn.addEventListener('click', () => { if (state.baseOctave < 5) { state.baseOctave += 1; clearStuckVisuals(); updateOctaveRangeUI(); } });

    // Auto remains a toggle button (locks M/m/° while keeping 7/9/sus4 unlocked)
    el.autoModeBtn.addEventListener('click', () => {
      state.autoChord = !state.autoChord;
      if (state.autoChord) {
        QUALITY_MODS.forEach((k) => {
          state.heldChordSources[k].clear();
          state.chords[k] = false;
        });
      }
      syncChordButtons();
      revoiceAllHeldKeys();
    });

    // Momentary manual chord buttons (7/9/sus4 stay unlocked & active in Auto mode!)
    document.querySelectorAll('.chord-type-btn').forEach((btn) => {
      const k = btn.dataset.chord;
      const srcId = `ptr:${k}`;
      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || btn.disabled) return;
        e.preventDefault();
        try { btn.setPointerCapture(e.pointerId); } catch (_) {}
        pressChordModifier(k, srcId);
      });
      const release = () => releaseChordModifier(k, srcId);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', (e) => { if (e.buttons === 0) release(); });
    });

    el.inversionBtn.addEventListener('click', () => {
      state.inversion = (state.inversion + 1) % 3;
      syncChordButtons();
      revoiceAllHeldKeys();
      showMetricOverlay('', ['Root', '1st Inv', '2nd Inv'][state.inversion], '', { isText: true });
    });

    el.progLoopBtn.addEventListener('click', () => { if (state.loopProgression) stopProgressionLoop({ stopMetro: true }); else startProgressionLoop(); });
    el.loopRecBtn.addEventListener('click', handleLooperRecClick);
    el.loopPlayStopBtn.addEventListener('click', handleLooperPlayStopClick);
    el.loopUndoBtn.addEventListener('click', handleLooperUndo);
    el.loopClearBtn.addEventListener('click', handleLooperClear);

    el.metroToggleBtn.addEventListener('click', () => { if (state.metroRunning) stopMetronome(); else startMetronome(); });
    el.tapTempoBtn.addEventListener('click', handleTapTempo);

    el.feelCycleBtn.addEventListener('click', () => {
      const idx = (PLAY_STYLES.indexOf(state.playStyle) + 1) % PLAY_STYLES.length;
      state.playStyle = PLAY_STYLES[idx];
      if (el.feelCycleIcon) el.feelCycleIcon.innerHTML = FEEL_SVGS[state.playStyle];
      showMetricOverlay('', STYLE_LABELS[state.playStyle], '', { isText: true });
    });

    const pressedKbd = new Set();
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
      const k = e.key.toLowerCase();

      // Prevent Tab from jumping browser focus when triggering minor chord
      if (k === 'tab') {
        e.preventDefault();
      }
      if (e.repeat) return;

      // Momentary chord modifier keys
      if (KBD_CHORD_MODS.has(k)) {
        const modKey = KBD_CHORD_MODS.get(k);
        pressChordModifier(modKey, `kbd:${k}`);
        return;
      }

      if (!kbdToOffset.has(k) || pressedKbd.has(k)) return;
      pressedKbd.add(k);
      pressSlot(kbdToOffset.get(k), `kbd:${k}`, 0.85);
    });

    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (KBD_CHORD_MODS.has(k)) {
        releaseChordModifier(KBD_CHORD_MODS.get(k), `kbd:${k}`);
        return;
      }
      if (!kbdToOffset.has(k)) return;
      pressedKbd.delete(k);
      releaseTag(`kbd:${k}`);
    });

    window.addEventListener('blur', () => {
      pressedKbd.clear();
      clearAllChordModifiers();
      syncChordButtons();
      clearStuckVisuals();
    });
  }

  function initMidi() {
    Midi.init({
      onNoteOn: (midi, vel) => pressRawMidi(midi, `midi:${midi}`, vel),
      onNoteOff: (midi) => releaseTag(`midi:${midi}`),
      onStatusChange: (status, label) => {
        if (el.midiStatus) el.midiStatus.classList.toggle('connected', status === 'connected');
        if (el.midiStatusText) el.midiStatusText.textContent = label.length > 14 ? label.slice(0, 13) + '…' : label;
      },
    });
  }

  // Full-bleed post-FX Lissajous / XY vectorscope (ring-buffered clearRect = zero ghost residue!)
  function startOledOscilloscope() {
    const canvas = el.oledScopeCanvas;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    const SAMPLE_COUNT = 1024;
    const TRAIL_FRAMES = 4;
    const TRAIL_ALPHAS = [0.14, 0.28, 0.52, 1.0];
    const bufX = new Float32Array(2048);
    const bufY = new Float32Array(2048);
    // Pre-allocated ring buffer slots (zero per-frame GC allocation under 5-note polyphony)
    const pool = Array.from({ length: TRAIL_FRAMES }, () => ({
      x: new Float32Array(SAMPLE_COUNT),
      y: new Float32Array(SAMPLE_COUNT),
      len: SAMPLE_COUNT,
    }));
    let poolHead = 0;
    let trailLen = 0;
    let silentFrames = 0;

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      return { w: canvas.width, h: canvas.height, dpr };
    };

    const draw = () => {
      const { w, h, dpr } = syncSize();

      // Always clear cleanly with clearRect (eliminates 8-bit destination-out ghost burn-in completely)
      ctx2d.clearRect(0, 0, w, h);

      if (!state.scopeEnabled) {
        trailLen = 0;
        silentFrames = 0;
        requestAnimationFrame(draw);
        return;
      }

      const cx = w - 112 * dpr;
      const cy = (h - 50 * dpr) * 0.52;
      const fixedScale = h * 0.85; // Compensates for clean 0.20 per-voice headroom while staying unscaled/natural
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent-color').trim() || '#FF8C24';

      const hasData = Audio.getVectorscopeData(bufX, bufY);
      let peak = 0;
      if (hasData) {
        for (let i = 0; i < SAMPLE_COUNT; i++) {
          const m = Math.max(Math.abs(bufX[i]), Math.abs(bufY[i]));
          if (m > peak) peak = m;
        }
      }

      if (hasData && peak >= 0.002) {
        silentFrames = 0;
        const slot = pool[poolHead];
        poolHead = (poolHead + 1) % TRAIL_FRAMES;
        if (trailLen < TRAIL_FRAMES) trailLen += 1;

        // Trigger-sync on a rising zero-crossing so consecutive frames stay anchored instead of chasing
        let start = 0;
        for (let i = 1; i < 256; i++) {
          if (bufX[i - 1] <= 0 && bufX[i] > 0) { start = i; break; }
        }

        const maxLen = Math.min(SAMPLE_COUNT, 2048 - start);
        for (let i = 0; i < maxLen; i++) {
          const idx = start + i;
          const prev = idx > 0 ? idx - 1 : idx;
          const next = idx < 2047 ? idx + 1 : idx;
          slot.x[i] = bufX[prev] * 0.22 + bufX[idx] * 0.56 + bufX[next] * 0.22;
          slot.y[i] = bufY[prev] * 0.22 + bufY[idx] * 0.56 + bufY[next] * 0.22;
        }

        // Find best returning point near (x[0], y[0]) after at least one cycle so the loop closes cleanly
        const x0 = slot.x[0];
        const y0 = slot.y[0];
        const dx0 = slot.x[1] - x0;
        const dy0 = slot.y[1] - y0;
        let bestLen = maxLen;
        let bestDist = Infinity;
        const minCycle = Math.min(180, Math.floor(maxLen * 0.5));
        for (let i = minCycle; i < maxLen - 1; i++) {
          const ddx = slot.x[i] - x0;
          const ddy = slot.y[i] - y0;
          const dist = ddx * ddx + ddy * ddy;
          const dotSlope = (slot.x[i + 1] - slot.x[i]) * dx0 + (slot.y[i + 1] - slot.y[i]) * dy0;
          if (dotSlope > 0 && dist < bestDist) {
            bestDist = dist;
            bestLen = i;
          }
        }
        // Snap cleanly to the best returning seam when close, otherwise draw full buffer and closePath
        slot.len = bestDist < (peak * peak * 0.08) ? bestLen : maxLen;
      } else {
        silentFrames += 1;
        if (silentFrames >= 18) {
          trailLen = 0;
          ctx2d.clearRect(0, 0, w, h);
        } else if (trailLen > 0) {
          trailLen -= 1;
        }
      }

      if (trailLen > 0) {
        ctx2d.save();
        ctx2d.strokeStyle = accent;
        ctx2d.lineWidth = 1.9 * dpr;
        ctx2d.lineJoin = 'round';
        ctx2d.lineCap = 'round';
        ctx2d.shadowColor = accent;
        ctx2d.shadowBlur = 7 * dpr;

        const offset = TRAIL_FRAMES - trailLen;
        for (let t = 0; t < trailLen; t++) {
          const idx = (poolHead - trailLen + t + TRAIL_FRAMES) % TRAIL_FRAMES;
          const frame = pool[idx];
          ctx2d.globalAlpha = TRAIL_ALPHAS[offset + t] ?? 1.0;
          ctx2d.beginPath();
          const drawLen = frame.len || SAMPLE_COUNT;
          for (let i = 0; i < drawLen; i++) {
            const x = cx + frame.x[i] * fixedScale;
            const y = cy - frame.y[i] * fixedScale;
            if (i === 0) ctx2d.moveTo(x, y);
            else ctx2d.lineTo(x, y);
          }
          ctx2d.closePath();
          ctx2d.stroke();
        }
        ctx2d.restore();
      }

      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  // BOOT
  try {
    const savedScope = localStorage.getItem('ti_scope_enabled');
    if (savedScope === '0') {
      state.scopeEnabled = false;
      if (el.scopeToggleBtn) { el.scopeToggleBtn.classList.remove('active'); el.scopeToggleBtn.setAttribute('aria-pressed', 'false'); }
      if (el.oledScopeCanvas) el.oledScopeCanvas.classList.add('hidden');
    }
  } catch (_) {}
  loadCustomKeybinds();
  loadFullScaleProgression();
  fitChassisToViewport();
  updateFullscreenIcon();
  updateAllDialAngles();
  updatePermanentScaleReadout();
  updateOctaveRangeUI();
  buildKeyboard();
  renderProgressionStrip();
  syncChordButtons();
  updateLooperUI();
  bindEvents();
  initMidi();
  startOledOscilloscope();

  updateReadout(T.buildChord({ chordRootPc: 0, rootMidi: getMidiMin(), baseQuality: 'major', romanBase: 'I', keyRootPc: 0, scaleId: 'major' }));
})();
