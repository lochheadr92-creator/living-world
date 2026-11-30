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

## Not measured, and limits

- No ordinary-world measurement: whether herds fare better or worse with the keeper walking in is not known.
- People choosing somewhere to stand idle look only for ground that is not solid, so somebody may stand in a paddock.
- A wolf or a deer steering locally can step into a paddock; the fence is not a wall to them.
- An animal that goes out to graze by the gate is outside the fence while it does.
