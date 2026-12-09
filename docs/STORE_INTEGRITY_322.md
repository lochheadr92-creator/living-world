# Rules 322 — store integrity and personal food decisions

## Building removal

Unregistering a building ends only store-food claims on that building. The claim represents a right to withdraw there. Rubble has its own physical inventory and the carrier keeps any refused cargo. An overflow note moves its former live origin to `removedStore`, a historical id. The note retains its owner, load and expiry. Repeated refusal replaces its origin normally. The carrier can try another known store or let the errand expire. This applies to both collapse and clearance of an emptied lean-to. Removing an upgrade site when its underlying building falls also releases the site’s work slots, including a slot held by a paused builder. From 322 work slots end with the site on ordinary completion and cancellation as well.

This integrity repair also applies when a running rules-320 or rules-321 world loses a store. Those releases could serialize that transition but could not read it back. The loader can recover the older representation when the saved collapse effect names the exact missing store, the owner and payload are valid and the id is in the allocated range. An uncorroborated missing target still fails verification. Loading leaves the input bytes and earlier saves untouched. A repaired overflow written in the new representation requires a reader that understands it. A carrier’s death ends their own overflow errand as their pack passes to the estate. A rules-320 or rules-321 save with a dangling carrier can recover when its death record identifies that person and the note’s origin and payload also validate.

## Breakfast

From 322, a host at their home checks the current claim allowance for each food before laying the table. They can use unclaimed food, their own entitlement or an entitlement naming them as beneficiary. Actual transfers spend that entitlement. Food reserved for someone else can satisfy the existing requirement to leave one portion at home. When the available menu cannot feed the accepted table, cancellation occurs before any food moves. A lost venue ends the meal and its uneaten food remains at the site under the household's custody. A saved, stocked table awaiting the older scheduled cancellation is retained when the collapse is evidenced. Older readers also accepted tables at allocated venues that had disappeared without a surviving effect. The current loader settles those older tables at their recorded location. It preserves recorded household custody. Portions without a custody record are left as loose food there. A new-rules stocked table with an unexplained missing venue fails to load.

## Household food in personal decisions

The demographic calculation still counts living household members’ packs and the household's physical stores. For a personal rules-318 store-pressure decision at 322, food comes from the actor's pack and their dated observations or reports of their household's buildings. Household size supplies the denominator. An empty or stale memory can lead to a wasted trip. The ordinary handlers check stock at arrival and update the actor's information.

Store pressure increases the ranking of personal food gathering and of the first communal storehouse option. Eating, care gathering, other construction and subsequent storehouses use their other ranking terms. A returning carrier also estimates the room at an alternative household store from memory and checks capacity at the actual deposit.

## Compatibility and evidence

Formats 4 and 5 retain their existing encodings. Recorded rules through 321 keep the earlier meal and decision policies. The rules-321 continuation reference covers Normal `gen-2` with arrivals, 600 ticks to save and 120 after reload. The collapse exception above addresses a previously unloadable transition. See the focused tests in `rules_320.test.ts`, `breakfast.test.ts`, `local_stock.test.ts`, `known_first_storehouse.test.ts` and `v321_continuation.test.ts`. These tests cover mechanisms and exact continuation. See the implementation report for ordinary-world observations and full-suite results.

Three Normal product worlds with arrivals enabled ran for two days each at rules 322. Seeds `gen-2`, `aspen` and `river` produced 276 food-gathering starts, 12 completed breakfasts and 32 breakfast portions laid. Each world conserved inventory and matched the format-4 and format-5 reloads for the next 120 ticks. The sample contained no store-food claim or building collapse. Population-level benefit remains unmeasured.
