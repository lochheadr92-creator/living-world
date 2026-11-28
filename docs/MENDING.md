# Mending a worn object (rules 294; remembered menders, rules 295)

Source: `src/sim/mending.ts`. Called from `options_social.ts` (`optMend`), `social.ts` (the ask, the answer, the hand-back), `act_production.ts` (`tool_work`), `options_work.ts` (`optCommitments`), `decision.ts` and `app/save.ts`. Ryan's queue of 20, item 9, started 29 November 2026. Lab arm: `rich-no-mending`.

**Not measured.** How often this happens in an ordinary seeded world is not measured: long measurement runs are on hold on Ryan's word. Everything below is the code and the staged checks in `tests/mending.test.ts`. A staged complete chain does not show ordinary uptake.

One observation, which is not a measurement: the rules 294 continuation pin (an ordinary Normal gen-2 world with arrivals, run 20 days to tick 48,000) holds no mended tool, no tool with a mender and no mend memory, and its plain counts equal the rules 293 pin's. In that one world nobody took a tool to a mender in 20 days. The likely reasons, unconfirmed: starting tools record no maker, a made tool's maker is usually of the same household, a person with wood in hand mends their own tool from 52 wear, and the third way of knowing a mender needs them in sight at craft work at the moment of deciding. Rules 295 (the last part of this file) added a memory of who was seen at craft work and looked at that world again: no tool in it was worn past 42 in 20 days, so nobody had cause to go.

## What stood before

Tools already had identity: a `Tool` record with an id, kind, tier, wear from 0 to 100, owning household, holder, loan and maker (`types.ts`, `toolreg.ts`, `tools.ts`). A person mended their own tool where they stood with one handle or one piece of wood from their own pack (`production.ts optToolMaintenance`, offered from 52 wear; `act_production.ts tool_work`). The rule asked for no skill. A jar could not be mended at all. A person with no wood in hand could only fetch some. Nobody took a tool to anybody else, and a mended tool carried no trace of it.

## What rules 294 adds

The inhabitant's new action: carry a worn tool to somebody else and ask them to mend it. The existing systems that gain a use: tool identity (the same record goes out and comes back, marked), tool loans and the promise to return (the custody), the request talk and the seek visit (the trip and the ask), `tool_work` (the mender's time), the kindness note (thanks owed for the mender's material), the late-loan memory (a reason to refuse) and the Repairer practice of the occupation record (the mender's work counts as repair work).

1. **Who sets out.** A person holding a tool of their own household worn to 60 or more, of a kind that can be mended (axe, pick, hoe, basket, hammer, saw, jar, spear), which the old self-mend cannot serve: it is a jar, or they have no handle or wood in hand. Not in the dark, not in a critical need or danger, not a child.
2. **Whom they go to.** Only people they know of themselves, in this order: the tool's recorded maker if they have met them; somebody whose last mend for them held; somebody in sight at the right kind of work (craft, carpentry or smithing, or kiln work for a jar). Always another household. Nobody's skill, pack or occupation is read to choose. A mender who failed them, brought the tool back untouched, or refused over a debt or want of skill is left alone for seven days; a refusal for want of material for one day; a refusal for the dark, a pressing need or full hands for a quarter of a day.
3. **The trip.** A mender in sight is walked up to and asked (the ordinary request talk, request kind `mend`). A mender out of sight is walked to with the tool, to where the person believes them to be (the ordinary seek visit), and asked on arrival.
4. **The answer.** The mender refuses with a reason that is logged, told in the feed and remembered by the asker:
   - `not_able`: they cannot mend that kind. An iron tool needs the forging technique. Otherwise a mender is the tool's maker, or has practised as Potter (jar) or Toolsmith, Craftworker or Repairer (other tools), or has craft skill (kiln skill for a jar) of 1.0 or more.
   - `unpaid_debt`: somebody of the asker's household kept a borrowed tool of the mender's past its day (`loan_history.ts`), or thanks for an earlier mend done with the mender's own material are two days old and not brought.
   - `too_late`: it is dark (light under 0.5, the "after dark" line bedtime uses).
   - `own_need`: the mender is in a critical need (hunger, thirst, energy or warmth).
   - `no_material`: neither of them has the unit of material: a handle or wood, or clay for a jar.
   - `no_room`: the mender cannot carry the tool or the material.
5. **Custody.** When the mender says yes, that exact tool changes hands as an ordinary loan with the tool's holder as lender and the mender as borrower, due in one day, with the mender's ordinary promise to return it. The loan carries no household store, so the tool stays in the mender's hands. While there it is not the mender's to work with, it cannot be put away or handed to anyone but its lender, and the old self-mend leaves it alone. Death follows the loan rules already there.
6. **Cost.** One unit of material and the mender's time (the handle, wood or clay work figure divided by the mender's skill). If the asker carries the material it changes hands with the tool and is spent at the mend. Otherwise the mender's own unit is spent. Nothing is created: the ledger shows one transfer and one consumption.
7. **Failure.** One keyed draw per mend (world seed, tool, mender, the tick the tool was taken in) against the mender's skill: the chance the mend does not hold is 0.35 at skill 0.8 and below, falling to 0.05 at skill 1.8. The shared random stream is not touched. A mend that holds takes 55 (handle), 32 (wood) or 45 (clay) off the wear. One that does not hold spends the material and takes 5 off.
8. **The mark.** A mend that holds writes `Tool.mended = { by, at, times }`. It is saved, validated on load and shown in the inspector as "mended by Lena".
9. **The return.** The mender carries the same tool back (the ordinary return of a loan) once the work is done, or near the end of the day if it was never done. An unused unit the asker brought goes back with it.
10. **What is remembered.** The asker keeps `Relation.mend` about the mender: held, failed, undone or refused with its reason. Trust moves with it. It changes whom they go to next (point 2). When the mend held and the material was the mender's, the asker owes thanks through the existing kindness note (reason `mend`): from two days on they can bring spare food, and until they do that mender refuses their household's next tool.

## What a viewer sees

"Bo took a worn axe to Lena to mend." Then either "Lena would not mend Bo's axe: it is too dark to work now; come back in the morning." or "Lena took in Bo's axe to mend, and will use wood of their own." Lena sits and works on it. "Lena mended Bo's axe and brought it back (46% worn)." or "Lena brought back Bo's axe: the mend did not hold, and the wood was spent." Bo's axe reads "axe, mended by Lena" in the inspector. While Lena has it, her inspector reads "taken in to mend for Bo, with my own wood".

## Saved state

- `Tool.mended?: { by: number; at: number; times: number }`: the mark.
- `Tool.mending?: { mat; from: 'owner' | 'mender'; at; result?: 'held' | 'failed' }`: present only while a mender has the tool. It rides on `Tool.loan`.
- `Relation.mend?: { at; outcome: 'held' | 'failed' | 'undone' | 'refused'; why? }`.
- `Kindness.reason` gains `'mend'`.

`validateMending` (called from `deserializeWorld`) refuses any of these in a world that is not rich at rules 294 or later, a mark with a bad id, tick or count, a custody with no loan under it or with a household store, and a memory with an unknown outcome or reason. `validateKindness` accepts `'mend'` only from 294. All of it is in the world hash; a world without these fields hashes as it did.

## Defaults Ryan can change

All in `mending.ts`: seek at 60 wear (`MEND_SEEK_WEAR`), mender skill 1.0 (`MEND_SKILL`), one day to do the work (`MEND_TERM`), clay 45 off and 60 work for a jar (`JAR_MEND`), 5 off for a failed mend (`MEND_FAILED_RESTORE`), the failure curve (`mendFailChance`), seven days away from a mender who failed (`MEND_AVOID`), thanks overdue at two days (`MEND_THANKS_DUE`), and the pull of the errand (`mendScore`: 30 plus 0.4 per point of wear over 60, less the walk).

## Choices made while building, and limits

- Custody is a loan in place of a new mechanism. One effect: a mender who brings the tool back after its due tick is remembered as a late returner by the lender, as any borrower is.
- Thanks are owed only when the mend held and the material was the mender's. A failed mend leaves no debt: the mender lost the material and the asker lost trust in them. A person already holding one outstanding thank-you records no second one (the existing kindness rule).
- The customer leads of `customers.ts` are not extended. They are keyed to a material and a request for it, and a mend is neither. The return to a mender is carried by `Relation.mend` instead.
- The mender does not weigh liking or willingness. The reasons above are the only refusals.
- A housemate is never the mender, and the tool's holder does not wait beside the mender: the mender brings it back.
- The person who set out does not check that the mender is still alive beyond their own knowledge of a death.

## Staged checks (`tests/mending.test.ts`, 14 tests)

Each scene sets two or three people down, wears a tool by hand, and picks which offered option is taken; the fixture also picks a world seed under which the draw holds or does not. The options, the talk, the walk, the work, the hand-overs, the ledger and the save are the real code. Covered: an axe mended with the mender's wood and returned with the same id, lower wear and the mark, ledger and tool records sound, save and load equal mid-custody and after, and a loaded copy continuing in step; a jar mended with clay the asker brought; a tool brought back untouched with the clay; a failed mend and the next choice going to a different mender; the maker preferred before any failure; the refusals `no_material`, `unpaid_debt`, `own_need`, `not_able` and `too_late` through the real talk; unpaid thanks becoming a refusal; a mender out of sight walked to; a mender dying with the tool; rules 293, an authored world and the lab arm showing none of it; and a save below 294 carrying a mark being refused.

## Rules 295: remembered menders

Source: `src/sim/mending.ts` (`noteCraftSeen`, `knownMenders`, `validateMending`), called from `perception.ts`. Ryan, 29 November 2026: build it, after the rules 294 pin world showed no mends. Lab arm: `rich-no-remembered-menders`. Tests: `tests/remembered_menders.test.ts`.

**Not measured.** How often anybody uses this in an ordinary seeded world is not measured. What the pin world shows is an observation and is set out under "What the pin world shows" below: it shows the memory being formed and no tool worn enough for anybody to need a mender.

### What it adds

The inhabitant's new capability: remembering who does craft work. The existing systems that gain a use: perception's report of visible work (`SeenEntity.work`, written since the trade rules and read until now only at the moment of the sight), the relation record, the whereabouts note and the remembered home (where the walk goes), and the rules 294 trip, ask, answer and refusal memory.

1. **Remembering.** When a person sees somebody they already know, of another household and not a child, visibly at craft, carpentry, smith or kiln work, they keep `Relation.craftSeen = { at, work }` on their relation to that person. It is written by the perception pass that already runs, on the sight it already takes, indoors and out. The test of "at craft work" is the one rules 294 uses for "in sight at craft work": the `work` field of the sight.
2. **Bounds.** One note per known person. A later sight at such work replaces it. It is acted on for 20 days (`CRAFT_MEMORY`). A note past its time is dropped at the next sight of that person when they are not at such work. No relation is created by the sight, so a stranger at work is not remembered. The cost per sight is one check of the `work` field and one lookup of the relation.
3. **Using it.** The order of menders a person would go to becomes: the maker if met; somebody whose last mend for them held; somebody in sight at the right kind of work; somebody remembered at the right kind of work (kiln work for a jar; craft, carpentry or smith work for anything else), nearest first by where the person believes them to be (`whereIs`: in sight, last seen within 900 ticks, their remembered home, or last seen long ago). Passed over: anybody the rules 294 memory keeps them from (a failed mend, a tool brought back untouched, a refusal), anybody they are avoiding after a quarrel, anybody they know to be dead, a housemate, somebody whose whereabouts they have no idea of, and somebody they walked to within the last 600 ticks and did not find.
4. **The trip and the ask.** Unchanged from rules 294. A remembered mender in sight is walked up to and asked. One out of sight is walked to with the tool by the seek visit and asked on arrival. The reason shown is "I have seen them at that kind of work".

Nothing is drawn from the shared random stream or from a key.

### Saved state

`Relation.craftSeen?: { at: number; work: 'craft' | 'carpentry' | 'smith' | 'kiln' }`. `validateMending` refuses it in a world that is not rich at rules 295 or later, with a tick that is not a whole number from 0 to the world's tick, with any other kind of work or any extra field, or on a relation to an id that is not a person of the world. It is in the world hash (`CraftSeen...`); a world without it hashes as it did.

### Left out

- Hearing that somebody mends (told at the hall or in news) is not built. The news a person passes on is a story record with its own kinds, save shape and validation (`reputation.ts`), and a "who mends" story would be a new kind there. That is not a small extension, so it waits for Ryan's word.
- A stranger seen at craft work is not remembered. In the pin world 90 of 1,275 sampled sights of somebody of another household at such work were of a stranger.
- Only the latest kind of work is kept per person, so somebody last seen at the kiln is not remembered for the craft work seen before it.
- The walk goes to where the person believes the mender to be. If the mender has moved, the walk ends with "was not where I expected", the whereabouts note is dropped and that mender is passed over for 600 ticks (the seek rules that already stood).

### What the pin world shows (an observation, not a measurement)

The rules 295 continuation pin world (Normal gen-2 with arrivals, 20 days, 42 alive in 18 households at the end) was run twice with a read-only sampler every 100 ticks (`C:\dev\lw_labs\menders295\probe295.json`; the sampler changes nothing and both runs agree).

- The memory forms: 588 craft memories at day 20 (361 craft, 121 kiln, 106 carpentry), held by 40 people.
- Nobody needed a mender. No mendable tool reached 52 wear in 20 days. The most worn tool in the world stood at 42 at day 20 (10 at day 3, 30 at day 10). Of 52 mendable tools, 34 never passed 10 wear and 5 passed 30. No owner was ever in the state that sends a person to a mender (a tool at 60 or more that the old self-mend cannot serve): 0 of 480 samples. So the pin holds no mended tool, no tool with a mender and no mend memory, as at rules 294.
- 46 of the 52 tools record a maker; 1 of those makers is of another household than the tool's owner.
- An adult holding a mendable tool of their own household (not a jar) had wood or a handle in the pack in 4,702 of 7,847 samples (60%).

A short staged probe (`C:\dev\lw_labs\menders295\staged_probe.txt`; two people on the bare test stage, no ordinary world) of what an owner is offered:

- Axe at 61, no wood, remembered mender 4 tiles away and in sight: the ask is the top offer (28.7; "Look for timber" 25.9).
- Axe at 61, no wood, remembered mender 34 tiles away: the walk scores 7.1 and "Look for timber" 16.0. At 80 wear the walk scores 14.7.
- Axe at 53, 58, 65 and 80 with one wood in the pack: the old self-mend is offered at 13.2, 15.9, 19.8 and 28.0 and the errand to a mender is not offered at all, whatever the wear.
- Axe at 57, no wood: no errand (below 60); the wood to mend it with is wanted.

### What stands between this and ordinary use (for Ryan; none of it changed here)

1. **Wear is slow against the 60 line.** In the pin world the most worn tool gained about 2 wear a day and stood at 42 on day 20. Options: seek from a lower wear (`MEND_SEEK_WEAR`), or nothing, and expect the first errands after about day 30.
2. **Wood in the pack rules the errand out.** From 52 wear a person with a handle or wood in hand is offered the old self-mend, and while they carry either they are never offered the errand, however worn the tool. 60% of sampled tool holders carried one. Options: let the errand compete with the self-mend for a person of low craft skill, or leave it.
3. **Wood is wanted before the mender is.** From 55 wear a person with no wood wants one piece "to mend my axe" (`options_work.ts`), five points before the errand is offered at 60.
4. **A long walk loses.** The errand's pull is 30 plus 0.4 a point of wear over 60, less the walk (`mendScore`). At 34 tiles it lost to looking for timber on the bare stage. Option: a stronger pull, or a smaller penalty for the walk.
5. **Jars.** A jar has no self-mend, so a jar at 60 always sends its owner out, to somebody remembered at kiln work. Jars wear at 0.02 a tick of use; none passed 52 in the pin world.

### Staged checks (`tests/remembered_menders.test.ts`, 10 tests)

Three people on the test stage; tools worn by hand; people moved by hand between the sight and the errand; the fixture picks which offered option is taken. Perception, the options, the walk, the talk, the hand-over and the save are the real code. Covered: a neighbour seen mending her own hammer is remembered, and later, out of sight and not working, is walked to with an axe worn to 78 by an owner with no wood, found, asked and takes the axe in, with the shared stream untouched by the sight and by the choice; without the sight nobody is walked to; a stranger is not remembered and no relation is made; the memory is acted on at 19 days and not at 21, and is dropped at the next sight; a later sight replaces the note; of two remembered menders the one believed nearer is chosen, and one whose mend failed, who refused, or who was lately not found is passed over; a remembered mender who refuses an iron axe through the real talk is not gone back to; craft work seen does not serve a jar and kiln work does; rules 294, an authored world and the lab arm keep no memory and walk to nobody while rules 294's "in sight at craft work" still works; the memory is saved, loaded, hashed and continued in step, and eight bad or out-of-place notes are refused on load.
