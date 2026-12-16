# Scenery Phase 1 evidence, 17 December 2026 (yards and doorsteps)

Command: `node scripts/browser/scenery_check.mjs http://127.0.0.1:5273/ phase-1 full`, headless Chrome on TheWeapon, the dev server
already running. Code is HEAD 6b3db317 plus the Phase 1 working tree (the Phase 1 commit). Two more perf-only runs went to `../phase-1-perf2`
and `../phase-1-perf3`. The table below is the mean over all three runs, from `perfsum.mjs`:
`node perfsum.mjs phase-1/results.json phase-1-perf2/results.json phase-1-perf3/results.json`.

## Drawn versus never drawn (VERIFIED)

Two seeds, normal profile, 600 ticks drawn every tick, then a save, a load and 300 more ticks. Every value matches the never-drawn world:

| Seed | Hash | Save | Continued hash | Continued save |
|---|---|---|---|---|
| scenery-a | 71e36a5e = 71e36a5e | same | 9d559b48 = 9d559b48 | same |
| scenery-b | 7ef52832 = 7ef52832 | same | de329c0d = de329c0d | same |

## Frame cost (VERIFIED, CPU submission time only)

Large profile (160x160, 100 founders), paused. "On" means every SCENERY_FLAGS key is true, so the new yard layout is drawn. "Off" means
every key is false, so the older three-prop path is drawn. Each condition has 3 samples per run, and there were 3 runs.

| Moment, zoom | Phase 0 baseline | Phase 1 on | Phase 1 off | on - off | on vs baseline |
|---|---|---|---|---|---|
| day far 0.55 | 75.1 | 70.68 | 70.52 | 0.16 | -5.9% |
| day mid 1.3 | 14.8 | 13.99 | 13.99 | 0.00 | -5.5% |
| day close 2.3 | 6.13 | 5.82 | 5.79 | 0.03 | -5.0% |
| night far 0.55 | 75.4 | 70.30 | 70.41 | -0.11 | -6.8% |
| night mid 1.3 | 14.87 | 13.88 | 13.89 | -0.01 | -6.7% |
| night close 2.3 | 6.2 | 5.81 | 5.81 | 0.00 | -6.3% |

The on and off gap is inside the run-to-run noise at every zoom. Both on and off ran about 5 to 7 percent faster than the Phase 0 run,
so the machine itself was quicker in this run. The comparison that isolates Phase 1 is on against off. Against
the baseline, the cumulative cost is under the 5 percent budget at every zoom.

## Captures (looked at)

There are 16 JPEGs: two seeds, day and night, the camp at three zooms, and one home at close zoom.
- In `scenery-a-day-home.jpg` the hut has a staff leaning against the front wall by the window, a reed bundle and a chopping block in
  front. Lean-tos show a broom, a bench, a washing line, a bucket and a chopping block beside them. Compared with
  `../phase-0/scenery-a-day-home.jpg`, these are the new props. The sacks are unchanged.
- In `scenery-a-night-home.jpg` the props dim under the night tint. A person walking past the house is drawn over the yard, and no prop
  is drawn over a person.
- On a lean-to the props are painted in the back pass. One chopping block has its base crossed by a front post, which is the correct
  depth. No other prop was hidden in the captures.
- At far zoom (0.55) the props are a few pixels and barely readable, as intended.

## Not measured

GPU time, Android, and a real browser window.
