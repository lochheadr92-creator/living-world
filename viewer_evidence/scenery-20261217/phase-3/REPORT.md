# Scenery Phase 3 (workshops): browser check, 17 December 2026

`node scripts/browser/scenery_check.mjs http://127.0.0.1:5273/ phase-3 full`, headless Chrome, Large profile for frame cost (160x160,
100 people, seed scenery-a, paused), normal profile for captures and isolation.

## Frame cost (mean of the three run medians, ms)

| Moment, zoom | Phase 0 baseline | Phase 3 on | Phase 3 off | on - off |
|---|---|---|---|---|
| day far 0.55 | 75.1 | 69.37 | 69.43 | -0.07 |
| day mid 1.3 | 14.8 | 13.23 | 13.17 | 0.07 |
| day close 2.3 | 6.13 | 5.20 | 5.23 | -0.03 |
| night far 0.55 | 75.4 | 69.03 | 69.20 | -0.17 |
| night mid 1.3 | 14.87 | 13.20 | 13.20 | 0.00 |
| night close 2.3 | 6.2 | 5.33 | 5.33 | 0.00 |

"Off" here turns every scenery flag off (Phases 1 to 3 together). The camp views hold no workshop, so this measures the cost of the checks,
not of drawing piles. The machine ran faster than in Phase 0; every cell is below the baseline.

## Drawn versus never drawn

scenery-a and scenery-b: start, hash, save, continued hash and continued save after a load all identical (600 + 300 ticks).

## Captures

The 16 camp and home captures (day 3) contain no workshop: none had been built. One looked at (scenery-a day mid): it renders normally.
The workshop looks themselves are in `../phase-3-staged/` (`scripts/browser/workshops_check.mjs`), a staged scene with hand-set stock and
batches, never stepped. Looked at: stocked with the flag on shows barrels at the brewery, three hay stacks right of the barn door, a sawdust
bed under the timber yard, and a hollow with pale fresh cuts at the quarry face; the flag off and the empty, idle scene show none of them.
The mill handle peg shows in both. The pages are paused, so steam, flour dust and the turning were not seen (UNKNOWN visually, tests only).
