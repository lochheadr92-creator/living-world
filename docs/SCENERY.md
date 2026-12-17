# Scenery: the lived-in village (presentation only)

Ryan's instruction of 17 December 2026: make the Living World village look lived in, in nine gated phases (0 audit, 1 to 8 scenery groups). Nothing here changes the simulation, a saved field or the rules version. Everything is drawn from existing state, entity ids and, for transient particles only, the cosmetic `rnd` in `src/render/effects.ts`.

Tier 2 (Character) and Tier 3 (Decoration) follow Ryan's direct instruction of 17 December 2026 (pottery, broomsticks, shovels, toys and "all" the groups). Whether decorative ambient detail is a recorded exception to the AGENTS.md rule "presentation must not dress up state that is not there" is still an open decision of Ryan's. This catalogue does not settle it.

## The three tiers

- Tier 1, State. Drawn from a saved field, an item count or a record. Appears only while that state is true.
- Tier 2, Character. An invented object standing for one real attribute (trait, life stage, skill). The mapping is fixed here. No new state.
- Tier 3, Decoration. No simulation meaning. Chosen by `hashUnit` from entity ids and gated by what the settlement has really built. Never clickable, never in a tooltip, the inspector, the feed, event cards or any report, never in a picking layer.

When unsure, use the lower tier.

## Phase 0 audit (read on 17 December 2026 at HEAD cf60559f)

Evidence level: reading code and grep output, so every row is LIKELY. The baseline numbers and the drawn versus never drawn check in the handoff are VERIFIED (run on the real page). Rows marked "audit again" are deepened at the start of the phase that builds them.

| # | Element (phase) | Status | Where it is drawn today | Note |
|---|---|---|---|---|
| 1 | Yard props, five kinds (1) | exists | `buildings.ts` `homeVariety` 149 to 218, `variety.ts` `yardProps`, `yardOffset` | finds the household and its people every frame, to move into the tick cache |
| 2 | Sack by the door (1) | exists | `buildings.ts` 113 to 115 and 144, `sack()` 326 | home holding more than 4 weight of goods |
| 3 | Tool by the door, basket, fishing gear, shoes, gloves, blanket, garment, hay, planks, bricks, stone (1) | missing | none | store items exist (`toolreg.ts`) |
| 4 | Real toy variant (1) | partial | generic toy in `homeVariety` | `toyName` variant not used |
| 5 | Tier 2 tells: broom, bench, staff, stool, spade, cairn (1) | missing | none | |
| 6 | Tier 3 yard decoration (1) | missing | none | roof tint (`homeTint`) exists |
| 7 | Lit windows at night (2) | partial | proximity rule `homeOccupied`, `workstate.ts` 36 to 43, used in `effects.ts` | window draw site audit again, `bld_home.ts` 55 has the shuttered windows |
| 8 | Hearth smoke from heat and fuel (2) | partial | `effects.ts` case 'smoke' 138, `nextSmoke` map | what it is tied to today: audit again |
| 9 | Hall smoke from the louvre (2) | partial | louvre drawn `bld_food.ts` 329, `hallOccupied` exists | smoke loop is an open question of Ryan's (no hall fire state in the simulation) |
| 10 | Roof decay stages (2) | partial | `buildings.ts` `wear` 281 to 295, one stage below condition 55 | |
| 11 | Upgrade scaffolding (2) | partial | `construction.ts` 285 to 295 and 442, scaffold round an old home before the new wall | whether it reads `b.upgrading`, and delivered materials: audit again |
| 12 | Kiln, smithy, timber yard, quarry, bakery, brewery, mill, barn state looks (3) | partial | `STOCK` slots `buildings.ts` 34 to 80, sparks and smoke `effects.ts` 77 to 138, sawdust `bld_work.ts` 23, kiln arch glow `bld_work.ts` 285 | per building audit again |
| 13 | Storehouse crates, granary fill, well water, food rack (3) | exists | `buildings.ts` 107, 238, 84, 87 to 100 | do not draw a second copy |
| 14 | Bunting and dressing at occasions (4) | missing | none found | |
| 15 | Tables and benches at outdoor meals (4) | missing | none found (only poses) | |
| 16 | Fire seats (4) | exists | `scenery.ts` `drawFireBase` 280, log seats at the fire | drawn for every fire, not hashed or gated |
| 17 | Scorch ring after a song (4) | missing | none | `b.sung` exists in the simulation |
| 18 | Dance ring (4) | missing | none | `dance.by` read by poses in `animation.ts` 203 |
| 19 | Market goods (4) | unknown | none | whether `Occasion` holds goods: audit again (`types.ts` 634) |
| 20 | Grave markers (5) | partial | `scenery.ts` `drawGrave` 211, `graveSprite` `sprites.ts` 562 | one look for every age, no flowers |
| 21 | Ruins (5) | missing | none | collapse only calls `addFx` (`sim/buildings.ts` 282), `world.fx` is trimmed |
| 22 | Abandoned homes (5) | missing | none | |
| 23 | Stumps (5) | blocked, conflict | `renderer.ts` 226 | stumps are deliberately not drawn (Ryan's request, 2 December 2026). Needs Ryan's decision before Phase 5 item 4 |
| 24 | Plot furrows (6) | exists | `scenery.ts` `drawPlot` 351, furrows 358 | weeds and fallow look: audit again |
| 25 | Paddock mud and hoof marks (6) | missing | fence only (`building_models.ts` 354, `scenery.ts` 234) | |
| 26 | Milk pail, egg basket (6) | missing | none | milk and egg are food kinds in stores (`types.ts` 10) |
| 27 | Scarecrow, plot fence posts (6) | missing | none | |
| 28 | Wet roofs, mud on paths, puddles (7) | missing | none | `worn_paths.ts` exists |
| 29 | Flood marks (7) | partial | tile tint `terrain.ts` 204 to 205 for flooded and recovering | waterline on buildings missing |
| 30 | Snow (7) | missing | none | no snow in the simulation |
| 31 | Wind lean of smoke (7) | partial | `effects.ts` 156, 173, 277, `renderer.ts` 167 | |
| 32 | Person tells: fever, injury, limp, sling, cut, mourning (8) | exists | `animation.ts` 44 to 72 `Condition`, `characters.ts` near 540 | do not draw a second copy |
| 33 | Walking stick, carried toy, wet clothes, extra wrap (8) | missing | none | `cloakDrape` in `person_mesh.ts` |

## Phase sections

Each phase fills its own table here in the same commit: element, tier, exact state or attribute, file, flag.

### Phase 1: yards and doorsteps

Built 17 December 2026 (session 2). Code: `src/render/yard_props.ts` (which props and where), `src/render/yard_sprites.ts` (their
look, one cached sprite per kind and variant), `src/render/scenery_flags.ts`, wired in `BuildingPainter.homeVariety`
(`src/render/buildings.ts`). Test: `tests/scenery_yards.test.ts`. Share measurement: `scripts/scenery_yard_shares.ts`.
`yardProps` and `yardOffset` in `variety.ts` are unchanged and still exported; with `SCENERY_FLAGS.yards` false the painter draws them
exactly as before.

Homes only (lean_to, hut, house). A home where no living person's household names it as home shows no yard props at all (the
sack by the door is older and unchanged). Previously such a home could still show stock props. On the two measured seeds this was 4
of 161 home rows.

Tier 1, State (flag `yards`). Read from the home's own store `b.store.items` and its living members.

| Element | Kind / variant | Exact state behind it | File |
|---|---|---|---|
| Firewood | firewood | wood at least 2 (older trigger) | yard_props.ts `stateCandidates` |
| Jugs | jugs | water at least 1, or jar at least 1 (older trigger) | same |
| Drying herbs | herbs | berries + grain + hay at least 2 (older trigger) | same |
| Hide on a frame | hides | hide + leather at least 1 (older trigger) | same |
| Toy, named | toy / `toyName(record)` | the home holds a toy record (`toolsHeldBy(world, b.id, 'toy')`, items.toy at least 1); drawn as a stick doll, a ball or a carved animal | same |
| Toy, plain ball | toy / '' | a living child of the household, or items.toy with no record found (older behaviour); names no toy | same |
| Tool by the door | tool / axe, pick, hoe, hammer, saw, spear | the first of those six the store holds | same |
| Basket | basket | basket at least 1 | same |
| Fishing gear | fishing / net (hung), rod (leaning), trap (on the ground) | the first of net, rod, trap held | same |
| Shoes or gloves | footwear / shoes, gloves | shoes first, else gloves | same |
| Airing on a rail | airing / blanket, bedding | blanket first, else bedding | same |
| Washing line | washing | garment at least 1 | same |
| Hay bundle | hay | hay at least 1 | same |
| Small stack | stack / planks, bricks, stone | the first of those held | same |

Tier 2, Character (flags `yards` and `characterTier`). Traits are the mean over the household's living adults and elders; farm is the
best farm skill among the living members. Thresholds are `YARD_TELL` in yard_props.ts.

| Element | Means | Rule |
|---|---|---|
| Broom against the wall | the adults are diligent | mean diligence at least 0.60 |
| Bench beside the door | the adults are sociable | mean sociability at least 0.60 |
| Stout staff by the door | the adults are cautious | mean caution at least 0.62 |
| Stool | an elder lives here | a living member at the elder stage |
| Spade stuck in the ground | someone farms well | best farm skill at least 1.5 |
| Cairn of found stones | the adults are curious | mean curiosity at least 0.62 |

Measured share of lived-in homes that meet each rule (Large profile, 100 founders, immigration off, current rules 323;
`npx vite-node scripts/scenery_yard_shares.ts -- <seed> large <out.json> 10,30`; VERIFIED 17 December 2026). The
first pass used 0.62 for every trait and 1.2 for farm: the spade then showed on 61 percent of homes at day 30 on scenery-a (farm skill
grows) and the broom on 13 percent, so those two were moved.

| Seed, day | Lived-in homes | Broom | Bench | Staff | Stool | Spade | Cairn |
|---|---|---|---|---|---|---|---|
| scenery-a, 10 | 39 | 21% | 18% | 21% | 15% | 23% | 23% |
| scenery-a, 30 | 38 | 24% | 21% | 16% | 16% | 32% | 21% |
| scenery-b, 10 | 40 | 25% | 28% | 33% | 15% | 15% | 23% |
| scenery-b, 30 | 40 | 25% | 25% | 33% | 15% | 30% | 23% |

Tier 3, Decoration (flags `yards` and `decorationTier`). No simulation meaning. Each home ranks the unlocked items by
`hashUnit(building id, 700 + item, 29)` and shows those whose draw is under 0.7 (`DECOR_SHARE`), up to its decoration cap. Gated by
buildings finished anywhere in `world.buildings` (construction sites live in `world.sites` and do not count). Never clickable, no
tooltip, not in the inspector, the feed, event cards or any report; drawn only in the scenery pass, with no picking.

| Element | Gate |
|---|---|
| Wooden bucket, reed bundle, chopping block, stepping stones | from the start |
| Clay pots, a pot with a plant | the first finished kiln |
| Plank shelf, wooden tub | the first finished timber yard |
| Iron pot, iron-hooped bucket | the first finished smithy |

Caps, order and slots.
- At most lean_to 2, hut 4, house 5 props; decoration at most lean_to 1 (start-era items only), hut 1, house 2 (`YARD_CAP`).
- Fill order: State, then Character, then Decoration, each in the order of the tables above.
- Slots (`yardSlots`), in tiles from the door tile corner (doorX, doorY): for hut and house four at the foot of the front wall
  (ox -0.27, 1.12, 1.48, 1.84) and four on the ground in front (-0.28/0.48, 1.75/0.5, 1.3/0.62, -0.24/0.86); for a lean_to two and two.
  None is in the column ox 0 to 1 (the door tile and the straight path out) or near the sack spot (0.25, 0.15).
- Each kind has one slot per home, `slotOf(id, type, kind)`, from `hashUnit(id, 500 + kind, 13)` over the slots its shape allows
  (leaning things on the wall, line, rail, toy, stones, spade and cairn on the ground, the rest either). When two kinds want one slot, the
  earlier in the fill order keeps it and the later is not drawn. So a prop coming or going never moves another prop: it can only uncover
  or cover one.
- Depth: drawn inside the home's own draw call, after its sprite, so a prop takes the home's depth. In the captures a person walking in
  front of a home is drawn over its props. On a lean-to the props are drawn in the back pass; the front posts cover the base of a
  chopping block in one capture, and nothing else is hidden. No fix proposed.
- Cache: the layout is worked out at most once per simulation tick per home, in a map keyed by building id inside a `WeakMap` keyed by
  the World object (a new world or a loaded save starts empty). The older per frame `households.find` and `persons.filter` run only when
  the flag is off.

Phase 1 drawn shares. These are the share of lived-in homes drawing at least one prop of each tier, after the caps and slot collisions,
with the final thresholds. Same runs as above; data and script in `viewer_evidence/scenery-20261217/phase-1-shares/`.

| Seed, day | Homes (lived in) | Any prop | State | Character | Decoration |
|---|---|---|---|---|---|
| scenery-a, 10 | 41 (39) | 100% | 87% | 49% | 72% |
| scenery-a, 30 | 39 (38) | 100% | 87% | 63% | 79% |
| scenery-b, 10 | 41 (40) | 100% | 83% | 65% | 70% |
| scenery-b, 30 | 40 (40) | 100% | 90% | 73% | 68% |

The homes are almost all huts: 143 lived-in hut rows, 13 lean-to rows and 1 house row. Over the four checkpoints, the State props drawn
were the toy (87 home rows), herbs (75), firewood (60) and a stack (9). No home store held a tool, a basket, fishing gear, shoes, gloves, a
blanket, bedding or a garment at these checkpoints, so those props are honest and rare. Where those items sit instead (likely in
people's hands) was not checked. All 87 toy rows are the plain ball for a child at home: no home store held a toy record at these
checkpoints, so the named toy (stick doll, ball, carved animal) is proven by the test only, not yet seen in a run.

### Phase 2: homes after dark

Built 17 December 2026 (session 2), all Tier 1, flag `homeLights`. Code: `src/render/home_after_dark.ts`, wired in `effects.ts`
(`emitAmbient` smoke, `drawGlows` windows) and `buildings.ts` (`BuildingPainter.wear`). Test: `tests/scenery_homes.test.ts`.
With the flag off every element draws exactly as before.

| Element | Status | Exact state behind it | File |
|---|---|---|---|
| Windows lit | built | dark enough for glows (as before), and a living member of the building's household (`p.hhId === b.hhId`) in `b.inside` or within 3.6 tiles (the older radius) with pose not 'sleep' | home_after_dark.ts `windowState` |
| Windows banked (dim, warmer, 0.3 strength) | built | as above, but every such member sleeps | same |
| Windows dark | built | no living member in or at the home | same |
| Hearth smoke, thicker when stoked | built | `b.hearth.fuel` above 0 (the fire burns, hearth.ts spends 1 fuel a tick). Puff interval 0.95 s down to 0.35 s, size and density rising with `b.hearth.heat` / 18 | `hearthSmoke` |
| Roof decay stages | built | condition below 55: the older marks; below 40: three fresher thatch patches and a sagging line; below 25: also two gaps showing rafters (the rules 321 roof wake is at 25). Placement `hashUnit(b.id, i, 61..73)`, the same patches at every stage | `roofStage`, `roofDecay` |
| Hall smoke from the louvre | exists, not duplicated | `effects.ts` already emits it from `HALL.louvre` while `hallOccupied` | effects.ts hall case |
| Upgrade scaffolding with delivered materials | exists, not duplicated | `construction.ts` draws the scaffold round the old home from the upgrade site (`site.upgradeOf`), with heaps of `site.delivered` (line 252) | construction.ts |

Render-only behaviour changes, against the older rules in `workstate.ts homeOccupied` and `effects.ts`:
- Windows: the older rule lit a home's windows for any household member near it, alive or not, asleep or not. Now they are lit only for
  someone awake, dim while everyone there sleeps, and dark when only the dead or other households are near.
- Smoke: the older rule smoked only in the evening (light up to 0.6) with the household near. Now the chimney smokes whenever the hearth
  burns, day or night, because hearth.ts burns fuel whatever the hour. A home with no hearth, or one with no fuel left, still never
  smokes; an existing test (`render_ambient_life.test.ts`, "chimney smoke needs a real fire") holds that, so warm embers with no fuel
  give no wisp.
- Huts: the brief assumed huts have no chimney and would smoke through the thatch. Both hut sprites draw a stone chimney
  (`sprites.ts` 459, `building_models.ts` 220, anchor `structures.ts` 82), so hut smoke comes from that chimney.
- Roof decay applies to every building `wear` already treats (quarry and kiln still return early), not only homes.

The window state is cached once per simulation tick per home (same WeakMap pattern as Phase 1).

### Phase 3: workshops

Built 17 December 2026 (session 3), all Tier 1, flag `workshops`. Code: `src/render/workshop_looks.ts` (which state shows what),
`src/render/workshop_sprites.ts` (the look), wired in `BuildingPainter.draw` (`buildings.ts`, which now takes `simT` from
`Scenery.drawBuilding`) and `effects.ts` (`emitAmbient`). Test: `tests/scenery_workshops.test.ts`. Staged capture:
`scripts/browser/workshops_check.mjs`. With the flag off every element draws exactly as before.

The audit found most of the brief already drawn from real state, so those were not drawn a second time:

| Element | Status | Exact state behind it | File |
|---|---|---|---|
| Kiln smoke column and mouth glow | exists, not duplicated | `workState` burning (or working, thinner) | effects.ts `emitAmbient`, `drawGlows` |
| Kiln brick stacks (and charcoal, wood) | exists | `b.store.items.bricks` etc., STOCK slots | buildings.ts STOCK |
| Smithy sparks | exists | `workState` working, from the forge mouth | effects.ts |
| Smithy charcoal heap, iron bars (and ore) | exists | STOCK slots | buildings.ts STOCK |
| Timber yard offcut pile (and planks, handles, wood) | exists | STOCK slots | buildings.ts STOCK |
| Sawdust flying from the trestle | exists | `workState` working on `saw_planks` | effects.ts |
| Bakery loaves | exists, not duplicated | bread stack from `bread` in store (STOCK slot in front of the bakery, not on a sill) | buildings.ts STOCK |
| Bakery chimney smoke | exists | `workState` burning or working | effects.ts |
| Brewery barrels | built | `b.store.items.beer`: one barrel per 3, at most 4 (`BARRELS`), the fourth stacked | workshop_looks.ts `breweryBarrels` |
| Barn hay stacks | built | `b.store.items.hay`: one stack per 4, at most 3 (`HAY`), the third on top | `barnHay` |
| Quarry face deepening | built | the outcrop `b.ops.depositId` names: `amount / max` at least 0.75 nothing new, then a hollow at the face's foot reaching further out and 2 fresh pale cuts per stage below 0.75, 0.5 and 0.25. An outcrop gone from `world.byId` (worked out and unregistered) shows the deepest stage; no deposit recorded shows nothing | `quarryDepth` |
| Mill turning | built | `workState` working. The mill is a hand mill (no sails, no wheel), so the runner stone's handle peg goes round with simulation time; idle it rests at an angle from `hashUnit(b.id, 0, 83)` and jumps there when the work stops. A little flour dust while turned | `millTurning`, `millAngle`; effects.ts mill case |
| Bakery oven steam | built | `workState` burning (the bake), white puffs from the oven mouth, besides the older chimney smoke | `ovenSteam`; effects.ts |
| Sawdust lying under the trestle | built | `workState` working, any timber yard recipe | `sawdustBed` |

No stock means no pile, and piles grow in steps and are capped. A pile growing never moves the pieces already there (spots are taken
in a fixed order). No spot is in the door column: the door tile is (doorX, doorY), one tile in front of the footprint's front-left
corner (`sim/buildings.ts doorFor`), and `onDoorway` is tested against every spot. The barn's hay is right of its big door.

Not cached per tick: every rule here is one or two field reads (`workState` loops over `ops.present`, as the older code already did
every frame), so a cache would cost more than it saves.

Seen in a run: the staged capture (`viewer_evidence/scenery-20261217/phase-3-staged/`) places the six buildings beside a fresh camp
with stock and batches set by hand, never steps the world, and shows barrels, hay, the sawdust bed, the quarry hollow and cuts with
the flag on; none with the flag off or with the stores empty and batches idle; the mill handle peg in both. The capture is paused,
so particles (steam, flour dust) and the handle turning were not seen (tests only). In ordinary runs these buildings are rare (no mill,
brewery or bakery stood at a year's end in the 24 generation traces of November), so this phase will seldom show in an early village.

### Phase 4: gatherings
Not started.

### Phase 5: history on the ground
Not started.

### Phase 6: farm and animals
Not started.

### Phase 7: weather marks
Not started.

### Phase 8: people
Not started.

## Later (not built)

Props that people pick up, move or use. Seasonal tradition dressing unless a tradition record makes it Tier 1 inside Phase 4. Signposts at path junctions. Lanterns carried at night. Any new viewer setting, toggle, key, menu item or panel. Any change to ambient life, ambient ground, the soundscape or audio files. Any Android or Capacitor sync.
