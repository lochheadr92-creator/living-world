# Scenery Phase 2 evidence, 17 December 2026 (homes after dark)

Command: `node scripts/browser/scenery_check.mjs http://127.0.0.1:5273/ phase-2 full`, headless Chrome on TheWeapon, the dev server
already running, code at the Phase 2 commit. Two more perf-only runs went to `../phase-2-perf2` and `../phase-2-perf3`. The table below
is the mean over all three runs, from `../phase-1/perfsum.mjs`; that script's column headers still say "Phase 1".

## Drawn versus never drawn (VERIFIED)

The hashes and saves are the same as in Phase 0 and Phase 1, before and after a save and load: scenery-a 71e36a5e / 9d559b48,
scenery-b 7ef52832 / de329c0d. In every case the drawn world equals the never-drawn world.

## Frame cost (VERIFIED, CPU submission time only, Large profile, paused)

"On" means every flag is true (Phases 1 and 2); "off" means every flag is false.

| Moment, zoom | Phase 0 baseline | Phase 2 on | Phase 2 off | on - off | on vs baseline |
|---|---|---|---|---|---|
| day far 0.55 | 75.1 | 75.12 | 75.12 | 0.00 | 0.0% |
| day mid 1.3 | 14.8 | 15.06 | 14.91 | 0.14 | +1.7% |
| day close 2.3 | 6.13 | 6.21 | 6.10 | 0.11 | +1.3% |
| night far 0.55 | 75.4 | 74.06 | 74.18 | -0.12 | -1.8% |
| night mid 1.3 | 14.87 | 14.56 | 14.66 | -0.10 | -2.1% |
| night close 2.3 | 6.2 | 6.13 | 6.03 | 0.10 | -1.1% |

The cumulative cost is within 5 percent of the baseline at every zoom.

## Captures (looked at, and compared pixel by pixel with ../phase-1)

- `scenery-a-night-camp-close.jpg`: the hut at the camp no longer has the full window glow that Phase 1 drew. It shows only a faint warm
  outline, which matches the banked state (its household asleep inside). The state itself was not read in the page, so this is LIKELY.
- `scenery-b-night-camp-close.jpg`: a small change of the same kind (32 sampled pixels).
- Both night home shots and the day home shot are pixel-identical to Phase 1. The lit hut window there stays lit. An awake person
  stands beside the hut, but whether they belong to that household was not checked.
- No home in view had a burning hearth by day or a condition below 40, so the new smoke rule and the roof stages were not visible. They
  are covered by `tests/scenery_homes.test.ts` only.

## Not measured

GPU time, Android, and a real window.
