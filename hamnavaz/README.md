# هم‌نواز — grand rebuild (branch `claude/hamnavaz-grand-rebuild`)

This is a standalone rebuild of the Hamnavaz accompaniment instrument. It lives in
`hamnavaz/` and does not touch `dist/`, the academy pages, authentication or the
student release. It is a candidate for review, not a release.

## Sound source: what it is and what it is not

- **Bank:** Salamander Grand Piano V3 by Alexander Holm, a Yamaha **C5**
  recorded at 48 kHz/24-bit with an AB pair of AKG C414s. The SFZ remap is by
  kinwie (github.com/sfzinstruments/SalamanderGrandPiano).
- **Licence:** Creative Commons Attribution 3.0. Web redistribution is allowed
  with attribution. The licence text is in `samples/LICENSE-Salamander-CC-BY-3.0.txt`
  and the source README in `samples/README-Salamander-source.md`. The app also
  shows the credit in the «سبک و صدا» tab.
- **It is not Keyscape LA Custom C7** and is not processed to imitate it. No
  Keyscape or Noire material was used or is included. Compared with the C7
  reference, the C5 is a smaller instrument: its bass is less massive, and its
  bloom is shorter.
- **No pedal-down samples exist in this bank.** The sustain pedal is modelled
  in four ways: the dampers are held, notes ring on their natural recorded
  decay, the bank's real string-resonance release samples are used, and the
  bank's recorded pedal mechanics play on the pedal. There is no sympathetic
  resonance of undamped strings, because there are no recordings of it.

### Layers used and processing (`tools/prepare-samples.py`)

- **Layers and positions:** five of the 16 velocity layers are used: v2 (pp),
  v5 (p), v8 (mp), v10 (mf) and v13 (f). Each is sampled at 24 positions,
  every minor third from D#1 to C7.
  - Playback shifts pitch by at most ±1 semitone.
  - Salamander's own retune table is applied.
- **Processing:** these are the only steps.
  - Onset trim to −40 dB with a 2 ms pre-roll.
  - A 20 Hz high-pass that removes 4–15 Hz rumble present in the recordings.
  - Resample to 44.1 kHz with soxr.
  - Encode as MP3 VBR q2.
  - Tails run until the signal falls below −64 dB, capped at 10/8/6 s by
    register with a cosine fade.
  - There is no EQ, compression, convolution or "sweetening".
- **Also included:** release string resonance in soft and loud sets, key-release
  noise, and pedal down/up noise.
- **Size:** 191 files, 13 MB.
- **Loading:** files are fetched up front, and only the note/layer pairs the
  current arrangement uses are decoded. This keeps an iPhone tab small; a full
  decode would be about 400 MB.

### Pedal states

Pedal has three states: off, half and on.

- **Off:** dampers fall on key-up. Damping times depend on register, and notes
  above MIDI 88 have no dampers.
- **Half:** dampers partially touch the strings, so damping takes longer than
  with the pedal off but notes still decay.
- **On:** notes ring until the pedal is lifted.
- **Pedal changes:** the pedal is lifted on each new harmony and re-pressed
  90 ms later (legato pedalling).

These are the differences measured on the A/B renders, as the difference
signal per bar:

| Comparison | Difference |
|---|---|
| on vs off | ≈ −14 dB |
| on vs half | ≈ −17 dB |
| half vs off | ≈ −21 dB |

## Accompaniment engine (`engine/`)

| File | Contents |
|---|---|
| `theory.mjs` | Chord parsing, key-based progressions and voice leading |
| `arranger.mjs` | Patterns |
| `player.mjs` | Look-ahead scheduler, shared with the offline renderer |
| `piano.mjs` | Sampler |
| `score.mjs` | Notation model |
| `midi.mjs` | Standard MIDI File (SMF) writer and reader |

There are five patterns, and each suggests settings that can then be changed
independently:

- **پاپ بالاد** (Iranian pop ballad): 4/4, 74 BPM.
- **پاپ ۶/۸**: 6/8, 104 BPM, counted in dotted quarters.
- **پاسخ به آواز** (sparse vocal response): 4/4, 68 BPM. It plays rolled
  chords and leaves space for the voice.
- **روان** (flowing 16ths): 4/4, 72 BPM.
- **ضرب** (pulse): 4/4, 80 BPM.

Tempo, meter and subdivision are separate controls. The meters are 4/4, 3/4,
2/4, 6/8 and 12/8; the subdivision can be auto, 8ths, 16ths or triplets.

When the same harmony repeats, the bars alternate between a **statement** and
an **answer**. The answer uses a different contour, register and ending. This
is deterministic, with no randomness: Am | Am always gives statement then
answer. Bass and inner voices use the soft layers, and the top line carries
the phrase.

## «تمرین با ساز» (practice panel, chords tab)

For students who play along on violin, guitar or Iranian instruments.

- **Section loop:** repeats only blocks X to Y. The blocks in the range are
  outlined in green.
- **Gradual speed-up:** starts at 50–90% of the dock tempo and climbs by 2–10
  BPM every 1–4 passes, up to the dock tempo, which stays the target. The panel
  shows the current tempo while playing.
- **Count-in:** one bar of metronome clicks before the first bar.

Settings are saved with the arrangement. Tests:

- `tests/engine.test.mjs` covers the bar range.
- `node tests/e2e-practice.mjs` checks, in Chromium, that only the range
  plays, the tempo climbs 100 → 110 → 120 → 130, and the settings survive a
  reload. At the last run, 10/10 passed.

## Practice assignments (academy portal only)

A teacher sends the arrangement they have open to one student or to all their
students. A student opens it from «📋 تمرین‌ها» and gets its chords, tempo,
style and practice settings in one tap. The earlier state can be restored with
undo, and a badge counts unopened assignments.

**Storage and access:**

- The data lives in `public.hamnavaz_assignments` (`db/hamnavaz_assignments.sql`).
- Row level security is on with no policies, and anon/authenticated have no
  grants. Only the `student-piano-looper` function reads or writes the table,
  using the service role.
- The function checks the caller's role on every request:
  - a teacher may send only to their own active students;
  - an admin may send to any active student;
  - a student sees only what was sent to their own active registrations, or to
    all of their teacher's students;
  - secretaries get nothing.
- `sanitizeArrangement` keeps only known fields with bounded values.

**Tests:**

- `node --test tests/function.test.mjs` runs the real function code against an
  in-memory fake of supabase-js. It covers the role gate, sending, listing,
  deleting and size limits.
- `node tests/e2e-assign.mjs` runs the teacher → student flow in Chromium with
  the portal call replaced. At the last run, 19/19 passed.
- Not tested here: a real portal login. Server logs are the check after
  release.

## «بخوان، همراهی کنم» (sing, I'll accompany)

The «🎤 بخوان» button in the chords panel opens a sheet. The user sings or hums
a phrase of 4–20 seconds, and the app proposes chords for it.

- **Privacy:** the microphone is open only while recording. The audio is
  analysed in the page (`engine/listen.mjs`); it is not stored or sent anywhere.
- **Pitch:** YIN on 1024-sample frames at half the device rate. A median filter
  and an octave-glitch fold clean the track. The singer's overall tuning offset
  is measured, corrected, and shown when it is 15 cents or more.
- **Key:** Krumhansl–Kessler profiles, with extra weight on the first and last
  notes. The key is marked «حدسی» when the top two candidates are close.
- **Tempo:** an eighth-note grid fitted to the note onsets (56–132 BPM), with a
  mild prior around 84.
- **Harmony:** one chord per bar, chosen by Viterbi over diatonic functions
  with weights for common pop moves. Three variants are offered:
  - **ساده:** i iv V7 VI, or I IV V vi.
  - **پاپ ایرانی:** adds III and VII, or ii and iii.
  - **رنگی:** the pop path with sevenths.
- **Without a microphone:** «فایل صدا» analyses a recording made elsewhere
  (for example Voice Memos), using its first 30 seconds. This also covers pages
  embedded in a frame that does not allow the microphone, such as the private preview.
- **Apply:** «بچین و پخش کن» replaces the chords (undo works), sets the tempo,
  and can put the sung melody on the staff with playback set to both.
- **Limits:**
  - one chord per bar;
  - simple meters only (a compound meter is switched to 4/4);
  - no modal or dastgah-specific harmony;
  - a quiet room is needed.

**Tests:**

- Unit tests (`tests/engine.test.mjs`) use a synthetic, deliberately flat voice
  (`tests/fixtures/voice.mjs`).
- `node tests/e2e-sing.mjs` feeds that voice to Chromium as a fake
  microphone. At the last run, 19/19 passed (including analysis of a recorded file when the microphone is refused).
- **Not tested:** a real human voice, and the microphone on a physical iPhone.
  On iOS, opening the microphone can briefly change the audio route; the app
  releases the microphone as soon as recording stops.

## Notation limits

These are the notation limits; the app shows them in the «نت‌نویسی» tab.

- **Staff:** one staff, treble clef, a single melodic line with no chords in
  the staff.
- **Range:** A3 to C6.
- **Durations:** whole, half, quarter, eighth and sixteenth, single dot, and
  rests.
- **Not supported:**
  - ties
  - tuplets
  - key signatures, so accidentals are written per note
  - lyrics
  - multiple voices
- **Bars:** the meter comes from the dock control. A note that overflows a bar
  is drawn and flagged, but it is not split.
- **MIDI:** export writes a tempo map and the time signature, plus the
  accompaniment track with sustain pedal (CC64) and a melody track. Compound
  meters store the tempo in quarter-note BPM (felt beat × 1.5).
- **MIDI on the private preview:** the claude.ai preview host does not allow
  `.mid` downloads, so there the file arrives inside a `.zip`. On a normal
  site it downloads as a plain `.mid`.

## A/B audio (`ab/`)

All files use Am | Am | F | E7 at 74 BPM and are level-matched to −20 LUFS
(EBU R128) with ffmpeg. The raw levels are in `ab/levels.json`.

- **Old vs new:**
  - `A-old-engine.mp3`: the old engine (studio bank, its own reverb and
    compressor, rendered by a verbatim copy of its voice code,
    `tools/old-engine.mjs`).
  - `B-new-grand.mp3`: the new engine.
  - `AB-old-then-new.mp3`: both, one after the other.
- **Pedal:**
  - `pedal-off.mp3`, `pedal-half.mp3` and `pedal-on.mp3`, one per state.
  - `pedal-off-then-on.mp3`: off then on, one after the other.
- **Styles:** `style-6-8-pop.mp3` and `style-vocal-response.mp3`.

To regenerate, run `node tools/render-ab.mjs`. It needs Playwright Chromium and
ffmpeg.

## Tests

Unit tests run with node. They cover the theory, arranger, statement/answer,
score editing, MIDI round-trip, zip and the listening engine. At the last run, 19/19 passed (including analysis of a recorded file when the microphone is refused).

```bash
node --test tests/engine.test.mjs
```

The end-to-end suite runs in Chromium. It covers six viewports, playback and
stop/restart, pedal states, six chords, drag and tap reorder (1→6 and 6→1),
undo, staff note entry, MIDI export and parsing, and persistence across
reload and rotation. At the last run, 62/62 passed.

```bash
node tests/e2e.mjs
```

**Not tested:**

- WebKit/Safari: it is not installed in the build container.
- A physical iPhone: none was available.

The mobile results come from Chromium device emulation only.

## Integration note

The academy's gated Hamnavaz page is served through an edge-function bundle
that is not in this repository. To adopt this rebuild, the static files in
`hamnavaz/` (excluding `tools/` and `tests/`) would replace that bundle's
instrument after approval. Nothing in the live academy has been changed.
