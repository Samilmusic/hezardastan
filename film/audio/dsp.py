"""Core DSP helpers for the Avaye Hezardastan film score (numpy/scipy only)."""
import numpy as np
from scipy import signal

SR = 48000


def n_(sec):
    return int(round(sec * SR))


def midi_hz(m):
    return 440.0 * 2.0 ** ((np.asarray(m, dtype=float) - 69.0) / 12.0)


NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def N(name):
    """'D4' -> 62, 'F#5', 'Bb3', 'Bk4' (k = koron, a quarter-tone flat) -> float midi."""
    if isinstance(name, (int, float)):
        return name
    p = NOTE[name[0]]
    rest = name[1:]
    acc = 0.0
    while rest and rest[0] in '#bk':
        acc += {'#': 1, 'b': -1, 'k': -0.5}[rest[0]]
        rest = rest[1:]
    v = 12 * (int(rest) + 1) + p + acc
    return int(v) if float(v).is_integer() else v


# ---------------------------------------------------------------- filters
def sos(kind, fc, order=2):
    return signal.butter(order, np.asarray(fc) / (SR / 2), kind, output='sos')


def lp(x, fc, order=2):
    return signal.sosfilt(sos('low', min(fc, SR * 0.49), order), x, axis=0)


def hp(x, fc, order=2):
    return signal.sosfilt(sos('high', fc, order), x, axis=0)


def bp(x, f1, f2, order=2):
    return signal.sosfilt(sos('band', [f1, min(f2, SR * 0.49)], order), x, axis=0)


def peak_eq(x, f0, gain_db, q=1.0):
    A = 10 ** (gain_db / 40)
    w = 2 * np.pi * f0 / SR
    al = np.sin(w) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w), 1 - al * A]
    a = [1 + al / A, -2 * np.cos(w), 1 - al / A]
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)


def shelf(x, f0, gain_db, high=True):
    A = 10 ** (gain_db / 40)
    w = 2 * np.pi * f0 / SR
    c, s = np.cos(w), np.sin(w)
    al = s / 2 * np.sqrt(2)
    sq = 2 * np.sqrt(A) * al
    if high:
        b = [A * ((A + 1) + (A - 1) * c + sq), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - sq)]
        a = [(A + 1) - (A - 1) * c + sq, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - sq]
    else:
        b = [A * ((A + 1) - (A - 1) * c + sq), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - sq)]
        a = [(A + 1) + (A - 1) * c + sq, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - sq]
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)


def smooth(x, sec):
    """zero-phase-ish one-pole smoothing of a control signal."""
    k = max(1, n_(sec))
    w = np.hanning(2 * k + 1)
    w /= w.sum()
    return np.convolve(np.pad(x, k, mode='edge'), w, mode='valid')


def lpnoise(rng, n, fc, order=2):
    """unit-variance low-passed gaussian noise."""
    x = rng.standard_normal(n + 2000)
    y = signal.sosfilt(sos('low', fc, order), x)[2000:]
    return y / (np.std(y) + 1e-12)


def db(x):
    return 10 ** (x / 20.0)


# ---------------------------------------------------------------- envelopes
def fade(x, a=0.005, r=0.005):
    x = np.array(x, dtype=float)
    na, nr = min(n_(a), len(x) // 2), min(n_(r), len(x) // 2)
    if na > 0:
        w = 0.5 - 0.5 * np.cos(np.pi * np.arange(na) / na)
        x[:na] = (x[:na].T * w).T
    if nr > 0:
        w = 0.5 + 0.5 * np.cos(np.pi * np.arange(nr) / nr)
        x[-nr:] = (x[-nr:].T * w).T
    return x


def curve(n, pts, kind='lin'):
    """pts = [(t_frac_or_sec, value), ...] -> n samples (t in seconds)."""
    t = np.arange(n) / SR
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    if kind == 'exp':
        return np.exp(np.interp(t, xs, np.log(np.maximum(ys, 1e-6))))
    return np.interp(t, xs, ys)


def pan(x, p):
    """mono -> stereo equal power. p in [-1, 1]."""
    th = (np.clip(p, -1, 1) + 1) * np.pi / 4
    return np.stack([x * np.cos(th), x * np.sin(th)], axis=1)


def pan_curve(x, p):
    th = (np.clip(p, -1, 1) + 1) * np.pi / 4
    return np.stack([x * np.cos(th), x * np.sin(th)], axis=1)


def resample_curve(x, rate):
    """read x with per-sample playback rate (array) -> pitch-varying resample."""
    pos = np.concatenate([[0.0], np.cumsum(rate)[:-1]])
    pos = pos[pos < len(x) - 1]
    i = pos.astype(np.int64)
    fr = pos - i
    return x[i] * (1 - fr) + x[i + 1] * fr


def resample_const(x, ratio):
    if abs(ratio - 1) < 1e-9:
        return x
    pos = np.arange(0, len(x) - 1, ratio)
    i = pos.astype(np.int64)
    fr = pos - i
    return x[i] * (1 - fr) + x[i + 1] * fr


# ---------------------------------------------------------------- reverb
def make_ir(rt60=2.5, predelay=0.02, bright=0.6, seed=1, early=True, build=0.03, hp_fc=180.0):
    """Synthesised stereo hall IR: sparse early reflections + band-dependent exponentially
    decaying noise tail (longer lows/mids, faster highs)."""
    rng = np.random.default_rng(seed)
    n = n_(rt60 * 1.35)
    t = np.arange(n) / SR
    bands = [(0, 300, 1.05), (300, 1200, 1.0), (1200, 3500, 0.55 + 0.35 * bright),
             (3500, 8000, 0.30 + 0.40 * bright), (8000, 20000, 0.12 + 0.30 * bright)]
    out = np.zeros((n, 2))
    for ch in range(2):
        noise = rng.standard_normal(n)
        spec = np.fft.rfft(noise)
        fr = np.fft.rfftfreq(n, 1 / SR)
        for f1, f2, mul in bands:
            m = ((fr >= f1) & (fr < f2)).astype(float)
            # soften band edges
            b = np.fft.irfft(spec * m, n)
            out[:, ch] += b * np.exp(-6.908 * t / (rt60 * mul))
    out *= (1 - np.exp(-t / build))[:, None]
    out /= np.sqrt(np.sum(out ** 2) / 2)
    if early:
        er = np.zeros((n, 2))
        for k in range(14):
            d = n_(0.006 + rng.uniform(0, 0.075))
            g = 0.5 * rng.uniform(0.4, 1.0) * np.exp(-d / SR / 0.05) * rng.choice([-1, 1])
            p = rng.uniform(-0.9, 0.9)
            er[d, 0] += g * np.cos((p + 1) * np.pi / 4)
            er[d, 1] += g * np.sin((p + 1) * np.pi / 4)
        er = lp(er, 7000)
        er /= np.sqrt(np.sum(er ** 2) / 2)
        out = out + 0.45 * er
    out = hp(out, hp_fc)
    pd = n_(predelay)
    out = np.concatenate([np.zeros((pd, 2)), out])
    out = fade(out, 0.0, 0.25 * rt60)
    return out / np.sqrt(np.sum(out ** 2) / 2)


def convolve_reverb(x, ir):
    """x stereo (n,2) -> wet stereo same length (tail truncated to len(x))."""
    n = len(x)
    out = np.zeros_like(x)
    for ch in range(2):
        out[:, ch] = signal.fftconvolve(x[:, ch], ir[:, ch])[:n]
    # a little cross-feed so mono sources bloom wide but stay mono compatible
    return out


def stereo(x):
    return x if x.ndim == 2 else np.stack([x, x], axis=1) * 0.7071


def ping_pong(x, delay, fb=0.45, n_taps=6, damp=3500.0):
    """stereo ping-pong delay (wet only), appended tail."""
    x = stereo(x)
    d = n_(delay)
    out = np.zeros((len(x) + d * n_taps + 10, 2))
    cur = x.mean(axis=1)
    g = 1.0
    for k in range(1, n_taps + 1):
        cur = lp(cur, damp, 1)
        g *= fb if k > 1 else 1.0
        ch = k % 2
        out[k * d:k * d + len(cur), ch] += cur * g
        out[k * d:k * d + len(cur), 1 - ch] += cur * g * 0.25
    return out


# ---------------------------------------------------------------- loudness (ITU-R BS.1770-4)
def k_weight(x):
    b1 = [1.53512485958697, -2.69169618940638, 1.19839281085285]
    a1 = [1.0, -1.69065929318241, 0.73248077421585]
    b2 = [1.0, -2.0, 1.0]
    a2 = [1.0, -1.99004745483398, 0.99007225036621]
    return signal.lfilter(b2, a2, signal.lfilter(b1, a1, x, axis=0), axis=0)


def lufs_integrated(x):
    y = k_weight(x)
    blk, hop = n_(0.4), n_(0.1)
    cs = np.concatenate([np.zeros((1, 2)), np.cumsum(y ** 2, axis=0)])
    idx = np.arange(0, len(y) - blk + 1, hop)
    ms = ((cs[idx + blk] - cs[idx]) / blk).sum(axis=1)
    l = -0.691 + 10 * np.log10(ms + 1e-20)
    keep = l > -70
    if not keep.any():
        return -99.0
    rel = -0.691 + 10 * np.log10(ms[keep].mean()) - 10
    keep &= l > rel
    return -0.691 + 10 * np.log10(ms[keep].mean())


def true_peak(x):
    y = signal.resample_poly(x, 4, 1, axis=0)
    return float(np.max(np.abs(y)))
