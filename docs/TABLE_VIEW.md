# The 3D table view

Ryan asked for this on 28 December 2026: the world drawn in 3D, with the game's own interface and animation, and a view that can be turned.
Turning and tilting are camera controls only. PRODUCT_VISION.md authorises no new controls by itself; these two he asked for. Nothing here
orders, places or changes anything.

## What it is
- `src/render3d/create.ts` picks the picture: the 3D table where WebGL2 works, the flat isometric renderer otherwise. `?flat=1` in the
  address asks for the flat one.
- `src/render3d/table_renderer.ts` extends the flat `Renderer` and replaces only `draw()`. Input, follow, picking, names, speech, badges
  and lenses are the flat renderer's own code, drawn on a see-through canvas over the table.
- `src/render3d/scene/` builds the table from the world with three.js (MIT, `public/licenses/three.LICENSE.txt`). It is plain JavaScript,
  so the type checker does not read it; `scene/table.d.ts` states the part the rest calls. It reads the game through `game_api.ts`.
- `src/render/iso.ts` now holds the view's turn and tilt. Untouched, every function gives the fixed isometric numbers exactly
  (`tests/table_view.test.ts`). The angle is never saved, hashed or read by the simulation.

## Controls
Shift-drag or middle-drag turns and tilts. Q and E turn, R and V tilt. Buttons under the left rail do the same and reset. Left and right
drag pan, as before. On a narrow upright phone only the two turn buttons are shown.

## Checked, and not
Rules version unchanged: nothing about behaviour or saves differs. Checked on 28 December 2026 in the desktop app's browser on an RTX 5080:
pointing and names line up at seven angles, a watched world hashes the same as an unwatched one, the flat picture still works.
Not checked: frame rate or memory on a phone, any Android device, the browser scripts in `scripts/browser/` (those that read pixels were
written for the flat picture and may need `?flat=1`).

## Known limits
- The scene modules are untyped. A missing import there shows only when the page runs.
- The bundle is larger by three.js.
- Lean-tos can look like flat slabs from some angles.

## Storybook models · 29 December 2026

Open the usual 3D page for the new assets. Add `?models=old` (or `&models=old` after another parameter) to skip
all model requests. The flat renderer does not start the loader. A reload clears the page cache of decoded models.

### Rebuild

From the repository root, with Blender 5.2.3 LTS and its bundled Python, NumPy and glTF exporter, run

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' -b --factory-startup --python-exit-code 1 --python art/models/build.py
npx vitest run tests/storybook_models.test.ts
```

Edit the Python, then commit the regenerated files in `public/models/` with it. No reference folder or network needed.
The generator starts with an empty scene for each GLB, checks each closed component with BMesh and exports one mesh
per independently controlled part. One Blender unit is a tile. Blender −Y becomes local +Z on the table.

The source adapts the supplied cottage and fire recipes. The walls are 1.6 by 1.3 before framing. Plank panels,
brick courses, a backed door and six shuttered windows fit inside the two-tile square. The hemisphere and point lights
come from the table. The ember and flame mesh uses unlit vertex colour to avoid washing out under a nearby point light.
Fuel controls the whole glowing mesh. No extra supplies, lights or smoke are attached to the house.

`art/models/surfaces.py` bakes a shared 1024-square atlas in Blender's Python process. The source is a high-detail
height field for each material, including overlapping projected straw ribbons, warped wood grain, stone and lime.
It derives tangent normals from height gradients and estimates crevice occlusion at two scales. This is a material bake,
not a Cycles lighting render. The four UV islands have inset edges. The packed sheet holds occlusion in red, roughness
in green and zero metalness in blue. Only colour is sRGB. Vertex colour tints the materials and darkens the footing.

### Loading and extending

`scene/models.js` resolves the manifest relative to the document so Vite and Capacitor can serve the same dist tree.
It loads the shared sheets once and decodes each level with Three's GLTFLoader. The original BUILD functions draw
during loading and remain available if loading fails. A failed level only affects that type at that level. Missing
shared sheets leave the original models in use. Check the browser warnings and reload after repairing files.

At 36 CSS pixels per tile the orthographic table switches from far to near. The level is part of the building sync
key. Clones share geometry and sheet materials across world loads. Each placement gets its own transforms, roof,
pane references, trim and entity tags. The existing building update still owns condition, light, fire, roof and goods.
The current table passes zero for the lifted id, so the roof check below uses the existing presentation hook.

For another building, add a generator and both detail levels in build.py, register required parts and bind them in
models.js, then extend the manifest test with limits and expected names. Keep the original BUILD entry. Check oriented
width and depth, interior clearance, overlays and door position in the page at both levels. The manifest records
bytes and triangles per level and counts per part. Keep shared textures in the total size budget.

### Reproduce the desktop comparison

Use a fresh lab output directory. The input is the existing Cinder rules 296 day 70 save
(SHA-256 `00426DA22FD520D23CA75B8F2C47DF364142B8911AB703A6711C32211034F7DD`). The helper reads it and
advances normally to ticks 168200 and 169450. It writes two disposable snapshots outside the checkout.
Start Vite on port 5291. In another PowerShell at the repository root run

```powershell
$env:BASELINE = '../../labs/saves/rules296/cinder-day70.save.json'
$env:REVIEW = '../../labs/storybook-20261229-repeat'
New-Item -ItemType Directory $env:REVIEW
npx vite-node art/models/baseline.ts
node art/models/review.mjs old $env:REVIEW
node art/models/review.mjs new $env:REVIEW
```

The browser driver uses a separate Chrome profile, hides the UI panel and leaves the game canvas overlays on.
It records 1440 × 900 at DPR 1, centre (38.8, 44.25), pitch 30°, compass 45°, 135°, 225°, 315° and zoom
0.3, 1 and 5.5. The fire detail uses (38.5, 42.5) at 40°. Compare the PNGs and JSON. Frame samples are
180 consecutive requestAnimationFrame intervals after ten warm-up intervals at the first daytime angle, paused.
They include browser scheduling. They do not measure simulation throughput or phone performance.

Compare the final hashes with the two unwatched ten-tick continuations printed by baseline.ts.
After the hash checks the new run stages condition, lifted roof and cold lighting with copied renderer inputs.
The cold image keeps the real game overlay, including its sleeper count. The driver also restores the night snapshot ten times.
Use mode `missing` with house-near.glb temporarily outside the served directory to exercise fallback, then restore the file.
Use mode `prod` with a third argument pointing at the built page (include the trailing slash) for a production smoke check.

### Stage 1 measurements

Cinder day 70 in headless Chrome on an RTX 5080 (ANGLE D3D11), with the settings above. These pairs use
`?models=old` and the default at the same verified angle. The log uses the 90th and 171st sorted samples
of 180. The table below rounds to 0.1 ms.

| Zoom | Median ms old → new | p95 ms old → new | Calls old → new | Triangles old → new |
| --- | --- | --- | --- | --- |
| 0.3 | 12.7 → 12.7 | 14.0 → 14.2 | 4204 → 4174 | 534226 → 538648 |
| 1 | 12.2 → 12.2 | 13.9 → 13.9 | 3322 → 3292 | 695040 → 722748 |
| 5.5 | 6.6 → 6.3 | 7.2 → 7.2 | 402 → 382 | 493511 → 509643 |

With both levels warmed, tableInfo reported 59 → 71 geometries and 9 → 12 textures for all three daytime samples.
The ten night reloads each reported 62 geometries and 13 textures. The counts measure WebGL resources, not the JS heap.
At ticks 168210 and 169460 the old, new and unwatched hashes were respectively `d4b947c7` and `6f189e0b`.
The local comparison gallery lives at `labs/storybook-20261229/review.html` under Claude Experiment.

For the optional name check run the browser script in modes `old-labels` and `labels`. The latter also checks entity ids
and trim colours. Names stay readable over the scene. The taller ridge crosses some labels for people behind it
(for example Thea at night). The roof count and sleep marks cleared the ridge in the tilt samples. The dense scene
can crop the count at the top of the screen at maximum zoom. No overlay positions changed.

### Vegetation and minerals

`grove.py` builds forked limbs, roots and crossed leaf sprays, plus fractured clusters of field stone and ore.
Only the two-sided alpha-tested leaf cards are open surfaces. `surfaces.py` paints both sprays into foliage.png.
The instance key includes the species, id variant, part and level. A change in the loaded set or crossing
60 CSS pixels per tile refreshes the batches even when paused. The stump stays procedural. Each stock unit reuses the
fruit part of its plant. Include all nine berries or seven fruits in the triangle budget. A full bush costs
1,306 triangles near and 288 far. A full fruit tree costs 1,728 near and 490 far. Transparent memory drawings retain their original material.

With the dev page on port 5291 run `node art/models/sheets.mjs grove new $env:REVIEW` and repeat with
`old`. These isolated renderer fixtures exercise the seasons, a half blend, growth, stock, stumps and told tint.
The separate Cinder captures show the ordinary world.

### Villager choice

The initial nine-piece version (A) kept placements but showed joint seams. The current version (B)
uses a Blender bind pose with sewn armholes, continuous sleeves and trousers, a pleated hem and layered
clothes. The forager and woodcutter images guide the proportions. Gear still comes from the game.

`folk.py` makes the figure. `tailor.js` joins the parts, mirrors paired pieces and computes weights from the
rest positions. Each instance has 19 bone transforms and a palette in one row of a GPU texture. Both
surface and shadow passes use those transforms. The existing person rig supplies the joints, expressions
and clothing choices. The original body batches remain available if the model is missing. Below 36 device
pixels per tile the far model takes over. The assembled figure costs 5,954 triangles near and 1,050 far.
The manifest counts each exported part once, and the asset test includes both copies of paired parts.

Run `node art/models/sheets.mjs poses old $env:REVIEW` then repeat with `new`. This selects animations
in a browser-only copy of the character renderer using copies of people from day.json. The script compares
the pose inputs and placements at two times for each sample, checks finite transforms and measures both
wrists, knees and ankles against the original targets within 0.001 rig pixels. These checks cannot establish
that every intermediate frame is free of clipping. Use `portrait` in place of `poses` for four isolated views
with reference colours and empty hands.

### Building kit

`settlement.py` supplies the remaining 19 designs. The asset test checks its size table against BUILD_DEF.
For a quarter turn, makeBuilding swaps the width and depth before scaling the model to the footprint.
Keep the local front along Blender −Y. Use frame, gable, door, window, pole, turned and course for timber,
roof and masonry. Put the moving roof in its own part, food on the rack in hung, household accents in trim
and glazing in panes. Set up roof height, goods area and smoke origin where applicable in models.js.
An empty rack requires an explicit false because three.js treats undefined as visible.

Run `node art/models/sheets.mjs buildings old $env:REVIEW` and repeat with `new` for four angles at
each detail level, entity tags and both rack states. Use the `stage4` mode of review.mjs for the
completed world and `stage4-labels` for names and trim. Run the missing-file exercise separately from
tests and builds that read public/models.

### Completed table measurements

The local review is `labs/storybook-20261229/final.html` under Claude Experiment. Cinder, same day
camera and method as the house test above. These frame intervals on the RTX 5080 at 1440 × 900
measure the view with the simulation paused. These numbers give no phone result.

| Zoom | Median ms old → final | p95 ms old → final | Calls old → final | Triangles old → final |
| --- | --- | --- | --- | --- |
| 0.3 | 12.7 → 11.1 | 14.0 → 11.2 | 4204 → 3379 | 534226 → 647224 |
| 1 | 12.2 → 11.1 | 13.9 → 11.2 | 3322 → 2599 | 695040 → 1320350 |
| 5.5 | 6.6 → 5.6 | 7.2 → 5.7 | 402 → 372 | 493511 → 1985703 |

Day samples went from 59 geometries and 9 textures to 195 and 14. Ten consecutive night reloads
each reported 186 and 15. Both ten-tick hashes matched the earlier results. The scene submits more
triangles, particularly in the near batches. Check that cost on other GPUs. The character batch
uses the original bodies if more than 384 people need drawing at once.

### Animals, fields and shoreline · 30 December 2026

Run the same Blender build above to regenerate the seven animal species and the shared
`wares` kit from `art/models/pasture.py`. Animal coordinates face +X. Each leg mesh has its
origin at the hip. The exporter preserves those translations so `folk.js` can apply the existing
stride, lift, stalking and lunge inputs. Chickens have two foot nodes, quadrupeds four.
Add species to the recipe table, register the required nodes in `models.js` and extend the
manifest checks in `tests/storybook_models.test.ts`. The working limits are 5,000 and 1,000
triangles per animal and 6,000 and 1,500 for the combined prop library at near and far detail.

`wares.js` selects and positions shared parts from plot state, construction progress, deliveries,
cart loads and positive pile entries. The sack, logs, jug, stones and hide represent groups of
goods. They are visual shorthand and do not give exact counts. The cart still follows its
interpolated location and heading. A missing kit falls back to the original structures for
that detail level. A missing animal file falls back independently by species and level.

`?models=old` also restores the original terrain shading, tufts, water and rain. The new
surface treatment uses the existing terrain channels, water visibility and weather data.
Eight painted SVGs in `src/ui/icons.ts` use the existing icon sizes. The flat view and
old models keep their original icons.

Run `node art/models/sheets.mjs farm old $env:REVIEW` and repeat with `new` for the two animal
angles, prop states and icon sheet. Use `stage5` with review.mjs for the same Cinder cameras.
See `labs/storybook-20261229/pasture.html` for the local comparisons. The paused daytime
RTX 5080 samples at 1440 × 900 measured 6.7/13.3, 6.6/12.6 and 6.6/7.2 ms median/p95 in
ascending zoom order. Ten night reloads held at 239 geometries and 15 textures.

### Pasture refinements · 30 December 2026

The local before and after gallery is `labs/storybook-20261229/field-study.html`.
Its baseline is d03c1b53. For fresh sheets run `node art/models/sheets.mjs farm refined $env:REVIEW`.
Use the `stage6b` mode of review.mjs with the Cinder saves for the settlement cameras and ten reloads.

* The Blender pasture source shapes the shoulder and haunch on the body, around the moving
  legs. Lofted ears, eye highlights, feathers and irregular fleece use the same atlas and
  stay on the animal body. Pose inputs and foot pivots are unchanged.
* The detailed plot has five clumps per furrow. The distant plot has four. Root placement,
  leaf arcs and colour changes come from the seeded Blender recipe. Plot ID reverses
  the planting pattern. The existing plot state selects tilled soil, shoots or grain.
* The new supplies library adds twenty cargo shapes and two building parts. Its near and
  far library limits are 6,000 and 1,500 triangles. Pick a node in wares.js for each item.
  Cart, site and pile contents fall back to the first pasture bundles if supplies fail.
  Bread, fish, eggs, wool and several other goods are distinct. Some tools and garments
  still share shapes. A container or wrapping depicts its contents and adds no inventory.
* Site work fraction drives the illustrative construction stages. Roofed buildings gain
  posts, tie beams and rafters. Open structures gain rails. Circular works use quarter
  courses, at most sixteen for a kiln. Other footprints retain the plank wall treatment.
  Only site.delivered contributes to loose goods. site.used is already consumed.
* Grass clusters look one tile beyond chunk boundaries for nearby roads, wear and occupied
  tiles. Shore colour comes from a filtered map of full and receded water extents.
  The knowledge lens uses a separate material without that map. Table.load frees the map.
* The painted SVG set now covers the inventory, weather and building symbols. Control icons
  still inherit their interface colour. Use `?models=old` for original models and glyphs
  or `?flat=1` for the original flat view.

The saved day and night hashes still match the original renderer and an unwatched run.
The model directory measures 15,356,105 bytes. The separate supply library uses 5,318
triangles near and 1,388 far. The gallery contains enlarged presentation examples in
addition to the saved-world captures. It provides no mobile performance measurement.
