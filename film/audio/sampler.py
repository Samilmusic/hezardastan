"""Tiny sampler over the FluidR3_GM (CC BY 3.0) note samples shipped in dist/air/samples."""
import os
import subprocess
import numpy as np
from dsp import SR, n_, fade, lp, resample_const, resample_curve, smooth

HERE = os.path.dirname(os.path.abspath(__file__))
SAMPLES = os.path.normpath(os.path.join(HERE, '..', '..', 'dist', 'air', 'samples'))
CACHE = os.path.join(HERE, '.cache')
PC = {'C': 0, 'Eb': 3, 'Gb': 6, 'A': 9}


def _decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype='<f4').astype(np.float64)


class Sampler:
    def __init__(self, inst):
        os.makedirs(CACHE, exist_ok=True)
        cf = os.path.join(CACHE, inst + '.npz')
        if os.path.exists(cf):
            z = np.load(cf)
            self.s = {int(k): z[k].astype(np.float64) for k in z.files}
        else:
            self.s = {}
            for name, pc in PC.items():
                for octv in range(1, 8):
                    p = os.path.join(SAMPLES, inst, f'{name}{octv}.mp3')
                    if not os.path.exists(p):
                        continue
                    x = _decode(p)
                    # trim leading silence (mp3 encoder delay) to the first sample above -45 dB of peak
                    thr = np.max(np.abs(x)) * 0.006
                    i0 = max(0, int(np.argmax(np.abs(x) > thr)) - 24)
                    self.s[12 * (octv + 1) + pc] = x[i0:]
            np.savez(cf, **{str(k): v.astype(np.float32) for k, v in self.s.items()})
        self.keys = np.array(sorted(self.s))

    def nearest(self, midi):
        k = int(self.keys[np.argmin(np.abs(self.keys - midi))])
        return k, self.s[k]

    def note(self, midi, dur, vel=0.8, release=0.25, bright=None, start=0.0):
        """one-shot note (piano, plucks). vel 0..1 scales gain and darkens the tone."""
        k, x = self.nearest(midi)
        y = resample_const(x[n_(start):], 2 ** ((midi - k) / 12))
        n = min(len(y), n_(dur + release))
        y = y[:n].copy()
        nr = min(n_(release), n)
        y[-nr:] *= np.exp(-np.linspace(0, 5.5, nr))
        y = fade(y, 0.001 if start == 0 else 0.01, 0.01)
        fc = bright if bright else 700 + 15000 * vel ** 1.6
        if fc < 15000:
            y = lp(y, fc, 1)
        return y * (0.25 + 0.75 * vel ** 1.3)

    def sustain(self, midi, dur, rng, t_from=0.5, t_to=2.2, grain=0.5, detune=0.0):
        """endless sustain through overlap-added long grains taken from the steady part of the sample."""
        k, x = self.nearest(midi)
        y = resample_const(x, 2 ** ((midi - k + detune / 100) / 12))
        g = n_(grain)
        hop = g // 2
        a, b = n_(t_from), min(n_(t_to), len(y) - g - 1)
        n = n_(dur) + g
        out = np.zeros(n + g)
        w = np.hanning(g)
        for pos in range(0, n, hop):
            o = rng.integers(a, max(a + 1, b))
            out[pos:pos + g] += y[o:o + g] * w
        return out[hop:hop + n_(dur)]
