# Simulation performance programme, Rules 358

22 December 2026, local `main` at `ec615344` with uncommitted changes. No
mechanic, rules version, save format, golden file or continuation pin changed.
Nothing was committed.

## Result

| Measure | Before | After | Change |
|---|---:|---:|---:|
| Cumulative: 358 against original 326, days 1–36 | +10.02% | **−14.71%** | budget is +10% |
| Optimised 358 against original 358, days 1–36 | 5.95 ms | 4.68 ms | **−22.5%** |
| Same source, 358 against 326 (the cost of the added mechanics) | +10.02% | +12.64% | see below |
| Chrome, 4× CPU throttle, day 36: mean tick | 22.0 ms | **13.0 ms** | −41% |
| Same, p95 / p99 / worst | 39.5 / 49.4 / 60.1 | 23.2 / 29.2 / 33.5 | −41 / −41 / −44% |
| Large, 130 people, day 12: mean tick, desktop | 16.3 ms | 11.4 ms | −30% |
| Allocation per tick, day 36 | 5.2 MB | about 2.1 MB | −60% |

The mechanics added since 326 still cost 10 to 13% relative to 326 on equal
code. The budget is met because the shared base became cheaper. The mechanics
themselves did not become proportionally cheaper.

No physical phone was available. Phone performance is not measured.

## Root causes

Costs are shares of the original day-36 settlement unless stated.

| Cause | Evidence | What was done |
|---|---|---|
| A whole memory or acquaintance list was gone through to find a few entries | about 40% of allocation. Relations were listed 2.0 times per person per tick. Now 0.02 to 0.06 | `belief_reads.ts`, `relation_list.ts` |
| Looking again at an unchanged thing built a complete new record | 755 looks at standing things per tick, 0.77 of them new | the person's own first-hand record is brought up to date in place |
| Descriptions and stock snapshots built through spreads and temporary lists | perception was a third of all samples | built field by field, in the original key order |
| The spatial query checked moving and standing things together | 182 entries read for each 55 in reach | `gridQueryStanding`, footprints kept beside each cell |
| Fires, open roofs and tool holders searched afresh | every person, every look | indexes dropped when a building or its type changes |
| Household and build-material questions repeated inside one decision | a decision review costs about a third less now | answers kept for one decision only |
| Warmth experience work (added since 326) | 1.9% of 358 against 0.02% of 326 | direct comparisons, and distances without variadic calls |

The previous [cost investigation](CUMULATIVE_COST_358.md) pointed at the right
areas. It did not separate the list scans, which were the largest cause.

## Contracts of the kept reads

| Kept | Owner and key | Dropped when |
|---|---|---|
| Beliefs of a kind | `belief_reads.ts`, weakly by a person's `bykind` | `putBelief` or `delBelief` touches that kind |
| Relations, and those with a kindness or handover noted | `relation_list.ts`, weakly by a person's `relations` | `relOf` adds somebody, or hands out a relation to be written on |
| Standing footprints per cell, fires, open roofs | `registry.ts`, weakly by world | a cell, a building or a building's type changes |
| Builders' shares as seen | `bench_access.ts`, weakly by the shares | compared with the live shares at each read |
| Household answers | `options_work.ts`, weakly by the decision's context | the decision ends |

None is saved, hashed or shared between worlds. All are derived again after a
load. Flood records have negative ids and enumerate last, so readers that rely
on order do not use the ascending list for them. A test scans the source for
any second writer of memories, relations, notes or cells.

**Anyone adding a write to `p.beliefs`, `p.bykind` or `p.relations` must use the
existing functions.** `tests/performance_reads.test.ts` fails otherwise.

## Behaviour

- Byte comparison of the whole saved text, world hash and conservation report,
  original against optimised, at intervals along each run. Every valid run
  matched: 20 archived Meadow, River and Forest saves, 7 new worlds, 4 mature
  worlds (Large and Large River day 24, Meadow and River day 60), 25 runs with
  reload during play, outside control, lab removals or Rules 28 to 340, and 42
  runs of 21 lab removals and scrambles from two saves. Two of the 25 asked for
  a removal my script did not yet apply, so they were plain runs. The 42 include
  the same removals properly applied.
- Three runs stopped on a removal name that does not exist (`legacy`,
  `rich-no-358`). They tested nothing and are not counted.
- The timing study's 60 runs gave 2,160 daily records. They and the day 12 and
  36 saves are equal between builds and waves, and equal to the earlier archive.
- The full suite passed in this checkout: 5,925 tests in 665 files, 1,232 s,
  including every continuation pin and golden file unchanged. One bound in the
  new test file was added while the suite ran. That file passed again
  afterwards. The production build passes. The evidence and archive suites
  (`test:evidence`, `test:archive`) were not run.

## Cumulative timing

[STEP_TIMING.md](STEP_TIMING.md) protocol: Meadow, five draws, three waves, 36
days, 20 processes at once. Four arms ran side by side: 326 and 358, each from
the original and the optimised source. Medians of three ratios.

| Days | Original 358/326 | Optimised 358 / original 326 | Optimised / original 358 | Optimised 358/326 |
|---|---:|---:|---:|---:|
| 1–12 | +9.99% | −19.58% | −26.88% | +8.11% |
| 13–24 | +20.35% | −18.20% | −31.45% | +18.87% |
| 25–36 | +1.20% | −9.21% | −11.12% | +10.63% |
| 1–36 | **+10.02%** | **−14.71%** | **−22.47%** | +12.64% |

Waves over 1–36: optimised 358 against original 326 −14.90, −14.08 and −14.71%.
The original 358 straddled the budget (+10.56, +9.19, +10.02%). The earlier
study gave +12.36% on the same histories, so repeats differ by a few points.

**The last third is probably understated.** Optimised arms finish first, so the
original arms run their final days on a quieter machine. Fresh processes from
the day-36 saves under even load show −40%. This explanation is an inference. A
repeat at constant load was planned and not run.

## Other timings

Fresh processes, middle of three, original to optimised: day-36 control 6.76 to
3.96 ms, nudge 1 6.65 to 3.79, day-12 control 2.38 to 1.58. Interleaved in one
process: Large day 24 −31%, Large River day 24 −34%, Meadow day 60 −36%, River
day 60 −39%. New worlds over their first three days −22 to −28%.

Chrome with the simulation alone, day 36 control, three rounds, hashes equal:

| Throttle | Mean | p95 | p99 | Ticks over 16.67 ms of 600 |
|---|---:|---:|---:|---:|
| None | 4.71 to 2.89 | 8.6 to 5.5 | 10.6 to 7.3 | 0 to 0 |
| 2× | 9.83 to 5.82 | 17.7 to 10.5 | 21.8 to 14.0 | 40 to 2 |
| 4× | 22.04 to 13.02 | 39.5 to 23.2 | 49.4 to 29.2 | 377 to 135 |

**Worst tick.** Once a day (tick 2293 of 2400) everybody decides afresh on the
same tick. It costs about 55 to 60 ms on this desktop, from 95 to 110. The 600
tick browser samples do not contain it. Spreading it would change histories.

## The whole page

Real application, 412 × 915 at 2×, desktop headless Chrome with software
drawing, 14 s per case, one run each. This is a phone's shape on a throttled
desktop. It is not a phone result.

| Case at 4× throttle | Ticks/s reached (asked) | Frames/s | Frame p95 ms | Simulation ms per tick |
|---|---:|---:|---:|---:|
| Day 12, 4× speed | 34 to 38 (40) | 17 to 20 | 77 to 66 | 13.3 to 9.8 |
| Day 36, 1× | 10 to 10 (10) | 18 to 20 | 93 to 77 | 34.2 to 24.4 |
| Day 36, 2× | 18.9 to 20 (20) | 10 to 15 | 134 to 103 | 31.0 to 21.5 |
| Day 36, 4× | 19.6 to 25.0 (40) | 10 to 13 | 135 to 104 | 30.5 to 20.1 |
| Day 36, 8× | 23.7 to 30.6 (80) | 8 to 10 | 162 to 123 | 28.3 to 19.0 |
| Day 60, 88 people, 2× | 11.6 to 16.0 (20) | 6 to 8 | 250 to 161 | 60.0 to 36.8 |
| Large day 12, 1× | 10 to 10 (10) | 10 to 14 | 150 to 100 | 58.2 to 42.3 |

- A tick costs about twice as much in the page as in the tight loop above. The
  page interleaves drawing and gaps between ticks. Use the page figures when
  judging playback.
- **Drawing is now the larger cost at 1×**: 656 ms of each second against 245
  for the simulation at day 36, about 32 ms a frame. Headless Chrome here has
  no graphics card, so a phone's share will differ. Not profiled.
- **Autosave holds the page.** At 4× throttle it blocks for about 0.5 s and the
  longest single stall is 0.85 s, every 180 s of play. Both builds are the same.
- Panels took 58 ms a second with somebody followed. Input to next frame p95
  went from 184 to 133 ms while pressing on people, 218 to 163 while dragging.
- At 2× throttle, day 36 reached 4× speed with one long task in 14 s, from 31.

### Drawing, 25 December 2026

Measured in an ordinary Chrome window on Ryan's PC (NVIDIA RTX 5080), 1440 by 900, speed 1x, 15 seconds a case, one run each. Median ms to draw a frame.

| Aspen save | Zoom | Before | After | Frames a second, before and after |
|---|---|---|---|---|
| Day 60 | opening view | 25.6 | 10.4 | 32.6, 69.4 |
| Day 120 | opening view | 34.1 | 13.5 | 20.8, 46.4 |
| Day 240 | opening view | 47.5 | 18.4 | 12.3, 28.7 |
| Day 120 | close, 2.5 | not measured | 5.1 | 107.6 after |
| Day 120 | right out, 0.35 | not measured | 25.5 | 26.6 after |
| Day 240 | right out, 0.35 | not measured | 34.4 | 16.6 after |

- A third of drawing was `closePath` on the one long path that holds every tuft of grass. Chrome appears to measure the whole path again at each call, so the cost grew with the square of the grass on screen. The path is filled, and a fill closes each piece itself, so the calls are gone.
- `crowd.ts` looked up two people by id for every pair, up to 12 times a frame. It reads two lists now. Old and new gave exactly the same places in 1,500 made-up crowds.
- A plot made a stroke for every furrow and every plant. A row is one path now.
- `handoverFace` read every person for every person drawn. The few who are giving something are listed once a frame.

The picture was compared at six views of aspen day 120 and four of meadow day 60. Up to 5 pixels in 100 differ, almost all too slightly to see and at the edges of crops. At most 489 of 1.3 million differ by more than 16 of 255. The world hash was unchanged by drawing.

**The target of 8 ms at day 120 is met only when zoomed in.** What is left is spread out: plots, buildings, people and ground at about 3 to 4 ms each in a profile that slows everything a little.

## Tried and dropped

- Bringing closed homes up to date in place. A test requires each sight of a
  home to be an independent record.
- Kind indexes in home and water lookups. Some callers hold memories without
  an index, so those keep the full scan behind the index.
- Sharing builders' shares without comparing. They are also edited in place.
- Fewer looks, shorter reach, longer gaps or fewer options. Not allowed and not
  tried.

## Possible architecture, not started

- **One tick spread over several frames.** Would remove the daily spike and long
  ticks from the frame without changing results. Needs `stepWorld` to pause
  between people, and every reader to wait for a whole tick. Medium risk.
- **Simulation in a worker.** Frees the page entirely. The viewer reads the live
  world directly, so it needs a copy or a message format each frame. Large.

## Measuring again

```powershell
node scripts/perf/bundle.mjs <source root> C:/dev/lw_labs/x/before
node scripts/perf/twin.mjs before.cjs after.cjs <save.json or normal:meadow> 2400 300 [reload=97] [outside=3] [remove=no-wood]
node scripts/perf/cost.mjs before.cjs,after.cjs 3 3 600 1800 <save.json ...>
node scripts/perf/page.mjs build <source root> <new directory>
node scripts/perf/page.mjs run <directory> <report.json> 14 phone "<save.json>|4|4|follow"
```

`twin.mjs` comes first: any difference is a changed history. The project budget
still uses [repeat_timing.mjs](../scripts/repeat_timing.mjs). The listing count
in `tests/performance_reads.test.ts` guards the largest cause without a clock.

**On a phone.** Enable USB debugging, open Chrome on the phone, then:

```powershell
adb reverse tcp:5391 tcp:5391
adb forward tcp:9222 localabstract:chrome_devtools_remote
node scripts/perf/page.mjs run <directory> phone.json 60 attach:9222 "<day36.save.json>|1|1|follow" "<day36.save.json>|1|4|follow"
```

Run each for a few minutes as well, to see heat. The `attach` route has not been
exercised against a device. The Android app itself is a WebView and may differ.

## Remaining work

1. Measure on a real phone.
2. Profile drawing at 1×.
3. Shorten the autosave stall. The snapshot must stay one consistent moment.
4. Repeat the cumulative study at constant load.
5. Decide on the spread tick if phone stalls justify it.

[Local evidence](file:///C:/dev/lw_labs/perf-opt-20261222/): original source and
digests, bundles, `timing/`, `out/` with each log, and the scripts used.
