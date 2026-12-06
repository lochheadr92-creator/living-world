# Audit links (rules 317)

A repair of links that rules 314, 315 and 316 already showed a viewer, plus the room a fire, a lean-to and a hut already named in the tables. No new inhabitant action. Nothing is drawn that the simulation does not already decide. Not measured in an ensemble. No lab removal arm: the new writes are the ordinary history note, familiarity and exchange record, and switching them off below 317 is the version gate.

## What changes from 317

A `favorWarmth` that has reached its `until` is deleted as before, and one history line is added through `adjustRel` with no affinity change: "a recent kindness wore off". The history list still holds six lines. While the note is still in the future, the person card names it. Rules 314 still deletes the field and writes no line.

Finishing tag, stone-skipping or the old fireside story beside a living person within 8 tiles adds one step of familiarity and the same short line the mood already uses. No goods move. At 315 the mood still lifts and the relation does not.

An elder's spare-time story, when a lit fire is within 8 tiles and the fire is not already full, is a sitting at that fire (`data.evening`, `data.fireId`, `data.with`). It does not set `data.play`, so the ordinary fire story is what is told. At 315 it stays a wander with `data.play === 'story'`.

When a talk ends, a child's topic and the affinity that talk added are copied onto `lastInteraction.detail` as `topic (affinity +n)`. No new encounter type. At 316 the exchange record is as it was.

A fire that already has four other people sitting offers no further evening sitting. A lean-to that already has three people asleep or taking warmth there offers no further sleep or warmth there. Someone already among those three is still offered it. A hut's nominal room is `BUILD_DEF.hut.sleepers` (6), the same number a move-in already used. A house stays 8. A family is still never shut out of its own home. Below 317 a hut's entry check still uses 4.

## What is not gated

Loading a save, after `byId` is rebuilt, drops a conversation unless both people are alive and both `convId` fields name it, drops a duplicate id, clears a dangling `convId`, and clears that person's speech only then. Speech with `convId === 0` stays. An open meal whose place is missing is dropped, except a meal at the fire. A meal that is already done or cancelled stays, because the place it names may have been taken down afterwards. An activity, including a suspended one, is not cleared when its target is missing: gather, haul and attend already end that work, and wiping it changed the ticks after a load. A reservation whose owner or target is missing, two plot claims on one plot, or a reservations field that is not a map, is refused. `Source.reserved` is the sum of the unit claims that remain. `Plot.claimedBy` is the one plot claim, or 0. A world that was already consistent is unchanged by the pass.

A child-talk conversation (one that carries `kidTopic`, `kidDetail` or `replyHoldUntil`) is still refused on load when the world is below 316, when the topic is not one of the six, and, after those checks, when either person is missing or dead or either `convId` is not this conversation. That refusal is the existing `Invalid child talk` / `Unsupported child talk` errors. The load pass above never sees a child-talk row that already failed those checks.

While a reply beat is still running, a missing or dead partner drops that conversation and both talk marks, and a converse activity of either person ends as interrupted, "they are gone". A beat that has already finished does not.

The lean-to picture reads `occupancy` in `habitation.ts`: living people whose current activity is sleep, or a warmth rest, in the work phase, aimed at that lean-to, lowest id first, at most three. A solid home still reads `Person.indoors`. `Building.inside` is left on the type so an old save parses, and nothing in the simulation reads it. The old 3.5-tile and 2.4-tile guesses in the renderer are gone.

The person card uses `CRITICAL` and `NEED_LOW` from `constants.ts`. A building, site, source or cart purpose is a field on the entity view. A handover face for speech reads `Conversation.purpose` (`offer` or `request`). `auditOpportunities` marks each row `ranking: 'fresh'`, which is a new ranking for the card and not `Person.lastDecision`. `carryLayout` is only how a carried load is drawn.

## What was checked

Staged, in `tests/audit_links_317.test.ts`. The rules 315 hash and the rules 316 topic checks in their own files are left as they were. How often any of the 317 writes happens in an ordinary unstaged world was not measured. Not watched in the app.
