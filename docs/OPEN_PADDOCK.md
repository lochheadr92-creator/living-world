# The open paddock (rules 300)

1 December 2026. Ryan, watching the app: "animals dont sit inside pens they sit outside it, so they need to be just a boundary of
some kind which allows them to walk around inside it". Asked whether to change the rule or only the drawing, he chose the rule.

## What stood before

A paddock was a solid 3 by 3 building, like a barn. Nothing could stand in it. A housed animal was held within a tile and a half of
the door tile, which is just outside the bottom-left corner, so the whole herd stood in one heap at the gate, outside the fence, and
the keeper fed, sheared and milked them there.

## What rules 300 does (`src/sim/open_paddock.ts`)

- **The ground of a paddock is open.** Its tiles are not solid (`registry.ts registerBuilding`). They are still the paddock's:
  nothing is laid out, planted or grown on them.
- **A walk goes round it.** A step across a paddock costs four times open ground (`pathfinding.ts tileCost`, `PEN_PATH_COST`), so a
  path only enters a paddock when it is going there.
- **Inside the fence is at home.** A housed animal of a paddock eats and drinks from the store, breeds and waits its turn at the
  water inside the fence as it did within a tile and a half of the door (`atPen`).
- **The animals move about inside.** With nothing drawing it out to graze or drink, a housed animal walks in by the corner beside
  the door, goes to a spot of its own and stands; every 400 ticks it has another spot (`penSpot`, from the animal's id and the tick,
  no random draw). Two animals therefore do not stand on one point.
- **Grazing is as before.** A paddock animal still grazes and drinks within two tiles of the gate, and comes back in afterwards.
- **The keeper goes in.** Work on an animal is done beside the animal, which is now inside the fence; the trough, the store and the
  door tile are where they were.

Barns and chicken cages are unchanged: solid, their animals at the door.

Drawing (any rules version): the paddock is drawn before whatever stands in it and the two near sides of its fence again after, so an
animal inside is behind the near fence (`building_models.ts paddockFront`, `renderer.ts`).

## Switch

`rich-no-open-paddock` holds paddock animals at the gate as before. The ground of a paddock stays open with the switch off, because
the solid map is set when the paddock is registered: the arm removes where the animals stand, not the open ground.

## Evidence

`tests/open_paddock.test.ts`, staged, each with the contrast below rules 300: the ground open and still the paddock's; a walk past
goes round and a walk in arrives; sheep walk in from the gate, stay inside, use several parts of the paddock and do not share a
point; a spot takes no random draw; a sheep in the far corner eats and drinks from the store; a barn is as before; the switch.

## Measured

Fresh worlds, not saves. Four ordinary Normal worlds (gen-2, meadow, river, cinder; arrivals on) run to day 25 at rules 300, then forked: the rule on and off for ten more days, two runs each (the save as it is and nudged by one random draw), 16 runs (`C:\dev\lw_labs\paddock300-20261201resh`, probe `C:\dev\_claude_scratch\housed-hunger-20261130\probe300f.ts`). Observations of one world per cell, not rates. Off, the switch holds animals at the gate as before (the ground of a paddock is open in both). Each world had one or two paddocks. On against off:

| | rule off | rule on |
|---|---:|---:|
| share of the time a paddock animal stands inside the fence (gen-2, meadow, river, cinder) | 18, 32, 34 and 37% | 72, 99, 100 and 99% |
| different places paddock animals stood (sum of four worlds) | 19 | 592 |
| people seen inside a paddock (samples, sum of four) | 191 | 441 |
| animal work done inside a paddock, as a share of all animal work (sum of four percentages) | 9.9 | 15.2 |
| people idle inside a paddock (samples) | 13 | 23 |
| farm animals at the end (sum of four) | 82.0 | 84.5 |
| births (sum of four) | 42.0 | 45.0 |
| people hungry, people who died (sums) | 6.1 and 0.5 | 5.8 and 0.5 |
| hunger deaths of farm animals in meadow, river and cinder | 1.0 | 0 |
| **hunger deaths of farm animals in gen-2** | **1.5** | **5.5** |

The ledger was in balance in all 16 runs.

What it shows: animals stand inside the fence and use it (72 to 100% of the time against 18 to 37%, by world), the keepers work inside it, and people do sometimes stand idle in one (23 samples in all, against 13). It does not show that herds fare better. In gen-2 the rule on went with more hunger deaths: pigs, goats and a cow starved (7 and 4 against 2 and 1). That world's paddock stores were already empty at day 25, so the animals lived on what they grazed near the gate and on feed brought in small amounts, and in both arms they were dying; with the rule on the pigs reached no food within two days of the fork where two of them kept eating with it off. The cause is not found: where the animals stand is the one thing that changed, and a daily trace (food, whether inside, distance from the door, the paddock's store) shows the same food in the store and the pigs at the same door tile. In the other three worlds no farm animal died of hunger with either arm in the paddocks.

A first measurement from the four rules 297 checkpoint saves was discarded: with the rule on no paddock animal ever stood inside the fence (0 of about 17,000 samples). A paddock in a save made at rules 297 is solid, and raising the rules version of a loaded save does not reopen its ground (inferred, not traced), so that comparison could not show the rule.

## Two faults found on the way, both repaired

Recording the pin loaded a world saved at rules 300 and continued it, which the staged tests had not done. (1) The load check holds a tethered animal within two tiles of its tether, and a paddock animal's tether stays at the door tile while it now stands inside the fence: such a world could not be loaded (`livestock.ts standsInOwnOpenPaddock`). (2) The table of paddock tiles for the path cost is filled when a building is registered, and a loaded or copied world does not register its buildings one by one, so the loaded copy walked across a paddock the original went round, and drifted from it after about 50 ticks (`registry.ts buildPenTiles`). Each has a test in `tests/open_paddock.test.ts` that failed before its repair.

## Not measured, and limits

- Whether herds fare better or worse over a longer stretch, and why the gen-2 world lost more animals to hunger with the rule on (see Measured).
- People choosing somewhere to stand idle look only for ground that is not solid, so somebody may stand in a paddock.
- A wolf or a deer steering locally can step into a paddock; the fence is not a wall to them.
- An animal that goes out to graze by the gate is outside the fence while it does.
