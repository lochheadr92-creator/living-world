# Learned personal preferences · rules 327

Stage One of the emotional development plan ([Gate A report](EMOTIONAL_DEVELOPMENT_GATE_A.md)). Built in the working tree on
`main` `ec615344`, uncommitted.

**Status: accepted with a dated limit change.** The 12-day check failed the critical-needs limit after the two permitted fix
cycles (a hard stop). Decision, Ryan, 19 December 2026 (option 3): accept the rules 327 rise in critical-need time (mostly cold,
+0.2 to +0.7 points of waking time over days 1 to 12, no deaths, population held) as a dated change to that limit. Later stages
are judged against the accepted rules 327 head for critical needs. At 36 days critical needs pass in all three worlds.

## What it does

- An outcome a person lived whose cause names an area becomes one appraisal record (`src/sim/rules_327.ts`). Sources: a mood
  thought written through `mood.ts think` (the 326 pride, company, caring and discovery lifts, songs, dances, stories, time
  alone, play, hunting, arguments, injuries), the first time a person finishes work in an area, finishing work with a friend
  seen working close by, and the person's own activity failing (a second failure within two days counts as a repeated
  disappointment). Selecting or starting an activity earns nothing. A plain finish adds only to fatigue.
- 19 areas: the 11 work skills plus company, time alone, play, music, stories, caring, exploring and hunting. Foods and leisure
  places are left out (eating is relief, and places belong to Stage Two). Music has no option to steer, so it is recorded only.
- Each record is credited to the preference once (`p.taste.credited.pref`, 32 ids). Records keep for a day (8 at most).
  `withoutAppraisal()` is the guard later stages use so recall cannot feed back.
- A preference runs from -100 to 100. One outcome moves it by at most 15, scaled by one trait (0.70 + 0.60 × trait) and by the
  room left. It fades 3% a day. Its pull on a choice is at most 6, at full size only after 4 credited outcomes.
- Fatigue: completions in a liked area within about a day cancel up to all of its pull, never the stored liking. Play and
  stories are exempt because `play.ts` and `leisure.ts` already limit repetition.
- The tilt runs after every hard filter, in `decision.ts rankLegal`. It does nothing when a need presses, danger is near, any
  of hunger, thirst or warmth drive is above 30, or the best option already serves a bodily need or feeds a fire. A positive
  pull never reaches a known target further than 14 tiles (`leisure.ts` stroll limit).
- Inspector lines: Enjoys, Dislikes, Developing interest, Recently had enough of. Each names the appraisal ids behind it.
- Lab arm `rich-no-327`. `p.taste` is absent below 327, in authored worlds and with the switch thrown.

## Evidence (VERIFIED unless marked)

- `tests/rules_327.test.ts`: 23 tests pass. `tests/v326_continuation.test.ts` was recorded before any 327 code and passes.
  `tsc` clean. The quick suite was not run before the stop.
- Rules 326 control worlds are hash-identical before and after the change.
- 12-day matched check, 3 seeds × control and 4 nudges, 326 and 327 in one batch (`C:\dev\lw_labs\stage1-20261219\r3`):
  travel, discretionary time, population, deaths, save size and runtime pass in every world. 8 to 19 of 32 to 37 people
  hold a preference of 20 or more either way. Preference-changed decisions executed: 14, 33 and 20 per run.
- Critical needs fail in all three worlds: meadow 2.72 against a limit of 2.56, river 2.12 against 2.01, forest 0.96 against
  0.87. The rise is almost all critical warmth (meadow 1.61 to 2.22, river 1.71 to 1.94, forest 0.49 to 0.65).

- 36 days, 3 seeds × control and 2 nudges (`C:\dev\lw_labs\stage1-20261219\d36`): critical needs pass everywhere (meadow
  3.89 against 4.09 at 326, river 2.13 against 2.04, forest 0.55 against 0.52). Travel, discretionary time, deaths (0), save
  size (at most 1.12x) and runtime pass. Forest population 47.0 against a limit of 48.2 (no deaths; fewer arrivals) is
  ambiguous and is being expanded with nudge:3 and nudge:4. Meadow and river populations ended higher than baseline.
  People with a preference of 20 or more either way: 31 to 37 of 46 to 59 people. Preference-changed decisions executed: 0.13 to 0.17 per person per day.
- Repetition test (36 days, rule fixed before reading the data, `scripts/repetition_check.mjs`): 105 people over 60% of
  discretionary starts in one area, all in company, all classified specialist (same concentration at 326, or under 10% of
  those starts changed by a preference). No preference-changed choice under a critical need. Dysfunctional repetition: 0. PASS.
- Quick suite: 4,274 of 4,277 passed. `rules_321.test.ts` pins `CURRENT_RULES_VERSION` and was updated to 327, as 326 did.
  `lab_experiment.test.ts` failed twice while the working tree changed during its run (the lab refuses a changed source),
  and passed when re-run alone (16 of 16 with `rules_321`). Classified: concurrent edits, not a regression.
- Pin `tests/v327_continuation.test.ts` recorded before any rules 328 code.

## Fix cycles

1. Discretionary time failed because the observer classified moments with preferences active. Reclassified with preferences
   off: discretionary time now passes (a measurement fix). In the same cycle the tilt was stopped when the best option is
   direct relief. Critical needs still failed.
2. The changed choices included company or caring beating `hearth_fuel` and fuel fetches. The tilt now also stops when the
   best option serves a bodily need or feeds a fire. Critical needs still failed, by less in meadow.

The cause of the remaining warmth rise is UNKNOWN. LIKELY candidates: a liked choice made while warmth is falling but not yet
pressing (drive at or below 30) keeps a person outdoors longer, or path divergence from changed choices that any similar
perturbation would show. A placebo arm would separate the two.
