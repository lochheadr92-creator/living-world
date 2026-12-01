# Rules 305: a sapling never takes root in a doorway

`src/sim/sapling_site.ts`, two switched parts (`door`, `access`), used by `src/sim/sources.ts` `seedSapling`. Lab arms
`rich-no-sapling-site`, `rich-no-sapling-site-door` and `rich-no-sapling-site-access`. Tests: `tests/sapling_site.test.ts` (staged).
Pin: `tests/v305_continuation.*`.

## Why

Ryan, 2 December 2026, on two newcomers who died of thirst beside the river: "sound like there needs to be space between house
allowed for pathways". The trace (`C:\dev\_claude_scratch\arch-challenge-20261130\THIRST_TRACE.md`, ordinary river world on the
uncommitted rules 304 tree) found that buildings were not the cause. Sofia and Finn slept inside the Sorrel hut at (35,64). At tick
136365 a tree's self-seeded sapling appeared on the hut's door tile (35,66). From then every errand of theirs sat in travel with
"home exit is blocked" until it ended "took too long"; they never took a step, and both died of thirst four and a half tiles from the
river. A route to the water existed the whole time. Building placement already keeps a one-tile gap between buildings and, since
rules 19, refuses a site that would cut the walkable ground around it (`buildings.ts findBuildSpot`, `construction_access.ts`), so no
spacing rule was added. A repair: no new mechanic.

## What stood before

`updateSources` lets a grown tree seed a sapling on any free grass or forest tile within three tiles of it, away from the camp's hub
and the water's edge, at every rules version. A sapling is solid from the moment it appears. A door tile is free land, so a sapling
could take it; then nobody inside can leave and nobody can enter (`habitation.ts` `leaveHome`, `canEnterHome`), for the rest of the
world's life. Rules 190 repaired the same fault for graves (`grave_site.ts`). Rules 252 made seeding eight times as likely.

## The rule (rules 305 and later, rich worlds)

Asked only where a sapling would otherwise have been sown:

- Part `door`: not on the door tile of a standing building, nor where the door of a laid-out site will be.
- Part `access`: not where somebody stands, and not where the walkable tiles around it would stop connecting to one another
  (`preservesAccess`, the check a new building site passes). This refuses the sapling that would close the last gap beside a door or
  wall off a pocket of ground. It also refuses a standing building's door tile on its own, so the two parts overlap there.

A refused seed is not sown, and the tree may seed again at its next turn. The tree's random draws are made before the question is
asked, as before. Nothing is saved and nothing is drawn. Below 305, in authored worlds and with a part off, seeding is as before.

Checked and left alone: a tree planted by hand (`forestry.ts treeGround`) already keeps two tiles from every building and site; rocks,
ore veins, outcrops and fruit trees are created only when a world is made; a new building's door tile must be free or walkable, so
it cannot be laid against a standing tree.

## Measured (2 December 2026)

Four ordinary Normal worlds (river, meadow, cinder, aspen; arrivals on), 60 days each, from `createWorld` at rules 305, on a frozen
copy of the tree. Arms: the rule on, and the rule off (`setSaplingSite(false)`, the behaviour before 305) with two one-draw nudges.
Every 50 ticks the door tile of every standing building was looked at. Observer and runs:
`C:\dev\_claude_scratch\arch-challenge-20261130\obs\doors.ts`, `C:\dev\_claude_scratch\walkroom-20261202\out\`, `summary.txt`. One
draw per arm: observations, not rates. In cinder and river the second nudge ended identical to the control.

| world | doors blocked, on | doors blocked, off and its two nudges | alive at day 60, on | alive, off and nudges | buildings, on | buildings, off and nudges |
|---|---|---|---|---|---|---|
| river | 0 | 1, 2, 1 | 86 | 85, 78, 85 | 92 | 89, 90, 89 |
| meadow | 0 | 0, 1, 0 | 72 | 71, 76, 76 | 77 | 83, 85, 80 |
| cinder | 0 | 2, 1, 2 | 89 | 83, 82, 83 | 87 | 90, 95, 90 |
| aspen | 0 | 0, 0, 0 | 88 | 82, 84, 90 | 86 | 79, 86, 94 |

Every blocked door was blocked by a self-seeded tree: three huts and five cellars, counting the two identical pairs once. **Nobody was
indoors behind any of them in these runs**, so they show how often a door is lost (in three of four worlds within 60 days), not how
often somebody dies of it; the two deaths are from the rules 304 river run. With the rule on no door was blocked in any world.

Guardrails. All 16 runs conserved. The forest is not thinned: trees stood at the cap at day 60 in every run (river and aspen 1,008,
cinder 906, meadow 868 to 870). Deaths: one with the rule on (river) against 0, 2, 0 in river and 0, 0, 1 in meadow with it off.
**Buildings standing at day 60 were below every rule-off draw in meadow (77 against 80 to 85) and cinder (87 against 90 to 95)**, and
above every one in river; no cause is found and four worlds do not settle whether it is the rule.

Compatibility: the river world made at rules 303 on this tree hashes `4b9a6b65` at tick 12,000, as `main` does, and the rules 305
world with the switch off is byte for byte that world apart from the version number it carries.

## Checks

`tests/sapling_site.test.ts` 10 of 10. `tsc` exit 0. The full suite 4,654 of 4,654 (544 files, 902 s), run before the pin test was added. The rules 305 pin (`tests/v305_continuation.*`) recorded in a clean checkout of 45b4c031: gen-2 at tick 48,000, 43 alive, 719 trees, 4 saplings, 42 buildings, no door found blocked on the way, and a loaded copy continued 120 ticks to the same bytes; its test passes.

## Limits and what is not shown

- The exact rules 304 river world cannot be re-run here (304 is not on this tree), so "Sofia and Finn live" is not shown directly.
  What is shown is that the tile that shut them in can no longer be taken, staged and in four worlds.
- A household already shut in by a sapling stays shut in: nobody fells a tree because it stands in a door. A save keeps its rules
  version, so a save from before 305 keeps the fault. Not handled here; it needs a decision.
- A grave is kept off door tiles (rules 190) but is not asked whether it closes the last gap beside one.
- Four worlds, 60 days, Normal size. Not watched in the app.
