# نردبان نوا — self-directed music theory

Ten levels, fifty original Persian lessons, synchronized SVG notation and synthesized audio, public practice, authenticated checkpoints, level review, server-graded exams, optional placement, progress and downloadable internal badges/certificates. No camera, microphone, external AI, paid API, teacher approval or tuition/payment changes.

## Entry points
- Public: `theory.html` (all lessons and ungraded practice).
- Portal: `portal.html#theory`; a progress card also appears at the top of the student home.
- Other public pages link from their learning menu/footer; the short homepage contains a learning card.

## Completion and assessment
- Five lessons per level; each checkpoint draws one question from each of three question groups. Pass with 2/3 correct.
- Review: six questions, pass with at least 80% (5/6).
- Final: fifteen questions, one per lesson/group, pass with >=80% overall and >=70% in each group. Those five-item groups consequently require 4/5.
- Completion is checkpoint completion (30%), passed review (30%) and passed final (40%). It is not a fabricated skill score.
- Placement draws three questions per level. Only consecutive levels with all three correct unlock the next level. Placement does not issue a completion certificate.
- A user may learn without academy approval. Archived learners cannot create or access progress. Student status, class allocations and payment requirements are unaffected.
- Attempts have a 24-hour resume window. Draft answers are scoped to user+attempt in sessionStorage; durable completed progress and scores are on the server. Drafts do not transfer to another device. Audio failures are retryable; there is no forced auto-submit.

## Security
Only checked RPCs operate on private, RLS-enabled tables. Authenticated wrappers use security invoker; private security-definer implementations fix search_path and derive identity from auth.uid(). No client-provided score or user ID is trusted. Question answers/explanations are removed from start/resume responses and released only after final submission. Attempt snapshots prevent content edits from changing in-progress grading. Start and final submission are idempotent and transaction-locked per account. Another account cannot submit an attempt. There is a 40 starts/hour limit and one placement/day.

No unsupervised online exam can be guaranteed cheat-proof. The public GitHub source contains deterministic content templates; the goal is verified server grading and applied questions, not DRM or concealed educational facts. Official question variants are separate from the public practice pool. Standard retakes and practice can naturally improve performance.

## Curriculum and sound
Content is original Persian explanatory material. Western equal-tempered pitch, treble/bass reading, durations/rests, rhythm/meter, accidentals, intervals, scales, triads/sevenths and elementary tonal analysis. This is foundation-to-intermediate theory, not professional certification. Persian modal theory is not claimed as implemented.

Every question is deterministic, with a stored answer and explanation. Rhythm construction accepts any sequence of allowed durations that fills the requested gap. Tapping is ungraded because device latency affects timing. Teaching tones are original Web Audio triangle synthesis, not claims of sampled acoustic instruments. Existing HezarAva bird silhouette is reused.

## Rebuild / deploy
```
python scripts/theory/build-course.py
python scripts/theory/seed-course.py
node --test tests/theory/content.test.mjs tests/theory/database.test.cjs
node --test tests/theory/browser.test.cjs
```
Browser tests need Playwright + a real Chromium binary; set `THEORY_CHROME` when it is not `/usr/bin/chromium`. They use a local isolated PGlite database and never submit student attempts to production.

Apply `db/theory_learning.sql` once using Supabase migrations, then `db/theory_seed.sql`. All objects are new; no academy records are deleted, reset or seeded with demonstration students. No financial Notex awards are activated. Serve only `dist/`; do not expose `content/` or `db/` as web assets. Heavy content/modules load only when learning is opened. No new runtime packages.

## Deliberate limits
- No monetary Notex award or physical-plaque fulfillment is invented. Internal digital certificates are downloadable/printable, not accredited credentials or publicly verified identities.
- No instrument-specific performance grade is inferred from theory.
- Real iPhone/Android audio latency and accessibility need continued real-device checks. Educational content should receive an independent music-educator review before use as a high-stakes credential.
