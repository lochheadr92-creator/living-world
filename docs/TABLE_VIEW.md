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
