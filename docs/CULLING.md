# Culling for the common table (rules 298)

Source: `src/sim/culling.ts` (the rule) and `src/sim/culling_parts.ts` (the switches), called from `livestock.ts` (`livestockOptions`, the slaughter work, `livestockTick`), `carcass.ts` (the butcher work), `act_resource.ts` (the deposit), `options_survival.ts` (`optEat`) and `knowledge.ts` (the memory of an animal). Tests: `tests/culling.test.ts`. Pin: `tests/v298_continuation.*`.

Ryan, 30 November 2026: "When they reach a certain age or a certain number or a certain threshold, people then kill the chickens and animals for food." And: "We should turn it into community available food." This is one rules version with four separately switched parts. Rules 297 and below, authored worlds, and rules 298 with every part off are unchanged.

## What stood before (rules 297)

Three fresh worlds run 120 days at rules 297 (`C:\dev\lw_labs\measure297`, checkpoint saves in `C:\dev\lw_saves\rules297`):

- Animals alive at day 120: meadow 79 (71 chickens), river 27 (25 chickens), cinder 117 (all chickens). Flocks sat at the cap of their housing.
- Hunger in housing was the main death: river 55 of 58 deaths, cinder 35 of 45, meadow 12 of 17.
- A kept animal was killed only by a keeper below 45 in hunger, carrying under two portions of food, with no food known sooner. It happened 0 times in the traced worlds.
- No kind has a lifespan or any effect of age.
- The shared storehouse (cap 160) and the halls (cap 60 each) held 0 items in three day-110 towns. Anybody may eat from a storehouse and may leave surplus food in one, at a low weight. A hall's store took no fresh meat, and nobody ate from a hall: a shared meal there is the host's own food (`meals.ts`).

## What 298 does

- **crowd**: a keeper culls one grown animal from housing of their own household when they remember it nearly full: residents at or above its capacity less 2 (`CROWD_MARGIN`). A coop of 12 culls at 10, a barn of 8 at 6, a paddock of 6 at 4. One animal at a time, so it stops at 9, 5 and 3. Worth 46 before the walk.
- **scarce**: a keeper culls when the feed they know of for that housing is under 1 day (`SCARCE_DAYS`) of its residents' need. The feed they know of is the trough as they remember it less what the residents ate since (the rules 297 arithmetic), what they carry, and what they remember in the home store. Worth 48, and 56 (`SCARCE_HUNGRY_BASE`) while an animal of that housing is remembered hungry. Water is not counted: it can be fetched.
- **old**: an animal past 8 times (`OLD_FACTOR`) the age at which its kind is grown is culled while it is still worth eating: a chicken at 39 days, a pig or a goat at 55, a sheep at 63, a cow at 118. Worth 42. Age changes nothing else: an old animal still lays, breeds and eats as before.
- **Which animal.** Grown, of that housing, by what the keeper remembers. Males first, then the oldest, then by id. Never:
  - the last grown male or the last grown female of its kind in that housing (one male of a kind is kept in each housing, and a breeding pair is never broken),
  - an animal carrying young,
  - a mother with young not yet grown. "With young" means: a living animal of the household, born of her, that is not grown,
  - an animal that is not grown, with one exception. For want of feed (part scarce) and only when no grown animal may go, the oldest of the young goes, while another of its kind and sex stays. Starving is the alternative.
- **When.** By day, with no critical need of the keeper's own and no danger near. Not while a body of the household's still holds meat ("the last body of ours is not butchered yet"). Not the former keeper of rules 296.
- **Checked at the animal.** The choice is made from memory. Standing beside the animal the keeper sees it and its pen as they are, and the same rules are checked against the world. A cull that should not be done fails with its reason ("she is carrying young", "it is the last grown male of its kind there", "the pen is not crowded after all", "there is feed for them after all") and the keeper remembers the failure for 240 ticks.
- **The act.** The slaughter work that already existed (160 ticks), then the ordinary body: the household's own, butchered through the rules 269 recovery (meat first, up to four portions a turn), decaying after four days if it is left. The body carries its reason. An adult chicken gives 4 portions of meat, a goat 12, a sheep 16, a pig 28 of pork, a cow 48.
- **common**: of the fresh meat a person recovers from a culled body, the household keeps half (`COMMON_KEEP_SHARE`, rounded up, at least 1 portion, `COMMON_KEEP_MIN`), or more where it needs more to hold half a day of meals for its members (2 portions a member, `provision.ts` `LOW_FOOD_DAYS`, counting the home store as remembered and the rest of the pack). A household that needs all of it keeps it all. The rest is carried, at 50 before the walk (`COMMON_BASE`), to a sound hall the person knows (condition above 15), or else a shared storehouse, and left there. It is then the settlement's: both are buildings of no household. The meat counts as a cull's for one day (`CULL_MEAT_HOLD`). Meat from a body that was not culled (an animal dead of neglect, the last-resort slaughter, a deer) is never counted.
- **How the common meat is eaten.** The storehouse already had the path: "Eat from the storehouse" is offered to anybody hungry who remembers food there. From 298 a hall's store takes the meat of a cull (and fresh meat from nobody else), and a hall is eaten from in the same way ("Eat from the common table at the hall"). The shared meals of `meals.ts` are unchanged: a host still lays their own food.

Lab arms: `rich-no-culling` (every part off, equal to 297) and `rich-no-culling-crowd`, `-scarce`, `-old`, `-common`.

Saved, hashed and validated on load: the reason on a culled body (`Carcass.cull`), the count of cull meat a person carries (`Person.culled`), and two remembered facts about an animal, when it was born and of which mother (`SheepMemory.born`, `dam`), recorded while a reason to cull is switched on. A remembered mother may be dead. No random draw.

## Defaults changed from the approved design, and why

- **scarce is one day, not two.** Rules 297 part `feed` stocks only two days ahead, so "under two days" is the ordinary state of a stocked trough.
- **The household's share is half, not two days of meals.** In the three checkpoint towns 22 of 24 households with animals held no food in the home store, and their members carried 0 to 21 portions between them. Keeping up to two days of meals kept everything: in the first trial runs 14 culls in cinder gave 0 portions to the common table. Half, with the half-day line as a floor, gave 10 to 31 portions a run. Even so most culls give nothing: "our household is short of food: the meat stays with us" was the reason shown 130 times in the meadow run and 186 times in the cinder day 80 run.
- **Young may go for want of feed.** In the river run the grown animals of a starving coop were each the last of a pair or a mother, and the young starved one by one.
- **Not built: preserving (`keep`).** Drying or smoking the surplus first would need the gift to wait through a rack batch (work, up to two days of drying, a collection) and to be tracked through it. That is not a small change. Fresh meat goes to the hall. In the measured runs it did not linger: the halls held 0 meat at every day boundary but one (1 portion, cinder day 115).
- **Not built: a kindness memory of the gift.** `kindness.ts` records a helper and a helped person. A gift to the settlement has no recipient. The gift is in the feed and in the giver's own log.

## Repairs made on the way

- A walk to an animal stops 1.2 tiles from it toward the walker. Beside a pen that spot can be inside the pen, and the walk fails with "cannot reach them" (only a walk to a person has other ground to fall back on). The cull stands at the trough, where feed and water are left. Egg collecting, milking and hand feeding of housed animals still use the old spot.
- A sighting of an animal that is no longer there reads as a danger until the next look (`wildlife.ts` `isThreat`), so a death in a pen interrupted whoever was working beside it. Whoever saw a cull loses the sighting. Deaths from neglect still do this.

## Measured

Four rules 297 checkpoint saves, each run ten days twice from the same save raised to rules 298: once with every part off (297 behaviour) and once as 298. Probe `C:\dev\_claude_scratch\lw-cull298-20261130\probe298.ts`, output in `C:\dev\lw_labs\lw-cull298-20261130\` (`*-off-t1.txt`, `*-on-t4.txt`). One world each, so these are observations of four stretches, not rates. Each cell is 297 behaviour, then 298.

| | cinder day 80 to 90 | cinder day 110 to 120 | meadow day 90 to 100 | river day 50 to 60 |
| --- | --- | --- | --- | --- |
| culls | 0, 25 | 0, 48 | 0, 34 | 0, 8 |
| by reason (298) | crowd 15, scarce 10 | crowd 28, scarce 19, old 1 | crowd 14, scarce 19, old 1 | scarce 5, old 3 |
| by kind (298) | 25 chickens | 48 chickens | 30 chickens, 4 goats | 7 chickens, 1 sheep |
| of which young (298) | 2 | 2 | 7 | 1 |
| never rules broken at a cull | 0 | 0 | 0 | 0 |
| hunger deaths in housing | 6, 5 | 2, 7 | 1, 0 | 17, 15 |
| housed animal time at zero food | 3.0%, 2.5% | 0.6%, 2.5% | 1.2%, 0.8% | 8.5%, 9.1% |
| farm animals at the end | 70, 61 | 117, 70 | 76, 64 | 31, 21 |
| births | 10, 25 | 27, 35 | 15, 36 | 11, 9 |
| kinds in a pen with no grown pair at the end | 1, 1 | 1, 2 | 2, 3 | 4, 1 |
| meat recovered from culled bodies (298) | 98 | 183 | 154 | 34 |
| meat lost on a culled body (298) | 0 | 0 | 0 | 0 |
| kept by the households (298) | 88 | 152 | 143 | 23 |
| brought to a hall or storehouse (298) | 10 in 7 trips | 31 in 20 | 11 in 10 | 11 in 6 |
| households that brought it (298) | 3 | 5 | 4 | 4 |
| where (298) | three halls | three halls | two halls | two halls |
| eaten there (298) | 10, by 6 households | 31, by 17 | 9, by 7 | 8, by 5 |
| of those households, ones that had brought meat | 0 | 0 | 2 | 0 |
| meat in the common stores at the end | 0, 0 | 0, 0 | 0, 0 | 0, 0 |
| meat and pork eaten in the world | 19, 106 | 6, 187 | 1, 141 | 49, 77 |
| meat and pork spoiled in the world | 12, 8 | 4, 4 | 7, 12 | 27, 37 |
| people below 30 in hunger, share of samples | 0.6%, 0.6% | 1.5%, 1.5% | 2.2%, 1.9% | 0.7%, 0.8% |
| people who died | 0, 0 | 0, 0 | 0, 0 | 0, 0 |
| keepers' time on animal work | 20.7%, 17.5% | 18.8%, 21.5% | 18.3%, 27.2% | 23.1%, 24.6% |

The choice (298): decisions in which a cull was among the listed options, and those in which it was chosen: 225 and 45, 406 and 77, 210 and 54, 117 and 39. From the first decision that listed a cull to the one that chose it, the median was under 0.1 day in every run and the longest 3.2 to 6.0 days. What beat it was the upkeep work of rules 297: water left at the coop, a trip for water, grain for the animals, mixing feed. Cull walks that ended done: 27 of 47, 50 of 84, 35 of 57 and 12 of 43. The rest ended "the sheep is gone" (6, 11, 8, 0: another keeper got there first, or it died), were dropped for something better (7, 16, 7, 31) or for a danger (3, 2, 2, 0), or failed the check at the animal. In river most walks were dropped.

What the table shows:

- Culling happens: 25 to 48 culls in ten days in the three stretches with full coops, 8 in river, and no cull broke a never rule.
- Flocks are smaller at the end (60 to 87% of the 297 figure) and births are higher in three of four runs: room is made and filled.
- **Hunger deaths in housing did not fall**: 6 to 5, 2 to 7, 1 to 0, 17 to 15. The river die-off is still there. Two sheep and a chicken also died of thirst in housing under 298 (river, cinder 110) where none did under 297 behaviour.
- The meat is eaten: 77 to 187 portions of meat and pork eaten in ten days against 1 to 49. Spoilage moved between 4 fewer and 10 more.
- Between 7% and 32% of the cull meat reached the common table, always a hall (no storehouse was used), and 8 to 31 portions of it were eaten there by people of 5 to 17 households, all but two of which had brought none. The 2 and 3 portions not eaten there in meadow and river spoiled or were carried off; that was not traced.
- People's hunger did not move (within 0.3 points) and nobody died in any run.

## Checked

`tests/culling.test.ts`, 16 staged scenes through the real option, decision, activity and animal code, each with the rules 297 contrast and the part's switch: a coop of twelve holding ten offers the cull of the oldest spare rooster at 46 less the walk, not at 297, not with nine; males first, then the oldest hen, never one carrying young, with young, not grown or the last of its sex, and a barn of three pairs is blocked with the reason; under a day of feed known culls at 48 and at 56 with a hungry animal, not with a day in the trough, the pack or the home store; the oldest of the young goes for want of feed when no grown animal may, and never for crowding or age; a hen past 39 days is culled at 42 while another grown hen is left; not at night, not with a critical need, not while a body waits; the act leaves the ordinary body marked with its reason, a feed line, and no memory of the animal, and a save taken there loads and runs equal; a hen found carrying young and a last rooster are not killed; the household keeps two of four portions and two go to the hall, with a save taken mid-way equal and the count in the hash; a woman of another household eats the meat at the hall, and not at 297 or with the part off; the storehouse when no hall is known; a household keeps what it needs for half a day of meals; meat of a body that was not culled is never counted; a bad count, a marked body under rules 297 and a bad remembered age are refused on load, a dead mother is not; every part off, and authored worlds, offer and run what 297 does for 600 ticks; the lab arms parse. The ledger is conserved in each.

On 30 November 2026: tsc clean, `tests/culling.test.ts` 16 of 16, `npm run test:quick` 3,639 of 3,639 (418 files), the full suite 4,593 of 4,593 (792 s) with the rules 297 pin unchanged. The rules 298 pin (`tests/v298_continuation.*`, recorded in a clean checkout of 4ef87198) runs one ordinary world (Normal gen-2 with arrivals) to tick 48,000 with a save and reload, validation and the conservation check: 43 alive, 18 kept animals all housed, 10 chickens (12 in the rules 297 pin of the same world), 4 culls, 3 portions of meat brought to the common table in 2 trips, 1 culled body lying, 0 meat in the common stores at the save.

## Still open

- **Culling does not stop the hunger deaths.** In the river run the keepers of the starving coops were single people who slept, fled and butchered dead animals while the trough stood empty. A cull removes one mouth at a time and each body then waits to be butchered. Whether a larger cull, a second keeper or feed bought from a neighbour is the answer is not measured.
- **Mostly roosters go.** Males first leaves coops of hens with one rooster. If he dies, the coop cannot breed until a cockerel grows. Two coops in the cinder run ended with hens and no grown rooster (one under 297 behaviour).
- **Fresh meat is not preserved** before it is given (part `keep`, above).
- **The common table is small.** 10 to 31 portions in ten days in towns of 75 to 155 people, from 3 to 5 households. Larger animals would give more, and there are few of them.
- **The storehouse path is tested, not seen.** Every gift in the four runs went to a hall.
- **Work on housed animals from the wrong side still fails** for eggs, milk and hand feeding (the walking spot, above). Not measured how often.
- **A death in a pen still reads as a danger** to whoever sees it, except at a cull.
- **Long runs.** Nothing here was measured beyond ten days from a checkpoint. Whether flocks settle, and at what size, over a season is not known.
- **The look in the app** was not checked. The feed lines, the option reasons and the hall's store are the ordinary inspector text.
