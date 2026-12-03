"""Multitrack mixer, mastering chain and picture-sync analysis for the film score."""
import json
import numpy as np
from scipy import signal
from scipy.ndimage import minimum_filter1d, uniform_filter1d
from dsp import SR, n_, lp, hp, peak_eq, shelf, stereo, pan, convolve_reverb, lufs_integrated, true_peak
import instruments as I

# name: (group, gain_dB, hall send, plate send, far send)
TRACKS = {
    'air':      ('sfx',   0.0, 0.00, 0.00, 0.0),
    'bird_far': ('bird',  0.0, 0.00, 0.00, 1.0),
    'bird':     ('bird',  0.0, 0.16, 0.22, 0.0),
    'ney':      ('music', -1.5, 0.42, 0.10, 0.0),
    'ney_far':  ('music', 0.0, 0.90, 0.00, 0.0),
    'violin':   ('music', 0.0, 0.38, 0.12, 0.0),
    'piano':    ('music', -5.0, 0.26, 0.05, 0.0),
    'arp':      ('music', -3.0, 0.30, 0.05, 0.0),
    'ep':       ('music', 0.0, 0.40, 0.00, 0.0),
    'santoor':  ('music', 0.0, 0.34, 0.08, 0.0),
    'tar':      ('music', 0.0, 0.20, 0.18, 0.0),
    'strings':  ('music', 0.0, 0.38, 0.00, 0.0),
    'ost':      ('music', 0.0, 0.24, 0.10, 0.0),
    'pad':      ('music', 0.0, 0.25, 0.00, 0.0),
    'sub':      ('music', 0.0, 0.00, 0.00, 0.0),
    'pulse':    ('music', 0.0, 0.14, 0.06, 0.0),
    'glass':    ('music', 0.0, 0.50, 0.00, 0.0),
    'drums':    ('music', 0.0, 0.22, 0.06, 0.0),
    'perc':     ('music', 0.0, 0.10, 0.16, 0.0),
    'impact':   ('sfx',   0.0, 0.30, 0.00, 0.0),
    'riser':    ('sfx',   -3.0, 0.22, 0.00, 0.0),
    'fx':       ('sfx',   0.0, 0.28, 0.05, 0.0),
    'ui':       ('sfx',   0.0, 0.10, 0.16, 0.0),
}
FX = {
    'tar': I.tar_body,
    'bird_far': lambda x: lp(x, 4200, 2) * 0.22,
    'bird': lambda x: hp(x, 1200, 2),
    'ney': lambda x: hp(x, 220, 2),
    'ney_far': lambda x: lp(hp(x, 300, 2), 5000, 1),
    'violin': lambda x: peak_eq(hp(x, 180, 2), 3000, 1.5, 1.0),
    'pad': lambda x: hp(x, 70, 2),
    'strings': lambda x: hp(x, 110, 2),
    'ost': lambda x: hp(x, 150, 2),
    'santoor': lambda x: hp(x, 250, 2),
    'arp': lambda x: hp(x, 90, 2),
    'ep': lambda x: hp(x, 180, 2),
    'glass': lambda x: hp(x, 300, 2),
    'pulse': lambda x: hp(x, 100, 2),
    'riser': lambda x: hp(x, 200, 2),
    'fx': lambda x: hp(x, 150, 2),
}


class Mix:
    def __init__(self, T, seed=0, tail=7.0):
        self.T = T
        self.N = n_(T + tail)
        self.buf = {}
        self.auto = {}
        self.events = []
        self.rng = np.random.default_rng(seed)

    def add(self, track, x, t, gain=1.0, p=0.0):
        if track not in self.buf:
            self.buf[track] = np.zeros((self.N, 2), dtype=np.float32)
        x = pan(x, p) if x.ndim == 1 else x
        i0 = int(round(t * SR))
        if i0 < 0:
            x = x[-i0:]
            i0 = 0
        k = min(len(x), self.N - i0)
        if k > 0:
            self.buf[track][i0:i0 + k] += (x[:k] * gain).astype(np.float32)

    def ev(self, t, typ, label, **kw):
        if 0 <= t < self.T:
            e = {'t': round(float(t), 4), 'type': typ, 'label': label}
            e.update(kw)
            self.events.append(e)

    def duck(self, tracks, t0, t1, depth_db=-6.0, ramp=0.25):
        """gain automation: dip tracks by depth_db between t0 and t1 with cosine ramps."""
        g = 10 ** (depth_db / 20)
        for tr in tracks:
            if tr not in self.auto:
                self.auto[tr] = np.ones(self.N, dtype=np.float32)
            a, b = max(0, n_(t0 - ramp)), min(self.N, n_(t1 + ramp))
            tt = np.arange(a, b) / SR
            c = np.clip(np.minimum((tt - (t0 - ramp)) / ramp, ((t1 + ramp) - tt) / ramp), 0, 1)
            c = 0.5 - 0.5 * np.cos(np.pi * c)
            self.auto[tr][a:b] *= (1 + (g - 1) * c).astype(np.float32)

    def curve(self, tracks, fn):
        """multiply tracks by fn(t_seconds_array)."""
        tt = np.arange(self.N) / SR
        c = fn(tt).astype(np.float32)
        for tr in tracks:
            self.auto[tr] = self.auto.get(tr, np.ones(self.N, dtype=np.float32)) * c

    def stats(self):
        out = []
        for tr, b in sorted(self.buf.items()):
            pk = float(np.max(np.abs(b)))
            e = np.sqrt(np.mean(b.astype(np.float64) ** 2, axis=1))
            act = e[e > pk * 0.02]
            out.append(f'{tr:9s} peak {20*np.log10(pk+1e-9):6.1f} dB  active-rms {20*np.log10(np.sqrt(np.mean(act**2))+1e-9):6.1f} dB')
        return '\n'.join(out)

    def mixdown(self):
        groups = {g: np.zeros((self.N, 2)) for g in ('music', 'bird', 'sfx')}
        sends = {g: {r: None for r in ('hall', 'plate', 'far')} for g in groups}
        for tr, b in self.buf.items():
            g, gdb, sh, sp, sf = TRACKS[tr]
            x = b.astype(np.float64)
            if tr in self.auto:
                x *= self.auto[tr][:, None]
            if tr in FX:
                x = FX[tr](x)
            x *= 10 ** (gdb / 20)
            groups[g] += x
            for r, amt in (('hall', sh), ('plate', sp), ('far', sf)):
                if amt > 0:
                    sends[g][r] = x * amt if sends[g][r] is None else sends[g][r] + x * amt
        for g in groups:
            for r in ('hall', 'plate', 'far'):
                if sends[g][r] is not None:
                    groups[g] += convolve_reverb(sends[g][r], I.ir(r)) * {'hall': 0.9, 'plate': 0.8, 'far': 1.0}[r]
        n = n_(self.T)
        return {g: x[:n] for g, x in groups.items()}


def _smooth_min(need, w):
    g = minimum_filter1d(need, 2 * w + 1, mode='nearest')
    g = uniform_filter1d(g, w, mode='nearest')
    return uniform_filter1d(g, w, mode='nearest')


def limit_gain(x, ceil):
    pk = np.max(np.abs(x), axis=1)
    g1 = _smooth_min(np.minimum(1.0, ceil * 1.19 / np.maximum(pk, 1e-9)), n_(0.04))
    pk2 = pk * g1
    g2 = _smooth_min(np.minimum(1.0, ceil / np.maximum(pk2, 1e-9)), n_(0.0015))
    return g1 * g2


def master(stems, T, target=-14.0, tp_max_db=-1.1, fade_out=1.0, log=print):
    """Linear EQ per stem, then one shared gain curve (leveler + limiter) so stems still sum to the master."""
    n = n_(T)
    proc = {}
    for k, x in stems.items():
        y = hp(x, 28, 2)
        y = peak_eq(y, 280, -2.0, 0.8)
        y = peak_eq(y, 3200, 1.0, 0.8)
        y = shelf(y, 9500, 1.5, high=True)
        # mono-compatible lows: collapse below ~120 Hz to mono
        lo = lp(y, 120, 2)
        y = y - lo + lo.mean(axis=1, keepdims=True)
        y = y - y.mean(axis=0, keepdims=True) * 0  # (DC already removed by the 28 Hz high-pass)
        proc[k] = y
    mix = sum(proc.values())
    # slow leveler: tame the loudest section a little so the quiet organic opening survives phone speakers
    ms = (mix ** 2).mean(axis=1)
    sos_ = signal.butter(1, 1.2 / (SR / 2), 'low', output='sos')
    lvl = 10 * np.log10(np.maximum(signal.sosfiltfilt(sos_, ms), 1e-12))
    top = np.percentile(lvl, 97)
    thr = top - 9.0
    gdb = -np.maximum(lvl - thr, 0) * (1 - 1 / 1.7)
    # gentle upward lift of very quiet passages (max +5 dB)
    gdb += np.clip((thr - 14.0 - lvl) * 0.35, 0, 5.0)
    lev = 10 ** (gdb / 20)
    tt = np.arange(n) / SR
    edge = np.clip(tt / 0.02, 0, 1)
    fo = np.clip((T - 0.15 - tt) / fade_out, 0, 1)
    edge = edge * (0.5 - 0.5 * np.cos(np.pi * fo))
    lev = lev * edge
    mix = mix * lev[:, None]
    G = 10 ** ((target - lufs_integrated(mix)) / 20)
    ceil = 10 ** (-1.6 / 20)
    for it in range(8):
        lg = limit_gain(mix * G, ceil)
        out = mix * (G * lg)[:, None]
        L = lufs_integrated(out)
        tp = 20 * np.log10(true_peak(out))
        if abs(L - target) < 0.05 and tp <= tp_max_db:
            break
        if tp > tp_max_db:
            ceil *= 10 ** ((tp_max_db - 0.1 - tp) / 20)
        G *= 10 ** ((target - L) / 20)
    total = lev * G * lg
    gr = 20 * np.log10(lg.min())
    log(f'  master: LUFS {L:.2f}  TP {tp:.2f} dBTP  max limiter GR {gr:.1f} dB  leveler range {gdb.min():.1f}..{gdb.max():.1f} dB')
    outs = {k: v * total[:, None] for k, v in proc.items()}
    full = sum(outs.values())
    sil = n_(0.15)
    for v in list(outs.values()) + [full]:
        v[-sil:] = 0.0
    return full, outs


def _frames(x, T, fps=60):
    hop = SR // fps
    nf = int(round(T * fps))
    p = (x ** 2).mean(axis=1) if x.ndim == 2 else x ** 2
    p = np.pad(p, (0, max(0, nf * hop - len(p))))[:nf * hop]
    return np.sqrt(p.reshape(nf, hop).mean(axis=1))


def _norm(e):
    m = e.max()
    return [round(float(v), 4) for v in (e / m if m > 0 else e)]


def analysis(full, bird, events, T, path, extra=None):
    order = {'hit': 0, 'impact': 1, 'bird_phrase': 2}
    ev = sorted(events, key=lambda e: (e['t'], order.get(e['type'], 5)))
    d = {'fps': 60, 'duration': T, 'frames': int(round(T * 60)),
         'rms': _norm(_frames(full, T)), 'bird': _norm(_frames(bird, T)),
         'bass': _norm(_frames(lp(full, 150, 4), T)), 'high': _norm(_frames(hp(full, 3000, 4), T)),
         'events': ev}
    if extra:
        d.update(extra)
    with open(path, 'w') as f:
        json.dump(d, f, separators=(',', ':'))
    return d
