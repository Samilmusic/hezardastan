// The previous Hamnavaz voice code (commit ba00a7a, dist/piano-looper/loop.js), copied with
// only its DOM reads replaced by the defaults the page shipped with:
// bank "studio" (FreePats YDP two-layer sprite), sustain 68 %, room "cinema", key noise 35 %,
// volume 72 %, bus compressor. Used solely to render the "before" side of the A/B.
const refs = Array.from({ length: 14 }, (_, i) => 36 + i * 3);
const slice = 4.25;
const KEYS_NOISE = 0.35, ROOM_WET = 0.185, VOLUME = 0.72;

async function decodeBank(ctx, url) {
  const response = await fetch(url);
  const decoded = await ctx.decodeAudioData(await response.arrayBuffer());
  const frames = Math.round(slice * decoded.sampleRate);
  return refs.map((_, i) => {
    const target = ctx.createBuffer(decoded.numberOfChannels, frames, decoded.sampleRate);
    for (let c = 0; c < decoded.numberOfChannels; c++) target.copyToChannel(decoded.getChannelData(c).subarray(i * frames, (i + 1) * frames), c);
    return target;
  });
}
async function loadNoise(ctx, url) {
  const r = await fetch(url);
  const decoded = await ctx.decodeAudioData(await r.arrayBuffer());
  const frames = Math.round(.32 * decoded.sampleRate);
  return Array.from({ length: 4 }, (_, i) => {
    const b = ctx.createBuffer(decoded.numberOfChannels, frames, decoded.sampleRate);
    for (let j = 0; j < decoded.numberOfChannels; j++) b.copyToChannel(decoded.getChannelData(j).subarray(i * frames, (i + 1) * frames), j);
    return b;
  });
}
function pianoRoom(ctx, bus, out) {
  const wet = ctx.createGain(), filter = ctx.createBiquadFilter(), convo = ctx.createConvolver();
  filter.type = 'lowpass'; filter.frequency.value = 6000;
  const sr = ctx.sampleRate, len = Math.floor(1.15 * sr), response = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const d = response.getChannelData(c); let seed = (1836311903 + 183 * c) >>> 0;
    for (let i = Math.round(.022 * sr); i < len; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const t = i / sr; d[i] = (seed / 4294967296 * 2 - 1) * Math.exp(-t * 5.8) * .10;
    }
    for (const [t, a] of [[.026, .7], [.046, .40], [.072, .29], [.101, .18]]) { const i = Math.round((t + c * .004) * sr); d[i] += a; }
  }
  convo.buffer = response;
  bus.connect(out); bus.connect(convo); convo.connect(filter); filter.connect(wet); wet.connect(out);
  wet.gain.value = ROOM_WET;
}
function releaseSample(s, t, note, gain) {
  const ctx = s.ctx;
  const source = ctx.createBufferSource(), loud = ctx.createGain();
  source.buffer = s.noise[Math.max(0, Math.min(3, Math.round((note - 36) / 12)))];
  loud.gain.value = KEYS_NOISE * (.034 + Math.min(.5, gain) * .050);
  source.connect(loud); loud.connect(s.bus); source.start(t);
}
function note(s, e, t) {
  const ctx = s.ctx;
  const nearest = Math.max(0, Math.min(refs.length - 1, Math.round((e.note - 36) / 3)));
  const speed = 2 ** ((e.note - refs[nearest]) / 12);
  const blend = Math.max(0, Math.min(1, (e.gain - .35) / .20));
  const layers = [[s.bank.soft[nearest], (1 - blend) * 1.39], [s.bank.firm[nearest], blend * .88]];
  const pedal = s.pedal || 0, dry = e.duration;
  const available = layers[0][0].duration / speed - .065;
  const harmonyEnd = s.changeAt == null ? Infinity : Math.max(.09, s.changeAt - t);
  const releaseAt = Math.max(.045, Math.min(available, harmonyEnd, dry + pedal * (.24 + s.bar * .74)));
  const release = .028 + pedal * .065;
  for (const [sample, weight] of layers) {
    if (weight < .025) continue;
    const source = ctx.createBufferSource(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
    source.buffer = sample; source.playbackRate.value = speed;
    filter.type = 'lowpass'; filter.frequency.value = 6400 + blend * 4700;
    source.connect(filter); filter.connect(gain); gain.connect(s.bus);
    gain.gain.setValueAtTime(.0001, t); gain.gain.linearRampToValueAtTime(e.gain * weight, t + .0025);
    gain.gain.setTargetAtTime(.0001, t + releaseAt, release);
    source.start(t); source.stop(t + Math.min(sample.duration / speed, releaseAt + release * 5));
  }
  releaseSample(s, t + Math.min(dry, releaseAt), e.note, e.gain);
}

// bars: [{seconds, changeAt (seconds from bar start or null), notes:[{t,dur,midi,vel}]}]
export async function renderOld(bars, base, tail = 6, sampleRate = 44100) {
  const seconds = bars.reduce((s, b) => s + b.seconds, 0);
  const ctx = new OfflineAudioContext(2, Math.ceil((seconds + tail + .3) * sampleRate), sampleRate);
  const [soft, firm, noise] = await Promise.all([decodeBank(ctx, base + 'studio-soft-v7.mp3'), decodeBank(ctx, base + 'studio-firm-v7.mp3'), loadNoise(ctx, base + 'keys-v4.mp3')]);
  const limited = ctx.createDynamicsCompressor(); limited.threshold.value = -14; limited.knee.value = 14; limited.ratio.value = 3; limited.connect(ctx.destination);
  const master = ctx.createGain(); master.connect(limited); master.gain.value = VOLUME * .77;
  const bus = ctx.createGain(); pianoRoom(ctx, bus, master);
  const s = { ctx, bank: { soft, firm }, noise, bus, pedal: .68 };
  let at = .15;
  for (const b of bars) {
    s.bar = b.seconds;
    s.changeAt = b.changeAt == null ? undefined : at + b.changeAt;
    for (const n of b.notes) note(s, { note: n.midi, gain: n.vel / 100, duration: n.dur }, at + n.t);
    at += b.seconds;
  }
  return ctx.startRendering();
}
