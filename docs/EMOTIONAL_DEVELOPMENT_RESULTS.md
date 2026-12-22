# Emotional development in ordinary worlds

> Historical results. The [21 December 331 reassessment](RULES_331_339_REASSESSMENT.md) applies [Ryan's decision](DEVELOPMENT_POLICY.md#life-outcomes-and-regressions). The behavioural contract passes. The earlier outcome hold is superseded. Timing varies across batches and integration remains separate.

**VERIFIED · HOLD, 20 December 2026** The [final comparison](#final-comparison)
missed the meadow runtime limit at 12 days. At 36 days it missed the meadow
survival and critical exposure limits and the forest population minimum.
Seven deaths occurred in five meadow draws, including one death repeated
in identical draws. Forest admitted the same number
of parties but fewer people. In [two separate replays](#did-the-new-choices-affect-survival),
a single changed decision left both Kai and Lia alive through day 36. The intact short run had
no deaths. A separate [save defect](ADAPTATION_331.md#a-welcome-completed-after-the-arrival-record-cleared)
was corrected. **UNKNOWN** Ryan's acceptance beyond the dated rules 327 decision.
The selection rule predates both comparisons. The first result remains for comparison.

## Selection fixed before the final comparison on 19 December 2026

Use all living people at day 36 in the three unchanged controls. The matched nudges supply
limits and independent repetitions. They never substitute for someone in this sample.

1. Select the three greatest reversals of founding work taste. For each person use the greater
   of zero, the negative of the learned value for what they initially liked, and the learned
   value for what they initially disliked. A missing value is zero. Use the reported values at
   one decimal place. Break ties in meadow, river, forest order, then by ascending person id.
2. Sort everyone left by the same seed and id order. Select three without replacement.
   Start at 20261219. For each draw take the low 32 bits of `1664525 × state + 1013904223`
   as the new unsigned state. Use the integer part of `state × remaining count / 2^32` as
   a zero-based index, then remove that person.
3. For each selected person show the earliest successful later action linked to a preference
   or memory change, or the first linked start if none succeeded. Show missing links as missing.
   Report the full census separately and retain every failed or interrupted outcome.

A change in ranking requires the exact same set of legal choices at the moment before setup.
The trace removes one influence, re-ranks copies and keeps the first three alternatives each way.
For a preference link it also removes just the implicated area on a copy and requires a different
winner. The area's supporting appraisal ids must predate the choice. A memory link uses the
person-specific credits behind the competing targets. These tests isolate current influences.
They do not rewind the life that produced the candidates. The six histories use
only observed starts. Separate [survival replays](#did-the-new-choices-affect-survival)
also executed alternative choices.

A matching start requires the selected option key on an actual activity in the same tick.
Completion requires the successful ending of that activity id. The normal comparison times
exclude the separate diagnostic runs. Every diagnostic day must reproduce the corresponding
world hash, and the final save must match byte for byte.

## How to read the comparison

**VERIFIED** The comparison uses the uncommitted integration checkout of 19 December
2026 at `ec615344`. Gate A fixed 28 founders, natural terrain, Normal conditions,
arrivals enabled and integrated dynamics. The first comparison in each seed uses
the control and two nudges of one and two draws at tick zero. The expanded comparison adds
three and four extra draws. A nudge may converge on the control. A draw counts
towards its registered mean even if it repeats another draw. This is a sensitivity
check. The draws do not establish statistical independence.

**VERIFIED** The reference for critical exposure is 327, per Ryan's 19 December
[decision](EMOTIONAL_DEVELOPMENT_GATE_A.md). Every other limit uses 326. The limit
for travel and discretionary time uses the larger of 5% of the reference and one
sample standard deviation. Critical exposure allows the larger of 10% and one
standard deviation. Population allows the larger of one person and one standard
deviation. The 12-day death reference is zero. See [survival](#survival) for the nonzero
36-day reference. Step time per day and terminal save bytes may
rise by at most 10% and 15% respectively. These are cumulative limits measured
separately in each seed. The timing comparisons use the same batch for each pair.

**VERIFIED** The Gate A observer measures waking time except for sleep, which uses
all person-ticks. Travel takes precedence over every other waking activity. The
discretionary measure includes activity and travel after a free choice that the
observer classified as an opportunity just before the tick, including work and
social choices. It keeps that classification even when another option starts. The narrow leisure label count
uses wandering, time alone, playing and singing only. Critical exposure sums
hunger, thirst, cold, exhaustion and danger shares. The same tick can contribute
to several. Mean mood is descriptive. The source table records raw and effective
thought points per waking tick and the fraction clipped. It measures competition
between stored thoughts under the existing 326 limits. It cannot recover a thought
that was refused before entering the list.

**VERIFIED** The fast observer estimates opportunities before each tick and checks
the predicted winner against the activity actually started. Estimates can miss a
change in perception or an interruption inside the tick. The separate decision
trace compares legal rankings at launch and follows the actual activity id.
Only that trace supplies the individual histories and exact changed decisions.
Its extra work is excluded from timing. A direct effect on rank can coexist
with an indirect effect on mood or on what happened earlier in the same life.

## First comparison before the memory and duty corrections

**VERIFIED · HOLD** The [12-day comparison at 331](ADAPTATION_331.md#ordinary-worlds-after-both-corrections)
met its numerical limits. At 36 days, forest fell below the population minimum and river
exceeded the death limit. Meadow also failed the stricter death check in the reporting
script. The earlier 12-day reports at 329 and 330 missed two deaths apiece.
No switch, population setting, need threshold, seed or reference limit changed in response.

**VERIFIED** The local evidence root is `C:/dev/lw_labs/codex-20261219-1056/`. The
timed runs are `pair331c` for 12 days and `final36` for 36. The latter contains 45 worlds,
15 each at 326, 327 and 331. All 180 day hashes and sizes and 15 day-12 saves at 331
reproduced the short comparison. At 326 and 327, 396 daily hashes and sizes and
11 terminal saves per version matched the earlier 36-day evidence. The other four draws
per version supplied new measurements. `stage-331-3_check.md` and `stage-331-5_check.md`
give the two registered comparisons in each folder. `comparison-36-5.md` includes sample
standard deviations for the activity and mood measures below.

## Thirty-six days in the first comparison

**VERIFIED** Five equally weighted draws per seed. Each cell below gives the reference
mean → 331 mean, followed by the limit in parentheses. Time shares are percentages.

| Measure | Meadow | River | Forest |
|---|---:|---:|---:|
| Travel ≤ | 43.159 → 43.392 (45.316) | 46.953 → 46.282 (49.301) | 45.332 → 44.695 (47.599) |
| Discretionary time ≥ | 43.258 → 42.218 (41.095) | 48.245 → 48.392 (45.833) | 49.434 → 50.033 (46.962) |
| Critical exposure ≤, from 327 | 3.924 → 4.344 (4.403) | 2.291 → 2.199 (2.670) | 0.702 → 0.642 (0.935) |
| People alive ≥ | 54.2 → 57.2 (53.2) | 53.6 → 60.0 (52.258) | **50.0 → 46.8 (48.775)** |
| Deaths per world | **0.2 → 0.4** | **0 → 0.2** | 0 → 0 |
| Step seconds per day ≤ 1.10× | 17.918 → 19.285 (1.076×) | 19.903 → 20.054 (1.008×) | 16.454 → 15.996 (0.972×) |
| Terminal MB ≤ 1.15× | 9.228 → 10.443 (1.132×) | 10.721 → 11.757 (1.097×) | 8.534 → 8.238 (0.965×) |
| Concentrated people, investigate any increase | **12.6 → 13.0** | **12.0 → 16.6** | 10.4 → 9.2 |

**VERIFIED** In the first three draws forest ended at 45.667 against 48.179 and had
0.651% critical exposure against 0.608%. Meadow had 0.333 deaths per run against zero.
Meadow travel rose 0.484 points, over the two-SD investigation threshold of 0.329.
Adding the other draws brought travel to +0.234 against 0.341 and reversed the forest
critical verdict. The forest population shortfall persisted. Meadow's expanded critical
share came within 0.059 points of the ceiling. Against the original 326 shares of
4.454%, 2.094% and 0.612%, only meadow improved. Relative to 327, meadow deteriorated.

**VERIFIED** The terminal saves at each version comprised four distinct meadow worlds,
three river and five forest. In meadow nudges 2 and 4 matched. In river the control and
nudges 2 and 4 matched. Giving each distinct save equal weight still leaves fewer people
in forest and more deaths in meadow and river. See `final36/sensitivity-36-5.md`.
This check changes no acceptance limit. The approved expansions are small samples.

### An ordinary day's mix

**VERIFIED** The same five draws, 326 → 331. The mood percentiles come from rounded
waking observations within each world. The table averages those percentiles.

| Measure | Meadow | River | Forest |
|---|---:|---:|---:|
| Mean mood | −2.986 → −3.179 | −0.568 → −0.009 | 0.159 → 0.153 |
| Mood 10th percentile | −20.6 → −20.8 | −13.4 → −13.2 | −11.8 → −12.0 |
| Median mood | −1.4 → −1.8 | −0.2 → 0.2 | 0.4 → 0.6 |
| Mood 90th percentile | 12.2 → 12.0 | 11.8 → 12.8 | 12.8 → 12.6 |
| Narrow leisure % | 2.867 → 2.617 | 3.253 → 3.402 | 3.370 → 3.150 |
| Social % | 18.304 → 19.133 | 20.319 → 22.232 | 21.243 → 21.194 |
| Work % | 15.336 → 14.381 | 15.828 → 14.609 | 17.143 → 17.374 |
| Rest % | 8.652 → 7.646 | 5.392 → 5.563 | 4.730 → 5.122 |
| Sleep % | 32.176 → 31.945 | 34.194 → 34.637 | 34.335 → 34.285 |

**VERIFIED** Social time rose 1.913 points in river and 0.829 in meadow, alongside
less productive work. Forest lost leisure despite gaining discretionary time. River alone
showed a rise in average mood. **UNKNOWN** Whether these tradeoffs improve ordinary life
over other seeds or seasons.

### Mood sources and clipping

**VERIFIED** `final36/mood-sources-36-5.csv` gives each source's raw and allocated
points per waking tick, clipped fraction and simultaneous displacement, separately for
every seed and version. There are 1,757 rows. New contributions at 331 are below, rounded
to five places. A single figure means that the raw and allocated means were equal.

| Source | Meadow | River | Forest |
|---|---:|---:|---:|
| Positive memory of company | 0.03656 | 0.04424 → 0.04423 | 0.03755 → 0.03752 |
| Other positive memory | 0.09353 | 0.10701 | 0.11083 |
| Sore memory | −0.05261 | −0.05887 | −0.05793 |
| Anticipation | 0.02131 | 0.02340 | 0.02047 |
| Missed gathering | −0.08429 | −0.08223 | −0.07284 |

**VERIFIED** The shared ceilings clipped 0.0105% of the new positive memory of company
in river and 0.0650% in forest. In forest the same 326 allocator, with the new positive
thoughts omitted and the remaining thoughts in the same order, gave 86.216 more total
point-ticks to company in nudge 2 and 37.490 more to feeling valued in nudge 3.
These are totals over observations. Neither is an individual mood level. This calculation
cannot detect earlier refused thoughts, different events or everything a changed choice
displaced later.

## Survival

**VERIFIED** The old observer searched the living list after `killPerson` had removed the
dead. The new daily count follows the append-only death register. Both report scripts
reconcile the daily counts and causes against the terminal save. Older rows with missing
counts use that register. A contradictory count fails the report. `registry-matched.md`
covers 431 retained save files, including overlapping day-12 and day-36 observations.
The original affected reports are retained under `superseded-death-counts` in each
relevant lab folder. The same two river deaths recur before and after the child eligibility
repair at 329. They count once in the revised 329 comparison.

**VERIFIED** The 12-day death reference was zero. Two deaths in river at 329 and one
apiece in meadow and river at 330 invalidate the original pass claims. At 331 all
15 short runs had zero. For the 36-day comparison, section 4 allows the reference mean
plus one SD and forbids any death caused by a new mechanism. The stage checker separately
flags any increase in deaths. Meadow's 0.4 exceeds 0.2 but stays below 0.647 under the
first rule. River fails both at 0.2 against zero. Forest stays at zero. Neither the script
nor the recorded limits have been relaxed.

### What the first mortality replays establish

**VERIFIED** The isolated instrumentation reproduced 192 daily hashes and byte counts,
eight complete terminal saves and the eight death records. The files `audit12/deaths.md`
and `audit36/deaths.md` include the last activities and losses of health. The corresponding
`decision-audit.md` files also cover every member of each arrival party up to the death.
All eight who died had arrived after the start.

* At 329 in river nudges 1 and 3, and at 330 in river nudge 3, Yusuf arrived at tick 17811
  and suffered six wolf bites in each world. The registered causes were exposure, hunger
  and exposure respectively. At 330 in meadow nudge 1, two-year-old Ada suffered four
  bites and died at tick 23214. She made 443 unsuccessful attempts to sleep in the cold.
  From tick 20856 through 21034, 178 launch rankings offered only `sleep:here`.
* At 326 in meadow nudge 3, Hana died with fever recorded at tick 83640. Cold alone
  had cost her 84.14 health. At 331 in meadow nudge 1, Una died while gathering berries
  at 83914. The recorded cause was hunger. Her food reserve covered her deficit even
  with the hunger meter at zero. Cold accounted for 100.03 lost health and hunger for
  zero. The existing `deathCauseOf` tests hunger first. Both the death record and the
  conflicting health trace are retained.
* At 331 in meadow nudge 3, Uri died while fishing at 57041. Cold and exhaustion cost
  101.74 and 10.69 health with 12.40 recovered. In river nudge 3 Sana died at 52752
  while drinking. Four bites cost 36, cold 46.97 and exhaustion 17.07.

**VERIFIED** Reallocating mood without the new memory and anticipation thoughts at the
last calculation, omitting the new direct ranking terms, and omitting both left the winner
unchanged across 855 rankings for the four short-run deaths and 792 for the four long-run
deaths. Across whole arrival parties, zero of 951 short-run rankings changed. Four of
2,280 long-run rankings changed, one for Brigid and three for Dara during reviews.
**UNKNOWN** Indirect causation through earlier choices, changing surroundings and
different candidates. Ada's retries and Una's recorded cause are separate issues for Ryan.
No changes to sleep, food or the death register were made.

### Where the forest population difference arose

**VERIFIED** All 1,080 daily hashes and sizes and 30 complete saves in `traceAll331`
matched the timed runs at 326 and 331. Across the five forest draws, 140 founders,
16 births, no deaths and 64 arriving parties occurred at each version. At 326 the parties
comprised 44 singles, ten couples and ten families, or 94 newcomers. At 331 there were
55 singles, four couples and five families, or 78 newcomers. This accounts for 250
versus 234 people alive. All five draws had fewer people.

**VERIFIED** At the 39 coincident admission times, four differences in the successful
edge attempt and party size accounted for five fewer people. At the 25 other admission
times on either side, 42 arrived at 326 and 31 at 331. The check replayed the keyed
admission and size draws across all three seeds. See `traceAll331/arrivals-36.md`.
**UNKNOWN** Which earlier change first affected the routes and admission times. These
numbers offer no justification for changing immigration or any limit.

### Five single-decision reruns

**VERIFIED** All 15 unchanged worlds in the extra diagnostic copy reproduced the
original 540 daily hashes and sizes and 15 terminal saves. Each of these five additional
runs removed one influence at one tick only. Every earlier day matched. The actions
are recorded separately from the rankings in `duties36/omissions-36.json`.

| Person and draw | Tick | With the influence | With it removed | Observed deaths |
|---|---:|---|---|---|
| Brigid in meadow 1 | 82329 | Left the hearth for the feast | Finished warming, then gathered | Una at 83914 in both |
| Dara in meadow 3 | 51518 | Stayed at the hall | Gathering ranked first but she stayed | Uri at 57041 in both |
| Dara in meadow 3 | 51565 | Stayed at the hall | Fetching fuel ranked first but she stayed | Uri at 57041 in both |
| Dara in meadow 3 | 56201 | Interrupted eating to offer food repayment, which failed | Interrupted eating and went to the hall | Uri at 57041 in both, also Zora at 81400 in the alternate |
| Kai in river 3 | 48525 | Failed to join the naming feast | Tried to welcome Sana and could not get close enough | Sana at 52752 originally and 52742 in the alternate |

The two changes to Dara's mood contribution left identical final save bytes. Omitting
the direct terms during the other two reviews or only anticipation at Kai's launch led
to different trajectories. **UNKNOWN** Which intervening actions mattered to the later
death of Zora. The result rules out a claim that every change here was harmless.

### What was repeated in the first comparison

**VERIFIED** Nine draws triggered the concentration investigation. All 194 flagged
person-runs concentrated on socialising. All had successful social activity. On the
88 starts for which an isolated term changed the winner to the concentrated area,
another classified area was available. Of these starts, 47 failed and ten were interrupted.
None of the 47 failures led straight back to the same option key. After 43 the person
later started another classified area and after 44 they succeeded at socialising again.
The only consecutive identical failures across all activities in this sample were
Zeke's two attempts to ask for food in the three identical river draws. Neither was a
changed winner. See `duties36/profiles-36.json` and `final36/concentration-v331-36.md`.
**LIKELY** Specialisation by this screen. A large failure count warrants caution about
the quality of social opportunities. It does not measure lasting enjoyment.

## Second long comparison

**VERIFIED** On 20 December 2026, after the [memory attribution and duty corrections](ADAPTATION_331.md),
the revised 12-day run `pair331d` met the numerical limits in both the original three and
expanded five draws. `final36b` used 45 worlds, the same draws at each of 326, 327 and 331.
The input checksum was unchanged across the two runs
(`a3e5924e8f24c4f683567cc34c044cf9451e6b607d736769451c1b2273361a00`, 1,398 files).
At 326 and 327 the long runs reproduced the earlier 540 daily hashes, 540 sizes and
15 terminal saves each. At 326 and 331 they reproduced 180 day hashes and sizes and
15 day-12 saves each. `match-*.json` records the checks. A matching save can still fail to load.

The tables show reference mean → 331 mean. Parentheses give the bound or the measured
ratio. **Bold** marks a missed limit. A dagger marks an investigation trigger and a
double dagger marks a failure of the report script's additional death check. The first
table uses day 12. The second uses day 36. The five scheduled draws have equal weight.

| Measure | Meadow | River | Forest |
|---|---:|---:|---:|
| Travel % ≤ | 37.852 → 37.678 (39.744) | 41.203 → 40.698 (43.263) | 38.207 → 37.821 (40.117) |
| Discretionary time % ≥ | 41.928 → 40.683 (39.832) | 47.607 → 48.867 (45.227) | 49.867 → 49.138 (47.373) |
| Critical % ≤ from 327 | 2.715 → 2.427 (3.230) | 2.121 → 2.038 (2.455) | 0.957 → 0.872 (1.298) |
| People alive ≥ | 32.4 → 34.6 (31.400) | 37.8 → 37.4 (36.800) | 32.0 → 32.2 (31.000) |
| Deaths per world ≤ | 0.000 → 0.000 (0.000) | 0.000 → 0.000 (0.000) | 0.000 → 0.000 (0.000) |
| Seconds per day ≤ 1.10× | 9.190 → 9.802 (1.067×) | 10.647 → 10.549 (0.991×) | 9.143 → 9.290 (1.016×) |
| Final MB ≤ 1.15× | 3.995 → 4.441 (1.111×) | 5.207 → 5.345 (1.027×) | 3.802 → 3.911 (1.029×) |
| Concentrated people | 9.2 → 9.6 † | 9.8 → 9.2 | 7.6 → 6.6 |

| Measure | Meadow | River | Forest |
|---|---:|---:|---:|
| Travel % ≤ | 43.159 → 43.413 (45.316) | 46.953 → 46.214 (49.301) | 45.332 → 44.621 (47.599) |
| Discretionary time % ≥ | 43.258 → 42.445 (41.095) | 48.245 → 48.159 (45.833) | 49.434 → 49.824 (46.962) |
| Critical % ≤ from 327 | **3.924 → 4.412 (4.403)** | 2.291 → 2.073 (2.670) | 0.702 → 0.677 (0.935) |
| People alive ≥ | 54.2 → 57.8 (53.200) | 53.6 → 60.0 (52.258) | **50.0 → 47.2 (48.775)** |
| Deaths per world ≤ | **0.200 → 1.400 (0.647) ‡** | 0.000 → 0.000 (0.000) | 0.000 → 0.000 (0.000) |
| Seconds per day ≤ 1.10× | 17.249 → 18.868 (1.094×) | 19.536 → 19.669 (1.007×) | 15.817 → 15.750 (0.996×) |
| Final MB ≤ 1.15× | 9.228 → 10.309 (1.117×) | 10.721 → 11.771 (1.098×) | 8.534 → 8.284 (0.971×) |
| Concentrated people | 12.6 → 13.6 † | 12.0 → 16.2 † | 10.4 → 8.8 |

**VERIFIED** The three-draw meadow runtime was 20.103 seconds per day against 18.244,
a **1.102× breach**. The expanded comparison, scheduled in the same batch before any
result was read, measured 1.094×. The 1.10× threshold is unchanged. No slower draw
was discarded. The two readings are too close to the limit to establish headroom.
The original three draws also failed on meadow critical exposure (4.420% against 4.342%),
meadow deaths (1.667 against zero), forest exposure (0.702% against 0.608%) and
forest population (46.667 against 48.179). The exposure result in forest reversed
on expansion. The other three failures persisted. See the two `stage-331-*_check.md`
files. The [final comparison](#final-comparison) gives the next timed sample.

**VERIFIED** Meadow nudges 2 and 4 produced identical saves. River control and
nudges 2 and 4 also matched. The forest draws were all distinct. Counting each
distinct terminal save once for sensitivity alone gives 1.50 meadow deaths at 331
against 0.25 at 326. Forest stays at 47.2 people against 50.0. See
`final36b/sensitivity-36-5.md`. This check does not change the limits.

**VERIFIED** Every forest world started with 28 people. At 326 there were 18.8
arrivals, 3.2 births and no deaths on average. At 331 the figures were 16.0,
3.2 and zero. The entire difference in final population comes from arrivals.
In meadow an extra 4.4 arrivals and 0.4 births per world outweighed 1.2 additional
deaths. Both versions averaged one pregnancy at day 36. Higher population can mask
worse survival.
See `final36b/population-36-5.md`.

### Daily life after the corrections

**VERIFIED** Five draws per seed at day 36. The critical row here uses 326 for
description. The limit above uses 327. The percentages in the two tail rows
refer to waking observations of rounded mood.

| Measure | Meadow | River | Forest |
|---|---:|---:|---:|
| Mean mood | −2.986 → −3.239 | −0.568 → 0.134 | 0.159 → 0.051 |
| 10th percentile | −20.6 → −21.0 | −13.4 → −13.0 | −11.8 → −12.6 |
| Median | −1.4 → −1.8 | −0.2 → 0.2 | 0.4 → 0.6 |
| 90th percentile | 12.2 → 11.8 | 11.8 → 13.0 | 12.8 → 12.4 |
| Mood below −20 % | 10.099 → 10.475 | 4.164 → 3.902 | 2.916 → 3.481 |
| Mood above 20 % | 1.981 → 1.828 | 1.676 → 2.310 | 2.057 → 1.947 |
| Narrow leisure % | 2.867 → 2.419 | 3.253 → 3.602 | 3.370 → 3.208 |
| Social % | 18.304 → 18.893 | 20.319 → 22.159 | 21.243 → 21.245 |
| Work % | 15.336 → 14.383 | 15.828 → 14.489 | 17.143 → 17.363 |
| Rest % | 8.652 → 8.050 | 5.392 → 5.398 | 4.730 → 5.121 |
| Sleep % | 32.176 → 31.760 | 34.194 → 34.723 | 34.335 → 34.148 |
| Critical % from 326 | 4.454 → 4.412 | 2.094 → 2.073 | 0.612 → 0.677 |
| Critical hunger % | 0.145 → 0.079 | 0.045 → 0.020 | 0.006 → 0.011 |
| Critical thirst % | 0.037 → 0.039 | 0.009 → 0.010 | 0.002 → 0.003 |
| Critical energy % | 0.125 → 0.140 | 0.064 → 0.080 | 0.092 → 0.111 |
| Critical cold % | 4.057 → 3.936 | 1.906 → 1.848 | 0.412 → 0.458 |
| Critical danger % | 0.090 → 0.218 | 0.069 → 0.115 | 0.099 → 0.093 |

**VERIFIED** River gained 1.840 percentage points of social time and lost 1.339
points of productive work. Meadow lost work, rest, sleep and narrow leisure.
Mean mood rose in river alone. More frequent exposure to danger in meadow
coincided with less time critically cold than at 326, despite the deaths.
These are fractions of time, not measures of who endured long continuous deficits.

### Competition for mood

**VERIFIED** `final36b/mood-sources-36-5.csv` reports all 1,778 rows for the
three versions, including prior thoughts. The table shows raw → allocated points
per waking tick for added sources, and the clipped percentage where applicable.
A single number means equality before rounding.

| Source | Meadow | River | Forest |
|---|---:|---:|---:|
| Positive memory of company | 0.03695 | 0.04622 → 0.04622 (0.0003%) | 0.03753 → 0.03750 (0.1000%) |
| Other positive memory | 0.09120 | 0.10676 | 0.11372 |
| Sore memory | −0.05181 | −0.05693 | −0.06107 |
| Anticipation | 0.02209 | 0.02398 | 0.02004 |
| Missed gathering | −0.08569 | −0.08105 | −0.07372 |

**VERIFIED** The same thought list with new positive sources omitted left
86.216 extra point-ticks for existing company in forest nudge 2.
That was the only simultaneous displacement detected across the five draws
(`final36b/displaced-36-5.json`). It was also observed in the short window.
A partner's presence and a positive memory of them can compete for the same cap.

### Individual differences

**VERIFIED** The figures below count living people once for each draw at 331.
A record may hold a zero value. A reversal here is a learned value of the opposite
sign to the founding preference for an occupation. It need not overcome that
initial preference in the decision itself. The full spread, including within-draw
variances and ranges by activity, is in `final36b/preference-spread-36-5.md`.

| At day 36 | Meadow | River | Forest |
|---|---:|---:|---:|
| Living person-runs | 289 | 300 | 236 |
| At least one record | 284 | 295 | 236 |
| Magnitude at least 20 | 142 | 188 | 163 |
| Opposed a founding taste | 119 | 102 | 91 |
| Any exposure fatigue | 209 | 231 | 188 |

## What changed in individual lives

**VERIFIED** The separate observation run `traceEnd331` reproduced `final36b` before
the welcome fix. At 331 the 15 worlds matched on all 540 daily hashes and save sizes
and on all 15 final saves byte for byte. The matched 326 observations also agreed on
540 days and 15 final saves. Deterministic reproduction alone cannot establish that
a save loads. The [welcome investigation](ADAPTATION_331.md#a-welcome-completed-after-the-arrival-record-cleared)
explains the river exception.

### Six selections, six complete histories

**VERIFIED** The selection rule above produced three people from river whose initial
work tastes reversed most, then one from river and two from meadow by seeded draw.
All six had a decision linked to earlier personal appraisals. In each row the first
choice changed when just the named area was removed, with the same legal options.
Removing the entire preference term also changed the first choice. The action id
and successful finish come from actual activity records. The other option's outcome
is unknown. Times are ticks. Identifiers belong to the stated person and world.

| Person in control | Earlier appraisals and learned value at decision | Tick and options | First without this preference | First with it, start id and successful end |
|---|---|---:|---|---|
| Jax 1145, river | #43, #52, #53. Crafting with a friend and a first hammer. Craft +34.3 | 50828 · 46 | Tend crop 20423 | Make a hoe, 24107, ended 51075 |
| Lena 1149, river | #6, #29. Two shared meals. Socialising +10.6 | 41631 · 27 | Harvest 8350 | Attend gathering 18448, 19295, ended 41904 |
| Sofia 11695, river | #10, #12, #27. First hammer, spear completed and first hoe. Craft +24.2 | 60640 · 18 | Ask 1142 for stone | Make a rod, 29758, ended 60832 |
| Arlo 1150, river | #20, #21, #35. Worked beside a friend, completed a spear, made a first hammer. Craft +25.5 | 20204 · 26 | Bring wood to 8755 | Make a rod, 9751, ended 20341 |
| Jonas 1032, meadow | #12, #14, #16. Isla had no room, then Lena and Felix were absent. Caring −29.8 | 10525 · 9 | Give to 1034 | Ask 1018 for wood, 5102, ended 10622 |
| Jax 1019, meadow | #3, #4. First basket and first completion in crafting at tick 587. Craft +14.6 | 883 · 16 | Deposit food at 1017 | Make a spear, 1635, ended 1083 |

The two Jaxes are different people. The sample ranks reversals at day 36, so the
earliest linked decision can involve a different activity. Lena illustrates this
with company rather than farming. Jonas finished a conversation. That does not
establish a transfer of wood. The two distinct credits for meadow Jax are for
the first object and first area, both from a single finish. This is a case where
the same experience influenced learning twice under different cause keys.

See `traceEnd331/histories-v331-36.md` for the changes at each appraisal and both
rankings, `exact-v331-36.json` for ids and outcomes and `Living-World-331.html` in
the evidence folder for a reader. Four additional control examples illustrate
memory, anticipation, fulfilment and adaptation. They are outside the six.

### Natural activation

**VERIFIED** Count one observation per decision and influence, with possible
overlap between rows. The 12 days are a prefix of the 36. The first four counts in
each cell are changed first choice / matching start / successful end / successful
end with the earlier supporting event. A first choice can fail to start. A success
can have missing evidence for a particular earlier influence.

| Influence | 12 days | 36 days | Distinct seed and person ids with complete chains in 36 days | Complete in unchanged controls only |
|---|---:|---:|---:|---:|
| Learned preference | 391 / 389 / 253 / 238 | 3335 / 3332 / 2088 / 1983 | 223 | 400 |
| Personal memory | 46 / 46 / 35 / 35 | 289 / 289 / 197 / 197 | 58 | 43 |
| Anticipation | 66 / 66 / 54 / 51 | 476 / 476 / 300 / 296 | 111 | 50 |
| Fulfilment | 29 / 29 / 21 / 21 | 97 / 97 / 76 / 76 | 38 | 19 |
| Familiarity of recent work | 4 / 4 / 4 / 4 | 26 / 26 / 18 / 18 | 11 | 4 |

Each row had complete chains on different people across all three seeds, including
in the 36-day controls alone. This meets the repeated natural activation rule.
For anticipation the link is earlier personal knowledge of that particular
gathering. Familiarity here measures the direct change to a milestone's work
score. A mood effect alone does not enter this table. **UNKNOWN** Broader
reliability or net benefit. A successful action can still have bad consequences.

### What people retained and what they missed

**VERIFIED** In the 15 draws, these are event counts, including people who later died.
An expectation can be refreshed. A missed occasion need not produce a new thought.
Summing one person's saved memories or recalls every day would count the same record
many times. The observer counts admissions and checks them against the trace.

| Observed at 331 | Through day 12 | Through day 36 |
|---|---:|---:|
| Memories created / reinforced | 4189 / 325 | 12586 / 2481 |
| Positive reminders about bonds / other positive reminders | 2225 / 1693 | 9210 / 6781 |
| Sore reminders | 1564 | 14454 |
| Admitted lifts from anticipation | 1497 | 9313 |
| Anticipated gatherings settled / attended | 1625 / 303 | 10568 / 2531 |
| Missed-gathering thoughts | 1312 | 7899 |
| Milestones in an existing hope | 230 | 605 |
| Same memory with a smaller response / later back to the first response | 310 / 33 | 934 / 397 |

Those 397 recoveries held the memory's significance constant. They included 133
distinct seed and person identities across three seeds. Of 605 milestones, 180
concerned home, 133 harvest, 117 trade, 83 giving, 47 family, 44 building and one
company. These figures show how unevenly the opportunities occurred. They do not
establish that company is adequately represented.

**VERIFIED** In `traceEnd331/credit-review-v331-36.json` the attribution check
found no suspect personal link, no missing required participant and no changed
first choice citing a flagged link under its checks. Of 146 birth notifications, 73 mothers and 15 fathers received
a first-hand birth memory. The other 58 fathers did not. All ten losses with
new memories had been witnessed. A separate limitation remains. Four of the
14 first fatherhood milestones occurred before a recorded chance to see the child.
The existing family link can advance a goal immediately even when the birth memory
is withheld. No new direct sight or conversation should be inferred from it.
See `traceEnd331/witness-36.md`, `renewal-v331-36.json` and
`measure-trace-36-8-audit-counts.mjs.log`.

### Did preferred choices displace urgent work or lead to repeated failures?

**VERIFIED** The same concentration screen as the earlier stages counts more than
60% of at least ten discretionary starts in the same preference area. The trigger
compares that count with 326 in the matching draw. At 12 days it fired in meadow
nudges 1, 2 and 4. At 36 days those three, all five river draws and forest control
triggered. See `traceEnd331/profiles-12.md` and `profiles-36.md` for every flagged
person and the JSON companions for the individual actions. Counts include repeat draws.

* All 127 short and 193 long flags concerned socialising. Every flagged person had
  successful social interactions. An isolated term changed the winner to that
  area on 11 short and 63 long starts. In the long window all 63 had an alternative
  area. None recorded an immediate danger or critical need in the ranking.
* Six of 11 and 27 of 63 failed. None immediately repeated the failed key. Each
  later had a successful social interaction. Of the 27 long cases, 26 later
  switched areas. The exception was Basil 21906 in meadow nudge 1. After a failed
  play invitation at 84742 he turned to foraging practice and had a successful
  interaction at 84830.
* In river control and the identical nudges 2 and 4, Zeke 22519 failed twice in
  succession to ask Una for food, at 50151 and 50201, then tried to sleep. Neither
  choice changed in the ranking check. In river nudge 3, Wes 3383 had 13 consecutive
  failed social attempts with several people. At 10150 he started the conversation
  that succeeded, then ate at 10242. His long record includes 129 successful social
  actions. No changed preference-led social start was found for him.

**VERIFIED** At 36 days, 89 of the 193 flags also appeared in the matched
326 run for a person with the same id, name, birth tick and sex in the same
area. In the daily records, the largest proportion of a flagged person's
social starts directly attributed to preference was 1.923%.
Relaxing the ten-start requirement as a diagnostic would add one social
flag at 12 days and eight at 36 days, five social and three wood. None of
these additional cases had a linked preference start in the area.
See `traceEnd331/area-counts.json`. The registered screen is unchanged.

**LIKELY** These are specialists in the sense of the screen. Socialising covers
requests for food, care, company and lessons. Grouping them can conceal practical
work, including the difficulty of finding someone available. The traces did not
show a new preference repeatedly overriding a higher-ranked necessary action in
these cases. **UNKNOWN** Whether the underlying opportunities are good enough, or
whether indirect effects through mood or another person's choices worsened retries.

**VERIFIED** A separate check on all 15 draws found 876 starts where removing
a direct term or all of them would put ordinary care first. No displaced leading
promise remained in the check. No recipient had a critical cue or reached 19 or
lower in hunger or thirst during the observed follow-up. There were 22 health
declines, no observed deaths in the window and four incomplete windows. The window
was at most 600 ticks. Of the first previously displaced activities per draw, ten
could be matched again at the same tick with both options legal. All ten now
started, five succeeded, three were interrupted and two failed. Other earlier
changes prevent isolated attribution. See `traceEnd331/duties-36.md` and
`guard-effects-36.md`.

## Did the new choices affect survival?

**VERIFIED · yes in one draw.** Kai and Lia both died in meadow nudge 1.
Replaying the same world and changing only Kai's ranking at 74431 left both alive
on day 36. Starting again and changing only Lia's ranking at 75547 also left both
alive. This fails the no-attributable-death condition at the level of a decision
and its downstream consequences. Neither choice involved a critical need or danger
at launch. The result is compatible with both choices being reasonable locally.

**VERIFIED** Four one-decision tests were made in a separate diagnostic copy.
The targeted tick was the last sensitive ranking before each death in the four
cases below. Immediately before substitution the full ranking had to match
the recorded order. The legal set stayed intact. No activity, health, income or
survival outcome was forced. All earlier complete days matched the original
hashes and sizes, and all four day-12 saves matched byte for byte. Eight saves
loaded, matched their day records, conserved resources and re-serialised exactly.
The alternate actions below actually started except in the review of Dax.

| Person and tick | Usual result | Single change | Day 36 in the changed world |
|---|---|---|---|
| Kai 1009, 74431 | Watching bugs, play preference +1.6. Completed at 74558 | Omit direct terms for this launch. Report to person 1004 | Kai at 100 health, Lia at 48.75. Ines and Ulric died |
| Lia 10268, 75547 | Naming feast, anticipated after hearing about it, +2. Completed at 75672 | Omit direct terms for this launch. Talk to Quinn | Lia at 49.04 health, Kai at 100. Ines and Ulric died |
| Ines 34870, 78415 | Wood for a lean-to while critically cold, interrupted at 78524 | Recompute mood without the new thoughts once. Fetch a log for fire 993 | Died at 81327, one tick later. Kai recovered from fever. Ulric and Lia still died |
| Dax 1023, 67974 in meadow nudge 2 | Already attending a harvest feast | Remove both kinds of influence in a review. Grain ranked first, but he continued attending | All 36 days and the final bytes were unchanged. Died at 80568 |

For Kai, removing just preference in the diagnostic ranking gave the same winner
as the combined omission. For Lia, removing just anticipation did so. The actual
replays suppressed all four direct adjustments for that choice only. The two
survivals cannot be counted as four separate deaths prevented. The first three
experiments started from the same draw. Their later worlds diverged.

**VERIFIED** In the original draw Kai woke at 76349 because hut 8149 was failing.
Ivo began repairing it at 77729 and stopped at 78057 to bring berries to Basil.
The delivery immediately failed because they were in different spaces. Kai woke
too cold at 78510. He developed fever after cold at 81371 and died at 83952.
The hut ended at 1.10 condition. Lia laid out a lean-to, had repeated cold sleep
interruptions and died of exposure at 84214. No lean-to by her remained at day 36.
In the separate Kai and Lia replays, hut condition ended at 29.10 and 57.10,
respectively. Lia built a lean-to at 81665 and 79514, respectively. In her own
replay she started sleeping there at 80179. **UNKNOWN** Which intervening
interactions were necessary, and how often a decision of this kind raises risk.

**VERIFIED** Ines and Ulric each had 17 sleep attempts end for cold. Ulric had
no recorded sensitive first choice. The alternate action for Ines served the fire,
not an immediate warmth option. Dax incurred cold, thirst and exhaustion charges
and 28 further health points of loss outside those need updates. His death repeated
in the identical nudge 4. Felix died of old age with 100 health in nudge 3.
This accounts for the seven entries. It does not assign each death to one
new mechanic. See `traceEnd331/terminal-health.md`, `impact36/consequences.md`,
`impact36/summary.json`, `impact-selected.json` and `reloaded-impact36-test.json`.

### Why forest missed the population minimum

**VERIFIED** Across five draws both versions started with 140 people in total.
Each admitted 64 parties, had 16 births and recorded zero deaths. At 326 there
were 44 single arrivals, 10 couples and 10 families, 94 people in all. At 331
there were 54 singles, four couples and six families, 80 people. That difference
of 14 accounts exactly for the final 250 versus 236, or 50.0 versus 47.2 per draw.
The arrival checks recorded more exclusions for spacing, fewer for food and
more for chance. These are observations of divergent trajectories. They do not
justify tuning arrivals. See `traceEnd331/arrivals-36.md`.

## Final comparison

**VERIFIED · HOLD, 20 December 2026** With the [late welcome correction](ADAPTATION_331.md#a-welcome-completed-after-the-arrival-record-cleared)
in place, 105 of 105 worlds completed 36 days each. The lab ran 326, intact 331
and five single removals in the same batch. The reference for critical exposure
alone remains the matched 327 run in `final36b`. The source digest was unchanged
over the run (`142ebf7b95d6a5a241e17e0c9aa78624cd9ff61642ecba6261c34be562583a6f`,
1,398 files). The command below identifies the recorded experiment. Use a fresh
output path for a new experiment.

```powershell
node scripts/lab.mjs --emotional 331,326,rich-no-327,rich-no-328,rich-no-329,rich-no-330,rich-no-331 --days 36 --out C:/dev/lw_labs/codex-20261219-1056/arms36
```

**VERIFIED** All 540 daily observations of intact 331 agreed with the
[second long comparison](#second-long-comparison) apart from elapsed time and
the expected save changes below. Its behaviour tables, mood breakdown, histories
and concentration findings still apply. These are reruns of the same worlds.
The table gives timing and terminal byte ratios in the final batch, each against
the concurrent 326. The limits are 1.10× for time and 1.15× for size.

| Window and measure | Meadow | River | Forest |
|---|---:|---:|---:|
| 12-day time, first three draws | **1.104×** | 0.991× | 1.038× |
| 12-day time, all five | **1.112×** | 0.973× | 1.028× |
| 12-day bytes, all five | 1.111× | 1.027× | 1.029× |
| 36-day time, first three draws | 1.089× | 1.009× | 0.993× |
| 36-day time, all five | 1.089× | 1.008× | 0.988× |
| 36-day bytes, all five | 1.117× | 1.098× | 0.971× |

**VERIFIED** At 12 days the only failed numerical limit was meadow timing.
A day rose from 9.189 to 10.217 seconds, with 2.83% more person-ticks and
3.62% more waking person-ticks. Time divided by person-ticks rose 8.13%.
That descriptive ratio cannot replace the raw measurement. The earlier 1.067×
pass and this failure both stand. **UNKNOWN** How much of the difference
came from population, the mix of work, machine load or the rules themselves.

**VERIFIED** The full 36 days still failed on meadow deaths (1.4 per draw
against a ceiling of 0.647), meadow critical exposure (4.412% against 4.403%)
and forest population (47.2 against a minimum of 48.775). Meadow critical
exposure was below the 326 value of 4.454%, but Ryan set 327 as its reference.
The first three draws also failed on forest critical exposure. The five-draw
forest exposure passed. All travel, discretionary time and save limits passed
in both windows. See `arms36/final-*_check.md`, `conditions.md`,
`comparison-*-5.md` and `mood-sources-*-5.csv`.

### Single removals

**VERIFIED** Each removal suppressed its recorded output. Every removal changed
all 15 terminal saves. A different byte sequence alone need not mean a different
decision. The [ordinary decisions](#natural-activation) establish that separately.
Deaths are counts over five draws per seed in meadow, river, forest order.
Forest population is the mean at day 36. The last four columns give the pooled
36-day change from intact 331. Time shares are in percentage points.

| Removed | Deaths at 12 | Deaths at 36 | Forest people | Δ critical | Δ mood | Δ travel | Δ discretionary |
|---|---|---|---:|---:|---:|---:|---:|
| None | 0 / 0 / 0 | 7 / 0 / 0 | 47.2 | — | — | — | — |
| 327 preferences | 0 / 0 / 0 | 1 / 0 / 0 | 47.8 | +0.060 | −0.204 | +0.228 | −0.082 |
| 328 memories | 1 / 3 / 0 | 2 / 4 / 0 | 50.2 | +0.012 | −0.062 | +0.015 | −0.108 |
| 329 anticipation | 0 / 0 / 0 | 4 / 0 / 0 | 47.8 | −0.049 | +0.340 | +0.025 | +0.216 |
| 330 fulfilment | 0 / 1 / 0 | 5 / 1 / 0 | 49.4 | +0.090 | +0.090 | +0.155 | +0.196 |
| 331 adaptation | 0 / 0 / 0 | 3 / 0 / 1 | 47.2 | −0.047 | +0.053 | +0.367 | +0.397 |

**VERIFIED** Removing 327 preserves shared appraisals. Removing 331 preserves
the attribution, duty and welcome corrections. The lowest meadow death count
coincided with a forest population below the limit. When removing memory raised
forest population to 50.2, four people died in river. Each intervention changed
later opportunities. Their effects cannot be added together. No removal
establishes a remedy. See `arms36/removals-12.md`, `removals-36.md` and the
matching JSON files for the underlying records.

### Two credits on one finish

**VERIFIED** The untimed intact trace recorded 41,923 appraisals, each with
a distinct id for that person in that run. The daily sum in the removal
tables is 41,920. It counts sequence advances only while the person is alive
at day-end. Ulric's first wood completion and Dax's relief from danger in each
of two identical draws occurred on their last days and account for all three.
Memory, anticipation, fulfilment and adaptation events were counted when they
occurred. The survival numbers come from the death register.

**VERIFIED** Of these appraisals, 38,371 changed a preference. There were
1,762 combinations of person, tick, area and activity kind with two or more
changes. None repeated a cause key within that combination. In 412 cases,
making a first tool and finishing a first craft happened together. In each
case both appraisals formed memories. In 29 subsequent starts where preferences
changed the choice, both ids appeared in the supporting history. Meadow Jax
gained 10.3 for the basket and 4.3 for first crafting at tick 587, then made
a spear at 883. See `traceEnd331/area-counts.json` and `area-review-36.json`.

**UNKNOWN** Whether each credit was individually decisive and whether Ryan
wants both rewards from the same finish. Distinct ids satisfy the per-id check.
They cannot answer the design question. The credit rules are unchanged.

### Save and continuation checks

**VERIFIED** At 326 and 331, day 1–12 matched `pair331d` for all 180 daily
hashes and sizes and 15 day-12 saves per version. At 326 all 540 matched
`final36b` and all 15 final saves were byte-identical. At 331, 532 of 540
daily hashes and sizes and 29 of 30 saved checkpoints matched. Only river
nudge 1 changed, by −18 bytes on days 29–36. Its terminal save matched the
isolated replay omitting only Otto's stale welcome entry. See
`arms36/welcome-delta.json` and `arms36/match-*.json`.

**VERIFIED** All 210 day-12 and day-36 saves across seven variants reloaded,
conserved stock and reproduced their exact bytes and fingerprints. All 15
intact day-12 saves continued to the recorded day-13 hashes and sizes with
balanced stock. Only the three intact day-36 controls were checked for a
further 120 ticks in parallel continuations. All three matched exactly.
Previously invalid saves remain invalid. See `reloaded-arms36-final.json`
and `arms36/continuity-331-*-36.json`.

### Controlled and regression evidence

**VERIFIED** The [anticipation](ANTICIPATION_329.md), [fulfilment](FULFILMENT_330.md)
and [adaptation](ADAPTATION_331.md) checks cover, among other cases, a known
gathering versus an unknown one, competing duties, noticed versus unobserved
events, degrading and returning appreciation, deprivation and saved explanations.
The inspector was checked at desktop and emulated mobile dimensions. The local
`Living-World-331.html` reader is a separate view of recorded decisions.
All ten chapters passed navigation and layout checks at 1280, 390 and 320
pixels in Chromium. The five evidence links resolved. See `reader-final.log`.
**UNKNOWN** Usability on a physical phone or Ryan's assessment of the experience.

**VERIFIED** On 20 December 2026 the working checkout at `ec615344` passed
`npm run build` (TypeScript and Vite), the new 331 continuation check and
`npm test -- --maxWorkers=20`. All 5,343 tests in 614 files passed in
1,000.70 seconds with 20 workers. No failures to classify. The build warned
about extensionless imports and a 2,008 kB JavaScript chunk. The suite emitted
a timer overflow warning consistent with the explicit 2⁴⁰ ms test in
`tests/inhabit_manual_reliability.test.ts`. See `build-final.log`, `pin-final.log`,
`full331.log` and accompanying error logs in the evidence directory. The
standard suite excludes archive and separate local-evidence tests. The 329
and 330 continuation references preceded their successors. The 331 reference
checks a save at tick 600, 120 further ticks and conservation. No 332 was started.

## What the evidence supports

**VERIFIED** The individual-history criterion passed in this sample. The
[three reversals and three seeded selections](#six-selections-six-complete-histories)
all changed a later ranking and completed the selected action. All five influences
recurred on different people in ordinary worlds. The numerical requirements for
adoption failed. Repeated activation does not establish reliability or benefit.

**VERIFIED** This work continued the existing appraisal, preference, gathering
knowledge, memory and hope records. It finished [anticipation](ANTICIPATION_329.md),
added [fulfilment](FULFILMENT_330.md) and [adaptation](ADAPTATION_331.md),
and connected them to ranking, explanations, persistence and removal tests.
Each feature document separates staged checks from ordinary results.
Provisional settings include up to four expectations looking ahead one day,
an 80% hope threshold, at most two ranking points for a nearby gathering or a
recent milestone, a 12-day milestone fade and a one-to-four-day familiarity
window. The documents give the remaining caps, decay and exclusions. The
[gathering source](PLAN_GATHERING_KNOWLEDGE_324.md) was already sufficient.
Ryan deferred destination recall to a separately switched part. No destination,
new belief architecture, change to landed balance constants or new range beyond
331 was introduced here.

**LIKELY** The highest-value follow-up is a bounded trace of shelter access,
cold sleep and the timing of roof repair in the original meadow nudge 1 and
the two already recorded alternatives. **UNKNOWN** Which intervening events
made survival diverge. Ryan's decision is required before that work. No
numerical limit or tuning change is recommended on these data.

**Recommendation** Keep this work uncommitted. If Ryan later authorises
integration, first separate the death-count correction with its regression
tests and prerequisites. Review the pending 325–328 prerequisites individually,
then consider 329–331 in dependency order with their pins, tests and documents
only after the failures have been resolved. Keep the welcome correction
independently reviewable. Its current guard depends on 331. Do not ship the
intermediate versions on the strength of withdrawn results.
