# Rules 383 · What happened after we talked?

Follow-up to [the 382 study](CONVERSATIONS_382.md) on the same local branch. The earlier result, commit c8901f67, is the direct comparison. The 382 continuation hashes were recorded before changing simulation code. The current branch does not claim the work of 377–381. Local review only.

## Opportunity and implementation

The first review found Felix unable to name the teller, Odette repeating the same wish, and a listener asking about craft work without naming the craft. A check of the original 878 threads found 28 where the initiator had heard a selected personal topic from the other speaker between a third of a day and 14 days ago. There were 83 where the same person had spoken about such a subject to the same listener in that interval. These counts overlap and ignore eviction. They describe opportunities, not guaranteed memories. Relying entirely on an opening question from the earlier listener missed many of those contacts.

The additional decisions run at an existing speech opportunity. The acceptance rules, 32-tick beat, six-turn ceiling, contact checks, urgent interruptions, reward handling and time spent on the underlying activities are still owned by social.ts and conversation_turns.ts. A reply can lead to a question about a remembered task, an explanation of a competing priority, a question about a report’s age or an exchange about what an ambition would mean. The new path can yield to silence. The analysis separately counts non-closing lines to expose any gain from stock endings. Short answers, declined questions and unfinished encounters remain possible.

* **Experience.** An observed craft comes from the speaker’s craftSeen record. Answers draw on the respondent’s own stance and the latest matching personal appraisal. A saw or told appraisal cannot become the answerer’s own work example. A first success, a repair, a failed attempt and working on a harvest have different wording. An answer about an imagined future is an aspiration. It has no effect on requests, inventory, experience or promises.
* **Other people’s stories.** On receipt the listener remembers the immediate teller’s name alongside the existing ID. Later speech needs no lookup of anyone’s present state. A cited source adds no confirmation. For place reports the age uses the original sighting date, including pre-world observations. A story’s actual incident date and the time the listener acquired it are distinct.
* **Returns.** A listener can raise a remembered disagreement, question or concern when opening a conversation or after a reply. The original owner answers using their present circumstances. The record closes on an answered return. Distrust, interruptions and forgetting still matter. For an update from the original speaker the retained record must name this partner, be at least half a day old and contain a relevant previous disclosure. A changed work stance, later personally experienced appraisal, eased condition or dated goal fulfilment can qualify. The new subject carries the prior tick and, for a new appraisal, its tick. No access to the partner’s private discussion record is needed.
* **Repetition.** An unchanged aspiration or work stance already discussed with this partner is discounted by excluding it from fresh openings while remembered. A justified update or the listener’s question can still surface it. The speaker can retain four 32-bit wording hashes per discussion, at most 48 per person. Wording collisions can only suppress an alternative. This is independent of the ten-line inspector transcript. English text never supplies a belief or proves a past event.
* **Compatibility.** Rules 382 keeps the original path. The lab arm `rich-no-chat-depth` removes this increment with the original six parts enabled. The six 382 controls remain available. The recorded one-day removal test normalises only the version number for a byte comparison. In production, use the same rules throughout a saved history. New optional fields are validated on load. No migration of prior discussions is required.

The inspector continues to show lines in speaking order, reasons and reference ticks. It distinguishes an update following an experience from a check-in about the previous discussion. The existing latest-ten limit can omit the earlier encounter. The study retains explicit links for review outside the simulation.

## Study design

The first pass missed the majority of speech by counting structured turns alone. The analysis now includes every recorded chat bubble (line or turn), grouped by conversation within a world. This covers child exchanges, greetings and other chat speech. It excludes non-chat activities and speech that the chat hook does not observe. The separate thread analysis counts only structured turns. Interpreting the latter as a rate across all chats would substantially overstate the improvement.

The raw observations remain in `../../labs/chat-20261230`. The study compares `contact-I-0.json` from c8901f67, new `oldchat-I-1.json` runs at 382 with a random-stream nudge, and `family383-I-0.json` at 383. Pilot runs labelled depth, dialogue and recall are excluded from the final table. Normal gen-1 runs 45 days and gen-2 through gen-10 run 30 days each. All start with 28 people, arrivals enabled. Gen-11 is a separate two-day Large check starting with 100. The analysis requires equal seed indices, initial founder records and observation duration. It does not force subsequent lives to coincide.

The main measures are non-closing lines, sequences of four or more non-closing lines on the same subject key, matched questions and answers, exact repetition, subject repetition, returns and updates. A non-closing line can still be generic. A question and answer pair requires adjacent ask and answer acts on one key, so some valid conversational questions expressed through other acts are excluded. A return must have an owner, partner, key and previous tick matching a different earlier conversation. A volunteered update is counted separately from an answer. “At least one day later” uses the time between the earlier referenced turn and the return or update. The top-ten share counts the ten most frequent exact strings separately in each arm. Directed pair repeats count every exact line after the first within the same speaker-listener pair, even weeks apart.

Population comparisons use the mean of control and nudge alongside both raw columns. Sleep and productive activity are sampled every 24 ticks using the same categories as in 382. Diagnostic runs overlapped with other jobs on this machine. A wall-time speed comparison would be misleading. No graphical changes were made.

## Reproduction

From the conversation worktree. Use a fresh project lab path when recording new runs. The study writes JSON to stdout, progress to stderr. The examples show the three arms for seed 8. The analysis reads all eleven indices.

~~~powershell
$d = (Resolve-Path ../../labs/chat-20261230).Path
node_modules/.bin/esbuild.cmd scripts/chat_study.ts --bundle --platform=node --outfile=../../labs/chat-20261230/study383.cjs
node "$d/study383.cjs" 8 0 382
node "$d/study383.cjs" 8 1 382
node "$d/study383.cjs" 8 0 all
node scripts/chat_depth.mjs $d family383 contact oldchat
node scripts/chat_trace.mjs $d family383 8 969 970
node node_modules/typescript/bin/tsc --noEmit --diagnostics
node node_modules/vitest/vitest.mjs run --maxWorkers=5 agent_docs.test background_save.test child_conversations_316 childhood.test conversations_382 determinism.test empty_news_observer family_news_352 hard_news_363 known_people_373 lab_from_save meal_danger promise_knowledge remembered_meal_353 reputation.test rules_327.test rules_328.test save.test social_ social.test traditions.test witness_sight rules_version.test v376_continuation golden.test evening_fire.test connected_history conversations_383 v382_continuation
~~~


## Adversarial checks

In an early comparison of normal seeds 2–10, the depth pilot increased non-closing lines per discussion from 2.40 to 2.86 and returns from 9 to 33. Exact repeats by the same speaker to the same listener rose from 12 to 21. A close pair on gen-8 used the identical family hope three times. These were symptoms of the ten-line history rolling over and the unchanged goal being raised again. A second pilot, dialogue, recorded 11 repeats on those seeds and also showed that the speaker could volunteer an outcome. I added separate protection for unchanged disclosures and retained wording, then ran all final seeds again. Development observations were used to improve these worlds. This is a repeated comparison on familiar seeds, not a held-out evaluation.

The final report includes the share of the ten most common non-closing replies after substituting a common marker for work expressions. This extra measure detects some stock sentences with a different named job. The words are masked only for analysis. It is a rough comparison, since grammatical variants and differently phrased repetitions can escape it. The act sequence comparison counts the share of threads explained by the ten most frequent ordered lists of actions including closings.

### A second source of repetition

Across the first ten recall runs, 54.30% of all 10,229 chat bubbles were among the ten most frequent lines, despite the large improvement within semantic threads. “I spotted berries!” accounted for 1,231 of them. The child selector can supply a remembered resource kind even when a child did not see it directly. The earlier wording could therefore imply evidence the child lacked.

The existing child contact and response phases now agree on a question facet using the stable conversation identifier and start tick. They use the selected cue to ask about looking for that resource. The question no longer claims a sighting or available food. The reply can express uncertainty or suggest a way to look. Questions about getting started, mistakes, finding the way home and practising receive different advice. The speaker can refer back to completed practice or games through their existing relationship record. A listener never reads the child’s record. No lesson, play session or commitment is granted. These brief exchanges retain their original two beats. The topic and depth switches gate the change. Voice gates curiosity and memory gates experience references.

Gen-11 conversation 5646 recorded “Is it better to look for berries together?” and “I’d rather have company.” In 5731, “What if I get it wrong?” drew “Try it a different way.” The same answer recurred in 5867. The short format and shared pool of advice remain visible.

Gen-3 conversation 4223 includes a child referring back to completed practice with this particular adult.

> Milo “Hello, Hal.”
>
> Milo “Should I practise more, like we did?”
>
> Hal “I’d practise a little at a time.”

The same question occurred with Pavel and Viktor in 3325. The existing favour line “I owe you one, Viktor.” appeared between the question and its answer “You could watch first, then try.” Other social speech can still interrupt the flow. The childhood reference uses a relationship record and is excluded from the 38 linked discussion references below.

### Large sample

Gen-11, conversation 10540, shows how immediate attribution works. The original teller is recorded at receipt. A later speaker need not have the source in sight.

> “I was told about a good day of cutting timber.”
>
> “Who told you that?”
>
> “Yara told me.”
>
> “It might have changed in the telling.”

Conversation 8070 had a physical reason to speak and a reply to the offer of company.

> “I can’t get warm.”
>
> “Would you like company?”
>
> “Stay a little, if you like.”

Conversation 10680 had two people describing closely similar experiences. It shows the limit of adding more exchanges.

> “You know what I like? Gathering food.”
>
> “We’re of a mind about gathering food.”
>
> “How’s it gone for you, then?”
>
> “The first time I managed it, I was proud of myself.”
>
> “I remember the first time I managed it.”

The last speaker remembers a personal first success too. That still sounds repetitive. The Large sample has only 13 semantic discussions and two days of observation. It does not establish the rate of long conversations or returns.

## Ordinary results

[Complete matched results](CONVERSATIONS_383_DATA.md) include per-seed results, common lines, world health and the separate Large comparison.

### Staying with one question

Gen-8 conversation 8572, complete. Speaker 5793 answered two different questions about a warning. The age describes the original sighting. It cannot establish that the hazard is still there.

> 5793 “I saw danger west of here.”
>
> 995 “How can you be sure?”
>
> 5793 “That’s what I saw, anyway.”
>
> 995 “Was that long ago?”
>
> 5793 “Less than half a day ago.”

In conversation 13229 a question about what someone remembered most about a task drew the answer “I like working stone.” The fallback still fails to explain what was memorable.

### Earlier conversations and later outcomes

In gen-10, Ines and Nell had conversation 25677. The repeated noun makes this awkward even though the subject stays consistent.

> Ines “You know what I like? Tending crops.”
>
> Nell “How have you found tending crops?”
>
> Ines “I like tending crops.”
>
> Nell “We could talk about tending crops all day.”

In 30380, Nell referred back to tick 55492 at tick 63672, over three days later. Ines used her current work stance.

> Nell “You liked tending crops. Do you still?”
>
> Ines “It’s different now. I could use a spell away from tending crops.”

In gen-8, Juno told Odette “I’d like a place of my own.” That was the entire conversation 4728 at tick 8409. In 12506, at tick 26805, the same speaker volunteered the outcome after goal fulfilment.

> Juno “Remember how I wanted a place of my own? It happened.”
>
> Odette “You got your wish!”

In gen-4, Wen told Theo “I quite like tending crops.” in conversation 27602 at tick 59111. A personal success at tick 60110 supplied new evidence. At tick 66148 in 31501 the discussion resumed.

> Wen “Remember our talk about tending crops? I still think about that harvest.”
>
> Theo “I’d happily do more of it.”

The link verifies the earlier disclosure. It does not establish that speaking caused the later success. Some updates received no reply, including Leo’s account of making tools in gen-8 conversation 13971.

### Two memories in one encounter

In gen-1, Tessa told Gus “Some day I’d like a place of my own.” in 44219. Both spoke favourably of tending crops in 45999. Conversation 51095 contains two separately verified references. Tessa volunteered her changed view and Gus raised the older hope.

> Tessa “Remember our talk about tending crops? I’ve changed my mind. Enough tending crops for me for a while.”
>
> Gus “I’ve taken to tending crops.”
>
> Tessa “Perhaps you’re right.”
>
> Gus “Do you still want a place of your own?”
>
> Tessa “I haven’t given up on a place of my own.”

The third line is generic. It does not change Tessa’s learned preference. Across the 171 answers tagged as requests for an example, 23 were exactly “I’d happily do more of it.” That is a preference restatement. Counting questions answered overstates the number of informative explanations.

### Checks

368 tests passed across 33 files in 68.47 seconds with five workers. This included the 382 continuation, current golden, lab removal, save and staged dialogue tests. TypeScript diagnostics and the production Vite build passed. Vite warned about bundle size. The full pre-merge suite was outside this focused run. Owner acceptance remains open.

### What changed across the ten normal worlds

* Across all 10,229 bubbles the top ten lines accounted for 13.72%, down from 56.80%. Exact repeats to the same listener fell from 37.49 to 12.01 per 100 bubbles. Both measures improved against each control in every world. The most common line occurred 169 times. The mean length of all chats with speech rose only from 2.66 to 2.77 bubbles. Four or more bubbles appeared in 16.58% versus 14.91%. The child pass chiefly improved wording. Its structured turn events, daily outcomes and activity samples matched the recall pilot on all eleven seeds.
* The 926 threads with semantic speech are a subset of 3,698 accepted chats. Mean lines rose to 3.31 from a paired baseline of 2.95. Every seed had more non-closing lines per thread than either baseline. Four or more non-closing lines on one subject went from zero to 22.89% of threads. This counts subject keys, so it does not establish that all four lines add information. One-line encounters persisted at 16.31%.
* Adjacent questions answered on the same subject rose from 108 to 345. The second speaker raised ten returns. Across both speakers, 25 returns received an answer and 13 updates were volunteered. The 38 references occurred in 37 of 926 threads. All 38 matched an earlier exchange, 35 at least a day later. Nine worlds saw a link and seven saw a volunteered update. Only four updates cited a new personal appraisal. Seed 5 had neither kind of link. Answered questions about hopes fell from a mean of 11 to nine. Work follow-ups rose from one to eleven.
* The ten most frequent reply wordings fell from 31.49% to 17.13%. Masking work words narrowed the difference to 34.87% versus 31.91%. Much of the surface variety comes from naming different tasks. The ten most common sequences of conversational actions still account for 52.16% of threads. Directed pair verbatim repeats fell from 20.5 to four, while adjacent repeated subject keys rose from 12.5 to 15, including legitimate callbacks.
* Interruptions rose from 11 to 19 across the ten worlds. Conversation occupied 12.47% of sampled time versus 12.36%. Sampled work rose from 20.36% to 20.60%. Sleep was within 0.01 percentage points. Mean hunger, thirst and energy reserves all fell slightly. All ten passed conservation and save round trips. No deaths occurred in 383. These are descriptive differences in diverging worlds.
* Mean save size rose from 6.71 to 6.75 MiB. The memory timer, including wording and delivery, recorded 194 ms across ten worlds versus 231 ms. Mean end-of-run worker heap was 159 versus 165 MiB. This snapshot includes the diagnostic event log and garbage awaiting collection. It cannot isolate retained memory. Throughput under differing background loads cannot support a speedup claim.

### Goal alert investigation

The recall pilot recorded one alert in gen-8. Its raw output remains available. The original instrument compared a reported goal to the speaker’s **current** goal, even when reporting a completed ambition. The replay diagnostic separately validates fresh hopes and requires a completion after the relevant conversation and no later than the update for past hopes. The diagnostic replay used the same simulation code as the recall pilot. All three volunteered housing outcomes were checked again.

|World and speaker|Disclosure tick|Completion tick|Update tick|Current goal at update|
|---|---:|---:|---:|---|
|8 Juno|8409|8923|26805|respected|
|8 Emre|20174|25318|28712|home|
|10 Nell|7777|12648|17774|home|

Juno had moved on to a new goal. The old home goal was in her own completed history. This explains the original alert. The replay recorded zero alerts for seeds 1, 8 and 10. All three reproduced the pilot events exactly. Only diagnostic timings, heap and the corrected alert differed. The evidence covers the monitored conditions only.
