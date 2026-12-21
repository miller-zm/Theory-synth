(function () {
  'use strict';

  const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT_NAMES  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  const CIRCLE_OF_FIFTHS = [
    { pc: 0,  label: 'C',     relMinor: 'Am',  preferFlats: false, sharpsOrFlats: '0♯/♭' },
    { pc: 7,  label: 'G',     relMinor: 'Em',  preferFlats: false, sharpsOrFlats: '1♯' },
    { pc: 2,  label: 'D',     relMinor: 'Bm',  preferFlats: false, sharpsOrFlats: '2♯' },
    { pc: 9,  label: 'A',     relMinor: 'F♯m', preferFlats: false, sharpsOrFlats: '3♯' },
    { pc: 4,  label: 'E',     relMinor: 'C♯m', preferFlats: false, sharpsOrFlats: '4♯' },
    { pc: 11, label: 'B',     relMinor: 'G♯m', preferFlats: false, sharpsOrFlats: '5♯' },
    { pc: 6,  label: 'F♯/G♭', relMinor: 'D♯m', preferFlats: false, sharpsOrFlats: '6♯/♭' },
    { pc: 1,  label: 'D♭',    relMinor: 'B♭m', preferFlats: true,  sharpsOrFlats: '5♭' },
    { pc: 8,  label: 'A♭',    relMinor: 'Fm',  preferFlats: true,  sharpsOrFlats: '4♭' },
    { pc: 3,  label: 'E♭',    relMinor: 'Cm',  preferFlats: true,  sharpsOrFlats: '3♭' },
    { pc: 10, label: 'B♭',    relMinor: 'Gm',  preferFlats: true,  sharpsOrFlats: '2♭' },
    { pc: 5,  label: 'F',     relMinor: 'Dm',  preferFlats: true,  sharpsOrFlats: '1♭' },
  ];

  const SCALES = {
    major: {
      name: 'Major',
      intervals: [0, 2, 4, 5, 7, 9, 11],
      romans: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'],
      nashville: ['1', '2m', '3m', '4', '5', '6m', '7°'],
      qualities: ['major', 'minor', 'minor', 'major', 'major', 'minor', 'dim'],
    },
    minor: {
      name: 'Natural Minor',
      intervals: [0, 2, 3, 5, 7, 8, 10],
      romans: ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'],
      nashville: ['1m', '2°', '3', '4m', '5m', '6', '7'],
      qualities: ['minor', 'dim', 'major', 'minor', 'minor', 'major', 'major'],
    },
  };

  const PENTATONIC = {
    major: {
      name: 'Major Pentatonic',
      intervals: [0, 2, 4, 7, 9],
      romans: ['I', 'ii', 'iii', 'V', 'vi'],
      nashville: ['1', '2m', '3m', '5', '6m'],
      qualities: ['major', 'minor', 'minor', 'major', 'minor'],
    },
    minor: {
      name: 'Minor Pentatonic',
      intervals: [0, 3, 5, 7, 10],
      romans: ['i', 'III', 'iv', 'v', 'VII'],
      nashville: ['1m', '3', '4m', '5m', '7'],
      qualities: ['minor', 'major', 'minor', 'minor', 'major'],
    },
  };

  // 24 keys (offsets 0..23: C–B, C–B)
  const KEY_BINDINGS = [
    { offset: 0,  key: 'z' }, { offset: 1,  key: 's' },
    { offset: 2,  key: 'x' }, { offset: 3,  key: 'd' },
    { offset: 4,  key: 'c' }, { offset: 5,  key: 'v' },
    { offset: 6,  key: 'g' }, { offset: 7,  key: 'b' },
    { offset: 8,  key: 'h' }, { offset: 9,  key: 'n' },
    { offset: 10, key: 'j' }, { offset: 11, key: 'm' },

    { offset: 12, key: 'q' }, { offset: 13, key: '2' },
    { offset: 14, key: 'w' }, { offset: 15, key: '3' },
    { offset: 16, key: 'e' }, { offset: 17, key: 'r' },
    { offset: 18, key: '5' }, { offset: 19, key: 't' },
    { offset: 20, key: '6' }, { offset: 21, key: 'y' },
    { offset: 22, key: '7' }, { offset: 23, key: 'u' },
  ];

  const BLACK_PCS = new Set([1, 3, 6, 8, 10]);

  // Colorblind-safe role shapes & names (strictly harmonic!)
  const ROLE_META = {
    root:  { symbol: '●', label: 'Root' },
    third: { symbol: '▲', label: '3rd' },
    fifth: { symbol: '◆', label: '5th' },
    ext:   { symbol: '○', label: '7th / 9th' },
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

  function getScaleDef(scaleBase, pentatonicOn = false) {
    const base = scaleBase === 'minor' ? 'minor' : 'major';
    return pentatonicOn ? PENTATONIC[base] : SCALES[base];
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

  function getScalePitchClasses(rootPc, scaleBase, pentatonicOn = false) {
    return getScaleDef(scaleBase, pentatonicOn).intervals.map((semi) => mod12(rootPc + semi));
  }

  function getScaleDegreeIndex(pc, rootPc, scaleBase, pentatonicOn = false) {
    return getScalePitchClasses(rootPc, scaleBase, pentatonicOn).indexOf(mod12(pc));
  }

  /**
   * Map a semitone offset relative to a root/tonic STRICTLY to its harmonic role:
   *  - 0 -> root (●)
   *  - 3, 4 -> third (▲)
   *  - 6, 7 -> fifth (◆)
   *  - 9 (dim7 only when flagged), 10, 11 -> ext/7th (○)
   *  - 2 (when ninth flagged) -> ext/9th (○)
   *  - everything else (2nd, 4th, 6th, chromatic) -> other (■ white)
   */
  function getRoleForSemitone(semi, { allowNinth = false, allowDim7 = false } = {}) {
    const m = mod12(semi);
    if (m === 0) return { role: 'root', interval: 'Root' };
    if (m === 1) return { role: 'other', interval: 'm2' };
    if (m === 2) return allowNinth ? { role: 'ext', interval: 'M9' } : { role: 'other', interval: 'M2' };
    if (m === 3) return { role: 'third', interval: 'm3' };
    if (m === 4) return { role: 'third', interval: 'M3' };
    if (m === 5) return { role: 'other', interval: 'P4' };
    if (m === 6) return { role: 'fifth', interval: 'd5' };
    if (m === 7) return { role: 'fifth', interval: 'P5' };
    if (m === 8) return { role: 'other', interval: 'm6' };
    if (m === 9) return allowDim7 ? { role: 'ext', interval: 'd7' } : { role: 'other', interval: 'M6' };
    if (m === 10) return { role: 'ext', interval: 'm7' };
    if (m === 11) return { role: 'ext', interval: 'M7' };
    return { role: 'other', interval: `+${m}` };
  }

  function getDiatonicChordInfo(rootPc, scaleBase, pentatonicOn, degreeIdx) {
    const sc = getScaleDef(scaleBase, pentatonicOn);
    const safeIdx = ((degreeIdx % sc.intervals.length) + sc.intervals.length) % sc.intervals.length;
    return {
      degreeIdx: safeIdx,
      chordRootPc: mod12(rootPc + sc.intervals[safeIdx]),
      quality: sc.qualities[safeIdx],
      roman: sc.romans[safeIdx],
      nashville: sc.nashville[safeIdx],
      scaleBase,
      pentatonicOn,
      rootPc,
    };
  }

  /**
   * Build a chord anchored at exact `rootMidi`.
   * v1.2/v1.3 stacking rules:
   *  - 7 alone = Dom 7 [0, 4, 7, 10]
   *  - M + 7   = Maj 7 [0, 4, 7, 11]
   *  - m + 7   = Min 7 [0, 3, 7, 10]
   *  - °       = Dim   [0, 3, 6]
   *  - ° + 7   = Dim 7 [0, 3, 6, 9]
   *  - sus4    = Sus4  [0, 5, 7]
   */
  function buildChord({
    chordRootPc,
    rootMidi = null,
    baseQuality = 'major',
    romanBase = '',
    nashvilleBase = '',
    keyRootPc = 0,
    scaleBase = 'major',
    pentatonicOn = false,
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
    } else {
      if (selDim) effectiveQuality = 'dim';
      else if (selSus4) effectiveQuality = 'sus4';
      else if (selMin) effectiveQuality = 'minor';
      else if (selMaj) effectiveQuality = 'major';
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
    } else if (effectiveQuality === 'sus4') {
      // Strictly harmonic: a 4th is NOT a 3rd, so mark it 'other' (■ white)
      thirdSemi = 5;
      thirdLabel = 'P4';
      thirdRole = 'other';
    }

    const tones = [
      { semi: 0, role: 'root', interval: 'Root' },
      { semi: thirdSemi, role: thirdRole, interval: thirdLabel },
      { semi: fifthSemi, role: 'fifth', interval: fifthLabel },
    ];

    const includeSeventh = sel7 || (sel9 && !selMaj && effectiveQuality !== 'sus4');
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

    if (sel9) {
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
    else if (effectiveQuality === 'dim') suffix = sel7 ? '°7' : '°';
    else if (effectiveQuality === 'sus4') suffix = sel7 ? '7sus4' : 'sus4';

    if (effectiveQuality !== 'sus4' && effectiveQuality !== 'dim') {
      if (selMaj && sel7 && sel9) suffix += 'maj9';
      else if (selMaj && sel7) suffix += 'maj7';
      else if (sel9 && includeSeventh) suffix += '9';
      else if (sel9 && !includeSeventh) suffix += 'add9';
      else if (sel7) suffix += '7';
    } else if (sel9) {
      suffix += 'add9';
    }

    const bassPc = mod12(orderedTones[0].midi);
    const bassName = getNoteName(bassPc, keyRootPc);
    const name = rootName + suffix + (invCount > 0 ? `/${bassName}` : '');

    let roman = romanBase;
    if (!roman && degreeIdx !== null && degreeIdx >= 0) {
      roman = getScaleDef(scaleBase, pentatonicOn).romans[degreeIdx] || '';
    }
    if (roman) {
      roman = roman.replace('°', '');
      if (effectiveQuality === 'minor') roman = roman.toLowerCase();
      else if (effectiveQuality === 'dim') roman = roman.toLowerCase() + (sel7 ? '°7' : '°');
      else if (effectiveQuality === 'major') roman = roman.toUpperCase();
      else if (effectiveQuality === 'sus4') roman += 'sus4';

      if (effectiveQuality !== 'sus4' && effectiveQuality !== 'dim') {
        if (selMaj && sel7 && sel9) roman += 'maj9';
        else if (selMaj && sel7) roman += 'maj7';
        else if (sel9 && includeSeventh) roman += '9';
        else if (sel9) roman += 'add9';
        else if (sel7) roman += '7';
      }
      if (invCount === 1) roman += ' (1st)';
      if (invCount === 2) roman += ' (2nd)';
    }

    let nashville = nashvilleBase;
    if (!nashville && degreeIdx !== null && degreeIdx >= 0) {
      nashville = getScaleDef(scaleBase, pentatonicOn).nashville[degreeIdx] || '';
    }
    if (nashville) {
      const num = nashville.replace(/[^0-9]/g, '');
      const q = effectiveQuality === 'minor' ? 'm' : effectiveQuality === 'dim' ? '°' : '';
      nashville = num + q;
      if (effectiveQuality === 'sus4') nashville += 'sus4';
      else if (effectiveQuality === 'dim' && sel7) nashville += '7';
      else if (selMaj && sel7 && sel9) nashville += 'maj9';
      else if (selMaj && sel7) nashville += 'maj7';
      else if (sel9 && includeSeventh) nashville += '9';
      else if (sel9) nashville += 'add9';
      else if (sel7) nashville += '7';
    }

    const chordPcRoles = new Map();
    tones.forEach((t) => {
      const pc = mod12(chordRootPc + t.semi);
      if (!chordPcRoles.has(pc)) chordPcRoles.set(pc, t.role);
    });

    return {
      name,
      roman,
      nashville,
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
   * Diatonic Chord Root Guide:
   * Returns pitch classes (0..11) whose built chord (using selectedChords)
   * has ALL of its notes inside the active scale.
   */
  function getValidDiatonicRoots(keyRootPc, scaleBase, pentatonicOn, selectedChords) {
    const scaleSet = new Set(getScalePitchClasses(keyRootPc, scaleBase, pentatonicOn));
    const valid = new Set();

    for (let pc = 0; pc < 12; pc++) {
      if (!scaleSet.has(pc)) continue;
      const chord = buildChord({
        chordRootPc: pc,
        rootMidi: 48 + pc,
        keyRootPc,
        scaleBase,
        pentatonicOn,
        selectedChords,
        useExplicitChords: true,
        inversion: 0,
      });
      const allInScale = chord.intervals.every((semi) => scaleSet.has(mod12(pc + semi)));
      if (allInScale) valid.add(pc);
    }

    return valid;
  }

  /**
   * Strictly harmonic analyzer for single notes, intervals, and free-play chords.
   */
  function analyzeActiveNotes(midiList, keyRootPc, scaleBase, pentatonicOn = false) {
    const uniqueMidis = Array.from(new Set(midiList)).sort((a, b) => a - b);
    if (uniqueMidis.length === 0) return null;

    const sc = getScaleDef(scaleBase, pentatonicOn);
    const scaleSet = new Set(getScalePitchClasses(keyRootPc, scaleBase, pentatonicOn));

    // Single note: role/color/symbol dynamically matches its role relative to active key!
    if (uniqueMidis.length === 1) {
      const m = uniqueMidis[0];
      const pc = mod12(m);
      const inScale = scaleSet.has(pc);
      const deg = getScaleDegreeIndex(pc, keyRootPc, scaleBase, pentatonicOn);
      const roleInfo = inScale
        ? getRoleForSemitone(pc - keyRootPc, { allowNinth: false, allowDim7: false })
        : { role: 'other', interval: 'Chr' };

      return {
        name: getMidiName(m, keyRootPc),
        roman: deg >= 0 ? sc.romans[deg] : 'Chr',
        nashville: deg >= 0 ? sc.nashville[deg] : '—',
        formula: [
          {
            role: roleInfo.role,
            interval: '', // Removed "Single Note" text per v1.3 spec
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

    // Two-note interval: color & symbol STRICTLY match the actual interval!
    if (uniqueMidis.length === 2) {
      const [a, b] = uniqueMidis;
      const semis = b - a;
      const upperInfo = getRoleForSemitone(semis, { allowNinth: semis === 14, allowDim7: false });

      return {
        name: `${getNoteName(a, keyRootPc)} + ${getNoteName(b, keyRootPc)}`,
        roman: `${toOrdinal(semis)} interval`,
        nashville: `${semis}`,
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

    // 3+ notes: chord recognition
    const pcs = Array.from(new Set(uniqueMidis.map(mod12)));
    const templates = [
      { id: 'maj',   suffix: '',     intervals: [0, 4, 7],        allowNinth: false, allowDim7: false },
      { id: 'min',   suffix: 'm',    intervals: [0, 3, 7],        allowNinth: false, allowDim7: false },
      { id: 'dim',   suffix: '°',    intervals: [0, 3, 6],        allowNinth: false, allowDim7: false },
      { id: 'sus4',  suffix: 'sus4', intervals: [0, 5, 7],        allowNinth: false, allowDim7: false },
      { id: 'maj7',  suffix: 'maj7', intervals: [0, 4, 7, 11],    allowNinth: false, allowDim7: false },
      { id: '7',     suffix: '7',    intervals: [0, 4, 7, 10],    allowNinth: false, allowDim7: false },
      { id: 'min7',  suffix: 'm7',   intervals: [0, 3, 7, 10],    allowNinth: false, allowDim7: false },
      { id: 'dim7',  suffix: '°7',   intervals: [0, 3, 6, 9],     allowNinth: false, allowDim7: true },
      { id: 'add9',  suffix: 'add9', intervals: [0, 4, 7, 2],     allowNinth: true,  allowDim7: false },
      { id: 'madd9', suffix: 'madd9',intervals: [0, 3, 7, 2],     allowNinth: true,  allowDim7: false },
    ];

    let best = null;
    for (const rootPc of pcs) {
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
      const deg = getScaleDegreeIndex(best.rootPc, keyRootPc, scaleBase, pentatonicOn);
      const rootName = getNoteName(best.rootPc, keyRootPc);
      const bassName = getNoteName(bassPc, keyRootPc);
      const opts = { allowNinth: best.tpl.allowNinth, allowDim7: best.tpl.allowDim7 };

      const chordPcRoles = new Map();
      best.tpl.intervals.forEach((iv) => {
        chordPcRoles.set(mod12(best.rootPc + iv), getRoleForSemitone(iv, opts).role);
      });

      return {
        name: rootName + best.tpl.suffix + (isInv ? `/${bassName}` : ''),
        roman: deg >= 0 ? sc.romans[deg] : 'Free',
        nashville: deg >= 0 ? sc.nashville[deg] : '—',
        chordPcRoles,
        formula: best.tpl.intervals.map((iv) => {
          const info = getRoleForSemitone(iv, opts);
          return {
            role: info.role,
            interval: info.interval,
            note: getNoteName(best.rootPc + iv, keyRootPc),
            symbol: ROLE_META[info.role].symbol,
          };
        }),
        notes: uniqueMidis.map((midi) => {
          const info = getRoleForSemitone(midi - best.rootPc, opts);
          return {
            midi,
            pc: mod12(midi),
            name: getNoteName(midi, keyRootPc),
            fullName: getMidiName(midi, keyRootPc),
            role: info.role,
            interval: info.interval,
            symbol: ROLE_META[info.role].symbol,
          };
        }),
      };
    }

    // Custom cluster: strictly mark roles relative to lowest note
    const rootMidi = uniqueMidis[0];
    return {
      name: uniqueMidis.map((m) => getNoteName(m, keyRootPc)).join(' – '),
      roman: 'Cluster',
      nashville: `${uniqueMidis.length}`,
      formula: uniqueMidis.map((m) => {
        const info = getRoleForSemitone(m - rootMidi);
        return {
          role: info.role,
          interval: info.interval,
          note: getNoteName(m, keyRootPc),
          symbol: ROLE_META[info.role].symbol,
        };
      }),
      notes: uniqueMidis.map((m) => {
        const info = getRoleForSemitone(m - rootMidi);
        return {
          midi: m,
          pc: mod12(m),
          name: getNoteName(m, keyRootPc),
          fullName: getMidiName(m, keyRootPc),
          role: info.role,
          interval: info.interval,
          symbol: ROLE_META[info.role].symbol,
        };
      }),
    };
  }

  window.Theory = {
    CIRCLE_OF_FIFTHS,
    SCALES,
    PENTATONIC,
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
    getValidDiatonicRoots,
    buildChord,
    analyzeActiveNotes,
  };
})();
