"""Synthesised + sampled instruments for the Avaye Hezardastan film score.

Everything returns mono float arrays at dsp.SR unless noted (pads/ensembles are stereo).
Synthesised here: ney, santoor, tar, nightingale, pads, sub, plucks, percussion, transitions, UI sounds.
Sample based (FluidR3_GM, CC BY 3.0): piano, violin, nylon guitar layer of the tar, electric piano.
"""
import numpy as np
from dsp import (SR, n_, midi_hz, lp, hp, bp, peak_eq, smooth, lpnoise, fade, pan, resample_const,
                 resample_curve, make_ir, convolve_reverb, stereo)
from sampler import Sampler

TAU = 2 * np.pi
_S = {}
SAMPLE_GAIN = {'acoustic_grand_piano': 9.0, 'violin': 6.0, 'acoustic_guitar_nylon': 5.0, 'electric_piano_1': 6.0}


def smp(inst):
    if inst not in _S:
        _S[inst] = Sampler(inst)
    return _S[inst]


# ------------------------------------------------------------------ sampled
def piano(midi, dur, vel=0.7):
    return smp('acoustic_grand_piano').note(midi, dur, vel, release=0.35) * SAMPLE_GAIN['acoustic_grand_piano']


def epiano(midi, dur, vel=0.6):
    return smp('electric_piano_1').note(midi, dur, vel, release=0.3) * SAMPLE_GAIN['electric_piano_1']


def guitar(midi, dur, vel=0.7):
    return smp('acoustic_guitar_nylon').note(midi, dur, vel, release=0.2) * SAMPLE_GAIN['acoustic_guitar_nylon']


_long = {}


def _violin_src(midi, need, rng):
    """sample (nearest pitch) extended with granular sustain if the note is longer than the recording."""
    S = smp('violin')
    k, x = S.nearest(midi)
    if need < len(x) - n_(0.5):
        return k, x
    key = (k, need // SR + 1)
    if key not in _long:
        sus = S.sustain(k, need / SR + 1.0, np.random.default_rng(4000 + k), t_from=0.6, t_to=2.4, grain=0.45)
        a = n_(1.6)
        xf = n_(0.4)
        w = np.linspace(0, 1, xf)
        head = x[:a + xf].copy()
        head[a:] *= 1 - w
        sus = sus * (np.sqrt(np.mean(x[a:a + xf] ** 2)) / (np.sqrt(np.mean(sus[:xf * 2] ** 2)) + 1e-9))
        sus[:xf] *= w
        out = np.zeros(a + len(sus))
        out[:a + xf] += head
        out[a:] += sus
        _long[key] = out
    return k, _long[key]


def violin(notes, seed=0, vib=1.0):
    """Expressive solo violin line. notes = [(t, dur, midi, vel, flags)], flags: 'p' = long portamento.
    Legato overlaps, portamento from the previous pitch, delayed vibrato, per-note swell."""
    rng = np.random.default_rng(500 + seed)
    notes = sorted(notes)
    total = max(t + d for t, d, *_ in notes) + 0.6
    out = np.zeros(n_(total))
    prev_m, prev_end = None, -9.0
    for (t, d, m, v, *fl) in notes:
        fl = fl[0] if fl else ''
        legato = abs(t - prev_end) < 0.06 and prev_m is not None
        rel = 0.22
        nn = n_(d + rel)
        tt = np.arange(nn) / SR
        pc = np.zeros(nn)
        if legato:
            iv = prev_m - m
            tau = 0.07 if 'p' in fl else 0.028
            pc += iv * np.exp(-tt / tau) * (1.0 if abs(iv) <= 7 or 'p' in fl else 0.25)
        else:
            pc += -0.3 * np.exp(-tt / 0.05)
        depth = np.clip((tt - 0.10) / 0.28, 0, 1) * (0.20 if d > 0.3 else 0.06) * vib * (0.6 + 0.5 * v)
        depth *= 1 - 0.5 * np.clip((tt - d) / rel, 0, 1)
        rate_hz = 5.7 + 0.5 * lpnoise(rng, nn, 2.0) + 0.6 * v
        vph = TAU * np.cumsum(rate_hz) / SR + rng.uniform(0, TAU)
        pc += depth * np.sin(vph)
        pc += 0.04 * lpnoise(rng, nn, 4.0)
        k, src = _violin_src(m, int(nn * 1.3) + n_(0.3), rng)
        rate = 2 ** ((m - k + pc) / 12)
        off = n_(0.085) if legato else n_(0.02)
        y = resample_curve(src[off:], rate)
        nn = min(nn, len(y))
        y = y[:nn]
        tt = tt[:nn]
        att = 0.045 if legato else 0.09
        env = np.clip(tt / att, 0, 1) ** 1.3
        x = np.clip(tt / max(d, 1e-3), 0, 1)
        env *= 0.72 + 0.28 * np.sin(np.pi * np.clip(x * 0.85 + 0.05, 0, 1)) if d > 0.35 else 1.0
        env *= np.where(tt > d, 0.5 + 0.5 * np.cos(np.pi * np.clip((tt - d) / rel, 0, 1)), 1.0)
        env *= 1 + 0.12 * depth[:nn] / 0.2 * np.sin(vph[:nn] + 0.6)
        # bow noise on attack
        bow = bp(rng.standard_normal(nn), 1800, 6000) * np.exp(-tt / 0.05) * (0.0 if legato else 0.012)
        y = (y * SAMPLE_GAIN['violin'] * (0.3 + 0.7 * v) + bow) * env
        if v < 0.75:
            y = lp(y, 2500 + 9000 * v, 1)
        i0 = n_(t)
        out[i0:i0 + nn] += y[:len(out) - i0]
        prev_m, prev_end = m, t + d
    return out


def spicc(midi, vel=0.7, dur=0.11, seed=0):
    """short string-section note for ostinati (two detuned players)."""
    S = smp('violin')
    ys = []
    for j, det in enumerate((-0.06, 0.07)):
        k, x = S.nearest(midi + det)
        y = resample_const(x[n_(0.045 + 0.01 * j):n_(0.7)], 2 ** ((midi + det - k) / 12))
        n = min(len(y), n_(dur + 0.12))
        y = y[:n].copy()
        tt = np.arange(n) / SR
        y *= np.clip(tt / 0.006, 0, 1) * np.where(tt > dur, np.exp(-(tt - dur) / 0.035), 1.0)
        ys.append(y)
    n = min(len(ys[0]), len(ys[1]))
    out = ys[0][:n] + ys[1][:n]
    return fade(out, 0.002, 0.01) * SAMPLE_GAIN['violin'] * (0.3 + 0.7 * vel) * 0.8


def strings(midis, dur, attack=0.6, release=1.2, seed=0, bright=5200, swell=0.0):
    """String ensemble sustain from the violin samples (3 detuned players per note). Stereo."""
    rng = np.random.default_rng(700 + seed)
    S = smp('violin')
    n = n_(dur + release)
    out = np.zeros((n, 2))
    for i, m in enumerate(midis):
        for j, det in enumerate((-9, 2, 11)):
            y = S.sustain(m, dur + release + 0.1, rng, t_from=0.5, t_to=2.3, grain=0.5 + 0.07 * j, detune=det)[:n]
            # slow random amplitude drift so the layers breathe
            y = y * (1 + 0.18 * lpnoise(rng, len(y), 1.2))
            p = (-0.75, 0.0, 0.75)[j] * (1 if i % 2 == 0 else -1) * 0.8
            out[:len(y)] += pan(y, p)
    tt = np.arange(n) / SR
    env = np.clip(tt / attack, 0, 1) ** 1.5 * np.where(tt > dur, 0.5 + 0.5 * np.cos(np.pi * np.clip((tt - dur) / release, 0, 1)), 1)
    if swell:
        env *= 1 + swell * np.sin(np.pi * np.clip(tt / dur, 0, 1))
    out = lp(out, bright, 1) * env[:, None]
    return out * SAMPLE_GAIN['violin'] / np.sqrt(len(midis)) * 0.5


# ------------------------------------------------------------------ Karplus-Strong strings
_ks = {}


def ks(midi, dur, t60=3.0, b=0.3, bright=6000.0, pick=0.18, seed=0):
    key = (round(midi * 100), round(dur, 2), round(t60, 2), round(b, 2), round(bright), round(pick, 2), seed)
    if key in _ks:
        return _ks[key]
    f = float(midi_hz(midi))
    N = max(8, int(SR / f - b))
    f_act = SR / (N + b)
    ratio = f / f_act
    n = int(n_(dur) * ratio) + 2 * N
    rng = np.random.default_rng(1000 + seed)
    exc = rng.uniform(-1, 1, N)
    exc = lp(np.concatenate([exc, exc]), bright, 1)[N:]
    exc -= exc.mean()
    d = max(1, int(N * pick))
    exc = exc - np.roll(exc, d)
    g = 0.001 ** (1.0 / (f * t60))
    nb = n // N + 1
    out = np.zeros(nb * N)
    out[:N] = exc
    prev = exc
    pl = 0.0
    for k in range(1, nb):
        sh = np.empty(N)
        sh[0] = pl
        sh[1:] = prev[:-1]
        cur = g * ((1 - b) * prev + b * sh)
        out[k * N:(k + 1) * N] = cur
        pl = prev[-1]
        prev = cur
    y = resample_const(out, ratio)[:n_(dur)]
    y = y / (np.max(np.abs(y)) + 1e-9)
    _ks[key] = y
    return y


def santoor(midi, dur=2.5, vel=0.8, seed=0):
    """Hammered dulcimer: triple detuned bright course + felt-less wooden mezrab tick."""
    n = n_(dur)
    t60 = float(np.clip(4.6 - (midi - 60) * 0.07, 1.0, 5.0))
    y = np.zeros(n)
    for i, c in enumerate((-5, 0, 6)):
        s = ks(midi + c / 100, dur, t60=t60 * (1 - 0.08 * i), b=0.06 + 0.10 * (1 - vel),
               bright=2500 + 11000 * vel, pick=0.09 + 0.025 * i, seed=(seed % 3) * 3 + i)
        y[:len(s)] += s[:n]
    # sympathetic octave shimmer
    s = ks(midi + 12.03, dur, t60=t60 * 0.5, b=0.05, bright=12000, pick=0.2, seed=7)
    y[:len(s)] += 0.18 * s[:n]
    rng = np.random.default_rng(seed + 31)
    k = n_(0.004)
    tick = hp(rng.standard_normal(k * 3), 3500) * np.exp(-np.arange(k * 3) / k)
    y[:k * 3] += tick * 0.5 * vel
    return fade(y, 0.0005, 0.03) * vel * 0.33


def tar(midi, dur=1.5, vel=0.8, seed=0):
    """Tar/setar: double course KS, sharp mezrab pick, nasal skin-body colour, nylon sample layer."""
    n = n_(dur)
    t60 = float(np.clip(2.0 - (midi - 55) * 0.03, 0.7, 2.4))
    y = np.zeros(n)
    for i, c in enumerate((-4, 5)):
        s = ks(midi + c / 100, dur, t60=t60, b=0.22 + 0.2 * (1 - vel), bright=1800 + 7000 * vel,
               pick=0.13 + 0.03 * i, seed=20 + (seed % 4) * 2 + i)
        y[:len(s)] += s[:n]
    rng = np.random.default_rng(seed + 77)
    k = n_(0.003)
    pk = bp(rng.standard_normal(k * 4), 1800, 6500) * np.exp(-np.arange(k * 4) / k)
    y[:k * 4] += pk * 0.9 * vel
    g = guitar(midi, min(dur, 1.2), vel)
    y[:min(n, len(g))] += 0.55 * g[:n]
    return fade(y, 0.0005, 0.02) * vel * 0.4


def tar_body(x):
    x = peak_eq(x, 950, 5.0, 1.6)
    x = peak_eq(x, 2400, 3.0, 2.0)
    x = peak_eq(x, 280, 2.0, 1.2)
    return hp(x, 110)


def riz(fn, midi, dur, rate=13.0, vel0=0.4, vel1=0.9, seed=0, ring=1.2, shape='cresc'):
    """tremolo (riz): fast repeated strokes with slight timing/velocity irregularity. returns (audio, onset_times)."""
    rng = np.random.default_rng(900 + seed)
    k = max(2, int(dur * rate))
    ts = np.arange(k) / rate + rng.normal(0, 0.004, k)
    ts[0] = 0
    out = np.zeros(n_(dur + ring + 0.1))
    for i, t in enumerate(ts):
        x = i / (k - 1)
        if shape == 'cresc':
            v = vel0 + (vel1 - vel0) * x
        elif shape == 'swell':
            v = vel0 + (vel1 - vel0) * np.sin(np.pi * x)
        else:
            v = vel1 + (vel0 - vel1) * x
        v *= rng.uniform(0.85, 1.0) * (1.0 if i % 2 == 0 else 0.88)
        y = fn(midi, ring, float(np.clip(v, 0.05, 1)), seed=i)
        i0 = n_(max(t, 0))
        out[i0:i0 + len(y)] += y[:len(out) - i0]
    return out, list(np.maximum(ts, 0))


# ------------------------------------------------------------------ NEY
def ney(notes, seed=0, breath=1.0):
    """Breathy Persian ney phrase. notes = [(t, dur, midi(float, koron ok), vel, flags)]
    flags: 's' scoop from below, 'f' fall at end, 'n' no vibrato, 'o' octave-crack attack."""
    rng = np.random.default_rng(300 + seed)
    notes = sorted(notes)
    total = max(t + d for t, d, *_ in notes) + 0.5
    n = n_(total)
    tt = np.arange(n) / SR
    pitch = np.full(n, float(notes[0][2]))
    amp = np.zeros(n)
    chiff = np.zeros(n)
    vibd = np.zeros(n)
    crack = np.zeros(n)
    prev_end = -9.0
    for i, (t, d, m, v, *fl) in enumerate(notes):
        fl = fl[0] if fl else ''
        i0, i1 = n_(t), n_(t + d)
        nxt = notes[i + 1][0] if i + 1 < len(notes) else None
        legato = abs(t - prev_end) < 0.03
        leg_next = nxt is not None and abs(nxt - (t + d)) < 0.03
        pitch[i0:] = m
        loc = tt[i0:] - t
        att = 0.03 if legato else 0.075
        rel = 0.05 if leg_next else 0.16
        e = np.clip(loc / att, 0, 1) ** 1.2
        e = e * np.where(loc > d, np.clip(1 - (loc - d) / rel, 0, 1) ** 1.5, 1.0)
        x = np.clip(loc / d, 0, 1)
        e = e * (0.78 + 0.22 * np.sin(np.pi * np.clip(x * 0.9 + 0.05, 0, 1))) * v
        if legato:
            e = np.maximum(e, 0)  # legato: a small tonguing dip is produced by the max() of crossing envelopes
        amp[i0:] = np.maximum(amp[i0:], e)
        if 's' in fl:
            k = n_(0.11)
            pitch[i0:i0 + k] += -0.9 * (1 - np.linspace(0, 1, k)[:len(pitch[i0:i0 + k])]) ** 1.6
        if 'f' in fl:
            k = n_(0.14)
            a = max(i1 - k // 2, i0)
            seg = pitch[a:a + k]
            pitch[a:a + k] = seg - 0.7 * np.linspace(0, 1, len(seg)) ** 2
        k = n_(0.07)
        cw = np.hanning(2 * k)[k // 3:]
        seg = chiff[i0:i0 + len(cw)]
        seg += cw[:len(seg)] * v * (0.35 if legato else 1.0)
        if 'o' in fl or (not legato and rng.random() < 0.5):
            k2 = n_(0.05)
            seg = crack[i0:i0 + k2]
            seg += np.exp(-np.arange(len(seg)) / (k2 / 3)) * v
        if d > 0.32 and 'n' not in fl:
            vd = np.clip((loc - 0.14) / 0.3, 0, 1) * np.where(loc > d + rel, 0, 1)
            vibd[i0:] = np.maximum(vibd[i0:], vd * (0.7 + 0.5 * v))
        prev_end = t + d
    pitch = smooth(pitch, 0.014)
    vr = 5.1 + 0.5 * lpnoise(rng, n, 1.5)
    vph = TAU * np.cumsum(vr) / SR
    vibd = smooth(vibd, 0.03)
    pitch = pitch + 0.20 * vibd * np.sin(vph) + 0.05 * lpnoise(rng, n, 3.0)
    amp = smooth(amp, 0.006)
    amp = amp * (1 + 0.13 * vibd * np.sin(vph + 1.2) + 0.05 * lpnoise(rng, n, 9.0))
    f = midi_hz(pitch)
    ph = TAU * np.cumsum(f) / SR
    H = [1.0, 0.62, 0.30, 0.16, 0.10, 0.05, 0.03, 0.018]
    a_n = np.clip(amp, 0, None)
    tone = np.zeros(n)
    for k, h in enumerate(H, start=1):
        wob = 1 + (0.10 + 0.05 * k) * lpnoise(rng, n, 25.0)
        tone += h * a_n ** (1 + 0.45 * (k - 1)) * wob * np.sin(k * ph + rng.uniform(0, TAU))
    # octave "crack" at attacks: momentary overblown colour
    tone += 0.5 * crack * a_n ** 0.5 * np.sin(2 * ph) + 0.25 * crack * np.sin(3 * ph)
    # breath noise hugging the harmonics (ring-modulated narrow-band noise)
    pn = np.zeros(n)
    for k, w in ((1, 1.0), (2, 0.8), (3, 0.55), (4, 0.3)):
        pn += w * lpnoise(rng, n, 130.0) * np.sin(k * ph + rng.uniform(0, TAU))
    pn *= a_n ** 0.75 * 0.10 * breath
    # air stream
    air = bp(rng.standard_normal(n), 900, 7000, 1)
    air = peak_eq(air, 2600, 5.0, 1.0)
    air *= (a_n ** 0.6 * 0.03 + chiff * 0.10) * breath
    y = (tone * 0.5 + pn + air) * 0.5
    y = peak_eq(y, 1500, 2.5, 1.2)
    y = lp(y, 7500, 2)
    return fade(y, 0.002, 0.05)


# ------------------------------------------------------------------ NIGHTINGALE
def _syl(rng, f0, f1, dur, amp=1.0, curve=1.0, am=0.0, harm=0.05, fmid=None):
    n = max(n_(dur), 32)
    x = np.linspace(0, 1, n)
    if fmid is None:
        f = f0 * (f1 / f0) ** (x ** curve)
    else:  # arched / dipped syllable
        f = np.exp(np.interp(x, [0, 0.45, 1], np.log([f0, fmid, f1])))
        f = smooth(f, min(0.004, dur / 8))
    f = f * (1 + 0.004 * lpnoise(rng, n, 90.0))
    ph = TAU * np.cumsum(f) / SR
    y = np.sin(ph) + harm * np.sin(2 * ph + 1.0) + 0.35 * harm * np.sin(3 * ph)
    a = max(8, int(n * min(0.3, 0.006 / dur)))
    r = max(8, int(n * min(0.45, 0.016 / dur)))
    env = np.ones(n)
    env[:a] = 0.5 - 0.5 * np.cos(np.pi * np.arange(a) / a)
    env[-r:] = 0.5 + 0.5 * np.cos(np.pi * np.arange(r) / r)
    env *= 0.7 + 0.3 * np.sin(np.pi * x) ** 0.7
    if am:
        env *= 1 - 0.45 * (0.5 + 0.5 * np.sin(TAU * am * np.arange(n) / SR))
    return y * env * amp


def bird_phrase(rng, dur, style='A'):
    """One nightingale phrase that fits in `dur` seconds. Returns (mono audio, [(t_rel, label), ...]).
    Styles: A = whistle crescendo + trill, B = up-slurs + 'chew' sweeps + rattle, C = low 'jug' notes + high rattle
    + final wheet, far = long 'piu piu' crescendo + trill, chirp = single short flourish, flourish = long mixed."""
    parts = []
    t = [0.0]

    def put(y, label, gap=0.0):
        parts.append((t[0], y, label))
        t[0] += len(y) / SR + gap

    def trill(length, rate, fa, fb, label='trill', two=None, a0=0.5, a1=1.0, harm=0.04):
        k = max(3, int(round(length * rate)))
        per = length / k
        ys = np.zeros(n_(length) + 64)
        for i in range(k):
            ti = min(length, max(0.0, (i + rng.normal(0, 0.05)) * per)) if i else 0.0
            x = i / (k - 1)
            a = (a0 + (a1 - a0) * min(1, x * 1.6)) * rng.uniform(0.85, 1.0)
            if two and i % 2:
                s = _syl(rng, two[0] * rng.uniform(0.99, 1.01), two[1], per * 0.62, a * 0.8, harm=harm)
            else:
                s = _syl(rng, fa * rng.uniform(0.985, 1.015), fb * rng.uniform(0.985, 1.015), per * 0.66, a, harm=harm)
            i0 = n_(ti)
            k_ = min(len(s), len(ys) - i0)
            if k_ > 0:
                ys[i0:i0 + k_] += s[:k_]
        put(ys, label, rng.uniform(0.01, 0.03))

    if style == 'far':
        k = max(3, int((dur * 0.62) / 0.27))
        f = rng.uniform(2700, 3100)
        for i in range(k):
            d = rng.uniform(0.17, 0.21)
            put(_syl(rng, f * 1.16, f * 0.86, d, 0.25 + 0.75 * (i / (k - 1)) ** 1.3, curve=0.8), 'whistle', rng.uniform(0.06, 0.085))
            f *= rng.uniform(0.985, 1.01)
        trill(max(0.25, dur * 0.95 - t[0]), rng.uniform(22, 27), 4300, 3300, two=(2500, 2900))
    elif style == 'A':
        k = 3 if dur > 0.8 else 2
        f = rng.uniform(2500, 3300)
        for i in range(k):
            d = rng.uniform(0.085, 0.11)
            put(_syl(rng, f * 1.10, f * 0.93, d, 0.35 + 0.55 * i / max(1, k - 1), curve=0.7), 'whistle', rng.uniform(0.035, 0.05))
        trill(max(0.2, dur * 0.93 - t[0]), rng.uniform(28, 34), rng.uniform(5200, 6000), rng.uniform(3600, 4200))
    elif style == 'B':
        for i in range(2):
            put(_syl(rng, rng.uniform(1900, 2200), rng.uniform(4300, 4900), rng.uniform(0.07, 0.09), 0.5 + 0.2 * i, curve=1.6), 'whistle', 0.04)
        k = 4 if dur > 0.8 else 3
        f = rng.uniform(6000, 6800)
        for i in range(k):
            put(_syl(rng, f, f * 0.42, 0.048, 0.6 + 0.4 * i / (k - 1), curve=0.6, harm=0.08), 'sweep', rng.uniform(0.028, 0.036))
        trill(max(0.18, dur * 0.93 - t[0]), rng.uniform(34, 40), 3900, 3300, two=(5600, 5000), a0=0.7)
    elif style == 'C':
        k = 3
        for i in range(k):
            put(_syl(rng, 2150, 1750, 0.06, 0.55 + 0.2 * i, harm=0.35, am=140), 'jug', 0.05)
        trill(max(0.18, dur * 0.93 - t[0] - 0.16), rng.uniform(30, 36), 7200, 5200, a0=0.5, harm=0.02)
        put(_syl(rng, 2600, 5200, 0.13, 1.0, curve=1.8, fmid=3000), 'whistle')
    elif style == 'chirp':
        put(_syl(rng, 3300, 4700, 0.06, 0.8, curve=1.3), 'whistle', 0.028)
        put(_syl(rng, 5600, 3500, dur - 0.09 if dur > 0.16 else 0.09, 1.0, fmid=4300), 'whistle')
    elif style == 'flourish':
        y, ev = bird_phrase(rng, dur - 0.17, 'B')
        parts.extend((tt_, None, lab) for tt_, lab in ev)
        parts.append((0.0, y, None))
        t[0] = len(y) / SR + 0.015
        put(_syl(rng, 2500, 5400, 0.13, 1.0, curve=1.8, fmid=3000), 'whistle')
    n = n_(max(tt_ + (len(y) / SR if y is not None else 0) for tt_, y, _ in parts)) + 64
    out = np.zeros(n)
    ev = []
    for tt_, y, lab in parts:
        if y is not None:
            i0 = n_(tt_)
            out[i0:i0 + len(y)] += y[:n - i0]
        if lab is not None:
            ev.append((tt_, lab))
    out *= 1 + 0.10 * lpnoise(rng, n, 12.0)
    return out, sorted(ev)


# ------------------------------------------------------------------ pads, sub, plucks
def pad(midis, dur, attack=1.5, release=2.5, bright=1100.0, seed=0, voices=4, air=0.03):
    """warm detuned-saw pad with a slowly moving filter blend + soft noise 'air'. Stereo."""
    rng = np.random.default_rng(100 + seed)
    n = n_(dur + release)
    tt = np.arange(n) / SR
    out = np.zeros((n, 2))
    for m in midis:
        for j in range(voices):
            f = midi_hz(m + rng.uniform(-0.13, 0.13))
            f = f * (1 + 0.0015 * np.sin(TAU * rng.uniform(0.1, 0.4) * tt + rng.uniform(0, TAU)))
            ph = np.cumsum(f) / SR + rng.random()
            saw = 2 * (ph % 1.0) - 1
            out += pan(saw, rng.uniform(-0.9, 0.9))
    out /= np.sqrt(len(midis) * voices)
    dark = lp(lp(out, bright * 0.55, 2), bright * 0.55, 1)
    brt = lp(out, bright * 2.2, 2)
    mv = 0.5 + 0.5 * np.sin(TAU * 0.11 * tt + rng.uniform(0, TAU))
    mv = (0.15 + 0.5 * mv)[:, None]
    y = dark * (1 - mv) + brt * mv
    nz = np.stack([lpnoise(rng, n, 2500.0, 1), lpnoise(rng, n, 2500.0, 1)], axis=1)
    y += hp(nz, 500) * air * (0.6 + 0.4 * np.sin(TAU * 0.23 * tt))[:, None]
    env = np.clip(tt / attack, 0, 1) ** 1.6 * np.where(tt > dur, (0.5 + 0.5 * np.cos(np.pi * np.clip((tt - dur) / release, 0, 1))), 1)
    return y * env[:, None] * 0.5


def sub(midi, dur=0.6, vel=1.0, drop=3.0):
    n = n_(dur)
    tt = np.arange(n) / SR
    f = midi_hz(midi) * (1 + drop * 0.12 * np.exp(-tt / 0.03))
    ph = TAU * np.cumsum(f) / SR
    y = np.sin(ph) + 0.25 * np.tanh(2.5 * np.sin(ph))
    env = np.clip(tt / 0.008, 0, 1) * np.exp(-tt / (dur * 0.33))
    return fade(y * env, 0.0, 0.03) * vel * 0.5


def glass(midi, dur=0.9, vel=0.7, seed=0):
    """glassy FM pluck."""
    n = n_(dur)
    tt = np.arange(n) / SR
    f = midi_hz(midi)
    idx = 2.2 * vel * np.exp(-tt / 0.06) + 0.25
    y = np.sin(TAU * f * tt + idx * np.sin(TAU * f * 3.0 * tt)) + 0.3 * np.sin(TAU * f * 2 * tt) * np.exp(-tt / 0.1)
    env = np.clip(tt / 0.002, 0, 1) * np.exp(-tt / (dur * 0.22))
    return fade(y * env, 0, 0.02) * vel * 0.25


def pulse_note(midi, dur=0.2, vel=0.6, bright=1400.0):
    """soft muted analog-style pluck for the electronic pulse."""
    n = n_(dur)
    tt = np.arange(n) / SR
    f = midi_hz(midi)
    y = np.zeros(n)
    for det in (-0.07, 0.07):
        ph = (f * 2 ** (det / 12) * tt) % 1.0
        y += 2 * ph - 1
    env = np.clip(tt / 0.003, 0, 1) * np.exp(-tt / (dur * 0.28))
    dark = lp(y, bright * 0.4, 2)
    brt = lp(y, bright * (0.6 + 2.0 * vel), 2)
    fe = np.exp(-tt / 0.035)
    return fade((dark * (1 - fe) + brt * fe) * env, 0, 0.01) * vel * 0.3


# ------------------------------------------------------------------ percussion + transitions + UI
def impact(rng, big=1.0):
    """soft deep cinematic impact (no harsh boom): sub sweep + felt thump."""
    dur = 2.2 + 1.2 * big
    n = n_(dur)
    tt = np.arange(n) / SR
    f = 38 + 34 * np.exp(-tt / 0.11)
    ph = TAU * np.cumsum(f) / SR
    y = np.sin(ph) * np.clip(tt / 0.012, 0, 1) * np.exp(-tt / (0.45 + 0.35 * big))
    y += 0.3 * np.sin(2 * ph) * np.exp(-tt / 0.25) * np.clip(tt / 0.012, 0, 1)
    th = lp(rng.standard_normal(n), 240, 2) * np.exp(-tt / 0.16) * 2.2
    body = lp(rng.standard_normal(n), 1100, 1) * np.exp(-tt / 0.035) * 0.22 * np.clip(tt / 0.004, 0, 1)
    return fade(np.tanh(1.3 * (y + th)) * 0.75 + body, 0.0, 0.2) * 0.7


def drum(rng, vel=1.0, low=True):
    """low cinematic drum / frame-drum hit."""
    dur = 1.2 if low else 0.5
    n = n_(dur)
    tt = np.arange(n) / SR
    f0, f1 = (50, 62) if low else (95, 60)
    f = f0 + f1 * np.exp(-tt / 0.045)
    y = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-tt / (0.28 if low else 0.12))
    y += lp(rng.standard_normal(n), 700 if low else 1500, 2) * np.exp(-tt / 0.05) * 0.8
    y *= np.clip(tt / 0.003, 0, 1)
    return fade(np.tanh(1.5 * y), 0, 0.05) * vel * 0.6


def tombak(rng, kind='bak', vel=0.6):
    n = n_(0.25)
    tt = np.arange(n) / SR
    if kind == 'tom':
        y = np.sin(TAU * (105 * tt + 0.6 * (1 - np.exp(-tt / 0.03)))) * np.exp(-tt / 0.09)
        y += bp(rng.standard_normal(n), 200, 900) * np.exp(-tt / 0.02) * 0.4
    else:
        y = bp(rng.standard_normal(n), 900, 4200) * np.exp(-tt / (0.012 + 0.012 * vel)) * 0.9
        y += np.sin(TAU * 410 * tt) * np.exp(-tt / 0.03) * 0.5
    return fade(y * np.clip(tt / 0.001, 0, 1), 0, 0.02) * vel * 0.4


def hat(rng, vel=0.4, dur=0.05):
    n = n_(dur)
    tt = np.arange(n) / SR
    return fade(hp(rng.standard_normal(n), 7000) * np.exp(-tt / (dur * 0.25)), 0.0005, 0.005) * vel * 0.15


def _bands(rng, n):
    edges = [(250, 700), (700, 1800), (1800, 4500), (4500, 11000)]
    return [np.stack([bp(rng.standard_normal(n), a, b), bp(rng.standard_normal(n), a, b)], axis=1) for a, b in edges]


def riser(rng, dur, tone=74, strength=1.0):
    """airy noise riser + shimmering glissando, ends exactly at `dur` (stereo)."""
    n = n_(dur)
    x = np.linspace(0, 1, n)
    bands = _bands(rng, n)
    out = np.zeros((n, 2))
    for i, b in enumerate(bands):
        c = i / 3
        w = np.exp(-((x * 1.1 - c) / 0.33) ** 2)
        out += b * w[:, None]
    env = x ** 2.2
    out *= env[:, None] * 0.5
    if tone:
        tt = np.arange(n) / SR
        for j, (iv, pn_) in enumerate(((0, -0.5), (7, 0.5), (12, 0.0))):
            f = midi_hz(tone + iv + 12 * x ** 1.5 * 0.5)
            s = np.sin(TAU * np.cumsum(f) / SR) * (0.6 + 0.4 * np.sin(TAU * (7 + 3 * j) * tt * (0.5 + x)))
            out += pan(s * env * 0.07, pn_)
    k = n_(0.03)
    out[-k:] *= (0.5 + 0.5 * np.cos(np.pi * np.arange(k) / k))[:, None]
    return out * strength


def whoosh(rng, dur, peak=0.6, direction=1):
    n = n_(dur)
    x = np.linspace(0, 1, n)
    bands = _bands(rng, n)
    out = np.zeros((n, 2))
    for i, b in enumerate(bands):
        c = i / 3
        w = np.exp(-(((1 - np.abs(x - peak) / max(peak, 1 - peak)) - c) / 0.35) ** 2)
        out += b * w[:, None]
    env = np.where(x < peak, (x / peak) ** 2.5, ((1 - x) / (1 - peak)) ** 1.8)
    p = (x * 2 - 1) * 0.7 * direction
    th = (p + 1) * np.pi / 4
    out[:, 0] *= np.cos(th) * 1.3
    out[:, 1] *= np.sin(th) * 1.3
    return out * env[:, None] * 0.45


def flutter(rng, beats=8, dur=0.62):
    """wing flutter: soft filtered noise flaps, accelerating then dying (stereo)."""
    n = n_(dur + 0.3)
    out = np.zeros((n, 2))
    t = 0.0
    for i in range(beats):
        k = n_(0.045)
        b = bp(rng.standard_normal(k), 220, 2200 - 100 * i) * np.hanning(k) ** 1.5
        b += lp(rng.standard_normal(k), 300, 2) * np.hanning(k) * 1.5
        a = np.sin(np.pi * (i + 1) / (beats + 1)) ** 0.7 * rng.uniform(0.8, 1.0)
        i0 = n_(t)
        out[i0:i0 + k] += pan(b * a, rng.uniform(-0.6, 0.6))
        t += dur / beats * (0.8 + 0.4 * i / beats) * rng.uniform(0.93, 1.07)
    return out * 0.6


def click(rng):
    """tiny tasteful UI tick."""
    n = n_(0.03)
    tt = np.arange(n) / SR
    y = np.sin(TAU * 2900 * tt) * np.exp(-tt / 0.0025) * 0.7
    y += np.sin(TAU * 1250 * tt) * np.exp(-tt / 0.006) * 0.5
    y += hp(rng.standard_normal(n), 5000) * np.exp(-tt / 0.0012) * 0.35
    return fade(y, 0.0003, 0.004) * 0.3


def blip(who='user'):
    """message bubble blip, in key. user = one lower note (D5), assistant = rising two-note (A5 -> D6)."""
    def one(m, d, a):
        n = n_(d)
        tt = np.arange(n) / SR
        f = midi_hz(m)
        y = np.sin(TAU * f * tt + 0.6 * np.exp(-tt / 0.03) * np.sin(TAU * 2 * f * tt)) + 0.15 * np.sin(TAU * 3 * f * tt) * np.exp(-tt / 0.02)
        return fade(y * np.clip(tt / 0.004, 0, 1) * np.exp(-tt / (d * 0.25)), 0, 0.02) * a
    if who == 'user':
        return one(74, 0.32, 0.3)
    a, b = one(81, 0.2, 0.26), one(86, 0.38, 0.3)
    out = np.zeros(n_(0.09) + len(b))
    out[:len(a)] += a
    out[n_(0.09):] += b
    return out


_ir = {}


def ir(name):
    if name not in _ir:
        _ir[name] = {'hall': lambda: make_ir(3.0, 0.028, 0.5, seed=11),
                     'plate': lambda: make_ir(1.3, 0.008, 0.85, seed=12, hp_fc=250),
                     'far': lambda: make_ir(5.5, 0.06, 0.3, seed=13, early=False, build=0.12, hp_fc=300)}[name]()
    return _ir[name]


def rev_swell(src, dur, irname='hall'):
    """reversed reverb swell of `src` (mono or stereo) that peaks exactly at `dur` (stereo)."""
    x = stereo(src)
    x = np.concatenate([x, np.zeros((n_(dur) + SR, 2))])
    w = convolve_reverb(x, ir(irname))[:n_(dur)]
    w = w[::-1].copy()
    k = n_(0.025)
    w[-k:] *= (0.5 + 0.5 * np.cos(np.pi * np.arange(k) / k))[:, None]
    a = n_(min(0.5, dur * 0.4))
    w[:a] *= (np.linspace(0, 1, a) ** 2)[:, None]
    return w / (np.max(np.abs(w)) + 1e-9)


def night_air(rng, dur):
    n = n_(dur)
    tt = np.arange(n) / SR
    out = np.zeros((n, 2))
    for ch in range(2):
        z = rng.standard_normal(n)
        y = lp(hp(z, 180), 1400, 1) + 0.25 * bp(rng.standard_normal(n), 3000, 9000)
        out[:, ch] = y * (0.8 + 0.2 * lpnoise(rng, n, 0.4))
    return out * 0.05
