# Livestock care (rules 293)

Source: `src/sim/livestock_care.ts`, called from `updateSheep` and `forage` in `src/sim/livestock.ts`.

**Not measured.** The effect of rules 293 in ordinary worlds has not been measured yet: the 60-day measurement was deferred on Ryan's word of 29 November 2026. What follows is what the rules 292 traces showed, what the code does, and what the staged checks prove. Whether herds now last is unknown.

## What stood before

Three fresh 60-day worlds were traced at rules 292 (meadow, river, cinder; `C:\dev\lw_labs\water292\trace292-*.out`). Births rose to 30, 24 and 3, and 82 farm animals died, every one of neglect. At day 60 meadow had none left, river three (two sheep and a goat) and cinder two (a cock and a bull). `docs/LIVESTOCK_WATER.md` says nothing survived in any run and gives 21 births for river; the trace logs show the survivors and 24 births.

The causes in the code at rules 292:

- **Nothing heals.** `updateSheep` takes 0.025 health a tick while an animal has no food or no water and never gives any back. Time without is a lifetime budget of 4,000 ticks (1.67 days). Adult animals that were watered most days died when their dry hours added up: the traces show `zeroWater 4000` or `4001` on animals that lived 9 to 50 days.
- **Newborns start empty.** `makeFarmAnimal` gives food 0 and water 0. A newborn in stocked housing eats and drinks from the store on its next tick. In housing with a dry store it never does: 32 of the 82 deaths were young that died at exactly 1.67 days old.
- **A fallen pen still holds its animals.** Livestock housing decays like any building (`DECAY_PER_TICK`, 0.0015 a tick for a chicken cage or paddock, more in storms) and `updateBuildings` in `world.ts` destroys it at condition 0. In meadow the founders' coop "collapsed from neglect" on day 42.83. `homeForAnimal` (`farm_species.ts`) then finds no home, and `updateSheep` drops the animal's `housing` (`if(s.housing && !home) delete s.housing`). The animal keeps its household and its tether. A tethered animal forages only within two tiles of the tether, and a tether with no housing wears at 0.005 a tick, so it stands there for 20,000 ticks (8.3 days) before the tether breaks and `hhId` becomes 0. All eleven chickens of that coop died: eight still tethered, three within two days of going loose. The same path runs when a household ends: `dissolveHousehold` (`households.ts`) sets its buildings' household to 0, so the pen is no longer the animal's home, while the animal still names a household that is gone.
- **A loose animal does not look far.** `forage` finds water and food within eight tiles only. The three loose meadow chickens died of thirst about three tiles from the fallen coop.

## What 293 does

Four parts, switched separately. Rich worlds at rules 293 and later only. Nothing is saved and the rule makes no random draw.

- **heal**: a farm animal with both food and water regains 0.01 health a tick, up to 100. The loss stays 0.025. One hour without is made good by two and a half hours with. A whole day without (60 health) is survived and mended in two and a half days. An animal without food or water for more than two days in seven still dies. A higher rate was not chosen: at 0.025 an animal watered every other day would never die, and neglect should still kill.
- **young**: at birth each of the young takes from its mother half of the food and half of the water she holds at that moment, at most 11 food (half a portion) and 0.5 water. Nothing is created. Food and water inside an animal are already off the ledger (`consume` records them when eaten), and the mother's reserves fall by exactly what the young receive. Taking from the housing store at birth was not added, because the standing rule already feeds a newborn from a stocked store one tick later, and the deaths were in housing with nothing in the store.
- **keeper**: an animal goes loose at once when its housing has stopped being its home (collapsed, or its household gone) or when the household it names is no longer in the world. Loose means no tether, household 0 and no pregnancy, the same state a worn-through tether leaves, which save validation already accepts. Any household may then take it up with the existing `acquire` and `house` work. Passing the animals to an heir household was considered and not chosen: the pen does not pass (`dissolveHousehold` frees it), a household herd is capped at 32 and validated, and the heir may live far from the pen, so the animal would again stand tethered where nobody waters it. A household whose pen falls loses its animals under this part even though the household lives; it kept them before, and they died.
- **roam**: an animal with no tether that finds no water within eight tiles looks out to twenty tiles once every 120 ticks, and remembers the nearest shore it has a path to in the existing `waterMemory` field, which `forage` already walks to. One that finds no food within eight tiles heads for the nearest within twenty. This part was not in the brief. It was added because the rules 292 trace shows loose animals dying beside the pen, so `keeper` alone would not save them. It applies to every untethered farm animal, the wild founders included.

Below 293, and in authored worlds, the rules 292 code runs unchanged. At 293 with every part off the animals end in the same state as at 292 (`tests/livestock_care.test.ts`).

Lab arms: `rich-no-livestock-care` (every part off, equal to 292), `rich-no-livestock-care-heal`, `-young`, `-keeper` and `-roam`.

## Checked

Staged scenes in `tests/livestock_care.test.ts`, each with the rules 292 contrast and the part switch: a fed sheep heals 0.01 a tick and stops at 100; a sheep without water still loses 0.025 and dies; two lambs take 11 food and 0.5 water each from the ewe, and ewe and lambs together hold what the ewe alone holds at 292, with the ledger's created goods equal; sheep in a fallen barn go loose at once; a tethered sheep of a household that is gone goes loose and one of a living household stays kept; a loose hungry sheep walks to feed twelve tiles off, a tethered one does not; a loose thirsty sheep with no shore within eight tiles finds one ten to eighteen tiles off and walks to it. Continuation pin: `tests/v293_continuation.*`.

On 29 November 2026: tsc clean, `tests/livestock_care.test.ts` 10 of 10, the full suite 4,516 of 4,516. The pin runs one ordinary world (Normal gen-2) for 20 days at 293 with a save and reload, validation and the conservation check, and they pass. That is a check that the rule runs cleanly, not a measurement of herds.

## Still open (for rules 294 and after)

- Pens fall down. Nothing in this rule keeps livestock housing in repair, and under `keeper` a fallen pen now empties the herd into the wild.
- Housing still runs dry. 293 lets animals outlast dry spells; it does not change how often keepers bring water or feed.
- Breeding needs a male and a female of one species in the same housing, or tethered within four tiles for the same household. The founders are one pair of each species, acquired by whichever households reach them, so pairs are split.
- Loose animals do not breed: both breeding paths need a household. There is no wild regeneration, and a species whose last pair dies is gone for good.
- A newborn of a loose or unhoused mother is not tethered or housed.
