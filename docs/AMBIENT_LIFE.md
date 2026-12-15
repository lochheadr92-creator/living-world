# Ambient life and ground detail

Presentation only. Nothing here is part of the simulation: no ids, registries, counts, decisions, resources, events or saved state, and no change to the rules version or save format.

## What is drawn

Wildlife (`src/render/ambient_life.ts`): birds (on trees, roofs, paddock fences and open ground; they hop, fly, land and take off when a person comes near), rabbits (rest, short hops, run or freeze), squirrels (around trees, up and down the trunk), butterflies (drift between flower patches), frogs and dragonflies (only within a few tiles of water), midges (over berry bushes).

Ground detail (`src/render/ambient_ground.ts`): swaying flower patches, mushroom patches, fallen branches and logs, moss at the foot of rocks and on them. Built per 16x16 tile chunk when it first comes into view.

Existing modules extended: `effects.ts` (autumn leaves fall from trees on screen; the butterfly block of `Critters` moved to wildlife; fireflies stay), `renderer.ts` (hooks and one new draw kind, 12).

Chimney smoke from a hut or house now needs an installed hearth with fuel (`b.hearth.fuel > 0`). This is a deliberate presentation fix: smoke used to show whenever the household was home on a dim evening.

## Isolation

- The modules read the world and never write it. They import no `RNG` and never touch `world.rng`.
- Where a creature or detail is, and what it is, comes from `hashUnit(...)` of the world seed, the block or chunk coordinates and a slot number. The same world shows the same arrangement.
- How a creature moves is cosmetic: a small state machine on its own clock (`min(dSim, 0.034)` a frame), so it stops when the game is paused. Its action sequence is also a hash of its key and step count.
- Rendered person positions are read for the frame to startle animals. Nothing is kept past the frame and nothing flows back.
- `tests/render_ambient_life.test.ts` checks: world hash, serialised save and rng state unchanged after hundreds of frames; no `RNG`, `.rng` or `Math.random` in the source; same world gives the same wildlife and another seed gives different wildlife; caps and culling; night and water rules.

## Limits

- Nothing is drawn or built below zoom 0.65. Between 0.65 and 1.4 only the thinner population and larger animals show; from 1.4 up the full one.
- At most 36 creatures (mid zoom) or 80 (close) are updated and drawn in a frame, at most 5 blocks are built a frame, and blocks that leave the view are dropped.
- Leaves reuse the shared particle list (its cap of 520, and a lower 300 for new leaves).
- Ground detail uses preallocated scratch arrays (900 blooms a frame) and cached sprites.
- No new dependencies, menus or settings.
