# Plan for review: who knows a gathering is on (rules 324)

Status: PLAN ONLY. Nothing here is built. Written 19 December 2026 for Ryan's review. No rules version is claimed until he approves it.

## The problem

Evidence labels: VERIFIED (read in code, not run), MEASURED (run), UNKNOWN.

- VERIFIED: `attendOptions` (`src/sim/occasions.ts`) asks a person to know of a funeral (`knowsDeath`) before it is offered. Every other kind (wedding, feast, harvest feast, market, harvest supper, first-frost gathering, apprenticeship recognition) is offered to anyone within 60 tiles who has a belief about the venue building. Knowing where the hall or fire is stands in for knowing a gathering is on.
- VERIFIED: `gatheringCalledAt` (`src/sim/options_work.ts`, about line 1053) reads `world.occasions` directly, so a person tending a fire reacts to a gathering nobody told them about.
- UNKNOWN: how many attendances today come from people who had no way to know. This is the first thing the build measures.
- Not affected: funerals already follow the death-knowledge pattern, and shared meals already keep a per-person record of who heard of them (`meeting_knowledge.ts`).

## What the change does

A person is offered a gathering only if they have a personal reason to know it is on. Three routes, all approved by Ryan on 19 December 2026:

1. Direct invitation. An organiser tells a person, in a conversation, the kind, place and time.
2. Personal observation. The person is present at the venue, outdoors and awake, while the gathering is open, and sees it.
3. Told by another inhabitant. Someone who knows tells someone else in an ordinary conversation, as news, a hop further from the source.

Organisers know their own arrangements from the moment it is called. Witnessing preparations is a separate mechanic and is not part of 324.

## Design

State, on the person (actor-local, like death knowledge): `knownGatherings`, a short list, at most 4 entries. Each entry holds the occasion id, kind, the place and time as that person understands them, when they learned it, the route (`organiser`, `invited`, `saw`, `told`) and who told them. Entries are dropped one day after the gathering ends. The person never reads `world.occasions` for a decision. Only the engine reads it, to run the gathering itself.

Where it plugs in:
- `attendOptions`: for every kind except a funeral, require a live entry. Use the person's own recorded place and time for the walk, not the world's truth. Funeral logic is unchanged.
- `gatheringCalledAt`: read the person's entries, not the world list.
- Telling: reuse the conversation mechanism that already carries news (`news.ts` tellBelief, `gathering_advice.ts`). One topic, "a gathering is on", offered when the speaker has a live entry and the listener has none. An invitation from an organiser is a stronger version of the same topic.
- Observation: the same check `withinHearing` uses for death witnesses, applied to people at the venue while the status is `gathering`.

Who the organiser is, by kind (decision D1 below): the people in `about` for a wedding, feast and funeral. For a harvest feast and harvest supper, the person whose harvest called it. For an apprenticeship recognition, the master and apprentice. For a market and first-frost gathering, nobody, so the first people to know are those who observe it open.

## Rules that must still hold

- Actor-local knowledge: no decision reads another person's entries or the world list.
- Physical causality: a person learns only by being told, or by being there to see it.
- Determinism: tellings happen in the existing conversation order. Any chance uses the stateless `hashUnit`, never a new random draw.
- Resource conservation: no items move. The conservation check stays green.
- Save compatibility: gated by `runsRulesVersion(w, 324)`. A world below 324 runs exactly as it does now. The new person field is optional, which the ragged-person save format (version 5) already supports. A load check refuses a malformed entry, the same way the meal records are checked.

## Build steps (after approval)

1. Claim 324 in `docs/RULES_RANGES.md`. That table currently ends at 322 and has no row for 323, so I add 324 and flag the 323 gap, I do not invent a 323 row.
2. Add the field, the load check and the rules-version gate.
3. Switch `attendOptions` and `gatheringCalledAt` to personal knowledge, with the three routes.
4. Tests: nobody attends without a recorded route (invariant over a long run), each route works, an older-version world is byte-identical, save round trip, determinism over two loads.
5. Re-record golden fingerprints and continuation pins in the same commit, as the repo rules say.

## What I measure (before and after, same seeds)

- Attendance per gathering, by kind.
- Share of attenders by route.
- Time from call to a person's first knowledge.
- Share of people who never learn of a gathering that was open near them.
- Any attender with no recorded route (must be zero).

## Risks and mitigations

- Attendance could collapse for kinds with no organiser (market, first frost), because few people would ever learn of them. Mitigation: observation seeds them. If the measure still shows a collapse, that is a finding to bring to Ryan, not something to patch quietly.
- Telling could flood conversations. Mitigation: one topic, only when the listener has no entry, a cap of 4 entries.
- Rollback: the change is behind the version gate. A world on 323 never sees it.

## Decisions for Ryan

- D1. For a market and a first-frost gathering there is no natural organiser. Option A: nobody organises, so people learn only by observation and telling (most faithful, may thin attendance). Option B: the person who lit the fire or opened the market counts as organiser. I recommend A and measure it.
- D2. Does observation make someone know the gathering is on only while it is open (my default), or also tell them it will come again?
- D3. Do housemates count as telling each other at home, without a separate conversation? Default: no, they tell each other like anyone else.
