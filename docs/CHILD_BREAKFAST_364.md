# Rules 364: children at breakfast

## Fault

`breakfast.ts` invites any awake housemate in sight, children included, and the invitation could be accepted. The walk to the table is offered only through `mealOptions`, which returned at once for a child. The child was put down as "did not arrive", and with no other guest the meal was called off.

## Change (`src/sim/child_breakfast.ts`)

A child who has accepted a breakfast is offered the same walk to the table a grown guest is, unless a pressing need comes first. Children still call no meal, and are still not invited to hall and fire meals.

## Limits

The host still asks one housemate for a breakfast, so a larger family does not sit down together because of this rule.

## Ordinary worlds

Measured 23 December 2026 with `scripts/batch_362_observe.ts`, one draw per arm. Output: `C:/dev/lw_labs/batch-362-20261223`.

Four fresh worlds to day 40 (meadow, river, gen-1, forest):

| Rule | Children who said yes | Ate |
|---|---|---|
| on | 53 | 43 |
| off | 59 | 0 |

**Open.** In three old, crowded worlds (rules-358 saves of days 180 and 228, a day and a half each) only 1 of 38 ate, and 32 were put down as "did not arrive". The cause is UNKNOWN. It was not compared with grown guests.

An earlier 60-day run of the same script counted finished breakfasts again and again. Its breakfast totals are wrong and are not used.
