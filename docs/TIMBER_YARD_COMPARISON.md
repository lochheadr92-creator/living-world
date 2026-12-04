# Founding timber yard comparison

3 December 2026. Adding a 75%-condition communal timber yard increased gross production in all 18 matched six-day comparisons. Every settlement given a yard worked there. None of the controls built a yard during the observation window.

Both arms had 20 founders, the same communal storehouse and a ground pile of 12 wood, 12 stone and 12 clay. Arrivals were enabled, need rates ordinary, and the Normal map profile used throughout. Within every pair, opening terrain, sources, RNG state, checked founder positions and characteristics, storehouses, pile position and contents, and aggregate starting inventory matched. Founders could see and respond to the additional building normally. Later random draws can diverge when actors make different choices.

| Landscape | Handcraft without / with yard | Yard units | Gross units without / with yard | Paid starts / completions | Yard worker-ticks | Travel ticks to operate yard | Interrupted operations / abandoned batches | Walking % without / with yard |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary | 119 / 118 | 88 | 119 / 206 | 36 / 36 | 3,032 | 1,944 | 3 / 0 | 40.81 / 41.11 |
| Open plains | 115 / 98 | 100 | 115 / 198 | 41 / 40 | 2,967 | 2,380 | 2 / 0 | 42.19 / 42.46 |
| Woodlands | 140 / 119 | 123 | 140 / 242 | 50 / 49 | 3,596 | 1,861 | 1 / 1 | 41.84 / 42.63 |

Across all yard worlds, people selected 143 operations and began 127 paid batches. Inputs held at those starts summed to 116 wood and 99 fibre. These are gross reservations and can include materials produced by earlier batches. First physical yard work ranged from tick 272 to 7,937, with 2,400 ticks per day. Of the 127 paid batches, 125 completed, one was abandoned, and one had no terminal outcome recorded by the cutoff. The 311 yard units were 258 fibre, 28 garments, 14 offcuts, seven planks and four nets. Other facilities produced zero observed units in both arms. Gross units count intermediate materials and subsequent products separately. They measure throughput, without establishing equivalent value, use, or a gain in welfare.

Woodlands had the most completed batches when pooling these seeds. The ranking varied within seeds. Meadow completed five batches on the ordinary landscape and two on each alternative. Heath completed four, ten and sixteen respectively. Landscape changes also affect the placement of resources and people. These comparisons cannot attribute a difference to tree cover alone. Yard travel counts only travel during an operation aimed at a yard and excludes journeys that bring inputs. Walking share uses all waking person-ticks.

## Per-seed evidence

The subsequent [fibre and finished-product trace](TIMBER_YARD_FIBRE.md) reconciles output against storage, construction and consumption, and follows individual garments and nets after manufacture.

Each control had zero yard starts, worker-ticks, completions, interruptions and yard output. Handcraft columns show control then yard. All 36 worlds reached tick 14,400 and balanced their endpoint material ledgers.

| Landscape | Seed | First yard work tick | Starts / completed | Worker-ticks | Travel ticks | Interrupted / abandoned | Handcraft units | Yard units | Gross unit difference |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| ordinary | cedar | 2487 | 9 / 9 | 793 | 474 | 1 / 0 | 20 / 21 | 19 | +20 |
| ordinary | flint | 5857 | 6 / 6 | 636 | 636 | 0 / 0 | 12 / 16 | 16 | +20 |
| ordinary | heath | 643 | 4 / 4 | 253 | 188 | 0 / 0 | 19 / 23 | 12 | +16 |
| ordinary | meadow | 1124 | 5 / 5 | 398 | 225 | 1 / 0 | 19 / 17 | 11 | +9 |
| ordinary | river | 666 | 6 / 6 | 360 | 291 | 0 / 0 | 26 / 19 | 18 | +11 |
| ordinary | willow | 701 | 6 / 6 | 592 | 130 | 1 / 0 | 23 / 22 | 12 | +11 |
| open-plains | cedar | 940 | 8 / 8 | 648 | 462 | 0 / 0 | 16 / 14 | 20 | +18 |
| open-plains | flint | 3018 | 5 / 5 | 340 | 242 | 0 / 0 | 25 / 14 | 13 | +2 |
| open-plains | heath | 272 | 10 / 10 | 760 | 509 | 1 / 0 | 13 / 11 | 22 | +20 |
| open-plains | meadow | 7937 | 2 / 2 | 120 | 55 | 0 / 0 | 11 / 15 | 6 | +10 |
| open-plains | river | 554 | 7 / 6 | 423 | 497 | 1 / 0 | 23 / 22 | 18 | +17 |
| open-plains | willow | 392 | 9 / 9 | 676 | 615 | 0 / 0 | 27 / 22 | 21 | +16 |
| woodlands | cedar | 484 | 8 / 8 | 613 | 222 | 0 / 0 | 26 / 22 | 18 | +14 |
| woodlands | flint | 328 | 12 / 11 | 908 | 311 | 0 / 1 | 29 / 21 | 27 | +19 |
| woodlands | heath | 443 | 16 / 16 | 1088 | 700 | 0 / 0 | 33 / 27 | 42 | +36 |
| woodlands | meadow | 4851 | 2 / 2 | 120 | 209 | 0 / 0 | 14 / 14 | 6 | +6 |
| woodlands | river | 2974 | 3 / 3 | 220 | 73 | 0 / 0 | 14 / 16 | 7 | +9 |
| woodlands | willow | 2830 | 9 / 9 | 647 | 346 | 1 / 0 | 24 / 19 | 23 | +18 |

## Reproduction

From this checkout, run one pair with the command below, supplying a fresh output filename. The measured runner used HEAD `79d4c90fb627fb7d26110027dd3a330502eef092` plus the uncommitted storehouse option and observation changes. Frozen bundle SHA-256 `a3284a6e9fbc6f84762b46a67f152514bf6e3008748ecfce7bc346e3dce4b76f`. [Runner](../scripts/timber_yard_comparison.ts) · [Verified JSON evidence and frozen runner](<C:/dev/lw_labs/timber_yard_20261203/verified>)

```powershell
npx vite-node scripts/timber_yard_comparison.ts -- meadow ordinary meadow-ordinary.json
```

A preliminary run retained mutable store and pile contents in the opening record. The verified runner snapshots them before stepping and rejects an opening mismatch. All 18 pairs were rerun. The corrected openings matched and the recorded production, first-work and yard-travel outcomes repeated. TypeScript and all 34 focused configuration, generation and observer tests passed.
