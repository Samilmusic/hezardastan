// A single-staff melody model (treble clef). Pure functions, so undo is just keeping old copies.
//
// Deliberate limits (shown to the user): one voice, treble clef, no ties or tuplets,
// accidentals written per note (no key signature), a note longer than the space left in
// its bar is drawn in place and flagged rather than split across the barline.
import { METERS } from './arranger.mjs';

export const DURATIONS = { w: 1920, h: 960, q: 480, e: 240, s: 120 };
export const DURATION_ORDER = ['w', 'h', 'q', 'e', 's'];
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
export const LOWEST_STEP = 3 * 7 + 5;   // A3
export const HIGHEST_STEP = 6 * 7 + 0;  // C6
export const TOP_LINE_STEP = 5 * 7 + 3; // F5
export const BOTTOM_LINE_STEP = 4 * 7 + 2; // E4

export const emptyScore = () => ({ notes: [] });

let counter = 0;
export const newId = () => 'n' + Date.now().toString(36) + (counter++).toString(36);

export function ticksOf(n) {
  return DURATIONS[n.dur] * (n.dot ? 1.5 : 1);
}

export function stepName(step) {
  return LETTERS[((step % 7) + 7) % 7] + Math.floor(step / 7);
}

export function midiOf(n) {
  if (n.rest) return null;
  const letter = ((n.step % 7) + 7) % 7;
  const octave = Math.floor(n.step / 7);
  return 12 * (octave + 1) + LETTER_PC[letter] + (n.acc || 0);
}

export function labelOf(n) {
  if (n.rest) return 'سکوت';
  return LETTERS[((n.step % 7) + 7) % 7] + (n.acc === 1 ? '♯' : n.acc === -1 ? '♭' : '') + Math.floor(n.step / 7);
}

export function clampStep(step) {
  return Math.max(LOWEST_STEP, Math.min(HIGHEST_STEP, Math.round(step)));
}

// ------------------------------------------------------------- edits (pure)
export function insertAt(score, index, note) {
  const notes = score.notes.slice();
  notes.splice(Math.max(0, Math.min(index, notes.length)), 0, { id: newId(), ...note });
  return { ...score, notes };
}
export function replaceAt(score, index, patch) {
  if (index < 0 || index >= score.notes.length) return score;
  const notes = score.notes.slice();
  notes[index] = { ...notes[index], ...patch };
  if (notes[index].rest) { delete notes[index].acc; }
  return { ...score, notes };
}
export function removeAt(score, index) {
  if (index < 0 || index >= score.notes.length) return score;
  const notes = score.notes.slice();
  notes.splice(index, 1);
  return { ...score, notes };
}

// ------------------------------------------------------------- bars
// Events per bar; tick is relative to the bar. Overflowing notes keep their length.
export function scoreBars(score, meter) {
  const barTicks = METERS[meter].barTicks;
  const bars = [];
  let at = 0;
  score.notes.forEach((n, index) => {
    const b = Math.floor(at / barTicks + 1e-9);
    while (bars.length <= b) bars.push({ events: [] });
    const tick = at - b * barTicks;
    const ticks = ticksOf(n);
    bars[b].events.push({ index, tick, ticks, midi: midiOf(n), rest: !!n.rest, overflow: tick + ticks > barTicks + 1e-9 });
    at += ticks;
  });
  return bars;
}

// Notes for display, with their bar and whether a natural sign is needed.
export function layout(score, meter) {
  const barTicks = METERS[meter].barTicks;
  let at = 0;
  const seen = new Map();
  let lastBar = -1;
  return score.notes.map((n, index) => {
    const bar = Math.floor(at / barTicks + 1e-9);
    if (bar !== lastBar) { seen.clear(); lastBar = bar; }
    const tick = at - bar * barTicks;
    const ticks = ticksOf(n);
    let showNatural = false;
    if (!n.rest) {
      const prior = seen.get(n.step);
      if (prior && prior !== 0 && !n.acc) showNatural = true;
      seen.set(n.step, n.acc || 0);
    }
    const item = { index, note: n, bar, tick, ticks, start: at, overflow: tick + ticks > barTicks + 1e-9, showNatural };
    at += ticks;
    return item;
  });
}

export function totalTicks(score) {
  return score.notes.reduce((s, n) => s + ticksOf(n), 0);
}

// Text form for import/export and tests: "C4:q D#4:e R:h E4:q."
export function toText(score) {
  return score.notes.map(n => (n.rest ? 'R' : stepName(n.step).replace(/\d+$/, m => (n.acc === 1 ? '#' : n.acc === -1 ? 'b' : '') + m)) + ':' + n.dur + (n.dot ? '.' : '')).join(' ');
}

export function fromText(text) {
  const notes = [];
  for (const tok of String(text).trim().split(/\s+/).filter(Boolean)) {
    const m = /^(?:(R)|([A-Ga-g])([#b]?)(\d)):([whqes])(\.?)$/.exec(tok);
    if (!m) throw new Error('نت «' + tok + '» خوانده نشد');
    if (m[1]) notes.push({ id: newId(), rest: true, dur: m[5], dot: !!m[6] });
    else {
      const step = Number(m[4]) * 7 + LETTERS.indexOf(m[2].toUpperCase());
      notes.push({ id: newId(), step: clampStep(step), acc: m[3] === '#' ? 1 : m[3] === 'b' ? -1 : 0, dur: m[5], dot: !!m[6] });
    }
  }
  return { notes };
}
