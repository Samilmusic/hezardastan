# Avaye Hezardastan brand film — soundtrack credits

Original score and sound design, rendered entirely by code in this folder
(`python3 film/audio/build.py`, deterministic, fixed random seeds). No narration, no vocals,
no third-party recordings other than the instrument note samples listed below.

## Synthesised from scratch (numpy/scipy, no samples)

| Element | Method |
|---|---|
| Nightingale (distant + close song, flourish, signature chirp) | pure sine "syllables" with fast FM sweeps, repeated-note crescendos, 22–40 Hz trills/rattles, weak 2nd/3rd harmonics, random jitter |
| Ney | additive harmonics on a continuous pitch curve (scoops, falls, delayed vibrato, koron passing tone) + pitch-following breath noise + air stream + attack "chiff"/octave crack |
| Santoor | Karplus-Strong strings, triple detuned course, hammer tick, sympathetic octave, tremolo (riz) |
| Tar / setar | Karplus-Strong double course, mezrab pick noise, body EQ, riz (layered with the nylon-guitar sample, see below) |
| Pads, sub pulse, heartbeat, electronic pulse, glass FM plucks | detuned saws, filtered noise, sine/FM synthesis |
| Drums, tombak-style percussion, air hats, deep soft impacts | sine sweeps + filtered noise |
| Risers, whooshes, reversed swells, shimmer, wing flutter, night air, UI clicks, message blips | filtered noise, granular santoor grains, reversed convolution reverb |
| Reverbs | convolution with synthesised exponentially-decaying filtered-noise impulse responses |

## Sample based — FluidR3_GM (CC BY 3.0)

Piano, solo violin and string ensemble/ostinato, electric piano, and the nylon-guitar layer under the tar
are played by a small sampler (`sampler.py`) from single-note recordings shipped in
`dist/air/samples/{acoustic_grand_piano,violin,electric_piano_1,acoustic_guitar_nylon}/`.
The samples were pitch-shifted, enveloped, layered and processed (i.e. modified).

Attribution (required by the licence):

> Instrument samples from the **FluidR3_GM** SoundFont by Frank Wen, rendered to individual notes by
> Benjamin Gleitzman in **gleitz/midi-js-soundfonts** (https://github.com/gleitz/midi-js-soundfonts,
> https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/), licensed under
> **Creative Commons Attribution 3.0** (https://creativecommons.org/licenses/by/3.0/). Changes were made.

See also `dist/air/samples/LICENSE-gleitz-midi-js-soundfonts.txt` and `dist/audio/CREDITS.txt`.

## Composition

Original music written for this film. Key centre D, 60 BPM; Esfahan-like D harmonic minor resolving to D major.
Sonic signature: A4 – D5 – F#5 – A5 (ney + piano) closed by one nightingale chirp.

## Files

- `build.py` — one-command rebuild of all mixes, stems and analysis JSON into `film/public/audio/`
- `score.py` — the three arrangements (MAIN 90 s, REEL 30 s, STORY 15 s)
- `instruments.py`, `sampler.py`, `dsp.py`, `mixer.py` — instruments, sampler, DSP/reverb, mixing/mastering/analysis
- `qc.py`, `check_sync.py` — loudness / true-peak / section QC helpers
