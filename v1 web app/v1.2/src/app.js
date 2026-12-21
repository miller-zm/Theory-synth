(function () {
  'use strict';

  const T = window.Theory;
  const Audio = window.AudioEngine;
  const Midi = window.MidiBridge;

  // =========================================================
  // APPLICATION STATE (V1.2)
  // =========================================================
  const state = {
    rootPc: 0,                  // C
    scaleBase: 'major',         // 'major' | 'minor'
    pentatonic: false,
    keyLock: true,
    whiteKeyMap: false,
    baseOctave: 3,              // 1 (C1–C3) .. 5 (C5–C7)

    // Explicit CHORDS selection (none selected => Single Note mode)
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

    // Independent Metronome ("Drum Beat") timer
    metroRunning: false,
    metroTimer: null,
    currentBeat: 0,

    // Independent 4-slot Progression Loop timer
    progression: [0, 4, 5, 3],
    activeSlot: null,
    loopProgression: false,
    loopTimer: null,
    loopSlotCursor: 0,
    loopCleanupTimer: null,

    // Held notes & two-tier LED state
    activeHolds: new Map(),     // tag -> array of sounded MIDI notes
    litByTag: new Map(),        // tag -> Map(midi -> role) [BRIGHT]
    dimByTag: new Map(),        // tag -> Map(pc -> role)   [DIM across both octaves]

    // Key-change diff highlight state
    diffAdded: new Set(),
    diffShared: new Set(),
    diffTimer: null,

    lastChordSpec: {
      chordRootPc: 0,
      rootMidi: 48,
      baseQuality: 'major',
      romanBase: 'I',
      nashvilleBase: '1',
      degreeIdx: 0,
    },

    // Collapsible Ear Check ("Hear & Find")
    ear: {
      expanded: false,
      active: false,
      round: 0,
      type: 'tonic',
      targetMidis: [],
      targetPc: 0,
      progress: [],
      solved: false,
    },
  };

  const WHITE_OFFSETS = [];
  for (let o = 0; o <= 24; o++) {
    if (!T.isBlackOffset(o)) WHITE_OFFSETS.push(o);
  }

  // DOM Cache
  const el = {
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
    metroIcon: document.getElementById('metroIcon'),
    metroBtnLabel: document.getElementById('metroBtnLabel'),
    bpmSlider: document.getElementById('bpmSlider'),
    bpmValue: document.getElementById('bpmValue'),

    earPanel: document.getElementById('earPanel'),
    earCollapseBtn: document.getElementById('earCollapseBtn'),
    earBody: document.getElementById('earBody'),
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

  function getMidiMax() {
    return getMidiMin() + 24; // C5 = 72
  }

  function hasAnyChordSelected() {
    const c = state.chords;
    return c.major || c.minor || c.dim || c.seventh || c.ninth || c.sus4;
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
    el.octRangeBadge.textContent = `C${state.baseOctave}–C${state.baseOctave + 2}`;
    el.octDownBtn.disabled = state.baseOctave <= 1;
    el.octUpBtn.disabled = state.baseOctave >= 5;
  }

  function syncChordHint() {
    if (!hasAnyChordSelected()) {
      el.chordModeHint.textContent = 'Single';
      return;
    }
    const parts = [];
    if (state.chords.dim) parts.push('°');
    else if (state.chords.sus4) parts.push('sus4');
    else if (state.chords.minor) parts.push('m');
    else if (state.chords.major) parts.push('M');
    if (state.chords.seventh) parts.push('7');
    if (state.chords.ninth) parts.push('9');
    el.chordModeHint.textContent = parts.join('+');
  }

  // =========================================================
  // CIRCLE OF FIFTHS SVG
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

  function renderCircleOfFifths() {
    const svgNS = 'http://www.w3.org/2000/svg';
    el.cofSvg.innerHTML = '';
    const activeIdx = T.CIRCLE_OF_FIFTHS.findIndex((k) => k.pc === state.rootPc);

    T.CIRCLE_OF_FIFTHS.forEach((entry, idx) => {
      const start = idx * 30 - 15;
      const end = start + 30;
      const mid = idx * 30;

      const isActive = idx === activeIdx;
      const dist = Math.min((idx - activeIdx + 12) % 12, (activeIdx - idx + 12) % 12);

      const g = document.createElementNS(svgNS, 'g');
      g.classList.add('cof-wedge');
      if (isActive) g.classList.add('active');
      if (dist === 1) g.classList.add('neighbor');

      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', arcWedgePath(120, 120, 114, 72, start, end));
      g.appendChild(path);

      const lp = polarToXY(120, 120, 93, mid);
      const text = document.createElementNS(svgNS, 'text');
      text.setAttribute('x', lp.x);
      text.setAttribute('y', lp.y);
      text.textContent = entry.label.replace('♯', '#').replace('♭', 'b').split('/')[0];
      g.appendChild(text);

      g.addEventListener('pointerdown', (e) => e.preventDefault());
      g.addEventListener('click', () => changeKey(entry.pc, state.scaleBase, state.pentatonic));
      el.cofSvg.appendChild(g);

      const gi = document.createElementNS(svgNS, 'g');
      gi.classList.add('cof-inner-wedge');
      if (isActive) gi.classList.add('active');

      const ip = document.createElementNS(svgNS, 'path');
      ip.setAttribute('d', arcWedgePath(120, 120, 70, 42, start, end));
      gi.appendChild(ip);

      const ipos = polarToXY(120, 120, 56, mid);
      const itext = document.createElementNS(svgNS, 'text');
      itext.classList.add('cof-inner-text');
      itext.setAttribute('x', ipos.x);
      itext.setAttribute('y', ipos.y);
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
    Audio.ensureContext();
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
    updateKeyboardUI();
  }

  // =========================================================
  // BUILD 25-KEY HARDWARE KEYBOARD (zero text labels on keys!)
  // =========================================================
  function buildKeyboard() {
    el.keyboard.innerHTML = '';
    slotElements.clear();

    WHITE_OFFSETS.forEach((offset) => {
      const btn = document.createElement('button');
      btn.className = 'key white' + (offset === 12 ? ' octave-split' : '');
      btn.dataset.offset = String(offset);
      btn.innerHTML = `<span class="key-badge"></span><span class="key-root-pip"></span>`;
      attachSlotPointerEvents(btn, offset);
      el.keyboard.appendChild(btn);
      slotElements.set(offset, btn);
    });

    const totalWhites = WHITE_OFFSETS.length;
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
    const hideRootPip = state.ear.active && !state.ear.solved;
    const litRoles = getAllLitRoleMap();
    const dimPcRoles = getAllDimPcRoleMap();

    for (let offset = 0; offset <= 24; offset++) {
      const btn = slotElements.get(offset);
      if (!btn) continue;

      const info = getSlotSoundingInfo(offset);
      const isTonic = info.pc !== null && info.pc === state.rootPc;

      btn.classList.toggle('in-scale', info.inScale);
      btn.classList.toggle('out-of-key', !info.inScale);
      btn.classList.toggle('locked', info.disabled && !state.ear.active);
      btn.classList.toggle('is-tonic', isTonic);
      btn.classList.toggle('hide-root-pip', hideRootPip);
      btn.classList.toggle('diff-added', info.pc !== null && state.diffAdded.has(info.pc));
      btn.classList.toggle('diff-shared', info.pc !== null && state.diffShared.has(info.pc) && !state.diffAdded.has(info.pc));

      btn.classList.remove(
        'lit', 'dim-lit',
        'role-root-lit', 'role-third-lit', 'role-fifth-lit', 'role-ext-lit',
        'role-root-dim', 'role-third-dim', 'role-fifth-dim', 'role-ext-dim'
      );
      const badgeEl = btn.querySelector('.key-badge');
      badgeEl.textContent = '';

      if (info.midi !== null && litRoles.has(info.midi)) {
        // Tier 1 (BRIGHT): exact currently played note
        const role = litRoles.get(info.midi);
        btn.classList.add('lit', `role-${role}-lit`);
        badgeEl.textContent = T.ROLE_META[role]?.symbol || '●';
      } else if (info.pc !== null && dimPcRoles.has(info.pc)) {
        // Tier 2 (DIM): other notes belonging to the same chord across both octaves
        const role = dimPcRoles.get(info.pc);
        btn.classList.add('dim-lit', `role-${role}-dim`);
        badgeEl.textContent = T.ROLE_META[role]?.symbol || '●';
      }
    }

    el.whyPanel.classList.toggle('dimmed', state.ear.active && !state.ear.solved);
  }

  // =========================================================
  // PRESS / HOLD / RELEASE ENGINE
  // =========================================================
  function pressSlot(offset, tag, velocity = 0.85) {
    Audio.ensureContext();
    const info = getSlotSoundingInfo(offset);
    if (info.midi === null) return;
    if (info.disabled && !state.ear.active) return;

    if (state.ear.active && !state.ear.solved) {
      Audio.triggerAttack([info.midi], { tag, style: 'block', velocity });
      state.litByTag.set(tag, new Map([[info.midi, 'root']]));
      updateKeyboardUI();
      handleEarCheckGuess(info.midi, offset);
      return;
    }

    if (hasAnyChordSelected()) {
      state.lastChordSpec = {
        chordRootPc: info.pc,
        rootMidi: info.midi,
        baseQuality: state.chords.dim ? 'dim' : state.chords.minor ? 'minor' : state.chords.sus4 ? 'sus4' : 'major',
        romanBase: info.degIdx >= 0 ? T.getScaleDef(state.scaleBase, state.pentatonic).romans[info.degIdx] : '',
        nashvilleBase: info.degIdx >= 0 ? T.getScaleDef(state.scaleBase, state.pentatonic).nashville[info.degIdx] : '',
        degreeIdx: info.degIdx >= 0 ? info.degIdx : null,
      };

      // Anchored at exact pressed `info.midi` so higher octave plays in higher octave!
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
      state.dimByTag.set(tag, chord.chordPcRoles);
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

    // Single-note mode (sustained while held)
    state.activeHolds.set(tag, [info.midi]);
    state.litByTag.set(tag, new Map([[info.midi, 'root']]));
    Audio.triggerAttack([info.midi], { tag, style: 'block', velocity });

    const allHeldMidis = [];
    for (const [, list] of state.activeHolds) allHeldMidis.push(...list);
    const analysis = T.analyzeActiveNotes(allHeldMidis, state.rootPc, state.scaleBase, state.pentatonic);
    if (analysis) {
      if (analysis.chordPcRoles) state.dimByTag.set(tag, analysis.chordPcRoles);
      updateReadout(analysis);
    }
    updateKeyboardUI();
  }

  function pressRawMidi(midi, tag, velocity = 0.85) {
    Audio.ensureContext();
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
    if (analysis) {
      if (analysis.chordPcRoles) state.dimByTag.set(tag, analysis.chordPcRoles);
      updateReadout(analysis);
    }
    updateKeyboardUI();
  }

  function releaseTag(tag) {
    Audio.triggerRelease(tag, 0.22);
    state.activeHolds.delete(tag);
    state.litByTag.delete(tag);
    state.dimByTag.delete(tag);
    updateKeyboardUI();
  }

  // =========================================================
  // LIVE "WHY" READOUT (NO `#` prefix!)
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
      chip.innerHTML = `<span class="sym">${item.symbol}</span> ${item.interval} <strong>${item.note}</strong>`;
      el.readoutFormula.appendChild(chip);
    });

    el.readoutDelta.innerHTML = chord.delta;
  }

  // =========================================================
  // CHORD BUTTONS (NO auto-play sound on selection!)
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

  // =========================================================
  // 4-SLOT PROGRESSION & INDEPENDENT LOOP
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
    const degIdx = state.progression[slotIdx];
    const info = T.getDiatonicChordInfo(state.rootPc, state.scaleBase, state.pentatonic, degIdx);

    state.lastChordSpec = {
      chordRootPc: info.chordRootPc,
      rootMidi: getMidiMin() + info.chordRootPc,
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

  function stepProgressionLoop() {
    if (!state.loopProgression) return;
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

    // Use sustained attack tagged 'loop' so stopping cuts audio immediately!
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

  function startProgressionLoop() {
    Audio.ensureContext();
    stopProgressionLoop({ cutAudio: true, stopMetro: false });
    state.loopProgression = true;
    state.loopSlotCursor = 0;

    el.progLoopBtn.classList.add('active');
    el.progLoopBtn.setAttribute('aria-pressed', 'true');
    el.progLoopBtn.textContent = '■ Stop';

    // Coupling rule: starting progression loop does NOT start metronome automatically.
    stepProgressionLoop();
    const barMs = (60 / state.bpm) * state.meter * 1000;
    state.loopTimer = setInterval(stepProgressionLoop, barMs);
  }

  function stopProgressionLoop({ cutAudio = true, stopMetro = true } = {}) {
    state.loopProgression = false;
    if (state.loopTimer) {
      clearInterval(state.loopTimer);
      state.loopTimer = null;
    }
    if (cutAudio) {
      Audio.triggerRelease('loop', 0.03);
      Audio.clearScheduled();
      state.litByTag.delete('loop');
      state.dimByTag.delete('loop');
      state.activeSlot = null;
      renderProgressionRibbon();
      updateKeyboardUI();
    }
    el.progLoopBtn.classList.remove('active');
    el.progLoopBtn.setAttribute('aria-pressed', 'false');
    el.progLoopBtn.textContent = '▸ Loop';

    // Coupling rule: stopping progression loop DOES stop metronome if it is on.
    if (stopMetro && state.metroRunning) {
      stopMetronome();
    }
  }

  // =========================================================
  // DRUM BEAT / METRONOME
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
    Audio.playMetronomeClick(beat === 0);
    el.beatDots.querySelectorAll('.beat-dot').forEach((d, idx) => {
      d.classList.toggle('active', idx === beat);
      d.classList.toggle('accent', idx === beat && beat === 0);
    });
    state.currentBeat = (beat + 1) % state.meter;
  }

  function startMetronome() {
    Audio.ensureContext();
    stopMetronome();
    state.metroRunning = true;
    state.currentBeat = 0;
    el.metroToggleBtn.classList.add('active');
    el.metroToggleBtn.setAttribute('aria-pressed', 'true');
    el.metroIcon.textContent = '■';
    el.metroBtnLabel.textContent = 'Stop';

    tickMetronome();
    state.metroTimer = setInterval(tickMetronome, (60 / state.bpm) * 1000);
  }

  function stopMetronome() {
    // Coupling rule: stopping metronome does NOT stop the progression loop!
    state.metroRunning = false;
    if (state.metroTimer) {
      clearInterval(state.metroTimer);
      state.metroTimer = null;
    }
    el.metroToggleBtn.classList.remove('active');
    el.metroToggleBtn.setAttribute('aria-pressed', 'false');
    el.metroIcon.textContent = '▶';
    el.metroBtnLabel.textContent = 'Start';
    el.beatDots.querySelectorAll('.beat-dot').forEach((d) => {
      d.classList.remove('active', 'accent');
    });
  }

  function rescheduleTimersForBpm() {
    if (state.metroRunning) {
      clearInterval(state.metroTimer);
      state.metroTimer = setInterval(tickMetronome, (60 / state.bpm) * 1000);
    }
    if (state.loopProgression) {
      clearInterval(state.loopTimer);
      const barMs = (60 / state.bpm) * state.meter * 1000;
      state.loopTimer = setInterval(stepProgressionLoop, barMs);
    }
  }

  // =========================================================
  // COLLAPSIBLE HEAR & FIND (EAR CHECK)
  // =========================================================
  function toggleEarCollapse(forceOpen = null) {
    state.ear.expanded = forceOpen !== null ? forceOpen : !state.ear.expanded;
    el.earPanel.classList.toggle('collapsed', !state.ear.expanded);
    el.earBody.classList.toggle('hidden', !state.ear.expanded);
    el.earCollapseBtn.setAttribute('aria-expanded', String(state.ear.expanded));
  }

  function startEarCheck() {
    Audio.ensureContext();
    toggleEarCollapse(true);
    state.ear.active = true;
    state.ear.solved = false;
    state.ear.progress = [];
    state.ear.round += 1;
    state.ear.type = state.ear.round % 2 === 1 ? 'tonic' : 'motif';

    const scalePcs = T.getScalePitchClasses(state.rootPc, state.scaleBase, state.pentatonic);
    const midiBase = getMidiMin() + 12;

    if (state.ear.type === 'tonic') {
      const chord = T.buildChord({
        chordRootPc: state.rootPc,
        rootMidi: getMidiMin() + state.rootPc,
        baseQuality: state.scaleBase === 'minor' ? 'minor' : 'major',
        keyRootPc: state.rootPc,
        scaleBase: state.scaleBase,
        pentatonicOn: state.pentatonic,
      });
      state.ear.targetMidis = chord.notes.map((n) => n.midi);
      state.ear.targetPc = state.rootPc;
      el.earPrompt.className = 'ear-prompt';
      el.earPrompt.innerHTML = 'Find the <strong>"home" (tonic)</strong> key on the strip.';
    } else {
      const len = state.ear.round >= 4 ? 3 : 2;
      const choices = scalePcs.map((pc) => midiBase + pc);
      const picked = [];
      for (let i = 0; i < len; i++) picked.push(choices[Math.floor(Math.random() * choices.length)]);
      state.ear.targetMidis = picked;
      state.ear.targetPc = T.mod12(picked[0]);
      el.earPrompt.className = 'ear-prompt';
      el.earPrompt.innerHTML = `Echo the <strong>${len}-note motif</strong> you hear.`;
    }

    el.earPanel.classList.add('active');
    el.earStartLabel.textContent = 'Next';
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
      Audio.playChord(state.ear.targetMidis, { style: 'strum', durationSec: 1.2, velocity: 0.8 });
    } else {
      state.ear.targetMidis.forEach((m, idx) => {
        setTimeout(() => Audio.playOneShot(m, 0.5, 0.85), idx * 420);
      });
    }
  }

  function handleEarCheckGuess(midi, offset) {
    const pc = T.mod12(midi);
    const btn = offset !== null ? slotElements.get(offset) : null;

    if (state.ear.type === 'tonic') {
      if (pc === state.ear.targetPc) {
        state.ear.solved = true;
        el.earPrompt.className = 'ear-prompt good';
        el.earPrompt.innerHTML = `Nice ear! <strong>${T.getNoteName(pc, state.rootPc)}</strong> is home.`;
        if (btn) {
          btn.classList.add('ear-correct');
          setTimeout(() => btn.classList.remove('ear-correct'), 1000);
        }
        updateKeyboardUI();
      } else {
        el.earPrompt.className = 'ear-prompt retry';
        el.earPrompt.innerHTML = `Close — try finding the stable home note.`;
      }
      return;
    }

    const step = state.ear.progress.length;
    if (pc === T.mod12(state.ear.targetMidis[step])) {
      state.ear.progress.push(pc);
      if (btn) {
        btn.classList.add('ear-correct');
        setTimeout(() => btn.classList.remove('ear-correct'), 400);
      }
      if (state.ear.progress.length >= state.ear.targetMidis.length) {
        state.ear.solved = true;
        el.earPrompt.className = 'ear-prompt good';
        el.earPrompt.innerHTML = `Spot on! Motif matched.`;
        updateKeyboardUI();
      } else {
        el.earPrompt.className = 'ear-prompt';
        el.earPrompt.innerHTML = `Got note ${step + 1}! Keep going…`;
      }
    } else {
      state.ear.progress = [];
      el.earPrompt.className = 'ear-prompt retry';
      el.earPrompt.innerHTML = `Not quite — hit ↻ and try again.`;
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
    el.earPrompt.innerHTML = `Answer: <strong>${names}</strong>`;
    updateKeyboardUI();
    playEarPrompt();
  }

  function exitEarCheck() {
    state.ear.active = false;
    state.ear.solved = false;
    state.ear.progress = [];
    el.earPanel.classList.remove('active');
    el.earStartLabel.textContent = 'Start';
    el.earReplayBtn.classList.add('hidden');
    el.earRevealBtn.classList.add('hidden');
    el.earExitBtn.classList.add('hidden');
    el.earPrompt.className = 'ear-prompt';
    el.earPrompt.textContent = 'Listen to a tonic chord or short motif and find it by ear.';
    updateKeyboardUI();
  }

  // =========================================================
  // WIRE EVENTS
  // =========================================================
  function bindEvents() {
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

    document.querySelectorAll('.scale-btn').forEach((btn) => {
      btn.addEventListener('click', () => changeKey(state.rootPc, btn.dataset.scale, state.pentatonic));
    });

    el.pentaToggleBtn.addEventListener('click', () => {
      changeKey(state.rootPc, state.scaleBase, !state.pentatonic);
    });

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

    // CHORDS buttons: NO auto-play sound!
    document.querySelectorAll('.chord-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.chord;
        const nextVal = !state.chords[k];
        state.chords[k] = nextVal;

        // M, m, °, sus4 are mutually exclusive base qualities
        if (nextVal && (k === 'major' || k === 'minor' || k === 'dim' || k === 'sus4')) {
          if (k !== 'major') state.chords.major = false;
          if (k !== 'minor') state.chords.minor = false;
          if (k !== 'dim') state.chords.dim = false;
          if (k !== 'sus4') state.chords.sus4 = false;
        }
        syncChordButtons();
      });
    });

    // Compact Inversion button: NO auto-play sound!
    el.inversionBtn.addEventListener('click', () => {
      state.inversion = (state.inversion + 1) % 3;
      syncChordButtons();
    });

    // Progression ribbon controls
    el.progResetBtn.addEventListener('click', () => {
      state.progression = getDefaultProgression();
      state.activeSlot = null;
      renderProgressionRibbon();
    });

    el.progLoopBtn.addEventListener('click', () => {
      if (state.loopProgression) stopProgressionLoop({ cutAudio: true, stopMetro: true });
      else startProgressionLoop();
    });

    // Drum Beat / Metronome controls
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
        rescheduleTimersForBpm();
      });
    });

    el.bpmSlider.addEventListener('input', (e) => {
      state.bpm = Number(e.target.value);
      el.bpmValue.textContent = String(state.bpm);
      rescheduleTimersForBpm();
    });

    // Playback Feel (moved directly above the keyboard)
    document.querySelectorAll('.style-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.playStyle = btn.dataset.style;
        document.querySelectorAll('.style-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    // Collapsible Ear Check
    el.earCollapseBtn.addEventListener('click', () => toggleEarCollapse());
    el.earStartBtn.addEventListener('click', () => startEarCheck());
    el.earReplayBtn.addEventListener('click', playEarPrompt);
    el.earRevealBtn.addEventListener('click', revealEarAnswer);
    el.earExitBtn.addEventListener('click', exitEarCheck);

    // Computer keyboard playing (still active, no visual labels on keys)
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
        el.midiStatusText.textContent = label.length > 18 ? label.slice(0, 17) + '…' : label;
      },
    });
  }

  // BOOT
  updateOctaveRangeUI();
  renderCircleOfFifths();
  buildKeyboard();
  renderProgressionRibbon();
  renderBeatDots();
  syncChordButtons();
  bindEvents();
  initMidi();

  updateReadout(T.buildChord({
    ...state.lastChordSpec,
    keyRootPc: state.rootPc,
    scaleBase: state.scaleBase,
    pentatonicOn: state.pentatonic,
    baseMidiMin: getMidiMin(),
    baseMidiMax: getMidiMax(),
  }));
})();
