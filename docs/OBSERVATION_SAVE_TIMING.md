# Animal identification, save size and step time

22 December 2026 · Living World · local main `ec615344`, dirty working
Rules 358. This report follows the assessments of [331 and the private
programme](RULES_331_339_REASSESSMENT.md) and [358](FIRE_CHECK_358_REASSESSMENT.md).
The [life-outcomes decision](DEVELOPMENT_POLICY.md#life-outcomes-and-regressions)
remains in force. A death, a particular survivor count or a change in exposure
is evidence to investigate. No death limit was used.

## Animal identification

The AI observation used a constant wolf label for every animal sighting and
every visible animal target. A deer hunt could tell the player to hunt a wolf.
This fault was in the information shown to a controller. The simulation had
already distinguished these animals in the observer's beliefs.

[Observation 20](INHABITANT.md#animal-sightings-22-december-2026) now gives
consistent names in the sighting, hunt target and remembered records. It
distinguishes deer, wolf, sheep, cow, goat, pig and chicken using only the
observer's records. Missing or ambiguous species remain unknown. The live
family-knowledge checks remain in place. An independent run of the same
staged scenes on each build produced the same [animal labels](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/species.json).
The [manual reader](../scripts/inhabit/live.mjs) now retains intervening stock
guidance and profile fields when it formats the packet.

Before the change, 17 of the 20 initial cases failed. The new
[tests](../tests/inhabit_animals_20.test.ts) pin 38 observation outputs and
84 prompts from the live predecessor, with and without scores. They check
the four new modes, scripted replay, hidden data access, the manual reader
and all three write formats. Old transcripts retain their historical wording.
No new simulation rules or changes to hunting were needed.

## What a save now costs

[Format 6](SCALING.md#product-save-format-6-22-december-2026) stores repeated
fields together. Grouping does not merge different people's knowledge.
A preliminary run exposed a fallback on negative flood ids that made the
first two files larger. Both were kept in the [preliminary log](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/storage.log).
The corrected writer handles signed ids and the complete comparison started
afresh. No original save was edited.

Mean compressed bytes across all five registered draws for live Rules 358,
using the same Node gzip settings in both columns. Reductions use unrounded means.

| Settlement | Day | Format 5 | Format 6 | Reduction |
|---|---:|---:|---:|---:|
| Meadow | 12 | 479,044 | 413,213 | 13.74% |
| River | 12 | 581,502 | 476,312 | 18.09% |
| Forest | 12 | 446,391 | 389,023 | 12.85% |
| Meadow | 36 | 1,287,393 | 945,237 | 26.58% |
| River | 36 | 1,441,621 | 1,019,689 | 29.27% |
| Forest | 36 | 1,009,627 | 765,572 | 24.17% |

Across those 30 samples, gzip bytes fell from **26,227,889 to 20,045,234**
(23.57%). Uncompressed JSON fell from 173,082,407 to 153,437,611 bytes.
Every check in the wider comparison reduced both JSON and compressed size.

* The live build covered 326, 331, 357 and 358. A separate in-memory
  [storage-only adaptation](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/bundle-save.cjs) covered the private
  build's 326, 331, 338 and 339. It used that build's loader, validators and
  rules. No private checkout files changed and the live loader still rejects
  private rule numbers. For private 339, day-36 Meadow gzip fell from
  1,338,501 to 982,806 bytes in this experiment.
* Each build covered two cutoffs, three settlements and five draws. Across
  **240 checks**, 210 input paths contained 144 distinct byte streams.
  Repeated histories and shared inputs remain in the results.
  Every format-6 load reproduced the original format-4 file and the old
  client's format-5 bytes exactly. The new encoding reproduced itself.
  The format-5 upgrade, world hash and conservation checks passed throughout.
* The day-36 control in each version, settlement and build continued for
  120 ticks on the old reader and on the new reader. All 24 comparisons
  matched in full reference bytes, fingerprint and conservation. This is
  evidence for these histories. No finite sample proves every possible save.
* [Comparison code](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/storage.cjs) · [per-file digests and sizes](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/storage-storage-final.jsonl)
  · [aggregates](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/storage-summary.json)

### Browser storage and continuation

A [Chrome test](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/browser-storage.cjs) used the real save and load
functions with IndexedDB in an empty, temporary profile. Each run opened a
Rules 358 day-36 control from the earlier lab. The new build read a manual
save from the old writer, wrote a new manual save and autosaved the next
tick. After a page reload it recovered both slots separately. All three
manual saves reproduced the original reference bytes and the old format-5
bytes. All three autosaves matched their expected tick. Manual, automatic
and uninterrupted copies matched at tick 86,520 with resources conserved.

| Chrome 159 · control | Previous manual bytes | New manual bytes | Reduction |
|---|---:|---:|---:|
| Meadow | 1,367,669 | 1,005,870 | 26.45% |
| River | 1,467,990 | 1,035,157 | 29.48% |
| Forest | 1,089,676 | 807,998 | 25.85% |

These [three controls](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/browser-verify.json) use Chrome's gzip
implementation. The table above covers five draws per settlement in Node.
The [first browser attempt](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/browser-verify.log) failed. The test
passed a live world to a separately bundled writer, whose random-number
generator class differed. The [first mismatch](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/browser-verify-diff.log)
was the RNG encoding. The corrected check loads the same input in each
bundle and transfers only saved bytes between them. No application change
was required. This test covers Chrome storage and continuation in the same
browser. It cannot establish identical evolution across different engines.

### Save and load time

After the full suite exited, a separate Chrome run used those same three
controls. Each settlement got one warm-up pair, then five alternating
pairs of manual saves and loads using each build's own reader. Each load
had to recover the original reference bytes. The clock covered the product
functions, including validation, compression, IndexedDB and the load-time
tick check. Rendering and menu interaction were outside the test.

| Median milliseconds | Old save | New save | Old load | New load |
|---|---:|---:|---:|---:|
| Meadow | 499.4 | 448.6 | 529.9 | 500.6 |
| River | 515.7 | 478.7 | 581.4 | 584.7 |
| Forest | 382.2 | 358.7 | 419.9 | 380.1 |
| All 15 measurements per format | 482.9 | 448.6 | 529.9 | 500.6 |

In this [Chrome sample](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/browser-time.json), overall median save
time fell 7.1% and load time fell 5.5%. The River median load took 3.3 ms
longer. These small samples cannot guarantee a speedup for every world.

A separate [Node check](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/storage-time.cjs) isolated serialization,
gzip, decompression and loading without IndexedDB or the product's extra
verification pass. Across the [15 trials per format](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/storage-time.json)
the median encoding cost rose from 111.7 to 119.6 ms. The smaller output
compressed faster. Combined encoding and gzip fell from 249.2 to 222.7 ms,
and decompression plus loading fell from 426.5 to 391.7 ms. Medians for
different stages need not add to the combined median.

### The reference-size limit

The original +15% budget measures format 4, which also protects immutable
continuation references. Changing a product writer cannot rewrite this
history. Day-36 Meadow still measures **+11.72% at 331**, **+21.19% at
private 338**, **+21.47% at private 339**, **+14.90% at 357** and
**+15.82% at 358** against 326. The 339 increment over 338 is +0.23%.
The 358 increment over 357 is +0.81%. The first-three-draw 358 comparison
with 326 also remains above budget at +17.75%.

Actual storage growth also deserves a like-for-like comparison. When both
sides use format 6, day-36 Meadow gzip grows by 16.95% at 358 and 21.60%
at private 339 against their respective 326 baselines. These percentages
describe compressed storage. The project has no separate gzip threshold.

## What the repeated timings establish

These are changes in **Meadow step time**. Positive numbers mean slower
steps. [The protocol](STEP_TIMING.md) uses three matched waves, with all
five registered draws in each. The primary assessment compares the median
of the three unrounded ratios to **+10%**. Bold medians exceed that limit.
A dagger marks a comparison where individual runs crossed it. The last
column is the median using only the first three draws for comparison with
earlier reports. No new results were selected from the older batches.

| Build | Rules | Days | Run 1 | Run 2 | Run 3 | Median | First 3 median |
|---|---|---:|---:|---:|---:|---:|---:|
| Live | 331 / 326 | 12 | +12.25% | +12.92% | +8.36% | **+12.25%** † | +5.49% |
| Live | 331 / 326 | 36 | +9.82% | +11.64% | +8.55% | +9.82% † | +6.48% |
| Live | 357 / 326 | 12 | +9.63% | +9.93% | +9.04% | +9.63% | +8.52% |
| Live | 357 / 326 | 36 | +9.55% | +10.25% | +9.54% | +9.55% † | +8.74% |
| Live | 358 / 326 | 12 | +7.55% | +9.77% | +13.49% | +9.77% † | +9.32% |
| Live | 358 / 326 | 36 | +10.04% | +12.36% | +13.18% | **+12.36%** | +12.82% |
| Live | 358 / 357 | 12 | −1.89% | −0.14% | +4.08% | −0.14% | −0.71% |
| Live | 358 / 357 | 36 | +0.45% | +1.91% | +3.32% | +1.91% | +2.38% |
| Private | 331 / 326 | 12 | +12.00% | +7.39% | +9.83% | +9.83% † | +8.31% |
| Private | 331 / 326 | 36 | +10.92% | +8.16% | +10.67% | **+10.67%** † | +9.67% |
| Private | 338 / 326 | 12 | +16.29% | +15.51% | +14.34% | **+15.51%** | +12.94% |
| Private | 338 / 326 | 36 | +11.75% | +11.20% | +11.40% | **+11.40%** | +9.28% |
| Private | 339 / 326 | 12 | +16.62% | +17.23% | +13.39% | **+16.62%** | +11.89% |
| Private | 339 / 326 | 36 | +11.93% | +11.54% | +11.21% | **+11.54%** | +8.54% |
| Private | 339 / 331 | 12 | +4.13% | +9.17% | +3.24% | +4.13% | +2.37% |
| Private | 339 / 331 | 36 | +0.91% | +3.13% | +0.49% | +0.91% | −1.03% |
| Private | 339 / 338 | 12 | +0.28% | +1.49% | −0.83% | +0.28% | −0.02% |
| Private | 339 / 338 | 36 | +0.16% | +0.30% | −0.17% | +0.16% | −0.28% |

**331 is sensitive to measurement conditions.** In the live build its
day-12 median exceeded budget and its day-36 median stayed inside.
The private build showed the reverse. All four comparisons crossed the
line across repeats. The original one-off timing concern therefore has
a reproducible method and a mixed result. One favourable run cannot
establish a general pass. No evidence here identifies a specific defect
in adaptation or invalidates the earlier tests of what it does.

**Cumulative runtime remains over budget.** Every full five-draw run
put 338 and 339 above 326 by more than 10% at both cutoffs. All three
358 runs exceeded that limit at day 36. The 357 day-36 median was inside
but individual measurements crossed the limit. The small 339 over 338
and 358 over 357 deltas stayed inside budget in all repeats. These
comparisons locate when a cost was present. Differences between complete
world trajectories cannot isolate CPU time spent in any one function.

The live and private builds used separate frozen observers. Within each
group 20 workers ran together on the same 24-thread Windows host under
Node 24.19. Worker start order rotated. The first live and private waves
overlapped some lower-priority storage checks, and the first live wave
also overlapped focused checks and type checking. Other host activity
was uncontrolled. The production build and full suite were queued after
the timed runs. These are elapsed step times under load. They do not
measure frame rate, save latency, or the cost of a single player session.

The [main plan](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/timing/plan.json) and
[three-wave report](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/early-main.json) cover 120 timed worlds.
The report validated file digests, daily histories apart from step times
and both saved cutoffs across repeats. A [separate comparison](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/timing-agreement.json)
matched all 4,320 daily hashes, life records and reference sizes and all
240 saved files to archived runs. River and Forest retain their earlier
runtime measurements. New timings targeted the disputed Meadow comparisons.

### Private 12-day comparisons

The original 334 measurement was just over the line at +10.003%.
The [short study](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/middle/plan.json) kept that horizon and used
the same protocol and private bundle. Its [report](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/middle-report.log)
covers another 60 runs. A [check against the original archives](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/middle-agreement.json)
matched 720 daily hashes, life records and sizes, plus 60 saved worlds.
Some report verification overlapped the short timings on spare cores.

| Build | Rules | Days | Run 1 | Run 2 | Run 3 | Median | First 3 median |
|---|---|---:|---:|---:|---:|---:|---:|
| Private, short | 333 / 326 | 12 | +11.70% | +12.66% | +11.76% | **+11.76%** | +11.45% |
| Private, short | 334 / 326 | 12 | +12.43% | +11.84% | +11.97% | **+11.97%** | +11.05% |
| Private, short | 335 / 326 | 12 | +13.16% | +11.97% | +12.48% | **+12.48%** | +10.43% |
| Private, short | 334 / 333 | 12 | +0.66% | −0.73% | +0.18% | +0.18% | +0.02% |
| Private, short | 335 / 334 | 12 | +0.64% | +0.12% | +0.46% | +0.46% | +0.46% |

All three versions exceeded the cumulative runtime budget in all three
waves. Most of that difference was already present by 333 in this
build and sample. The separate 334 and 335 steps were each small. This
does not identify 333 as the first costly version. No 332 arm ran in
the new short comparison.

### Time per simulation tick

Each entry gives the average milliseconds per tick in waves 1, 2 and 3.
The denominator is five draws × days × 2,400 ticks. Compare versions
within the same study and wave. For example, in the second live wave
over 36 days, 326 took 6.342 ms per tick and 358 took 7.126 ms. Their
paired ratio gives the middle result of the three comparisons, +12.36%.
The time per tick includes the effect of changing populations over the
course of these worlds.

| Study | Rules | Days 1–12, ms per tick | Days 1–36, ms per tick |
|---|---:|---|---|
| Live | 326 | 3.792 / 3.688 / 3.753 | 6.872 / 6.342 / 6.877 |
| Live | 331 | 4.257 / 4.165 / 4.067 | 7.546 / 7.080 / 7.464 |
| Live | 357 | 4.157 / 4.054 / 4.092 | 7.528 / 6.992 / 7.533 |
| Live | 358 | 4.079 / 4.048 / 4.259 | 7.562 / 7.126 / 7.783 |
| Private | 326 | 3.773 / 3.681 / 3.768 | 6.479 / 6.359 / 6.533 |
| Private | 331 | 4.226 / 3.953 / 4.138 | 7.187 / 6.878 / 7.231 |
| Private | 338 | 4.388 / 4.252 / 4.308 | 7.241 / 7.072 / 7.278 |
| Private | 339 | 4.400 / 4.315 / 4.273 | 7.253 / 7.093 / 7.266 |
| Private, short | 326 | 4.217 / 4.057 / 3.992 | — |
| Private, short | 333 | 4.711 / 4.570 / 4.461 | — |
| Private, short | 334 | 4.742 / 4.537 / 4.469 | — |
| Private, short | 335 | 4.772 / 4.542 / 4.490 | — |

## What happened to the inhabitants

The repeats reproduced the same lives. Counting only one wave of each
build avoids counting each event three times. The five Meadow draws
contain four distinct daily hash histories per version. These are recorded
causes, which can miss other contributing conditions.

| Rules | Deaths in five Meadow draws through day 36 | After grouping identical histories |
|---|---|---:|
| 326 | 1 fever | 1 |
| 331 | 5 exposure, 1 fever, 1 old age | 6 |
| Private 338 | 5 exposure | 4 |
| Private 339 | 5 exposure | 4 |
| 357 | 2 exposure | 1 |
| 358 | 2 old age | 1 |

There were no deaths through day 12 in the separate 326, 333, 334 and
335 comparison. [Per-draw counts and histories](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/meadow-life.json)
are specific to Meadow. The earlier [three-settlement evidence](FIRE_CHECK_358_REASSESSMENT.md)
still includes the fatal wolf injuries in River and the Forest deaths.
No intervention changed these outcomes. The original 331 evidence
distinguishes recorded causes from contributing cold and hunger.
Replaying these same histories cannot establish a general survival effect.

## Remaining issues by version

* **331.** The adaptation mechanism still passes its earlier checks. Its
  cumulative timing result varies across cutoffs and builds. Save size
  remained inside the reference budget. The old outcome-only hold stays
  withdrawn.
* **Private 332–337.** The existing 332 comparison stayed within both
  budgets. The 333 thermal choice was reachable in a test and absent from
  the original ordinary sample. Its everyday benefit remains unproved.
  Some historical 335–336 files contain invalid source information.
  Corrected 337 writes passed the prior checks. Changing the storage
  representation cannot make bad provenance valid. There is no new
  timing verdict for 332, 336 or 337. The new day-12 cumulative timings
  for 333–335 were above budget. Both measured individual steps were inside.
* **Private 338–339.** Both cumulative cost limits remain exceeded at
  day 36. The 339 increment itself was inside both. Their version numbers
  remain deliberately unsupported in the live build. No private world was
  relabelled or imported. The earlier 339 preview still surfaced only
  55 of 10,169 eligible shared-food appearances. The underlying links
  worked, but discovery through the preview remains limited.
* **Live 357–358.** The day-36 358 cumulative comparisons still exceed
  both limits. The change from 357 to 358 stays inside both. The new
  storage code reduces the actual file size. No 358 fire-check rule was
  changed. The related [earlier assessment](FIRE_CHECK_358_REASSESSMENT.md)
  still limits claims about whether the fire check helped in ordinary play.
* **Scope of proof.** Same-runtime continuation and older packet bytes
  are covered here. Cross-runtime equality remains unproved. The earlier
  invalid 331 welcome-list file and bad private stock files were left
  untouched. This work does not authorise release or integration.

## Verification

The initial [animal test](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/red.log) reproduced the defect.
Before the repair 17 of 20 cases failed. The [animal and controller run](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/animal.log)
passed 200 tests in 29 files. The [storage run](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/records.log)
passed 108 in eight files. After the signed-id correction the [focused
checks](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/focus-final.log) passed 55 in four files. The runs overlap.
The [final scene comparison](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/species-verified.log) confirmed the
same results in the live and private builds. The private build was read
only. Its storage experiment ran in a separately generated bundle.

[Production build](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/build.log) passed with TypeScript checking.
Vite [reported](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/build.err) a large JavaScript chunk and imports
without extensions in the configuration. The project still uses its
existing build configuration.

The [full suite](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/full.log) passed **5,911 tests in 664 files**
with 12 workers in 1,189.54 seconds. Both commands exited 0.

```powershell
npm run build
npm test -- --maxWorkers=12 --no-color
```

The [suite warnings](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/full.err) included the Vite configuration
warning and the oversized timer deliberately exercised by the existing
[manual reliability test](../tests/inhabit_manual_reliability.test.ts).
The separate archive and evidence suites were outside this run.

The [file comparison](file:///C:/dev/lw_labs/efficiency-358-20261221-1446Z/after-files.json) lists the 35 paths changed
from the starting working tree, including new files. The main checkout
was already dirty. The original HEAD, index and private checkout matched
their starting snapshots. No file under `src/sim` changed. No commit,
push or integration was performed.
