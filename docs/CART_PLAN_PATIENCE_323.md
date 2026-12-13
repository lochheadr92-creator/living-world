# Cart plan patience — Rules 323

## Finding at Rules 322

The ordinary forest run at Rules 322 covered 45 simulated days (108,000 ticks). It recorded 1,080 adult cart-demand samples, 649 samples where the batch planner selected a cart, four cart-plan adoptions, eleven crafted hammers and one completed cart on day 42.3. This is one seed, not an uptake or reliability estimate.

The first cart-plan trace is decisive. Lena adopted a cart project at tick 46,305 with a hammer already in hand. Its three-day deadline was tick 53,505. At tick 53,507 it was dropped for time up while its current project step was still acquiring wood. The trace shows repeated acquire/deliver cycles; it had not reached the component recipes or final cart assembly. The timber yard was also occupied by other production during parts of the window. This is a deadline mismatch for a multi-trip input chain, not proof that hammer demand or cart recognition is absent.

The shorter 15-day Rules-322 forest run recorded cart demand and cart batch selection but no completed cart. The longer run establishes that ordinary production can complete one, but the plan's three-day window often expires before the input chain is finished.

## Rules-323 change

A cart batch plan receives seven days (`CART_BATCH_PATIENCE = DAY * 7`) from adoption. Its own current project step also receives a bounded 25-point nudge (`CART_PLAN_NUDGE`) so it can compete with discretionary work. Both behaviours apply only to worlds running Rules 323 or later. Every other batch plan retains the ordinary three-day deadline (`BATCH_PATIENCE = DAY * 3`) and the ordinary 14-point plan nudge.

The first same-seed 45-day Rules-323 run with a seven-day absolute deadline reached all 108,000 ticks with conservation intact, but recorded three cart-plan adoptions and zero carts, versus four adoptions and one cart in the Rules-322 baseline. The first-plan trace then showed that the cart plan was genuinely gathering and delivering wood, but it was dropped at tick 63,107 while still bringing wood to the timber yard, exactly seven days after adoption. The deadline was expiring during active work, not after abandonment. The final rule therefore treats seven days as an inactivity timeout: plan-owned work refreshes the deadline, but the 21-day lifetime cap prevents indefinite persistence. The separate 25-point nudge is calibrated against an observed Rules-322 choice: cart step 21.8, social activity 32.1 and sleep 33.9. It raises the cart step to 32.8, above the social option but below sleep. The nudge applies only to an option serving the current cart step; critical needs are filtered before ordinary scoring. The rule does not force work or change needs, household duties, other plans, workshop availability, tool requirements, recipes, quantities or physical inventory accounting.

Both batch-plan creation paths use the same deadline selection. The existing `until` field is reused: no save-format change, new persistent field, resource creation, or random draw.

## Compatibility and verification

- Rules 322 and earlier retain the three-day cart deadline and ordinary 14-point plan nudge.
- Non-cart batch plans retain the three-day deadline and ordinary 14-point nudge at Rules 323.
- `tests/cart_priority.test.ts` checks the version boundary and save/load continuation of an active seven-day cart plan.
- `tests/v322_continuation.test.ts` pins the Rules-322 world before this change (Normal gen-2, arrivals on, saved at tick 600 and continued for 120 ticks).
- The post-change ordinary-world run and its limits are recorded below after it is complete.

## Post-change ordinary-world measurement

Pending. No aggregate benefit or reliability claim is made from the single-seed baseline.

The saved Rules-323 episode and first-plan trace reports are retained as historical diagnostic evidence only: their recorded `intent.ts` source hashes do not match the current implementation. The final trace also has mismatched `rulesversion.ts` and `world.ts` hashes. These reports are not accepted as verification of the current deadline-refresh implementation. A current-source ordinary-world run is still required before claiming that the longer inactivity window improves cart completion.
