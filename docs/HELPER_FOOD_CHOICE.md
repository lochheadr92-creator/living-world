# When a recipient's meal report changes a later delivery

Rules 308, 3 December 2026. Under [rules 307](DOOR_DELIVERY_FEEDBACK.md) a helper can hear from the person who ate, in person, that a meal from a particular household store eased their hunger. Rules 308 lets the helper use that evidence when choosing how to keep another food promise.

## Decision

Once the helper carries enough to make a delivery under the existing promise rules, they may already have two options. They can try to find the recipient for a handover, or leave the food at the agreed building. For the second option, the helper checks their own memories for a previous delivery to this person at this building. Only a distinct request with a positive meal account reported by the recipient qualifies. Other people's meals, a witnessed bite, and an unconfirmed deposit supply no evidence of relief.

The latest qualifying meal adds four utility points for up to four simulation days after eating, then two points through day twelve. Older meals add zero. Reports never stack. A later food promise can concern a different food because the experience concerns using the store. The score explanation names the earlier request. The term creates no option, resource, request or conversation. Travel, competing needs, access, capacity and the ordinary action handler still apply. The rule does not apply to an unsolicited visit to bring someone food.

## How the comparison was run

Each arm ran for 72000 ticks (30 simulation days), with the Normal profile and arrivals enabled. No experiment assigned an activity or introduced a meal report. Within each pair of runs the simulation used identical circumstances under rules 307 and 308. The observer counted physical food deposits, recipient knowledge, paid meals linked to those deliveries and in-person reports back to the helper. Each request counts once per stage. Activity comparisons use the complete start sequence and the tracked people's endings.

* Four independently generated worlds used seeds `willow`, `alder`, `birch` and `cedar`. Three mutual founder partnerships were selected by ascending person ID before observing any outcome.
* Three additional paired runs recreated the original `willow` world and kept its six named founders, map and starting circumstances. Before the first tick the simulation RNG was initialized with the existing generator and the hash of `alder`, `birch` or `cedar`. These change the shared random stream. Systems keyed to the world seed still use `willow`. The ordinary `willow` run is the fourth history for those six people and is counted once across the two comparisons.

## Same-state decision with a confirmed report

The staged regression uses real requests, transfers, a paid meal, a conversation and the ordinary decision function. Ben deposited fish under request 11 at tick 915. Ada ate at tick 996 and gained 28 hunger points. At tick 1050 she told Ben in conversation 33. A second request gave Ben two fish to deliver. At tick 1137 Ada and her hut were each 2.83 tiles away. The test controls the meeting, supplies, distances and timing. It removes only the helper's meal-feedback field for each matched comparison.

With Ben's original mood of +10.3 he chose to hand the fish to Ada in both copies. With neutral mood in both copies, the handover stayed at 53.3 base utility. Hearing Ada raised the doorstep option from 51.3 to 55.3. Ben chose the hut in the copy with the report and physically deposited both fish at tick 1150. The copy without the retained report chose the handover. The displayed utilities precede the ordinary ranking adjustments. The chosen action and funded transfer were measured separately.

## Autonomous results

The seven distinct histories ended at the requested duration in both arms. All six focal people survived each run. Across 24192 focal activity starts and 144138 starts for everyone, the full start sequences matched between rules. The focal activity endings also matched. Resource conservation passed at every daily check and at termination.

| History | Focal starts | Promised food deposits between focal partners, distinct requests | Deposits known to the focal recipient | Meal reports back to the focal helper | Meal reports back to any helper |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ordinary willow | 3395 | 1 | 0 | 0 | 2 |
| Ordinary alder | 3371 | 0 | 0 | 0 | 1 |
| Ordinary birch | 3541 | 1 | 1 | 0 | 1 |
| Ordinary cedar | 3416 | 1 | 1 | 0 | 1 |
| Willow founders, alder runtime stream | 3535 | 0 | 0 | 0 | 0 |
| Willow founders, birch runtime stream | 3383 | 0 | 0 | 0 | 0 |
| Willow founders, cedar runtime stream | 3551 | 0 | 0 | 0 | 0 |

Sofia's original delivery remained unknown to Abel. Across three alternate histories of the same founders, none of the three couples made another qualifying doorstep deposit to their partner. In independently generated birch, Pia left two berries for Gus at tick 19733 and he learned about the delivery at tick 20552. In cedar, Lena left two berries for Petra at tick 52958 and Petra learned the location at tick 58886. Neither recipient recorded a qualifying meal before the end of the run.

Across whole populations, 46 requests had a physical food deposit, 43 were recorded as completed, 28 were known to the recipient, 8 led to a matching recorded meal and 5 led to a report back. These are distinct request histories. A deposit can be partial, and a recipient can use pooled food without being able to identify a delivery.

Birch supplied one naturally occurring later decision that used a report. Bea left two berries at Kaia's lean-to at tick 10920. Kaia ate there at tick 24970 and told Bea at tick 33736. At tick 43479 Bea had another promise to bring Kaia berries. The earlier report added two points to the doorstep option, from 45.1 to 47.1 base utility. After ordinary ranking adjustments it ranked 62.17 against 53.37 for a handover. Bea also chose the lean-to under rules 307 and deposited two berries at tick 43679 in both histories. The four observed rankings belonged to one delivery, including travel reassessments. No autonomous activity switch or learned partner routine was attributable to this change in these histories.

The detailed comparison and raw evidence are in `C:/dev/lw_labs/helper_choice_20261203`, including `comparison.json`, the observers, frozen executables and one JSON file per arm. The checkout was `main` at `5aef32ee` with uncommitted changes. The seven focused suites passed 84 tests. Seven overlapping compatibility suites passed 57 tests, including the rules 306 continuation and ordinary-world goldens. TypeScript passed. The full suite was not run.

## Replaying Bea's actual decision under different moods

A separate diagnostic saved the ordinary birch world immediately before tick 43479. Kaia's meal, conversation, the new promise, available berries, positions and remembered routes all arose in the original run. For each mood level from −100 to +100 in steps of ten, two copies of that save took the ordinary decision. One kept the meal report and the other removed only the helper's meal-feedback field. The intervention set Bea's mood immediately before deciding and observed which activity actually started. The unmodified mood of −6.7 was also replayed in both copies.

| Bea's mood in this decision | Without the report | With the report |
| --- | --- | --- |
| −6.7 (as experienced) | Leave at lean-to | Leave at lean-to |
| +10 | Leave at lean-to | Leave at lean-to |
| +20 | Hand to Kaia | Leave at lean-to |
| +30 | Hand to Kaia | Hand to Kaia |

Only +20 changed the action across the tested grid. This shows precisely where a naturally acquired report can tip a real decision. The mood of +20 was imposed for the diagnostic. It was not Bea's mood at that point in the ordinary history. The diagnostic ends at the activity start. The paired records are in `birch-sensitivity.json` alongside `sensitivity.ts` and `build-sensitivity.cjs`.
