# Ordinary-world chain audit at rules 284

28 November 2026. Simulation source b09f30a3. Three normal villages, twelve founders each, arrivals off, twenty days (48,000 ticks). The comparison below starts from six existing rules-256 saves raised to 284, with eight days in each sleep arm.

| Seed | Customer leads (full / partial / lapsed / open last seen) | Handover proposals | Grain harvests / units | Direct plot-to-pack bites / all raw grain bites | Egg or milk bites | At dusk away / housed | Also away at midnight / blocked then |
|---|---|---:|---:|---:|---:|---:|---:|
| meadow | 1 / 1 / 3 / 0 | 0 | 53 / 191 | 43 / 197 | 2 | 82 / 232 | 6 / 0 |
| aspen | 0 / 4 / 4 / 1 | 0 | 25 / 88 | 15 / 140 | 4 | 70 / 233 | 2 / 0 |
| river | 0 / 1 / 7 / 1 | 2 | 97 / 294 | 40 / 307 | 4 | 76 / 243 | 4 / 0 |

Each customer ask and handover has a unique ID. Open last seen includes records still pending and records lost through retention. Direct plot bites require a harvest into an empty grain slot and no subsequent non-harvest incoming grain. Mixed stocks, milling, baking and shared meals lack this attribution. Dusk uses sunset and eight tiles from an owned home. A midnight repeat measures distance at both observations. A blocked activity can have causes other than a failed journey home.

| Clock hour | Mean hunger score (0 is empty) | Samples below 30 / living people sampled |
|---:|---:|---:|
| 0 | 63.40 | 2 / 730 |
| 1 | 62.21 | 2 / 730 |
| 2 | 60.94 | 3 / 730 |
| 3 | 59.60 | 3 / 730 |
| 4 | 58.42 | 5 / 730 |
| 5 | 57.11 | 7 / 730 |
| 6 | 55.88 | 9 / 730 |
| 7 | 61.39 | 7 / 731 |
| 8 | 63.53 | 6 / 729 |
| 9 | 64.90 | 8 / 729 |
| 10 | 65.04 | 8 / 729 |
| 11 | 65.59 | 8 / 729 |
| 12 | 66.39 | 4 / 729 |
| 13 | 66.77 | 5 / 729 |
| 14 | 66.89 | 5 / 729 |
| 15 | 66.97 | 1 / 729 |
| 16 | 66.94 | 0 / 729 |
| 17 | 66.92 | 0 / 729 |
| 18 | 66.87 | 0 / 729 |
| 19 | 66.41 | 0 / 729 |
| 20 | 66.72 | 0 / 729 |
| 21 | 66.83 | 1 / 729 |
| 22 | 65.84 | 2 / 729 |
| 23 | 64.68 | 1 / 730 |

| Matched save | First paid nutrition hour, sleep on / off | Mean hunger score, on / off |
|---|---:|---:|
| aspen-day48 | 10.85 / 7.67 | 62.61 / 61.83 |
| aspen-day96 | 10.49 / 7.79 | 64.40 / 64.36 |
| gen-4-day48 | 10.19 / 7.03 | 63.66 / 63.77 |
| gen-4-day96 | 10.66 / 8.26 | 63.51 / 63.46 |
| river-day48 | 10.67 / 7.57 | 63.44 / 63.88 |
| river-day96 | 10.67 / 8.53 | 57.46 / 56.63 |

The first-intake statistic covers person-days with paid nutrition on full calendar days. Days without a bite are outside that denominator. Hourly hunger includes everyone alive at sampling. Day 48 and day 96 from each seed share a history. Only the night-sleep switch differs within each pair. These descriptive comparisons cannot isolate the effect of first-meal timing from subsequent changes in sleep, activity and access to food.

### Where the morning hunger difference occurs

For each clock hour, the following values give the mean sleep-on minus sleep-off hunger score across the six matched saves, weighting saves equally. A negative value means people were hungrier with night sleep.

0 through 3 h: 3.66, 2.93, 1.18, -0.84

4 through 7 h: -3.13, -4.92, -7.04, -3.43

8 through 11 h: -1.43, -0.38, 0.07, 0.02

12 through 15 h: 0.08, 0.16, 0.14, 0.30

16 through 19 h: 0.30, 0.49, 0.63, 1.35

20 through 23 h: 2.62, 3.77, 4.14, 4.01

## What the chain counts mean for the queue

One of 23 customer leads was fully supplied, six were partly supplied, fourteen lapsed and two were open when last observed. A repair or apprentice job routed through customers should count how much the customer actually receives. A successful conversation alone would have classified six short deliveries as complete.

The three villages produced 573 grain units in 175 harvest transfers. At least 98 raw-grain bites were attributable to a plot through the eater's own pack. Another ten bites used eggs or milk. The output does not identify every origin once food is pooled or baked. These runs demonstrate ordinary farm-to-meal uptake and leave the household share of processed food unresolved.

River supplied both handovers. In proposal 4118 the helper declined because they already had work to finish. In 4278 the helper accepted, then reported failure while one stone short of making the rod. Neither helper completed the transferred undertaking. Items 8 and 11 need to preserve these outcomes and give a later keeper a way to act on a real shortage.

At sunset, 228 of 708 housed-person observations were more than eight tiles from home. Twelve were also away at midnight, and none had a blocked activity at that instant. This sample gives little basis to advance guest beds as a remedy for failed travel. It does not cover homeless people or prove that the other 216 went straight home.

Ryan selected a completed grief visit or successful fetch-home for item 3. The existing grief scene records a completed visit. It records no food changing hands. The successful fetch-home route can leave a personal relationship note even without a public party event. Across replays of the three villages there were zero public successful fetch-home or grief-sitting events. Their final hashes matched the original runs. For an eventual repayment, use an actual completed act and identify its beneficiary and helper. Keep the deferred search repair separate.

Item 4 already has identified tools, lenders, borrowers, return promises and inheritance when a lender dies. The proposed increment is household storage of the borrowed tool and a later choice based on the borrower’s repayment history. Items 9, 13 and 16 still need the provenance and shared-place checks in the accepted queue. This audit supplies no new reason to move the later dependent items ahead of their prerequisites.

## Reproduction

For a fresh village, run `node node_modules/vite-node/dist/cli.mjs scripts/queue_chain_audit.ts -- --seed aspen --people 12 --days 20 --out <result.json>`. For each of the six mature saves, substitute `--load <file> --rules-up 284 --days 8 --sleep on`, then repeat with `--sleep off` and a separate output. Each result carries the input settings, tick bounds, hourly denominators, terminal hash and conservation check. The source data, report generator and breakfast opportunity probes are in `C:\dev\lw_labs\queue284`. The ordinary benchmark independently reached Aspen’s hash `eb1e9c40` at tick 48,000.

## First meal decision

All six saves had later first bites with night sleep. The largest hourly difference was at 06:00, when hunger was 7.04 points lower on average. By 10:00 the difference was 0.07. The earlier lab measured the living population at the end of an integer-day run, 07:12 on the world clock. Treat the finding as a dawn effect.

A further three-day check in each day-48 settlement sampled every 25 ticks from 06:00 to 09:00. Across 826 observed person-mornings (including the partial first and last mornings), 17 included an awake person below 30 hunger. Twelve of those included the person within eight tiles of their home. None had three food portions in that home's store at that time. At the broader threshold of 60, 568 person-mornings qualified, 485 included the person near home, 51 included three portions at home and 47 also had an awake housemate nearby. Individual packs and other household buildings were outside this stock check. These counts establish occasional opportunities for a social breakfast. They provide little support for building it as a remedy for severe dawn hunger under the proposed short-larder rule. Hold item 2 and proceed to item 3.

Ryan subsequently selected shared breakfast for its social value where food and company are available. This supersedes the provisional hold. The severe-hunger counts above still stand.
