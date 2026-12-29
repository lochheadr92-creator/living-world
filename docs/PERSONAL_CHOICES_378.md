# Personal choices, rules 378

Local branch `codex/preferences-378` starts at main `79bd26b7`, rules 376. Rules 377 belongs to a separate experiment and is absent here. Integration across that branch would require reconciling rules and rechecking the unlanded pin.

## What someone can choose

A person can take a close alternative because of something they experienced. The current decision and the activity explain a change only after the top autonomous option has started and is still that person's activity. The existing card reads both. More details → full character view → Plans and choices shows the comparison. Household and experience shows current opinions with the latest retained supporting cause of the same sign, where available. A cause is one piece of evidence. Older evidence fades and only three causes per area survive.

1. The existing legal filters, practical scores, seeded tie variation, mood guard, plans, learned yields, trade, routine, memory and goals still apply. Rules 327's additive liking and the preference-dependent factor of rules 330's fulfilment are absent from this score. Fulfilment retains its independent goal component. Batch and warmth priority run first. A promoted duty keeps precedence. A batch check also runs on a changed order. Interrupt reviews and outside controllers do not use the new tie choice.
2. A critical need, perceived danger, hunger/thirst/warmth drive above 30, energy drive above 45, illness or health below 45 protects the practical winner. These follow the existing quiet and batch guards. Only specified discretionary activities may trade places. Fetching for a site, repairs, heating, care, promise tags, journeys, named active plan steps and bodily needs stay protected. The food exception permits two stock-gathering options serving the same purpose, including a forage step. No new sources are discovered. A known alternative over 14 tiles away cannot be promoted. Availability is the person's legal offer, not proof of future success. Calling a rejected option's constructor to test it could itself change the world.
3. Compare scores within **6 inclusive** of the practical leader. Use the existing decayed liking on its −100 to 100 scale, rounded to tenths. Ignore magnitudes below 4, roughly the impact of an ordinary first success at typical traits. A net advantage of at least 4 is required. Strongest wins with practical order breaking ties. No extra draw. If setup fails the original leader follows, with no credit for the abandoned proposal. A later interruption does not erase a genuine start.
4. A successful work or hunting activity adds one completion, irrespective of its internal cycles. Three on each of two consecutive displayed calendar days establish boredom. The extra state per area holds the latest date, count capped at three, whether yesterday was heavy, and last qualifying tick. Further successes during recovery refresh it. A penalty of 10 fades linearly to zero over 2,400 ticks. Below 4 it has no vote or card line. It can affect neutral people and outweigh a modest liking. Strong enjoyment can still win. Ordinary long-term decay continues. A busy single day cannot trigger this penalty.
5. The seed-based work pair is gone. The first achievement still earns its own credit. Later finishes beside a seen friend now credit company and identify the companion for memory. Actual injuries at risky work already produced one negative thought. That one appraisal now records the circumstances and uses full negative weight instead of the discounted frustration weight. No second injury event, extra hazard, blanket job penalty or change to the rules 376 failure filter. Other sources including arguments remain. This is a narrow extension of adverse experience.

## Evidence and limitations

The switches are `rich-no-378-selection`, `rich-no-378-boredom`, `rich-no-378-experience` and `rich-no-378` for all three. Without selection, boredom can still depress the older bounded tilt. Without experience, legacy assigned tastes and attribution return. With all removed the staged run matches 376 after version normalization. The existing v376 pin stays intact. The v378 fixture records gen-2 at ticks 600 and 720, comparing a reloaded continuation and resource conservation.

Review found that the old fulfilment score could double-count liking, an activity review could apply a fresh preference mid-job, and dead people disappear from the roster. The final implementation separates those scores, limits selection to fresh choices and reads the death register. Recorder checks exercise a rejected setup, a real captured save, a removed person and identical continuation with and without tracing.

The single comparison uses seed `personal-choice-01`, fixed before implementation, Large with immigration on and harsh conditions off. Two independent processes use the production factory and steps and the lab removal registration. No nudges or follow-up worlds. The seed file is created exclusively to prevent accidental reruns. No lab hooks persist in a save. Off-arm snapshots require the removal switches to continue as the control.

Only starts with another eligible option count as opportunities. One changed start receives one primary cause. Boredom gets credit when the long-term difference alone falls short of 4. Otherwise a positive winning value counts as a like, and avoidance counts as a dislike. This partitions starts even when both alternatives carry feelings. Protected starts are a separate count of disliked or tiring work serving an identified need, plan, care or promise. They do not prove another option would have won. Recovery means reaching zero while alive. The recorder keeps the practical score, option key, label and alternative at the same decision, and saves up to five distinct people per category if still in that activity at the end of the tick.

Hunger below 62 uses awake person-ticks. Serious hunger and critical thirst, cold and exhaustion use all living person-ticks below 14, 14, 14 and 8 respectively. Work and promises use last observed statuses by person and record id, which can miss records created and removed within a tick or left active at death. Care counts only direct care completions and failures. Activity completions are not units of goods. Nutrition is summed from the intake hook.

## Verification record

- `npm ci --no-audit --no-fund` in the isolated worktree. No lockfile change.
- `npx vite-node scripts/golden.ts --write` changed only the recorded version, 375 to 378. No golden hash changed. The repository fixtures and focused staged tests are separate from the two demonstration trajectories.
- `npm run typecheck` passed before the suite and after the test correction.
- `node node_modules/vitest/vitest.mjs run --maxWorkers=16` once. 843.98 seconds. 702 files passed and one failed, 6,131 tests passed and three failed. All three failures came from work_tastes.test.ts expecting current founders to have assigned jobs (ablation, distinct pairs and a close-ranking explanation). These are valid historical contracts. The four assignment-specific tests now run on 376 including the maximum-score invariant that would otherwise be vacuous. Added a current-founder absence test. The independent historical Sven trajectory stays on 39. No production changes to address these assertions.
- `npx vitest run tests/work_tastes.test.ts tests/personal_choice.test.ts tests/v378_continuation.test.ts tests/v376_continuation.test.ts` passed all 35 tests in 22.56 seconds after correction. No second suite. Logs under `C:/dev/Claude Experiment/labs/preferences-20261229` include suite.log, suite.err, types.log and recheck.log. Vite warned about future config loading and Node emitted a TimeoutOverflowWarning during the suite.
- The two recorded launches were `node node_modules/vite-node/dist/cli.mjs scripts/personal_choices.ts -- on ../../labs/preferences-20261229` and the same command with `off`. Both began with 100 people and SHA-256 `a88db30c5c31ac63c37381391375c45acaf7bab6ffedf1f149d44cd294136258` of the format 6 world. Do not repeat the comparison without Ryan's permission.
- Run `node scripts/browser/choice_viewer.mjs ../../labs/preferences-20261229` from this worktree to list local example URLs. This separate Vite launch pauses the game before its first frame, loads a recorded world using deserializeWorld and restoreWorld and focuses the named person. The people=2 query disables autosaving of the diagnostic page. The saved Large world replaces that shell without advancing the shell or the recorded world. Use the example URLs while the server runs. Regular `npm run dev` uses the usual world menu.

## What happened in this pair

Both finished at tick 72,000 with balanced resource ledgers. The on arm recorded **236 changed starts by 97 people among 4,032 starts with suitable alternatives** (5.85%). Of those, 231 were attributed to likes (96 people), one to dislike (one person), four to boredom (four people). Some people appear in multiple groups. All 772 recorded changed or protected starts had distinct activity ids. All 236 changes respected both the practical gap and feeling threshold. Two passed over disliked options, both chats, one in favour of an independently strong liking for crafting. Eleven passed over options with active boredom, four required the boredom term to clear the gap against the practical leader. No work dislike displaced a practical winner. No claim of a completed job follows from starting one.

Across the trajectory 175 people reached the liking threshold and 26 reached dislike. 111 experienced boredom and 97 fully recovered at least once. 536 starts by 59 people involved a disliked or tiring activity with an identified practical reason, 392 with active boredom and 144 others with dislike. These figures do not count all protected decisions or establish how many would have switched if freed from responsibility. The off arm had 180 people reach the liking threshold and seven reach dislike through legacy learning. The new selection hook does not run there, so its zero opportunity count cannot describe the frequency of close choices under the old rules.

| Measure | Enabled | All three removed |
|---|---:|---:|
| Awake hunger | 45.8415% | 45.4311% |
| Serious hunger | 0.0134% | 0.0435% |
| Critical thirst | 0.0154% | 0.0167% |
| Critical cold | 2.1997% | 2.1080% |
| Critical exhaustion | 0.0538% | 0.0598% |
| Living at 10 / 20 / 30 days | 120 / 143 / 179 | 121 / 146 / 181 |
| Deaths | Kaia, old age, tick 67277 | Rafe, old age, tick 64637 and Hana III, hunger, tick 71814 |
| Plans done / dropped / active | 1429 / 1683 / 133 | 1443 / 1643 / 132 |
| Promises done / active / failed / expired | 102 / 10 / 11 / 10 | 135 / 6 / 18 / 14 |
| Promises moot / cancelled / interrupted | 29 / 1 / 3 | 33 / 0 / 4 |
| Production batches completed / abandoned | 335 / 3 | 401 / 4 |
| Successful gathering / harvesting activities | 6794 / 1657 | 6520 / 1682 |
| Food intake units | 211896 | 214972 |
| Buildings / sites at end | 179 / 37 | 183 / 40 |

Direct care recorded zero successes and failures in both. The remaining requests at the endpoint included one partial care request per arm. This cannot measure unmet care across 30 days. Totals reflect different populations and numbers of opportunities. The enabled world saw higher ordinary hunger and cold, fewer completions and more dropped plans, alongside less severe hunger, thirst and exhaustion. A single diverging pair cannot isolate a population effect, explain the difference in deaths or establish a systemic regression.

## Five recorded starts

Scores below are practical values before the final preference choice. The example names match the local viewer and screenshots. Decision times are from the start tick. The viewer loads the end of that step, sometimes one displayed minute later.

| Person and time | What began and why | Evidence |
|---|---|---|
| Uri, day 1 11:16 | Carved a toy for Quinn (34.64) over chopping wood for a spear (35.26). His first basket helped making things reach 10.8 against 4.9 for wood. | like-4318, activity 5654 |
| Clara, day 2 10:04 | Fishing (45.18) over picking fruit (46.50). Either would provision the household. First successful fishing left a 4.3 liking. | like-4417, activity 8374 |
| Emre, day 5 15:08 | Fetched a log for the low fire (47.76). Spraining an ankle felling a tree at tick 9984 contributed −10.9. Wood stood at −7.3. The practical leader stayed first. No alternate winner inferred. | on-moments.json, activity 18049. No individual save for this one. |
| Tariq, day 27 12:13 | Looked for timber (21.09) over tending crops (22.03). His first farm success still counted (+4.6), but repeated farming cost 10 temporarily. Company while farming was credited separately. | boredom-4373, activity 99962 |
| Gus II, day 28 20:18 | Pottered near home (6.53) over chatting with Rhea II (10.44). Company was at −8.5 after an argument with Cass. This was a general dislike of company, with no evidence of a grievance against Rhea II. | dislike-31602, activity 107062 |

The running game rendered the decision and experience sections for Uri, Ivy, Clara, Wren, Tomas, Tariq and Gus II. Look for the corresponding -decision.png and -experience.png files. Tomas's protected-4433 save shows a protected start gathering wild grain while fed up with foraging. The screenshot records only the currently visible part of each scrollable section. Raw evidence is in on-moments.json, on-report.json, off-report.json, both 10/20/30-day checkpoints and the on-arm example saves. No further simulation was used for inspection.
