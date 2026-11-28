# Mending a worn object (rules 294)

Source: `src/sim/mending.ts`. Called from `options_social.ts` (`optMend`), `social.ts` (the ask, the answer, the hand-back), `act_production.ts` (`tool_work`), `options_work.ts` (`optCommitments`), `decision.ts` and `app/save.ts`. Ryan's queue of 20, item 9, started 29 November 2026. Lab arm: `rich-no-mending`.

**Not measured.** How often this happens in an ordinary seeded world is not measured: long measurement runs are on hold on Ryan's word. Everything below is the code and the staged checks in `tests/mending.test.ts`. A staged complete chain does not show ordinary uptake.

One observation, which is not a measurement: the rules 294 continuation pin (an ordinary Normal gen-2 world with arrivals, run 20 days to tick 48,000) holds no mended tool, no tool with a mender and no mend memory, and its plain counts equal the rules 293 pin's. In that one world nobody took a tool to a mender in 20 days. The likely reasons, unconfirmed: starting tools record no maker, a made tool's maker is usually of the same household, a person with wood in hand mends their own tool from 52 wear, and the third way of knowing a mender needs them in sight at craft work at the moment of deciding.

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
