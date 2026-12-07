# Adversarial review — 7 December 2026

**Verdict: two defects in the uncommitted Rules 320–321 tree were reproduced, then fixed in that same tree.** Committed Rules 317 does not contain them. The rules version was not raised. Nothing in this pass was committed.

## Checkout

Branch `main`. HEAD `b589be460338555f62553fd16adafaa844970ce0` (Rules 317, "keep the links a viewer already sees, and the room the tables name", 2026-12-06). The working tree already held uncommitted Rules 318–321, and `CURRENT_RULES_VERSION` in that tree is 321. This repair edited the eat-at-store transfer, the passing excuse, the two regression tests, and the Rules 321 contract paragraph. The rest of the dirty 318–321 work was left as it was.

The pass was targeted. It is not a line audit of every subsystem. Closed items AR-01 through AR-11 in the November and 4 December reviews were not re-opened. Refusing a save from before Rules 250 stays the deferred owner decision recorded with AR-07.

## Eat at the store took food a housemate had spoken for — Fixed

`eat_store` begin in `src/sim/act_resource.ts` built a filtered copy of a building's stock with `availableStoreFood`, then transferred from the live stock. The copy chose the meal. The transfer did not stop at the cap. A housemate could take berries a called meal, a care errand, or a winter reserve had already spoken for. Withdraw and eating at the table already honoured the claim.

Staged repro, before the fix: a hut with 3 berries, 2 spoken for a meal, the housemate allowed 1. After `eat_store` began, the pack held 3 and the store held 0.

Fix: each building-food transfer is capped by `availableStoreFood` for that taker. A kind whose allowance is gone is dropped from the meal copy so a later unclaimed food can still be taken. The taker's own claim is still spent. A pile is unchanged.

Regression: `tests/rules_320.test.ts`, "eating at the hut stops at the one berry a housemate has not spoken for". Hut, 3 berries, 2 spoken for a meal, housemate hunger 10. After `eat_store` begins, the pack holds 1 and the store retains 2.

## A gift and a distant, mildly hungry child cancelled a promise — Fixed

`emergencyWhy` in `src/sim/rules_321.ts` treated a `give` or a `visit` aimed at any person as care of that person. `childInNeed` then read that person's live hunger, warmth, health, and injury with no sight check, and hunger below 66 counted. The face the simulation already shows is hungry below 42 (`src/sim/perception.ts`).

Staged repro, before the fix: the promisee stood next to the speaker. An unhurt, warm child about 85 tiles away had hunger 65. The activity was a gift. The promise was interrupted with "I can't make it", reason "a child needs me first".

Fix: a child-care excuse is the activity's care recipient, or the person a care supply is going to. A gift or a visit does not qualify. The child must be alive, a child, in the same indoors or outdoors, and inside the helper's current sense radius. Needs, health, and injury are read only after that. Hunger uses the line below 42. Cold below 34, health below 80, and an injury stay as they were.

The two existing care fixtures in `tests/rules_321.test.ts` now set `data.careRecipient`. Pip (hunger 40, two tiles away) and injured Jo still excuse. A bare gift does not.

Regression: `tests/rules_321.test.ts`, "does not cancel a nearby promise for a gift when a warm child far away is only a little hungry". Promisee beside the speaker. Child at (80, 80), age 8, hunger 65, warmth 90, health 100, no injury. Activity is a gift. The promise stays `active` and the speaker says nothing.

`docs/RULES_321.md` section 3 now says the same thing. The historical paragraph in `docs/RULES_LOG.md` was left as the record of what that version first claimed.

## Checked and left as they were

The roof-leak wake is one tick wide. A roof already below 25 does not wake a sleeper, and `tests/rules_321.test.ts` already expects that. It was not changed.

A care-plus-winter deposit probe during the review did not move the food, so no double claim was shown.

`src/app/save.ts` still has the 4 December checks: `nextId` a safe integer of at least 1, each stored id in range, format column names, and the 256×256 mask cap. `src/sim` does not call `Math.random`. The rules-250 load refusal was not started.

## Verification — 7 December 2026

- `npx tsc --noEmit` exited 0.
- `npx vitest run --config vitest.quick.config.ts --reporter=dot` exited 0: 456 files, 4003 tests, 92.79s. The two rules files were 23 tests, all passing, including the two new regressions.
- `npm test` (the full suite) was not run. No lab ensemble was run. The page was not opened.

## Limits

The repair is local to the eat-at-store transfer and the passing excuse. It does not measure how often either path happens in an ordinary settlement. The quick suite omits the archived pins, the `zz_review` files, and the files named in `tests/helpers/slow_tests.ts`.
