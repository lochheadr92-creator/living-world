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

To be added when the comparison runs end.
