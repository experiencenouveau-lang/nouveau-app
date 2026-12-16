# Director pass (council review 7, Level 2)

Owner approved 16 Dec 2026, Claude Pro route only (no paid API). Rules from the intake
(`council/intake/2026-12-16-read-aloud-level-2-approved.md`):

- Only a **lawfully bought** EPUB, in the owner's Drive as "Baba Segi EPUB (Nouveau Level 2)". Never a Z-Library or other
  unlicensed copy. If the copy has DRM, do not strip it; Level 2 waits or is dropped for that book.
- The EPUB and the worksheet never go into any repo or anywhere else, and are deleted once the marks are made.
- What is committed is the marks file only: sentence fingerprints (12 hex characters), speaker ids, emotion and strength.

## Steps
1. Open the app locally (`npm run dev`), import the EPUB, open Listen, and in the console run
   `copy(JSON.stringify(__nvTts.worksheet()))`. Save it as `scripts/director/work/worksheet.json` (git-ignored).
2. The pass (inside Claude Pro) adds to each row: `sp` (`n` for narrator or a speaker id), `em` (neutral, joy, anger, sad,
   fear, surprise, tender, tense) and `st` (1 to 3); and a `speakers` list (`id`, optional `label` of at most 40
   characters, `g`, `p`), plus `book` and `edition`.
3. Folake checks a sample of at least 50 speaker and emotion marks across the book for accuracy.
4. `node scripts/director/make-marks.ts scripts/director/work/worksheet.json src/data/marks/<slug>.json` (slug: `marksSlug` in
   `src/data/marks/index.ts`). The script refuses to write anything that isn't marks.
5. Thani confirms the committed file holds only marks and hashes; then delete `scripts/director/work/` and the EPUB.
6. Release as Level 1: tester copy first; members only after the real-iPhone lock-screen check.
