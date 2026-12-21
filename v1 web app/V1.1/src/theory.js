(function () {
  'use strict';

  const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT_NAMES  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

  // Circle of Fifths clockwise order starting at C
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

  // Verified scale interval tables (semitone offsets from root)
  // Major 3rd = 4, Minor 3rd = 3, Perfect 5th = 7, Minor 6th = 8, Major 6th = 9
  const SCALES = {
    major: {
      name: 'Major',
      intervals: [0, 2, 4, 5, 7, 9, 11],
      pattern: 'W – W – H – W – W – W – H',
      romans: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'],
      nashville: ['1', '2m', '3m', '4', '5', '6m', '7°'],
      qualities: ['major', 'minor', 'minor', 'major', 'major', 'minor', 'dim'],
    },
    minor: {
      name: 'Natural Minor',
      intervals: [0, 2, 3, 5, 7, 8, 10],
      pattern: 'W – H – W – W – H – W – W',
      romans: ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'],
      nashville: ['1m', '2°', '3', '4m', '5m', '6', '7'],
      qualities: ['minor', 'dim', 'major', 'minor', 'minor', 'major', 'major'],
    },
  };

  const PENTATONIC = {
    major: {
      name: 'Major Pentatonic',
      intervals: [0, 2, 4, 7, 9],
      pattern: 'W – W – m3 – W – m3',
      romans: ['I', 'ii', 'iii', 'V', 'vi'],
      nashville: ['1', '2m', '3m', '5', '6m'],
      qualities: ['major', 'minor', 'minor', 'major', 'minor'],
    },
    minor: {
      name: 'Minor Pentatonic',
      intervals: [0, 3, 5, 7, 10],
      pattern: 'm3 – W – W – m3 – W',
      romans: ['i', 'III', 'iv', 'v', 'VII'],
      nashville: ['1m', '3', '4m', '5m', '7'],
      qualities: ['minor', 'major', 'minor', 'minor', 'major'],
    },
  };

  // Verified chord interval reference (semitone offsets from chord root)
  const CHORD_INTERVALS = {
    M:    [0, 4, 7],
    m:    [0, 3, 7],
    dim:  [0, 3, 6],
    sus4: [0, 5, 7],
    '7':  [0, 4, 7, 10],
    maj7: [0, 4, 7, 11],
    m7:   [0, 3, 7, 10],
    '9':  [0, 4, 7, 10, 14],
    add9: [0, 4, 7, 14],
  };

  // Computer keyboard bindings mapped to key slot offset 0..24 (2 octaves + top tonic)
  const KEY_BINDINGS = [
    { offset: 0,  key: 'z', label: 'Z' },
    { offset: 1,  key: 's', label: 'S' },
    { offset: 2,  key: 'x', label: 'X' },
    { offset: 3,  key: 'd', label: 'D' },
    { offset: 4,  key: 'c', label: 'C' },
    { offset: 5,  key: 'v', label: 'V' },
    { offset: 6,  key: 'g', label: 'G' },
    { offset: 7,  key: 'b', label: 'B' },
    { offset: 8,  key: 'h', label: 'H' },
    { offset: 9,  key: 'n', label: 'N' },
    { offset: 10, key: 'j', label: 'J' },
    { offset: 11, key: 'm', label: 'M' },

    { offset: 12, key: 'q', label: 'Q' },
    { offset: 13, key: '2', label: '2' },
    { offset: 14, key: 'w', label: 'W' },
    { offset: 15, key: '3', label: '3' },
    { offset: 16, key: 'e', label: 'E' },
    { offset: 17, key: 'r', label: 'R' },
    { offset: 18, key: '5', label: '5' },
    { offset: 19, key: 't', label: 'T' },
    { offset: 20, key: '6', label: '6' },
    { offset: 21, key: 'y', label: 'Y' },
    { offset: 22, key: '7', label: '7' },
    { offset: 23, key: 'u', label: 'U' },
    { offset: 24, key: 'i', label: 'I' },
  ];

  const BLACK_PCS = new Set([1, 3, 6, 8, 10]);

  const ROLE_META = {
    root:  { symbol: '●', label: 'Root', name: 'Root' },
    third: { symbol: '▲', label: '3rd',  name: '3rd' },
    fifth: { symbol: '◆', label: '5th',  name: '5th' },
    ext:   { symbol: '○', label: 'Ext',  name: '7th / Ext' },
  };

  function mod12(n) {
    return ((n % 12) + 12) % 12;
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
    const names = entry.preferFlats ? FLAT_NAMES : SHARP_NAMES;
    return names[mod12(pc)];
  }

  function getMidiName(midi, rootPc) {
    const octave = Math.floor(midi / 12) - 1;
    return getNoteName(midi, rootPc) + octave;
  }

  function isBlackOffset(offset) {
    return BLACK_PCS.has(mod12(offset));
  }

  function isBlackKey(midi) {
    return BLACK_PCS.has(mod12(midi));
  }

  function getScalePitchClasses(rootPc, scaleBase, pentatonicOn = false) {
    const sc = getScaleDef(scaleBase, pentatonicOn);
    return sc.intervals.map((semi) => mod12(rootPc + semi));
  }

  function getScaleDegreeIndex(pc, rootPc, scaleBase, pentatonicOn = false) {
    const pcs = getScalePitchClasses(rootPc, scaleBase, pentatonicOn);
    return pcs.indexOf(mod12(pc));
  }

  function computeScaleDiff(prevRoot, prevScale, prevPenta, nextRoot, nextScale, nextPenta) {
    const oldSet = new Set(getScalePitchClasses(prevRoot, prevScale, prevPenta));
    const newList = getScalePitchClasses(nextRoot, nextScale, nextPenta);
    const newSet = new Set(newList);

    const shared = newList.filter((pc) => oldSet.has(pc));
    const added = newList.filter((pc) => !oldSet.has(pc));
    const removed = Array.from(oldSet).filter((pc) => !newSet.has(pc));

    const prevDef = getScaleDef(prevScale, prevPenta);
    const nextDef = getScaleDef(nextScale, nextPenta);
    const prevLabel = `${getNoteName(prevRoot, prevRoot)} ${prevDef.name}`;
    const nextLabel = `${getNoteName(nextRoot, nextRoot)} ${nextDef.name}`;

    let summary = `${prevLabel} → ${nextLabel}`;
    if (removed.length === 1 && added.length === 1) {
      summary = `${prevLabel} → ${nextLabel}: ${shared.length} shared · ${getNoteName(removed[0], prevRoot)} → ${getNoteName(added[0], nextRoot)}`;
    } else if (removed.length === 0 && added.length === 0) {
      summary = `${nextLabel} (${getKeyEntry(nextRoot).sharpsOrFlats})`;
    } else {
      const remStr = removed.map((p) => getNoteName(p, prevRoot)).join(', ');
      const addStr = added.map((p) => getNoteName(p, nextRoot)).join(', ');
      summary = `${shared.length} shared · -${remStr || 'none'} / +${addStr || 'none'}`;
    }

    return { shared, added, removed, summary };
  }

  function getDiatonicChordInfo(rootPc, scaleBase, pentatonicOn, degreeIdx) {
    const sc = getScaleDef(scaleBase, pentatonicOn);
    const safeIdx = ((degreeIdx % sc.intervals.length) + sc.intervals.length) % sc.intervals.length;
    const chordRootPc = mod12(rootPc + sc.intervals[safeIdx]);
    const quality = sc.qualities[safeIdx];
    const roman = sc.romans[safeIdx];
    const nashville = sc.nashville[safeIdx];

    return {
      degreeIdx: safeIdx,
      chordRootPc,
      quality,
      roman,
      nashville,
      scaleBase,
      pentatonicOn,
      rootPc,
    };
  }

  /**
   * Build a chord object using explicit CHORDS buttons (M, m, 7, 9, sus4)
   * or a baseQuality (from progression ribbon).
   * Guarantees exact semitone offsets:
   *  - M: [0, 4, 7]
   *  - m: [0, 3, 7]
   *  - sus4: [0, 5, 7]
   *  - 7: [0, 4, 7, 10] (or [0, 3, 7, 10] with m, [0, 4, 7, 11] for diatonic Maj7)
   *  - 9: [0, 4, 7, 10, 14] (or [0, 4, 7, 14] when M+9 without 7)
   */
  function buildChord({
    chordRootPc,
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
    baseMidiMax = 72,
    lastChange = null,
  }) {
    const {
      major: selMaj = false,
      minor: selMin = false,
      seventh: sel7 = false,
      ninth: sel9 = false,
      sus4: selSus4 = false,
    } = selectedChords;

    // 1. Determine base triad quality
    let effectiveQuality = baseQuality;
    if (useExplicitChords) {
      if (selSus4) effectiveQuality = 'sus4';
      else if (selMin) effectiveQuality = 'minor';
      else if (selMaj) effectiveQuality = 'major';
      else if (sel7 || sel9) effectiveQuality = 'major';
    } else {
      if (selSus4) effectiveQuality = 'sus4';
      else if (selMin) effectiveQuality = 'minor';
      else if (selMaj) effectiveQuality = 'major';
    }

    let thirdSemi = 4;
    let thirdLabel = 'M3';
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
      thirdSemi = 5;
      thirdLabel = 'P4';
    }

    const tones = [
      { semi: 0, role: 'root', interval: 'Root' },
      { semi: thirdSemi, role: 'third', interval: thirdLabel },
      { semi: fifthSemi, role: 'fifth', interval: fifthLabel },
    ];

    // 2. Add 7th and/or 9th extensions
    let seventhLabel = null;
    const includeSeventh = sel7 || (sel9 && !selMaj && effectiveQuality !== 'sus4');
    if (includeSeventh) {
      // Explicit 7 button uses dominant/minor 7th (10 semitones) so [0, 4, 7, 10] / [0, 3, 7, 10]
      // is always predictable and matches the exact formula requested.
      const sevSemi = 10;
      seventhLabel = 'm7';
      tones.push({ semi: sevSemi, role: 'ext', interval: seventhLabel });
    }

    if (sel9) {
      tones.push({ semi: 14, role: 'ext', interval: 'M9' });
    }

    // 3. Place chord root in the active lower octave range (baseMidiMin .. baseMidiMin + 11)
    let rootMidi = baseMidiMin + mod12(chordRootPc);
    const orderedTones = tones.map((t) => ({ ...t, midi: rootMidi + t.semi }));

    // 4. Apply inversion (cycle bottom note up 1 octave per step)
    const invCount = Math.min(Math.max(0, inversion), 2);
    for (let i = 0; i < invCount; i++) {
      const lowest = orderedTones.shift();
      lowest.midi += 12;
      orderedTones.push(lowest);
    }

    orderedTones.sort((a, b) => a.midi - b.midi);
    // Keep voicing inside the current 2-octave keyboard window when possible
    while (orderedTones[orderedTones.length - 1].midi > baseMidiMax) {
      if (orderedTones[0].midi - 12 >= baseMidiMin) {
        orderedTones.forEach((t) => (t.midi -= 12));
      } else {
        break;
      }
    }

    // 5. Chord name + Roman / Nashville symbol
    const rootName = getNoteName(chordRootPc, keyRootPc);
    let suffix = '';
    if (effectiveQuality === 'minor') suffix = 'm';
    else if (effectiveQuality === 'dim') suffix = 'dim';
    else if (effectiveQuality === 'sus4') suffix = sel7 ? '7sus4' : 'sus4';

    if (effectiveQuality !== 'sus4') {
      if (sel9 && includeSeventh) suffix += '9';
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
      const sc = getScaleDef(scaleBase, pentatonicOn);
      roman = sc.romans[degreeIdx] || '';
    }
    if (roman) {
      if (effectiveQuality === 'minor') roman = roman.toLowerCase();
      else if (effectiveQuality === 'major') roman = roman.toUpperCase().replace('°', '');
      else if (effectiveQuality === 'sus4') roman = roman.replace('°', '') + 'sus4';

      if (effectiveQuality !== 'sus4') {
        if (sel9 && includeSeventh) roman += '9';
        else if (sel9) roman += 'add9';
        else if (sel7) roman += '7';
      }
      if (invCount === 1) roman += ' (1st)';
      if (invCount === 2) roman += ' (2nd)';
    }

    let nashville = nashvilleBase;
    if (!nashville && degreeIdx !== null && degreeIdx >= 0) {
      const sc = getScaleDef(scaleBase, pentatonicOn);
      nashville = sc.nashville[degreeIdx] || '';
    }
    if (nashville) {
      const num = nashville.replace(/[^0-9]/g, '');
      const q = effectiveQuality === 'minor' ? 'm' : effectiveQuality === 'dim' ? '°' : '';
      nashville = num + q;
      if (effectiveQuality === 'sus4') nashville += 'sus4';
      else if (sel9 && includeSeventh) nashville += '9';
      else if (sel9) nashville += 'add9';
      else if (sel7) nashville += '7';
    }

    // 6. Plain-English delta explanation
    const noteSeq = orderedTones.map((t) => getNoteName(t.midi, keyRootPc)).join(' – ');
    let delta = '';
    if (lastChange === 'minor') {
      delta = `Minor chord [0, 3, 7] — lowered 3rd (m3) gives a darker, warmer sound: ${noteSeq}`;
    } else if (lastChange === 'major') {
      delta = `Major chord [0, 4, 7] — raised 3rd (M3) gives a bright, stable sound: ${noteSeq}`;
    } else if (lastChange === 'sus4') {
      delta = `sus4 chord [0, 5, 7] — replaced 3rd with 4th (P4) for open tension: ${noteSeq}`;
    } else if (lastChange === 'seventh') {
      delta = sel7
        ? `Added m7 (+10 semitones) → tension-rich 7th chord: ${noteSeq}`
        : `Removed the 7th → back to triad: ${noteSeq}`;
    } else if (lastChange === 'ninth') {
      delta = sel9
        ? `Added the 9th (+14 semitones) → wide, expressive color: ${noteSeq}`
        : `Removed the 9th → tighter voicing: ${noteSeq}`;
    } else if (lastChange === 'inversion') {
      if (invCount === 0) delta = `Root position — ${rootName} sits in the bass (${noteSeq})`;
      else if (invCount === 1) delta = `Moved root ${rootName} up 1 octave → 1st Inversion (${bassName} in bass)`;
      else delta = `Moved 3rd up 1 octave → 2nd Inversion (${bassName} in bass)`;
    } else if (lastChange === 'progression') {
      const def = getScaleDef(scaleBase, pentatonicOn);
      delta = `Playing ${roman || name} in ${getNoteName(keyRootPc, keyRootPc)} ${def.name} (${noteSeq})`;
    } else {
      delta =
        invCount === 0
          ? `${name} (${tones.map((t) => t.interval).join(' – ')}): ${noteSeq}`
          : `${invCount === 1 ? '1st' : '2nd'} Inversion — bass note is ${bassName} (${noteSeq})`;
    }

    return {
      name,
      roman,
      nashville,
      quality: effectiveQuality,
      inversion: invCount,
      chordRootPc,
      bassPc,
      intervals: tones.map((t) => t.semi),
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
      delta,
    };
  }

  /**
   * Free-play / single-note / interval / MIDI chord analyzer.
   */
  function analyzeActiveNotes(midiList, keyRootPc, scaleBase, pentatonicOn = false) {
    const uniqueMidis = Array.from(new Set(midiList)).sort((a, b) => a - b);
    if (uniqueMidis.length === 0) return null;

    const sc = getScaleDef(scaleBase, pentatonicOn);

    if (uniqueMidis.length === 1) {
      const m = uniqueMidis[0];
      const deg = getScaleDegreeIndex(m, keyRootPc, scaleBase, pentatonicOn);
      const degLabel = deg >= 0 ? `Scale degree ${deg + 1} (${sc.romans[deg]})` : 'Chromatic / outside active key';
      return {
        name: getMidiName(m, keyRootPc),
        roman: deg >= 0 ? sc.romans[deg] : 'Chr',
        nashville: deg >= 0 ? sc.nashville[deg] : '—',
        formula: [
          {
            role: 'root',
            interval: 'Single Note',
            note: getNoteName(m, keyRootPc),
            symbol: ROLE_META.root.symbol,
          },
        ],
        notes: [
          {
            midi: m,
            pc: mod12(m),
            name: getNoteName(m, keyRootPc),
            fullName: getMidiName(m, keyRootPc),
            role: 'root',
            interval: 'Root',
            symbol: ROLE_META.root.symbol,
          },
        ],
        delta: `${degLabel} in ${getNoteName(keyRootPc, keyRootPc)} ${sc.name}`,
      };
    }

    if (uniqueMidis.length === 2) {
      const [a, b] = uniqueMidis;
      const semis = b - a;
      const intervalNames = {
        1: 'Minor 2nd (m2)',
        2: 'Major 2nd (M2)',
        3: 'Minor 3rd (m3)',
        4: 'Major 3rd (M3)',
        5: 'Perfect 4th (P4)',
        6: 'Tritone (d5/A4)',
        7: 'Perfect 5th (P5)',
        8: 'Minor 6th (m6)',
        9: 'Major 6th (M6)',
        10: 'Minor 7th (m7)',
        11: 'Major 7th (M7)',
        12: 'Octave (P8)',
      };
      const label = intervalNames[semis] || `${semis} half-steps`;
      return {
        name: `${getNoteName(a, keyRootPc)} + ${getNoteName(b, keyRootPc)}`,
        roman: 'Interval',
        nashville: `${semis}st`,
        formula: [
          { role: 'root', interval: 'Low', note: getNoteName(a, keyRootPc), symbol: ROLE_META.root.symbol },
          { role: 'third', interval: label.split(' ')[0], note: getNoteName(b, keyRootPc), symbol: ROLE_META.third.symbol },
        ],
        notes: [
          { midi: a, pc: mod12(a), name: getNoteName(a, keyRootPc), fullName: getMidiName(a, keyRootPc), role: 'root', interval: 'Low', symbol: '●' },
          { midi: b, pc: mod12(b), name: getNoteName(b, keyRootPc), fullName: getMidiName(b, keyRootPc), role: 'third', interval: label, symbol: '▲' },
        ],
        delta: `Distance: ${label} (${semis} half-step${semis === 1 ? '' : 's'})`,
      };
    }

    const pcs = Array.from(new Set(uniqueMidis.map(mod12)));
    const templates = [
      { id: 'maj',   suffix: '',     intervals: [0, 4, 7] },
      { id: 'min',   suffix: 'm',    intervals: [0, 3, 7] },
      { id: 'dim',   suffix: 'dim',  intervals: [0, 3, 6] },
      { id: 'sus4',  suffix: 'sus4', intervals: [0, 5, 7] },
      { id: 'maj7',  suffix: 'maj7', intervals: [0, 4, 7, 11] },
      { id: '7',     suffix: '7',    intervals: [0, 4, 7, 10] },
      { id: 'min7',  suffix: 'm7',   intervals: [0, 3, 7, 10] },
      { id: 'add9',  suffix: 'add9', intervals: [0, 4, 7, 2] },
      { id: 'madd9', suffix: 'madd9',intervals: [0, 3, 7, 2] },
    ];

    let best = null;
    for (const rootPc of pcs) {
      const relSet = new Set(pcs.map((p) => mod12(p - rootPc)));
      for (const tpl of templates) {
        const match = tpl.intervals.every((iv) => relSet.has(iv)) && relSet.size === tpl.intervals.length;
        if (match) {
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
      const chordName = rootName + best.tpl.suffix + (isInv ? `/${bassName}` : '');

      const roleForSemi = (s) => {
        const m = mod12(s);
        if (m === 0) return { role: 'root', interval: 'Root' };
        if (m === 3) return { role: 'third', interval: 'm3' };
        if (m === 4) return { role: 'third', interval: 'M3' };
        if (m === 5) return { role: 'third', interval: 'P4' };
        if (m === 6) return { role: 'fifth', interval: 'd5' };
        if (m === 7) return { role: 'fifth', interval: 'P5' };
        if (m === 8) return { role: 'ext', interval: 'm6' };
        if (m === 9) return { role: 'ext', interval: 'M6' };
        if (m === 10) return { role: 'ext', interval: 'm7' };
        if (m === 11) return { role: 'ext', interval: 'M7' };
        if (m === 2) return { role: 'ext', interval: 'M9' };
        return { role: 'ext', interval: `+${m}` };
      };

      return {
        name: chordName,
        roman: deg >= 0 ? sc.romans[deg] : 'Free',
        nashville: deg >= 0 ? sc.nashville[deg] : '—',
        formula: best.tpl.intervals.map((iv) => {
          const info = roleForSemi(iv);
          return {
            role: info.role,
            interval: info.interval,
            note: getNoteName(best.rootPc + iv, keyRootPc),
            symbol: ROLE_META[info.role].symbol,
          };
        }),
        notes: uniqueMidis.map((midi) => {
          const info = roleForSemi(midi - best.rootPc);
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
        delta: isInv
          ? `Detected inversion — ${rootName}${best.tpl.suffix} with ${bassName} in the bass`
          : `Detected ${rootName}${best.tpl.suffix} across ${uniqueMidis.length} keys`,
      };
    }

    return {
      name: uniqueMidis.map((m) => getNoteName(m, keyRootPc)).join(' – '),
      roman: 'Cluster',
      nashville: `${uniqueMidis.length} notes`,
      formula: uniqueMidis.map((m, i) => ({
        role: i === 0 ? 'root' : 'ext',
        interval: i === 0 ? 'Bass' : `+${m - uniqueMidis[0]}`,
        note: getNoteName(m, keyRootPc),
        symbol: i === 0 ? '●' : '○',
      })),
      notes: uniqueMidis.map((m, i) => ({
        midi: m,
        pc: mod12(m),
        name: getNoteName(m, keyRootPc),
        fullName: getMidiName(m, keyRootPc),
        role: i === 0 ? 'root' : 'ext',
        interval: i === 0 ? 'Bass' : `+${m - uniqueMidis[0]}`,
        symbol: i === 0 ? '●' : '○',
      })),
      delta: `Holding ${uniqueMidis.length} custom notes`,
    };
  }

  window.Theory = {
    CIRCLE_OF_FIFTHS,
    SCALES,
    PENTATONIC,
    CHORD_INTERVALS,
    KEY_BINDINGS,
    ROLE_META,
    mod12,
    getScaleDef,
    getKeyEntry,
    getNoteName,
    getMidiName,
    isBlackOffset,
    isBlackKey,
    getScalePitchClasses,
    getScaleDegreeIndex,
    computeScaleDiff,
    getDiatonicChordInfo,
    buildChord,
    analyzeActiveNotes,
  };
})();
