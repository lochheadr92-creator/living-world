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
Not started.

### Phase 2: homes after dark
Not started.

### Phase 3: workshops
Not started.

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
