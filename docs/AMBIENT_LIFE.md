# Ambient life and ground detail

Presentation only. Nothing here is part of the simulation: no ids, registries, counts, decisions, resources, events or saved state, and no change to the rules version or save format.

## What is drawn

Wildlife (`src/render/ambient_life.ts`): birds (on trees, roofs, paddock fences and open ground. They hop, turn round on a perch, fly, land, and take off when a person, a wolf or a deer comes near. Ground birds beside the settlement's shelters and fires are commoner there and let people come closer), rabbits (rest, short hops, run or freeze, keeping mostly to quieter grass away from the buildings), squirrels (around trees, up and down the trunk), butterflies (drift between flower patches), bees (work the flower patches on bright, dry days in the warm part of the year, close up only), frogs and dragonflies (only within a few tiles of water), midges (over berry bushes), fireflies (over damp ground and the wood's edge from dusk through warm nights).

Ground detail (`src/render/ambient_ground.ts`): swaying flower patches, mushroom patches, fallen branches and logs, moss at the foot of rocks and on them. Built per 16x16 tile chunk when it first comes into view.

Water, air and light:
- `terrain.ts`: rings on open water. Rare and slow on a still surface (with an inner echo), small and quick all over it in rain, more as the rain gets heavier. Grass, reeds, crops and trees already sway with the world's wind, which never drops below a light breeze.
- `effects.ts`, `Atmosphere`: shadows of passing clouds under broken cloud on a bright day (none under a clear or a closed sky, in rain or at night), laid over the land and what stands on it but under names, speech and marks. Mist on water at dawn on calm, dry, cool mornings, and not every morning (a hash of the day).
- `effects.ts`: autumn leaves fall from trees on screen. In spring and summer a leaf tears loose only in a real wind (0.35 and up), and seldom. Bare winter trees drop none.
- Chimney smoke from a hut or house needs an installed hearth with fuel (`b.hearth.fuel > 0`). Workshops smoke while their fire burns or work goes on, and a camp fire smokes while it has fuel.

Existing modules extended: `effects.ts` (leaves, the atmosphere, and the old `Critters` fireflies, 44 near the camp in every season, which became wildlife), `terrain.ts` (water rings), `renderer.ts` (hooks, draw kind 12, the light pass for fireflies after the night tint, wolves and deer noted for startling).

## Layering

Creatures are sorted with everything else (draw kind 12). A bird sitting on a tree, roof or fence is drawn just after that thing: its `perchDepth` uses the renderer's own depth keys (a tree at x + y + 1, a building at x + y + w + h - 1.5, a paddock's back fence with the paddock, each near fence piece at its own point). Until 16 December 2026 a perched bird started at depth 0 and stayed hidden behind its tree or roof until it first flew.

Fireflies are only light. They are drawn after the night tint, in the world transform, so the dark does not dim them. Everything else, lit windows and fires included, stays under the tint as before.

## Isolation

- The modules read the world and never write it. They import no `RNG` and never touch `world.rng`.
- Where a creature, a ground detail, a cloud, a mist patch or a water ring is, and what it is, comes from `hashUnit(...)` of the world seed, the block, chunk, cell or tile coordinates, a slot number and, for rings and clouds, the time. The same world shows the same arrangement.
- How a creature moves is cosmetic: a small state machine on its own clock (`min(dSim, 0.034)` a frame), so it stops when the game is paused. Its action sequence is also a hash of its key and step count.
- Rendered positions of people, wolves and deer are read for the frame to startle animals. Nothing is kept past the frame and nothing flows back.
- `tests/render_ambient_life.test.ts` checks:
  - world hash, serialised save and rng state unchanged after hundreds of frames
  - no `RNG`, `.rng` or `Math.random` in `ambient_life.ts`, `ambient_ground.ts`, `effects.ts` or `terrain.ts`
  - the same world gives the same wildlife, and another seed gives different wildlife
  - caps and culling
  - night, winter, rain and water rules
  - fireflies only as light, only on warm nights near water or woods
  - bees by day only
  - perched birds drawn after their perch
  - birds beside the settlement let a person come closer before they fly
  - cloud shadows and mist only in the weather and hour they belong to, with the same sky for the same world and moment
  - leaves outside autumn only in wind
- `scripts/browser/ambient_life_check.mjs` checks the same on the real page: a world drawn every tick ends on the same hash and save as the same world never drawn, and so does its continuation after a save and load.

## Limits

- Wildlife and mist are not drawn or built below zoom 0.65. Between 0.65 and 1.4 only the thinner population and larger animals show (and fireflies). From 1.4 up the full one shows, with dragonflies, bees, a second frog per block and the rest. Water rings need zoom 0.8.
- At most 26 animals and 14 insects (mid zoom) or 56 and 30 (close) are updated and drawn in a frame, so a long shore of dragonflies cannot crowd the birds and rabbits off the screen. At most 5 blocks are built a frame, and blocks that leave the view are dropped.
- Leaves reuse the shared particle list (its cap of 520, and a lower 300 for new leaves).
- Ground detail uses preallocated scratch arrays (900 blooms a frame) and cached sprites. Firefly glows, cloud shadows and mist are cached sprites drawn with `drawImage`, and water rings reuse one array. Nothing new is allocated per frame beyond what the frame already did.
- No new dependencies, menus or settings.

## Measured

Frame cost, captures and the rendered simulation check, before and after the 16 December 2026 upgrade: `viewer_evidence/ambient-life-20261216/REPORT.md`.

## Open

- Hall chimney smoke still follows an occupied hall (a meal there, or people resting at it). The simulation keeps no fire state for a hall, so there is nothing truer to read. Left as it was for Ryan to decide.
- Cloud shadows drift at one steady speed toward +x, the way the smoke leans. Reading the live wind would make the whole sky jump whenever the wind changed, because the drift is computed from the clock rather than kept between frames.
