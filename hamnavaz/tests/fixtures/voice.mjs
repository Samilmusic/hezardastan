// A synthetic "singer" for tests: harmonic tone with vibrato, soft attacks and a little noise,
// deliberately out of tune by `cents`. Deterministic (seeded noise).
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midiOfName = n => 12 * (Number(n.at(-1)) + 1) + PC[n[0]] + (n.includes('#') ? 1 : n.includes('b') ? -1 : 0);
// A minor phrase: Am | F | E | Am, 78 BPM.
export const PHRASE = [['A4', 1], ['C5', .5], ['B4', .5], ['A4', 1], ['E4', 1], ['F4', 1], ['A4', 1], ['C5', 1.5], ['B4', .5],
  ['E5', 2], ['D5', 1], ['C5', 1], ['B4', 1], ['G#4', 1], ['A4', 2]];
export function sing(phrase = PHRASE, { sr = 48000, bpm = 78, cents = -30, lead = 0.4, gain = 0.2 } = {}) {
  const beat = 60 / bpm;
  const total = lead + phrase.reduce((s, x) => s + x[1], 0) * beat + 0.4;
  const y = new Float32Array(Math.ceil(total * sr));
  let t = lead, ph = 0, seed = 12345;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let i = 0; i < y.length; i++) y[i] = rnd() * 0.002;
  for (const [n, b] of phrase) {
    const f = 440 * 2 ** ((midiOfName(n) - 69 + cents / 100) / 12), len = b * beat * 0.92;
    for (let i = 0; i < len * sr; i++) {
      const tt = i / sr, vib = 1 + 0.006 * Math.sin(2 * Math.PI * 5.5 * tt);
      const env = Math.min(1, tt / 0.03) * Math.min(1, (len - tt) / 0.04);
      ph += 2 * Math.PI * f * vib / sr;
      y[Math.floor((t + tt) * sr)] += env * gain * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.25 * Math.sin(3 * ph));
    }
    t += b * beat;
  }
  return y;
}
export function wav(y, sr = 48000) {
  const b = Buffer.alloc(44 + y.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + y.length * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24);
  b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(y.length * 2, 40);
  for (let i = 0; i < y.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(y[i] * 32767))), 44 + i * 2);
  return b;
}
