(function () {
  'use strict';

  const T = window.Theory;
  const Audio = window.AudioEngine;
  const Midi = window.MidiBridge;

  // =========================================================
  // APPLICATION STATE (V1.3)
  // =========================================================
  const state = {
    cofIndex: 0,                // Index in CIRCLE_OF_FIFTHS (0 = C)
    rootPc: 0,                  // C
    scaleBase: 'major',         // 'major' | 'minor'
    pentatonic: false,
    keyLock: true,
    chordGuide: true,           // Top-bar toggle for Diatonic Chord Root Guide
    whiteKeyMap: false,
    baseOctave: 3,              // 1 (C1–B2) .. 5 (C5–B6)
    tone: 'rhodes',             // 'rhodes' | 'sine' | 'pluck' | 'pad'

    chords: {
      major: false,
      minor: false,
      dim: false,
      seventh: false,
      ninth: false,
      sus4: false,
    },
    inversion: 0,               // 0 = Root, 1 = 1st Inv, 2 = 2nd Inv
    playStyle: 'block',         // 'block' | 'strum' | 'arp'
    bpm: 96,                    // 30–200
    meter: 4,

    // Unified master beat clock (keeps Drum Beat & Progression Loop tightly synced!)
    clockTimer: null,
    beatCounter: 0,
    metroRunning: false,
    loopProgression: false,
    loopWaitingForDownbeat: false,

    progression: [0, 4, 5, 3],
    activeSlot: null,
    loopSlotCursor: 0,

    // Held notes & two-tier LED state
    activeHolds: new Map(),     // tag -> array of sounded MIDI notes
    litByTag: new Map(),        // tag -> Map(midi -> role) [BRIGHT]
    dimByTag: new Map(),        // tag -> Map(pc -> role)   [EXTRA DIM]

    // Circle of Fifths popup timer inside output screen
    cofPopupTimer: null,
  };

  // 24 keys (offsets 0..23: 14 white keys)
  const WHITE_OFFSETS = [];
  for (let o = 0; o <= 23; o++) {
    if (!T.isBlackOffset(o)) WHITE_OFFSETS.push(o);
  }

  // DOM Cache
  const el = {
    chordGuideBtn: document.getElementById('chordGuideBtn'),
    chordGuideState: document.getElementById('chordGuideState'),
    keyLockBtn: document.getElementById('keyLockBtn'),
    keyLockState: document.getElementById('keyLockState'),
    whiteKeyMapBtn: document.getElementById('whiteKeyMapBtn'),
    whiteKeyMapState: document.getElementById('whiteKeyMapState'),
    midiStatus: document.getElementById('midiStatus'),
    midiStatusText: document.getElementById('midiStatusText'),
    volumeSlider: document.getElementById('volumeSlider'),

    scaleDial: document.getElementById('scaleDial'),
    dialIndicator: document.getElementById('dialIndicator'),
    pentaToggleBtn: document.getElementById('pentaToggleBtn'),

    oledContent: document.getElementById('oledContent'),
    readoutName: document.getElementById('readoutName'),
    readoutRoman: document.getElementById('readoutRoman'),
    readoutNashville: document.getElementById('readoutNashville'),
    readoutFormula: document.getElementById('readoutFormula'),

    cofPopup: document.getElementById('cofPopup'),
    cofPopupSvg: document.getElementById('cofPopupSvg'),
    cofPopupKey: document.getElementById('cofPopupKey'),
    cofPopupScale: document.getElementById('cofPopupScale'),

    progressionSlots: document.getElementById('progressionSlots'),
    progResetBtn: document.getElementById('progResetBtn'),
    progLoopBtn: document.getElementById('progLoopBtn'),

    beatDots: document.getElementById('beatDots'),
    metroToggleBtn: document.getElementById('metroToggleBtn'),
    metroIcon: document.getElementById('metroIcon'),
    metroBtnLabel: document.getElementById('metroBtnLabel'),
    bpmSlider: document.getElementById('bpmSlider'),
    bpmValue: document.getElementById('bpmValue'),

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
  function getMidiMin() {
    return (state.baseOctave + 1) * 12; // C3 = 48
  }

  function hasAnyChordSelected() {
    const c = state.chords;
    return c.major || c.minor || c.dim || c.seventh || c.ninth || c.sus4;
  }

  function isAnyNotePlaying() {
    return state.litByTag.size > 0;
  }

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

    if (isBlack) {
      return { offset, midi: null, pc: null, isBlack: true, inScale: false, degIdx: -1, disabled: true };
    }

    const whiteIdx = WHITE_OFFSETS.indexOf(offset);
    const sc = T.getScaleDef(state.scaleBase, state.pentatonic);
    const len = sc.intervals.length;
    const octShift = Math.floor(whiteIdx / len);
    const degIdx = whiteIdx % len;
    const midi = midiMin + state.rootPc + octShift * 12 + sc.intervals[degIdx];
    const pc = T.mod12(midi);
    return { offset, midi, pc, isBlack: false, inScale: true, degIdx, disabled: false };
  }

  function getDefaultProgression() {
    if (state.pentatonic) return [0, 3, 4, 2];
    return [0, 4, 5, 3];
  }

  function getAllLitRoleMap() {
    const map = new Map();
    for (const [, roleMap] of state.litByTag) {
      for (const [midi, role] of roleMap) map.set(midi, role);
    }
    return map;
  }

  function getAllDimPcRoleMap() {
    const map = new Map();
    for (const [, pcMap] of state.dimByTag) {
      for (const [pc, role] of pcMap) {
        if (!map.has(pc)) map.set(pc, role);
      }
    }
    return map;
  }

  function updateOctaveRangeUI() {
    el.octRangeBadge.textContent = `C${state.baseOctave}–B${state.baseOctave + 1}`;
    el.octDownBtn.disabled = state.baseOctave <= 1;
    el.octUpBtn.disabled = state.baseOctave >= 5;
  }

  // =========================================================
  // UNLABELED ROTARY DIAL + TEMPORARY CoF POPUP ON OUTPUT SCREEN
  // =========================================================
  function polarToXY(cx, cy, r, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function arcWedgePath(cx, cy, rOuter, rInner, startAngle, endAngle) {
    const p1 = polarToXY(cx, cy, rOuter, startAngle);
    const p2 = polarToXY(cx, cy, rOuter, endAngle);
    const p3 = polarToXY(cx, cy, rInner, endAngle);
    const p4 = polarToXY(cx, cy, rInner, startAngle);
    return [
      `M ${p1.x} ${p1.y}`,
      `A ${rOuter} ${rOuter} 0 0 1 ${p2.x} ${p2.y}`,
      `L ${p3.x} ${p3.y}`,
      `A ${rInner} ${rInner} 0 0 0 ${p4.x} ${p4.y}`,
      'Z',
    ].join(' ');
  }

  function renderCofPopup() {
    const svgNS = 'http://www.w3.org/2000/svg';
    el.cofPopupSvg.innerHTML = '';

    T.CIRCLE_OF_FIFTHS.forEach((entry, idx) => {
      const start = idx * 30 - 15;
      const end = start + 30;
      const mid = idx * 30;

      const isActive = idx === state.cofIndex;
      const dist = Math.min((idx - state.cofIndex + 12) % 12, (state.cofIndex - idx + 12) % 12);

      const g = document.createElementNS(svgNS, 'g');
      g.classList.add('cof-wedge');
      if (isActive) g.classList.add('active');
      if (dist === 1) g.classList.add('neighbor');

      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', arcWedgePath(110, 110, 106, 56, start, end));
      g.appendChild(path);

      const lp = polarToXY(110, 110, 81, mid);
      const text = document.createElementNS(svgNS, 'text');
      text.setAttribute('x', lp.x);
      text.setAttribute('y', lp.y);
      text.textContent = entry.label.replace('♯', '#').replace('♭', 'b').split('/')[0];
      g.appendChild(text);

      el.cofPopupSvg.appendChild(g);
    });

    const keyEntry = T.CIRCLE_OF_FIFTHS[state.cofIndex];
    el.cofPopupKey.textContent = keyEntry.label.split('/')[0];
    el.cofPopupScale.textContent = state.pentatonic
      ? `${state.scaleBase === 'minor' ? 'm' : 'M'}5`
      : state.scaleBase === 'minor'
      ? 'min'
      : 'Maj';
  }

  function showCofPopupTemporarily() {
    renderCofPopup();
    el.cofPopup.classList.remove('hidden');
    el.cofPopup.setAttribute('aria-hidden', 'false');
    if (state.cofPopupTimer) clearTimeout(state.cofPopupTimer);
    state.cofPopupTimer = setTimeout(() => {
      el.cofPopup.classList.add('hidden');
      el.cofPopup.setAttribute('aria-hidden', 'true');
    }, 1350);
  }

  function updateDialAngle() {
    el.dialIndicator.style.transform = `rotate(${state.cofIndex * 30}deg)`;
  }

  function stepDial(delta) {
    Audio.ensureContext();
    state.cofIndex = (state.cofIndex + delta + 12) % 12;
    state.rootPc = T.CIRCLE_OF_FIFTHS[state.cofIndex].pc;
    updateDialAngle();
    renderProgressionRibbon();
    updateKeyboardUI();
    showCofPopupTemporarily();
  }

  function setScale(scaleBase, pentatonic) {
    state.scaleBase = scaleBase;
    state.pentatonic = pentatonic;
    const maxLen = T.getScaleDef(state.scaleBase, state.pentatonic).intervals.length;
    state.progression = state.progression.map((d) => (d >= maxLen ? d % maxLen : d));

    document.querySelectorAll('.compact-seg').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.scale === state.scaleBase);
    });
    el.pentaToggleBtn.classList.toggle('active', state.pentatonic);
    el.pentaToggleBtn.setAttribute('aria-pressed', String(state.pentatonic));

    renderProgressionRibbon();
    updateKeyboardUI();
  }

  // =========================================================
  // BUILD 24-KEY HARDWARE KEYBOARD (Mathematically centered black keys)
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

    // 14 equal-width white keys => seam between white key i and i+1 is EXACTLY (i+1) * (100 / 14)%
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
      try {
        btn.setPointerCapture(e.pointerId);
      } catch (_) {}
      pressSlot(offset, tag, 0.86);
    });
    const release = () => releaseTag(tag);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('pointerleave', (e) => {
      if (e.buttons === 0) release();
    });
  }

  function updateKeyboardUI() {
    const litRoles = getAllLitRoleMap();
    const dimPcRoles = getAllDimPcRoleMap();

    // Diatonic Chord Root Guide: active ONLY when toggled ON, a chord type is selected, and NO chord/key is playing!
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
      btn.classList.toggle('out-of-key', !info.inScale);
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
        nashvilleBase: info.degIdx >= 0 ? T.getScaleDef(state.scaleBase, state.pentatonic).nashville[info.degIdx] : '',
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
      renderProgressionRibbon();
      updateReadout(chord);

      if (state.playStyle === 'block') {
        state.litByTag.set(tag, roleByMidi);
        updateKeyboardUI();
        Audio.triggerAttack(midis, { tag, style: 'block', velocity });
      } else if (state.playStyle === 'strum') {
        state.litByTag.set(tag, new Map());
        updateKeyboardUI();
        Audio.triggerAttack(midis, {
          tag,
          style: 'strum',
          velocity,
          onNote: (m) => {
            const rm = state.litByTag.get(tag);
            if (rm) {
              rm.set(m, roleByMidi.get(m) || 'root');
              updateKeyboardUI();
            }
          },
        });
      } else {
        state.litByTag.set(tag, new Map());
        updateKeyboardUI();
        Audio.triggerAttack(midis, {
          tag,
          style: 'arp',
          velocity,
          bpm: state.bpm,
          onNote: (m) => {
            state.litByTag.set(tag, new Map([[m, roleByMidi.get(m) || 'root']]));
            updateKeyboardUI();
          },
          onNoteOff: () => {
            state.litByTag.set(tag, new Map());
            updateKeyboardUI();
          },
        });
      }
      return;
    }

    // Single-note / free-play mode (strictly harmonic colors & symbols!)
    state.activeHolds.set(tag, [info.midi]);
    Audio.triggerAttack([info.midi], { tag, style: 'block', velocity });

    const allHeldMidis = [];
    for (const [, list] of state.activeHolds) allHeldMidis.push(...list);
    const analysis = T.analyzeActiveNotes(allHeldMidis, state.rootPc, state.scaleBase, state.pentatonic);

    if (analysis) {
      // Assign every held key its exact harmonic role/color/symbol
      const roleMap = new Map(analysis.notes.map((n) => [n.midi, n.role]));
      state.litByTag.set('__analysis', roleMap);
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

    const allHeldMidis = [];
    for (const [, list] of state.activeHolds) allHeldMidis.push(...list);
    const analysis = T.analyzeActiveNotes(allHeldMidis, state.rootPc, state.scaleBase, state.pentatonic);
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

    // Re-analyze any still-held single/interval notes cleanly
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

  // =========================================================
  // OUTPUT SCREEN READOUT (no redundant line, no "Single Note", no #)
  // =========================================================
  function updateReadout(chord) {
    if (!chord) return;
    el.readoutName.textContent = chord.name;
    el.readoutRoman.textContent = chord.roman || '—';
    el.readoutNashville.textContent = chord.nashville ? String(chord.nashville).replace(/^#/, '') : '—';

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
    el.inversionBtn.classList.toggle('shifted', state.inversion > 0);
    el.invDots.querySelectorAll('i').forEach((dot, i) => {
      dot.classList.toggle('active', i === state.inversion);
    });
    updateKeyboardUI();
  }

  // =========================================================
  // 4-SLOT PROGRESSION
  // =========================================================
  function renderProgressionRibbon() {
    const sc = T.getScaleDef(state.scaleBase, state.pentatonic);
    el.progressionSlots.innerHTML = '';

    state.progression.forEach((degIdx, slotIdx) => {
      const info = T.getDiatonicChordInfo(state.rootPc, state.scaleBase, state.pentatonic, degIdx);
      const chord = T.buildChord({
        chordRootPc: info.chordRootPc,
        rootMidi: getMidiMin() + info.chordRootPc,
        baseQuality: info.quality,
        romanBase: info.roman,
        nashvilleBase: info.nashville,
        keyRootPc: state.rootPc,
        scaleBase: state.scaleBase,
        pentatonicOn: state.pentatonic,
        degreeIdx: info.degreeIdx,
        selectedChords: {},
        useExplicitChords: false,
        inversion: 0,
        baseMidiMin: getMidiMin(),
      });

      const slot = document.createElement('div');
      slot.className = 'prog-slot' + (state.activeSlot === slotIdx ? ' active' : '');
      slot.setAttribute('role', 'listitem');

      const top = document.createElement('div');
      top.className = 'prog-slot-top';
      top.innerHTML = `<span class="prog-roman">${info.roman}</span><span class="prog-chord">${chord.name}</span>`;
      slot.appendChild(top);

      const select = document.createElement('select');
      select.className = 'prog-select';
      sc.intervals.forEach((_, optDeg) => {
        const optInfo = T.getDiatonicChordInfo(state.rootPc, state.scaleBase, state.pentatonic, optDeg);
        const opt = document.createElement('option');
        opt.value = String(optDeg);
        const qStr = optInfo.quality === 'minor' ? 'm' : optInfo.quality === 'dim' ? '°' : '';
        opt.textContent = `${optInfo.roman} (${T.getNoteName(optInfo.chordRootPc, state.rootPc)}${qStr})`;
        if (optDeg === degIdx) opt.selected = true;
        select.appendChild(opt);
      });
      select.addEventListener('click', (e) => e.stopPropagation());
      select.addEventListener('pointerdown', (e) => e.stopPropagation());
      select.addEventListener('change', (e) => {
        state.progression[slotIdx] = Number(e.target.value);
        renderProgressionRibbon();
      });
      slot.appendChild(select);

      const slotTag = `prog:${slotIdx}`;
      slot.addEventListener('pointerdown', (e) => {
        if (e.target.tagName === 'SELECT') return;
        e.preventDefault();
        try {
          slot.setPointerCapture(e.pointerId);
        } catch (_) {}
        triggerProgressionSlotHold(slotIdx, slotTag);
      });
      const rel = () => releaseTag(slotTag);
      slot.addEventListener('pointerup', rel);
      slot.addEventListener('pointercancel', rel);
      slot.addEventListener('pointerleave', (e) => {
        if (e.buttons === 0) rel();
      });

      el.progressionSlots.appendChild(slot);
    });
  }

  function buildProgressionSlotChord(slotIdx) {
    const info = T.getDiatonicChordInfo(state.rootPc, state.scaleBase, state.pentatonic, state.progression[slotIdx]);
    return T.buildChord({
      chordRootPc: info.chordRootPc,
      rootMidi: getMidiMin() + info.chordRootPc,
      baseQuality: info.quality,
      romanBase: info.roman,
      nashvilleBase: info.nashville,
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

    renderProgressionRibbon();
    updateReadout(chord);
    state.dimByTag.set(tag, chord.chordPcRoles);

    if (state.playStyle === 'arp') {
      state.litByTag.set(tag, new Map());
      updateKeyboardUI();
      Audio.triggerAttack(midis, {
        tag,
        style: 'arp',
        velocity: 0.8,
        bpm: state.bpm,
        onNote: (m) => {
          state.litByTag.set(tag, new Map([[m, roleMap.get(m) || 'root']]));
          updateKeyboardUI();
        },
        onNoteOff: () => {
          state.litByTag.set(tag, new Map());
          updateKeyboardUI();
        },
      });
    } else {
      state.litByTag.set(tag, roleMap);
      updateKeyboardUI();
      Audio.triggerAttack(midis, { tag, style: state.playStyle, velocity: 0.8 });
    }
  }

  // =========================================================
  // UNIFIED BEAT-SYNCED MASTER CLOCK (Drum Beat + Progression Loop)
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

    renderProgressionRibbon();
    updateReadout(chord);
    state.litByTag.set('loop', roleMap);
    state.dimByTag.set('loop', chord.chordPcRoles);
    updateKeyboardUI();

    Audio.triggerAttack(midis, {
      tag: 'loop',
      style: state.playStyle,
      velocity: 0.78,
      bpm: state.bpm,
      onNote: (m) => {
        if (state.playStyle === 'arp') {
          state.litByTag.set('loop', new Map([[m, roleMap.get(m) || 'root']]));
          updateKeyboardUI();
        }
      },
      onNoteOff: () => {
        if (state.playStyle === 'arp') {
          state.litByTag.set('loop', new Map());
          updateKeyboardUI();
        }
      },
    });
  }

  function onMasterBeat() {
    const beatInBar = state.beatCounter % state.meter;
    const isDownbeat = beatInBar === 0;

    if (state.metroRunning) {
      Audio.playMetronomeClick(isDownbeat);
      el.beatDots.querySelectorAll('.beat-dot').forEach((d, idx) => {
        d.classList.toggle('active', idx === beatInBar);
        d.classList.toggle('accent', idx === beatInBar && isDownbeat);
      });
    }

    if (state.loopProgression && isDownbeat) {
      state.loopWaitingForDownbeat = false;
      triggerLoopDownbeat();
    }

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
    // Locks straight to active clock if Progression Loop is already running!
    ensureClockRunning();
  }

  function stopMetronome() {
    // Coupling rule: stopping Drum Beat does NOT stop Progression Loop!
    state.metroRunning = false;
    el.metroToggleBtn.classList.remove('active');
    el.metroToggleBtn.setAttribute('aria-pressed', 'false');
    el.metroIcon.textContent = '▶';
    el.metroBtnLabel.textContent = 'Start';
    el.beatDots.querySelectorAll('.beat-dot').forEach((d) => {
      d.classList.remove('active', 'accent');
    });
    stopClockIfIdle();
  }

  function startProgressionLoop() {
    Audio.ensureContext();
    state.loopProgression = true;
    state.loopSlotCursor = 0;

    el.progLoopBtn.classList.add('active');
    el.progLoopBtn.setAttribute('aria-pressed', 'true');
    el.progLoopBtn.textContent = '■ Stop';

    if (state.clockTimer) {
      // Drum Beat is already running — lock onto its exact bar downbeat clock!
      state.loopWaitingForDownbeat = true;
    } else {
      // Start clock silently for the loop (does NOT start Drum Beat!)
      ensureClockRunning();
    }
  }

  function stopProgressionLoop({ stopMetro = true } = {}) {
    state.loopProgression = false;
    state.loopWaitingForDownbeat = false;

    // Immediate audio cutoff
    Audio.triggerRelease('loop', 0.03);
    Audio.clearScheduled();
    state.litByTag.delete('loop');
    state.dimByTag.delete('loop');
    state.activeSlot = null;
    renderProgressionRibbon();
    updateKeyboardUI();

    el.progLoopBtn.classList.remove('active');
    el.progLoopBtn.setAttribute('aria-pressed', 'false');
    el.progLoopBtn.textContent = '▸ Loop';

    // Coupling rule: stopping Progression Loop DOES stop Drum Beat if it is on.
    if (stopMetro && state.metroRunning) {
      stopMetronome();
    }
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
      el.chordGuideState.textContent = state.chordGuide ? 'ON' : 'OFF';
      updateKeyboardUI();
    });

    el.keyLockBtn.addEventListener('click', () => {
      state.keyLock = !state.keyLock;
      el.keyLockBtn.classList.toggle('active', state.keyLock);
      el.keyLockBtn.setAttribute('aria-pressed', String(state.keyLock));
      el.keyLockState.textContent = state.keyLock ? 'ON' : 'OFF';
      updateKeyboardUI();
    });

    el.whiteKeyMapBtn.addEventListener('click', () => {
      state.whiteKeyMap = !state.whiteKeyMap;
      el.whiteKeyMapBtn.classList.toggle('active', state.whiteKeyMap);
      el.whiteKeyMapBtn.setAttribute('aria-pressed', String(state.whiteKeyMap));
      el.whiteKeyMapState.textContent = state.whiteKeyMap ? 'ON' : 'OFF';
      Audio.panic();
      state.activeHolds.clear();
      state.litByTag.clear();
      state.dimByTag.clear();
      updateKeyboardUI();
    });

    el.volumeSlider.addEventListener('input', (e) => Audio.setVolume(parseFloat(e.target.value)));

    // Unlabeled rotary Scale dial (click = +1, shift-click / right-click = -1, scroll wheel = ±1)
    el.scaleDial.addEventListener('click', (e) => stepDial(e.shiftKey ? -1 : 1));
    el.scaleDial.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      stepDial(-1);
    });
    el.scaleDial.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        stepDial(e.deltaY > 0 ? 1 : -1);
      },
      { passive: false }
    );

    // Compact unlabeled M/m & Pentatonic switches
    document.querySelectorAll('.compact-seg').forEach((btn) => {
      btn.addEventListener('click', () => setScale(btn.dataset.scale, state.pentatonic));
    });
    el.pentaToggleBtn.addEventListener('click', () => setScale(state.scaleBase, !state.pentatonic));

    // Tone selector presets
    document.querySelectorAll('.tone-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tone = btn.dataset.tone;
        Audio.setTone(state.tone);
        document.querySelectorAll('.tone-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    // Octave Shift (- Oct / + Oct)
    el.octDownBtn.addEventListener('click', () => {
      if (state.baseOctave > 1) {
        state.baseOctave -= 1;
        Audio.panic();
        state.activeHolds.clear();
        state.litByTag.clear();
        state.dimByTag.clear();
        updateOctaveRangeUI();
        updateKeyboardUI();
      }
    });
    el.octUpBtn.addEventListener('click', () => {
      if (state.baseOctave < 5) {
        state.baseOctave += 1;
        Audio.panic();
        state.activeHolds.clear();
        state.litByTag.clear();
        state.dimByTag.clear();
        updateOctaveRangeUI();
        updateKeyboardUI();
      }
    });

    // Square CHORDS buttons (no auto-play!)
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
      renderProgressionRibbon();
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

    // Computer keyboard input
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
      state.activeHolds.clear();
      state.litByTag.clear();
      state.dimByTag.clear();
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
  renderProgressionRibbon();
  renderBeatDots();
  syncChordButtons();
  bindEvents();
  initMidi();

  updateReadout(T.buildChord({
    chordRootPc: 0,
    rootMidi: getMidiMin(),
    baseQuality: 'major',
    romanBase: 'I',
    nashvilleBase: '1',
    keyRootPc: 0,
    scaleBase: 'major',
  }));
})();
