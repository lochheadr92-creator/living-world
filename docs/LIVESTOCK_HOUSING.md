# Livestock housing by need (rules 291)

Source: `src/sim/livestock_housing.ts`, called from `optPlanBuild` in `src/sim/options_work.ts`. On Ryan's word of 29 November 2026: "they're still making way too many barns for the animals they have; a large town built 10 or 15 barns."

## What stood before

From rules 267 a household with a home and three known trees laid out a chicken cage, a paddock and a barn, one of each kind, as soon as the person planning had seen any animal the kind houses. A wild animal counted. Another household's animal did not, but a remembered animal that had since died still did. Every household did this on its own. A barn and a paddock both house sheep, cows, goats and pigs, but the test only looked for the same kind, so most households built both.

Measured at rules 290 (fresh worlds, 60 days, `C:\dev\lw_labs\barns\b290-fresh-*.out`): 25, 26 and 34 pens built, plus 1 site still open in river. At day 60 no farm animal was alive, and no household that had housing owned an animal. Day by day in meadow (`series-meadow.out`), 10 housing sites were laid out by day 5 while the town kept 2 or 3 animals.

Only `optPlanBuild` lays out a barn, paddock or chicken cage. `addSharedProjectOption` runs after every `tryPlan`, but `SHARED_TYPES` holds no livestock housing, so it never offers one. A household that already has a site of any kind is held back from laying out another by the household-site gate at the top of `optPlanBuild`. The 290 meadow log shows some households laying out the same kind twice. The likely reason, not traced, is that the first site of that kind was gone before it was finished.

## What 291 does

Three parts, switched separately. Rich worlds at rules 291 and later only. Nothing is saved, and the rule makes no random draw.

- **owned**: only the household's own animals that the planner remembers without housing count toward planning (the belief's `sheep.hhId` is the household and `sheep.housing` is unset). Wild animals and other households' animals never count.
- **shared**: a barn or a paddock the household has, built or a site in progress, counts for every species either one houses. A household with a paddock is not asked to lay out a barn for the same sheep.
- **room**: a pen is laid out only while the household's counted animals of the species it houses outnumber the free places in the housing the household already has for them. A free place is a pen's capacity (barn 8, paddock 6, chicken cage 12) less the household's animals the planner remembers in it. A site counts at full capacity. Without this part the old rule of one of each kind stands. With it, a household whose pen is full may lay out another.

A household now gets its first animal before it has a pen. `acquire` (`livestock.ts`) ties an animal to the household on a tether, with no housing. That tethered animal is what asks for a pen. The founders' chickens start housed in the founding coop (`founding_coop.ts`) and are unaffected.

Below 291, and in authored worlds, the rules 290 code runs unchanged. At 291 with every part off, `housingWanted` returns what the old test returned.

Lab arms: `rich-no-livestock-housing` (every part off, equal to 290), `rich-no-livestock-housing-owned`, `rich-no-livestock-housing-shared` and `rich-no-livestock-housing-room`.

## Measurement (29 November 2026)

Fresh worlds, 60 days, the same seeds as the 290 runs (`C:\dev\lw_labs\barns\b291-fresh-*.out`). Pens counts barns, paddocks and chicken cages built, with the founding coop included.

| world | pens at 290 | pens at 291 | animals alive at 290 | animals alive at 291 | owned at 291 | housed at 291 | people 290 / 291 |
|---|---|---|---|---|---|---|---|
| cinder | 26 | 6 | 0 | 1 (wild) | 0 | 0 | 82 / 77 |
| meadow | 25 | 5 | 0 | 0 | 0 | 0 | 75 / 82 |
| river | 34, 1 site | 8, 1 site | 0 | 5 | 4 | 1 | 80 / 85 |

These are single runs of each world. The worlds diverge, so the people counts are a description, not an effect.

## What this does not fix: kept animals die

Kept animals die of thirst or hunger at both versions. A trace of meadow at 291 (`C:\dev\lw_labs\barns\trace291-meadow.out`) shows the founders' chickens dying in their coop with food left and no water, and four tethered animals (a sheep, a pig, a goat and a cow) dying between day 16 and day 24, each with water at 0 or food at 0, while their households' paddocks stood or were being built. A built pen held hay, grain or prepared feed but never water. The `house` option needs a pen stocked with water for one more animal (`herd_value.ts` stockedForAnother), so no tethered animal was ever moved in.

At 290 some animals were housed for a while (meadow: 1 or 2 sheep, a pig and a goat between day 12 and day 24) through the other path: a wild animal led straight into a pen that was already stocked. At 291 no pen stands before a household owns an animal, so that path is gone, and in meadow no animal was housed at any time. Every animal was dead by day 33 at both versions.

## Risks

- A remembered own animal that has died, and whose death the planner has not seen, still asks for a pen. One pen at most per household, since the pen then holds the place.
- The `room` part lets a household build a second pen once one is full. Nothing above caps it but the household herd limit (32).
