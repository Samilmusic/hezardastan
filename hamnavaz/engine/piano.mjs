// Hamnavaz grand: a Web Audio sampler for the prepared Salamander Grand Piano V3 bank.
//
// Per note: the nearest sampled pitch (at most one semitone away, never more), the real
// velocity layer for that strength, and a small in-layer gain trim. No filters, no EQ.
// Key release: dampers fall with a register-dependent time and the recorded release
// resonance of the string is played. Pedal: off / half / on, with recorded pedal mechanics.
// The bank has no pedal-down sustain recordings; sustained notes are the same recordings
// left undamped, which is what a pedal does to a string.

const LAYERS = [ // [layer, lowest MIDI velocity, nominal velocity]
  [2, 1, 30], [5, 37, 44], [8, 51, 57], [10, 65, 72], [13, 81, 96],
];
const NO_DAMPER = 89; // the top strings of a grand have no dampers

export function layerFor(vel, layers = LAYERS) {
  let pick = layers[0];
  for (const l of layers) if (vel >= l[1]) pick = l;
  return pick;
}

export function damperTau(midi) {
  return midi < 36 ? 0.16 : midi < 48 ? 0.11 : midi < 60 ? 0.085 : midi < 72 ? 0.07 : 0.055;
}

// With the dampers only touching the strings, bass keeps more than treble.
export function halfPedalTau(midi, value) {
  const f = Math.max(0, Math.min(1, (value - 0.15) / 0.7));
  const reg = midi < 48 ? 1.6 : midi < 64 ? 1.0 : 0.6;
  return (0.12 + 0.55 * f) * reg;
}

export class GrandPiano {
  constructor(ctx, { base = './samples/', manifest, destination, source } = {}) {
    this.ctx = ctx;
    this.base = base;
    // source(file, signal) -> ArrayBuffer; defaults to fetching base + file.
    this.source = source || (async (f, signal) => {
      const r = await fetch(this.base + f, { signal });
      if (!r.ok) throw new Error('sample ' + f + ' ' + r.status);
      return r.arrayBuffer();
    });
    this.manifest = manifest;
    this.encoded = new Map();   // file -> ArrayBuffer (compressed, small)
    this.decoded = new Map();   // file -> AudioBuffer
    this.decoding = new Map();  // file -> Promise
    this.voices = [];
    this.pedalLine = [{ time: 0, value: 0 }];
    this.pedalNoise = 1;
    this.out = ctx.createGain();
    this.out.gain.value = 1;
    if (destination) this.out.connect(destination);
    const notes = manifest.notes;
    // Only the layers this build ships (the portal build leaves out the forte layer to fit the server's limit).
    const shipped = new Set(notes.map(n => n.layer));
    this.layers = LAYERS.filter(l => shipped.has(l[0]));
    this.positions = [...new Set(notes.map(n => n.midi))].sort((a, b) => a - b);
    this.byKey = new Map(notes.map(n => [n.midi + ':' + n.layer, n]));
    this.res = new Map(manifest.resonance.map(r => [r.midi + ':' + r.set, r]));
    this.keys = new Map(manifest.hammer.map(r => [r.midi, r]));
  }

  nearest(midi) {
    let best = this.positions[0];
    for (const p of this.positions) if (Math.abs(p - midi) < Math.abs(best - midi)) best = p;
    return best;
  }

  // ------------------------------------------------------------ loading
  async fetchAll(onProgress, signal) {
    const files = [...this.manifest.notes, ...this.manifest.resonance, ...this.manifest.hammer, ...this.manifest.pedal].map(x => x.file);
    let done = 0;
    const queue = files.filter(f => !this.encoded.has(f));
    const total = queue.length;
    const worker = async () => {
      while (queue.length) {
        const f = queue.shift();
        this.encoded.set(f, await this.source(f, signal));
        done++;
        onProgress?.(done / total);
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
  }

  decode(file) {
    if (this.decoded.has(file)) return Promise.resolve(this.decoded.get(file));
    if (this.decoding.has(file)) return this.decoding.get(file);
    const bytes = this.encoded.get(file);
    if (!bytes) return Promise.reject(new Error('not fetched ' + file));
    const p = new Promise((res, rej) => this.ctx.decodeAudioData(bytes.slice(0), res, rej)).then(buf => {
      this.decoded.set(file, buf);
      this.decoding.delete(file);
      return buf;
    });
    this.decoding.set(file, p);
    return p;
  }

  // Decode only what an arrangement will play: keeps an iPhone tab well under 150 MB.
  filesFor(events) {
    const need = new Set();
    for (const e of events) {
      const pos = this.nearest(e.midi);
      need.add(this.byKey.get(pos + ':' + layerFor(e.vel, this.layers)[0]).file);
      const r = this.res.get(pos + ':' + (e.vel <= 44 ? 'soft' : 'loud'));
      if (r) need.add(r.file);
      const k = this.keys.get(pos);
      if (k) need.add(k.file);
    }
    for (const p of this.manifest.pedal) need.add(p.file);
    return need;
  }

  async prepare(events) {
    await Promise.all([...this.filesFor(events)].map(f => this.decode(f)));
  }

  // ------------------------------------------------------------ pedal
  pedalAt(t) {
    let v = 0;
    for (const p of this.pedalLine) { if (p.time <= t + 1e-6) v = p.value; else break; }
    return v;
  }

  setPedal(value, time) {
    const before = this.pedalAt(time);
    this.pedalLine = this.pedalLine.filter(p => p.time < time - 1e-6 || p.time > time + 1e-6);
    this.pedalLine.push({ time, value });
    this.pedalLine.sort((a, b) => a.time - b.time);
    if (this.pedalLine.length > 64) this.pedalLine.splice(0, this.pedalLine.length - 64);
    if (this.pedalNoise > 0 && (before < 0.15) !== (value < 0.15)) this.pedalSound(value >= 0.15, time);
    for (const v of this.voices) {
      if (v.midi >= NO_DAMPER) continue;
      if (v.keyUp > time) { this.resolve(v); continue; }
      if (v.damped && v.dampedAt <= time) continue;
      if (value < before) this.releaseHeld(v, time, value);
    }
  }

  pedalSound(down, time) {
    const list = this.manifest.pedal.filter(p => p.kind === (down ? 'down' : 'up'));
    const pick = list[Math.floor(time * 7) % list.length];
    const buf = pick && this.decoded.get(pick.file);
    if (!buf) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = buf;
    g.gain.value = 0.1 * this.pedalNoise; // ≈ −20 dB, as in the source SFZ
    s.connect(g); g.connect(this.out);
    s.start(Math.max(time, this.ctx.currentTime));
    s.onended = () => { s.disconnect(); g.disconnect(); };
  }

  // ------------------------------------------------------------ notes
  noteOn(midi, vel, time, duration) {
    const ctx = this.ctx;
    const pos = this.nearest(midi);
    let [layer, , nominal] = layerFor(vel, this.layers);
    let info = this.byKey.get(pos + ':' + layer);
    let buf = info && this.decoded.get(info.file);
    if (!buf) { // fall back to any decoded layer of this pitch rather than drop the note
      for (const l of this.layers) {
        const alt = this.byKey.get(pos + ':' + l[0]);
        if (alt && this.decoded.get(alt.file)) { info = alt; buf = this.decoded.get(alt.file); nominal = l[2]; layer = l[0]; break; }
      }
    }
    if (!buf) return null;
    const start = Math.max(time, ctx.currentTime);
    // A string struck again: the previous vibration is taken over by the new stroke.
    for (const v of this.voices) if (v.midi === midi && !v.damped && v.start < start) this.damp(v, start, 0.05, false);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 2 ** ((midi - pos) / 12 + (info.tuneCents || 0) / 1200);
    const gain = ctx.createGain();
    const trim = 10 ** ((40 * Math.log10(vel / nominal) * 0.5) / 20); // gentle in-layer veltrack
    const level = Math.min(1.6, trim);
    gain.gain.setValueAtTime(level, start);
    src.connect(gain); gain.connect(this.out);
    src.start(start);
    const v = { midi, vel, pos, layer, src, gain, level, start, keyUp: start + Math.max(0.03, duration), damped: false, held: false, rel: [],
      end: start + buf.duration / src.playbackRate.value };
    src.onended = () => { src.disconnect(); gain.disconnect(); this.voices = this.voices.filter(x => x !== v); };
    src.stop(v.end);
    this.voices.push(v);
    this.resolve(v);
    this.limitVoices(start);
    this.collect(ctx.currentTime);
    return v;
  }

  // What happens when this key comes up, given the pedal at that moment.
  resolve(v) {
    if (v.midi >= NO_DAMPER) return;
    const p = this.pedalAt(v.keyUp);
    const t = v.keyUp;
    this.undoFrom(v, t);
    cancelFrom(v.gain.gain, t, v.level);
    if (p < 0.15) { v.held = false; this.damp(v, t, damperTau(v.midi), true); }
    else if (p < 0.85) { v.held = true; v.gain.gain.setTargetAtTime(0, t, halfPedalTau(v.midi, p)); }
    else v.held = true;
  }

  // Pedal lifted (fully or to half) while this key is already up.
  releaseHeld(v, time, value) {
    cancelFrom(v.gain.gain, time, null);
    if (value < 0.15) this.damp(v, time, damperTau(v.midi), true);
    else v.gain.gain.setTargetAtTime(0, time, halfPedalTau(v.midi, value));
  }

  damp(v, time, tau, withRelease) {
    if (v.damped && v.dampedAt <= time) return;
    v.damped = true; v.dampedAt = time; v.tau = tau;
    v.gain.gain.setTargetAtTime(0, time, tau);
    if (withRelease) this.releaseSounds(v, time);
  }

  // A damper scheduled for the future is withdrawn when a later pedal event keeps the string free.
  undoFrom(v, time) {
    if (!v.damped || v.dampedAt < time - 1e-6) return;
    v.damped = false;
    for (const s of v.rel) { try { s.stop(); } catch { /* ended */ } }
    v.rel = [];
  }

  // Called by the live scheduler: free voices whose dampers have silenced them.
  collect(now) {
    for (const v of this.voices) if (v.damped && !v.stopped && now > v.dampedAt + v.tau * 9) {
      v.stopped = true;
      try { v.src.stop(); } catch { /* ended */ }
    }
  }

  // Recorded damper-on-string resonance and key release, attenuated by how long the note
  // has been ringing (the source SFZ's rt_decay, in dB per second).
  releaseSounds(v, time) {
    const held = Math.max(0, time - v.start);
    const soft = v.vel <= 44;
    const r = this.res.get(v.pos + ':' + (soft ? 'soft' : 'loud'));
    const rtDecay = soft ? 7 : v.pos < 30 ? 6 : v.pos < 37 ? 7 : v.pos < 49 ? 8 : 9;
    const velGain = (v.vel / 127) ** 0.9;
    if (r && this.decoded.get(r.file)) {
      const db = (soft ? 0 : -4) - rtDecay * held;
      if (db > -48) v.rel.push(this.oneShot(this.decoded.get(r.file), time, 10 ** (db / 20) * velGain * 1.6, 2 ** ((v.midi - v.pos) / 12)));
    }
    const k = this.keys.get(v.pos);
    if (k && this.decoded.get(k.file)) {
      const db = -30 - 2 * held;
      v.rel.push(this.oneShot(this.decoded.get(k.file), time, 10 ** (db / 20) * velGain * 2, 1));
    }
  }

  oneShot(buf, time, gain, rate) {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = buf; s.playbackRate.value = rate;
    g.gain.value = gain;
    s.connect(g); g.connect(this.out);
    s.start(Math.max(time, this.ctx.currentTime));
    s.onended = () => { s.disconnect(); g.disconnect(); };
    return s;
  }

  limitVoices(now) {
    const max = 56;
    if (this.voices.length <= max) return;
    const order = [...this.voices].sort((a, b) => (b.damped - a.damped) || a.start - b.start);
    for (const v of order.slice(0, this.voices.length - max)) this.damp(v, now, 0.03, false);
  }

  // Stop: every damper falls, as when a pianist lifts hands and pedal together.
  allOff(time = this.ctx.currentTime) {
    this.pedalLine = [{ time: 0, value: 0 }];
    for (const v of this.voices) {
      for (const s of v.rel) { try { s.stop(time); } catch { /* ended */ } }
      if (v.start > time) { try { v.src.stop(); } catch { /* not started */ } v.damped = true; v.stopped = true; continue; }
      cancelFrom(v.gain.gain, time, null);
      if (!v.damped || v.dampedAt > time) { v.damped = false; this.damp(v, time, v.midi >= NO_DAMPER ? 0.25 : damperTau(v.midi) * 1.4, false); }
    }
  }
}

function cancelFrom(param, time, fallback) {
  if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(time);
  else {
    param.cancelScheduledValues(time);
    if (fallback != null) param.setValueAtTime(fallback, time);
  }
}
