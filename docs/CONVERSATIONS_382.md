# Conversations and oral history · rules 382

30 December 2026. Local branch `codex/conversations-382`, based on main `79bd26b7` (376). Ryan requested the programme directly. The intervening ranges belong to other work. In particular the separate personality stage 2 branch was left untouched. This branch uses the traits, mood, relationships, appraisal and taste records available on 376. Integration will need a deliberate reconciliation of version tables, continuation references and current goldens with any branches landed in the meantime.

[Development findings](CONVERSATIONS_382_REVIEW.md) · [Measurements](CONVERSATIONS_382_DATA.md) · [Five lives and review](CONVERSATIONS_382_LIVES.md)

## Where to look

Start a new world. Select a person, open the full character view and expand People and relationships under More details. A current thread shows its turn and action. Recent conversations and stories appears once there is something to show. The newest encounter comes first, with its lines in speaking order. A return gives the previous tick, a place report gives object, observation tick, source and depth, and an oral account shows the origin and last teller. “Remembered” is acquisition. A repeat by that listener is stronger evidence of adoption. The viewer can see both sides. An actor cannot search the inspector.

For a short example, run the development server and open `/?people=28&seed=rv-fork`. Follow Ivy or Abel from the first morning. In a headless run a report about fishing led to a listener recognising the place independently. This seed also exercises a sighting dated before tick zero.

## Ownership and limits

|Part|Owner and inputs|Effect and boundary|
|---|---|---|
|topics|conversation_topics, social_memory, rules_327, provision, existing meal recall|Offers supported by the speaker’s conditions, observations, hopes, relationships, help receipts, work appraisals or explicitly imaginary ideas. Recent subjects are discounted. Existing meal recall and specific child invitations retain their own paths.|
|turns|social.advance and conversation_turns|After acceptance, the usual pair of converse activities owns the clock. Participants alternate at 32 tick intervals, up to six lines with at most one subject change. Silence, a passing remark, refusal, loss of interest, a closing or interruption can end it earlier. Normal closing news and the activity release still run.|
|memory|conversation_memory, options_social|At most 12 discussions, a partner and subject owner, latest act, reason, open flag and prior tick. Age limit 2 to 18 days. Importance, repetition and recency affect replacement. A listener can raise an unfinished matter after a third of a day. The other person answers from their present condition. The same gift can be remembered again. No dialogue constructs a commitment.|
|voice|conversation_topics, conversation_turns, conversation_lines|Curiosity, caution, sociability, diligence, generosity, age, mood, kinship, trust, grievance and actual learned pulls affect selection, willingness to disclose, questions, reactions or length. Standing approach scores still own initiation. The extra nudge is small, requires an unfinished discussion and is absent in crisis. Hearing praise cannot write a work taste.|
|reports|news.pickNews, tellBelief, transmission.observeOffer, reputation|The speaker must have a place belief. The new route excludes reports two days old, returns to the origin or immediate source, and a fourth hop. Newer contrary sight can prompt a spoken correction. Trust and caution can limit uptake or relay. Existing food, shore, stock, direct evidence and refusal rules own the update. Reputation has its own short-lived, deduplicated deed records.|
|stories|oral_history, evening_fire, child_talk_316 and social|An eligible witness can tell a remembered escape, wedding, birth, death, help, work or rescue account. A teller can instead make up a saying, self-nickname or fancy. The existing evening sitting selects one story for its audience in contact. No village registry teaches it. Children can ask for a story and anyone can repeat a retained one.|

The turn record separates subject, owner, reason, stance, act, response and delivery result. Language is composed only at a speech opportunity. The original speech bubble is used. Neither the view nor an English parser drives outcomes. The simulation uses existing hash-based choices without advancing the random stream for word selection. The hook timer is optional, has no decision input and is absent from saves. Diagnostics run headlessly.

Contact uses the existing same-space, reach and sensory checks plus actual activities, survival reserves, sleep, life and perceived threats. Work, courtship, gifts, explicit help, promises, quarrels, coaching, death notices, care and family time retain their existing owners. The ordinary relationship calculation runs once at completion. Passing, declined and very recent repeat exchanges suppress the normal affinity, familiarity and trust increment. Social need and elapsed time still count. A person can simply have company.

A personal record holds up to eight tales. Accounts last 60 days, other forms 24 days. Telling renews the teller’s record. A repeated incoming root adds no authority. A tale carries origin, latest teller, event and retention dates, depth, version, confidence and use count. Depth stops at 15. Low-confidence later transmissions can lose a detail, and curious listeners may add an explicitly imaginary ending. Different renderings can prompt a challenge. Fiction carries zero factual confidence and cannot update beliefs, reputation, physics or a canonical name. A local practice here means repeated voluntary use of a story or expression. The existing public occasion calendar is separate. No new ritual scheduler, religion or shared belief table was added.

The inhabitant-mode inspector suppresses the added history. The other bounded record is a viewer history of ten recent lines per person, independent of discussion retention. Only the memory arm uses this history to choose fresh phrasing or penalise recent topics. The ordinary recent-contact reward check still applies when that arm is removed. Old records expire on read and are pruned on update. The caps apply even if nobody talks again. Both save formats carry the optional fields, checked on load and included in the world hash. Founding observations can predate tick zero. Conversation and reception times cannot.

## Lab and reproduction

Use `rich-no-chat-all` for the 376 behaviour at the current version. Use `rich-no-chat-topics`, `rich-no-chat-turns`, `rich-no-chat-memory`, `rich-no-chat-voice`, `rich-no-chat-reports` or `rich-no-chat-stories` for individual removals. For a subset use e.g. `rich-chat-only-topics+turns+memory`. The lab installs and restores controls per arm. Use fresh worlds when changing arms. A saved thread can already contain an utterance and its effects.

Topics, reports and stories are independent sources. The others need an utterance to modify. Discussion returns require topics and memory. Place beliefs and oral accounts have their own retention. Removing reports leaves the pre-existing exchange of information. Removing stories restores the prior evening-fire implementation. Either reports or stories suppresses the old chronicle shortcut in reputation. All-off leaves historical mechanics in place. These switches isolate additions and do not strip existing personality, speech, memories, work or news from the game.

From this worktree with dependencies present, use a fresh lab output directory under the project. The following is one example for seed 8. The study writes JSON to stdout and progress to stderr. Use UTF-8 without a BOM for JSON.

```powershell
$d = (Resolve-Path ../../labs/chat-20261230).Path
node_modules/.bin/esbuild.cmd scripts/chat_study.ts --bundle --platform=node --outfile=../../labs/chat-20261230/study-replay.cjs
node "$d/study-replay.cjs" 8 0 all
node "$d/study-replay.cjs" 8 0 off
node "$d/study-replay.cjs" 8 1 off
node scripts/chat_report.mjs $d contact paired
node scripts/chat_trace.mjs $d contact 8 969
node scripts/chat_trace.mjs $d contact 7 834 849 850 854
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vitest/vitest.mjs run tests/conversations_382.test.ts tests/evening_fire.test.ts tests/rules_version.test.ts tests/v376_continuation.test.ts tests/golden.test.ts
```

The report reads `contact-I-0.json`, `paired-I-0.json` and `base-I-1.json` for seeds 1–11, plus contact 12–14. The original nudge data used the 376 product before implementation with a smaller observer. For a new reproduction use the off arm with nudge 1. The matched pair uses the same seed and arrivals. No behavioural threshold was selected from these results.

## Reading the evidence

Normal seeds gen-1 through gen-10 begin with 28 people and arrivals enabled. Seed 1 runs 45 days, the rest 30. Results pool all observed days. Seed 11 starts with 100 for two days. Seeds 12–14 start with six each, no arrivals and a 300-day horizon, with early exit at extinction. These small cohorts test longevity under different conditions. One year is 12 days.

Approach counts include unavailable contacts, while attempts by founder count accepted and declined only. A failed contact or an interrupted ordinary exchange gives the initiator a 120-tick cooldown for that partner. A failed walk never reaches it. End counts include chats already in progress and exclude unfinished chats at the horizon. Conversation length uses ticks from start through release. Turn lengths cover the new semantic path alone. The old child, meal and closing-news lines also contribute to total emitted chat lines. A common key on turn two establishes subject continuity only. No news or story effect does not exclude companionship, relationship or other consequences. Affinity is a sum over recorded directed relationships, sensitive to population. Founder traits are split descriptively at 0.5, without age or exposure adjustment.

Daily reserves are weighted by living person-days, higher meaning more satisfied. Stock sums source amounts across kinds. Work covers the listed gathering, construction, crafting, farming, hauling, water, repair and animal activities in the report script. Activity occupancy and latest observed statuses of requests with commitments are sampled every 24 ticks and can miss short cases. End heap includes the entire diagnostic trace and depends on garbage collection. Save size is uncompressed format 4. Throughput includes observation and competing jobs on this computer. Short interleaved timings below isolate simulation without the observer. No frames-per-second claim follows from headless timing.

The oral table deduplicates a single fireside telling across listeners. Later born counts listener deliveries where birth followed the root date and birth data remained available. After death uses recorded death times. Repeats count extra uses of an identical root by the same teller. A root absent at the end can still have underlying evidence from which it could be recalled. The monitored provenance checks cover present contact, subject ownership, sighting time, goal and missing relays on new turns. They do not prove exhaustive absence of impossible knowledge.

## Boundaries for further work

Questions and replies are finite authored acts. The system cannot conduct open-ended reasoning, reconstruct a full biography, infer jealousy from mere proximity or claim a meal is a favourite without supporting evidence. Childhood recollection requires retained evidence. Specialised child play and teaching retain their own vocabulary. There is no automatic propagation of private aspirations or illnesses. Misremembering is limited to dropped detail, stale beliefs and interpretive variants. Social practices are repeated utterances and tellings, without new action customs. Individual reports are capped and can vanish. To add a subject, supply actor evidence, a semantic key and reply, a validation rule and an interruption and provenance test before adding wording.

## What the tests and observations support

All six additions are connected on this branch, passed focused tests and await owner acceptance. The observations below are descriptive. None of the six has an isolated causal benefit estimate. The removals are experimental controls, and only the complete system and baseline were compared over whole populations.

|Part|Staged evidence|Ordinary evidence|Limit|
|---|---|---|---|
|Topics|Private hope excluded, gift and work evidence checked|21 families across 878 threads, work led with 305 subjects|Median founder raised zero families on this path. Other exchanges include existing child and meal paths.|
|Turns|Time, availability, interruption, switching, release and reward checks|734 replies on the same subject, 215 changes, 35 threads redirected by the second speaker|Mean 2.94 lines. Only 32 reached six. A matching key cannot grade the quality of the answer.|
|Memory|Return to a concern, closing the question, eviction, reload|11 returns in six worlds, all traced to a prior matching turn. 161 active open records at the ends|Sparse uptake. Records can expire without a return. The history does not record everything a person said.|
|Voice|Different response to a child, relationship and learned interest checks|More curious founders asked 6.69 questions per 100 lines against 3.84. More sociable founders made 11.66 approaches reaching a decision against 8.92|Age, time at risk and repeated family contacts confound both comparisons. Stock phrases remain common.|
|Reports|Independent observation, contradiction, correction, circular receipt and an uninformed bystander|79 learned, 14 independent sightings and 13 already held. Eleven openings used relayed knowledge|No spoken correction and no activity satisfying the full attribution test in the final ten. Behavioural benefit remains unproven.|
|Stories|Different versions, death, later birth, expiry, adoption and fire contact|189 retellings across all ten worlds including 22 sayings and six names. 32 spoken roots absent at the end|These are uses, not counts of separately established customs. The first ten showed no telling after the origin died. Only one of three long cohorts did.|

### From witness to later listener

On gen-1, Una’s experience at tick 947 reached Finn by the fire at 3683. Finn passed it to Thea at 87780. Dax was born at 93497. At 103279 Thea told Dax “Another thing. The old tale is about a good day of gathering food. I picture it under a red moon.” Dax retained it. The red moon was an interpretation. No moon or weather state changed.

On closed gen-12, Dov’s record dates to Rosa’s birth, tick 53117. Dov told Ana at 58941. Ana told Lia at 139848. Lia told Sofia at 175456. Sofia told Rosa herself at 247500. Rosa told Ana at 303730. By then Ana had lost her earlier copy and took the newer telling. An earlier version included “Imagine the hills listening in.” Eli was born at 479117. At 665374 Ana told Eli “The old tale is about the birth of Rosa. In my telling, even the birds fall quiet.” Eli retained it, then recognised it at 680008. This is one repeatedly circulated account, with no independent corroboration. On closed gen-13 Ana, a different person born at 207137, heard an account from tick 129743 at 238819 and repeated it at 274551. Her listener already knew it.

### Costs and adverse outcomes

The enabled worlds spent 12.30% of sampled time conversing against 12.08% for the baseline mean. Sampled work was 20.48% against 20.42%. Thirst reserve was 0.81 lower, energy 0.13 lower and hunger reserve 0.18 higher. End population totalled 509 against 514.5. The enabled death was Kaia, gen-5, old age at 61097. Seven chats were interrupted and 59 approaches failed preflight. The fast retry count fell to zero. The off arm recorded 33327 activity interruptions against 33845 enabled. The nudge observer lacked this field, death detail, stock, commitment sampling and affinity totals. Dashes denote unavailable measurements. These small changes and the two-day Large sample cannot rule out displacement or establish a health improvement.

The paired off arm matched the pre-change 376 daily populations and need totals and sampled activity counts for the ten normal worlds. The automated 700-tick comparison also checks the normalised state and random stream. A full 30-day byte comparison with 376 was not performed.

Short timing runs used 240-tick rotating chunks, without diagnostic hooks, in one process per seed. Rates pool ticks divided by elapsed stepping time within each arm. These are short runs with world divergence and machine load. The long table includes different observer costs and levels of concurrency.

|Sample|Off ticks/s|Nudge|Mean|Enabled|Change|Compact bytes off / nudge / on|
|---|---:|---:|---:|---:|---:|---|
|Normal 1–3, three days each|435.96|421.79|428.87|408.88|−4.66%|1860555 / 1884001 / 1883090|
|Large 11, one day|112.10|109.30|110.70|104.38|−5.71%|5168503 / 5197150 / 5191284|

All 12 compact saves round-tripped exactly. All 11 enabled and 11 off study worlds passed conservation and save checks, as did the three closed cohorts. The final diagnostic checks found no flagged contact or provenance violation. A personal history can retain ten lines even after a discussion expires. Observer heap is too noisy to estimate the live memory cost of this feature in isolation.

### Verification commands

The regression selection passed 356 tests in 31 files in 76.74 seconds. TypeScript passed. Vite built with a chunk-size warning. The 376 pin remained unchanged. The current golden changed only its rules number. The full pre-merge suite remains outstanding. In Edge the live page showed speech and the inspector. The fixed-tick page at /scripts/browser/chat_382.html showed the real history section for Ivy and Abel in speaking order with subject evidence. The final check used accessibility text after screenshot capture timed out. Graphical performance was not benchmarked.

~~~powershell
node node_modules/typescript/bin/tsc --noEmit --diagnostics
node node_modules/vitest/vitest.mjs run --maxWorkers=5 agent_docs.test background_save.test child_conversations_316 childhood.test conversations_382 determinism.test empty_news_observer family_news_352 hard_news_363 known_people_373 lab_from_save meal_danger promise_knowledge remembered_meal_353 reputation.test rules_327.test rules_328.test save.test social_ social.test traditions.test witness_sight rules_version.test v376_continuation golden.test evening_fire.test connected_history
node node_modules/vite/bin/vite.js build --outDir ../../labs/chat-20261230/contact-build
node_modules/.bin/esbuild.cmd scripts/chat_speed.ts --bundle --platform=node --outfile=../../labs/chat-20261230/speed.cjs
foreach ($i in 1,2,3,11) { node "$d/speed.cjs" $i }
~~~
