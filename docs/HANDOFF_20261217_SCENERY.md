# Handoff, 17 December 2026: scenery (nine phases, presentation only)

Repo `C:\dev\Claude Experiment\living-world-integrate`, branch `main`. Master prompt: Ryan's "Living World lived-in village" brief of 17 December 2026. Catalogue: `docs/SCENERY.md`. Nothing is pushed.

## Phase status

| Phase | Status |
|---|---|
| 0 Baseline and audit | committed locally, 8f4b59ad |
| 1 Yards and doorsteps | not started |
| 2 Homes after dark | not started |
| 3 Workshops | not started |
| 4 Gatherings | not started |
| 5 History | not started, item 4 (stumps) approved by Ryan, see decision 1 |
| 6 Farm and animals | not started |
| 7 Weather | not started |
| 8 People | not started |

## Live base (VERIFIED 17 December 2026)

HEAD `cf60559f`, branch `main`, one commit ahead of origin/main, rules version 323. `git diff` of the base range is empty because HEAD has not moved. Untracked files left alone: `LIVING WORLD — RULES.txt`, `LIVING_WORLD_INV.txt`, `assessment_out/`, `inhabit_out_pilot_20261215/`, and the two `viewer_evidence/ambient-life-20261216/after*` folders.

## Phase 0 frame cost baseline (VERIFIED)

Headless Chrome on TheWeapon, Large profile (160x160, 100 founders), seed `scenery-a`, paused, renderer's own `lastFrameMs` (CPU submission), median of three 2 s samples per condition. Flags do not exist yet, so "on" and "off" are the same code and the gap between them is the noise floor.

| Moment | Zoom | On (ms) | Off (ms) | Spread on / off (ms) |
|---|---|---|---|---|
| day | far 0.55 | 75.1 | 76.5 | 1.6 / 3.0 |
| day | mid 1.3 | 14.8 | 14.8 | 0.2 / 0.6 |
| day | close 2.3 | 6.13 | 6.07 | 0.1 / 0.1 |
| night | far 0.55 | 75.4 | 76.0 | 0.4 / 3.8 |
| night | mid 1.3 | 14.87 | 14.87 | 0.1 / 0.4 |
| night | close 2.3 | 6.2 | 6.2 | 0 / 0.2 |

Budget: cumulative median within 5 percent of these at every zoom. At far zoom 5 percent is about 3.8 ms, the same size as the run to run spread. A far zoom regression under about 4 ms cannot be told from noise with this method. Use the mean of the "on" runs for the baseline (75.1, 14.8, 6.13 by day) and judge far zoom with more samples.

## Phase 0 drawn versus never drawn (VERIFIED)

Two seeds (`scenery-a`, `scenery-b`), normal profile, 600 ticks drawn every tick then a save, load and 300 more: hash, save, continued hash and continued save all identical to the never drawn world. Output in `viewer_evidence/scenery-20261217/phase-0/` (results.json, 16 captures).

## Conflicts and open decisions for Ryan

1. Stumps. DECIDED by Ryan, 17 December 2026: yes, but only a few, not many. enderer.ts line 226 says stumps are not drawn (Ryan's request of 2 December), so this partly reverses it, in a small way. Phase 5 builds it as a sparse subset: each stump is shown only if hashUnit of its tile and a fixed salt falls under a low share (assumption: about 1 in 5, an assumption of this handoff, not Ryan's number), with a per view cap. Measure the share on two seeds, record it in docs/SCENERY.md, and tell Ryan the number. Remove the comment at enderer.ts 226 only if it becomes false.
2. Decorative detail versus the AGENTS.md rule on dressing up absent state. Still open in the brain. Tier 2 and 3 rely on Ryan's 17 December instruction.
3. Hall chimney smoke. Treated as covered by "all". The simulation has no hall fire state.
4. Far zoom noise (see above).

## Things the later phases must handle

- Phase 2 item 5: scaffolding already exists in `construction.ts`. Extend it, do not draw a second one.
- Phase 4 item 3: fire log seats already exist in `scenery.ts` `drawFireBase`. Gate or hash them, do not add a second set.
- Phase 7 item 3: flood tile tint already exists in `terrain.ts`. Add only the building waterline.
- Phase 8 item 4: injury tells already exist in `animation.ts` and `characters.ts`.
- `scenery_check.mjs` flips `SCENERY_FLAGS` from `src/render/scenery_flags.ts`. Phase 1 must export it as a mutable object named `SCENERY_FLAGS` with one boolean per phase, `characterTier` and `decorationTier`, all default true.

## Noticed, out of scope

- `WORKFLOW.md` and `AGENTS.md` still say "owner" in places. Not changed.
- `scenery.ts` line 350 has a mis-encoded comment (a text encoding fault in a section header).
