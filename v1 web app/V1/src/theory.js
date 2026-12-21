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
    pentatonic: {
      name: 'Pentatonic',
      intervals: [0, 2, 4, 7, 9],
      pattern: 'W – W – m3 – W – m3',
      romans: ['I', 'ii', 'iii', 'V', 'vi'],
      nashville: ['1', '2m', '3m', '5', '6m'],
      qualities: ['major', 'minor', 'minor', 'major', 'minor'],
    },
  };

  const KEY_BINDINGS = [
    { midi: 48, key: 'z', label: 'Z' }, { midi: 49, key: 's', label: 'S' },
    { midi: 50, key: 'x', label: 'X' }, { midi: 51, key: 'd', label: 'D' },
    { midi: 52, key: 'c', label: 'C' }, { midi: 53, key: 'v', label: 'V' },
    { midi: 54, key: 'g', label: 'G' }, { midi: 55, key: 'b', label: 'B' },
    { midi: 56, key: 'h', label: 'H' }, { midi: 57, key: 'n', label: 'N' },
    { midi: 58, key: 'j', label: 'J' }, { midi: 59, key: 'm', label: 'M' },
    { midi: 60, key: 'q', label: 'Q' }, { midi: 61, key: '2', label: '2' },
    { midi: 62, key: 'w', label: 'W' }, { midi: 63, key: '3', label: '3' },
    { midi: 64, key: 'e', label: 'E' }, { midi: 65, key: 'r', label: 'R' },
    { midi: 66, key: '5', label: '5' }, { midi: 67, key: 't', label: 'T' },
    { midi: 68, key: '6', label: '6' }, { midi: 69, key: 'y', label: 'Y' },
    { midi: 70, key: '7', label: '7' }, { midi: 71, key: 'u', label: 'U' },
    { midi: 72, key: 'i', label: 'I' },
  ];

  const BLACK_PCS = new Set([1, 3, 6, 8, 10]);
  const MIDI_MIN = 48;
  const MIDI_MAX = 72;

  const ROLE_META = {
    root:  { symbol: '●', label: 'Root', name: 'Root' },
    third: { symbol: '▲', label: '3rd',  name: '3rd' },
    fifth: { symbol: '◆', label: '5th',  name: '5th' },
    ext:   { symbol: '○', label: 'Ext',  name: '7th / Ext' },
  };

  function mod12(n) { return ((n % 12) + 12) % 12; }
  function getKeyEntry(rootPc) { return CIRCLE_OF_FIFTHS.find((k) => k.pc === mod12(rootPc)) || CIRCLE_OF_FIFTHS[0]; }
  function getNoteName(pc, rootPc) { const entry = getKeyEntry(rootPc); return (entry.preferFlats ? FLAT_NAMES : SHARP_NAMES)[mod12(pc)]; }
  function getMidiName(midi, rootPc) { return getNoteName(midi, rootPc) + (Math.floor(midi / 12) - 1); }
  function isBlackKey(midi) { return BLACK_PCS.has(mod12(midi)); }
  function getScalePitchClasses(rootPc, scaleId) { return (SCALES[scaleId] || SCALES.major).intervals.map((semi) => mod12(rootPc + semi)); }
  function getScaleDegreeIndex(pc, rootPc, scaleId) { return getScalePitchClasses(rootPc, scaleId).indexOf(mod12(pc)); }

  function computeScaleDiff(prevRoot, prevScale, nextRoot, nextScale) {
    const oldSet = new Set(getScalePitchClasses(prevRoot, prevScale));
    const newList = getScalePitchClasses(nextRoot, nextScale);
    const newSet = new Set(newList);
    const shared = newList.filter((pc) => oldSet.has(pc));
    const added = newList.filter((pc) => !oldSet.has(pc));
    const removed = Array.from(oldSet).filter((pc) => !newSet.has(pc));
    const prevLabel = `${getNoteName(prevRoot, prevRoot)} ${SCALES[prevScale].name}`;
    const nextLabel = `${getNoteName(nextRoot, nextRoot)} ${SCALES[nextScale].name}`;
    let summary = `${prevLabel} → ${nextLabel}`;
    if (removed.length === 1 && added.length === 1) {
      summary = `${prevLabel} → ${nextLabel}: ${shared.length} notes stay the same · ${getNoteName(removed[0], prevRoot)} → ${getNoteName(added[0], nextRoot)}`;
    } else if (removed.length === 0 && added.length === 0) {
      summary = `${nextLabel} (${getKeyEntry(nextRoot).sharpsOrFlats})`;
    } else {
      summary = `${shared.length} shared · -${removed.map((p) => getNoteName(p, prevRoot)).join(', ') || 'none'} / +${added.map((p) => getNoteName(p, nextRoot)).join(', ') || 'none'}`;
    }
    return { shared, added, removed, summary };
  }

  function getDiatonicChordInfo(rootPc, scaleId, degreeIdx) {
    const sc = SCALES[scaleId] || SCALES.major;
    const safeIdx = ((degreeIdx % sc.intervals.length) + sc.intervals.length) % sc.intervals.length;
    return { degreeIdx: safeIdx, chordRootPc: mod12(rootPc + sc.intervals[safeIdx]), quality: sc.qualities[safeIdx], roman: sc.romans[safeIdx], nashville: sc.nashville[safeIdx], scaleId, rootPc };
  }

  function isDiatonicMaj7(scaleId, degreeIdx) {
    if (scaleId === 'major') return degreeIdx === 0 || degreeIdx === 3;
    if (scaleId === 'minor') return degreeIdx === 2 || degreeIdx === 5;
    if (scaleId === 'pentatonic') return degreeIdx === 0;
    return false;
  }

  function buildChord({ chordRootPc, baseQuality = 'major', romanBase = '', nashvilleBase = '', keyRootPc = 0, scaleId = 'major', degreeIdx = null, modifiers = {}, inversion = 0, lastChange = null }) {
    const { minor = false, seventh = false, sus4 = false, ninth = false } = modifiers;
    let thirdSemi = baseQuality === 'major' ? 4 : 3;
    let fifthSemi = baseQuality === 'dim' ? 6 : 7;
    let effectiveQuality = baseQuality;
    let thirdLabel = baseQuality === 'major' ? 'M3' : 'm3';
    let fifthLabel = baseQuality === 'dim' ? 'd5' : 'P5';

    if (sus4) { thirdSemi = 5; thirdLabel = 'P4'; effectiveQuality = 'sus4'; }
    else if (minor && baseQuality === 'major') { thirdSemi = 3; thirdLabel = 'm3'; effectiveQuality = 'minor'; }

    const tones = [
      { semi: 0, role: 'root', interval: 'Root' },
      { semi: thirdSemi, role: 'third', interval: thirdLabel },
      { semi: fifthSemi, role: 'fifth', interval: fifthLabel },
    ];
    let seventhLabel = null;
    if (seventh) {
      const useMaj7 = !minor && effectiveQuality !== 'minor' && effectiveQuality !== 'dim' && degreeIdx !== null && isDiatonicMaj7(scaleId, degreeIdx);
      seventhLabel = useMaj7 ? 'M7' : 'm7';
      tones.push({ semi: useMaj7 ? 11 : 10, role: 'ext', interval: seventhLabel });
    }
    if (ninth) tones.push({ semi: 14, role: 'ext', interval: 'M9' });

    const baseMidi = 48 + mod12(chordRootPc);
    const orderedTones = tones.map((t) => ({ ...t, midi: baseMidi + t.semi }));
    const invCount = Math.min(Math.max(0, inversion), 2);
    for (let i = 0; i < invCount; i++) {
      const lowest = orderedTones.shift();
      lowest.midi += 12;
      orderedTones.push(lowest);
    }
    orderedTones.sort((a, b) => a.midi - b.midi);
    while (orderedTones[orderedTones.length - 1].midi > MIDI_MAX) {
      if (orderedTones[0].midi - 12 >= MIDI_MIN) orderedTones.forEach((t) => (t.midi -= 12));
      else { orderedTones[orderedTones.length - 1].midi -= 12; orderedTones.sort((a, b) => a.midi - b.midi); }
    }

    const rootName = getNoteName(chordRootPc, keyRootPc);
    let suffix = effectiveQuality === 'minor' ? 'm' : effectiveQuality === 'dim' ? 'dim' : '';
    if (sus4) suffix += seventh ? '7sus4' : 'sus4';
    else if (seventh && ninth) suffix += seventhLabel === 'M7' ? 'maj9' : '9';
    else if (seventh) suffix += seventhLabel === 'M7' ? 'maj7' : '7';
    else if (ninth) suffix += 'add9';

    const bassName = getNoteName(mod12(orderedTones[0].midi), keyRootPc);
    const name = rootName + suffix + (invCount > 0 ? `/${bassName}` : '');
    let roman = romanBase;
    if (roman) {
      if (effectiveQuality === 'minor' && baseQuality === 'major') roman = roman.toLowerCase();
      else if (sus4) roman += 'sus4';
      if (seventh && ninth) roman += seventhLabel === 'M7' ? 'maj9' : '9';
      else if (seventh) roman += seventhLabel === 'M7' ? 'maj7' : '7';
      else if (ninth) roman += 'add9';
      if (invCount === 1) roman += ' (1st)';
      if (invCount === 2) roman += ' (2nd)';
    }
    let nashville = nashvilleBase;
    if (nashville) {
      const num = nashville.replace(/[^0-9]/g, '');
      const q = effectiveQuality === 'minor' ? 'm' : effectiveQuality === 'dim' ? '°' : '';
      nashville = num + q;
      if (sus4) nashville += 'sus4';
      if (seventh && ninth) nashville += seventhLabel === 'M7' ? 'Δ9' : '9';
      else if (seventh) nashville += seventhLabel === 'M7' ? 'Δ7' : '7';
      else if (ninth) nashville += 'add9';
    }

    const toneList = orderedTones.map((t) => getNoteName(t.midi, keyRootPc)).join(' – ');
    let delta = invCount === 0 ? `Stacked ${effectiveQuality} chord tones: ${toneList}` : `${invCount === 1 ? '1st' : '2nd'} Inversion — bass note is ${bassName}`;
    if (lastChange === 'minor') delta = minor ? `Lowered the 3rd by 1 half-step → Major turned Minor` : `Restored natural 3rd for ${rootName}${suffix}`;
    else if (lastChange === 'sus4') delta = sus4 ? `Replaced the 3rd with the 4th (+1 half-step) → sus4` : `Resolved the 4th back down to the 3rd`;
    else if (lastChange === 'seventh') delta = seventh ? `Added ${seventhLabel} → 7th chord` : `Removed the 7th → back to triad`;
    else if (lastChange === 'ninth') delta = ninth ? `Added the 9th (2nd an octave up) → lush color` : `Removed the 9th`;
    else if (lastChange === 'inversion') delta = invCount === 0 ? `Back to Root position` : `Moved bottom note up 1 octave → ${invCount === 1 ? '1st' : '2nd'} Inversion (${bassName} in bass)`;

    return {
      name, roman, nashville, quality: effectiveQuality, inversion: invCount, chordRootPc, bassPc: mod12(orderedTones[0].midi),
      notes: orderedTones.map((t) => ({ midi: t.midi, pc: mod12(t.midi), name: getNoteName(t.midi, keyRootPc), fullName: getMidiName(t.midi, keyRootPc), role: t.role, interval: t.interval, symbol: ROLE_META[t.role].symbol })),
      formula: tones.map((t) => ({ role: t.role, interval: t.interval, note: getNoteName(chordRootPc + t.semi, keyRootPc), symbol: ROLE_META[t.role].symbol })),
      delta,
    };
  }

  function analyzeActiveNotes(midiList, keyRootPc, scaleId) {
    const uniqueMidis = Array.from(new Set(midiList)).sort((a, b) => a - b);
    if (!uniqueMidis.length) return null;
    const sc = SCALES[scaleId] || SCALES.major;
    if (uniqueMidis.length === 1) {
      const m = uniqueMidis[0];
      const deg = getScaleDegreeIndex(m, keyRootPc, scaleId);
      return {
        name: getMidiName(m, keyRootPc), roman: deg >= 0 ? sc.romans[deg] : 'Chr', nashville: deg >= 0 ? sc.nashville[deg] : '—',
        formula: [{ role: 'root', interval: 'Single Note', note: getNoteName(m, keyRootPc), symbol: '●' }],
        notes: [{ midi: m, pc: mod12(m), name: getNoteName(m, keyRootPc), fullName: getMidiName(m, keyRootPc), role: 'root', interval: 'Root', symbol: '●' }],
        delta: `${deg >= 0 ? `Scale degree ${deg + 1} (${sc.romans[deg]})` : 'Chromatic'} in ${getNoteName(keyRootPc, keyRootPc)} ${sc.name}`,
      };
    }
    return {
      name: uniqueMidis.map((m) => getNoteName(m, keyRootPc)).join(' – '), roman: 'Free', nashville: `${uniqueMidis.length}`,
      formula: uniqueMidis.map((m, i) => ({ role: i === 0 ? 'root' : 'ext', interval: i === 0 ? 'Bass' : `+${m - uniqueMidis[0]}`, note: getNoteName(m, keyRootPc), symbol: i === 0 ? '●' : '○' })),
      notes: uniqueMidis.map((m, i) => ({ midi: m, pc: mod12(m), name: getNoteName(m, keyRootPc), fullName: getMidiName(m, keyRootPc), role: i === 0 ? 'root' : 'ext', interval: `+${m - uniqueMidis[0]}`, symbol: i === 0 ? '●' : '○' })),
      delta: `Holding ${uniqueMidis.length} notes`,
    };
  }

  window.Theory = { CIRCLE_OF_FIFTHS, SCALES, KEY_BINDINGS, MIDI_MIN, MIDI_MAX, ROLE_META, mod12, getKeyEntry, getNoteName, getMidiName, isBlackKey, getScalePitchClasses, getScaleDegreeIndex, computeScaleDiff, getDiatonicChordInfo, buildChord, analyzeActiveNotes };
})();
