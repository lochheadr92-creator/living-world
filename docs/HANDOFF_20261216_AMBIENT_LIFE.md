# Handoff, 16 December 2026: ambient life upgrade

Repo `C:\dev\Claude Experiment\living-world-integrate`, branch `main`. The session started at `c0562c0e`, level with `origin/main`, with no tracked changes. Rules 323 and save format 5 are unchanged, and nothing under `src/sim` was touched. Ryan approved one local commit on `main` (the commit that adds this file). It is not pushed. The untracked `assessment_out/`, `inhabit_out_pilot_20261215/`, `LIVING_WORLD_INV.txt` and `LIVING WORLD — RULES.txt` were left alone.

The brief (Ryan's "Unified Ambient Life & Environmental Visual Upgrade") was mostly built earlier the same day in `e08ddefe`, `5d271eba` and `563b1570`. This session audited that work against the brief, fixed what was wrong, added what was missing and measured it. Contract: `docs/AMBIENT_LIFE.md`.

## What changed (all presentation)

- `src/render/ambient_life.ts`
  - Perched birds are drawn just after their tree, roof or fence. Before, a bird that started on a perch had draw depth 0 and stayed hidden behind it until it first flew (seen in the browser: seven perched birds in one view, all at depth 0 against perch depths of 56 to 114).
  - Fireflies are wildlife now: warm season only, from dusk through the night, none in rain or a gale, placed by the world seed near water and on forest floor, blinking on their own rhythm, a cached glow drawn after the night tint.
  - Bees at flower patches on bright, dry, warm days (close zoom). Birds turn round on a perch. Ground birds are commoner and bolder beside buildings, and rabbits keep to quieter grass. Wolves and deer startle wildlife as people do (`noteMover`, was `notePerson`).
  - Animals and insects have separate caps (26 and 14 mid zoom, 56 and 30 close), so dragonflies on a long shore no longer fill the cap. Dragonflies and a block's second frog show only close up.
- `src/render/effects.ts`: `Critters` removed (its 44 fireflies near the camp showed in every season, ignored the world seed and built 44 gradients a frame). `Atmosphere` added: cloud shadows under broken cloud by day, mist on water at calm, dry, cool dawns. Leaves fall outside autumn only in a real wind.
- `src/render/terrain.ts`: rings on open water, rare when it is still, many in rain.
- `src/render/renderer.ts`: the hooks (mist on the ground layer, cloud shade after the sorted pass, firefly light after the tint, wild animals noted).
- `tests/render_ambient_life.test.ts`: nine new tests (12 before, 21 now). The cap test checks animals and insects separately, and the source scan widened to `effects.ts` and `terrain.ts`. No existing assertion was removed or loosened.
- `scripts/browser/ambient_life_check.mjs` (new): frame cost with the ambient presentation on and off, captures, and the rendered simulation check.
- `docs/AMBIENT_LIFE.md` updated. `viewer_evidence/ambient-life-20261216/` (new): the `before` and `final` runs and `REPORT.md`. The superseded `after` and `after-weather` runs were kept out of the commit.

## Verified, 16 December 2026, on TheWeapon

- `npx tsc --noEmit`: exit 0.
- 37 focused files (render, observer and viewer purity, determinism, golden, save, continuation 321 and 322) on the final code: 408 tests passed, 222.6 s.
- Quick suite (`vitest.quick.config.ts`) on the final code: 464 files, 4107 tests passed, 131.9 s.
- Full suite (`npm test`, default workers) on the final code: 590 files, 5,084 tests, 5,083 passed and 1 failed, 1,073 s. The failure is the known `tests/day_observers.test.ts` TripShape `wantedUnits` test (open loop of 16 December). A static import check found that test reaches none of the changed files, so its result cannot differ at `c0562c0e`.
- Real page, headless Chrome 159: a world drawn every tick ends on the same hash and save as the same world never drawn, and so does the continuation after a save and load, for two seeds. The same seed gives the same arrangement on a revisit, another seed a different one. Frame cost and captures: REPORT.md.

## Not verified

- Frame cost was measured in headless Chrome on this machine only, CPU submission time. No Android device, no GPU-timed run.
- Ryan has not watched it yet.
- Seen, not touched: at far zoom (0.55) a frame costs 61 to 64.5 ms in this headless browser with ambient life on or off, before and after this work. Not profiled. A real window may differ.

## Next (proposals, not approved)

- Ryan: watch it on screen (dev server `http://127.0.0.1:5273/`) and say what to change. Pushing needs his go-ahead.
- Open questions for Ryan: hall chimney smoke (the simulation has no hall fire state), and whether decorative ambient life is a recorded exception to the AGENTS.md rule that presentation must not dress up state that is not there.
- Smaller choices left as they are: fireflies follow the light, so the last of them still show in the dawn twilight (light about 0.3, as at dusk). Cloud shadows drift at one steady speed whatever the wind.
