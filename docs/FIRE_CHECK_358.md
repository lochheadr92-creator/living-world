# Checking a remembered fire · Rules 358

21 December 2026 · Local repair on the uncommitted Rules 357 tree at
`ec615344`. **The fire check passes its behavioural contract.** The
[reassessment](FIRE_CHECK_358_REASSESSMENT.md) supersedes the earlier
mortality hold. River exposure remains unexplained. Cumulative Meadow save
size exceeds budget and timing remains a single observation. The separate
331 hold and 332–339 candidate are unchanged. No integration decision.

## The gap

In the [Rules 356 traces](file:///C:/dev/lw_labs/review-diagnostics-20261221/README.md),
Ulric and Yusuf knew a fire's location but estimated it had gone out.
Neither had a home. With no action for critical warmth, ordinary choices
such as resting awake returned. The traces establish that missed opportunity.
They do not isolate the cause of either death.

## What the person can do

In rich worlds from 358, [optWarmth](../src/sim/options_survival.ts)
keeps one candidate from the fires it already classifies as out. The
original test for a lit fire remains `fuel - (tick - seen) * 0.85 > 60`.
Only critical warmth qualifies. The latest observation wins, then shortest
straight-line distance from the person, then lowest ID. No fire is revealed.

[Option collection](../src/sim/decision.ts) waits for clothing, shelter
and hearth work. Any positive warmth option with a maker excludes the
[check](../src/sim/fire_check.ts). A positive defence also excludes it
because the existing critical filter could otherwise discard defence.
Flight keeps its normal priority. The ranking and fallback are unchanged.
The inspector shows “Go and see if the fire is still lit”. The score uses
the existing lean-to fraction of the warmth drive (0.58), less the walking
penalty, multiplied by the usual night and weather factors. An expensive
walk can score too low. The label promises no heat.

The ordinary `warm` activity walks to a standing spot and can be interrupted
on the way. A sight on approach can bring “Warm up at the fire” into the
very next review, before the check itself reaches work. Only normal perception
updates the belief. A check that arrives lasts at most one perception cycle
(three work ticks). Without heat the normal first work tick ends partial.
Its existing `opt:fire_check:<id>` cooldown lasts 80 ticks. Generation honours
that key even if ranking would otherwise fall back to cooled options. A
direct sight of an out or barely burning fire counts as a check for one
review cycle (45 ticks), including where another nearby fire supplies heat.
A check already walking may finish. Need changes still come from the body
and its surroundings. No new saved data, transfers, heat source or random
draw. The lab removal arm is `rich-no-fire-check`.

## Staged evidence

[Contracts](../tests/fire_check_358.test.ts) cover real travel, live and
dead fires, the critical boundary, target ordering, other warmth, danger,
removal, legacy and authored worlds, observer purity, conservation and
continuation in formats 4 and 5. The [358 pin](../tests/v358_continuation.test.ts)
uses gen-2 at ticks 600 and 720. The 357 pin is unchanged. With two awake
companions the pre-existing critical filter can retain a social request
ahead of defence. Removing the check gave the same ranking. With sleeping
companions and no flight option, defence won.

[Evidence folder](file:///C:/dev/lw_labs/fire-check-358-20261221-1019Z/)
contains the frozen manifest, prefix checks, staged saves and activity
traces. The two forks use the diagnostic windows. Under 356, start Ulric
with a copy of winter meadow nudge 2 day 12 and Yusuf with fresh Normal
river, arrivals on, one RNG nudge. Match day hashes through 31 and 9
respectively. At the boundary, change only the in-memory rules stamp to
358. Load the stamped save separately and restore 356 on that copy.
Require the original hash and every format 4 byte before continuing the
358 world. No changes to the original inputs. Each fork changes rules
for everyone, so later differences can have several causes.

| Staged life | Matched days at 356 | Critical starts at 358 | Observed result |
|---|---|---|---|
| [Ulric 33772](file:///C:/dev/lw_labs/fire-check-358-20261221-1019Z/ulric/candidate/summary.json) | 12–31, 20/20 | Two checks, five warm-ups, one food request | Checked fire 993 at 76184 and 78484. First warm-up went from 6.755 to 20.655. Alive at 81600 with health 80.295 and warmth 7.824. |
| [Yusuf 8647](file:///C:/dev/lw_labs/fire-check-358-20261221-1019Z/yusuf/candidate/summary.json) | 1–9, 9/9 | Three checks, flight, fruit picking, eating carried food, one warm-up and a store meal attempt | Saw 1102 again at 24218. Entered heat range at 24269. Warmth rose from 5.615 to 5.994 before hunger interrupted travel at 24285. No seated warming work. Alive at 24300 with health 7.973 and warmth 6.255. |

Both were still critically cold at the cutoff. Survival beyond those ticks
and the contribution of the check alone are unknown.

## Ordinary comparison registered before launch

The original protocol follows. Its two death references and other life
outcome limits are now investigation signals under
[Ryan's 21 December decision](DEVELOPMENT_POLICY.md#life-outcomes-and-regressions).
The [frozen text](file:///C:/dev/lw_labs/fire-check-358-20261221-1019Z/measurement/docs/FIRE_CHECK_358.md)
and the resulting observations are unchanged.

Run **one batch only**. Normal rich worlds, immigration on, at rules
**326, 327, 357 and 358**, using **meadow, river and forest**, each with
control and tick-zero nudges 1, 2, 3 and 4. Run **36 days** per draw
(60 worlds, 2,160 world-days). Keep every draw, including duplicates.
Stop there. No extra sampling after seeing results and no retuning.
Use a frozen copy and the detached Windows launcher.

```
node scripts/lab.mjs --emotional 326,327,357,358 --days 36 --out C:/dev/lw_labs/fire-check-358-20261221-1019Z/ordinary --runner bundle --trace off
```

Apply the [existing limits](LIFE_PHASES.md#verification-contract) at
days 12 and 36 to control plus the first two nudges and to all five draws
per seed. Compare with 357 directly and cumulatively with 326, using 327
for cumulative critical exposure. Retain both the checker's no-increase
death comparison and the written day-36 one-standard-deviation allowance.
Keep travel and concentration indicators separate. Reconcile causes
against the terminal register. Report both raw deaths and distinct
histories, grouping identical daily hash sequences within seed and version.
Report critical warmth as waking ticks below threshold and per 100 waking
ticks. Follow check starts through fresh sight, ordinary warm starts,
actual warming work, warmth change, interruptions and unresolved ends.
The lab observer records activity boundaries across days. Count a handoff
only for a matching person and fire. A check starting or a warm activity
starting alone cannot demonstrate a completed warming spell.

Report step-time ratios as **single batch, not an acceptance verdict**.
Ryan has not set the timing protocol. This cohort includes no additional
ablation or independent replication. All misses remain visible.
