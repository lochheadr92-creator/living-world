# Recognising people through their decisions · rules 379

29 December 2026 · codex/personality-stage-2 from e231f376 · local only

## What to watch

Follow someone who has a choice of food sources or some time to themselves. In More details, read **What are they doing?**, **Why did they choose it?**, **Character** and **How did the last attempt end?**. A person can prefer somewhere unfamiliar, return to yesterday's work, or leave a crowd without giving up the job they went out to do. Some people choose to work on a shared building or take spare food or water to someone in sight. Choosing a site, walking there, working a cycle and finishing the whole building are distinct events.

The short character line combines the existing trait summary with up to two learned opinions. The full preferences, temporary boredom, mood and current plans remain in their existing sections. A reason names a particular alternative only if the ranking and actual launch support it. A protected comparison describes the practical priority that kept the original choice. Older last decisions keep their recorded words.

## Where character already mattered

`people.ts` makes the five continuous traits (founders around 0.5, bounded 0.06 to 0.96, children via mixTraits). No new draws, classes or assigned tastes. Existing `optutil.ts` weights span the following formulas before other scores and hard filters.

| Trait | Existing paths | New expression in a close choice |
|---|---|---|
| Curiosity | Exploration 0.35 + 1.3 × trait, knowledge and work learning. A distant lead or necessary search has a practical purpose. | First voluntary frontier within 14 tiles, or a stocked source seen in the past half day without personal experience there. A homebody may favour familiar ground. A real yield or an empty result enters the existing bounded source record. |
| Sociability | Social 0.55 + 0.9 × trait, crowd and solitude in temperament, chat and refusal, social gravity near familiar people. | Seek or avoid casual chat, make room for a close friend even when reserved, take time alone, avoid a source with at least three visibly awake people nearby. No new visit, invitation or tracking. |
| Generosity | Giving 0.5 + trait, visible need, surplus, kin, debt and promises in social options and response. | Spare a voluntary trip for someone visibly in need or choose a shared building where nobody is visibly building nearby. A lone adult with at least five food units and no relevant plan or active promise can defer an optional food trip. A promoted offer rechecks contact, waking, surplus and continued need at response. Ordinary transfer, capacity and social accounting still own receipt. |
| Caution | 0.6 + 0.8 × trait, immediate flight/defence and the existing local danger cost. | Discount an untried source known only by report or from a sighting over half a day old, or the fringe of a personal bite memory (10 to 16 tiles, outside the inner charge). No animal lookup. Uncertainty about stock and memory of injury have separate wording. |
| Diligence | Work 0.8 + 0.4 × trait, existing plan nudge up to 14, routine, success, failure and set-aside records. | Prefer a live, unblocked matching next step, or stay with a recently successful site and kind of work within half a day. Lower diligence can favour a change of site. No new retry, plan, speed or yield. |

Actual options come from the usual work and social builders. Earlier weights can be outweighed by practical scores, pressure, a lack of viable alternatives or failure at setup. Rules 379 add a comparison of concrete alternatives, without another weight on all work or all conversation. No changes to R33, emotions, relationships, life development, world generation or physical abilities.

## Decision and evidence boundaries

1. `decision.ts` keeps the age, relief, critical need, threat, cooldown and legal filters. Existing scoring, warmth and production overrides and [378](PERSONAL_CHOICES_378.md) run first. Interrupt checks, random chooser and external launches bypass the new choice. The inspector can preview without starting work.
2. `personality.ts` uses the existing activity groups and feeling readout. Compare the Stage 1 winner to nearby alternatives within six practical points of the original leader, with narrow exceptions for shared work, a real offer or a plan against free time. A food choice ordinarily stays a food trip. Exclude recent failed challenger keys for two days. Only use the person's beliefs, perception, relations, plans and experience. Local filters reuse the existing context. No path search or scan of the population.
3. For each candidate ignore individual adjustments below half a point. Bound their sum to ±6. To displace the winner the difference must beat both lost practical score and lost preference strength, with no credit for a tie. Existing likes, dislikes and boredom retain their thresholds and recovery. Safety, criticals, drive pressure (hunger, thirst or cold above 30, energy above 45), health below 45, illness and batch protection can keep the original choice. If setup fails, the original order is available behind the promoted option.
4. Only attach an explanation to the matching first activity after it starts. No added permanent personality record. A promoted offer carries one optional contact-check flag in conversation data. Comparisons live in a weak map keyed by ranking, never in saves. An explanation gives one contributing reason. Several traits can contribute, and none need be individually decisive.
5. In the lab `rich-no-stage2-personality` removes the whole comparison. Replace `personality` with `curiosity`, `sociability`, `generosity`, `caution` or `diligence` to remove just that part. Independent switches leave ordinary traits and all of Stage 1 intact. Below 379 they have no effect. A save mid-activity retains the reason for its original start.

## Reproducing and inspecting the evidence

The fixed test used fresh Large, rich, natural, scaled worlds with arrivals on, harsh off, 100 founders. Names were personality-stage2-01, personality-stage2-02 and personality-stage2-03. Each had an enabled control, removal and enabled nudge:1 using the current new stream. The runner writes once to a fresh output directory. From the checkout the invocation for the first control is

```powershell
node node_modules/vite-node/dist/cli.mjs scripts/personality.ts 01 on <fresh-output-directory>
```

Arguments are 01/02/03 and on/off/nudge. Use a separate process for each. The local evidence directory is `../../labs/personality-20261229`. Preserve it. To open existing saved moments run

```powershell
node scripts/browser/choice_viewer.mjs ../../labs/personality-20261229
```

Open a printed link on 127.0.0.1 port 5392. The viewer loads a paused copy, focuses that person and opens the ordinary inspector. The first five distinct people per category and control whose activity still ran at the end of the tick were eligible for a snapshot. File categories use the first marginal effect and can omit other contributors. Only protected Stage 1 snapshots were written separately. Use actual files rather than provisional filenames in the Stage 1 trace.

`*-initial.json` records SHA-256 of the version 6 save before and after forking. `*-decisions.json` records genuine launch rankings with comparable alternatives and some applicable tendency, including guarded ones. A row contains the post-378 baseline, local alternatives and beliefs, score contributions, proposed and actual leading keys, setup, activity ID and end hook where reached. `*-stage1.json` gives preference evidence. `*-report.json` includes daily conservation checks, outcomes, work, timings and whole-world counts. No second step, new draw or speculative make() for attribution. The hook compares the same rows leaving out one component at a time, including eligibility of cross-group alternatives. Losing one trait can change a ranking even when the whole set cancels out. Count a changed start only when the whole decision also differs from Stage 1 and the new winner actually started. Count individuals by seed and person ID. A guarded proposal and an unsuccessful setup receive no changed start. A successful activity is not proof that a recipient received goods or that the ultimate project finished.


## What the nine trajectories establish

All three triplets matched byte-for-byte by initial digest. Only the named nudge changed the fork digest. Every arm reached tick 72,000. All 270 daily balances and nine final ledgers were clean. There were zero Stage 2 rankings recorded in the removal arms. The local gallery `index.html` links 97 saved Stage 2 moments, including 17 illustrated ones. The 116 raw saves also include 15 protected Stage 1 snapshots and four excluded Stage 2 snapshots. `lives.txt` follows people by seed and ID. `analysis.txt` and `compare.txt` retain the counts. The reporting, timing and screenshot helpers are in `../../scratch/personality-20261229`.

**Revision limit.** The trials used tree `cdd6ae9dd3ed07d865ed4bea6bd0ee2d4dd39a58` (lab.patch relative to e231f376). Review found a friend-at-work fallback could reward a tie excluded by social gravity, including when a crew already counted. Removed it and retained crowd avoidance, voluntary chats and existing gravity. In controls 216 of 8,064 comparisons contained that fallback. Recomputing the maximum without it, after checking reproduction of the original winner, changed 56 proposals including 36 original changed starts. Exclude **all 216** from the decision table. Nudge exclusions were 215 of 8,522 with 41 different proposals including 26 changed starts. The remaining observations are valid same-state examples of the retained mechanisms. Later world states can diverge. The nine trajectories measure the original build, not final-tree population results. No extra worlds or retuning.

### Three enabled controls, after excluding the fallback

Opportunities require comparable alternatives and an applicable rule outside the guards. Influenced means a component altered at least one bounded evaluation. Changes require a different selection both from 378 and from dropping that trait alone. Guard counts are separate counterfactual changes. Outcomes are success, partial, interrupted, failed and still open, in order.

| Component | Opportunities | Influenced | Changed | Started | People | Outcomes | Guarded |
|---|---:|---:|---:|---:|---:|---|---:|
| Curiosity |4945|4057|465|465|202|388 / 34 / 35 / 3 / 5|131|
| Sociability |1154|1042|131|131|79|97 / 13 / 17 / 4 / 0|30|
| Generosity |62|57|12|12|12|4 / 4 / 0 / 4 / 0|2|
| Caution |1041|1026|141|141|102|104 / 21 / 12 / 2 / 2|27|
| Diligence |1044|785|112|112|71|100 / 4 / 6 / 2 / 0|14|
| Unique, whole comparison |6419|5666|884|884|304|716 / 77 / 69 / 15 / 7|208|

The 884 starts split 310, 303, 271. Of these, 43 had multiple individually decisive traits and 67 still won after dropping any single trait. The three largest individual counts were 19, 16 and 14. The nudges separately had 939 retained starts. Guards included danger 92 times, thirst 84 and cold or warmth 29. Earlier hard filters are outside these denominators. The same-state comparison identifies a change of rank and observes the actual start. It does not run the rejected alternative to see whether it too could have started.

- **Curiosity** mainly changed sources. The only changed reason naming exploration was reluctance. Two applicable frontier comparisons. No evidence of increased exploratory trips from this mechanism. Of 884 changed starts, 820 were gathering and three wandering. The busiest repeated key in one day was four successful single-cycle gathers at one source over more than three hours. Familiarity has a bounded horizon (eight sources per skill), so forgotten places can be novel again.
- **Sociability** mainly changed work locations. Of six changed chat starts, two finished. Hugo approached two different busy people one minute apart. Of 12 solitude starts, nine were interrupted, two cut short by company and one finished. No new destination search. Low completion of quiet time is a real limitation.
- **Generosity** had few close alternatives. Seven building starts produced two successes, four partials and one failed arrival. Five offers produced three units of grain across two handovers. Three failed to connect. The total excludes ordinary giving. No demonstrated depletion loop.
- **Caution** favoured alternatives to stale or reported sources. Fifteen changed explanations mentioned a personal bite, eleven individually decisive for caution. Some alternatives were also exhausted. No added refusal to work.
- **Diligence** often changed where people gathered. Twelve changed tending starts succeeded. Ten of twelve crafting starts succeeded and two were interrupted. Two explicit returns from set-aside work finished. No evidence here that people lost the ability to rest. Elevated exhaustion warrants attention.

### People and experience

Times are at the choice. Saves are at tick end and can display one minute later. Numbers after # are activity IDs in the indicated seed. Use the gallery or search the seed's decisions by activity. The records sample comparable decisions, not full biographies.

- **Mira**, 02, 22, curiosity .74, diligence .23, generosity .93. Day 2 10:04 #8339, short of household food, tried the fishing spot (52,80) over (55,83) where she had recently worked. Two cycles, success. Day 5 09:00 #17648, another unfamiliar patch, four successful berry cycles. At 23, day 8 17:07 #29416 she left the fire option for the shared well. Partial, five stone missing. Day 19 11:40 #68593 she chose grain over a report-only alternative but ran out anyway.
- **Ada**, 02, curiosity .32, diligence .74. At 34 on day 2 06:07 #7376 a familiar berry source looked empty and the trip stopped. At 35 at 11:14 #8584 she went back to recent progress at (95,111) over (94,110) and finished three cycles. Day 7 14:19 #25382 low curiosity and diligence both favoured the same grain patch, success. Day 29 20:37 #119640 the trip to take grain to the granary over going to the hall was interrupted.
- **Ines**, 03, caution .48, generosity .66. Day 5 thirst protected her practical choice. At 15 day 6 17:19 #21838 she still gathered for household stores, choosing fruit at (66,97) over (64,99) near a remembered bite. Success. At 16 day 13 17:15 #46949 she left planting for a remembered shared site. It was already finished or gone. Her card now showed boredom with foraging, which did not cause that building decision.
- **Yusuf**, 03, curiosity .22. Nineteen changed starts, all hesitation about unfamiliar sources. At 41, day 2 12:43 #9000 he chose berries (53,55) over (54,56) successfully. Day 16 06:08 #56698 was interrupted. At 43, day 28 09:03 #111342 he chose berries over unfamiliar fruit and finished. This pattern was unusually frequent.
- **Pavel**, 02, 30, day 1 07:11 #4552. Both berry patches were new. Sociability .31 outweighed a 1.57-point practical lead for the patch with a visible crowd at (60,104). Five cycles completed at (58,107). **Rafe**, 02, 23, day 2 08:42 #8004 had the same inclination but danger kept his practical fruit choice over berries. He finished.
- **Eli II**, 01, 70, day 2 08:09 #8016, reserved and generous, finished his work on a shared well over a lean-to. **Cass**, 01, 9, day 12 15:37 #41347 passed up sitting by the fire for hungry Orla. Orla was busy, nothing moved. **Nora**, 02, 22, day 7 14:17 #25378 gave Wilma one grain at tick 15209 instead of finishing field preparation. **Maren**, 02, 22, generosity .75, day 20 12:26 #73126 passed up breaking ground despite enjoying farming. Two of her seven grain went to Maren II of another household at tick 46157. Her company preference was also strong. **Jess**, 03, 50, day 21 08:12 #78196 offered water to Arlo over tending crops. He had more pressing needs. No transfer.
- **Kai**, 03, 41, diligence .89, day 2 20:47 #10596 finished a rod over sitting by the fire. **Jax**, 02, 31, day 2 14:20 #9214 chose making a spear over chopping more wood but was interrupted. **Wilma**, 01, 20, diligence .96, day 17 12:31 #60170 resumed an axe over breaking ground and finished. The last case has a trace only.

Across controls Stage 1 recorded 628 like, three dislike and 24 boredom changes. Of 282 people reaching boredom, 252 recovered at least once. In retained comparisons 68 like winners and two boredom winners also had more character support than the practical option. **Cass II**, 01, 66, day 6 17:37 #22798 enjoyed cutting wood for a basket and had recently made progress there. She finished. Stage 1 already won that decision. In 884 changed starts, 22 winners had stronger net feelings, six weaker and 856 equal. 114 had meaningful tiredness on at least one side. **Hilde**, 01, 27, day 9 08:15 #30610, curiosity .84, tried cutting wood for a hammer over planting despite a slight preference for planting (4.7 vs 4.5) and finished. No claim that a preference alone caused any of those 884 starts.

## Whole worlds and performance

| Seed | Enabled living / births / deaths | Nudge | Removal |
|---|---|---|---|
|01|174 / 10 / 0|183 / 15 / 1 exposure|189 / 16 / 0|
|02|189 / 16 / 0|184 / 9 / 0|177 / 10 / 0|
|03|180 / 12 / 1 wolf attack|185 / 13 / 0|187 / 15 / 0|

Means per world, first averaging control and nudge for each seed, then averaging seeds. Percentages of living person-ticks unless specified. Serious conditions use existing critical thresholds. Injuries count onsets still present after that tick. Travel counts the travel phase. Counts are starts unless marked completed.

| Measure | Enabled pair | Removal |
|---|---:|---:|
| Living / births |182.5 / 12.5|184.33 / 13.67|
| Hunger below 62 while awake |46.406%|46.350%|
| Critical hunger / thirst |0.0207% / 0.0071%|0.0082% / 0.0075%|
| Critical exhaustion / cold |0.0622% / 1.287%|0.0456% / 1.239%|
| Bites / injuries |32 / 25.17|31.67 / 26|
| Gathering / harvest successes |7032.5 / 1435.33|6996.67 / 1397.67|
| Batches completed / abandoned |351.5 / 1.67|351.33 / 1|
| Building / crafting / tending |1535.17 / 502.17 / 688.33|1561 / 494 / 664.67|
| Social starts / offered gift units |11451.5 / 133.5|11450.33 / 138|
| Explore / wander / alone |270.5 / 2913.67 / 25.83|281 / 3026 / 25.67|
| Rest / sleep / travel |3045.33 / 4086.33 / 28.039%|2956 / 4130.33 / 28.331%|
| Promises done / failed |121.33 / 14.83|122 / 7.67|
| Elapsed / CPU seconds |1494.19 / 1447.87|1503.40 / 1459.77|
| CPU seconds per 1000 person-ticks |0.1467|0.1464|
| Decisions |59766|59842|
| Save MB days 10 / 20 / 30 |9.26 / 13.19 / 17.65|9.29 / 13.25 / 17.93|
| Process RSS MB days 10 / 30 |970 / 1171|966 / 1141|

Failed promises by seed (control, nudge, off) were 26/10/7, 9/17/8 and 8/19/8. The paired direction is adverse on all three. The ordinary snapshots show unknown sites, missing stone and sites waiting for bricks. No sampled changed starter had an active promise in their start save. This cannot rule out indirect effects or classify all failures. End-status counts lack the complete failed-promise timeline. The elevated critical hunger is concentrated in seed 02 (0.0475%, 0.0426%, 0.0152%). The two deaths have different recorded causes. No demonstrated causal link from an individual changed decision to either death. No outcome tuning or claim of a population benefit. Three seeds give limited evidence and the fallback revision matters.

Elapsed times include diagnostics on a shared 24-logical-processor Windows machine with overlapping suite and browser checks. RSS includes retained evidence. Separate observer-only timing of the reviewed comparison on three saved worlds (Eli II, Zed, Cora), all living people, 40 repeated rankings per sample, 18 interleaved samples each way, median 121.125 vs 113.25 CPU microseconds with and without the comparison, about 7% higher for ranking including option copies. Median wall times 135.34 vs 136.61 microseconds. Serialization unchanged. Ranking is only one part of a tick. No physical phone or long-term memory claim.

## Verification and review

- **IMPLEMENTED / CONTRACT VERIFIED / OBSERVED IN ORDINARY WORLD / VISIBLE IN GAME** for each trait in at least one domain above. **PARTIAL** breadth, especially voluntary social follow-through and frontier exploration. **NOT OBSERVED** a new curiosity-led exploration start. No claim that an observer can reliably identify everyone from motion alone.
- Existing 378 continuation verified before edits and left unchanged. Recorded 379 continuation on this branch. Current golden update changed the rules number only. No fingerprint changed in those cases. Support floor unchanged. The 379 tests include paired choices, real offer response and conservation, guards, combination, ablations, setup failure, observer and save continuation, and a 300-tick combined-removal comparison with 378.
- Earlier regression run 197 passed in 18 files. Pre-suite focus 51 passed. The standard command `node node_modules/vitest/vitest.mjs run --maxWorkers=14` ran once against tree `c6e42bcb5351adc27e2325bc36975e405cee1e2f` (suite.patch). 705 files passed, 6151 tests passed, 1300.67 seconds. Vite config import warnings and Node TimeoutOverflowWarning recorded.
- After suite launch the local viewer gained automatic card opening. Review of real pictures revealed ambiguous same-label protected alternatives and the older offer score naming hunger when both hunger and thirst were visible. Clarified the new explanation for both cases without changing score, eligibility or transfer. Original saves retain their wording. After those changes 65 tests passed across personality, personal_choice, golden, rules_321 and 378/379 continuation in 13.03 seconds. Typecheck and production build passed (large chunk warning). No second full suite. Raw failed development fixture runs retained. Corrected setup included target IDs, existing plan and gravity nudges and rich initialization. No existing test was relaxed.
- Inspected actual paused game screenshots at 1366 × 950 and 390 × 844, including character, reasons, activity and preferences. Scrolling is needed for the lower history on narrow screens. The initial tip can briefly cover lower rows. Local CDP evidence and all trial output remain outside git. `index.html` includes both widths. Early desk and narrow captures missed the details expansion and are excluded from the gallery.
- Before integration reconcile the separate 377 experiment, resolve the version list in order, verify the unlanded 378 and 379 references against the chosen integrated predecessor, and check current goldens and the full suite on that candidate. Never replace accepted historical references to clear a failure. No integration authorised.
