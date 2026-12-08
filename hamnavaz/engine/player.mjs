// Transport: turns blocks / score into scheduled piano notes, bar by bar.
// The same scheduleBar() is used live (look-ahead timer) and offline (A/B renders),
// so what you hear in the browser is what the comparison files contain.
import { planBars, arrangeBar, barPedal, METERS, PATTERNS } from './arranger.mjs';
import { scoreBars } from './score.mjs';

export const PEDAL_LEVELS = { off: 0, half: 0.5, on: 1 };

export function secondsPerTick(meter, bpm) {
  return 60 / bpm / METERS[meter].beatTicks;
}

// Everything one bar will play, in seconds from the bar start.
export function barContent(state, plan, barIndex, melodyBars) {
  const m = METERS[state.meter];
  const spt = secondsPerTick(state.meter, state.bpm);
  const out = { notes: [], pedal: [], seconds: m.barTicks * spt, info: null };
  const useScore = state.source === 'score' && melodyBars?.length;
  const n = useScore ? melodyBars.length : plan.length;
  if (!n) return out;
  const i = barIndex % n;
  const bar = plan.length ? plan[(useScore ? barIndex : i) % plan.length] : null;
  const pedalValue = PEDAL_LEVELS[state.pedal] ?? 0;
  const withChords = !useScore || state.scoreWithChords;
  if (bar && withChords) {
    const o = { meter: state.meter, sub: state.sub, pattern: state.pattern, dynamics: state.dynamics, pedal: pedalValue };
    for (const e of arrangeBar(bar, o)) out.notes.push({ t: e.tick * spt + (e.offset || 0), dur: e.dur * spt, midi: e.midi, vel: e.vel, role: e.role });
    for (const p of barPedal(bar, o, pedalValue)) out.pedal.push({ t: p.tick * spt + (p.delayMs || 0) / 1000, value: p.value });
  }
  if (useScore) {
    const mb = melodyBars[i];
    for (const e of mb.events) if (!e.rest) out.notes.push({ t: e.tick * spt, dur: e.ticks * spt * 0.97, midi: e.midi, vel: state.melodyVel || 60, role: 'melody', index: e.index });
    if (!withChords && pedalValue > 0) out.pedal.push({ t: 0, value: 0 }, { t: 0.09, value: pedalValue * 0.7 });
  }
  out.info = {
    bar: i, of: n,
    blockIndex: bar && !useScore ? bar.blockIndex : bar?.blockIndex ?? -1,
    label: bar?.label ?? '',
    next: bar ? (useScore ? plan[(barIndex + 1) % plan.length] : plan[(i + 1) % plan.length])?.label ?? '' : '',
    role: bar?.role, counts: m.counts, meter: state.meter,
    barInBlock: bar?.barInBlock ?? 0, blockBars: bar?.blockBars ?? 1,
    melody: useScore ? melodyBars[i].events.map(e => ({ index: e.index, t: e.tick * spt, end: (e.tick + e.ticks) * spt })) : [],
  };
  return out;
}

export function scheduleBar(piano, content, t0) {
  // Pedal first, so notes resolve against the pedal they will meet.
  for (const p of content.pedal) piano.setPedal(p.value, t0 + p.t);
  for (const nt of content.notes) piano.noteOn(nt.midi, nt.vel, t0 + nt.t, nt.dur);
}

// The bars one pass plays: the whole arrangement, or the practice range (bar indices, inclusive).
export function passBars(state) {
  let plan = planBars(state.blocks);
  let melody = state.source === 'score' ? scoreBars(state.score, state.meter) : null;
  const r = state.range;
  if (r && r.to >= r.from) {
    if (plan.length) plan = plan.slice(Math.min(r.from, plan.length - 1), Math.min(r.to, plan.length - 1) + 1);
    if (melody?.length > r.from) melody = melody.slice(r.from, r.to + 1);
  }
  return { plan, melody, n: state.source === 'score' && melody?.length ? melody.length : plan.length };
}

export class Player {
  constructor(piano, getState, onVisual) {
    this.piano = piano;
    this.getState = getState;
    this.onVisual = onVisual;
    this.running = false;
  }

  allEvents(state) {
    const { plan, melody, n } = passBars(state);
    const notes = [];
    for (let i = 0; i < n; i++) notes.push(...barContent(state, plan, i, melody).notes.map(x => ({ midi: x.midi, vel: x.vel })));
    return notes;
  }

  async start() {
    const ctx = this.piano.ctx;
    const state = this.getState();
    await this.piano.prepare(this.allEvents(state));
    this.replan();
    this.running = true;
    this.bar = 0;
    this.nextAt = ctx.currentTime + 0.12;
    this.visual = [];
    // count-in: one bar of clicks at the tempo the first pass will play
    if (state.countIn) {
      const c = barContent(state, this.plan, 0, this.melody);
      if (c.seconds > 0) { this.click(this.nextAt, c); this.nextAt += c.seconds; }
    }
    this.timer = setInterval(() => this.pump(), 25);
    this.pump();
  }

  replan() {
    const state = this.getState();
    const p = passBars(state);
    this.plan = p.plan; this.melody = p.melody; this.passLength = p.n;
    // decode anything new (e.g. a chord added while playing) in the background
    this.piano.prepare(this.allEvents(state)).catch(() => {});
  }

  pump() {
    if (!this.running) return;
    const ctx = this.piano.ctx;
    const state = this.getState();
    const horizon = ctx.currentTime + 0.35;
    // A tab that slept: skip missed bars instead of firing a burst of stale notes.
    if (this.nextAt < ctx.currentTime - 0.05) {
      const c = barContent(state, this.plan, this.bar, this.melody);
      while (this.nextAt < ctx.currentTime && c.seconds > 0) { this.nextAt += c.seconds; this.bar++; }
    }
    while (this.nextAt < horizon) {
      // a new pass begins: let the app change the tempo (gradual speed-up) before it is scheduled
      if (this.bar > 0 && this.passLength && this.bar % this.passLength === 0 && this.passHooked !== this.bar) {
        this.passHooked = this.bar;
        this.onPass?.(this.bar / this.passLength);
      }
      const c = barContent(this.onPass ? this.getState() : state, this.plan, this.bar, this.melody);
      if (!c.info) { this.stop(); return; }
      if (!state.loop && this.bar >= c.info.of) { this.finish(); return; }
      scheduleBar(this.piano, c, this.nextAt);
      if (state.click) this.click(this.nextAt, c);
      this.onVisual?.({ at: this.nextAt, seconds: c.seconds, ...c.info, notes: c.notes });
      this.nextAt += c.seconds;
      this.bar++;
    }
    this.piano.collect(ctx.currentTime);
  }

  click(t0, c) {
    const ctx = this.piano.ctx;
    const m = METERS[c.info.meter];
    const step = c.seconds / m.counts;
    for (let i = 0; i < m.counts; i++) {
      const strong = i === 0 || (m.compound && i % 3 === 0);
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = i === 0 ? 1500 : strong ? 1200 : 950;
      const t = t0 + i * step;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(strong ? 0.09 : 0.05, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      o.connect(g); g.connect(this.piano.out); o.start(t); o.stop(t + 0.06);
      o.onended = () => { o.disconnect(); g.disconnect(); };
    }
  }

  // Not looping: the last bar rings on the pedal, then the dampers fall.
  finish() {
    this.running = false;
    clearInterval(this.timer);
    const end = this.nextAt;
    this.piano.setPedal(1, end - 0.05);
    this.endTimer = setTimeout(() => { this.piano.setPedal(0, this.piano.ctx.currentTime + 0.01); this.onVisual?.({ ended: true }); }, (end - this.piano.ctx.currentTime + 5) * 1000);
  }

  stop() {
    this.running = false;
    clearInterval(this.timer);
    clearTimeout(this.endTimer);
    this.piano.allOff(this.piano.ctx.currentTime + 0.005);
  }
}

// Offline render of N passes (used for A/B files and tests).
export async function renderOffline({ makePiano, state, passes = 1, tail = 6, sampleRate = 44100 }) {
  const plan = planBars(state.blocks);
  const melody = state.source === 'score' ? scoreBars(state.score, state.meter) : null;
  const n = (state.source === 'score' && melody?.length ? melody.length : plan.length) * passes;
  let seconds = 0;
  const contents = [];
  for (let i = 0; i < n; i++) { const c = barContent(state, plan, i, melody); contents.push(c); seconds += c.seconds; }
  const ctx = new OfflineAudioContext(2, Math.ceil((seconds + tail + 0.3) * sampleRate), sampleRate);
  const piano = await makePiano(ctx);
  await piano.prepare(contents.flatMap(c => c.notes));
  let t = 0.15;
  for (const c of contents) { scheduleBar(piano, c, t); t += c.seconds; }
  // Ending: keep the last chord on the pedal and let it decay naturally.
  if ((PEDAL_LEVELS[state.pedal] ?? 0) > 0) piano.setPedal(PEDAL_LEVELS[state.pedal], t - 0.02);
  piano.setPedal(0, t + tail);
  return ctx.startRendering();
}

export { PATTERNS };
