# Gathering knowledge at rules 324: matched-seed results

Plan: `docs/PLAN_GATHERING_KNOWLEDGE_324.md`. Same seeds (meadow, river, forest), same settings (`normal`, no arrivals), 45 days each. Rules 323 from the pinned checkout at `509cc983`, rules 324 from the commit that adds the rule. Observer: `scripts/gathering_presence_observe.ts`, read-only. Worlds diverge once attendance changes, so gathering counts differ a little between the two arms. Nothing was tuned to improve the 324 numbers.

The [local research archive](audits/2026-12-31-diagnostics/README.md) preserves the rules 323 observer and its raw outputs under `labs/research-20261231/cart-baseline-323/out_gather_323/<seed>/`.

## Results (finished gatherings, three seeds pooled)

| kind | gatherings 323 / 324 | total attended 323 / 324 | median attended 323 / 324 | gatherings nobody attended 323 / 324 |
|---|---|---|---|---|
| market | 18 / 18 | 137 / 85 | 7 / 4 | 0 / 0 |
| harvest feast | 27 / 24 | 236 / 123 | 9 / 4 | 0 / 0 |
| feast | 18 / 16 | 195 / 128 | 12 / 7 | 0 / 0 |
| wedding | 2 / 2 | 16 / 19 | 10 / 11 | 0 / 0 |
| harvest supper | 12 / 12 | 4 / 5 | 0 / 0 | 8 / 8 |
| first-frost gathering | 12 / 12 | 1 / 0 | 0 / 0 | 11 / 12 |
| craft recognition | 0 / 1 | 0 / 0 | n/a | n/a / 1 |

- MEASURED: attendance at markets, harvest feasts and feasts fell by about 38, 48 and 34 percent in total attendance, and the median attendance fell to roughly half. Weddings did not fall (two per arm, so this is thin). Supper and first-frost attendance was near zero at 323 and stays there.
- MEASURED: no gathering was empty at 324 that was not already empty at 323, except one craft recognition (nobody came) and one more first-frost gathering (12 of 12 instead of 11 of 12). Somebody was within 8 tiles of the venue at opening in all 85 finished gatherings at 324, so no gathering was left unknown for lack of a first observer.
- MEASURED: how the 360 attenders at 324 came to know: saw 155, told 180, invited 16, organiser 9. No attender lacked a record. No attend activity at 324 started without an entry learned at or before that tick (also asserted in `tests/gathering_knowledge_324.test.ts` over 14 days).
- MEASURED: the four-entry cap never bit. Zero upcoming gatherings were evicted and zero new ones were dropped across the three seeds, so there is no behavioural loss from the cap in these worlds. The cap test uses constructed entries.
- Learned counts per seed (organiser, invited, saw, told): meadow 8, 11, 453, 283; river 16, 24, 429, 358; forest 4, 4, 477, 243. "Saw" counts every person outdoors within 8 tiles at some point while a gathering was open, whether or not they then attended.

## What the drop means

The drop is the intended effect, not a defect found by the tests: under 323 anyone within 60 tiles who knew where the fire or hall was could be drawn to a gathering they had no way to know about. Under 324 people who were not near the venue when it opened, and not told by someone within 3 tiles, do not go. About half of attenders at 324 learned by being told, so telling carries a large share of the attendance.

- UNKNOWN: whether a settlement with a hall far from the fire, or a much larger one, would see worse falls. These seeds have about 28 people around one centre.
- UNKNOWN: whether a median attendance of 4 at a market is too thin for the market's barter to matter. Market exchange outcomes were not measured here.
- Not done, by design: no compensating change to telling range, chance or window. If a larger attendance is wanted, that is a separate decision for Ryan, with the figures above.
- Limit: three seeds, one 45-day window each. Differences between arms include the world divergence after the first changed attendance.
