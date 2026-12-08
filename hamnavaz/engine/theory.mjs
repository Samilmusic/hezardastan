// Chord symbols, keys and voicing for Hamnavaz. Pure functions; no DOM, no audio.

export const SHARP_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// Intervals above the root. Extensions above the octave are kept as written.
export const QUALITIES = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], sus2: [0, 2, 7], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10],
  add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], 9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8],
  5: [0, 7], mmaj7: [0, 3, 7, 11],
};
// The order shown in the chord-type picker (most used first).
export const QUALITY_MENU = ['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2', 'add9', 'm9', 'maj9', '9', '6', 'm6', 'dim', 'dim7', 'm7b5', 'aug', '7sus4', '5'];

export function pitchClass(name) {
  const m = /^([A-Ga-g])([#b]?)$/.exec(name);
  if (!m) return null;
  return (LETTER[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
}

function normaliseQuality(q) {
  return q.replace(/^maj$/i, '').replace(/^M(?=[679]|$)/, 'maj').replace(/^min/, 'm').replace(/^-/, 'm')
    .replace(/^Δ7?/, 'maj7').replace(/^º7$/, 'dim7').replace(/^º$/, 'dim').replace(/^ø7?$/, 'm7b5').replace(/^\+$/, 'aug')
    .replace(/^mi(?=\d|$)/, 'm');
}

// Parse one chord symbol such as "Am", "E7", "C/E", "Fmaj7". Returns null when unknown.
export function parseChord(symbol) {
  const clean = String(symbol).trim().replaceAll('♭', 'b').replaceAll('♯', '#');
  const m = /^([A-Ga-g][#b]?)([^/]*)(?:\/([A-Ga-g][#b]?))?$/.exec(clean);
  if (!m) return null;
  const quality = normaliseQuality(m[2]);
  if (!Object.hasOwn(QUALITIES, quality)) return null;
  const root = pitchClass(m[1]);
  const bass = m[3] ? pitchClass(m[3]) : root;
  const rootName = m[1][0].toUpperCase() + m[1].slice(1);
  return { root, quality, bass, rootName, bassName: m[3] ? m[3][0].toUpperCase() + m[3].slice(1) : null, intervals: QUALITIES[quality] };
}

export function chordLabel({ rootName, quality, bassName }) {
  return rootName + quality + (bassName ? '/' + bassName : '');
}

// "Am | Am | F | E7" or "Am:2 F E7" -> [{chord:'Am', bars:2}, ...]
export function parseProgression(text) {
  const digits = String(text).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6F0)).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660));
  const parts = digits.split(/[\s|,;،]+/).filter(Boolean);
  const out = [];
  for (const part of parts) {
    const m = /^(.+?)(?::(\d{1,2}))?$/.exec(part);
    const chord = parseChord(m[1]);
    const bars = m[2] ? Number(m[2]) : 1;
    if (!chord) throw new Error(`آکورد «${part}» شناخته نشد`);
    if (bars < 1 || bars > 8) throw new Error('طول هر آکورد بین ۱ تا ۸ میزان است');
    out.push({ chord: chordLabel(chord), bars });
  }
  return out;
}

export function formatProgression(blocks) {
  return blocks.map(b => b.chord + (b.bars > 1 ? ':' + b.bars : '')).join(' | ');
}

// Starting progressions from a key. Minor ones lean on what Iranian pop actually uses
// (i–VI–VII–i, i–iv–V7–i, the Andalusian descent); major ones on common ballad turns.
export const KEY_PROGRESSIONS = {
  minor: [
    { id: 'pop', label: 'پاپ مینور', degrees: [[0, 'm'], [8, ''], [10, ''], [0, 'm']] },
    { id: 'cadence', label: 'کادانس کامل', degrees: [[0, 'm'], [5, 'm'], [7, '7'], [0, 'm']] },
    { id: 'descent', label: 'فرود', degrees: [[0, 'm'], [10, ''], [8, ''], [7, '7']] },
    { id: 'ballad', label: 'بالاد', degrees: [[0, 'm'], [0, 'm'], [5, 'm'], [7, '7'], [8, 'maj7'], [7, '7']] },
  ],
  major: [
    { id: 'pop', label: 'پاپ ماژور', degrees: [[0, ''], [7, ''], [9, 'm'], [5, '']] },
    { id: 'cadence', label: 'کادانس کامل', degrees: [[0, ''], [5, ''], [7, '7'], [0, '']] },
    { id: 'ballad', label: 'بالاد', degrees: [[0, ''], [9, 'm'], [5, ''], [7, '']] },
    { id: 'soft', label: 'نرم', degrees: [[0, 'maj7'], [2, 'm7'], [5, 'maj7'], [7, 'sus4']] },
  ],
};

const FLAT_KEYS = new Set([5, 10, 3, 8, 1]);
export function spell(pc, preferFlat) {
  const sharp = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const flat = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  return (preferFlat ? flat : sharp)[(pc + 120) % 12];
}

export function keyProgression(tonicName, mode, id) {
  const tonic = pitchClass(tonicName);
  const set = KEY_PROGRESSIONS[mode] || KEY_PROGRESSIONS.minor;
  const item = set.find(p => p.id === id) || set[0];
  // Relative-major pitch class decides flats vs sharps.
  const major = mode === 'minor' ? (tonic + 3) % 12 : tonic;
  const flat = FLAT_KEYS.has(major) || tonicName.includes('b');
  return item.degrees.map(([d, q]) => ({ chord: spell(tonic + d, flat) + q, bars: 1 }));
}

// The chords that belong to a key: offered as one-tap additions.
export function diatonic(tonicName, mode) {
  const tonic = pitchClass(tonicName);
  const major = mode === 'minor' ? (tonic + 3) % 12 : tonic;
  const flat = FLAT_KEYS.has(major) || tonicName.includes('b');
  const steps = mode === 'minor'
    ? [[0, 'm'], [2, 'dim'], [3, ''], [5, 'm'], [7, '7'], [8, ''], [10, ''], [7, 'm']]
    : [[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm'], [11, 'dim'], [7, '7']];
  return steps.map(([d, q]) => spell(tonic + d, flat) + q);
}

// ---------------------------------------------------------------- voicing
const BASS_LOW = 33, BASS_HIGH = 45;   // A1..A2: the deep register the grand is chosen for
const RH_LOW = 55, RH_HIGH = 76;       // G3..E5: warm middle of the piano, under a singer

export function bassNote(chord) {
  let n = BASS_LOW + ((chord.bass - BASS_LOW) % 12 + 12) % 12;
  if (n > BASS_HIGH) n -= 12;
  return n;
}

function candidates(chord) {
  // Pitch classes for the right hand: drop the root when the chord is rich, keep 3rd/7th colour.
  let pcs = chord.intervals.map(i => (chord.root + i) % 12);
  pcs = [...new Set(pcs)];
  if (pcs.length > 4) pcs = pcs.filter(p => p !== chord.root || pcs.length <= 4).slice(0, 4);
  const out = [];
  // All close-ish voicings: choose a lowest note in range then stack remaining pcs upward.
  for (let low = RH_LOW; low <= RH_LOW + 11; low++) {
    if (!pcs.includes(low % 12)) continue;
    const notes = [low];
    let cursor = low;
    const rest = pcs.filter(p => p !== low % 12);
    // Try every rotation of the remaining pitch classes for different spacings.
    for (const order of permutations(rest)) {
      const stack = [low];
      cursor = low;
      for (const p of order) {
        let n = cursor + 1;
        while (n % 12 !== p) n++;
        stack.push(n);
        cursor = n;
      }
      if (stack.at(-1) <= RH_HIGH && stack.at(-1) - stack[0] <= 14) out.push(stack);
    }
    void notes;
  }
  return out;
}

function permutations(a) {
  if (a.length <= 1) return [a];
  return a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
}

// Choose the right-hand voicing that moves least from the previous one and sits mid-register.
export function voice(chord, previous) {
  const options = candidates(chord);
  if (!options.length) return chord.intervals.map(i => 60 + ((chord.root + i) % 12));
  const centre = 65;
  const cost = v => {
    const mid = (v[0] + v.at(-1)) / 2;
    let c = Math.abs(mid - centre) * 0.35 + (v.at(-1) - v[0]) * 0.05;
    if (previous?.length) {
      for (const n of v) c += Math.min(...previous.map(p => Math.abs(p - n))) * 0.8;
      c += Math.abs(v.at(-1) - previous.at(-1)) * 0.4; // keep the top line smooth
    }
    return c;
  };
  return options.sort((a, b) => cost(a) - cost(b) || a[0] - b[0])[0];
}

export function sameHarmony(a, b) {
  if (!a || !b) return false;
  const key = c => c.bass + ':' + c.intervals.map(i => (c.root + i) % 12).sort((x, y) => x - y).join(',');
  return key(a) === key(b);
}

export function midiName(n) {
  return ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][n % 12] + (Math.floor(n / 12) - 1);
}
