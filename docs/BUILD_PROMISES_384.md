# Construction promises on the combined branch

31 December 2026 · codex/personality-conversations · rules 384 on 88fa841c

## The cases behind the change

The original Large world and the instrumented rules 383 replay ended with identical serialized SHA-256 (995b4a58326e81b6fd1ad906b5b9b17e1c1480dba963cb2dd36580eae60bada6). The explicit broken count was zero. The two potentially blameworthy cases were expired with no established cause. A listener hearing such a report could lose six trust and open a grievance. This does not establish that either report was heard.

* Talia (#4357, commitment 23063) backed Orla at tick 13037 for storehouse 12420. She remembered one missing stone. After her vote no candidate had a mandate. All 16 observed rankings during the promise excluded work for that organiser.
* Silas (#4501, commitment 43257) backed Milo II at tick 28923 for hall 25883. His reported shortage of ten planks was later personally observed. Candidate 4505 retained the mandate over 4521. All 23 observed rankings excluded this work.

In both cases recruitment treated a vote as a promise. The work planner excluded the project before it could record the shortage. Replaying the saved instant before each answer under 383 reproduced both IDs and promises. Under 384 the same votes and winners stood, both work requests were explicitly declined, no commitment was issued and both worlds passed conservation and save round trip. In a positive control at tick 5829 Tariq's vote unlocked the work and he promised help under both versions. These forks establish what happened at the answer only.

The other 17 failed commitments comprised 15 general building pledges at sites waiting on stone, planks or bricks, and two specific stone hauls. Fourteen of those 15 helpers had no build or haul option targeting the site in their observed rankings. The stone diagnostics overstated what the planner knew. No direct gathering option does not exclude quarry production or a full pack. At tick 58400 helper 4466 had one stone but selected haul 74108 while owing stone to 70375. Ordinary building work had also received an obligation bonus even when it could not satisfy the named delivery.

## Contract and boundaries

* Recruitment uses the existing public mandate calculation with one proposed vote on a temporary roll of at most twelve people. A willing backer may decline labour while still supporting the candidate. The request carries optional supportOnly and the existing township response records the vote. A later loss of authority interrupts unfulfilled work. A personal explanation carries no penalty for that council decision. The existing work threshold and observed completions settle first.
* The speaker's description and the helper's own fresher site belief use the same construction headroom calculation as work options. While blocked, the helper needs usable cargo or a known supply under canObtain. Workshop skill alone cannot justify the deadline. Existing supply planning gives the shortage at least the base weight of a material promise (50) before ordinary modifiers. Existing production, transport, survival, interruption and deadline checks still apply. A shortage diagnostic uses the remembered quantity.
* Allocation uses the existing shelter rule in acceptance order. A competing site cannot take the named load at selection or after walking. Haul work credit still requires the actual named item to change hands. Unpromised goods remain available. No resources are created, no work is auto-completed and no deadlines are extended by this change.
* These checks do not guarantee success. An open work window can close before arrival, shared material may run out, a site may change and a full pack may still prevent gathering. Someone with no known finished stock may decline even if a long production chain could eventually work. A vote without a pledge still permits voluntary work under the normal mandate.
* Use rich-no-build-promises to remove the repair in a fresh rich-world comparison. Existing saved outcomes are not undone by the switch. The combined 383 continuation was recorded at 88fa841c before the version change. The current golden update changed the version only.

## Checks

The first new fixture run exposed four setup errors including a missing natural water budget, a withdrawn asker and an inconsistent local sighting. These were corrected in the new fixtures. The first broader run passed 284/285. Removing only 383 dialogue could no longer reproduce 382 with 384 still installed. The comparison now removes later construction changes too, keeping the same full serialization, seed and duration. An additional 2400-tick gen-7 check removes just 384 against 383.

Final focused verification passed 286/286 in 24 files (five workers, 29.54 seconds), including historical continuation, golden, construction, civic, speech, conversation, promise, transfer and save checks. TypeScript passed. This was a targeted pass. The earlier full-suite record is in PERSONALITY_CONVERSATIONS_CHECK.md.

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vitest/vitest.mjs run --maxWorkers=5 tests/build_promises_384.test.ts tests/v383_continuation.test.ts tests/rules_321.test.ts tests/golden.test.ts tests/speak_for.test.ts tests/civic_choice.test.ts tests/construction tests/broken_promise tests/promise tests/township tests/shelter_load tests/builder_fetches tests/site_supply tests/haul_directions tests/conversations_382 tests/conversations_383
```

## Measurement

Local evidence is in ../../labs/promises-20261231. The Large natural world uses seed personality-stage2-01, 100 founders, arrivals on, ordinary weather, 30 days and 72000 steps. The trace.ts observer records commitment changes after steps, chat events, active choices and daily conservation. The baseline and fixed bundles used Node CPU sampling every 2000 microseconds. profile.cjs bins stacks by monotonic day boundaries. Inclusive shares overlap. Step timing includes observer hooks and excludes the post-step scans, save and reload. Other jobs on the machine overlapped parts of these runs. Treat speed as descriptive. This does not isolate the effects of population, development, time of year or the repair. No graphics were measured.

| Profiled metric | Combined 383 | Repair 384 |
| --- | ---: | ---: |
| End population | 179 | 179 |
| Commitments made / done | 210 / 138 | 188 / 144 |
| Building help made / done / failed | 76 / 50 / 15 | 79 / 69 / 2 |
| Named hauls made / done / failed | 93 / 66 / 2 | 80 / 65 / 0 |
| Construction commitments with observed choices but no site build or haul option | 31 of 150 | 7 of 136 |
| All failed / expired / unexplained expiries | 17 / 17 / 2 | 2 / 6 / 0 |
| Explicitly broken / interrupted / moot / active at cutoff | 0 / 3 / 33 / 2 | 0 / 0 / 29 / 7 |
| Chats accepted / completed / interrupted | 1344 / 1336 / 6 | 1443 / 1430 / 11 |
| Chats accepted with an open commitment | 42 | 41 |
| Spoken lines / mean per speaking chat | 3613 / 2.69 | 3991 / 2.77 |
| Top ten strings as share of lines | 15.08% | 14.28% |
| Structured lines / discussions | 955 / 289 | 1127 / 343 |
| Matched returns / updates | 9 / 2 | 11 / 3 |
| Step seconds / ticks per second | 404.74 / 177.89 | 549.03 / 131.14 |
| Mean seconds per day, days 1–5 / 13–17 / 26–30 | 6.71 / 11.92 / 23.95 | 8.86 / 16.38 / 29.33 |
| Mean living population in those windows | 102.8 / 134.4 / 172.2 | 102.8 / 136.8 / 174.6 |

Done is the commitment status, which may represent an agreed partial request. All six new expiries had partial progress. The improved count did not come solely from accepting fewer promises. General building help increased and 19 more such commitments finished. Named hauls finished one fewer. Trajectories diverged, so these are not the same tasks or a multi-seed estimate. Neither profile registered a monitored chat alert or a personality change of winner during an active commitment.

Both residual failures were at kiln site 97476. Both helpers had seen nine missing stone and neither held stone at acceptance. Their last recorded blockage was seven missing stone. Uri II (#39684, 107509) had seven build options, selected the site at tick 64693 and was collecting one stone when time ran out. Juno (#4449, 108866) had no build or delivery option there in 26 rankings. She operated a quarry, built elsewhere and was tending crops at expiry. Neither failure overlapped a recorded chat acceptance. The rules award no delivery for quarry work or for starting a collection. These are unresolved supply and timing limits. There is no guarantee accepted promises succeed.

In the last five days, option collection, perception and needs updates respectively accounted for 21.5%, 19.1% and 13.3% of baseline CPU samples, versus 22.5%, 20.0% and 10.8% with the repair. Baseline needs updates grew from 7.8%. V8 line samples implicated the warmth calculation. clothingWarmth loops over world.tools per person. approachingSpeaker also scans world.persons per eligible listener (1.6% and 1.7% late self time). Topic selection plus memory and wording hooks totalled 138 ms and 211 ms across the two runs respectively, below 0.05% each. That excludes the rest of social work. The slowdown is wider than dialogue. No unrelated performance changes were made.

The final replay (final.ts, without CPU sampling) also counted support-only votes and recorded inventories. It included the final correction preventing mandate loss from being described or charged as putting personal needs first. That correction was exercised in tests. No interruption occurred in this trajectory. The profiled and final runs matched in every chat event and final save SHA-256 (d589e8ba814372e0b550bcc8ca40cddb95aeb2f0f27df3c3a30bc6ea20d24b91). All three runs passed every daily conservation check and byte-identical final reload. Eight votes without work promises occurred spontaneously, six for lack of known supplies and two for lack of authority. Sixteen of 22 civic projects were completed at cutoff.

Final unprofiled throughput was 147.35 ticks/s in 488.64 step seconds, compared with the previous unprofiled 205.06 in 351.12 seconds. The final trace also writes diagnostic rows and overlapped another job. Mean daily step times for the three windows were 8.74, 14.52 and 24.87 seconds. Average tool counts rose from 94 through 259 to 458. The lower throughput is real in these timings. Its cause cannot be assigned to the repair from them.

As a short paired cost check, micro.ts loaded identical 383 snapshots into 384, warmed up once per snapshot, then ran 600 steps each with the repair off, on, on, off. At tick 5829 the averages were 2.359 s off and 2.378 s on (+0.8%). At 28923 they were 4.470 s and 4.607 s (+3.1%). Repeated hashes within each condition matched. The repair changes decisions even in these windows. Two pairs per snapshot cannot establish a performance budget or explain the whole-run gap.

From the evidence folder use `node stats.cjs baseline fixed final`, `node profile.cjs baseline`, `node profile.cjs fixed`, `node rank.cjs` and `node summary.cjs final`. The frozen bundles write exclusive results. Use a fresh lab output directory for replay. Launch a profile with `node --cpu-prof --cpu-prof-interval=2000 --cpu-prof-name=baseline.cpuprofile baseline.cjs` and capture stdout to baseline.out, likewise for fixed. Use `node final.cjs` for the final run. Fork logs, snapshots, micro timings, the failed focused run and the passing rerun remain locally. No merge, push or owner acceptance.
