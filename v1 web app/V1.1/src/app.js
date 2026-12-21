(function () {
  'use strict';

  const T = window.Theory;
  const Audio = window.AudioEngine;
  const Midi = window.MidiBridge;

  // =========================================================
  // APPLICATION STATE (v2)
  // =========================================================
  const state = {
    rootPc: 0,                  // C
    scaleBase: 'major',         // 'major' | 'minor'
    pentatonic: false,          // separate toggle for Major/Minor Pentatonic
    keyLock: true,
    whiteKeyMap: false,         // Transpose selected key onto white keys only
    mode: 'reveal',             // 'play' | 'reveal'
    baseOctave: 3,              // 1 (C1–C3) .. 5 (C5–C7); default 3 (C3–C5)

    // Explicit CHORDS selection. None selected => Single Note mode!
    chords: {
      major: false,
      minor: false,
      seventh: false,
      ninth: false,
      sus4: false,
    },
    inversion: 0,               // 0 = Root, 1 = 1st Inv, 2 = 2nd Inv
    playStyle: 'block',         // 'block' | 'strum' | 'arp'
    bpm: 96,
    meter: 4,
    metroRunning: false,
    metroTimer: null,
    currentBeat: 0,

    // 4-slot progression ribbon (degree indices; default I - V - vi - IV)
    progression: [0, 4, 5, 3],
    activeSlot: null,
    loopProgression: false,
    loopSlotCursor: 0,

    // Currently held key tags -> array of sounded MIDI notes
    activeHolds: new Map(),
    // Live lit key roles: midi -> role
    litByTag: new Map(),

    // Key-change diff highlight state
    diffAdded: new Set(),
    diffShared: new Set(),
    diffTimer: null,

    // Last chord spec (used when clicking Inversion while not holding a key)
    lastChordSpec: {
      chordRootPc: 0,
      baseQuality: 'major',
      romanBase: 'I',
      nashvilleBase: '1',
      degreeIdx: 0,
    },

    // Ear Check ("Hear & Find") micro-mode
    ear: {
      active: false,
      round: 0,
      type: 'tonic',            // 'tonic' | 'motif'
      targetMidis: [],
      targetPc: 0,
      progress: [],
      solved: false,
      completedRounds: 0,
    },
  };

  // White key offset positions within 0..24 (15 white keys)
  const WHITE_OFFSETS = [];
  for (let o = 0; o <= 24; o++) {
    if (!T.isBlackOffset(o)) WHITE_OFFSETS.push(o);
  }

  // DOM Cache
  const el = {
    chassis: document.getElementById('chassis'),
    audioLed: document.getElementById('audioLed'),
    subtitleRange: document.getElementById('subtitleRange'),
    keyLockBtn: document.getElementById('keyLockBtn'),
    keyLockState: document.getElementById('keyLockState'),
    whiteKeyMapBtn: document.getElementById('whiteKeyMapBtn'),
    whiteKeyMapState: document.getElementById('whiteKeyMapState'),
    midiStatus: document.getElementById('midiStatus'),
    midiStatusText: document.getElementById('midiStatusText'),
    volumeSlider: document.getElementById('volumeSlider'),

    cofSvg: document.getElementById('cofSvg'),
    cofCurrentKey: document.getElementById('cofCurrentKey'),
    cofCurrentScale: document.getElementById('cofCurrentScale'),
    keySigBadge: document.getElementById('keySigBadge'),
    pentaToggleBtn: document.getElementById('pentaToggleBtn'),
    keyDiffBanner: document.getElementById('keyDiffBanner'),

    whyPanel: document.getElementById('whyPanel'),
    readoutName: document.getElementById('readoutName'),
    readoutRoman: document.getElementById('readoutRoman'),
    readoutNashville: document.getElementById('readoutNashville'),
    readoutFormula: document.getElementById('readoutFormula'),
    readoutDelta: document.getElementById('readoutDelta'),

    progressionSlots: document.getElementById('progressionSlots'),
    progResetBtn: document.getElementById('progResetBtn'),
    progLoopBtn: document.getElementById('progLoopBtn'),

    beatDots: document.getElementById('beatDots'),
    metroToggleBtn: document.getElementById('metroToggleBtn'),
    metroBtnLabel: document.getElementById('metroBtnLabel'),
    bpmSlider: document.getElementById('bpmSlider'),
    bpmValue: document.getElementById('bpmValue'),

    earPanel: document.getElementById('earPanel'),
    earTag: document.getElementById('earTag'),
    earPrompt: document.getElementById('earPrompt'),
    earStartBtn: document.getElementById('earStartBtn'),
    earStartLabel: document.getElementById('earStartLabel'),
    earReplayBtn: document.getElementById('earReplayBtn'),
    earRevealBtn: document.getElementById('earRevealBtn'),
    earExitBtn: document.getElementById('earExitBtn'),

    chordModeHint: document.getElementById('chordModeHint'),
    inversionBtn: document.getElementById('inversionBtn'),
    inversionLabel: document.getElementById('inversionLabel'),
    invDots: document.getElementById('invDots'),

    octDownBtn: document.getElementById('octDownBtn'),
    octUpBtn: document.getElementById('octUpBtn'),
    octRangeBadge: document.getElementById('octRangeBadge'),
    mapStatusHint: document.getElementById('mapStatusHint'),
    keyboard: document.getElementById('keyboard'),
  };

  // Map physical slot offset (0..24) -> DOM button
  const slotElements = new Map();
  // Computer key -> physical slot offset (0..24)
  const kbdToOffset = new Map();
  const offsetToKbdLabel = new Map();
  T.KEY_BINDINGS.forEach((b) => {
    kbdToOffset.set(b.key, b.offset);
    offsetToKbdLabel.set(b.offset, b.label);
  });

  // =========================================================
  // HELPERS
  // =========================================================
  function wakeAudioLed() {
    Audio.ensureContext();
    el.audioLed.classList.add('on');
  }

  function getMidiMin() {
    return (state.baseOctave + 1) * 12; // C3 = 48
  }

  function getMidiMax() {
    return getMidiMin() + 24; // C5 = 72
  }

  function hasAnyChordSelected() {
    const c = state.chords;
    return c.major || c.minor || c.seventh || c.ninth || c.sus4;
  }

  /**
   * Map a physical key slot (offset 0..24) to its sounding MIDI note.
   * When White-Key Map is ON, white keys map sequentially through the
   * active scale starting at the key root; black keys are disabled.
   */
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

    // White-Key Map ON: black keys unused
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
      for (const [midi, role] of roleMap) {
        map.set(midi, role);
      }
    }
    return map;
  }

  function updateOctaveRangeUI() {
    const low = `C${state.baseOctave}`;
    const high = `C${state.baseOctave + 2}`;
    el.octRangeBadge.textContent = `${low}–${high}`;
    el.subtitleRange.textContent = `Two-Octave Theory Synthesizer · ${low}–${high}`;
    el.octDownBtn.disabled = state.baseOctave <= 1;
    el.octUpBtn.disabled = state.baseOctave >= 5;
  }

  function syncChordHint() {
    if (!hasAnyChordSelected()) {
      el.chordModeHint.textContent = 'Single Note';
      return;
    }
    const parts = [];
    if (state.chords.sus4) parts.push('sus4');
    else if (state.chords.minor) parts.push('m');
    else if (state.chords.major) parts.push('M');
    if (state.chords.seventh) parts.push('7');
    if (state.chords.ninth) parts.push('9');
    el.chordModeHint.textContent = `Chord: ${parts.join('+')}`;
  }

  // =========================================================
  // CIRCLE OF FIFTHS SVG (clean focus handling)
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
    const largeArc = endAngle - startAngle > 180 ? 1 : 0;
    return [
      `M ${p1.x} ${p1.y}`,
      `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
      `L ${p3.x} ${p3.y}`,
      `A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
      'Z',
    ].join(' ');
  }

  function renderCircleOfFifths() {
    const svgNS = 'http://www.w3.org/2000/svg';
    el.cofSvg.innerHTML = '';

    const cx = 120;
    const cy = 120;
    const step = 30;
    const activeIdx = T.CIRCLE_OF_FIFTHS.findIndex((k) => k.pc === state.rootPc);

    T.CIRCLE_OF_FIFTHS.forEach((entry, idx) => {
      const start = idx * step - step / 2;
      const end = start + step;
      const mid = idx * step;

      const isActive = idx === activeIdx;
      const dist = Math.min((idx - activeIdx + 12) % 12, (activeIdx - idx + 12) % 12);
      const isNeighbor = dist === 1;

      const g = document.createElementNS(svgNS, 'g');
      g.classList.add('cof-wedge');
      if (isActive) g.classList.add('active');
      if (isNeighbor) g.classList.add('neighbor');
      g.setAttribute('role', 'button');
      g.setAttribute('aria-label', `Select key ${entry.label}`);

      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', arcWedgePath(cx, cy, 114, 72, start, end));
      g.appendChild(path);

      const labelPos = polarToXY(cx, cy, 93, mid);
      const text = document.createElementNS(svgNS, 'text');
      text.setAttribute('x', labelPos.x);
      text.setAttribute('y', labelPos.y);
      text.textContent = entry.label.replace('♯', '#').replace('♭', 'b').split('/')[0];
      g.appendChild(text);

      g.addEventListener('pointerdown', (e) => e.preventDefault());
      g.addEventListener('click', () => changeKey(entry.pc, state.scaleBase, state.pentatonic));

      el.cofSvg.appendChild(g);

      // Inner relative minor ring
      const gi = document.createElementNS(svgNS, 'g');
      gi.classList.add('cof-inner-wedge');
      if (isActive) gi.classList.add('active');

      const ipath = document.createElementNS(svgNS, 'path');
      ipath.setAttribute('d', arcWedgePath(cx, cy, 70, 42, start, end));
      gi.appendChild(ipath);

      const iPos = polarToXY(cx, cy, 56, mid);
      const itext = document.createElementNS(svgNS, 'text');
      itext.classList.add('cof-inner-text');
      itext.setAttribute('x', iPos.x);
      itext.setAttribute('y', iPos.y);
      itext.textContent = entry.relMinor.replace('♯', '#').replace('♭', 'b');
      gi.appendChild(itext);

      el.cofSvg.appendChild(gi);
    });

    const keyEntry = T.getKeyEntry(state.rootPc);
    const scDef = T.getScaleDef(state.scaleBase, state.pentatonic);
    el.cofCurrentKey.textContent = keyEntry.label.split('/')[0];
    el.cofCurrentScale.textContent = state.pentatonic
      ? `${state.scaleBase === 'minor' ? 'Min' : 'Maj'} Penta`
      : scDef.name;
    el.keySigBadge.textContent = keyEntry.sharpsOrFlats;
  }

  function changeKey(nextRootPc, nextScaleBase, nextPenta) {
    wakeAudioLed();
    const prevRoot = state.rootPc;
    const prevScale = state.scaleBase;
    const prevPenta = state.pentatonic;
    if (prevRoot === nextRootPc && prevScale === nextScaleBase && prevPenta === nextPenta) return;

    const diff = T.computeScaleDiff(prevRoot, prevScale, prevPenta, nextRootPc, nextScaleBase, nextPenta);
    state.rootPc = nextRootPc;
    state.scaleBase = nextScaleBase;
    state.pentatonic = nextPenta;

    const maxLen = T.getScaleDef(state.scaleBase, state.pentatonic).intervals.length;
    state.progression = state.progression.map((d) => (d >= maxLen ? d % maxLen : d));

    state.diffAdded = new Set(diff.added);
    state.diffShared = new Set(diff.shared);
    if (state.diffTimer) clearTimeout(state.diffTimer);
    state.diffTimer = setTimeout(() => {
      state.diffAdded.clear();
      state.diffShared.clear();
      updateKeyboardUI();
    }, 1500);

    el.keyDiffBanner.textContent = diff.summary;
    el.keyDiffBanner.classList.add('flash');
    setTimeout(() => el.keyDiffBanner.classList.remove('flash'), 1200);

    document.querySelectorAll('.scale-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.scale === state.scaleBase);
    });
    el.pentaToggleBtn.classList.toggle('active', state.pentatonic);
    el.pentaToggleBtn.setAttribute('aria-pressed', String(state.pentatonic));

    renderCircleOfFifths();
    renderProgressionRibbon();

    // Update lastChordSpec for new key
    const degIdx = state.lastChordSpec.degreeIdx ?? 0;
    const info = T.getDiatonicChordInfo(state.rootPc, state.scaleBase, state.pentatonic, degIdx);
    state.lastChordSpec = {
      chordRootPc: info.chordRootPc,
      baseQuality: info.quality,
      romanBase: info.roman,
      nashvilleBase: info.nashville,
      degreeIdx: info.degreeIdx,
    };
    const previewChord = T.buildChord({
      ...state.lastChordSpec,
      keyRootPc: state.rootPc,
      scaleBase: state.scaleBase,
      pentatonicOn: state.pentatonic,
      selectedChords: state.chords,
      useExplicitChords: hasAnyChordSelected(),
      inversion: state.inversion,
      baseMidiMin: getMidiMin(),
      baseMidiMax: getMidiMax(),
    });
    updateReadout(previewChord);
    updateKeyboardUI();
  }

  // =========================================================
  // BUILD 25-KEY LINEAR KEYBOARD
  // =========================================================
  function buildKeyboard() {
    el.keyboard.innerHTML = '';
    slotElements.clear();

    // White keys
    WHITE_OFFSETS.forEach((offset) => {
      const btn = document.createElement('button');
      btn.className = 'key white';
      if (offset === 12) btn.classList.add('octave-split');
      btn.dataset.offset = String(offset);

      btn.innerHTML = `
        <span class="key-kbd-label">${offsetToKbdLabel.get(offset) || ''}</span>
        <span class="key-badge"></span>
        <span class="key-in-scale-dot"></span>
        <span class="key-note-label"></span>
        <span class="key-degree-label"></span>
      `;

      attachSlotPointerEvents(btn, offset);
      el.keyboard.appendChild(btn);
      slotElements.set(offset, btn);
    });

    // Black keys
    const totalWhites = WHITE_OFFSETS.length; // 15
    const whiteWidthPct = 100 / totalWhites;
    const blackWidthPct = whiteWidthPct * 0.62;

    for (let offset = 0; offset <= 24; offset++) {
      if (!T.isBlackOffset(offset)) continue;
      const leftWhiteIdx = WHITE_OFFSETS.indexOf(offset - 1);
      if (leftWhiteIdx < 0) continue;

      const btn = document.createElement('button');
      btn.className = 'key black';
      btn.dataset.offset = String(offset);
      btn.style.width = `${blackWidthPct}%`;
      btn.style.left = `calc(${(leftWhiteIdx + 1) * whiteWidthPct}% - ${blackWidthPct / 2}%)`;

      btn.innerHTML = `
        <span class="key-kbd-label">${offsetToKbdLabel.get(offset) || ''}</span>
        <span class="key-badge"></span>
        <span class="key-in-scale-dot"></span>
        <span class="key-note-label"></span>
        <span class="key-degree-label"></span>
      `;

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
      // Only release on leave if pointer isn't captured / button was released
      if (e.buttons === 0) release();
    });
  }

  function updateKeyboardUI() {
    const sc = T.getScaleDef(state.scaleBase, state.pentatonic);
    const hideLabels = state.ear.active && !state.ear.solved;
    const litRoles = getAllLitRoleMap();

    for (let offset = 0; offset <= 24; offset++) {
      const btn = slotElements.get(offset);
      if (!btn) continue;

      const info = getSlotSoundingInfo(offset);
      const isTonic = info.pc !== null && info.pc === state.rootPc;

      btn.classList.toggle('in-scale', info.inScale);
      btn.classList.toggle('out-of-key', !info.inScale);
      btn.classList.toggle('locked', info.disabled && !state.ear.active);
      btn.classList.toggle('is-tonic', isTonic);
      btn.classList.toggle('hide-labels', hideLabels);
      btn.classList.toggle('diff-added', info.pc !== null && state.diffAdded.has(info.pc));
      btn.classList.toggle('diff-shared', info.pc !== null && state.diffShared.has(info.pc) && !state.diffAdded.has(info.pc));

      btn.classList.remove('lit', 'role-root-lit', 'role-third-lit', 'role-fifth-lit', 'role-ext-lit', 'pressed');
      const badgeEl = btn.querySelector('.key-badge');
      badgeEl.textContent = '';

      if (info.midi !== null && litRoles.has(info.midi)) {
        const role = litRoles.get(info.midi);
        btn.classList.add('lit', `role-${role}-lit`);
        badgeEl.textContent = T.ROLE_META[role]?.symbol || '●';
      }

      const noteLabelEl = btn.querySelector('.key-note-label');
      const degLabelEl = btn.querySelector('.key-degree-label');
      if (info.pc === null) {
        noteLabelEl.textContent = '';
        degLabelEl.textContent = '';
      } else {
        noteLabelEl.textContent = T.getNoteName(info.pc, state.rootPc);
        degLabelEl.textContent = info.degIdx >= 0 ? sc.romans[info.degIdx] : '';
      }
    }

    el.mapStatusHint.textContent = state.whiteKeyMap ? 'White-Key Map (Transposed)' : 'Physical Layout';
    el.mapStatusHint.classList.toggle('mapped', state.whiteKeyMap);
    el.chassis.classList.toggle('minimal-mode', state.mode === 'play');
    el.whyPanel.classList.toggle('dimmed', state.ear.active && !state.ear.solved);
  }

  // =========================================================
  // PRESS / HOLD / RELEASE ENGINE (TRUE SUSTAIN + CONTINUOUS ARP)
  // =========================================================
  function pressSlot(offset, tag, velocity = 0.85) {
    wakeAudioLed();
    const info = getSlotSoundingInfo(offset);
    if (info.midi === null) return;
    if (info.disabled && !state.ear.active) return;

    // Ear Check interception
    if (state.ear.active && !state.ear.solved) {
      Audio.triggerAttack([info.midi], { tag, style: 'block', velocity });
      const roleMap = new Map([[info.midi, 'root']]);
      state.litByTag.set(tag, roleMap);
      updateKeyboardUI();
      handleEarCheckGuess(info.midi, offset);
      return;
    }

    // If ANY chord button (M, m, 7, 9, sus4) is selected, build that chord from this root
    if (hasAnyChordSelected()) {
      state.lastChordSpec = {
        chordRootPc: info.pc,
        baseQuality: state.chords.minor ? 'minor' : state.chords.sus4 ? 'sus4' : 'major',
        romanBase: info.degIdx >= 0 ? T.getScaleDef(state.scaleBase, state.pentatonic).romans[info.degIdx] : '',
        nashvilleBase: info.degIdx >= 0 ? T.getScaleDef(state.scaleBase, state.pentatonic).nashville[info.degIdx] : '',
        degreeIdx: info.degIdx >= 0 ? info.degIdx : null,
      };

      const chord = T.buildChord({
        ...state.lastChordSpec,
        keyRootPc: state.rootPc,
        scaleBase: state.scaleBase,
        pentatonicOn: state.pentatonic,
        selectedChords: state.chords,
        useExplicitChords: true,
        inversion: state.inversion,
        baseMidiMin: getMidiMin(),
        baseMidiMax: getMidiMax(),
      });

      const midis = chord.notes.map((n) => n.midi);
      const roleByMidi = new Map(chord.notes.map((n) => [n.midi, n.role]));

      state.activeSlot = null;
      state.activeHolds.set(tag, midis);
      renderProgressionRibbon();
      updateReadout(chord);

      if (state.playStyle === 'block') {
        state.litByTag.set(tag, roleByMidi);
        updateKeyboardUI();
        Audio.triggerAttack(midis, { tag, style: 'block', velocity });
      } else if (state.playStyle === 'strum') {
        state.litByTag.set(tag, new Map());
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
        // Continuous Arpeggiator while held
        state.litByTag.set(tag, new Map());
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

    // No chord button selected => Single Note mode (sustained while held)
    state.activeHolds.set(tag, [info.midi]);
    state.litByTag.set(tag, new Map([[info.midi, 'root']]));
    Audio.triggerAttack([info.midi], { tag, style: 'block', velocity });

    // Analyze all currently held notes together
    const allHeldMidis = [];
    for (const [, list] of state.activeHolds) allHeldMidis.push(...list);
    const analysis = T.analyzeActiveNotes(allHeldMidis, state.rootPc, state.scaleBase, state.pentatonic);
    if (analysis) updateReadout(analysis);
    updateKeyboardUI();
  }

  function pressRawMidi(midi, tag, velocity = 0.85) {
    wakeAudioLed();
    const pc = T.mod12(midi);
    const scalePcs = T.getScalePitchClasses(state.rootPc, state.scaleBase, state.pentatonic);
    if (state.keyLock && !state.ear.active && !scalePcs.includes(pc)) return;

    if (state.ear.active && !state.ear.solved) {
      Audio.triggerAttack([midi], { tag, style: 'block', velocity });
      handleEarCheckGuess(midi, null);
      return;
    }

    state.activeHolds.set(tag, [midi]);
    state.litByTag.set(tag, new Map([[midi, 'root']]));
    Audio.triggerAttack([midi], { tag, style: 'block', velocity });

    const allHeldMidis = [];
    for (const [, list] of state.activeHolds) allHeldMidis.push(...list);
    const analysis = T.analyzeActiveNotes(allHeldMidis, state.rootPc, state.scaleBase, state.pentatonic);
    if (analysis) updateReadout(analysis);
    updateKeyboardUI();
  }

  function releaseTag(tag) {
    Audio.triggerRelease(tag, 0.22);
    state.activeHolds.delete(tag);
    state.litByTag.delete(tag);
    updateKeyboardUI();
  }

  // =========================================================
  // LIVE "WHY" READOUT
  // =========================================================
  function updateReadout(chord) {
    if (!chord) return;
    el.readoutName.textContent = chord.name;
    el.readoutRoman.textContent = chord.roman || '—';
    el.readoutNashville.textContent = chord.nashville ? `#${chord.nashville}` : '—';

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
      chip.innerHTML = `<span class="sym">${item.symbol}</span> ${item.interval} <strong>${item.note}</strong>`;
      el.readoutFormula.appendChild(chip);
    });

    el.readoutDelta.innerHTML = chord.delta;
  }

  // =========================================================
  // CHORD BUTTONS & INVERSION
  // =========================================================
  function syncChordButtons() {
    document.querySelectorAll('.chord-btn').forEach((btn) => {
      const k = btn.dataset.chord;
      const isOn = Boolean(state.chords[k]);
      btn.classList.toggle('active', isOn);
      btn.setAttribute('aria-pressed', String(isOn));
    });

    const invNames = ['Root', '1st Inv', '2nd Inv'];
    el.inversionLabel.textContent = invNames[state.inversion];
    el.inversionBtn.classList.toggle('shifted', state.inversion > 0);
    el.invDots.querySelectorAll('i').forEach((dot, i) => {
      dot.classList.toggle('active', i === state.inversion);
    });
    syncChordHint();
  }

  function previewLastChord(lastChange) {
    const chord = T.buildChord({
      ...state.lastChordSpec,
      keyRootPc: state.rootPc,
      scaleBase: state.scaleBase,
      pentatonicOn: state.pentatonic,
      selectedChords: state.chords,
      useExplicitChords: hasAnyChordSelected(),
      inversion: state.inversion,
      baseMidiMin: getMidiMin(),
      baseMidiMax: getMidiMax(),
      lastChange,
    });
    updateReadout(chord);

    const midis = chord.notes.map((n) => n.midi);
    const roleMap = new Map(chord.notes.map((n) => [n.midi, n.role]));
    state.litByTag.set('preview', roleMap);
    updateKeyboardUI();

    Audio.playChord(midis, { style: state.playStyle === 'arp' ? 'strum' : state.playStyle, durationSec: 0.9, velocity: 0.78 });
    setTimeout(() => {
      state.litByTag.delete('preview');
      updateKeyboardUI();
    }, 850);
  }

  // =========================================================
  // 4-SLOT CHORD PROGRESSION RIBBON
  // =========================================================
  function renderProgressionRibbon() {
    const sc = T.getScaleDef(state.scaleBase, state.pentatonic);
    el.progressionSlots.innerHTML = '';

    state.progression.forEach((degIdx, slotIdx) => {
      const info = T.getDiatonicChordInfo(state.rootPc, state.scaleBase, state.pentatonic, degIdx);
      const chord = T.buildChord({
        chordRootPc: info.chordRootPc,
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
        baseMidiMax: getMidiMax(),
      });

      const slot = document.createElement('div');
      slot.className = 'prog-slot';
      if (state.activeSlot === slotIdx) slot.classList.add('active');
      slot.setAttribute('role', 'listitem');

      const top = document.createElement('div');
      top.className = 'prog-slot-top';
      top.innerHTML = `<span class="prog-roman">${info.roman}</span><span class="prog-chord">${chord.name}</span>`;
      slot.appendChild(top);

      const select = document.createElement('select');
      select.className = 'prog-select';
      select.setAttribute('aria-label', `Edit progression slot ${slotIdx + 1}`);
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

      // Hold-to-sustain on progression slots too!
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
    const degIdx = state.progression[slotIdx];
    const info = T.getDiatonicChordInfo(state.rootPc, state.scaleBase, state.pentatonic, degIdx);

    state.lastChordSpec = {
      chordRootPc: info.chordRootPc,
      baseQuality: info.quality,
      romanBase: info.roman,
      nashvilleBase: info.nashville,
      degreeIdx: info.degreeIdx,
    };

    return T.buildChord({
      ...state.lastChordSpec,
      keyRootPc: state.rootPc,
      scaleBase: state.scaleBase,
      pentatonicOn: state.pentatonic,
      selectedChords: state.chords,
      useExplicitChords: false,
      inversion: state.inversion,
      baseMidiMin: getMidiMin(),
      baseMidiMax: getMidiMax(),
      lastChange: 'progression',
    });
  }

  function triggerProgressionSlotHold(slotIdx, tag) {
    wakeAudioLed();
    state.activeSlot = slotIdx;
    const chord = buildProgressionSlotChord(slotIdx);
    const midis = chord.notes.map((n) => n.midi);
    const roleMap = new Map(chord.notes.map((n) => [n.midi, n.role]));

    renderProgressionRibbon();
    updateReadout(chord);

    if (state.playStyle === 'arp') {
      state.litByTag.set(tag, new Map());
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

  function triggerProgressionSlotTimed(slotIdx) {
    state.activeSlot = slotIdx;
    const chord = buildProgressionSlotChord(slotIdx);
    const midis = chord.notes.map((n) => n.midi);
    const roleMap = new Map(chord.notes.map((n) => [n.midi, n.role]));
    const durSec = Math.max(0.75, (60 / state.bpm) * (state.meter - 0.25));

    renderProgressionRibbon();
    updateReadout(chord);
    state.litByTag.set('loop', roleMap);
    updateKeyboardUI();

    Audio.playChord(midis, { style: state.playStyle, durationSec: durSec, velocity: 0.78, bpm: state.bpm });
    setTimeout(() => {
      state.litByTag.delete('loop');
      updateKeyboardUI();
    }, durSec * 1000);
  }

  // =========================================================
  // TACTILE PULSE / METRONOME
  // =========================================================
  function renderBeatDots() {
    el.beatDots.innerHTML = '';
    for (let i = 0; i < state.meter; i++) {
      const d = document.createElement('span');
      d.className = 'beat-dot';
      el.beatDots.appendChild(d);
    }
  }

  function tickMetronome() {
    const beat = state.currentBeat % state.meter;
    const isAccent = beat === 0;
    Audio.playMetronomeClick(isAccent);

    const dots = el.beatDots.querySelectorAll('.beat-dot');
    dots.forEach((d, idx) => {
      d.classList.toggle('active', idx === beat);
      d.classList.toggle('accent', idx === beat && isAccent);
    });

    if (state.loopProgression && isAccent) {
      const slotIdx = state.loopSlotCursor % state.progression.length;
      triggerProgressionSlotTimed(slotIdx);
      state.loopSlotCursor = (slotIdx + 1) % state.progression.length;
    }

    state.currentBeat = (beat + 1) % state.meter;
  }

  function startMetronome() {
    wakeAudioLed();
    stopMetronome();
    state.metroRunning = true;
    state.currentBeat = 0;
    el.metroToggleBtn.classList.add('active');
    el.metroToggleBtn.setAttribute('aria-pressed', 'true');
    el.metroBtnLabel.textContent = 'Stop';

    tickMetronome();
    state.metroTimer = setInterval(tickMetronome, (60 / state.bpm) * 1000);
  }

  function stopMetronome() {
    state.metroRunning = false;
    if (state.metroTimer) {
      clearInterval(state.metroTimer);
      state.metroTimer = null;
    }
    el.metroToggleBtn.classList.remove('active');
    el.metroToggleBtn.setAttribute('aria-pressed', 'false');
    el.metroBtnLabel.textContent = 'Start';
    el.beatDots.querySelectorAll('.beat-dot').forEach((d) => {
      d.classList.remove('active', 'accent');
    });
  }

  // =========================================================
  // "HEAR & FIND" EAR CHECK (with clear Exit Ear Check button)
  // =========================================================
  function startEarCheck() {
    wakeAudioLed();
    state.ear.active = true;
    state.ear.solved = false;
    state.ear.progress = [];
    state.ear.round += 1;
    state.ear.type = state.ear.round % 2 === 1 ? 'tonic' : 'motif';

    const scalePcs = T.getScalePitchClasses(state.rootPc, state.scaleBase, state.pentatonic);
    const midiBase = getMidiMin() + 12; // middle of current 2-octave span

    if (state.ear.type === 'tonic') {
      const chord = T.buildChord({
        chordRootPc: state.rootPc,
        baseQuality: state.scaleBase === 'minor' ? 'minor' : 'major',
        keyRootPc: state.rootPc,
        scaleBase: state.scaleBase,
        pentatonicOn: state.pentatonic,
        baseMidiMin: getMidiMin(),
        baseMidiMax: getMidiMax(),
      });
      state.ear.targetMidis = chord.notes.map((n) => n.midi);
      state.ear.targetPc = state.rootPc;
      el.earTag.textContent = 'Find Home';
      el.earPrompt.className = 'ear-prompt';
      el.earPrompt.innerHTML = 'Labels hidden. Listen and click the <strong>"home" (tonic)</strong> note.';
    } else {
      const len = state.ear.round >= 4 ? 3 : 2;
      const choices = scalePcs.map((pc) => midiBase + pc);
      const picked = [];
      for (let i = 0; i < len; i++) {
        picked.push(choices[Math.floor(Math.random() * choices.length)]);
      }
      state.ear.targetMidis = picked;
      state.ear.targetPc = T.mod12(picked[0]);
      el.earTag.textContent = `Echo ${len} notes`;
      el.earPrompt.className = 'ear-prompt';
      el.earPrompt.innerHTML = `Labels hidden. Echo the <strong>${len}-note motif</strong> you just heard.`;
    }

    el.earPanel.classList.add('active');
    el.earStartBtn.classList.remove('active');
    el.earStartLabel.textContent = 'Next Round';
    el.earReplayBtn.classList.remove('hidden');
    el.earRevealBtn.classList.remove('hidden');
    el.earExitBtn.classList.remove('hidden');

    updateKeyboardUI();
    playEarPrompt();
  }

  function playEarPrompt() {
    if (!state.ear.active) return;
    Audio.clearScheduled();
    if (state.ear.type === 'tonic') {
      Audio.playChord(state.ear.targetMidis, { style: 'strum', durationSec: 1.25, velocity: 0.8 });
    } else {
      state.ear.targetMidis.forEach((m, idx) => {
        setTimeout(() => Audio.playOneShot(m, 0.52, 0.85), idx * 420);
      });
    }
  }

  function handleEarCheckGuess(midi, offset) {
    const pc = T.mod12(midi);
    const btn = offset !== null ? slotElements.get(offset) : null;

    if (state.ear.type === 'tonic') {
      if (pc === state.ear.targetPc) {
        state.ear.solved = true;
        state.ear.completedRounds += 1;
        el.earPrompt.className = 'ear-prompt good';
        el.earPrompt.innerHTML = `Nice ear! <strong>${T.getNoteName(pc, state.rootPc)}</strong> is home (the tonic).`;
        el.earStartLabel.textContent = 'Next Round';
        el.earExitBtn.classList.remove('hidden');
        if (btn) {
          btn.classList.add('ear-correct');
          setTimeout(() => btn.classList.remove('ear-correct'), 1100);
        }
        updateKeyboardUI();
      } else {
        el.earPrompt.className = 'ear-prompt retry';
        el.earPrompt.innerHTML = `Close — that was <strong>${T.getNoteName(pc, state.rootPc)}</strong>. Try finding the stable "home" note.`;
      }
      return;
    }

    const step = state.ear.progress.length;
    const expectedMidi = state.ear.targetMidis[step];
    if (pc === T.mod12(expectedMidi)) {
      state.ear.progress.push(pc);
      if (btn) {
        btn.classList.add('ear-correct');
        setTimeout(() => btn.classList.remove('ear-correct'), 420);
      }
      if (state.ear.progress.length >= state.ear.targetMidis.length) {
        state.ear.solved = true;
        state.ear.completedRounds += 1;
        const seq = state.ear.targetMidis.map((m) => T.getNoteName(m, state.rootPc)).join(' – ');
        el.earPrompt.className = 'ear-prompt good';
        el.earPrompt.innerHTML = `Spot on! You echoed <strong>${seq}</strong>.`;
        el.earStartLabel.textContent = 'Next Round';
        el.earExitBtn.classList.remove('hidden');
        updateKeyboardUI();
      } else {
        el.earPrompt.className = 'ear-prompt';
        el.earPrompt.innerHTML = `Got note ${step + 1} (${T.getNoteName(pc, state.rootPc)})! Keep going…`;
      }
    } else {
      state.ear.progress = [];
      el.earPrompt.className = 'ear-prompt retry';
      el.earPrompt.innerHTML = `Not quite — hit Replay and try from note 1 again.`;
    }
  }

  function revealEarAnswer() {
    if (!state.ear.active) return;
    state.ear.solved = true;
    const names =
      state.ear.type === 'tonic'
        ? T.getNoteName(state.ear.targetPc, state.rootPc)
        : state.ear.targetMidis.map((m) => T.getNoteName(m, state.rootPc)).join(' – ');

    el.earPrompt.className = 'ear-prompt';
    el.earPrompt.innerHTML = `Answer: <strong>${names}</strong>. Listen again to lock it in your ear!`;
    el.earStartLabel.textContent = 'Next Round';
    el.earExitBtn.classList.remove('hidden');
    updateKeyboardUI();
    playEarPrompt();
  }

  function exitEarCheck() {
    state.ear.active = false;
    state.ear.solved = false;
    state.ear.progress = [];
    el.earPanel.classList.remove('active');
    el.earStartBtn.classList.remove('active');
    el.earStartLabel.textContent = 'Start Ear Check';
    el.earTag.textContent = 'Ear Check';
    el.earReplayBtn.classList.add('hidden');
    el.earRevealBtn.classList.add('hidden');
    el.earExitBtn.classList.add('hidden');
    el.earPrompt.className = 'ear-prompt';
    el.earPrompt.textContent = 'Hides labels, plays a tonic chord or short motif, and invites you to find it by ear.';
    updateKeyboardUI();
  }

  // =========================================================
  // WIRE EVENTS
  // =========================================================
  function bindEvents() {
    // 2 Core Modes
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.mode;
        document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b === btn));
        updateKeyboardUI();
      });
    });

    // Key Lock toggle
    el.keyLockBtn.addEventListener('click', () => {
      state.keyLock = !state.keyLock;
      el.keyLockBtn.classList.toggle('active', state.keyLock);
      el.keyLockBtn.setAttribute('aria-pressed', String(state.keyLock));
      el.keyLockState.textContent = state.keyLock ? 'ON' : 'OFF';
      updateKeyboardUI();
    });

    // White-Key Map toggle
    el.whiteKeyMapBtn.addEventListener('click', () => {
      state.whiteKeyMap = !state.whiteKeyMap;
      el.whiteKeyMapBtn.classList.toggle('active', state.whiteKeyMap);
      el.whiteKeyMapBtn.setAttribute('aria-pressed', String(state.whiteKeyMap));
      el.whiteKeyMapState.textContent = state.whiteKeyMap ? 'ON' : 'OFF';
      Audio.panic();
      state.activeHolds.clear();
      state.litByTag.clear();
      updateKeyboardUI();
    });

    // Volume
    el.volumeSlider.addEventListener('input', (e) => {
      Audio.setVolume(parseFloat(e.target.value));
    });

    // Scale base (Major / Minor)
    document.querySelectorAll('.scale-btn').forEach((btn) => {
      btn.addEventListener('click', () => changeKey(state.rootPc, btn.dataset.scale, state.pentatonic));
    });

    // Separate Pentatonic toggle
    el.pentaToggleBtn.addEventListener('click', () => {
      changeKey(state.rootPc, state.scaleBase, !state.pentatonic);
    });

    // Octave Shift buttons (- Oct / + Oct)
    el.octDownBtn.addEventListener('click', () => {
      if (state.baseOctave > 1) {
        state.baseOctave -= 1;
        Audio.panic();
        state.activeHolds.clear();
        state.litByTag.clear();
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
        updateOctaveRangeUI();
        updateKeyboardUI();
      }
    });

    // CHORDS buttons (M, m, 7, 9, sus4) — toggling all off returns to Single Note mode!
    document.querySelectorAll('.chord-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        wakeAudioLed();
        const k = btn.dataset.chord;
        const nextVal = !state.chords[k];
        state.chords[k] = nextVal;

        // M, m, sus4 are mutually exclusive triad qualities
        if (nextVal && (k === 'major' || k === 'minor' || k === 'sus4')) {
          if (k !== 'major') state.chords.major = false;
          if (k !== 'minor') state.chords.minor = false;
          if (k !== 'sus4') state.chords.sus4 = false;
        }

        syncChordButtons();
        if (hasAnyChordSelected()) {
          previewLastChord(k);
        }
      });
    });

    // Compact Inversion cycle
    el.inversionBtn.addEventListener('click', () => {
      wakeAudioLed();
      state.inversion = (state.inversion + 1) % 3;
      syncChordButtons();
      previewLastChord('inversion');
    });

    // Progression ribbon actions
    el.progResetBtn.addEventListener('click', () => {
      state.progression = getDefaultProgression();
      state.activeSlot = null;
      renderProgressionRibbon();
    });

    el.progLoopBtn.addEventListener('click', () => {
      state.loopProgression = !state.loopProgression;
      el.progLoopBtn.classList.toggle('active', state.loopProgression);
      el.progLoopBtn.setAttribute('aria-pressed', String(state.loopProgression));
      el.progLoopBtn.textContent = state.loopProgression ? '■ Stop Loop' : '▸ Loop';
      if (state.loopProgression) {
        state.loopSlotCursor = 0;
        if (!state.metroRunning) startMetronome();
      }
    });

    // Tactile Pulse / Metronome
    el.metroToggleBtn.addEventListener('click', () => {
      if (state.metroRunning) stopMetronome();
      else startMetronome();
    });

    document.querySelectorAll('.meter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.meter = Number(btn.dataset.meter);
        state.currentBeat = 0;
        document.querySelectorAll('.meter-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderBeatDots();
      });
    });

    el.bpmSlider.addEventListener('input', (e) => {
      state.bpm = Number(e.target.value);
      el.bpmValue.textContent = String(state.bpm);
      if (state.metroRunning) {
        clearInterval(state.metroTimer);
        state.metroTimer = setInterval(tickMetronome, (60 / state.bpm) * 1000);
      }
    });

    document.querySelectorAll('.style-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.playStyle = btn.dataset.style;
        document.querySelectorAll('.style-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    // Ear Check controls
    el.earStartBtn.addEventListener('click', () => startEarCheck());
    el.earReplayBtn.addEventListener('click', playEarPrompt);
    el.earRevealBtn.addEventListener('click', revealEarAnswer);
    el.earExitBtn.addEventListener('click', exitEarCheck);

    // Computer keyboard playing (true sustain + immediate release)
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

    // Global safety release so notes never get stuck
    window.addEventListener('blur', () => {
      pressedKbd.clear();
      state.activeHolds.clear();
      state.litByTag.clear();
      Audio.panic();
      updateKeyboardUI();
    });
  }

  // =========================================================
  // WEB MIDI
  // =========================================================
  function initMidi() {
    Midi.init({
      onNoteOn: (midi, vel) => pressRawMidi(midi, `midi:${midi}`, vel),
      onNoteOff: (midi) => releaseTag(`midi:${midi}`),
      onStatusChange: (status, label) => {
        el.midiStatus.classList.toggle('connected', status === 'connected');
        el.midiStatusText.textContent = label.length > 18 ? label.slice(0, 17) + '…' : label;
      },
    });
  }

  // =========================================================
  // BOOT
  // =========================================================
  updateOctaveRangeUI();
  renderCircleOfFifths();
  buildKeyboard();
  renderProgressionRibbon();
  renderBeatDots();
  syncChordButtons();
  bindEvents();
  initMidi();

  const initialChord = T.buildChord({
    ...state.lastChordSpec,
    keyRootPc: state.rootPc,
    scaleBase: state.scaleBase,
    pentatonicOn: state.pentatonic,
    baseMidiMin: getMidiMin(),
    baseMidiMax: getMidiMax(),
  });
  updateReadout(initialChord);
})();
