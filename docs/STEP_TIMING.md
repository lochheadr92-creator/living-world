# Measuring changes in simulation step time

22 December 2026. This is the method chosen for the reassessment of the
Meadow results. The project budget remains +10%. Measurements support
an engineering assessment. A measurement alone cannot approve a release.

## What is compared

Use the [existing observer](../scripts/free_time_observe.ts) on the same
machine and Node version throughout. Its timer surrounds only `stepWorld`.
It rounds each day's sum to milliseconds once. Setup, the observer's
option queries, serialization and disk writes are outside this timer.
They can still affect machine load, which is one reason to repeat.

1. Choose the seed, versions, comparisons, horizon and immutable observer
   bundles before the first wave. Use an observer from the appropriate
   source tree. Private versions require their own bundle. Start from a
   normal 28-person rich natural world with immigration. Each version
   gets control and nudges 1 through 4, always including repeated histories.
2. Start all versions and all five draws in a group together. Rotate the
   order of draw starts and version starts. Each draw runs in a fresh
   process. Finish the group before starting the next one. Run the same
   sequence three times. Use four versions per group on this 24-thread
   host. Avoid unrelated heavy loads and record competing work.
3. A 36-day study reports days 1–12 and 1–36 from the same worlds.
   A 12-day study stops at the original short cutoff. For each wave and
   cutoff, sum step milliseconds across all five draws and all days for
   each version. Divide the candidate total by its matched baseline total.
   This is the ratio of mean milliseconds per simulated day for these
   equally sized samples. Never pool across seeds, builds or waves.
4. Report all three ratios and compare their **median** to 1.10 before
   rounding. Flag any comparison that crossed the limit between runs.
   A median inside budget with a crossing still shows variability. Show
   the first three draws separately to compare with older short reports.
   These are repeated timings of the same histories, with no additional
   evidence about which lives or deaths are likely.
5. Reject incomplete waves, changed files, mismatched settings, missing
   or nonpositive times, and any change to the daily record apart from
   timing or to either saved world between repeats. Preserve failed
   attempts. Restart in a fresh directory so an old fast draw cannot
   replace a slow one. Historical batches remain on record separately.

## Reproduction

Run from the checkout used to build the observer. Choose an existing
parent directory and a fresh output directory. This example runs only
the live group. The study's complete input plans are linked in the report.

```powershell
node node_modules/esbuild/bin/esbuild scripts/free_time_observe.ts --bundle --platform=node --format=esm --target=node22 --outfile=C:/dev/lw_labs/observer.mjs
```

Save the following JSON as `C:/dev/lw_labs/study.json`.

```json
{
  "seed": "meadow",
  "days": 36,
  "groups": [{
    "name": "live",
    "cwd": ".",
    "bundle": "C:/dev/lw_labs/observer.mjs",
    "versions": [326, 331, 357, 358],
    "pairs": [[331, 326], [357, 326], [358, 326], [358, 357]]
  }]
}
```

```powershell
node scripts/repeat_timing.mjs C:/dev/lw_labs/study.json C:/dev/lw_labs/new-timing
node --experimental-strip-types scripts/timing_report.ts C:/dev/lw_labs/new-timing
```

The [runner](../scripts/repeat_timing.mjs) saves its source, a copy and
digest of each bundle, the plan and one file digest per worker. The
[report](../scripts/timing_report.ts) verifies these and emits the total
step milliseconds at each cutoff, ratios, median, range, crossings and reference save
ratios. Each pair is candidate first, then baseline. A successful command
means the evidence was readable and consistent. Inspect `withinBudget`
and `straddles` independently. See [tests](../tests/timing_report.test.ts).
