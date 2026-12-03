# Avaye Hezardastan — brand film

A self-contained Remotion project that builds the academy's brand film. It lives in `film/` and
never touches the production site: the website is only *read* (its built `dist/` is served locally
and photographed).

| Deliverable | Composition | Format |
|---|---|---|
| Main film, 90 s | `Main` | 3840×2160, 60 fps, H.264 + AAC |
| Instagram Reel, 30 s | `Reel` | 1080×1920, 60 fps |
| Instagram Story, 15 s | `Story` | 1080×1920, 60 fps |
| Thumbnail | `Thumb` (frame 436) | 3840×2160 PNG/JPG |

The vertical cuts are separate compositions with their own layouts and their own score edits — they
are not crops of the 16:9 film.

## Run

```bash
cd film
npm install
npm run assets     # logo particles, fonts, instrument cut-outs, grain/fog textures
npm run capture    # photograph the website (local dist + demo data, see below)
npm run audio      # synthesise the score, stems and the per-frame analysis JSON
npm run studio     # Remotion Studio

node scripts/render.mjs preview   # 960×540 check copy
node scripts/render.mjs main      # 4K60 master   → out/avaye-hezardastan-film-4k60.mp4
node scripts/render.mjs reel      # → out/avaye-hezardastan-reel-1080x1920.mp4
node scripts/render.mjs story     # → out/avaye-hezardastan-story-1080x1920.mp4
node scripts/render.mjs thumb     # → out/avaye-hezardastan-thumbnail.png/.jpg
node scripts/frames.mjs Main 0.25 4 600,1500,2700   # contact sheet of chosen frames
```

Rendering uses headless Chromium with software GL (`swangle`), so it needs no GPU.

## How it is built

- `CUES.md` — the master cue sheet. One clock (60 BPM, 60 fps) shared by picture and score; every
  cut lands on a whole second.
- `src/scenes/` — six scenes of the main film plus `Vertical.tsx` (9:16 recompositions).
  Everything is a pure function of the frame number, so renders are deterministic.
- `src/three/` — procedural nightingale (feathered, spine-driven, custom GLSL), branch, song
  ribbons, `MorphCloud` particle morphs (bird ↔ logo ↔ interface panels), backdrop/fog/dust shaders.
- `src/ui/` — the real website screens placed in 3D (`World3D` shares one camera between WebGL and
  DOM), device frames, cursor, Persian taglines, film look (grain, vignette, haze).
- `capture/` — Playwright capture of the site into `public/captures/` with `manifest.json`.
- `audio/` — Python (numpy/scipy) score: `score.py` is the composition, `build.py` renders
  `public/audio/score_*.wav`, stems and `analysis_*.json` (envelopes + event times the picture
  reacts to).

## Demo environment and privacy

No production data appears anywhere in the film. `capture/lib/server.mjs` serves the repository's
built `dist/` locally and `capture/lib/mock.mjs` intercepts every Supabase request with the
fictional dataset in `capture/lib/demo-data.mjs` (invented names, classes, amounts, dates). No real
account, password, payment or student record is used or stored.

HezarAva answers shown in the film are produced by the site's own assistant code
(`supabase/functions/hezarava/core.mjs`) running on that demo data. Only capabilities that exist in
the source are shown: the visitor «کشف ساز» guide, a student's next class and tuition balance, a
teacher's session share and settlements, and management's ranged financial report.

## Honest limitations

- The nightingale is a procedural 3D model, stylised as a back-lit silhouette; it is not
  photographed or photoreal footage.
- The score is original and generated in code. Piano, violin and guitar use the CC BY 3.0
  FluidR3_GM samples already shipped with the site; ney, santoor, tar and the nightingale song are
  synthesised, not recordings of the real instruments.
- Screens are photographed from the local build with demo data rather than the live domain.

## Credits and licences

- Logo, wordmark, site design and teacher/art imagery: Avaye Hezardastan.
- Fonts: Vazirmatn, Noto Naskh Arabic (SIL OFL 1.1), as shipped with the site.
- Samples: FluidR3_GM via gleitz/midi-js-soundfonts, CC BY 3.0
  (`dist/air/samples/LICENSE-gleitz-midi-js-soundfonts.txt`).
- Instrument photographs (background removed, from the site's own asset set — full list in
  `public/instruments/credits.json`):

| Instrument | Author | Licence | Source |
|---|---|---|---|
| Piano | Steinway & Sons | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Steinway_%26_Sons_concert_grand_piano,_model_D-274,_manufactured_at_Steinway%27s_factory_in_Hamburg,_Germany.png |
| Violin | Just plain Bill | CC0 | https://commons.wikimedia.org/wiki/File:Violin_VL100.png |
| Tar | Sandika7 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Persian_Tar.jpg |
| Ney | Zimbricchio | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Persian_ney_with_6_holes.jpg |
| Santoor | allauddin | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:Santur.jpg |

- Remotion is free for individuals and small teams; larger companies need a Remotion company
  licence (https://remotion.dev/license).
