# A grave never shuts walkable ground in (rules 362)

## The fault

`killPerson` (lifecycle.ts) marks a grave on the nearest free tile to where a person died, and a grave is solid for good
(registry.ts). Rules 190 stopped graves taking door tiles, but a grave could still land in any other gap. In the cedar world
(rules 358) a few cold deaths by the one camp fire placed graves in the gaps between the buildings round it, walling people
into pockets of one tile; 43 were cut off from water and 73 died of thirst with wells full 2 to 5 tiles away. Each death added
another solid grave. The full diagnosis is `C:/dev/lw_labs/plan-20261222/reports/collapse.md`.

## The change

`grave_site.ts` `graveMayTake` now also refuses a tile that `preservesAccess` fails (construction_access.ts) — the same check a
new building site has passed since rules 19: every walkable tile round the grave must still connect to the rest. A grave in a
one-tile gap fails it. The rules-190 door check is unchanged, and nothing else is retuned.

- Gated on `runsRulesVersion(world, 362)` and the switch `setGraveAccess(false)` (lab arm `rich-no-grave-access`).
- Below 362, and in authored worlds, placement is exactly as before.

## Evidence and limits

- Staged: `tests/grave_site.test.ts` — a 1-tile corridor; the grave is refused at 362 and accepted at 361, with the switch off,
  and in an authored world.
- The cedar counterfactual in collapse.md (new graves walkable, one world, one run) held 225 alive on day 172 against 148, and
  0 thirst deaths against 76.
- That run made graves walkable. It is not a run of this rule.

## Ordinary worlds

Measured 23 December 2026 with `scripts/batch_362_observe.ts`, one draw per arm. Output: `C:/dev/lw_labs/batch-362-20261223`.

The rules-358 cedar save of day 156, raised to 364 and run to day 172:

| Rule | New graves | Graves in a gap | Alive |
|---|---|---|---|
| on | 8 | 0 | 219 |
| off | 8 | 3 | 219 |

The placement fault is stopped. No survival gain is shown: neither arm collapsed, because rules 359 to 364 already led this replay down another path than the recorded one.
