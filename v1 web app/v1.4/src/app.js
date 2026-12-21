(function () {
  'use strict';

  const T = window.Theory;
  const Audio = window.AudioEngine;
  const Midi = window.MidiBridge;

  // =========================================================
  // APPLICATION STATE (V1.4)
  // =========================================================
  const state = {
    cofIndex: 0,
    rootPc: 0,
    scaleBase: 'major',
    pentatonic: false,
    keyLock: true,
    chordGuide: true,
    whiteKeyMap: false,
    baseOctave: 3,              // C3–B4
    tone: 'rhodes',
    drumStyle: 'metronome',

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

    progression: [0, 4, 5, 3],
    activeSlot: null,

    activeHolds: new Map(),
    litByTag: new Map(),
    dimByTag: new Map(),

    cofPopupTimer: null,
    progPopupTimer: null,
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

    scaleDial: document.getElementById('scaleDial'),
    dialIndicator: document.getElementById('dialIndicator'),
    pentaToggleBtn: document.getElementById('pentaToggleBtn'),

    readoutName: document.getElementById('readoutName'),
    readoutRoman: document.getElementById('readoutRoman'),
    readoutFormula: document.getElementById('readoutFormula'),

    cofPopup: document.getElementById('cofPopup'),
    cofPopupSvg: document.getElementById('cofPopupSvg'),
    cofPopupKey: document.getElementById('cofPopupKey'),
    cofPopupScale: document.getElementById('cofPopupScale'),

    progPopup: document.getElementById('progPopup'),
    progressionDials: document.getElementById('progressionDials'),
    progResetBtn: document.getElementById('progResetBtn'),
    progLoopBtn: document.getElementById('progLoopBtn'),

    beatDots: document.getElementById('beatDots'),
    metroToggleBtn: document.getElementById('metroToggleBtn'),
    metroIcon: document.getElementById('metroIcon'),
    metroBtnLabel: document.getElementById('metroBtnLabel'),
    bpmSlider: document.getElementById('bpmSlider'),
    bpmValue: document.getElementById('bpmValue'),
    drumStyleSelect: document.getElementById('drumStyleSelect'),
    toneSelect: document.getElementById('toneSelect'),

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
  function hasAnyChordSelected() {
    const c = state.chords;
    return c.major || c.minor || c.dim || c.seventh || c.ninth || c.sus4;
  }
  function isAnyNotePlaying() { return state.litByTag.size > 0; }

  function getSlotSoundingInfo(offset) {
    const midiMin = getMidiMin();
    const isBlack = T.isBlackOffset(offset);
    if (!state.whiteKeyMap) {
      const midi = midiMin + offset;
      const pc = T.mod12(midi);
      const scalePcs = T.getScalePitchClasses(state.rootPc, state.scaleBase, state.pentatonic);
      const inScale = scalePcs.includes(pc);
      const degIdx = T.getScaleDegreeIndex(pc, state.rootPc, state.scaleBase, state.pentatonic);
      return { offset, midi, pc, isBlack, inScale, degIdx, disabled: state.keyLock && !inScale };
    }
    if (isBlack) return { offset, midi: null, pc: null, isBlack: true, inScale: false, degIdx: -1, disabled: true };
    const whiteIdx = WHITE_OFFSETS.indexOf(offset);
    const sc = T.getScaleDef(state.scaleBase, state.pentatonic);
    const len = sc.intervals.length;
    const octShift = Math.floor(whiteIdx / len);
    const degIdx = whiteIdx % len;
    const midi = midiMin + state.rootPc + octShift * 12 + sc.intervals[degIdx];
    return { offset, midi, pc: T.mod12(midi), isBlack: false, inScale: true, degIdx, disabled: false };
  }

  function getDefaultProgression() { return state.pentatonic ? [0, 3, 4, 2] : [0, 4, 5, 3]; }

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

  // Reusable click-and-drag rotary knob helper (NO click-to-cycle!)
  function attachDragDial(element, { getValue, setValue, stepCount, pxPerStep = 18, onStart, onEnd }) {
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
      const dy = startY - e.clientY; // drag UP => clockwise (+steps)
      const deltaSteps = Math.round(dy / pxPerStep);
      const next = ((startVal + deltaSteps) % stepCount + stepCount) % stepCount;
      if (next !== getValue()) setValue(next);
    });

    const stop = () => {
      if (!dragging) return;
      dragging = false;
      if (onEnd) onEnd();
    };
    element.addEventListener('pointerup', stop);
    element.addEventListener('pointercancel', stop);
  }

  // =========================================================
  // SCALE ROTARY DIAL + CoF POPUP
  // =========================================================
  function polarToXY(cx, cy, r, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }
  function arcWedgePath(cx, cy, rOuter, rInner, s, e) {
    const p1 = polarToXY(cx, cy, rOuter, s), p2 = polarToXY(cx, cy, rOuter, e);
    const p3 = polarToXY(cx, cy, rInner, e), p4 = polarToXY(cx, cy, rInner, s);
    return `M ${p1.x} ${p1.y} A ${rOuter} ${rOuter} 0 0 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${rInner} ${rInner} 0 0 0 ${p4.x} ${p4.y} Z`;
  }

  function renderCofPopup() {
    const svgNS = 'http://www.w3.org/2000/svg';
    el.cofPopupSvg.innerHTML = '';
    T.CIRCLE_OF_FIFTHS.forEach((entry, idx) => {
      const start = idx * 30 - 15, end = start + 30, mid = idx * 30;
      const g = document.createElementNS(svgNS, 'g');
      g.classList.add('cof-wedge');
      if (idx === state.cofIndex) g.classList.add('active');
      if (Math.min((idx - state.cofIndex + 12) % 12, (state.cofIndex - idx + 12) % 12) === 1) g.classList.add('neighbor');
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', arcWedgePath(110, 110, 106, 56, start, end));
      g.appendChild(path);
      const lp = polarToXY(110, 110, 81, mid);
      const text = document.createElementNS(svgNS, 'text');
      text.setAttribute('x', lp.x); text.setAttribute('y', lp.y);
      text.textContent = entry.label.replace('♯', '#').replace('♭', 'b').split('/')[0];
      g.appendChild(text);
      el.cofPopupSvg.appendChild(g);
    });
    el.cofPopupKey.textContent = T.CIRCLE_OF_FIFTHS[state.cofIndex].label.split('/')[0];
    el.cofPopupScale.textContent = state.pentatonic ? `${state.scaleBase === 'minor' ? 'm' : 'M'}5` : state.scaleBase === 'minor' ? 'min' : 'Maj';
  }

  function showCofPopup() {
    el.progPopup.classList.add('hidden');
    renderCofPopup();
    el.cofPopup.classList.remove('hidden');
    el.cofPopup.setAttribute('aria-hidden', 'false');
    if (state.cofPopupTimer) clearTimeout(state.cofPopupTimer);
    state.cofPopupTimer = setTimeout(() => {
      el.cofPopup.classList.add('hidden');
      el.cofPopup.setAttribute('aria-hidden', 'true');
    }, 1150);
  }

  function updateDialAngle() {
    el.dialIndicator.style.transform = `rotate(${state.cofIndex * 30}deg)`;
  }

  function setScaleKeyIndex(nextIdx) {
    Audio.ensureContext();
    state.cofIndex = ((nextIdx % 12) + 12) % 12;
    state.rootPc = T.CIRCLE_OF_FIFTHS[state.cofIndex].pc;
    updateDialAngle();
    renderProgressionDials();
    updateKeyboardUI();
    showCofPopup();
  }

  function setScale(scaleBase, pentatonic) {
    state.scaleBase = scaleBase;
    state.pentatonic = pentatonic;
    const maxLen = T.getScaleDef(state.scaleBase, state.pentatonic).intervals.length;
    state.progression = state.progression.map((d) => (d >= maxLen ? d % maxLen : d));
    document.querySelectorAll('.compact-seg').forEach((btn) => btn.classList.toggle('active', btn.dataset.scale === state.scaleBase));
    el.pentaToggleBtn.classList.toggle('active', state.pentatonic);
    el.pentaToggleBtn.setAttribute('aria-pressed', String(state.pentatonic));
    renderProgressionDials();
    updateKeyboardUI();
  }

  // =========================================================
  // 4 PROGRESSION ROTARY DIALS + POPUP ABOVE DIALS
  // =========================================================
  function showProgPopup(activeSlotIdx) {
    el.cofPopup.classList.add('hidden');
    const slots = el.progPopup.querySelectorAll('.prog-popup-slot');
    state.progression.forEach((degIdx, slotIdx) => {
      const info = T.getDiatonicChordInfo(state.rootPc, state.scaleBase, state.pentatonic, degIdx);
      const chord = T.buildChord({
        chordRootPc: info.chordRootPc,
        rootMidi: getMidiMin() + info.chordRootPc,
        baseQuality: info.quality,
        romanBase: info.roman,
        keyRootPc: state.rootPc,
        scaleBase: state.scaleBase,
        pentatonicOn: state.pentatonic,
        degreeIdx: info.degreeIdx,
        useExplicitChords: false,
      });
      const node = slots[slotIdx];
      if (!node) return;
      node.classList.toggle('active', slotIdx === activeSlotIdx);
      node.innerHTML = `<span class="prog-popup-roman">${info.roman}</span><span class="prog-popup-name">${chord.name}</span>`;
    });

    el.progPopup.classList.remove('hidden');
    el.progPopup.setAttribute('aria-hidden', 'false');
    if (state.progPopupTimer) clearTimeout(state.progPopupTimer);
    state.progPopupTimer = setTimeout(() => {
      el.progPopup.classList.add('hidden');
      el.progPopup.setAttribute('aria-hidden', 'true');
    }, 1150);
  }

  function renderProgressionDials() {
    const sc = T.getScaleDef(state.scaleBase, state.pentatonic);
    const stepCount = sc.intervals.length;
    el.progressionDials.innerHTML = '';

    state.progression.forEach((degIdx, slotIdx) => {
      const info = T.getDiatonicChordInfo(state.rootPc, state.scaleBase, state.pentatonic, degIdx);
      const angle = (degIdx / stepCount) * 300 - 150; // smooth sweep across knob arc

      const cell = document.createElement('div');
      cell.className = 'prog-dial-cell' + (state.activeSlot === slotIdx ? ' active' : '');

      const dial = document.createElement('div');
      dial.className = 'rotary-dial small';
      dial.setAttribute('role', 'slider');
      dial.setAttribute('aria-label', `Progression slot ${slotIdx + 1} dial`);
      dial.title = 'Drag up/down to pick chord';

      const cap = document.createElement('span');
      cap.className = 'dial-cap';
      const ind = document.createElement('span');
      ind.className = 'dial-indicator';
      ind.style.transform = `rotate(${angle}deg)`;
      cap.appendChild(ind);
      dial.appendChild(cap);

      attachDragDial(dial, {
        getValue: () => state.progression[slotIdx],
        setValue: (nextDeg) => {
          state.progression[slotIdx] = nextDeg;
          const nextInfo = T.getDiatonicChordInfo(state.rootPc, state.scaleBase, state.pentatonic, nextDeg);
          ind.style.transform = `rotate(${(nextDeg / stepCount) * 300 - 150}deg)`;
          label.textContent = nextInfo.roman;
          showProgPopup(slotIdx);
        },
        stepCount,
        pxPerStep: 18,
        onStart: () => showProgPopup(slotIdx),
      });

      const label = document.createElement('span');
      label.className = 'prog-dial-label';
      label.textContent = info.roman;
      label.title = 'Hold to audition chord';

      const slotTag = `prog:${slotIdx}`;
      label.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        try { label.setPointerCapture(e.pointerId); } catch (_) {}
        triggerProgressionSlotHold(slotIdx, slotTag);
      });
      const rel = () => releaseTag(slotTag);
      label.addEventListener('pointerup', rel);
      label.addEventListener('pointercancel', rel);
      label.addEventListener('pointerleave', (e) => { if (e.buttons === 0) rel(); });

      cell.appendChild(dial);
      cell.appendChild(label);
      el.progressionDials.appendChild(cell);
    });
  }

  function buildProgressionSlotChord(slotIdx) {
    const info = T.getDiatonicChordInfo(state.rootPc, state.scaleBase, state.pentatonic, state.progression[slotIdx]);
    return T.buildChord({
      chordRootPc: info.chordRootPc,
      rootMidi: getMidiMin() + info.chordRootPc,
      baseQuality: info.quality,
      romanBase: info.roman,
      keyRootPc: state.rootPc,
      scaleBase: state.scaleBase,
      pentatonicOn: state.pentatonic,
      degreeIdx: info.degreeIdx,
      selectedChords: state.chords,
      useExplicitChords: false,
      inversion: state.inversion,
      baseMidiMin: getMidiMin(),
    });
  }

  function triggerProgressionSlotHold(slotIdx, tag) {
    Audio.ensureContext();
    state.activeSlot = slotIdx;
    const chord = buildProgressionSlotChord(slotIdx);
    const midis = chord.notes.map((n) => n.midi);
    const roleMap = new Map(chord.notes.map((n) => [n.midi, n.role]));

    renderProgressionDials();
    updateReadout(chord);
    state.dimByTag.set(tag, chord.chordPcRoles);

    if (state.playStyle === 'arp') {
      state.litByTag.set(tag, new Map());
      updateKeyboardUI();
      Audio.triggerAttack(midis, {
        tag, style: 'arp', velocity: 0.8, bpm: state.bpm,
        onNote: (m) => { state.litByTag.set(tag, new Map([[m, roleMap.get(m) || 'root']])); updateKeyboardUI(); },
        onNoteOff: () => { state.litByTag.set(tag, new Map()); updateKeyboardUI(); },
      });
    } else {
      state.litByTag.set(tag, roleMap);
      updateKeyboardUI();
      Audio.triggerAttack(midis, { tag, style: state.playStyle, velocity: 0.8 });
    }
  }

  // =========================================================
  // 24-KEY HARDWARE KEYBOARD (100% opaque, white accidentals)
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

    const totalWhites = WHITE_OFFSETS.length; // 14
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
    const showGuide = state.chordGuide && hasAnyChordSelected() && !isAnyNotePlaying();
    const guideRoots = showGuide
      ? T.getValidDiatonicRoots(state.rootPc, state.scaleBase, state.pentatonic, state.chords)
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
  // PRESS / HOLD / RELEASE ENGINE
  // =========================================================
  function pressSlot(offset, tag, velocity = 0.85) {
    Audio.ensureContext();
    const info = getSlotSoundingInfo(offset);
    if (info.midi === null || info.disabled) return;

    if (hasAnyChordSelected()) {
      const chord = T.buildChord({
        chordRootPc: info.pc,
        rootMidi: info.midi,
        baseQuality: state.chords.dim ? 'dim' : state.chords.minor ? 'minor' : state.chords.sus4 ? 'sus4' : 'major',
        romanBase: info.degIdx >= 0 ? T.getScaleDef(state.scaleBase, state.pentatonic).romans[info.degIdx] : '',
        keyRootPc: state.rootPc,
        scaleBase: state.scaleBase,
        pentatonicOn: state.pentatonic,
        degreeIdx: info.degIdx >= 0 ? info.degIdx : null,
        selectedChords: state.chords,
        useExplicitChords: true,
        inversion: state.inversion,
        baseMidiMin: getMidiMin(),
      });

      const midis = chord.notes.map((n) => n.midi);
      const roleByMidi = new Map(chord.notes.map((n) => [n.midi, n.role]));

      state.activeSlot = null;
      state.activeHolds.set(tag, midis);
      state.dimByTag.set(tag, chord.chordPcRoles);
      renderProgressionDials();
      updateReadout(chord);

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

    state.activeHolds.set(tag, [info.midi]);
    Audio.triggerAttack([info.midi], { tag, style: 'block', velocity });

    const allHeld = [];
    for (const [, list] of state.activeHolds) allHeld.push(...list);
    const analysis = T.analyzeActiveNotes(allHeld, state.rootPc, state.scaleBase, state.pentatonic);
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
    const scalePcs = T.getScalePitchClasses(state.rootPc, state.scaleBase, state.pentatonic);
    if (state.keyLock && !scalePcs.includes(pc)) return;

    state.activeHolds.set(tag, [midi]);
    Audio.triggerAttack([midi], { tag, style: 'block', velocity });

    const allHeld = [];
    for (const [, list] of state.activeHolds) allHeld.push(...list);
    const analysis = T.analyzeActiveNotes(allHeld, state.rootPc, state.scaleBase, state.pentatonic);
    if (analysis) {
      state.litByTag.set('__analysis', new Map(analysis.notes.map((n) => [n.midi, n.role])));
      if (analysis.chordPcRoles) state.dimByTag.set('__analysis', analysis.chordPcRoles);
      else state.dimByTag.delete('__analysis');
      updateReadout(analysis);
    }
    updateKeyboardUI();
  }

  function releaseTag(tag) {
    Audio.triggerRelease(tag, 0.22);
    state.activeHolds.delete(tag);
    state.litByTag.delete(tag);
    state.dimByTag.delete(tag);

    if (!hasAnyChordSelected()) {
      const remaining = [];
      for (const [, list] of state.activeHolds) remaining.push(...list);
      if (remaining.length > 0) {
        const analysis = T.analyzeActiveNotes(remaining, state.rootPc, state.scaleBase, state.pentatonic);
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

  // Roman numerals ONLY (no Nashville duplicate!)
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
    document.querySelectorAll('.chord-btn').forEach((btn) => {
      const k = btn.dataset.chord;
      const isOn = Boolean(state.chords[k]);
      btn.classList.toggle('active', isOn);
      btn.setAttribute('aria-pressed', String(isOn));
    });
    el.inversionLabel.textContent = ['Root', '1st Inv', '2nd Inv'][state.inversion];
    el.invDots.querySelectorAll('i').forEach((dot, i) => dot.classList.toggle('active', i === state.inversion));
    updateKeyboardUI();
  }

  // =========================================================
  // UNIFIED BEAT-SYNCED MASTER CLOCK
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

    renderProgressionDials();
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
    renderProgressionDials();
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
    // Top bar toggles (no ON/OFF text — pure LED glow!)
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
      Audio.panic();
      state.activeHolds.clear(); state.litByTag.clear(); state.dimByTag.clear();
      updateKeyboardUI();
    });

    el.volumeSlider.addEventListener('input', (e) => Audio.setVolume(parseFloat(e.target.value)));

    // Scale rotary dial: click-and-drag ONLY (no click-to-cycle!)
    attachDragDial(el.scaleDial, {
      getValue: () => state.cofIndex,
      setValue: (nextIdx) => setScaleKeyIndex(nextIdx),
      stepCount: 12,
      pxPerStep: 18,
      onStart: () => showCofPopup(),
    });

    document.querySelectorAll('.compact-seg').forEach((btn) => {
      btn.addEventListener('click', () => setScale(btn.dataset.scale, state.pentatonic));
    });
    el.pentaToggleBtn.addEventListener('click', () => setScale(state.scaleBase, !state.pentatonic));

    // Tone & Drum Style Dropdowns
    el.toneSelect.addEventListener('change', (e) => {
      state.tone = e.target.value;
      Audio.setTone(state.tone);
    });
    el.drumStyleSelect.addEventListener('change', (e) => {
      state.drumStyle = e.target.value;
      Audio.setDrumStyle(state.drumStyle);
    });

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

    document.querySelectorAll('.chord-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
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
      renderProgressionDials();
    });
    el.progLoopBtn.addEventListener('click', () => {
      if (state.loopProgression) stopProgressionLoop({ stopMetro: true });
      else startProgressionLoop();
    });

    el.metroToggleBtn.addEventListener('click', () => {
      if (state.metroRunning) stopMetronome();
      else startMetronome();
    });

    document.querySelectorAll('.meter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.meter = Number(btn.dataset.meter);
        state.beatCounter = 0;
        document.querySelectorAll('.meter-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderBeatDots();
      });
    });

    el.bpmSlider.addEventListener('input', (e) => {
      state.bpm = Number(e.target.value);
      el.bpmValue.textContent = String(state.bpm);
      rescheduleClock();
    });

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
  updateDialAngle();
  updateOctaveRangeUI();
  buildKeyboard();
  renderProgressionDials();
  renderBeatDots();
  syncChordButtons();
  bindEvents();
  initMidi();

  updateReadout(T.buildChord({
    chordRootPc: 0,
    rootMidi: getMidiMin(),
    baseQuality: 'major',
    romanBase: 'I',
    keyRootPc: 0,
    scaleBase: 'major',
  }));
})();
