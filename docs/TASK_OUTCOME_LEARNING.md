# Learning from task outcomes

Rules 310, active integrate checkout, 4 December 2026. An inhabitant can use a previous success, a failed attempt, a successful alternative or an observed preparation when choosing among the actions they can take now.

## What the inhabitant remembers

Every decision launch, review switch and externally selected offer carries its option identity into the ordinary activity lifecycle. Activities started directly use their kind, target, need and label when no offer key exists. The same completion path serves every activity kind. Each inhabitant holds up to twelve successful attempts and twelve failures. Only evidence within two simulation days contributes to ranking. Need urgency, permissions, obligations, children's restrictions, cooldowns and physical feasibility still come from their existing owners.

A matching attempt uses the inhabitant's own pack and what they know of the target. For a place, the comparison uses remembered stock, crop seed, state, outstanding materials and the origin of the observation. For someone visible it uses observed activity, whether they are asleep or talking, visible needs and what they visibly carry. A change in those facts permits reconsideration. Nobody receives another person's task history.

Direct experience can change the ranking in four ways. A completed task earns a two-point preference over a comparable choice when the same remembered conditions recur. A failed task loses four points when there is a comparable choice or a known recovery. An immediately successful alternative for the same need or activity kind earns four points. If a different successful step changed the person's pack and the next retry succeeded from that changed pack, repeating that step earns six points under the original conditions. The weights are bounded design choices. Each option receives at most one adjustment. A directly successful retry under matching original conditions retires the old failure. Partial work and interruptions break the sequence. A recovery cannot start until the existing simulation offers the corresponding action.

The sequence establishes what happened in order. It does not establish that each intervening step caused the later success. The inspector wording reflects that distinction. The household and experience section shows recent completed tasks, failure reasons and witnessed follow-up. The decision explanation can show when an option's own rank was influenced. The lab removal arm is rich-no-task-learning.

## Evidence

The physical storage contract uses a full pack, an actual failed withdrawal, an ordinary deposit and an actual successful withdrawal of grain. The resource ledger balances. A matched decision check reproduces the original circumstances, then supplies the farmer's learned history. The deposit moves above the retry. Separate contract checks cover several task kinds, a changed personal observation, interruptions, other inhabitants, retention, save validation, old rules and inspector purity. The stored pre-change rules-309 continuation covers ordinary gen-2 saved at tick 48000 and continued through 48120.

Four Normal world seeds ran for five days each, with the shared learning enabled and removed. All eight runs balanced their ledgers and round-tripped their final save. The final on-arm histories reached 35 different activity kinds. Starts of 12 kinds explicitly cited task experience. There were two naturally learned preparation sequences and no started option explicitly citing reuse of such a sequence in this window.

| Seed | Starts disabled | Starts enabled | Failures disabled | Failures enabled |
|---|---:|---:|---:|---:|
| Willow | 2443 | 2466 | 265 | 254 |
| Alder | 2321 | 2242 | 192 | 192 |
| Birch | 2387 | 2387 | 215 | 218 |
| Cedar | 2890 | 2497 | 256 | 256 |

The aggregate count fell from 928 failures to 920 while total starts fell from 10041 to 9592. Failures per start rose from 9.24% to 9.59%. These paired worlds diverge after a decision changes. The experiment shows use and mixed consequences, with no established general improvement in productivity, survival or success rate.

Same-save comparisons found an ordinary decision changed by experience in each seed. In Cedar, Jess returned to the well where she had previously drunk. With shared learning disabled for that decision she chose a different well.

A second replay kept successful-task memories active and withheld only failure evidence during a comparison ranking. It reproduced all 9,592 enabled activity starts and found one changed first choice at a fresh decision. In Birch at tick 3,219, Lia remembered that the flood route to water access 2000000210 had stayed blocked after waiting. Including this experience put water access 2000000171 first. Lia started the trip and finished drinking at tick 3,562, when her hydration reached 100. With only the failure evidence withheld, the original water access ranked first.

The final results and diagnostic sources are in C:/dev/lw_labs/task_learning_310_20261204/final. The enclosing directory contains an earlier comparison before visible interpersonal activity was added. The browser check used an ordinary birch world and verified the displayed experience against Talia's own history. Opening the inspector left the serialized world unchanged.

## Rules 311: a blocked flood route is not about the pack

The rules 310 runs showed that experience can change a choice. They did not show that it makes attempts succeed more often. A trace of birch under rules 310 found the gap. For the failure "flood route stayed blocked after waiting", 199 decision moments had the failed drink and another comparable choice, the place still matched, and the memory was ignored only because the pack string differed. When the place had changed, that same reason never produced a usable opportunity. Social failures were the other way round: the person in view had changed, and a different pack almost never left a usable retry. The weights were not the limit. The −4 already applied when the pack happened to match, which is what Lia did.

From rules 311 that one reason is stored as `about: 'route'` when it is recorded. Ranking, retirement and replacement of an older copy of the same route then ignore the pack. The place must still match. Another comparable choice must still be on offer. The score change is still −4, and it is written on the drink that failed, not on the one that replaces it. A different pack uses a second sentence: the last attempt failed, and what they carry now was not part of that failure. The same pack keeps the rules 310 sentence. Any other reason is stored as `about: 'carry'` and still requires the same pack. A rules 310 save has no `about` field and is not rewritten. Partial work and interruptions still record nothing. Another inhabitant still has none of this memory. A successful retry of that access clears the route failure whatever the pack, so the penalty does not remain after the way has worked. Preparation and alternative bonuses stay pack-bound.

The household and experience section adds, for a route failure, "They remember the route, not what they were carrying." The decision line carries the pack sentence only when the penalized drink is the option being explained. When the person avoids it, the trip they start keeps its ordinary thirst and walking line. The removal arm `rich-no-task-route-memory` turns off only this pack exception. It has no effect below rules 311. `rich-no-task-learning` still removes all of this learning.

The contract tests cover a real flood wait that ends with that reason, a changed pack, a changed place, a pack-full failure, an interruption, another person, a single option, a different need, expiry, save and load, a malformed `about`, the removal arm, and rules 310.

## Measured against rules 310

Four Normal seeds, five days, the same seeds as the rules 310 study, learning left on in both versions. Each pair conserved and reloaded. The rules 310 sides reproduced the earlier learning-on counts exactly: willow 254 failures in 2466 starts, alder 192 in 2242, birch 218 in 2387, cedar 256 in 2497.

| Seed | Starts 310 | Starts 311 | Failures 310 | Failures 311 | Cross-pack penalties | First changed start |
|---|---:|---:|---:|---:|---:|---|
| Willow | 2466 | 2466 | 254 | 254 | 0 | none |
| Alder | 2242 | 2242 | 192 | 192 | 6 | none |
| Birch | 2387 | 2398 | 218 | 199 | 57 before the split, 89 in the whole 311 run | tick 6898, after 1348 shared starts |
| Cedar | 2497 | 2497 | 256 | 256 | 0 | none |

Willow and cedar had no flood-route failure, so the new rule never applied. Alder applied it at 12 route decisions (8 of them the −4, 6 with a different pack) and every activity start still matched. Birch applied a cross-pack −4 at 57 decisions before the worlds split. At tick 6898 Rhea remembered water access 2000000190 as a blocked flood route. Under rules 310 she drank there (thirsty +68, walking −8) and finished. Under rules 311 she drank at 2000000151 (thirsty +68, walking −10) and finished. Both outcomes were success. No seed repeated a flood failure of the same access. No started trip carried the new pack sentence: the penalized drink was the one not taken.

After Rhea's choice the birch worlds are no longer the same experiment. Later failures were 199 of 2398 starts against 218 of 2387, mean thirst of the living was 77 against 68 (100 is sated), and both ended with 29 alive, no deaths, and 12 flood-route failures. Those later figures are not a measured benefit. Across the four seeds there is one learned change of drink, both drinks succeeded, and no survival difference. The evidence path is `C:/dev/lw_labs/task_learning_311_20261204`. The browser was not opened for the new inspector sentence. The sentence is covered by the person-description contract, and the person card already prints those lines.
