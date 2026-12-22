# Rules 361: counting the bench for a plan

## Fault

A sight of a shared store remembers each kind as one unit (rules 169, `seen_stock.ts`). The project planner used that number, so a cart plan waiting for three wood at the timber yard counted one, fetched more, and repeated until the plan ran out of time.

## Change

From rules 361 `src/sim/shelf_count.ts` gives the planner the count the workshop's own record holds (`benchStock`, rules 229, with the access limits of rules 257). It is read when a project is compiled, when its next step is worked out and when a workshop is judged ready. Earlier versions are unchanged.

## Measured (23 December 2026)

`scripts/cart_finish_observe.ts` on rules 358 saves at day 24, raised to 361 and continued to day 50. One draw per arm.

| World | Carts, change on | First cart, day | Carts, change off |
|---|---|---|---|
| meadow | 3 | 24.4 | 0 |
| river | 1 | 24.3 | 0 |
| gen-1 | 2 | 24.4 | 0 |

## Not addressed

- A yard full to its weight cap still cannot take sawn planks.
- A guest at a household's yard may not take its free wood.
- The walking trace found no measurable saving in total walking from carts.
