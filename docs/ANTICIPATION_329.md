# Looking forward to a gathering · rules 329

## Source and intended behaviour

19 December 2026. Stage Three of [the Gate A plan](EMOTIONAL_DEVELOPMENT_GATE_A.md).
The existing [rules 324 record](PLAN_GATHERING_KNOWLEDGE_324.md) identifies the event, place,
time and route. A person can expect to join a gathering they organised, saw, heard about or were
invited to. The inspector names the source. A nearby, already legal attendance option can win a
close decision. The normal journey, physical admission, encounters and market transactions still
have to happen. Merely setting out earns nothing. No new belief type is needed.

The second source is a personal hope in `life.ts`. The stored progress of a hope can include
information the person has never observed. In particular the respect calculation counts other
people's private opinions and the stock calculation reads live stores. Neither provides a credible
source for anticipation. Use personally known progress only. No change to the old goal calculation.

## What changes

- Up to four expectations, with gatherings ordered by opening time ahead of a hope.
  The saved key identifies the gathering or the person's own hope. No anticipation creates an appraisal.
- Children can notice an event. The existing attendance action is unavailable to a child, so
  seeing it does not create an expectation, lift or disappointment about joining.
- The person can look ahead one day. A near hope requires 80 percent progress. For a home,
  that requires their own record of a solid home with condition from 48 up to, but excluding,
  60. A typical family or trade hope jumps over this band. The revised hope of lasting company
  can pass through it. There is no generic anticipation of a visit, trip or project.
- Only the first new expectation can produce a fun thought. Its base is 2, scaled by sociability
  or diligence under the rules 326 ceilings, for up to 90 ticks with a 90-tick cooldown.
  A continuing expectation does not renew the thought. No new action or waiting rule.
  A gathering within the existing stroll distance gets at most two points after the survival checks.
  The pull also yields to a leading care or fulfilment obligation.
- Physical admission ends the expectation, even when the person leaves before closing.
  A person's admission is recorded in the existing attendance list. Only their own admission
  bit is read back. Losing the source removes the line and score immediately. The staggered
  review clears stale data within 60 ticks. There is no cancellation message in rules 324.
  An expectation held at least 60 ticks that ends with a recorded absence can disappoint once
  (−2 for a quarter day). Missing records settle silently. Invitations, hopes, arrival and
  disappointment do not feed the preference or memory consumers.

## Verification on 19 December 2026

**VERIFIED** Five staged regressions first failed. The old code could anticipate again after
admission, use future knowledge, retain a lift beyond closing, infer an expectation from
other people's opinions or unobserved stores, and accept invalid saved records. The staged
home test now requires an observed condition and shows that an unseen change does nothing.
`tests/rules_329.test.ts`, `tests/anticipation_lifecycle.test.ts` and the rules 328 continuation
passed 18 tests. The quick suite passed 4,308 tests in 478 files in 169.49 seconds.

**VERIFIED** In the river control the harvest feast numbered 5244 illustrates the difference
between deciding to go and getting there. At tick 10,343 Petra, who saw it, had gathering
from source 1164 first without the anticipation pull. With it, attending ranked first and
she set out. Zia, who was told, switched from building at tick 10,570. Otto switched from
making a toy at 10,616. All three were admitted. At 10,716 Alma also set out after a change
in ranking and did not get in. These are pre-tick comparisons on the same legal candidates
checked against the actual activity key and attendance record. The alternative action was
never executed in this comparison.

### Why the first report was insufficient

**VERIFIED** The first 30 cells in `C:/dev/lw_labs/codex-20261219-1056/pair329` failed
the death limit. The first report missed both deaths, as did the next report after the child repair. There were 296 admissions and 2,011 absences among resolved expectations.
A river control replay reproduced all 12 daily hashes. Of 168 absences, 49 were children.
Ivo saw the harvest feast at tick 10,481. He could never take the attendance action. The
new child regression reproduced the mismatch before the eligibility check. Earlier figures
remain in that directory for comparison. The child test, lab removal check, resume check,
other staged cases and the 328 pin passed 21 tests after repair.

**VERIFIED** The initial ordinary river browser check at tick 10,288 showed Emre's line
“Looking forward to the harvest feast (Alma told me).” under More details, full view,
Household and experience. The entire line fit the 456-pixel column. The first attempt
had left More details closed. The evidence is `inspect-329.png` in the same lab parent.
A separate mobile check at 390 × 844 showed Jonas (1032, meadow, tick 10273) had seen
the harvest feast. His full anticipation line fit the 274-pixel column in
`inspect-329-mobile.png`.

## Matched result after the child repair

**VERIFIED** `node scripts/lab.mjs --emotional 326,329 --days 12 --out <fresh-directory>`
produced 30 cells in `C:/dev/lw_labs/codex-20261219-1056/pair329b`. Normal rich worlds,
28 founders, arrivals on, control plus nudges 1–4. Every daily resource check passed and
all 180 baseline hashes matched. **The death limit failed at three and five draws.**
The old observer checked the living list after removals. The registry records Yusuf in river
nudge 1 at tick 23713 from exposure and in nudge 3 at 21626 from hunger. These are separate
worlds. The original report and the one after the child repair missed the same two deaths.
The corrected mean in river was 0.333 over three draws and 0.4 over five against zero.
The other limits passed. The table gives expanded means with bounds in parentheses.
Critical exposure uses 327, all other bounds use 326. No +2 SD travel trigger.
See [survival and attribution](EMOTIONAL_DEVELOPMENT_RESULTS.md#survival) for the investigation.

| Seed | Travel % ≤ | Discretionary % ≥ | Critical % ≤ | Alive ≥ | Runtime ratio ≤ 1.10 | Save ratio ≤ 1.15 |
|---|---:|---:|---:|---:|---:|---:|
| meadow | 37.825 (39.744) | 41.147 (39.832) | 2.546 (3.230) | 34.8 (31.4) | 1.059 | 1.082 |
| river | 40.188 (43.263) | 48.942 (45.227) | 1.766 (2.455) | 37.6 (36.8) | 0.965 | 1.004 |
| forest | 37.921 (40.117) | 49.720 (47.373) | 0.743 (1.298) | 32.0 (31.0) | 1.019 | 1.031 |

**VERIFIED** Across 15 ordinary worlds there were 73 predicted first-choice changes from
adding anticipation after taste and memory. In 57 the predicted activity started and 43
ended successfully. These figures count free decisions only. All resolved gathering expectations
include 296 admissions and 1,367 absences. There were 1,343 disappointment thoughts. Replaying
river control without the observer reproduced the 12 hashes. Child absences fell from 49 to
zero. Of the other 119 absences, 112 had no observed attempt. An expectation is weak evidence
of future attendance. The changes in Petra, Zia, Otto and Alma's decisions above recurred.

**VERIFIED** Meadow concentration triggered investigation at 10.2 people versus 9.2. All
132 concentrated person-runs across the three seeds were social. At most 1.7 percent of a
person's starts in the dominant area were linked to a preference flip. None changed under a
critical need. Tessa in meadow control had 16 failures in 27 recorded social endings,
including activities outside free decisions. None of her 18 concentrated starts was linked
to a preference flip. **LIKELY** specialisation under the existing repetition screen.
**UNKNOWN** whether all her failed attempts were individually reasonable.

**VERIFIED** Mean mood moved from −4.450 to −4.711 in meadow, −1.169 to −0.354 in river
and −2.219 to −2.228 in forest. The narrow leisure label share fell from 3.038 to 2.790
percent in forest. No simultaneous displacement by stored memory or anticipation lifts
was detected on the same thought lists. This cannot detect refused admissions.
`stage-329-5_check.md` and its JSON contain deviations and preference spread by area.
`329-12-5-accounting.json` gives raw, effective and clipped amounts by source.
`v329-details-5.json` contains the arrival and repetition records.

**VERIFIED** A separate lab regression reproduced that `rich-no-327` also suppressed memory
formation. The removal now leaves shared appraisal records available from 328 while withholding
preference credit and tilt. The explicit whole-source switch retains its original semantics.
The nine-file focused check passed 62 tests including all four continuation pins 326–329.
The quick suite passed 4,312 tests across 479 files in 186.72 seconds. The TypeScript
check emitted no diagnostics after the lifecycle test switched to the knowledge accessor.
**UNKNOWN** broader reliability, benefit and Ryan's acceptance.
