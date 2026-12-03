"""Arrangements of the Avaye Hezardastan score for the three cuts (MAIN 90 s, REEL 30 s, STORY 15 s).

Master clock 60 BPM, key centre D (Esfahan-like D harmonic minor -> D major finale).
Signature motif: A4 - D5 - F#5 - A5 (hinted in minor as A4 - D5 - F5 - A5).
"""
import numpy as np
from dsp import SR, n_, lp, hp, pan, stereo
import instruments as I
from mixer import Mix

CH = {'Dm': (2, (0, 3, 7)), 'Bb': (10, (0, 4, 7)), 'Gm': (7, (0, 3, 7)), 'A': (9, (0, 4, 7)), 'F': (5, (0, 4, 7)),
      'C': (0, (0, 4, 7)), 'D': (2, (0, 4, 7)), 'Dm9': (2, (0, 3, 7, 14)), 'Fmaj7': (5, (0, 4, 7, 11)),
      'Bbmaj7': (10, (0, 4, 7, 11)), 'Gm9': (7, (0, 3, 7, 14)), 'Asus': (9, (0, 5, 7)), 'A7': (9, (0, 4, 7, 10))}
MOTIF = [69, 74, 78, 81]          # A4 D5 F#5 A5
MOTIF_NAMES = ['A4', 'D5', 'F#5', 'A5']


def tones(name, lo=60):
    """chord tones voiced ascending inside [lo, lo+12)."""
    r, iv = CH[name]
    return sorted(lo + ((r + i - lo) % 12) for i in iv)


def root(name, lo=31):
    return lo + ((CH[name][0] - lo) % 12)


def motif_for(name):
    """the 4-note signature shape (5th below, root, 3rd, 5th) on any chord, around octave 4-5."""
    r, iv = CH[name]
    rt = 67 + ((r - 67) % 12)      # root in G4..F#5
    return [rt + iv[2] - 12, rt, rt + iv[1], rt + iv[2]]


def ppan(m):
    return float(np.clip((m - 66) / 45, -0.55, 0.55))


# ------------------------------------------------------------------ small helpers
def pno(m, midi, t, dur, vel, track='piano', gain=1.0, ev=None):
    m.add(track, I.piano(midi, dur, vel), t, gain, ppan(midi))
    if ev:
        m.ev(t, 'note', ev)


def bird(m, t, dur, style, gain=0.32, track='bird', p=0.0, events=True, phrase=True):
    y, ev = I.bird_phrase(m.rng, dur, style)
    m.add(track, y, t, gain, p)
    if events:
        if phrase:
            m.ev(t, 'bird_phrase', style if track == 'bird' else 'far')
        for tr, lab in ev:
            m.ev(t + tr, 'bird_note', lab)
    return len(y) / SR


def accent(m, t, strength=1.0, name='Dm', label='section', low_piano=True):
    """section accent: low drum + sub + (optional) low piano octave."""
    m.add('drums', I.drum(m.rng, strength, low=True), t, 0.85)
    m.add('sub', I.sub(root(name), 0.9, strength), t, 0.9)
    if low_piano:
        r = root(name, 33)
        pno(m, r, t, 2.5, 0.55 + 0.25 * strength, gain=0.8)
        pno(m, r + 12, t, 2.5, 0.5 + 0.25 * strength, gain=0.7)
    m.ev(t, 'hit', label)


def pads(m, chords, lo=50, gain=0.5, bright=1100, attack=0.5, release=1.0, bass=True, air=0.03, seed=0):
    for i, (t, name, d) in enumerate(chords):
        ns = tones(name, lo) + ([root(name, lo - 14)] if bass else [])
        m.add('pad', I.pad(ns, d, attack=min(attack, d * 0.5), release=release, bright=bright, seed=seed + i, air=air), t, gain)


def subs(m, chords, step=1.0, gain=0.6, vels=(1.0, 0.7)):
    for (t, name, d) in chords:
        k = int(round(d / step))
        for i in range(k):
            m.add('sub', I.sub(root(name), min(0.7, step * 0.8), vels[i % len(vels)]), t + i * step, gain)


def arp(m, chords, vel=0.55, gain=1.0, step=0.25, track='arp', pattern=(0, 2, 3, 4, 5, 4, 3, 2), lo=57, bass=True):
    """piano arpeggio figure built from the signature shape (8th/16th notes at 60 BPM)."""
    rng = m.rng
    for (t, name, d) in chords:
        ts = tones(name, lo)
        pool = [ts[0] - 12, ts[0], ts[1], ts[2], ts[0] + 12, ts[1] + 12]
        k = int(round(d / step))
        for i in range(k):
            beat = (i * step) % 1.0 == 0
            v = vel * (1.0 if beat else 0.72) * rng.uniform(0.9, 1.05)
            jit = 0.0 if i == 0 else rng.normal(0, 0.003)
            pno(m, pool[pattern[i % len(pattern)]], t + i * step + jit, 0.9, v, track, gain)
        if bass:
            pno(m, root(name, 36), t, min(d, 3.0), vel * 0.9, track, gain * 0.9)


def pulse(m, t0, t1, chords, gain=0.5, step=0.25, hats=True, lo=45, vel=(1.0, 0.45, 0.7, 0.45)):
    """light electronic pulse (muted plucks) + soft offbeat air-hats."""
    k = int(round((t1 - t0) / step))
    for i in range(k):
        t = t0 + i * step
        name = [c for c in chords if c[0] <= t + 1e-6][-1][1]
        v = vel[i % len(vel)]
        mid = root(name, lo) + (12 if i % 8 == 6 else 0)
        m.add('pulse', I.pulse_note(mid, 0.22, 0.35 + 0.4 * v), t, gain, -0.25 if i % 2 else 0.25)
        if hats and i % 2 == 1:
            m.add('perc', I.hat(m.rng, 0.3 + 0.25 * (i % 4 == 3)), t, gain * 1.2, 0.3)


# ------------------------------------------------------------------ instrument licks
def lick_piano(m, t, dur=2.0, gain=1.0):
    s = dur / 2.0
    for (rt, d, mid, v) in [(0, .3, 69, .62), (.125, .3, 74, .66), (.25, .3, 77, .7), (.375, .3, 81, .76), (.5, .4, 86, .86),
                            (.75, .2, 85, .66), (.875, .2, 86, .72), (1.0, .4, 81, .78), (1.25, .4, 77, .72),
                            (1.5, .2, 76, .62), (1.625, .2, 77, .66), (1.75, 1.2, 74, .8)]:
        pno(m, mid, t + rt * s, d + 0.3, v, gain=gain, ev='piano')
    for (rt, mid, v) in [(0, 50, .6), (1.0, 57, .55), (1.75, 50, .6), (1.75, 38, .55)]:
        pno(m, mid, t + rt * s, 1.5, v, gain=gain * 0.8)


def lick_violin(m, t, dur=2.0, gain=1.0, final=77):
    s = dur / 2.0
    ns = [(0, .4, 74, .7), (.4, .3, 77, .78), (.7, .6, 82, .95), (1.3, .3, 81, .8, 'p'), (1.6, .4 + 0.15, final, .62)]
    ns = [(a * s, b * s, *r) for a, b, *r in ns]
    m.add('violin', I.violin(ns, seed=1), t, gain, -0.15)
    for a, *_ in ns:
        m.ev(t + a, 'note', 'violin')


def lick_tar(m, t, dur=2.0, gain=1.0, r=67):
    """riz (tremolo) on the root, picked ornament, drone strum, closing riz. r = lick root (G4 for Gm)."""
    s = dur / 2.0
    y, ts = I.riz(I.tar, r, 0.5 * s, rate=14, vel0=0.35, vel1=0.9, seed=3, ring=1.0)
    m.add('tar', y, t, gain, 0.2)
    m.ev(t, 'note', 'tar', detail='riz')
    for x in ts[1:]:
        m.ev(t + x, 'note', 'tar', detail='riz')
    m.add('tar', I.tar(r - 12, 1.5, 0.7, seed=1), t, gain * 0.8, 0.1)
    run = [(.5, r + 2, .8), (.625, r + 3, .85), (.75, r + 2, .7), (.875, r, .8), (1.0, r - 5, .9), (1.25, r + 3, .95)]
    for rt, mid, v in run:
        m.add('tar', I.tar(mid, 1.2, v, seed=int(rt * 8)), t + rt * s, gain, 0.2)
        m.ev(t + rt * s, 'note', 'tar')
    m.add('tar', I.tar(r - 12, 1.5, 0.75, seed=2), t + 1.0 * s, gain * 0.8, 0.1)
    m.add('tar', I.tar(r - 5, 1.5, 0.6, seed=3), t + 1.0 * s + 0.012, gain * 0.7, 0.1)
    y, ts = I.riz(I.tar, r + 2, 0.5 * s, rate=14, vel0=0.3, vel1=0.9, seed=4, ring=1.0, shape='decay')
    m.add('tar', y, t + 1.5 * s, gain, 0.2)
    for x in ts:
        m.ev(t + 1.5 * s + x, 'note', 'tar', detail='riz')


def lick_ney(m, t, dur=2.0, gain=1.0):
    s = dur / 2.0
    ns = [(0, .3, 76, .8, 's'), (.3, .15, 77, .75), (.45, .15, 76, .7), (.6, .2, 74, .75), (.8, .4, 73, .85),
          (1.2, .2, 70.5, .7), (1.4, .7, 69, .9, 'f')]       # 70.5 = B-koron passing tone
    ns = [(a * s, b * s, *r) for a, b, *r in ns]
    m.add('ney', I.ney(ns, seed=2), t, gain, 0.1)
    for a, *_ in ns:
        m.ev(t + a, 'note', 'ney')


def lick_santoor(m, t, dur=2.0, gain=1.0, run=(86, 85, 82, 81, 79, 77, 76, 74), trem=(74, 81), final=(86, 74, 62)):
    s = dur / 2.0
    for i, mid in enumerate(run):
        tt = t + i * 0.125 * s
        m.add('santoor', I.santoor(mid, 2.0, 0.62 + 0.04 * i, seed=i), tt, gain, 0.35 - 0.1 * i)
        m.ev(tt, 'note', 'santoor')
    for j, mid in enumerate(trem):
        y, ts = I.riz(I.santoor, mid, 0.72 * s, rate=15 + j, vel0=0.3, vel1=0.85, seed=10 + j, ring=1.6)
        m.add('santoor', y, t + 1.0 * s, gain * 0.8, -0.3 + 0.6 * j)
        if j == 0:
            for x in ts:
                m.ev(t + 1.0 * s + x, 'note', 'santoor', detail='riz')
    for j, mid in enumerate(final):
        m.add('santoor', I.santoor(mid, 3.0, 0.95, seed=j), t + 1.75 * s, gain, -0.2 + 0.2 * j)
    m.ev(t + 1.75 * s, 'note', 'santoor')


def sparkle(m, t, notes=(74, 81, 86, 89, 93), step=0.055, vel=0.5, gain=0.7):
    """bell-like santoor sparkle (upward broken chord)."""
    for i, mid in enumerate(notes):
        m.add('santoor', I.santoor(mid, 3.0, vel * (0.8 + 0.05 * i), seed=i), t + i * step, gain, -0.5 + i * 0.25)


# ------------------------------------------------------------------ scene blocks
def shimmer(m, t0, t1, hit, gain=1.0):
    """rising granular shimmer + reversed piano swell that resolves on `hit`."""
    rng = m.rng
    scale = [62, 64, 65, 69, 70, 74, 76, 77, 81, 82, 86, 88, 89, 93]
    k = int(34 * (t1 - t0) / 1.2)
    for i in range(k):
        x = (i + rng.uniform(0, 1)) / k
        tt = t0 + (t1 - t0) * x ** 0.8
        mid = scale[int(np.clip(x * 9 + rng.integers(0, 5), 0, len(scale) - 1))] + (12 if rng.random() < 0.3 else 0)
        g = I.santoor(mid, 0.5, 0.35 + 0.4 * x, seed=i)[:n_(0.22)] * np.hanning(n_(0.22)) ** 0.5
        m.add('fx', g, tt, gain * (0.25 + 0.6 * x), rng.uniform(-0.9, 0.9))
        m.add('glass', I.glass(mid + 12, 0.3, 0.3 + 0.3 * x), tt + 0.02, gain * 0.25 * x, rng.uniform(-0.9, 0.9))
    src = sum(pan(I.piano(mid, 2.5, 0.8), p) for mid, p in ((50, -0.3), (62, 0.3), (69, 0.0), (74, 0.2)))
    d = hit - t0 + 0.4
    m.add('riser', I.rev_swell(src, d), hit - d, gain * 0.5)
    m.add('riser', I.riser(rng, hit - t0, tone=74, strength=0.5), t0, gain * 0.45)


def logo_hit(m, t, hint_to=None, big=0.7, gain=1.0):
    """soft deep impact + one piano D + santoor sparkle, then the motif hint (minor) landing on hint_to."""
    m.add('impact', I.impact(m.rng, big), t, gain)
    m.ev(t, 'impact', 'logo')
    for mid, v in ((38, .75), (50, .75), (62, .8), (74, .6)):
        pno(m, mid, t, 4.0, v, gain=gain)
    sparkle(m, t + 0.02, gain=0.6 * gain)
    if hint_to is not None:
        step = (hint_to - t) / 4 if hint_to - t < 1.0 else 0.25
        hint = [69, 74, 77, 81]
        for i, mid in enumerate(hint):
            tt = hint_to - (3 - i) * step
            pno(m, mid, tt, 1.6, 0.42 + 0.07 * i, gain=gain * 0.9)


def intro_ney(m, t, gain=1.0, dur=2.0):
    s = dur / 2.0
    ns = [(0, .55, 69, .75, 's'), (.55, .15, 70, .65), (.7, .2, 69, .7), (.9, .2, 73, .75), (1.1, .85, 74, .9, 'o')]
    m.add('ney', I.ney([(a * s, b * s, *r) for a, b, *r in ns], seed=1, breath=1.2), t, gain, -0.1)


def digital(m, t0, chords, melody, clicks=(), gain=1.0):
    pads(m, chords, lo=50, gain=0.42 * gain, bright=1300, seed=20)
    arp(m, chords, vel=0.5, gain=0.85 * gain)
    subs(m, chords, 1.0, 0.55 * gain)
    for (t, d, mid, v) in melody:
        pno(m, mid, t, d + 0.5, v, gain=gain)
    for t in clicks:
        m.add('ui', I.click(m.rng), t, 1.0, 0.15)
        m.ev(t, 'click', 'ui')


def ai_scene(m, t0, t1, chords, blips, gain=1.0, flourish=1.0, ney_line=()):
    """airy + sparkling: soft e-piano arps, glassy plucks with echoes, heartbeat sub, message blips."""
    rng = m.rng
    bird(m, t0, flourish, 'flourish', gain=0.3)
    pads(m, chords, lo=57, gain=0.36 * gain, bright=1900, attack=0.8, release=1.5, air=0.07, seed=40)
    for (t, name, d) in chords:
        ts = tones(name, 62)
        pool = ts + [x + 12 for x in ts]
        k = int(round(d / 0.5))
        for i in range(k):
            mid = pool[(0, 2, 4, 3, 5, 4, 2, 3)[i % 8] % len(pool)]
            m.add('ep', I.epiano(mid, 1.2, 0.4 + 0.1 * (i % 2 == 0)), t + i * 0.5, 0.5 * gain, -0.3 + 0.6 * (i % 2))
        k = int(round(d / 0.25))
        for i in range(k):
            if rng.random() < 0.42 or i == 0:
                mid = pool[rng.integers(0, len(pool))] + 12
                tt = t + i * 0.25
                p = rng.uniform(-0.8, 0.8)
                v = rng.uniform(0.35, 0.7)
                for e, eg in ((0, 1.0), (0.375, 0.45), (0.75, 0.2)):
                    m.add('glass', I.glass(mid, 0.9, v), tt + e, 0.5 * gain * eg, p * (1 if e != 0.375 else -1))
    t = t0
    while t < t1 - 0.5:
        name = [c for c in chords if c[0] <= t + 1e-6][-1][1]
        m.add('sub', I.sub(root(name), 0.45, 0.9, drop=1.5), t, 0.5 * gain)
        m.add('sub', I.sub(root(name), 0.4, 0.55, drop=1.5), t + 0.28, 0.5 * gain)
        t += 1.0
    for i, (t, who) in enumerate(blips):
        m.add('ui', I.blip(who), t, 1.0, -0.25 if who == 'user' else 0.25)
        m.ev(t, 'blip', who)
        if who == 'assistant':     # HezarAva answers with a tiny, quiet chirp
            y, _ = I.bird_phrase(rng, 0.16, 'chirp')
            m.add('bird', y, t + 0.3, 0.13, 0.3)
            m.ev(t + 0.3, 'bird_note', 'chirp')
    if ney_line:
        m.add('ney_far', I.ney(list(ney_line), seed=5, breath=1.4), 0.0, 0.5 * gain, 0.0)


def peak(m, t0, t1, chords, hits, gain=1.0, cresc=True):
    """biggest, most modern part: string ostinato, piano octaves (motif sequence), pulse, low drums, tombak."""
    rng = m.rng
    pads(m, chords, lo=50, gain=0.5 * gain, bright=2000, attack=0.25, release=0.8, seed=60)
    span = t1 - t0
    for ci, (t, name, d) in enumerate(chords):
        ts = tones(name, 62)
        # string ostinato 16ths (violins I / II in different inversions, hard-panned-ish)
        pat1 = [ts[0] + 12, ts[2], ts[1] + 12, ts[2]]
        pat2 = [ts[0], ts[1], ts[2], ts[1]]
        k = int(round(d / 0.25))
        for i in range(k):
            tt = t + i * 0.25
            x = (tt - t0) / span
            v = (0.55 + 0.3 * x if cresc else 0.75) * (1.0 if i % 4 == 0 else 0.72) * rng.uniform(0.92, 1.0)
            jit = rng.normal(0, 0.003) if i else 0.0
            m.add('ost', I.spicc(pat1[i % 4], v), tt + jit, 0.9 * gain, -0.5)
            m.add('ost', I.spicc(pat2[i % 4], v * 0.9), tt + jit + 0.004, 0.8 * gain, 0.5)
            if i % 2 == 0:
                m.add('ost', I.spicc(root(name, 43), v, dur=0.16), tt, 0.9 * gain, 0.1)
        # sustained ensemble
        ens = [root(name, 43), ts[0], ts[1], ts[2], ts[0] + 12]
        m.add('strings', I.strings(ens, d, attack=0.35, release=0.6, seed=ci, swell=0.25), t, 0.5 * gain)
        # piano octaves: the signature shape sequenced through the harmony
        mo = motif_for(name)
        n_m = 4 if d >= 3 else int(d / 0.5)
        for i in range(n_m):
            mid = mo[i]
            dd = 0.6 if i < n_m - 1 else max(0.6, d - 0.5 * i)
            for o, g in ((0, 1.0), (12, 0.9)):
                pno(m, mid + o, t + i * 0.5, dd, 0.78 + 0.04 * i, gain=0.95 * gain)
        if d >= 3.5:
            for o in (0, 12):
                pno(m, mo[3] + o, t + 3.0, 1.0, 0.7, gain=0.8 * gain)
                pno(m, mo[2] + o, t + 3.5, 0.6, 0.66, gain=0.8 * gain)
        for mid in (root(name, 31), root(name, 31) + 12):
            pno(m, mid, t, min(d, 3.0), 0.8, gain=0.8 * gain)
        sparkle(m, t + 0.01, notes=[x + 12 for x in ts] + [ts[0] + 24], step=0.04, vel=0.55, gain=0.45 * gain)
    pulse(m, t0, t1, chords, gain=0.62 * gain, hats=True, lo=38, vel=(1.0, 0.6, 0.8, 0.6))
    # drums: soft kick-ish sub on every beat, tombak figure, big low hits on `hits`
    t = t0
    while t < t1 - 1e-6:
        name = [c for c in chords if c[0] <= t + 1e-6][-1][1]
        if not any(abs(t - h) < 1e-3 for h in hits):
            m.add('sub', I.sub(root(name), 0.5, 0.8), t, 0.7 * gain)
            m.add('drums', I.drum(rng, 0.45, low=False), t, 0.5 * gain)
        for rt, kind, v in ((0.0, 'tom', .7), (0.25, 'bak', .3), (0.5, 'bak', .6), (0.625, 'bak', .3), (0.75, 'tom', .45), (0.875, 'bak', .4)):
            if t + rt < t1:
                m.add('perc', I.tombak(rng, kind, v * rng.uniform(0.85, 1.0)), t + rt, 0.75 * gain, -0.35 if kind == 'tom' else 0.35)
        t += 1.0
    for h in hits:
        name = [c for c in chords if c[0] <= h + 1e-6][-1][1]
        accent(m, h, 1.0, name, 'layer', low_piano=False)
    # side-chain the sustained layers to the beat
    def sc(tt):
        ph = (tt - t0) % 1.0
        c = 1 - 0.32 * np.exp(-ph / 0.11)
        return np.where((tt >= t0 - 0.002) & (tt < t1), c, 1.0)
    m.curve(['pad', 'strings'], sc)


def endcard(m, t, sig, chirp, answer=None, gain=1.0, hold=None):
    """warm D-major chord + deep soft impact + santoor shimmer, piano answer, sonic signature + closing chirp."""
    T = m.T
    hold = hold or (T - t - 0.6)
    m.add('impact', I.impact(m.rng, 1.0), t, 1.1 * gain)
    m.ev(t, 'impact', 'logo')
    m.add('sub', I.sub(38, 1.4, 1.0), t, 0.8 * gain)
    for i, (mid, v) in enumerate(((26, .7), (38, .85), (45, .75), (50, .8), (54, .7), (57, .75), (62, .8), (66, .8), (69, .8), (74, .85))):
        pno(m, mid, t + (0.012 * max(0, i - 3)), hold, v, gain=gain)
    m.add('pad', I.pad([38, 45, 50, 57, 62, 66, 69], hold, attack=0.25, release=1.5, bright=1700, seed=90, air=0.05), t, 0.55 * gain)
    m.add('strings', I.strings([50, 57, 62, 66, 69, 74], hold, attack=0.3, release=1.3, seed=9, swell=0.15), t, 0.5 * gain)
    m.add('strings', I.strings([78, 81], hold, attack=0.8, release=1.3, seed=10), t, 0.22 * gain)
    sparkle(m, t + 0.02, notes=(74, 78, 81, 86, 90, 93), step=0.05, vel=0.6, gain=0.7 * gain)
    for j, mid in enumerate((86, 90, 81)):
        y, _ = I.riz(I.santoor, mid, min(1.6, hold * 0.5), rate=13 + j, vel0=0.5, vel1=0.15, seed=20 + j, ring=1.5, shape='decay')
        m.add('santoor', y, t + 0.35, 0.4 * gain, -0.5 + 0.5 * j)
    if answer is not None:      # gentle piano answer, descending into the tonic
        for rt, mid, v in ((0, 81, .5), (.375, 78, .46), (.75, 76, .44), (1.0, 74, .5)):
            pno(m, mid, answer + rt, 1.5, v, gain=0.9 * gain)
        pno(m, 50, answer, 2.0, 0.4, gain=0.8 * gain)
    # signature: ney + piano unison
    ns = []
    for i, ts in enumerate(sig):
        d = (sig[i + 1] - ts) if i < 3 else min(0.9, T - 0.5 - ts)
        ns.append((ts - sig[0] + 0.03, d, MOTIF[i], 0.8 + 0.05 * i, 's' if i == 0 else ''))
        pno(m, MOTIF[i], ts, 1.5, 0.66 + 0.05 * i, gain=1.0 * gain)
        pno(m, MOTIF[i] - 12, ts, 1.5, 0.5, gain=0.6 * gain)
        m.ev(ts, 'signature', MOTIF_NAMES[i])
    m.add('ney', I.ney(ns, seed=9), sig[0] - 0.03 - 0.035, 1.25 * gain, 0.0)   # soft attack leads so the tone speaks on time
    pno(m, 38, sig[0], 2.0, 0.5, gain=0.7 * gain)
    y, _ = I.bird_phrase(m.rng, 0.2, 'chirp')
    m.add('bird', y, chirp, 0.32)
    m.ev(chirp, 'signature', 'chirp')


# ------------------------------------------------------------------ the three cuts
# master fader rides (seconds, dB) - shape the arc of each cut
RIDES = {'main': [(0, -2), (3, -3.5), (5.8, -3.5), (6, -1), (11, -1), (12, 1), (24.5, 1), (25, -0.5), (40, 0), (56.5, 0), (57, 1.8),
                  (75, 1.8), (75.3, 0), (76.8, 0), (77, -3), (83.9, -3), (84, -2.5), (87.4, -1), (90, -1)],
         'reel30': [(0, -1), (4.9, -1), (5, 1.5), (10.9, 1.5), (11, -0.5), (17, 0), (30, 0)], 'story15': [(0, 0)]}

def main_cut():
    m = Mix(90.0, seed=2026)
    m.ride = RIDES['main']
    rng = m.rng
    # --- 0-12 organic opening
    air = I.night_air(rng, 92.0)
    env = np.interp(np.arange(len(air)) / SR, [0, 0.6, 3, 9, 12, 14, 75, 77, 84, 90], [0, 1, 1, 0.8, 0.4, 0.0, 0.0, 0.5, 0.35, 0.3])
    m.add('air', air * env[:, None], 0.0, 1.0)
    bird(m, 1.0, 1.9, 'far', gain=1.0, track='bird_far', p=-0.35)
    m.add('pad', I.pad([38, 45, 50, 57, 62], 8.3, attack=1.3, release=2.0, bright=800, seed=1, air=0.05), 3.0, 0.75)
    m.add('pad', I.pad([65, 69], 6.5, attack=2.0, release=2.0, bright=1100, seed=2), 4.5, 0.22)
    intro_ney(m, 4.0)
    for t, st in ((6.0, 'A'), (6.9, 'B'), (7.8, 'C')):
        bird(m, t, 0.84, st, gain=0.32, p={'A': -0.1, 'B': 0.12, 'C': 0.0}[st])
    m.duck(['pad'], 5.9, 8.7, -3.0)
    m.add('fx', I.flutter(rng, 8, 0.62), 9.0, 0.9)
    m.add('fx', I.whoosh(rng, 1.0, peak=0.35), 8.95, 0.35)
    shimmer(m, 9.6, 10.8, 11.0)
    logo_hit(m, 11.0, hint_to=12.0)
    # --- 12-25 digital world
    ch = [(12, 'Dm', 2), (14, 'Bb', 2), (16, 'Gm', 2), (18, 'A', 2), (20, 'Dm', 2), (22, 'Bb', 2), (24, 'A', 1)]
    mel = [(12.0, 1.6, 81, .6), (14.0, 1.0, 77, .55), (15.0, .9, 74, .5), (16.0, 1.4, 79, .6), (17.5, .5, 82, .55),
           (18.0, 1.0, 81, .6), (19.0, .9, 76, .5), (20.0, .5, 69, .55), (20.5, .5, 74, .58), (21.0, .5, 77, .62), (21.5, .5, 81, .66),
           (22.0, 1.0, 82, .62), (23.0, .5, 81, .55), (23.5, .5, 79, .55), (24.0, 1.0, 76, .55)]
    digital(m, 12.0, ch, mel, clicks=(18.0, 20.0, 22.0))
    m.add('sub', I.sub(38, 1.0, 1.0), 12.0, 0.6)
    m.ev(12.0, 'hit', 'downbeat')
    m.add('fx', I.whoosh(rng, 1.3, peak=0.78), 16.0 - 1.3 * 0.78, 0.6)
    m.add('riser', I.riser(rng, 1.0, tone=67, strength=0.4), 15.0, 0.5)
    m.add('drums', I.drum(rng, 0.7), 16.0, 0.7)
    m.add('sub', I.sub(31, 1.0, 1.0), 16.0, 0.7)
    m.ev(16.0, 'hit', 'dive')
    m.add('riser', I.riser(rng, 1.0, tone=69, strength=0.7), 24.0, 0.6)
    # --- 25-40 instruments
    chi = [(25, 'Dm', 3), (28, 'Bb', 2.5), (30.5, 'Gm', 2.5), (33, 'A', 2.5), (35.5, 'Dm', 2.5), (38, 'Bb', 1), (39, 'A', 1)]
    accent(m, 25.0, 0.8, 'Dm', 'instruments')
    pads(m, chi, lo=50, gain=0.36, bright=1200, seed=30)
    subs(m, chi[:5], 1.0, 0.45) if False else None
    for (t, name, d) in chi:
        k = int(round(d / 0.5))
        for i in range(k):
            m.add('sub', I.sub(root(name), 0.45, 1.0 if i % 2 == 0 else 0.6), t + i * 0.5, 0.42)
    pulse(m, 25.0, 40.0, chi, gain=0.42)
    lick_piano(m, 25.5)
    lick_violin(m, 28.0)
    lick_tar(m, 30.5)
    lick_ney(m, 33.0)
    lick_santoor(m, 35.5)
    # tutti 38-40
    arp(m, chi[5:], vel=0.62, gain=0.9, bass=True)
    m.add('strings', I.strings(tones('Bb', 62) + [46], 1.0, attack=0.3, release=0.4, seed=31), 38.0, 0.45)
    m.add('strings', I.strings(tones('A', 61) + [45], 1.0, attack=0.2, release=0.5, seed=32, swell=0.3), 39.0, 0.5)
    m.add('violin', I.violin([(0, 1.0, 77, .7), (1.0, 0.95, 76, .85, 'p')], seed=3), 38.0, 0.8, -0.15)
    m.add('ney', I.ney([(0, .5, 74, .7, 's'), (.5, .5, 70, .7), (1.0, .95, 73, .85)], seed=4), 38.0, 0.75, 0.15)
    for t, mid in ((38.0, 58), (38.5, 62), (39.0, 57), (39.5, 61)):
        m.add('tar', I.tar(mid, 1.2, 0.8, seed=5), t, 0.9, 0.25)
        m.add('tar', I.tar(mid - 12, 1.2, 0.7, seed=6), t + 0.01, 0.8, 0.25)
    for j, mid in enumerate((77, 82)):
        y, _ = I.riz(I.santoor, mid, 0.95, rate=14, vel0=0.3, vel1=0.7, seed=40 + j, ring=1.0)
        m.add('santoor', y, 38.0, 0.6, -0.4 + 0.8 * j)
    for j, mid in enumerate((76, 81)):
        y, _ = I.riz(I.santoor, mid, 0.95, rate=15, vel0=0.4, vel1=0.9, seed=42 + j, ring=1.0)
        m.add('santoor', y, 39.0, 0.65, -0.4 + 0.8 * j)
    m.add('riser', I.riser(rng, 1.6, tone=69, strength=0.8), 38.4, 0.7)
    # --- 40-57 HezarAva
    m.add('sub', I.sub(38, 1.2, 1.0), 40.0, 0.7)
    sparkle(m, 40.0, notes=(74, 76, 81, 86, 88, 93), vel=0.5, gain=0.6)
    m.ev(40.0, 'hit', 'hezarava')
    cha = [(40, 'Dm9', 4), (44, 'Fmaj7', 4), (48, 'Bbmaj7', 4), (52, 'Gm9', 3), (55, 'Asus', 1), (56, 'A', 1)]
    ney_line = [(44.0, 1.8, 81, .5, 's'), (46.0, 1.6, 79, .45), (48.0, 1.9, 77, .5, 's'), (50.0, .9, 74, .4), (52.0, 1.8, 74, .5, 's'),
                (54.0, .9, 76, .45), (55.0, 1.6, 73, .5)]
    ai_scene(m, 40.0, 57.0, cha, [(43.0, 'user'), (45.5, 'assistant'), (48.0, 'user'), (50.5, 'assistant'), (53.0, 'user'), (55.0, 'assistant')],
             ney_line=ney_line)
    m.add('riser', I.riser(rng, 1.0, tone=69, strength=1.0), 56.0, 0.8)
    m.add('riser', I.rev_swell(I.piano(45, 2, .8) + I.piano(57, 2, .8), 1.5), 55.5, 0.4)
    # --- 57-75 ecosystem peak
    chp = [(57, 'Dm', 4), (61, 'Bb', 4), (65, 'F', 4), (69, 'C', 4), (73, 'Gm', 2)]
    peak(m, 57.0, 75.0, chp, hits=(57, 61, 65, 69, 73))
    # soaring unison line on top in the second half (violins from the samples + ney doubling)
    top = [(65.0, 2.0, 84, .8), (67.0, 1.0, 81, .75, 'p'), (68.0, 1.0, 84, .8), (69.0, 2.0, 88, .9), (71.0, 1.0, 84, .8, 'p'),
           (72.0, 1.0, 86, .85), (73.0, 1.9, 82, .9, 'p')]
    m.add('violin', I.violin(top, seed=6, vib=1.1), 0.0, 0.75, -0.2)
    m.add('ney', I.ney([(a, b, c - 12, d, *r) for a, b, c, d, *r in top], seed=6), 0.0, 0.55, 0.2)
    # --- 75-77 thin out
    m.add('strings', I.strings([45, 57, 64, 69, 73], 1.7, attack=0.05, release=1.2, seed=70), 75.0, 0.4)
    m.add('pad', I.pad([45, 57, 61, 64], 1.6, attack=0.1, release=1.0, bright=1200, seed=71), 75.0, 0.4)
    pno(m, 33, 75.0, 2.0, 0.7)
    pno(m, 45, 75.0, 2.0, 0.65)
    sparkle(m, 75.0, notes=(81, 85, 88, 93), vel=0.45, gain=0.5)
    src = stereo(I.piano(50, 2.5, .8) + I.piano(62, 2.5, .8) + I.piano(69, 2.5, .7))
    m.add('riser', I.rev_swell(src, 1.9), 75.1, 0.6)
    # --- 77-84 finale (minor, resolving to D major on the logo)
    chf = [(77, 'Dm', 2), (79, 'Bb', 2), (81, 'Gm', 1.5), (82.5, 'A7', 1.5)]
    m.add('sub', I.sub(38, 1.4, 1.0), 77.0, 0.7)
    pno(m, 38, 77.0, 3.0, 0.6)
    pno(m, 26, 77.0, 3.0, 0.5)
    m.ev(77.0, 'hit', 'finale')
    pads(m, chf, lo=50, gain=0.5, bright=1300, attack=0.4, release=1.2, seed=80)
    for i, (t, name, d) in enumerate(chf):
        m.add('strings', I.strings([root(name, 41)] + tones(name, 57) + [tones(name, 57)[0] + 12], d, attack=0.5, release=0.9, seed=80 + i, swell=0.2), t, 0.42)
        if i:
            pno(m, root(name, 33), t, 2.5, 0.55, gain=0.8)
    arp(m, chf, vel=0.4, gain=0.6, step=0.5, pattern=(1, 2, 3, 4), bass=False)
    vl = [(77.0, .5, 69, .7), (77.5, .5, 74, .78), (78.0, 1.0, 77, .88), (79.0, 1.0, 81, .95, 'p'), (80.0, .5, 79, .8), (80.5, .5, 77, .78),
          (81.0, .75, 79, .85), (81.75, .75, 82, .95, 'p'), (82.5, .75, 81, .95), (83.25, .25, 79, .75), (83.5, .5, 76, .8),
          (84.0, 2.6, 78, .9, 'p')]
    m.add('violin', I.violin(vl, seed=8, vib=1.15), 0.0, 1.0, -0.2)
    nl = [(79.0, 1.0, 74, .75, 's'), (80.0, .5, 76, .7), (80.5, .5, 74, .7), (81.0, 1.5, 74, .85, 's'), (82.5, .75, 73, .85),
          (83.25, .25, 76, .7), (83.5, .5, 73, .8), (84.0, 2.4, 74, .8, 's')]
    m.add('ney', I.ney(nl, seed=8), 0.0, 0.85, 0.2)
    bird(m, 78.0, 0.9, 'A', gain=0.24, p=0.3)
    bird(m, 80.5, 0.9, 'C', gain=0.24, p=-0.3)
    m.add('riser', I.riser(rng, 1.0, tone=69, strength=0.5), 83.0, 0.5)
    # --- 84-90 logo, answer, signature
    endcard(m, 84.0, [87.5, 87.875, 88.25, 88.625], 88.94, answer=86.0)
    m.ev(84.0, 'hit', 'logo')
    return m


def reel_cut():
    m = Mix(30.0, seed=3030)
    m.ride = RIDES['reel30']
    rng = m.rng
    air = I.night_air(rng, 31.0)
    env = np.interp(np.arange(len(air)) / SR, [0, 0.15, 3, 5, 6, 26, 27, 30], [0, 1, 0.8, 0.3, 0, 0, 0.4, 0.3])
    m.add('air', air * env[:, None], 0.0, 1.0)
    # 0-4 bird
    y, ev = I.bird_phrase(rng, 0.62, 'A')
    m.add('bird_far', y, 0.3, 2.5, -0.3)
    m.add('bird', y, 0.3, 0.10, -0.3)
    m.ev(0.3, 'bird_phrase', 'far')
    for tr, lab in ev:
        m.ev(0.3 + tr, 'bird_note', lab)
    m.add('pad', I.pad([38, 45, 50, 57, 62], 3.4, attack=1.0, release=1.2, bright=850, seed=1, air=0.05), 0.5, 0.5)
    m.add('ney', I.ney([(0, .45, 69, .7, 's'), (.45, 1.3, 74, .8, 'o'), (2.0, .25, 73, .6), (2.25, .7, 74, .8)], seed=1, breath=1.2), 0.6, 0.7, -0.1)
    bird(m, 1.0, 0.86, 'B', gain=0.32, p=-0.1)
    bird(m, 2.0, 0.9, 'C', gain=0.32, p=0.1)
    m.duck(['ney', 'pad'], 0.95, 2.95, -4.0, ramp=0.1)
    m.add('fx', I.flutter(rng, 6, 0.45), 3.2, 0.9)
    shimmer(m, 3.2, 3.85, 4.0, gain=0.9)
    logo_hit(m, 4.0, hint_to=5.0)
    # 5-11 website
    ch = [(5, 'Dm', 2), (7, 'Bb', 2), (9, 'Gm', 1), (10, 'A', 1)]
    mel = [(5.0, 1.6, 81, .6), (7.0, 1.0, 82, .58), (8.0, .5, 81, .55), (8.5, .5, 77, .55), (9.0, .9, 79, .58), (10.0, .9, 76, .58)]
    digital(m, 5.0, ch, mel, clicks=(7.0, 9.0))
    pulse(m, 5.0, 11.0, ch, gain=0.36, hats=False)
    m.add('sub', I.sub(38, 1.0, 1.0), 5.0, 0.6)
    m.ev(5.0, 'hit', 'downbeat')
    m.add('riser', I.riser(rng, 1.0, tone=69, strength=0.6), 10.0, 0.6)
    # 11-17 instruments
    chi = [(11, 'Dm', 1.5), (12.5, 'Bb', 1.5), (14, 'Gm', 1.5), (15.5, 'A', 1.5)]
    accent(m, 11.0, 0.8, 'Dm', 'instruments')
    pads(m, chi, lo=50, gain=0.36, bright=1200, seed=30)
    for (t, name, d) in chi:
        for i in range(3):
            m.add('sub', I.sub(root(name), 0.45, 1.0 if i == 0 else 0.6), t + i * 0.5, 0.42)
    pulse(m, 11.0, 17.0, chi, gain=0.42)
    lick_piano(m, 11.0, 1.5)
    lick_violin(m, 12.5, 1.5)
    lick_tar(m, 14.0, 1.5)
    lick_santoor(m, 15.5, 1.5, run=(88, 85, 82, 81, 79, 77, 76, 73), trem=(76, 81), final=(85, 81, 69))
    m.add('riser', I.riser(rng, 0.8, tone=69, strength=0.6), 16.2, 0.6)
    # 17-23 HezarAva
    m.add('sub', I.sub(38, 1.2, 1.0), 17.0, 0.7)
    sparkle(m, 17.0, notes=(74, 76, 81, 86, 88, 93), vel=0.5, gain=0.6)
    m.ev(17.0, 'hit', 'hezarava')
    cha = [(17, 'Dm9', 2), (19, 'Fmaj7', 2), (21, 'Bbmaj7', 1), (22, 'A', 1)]
    ai_scene(m, 17.0, 23.0, cha, [(18.0, 'user'), (19.5, 'assistant'), (21.0, 'user'), (22.2, 'assistant')], flourish=0.85,
             ney_line=[(19.0, 1.8, 81, .5, 's'), (21.0, .9, 77, .5), (22.0, .9, 76, .5)])
    m.add('riser', I.riser(rng, 1.0, tone=69, strength=1.0), 22.0, 0.8)
    # 23-27 ecosystem
    chp = [(23, 'Dm', 2), (25, 'Bb', 1), (26, 'A', 1)]
    peak(m, 23.0, 27.0, chp, hits=(23, 25), cresc=False)
    top = [(23.0, 1.0, 81, .8), (24.0, 1.0, 86, .9, 'p'), (25.0, 1.0, 89, .9), (26.0, .95, 88, .95, 'p')]
    m.add('violin', I.violin(top, seed=6, vib=1.1), 0.0, 0.75, -0.2)
    m.add('ney', I.ney([(a, b, c - 12, d, *r) for a, b, c, d, *r in top], seed=6), 0.0, 0.55, 0.2)
    m.add('riser', I.riser(rng, 0.7, tone=69, strength=0.6), 26.3, 0.5)
    endcard(m, 27.0, [28.2, 28.48, 28.76, 29.04], 29.32)
    m.ev(27.0, 'hit', 'logo')
    return m


def story_cut():
    m = Mix(15.0, seed=1515)
    m.ride = RIDES['story15']
    rng = m.rng
    air = I.night_air(rng, 16.0)
    env = np.interp(np.arange(len(air)) / SR, [0, 0.1, 2.5, 4, 10, 10.5, 15], [0, 1, 0.8, 0, 0, 0.4, 0.3])
    m.add('air', air * env[:, None], 0.0, 1.0)
    m.add('pad', I.pad([38, 45, 50, 57, 62, 65], 2.9, attack=0.8, release=1.0, bright=900, seed=1, air=0.05), 0.0, 0.5)
    m.add('ney', I.ney([(0, 1.0, 69, .6, 's'), (1.0, 1.5, 74, .7)], seed=1, breath=1.2), 0.1, 0.5, -0.1)
    bird(m, 0.3, 0.88, 'A', gain=0.32, p=-0.1)
    bird(m, 1.3, 0.95, 'B', gain=0.32, p=0.1)
    m.add('fx', I.flutter(rng, 5, 0.35), 2.3, 0.7)
    shimmer(m, 2.45, 2.9, 3.0, gain=0.9)
    logo_hit(m, 3.0, hint_to=4.0)
    # 4-7 site + instruments
    ch = [(4, 'Dm', 1.5), (5.5, 'Bb', 0.75), (6.25, 'A', 0.75)]
    digital(m, 4.0, ch, [(4.0, 1.3, 81, .62)])
    pulse(m, 4.0, 7.0, ch, gain=0.42)
    accent(m, 4.0, 0.8, 'Dm', 'site', low_piano=False)
    accent(m, 5.5, 0.7, 'Bb', 'instruments', low_piano=False)
    lick_santoor(m, 5.5, 1.5, run=(89, 86, 82, 81, 77, 74, 73, 76), trem=(76, 81), final=(85, 81, 69))
    m.add('tar', I.tar(58, 1.2, 0.85, seed=1), 5.5, 0.9, -0.25)
    m.add('tar', I.tar(46, 1.2, 0.8, seed=2), 5.5, 0.8, -0.25)
    y, ts = I.riz(I.tar, 69, 0.7, rate=14, vel0=0.4, vel1=0.9, seed=3, ring=0.8)
    m.add('tar', y, 6.25, 0.9, -0.25)
    for x in ts:
        m.ev(6.25 + x, 'note', 'tar', detail='riz')
    m.ev(5.5, 'note', 'tar')
    m.add('riser', I.riser(rng, 0.7, tone=69, strength=0.6), 6.3, 0.6)
    # 7-10.5 HezarAva
    m.add('sub', I.sub(38, 1.2, 1.0), 7.0, 0.7)
    sparkle(m, 7.0, notes=(74, 76, 81, 86, 88, 93), vel=0.5, gain=0.6)
    m.ev(7.0, 'hit', 'hezarava')
    cha = [(7, 'Dm9', 1.5), (8.5, 'Bbmaj7', 1.0), (9.5, 'A', 1.0)]
    ai_scene(m, 7.0, 10.5, cha, [(7.6, 'user'), (8.8, 'assistant')], flourish=0.55,
             ney_line=[(8.5, .95, 77, .5, 's'), (9.5, .95, 76, .55)])
    m.add('strings', I.strings([45, 57, 61, 64, 69], 0.95, attack=0.5, release=0.3, seed=5, swell=0.3), 9.5, 0.4)
    m.add('riser', I.riser(rng, 1.0, tone=69, strength=1.0), 9.5, 0.8)
    endcard(m, 10.5, [12.0, 12.35, 12.7, 13.05], 13.42)
    m.ev(10.5, 'hit', 'logo')
    return m


CUTS = {'main': main_cut, 'reel30': reel_cut, 'story15': story_cut}
