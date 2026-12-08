// "Sing, I'll accompany": pitch tracking, note segmentation, key and tempo estimation and a
// one-chord-per-bar harmonisation. Pure functions (no audio APIs), so they run in tests too.
// Everything is deterministic: the same singing gives the same chords.
import { PPQ, METERS } from './arranger.mjs';
import { spell, parseChord } from './theory.mjs';
import { newId } from './score.mjs';

// ------------------------------------------------------------------ pitch (YIN)
// buf: Float32Array of one frame. Returns { f0, clarity } or null for silence / no clear pitch.
export function yin(buf, sr, { fmin = 70, fmax = 1100, threshold = 0.15, minRms = 0.008 } = {}) {
  const n = buf.length;
  let rms = 0;
  for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / n);
  if (rms < minRms) return null;
  const maxLag = Math.min(Math.floor(sr / fmin), Math.floor(n / 2));
  const minLag = Math.max(2, Math.floor(sr / fmax));
  const W = n - maxLag;
  const d = new Float32Array(maxLag + 1);
  for (let lag = 1; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + lag]; s += x * x; }
    d[lag] = s;
  }
  // cumulative mean normalised difference
  const c = new Float32Array(maxLag + 1);
  c[0] = 1;
  let run = 0;
  for (let lag = 1; lag <= maxLag; lag++) { run += d[lag]; c[lag] = run > 0 ? d[lag] * lag / run : 1; }
  let lag = -1;
  for (let t = minLag; t <= maxLag; t++) {
    if (c[t] < threshold) { while (t + 1 <= maxLag && c[t + 1] < c[t]) t++; lag = t; break; }
  }
  if (lag < 0) return null;
  // parabolic interpolation around the minimum
  let x = lag;
  if (lag > 1 && lag < maxLag) {
    const a = c[lag - 1], b = c[lag], e = c[lag + 1];
    const den = a + e - 2 * b;
    if (den > 0) x = lag + (a - e) / (2 * den);
  }
  return { f0: sr / x, clarity: 1 - c[lag], rms };
}

export const midiOfHz = f => 69 + 12 * Math.log2(f / 440);

// ------------------------------------------------------------------ notes from a pitch track
// frames: [{ t (seconds), midi (float) | null }], evenly spaced. Returns notes [{ t, dur, midi }]
// and the singer's overall tuning offset in cents (a choir-style "everyone is a bit flat" correction).
export function segmentNotes(frames, { minDur = 0.09, hop } = {}) {
  if (!frames.length) return { notes: [], tuning: 0 };
  hop = hop ?? (frames.length > 1 ? (frames.at(-1).t - frames[0].t) / (frames.length - 1) : 0.03);
  // median filter (5) on voiced runs; unvoiced frames stay null
  const raw = frames.map(f => f.midi);
  const med = raw.map((v, i) => {
    if (v == null) return null;
    const w = raw.slice(Math.max(0, i - 2), i + 3).filter(x => x != null).sort((a, b) => a - b);
    return w[w.length >> 1];
  });
  // octave jumps of a single short span are tracking errors: fold them back toward neighbours
  for (let i = 1; i < med.length - 1; i++) {
    const a = med[i - 1], v = med[i], b = med[i + 1];
    if (v == null || a == null || b == null) continue;
    if (Math.abs(v - a - 12) < 1.2 && Math.abs(v - b - 12) < 1.2) med[i] = v - 12;
    if (Math.abs(v - a + 12) < 1.2 && Math.abs(v - b + 12) < 1.2) med[i] = v + 12;
  }
  // global tuning: median distance to the nearest semitone
  const dev = med.filter(v => v != null).map(v => v - Math.round(v)).sort((a, b) => a - b);
  const tuning = dev.length ? dev[dev.length >> 1] : 0;
  const notes = [];
  let cur = null, pending = null, pendingCount = 0;
  const close = (endT) => {
    if (cur && endT - cur.t >= minDur) notes.push({ t: cur.t, dur: endT - cur.t, midi: cur.midi });
    cur = null;
  };
  med.forEach((v, i) => {
    const t = frames[i].t;
    if (v == null) { close(t); pending = null; pendingCount = 0; return; }
    const m = Math.round(v - tuning);
    if (!cur) { cur = { t, midi: m }; return; }
    if (m === cur.midi) { pending = null; pendingCount = 0; return; }
    // a new pitch needs three frames in a row (about 70-90 ms) to count, so slides and vibrato do not split notes
    if (pending === m) pendingCount++; else { pending = m; pendingCount = 1; }
    if (pendingCount >= 3) {
      const startT = frames[i - 2].t;
      close(startT);
      cur = { t: startT, midi: m };
      pending = null; pendingCount = 0;
    }
  });
  close(frames.at(-1).t + hop);
  // merge a same-pitch note re-entered after a tiny gap (breath noise)
  const merged = [];
  for (const n of notes) {
    const p = merged.at(-1);
    if (p && p.midi === n.midi && n.t - (p.t + p.dur) < 0.07) p.dur = n.t + n.dur - p.t;
    else merged.push({ ...n });
  }
  return { notes: merged, tuning: Math.round(tuning * 100) };
}

// ------------------------------------------------------------------ key (Krumhansl–Kessler)
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
function corr(a, b) {
  const ma = a.reduce((s, x) => s + x, 0) / 12, mb = b.reduce((s, x) => s + x, 0) / 12;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < 12; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return da && db ? num / Math.sqrt(da * db) : 0;
}
export function detectKey(notes) {
  const h = new Array(12).fill(0);
  for (const n of notes) h[((n.midi % 12) + 12) % 12] += Math.min(n.dur, 1.5);
  // the last note and the first note often name the tonic in a sung phrase
  if (notes.length) { h[((notes.at(-1).midi % 12) + 12) % 12] += 0.6; h[((notes[0].midi % 12) + 12) % 12] += 0.3; }
  const all = [];
  for (let k = 0; k < 12; k++) {
    const rot = p => p.map((_, i) => p[(i - k + 12) % 12]);
    all.push({ tonic: k, mode: 'major', r: corr(h, rot(KK_MAJOR)) });
    all.push({ tonic: k, mode: 'minor', r: corr(h, rot(KK_MINOR)) });
  }
  all.sort((a, b) => b.r - a.r);
  const best = all[0];
  const flat = new Set([5, 10, 3, 8, 1]).has(best.mode === 'minor' ? (best.tonic + 3) % 12 : best.tonic);
  return { ...best, name: spell(best.tonic, flat), flat, confidence: Math.max(0, Math.min(1, (best.r - all[1].r) * 4 + best.r * 0.5)) };
}

// ------------------------------------------------------------------ tempo
// Fits an eighth-note grid to the note onsets. Prior: sung accompaniment tempos sit around 70–100.
export function estimateTempo(notes, { min = 56, max = 132 } = {}) {
  if (notes.length < 3) return { bpm: 80, t0: notes[0]?.t ?? 0, fit: 0 };
  const t0 = notes[0].t;
  let best = { bpm: 80, fit: -Infinity };
  for (let bpm = min; bpm <= max; bpm++) {
    const e = 30 / bpm; // eighth
    let s = 0, w = 0;
    for (const n of notes) {
      const x = (n.t - t0) / e;
      const err = Math.abs(x - Math.round(x));      // 0 .. 0.5 eighths
      const weight = Math.min(1, n.dur / e);
      s += weight * (1 - 4 * err * err * 2); w += weight;
    }
    const prior = Math.exp(-(((bpm - 84) / 30) ** 2));
    const fit = s / w * 0.85 + prior * 0.15;
    if (fit > best.fit + 1e-9) best = { bpm, fit };
  }
  return { bpm: best.bpm, t0, fit: +best.fit.toFixed(3) };
}

// ------------------------------------------------------------------ quantise to the bar grid
// Notes to ticks (sixteenth grid), starting at bar 1 beat 1 = the first sung note.
export function quantize(notes, bpm, t0) {
  const sec16 = 15 / bpm;
  const q = notes.map(n => ({ midi: n.midi, start: Math.round((n.t - t0) / sec16) * 120, end: Math.round((n.t + n.dur - t0) / sec16) * 120 }));
  const out = [];
  for (const n of q) {
    const p = out.at(-1);
    if (p && n.start <= p.start) { if (n.end > p.end) p.end = n.end; continue; } // two onsets on one slot: keep the first
    if (p && p.end > n.start) p.end = n.start;
    out.push({ ...n, end: Math.max(n.end, n.start + 120) });
  }
  return out.map(n => ({ midi: n.midi, tick: n.start, dur: n.end - n.start }));
}

// ------------------------------------------------------------------ harmonisation
const SETS = {
  minor: {
    simple: [[0, 'm', 'i'], [5, 'm', 'iv'], [7, '7', 'V'], [8, '', 'VI']],
    pop: [[0, 'm', 'i'], [5, 'm', 'iv'], [7, '7', 'V'], [8, '', 'VI'], [3, '', 'III'], [10, '', 'VII']],
  },
  major: {
    simple: [[0, '', 'I'], [5, '', 'IV'], [7, '', 'V'], [9, 'm', 'vi']],
    pop: [[0, '', 'I'], [5, '', 'IV'], [7, '', 'V'], [9, 'm', 'vi'], [2, 'm', 'ii'], [4, 'm', 'iii']],
  },
};
// How natural one function is after another, in pop / Iranian pop practice.
const MOVE = {
  'V>i': 0.45, 'V>I': 0.45, 'V>vi': 0.2, 'V>VI': 0.2, 'iv>V': 0.3, 'IV>V': 0.3, 'ii>V': 0.35, 'IV>I': 0.2, 'iv>i': 0.2,
  'VI>V': 0.25, 'VI>iv': 0.2, 'VI>VII': 0.25, 'VII>III': 0.3, 'VII>i': 0.2, 'III>VI': 0.25, 'III>iv': 0.15, 'i>VII': 0.2,
  'i>iv': 0.15, 'i>VI': 0.15, 'I>IV': 0.15, 'I>V': 0.15, 'I>vi': 0.15, 'vi>IV': 0.25, 'vi>ii': 0.2, 'iii>vi': 0.2,
  'V>IV': -0.25, 'V>iv': -0.25, 'V>ii': -0.2,
};
const COLOUR = { m: 'm7', '': 'maj7', '7': '7' };

// melody: [{ midi, tick, dur }]. Returns { style: [{ chord, bars }] } for 'simple', 'pop' and 'colour'.
export function harmonize(melody, key, meter = '4/4', { maxBars = 16 } = {}) {
  const m = METERS[meter];
  const lastTick = melody.reduce((s, n) => Math.max(s, n.tick + n.dur), 0);
  const bars = Math.max(1, Math.min(maxBars, Math.ceil(lastTick / m.barTicks - 0.15)));
  const scale = (key.mode === 'minor' ? [0, 2, 3, 5, 7, 8, 10, 11] : [0, 2, 4, 5, 7, 9, 11]).map(i => (key.tonic + i) % 12);
  const strong = t => { const p = t % m.barTicks; return p === 0 ? 1.6 : m.groups.some(g => g * 240 === p) ? 1.25 : 1; };
  const fitFor = (cands) => Array.from({ length: bars }, (_, b) => {
    const from = b * m.barTicks, to = from + m.barTicks;
    const inBar = melody.filter(n => n.tick < to && n.tick + n.dur > from);
    return cands.map(c => {
      const tones = parseChord(c.name).intervals.map(i => (c.root + i) % 12);
      let s = 0, w = 0;
      for (const n of inBar) {
        const len = Math.min(to, n.tick + n.dur) - Math.max(from, n.tick);
        const weight = (len / PPQ) * (n.tick >= from ? strong(n.tick) : 0.8);
        const pc = ((n.midi % 12) + 12) % 12;
        s += weight * (tones.includes(pc) ? 1 : scale.includes(pc) ? -0.15 : -0.8); w += weight;
      }
      return w ? s / w : 0;
    });
  });
  const variant = (setName) => {
    const flat = key.flat;
    const cands = SETS[key.mode][setName].map(([d, q, fn]) => {
      const root = (key.tonic + d) % 12;
      return { root, fn, q, name: spell(root, flat) + q };
    });
    const fit = fitFor(cands);
    // Viterbi over bars
    const N = cands.length;
    let score = cands.map((c, j) => fit[0][j] + (j === 0 ? 0.35 : 0));
    const back = [];
    for (let b = 1; b < bars; b++) {
      const next = [], ptr = [];
      for (let j = 0; j < N; j++) {
        let best = -Infinity, arg = 0;
        for (let i = 0; i < N; i++) {
          const mv = i === j ? 0.05 : (MOVE[cands[i].fn + '>' + cands[j].fn] ?? 0);
          const v = score[i] + mv;
          if (v > best) { best = v; arg = i; }
        }
        const endBonus = b === bars - 1 ? (j === 0 ? 0.3 : cands[j].fn === 'V' ? 0.12 : 0) : 0;
        next.push(best + fit[b][j] + endBonus); ptr.push(arg);
      }
      score = next; back.push(ptr);
    }
    let j = score.indexOf(Math.max(...score));
    const path = [j];
    for (let b = back.length - 1; b >= 0; b--) { j = back[b][j]; path.unshift(j); }
    return path.map(i => cands[i]);
  };
  const toBlocks = path => {
    const out = [];
    for (const c of path) {
      const p = out.at(-1);
      if (p && p.chord === c.name) p.bars++; else out.push({ chord: c.name, bars: 1 });
    }
    return out;
  };
  const simple = variant('simple'), pop = variant('pop');
  const colour = pop.map(c => ({ ...c, name: c.name.slice(0, c.name.length - c.q.length) + (c.fn === 'V' ? '7' : COLOUR[c.q] ?? c.q) }));
  return { bars, simple: toBlocks(simple), pop: toBlocks(pop), colour: toBlocks(colour) };
}

// ------------------------------------------------------------------ melody to the staff
// Moves the melody by octaves into the staff's range (A3–C6), spells it in the key and writes
// notes and rests with the durations the editor knows (w h q e s, single dot), ending on a barline.
const DUR = [['w', 1920, false], ['h', 1440, true], ['h', 960, false], ['q', 720, true], ['q', 480, false], ['e', 360, true], ['e', 240, false], ['s', 120, false]];
function pieces(ticks) {
  const out = [];
  for (const [d, len, dot] of DUR) while (ticks >= len) { out.push({ dur: d, dot }); ticks -= len; }
  return out;
}
export function melodyToScore(melody, key, { low = 57, high = 84, barTicks = 1920 } = {}) {
  if (!melody.length) return { notes: [], shift: 0 };
  const sorted = melody.map(n => n.midi).sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1];
  let shift = 0;
  while (median + shift < 64) shift += 12;
  while (median + shift > 76) shift -= 12;
  const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const toStep = midi => {
    const name = spell(midi % 12, key.flat);
    const li = letters.indexOf(name[0]);
    const acc = name.length > 1 ? (name[1] === 'b' ? -1 : 1) : 0;
    const octave = Math.floor((midi - acc - [0, 2, 4, 5, 7, 9, 11][li]) / 12) - 1;
    return { step: octave * 7 + li, acc };
  };
  const notes = [];
  let at = 0;
  for (const n of melody) {
    if (n.tick > at) for (const p of pieces(n.tick - at)) notes.push({ id: newId(), rest: true, ...p });
    let midi = n.midi + shift;
    while (midi < low) midi += 12;
    while (midi > high) midi -= 12;
    const s = toStep(midi);
    const ps = pieces(n.dur);
    ps.forEach((p, i) => notes.push(i === 0 ? { id: newId(), ...s, ...p } : { id: newId(), rest: true, ...p }));
    at = n.tick + n.dur;
  }
  // rests to the end of the last bar, so the staff shows whole bars
  const tail = (barTicks - at % barTicks) % barTicks;
  for (const p of pieces(tail).reverse()) notes.push({ id: newId(), rest: true, ...p });
  return { notes, shift };
}

// ------------------------------------------------------------------ whole recording
// samples: Float32Array of mono audio at rate sr. Halves the rate first (pairs averaged), so
// YIN stays light on a phone; the voice's pitch range is far below the new Nyquist.
export function track(samples, sr, { size = 1024, hop = 512 } = {}) {
  const half = new Float32Array(samples.length >> 1);
  for (let i = 0; i < half.length; i++) half[i] = (samples[2 * i] + samples[2 * i + 1]) * 0.5;
  const r = sr / 2, frames = [];
  for (let i = 0; i + size <= half.length; i += hop) {
    const p = yin(half.subarray(i, i + size), r);
    frames.push({ t: i / r, midi: p ? midiOfHz(p.f0) : null });
  }
  return { frames, hop: hop / r };
}
// From a pitch track to everything the sheet shows. error: 'silent' (no pitch) or 'short' (fewer
// than four notes or under two seconds of singing).
export function analyse(frames, meter = '4/4', { hop } = {}) {
  const { notes, tuning } = segmentNotes(frames, { hop });
  if (!notes.length) return { error: 'silent' };
  const span = notes.at(-1).t + notes.at(-1).dur - notes[0].t;
  if (notes.length < 4 || span < 2) return { error: 'short', notes };
  const key = detectKey(notes), tempo = estimateTempo(notes);
  const melody = quantize(notes, tempo.bpm, tempo.t0);
  const harm = harmonize(melody, key, meter);
  return { notes, tuning, key, tempo, melody, harm };
}
