#!/usr/bin/env python3
"""QC: per-section loudness, spectrum balance, stereo correlation, clipping/DC, ffmpeg ebur128 for each mix."""
import os, re, subprocess, sys
import numpy as np, soundfile as sf
from scipy import signal
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from dsp import lufs_integrated
OUT = os.path.normpath(os.path.join(HERE, '..', 'public', 'audio'))
SECT = {'score_main': [0, 3, 6, 9, 12, 25, 40, 57, 75, 77, 84, 87.4, 90], 'score_reel30': [0, 4, 5, 11, 17, 23, 27, 30],
        'score_story15': [0, 3, 4, 7, 10.5, 15]}
for name in sys.argv[1:] or SECT:
    p = os.path.join(OUT, name + '.wav')
    x, sr = sf.read(p)
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    tail = r[r.rfind('Summary'):]
    I = re.search(r'I:\s+(-?[\d.]+) LUFS', tail).group(1); LRA = re.search(r'LRA:\s+(-?[\d.]+)', tail).group(1); TP = re.search(r'Peak:\s+(-?[\d.]+)', tail).group(1)
    info = sf.info(p)
    mid, side = x.mean(1), (x[:, 0] - x[:, 1]) / 2
    print(f'{name}: {info.frames / sr:.3f}s {sr}Hz {info.subtype} | ffmpeg I {I} LUFS, LRA {LRA}, TP {TP} dBTP | sample peak {20*np.log10(abs(x).max()):.2f} dBFS | '
          f'DC {abs(x.mean(0)).max():.1e} | L/R corr {np.corrcoef(x[:,0], x[:,1])[0,1]:.2f} | side/mid {10*np.log10((side**2).mean()/(mid**2).mean()):.1f} dB | '
          f'last150ms max {abs(x[-int(.15*sr):]).max():.1e} | first sample {abs(x[0]).max():.1e}')
    s = SECT.get(name)
    if s:
        print('   sections:', '  '.join(f'{a}-{b}: {lufs_integrated(x[int(a*sr):int(b*sr)]):.1f}' for a, b in zip(s[:-1], s[1:])))
    f, pw = signal.welch(mid, sr, nperseg=16384)
    print('   bands dB:', '  '.join(f'{lo}-{hi}: {10*np.log10(pw[(f>=lo)&(f<hi)].sum()):.1f}' for lo, hi in [(30, 60), (60, 150), (150, 400), (400, 1000), (1000, 3000), (3000, 8000), (8000, 16000)]))
