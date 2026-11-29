# Livestock upkeep (rules 297)

Source: `src/sim/livestock_upkeep.ts`, called from `production.ts` (`collectOptions`, `waterLeaf`, `demandsOf`, `productionOptions`), `wells.ts` (`wellFetchOptions`), `livestock.ts` (`livestockOptions`, `livestockMaterials`, `updateSheep`, the `mate` work) and `herd_value.ts` (`herdReasons`).

Ryan, 29 November 2026: apply all the fixes the pen trace suggested. This is one rules version with seven separately switched parts. Nothing is saved and nothing is drawn. Rules 296 and below, authored worlds, and rules 297 with every part off are unchanged.

## What the pen trace found (rules 296)

A read-only trace of pens from checkpoint saves of three 120-day worlds (`C:\dev\lw_labs\pentrace`, saves in `C:\dev\lw_saves\rules296`):

1. **Pens were a pantry.** Rules 292 part `keep` blocked only the water asked for the animals. Any other household demand treated the pen as a household store. One person took one unit of water out of a coop "to bake the household's grain into bread" and put it back, every 18 ticks. One household took 41 grain out of its coop in five days while eight chickens starved.
2. **Water trips failed with "pack is full".** Neither the shore trip nor the well trip checked pack room.
3. **The water trip lost.** It scored 23 to 26 (34 to 35 while a pen was about to run dry) against other work at 30 to 47, and was chosen in 5 to 8 of 100 decisions where the keeper reckoned the pen short. Building 297 found a second cause the trace had not named: `productionOptions` returns before any supply is offered while the person's hunger or thirst drive is above 30, so for much of the day the trip was not on offer at all, while mixing feed and feeding by hand (offered by `livestockOptions`) still were.
4. **Feed was not stocked ahead.** Grain was asked for only once an animal was remembered hungry, one or two units, and at most three a trip were left at the pen. Twelve chickens eat three grain a day.
5. **No brake on breeding.** A housed female conceived whenever she was fed and watered herself. Eight chicks hatched into an empty coop in ten days.
6. **Pairs did not form** for sheep, pigs, goats and cows. Each household took one animal, first come, so the female was one household's and the male another's. Loose animals cannot breed.
7. **Tethered animals died beside the household's own pen**, because leading one in waited for a pen believed to hold two portions of feed and two of water, and empty pens lost their water (finding 1).
8. **Drinking went in list order.** A delivery went to the first few animals though a later one stood at nothing.
9. **Keepers under-count residents** of a full coop by about one (a person holds at most twelve livestock memories).

## What 297 does

- **pantry**: water, grain, hay and prepared feed are not collected out of livestock housing while the keeper would stock it. The test is the one `livestockOptions` uses to stock it: animals of the household the keeper remembers in it, or an animal about to be housed (a tethered animal of the household's, or a loose animal of a species the housing takes that the household would lead in). Using the same test on both sides is what ends the loop: what a person puts in, the same person does not take out. Housing the keeper knows no animal for is a store again, so feed is not stranded for good. The test is the keeper's own knowledge, so a housemate who remembers no animal in the pen may still take from it (6 units across two of the six measured runs, against 243 in the same two before).
- **pack**: a water trip, to the shore or to a well, for any purpose, is offered only with room for one unit, and a well trip asks for no more than there is room for. This is general, not only for the animals: a trip that can carry nothing fails for every purpose, so offering it was never true. One addition for the animals: a keeper whose animals are short (part urgent), with no room and no water in hand, may put the heaviest stack of materials in the pack that no plan, promise, errand or open need of theirs asks for down in the home store (stone, wood, planks, bricks, clay, ore, iron, charcoal, handles; never food, tools or seed). It is the ordinary deposit, worth 60 less the walk.
- **urgent**: while the keeper reckons the household's animals short of water, the water is wanted at base 70 (32, or 44 under rules 292) and leaving it at the pen is worth 60 (40). Short means: housing with animals in it, or waiting for one of the household's own, is expected to hold under half its stocking target or under two days of its residents' drinking, or a tethered animal of the household is thirsty. Between that and the full target the rules 292 weights stand, so topping up stays routine. Not at night, not with a critical need of the keeper's own, not with danger near. The trip is also still offered to a keeper who is hungry or thirsty short of a critical need (not tired, not hurt), when `productionOptions` offers no other work. Why 70 and 60: other work in the trace scored 30 to 47; a good mood multiplies work by up to 1.3 and company by up to 1.6 (`mood.ts`), which lifts those to about 61; a trip at base 70 is 64.4 before the walk and came out at 55 to 64 in the measured runs. It still loses to eating when hungry (about 57 to 66), to a drink when thirsty, to a ripe harvest in a good mood and to hauling to a house under way (62 to 66).
- **feed**: feed is stocked ahead as water is. The keeper asks for grain when the feed expected in the housing (as last seen, prepared feed counting half a unit, less what the remembered residents eat since) is under two days of those residents' need; hay is cut on the same test; up to six units are left a trip (three before). While the feed is expected to run out within a day the grain is wanted at base 52 (32), the trip is still offered to a peckish keeper as the water is, and leaving feed at the pen is worth 52 (40).
- **brake**: no conception in housing whose store cannot feed and water the herd it holds and one more of the species for one day. Prepared feed makes up what the grain or hay lacks, half a unit each. This reads the real store, not anybody's memory of it. That is deliberate: it is the animal's body answering scarcity, in the same way her own food and water already decide whether she conceives. It applies to breeding inside housing and to the keeper's `mate` work on a housed female. Tethered animals outside housing have no store and breed as before.
- **pair**: a household that keeps one animal of a species has first call on its mate. Toward the loose animal that completes the pair it is pulled 14 more (on top of the 16 it already had). A household that knows a loose animal's mate is kept by another household which lacks that sex is pulled 30 less (memories up to four days old count). And a tethered animal of the household's own is led into its pen at 50 (42) once the pen is believed to hold a day of feed and water for its residents and the newcomer, at least one unit of each (two portions each before). No wild breeding is added.
- **thirst**: within one housing the animal with the least water drinks first, ties by id. An animal about to drink leaves the unit when a thirstier resident at the trough has not drunk yet.

Finding 9 (under-counted residents) is not fixed. A fix needs either a saved count on the keeper's memory of the pen or a larger memory cap. Its effect is small here: the water target is two units for each resident (eight days for a chicken) and the feed margin is two days.

Lab arms: `rich-no-livestock-upkeep` (every part off, equal to 296) and `rich-no-livestock-upkeep-pantry`, `-pack`, `-urgent`, `-feed`, `-brake`, `-pair`, `-thirst`.

## Measured

Six rules 296 checkpoint saves, each run ten days twice from the same save raised to rules 297: once with every part off (296 behaviour) and once as 297. Probe `C:\dev\_claude_scratch\lw-upkeep297-20261129\probe297.ts`, output in `C:\dev\lw_labs\lw-upkeep297-20261129\`. One world each, so these are observations of six stretches, not rates.

| run | 296 behaviour | 297 |
| --- | --- | --- |
| **river day 50 to 60** | | |
| water taken out of pens by people | 95 units | 0 |
| grain taken out of pens by people | 53 units | 0 |
| water trips failed, of all trips | 378 of 687 (304 "pack is full") | 27 of 347 (1 "pack is full", 21 "the well is empty") |
| kept animal time at zero water, zero food | 1.9%, 0.8% | 0.3%, 2.2% |
| farm animals at day 60, births, deaths | 30, 14, 3 | 40, 22, 1 |
| **river day 60 to 70** (the hunger wave) | | |
| water taken out of pens by people | 36 units | 1 |
| hunger deaths | 8 chickens | 0 |
| kept animal time at zero water, zero food | 1.6%, 5.8% | 0%, 0% |
| births | 8 | 3 |
| in pens at day 70 | water 3, grain 11, hay 4, prepared feed 17 | water 32, grain 1, hay 8, prepared feed 14 |
| **meadow day 20 to 30** | | |
| water trips failed, of all trips | 21 of 52 (19 "pack is full") | 4 of 65 (0 "pack is full") |
| animals short, no water in hand, room in the pack: trip chosen | 7 of 361 decisions (1.9%) | 42 of 60 (70%) |
| kept animal time at zero water, zero food | 10.2%, 2.6% | 0.8%, 2.5% |
| farm animals at day 30, births, deaths | 7, 0, 2 (thirst, tethered) | 13, 4, 0 |
| animals led into a pen | 2 | 6 |
| pairs of one species in one pen | none | pig (day 25.6), goat (27.1), cow (27.5); one pig conceived and farrowed four |
| **cinder day 20 to 30** | | |
| water and grain taken out of pens by people | 51 and 33 units | 0 |
| water trips failed, of all trips | 70 of 157 | 3 of 48 |
| animals short, no water in hand, room in the pack: trip chosen | 41 of 454 decisions (9%) | 35 of 81 (43%) |
| kept animal time at zero water, zero food | 13.1%, 13.8% | 0.6%, 8.8% |
| farm animals at day 30, deaths | 3, 5 | 6, 2 (two tethered pigs, hunger) |
| animals led into a pen | 2 | 6 |
| pairs of one species in one pen | none | goat (day 24.4) and cow (25.4), one paddock; the cow conceived |
| **cinder day 30 to 40** | | |
| water and grain taken out of pens by people | 187 and 20 units | 3 and 2 |
| pairs of one species in one pen, conceptions | none, none | none, none |
| farm animals at day 40 | 2 | 3 |
| **river day 80 to 90** | | |
| kept animal time at zero food | 3.9% | 0% |
| farm animals at day 90, births, deaths | 18, 0, 1 | 38, 19, 0 |
| pairs of one species in one pen, conceptions other than chickens | none, none | none, none |

Holding water with the pen short (meadow and cinder, day 20 to 30, 297): the keeper left it at the pen in 21 of 36 and 33 of 64 decisions, fetched more first in 7 and 9, saw to a need of their own in 3 and 7, and chose other work in 5 and 13. The 296 figures for this (5 of 7, 61 of 73) are not comparable, because most of those deposits were the pantry loop.

The older measure of the trace (every decision where the pen is below its full target and the keeper holds too little, whatever their state) moves from 5 to 8% to 10 to 17%. Most of what remains is not a lost trip: the keeper is leaving water at the pen, has no pack room, is asleep, or the pen is only below its target and the trip is routine.

### What it costs people

People below 30 in thirst and in hunger, share of person samples, 296 behaviour against 297:

| run | thirsty | hungry | keepers' time on animal work |
| --- | --- | --- | --- |
| river 50 to 60 | 0.4% to 0.3% | 0.6% to 0.5% | 11.7% to 15.1% |
| river 60 to 70 | 0.8% to 0.7% | 0.9% to 1.0% | 8.9% to 13.5% |
| river 80 to 90 | 1.1% to 1.1% | 5.7% to 5.5% | 7.5% to 11.3% |
| meadow 20 to 30 | 0.3% to 0.3% | 0.4% to 0.5% | 10.4% to 19.1% |
| cinder 20 to 30 | 1.5% to 1.6% | 3.1% to 3.5% | 5.7% to 9.7% |
| cinder 30 to 40 | 0.9% to 0.6% | 1.2% to 1.2% | 4.8% to 4.8% |

No person died in any 297 run (one in meadow under 296 behaviour). The adults of households with animals or pens spend 4 to 9 points more of their time on animal work. Thirst and hunger move by at most 0.4 points either way.

## Checked

`tests/livestock_upkeep.test.ts`, staged scenes through the real option, decision and animal code, each with the rules 296 contrast and the part's switch: grain for a hungry sheep is collected out of its barn at 296 and not at 297, while the grain at home still is; water stays in the barn whatever it is wanted for; a pen with no animal known for it is a store again; no water trip with a full pack, a well trip no larger than the room, and spare stone put down at home first; water for a dry barn at base 70 and left at 60, the trip above 55 and the deposit the first choice of a keeper holding water; a peckish keeper is still offered the trip; not with a critical need, and not for a coop only below its target; a coop of twelve asks for seven grain before a hen is hungry and six are left; grain at base 52 while the trough runs out within a day; a hen does not conceive into an empty coop and does into one holding a day for three; one unit goes to the hen with the least water; the keeping household is pulled 14 more toward the loose ram and a neighbour 30 less; a tethered ewe is led into a barn holding a day of hay and water; every part off, and authored worlds, offer what 296 offers; the lab arms parse.

On 29 November 2026: tsc clean, `tests/livestock_upkeep.test.ts` 20 of 20, `npm run test:quick` 3,623 of 3,623, the full suite 4,576 of 4,576 (932 s) with the rules 296 pin unchanged. The rules 297 pin (`tests/v297_continuation.*`, recorded in a clean checkout of 8f9bac27) runs one ordinary world (Normal gen-2 with arrivals) to tick 48,000 with a save and reload, validation and the conservation check: 43 alive, 18 kept animals and all 18 housed (13 and 11 in the rules 296 pin of the same world), 3 pairs of one species housed together, 21 water in the housing.

## Still open

- **A pair already split between two households stays split.** First call works while one of the pair is loose (meadow and cinder at day 20). Where the female is housed by one household and the male by another (cinder day 30, river day 80), nothing moves either animal. That needs a way for an animal to change household: a gift, a swap or a sale. Not built.
- **Founders are one pair of each species** and loose animals do not breed. A species whose last female or male dies is gone. River has had one cow since worldgen.
- **Tethered animals with no pen still starve.** The two cinder deaths under 297 were pigs tethered by households with no housing for them; `feed` stocks housing, not tethers.
- **Feed is hand to mouth in full coops.** Hunger time fell to 0 in two river runs, and the grain in the pens at the end was lower than under 296 (it is eaten, and prepared feed is mixed from it). Whether the settlement's grain keeps up with coops at their cap of twelve over a season is not measured.
- **Pens fall down.** A coop at condition 10 collapsed in the river day 80 run and its twelve chickens went loose (eight were led in elsewhere). Nothing here keeps housing in repair.
- **Resident under-count** (finding 9), above.
- **Long runs.** Nothing here was measured beyond ten days from a checkpoint.
