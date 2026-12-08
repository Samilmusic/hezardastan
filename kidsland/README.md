# Kidzland bells (بلز)

The bells game is shown to admins as a preview from `public.academy_manager_previews` (slug `belland`),
loaded by `dist/bell-review.js` into a sandboxed iframe. That page is one self-contained HTML file.

- `belland.original.html`: the page as it was in the database before this change (kept to rebuild from and to roll back).
- `build-belland.mjs`: writes `belland.html` = original + glockenspiel samples + four song levels. Every edit is an
  exact one-match replacement, so the build fails loudly if the original changes.
- `audio/*.mp3`: VSCO 2 Community Edition, Percussion/Glock, medium velocity (CC0). Trimmed to 2 s, mono, peak -3 dB.
  The names are VSCO's; each file sounds two octaves higher (measured: 84.1, 91.1, 96.2, 103.2 MIDI). A key with written
  note m plays the nearest sample retuned to m+24, as a real glockenspiel sounds.
- `test-belland.mjs`: headless Chromium at 844×390. Checks sample decoding, every song (right keys score, wrong keys do
  not), the backing band being scheduled, and two old levels. Browser simulation only: no physical phone, and nobody
  listened to the audio.

Songs (ages 4–8; public-domain melodies, written in `build-belland.mjs` as note+beats with checked 4/4 bars):
نونِ داغ (Hot Cross Buns), بره کوچولو (Mary Had a Little Lamb), زنگوله‌ها (Jingle Bells), سرودِ شادی (Ode to Joy).
Notes fall onto their bells; a synthesized band (kick, clap, shaker, bass, chords) and a soft guide melody play under
them. To use a real recording instead, give the song `backing: '<absolute URL>'` and `backingOffset` (seconds to beat
one); the URL must allow cross-origin fetches, because the admin preview runs in a sandboxed iframe.

    node kidsland/build-belland.mjs && node kidsland/test-belland.mjs
