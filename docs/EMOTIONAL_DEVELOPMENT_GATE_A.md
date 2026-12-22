# Emotional development: Gate A (Part A, no behaviour change)

> Historical design. From 21 December 2026 [Life outcomes and regressions](DEVELOPMENT_POLICY.md#life-outcomes-and-regressions) governs interpretation. Outcome thresholds below identify changes to investigate.

Written 19 December 2026 for Ryan, at `main` `ec615344` with rules 325 and 326 uncommitted on top. Plan: brain note
`daily/2026-12-19-emotional-development-gated-plan` (version 2). Nothing in `src/` changed. Three observer scripts were added,
untracked: `scripts/free_time_observe.ts`, `scripts/gate_a_report.mjs`, `scripts/gate_a_detail.mjs`. Lab output:
`C:\dev\lw_labs\gateA-20261219` (`repro`, `base`, `base325`, `gate_a_summary.json`, `gate_a_table.md`).

Evidence labels: VERIFIED means observed by execution in this session. LIKELY means read in code or supported but not run.
UNKNOWN means not established.

## A1. Checkout and reproduction

- `main` at `ec615344`, `CURRENT_RULES_VERSION = 326`, 30 modified and 26 untracked paths (Ryan's rules 325 and 326 work, the
  snapshot feed and evidence folders). All preserved, none edited. VERIFIED.
- `ec615344` differs from `801afdce` (where the 326 results were recorded) only in `src/render/terrain.ts` and `src/styles.css`. VERIFIED.
- `scripts/mood_observe.ts` re-run at rules 325 and 326 on meadow, river and forest for 12 days: all 72 daily world hashes are
  identical to the recorded runs in `assessment_out/mood325-*` and `assessment_out/final/mood326-*`. The recomputed travel and
  leisure proxy shares match every reference figure to the third decimal. VERIFIED.

## A2. Free time

### Method

`scripts/free_time_observe.ts` predicts each free decision before the tick (`world.ts stepPerson`: no activity and
`tick >= nextThink`), re-ranks that person's options with the inspector's trace-free pair `generateOptions(w, p, true, true)` and
`rankOptions(ctx)`, and classifies the moment:

1. survival_critical: a critical need, or flee or defend on top.
2. obligation: the top option is `fulfill` or `care`.
3. no_alternatives: fewer than two non-survival candidates survive the hard filters.
4. opportunity: a bounded taste of 6 (the size of the existing learning and trade nudges) for any of the top six non-survival
   candidates, or against a non-survival top, changes the first choice. Same legal candidates, only one score moved.
5. dominated: alternatives exist but no taste of 6 changes the choice.

Survival here means direct relief only: eat, eat_store, drink, sleep, rest, warm, flee, defend. Provisioning (gathering, fishing,
farming, fetching water) counts as choosable work, because that is what tastes would steer.

Checks on the method, all VERIFIED:

- The control branch's daily hashes equal the observer-free runs for all 12 days in all three worlds, so the observer changes nothing.
- The predicted first choice matched the option actually launched in 157,428 of 174,964 predicted free decisions (90.0%). The gap
  comes from people earlier in the same tick changing the world first.

Limits of the method: free decisions only. Activities started by review switches, resumed suspensions and conversations started by
others (21.5% of waking time) are counted as `other_start`. The flip test uses the base option score divided by the mood weight,
which is exact for the additive nudges and the mood multiplier in `rankLegal`. Affordability of a non-chosen alternative is not
tested, because `make()` runs only for the chosen option.

### Result

Discretionary opportunity is not structurally insufficient. The provisional test was at least one occasion per inhabitant per day
where a preference could change a choice between reasonable alternatives. The baseline has 6.7 to 8.1 per inhabitant per day over
days 1 to 12, and 7.4 to 8.4 over days 1 to 36. VERIFIED for a taste bound of 6. Smaller bounds were not tested. The margin is
large enough that 1 per day very likely holds at a bound of 3 too, LIKELY.

| days 1 to 36, 9 runs | share of free decisions |
|---|---:|
| opportunity, top is work | 29.1% |
| opportunity, top is recreation or social | 17.7% |
| opportunity, top is a plan step | 6.4% |
| opportunity, top is relief (eat, drink, rest) | 5.7% |
| dominated, top is non-critical relief | 14.1% |
| dominated, top is work | 12.6% |
| dominated, top is recreation or social | 4.1% |
| dominated, top is a plan step | 4.1% |
| no alternatives (recreation filtered out) | 3.6% |
| survival critical (warmth 2.3%) | 2.8% |
| obligation | 0.0% |

What the measured "2 to 3 percent leisure" really means:

- Free time exists. Activities launched from opportunity moments take 47% of waking time (24.1 points acting, 22.9 points walking to or
  during them). VERIFIED.
- Inhabitants spend it on choosable work and company. At opportunity moments they chose gather 26%, socialize 23%, deposit 8%,
  wander 4%. VERIFIED.
- Recreation labels (wander, alone, play, sing) lose in ranking by wide margins. In sampled moments with a recreational candidate
  below first place, the smallest nudge that would put it on top was 20 or more, or never within 40, in 79% of samples. Only 12%
  were within 6. VERIFIED.
- Travel is the largest single cost: about 45% of waking time at day 36 and close to half of all discretionary time. VERIFIED.

Cause attribution (waking time, days 1 to 36, mean of 9 runs):

| cause | measure | value |
|---|---|---:|
| insufficient free time | opportunity moments per inhabitant per day | 7.4 to 8.4 (not a constraint) |
| excessive travel | travel share of waking time / of discretionary time | 43 to 47% / 49% |
| survival pressure | survival-critical decisions | 2.8% |
| work and plan dominance | dominated by work or plan steps | 16.6% of decisions |
| missing recreational opportunity | no non-survival alternative after filters | 3.6% of decisions |
| recreation losing in ranking | best recreation needs a nudge of 20 or more, or never wins | 79% of samples |

Consequence for the design: a preference of 6 or less will change many choices between kinds of work and between work and company.
It will rarely turn a working moment into a recreational one. That fits the goal (individuality, not more leisure), but the leisure
share should not be expected to move, and an attempt to make it move would need a much larger nudge, which the limits forbid.

## A3. Matched rules 326 baseline

Run: `free_time_observe.ts`, Normal settings, 28 founders, arrivals on, seeds meadow, river and forest, rules 326, control,
`nudge:1` and `nudge:2` (N extra draws on the world stream before the first tick, as `lab.ts` does with `--fork 0`), 36 days.
Rules 325 with the same branches for days 1 to 12. Mean ± standard deviation across the three branches. VERIFIED.

| metric | meadow 12d | river 12d | forest 12d | meadow 36d | river 36d | forest 36d |
|---|---:|---:|---:|---:|---:|---:|
| mean mood | -4.70 ± 0.69 | -1.30 ± 0.46 | -2.36 ± 0.64 | -2.80 ± 0.38 | -0.43 ± 0.12 | 0.53 ± 0.06 |
| mood p10 / p50 / p90 | -20 / -3 / 9 | -15 / -1 / 11 | -14 / -2 / 9 | -20 / -1 / 12 | -13 / 0 / 12 | -11 / 1 / 13 |
| travel % | 37.94 ± 0.17 | 41.07 ± 0.16 | 37.96 ± 0.69 | 43.15 ± 0.17 | 46.68 ± 0.10 | 44.98 ± 1.27 |
| leisure label % | 2.17 ± 0.18 | 2.85 ± 0.25 | 3.07 ± 0.20 | 2.90 ± 0.17 | 3.41 ± 0.29 | 3.62 ± 0.61 |
| discretionary time % | 41.55 ± 0.89 | 47.67 ± 1.02 | 49.73 ± 1.25 | 43.52 ± 0.63 | 47.86 ± 0.04 | 49.55 ± 0.23 |
| discretionary acting % | 24.71 ± 0.58 | 26.88 ± 0.64 | 30.65 ± 1.18 | 22.62 ± 0.32 | 23.68 ± 0.39 | 26.04 ± 0.49 |
| opportunities / person / day | 6.73 ± 0.11 | 8.11 ± 0.21 | 7.71 ± 0.18 | 7.44 ± 0.08 | 8.32 ± 0.18 | 8.41 ± 0.12 |
| opportunity activities completed | 58.3% | 62.0% | 60.9% | 60.2% | 61.8% | 62.1% |
| social % | 19.51 ± 0.45 | 22.34 ± 0.50 | 22.42 ± 1.23 | 18.26 ± 0.48 | 20.45 ± 0.37 | 21.44 ± 1.17 |
| productive work % | 16.72 ± 0.54 | 18.74 ± 0.48 | 20.34 ± 0.89 | 15.40 ± 0.43 | 16.03 ± 0.70 | 16.91 ± 0.19 |
| rest % | 6.75 ± 2.59 | 5.12 ± 1.40 | 5.70 ± 1.07 | 8.29 ± 0.44 | 5.18 ± 1.05 | 4.81 ± 0.76 |
| sleep % of all time | 32.56 ± 0.61 | 34.47 ± 0.27 | 34.78 ± 0.51 | 32.12 ± 0.06 | 34.30 ± 0.25 | 34.30 ± 0.19 |
| any critical need % awake | 2.24 ± 0.63 | 1.80 ± 0.03 | 0.66 ± 0.13 | 4.09 ± 0.76 | 2.04 ± 0.21 | 0.52 ± 0.12 |
| alive at end | 32.3 ± 0.6 | 37.7 ± 0.6 | 32.0 ± 0.0 | 54.0 ± 0.0 | 53.0 ± 0.0 | 49.3 ± 1.2 |
| deaths | 0 | 0 | 0 | 0 | 0 | 0 |
| step time ms per day | 6344 ± 426 | 8616 ± 375 | 6273 ± 221 | 13223 ± 319 | 15225 ± 122 | 12499 ± 185 |
| save bytes | 4.01 M ± 0.16 | 5.18 M ± 0.04 | 3.78 M ± 0.11 | 9.25 M ± 0.42 | 10.74 M ± 0.20 | 8.40 M ± 0.23 |

Step time was measured with 9 to 18 runs sharing 24 logical cores, so it is comparable only within one batch. Save bytes are format 4.

Other baseline facts, VERIFIED:

- 326 boosters changed the first choice in 1.6 to 2.0% of launches over 36 days.
- Mood by source after clipping, per awake person-tick: home 2.73, pride 0.60, bonds 0.41, relief 0.11, comfort 0.10, fun 0.01,
  recognition 0.01. Total about 4 points against the +25 combined allowance. Pride, bonds, relief, comfort, fun and recognition show
  no clipping. The home figure could not be checked: settled home thoughts do not fade linearly and `remaining()` in `mood.ts` is not
  exported, so the observer's raw value for home is wrong. Home clipping is UNKNOWN.
- Existing individuality: fixed work taste spread evenly across 8 kinds. Hopes: stocked 136, respected 106, family 77, home 20,
  trade 3, none 127 (469 person records at day 36). Learned productivity (`p.payoff`) log-ratio spread 0.42 to 0.58 by kind. Daily
  routines average 6.8 entries of a cap of 8 per person, so the habit store is close to full.

### The previous finding (mood up, travel up, leisure down in two worlds)

| days 1 to 12 | 325 | 326 | change | branch SD |
|---|---:|---:|---:|---:|
| meadow mood | -6.66 | -4.70 | +1.96 | 0.67 |
| river mood | -3.34 | -1.30 | +2.04 | 0.46 |
| forest mood | -4.46 | -2.36 | +2.10 | 0.64 |
| meadow travel | 37.68 | 37.94 | +0.26 | 0.17 to 0.34 |
| river travel | 40.76 | 41.07 | +0.31 | 0.16 |
| forest travel | 38.08 | 37.96 | -0.12 | 0.69 to 0.80 |
| meadow leisure | 2.14 | 2.17 | +0.03 | 0.18 to 0.37 |
| river leisure | 2.96 | 2.85 | -0.12 | 0.06 to 0.25 |
| forest leisure | 2.58 | 3.07 | +0.49 | 0.20 to 0.49 |

The mood rise is three to four branch SDs in every world and is the effect of rules 326. VERIFIED. The travel and leisure differences
in the original table compared one control draw each. With nudge controls, forest travel reverses, the leisure differences sit
inside branch noise, and meadow travel is within about one SD. Only river travel (+0.31, about two SDs) may be a small real effect.
The metric that moved first, and the only one that clearly moved, is mood. LIKELY: the travel and leisure differences are path
divergence. A bigger trend dominates travel: it rises from 38 to 41% at day 12 to 43 to 47% at day 36 as the settlement grows,
in both versions' worlds. That growth, not rules 326, is the travel problem to watch.

## A4. Reuse table

V = verified in code this session. D = taken from `AGENTS.md` or feature docs.

| existing system | stores | effect size now | stage | extend? | src |
|---|---|---|---|---|---|
| `learning.ts` | `p.payoff`: yield against expectation by gather kind | ±6 on gather options | 1 | No. Productive efficiency, kept separate from enjoyment. Read-only input: a low yield is never a dislike. | V |
| `trade.ts` | `p.trade` settled by comparative advantage | +6 on the trade's work | 1, 4 | No for enjoyment (productivity). Yes as a fulfilment area (a trade held). | D, size V |
| `temperament.ts` work tastes (rules 31) | nothing saved, hashed like and dislike from 8 work kinds | ±1.5, only between close work choices | 1 | Founding disposition, read only. Stays as it is. | V |
| `temperament.ts` crowd and alone time | `p.crowd` | alone option for the reserved | 1 | Read only: solitude enjoyment learns from completed alone time, does not replace it. | V |
| `daily_routines.ts` (rules 70) | up to 8 places by day phase, episodes | +3 by diligence | 1, 5 | No. This is habit. Kept distinct from enjoyment. | V |
| `task_experience.ts` | recent failures, preparations, alternatives | -4 retry, +4 or +6 alternative | 1 | No. Failure memory for tasks. Preference frustration must not duplicate it (see A6). | V |
| `leisure.ts` (rules 28) | `p.leisure.recent`, 6 places | change of scene ±2 over 3/4 day, favourite spot ±1.5 hashed, evening +2.5, stroll at most 14 tiles, danger keep-away 12 | 1, 2, 5 | Yes. Its change of scene is the existing fatigue for wander places. Stage 1 fatigue must skip wander places. Stage 2 destination recall reuses `MAX_STROLL` and `DANGER_KEEP_AWAY`. | V |
| `mood.ts` thoughts and `lift()` | 14 thoughts, category ceilings, +25 combined | mood weights social 1+0.6x, effort 1+0.3x, idle 1-0.5x | all | Yes. `lift()` is the single mood write and the appraisal hook point. No new mood ledger. | V |
| `wellbeing.ts` (rules 326) | `p.wellbeing`: 5 object memories, receipts, nights, firsts, contacts, sowings | lifts by category | 1, 2, 5 | Yes. Its event points (made, used, gift, compliment, chat, harvest, relief) are where appraisal records start. Object memories are pointed to, never copied. | V |
| `tool_pride.ts` (rules 325) | completions | pride thoughts | 1, 4 | Read only, through the appraisal record. | D |
| `achievement.ts` (rules 38) | nothing, a thought at completion | achievement thought | 1, 4 | Read only. Already skips the home-goal overlap, the same pattern A6 uses. | V |
| `life.ts` hopes | `p.goal`: kind, progress, done | +4 on serving options, +12 mood 3 days on reaching, -3 while far off | 4 | Yes. Fulfilment extends `p.goal` with one bounded field. Its reach lift is the only mood payout for a reached hope. | V |
| `reputation.ts` | `p.heard`, 30 stories with teller, origin and hops | trust and willingness | 2, 3 | Yes. Communicated memories point to a story. Never a second hearsay store. | V, size V |
| `gathering_knowledge.ts` (rules 324) | up to 4 known gatherings, route organiser, invited, told or saw, place and time as understood | attendance gate | 3 | Yes. This is the actor-local belief anticipation needs for gatherings. No new belief type. | V |
| `traditions.ts`, `occasions.ts` | world traditions and occasions | calls to gather | 3 | Never read directly by a person. Only through rules 324 knowledge. | V |
| `intent.ts` plans, `Commitment` | intentions with steps, promises | plan nudge | 3, 4 | Yes. A plan a person made, or a promise to them, is an anticipation source. | V |
| `lifechanges.ts`, `grief_sit.ts`, `grievance.ts`, `social_memory.ts` | `p.lifeEvent`, grief scenes, grievances with cause and weight, answered requests | social willingness, sitting with the bereaved | 2 | Memories point to these records by id. No copies. | V headers only |
| `decision_ledger.ts` (rules 103) | 8 recent decisions with passed-over options and outcome | inspector only | 1 to 5 | Yes for explanations: a changed ranking can be shown from the ledger entry. | V |
| `decision.ts rankLegal` | additive nudges: plan, trade 6, goal 4, crew 4, gravity 3, dusk, thin store, jitter 1.4, then work taste, routines, task experience | | 1 | Yes. Preference is one more bounded additive term, after the hard filters, never before them. | V |

## A5. Rules numbers

`CURRENT_RULES_VERSION` is 326. `docs/RULES_RANGES.md` has no row above 326. No branch and no worktree has a version of 325 or
higher committed, and the newest worktree copies stop at 324. 327 to 331 are free. VERIFIED. A claim row is added to
`docs/RULES_RANGES.md` with status "claimed, Gate A pending".

## A6. Shared appraisal record

One record per credible outcome event, created only at existing hooks:

- `p.appraisals`: at most 8, oldest dropped first, each dropped after one day or when every consumer has taken it.
  `{ id, tick, area, cause, category, weight, source }`. `id` is `tick*1e5 + actor + sequence`, so it is deterministic.
  `area` is a preference area (fishing, farming, gathering, crafting, building, cooking, exploring, socialising, solitude, music,
  storytelling, playing, caring, a food kind, a leisure place key). `category` is one of completion, achievement, company,
  recognition, meaningful success, frustration, repeated disappointment. `source` is did, saw or told.
- `p.credited`: per consumer (preference, memory, fulfilment) a list of the last 32 taken ids, oldest dropped first.
- Hooks: `lift()` call sites in `wellbeing.ts` and `tool_pride.ts` (they already name category, cause and the person's own
  evidence), `activities.ts endActivity` outcomes for frustration (a failed or interrupted own activity), `achievement.ts`,
  `life.ts` goal reached, `reputation.ts` story accepted (source told).
- Recall, anticipation and adaptation call consumer functions that never create a record. That is the guard against recursion.
- A mood change is attributed to an activity only when its record names that activity's area.

Per-pair decisions against existing credit:

| new consumer | existing credit | decision |
|---|---|---|
| preference | 326 mood lift for the same event | Both take it. The lift is mood, the preference is ranking. Neither pays mood twice. |
| preference | learning yield (`p.payoff`) | Preference never reads yield. A poor catch is productivity, not dislike. Frustration comes only from a failed or interrupted own activity. |
| preference | task experience failure memory | Task experience keeps its -4 retry penalty. Preference takes the same failure at reduced weight (half) and only after repeated failures in one area, so one failure never makes a dislike. |
| preference | daily routines | Preference ignores repetition counts. Habit stays habit. |
| preference | work taste (rules 31) | Not seeded from work taste, which already acts in ranking. Work taste is the founding disposition for the divergence measure. Traits scale learning rate only (0.7 + 0.6 × trait, the 326 convention). |
| memory | 326 object memories | The memory stores the object id. Object scores stay in `wellbeing.objects`. |
| memory | grief, grievance, relations, `p.heard` | Pointer by id only. A told memory needs a `p.heard` story. |
| memory recall | mood | Recall lift uses a new `lift:memory:*` key under existing ceilings, cooldown per memory, never creates a record. |
| fulfilment | `life.ts` goal reached (+12 for 3 days) | Fulfilment pays no mood for a reached hope. It reads the reach and adjusts the person's longer-term weights. |
| fulfilment | achievement and pride lifts | Read only. Milestone ids credited once. |

## A7. Proposed acceptance limits

Limits compare a stage with the same window of the matched baseline (12 days for stage checks, 12 and 36 for the final).
`max(5% rel, 1 SD)` is Ryan's rule. Numbers below are the 12-day values.

| limit | meadow | river | forest | comment |
|---|---:|---:|---:|---|
| travel % at most | 39.84 | 43.13 | 39.86 | 5% relative wins everywhere (1.9 to 2.1 points, 3 to 13 SDs). |
| discretionary time % at least | 39.47 | 45.28 | 47.24 | Proposed as the "actual discretionary leisure" measure. |
| any critical need % at most | 2.87 | 1.83 | 0.78 | baseline + 1 SD |
| deaths | 0 | 0 | 0 | Any death in a stage run is investigated for cause. |
| alive at end at least | 31.8 | 37.1 | 32.0 | baseline - 1 SD |
| save bytes at most | 4.62 M | 5.95 M | 4.35 M | +15% |
| step time | | | | +10% against a 326 control run in the same batch |

Where I think the rule is wrong:

1. Travel. 5% relative is 1.9 to 2.1 points, between 3 and 13 times the branch SD. It would pass an effect five or six times the
   size of the river change that raised the concern. Proposed: keep 5% as the hard limit and add an investigation trigger at +2 SD.
2. Critical needs and population. Three branches give SDs of 0.03 (river critical needs) and 0 (forest population). One extra
   person-tick of cold or one lost newcomer would fail the stage. Proposed floor: critical needs `max(1 SD, 10% relative)`,
   population `max(1 SD, 1 person)`.
3. Leisure. The label share (2 to 3%) is a poor target: 5% relative is under one SD. Proposed: use discretionary time as the
   limited measure, report the label share only.
4. Concentration. With no preference system, 7 to 12 people per run already exceed 60% of opportunity starts on one activity kind,
   all on `socialize`, which covers chats, asks, help and household talk. As written the trigger fires every run. Proposed: count
   by preference area, not activity kind, and trigger when the count rises above the baseline count for that run.
5. Runtime. Absolute step times shift with machine load. Proposed: always pair each stage run with a 326 control in the same batch.
6. Mood clipping by source cannot be reported for home without reading `remaining()` from `mood.ts`. Proposed: export it for
   observers in Stage One's commit (no behaviour change), so the accounting can be complete.

## A8. Plan for Parts B and C

| stage | rules | extension point | saved state (absent below N) | lab arm | main risks |
|---|---|---|---|---|---|
| 1 learned preferences + first half of adaptation | 327 | `rankLegal`, one additive term after hard filters, beside work taste | `p.appraisals` (8), `p.credited` (3 × 32), `p.prefs` (one value -100 to 100 per area seen, at most 16 areas), `p.exposure` (per area, decays) | `rich-no-327` | Lock-in on socialize, double counting with task experience, fatigue applied twice to wander |
| 2 emotional memories | 328 | `wellbeing.ts` event points, recall on activity start and perception change, indexed by person id, place cell and area | `p.memories` (16, significance, recency, pointer ids) | `rich-no-328` | Per-tick scans, recall lift displacing other thoughts |
| 3 anticipation | 329 | rules 324 gathering knowledge, plans, commitments | `p.anticipations` (4, each with its source route) | `rich-no-329` | Reading the world schedule, waiting instead of working |
| 4 fulfilment | 330 | `p.goal` plus one bounded field | one field on `p.goal` | `rich-no-330` | A parallel goal system, double mood payout |
| 5 adaptation completion | 331 | consumers of Stages 2 to 4 | per-area familiarity on existing records | `rich-no-331` | Diminishing essential benefits, deprivation loops |

Stage One fatigue: an exposure count per area rises on each completed activity of that area and decays over two days. It lowers
current appeal by up to the preference's own size and never changes the stored preference. Wander places are skipped because
`leisure.ts` change of scene already does this for them. The 36-day repetition test uses the section 4 definition, counted by area.

Stage One bound: ±6 at most, the size of the learning and trade nudges, scaled by strength. A strong preference needs at least
four credited events, and one event moves the value by at most 15.

Held back: Stage Two recall does not choose leisure destinations in its first version. Part A shows the 326 travel rise is mostly
noise, but travel itself is 43 to 47% of waking time by day 36. Destination recall should arrive as its own switched part, measured
against the travel limit with its own arm, after Stage Two's first check.

Tests per stage follow section 6, including the two-similar-inhabitants divergence test, the hunger and danger override, the
informed and uninformed anticipation pair, and the deprivation test for Stage Five.

## Dated decisions

- 19 December 2026, Ryan: GATE A APPROVED. Free time is sufficient. The six limit changes in A7 are accepted. Stage One taste bound 6.
  Destination recall waits for its own switched part after Stage Two.
- 19 December 2026, Ryan (option 3 after the Stage One hard stop): the rules 327 rise in critical-need time is accepted as a dated
  change to that limit. Later stages are judged against the accepted rules 327 head for critical needs.

## Open questions for Ryan (answered 19 December 2026, see Dated decisions)

1. Confirm "structurally insufficient" is answered no, so Part B may start.
2. Accept or reject the six limit changes in A7.
3. Accept a Stage One taste bound of 6, knowing it will move work and company choices and rarely recreation.
4. Accept that destination recall waits for its own switched part after Stage Two.
5. Allow a test-only export of `remaining()` from `mood.ts` (no behaviour change, inside Stage One's work).
