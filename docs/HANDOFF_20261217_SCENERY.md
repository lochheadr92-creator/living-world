# Handoff, 17 December 2026: scenery (nine phases, presentation only)

Repo `C:\dev\Claude Experiment\living-world-integrate`, branch `main`. Master prompt: Ryan's "Living World lived-in village" brief of 17 December 2026. Catalogue: `docs/SCENERY.md`. Nothing is pushed.

## Phase status

| Phase | Status |
|---|---|
| 0 Baseline and audit | committed locally, 8f4b59ad |
| 1 Yards and doorsteps | committed locally (session 2), see `git log --grep "Scenery 1"` |
| 2 Homes after dark | committed locally (session 2, after Ryan's "Keep Phase 1, start Phase 2"), see `git log --grep "Scenery 2"` |
| 3 Workshops | committed locally (session 3, after Ryan's "begin phase 3"), see `git log --grep "Scenery 3"` |
| 4 Gatherings | not started |
| 5 History | not started, item 4 (stumps) approved by Ryan, see decision 1 |
| 6 Farm and animals | not started |
| 7 Weather | not started |
| 8 People | not started |

## Live base (VERIFIED 17 December 2026)

HEAD `cf60559f`, branch `main`, one commit ahead of origin/main, rules version 323. `git diff` of the base range is empty because HEAD has not moved. Untracked files left alone: `LIVING WORLD — RULES.txt`, `LIVING_WORLD_INV.txt`, `assessment_out/`, `inhabit_out_pilot_20261215/`, and the two `viewer_evidence/ambient-life-20261216/after*` folders.

Session 2 (17 December 2026) started at HEAD `6b3db317`, three commits ahead of origin/main, with the same untracked files, so the base
diff check did not apply. Brain briefing given from the brain MCP server, read only, and no brain write was made. Ryan's open decision on
decorative detail is `loops.md` line 463 (2026-12-16).

## Phase 1 result (session 2)

- Built: the yard layout (`src/render/yard_props.ts`), the prop sprites (`src/render/yard_sprites.ts`) and `src/render/scenery_flags.ts`,
  wired into `BuildingPainter.homeVariety`. Catalogue, thresholds and measured shares are in `docs/SCENERY.md`, Phase 1.
- VERIFIED:
  - `npm run typecheck` exit 0, and `npm run build` exit 0 (the large chunk warning only).
  - `tests/scenery_yards.test.ts` 53 tests pass. With the two variety tests and the ambient life test: 4 files, 100 tests.
  - `npm run test:quick`: 465 files, 4,160 tests passed (155.6 s, on the committed tree).
  - `scenery_check.mjs` phase-1: drawn and never drawn are identical on both seeds, before and after a save and load.
  - Captures looked at. Frame cost below.
- Changed behaviour, render only: a home where no living person's household names it as home now shows no yard props (the sack is
  unchanged). This was 4 of 161 home rows measured.
- Seen in the data: at days 10 and 30 no home store held a tool, basket, fishing gear, shoes, gloves, blanket, bedding, garment or toy
  record. Those Tier 1 props and the named toy are covered by tests but were not seen in a run.

## Phase 1 frame cost (VERIFIED, mean of 3 runs x 3 samples)

| Moment, zoom | Phase 0 baseline | Phase 1 on | Phase 1 off | on - off |
|---|---|---|---|---|
| day far 0.55 | 75.1 | 70.68 | 70.52 | 0.16 |
| day mid 1.3 | 14.8 | 13.99 | 13.99 | 0.00 |
| day close 2.3 | 6.13 | 5.82 | 5.79 | 0.03 |
| night far 0.55 | 75.4 | 70.30 | 70.41 | -0.11 |
| night mid 1.3 | 14.87 | 13.88 | 13.89 | -0.01 |
| night close 2.3 | 6.2 | 5.81 | 5.81 | 0.00 |

The machine ran 5 to 7 percent faster than in the Phase 0 run, with the flags on and off alike, so the cumulative figure against the
baseline is under budget. Compare later phases with on against off in the same run, as well as with the baseline. Evidence:
`viewer_evidence/scenery-20261217/phase-1/REPORT.md`, `phase-1-perf2/`, `phase-1-perf3/`.

## Phase 2 result (session 2)

Ryan kept Phase 1 and asked for Phase 2 on 17 December 2026.
- Built: window states (lit, banked, dark), smoke whenever the hearth burns (thicker with heat), and roof decay stages below 40 and 25.
  Code in `src/render/home_after_dark.ts`; the catalogue is `docs/SCENERY.md`, Phase 2.
- Found to exist already and not duplicated: hall smoke from the louvre, and upgrade scaffolding with delivered materials.
- Differs from the brief: huts have a stone chimney, so their smoke comes from it, not the thatch. The ember wisp after the fuel runs out
  was dropped, because an existing test requires a burning hearth for any home smoke.
- VERIFIED:
  - Typecheck exit 0, and build exit 0.
  - `tests/scenery_homes.test.ts` 12 tests pass. With the Phase 1, variety and ambient life tests: 5 files, 112 tests.
  - `npm run test:quick`: 466 files, 4,172 tests passed.
  - phase-2 check: drawn and never drawn identical on both seeds, before and after a save and load.
  - Frame cost on against off within 0.14 ms. Cumulative against the baseline at most +1.7%.
- Seen in the captures: one camp hut's full window glow became a faint one (LIKELY banked). Smoke and roof stages were not in view
  (tests only).

## Phase 3 result (session 3)

Ryan asked for Phase 3 on 17 December 2026 ("begin phase 3"). Session 3 started at HEAD `0450d5cb`, same untracked files. Brief read
from the session 1 and 2 transcript (the master prompt is not in the repo).
- Audit: kiln smoke, glow and bricks, smithy sparks, charcoal and iron, timber yard offcuts and flying sawdust, bakery bread and
  chimney smoke all existed and were not duplicated.
- Built: brewery barrels from beer, barn hay from hay, the quarry face deepening against its outcrop's `amount / max`, the hand mill's
  handle turning only while worked (plus flour dust), bakery oven steam while baking, sawdust lying under the trestle while worked. Code
  in `src/render/workshop_looks.ts` and `workshop_sprites.ts`; catalogue in `docs/SCENERY.md`, Phase 3.
- Differs from the brief: the mill is a hand mill, so no sails or wheel; its runner stone handle turns. The bakery's bread stack stands
  in front of the bakery, not on a sill (existing, left as is).
- VERIFIED:
  - `npx tsc --noEmit` exit 0, `npm run build` exit 0 (before the last two-line mill handle size change; typecheck after it).
  - `tests/scenery_workshops.test.ts` 13 tests pass. With Phases 1 and 2, the variety and ambient life tests: 6 files, 125 tests.
  - `npm run test:quick`: 467 files, 4,185 tests passed. A first run while a browser capture shared the CPU failed
    `lab_experiment.test.ts` once; it passes alone (3 tests) and in the clean rerun, so it was load, not this change.
  - phase-3 check: drawn and never drawn identical on both seeds, before and after a save and load. Frame cost on against off within
    0.17 ms, all below the Phase 0 baseline. `viewer_evidence/scenery-20261217/phase-3/REPORT.md`.
  - Staged captures looked at (`phase-3-staged/`).
- UNKNOWN visually: steam, flour dust, the handle turning (paused captures). In real early runs these buildings are rare, so the phase
  is seldom on screen.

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

1. Stumps. DECIDED by Ryan, 17 December 2026: yes, but only a few, not many. `renderer.ts` line 226 says stumps are not drawn (Ryan's request of 2 December), so this partly reverses it, in a small way. Phase 5 builds it as a sparse subset: each stump is shown only if hashUnit of its tile and a fixed salt falls under a low share (assumption: about 1 in 5, an assumption of this handoff, not Ryan's number), with a per view cap. Measure the share on two seeds, record it in docs/SCENERY.md, and tell Ryan the number. Remove the comment at `renderer.ts` 226 only if it becomes false.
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
- Session 2 fixed two stray carriage returns that session 1 wrote into this file (a backtick before "renderer.ts" read as an escape).
- `scenery.ts` line 350 has a mis-encoded comment (a text encoding fault in a section header).
