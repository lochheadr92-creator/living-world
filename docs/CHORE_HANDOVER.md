# Hand over a chore (rules 296)

Source: `src/sim/chore_handover.ts`. Called from `options_social.ts` (`socialOptions`, the ask), `work_handover.ts` (`proposeHandover` and `answerHandover`, mode `chore`), `livestock.ts` (`livestockOptions`, `livestockMaterials`), `world.ts` (`reviewChores`, the hash), `history.ts` (the inspector lines) and `app/save.ts`. Ryan's queue of 20, item 8, built 29 November 2026. Lab arm: `rich-no-chore-handover`.

**Not measured.** How often this happens across ordinary seeded worlds is not measured: long measurement runs are on hold on Ryan's word. What follows is the code, the staged checks in `tests/chore_handover.test.ts`, and one observation from the one ordinary world that had to be run for the continuation pin. A staged chain and one world do not show ordinary uptake or benefit.

## The question

"Which recurring responsibility could change hands while both people live, and what later choice would demonstrate that it really transferred?"

## What stood before

- `succession.ts`: plans a person left unfinished are taken up by a survivor after a death.
- `work_handover.ts` and `handover_state.ts`: one unfinished plan is offered to a housemate while its owner is laid up or leaving. It is covered, then handed back or reported on. Acceptance can fail.
- `apprentice.ts`: practice beside a master. `responsibilities.ts`: a watch or a fire asked of a neighbour for a day. `care_handback.ts`: childcare returned after recovery.
- `daily_routines.ts`: a small personal preference (at most 3) for an action repeated on separate days. It is a preference, not a duty, and it says nothing about anybody else.

None of these moves a recurring job for good between two living people.

## Which recurring household jobs exist, and who does them

Read from the code, and counted in one ordinary world (Normal gen-2 with arrivals, 20 days, the pin world; `C:\dev\lw_labs\chore296\survey.txt`):

| Job | Where | Who the code says does it | In the one world |
| --- | --- | --- | --- |
| Feed and water for the household's housed animals | `livestock.ts` (`farm_store:` deposits, `mix_feed:`) | any grown member; the comments say "a keeper" but no person is recorded | 5 people on 47 person-days; all 5 did it on 3 days or more; one elder did it on 16 of 20 days |
| Feeding the hearth at home | `hearth.ts` | any grown member, only in cold weather | 8 people on 14 person-days; 2 did it on 3 days or more |
| Fuel for the open fire | `act_build.ts` | anybody; the fire is not a household's | 24 people on 70 person-days |
| The household's field | `act_farm.ts` | any member; four different seasonal steps | planting 54 and harvest 68 person-days, by season |
| Water for the household or crops | `options_work.ts optWaterRun`, wells | any grown member, when a dependant is thirsty or crops grow | 17 people on 45 person-days |
| Hosting a meal, breakfast | `meals.ts`, `breakfast.ts` | whoever is at home with food and company | 17 people on 47 person-days |
| Roof repair | `repair_duty.ts` | a promise for one roof, once | no person on 3 days or more |
| Water kept in the home store | `stored_water.ts` | nobody stocks it as routine; only a carer leaves water for a dependant | none |

No job had a person attached to it. So the record is **new state**, not an extension of something that was there: `Household.chore` says "the animals of this household are kept by person P, handed over by person F".

**The job chosen: keeping the household's animals**, meaning the daily round of stocking their housing (water, hay, grain) and mixing feed there. Reasons:

1. It is the only job that is daily in every season, belongs to one household, and is done at one named place.
2. It already had a per-person trace to use as evidence: the occupation record (`occupation.ts`, role Herder) counts a person's own animal work by day.
3. It is narrow in code: two option sites and one demand. Leaving them out for one person does not strand goods in their pack.
4. An elder with a younger adult housemate and housed animals exists in the ordinary pin world, so the handover can be seen without staging.

Rejected: home water (nobody does it as routine, so there is nothing to hand over), the hearth (seasonal), the open fire (not a household's), the field (four jobs, seasonal), hosting (a social act with many gates of its own), the roof (not recurring).

## What rules 296 does

The inhabitant's new action: an elder asks a younger housemate to take a recurring job over for good, and the younger one answers. The existing systems that gain a use: the work-handover talk (same purpose, same contact rule, a new mode), the occupation record (the elder's evidence), the livestock round (who is offered it), the age bands, relations (trust and liking decide a refusal), death knowledge (the ending), and the household history in the inspector.

1. **Who hands over.** An elder (62 or older, the existing age band) whose own occupation record shows animal work: 6 jobs or more, the last within 2 days, over at least 2 days. They know of housing of their household with at least one of the household's animals living in it. If the household already has a keeper on record, only that keeper can hand the round on.
2. **Whom they ask.** A housemate they can see within ten tiles: a youth or an adult (16 to 61), not plainly hurt or feverish, not somebody who refused them in the last seven days. Both stand within 12 tiles of the home. The one the elder likes best is asked first.
3. **The talk.** The ordinary work-handover conversation (`handover_work`) in mode `chore`. The elder says: "The daily round with the animals is getting heavy for me. Will you take over keeping them, feed and water, for good?" The feed says "Lena asked Kira to take over keeping the animals."
4. **The answer.** The younger one refuses for a reason of their own, in this order: laid up; a critical need (hunger, thirst, energy or warmth); has agreed to leave in a relocation in which the elder stays; trust in the elder below -20, or liking below -20; already covering somebody's undertaking under an accepted work handover. Otherwise they take it on: "I will. The animals are mine to keep from now on."
5. **A refusal** is told in the feed ("Bea would not take on keeping the animals from Ada: I do not trust this request."), and kept by the elder as `Relation.choreAsk` on their relation to that person, who is not asked again for seven days. Another housemate may be asked at once.
6. **For good.** On a yes the household records `{ job: 'animals', keeper, former, at, conversationId }`. There is no return leg and no report. The feed says "Kira took over keeping the animals from Lena."
7. **The former keeper stops.** They are no longer offered "Bring water (hay, grain) to the coop" or "Prepare grain feed at the coop". The options are listed as set aside, with the reason "Kira keeps the animals now; I handed the round to them". They no longer fetch water ahead for the housing.
8. **The keeper takes it up.** They are offered the round as any member was, with 8 added and named: "the animals are mine to keep since Lena handed them to me". Nobody asks them again; they fetch the water and stock the housing on later days because the option ranks for them.
9. **Who else.** A housemate who was not part of the talk was told nothing. They do the round as before, with no added pull. The inspector says so.
10. **Mercy and cover.** The former keeper may still feed or water an animal they believe hungry or thirsty (the existing direct options), and still collects eggs, shears and so on. While they can see the keeper is hurt or feverish, they are offered the round again, marked "covering the round". The record is not changed by that.
11. **Endings.** The keeper leaves the household: the record lapses on the next tick. The keeper dies: it lapses when the former keeper learns of the death (or at once if the former keeper is dead or gone from the household). Until then the former keeper goes on leaving the round alone, because they do not know. The feed says "Keeping the animals of the X household is nobody's in particular again: Kira died." Nothing passes by succession: the next elder with a record of the work may hand it over afresh.

Nothing is drawn. No goods move.

## Defaults changed from the brief

- **Who hands over: old age only.** The brief allowed "laid up or ailing". Being laid up is what the existing offer-and-return handover is for, and it ends. A handover for good on a passing fever would not be truthful.
- **Housemates are not all stood down.** The brief's fallback lowered the job for every housemate. Here only the two who spoke act on it. A third housemate was not told, so they do not know.
- **Laid up does not end the record.** The former keeper covers while they can see the keeper is unwell. Death and leaving the household end it.
- **"Already keeps another job"** is read as "already covering somebody's undertaking", since there is only one chore.

## What a viewer sees

"Lena asked Kira to take over keeping the animals." "Kira took over keeping the animals from Lena." On later days Kira walks to the water, comes back and stocks the coop; Lena does not. Lena's decision record lists "Bring water to the coop" as set aside: "Kira keeps the animals now; I handed the round to them". Kira's reads "the animals are mine to keep since Lena handed them to me +8". Under each one's household history: "Handed the keeping of the household's animals to Kira at tick 15007, for good, and leaves the daily feed and water round to them." and "Keeps the household's animals (the daily feed and water round) since tick 15007: Lena handed it over for good."

## Saved state

- `Household.chore?: { job: 'animals'; keeper: number; former: number; at: number; conversationId: number }`.
- `Relation.choreAsk?: { at: number; why: 'laid_up' | 'urgent' | 'leaving' | 'distrust' | 'covering' }`, on the elder's relation to the one who refused.

`validateChoreHandover` (called from `deserializeWorld`) refuses either in a world that is not rich at rules 296 or later; a record with an unknown job, a keeper or former keeper that is not a positive id of a living or recorded dead person, the same person as both, a tick outside the world's time, a bad conversation id or an extra field; a memory with a bad tick or reason; and a talk in mode `chore` in an older world. Both are in the world hash; a world without them hashes as it did.

## Defaults Ryan can change

All in `chore_handover.ts`: the evidence (`CHORE_EVIDENCE`: 6 jobs, last within 2 days, over 2 days), seven days before asking the same person again (`CHORE_ASK_AGAIN`), the keeper's added pull (`CHORE_PULL`, 8), the reach of "by the home" (`CHORE_HOME_REACH`, 12), and the pull of the ask itself (34, in `options_social.ts`). The refusal reasons are in `choreRefusal`. The mercy rule is two places in `livestock.ts`: the direct feed and water offers are not gated, and only the "ahead" water demand is.

## One observation from the pin world (not a measurement)

Normal gen-2 with arrivals, 20 days. Trace: `C:\dev\lw_labs\chore296\trace.txt`.

- Two elders lived in it. Oren's household had no animals. Lena (elder) lived with Kira (adult) and the founders' coop.
- Days are counted from 0. Lena's record qualified by the start of day 3. On day 6.24 she asked Kira; Kira took it on (tick 15007). One ask, one yes, no refusal, one record, still standing at day 20.
- Before: Lena stocked the coop on each of days 1 to 6 (1 to 5 trips a day). After: Lena made no stocking trip on any of days 7 to 19. Kira stocked it on days 8, 11, 12, 13, 14, 16, 17, 18 and 19, fetching the water herself, with nobody asking. Kira made no stocking trip on days 7, 9, 10 and 15.
- Lena did not stop working with the animals. With the coop dry at every daily snapshot from day 7, she fed hungry hens by hand on each of days 9 to 18 (1 to 7 times a day) and watered thirsty ones on seven days. That is the mercy rule at work, and it is more hand feeding than she did before (none on days 0 to 8). The flock grew from 6 at the start of day 7 to 12 by day 13. At each daily snapshot from day 9 between 2 and 8 hens were thirsty.
- The rules 295 pin world, which is the same world without the handover, ended with 5 kept animals and 3 water in housing; this one ended with 13 kept and 0. One world each: the difference cannot be put down to the handover.

What this shows: in one ordinary world the round did change hands and stay changed. What it does not show: whether animals fare better or worse under one keeper, how often an elder with animals and a younger housemate exists, or how often the answer is no.

## What stands between this and wider use (read from the code, unconfirmed)

- It needs an elder, housed animals of that household, and a younger grown housemate. The pin world had one such household of 18.
- The evidence reads the occupation record, which the `rich-no-trades` arm removes. With that arm in, nobody hands over.
- Refusals need a laid-up or desperate housemate, a relocation, or bad feeling inside a household. All are uncommon, so most asks will be accepted.

## What item 11 ("ask the former keeper") can build on

- `Household.chore.former` is who kept the animals before, and `at` is when. The former keeper's name resolves through `deceasedById` if they have died.
- `choreStanding(ctx)` says how a person stands to the round: `keeper`, `former` or `cover`.
- The keeper's trouble is already visible in their own beliefs: a housed animal believed thirsty or hungry, or housing expected to run dry (`livestock_water.ts housingRunsDry`). Either is a truthful cue for "stuck".
- The former keeper is by construction somebody whose own record shows the work, so they have something to tell: where they fetched water (their water beliefs) or where grain grows.
- The talk can be another mode of `handover_work`, or the existing `info` request.

## Choices made while building, and limits

- The record is the household's, but only the keeper and the former keeper act on it. A third housemate's inspector line says nobody told them.
- Leaving the household ends the record by reading membership, not anybody's knowledge of it. A death waits for the former keeper to learn of it.
- The elder reads a housemate's age band and household directly when choosing whom to ask. Their health is read from sight.
- The handover moves no goods and no skill. A keeper who has never seen the housing is told where it is, as hearsay with the age of the elder's sight.
- One chore only. `ChoreJob` is a union of one so a second job has a place to go.
- The former keeper does not take the round back by themselves if the keeper neglects it. They can only feed or water the animal in front of them.

## Staged checks (`tests/chore_handover.test.ts`, 11 tests)

Run on 29 November 2026: this file 11/11, `npm run test:quick` 3,602/3,602, the full suite 4,554/4,554 (864 s), the rules 295 pin unchanged. The rules 296 pin (`tests/v296_continuation.*`, recorded in a clean checkout of 56460800) holds: 42 alive, 1 chore record, 1 asked, 1 accepted, 0 refused, 0 lapsed, 0 refusal memories.

Every scene is hand-made (an elder, a younger housemate, a hut, a barn with two of the household's sheep; the elder's occupation record is written by the fixture). The talk, the options, the decisions and the work are the real code.

1. Rules 296 is current and supported.
2. The handover accepted through the real walk and talk; saved between the ask and the answer, the loaded copy hears the same answer; the record is in the hash; the elder's options and blocked list, the keeper's pull and reason, the inspector lines; then three days with both deciding for themselves: the younger fetches water and stocks the barn on a later day, the elder never starts the round; conservation holds; a loaded copy continues in step.
3. The contrast: with the switch off, in the same scene, the elder does the round.
4. The ask and the answer need contact, and draw nothing from the shared stream.
5. Who may ask: not a younger person, not without a record of the work or with a stale one, not when the only housemate is an elder or is seen hurt, not away from home, not knowing of no housed animals.
6. A refusal through the real talk: told, remembered, saved, in the hash; not asked again for seven days, then asked again.
7. Each refusal reason.
8. Refused by one housemate, the elder asks another, who accepts; the one who refused does the round as before.
9. Endings: cover while the keeper is seen hurt; lapse when the keeper leaves the household; a death the elder has not heard of leaves the record, and hearing of it ends it.
10. Validation on load: rules 295, authored, bad ids, ticks, job, extra field, bad memory, a talk in flight in an older world.
11. Rules 295 offers what it did, also with a record put in by hand; rules 296 offers the same and the one ask besides; with the lab arm in, a rules 296 world runs 600 ticks to the same save as the rules 295 world; authored worlds offer the same.
