# Rules 364: children at breakfast

## Fault

`breakfast.ts` invites any awake housemate in sight, children included, and the invitation could be accepted. The walk to the table is offered only through `mealOptions`, which returned at once for a child. The child was put down as "did not arrive", and with no other guest the meal was called off.

## Change (`src/sim/child_breakfast.ts`)

A child who has accepted a breakfast is offered the same walk to the table a grown guest is, unless a pressing need comes first. Children still call no meal, and are still not invited to hall and fire meals.

## Limits

The host still asks one housemate for a breakfast, so a larger family does not sit down together because of this rule.
