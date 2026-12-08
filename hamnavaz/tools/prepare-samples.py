#!/usr/bin/env python3
"""Prepare the Hamnavaz grand piano bank from Salamander Grand Piano V3.

Source: https://github.com/sfzinstruments/SalamanderGrandPiano
        Alexander Holm, Creative Commons Attribution 3.0 Unported.

What this does to each recording, and nothing more:
  * trims silence before the hammer (2 ms pre-roll kept, 1 ms fade-in),
  * ends the file where the natural decay reaches the recording's noise
    floor, or at a register-dependent cap, with a cosine fade,
  * removes infrasonic rumble with a 20 Hz high-pass (the recordings carry 4-15 Hz
    room/mechanism energy; the lowest note used, D1, is 37 Hz and loses ~0.1 dB),
  * resamples 48 kHz -> 44.1 kHz and encodes stereo VBR MP3.
No tonal EQ, compression, normalisation or reverb is applied: velocity layers keep
their recorded level, so a soft layer is a genuinely soft hammer stroke.

usage: python3 -I prepare-samples.py SALAMANDER_DIR OUT_DIR
"""
import json, os, subprocess, sys
import numpy as np

SRC, OUT = sys.argv[1], sys.argv[2]
# Optional third argument: LAME VBR quality for the notes (default 2; the portal build uses 4 to fit the upload limit).
NOTE_Q = int(sys.argv[3]) if len(sys.argv) > 3 else 2
SR = 48000
NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
# Positions sampled by Salamander (minor thirds) that cover MIDI 26..97.
POSITIONS = list(range(27, 97, 3))  # D#1 .. C7
LAYERS = {2: 'pp', 5: 'p', 8: 'mp', 10: 'mf', 13: 'f'}


def name(midi):
    return NAMES[midi % 12] + str(midi // 12 - 1)


def retune_table():
    cents = {}
    with open(os.path.join(SRC, 'Data', 'tune_ret.txt')) as f:
        for line in f:
            p = line.split()
            if len(p) == 3 and p[1].startswith('$TUNE'):
                cents[int(p[1][5:])] = int(p[2])
    return cents


def region_index(midi):
    return (midi - 21) // 3 + 1


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype='<f4').reshape(-1, 2).copy()


def trim(x, cap_seconds, floor_db=-64.0):
    mono = np.abs(x).max(axis=1)
    peak = float(mono.max())
    if peak <= 0:
        raise ValueError('silent sample')
    onset = int(np.argmax(mono > peak * 10 ** (-40 / 20)))
    start = max(0, onset - int(0.002 * SR))
    y = x[start:]
    win = int(0.05 * SR)
    n = len(y) // win
    rms = np.sqrt((y[:n * win] ** 2).mean(axis=(1,)).reshape(n, win).mean(axis=1) + 1e-20)
    ref = rms.max()
    above = np.nonzero(20 * np.log10(rms / ref) > floor_db)[0]
    end = (int(above[-1]) + 1) * win if len(above) else len(y)
    capped = end > cap_seconds * SR
    end = min(end, int(cap_seconds * SR), len(y))
    y = y[:end].copy()
    fade_in = int(0.001 * SR)
    y[:fade_in] *= np.linspace(0, 1, fade_in)[:, None]
    fade = int(min(1.5 if capped else 0.4, 0.25 * end / SR) * SR)
    y[-fade:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, fade)))[:, None]
    tail_db = float(20 * np.log10(rms[min(n - 1, end // win - 1)] / ref)) if n else -99
    return y, {'onsetTrimmedMs': round(start / SR * 1000, 2), 'seconds': round(end / SR, 3),
               'capped': bool(capped), 'tailDb': round(tail_db, 1), 'peakDb': round(20 * np.log10(peak), 2)}


def encode(y, out, quality):
    pcm = np.clip(y, -1, 1).astype('<f4').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-',
                    '-af', 'highpass=f=20:p=2,highpass=f=20:p=2,aresample=44100:resampler=soxr:precision=28', '-c:a', 'libmp3lame', '-q:a', str(quality),
                    out], input=pcm, check=True)


def cap_for(midi):
    # Long enough for any pedalled bar at 40 BPM and for a final chord to die away.
    return 10.0 if midi < 48 else 8.0 if midi < 72 else 6.0


def main():
    os.makedirs(OUT, exist_ok=True)
    tune = retune_table()
    manifest = {'source': 'Salamander Grand Piano V3 (Yamaha C5), Alexander Holm, CC BY 3.0',
                'sampleRate': 44100, 'layers': [{'layer': k, 'name': v} for k, v in LAYERS.items()],
                'notes': [], 'resonance': [], 'hammer': [], 'pedal': []}
    for midi in POSITIONS:
        cents = tune.get(region_index(midi), 0)
        for layer in LAYERS:
            src = os.path.join(SRC, 'Samples', f'{name(midi)}v{layer}.flac')
            y, info = trim(decode(src), cap_for(midi))
            file = f'n{midi}-v{layer}.mp3'
            encode(y, os.path.join(OUT, file), NOTE_Q)
            manifest['notes'].append({'file': file, 'midi': midi, 'layer': layer, 'tuneCents': cents, **info})
        print('note', name(midi), flush=True)
    # Key-release string resonance (damper meeting the string), soft and loud sets.
    for midi in POSITIONS:
        if midi > 87:
            continue
        for kind in ('S', 'L'):
            src = os.path.join(SRC, 'Samples', f'harm{kind}{name(midi)}.flac')
            y, info = trim(decode(src), 4.0, -58)
            file = f'res{kind.lower()}{midi}.mp3'
            encode(y, os.path.join(OUT, file), 4)
            manifest['resonance'].append({'file': file, 'midi': midi, 'set': 'soft' if kind == 'S' else 'loud', **info})
    # Mechanical key-release noise, chromatic in the source; we keep one per sampled position.
    for midi in POSITIONS:
        y, info = trim(decode(os.path.join(SRC, 'Samples', f'rel{midi - 20}.flac')), 1.0, -50)
        file = f'key{midi}.mp3'
        encode(y, os.path.join(OUT, file), 5)
        manifest['hammer'].append({'file': file, 'midi': midi, **info})
    for kind, n in (('D', 1), ('D', 2), ('U', 1), ('U', 2)):
        y, info = trim(decode(os.path.join(SRC, 'Samples', f'pedal{kind}{n}.flac')), 3.0, -50)
        file = f'pedal-{"down" if kind == "D" else "up"}-{n}.mp3'
        encode(y, os.path.join(OUT, file), 5)
        manifest['pedal'].append({'file': file, 'kind': 'down' if kind == 'D' else 'up', **info})
    with open(os.path.join(OUT, 'manifest.json'), 'w') as f:
        json.dump(manifest, f, indent=1)


if __name__ == '__main__':
    main()
