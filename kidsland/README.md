# Kidzland bells (بلز)

The bells game is shown to admins as a preview from `public.academy_manager_previews` (slug `belland`),
loaded by `dist/bell-review.js` into a sandboxed iframe. That page is one self-contained HTML file.

- `belland.original.html`: the page as it was in the database before this change (kept to rebuild from and to roll back).
- `build-belland.mjs`: writes `belland.html` = original + glockenspiel samples + three rhythm games. Every edit is an
  exact one-match replacement, so the build fails loudly if the original changes.
- `audio/*.mp3`: VSCO 2 Community Edition, Percussion/Glock, medium velocity (CC0). Trimmed to 2 s, mono, peak -3 dB.
  The names are VSCO's; each file sounds two octaves higher (measured: 84.1, 91.1, 96.2, 103.2 MIDI). A key with written
  note m plays the nearest sample retuned to m+24, as a real glockenspiel sounds.
- `test-belland.mjs`: headless Chromium at 844×390. Checks sample decoding, grading in every new game and two old
  levels, bars of 2/3/4 beats. Browser simulation only: no physical phone, and the audio was not listened to.

New levels: «تکرار کن» (listen to a one-bar rhythm, play it back on any bar), «قطار ضرب» (2/4, 3/4, 4/4: beat one on the
big bars, other beats on the small bars), «کارت ریتم» (read ta / ti-ti / ta-a / rest cards, any bar).
Strings for the new games are in `BZ_TXT` (fa and en); `localStorage['belland-lang']='en'` switches them.

    node kidsland/build-belland.mjs && node kidsland/test-belland.mjs
