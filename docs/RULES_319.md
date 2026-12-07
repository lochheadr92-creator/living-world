# Rules 319: evening, the fire, and the lean-to

Three parts, each behind its own switch (`src/sim/rules_319.ts`, gated by `RULES_319_FROM = 319`). All are rich-only.
Nothing new is saved and no random number is drawn. A world below 319, an authored world, and a thrown part keep
the old scores, the old fuel errand and the old place to stand.

The new mechanic is the evening itself: an adult winds down when the light says dusk, fetches fuel because a known
fire is low, and stands under the lean-to the household already counts. The same chain connects the fire, the
shelter and the company already sitting there.

The lab arms are `rich-no-319` (all three off, equal to rules 318) and `rich-no-319-<part>` (one part off).

## 1. Adults wind down at dusk (`part dusk`)

Dusk is the window the clock already names (`phaseName`: day fraction in `[SUNSET − 0.03, SUNSET + 0.07)`) and the
light the curve already draws there (`lightAt` across that window). Dawn can be just as bright. It is a different
part of the day, so it is not dusk. A dusk fraction with the light left at noon is not dusk either.

For an adult or an elder, a distant outdoor job (`gather`, `hunt`, `explore`, `haul`, `till`, `plant`, `tend`,
`harvest`, `tree_work`, when the walk in the option's own scope is at least 48 or the remembered place is at least 16 tiles
away) loses 6. Feeding the fire, the short fetch for that fire, sleep, warmth, the evening sitting, and a
conversation with someone remembered within 8 tiles gain 5. Children and youths are not shifted. The pull is added
in `decision.ts` `rankOptions`, in the same place as the other bounded pulls, and only when the chooser is not
`random`. The sentence is `Option.duskReason`, and it is included in the decision's "because".

## 2. Fetch wood because a known fire is low (`part fetch`)

When a known fire wants fuel (night, dim light, rain, fuel under 150, a fire that has to last until dawn, a
promise, or a gathering) and the pack has no spare wood and no spare offcuts, one short fetch is offered. Its
goal, and the scorer line, is exactly `the fire we know is getting low`.

Offcuts come first: a pile they may take, or offcuts remembered at their own home or a storehouse, one or two
units. If there are none, one new log from a known tree. Wood sitting in a store or on a site is not this fetch.
Wood a plan has already spoken for stays in the pack, because spare fuel is `fuelAvailable`, which already
excludes it. The older generosity draw that sometimes went for "to keep the fire going" is still rolled, so the
random stream is unchanged, and it does not add that errand on top of an empty pack.

## 3. Stand under the lean-to (`part stand`)

Occupancy already counts people whose sleep or warmth-rest targets the lean-to, up to three. The rest used to
stand on the grass beside the footprint. From 319, once that rest begins, the person and the activity spot move
onto the tile (`x + w/2`, `y + h/2`). The walk there is still to a walkable tile beside it. A hut is not moved.

A lean-to that already has three people, and a fire that already has four sitters, is passed over with a stated
reason: `the lean-to already has three people under it`, or `the fire already has four people sitting`. The
reason is recorded when the decision is collecting blocked options, which is the ordinary decision.

## Limits

Nothing here is saved. A save from 319 loads because it has no new field. The picture of a sleeper on the straw
was already drawn from occupancy; the simulation spot now matches that tile. Systems that assume a sleeper stands
on a walkable tile see them on the lean-to instead. The older "to keep the fire going" errand still exists when
the pack already holds spare fuel.
