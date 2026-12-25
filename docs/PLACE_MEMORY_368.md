# Rules 368: memory of ordinary places

## Before

A person never forgot a place unless they came back and saw it gone. By day 240 each held about 1,200 to 1,500 records, 392,703 in one town, and most were about one tree, plot, heap or home among hundreds. That was the largest part of the save and slowed every choice.

A count came first, with the rule fixed before counting (`scripts/memory_census.ts`, 12 worlds at day 240). Between 17 and 23% of the records had to stay as records of one thing, under the limit of about 30% that would have stopped the work.

## Change (`src/sim/place_memory.ts`)

Every six hours, on a tick of their own, a person goes over ten ordinary kinds: trees, rocks, berry bushes, fruit trees, wild grain, plots, heaps, buildings, building sites and graves. Of each kind with more than ten they keep:

- the five nearest to their home, and the five they learned of last;
- one for each part of the country (20 by 20 tiles) where they know of any, the latest learned. This is "there are trees over there". Without it somebody whose near trees are felled would have no lead, because ground already explored is not searched again;
- everything of their own household's, and every building that is not a home, except another household's cellar, cage, paddock, barn or food rack;
- the home where they last knew a friend (affinity 20 or more) or a relative to be;
- anything their activity, plans, promises, memories or habits name.

A tree or rock remembered as used up is kept only if it is among the last five learned of, or is named. Water, dangers, animals, floods, carts and deposits are not touched. Nobody settles their memory in the middle of exploring, because the outing counts what it found.

Nothing new is saved. What is let go is learned again by sight or by being told. Switch: `rich-no-place-memory`.

## Limits

- What a person tells others comes from what they remember, so fewer single trees and plots are passed on.
- Seeing a forgotten place again counts as new, so an outing can report more finds than before.
- "Named" is read from field names (such as `targetId` or `homeId`). A new field that points at a place under another name is not protected until it is added.
- Somebody can forget another household's empty home that is not near, recent or in a part of its own.

## Checks

Staged: `tests/place_memory_368.test.ts`, on both sides of the version and with the switch off, with save and reload. Pin: `tests/v368_continuation.test.ts`. Results in old and ordinary worlds are under "Results" in [Looking on a turn](LOOK_TURN_369.md), measured together.
