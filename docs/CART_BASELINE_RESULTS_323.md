# Cart lifecycle baseline at rules 323: results

Method: `docs/CART_BASELINE_METHOD_323.md`, written before the runs. Source: isolated checkout at `509cc983`, plus the read-only observer `scripts/cart_lifecycle_baseline.ts`. Three seeds, 45 days (108,000 ticks) each, `immigration: false`. All three runs reached the horizon, source hashes matched before and after, the observer never changed state, and conservation held every day. Raw per-event files are in the [local research archive](audits/2026-12-31-diagnostics/README.md) under `labs/research-20261231/cart-baseline-323/out_323/<seed>/` (`events.jsonl`, `daily.jsonl`, `provenance.json`).

## Result

No cart was built in any of the three seeds. That is the finding, and it limits what else can be measured.

| Measure | meadow | river | forest |
|---|---|---|---|
| Adult samples | 7,650 | 8,100 | 7,650 |
| Samples with cart demand | 2,154 | 448 | 688 |
| People who showed demand | 10 | 11 | 12 |
| People who adopted a cart plan | 0 | 0 | 5 |
| Cart plans adopted | 0 | 0 | 5 |
| Plans completed | 0 | 0 | 0 |
| Plans dropped | 0 | 0 | 2 |
| Plans still active at day 45 | 0 | 0 | 3 |
| Carts built | 0 | 0 | 0 |
| Hand-haul trips (success / interrupted / failed) | 302 / 25 / 2 | 333 / 52 / 11 | 352 / 30 / 10 |
| Cart-haul trips | 0 | 0 | 0 |
| Building sites completed | 40 | 53 | 56 |
| Sites that received any cart delivery | 0 | 0 | 0 |

1. Demand to adoption: 0 of 10 and 0 of 11 people in meadow and river, 5 of 12 in forest.
2. Adoption to completion: 0 of 5. Two dropped, three still active at the horizon.
3. Reasons for the two drops (forest): "gave it up after 3 tries: nothing there to take" (adopted tick 46,305) and "the time is up (was going to acquire wood for cart)" (adopted tick 48,570). The second is the same expiry class the rules 323 patience change targets, now seen with the 323 deadline in force.
4. Time to first completed cart: none within 45 days in any seed.
5 to 7, 9. Per-trip cart measures, loading overhead and cart utilisation: no data, since no cart exists. Hand-haul trip data is recorded in `events.jsonl` for later comparison.
8. Construction completion times are recorded per site in `events.jsonl` (hand deliveries only here).
10. Net productivity against matched controls: not computable. There are no cart trips.

## What this does and does not show

- VERIFIED: with rules 323 in force, three ordinary seeds over 45 days produced zero carts. Forest produced five adoptions, none finished.
- VERIFIED: the earlier single-seed observation of one cart on day 42.3 at rules 322 does not repeat as a rules 323 outcome in these three seeds.
- UNKNOWN: why demand rarely turns into a plan in meadow and river (10 and 11 people with demand, none adopting). The baseline records demand and adoption but not the gate that refused each one. `scripts/cart_episode_observe.ts` traces the gate and is the right next probe.
- UNKNOWN: whether a cart would help. The benefit criteria in the method doc cannot be tested without cart trips. Reported as "not enough trips to say".
- Three seeds, one 45-day window each. This is not a rate estimate.

No cart behaviour was changed.
