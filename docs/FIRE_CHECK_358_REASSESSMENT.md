# Rules 358 · A cold person can check a remembered fire

**22 December follow-up.** [Repeated timings and storage measurements](OBSERVATION_SAVE_TIMING.md)
now separate the direct cost of this increment from cumulative growth.
The single batch below remains part of the record.

21 December 2026 · [Mechanic and original comparison](FIRE_CHECK_358.md) ·
[Current policy](DEVELOPMENT_POLICY.md#life-outcomes-and-regressions) ·
[Verified comparisons](file:///C:/dev/lw_labs/outcomes-358-20261221-1156Z/reassessment.json)

**Behaviour passes. The earlier mortality hold is lifted.** A critically
cold person with no better warmth option can check a fire they remember,
learn its state by looking and begin warming there. This happened in all
three settlements. The evidence shows no broken fire-check contract or
substantial unintended systemic regression attributable to this change.
How often the choice helps, and why exposure increased in River, remain open.

**Engineering is separate.** The direct comparison with 357 stayed within
both cost budgets. The cumulative Meadow save exceeded its budget. Timing
is a single batch. No decision to integrate follows from this reassessment.

## What happened when people checked

In 15 registered Rules 358 worlds through day 36, 122 checks led to 107
fresh sightings of a lit fire followed by warming work at that fire. Of
those 107, 56 finished, 50 were interrupted and one ended early. Warmth
rose during 104 activities, including interrupted ones. **53 of 122 starts
(43.4%) led to a completed warm-up with a gain.** Counting each distinct
history once gives 41 of 92 starts (44.6%). These fractions describe this
cohort. The gain includes travel and surrounding conditions.

The remaining 15 checks ended for danger (8) or a competing option (7).
None established that the fire was out. The [staged tests](../tests/fire_check_358.test.ts)
and [save checks](file:///C:/dev/lw_labs/review-358-20261221-1142Z/REVIEW.md)
cover an extinguished fire, the 45-tick fresh sight and the 80-tick retry
delay after a partial check in formats 4 and 5. The ordinary sample cannot
establish how frequently that path occurs.

In the [two staged lives](FIRE_CHECK_358.md#staged-evidence), Ulric's first
warm-up raised warmth from 6.755 to 20.655. Yusuf 8647 gained 0.379 on
approach before hunger interrupted him. Both were alive and critically
cold at the cutoffs. Changing rules for everyone in a staged world cannot
isolate the effect of one person's decision or establish later survival.

## What changed in the settlements

Each row pools all five original draws through day 36. Exposure means waking
person-ticks with warmth below 14. Rates are per 100 waking person-ticks.

| Settlement | Exposure ticks, 357 → 358 | Rate, 357 → 358 | Checks → work → completed warmer | Distinct histories with higher exposure rate |
|---|---:|---:|---:|---:|
| Meadow | 363,316 → 311,969 | 2.9922 → 2.5722 | 49 → 44 → 24 | 1 of 4 |
| River | 135,087 → 162,214 | 1.1413 → 1.3292 | 42 → 33 → 15 | 2 of 3 |
| Forest | 40,660 → 33,146 | 0.3872 → 0.3172 | 31 → 30 → 14 | 1 of 5 |

The pooled rate fell 6.71%. Meadow accounts for the overall reduction.
These 12 distinct histories share three starting settlements. Identical
daily hash sequences within a seed and version count once for sensitivity,
and all original draws remain in the main comparison.

**River remains the strongest adverse signal.** Combined critical needs
crossed the direct reference at both cutoffs and both draw counts. River
had 27,127 more cold ticks, or 8,589 more counting each history once.
Control contributed 9,269 and appeared three times. The other two
histories changed by +4,382 and −5,062 ticks. At the 22 distinct-history
check starts, no other generated warmth option had positive utility and
could run. The highest competing options involved rest or sleep (10),
water (6), food (5) and fetching a log (1). Removing an option from the
ranking cannot tell us how the rest of the day would have unfolded.

[Sana's trace](file:///C:/dev/lw_labs/review-358-20261221-1142Z/river-control-sana.json)
explains one apparent failure. Cold and rain outweighed the heat of a lit
fire within range. Her thermal target stayed at zero and warmth fell from
4.231 to 0.968 as the warm-up ran to completion. That history appears
three times. In distinct River histories, 1 of 10 completed warm-ups after
a check ended colder, compared with 192 of 753 other completions.
Different circumstances limit that comparison. The local explanation
does not account for the settlement-wide increase or establish a benefit.

## Deaths, population and repeated choices

| Version | Recorded deaths | After removing identical histories | Distinct seed and person pairs | Causes after removing repeats |
|---|---:|---:|---:|---|
| 357 | 4 | 3 | 3 | One exposure, two wolf attacks |
| 358 | 5 | 4 | 3 | Three old age, one recorded as injuries |

Felix's death at 77 repeats in identical Meadow histories. Bram died at
76 in two different Forest histories. In River, [Yusuf 8499](file:///C:/dev/lw_labs/review-358-20261221-1142Z/river-nudge3-yusuf.json)
took six wolf bites and subsequently lost his remaining health to the
zero-energy penalty. The register used its fallback label “injuries”.
He is a different person from the staged Yusuf. Nobody who died under
358 started a check in that history. Indirect effects remain possible.
These records establish neither a mortality benefit nor a causal defect.

Forest's mean day-36 population was 50 at 326, 49.4 at 357 and 48.4 at
358. Relative to 357 there were 0.8 fewer births, 0.4 more deaths and
0.2 more people from other net changes. All started at 28. The
[reconciliation](file:///C:/dev/lw_labs/outcomes-358-20261221-1156Z/population.json)
keeps arrival groups separate from people. The three-draw Forest travel
change crossed the two-standard-deviation indicator, while the five-draw
result stayed inside it. Some settlements showed greater concentration
in one activity. [Eight repetition reports](file:///C:/dev/lw_labs/outcomes-358-20261221-1156Z/secondary.log)
found zero cases meeting the failed-repetition indicator and zero
observed preference overrides of critical choices. Other causes of
repetition remain possible.

## Cost and scope

Meadow at day 36, relative to the indicated version. The programme budgets
remain +15% for save size and +10% for step time.

| Comparison | Save, 3 draws | Save, 5 draws | Time, 3 draws | Time, 5 draws |
|---|---:|---:|---:|---:|
| 357 over 326 | +14.31% | +14.90% | +10.29% | +9.97% |
| 358 over 357 | +3.01% | +0.81% | +1.00% | +0.44% |
| 358 over 326 | **+17.75%** | **+15.82%** | +11.39% | +10.45% |

The cumulative save overrun is real for these worlds. No new saved field
was added by 358. World trajectories and what gets saved can change.
The single timing batch cannot establish acceptance under an agreed protocol.
All direct 358 against 357 measurements were within budget at both cutoffs
and draw counts. The original patch depends on the local 357 tree and
[does not apply cleanly](file:///C:/dev/lw_labs/review-358-20261221-1142Z/patch-clean.log)
to committed main at `ec615344`. The separate 331 and 332–339 decisions stand.

## Evidence and reproduction

The [original registration](file:///C:/dev/lw_labs/fire-check-358-20261221-1019Z/measurement/docs/FIRE_CHECK_358.md)
predates the run. No new worlds, extra draws, tuning or removal experiment
were added. The [reassessment](file:///C:/dev/lw_labs/outcomes-358-20261221-1156Z/reassess.cjs)
verified 60 completion digests, 2,160 daily records and 120 saved endpoints.
All 12 regenerated reports matched their original per-seed measurements,
with 270 numerical comparisons checked against the old tables. They cover
days 12 and 36, the first three and all five draws, 358 against 357, and
each against 326 with 327 for cumulative critical needs. Both historical
death references remain visible at day 36. [Full review and original margins](file:///C:/dev/lw_labs/review-358-20261221-1142Z/REVIEW.md)
and [current reports](file:///C:/dev/lw_labs/outcomes-358-20261221-1156Z/) are local.

From the checkout, regenerate just the derived reports in the separate
evidence directory with these two commands. They read the original run.

```powershell
node C:/dev/lw_labs/outcomes-358-20261221-1156Z/reassess.cjs C:/dev/lw_labs/fire-check-358-20261221-1019Z C:/dev/lw_labs/review-358-20261221-1142Z
node C:/dev/lw_labs/outcomes-358-20261221-1156Z/secondary.cjs C:/dev/lw_labs/fire-check-358-20261221-1019Z
```
