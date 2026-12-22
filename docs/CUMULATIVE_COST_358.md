# Cumulative simulation cost through Rules 358

22 December 2026, local main ec615344 with existing working changes. Normal Meadow,
28 founders, immigration, integrated dynamics. No mechanics or save changes.

Later the same day the cost was reduced. See the
[performance programme](SIMULATION_PERFORMANCE_OPTIMISATION.md). This page
records the state before it.

## Where the time went

[Published timings](OBSERVATION_SAVE_TIMING.md) put 358 against 326 at +12.36%
over 36 days, above the +10% engineering budget in all three waves. The same
comparison for 331 was already +9.82%. The final 358/357 change was +1.91%.
These medians cover different histories and cannot be added.

I regrouped the [three live waves](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/timing/)
by day. Each row uses the median of three ratios of summed step times over
control and four nudges. The last column divides the time ratio by the ratio
of summed end-of-day living counts. This approximates work per resident
and includes shared costs, density and changes in behaviour. It cannot
attribute a causal fraction to population. The original budget still applies
to total time.

| Days | 358 vs 326 time | Resident counts | Time per resident |
|---|---:|---:|---:|
| 1–12 | +9.77% | +3.25% | +6.31% |
| 13–24 | +18.04% | +8.17% | +9.13% |
| 25–36 | +9.23% | +6.98% | +2.11% |
| 1–36 | +12.36% | +6.41% | +5.59% |

## CPU samples

I bundled the working simulation with esbuild and ran Node 24.19.0 Inspector
at a requested 1 ms interval. Ten parallel processes each replayed 4,800
ticks from day 12 and another 4,800 from day 36 of live wave 1. All 20
starting hashes and all 20 day 13/14 hashes matched. Days 37–38 are new
continuations beyond the archive. Nudges 2 and 4 repeated histories and
remain in the totals. One preliminary 358 control overlapped the batch,
finished first and was replaced by the batch control with identical hashes.
Use sampled shares for diagnosis. Keep the [repeat protocol](STEP_TIMING.md)
for budget decisions.

| Inclusive share of samples under stepWorld | 326 days 13–14 | 358 days 13–14 | 326 days 37–38 | 358 days 37–38 |
|---|---:|---:|---:|---:|
| Perception | 33.44% | 31.78% | 33.28% | 33.26% |
| Spatial queries including callbacks | 29.33% | 27.45% | 29.40% | 29.65% |
| Option collection in decisions and reviews | 21.39% | 20.94% | 22.43% | 21.82% |
| Activity execution | 6.24% | 7.73% | 5.11% | 6.86% |
| Warmth experience within activities | 0.07% | 1.54% | 0.02% | 1.87% |
| Describing visible people | 3.93% | 4.55% | 3.76% | 4.69% |

Rows overlap. Spatial queries include observing nearby objects and people.
A large share identifies leverage even when both versions pay it. The
warmth path stands out for growth but accounts for under 2% of recent
samples. The full profiles include JIT effects and exclude samples outside
stepWorld from these percentages, including separately attributed GC.

## Browser stress test

Chrome 159.0.8154.113 on this Windows host, simulation only, Rules 358
control. Restore each snapshot at each rate, run 120 warmup ticks then
time the next 600 individually. Normal then 4× CPU throttling via CDP.
Each pair ended with matching hashes (792e4ff1 and 55d6650e).

| Starting save | CPU throttle | Mean ms/tick | p95 | p99 | Ticks over 16.67 ms |
|---|---:|---:|---:|---:|---:|
| Day 12, 35 alive | None | 2.05 | 4.4 | 6.2 | 0/600 |
| Day 12 | 4× | 8.40 | 16.5 | 22.5 | 30/600 |
| Day 36, 62 alive | None | 4.87 | 9.0 | 11.1 | 0/600 |
| Day 36 | 4× | 23.87 | 43.4 | 55.2 | 411/600 |

At [10 ticks/s](../src/sim/constants.ts), the older throttled case consumes
about 239 ms per second at 1× and 955 ms at 4× playback before drawing,
input or saving. The [12 ms catch-up limit](../src/app/game.ts) checks
between ticks after the smooth allowance. It cannot interrupt a slow tick.
A tick crossing a 60 Hz frame interval indicates risk, not a measured dropped
frame. One desktop throttle setting cannot predict Android WebView performance,
thermal limits or sustained frame rates. No physical device was tested.

## Next performance work

1. Start with [perception](../src/sim/perception.ts) and
   [observation](../src/sim/knowledge.ts). Count repeated descriptions of
   the same person and static snapshots within a tick. Check which inputs
   change between observers before reusing any result. Preserve visibility,
   ordering, fresh beliefs and mid-tick changes.
2. Trace [option collection](../src/sim/decision.ts) during activity review
   and fresh decisions separately. Look for repeated reads of unchanged
   inputs. Also measure [thermal protection](../src/sim/task_warmth.ts)
   during work and sleep before changing how it is computed.
3. Compare a candidate with unchanged 358 on identical histories, including
   hashes, reference saves and daily records. Repeat the cumulative budget
   comparison. On a phone, replay both control saves with the viewer running
   at 1× and 4× and record achieved ticks/s, frame times and input delay
   after sustained use. Keep the population, rules and observation cadence intact.

[Local evidence and scripts](file:///C:/dev/lw_labs/cumulative-358-20261222/)
include archive.cjs and archive.json, run.cjs, the bundled simulation,
20 CPU profiles and tick traces, summary.cjs and summary.json, browser.cjs,
web.js, chrome.json and inspect.cjs. The archive script takes the timing
directory. The replay and browser scripts take its live-1 directory, with
the replay also taking a draw folder name. Run the browser script from the
repo root and the analysis scripts in the evidence directory. Use a fresh
output directory for a repeat.
