// node --test hamnavaz/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChord, parseProgression, keyProgression, voice } from '../engine/theory.mjs';
import { arrange, planBars, PATTERNS, METERS } from '../engine/arranger.mjs';
import * as S from '../engine/score.mjs';
import { buildMidi, readMidi } from '../engine/midi.mjs';
import { layerFor, damperTau, halfPedalTau } from '../engine/piano.mjs';
import { crc32 } from '../engine/zip.mjs';
import { passBars } from '../engine/player.mjs';
import * as L from '../engine/listen.mjs';
import { sing, PHRASE, midiOfName } from './fixtures/voice.mjs';

const AAFE = [{ chord: 'Am', bars: 1 }, { chord: 'Am', bars: 1 }, { chord: 'F', bars: 1 }, { chord: 'E7', bars: 1 }];
const pcs = ns => [...new Set(ns.map(n => n % 12))].sort((a, b) => a - b);

test('chord symbols parse, including slash chords and Persian digits', () => {
  assert.deepEqual(parseChord('E7').intervals, [0, 4, 7, 10]);
  assert.equal(parseChord('C/E').bass, 4);
  assert.equal(parseChord('Bbmaj7').root, 10);
  assert.equal(parseChord('Hm'), null);
  assert.deepEqual(parseProgression('Am:۲ | F | E7'), [{ chord: 'Am', bars: 2 }, { chord: 'F', bars: 1 }, { chord: 'E7', bars: 1 }]);
  assert.throws(() => parseProgression('Am Xq'));
});

test('key-based starting progression', () => {
  assert.deepEqual(keyProgression('A', 'minor', 'cadence').map(b => b.chord), ['Am', 'Dm', 'E7', 'Am']);
  assert.deepEqual(keyProgression('D', 'minor', 'pop').map(b => b.chord), ['Dm', 'Bb', 'C', 'Dm']);
  assert.deepEqual(keyProgression('G', 'major', 'pop').map(b => b.chord), ['G', 'D', 'Em', 'C']);
});

test('voicing stays in the warm middle and contains the chord', () => {
  for (const sym of ['Am', 'F', 'E7', 'Dm7', 'Cmaj9', 'Bdim']) {
    const c = parseChord(sym), v = voice(c, null);
    assert.ok(v[0] >= 55 && v.at(-1) <= 76, sym + ' range ' + v);
    for (const p of pcs(v)) assert.ok(c.intervals.map(i => (c.root + i) % 12).includes(p), sym + ' foreign tone');
  }
});

test('chord order and bar lengths are followed exactly', () => {
  const blocks = [{ chord: 'Am', bars: 2 }, { chord: 'F', bars: 1 }, { chord: 'G', bars: 3 }];
  for (const p of Object.keys(PATTERNS)) {
    const r = arrange(blocks, { pattern: p, meter: PATTERNS[p].meter });
    assert.deepEqual(r.bars.map(b => b.label), ['Am', 'Am', 'F', 'G', 'G', 'G'], p);
    assert.equal(r.totalTicks, 6 * METERS[PATTERNS[p].meter].barTicks);
    for (const e of r.events) {
      const bar = r.bars[e.bar];
      const chordPcs = bar.chord.intervals.map(i => (bar.chord.root + i) % 12);
      if (e.role !== 'fill') assert.ok(chordPcs.includes(e.midi % 12), `${p} bar ${e.bar} plays ${e.midi} outside ${bar.label}`);
    }
  }
});

test('Am | Am: a statement and a recognisable answer, same harmony, no randomness', () => {
  const plan = planBars(AAFE);
  assert.equal(plan[0].role, 'statement');
  assert.equal(plan[1].role, 'answer');
  for (const p of Object.keys(PATTERNS)) {
    const meter = PATTERNS[p].meter;
    const r = arrange(AAFE, { pattern: p, meter });
    const bt = METERS[meter].barTicks;
    const b1 = r.events.filter(e => e.bar === 0), b2 = r.events.filter(e => e.bar === 1);
    const line = (bs, o) => bs.map(e => (e.tick - o) + ':' + e.midi).join(' ');
    assert.notEqual(line(b1, 0), line(b2, bt), p + ': answer must differ from statement');
    // harmony unchanged: every non-fill pitch in both bars is an A-minor chord tone
    for (const e of [...b1, ...b2]) if (e.role !== 'fill') assert.ok([9, 0, 4].includes(e.midi % 12), p + ' left A minor');
    // deterministic
    assert.deepEqual(arrange(AAFE, { pattern: p, meter }).events, r.events);
  }
  // Ballad: statement ends high (open), answer ends on its lowest chord tone (closed).
  const r = arrange(AAFE, { pattern: 'ballad' });
  const top = bar => r.events.filter(e => e.bar === bar && e.role !== 'bass');
  assert.ok(top(0).at(-1).midi > top(1).at(-1).midi, 'answer closes lower than the statement');
  assert.ok(Math.max(...top(1).map(e => e.midi)) > Math.max(...top(0).map(e => e.midi)), 'answer peaks above the statement');
});

test('patterns are genuinely different (bass placement, density, accents)', () => {
  const sig = p => {
    const meter = PATTERNS[p].meter;
    const r = arrange([{ chord: 'Am', bars: 1 }], { pattern: p, meter });
    const bt = METERS[meter].barTicks;
    const bass = r.events.filter(e => e.role === 'bass').map(e => e.tick / bt);
    return { bass: bass.join(','), n: new Set(r.events.map(e => e.tick)).size, loud: r.events.filter(e => e.vel >= 48).map(e => e.tick / bt).join(',') };
  };
  const all = Object.keys(PATTERNS).map(sig);
  const bassSigs = new Set(all.map(s => s.bass + '|' + s.n));
  assert.equal(bassSigs.size, all.length, JSON.stringify(all));
  const response = sig('response'), ballad = sig('ballad');
  assert.ok(response.n < ballad.n, 'vocal response leaves more space than the ballad');
});

test('dynamics by role: quiet bass, melody on top, few accents, no full-force default', () => {
  for (const p of Object.keys(PATTERNS)) {
    const r = arrange(AAFE, { pattern: p, meter: PATTERNS[p].meter });
    const vel = role => r.events.filter(e => e.role === role).map(e => e.vel);
    const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
    assert.ok(Math.max(...r.events.map(e => e.vel)) <= 64, p + ' too loud by default');
    const tops = [...vel('top'), ...vel('fill')];
    if (tops.length) assert.ok(avg(vel('bass')) <= avg(tops) + 1, p + ' bass louder than melody');
    const accents = r.events.filter(e => e.vel >= 50).length / r.bars.length;
    assert.ok(accents <= 6, p + ' too many accents: ' + accents);
  }
});

test('subdivision and meter are independent of the preset', () => {
  const n = (o) => new Set(arrange([{ chord: 'C', bars: 1 }], o).events.map(e => e.tick)).size;
  assert.ok(n({ pattern: 'ballad', sub: '16' }) > n({ pattern: 'ballad', sub: '8' }));
  assert.equal(arrange([{ chord: 'C', bars: 1 }], { pattern: 'ballad', meter: '3/4' }).totalTicks, 1440);
  assert.equal(arrange([{ chord: 'C', bars: 1 }], { pattern: 'sixeight', meter: '4/4' }).totalTicks, 1920);
  const trip = arrange([{ chord: 'C', bars: 1 }], { pattern: 'flow', sub: '3' }).events;
  assert.ok(trip.every(e => e.tick % 160 === 0), 'triplet grid');
});

test('legato pedal: dampers fall on the new harmony, pedal goes down again after it', () => {
  const r = arrange(AAFE, { pattern: 'ballad', pedal: 1 });
  const at = t => r.pedal.filter(p => p.tick === t);
  assert.deepEqual(at(1920 * 2).map(p => p.value), [0, 1]);
  assert.ok(at(1920 * 2)[1].delayMs > 0);
  assert.equal(arrange(AAFE, { pattern: 'ballad', pedal: 0 }).pedal.length, 0);
});

test('sampler mapping: real layers by velocity, register-aware dampers', () => {
  assert.equal(layerFor(30)[0], 2);
  assert.equal(layerFor(44)[0], 5);
  assert.equal(layerFor(56)[0], 8);
  assert.equal(layerFor(100)[0], 13);
  assert.ok(damperTau(33) > damperTau(72));
  assert.ok(halfPedalTau(36, 0.5) > halfPedalTau(80, 0.5));
  assert.ok(halfPedalTau(60, 0.5) < 1.5);
});

test('score editing is pure and undoable; bars and overflow are computed', () => {
  let s = S.emptyScore();
  s = S.insertAt(s, 0, { step: 4 * 7 + 4, acc: 0, dur: 'q' }); // G4
  s = S.insertAt(s, 1, { step: 4 * 7 + 5, acc: 1, dur: 'h', dot: true }); // A#4 dotted half
  const before = s;
  s = S.replaceAt(s, 0, { dur: 'e' });
  assert.equal(before.notes[0].dur, 'q', 'old copy untouched (undo)');
  assert.equal(S.midiOf(s.notes[1]), 70);
  const withRest = S.insertAt(before, 2, { rest: true, dur: 'q' }); // q + dotted half fill bar 1
  const bars = S.scoreBars(withRest, '4/4');
  assert.equal(bars.length, 2);
  assert.equal(bars[0].events[1].ticks, 1440);
  assert.equal(bars[1].events[0].rest, true);
  assert.equal(S.toText(S.fromText('C4:q D#4:e. R:h Bb4:s')), 'C4:q D#4:e. R:h Bb4:s');
  const over = S.scoreBars(S.fromText('C4:h. D4:h'), '4/4');
  assert.equal(over[0].events[1].overflow, true);
});

test('MIDI export: tempo, meter, note lengths and pedal are correct', () => {
  const bytes = buildMidi({ blocks: AAFE, meter: '4/4', bpm: 74, pattern: 'ballad', sub: 'auto', dynamics: 'medium', pedal: 'on', source: 'chords' });
  const m = readMidi(bytes);
  assert.equal(m.ppq, 480);
  const tempo = m.tracks[0].find(e => e.meta === 0x51).data;
  assert.equal((tempo[0] << 16) | (tempo[1] << 8) | tempo[2], Math.round(60e6 / 74));
  assert.deepEqual(m.tracks[0].find(e => e.meta === 0x58).data.slice(0, 2), [4, 2]);
  const expect = arrange(AAFE, { pattern: 'ballad', pedal: 1 }).events;
  const ons = [], open = new Map();
  for (const e of m.tracks[1]) {
    if ((e.status & 0xf0) === 0x90 && e.b > 0) open.set(e.a + ':' + e.tick, e) && ons.push({ tick: e.tick, midi: e.a, vel: e.b });
    if ((e.status & 0xf0) === 0x80) {
      const on = ons.filter(o => o.midi === e.a && o.end == null).sort((a, b) => a.tick - b.tick)[0];
      if (on) on.end = e.tick;
    }
  }
  assert.equal(ons.length, expect.length);
  for (let i = 0; i < expect.length; i++) {
    const want = expect[i], got = ons.find(o => o.tick === want.tick && o.midi === want.midi);
    assert.ok(got, 'missing note ' + JSON.stringify(want));
    assert.equal(got.end - got.tick, want.dur, 'length of ' + want.midi + ' at ' + want.tick);
  }
  assert.ok(m.tracks[1].some(e => (e.status & 0xf0) === 0xb0 && e.a === 64 && e.b === 127));
  // compound meter: tempo counts the dotted quarter
  const six = readMidi(buildMidi({ blocks: AAFE, meter: '6/8', bpm: 100, pattern: 'sixeight', pedal: 'off', source: 'chords' }));
  const t6 = six.tracks[0].find(e => e.meta === 0x51).data;
  assert.equal((t6[0] << 16) | (t6[1] << 8) | t6[2], Math.round(60e6 / 150));
  // melody track from the staff
  const mel = readMidi(buildMidi({ blocks: AAFE, score: S.fromText('E4:q F4:e G4:e A4:h'), meter: '4/4', bpm: 90, pattern: 'ballad', pedal: 'on', source: 'score', scoreWithChords: true }));
  const notes = mel.tracks[2].filter(e => e.status === 0x91);
  assert.deepEqual(notes.map(e => [e.tick, e.a]), [[0, 64], [480, 65], [720, 67], [960, 69]]);
});

test('zip wrapper crc', () => {
  assert.equal(crc32(new TextEncoder().encode('hamnavaz')).toString(16), (crc32(new TextEncoder().encode('hamnavaz')) >>> 0).toString(16));
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('listen: YIN finds the pitch of a sung tone (within its ±10 cent vibrato)', () => {
  for (const name of ['E3', 'A4', 'E5']) {
    const y = sing([[name, 2]], { cents: 0, lead: 0 });
    const p = L.yin(y.subarray(9600, 9600 + 2048), 48000);
    assert.ok(p, name);
    assert.ok(Math.abs(L.midiOfHz(p.f0) - midiOfName(name)) < 0.15, name + ' ' + L.midiOfHz(p.f0));
  }
  assert.equal(L.yin(new Float32Array(2048), 48000), null, 'silence');
});

test('listen: a flat sung phrase gives its notes, key, tempo and a fitting harmonisation', () => {
  const { frames, hop } = L.track(sing(), 48000);
  const r = L.analyse(frames, '4/4', { hop });
  assert.equal(r.error, undefined);
  assert.deepEqual(r.notes.map(n => n.midi), PHRASE.map(([n]) => midiOfName(n)));
  assert.ok(r.tuning < -15 && r.tuning > -45, 'tuning ' + r.tuning);
  assert.equal(r.key.name + ' ' + r.key.mode, 'A minor');
  assert.ok(Math.abs(r.tempo.bpm - 78) <= 2, 'bpm ' + r.tempo.bpm);
  assert.equal(r.harm.bars, 4);
  const flat = v => r.harm[v].flatMap(b => Array(b.bars).fill(b.chord));
  assert.deepEqual(flat('simple'), ['Am', 'F', 'E7', 'Am']);
  for (const v of ['simple', 'pop', 'colour']) {
    const chords = flat(v);
    assert.equal(chords.length, 4, v);
    for (const c of chords) assert.ok(parseChord(c), v + ' ' + c);
    assert.match(chords.at(-1), /^Am/, v + ' ends on the tonic');
  }
});

test('listen: silence and very short singing are reported, not harmonised', () => {
  assert.equal(L.analyse(L.track(new Float32Array(48000 * 3), 48000).frames).error, 'silent');
  const short = L.track(sing([['A4', 1], ['C5', 1]], { bpm: 100 }), 48000);
  assert.equal(L.analyse(short.frames, '4/4', { hop: short.hop }).error, 'short');
});

test('listen: the melody goes on the staff in range, spelled in the key, filling whole bars', () => {
  const { frames, hop } = L.track(sing(), 48000);
  const r = L.analyse(frames, '4/4', { hop });
  const { notes } = L.melodyToScore(r.melody, r.key, { barTicks: 1920 });
  const sounding = notes.filter(n => !n.rest);
  assert.equal(sounding.length, PHRASE.length);
  for (const n of sounding) assert.ok(n.step >= S.LOWEST_STEP && n.step <= S.HIGHEST_STEP);
  assert.deepEqual(sounding.map(n => S.midiOf(n)), PHRASE.map(([n]) => midiOfName(n)));
  assert.equal(S.totalTicks({ notes }) % 1920, 0);
  // G# in A minor is written as a sharp, not A flat
  assert.equal(sounding[13].acc, 1);
});

test('listen: the same singing always gives the same chords', () => {
  const run = () => { const t = L.track(sing(PHRASE, { cents: 20, bpm: 92 }), 48000); return JSON.stringify(L.analyse(t.frames, '4/4', { hop: t.hop }).harm); };
  assert.equal(run(), run());
});

test('practice: a section range plays only those bars, keeping block positions', () => {
  const blocks = [{ chord: 'Am', bars: 2 }, { chord: 'F', bars: 1 }, { chord: 'E7', bars: 1 }, { chord: 'Dm', bars: 2 }];
  const all = passBars({ blocks, source: 'chords' });
  assert.equal(all.n, 6);
  const part = passBars({ blocks, source: 'chords', range: { from: 2, to: 3 } });
  assert.equal(part.n, 2);
  assert.deepEqual(part.plan.map(b => [b.label, b.blockIndex]), [['F', 1], ['E7', 2]]);
  const melody = passBars({ blocks, source: 'score', meter: '4/4', score: S.fromText('A4:w B4:w C5:w D5:w E5:w F5:w'), range: { from: 1, to: 2 } });
  assert.equal(melody.n, 2);
  assert.equal(melody.melody[0].events[0].midi, 71);
});
