// Accompaniment patterns. Pure and deterministic: the same input always plays the same notes.
// Times are in ticks (PPQ 480) relative to the start of each bar.
import { parseChord, voice, bassNote, sameHarmony } from './theory.mjs';

export const PPQ = 480;

export const METERS = {
  '4/4': { barTicks: 1920, beatTicks: 480, counts: 4, compound: false, groups: [0, 3, 6] },
  '3/4': { barTicks: 1440, beatTicks: 480, counts: 3, compound: false, groups: [0, 2, 4] },
  '2/4': { barTicks: 960, beatTicks: 480, counts: 2, compound: false, groups: [0, 2] },
  '6/8': { barTicks: 1440, beatTicks: 720, counts: 6, compound: true, groups: [0, 3] },
  '12/8': { barTicks: 2880, beatTicks: 720, counts: 12, compound: true, groups: [0, 3, 6, 9] },
};
// Tempo always counts the felt beat: a quarter in x/4, a dotted quarter in x/8.
export const beatSeconds = (meter, bpm) => 60 / bpm;
export const tickSeconds = (meter, bpm) => (60 / bpm) / METERS[meter].beatTicks;

export const SUBDIVISIONS = ['auto', '8', '16', '3'];

export function slotTicks(meter, sub) {
  const m = METERS[meter];
  if (m.compound) return sub === '16' ? 120 : 240;
  return sub === '16' ? 120 : sub === '3' ? 160 : 240;
}

// Velocity by musical role. The default is quiet: a student plays the tune on top.
const DYN = { soft: -8, medium: 0, strong: 9 };
const clampVel = v => Math.max(18, Math.min(96, Math.round(v)));

export const PATTERNS = {
  ballad: { label: 'بالاد پاپ ایرانی', short: 'بالاد', meter: '4/4', bpm: 74, sub: '8', pedal: 'on', pedalEvery: 'chord',
    about: 'بیس آرام روی ضرب اول، گروه‌بندی ۳+۳+۲، اوج ملودی وسط میزان' },
  sixeight: { label: 'گروو شش‌وهشت پاپ', short: '۶/۸ پاپ', meter: '6/8', bpm: 104, sub: '8', pedal: 'half', pedalEvery: 'group',
    about: 'بیس روی ۱ و ۴، آکوردهای کوتاه، تأکید روی پشت‌ضرب' },
  response: { label: 'جواب آواز (کم‌نت)', short: 'جواب آواز', meter: '4/4', bpm: 68, sub: '8', pedal: 'on', pedalEvery: 'chord',
    about: 'یک آکورد نرم و جا برای خواننده؛ جواب کوتاه در انتهای میزان' },
  flow: { label: 'آرپژ روان', short: 'آرپژ', meter: '4/4', bpm: 72, sub: '16', pedal: 'on', pedalEvery: 'chord',
    about: 'موج پیوستهٔ دو دست از بم تا زیر' },
  sadpop: { label: 'Sad Pop (آرپژ شما)', short: 'Sad Pop', meter: '4/4', bpm: 80, sub: '8', pedal: 'on', pedalEvery: 'chord',
    about: 'از روی نت شما: بم با اکتاو، سوم، هفتم، پنجم، پایه و پنجمِ بالا که کشیده می‌شود؛ میزان دومِ همان آکورد فقط طنین است' },
  pulse: { label: 'ضرب ساده', short: 'ضرب ساده', meter: '4/4', bpm: 80, sub: '8', pedal: 'half', pedalEvery: 'chord',
    about: 'آکورد روی هر ضرب برای نگه‌داشتن ریتم' },
};

// Expand blocks into bars with harmony, voicing and phrase role.
export function planBars(blocks) {
  const bars = [];
  blocks.forEach((b, blockIndex) => {
    const chord = parseChord(b.chord);
    if (!chord) return;
    for (let k = 0; k < b.bars; k++) bars.push({ blockIndex, barInBlock: k, blockBars: b.bars, label: b.chord, chord });
  });
  // Voice-lead around the loop twice so bar 1 is voiced from the last bar's position.
  let prev = null;
  for (let pass = 0; pass < 2; pass++) for (const bar of bars) { bar.rh = voice(bar.chord, prev); prev = bar.rh; }
  // Phrase role: inside a run of the same harmony, bars alternate statement / answer.
  // A run of one bar takes its role from its position in a two-bar pair.
  for (let i = 0; i < bars.length; i++) {
    let back = 0;
    while (back < i && sameHarmony(bars[i - back - 1].chord, bars[i].chord)) back++;
    let ahead = 0;
    while (i + ahead + 1 < bars.length && sameHarmony(bars[i + ahead + 1].chord, bars[i].chord)) ahead++;
    const run = back + ahead + 1;
    bars[i].role = run > 1 ? (back % 2 ? 'answer' : 'statement') : (i % 2 ? 'answer' : 'statement');
    bars[i].runPart = back;
    bars[i].run = run;
    bars[i].next = bars[(i + 1) % bars.length];
    bars[i].changesNext = !sameHarmony(bars[i].chord, bars[i].next.chord) || bars.length === 1;
    bars[i].bass = bassNote(bars[i].chord);
  }
  return bars;
}

function chordTones(chord) {
  return chord.intervals.map(i => (chord.root + i) % 12);
}
// Nearest chord tone strictly above / below n.
function toneAbove(chord, n) { const pcs = chordTones(chord); let m = n + 1; while (!pcs.includes(m % 12)) m++; return m; }
function toneBelow(chord, n) { const pcs = chordTones(chord); let m = n - 1; while (!pcs.includes(m % 12)) m--; return m; }
function fifthAbove(chord, bass) {
  const has5 = chord.intervals.some(i => i === 7 || i === 6 || i === 8);
  const i5 = chord.intervals.find(i => i === 7 || i === 6 || i === 8) ?? 7;
  return has5 ? bass + ((chord.root + i5 - bass) % 12 + 12) % 12 : bass + 12;
}

// Generic slot grid for the bar.
function grid(meter, sub) {
  const step = slotTicks(meter, sub);
  const m = METERS[meter];
  const slots = [];
  for (let t = 0; t < m.barTicks; t += step) slots.push(t);
  return { slots, step, m };
}
// Group starts (where the bass and accents fall), mapped to the slot grid.
function groupTicks(meter, sub) {
  const m = METERS[meter];
  if (m.compound) return m.groups.map(g => g * 240);
  if (sub === '3') return meter === '4/4' ? [0, 960, 1440] : m.groups.map(g => g * 240).filter(t => t % 160 === 0);
  // simple meters: 3+3+2 in eighths for 4/4, beat pairs otherwise
  return m.groups.map(g => g * 240);
}

function note(events, tick, dur, midi, vel, role, offset = 0) {
  events.push({ tick: Math.round(tick), dur: Math.max(30, Math.round(dur)), midi, vel: clampVel(vel), role, offset });
}

// --------------------------------------------------------------- patterns
const builders = {
  // Iranian pop ballad: quiet low bass on 1, 3+3+2 accent grouping, a top line that
  // rises to the middle of the bar (statement) or arches higher and falls home (answer).
  ballad(bar, o) {
    const { slots, step, m } = grid(o.meter, o.sub);
    const ev = [], d = o.dyn, rh = bar.rh, top = rh.at(-1), low = rh[0], mid = rh[Math.floor(rh.length / 2)];
    const groups = groupTicks(o.meter, o.sub).filter(t => t < m.barTicks);
    const answer = bar.role === 'answer';
    // Bass: root on the first group (held), then fifth and octave on later groups.
    groups.forEach((t, i) => {
      const n = i === 0 ? bar.bass : i === 1 ? fifthAbove(bar.chord, bar.bass) : bar.bass + 12;
      const nextT = groups[i + 1] ?? m.barTicks;
      note(ev, t, i === 0 ? m.barTicks * 0.5 : (nextT - t) * 1.1, n, (i === 0 ? 36 : 31 - i) + d, 'bass');
    });
    const free = slots.filter(t => !groups.includes(t));
    const peakAt = free.reduce((best, t) => Math.abs(t - m.barTicks / 2) < Math.abs(best - m.barTicks / 2) ? t : best, free[0]);
    const peakIdx = free.indexOf(peakAt);
    const high = answer ? Math.min(toneAbove(bar.chord, top), 79) : top;
    free.forEach((t, i) => {
      let n, v = 36, role = 'inner';
      if (i === peakIdx) { n = high; v = 56; role = 'top'; }
      else if (!answer) {
        // statement: climb to the peak, then hover high (an open, questioning end)
        const before = [low, mid, rh[Math.min(rh.length - 1, 2)], top];
        n = i < peakIdx ? before[i % before.length] : (free.length - 1 - i) % 2 ? mid : top;
        v = i === free.length - 1 ? 44 : 35 + i;
        if (i === free.length - 1) role = 'top';
      } else {
        // answer: begin high, peak higher, then step down through the chord to the low note (closed)
        const lead = [top, mid, top];
        const fall = [top, mid, low, low];
        n = i < peakIdx ? lead[i % lead.length] : fall[Math.min(fall.length - 1, i - peakIdx - 1)];
        v = i < peakIdx ? 38 - i : 42 - 3 * (i - peakIdx);
        if (i === free.length - 1) { n = low; role = 'top'; }
      }
      const len = i === peakIdx ? step * 3 : step * 1.6;
      note(ev, t, len, n, v + d, role);
    });
    return ev;
  },

  // 6/8 pop groove: bass on each dotted-quarter group, short chords between, the lilt
  // carried by an accent on the last eighth of each group.
  sixeight(bar, o) {
    const { slots, step, m } = grid(o.meter, o.sub === '16' ? '8' : o.sub);
    const ev = [], d = o.dyn, rh = bar.rh, answer = bar.role === 'answer';
    const groups = groupTicks(o.meter, o.sub).filter(t => t < m.barTicks);
    const stab = rh.length > 3 ? rh.slice(1) : rh;
    groups.forEach((g, gi) => {
      const bassN = gi % 2 === 0 ? bar.bass : answer ? bar.bass + 12 : fifthAbove(bar.chord, bar.bass);
      note(ev, g, step * 1.7, bassN, (gi === 0 ? 42 : 35) + d, 'bass');
      const inGroup = slots.filter(t => t > g && t < (groups[gi + 1] ?? m.barTicks));
      inGroup.forEach((t, k) => {
        const last = k === inGroup.length - 1;
        if (!last && k === 0) {
          // light ghost on the 2nd eighth: inner voices only, very soft
          stab.slice(0, 2).forEach(n => note(ev, t, step * 0.5, n, 30 + d, 'inner'));
          return;
        }
        let chord = stab;
        if (answer && gi === groups.length - 1 && last) {
          // the answer turns the final stab into a falling two-note reply
          note(ev, t, step * 0.6, Math.min(79, toneAbove(bar.chord, stab.at(-1))), 46 + d, 'top');
          note(ev, t + step / 2, step * 0.9, stab.at(-1), 40 + d, 'top');
          return;
        }
        chord.forEach((n, j) => note(ev, t, step * 0.62, n, (last ? 45 : 37) + (j === chord.length - 1 ? 3 : 0) + d, j === chord.length - 1 ? 'top' : 'inner'));
      });
    });
    return ev;
  },

  // Sparse vocal response: one soft rolled chord, room for the voice, a short reply at the end.
  response(bar, o) {
    const { slots, step, m } = grid(o.meter, o.sub === '16' ? '8' : o.sub);
    const ev = [], d = o.dyn, rh = bar.rh, answer = bar.role === 'answer';
    note(ev, 0, m.barTicks * 0.9, bar.bass, 35 + d, 'bass');
    rh.forEach((n, j) => note(ev, 0, m.barTicks * 0.55, n, 32 + j * 2 + d, 'inner', 0.018 * (j + 1)));
    const tail = slots.filter(t => t >= m.barTicks * 0.62).slice(-3);
    const top = rh.at(-1);
    const line = answer
      ? [toneAbove(bar.chord, top), top, toneBelow(bar.chord, top)]           // falls home
      : [toneBelow(bar.chord, top), top, toneAbove(bar.chord, top)];          // lifts, asks
    tail.forEach((t, i) => note(ev, t, i === tail.length - 1 ? step * 3 : step * 1.1, Math.min(81, line[i]), (answer ? 50 - 3 * i : 44 + 3 * i) + d, 'fill'));
    return ev;
  },

  // Flowing arpeggio: both hands in one continuous wave.
  flow(bar, o) {
    const { slots, step } = grid(o.meter, o.sub === 'auto' ? '16' : o.sub);
    const ev = [], d = o.dyn, answer = bar.role === 'answer';
    const b = bar.bass, f = fifthAbove(bar.chord, b);
    const ladder = [b, f, b + 12, ...bar.rh, Math.min(81, toneAbove(bar.chord, bar.rh.at(-1)))];
    const n = ladder.length, cycle = 2 * n - 2;
    slots.forEach((t, i) => {
      let k = i % cycle; k = k < n ? k : cycle - k;
      if (answer) k = i === 0 ? 0 : n - 1 - ((i - 1) % (n - 1)); // descend after the downbeat
      const isBass = k <= 2;
      const v = i === 0 ? 38 : k === n - 1 ? 48 : isBass ? 30 : 35;
      note(ev, t, step * (isBass ? 4 : 2.2), ladder[k], v + d, k === n - 1 ? 'top' : isBass ? 'bass' : 'inner');
    });
    return ev;
  },

  // "Sad Pop", transcribed from the user's own two-bar figure on Am (4/4, pedal down):
  //   A3+A4 (quarter) · C4 G4 (eighths) · E4 A4~A4 E5 (eighths, A4 tied) | E5 held (dotted half), rest.
  // Read as chord functions: low root + octave, third, seventh, fifth, octave, fifth above.
  // Over a triad without a seventh: minor takes the minor seventh (as written), major takes the ninth.
  // Velocities keep the shape of the user's MIDI file, scaled by 0.8 to sit with the other styles
  // (the seventh/ninth is a colour tone, marked 'fill'). A second bar of the same harmony is the written
  // held bar: no new notes, the top note keeps ringing.
  sadpop(bar, o) {
    const m = METERS[o.meter];
    const ev = [], d = o.dyn, c = bar.chord;
    const e8 = m.barTicks / 8; // eighth-note grid of the 4/4 original, scaled to the bar
    const holdBar = bar.run > 1 && bar.runPart % 2 === 1;
    if (holdBar) return ev;
    const lowPc = c.bass ?? c.root;
    const low = 50 + ((lowPc - 50) % 12 + 12) % 12;              // A -> A3, F -> F3, E -> E3, C -> C4
    const root = low + ((c.root - low) % 12 + 12) % 12;
    const third = c.intervals[1] ?? 4;
    const fifth = c.intervals.find(i => i === 7 || i === 6 || i === 8) ?? 7;
    const seventh = c.intervals.find(i => i === 9 && c.intervals.includes(6) || i === 10 || i === 11)
      ?? (c.intervals.includes(3) ? 10 : 14);
    const ring = bar.run > 1 && !bar.changesNext ? m.barTicks * 1.75 - e8 * 7 : m.barTicks - e8 * 7;
    note(ev, 0, e8 * 2, low, 39 + d, 'bass');
    note(ev, 0, e8 * 2, root + 12, 53 + d, 'top');
    note(ev, e8 * 2, e8, root + third, 30 + d, 'inner');
    note(ev, e8 * 3, e8, root + seventh, 41 + d, 'fill');
    note(ev, e8 * 4, e8, root + fifth, 31 + d, 'inner');
    note(ev, e8 * 5, e8 * 2, root + 12, 38 + d, 'inner');
    note(ev, e8 * 7, ring, Math.min(84, root + fifth + 12), 62 + d, 'top');
    return ev;
  },

  // Steady pulse: chord on every beat, bass on strong beats; for keeping time.
  pulse(bar, o) {
    const m = METERS[o.meter];
    const ev = [], d = o.dyn, answer = bar.role === 'answer';
    const beat = m.compound ? 720 : 480;
    const beats = m.barTicks / beat;
    for (let i = 0; i < beats; i++) {
      const t = i * beat;
      if (i % 2 === 0) note(ev, t, beat * 1.8, i === 0 ? bar.bass : fifthAbove(bar.chord, bar.bass), (i === 0 ? 38 : 32) + d, 'bass');
      let chord = bar.rh;
      if (answer && i >= beats / 2) chord = bar.rh.map((n, j) => j === 0 ? n + 12 : n).sort((a, z) => a - z).filter(n => n <= 79);
      chord.forEach((n, j) => note(ev, t, beat * 0.8, n, (i === 0 ? 40 : 34) + (j === chord.length - 1 ? 4 : 0) + d, j === chord.length - 1 ? 'top' : 'inner'));
    }
    return ev;
  },
};

// Pedal changes for one bar. "Legato" pedalling: dampers fall exactly on the new harmony,
// the pedal goes down again 90 ms later, so chords never smear into each other.
export function barPedal(bar, o, value) {
  if (value <= 0) return [];
  const m = METERS[o.meter];
  const out = [];
  const every = PATTERNS[o.pattern]?.pedalEvery || 'chord';
  const changes = every === 'group' ? groupTicks(o.meter, o.sub).filter(t => t < m.barTicks)
    : every === 'bar' || bar.barInBlock === 0 || bar.runPart === 0 ? [0] : [];
  for (const t of changes) out.push({ tick: t, value: 0, lift: true }, { tick: t, value, delayMs: 90 });
  return out;
}

export function arrangeBar(bar, opts) {
  const o = { meter: '4/4', sub: 'auto', pattern: 'ballad', dynamics: 'medium', ...opts };
  const pattern = PATTERNS[o.pattern] ? o.pattern : 'ballad';
  if (o.sub === 'auto') o.sub = PATTERNS[pattern].sub;
  if (METERS[o.meter].compound && o.sub === '3') o.sub = '8';
  o.dyn = DYN[o.dynamics] ?? 0;
  const ev = builders[pattern](bar, o);
  return ev.sort((a, b) => a.tick - b.tick || a.midi - b.midi);
}

// One full pass of the progression, in absolute ticks (for MIDI export, tests and offline render).
export function arrange(blocks, opts = {}) {
  const o = { meter: '4/4', pattern: 'ballad', pedal: 0.85, ...opts };
  const bars = planBars(blocks);
  const m = METERS[o.meter];
  const events = [], pedal = [];
  bars.forEach((bar, i) => {
    const at = i * m.barTicks;
    for (const e of arrangeBar(bar, o)) events.push({ ...e, tick: e.tick + at, bar: i });
    for (const p of barPedal(bar, o, o.pedal)) pedal.push({ ...p, tick: p.tick + at });
  });
  return { bars, events, pedal, totalTicks: bars.length * m.barTicks };
}
