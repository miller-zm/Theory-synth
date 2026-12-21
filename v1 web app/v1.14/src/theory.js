(function () {
  'use strict';

  const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT_NAMES  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  const CIRCLE_OF_FIFTHS = [
    { pc: 0,  label: 'C',     relMinor: 'Am',  preferFlats: false },
    { pc: 7,  label: 'G',     relMinor: 'Em',  preferFlats: false },
    { pc: 2,  label: 'D',     relMinor: 'Bm',  preferFlats: false },
    { pc: 9,  label: 'A',     relMinor: 'F♯m', preferFlats: false },
    { pc: 4,  label: 'E',     relMinor: 'C♯m', preferFlats: false },
    { pc: 11, label: 'B',     relMinor: 'G♯m', preferFlats: false },
    { pc: 6,  label: 'F♯/G♭', relMinor: 'D♯m', preferFlats: false },
    { pc: 1,  label: 'D♭',    relMinor: 'B♭m', preferFlats: true },
    { pc: 8,  label: 'A♭',    relMinor: 'Fm',  preferFlats: true },
    { pc: 3,  label: 'E♭',    relMinor: 'Cm',  preferFlats: true },
    { pc: 10, label: 'B♭',    relMinor: 'Gm',  preferFlats: true },
    { pc: 5,  label: 'F',     relMinor: 'Dm',  preferFlats: true },
  ];

  // Exact 7-scale cycle order requested for V1.5
  const SCALE_LIST = [
    {
      id: 'major',
      name: 'Major',
      shortName: 'Major',
      intervals: [0, 2, 4, 5, 7, 9, 11],
      romans: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'],
      qualities: ['major', 'minor', 'minor', 'major', 'major', 'minor', 'dim'],
    },
    {
      id: 'major_pentatonic',
      name: 'Major Pentatonic',
      shortName: 'Maj Penta',
      intervals: [0, 2, 4, 7, 9],
      romans: ['I', 'ii', 'iii', 'V', 'vi'],
      qualities: ['major', 'minor', 'minor', 'major', 'minor'],
    },
    {
      id: 'natural_minor',
      name: 'Natural Minor',
      shortName: 'Nat Minor',
      intervals: [0, 2, 3, 5, 7, 8, 10],
      romans: ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'],
      qualities: ['minor', 'dim', 'major', 'minor', 'minor', 'major', 'major'],
    },
    {
      id: 'harmonic_minor',
      name: 'Harmonic Minor',
      shortName: 'Harm Minor',
      intervals: [0, 2, 3, 5, 7, 8, 11],
      romans: ['i', 'ii°', 'III+', 'iv', 'V', 'VI', 'vii°'],
      qualities: ['minor', 'dim', 'aug', 'minor', 'major', 'major', 'dim'],
    },
    {
      id: 'melodic_minor',
      name: 'Melodic Minor',
      shortName: 'Mel Minor',
      intervals: [0, 2, 3, 5, 7, 9, 11],
      romans: ['i', 'ii', 'III+', 'IV', 'V', 'vi°', 'vii°'],
      qualities: ['minor', 'minor', 'aug', 'major', 'major', 'dim', 'dim'],
    },
    {
      id: 'minor_pentatonic',
      name: 'Minor Pentatonic',
      shortName: 'Min Penta',
      intervals: [0, 3, 5, 7, 10],
      romans: ['i', 'III', 'iv', 'v', 'VII'],
      qualities: ['minor', 'major', 'minor', 'minor', 'major'],
    },
    {
      id: 'blues',
      name: 'Blues Scale',
      shortName: 'Blues',
      intervals: [0, 3, 5, 6, 7, 10],
      romans: ['i', 'III', 'iv', '♭v°', 'v', 'VII'],
      qualities: ['minor', 'major', 'minor', 'dim', 'minor', 'major'],
    },
  ];

  const KEY_BINDINGS = [
    // Lower row extended continuously across to ' (apostrophe)
    { offset: 0,  key: 'z' }, { offset: 1,  key: 's' },
    { offset: 2,  key: 'x' }, { offset: 3,  key: 'd' },
    { offset: 4,  key: 'c' }, { offset: 5,  key: 'v' },
    { offset: 6,  key: 'g' }, { offset: 7,  key: 'b' },
    { offset: 8,  key: 'h' }, { offset: 9,  key: 'n' },
    { offset: 10, key: 'j' }, { offset: 11, key: 'm' },
    { offset: 12, key: ',' }, { offset: 13, key: 'l' },
    { offset: 14, key: '.' }, { offset: 15, key: ';' },
    { offset: 16, key: '/' }, { offset: 17, key: "'" },

    // Upper row: E starts the second octave (Q, 2, W, 1, Tab, ` are chord modifiers)
    { offset: 12, key: 'e' }, { offset: 13, key: '4' },
    { offset: 14, key: 'r' }, { offset: 15, key: '5' },
    { offset: 16, key: 't' }, { offset: 17, key: 'y' },
    { offset: 18, key: '7' }, { offset: 19, key: 'u' },
    { offset: 20, key: '8' }, { offset: 21, key: 'i' },
    { offset: 22, key: '9' }, { offset: 23, key: 'o' },
  ];

  const BLACK_PCS = new Set([1, 3, 6, 8, 10]);

  const ROLE_META = {
    root:  { symbol: '●', label: 'Root' },
    third: { symbol: '▲', label: '3rd' },
    fifth: { symbol: '⬟', label: '5th' },
    ext:   { symbol: '✦', label: '7th / 9th' },
    other: { symbol: '■', label: 'Other' },
  };

  function mod12(n) {
    return ((n % 12) + 12) % 12;
  }

  function toOrdinal(n) {
    const abs = Math.abs(Math.round(n));
    const mod100 = abs % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
    const mod10 = abs % 10;
    if (mod10 === 1) return `${n}st`;
    if (mod10 === 2) return `${n}nd`;
    if (mod10 === 3) return `${n}rd`;
    return `${n}th`;
  }

  function getScaleDef(scaleId) {
    return SCALE_LIST.find((s) => s.id === scaleId) || SCALE_LIST[0];
  }

  function getKeyEntry(rootPc) {
    return CIRCLE_OF_FIFTHS.find((k) => k.pc === mod12(rootPc)) || CIRCLE_OF_FIFTHS[0];
  }

  function getNoteName(pc, rootPc) {
    const entry = getKeyEntry(rootPc);
    return (entry.preferFlats ? FLAT_NAMES : SHARP_NAMES)[mod12(pc)];
  }

  function getMidiName(midi, rootPc) {
    return getNoteName(midi, rootPc) + (Math.floor(midi / 12) - 1);
  }

  function isBlackOffset(offset) {
    return BLACK_PCS.has(mod12(offset));
  }

  function getScalePitchClasses(rootPc, scaleId) {
    return getScaleDef(scaleId).intervals.map((semi) => mod12(rootPc + semi));
  }

  function getScaleDegreeIndex(pc, rootPc, scaleId) {
    return getScalePitchClasses(rootPc, scaleId).indexOf(mod12(pc));
  }

  function getRoleForSemitone(semi, { allowNinth = false, allowDim7 = false } = {}) {
    const m = mod12(semi);
    if (m === 0) return { role: 'root', interval: 'Root' };
    if (m === 1) return allowNinth ? { role: 'ext', interval: '♭9' } : { role: 'other', interval: 'm2' };
    if (m === 2) return allowNinth ? { role: 'ext', interval: 'M9' } : { role: 'other', interval: 'M2' };
    if (m === 3) return { role: 'third', interval: 'm3' };
    if (m === 4) return { role: 'third', interval: 'M3' };
    if (m === 5) return { role: 'other', interval: 'P4' };
    if (m === 6) return { role: 'fifth', interval: 'd5' };
    if (m === 7) return { role: 'fifth', interval: 'P5' };
    if (m === 8) return { role: 'fifth', interval: 'A5' };
    if (m === 9) return allowDim7 ? { role: 'ext', interval: 'd7' } : { role: 'other', interval: 'M6' };
    if (m === 10) return { role: 'ext', interval: 'm7' };
    if (m === 11) return { role: 'ext', interval: 'M7' };
    return { role: 'other', interval: `+${m}` };
  }

  function getDiatonicChordInfo(rootPc, scaleId, degreeIdx) {
    const sc = getScaleDef(scaleId);
    const safeIdx = ((degreeIdx % sc.intervals.length) + sc.intervals.length) % sc.intervals.length;
    return {
      degreeIdx: safeIdx,
      chordRootPc: mod12(rootPc + sc.intervals[safeIdx]),
      quality: sc.qualities[safeIdx],
      roman: sc.romans[safeIdx],
      scaleId,
      rootPc,
    };
  }

  /**
   * Build a chord anchored at exact `rootMidi`. Supports major, minor, dim, aug, sus4,
   * plus 7th / 9th stacking rules.
   */
  function buildChord({
    chordRootPc,
    rootMidi = null,
    baseQuality = 'major',
    romanBase = '',
    keyRootPc = 0,
    scaleId = 'major',
    degreeIdx = null,
    selectedChords = {},
    useExplicitChords = false,
    inversion = 0,
    baseMidiMin = 48,
  }) {
    const {
      major: selMaj = false,
      minor: selMin = false,
      dim: selDim = false,
      seventh: sel7 = false,
      ninth: sel9 = false,
      sus4: selSus4 = false,
    } = selectedChords;

    let effectiveQuality = baseQuality;
    if (useExplicitChords) {
      if (selDim) effectiveQuality = 'dim';
      else if (selSus4) effectiveQuality = 'sus4';
      else if (selMin) effectiveQuality = 'minor';
      else effectiveQuality = 'major';
    }

    let thirdSemi = 4;
    let thirdLabel = 'M3';
    let thirdRole = 'third';
    let fifthSemi = 7;
    let fifthLabel = 'P5';

    if (effectiveQuality === 'minor') {
      thirdSemi = 3;
      thirdLabel = 'm3';
    } else if (effectiveQuality === 'dim') {
      thirdSemi = 3;
      thirdLabel = 'm3';
      fifthSemi = 6;
      fifthLabel = 'd5';
    } else if (effectiveQuality === 'aug') {
      thirdSemi = 4;
      thirdLabel = 'M3';
      fifthSemi = 8;
      fifthLabel = 'A5';
    } else if (effectiveQuality === 'sus4') {
      thirdSemi = 5;
      thirdLabel = 'P4';
      thirdRole = 'other';
    }

    const tones = [
      { semi: 0, role: 'root', interval: 'Root' },
      { semi: thirdSemi, role: thirdRole, interval: thirdLabel },
      { semi: fifthSemi, role: 'fifth', interval: fifthLabel },
    ];

    const includeSeventh = useExplicitChords && (sel7 || (sel9 && !selMaj && effectiveQuality !== 'sus4'));
    if (includeSeventh) {
      let sevSemi = 10;
      let seventhLabel = 'm7';
      if (selMaj && !selMin && !selDim && !selSus4) {
        sevSemi = 11;
        seventhLabel = 'M7';
      } else if (effectiveQuality === 'dim') {
        sevSemi = 9;
        seventhLabel = 'd7';
      }
      tones.push({ semi: sevSemi, role: 'ext', interval: seventhLabel });
    }

    if (useExplicitChords && sel9) {
      tones.push({ semi: 14, role: 'ext', interval: 'M9' });
    }

    const startMidi = rootMidi !== null ? rootMidi : baseMidiMin + mod12(chordRootPc);
    const orderedTones = tones.map((t) => ({ ...t, midi: startMidi + t.semi }));

    const invCount = Math.min(Math.max(0, inversion), 2);
    for (let i = 0; i < invCount; i++) {
      const lowest = orderedTones.shift();
      lowest.midi += 12;
      orderedTones.push(lowest);
    }
    orderedTones.sort((a, b) => a.midi - b.midi);

    const rootName = getNoteName(chordRootPc, keyRootPc);
    let suffix = '';
    if (effectiveQuality === 'minor') suffix = 'm';
    else if (effectiveQuality === 'dim') suffix = includeSeventh ? '°7' : '°';
    else if (effectiveQuality === 'aug') suffix = '+';
    else if (effectiveQuality === 'sus4') suffix = includeSeventh ? '7sus4' : 'sus4';

    if (useExplicitChords && effectiveQuality !== 'sus4' && effectiveQuality !== 'dim' && effectiveQuality !== 'aug') {
      if (selMaj && sel7 && sel9) suffix += 'maj9';
      else if (selMaj && sel7) suffix += 'maj7';
      else if (sel9 && includeSeventh) suffix += '9';
      else if (sel9 && !includeSeventh) suffix += 'add9';
      else if (sel7) suffix += '7';
    } else if (useExplicitChords && sel9 && effectiveQuality === 'sus4') {
      suffix += 'add9';
    }

    const bassPc = mod12(orderedTones[0].midi);
    const bassName = getNoteName(bassPc, keyRootPc);
    const name = rootName + suffix + (invCount > 0 ? `/${bassName}` : '');

    let roman = romanBase;
    if (!roman && degreeIdx !== null && degreeIdx >= 0) {
      roman = getScaleDef(scaleId).romans[degreeIdx] || '';
    }
    if (roman && useExplicitChords) {
      roman = roman.replace(/[°+]/g, '');
      if (effectiveQuality === 'minor') roman = roman.toLowerCase();
      else if (effectiveQuality === 'dim') roman = roman.toLowerCase() + (includeSeventh ? '°7' : '°');
      else if (effectiveQuality === 'aug') roman = roman.toUpperCase() + '+';
      else if (effectiveQuality === 'major') roman = roman.toUpperCase();
      else if (effectiveQuality === 'sus4') roman += 'sus4';

      if (effectiveQuality !== 'sus4' && effectiveQuality !== 'dim') {
        if (selMaj && sel7 && sel9) roman += 'maj9';
        else if (selMaj && sel7) roman += 'maj7';
        else if (sel9 && includeSeventh) roman += '9';
        else if (sel9) roman += 'add9';
        else if (sel7) roman += '7';
      }
    }
    if (roman && invCount === 1) roman += ' (1st)';
    if (roman && invCount === 2) roman += ' (2nd)';

    const chordPcRoles = new Map();
    tones.forEach((t) => {
      const pc = mod12(chordRootPc + t.semi);
      if (!chordPcRoles.has(pc)) chordPcRoles.set(pc, t.role);
    });

    return {
      name,
      roman,
      quality: effectiveQuality,
      inversion: invCount,
      chordRootPc,
      bassPc,
      intervals: tones.map((t) => t.semi),
      chordPcRoles,
      notes: orderedTones.map((t) => ({
        midi: t.midi,
        pc: mod12(t.midi),
        name: getNoteName(t.midi, keyRootPc),
        fullName: getMidiName(t.midi, keyRootPc),
        role: t.role,
        interval: t.interval,
        symbol: ROLE_META[t.role].symbol,
      })),
      formula: tones.map((t) => ({
        role: t.role,
        interval: t.interval,
        note: getNoteName(chordRootPc + t.semi, keyRootPc),
        symbol: ROLE_META[t.role].symbol,
      })),
    };
  }

  /**
   * Map 5/6-note pentatonic & blues scales to their parent 7-note diatonic scale
   * for strict Auto-mode chord stacking.
   */
  function getParentDiatonicScaleId(scaleId) {
    if (scaleId === 'major_pentatonic') return 'major';
    if (scaleId === 'minor_pentatonic' || scaleId === 'blues') return 'natural_minor';
    return scaleId;
  }

  /**
   * Build a strictly diatonic Auto-mode chord from the active scale (or parent 7-note scale),
   * layering 7, 9, and sus4/sus#4 modifiers accurately.
   */
  function buildAutoDiatonicChord({
    chordRootPc,
    rootMidi = null,
    keyRootPc = 0,
    scaleId = 'major',
    selectedChords = {},
    inversion = 0,
    baseMidiMin = 48,
  }) {
    const parentId = getParentDiatonicScaleId(scaleId);
    const parentSc = getScaleDef(parentId);
    const len = parentSc.intervals.length;
    const parentPcs = parentSc.intervals.map((iv) => mod12(keyRootPc + iv));
    const degIdx = parentPcs.indexOf(mod12(chordRootPc));

    const { seventh: sel7 = false, ninth: sel9 = false, sus4: selSus4 = false } = selectedChords;

    // Fallback if non-diatonic chromatic key is pressed while Key Lock is off
    if (degIdx < 0) {
      return buildChord({
        chordRootPc,
        rootMidi,
        baseQuality: selSus4 ? 'sus4' : 'major',
        romanBase: 'Chr',
        keyRootPc,
        scaleId,
        selectedChords: { seventh: sel7, ninth: sel9, sus4: selSus4 },
        useExplicitChords: Boolean(sel7 || sel9 || selSus4),
        inversion,
        baseMidiMin,
      });
    }

    const baseRootInterval = parentSc.intervals[degIdx];
    const degSemiAbove = (degOffset) => {
      const targetIdx = degIdx + degOffset;
      const wraps = Math.floor(targetIdx / len);
      const wrappedIdx = ((targetIdx % len) + len) % len;
      return parentSc.intervals[wrappedIdx] + wraps * 12 - baseRootInterval;
    };

    const thirdSemi = selSus4 ? degSemiAbove(3) : degSemiAbove(2);
    const fifthSemi = degSemiAbove(4);
    const sevSemi = degSemiAbove(6);
    const ninthSemi = degSemiAbove(8);

    const tones = [{ semi: 0, role: 'root', interval: 'Root' }];

    if (selSus4) {
      const label = thirdSemi === 6 ? '♯4' : thirdSemi === 4 ? 'd4' : 'P4';
      tones.push({ semi: thirdSemi, role: 'other', interval: label });
    } else {
      const label = thirdSemi === 3 ? 'm3' : thirdSemi === 4 ? 'M3' : `${thirdSemi}st`;
      tones.push({ semi: thirdSemi, role: 'third', interval: label });
    }

    const fifthLabel = fifthSemi === 6 ? 'd5' : fifthSemi === 8 ? 'A5' : 'P5';
    tones.push({ semi: fifthSemi, role: 'fifth', interval: fifthLabel });

    const include7 = sel7 || sel9;
    if (include7) {
      const sevLabel = sevSemi === 9 ? 'd7' : sevSemi === 11 ? 'M7' : 'm7';
      tones.push({ semi: sevSemi, role: 'ext', interval: sevLabel });
    }

    if (sel9) {
      const ninthMod = mod12(ninthSemi);
      const ninthLabel = ninthMod === 1 ? '♭9' : ninthMod === 3 ? '♯9' : 'M9';
      tones.push({ semi: ninthSemi, role: 'ext', interval: ninthLabel });
    }

    const startMidi = rootMidi !== null ? rootMidi : baseMidiMin + mod12(chordRootPc);
    const orderedTones = tones.map((t) => ({ ...t, midi: startMidi + t.semi }));

    const invCount = Math.min(Math.max(0, inversion), 2);
    for (let i = 0; i < invCount; i++) {
      const lowest = orderedTones.shift();
      lowest.midi += 12;
      orderedTones.push(lowest);
    }
    orderedTones.sort((a, b) => a.midi - b.midi);

    // Accurate chord naming
    const rootName = getNoteName(chordRootPc, keyRootPc);
    const ninthMod = mod12(ninthSemi);
    let suffix = '';

    if (selSus4) {
      const susTag = thirdSemi === 6 ? 'sus#4' : 'sus4';
      const hasFlat5 = fifthSemi === 6;
      const hasSharp5 = fifthSemi === 8;
      if (sel9) {
        suffix = sevSemi === 11 ? `maj9${susTag}` : `9${susTag}`;
      } else if (sel7) {
        suffix = sevSemi === 11 ? `maj7${susTag}` : `7${susTag}`;
      } else {
        suffix = susTag;
      }
      if (hasFlat5) suffix += '(♭5)';
      else if (hasSharp5) suffix += '(♯5)';
    } else {
      const isMin = thirdSemi === 3;
      const isDim5 = fifthSemi === 6;
      const isAug5 = fifthSemi === 8;

      if (!include7) {
        if (isMin && isDim5) suffix = '°';
        else if (!isMin && isAug5) suffix = '+';
        else if (isMin) suffix = 'm';
        else suffix = '';
      } else if (!sel9) {
        if (isMin && isDim5 && sevSemi === 9) suffix = 'dim7';
        else if (isMin && isDim5 && sevSemi === 10) suffix = 'm7♭5';
        else if (isMin && sevSemi === 11) suffix = 'm(maj7)';
        else if (isMin && sevSemi === 10) suffix = 'm7';
        else if (!isMin && isAug5 && sevSemi === 11) suffix = 'maj7♯5';
        else if (!isMin && isAug5 && sevSemi === 10) suffix = '7♯5';
        else if (!isMin && sevSemi === 11) suffix = 'maj7';
        else suffix = '7';
      } else {
        // 9th chord naming preserving natural ♭9 / ♯9 tensions
        if (isMin && isDim5 && sevSemi === 9) suffix = 'dim7';
        else if (isMin && isDim5 && sevSemi === 10) suffix = 'm7♭5';
        else if (isMin && sevSemi === 11) suffix = 'm(maj9)';
        else if (isMin && sevSemi === 10) suffix = ninthMod === 1 ? 'm7' : 'm9';
        else if (!isMin && isAug5 && sevSemi === 11) suffix = 'maj9♯5';
        else if (!isMin && sevSemi === 11) suffix = 'maj9';
        else suffix = ninthMod === 1 ? '7' : '9';

        if (ninthMod === 1) suffix += '♭9';
        else if (ninthMod === 3) suffix += '♯9';
      }
    }

    const bassPc = mod12(orderedTones[0].midi);
    const bassName = getNoteName(bassPc, keyRootPc);
    const name = rootName + suffix + (invCount > 0 ? `/${bassName}` : '');

    let roman = parentSc.romans[degIdx] || '';
    if (roman && invCount === 1) roman += ' (1st)';
    if (roman && invCount === 2) roman += ' (2nd)';

    const chordPcRoles = new Map();
    tones.forEach((t) => {
      const pc = mod12(chordRootPc + t.semi);
      if (!chordPcRoles.has(pc)) chordPcRoles.set(pc, t.role);
    });

    return {
      name,
      roman,
      quality: selSus4 ? 'sus4' : thirdSemi === 3 ? (fifthSemi === 6 ? 'dim' : 'minor') : (fifthSemi === 8 ? 'aug' : 'major'),
      inversion: invCount,
      chordRootPc,
      bassPc,
      intervals: tones.map((t) => t.semi),
      chordPcRoles,
      notes: orderedTones.map((t) => ({
        midi: t.midi,
        pc: mod12(t.midi),
        name: getNoteName(t.midi, keyRootPc),
        fullName: getMidiName(t.midi, keyRootPc),
        role: t.role,
        interval: t.interval,
        symbol: ROLE_META[t.role].symbol,
      })),
      formula: tones.map((t) => ({
        role: t.role,
        interval: t.interval,
        note: getNoteName(chordRootPc + t.semi, keyRootPc),
        symbol: ROLE_META[t.role].symbol,
      })),
    };
  }

  /**
   * Diatonic Chord Root Guide (used when Auto is OFF).
   */
  function getValidDiatonicRoots(keyRootPc, scaleId, selectedChords) {
    const scaleSet = new Set(getScalePitchClasses(keyRootPc, scaleId));
    const valid = new Set();

    for (let pc = 0; pc < 12; pc++) {
      if (!scaleSet.has(pc)) continue;
      const chord = buildChord({
        chordRootPc: pc,
        rootMidi: 48 + pc,
        keyRootPc,
        scaleId,
        selectedChords,
        useExplicitChords: true,
        inversion: 0,
      });
      if (chord.intervals.every((semi) => scaleSet.has(mod12(pc + semi)))) {
        valid.add(pc);
      }
    }
    return valid;
  }

  function analyzeActiveNotes(midiList, keyRootPc, scaleId) {
    const uniqueMidis = Array.from(new Set(midiList)).sort((a, b) => a - b);
    if (uniqueMidis.length === 0) return null;

    const sc = getScaleDef(scaleId);
    const scaleSet = new Set(getScalePitchClasses(keyRootPc, scaleId));

    if (uniqueMidis.length === 1) {
      const m = uniqueMidis[0];
      const pc = mod12(m);
      const inScale = scaleSet.has(pc);
      const deg = getScaleDegreeIndex(pc, keyRootPc, scaleId);
      const roleInfo = inScale
        ? getRoleForSemitone(pc - keyRootPc)
        : { role: 'other', interval: 'Chr' };

      return {
        name: getMidiName(m, keyRootPc),
        roman: deg >= 0 ? sc.romans[deg] : 'Chr',
        formula: [
          {
            role: roleInfo.role,
            interval: '',
            note: getNoteName(pc, keyRootPc),
            symbol: ROLE_META[roleInfo.role].symbol,
          },
        ],
        notes: [
          {
            midi: m,
            pc,
            name: getNoteName(pc, keyRootPc),
            fullName: getMidiName(m, keyRootPc),
            role: roleInfo.role,
            interval: roleInfo.interval,
            symbol: ROLE_META[roleInfo.role].symbol,
          },
        ],
      };
    }

    if (uniqueMidis.length === 2) {
      const [a, b] = uniqueMidis;
      const semis = b - a;
      const upperInfo = getRoleForSemitone(semis, { allowNinth: semis === 13 || semis === 14 });
      const intervalLabel = semis === 12
        ? 'Octave'
        : (semis > 12 && semis % 12 === 0 ? `${semis / 12} Octaves` : `${toOrdinal(semis)} interval`);
      return {
        name: `${getNoteName(a, keyRootPc)} + ${getNoteName(b, keyRootPc)}`,
        roman: intervalLabel,
        formula: [
          { role: 'root', interval: 'Root', note: getNoteName(a, keyRootPc), symbol: ROLE_META.root.symbol },
          { role: upperInfo.role, interval: upperInfo.interval, note: getNoteName(b, keyRootPc), symbol: ROLE_META[upperInfo.role].symbol },
        ],
        notes: [
          { midi: a, pc: mod12(a), name: getNoteName(a, keyRootPc), fullName: getMidiName(a, keyRootPc), role: 'root', interval: 'Root', symbol: ROLE_META.root.symbol },
          { midi: b, pc: mod12(b), name: getNoteName(b, keyRootPc), fullName: getMidiName(b, keyRootPc), role: upperInfo.role, interval: upperInfo.interval, symbol: ROLE_META[upperInfo.role].symbol },
        ],
      };
    }

    const pcs = Array.from(new Set(uniqueMidis.map(mod12)));
    const templates = [
      { suffix: '',     intervals: [0, 4, 7],     allowNinth: false, allowDim7: false },
      { suffix: 'm',    intervals: [0, 3, 7],     allowNinth: false, allowDim7: false },
      { suffix: '°',    intervals: [0, 3, 6],     allowNinth: false, allowDim7: false },
      { suffix: '+',    intervals: [0, 4, 8],     allowNinth: false, allowDim7: false },
      { suffix: 'sus4', intervals: [0, 5, 7],     allowNinth: false, allowDim7: false },
      { suffix: 'sus2', intervals: [0, 2, 7],     allowNinth: false, allowDim7: false },
      { suffix: 'maj9',   intervals: [0, 4, 7, 11, 2], allowNinth: true,  allowDim7: false },
      { suffix: '9',      intervals: [0, 4, 7, 10, 2], allowNinth: true,  allowDim7: false },
      { suffix: 'm(maj9)',intervals: [0, 3, 7, 11, 2], allowNinth: true,  allowDim7: false },
      { suffix: 'm9',     intervals: [0, 3, 7, 10, 2], allowNinth: true,  allowDim7: false },
      { suffix: '7♭9',    intervals: [0, 4, 7, 10, 1], allowNinth: true,  allowDim7: false },
      { suffix: 'm7♭9',   intervals: [0, 3, 7, 10, 1], allowNinth: true,  allowDim7: false },
      { suffix: '9sus4',  intervals: [0, 5, 7, 10, 2], allowNinth: true,  allowDim7: false },
      { suffix: 'maj7',   intervals: [0, 4, 7, 11],    allowNinth: false, allowDim7: false },
      { suffix: '7',      intervals: [0, 4, 7, 10],    allowNinth: false, allowDim7: false },
      { suffix: 'm7',     intervals: [0, 3, 7, 10],    allowNinth: false, allowDim7: false },
      { suffix: '°7',     intervals: [0, 3, 6, 9],     allowNinth: false, allowDim7: true },
      { suffix: 'add9',   intervals: [0, 4, 7, 2],     allowNinth: true,  allowDim7: false },
      { suffix: 'madd9',  intervals: [0, 3, 7, 2],     allowNinth: true,  allowDim7: false },
    ];

    // Check bass note first so root-position sus2 (C-D-G) vs sus4 (G-C-D) reads naturally
    const bassFirst = mod12(uniqueMidis[0]);
    const orderedPcs = [bassFirst, ...pcs.filter((p) => p !== bassFirst)];
    let best = null;
    for (const rootPc of orderedPcs) {
      const relSet = new Set(pcs.map((p) => mod12(p - rootPc)));
      for (const tpl of templates) {
        if (tpl.intervals.every((iv) => relSet.has(iv)) && relSet.size === tpl.intervals.length) {
          best = { rootPc, tpl };
          break;
        }
      }
      if (best) break;
    }

    if (best) {
      const bassPc = mod12(uniqueMidis[0]);
      const isInv = bassPc !== best.rootPc;
      const deg = getScaleDegreeIndex(best.rootPc, keyRootPc, scaleId);
      const opts = { allowNinth: best.tpl.allowNinth, allowDim7: best.tpl.allowDim7 };
      const chordPcRoles = new Map();
      best.tpl.intervals.forEach((iv) => chordPcRoles.set(mod12(best.rootPc + iv), getRoleForSemitone(iv, opts).role));

      return {
        name: getNoteName(best.rootPc, keyRootPc) + best.tpl.suffix + (isInv ? `/${getNoteName(bassPc, keyRootPc)}` : ''),
        roman: deg >= 0 ? sc.romans[deg] : 'Free',
        chordPcRoles,
        formula: best.tpl.intervals.map((iv) => {
          const info = getRoleForSemitone(iv, opts);
          return { role: info.role, interval: info.interval, note: getNoteName(best.rootPc + iv, keyRootPc), symbol: ROLE_META[info.role].symbol };
        }),
        notes: uniqueMidis.map((midi) => {
          const info = getRoleForSemitone(midi - best.rootPc, opts);
          return { midi, pc: mod12(midi), name: getNoteName(midi, keyRootPc), fullName: getMidiName(midi, keyRootPc), role: info.role, interval: info.interval, symbol: ROLE_META[info.role].symbol };
        }),
      };
    }

    const rootMidi = uniqueMidis[0];
    return {
      name: uniqueMidis.map((m) => getNoteName(m, keyRootPc)).join(' – '),
      roman: 'Cluster',
      formula: uniqueMidis.map((m) => {
        const info = getRoleForSemitone(m - rootMidi);
        return { role: info.role, interval: info.interval, note: getNoteName(m, keyRootPc), symbol: ROLE_META[info.role].symbol };
      }),
      notes: uniqueMidis.map((m) => {
        const info = getRoleForSemitone(m - rootMidi);
        return { midi: m, pc: mod12(m), name: getNoteName(m, keyRootPc), fullName: getMidiName(m, keyRootPc), role: info.role, interval: info.interval, symbol: ROLE_META[info.role].symbol };
      }),
    };
  }

  /**
   * Find all (root, scale) pairs whose pitch classes contain every played pitch class.
   */
  function findMatchingScales(playedPcSet) {
    const played = Array.from(playedPcSet).map(mod12);
    if (played.length === 0) return [];

    const matches = [];
    CIRCLE_OF_FIFTHS.forEach((entry, cofIdx) => {
      SCALE_LIST.forEach((sc, scaleIdx) => {
        const scSet = new Set(sc.intervals.map((iv) => mod12(entry.pc + iv)));
        if (played.every((p) => scSet.has(p))) {
          const isExactRoot = played[0] === entry.pc;
          matches.push({
            cofIdx,
            scaleIdx,
            rootPc: entry.pc,
            rootLabel: entry.label.split('/')[0],
            scaleId: sc.id,
            scaleName: sc.name,
            shortName: sc.shortName,
            size: sc.intervals.length,
            isExactRoot,
          });
        }
      });
    });

    // Prefer Major/Natural Minor & matches whose root equals first note played
    const prefOrder = { major: 0, natural_minor: 1, major_pentatonic: 2, minor_pentatonic: 3, harmonic_minor: 4, melodic_minor: 5, blues: 6 };
    matches.sort((a, b) => {
      if (a.isExactRoot !== b.isExactRoot) return a.isExactRoot ? -1 : 1;
      if (prefOrder[a.scaleId] !== prefOrder[b.scaleId]) return prefOrder[a.scaleId] - prefOrder[b.scaleId];
      return a.cofIdx - b.cofIdx;
    });
    return matches;
  }

  window.Theory = {
    CIRCLE_OF_FIFTHS,
    SCALE_LIST,
    KEY_BINDINGS,
    ROLE_META,
    mod12,
    toOrdinal,
    getScaleDef,
    getKeyEntry,
    getNoteName,
    getMidiName,
    isBlackOffset,
    getScalePitchClasses,
    getScaleDegreeIndex,
    getRoleForSemitone,
    getDiatonicChordInfo,
    getParentDiatonicScaleId,
    getValidDiatonicRoots,
    findMatchingScales,
    buildChord,
    buildAutoDiatonicChord,
    analyzeActiveNotes,
  };
})();
