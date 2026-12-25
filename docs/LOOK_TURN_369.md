# Rules 369: looking on a turn

## Before

Everybody looked over everything within nine tiles every third tick: every tree, wall and heap, though none of it had moved. That was about 40% of a step in a town at day 240.

## Change (`src/sim/look_turn.ts`)

- People, carts and animals are looked at every sixth tick, and places every twelfth. In twelve ticks somebody walks about a tile and a half.
- With a dangerous animal within 14 tiles, people and animals are looked at every third tick, as before. Sight still reaches only nine tiles, so the closer watch begins before the animal can be seen, and what can be seen is unchanged.
- Somebody with nothing in hand looks over everything at once, before choosing what to do.
- Each person's turn comes from the tick and their number. Nothing new is saved. Switch: `rich-no-look-turn`.

Thinking again about the present job still happens every 45 to 65 ticks. Doing that half as often was tried on the same saves, saved about 2 ms and changed most what people did, so it was dropped.

## Limits

- A person's note of who is in sight can be up to six ticks old, in which somebody walks under a tile.
- A new building or heap beside somebody at work is noticed up to twelve ticks later than before.
- The closer watch covers wolves only, the one dangerous animal. Fire and flood are read elsewhere and were not changed.

## Checks

Staged: `tests/look_turn_369.test.ts`, on both sides of the version and with the switch off, with save and reload. One check walks a wolf into sight and finds it seen on the same tick as before. Pin: `tests/v369_continuation.test.ts`.

## Results

Rules 368 and 369 together, on Ryan's PC, 25 December 2026. Each figure is one run.

**Old towns.** Day-240 saves continued for one day, with nothing else running. The saves were moved to the new rules by hand for this. An ordinary save keeps the rules it was made with, so only new worlds get the faster step.

| Save | Step at 367 | Step at 369 | Records for the typical person | Save size |
|---|---|---|---|---|
| Aspen, 282 people | 50.7 ms | 26.7 ms | 1,535 to 394 | 159 to 99 MB |
| Meadow, 293 people | 44.2 ms | 25.2 ms | 1,419 to 370 | 157 to 98 MB |

The mean at aspen is 402 records, just over the 400 aimed at. Of the time saved at aspen, rules 368 alone gave about two fifths in earlier runs.

**Twelve days from day 120.** Aspen, cedar and meadow, at 367 and 369 side by side. One death at 367 and one at 369 in about 575 people each. The share of time on every common activity stayed within 0.9 points. The step fell 35 to 37%.

**New worlds to day 60.** Cedar, meadow, aspen and river, four arms each.

| Arm | Alive, four worlds | Deaths | Injuries | Time hungry | Time thirsty |
|---|---|---|---|---|---|
| Both rules | 321 | 0 | 52 | 0.35 to 0.54% | 0.20 to 0.39% |
| 369 only | 324 | 1 | 45 | 0.36 to 0.60% | 0.24 to 0.42% |
| 368 only | 327 | 0 | 49 | 0.35 to 0.58% | 0.14 to 0.38% |
| Neither | 323 | 1 | 49 | 0.26 to 0.48% | 0.19 to 0.40% |

A wolf within five tiles of somebody awake was not among the things they saw in 10.7% of moments with rules 369 and 10.2% without, over eight worlds each. Wood, stone, grain and houses differ between arms by no steady direction. Conservation held in every run. One run an arm cannot show a small effect, and no benefit to lives is claimed.
