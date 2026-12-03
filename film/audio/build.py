#!/usr/bin/env python3
"""One-command deterministic rebuild of the Avaye Hezardastan film score.

    python3 film/audio/build.py            # all three cuts (2 worker processes)
    python3 film/audio/build.py main       # one cut
"""
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
OUT = os.path.normpath(os.path.join(HERE, '..', 'public', 'audio'))
for v in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ.setdefault(v, '1')


def render(cut):
    import numpy as np
    import soundfile as sf
    from dsp import SR
    import score
    import mixer
    t0 = time.time()
    log = []
    m = score.CUTS[cut]()
    log.append(f'[{cut}] arranged in {time.time() - t0:.1f}s')
    if os.environ.get('SCORE_STATS'):
        log.append(m.stats())
    stems = m.mixdown()
    full, outs = mixer.master(stems, m.T, log=log.append, ride=getattr(m, 'ride', None))
    name = {'main': 'score_main', 'reel30': 'score_reel30', 'story15': 'score_story15'}[cut]
    sf.write(os.path.join(OUT, name + '.wav'), full, SR, subtype='PCM_24')
    if cut == 'main':
        for k in ('bird', 'music', 'sfx'):
            sf.write(os.path.join(OUT, f'stem_{k}.wav'), outs[k], SR, subtype='PCM_24')
    sig = [e for e in m.events if e['type'] == 'signature']
    mixer.analysis(full, outs['bird'], m.events, m.T, os.path.join(OUT, f'analysis_{cut}.json'),
                   extra={'cut': cut, 'bpm': 60, 'signature': sig})
    log.append(f'[{cut}] peak {20 * np.log10(np.max(np.abs(full))):.2f} dBFS, DC {np.abs(full.mean(axis=0)).max():.2e}, '
               f'{len(full) / SR:.3f}s, {len(m.events)} events, done in {time.time() - t0:.1f}s')
    return '\n'.join(log)


def main():
    os.makedirs(OUT, exist_ok=True)
    cuts = [a for a in sys.argv[1:] if not a.startswith('-')] or ['main', 'reel30', 'story15']
    if len(cuts) == 1:
        print(render(cuts[0]))
        return
    from multiprocessing import Pool
    with Pool(2, maxtasksperchild=1) as p:
        for r in p.imap_unordered(render, cuts, chunksize=1):
            print(r, flush=True)


if __name__ == '__main__':
    main()
