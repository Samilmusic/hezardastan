#!/usr/bin/env python3
"""Verify that rendered accents sit on their event times: prints (measured onset - event time) in ms."""
import json, os, sys
import numpy as np, soundfile as sf
from scipy import signal
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'public', 'audio'))
for cut in sys.argv[1:] or ['main', 'reel30', 'story15']:
    x, sr = sf.read(os.path.join(OUT, {'main': 'score_main', 'reel30': 'score_reel30', 'story15': 'score_story15'}[cut] + '.wav'))
    ev = json.load(open(os.path.join(OUT, f'analysis_{cut}.json')))['events']
    mono = x.mean(1)
    res = {}
    for band, types in (((20, 200), ('impact', 'hit')), ((1500, 12000), ('click', 'bird_phrase', 'bird_note')), ((400, 6000), ('blip', 'signature', 'note'))):
        sos = signal.butter(4, [band[0] / (sr / 2), band[1] / (sr / 2)], 'band', output='sos')
        y = signal.sosfilt(sos, mono) ** 2
        k = int(0.004 * sr)
        e = np.sqrt(np.convolve(y, np.ones(k) / k, 'same'))
        for v in ev:
            if v['type'] in types:
                i0 = int((v['t'] - 0.06) * sr); i1 = int((v['t'] + 0.08) * sr)
                seg = e[max(i0, 0):i1]
                if len(seg) < 10: continue
                thr = seg[:int(0.03 * sr)].mean() + 0.35 * (seg.max() - seg[:int(0.03 * sr)].mean())
                on = (max(i0, 0) + int(np.argmax(seg > thr))) / sr
                res.setdefault(v['type'], []).append((v['t'], round((on - v['t']) * 1000, 1)))
    print(f'== {cut}')
    for k, v in res.items():
        d = np.array([b for a, b in v])
        print(f'  {k:11s} n={len(v):3d} median {np.median(d):6.1f} ms  min {d.min():6.1f}  max {d.max():6.1f}', [x for x in v if abs(x[1]) > 15][:6])
