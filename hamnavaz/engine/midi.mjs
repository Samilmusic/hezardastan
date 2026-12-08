// Standard MIDI File (type 1) writer, PPQ 480, with tempo, time signature and sustain pedal.
import { METERS, arrange } from './arranger.mjs';
import { scoreBars } from './score.mjs';
import { PEDAL_LEVELS } from './player.mjs';

const vlq = n => {
  const bytes = [n & 0x7f];
  while ((n >>= 7)) bytes.unshift((n & 0x7f) | 0x80);
  return bytes;
};
const str = s => [...s].map(c => c.charCodeAt(0) & 0x7f);
const u32 = n => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

function chunk(type, data) {
  return [...str(type), ...u32(data.length), ...data];
}

function track(events) {
  // events: {tick, bytes, order}
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const out = [];
  let last = 0;
  for (const e of events) { out.push(...vlq(e.tick - last), ...e.bytes); last = e.tick; }
  out.push(0, 0xff, 0x2f, 0);
  return out;
}

export function quarterBpm(meter, bpm) {
  return METERS[meter].compound ? bpm * 1.5 : bpm;
}

export function buildMidi({ blocks, score, meter, bpm, pattern, sub, dynamics, pedal, source, scoreWithChords, passes = 1 }) {
  const m = METERS[meter];
  const [num, den] = meter.split('/').map(Number);
  const usPerQuarter = Math.round(60_000_000 / quarterBpm(meter, bpm));
  const conductor = [
    { tick: 0, order: 0, bytes: [0xff, 0x03, ...vlq(8), ...str('Hamnavaz')] },
    { tick: 0, order: 1, bytes: [0xff, 0x51, 3, (usPerQuarter >> 16) & 255, (usPerQuarter >> 8) & 255, usPerQuarter & 255] },
    { tick: 0, order: 2, bytes: [0xff, 0x58, 4, num, Math.log2(den), m.compound ? 36 : 24, 8] },
  ];
  const tracks = [track(conductor)];
  const melody = score?.notes?.length ? scoreBars(score, meter) : [];
  const withChords = source !== 'score' || scoreWithChords || !melody.length;
  const pedalValue = PEDAL_LEVELS[pedal] ?? 0;
  const progressionBars = blocks.reduce((s, b) => s + b.bars, 0);
  const span = source === 'score' && melody.length ? melody.length : progressionBars;

  if (withChords && blocks.length) {
    const ev = [{ tick: 0, order: 0, bytes: [0xff, 0x03, ...vlq(13), ...str('Accompaniment')] }];
    const one = arrange(blocks, { meter, sub, pattern, dynamics, pedal: pedalValue });
    const reps = Math.ceil((span * passes) / Math.max(1, one.bars.length));
    for (let r = 0; r < reps; r++) {
      const off = r * one.totalTicks;
      for (const e of one.events) {
        const t = e.tick + off;
        if (t >= span * passes * m.barTicks) continue;
        ev.push({ tick: t, order: 2, bytes: [0x90, e.midi, e.vel] }, { tick: t + e.dur, order: 1, bytes: [0x80, e.midi, 0] });
      }
      for (const p of one.pedal) {
        const t = p.tick + off + Math.round((p.delayMs || 0) / 1000 * (480 * quarterBpm(meter, bpm) / 60));
        if (t >= span * passes * m.barTicks) continue;
        ev.push({ tick: t, order: 0, bytes: [0xb0, 64, Math.round(p.value * 127)] });
      }
    }
    ev.push({ tick: span * passes * m.barTicks, order: 0, bytes: [0xb0, 64, 0] });
    tracks.push(track(ev));
  }
  if (melody.length && source === 'score') {
    const ev = [{ tick: 0, order: 0, bytes: [0xff, 0x03, ...vlq(6), ...str('Melody')] }];
    for (let r = 0; r < passes; r++) melody.forEach((bar, b) => {
      for (const e of bar.events) {
        if (e.rest) continue;
        const t = (r * melody.length + b) * m.barTicks + e.tick;
        ev.push({ tick: t, order: 2, bytes: [0x91, e.midi, 72] }, { tick: t + e.ticks, order: 1, bytes: [0x81, e.midi, 0] });
      }
    });
    tracks.push(track(ev));
  }
  const header = chunk('MThd', [0, 1, 0, tracks.length, (480 >> 8) & 255, 480 & 255]);
  return new Uint8Array([...header, ...tracks.flatMap(t => chunk('MTrk', t))]);
}

// Minimal reader, used by the tests to check what the writer produced.
export function readMidi(bytes) {
  const d = bytes;
  let p = 0;
  const rd = n => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + d[p++]; return v; };
  const rv = () => { let v = 0, b; do { b = d[p++]; v = v * 128 + (b & 0x7f); } while (b & 0x80); return v; };
  const tag = () => String.fromCharCode(d[p++], d[p++], d[p++], d[p++]);
  if (tag() !== 'MThd') throw new Error('not midi');
  rd(4); const format = rd(2), ntr = rd(2), ppq = rd(2);
  const tracks = [];
  for (let t = 0; t < ntr; t++) {
    if (tag() !== 'MTrk') throw new Error('bad track');
    const end = rd(4) + p;
    let tick = 0, status = 0;
    const evs = [];
    while (p < end) {
      tick += rv();
      let b = d[p];
      if (b & 0x80) { status = b; p++; }
      if (status === 0xff) {
        const type = d[p++], len = rv(), data = d.slice(p, p + len); p += len;
        evs.push({ tick, meta: type, data: [...data] });
      } else {
        const hi = status & 0xf0, a = d[p++], c = (hi === 0xc0 || hi === 0xd0) ? 0 : d[p++];
        evs.push({ tick, status, a, b: c });
      }
    }
    tracks.push(evs);
  }
  return { format, ppq, tracks };
}
