# Who knows a gathering is on (rules 324)

Status: APPROVED by Ryan on 19 December 2026 with D1 A, D2 current occurrence only, D3 no automatic household knowledge, and six requirements (listed below). The observation design in this revision was settled from measurement at rules 323. Implementation follows in separate commits. Nothing is pushed.

The principle to protect: something happening in the world is not the same as somebody knowing it is happening.

## The problem

Evidence labels: VERIFIED (read in code), MEASURED (run), UNKNOWN.

- VERIFIED: `attendOptions` (`src/sim/occasions.ts`) asks a person to know of a funeral (`knowsDeath`) before it is offered. Every other kind (wedding, feast, harvest feast, market, harvest supper, first-frost gathering, apprenticeship recognition) is offered to anyone within 60 tiles who has a belief about the venue building. Knowing where the hall or fire is stands in for knowing a gathering is on.
- VERIFIED: `gatheringCalledAt` (`src/sim/options_work.ts`, about line 1053) reads `world.occasions` directly, so a person tending a fire reacts to a gathering nobody told them about.
- VERIFIED: the engine calls every gathering (`callOccasion`) and flips it to `gathering` when the clock reaches its time (`occasionsTick`), whether or not anybody is there. The world status flag is therefore not evidence for any person.
- Not affected: funerals already follow the death-knowledge pattern, and shared meals already keep a per-person record of who heard of them (`meeting_knowledge.ts`).

## Measured at rules 323 (observation question)

Source: `scripts/gathering_presence_observe.ts`, read-only, three seeds (meadow, river, forest), 45 days each, pinned checkout at `509cc983`. 91 gatherings finished. Funerals did not occur (no deaths in these runs), so funerals are not measured here.

| kind | gatherings | median people within 8 tiles outdoors and awake at opening | median attended | gatherings nobody attended | gatherings with nobody within 8 tiles at opening |
|---|---|---|---|---|---|
| harvest feast | 27 | 11 | 9 | 0 | 0 |
| market | 18 | 9 | 7 | 0 | 0 |
| feast | 18 | 11 | 12 | 0 | 0 |
| wedding | 2 | 11 | 10 | 0 | 0 |
| harvest supper | 12 | 11 | 0 | 8 | 0 |
| first-frost gathering | 12 | 8 | 0 | 11 | 0 |

- MEASURED: in all 91 gatherings somebody was physically within 8 tiles when it opened. These venues (the fire and the hall) are where the settlement of about 28 people spends its time. For market and harvest feast the first attender was usually already near the venue (median 2.7 tiles at opening).
- MEASURED: supper and first-frost gatherings are almost never attended even at rules 323. Their baseline is already near zero, so a knowledge rule cannot show a collapse there. Any difference in those kinds is within noise.
- UNKNOWN: whether the venue is ever empty in a larger settlement, or one with a hall far from the fire. These seeds do not test that.
- Limit: "within 8 tiles" counts people who are at the fire for other reasons. That is exactly the physical-evidence case the design below uses.

## The observation decision

A gathering is recognisable by a person only through something that person physically perceives. The rule:

- A person who is outdoors, awake and within 8 tiles of the venue while the gathering is open (the existing `presentAt` test: building standing, `status === 'gathering'`, tick inside the open window) sees it and records it with route `saw`. They learn at the moment they are there, before any attendance decision they make from that point.
- Nothing before the opening counts as observation. A `called` gathering is not visible to anyone who has not been told. Observation is of the current occurrence only (D2).
- Nobody learns from the world status flag, from standing indoors, from being asleep, or from being farther than 8 tiles away.

Consequences, stated plainly:

- No deadlock for the first participant. The first people to know are whoever is physically at the venue at opening, who need not be attending. The measure above shows somebody is always there in these seeds.
- An empty venue stays unknown. If nobody is within 8 tiles while it is open, nobody learns, and the record reads "nobody came". That is the intended behaviour, not a failure to patch. It will be counted and reported.
- Knowledge travels from there by invitation (organisers, below) and by telling. A person who was told travels to a venue they do not yet see; they do not learn anything more on arrival, and they could not have started the trip without the knowledge.

## Routes

1. Direct invitation. An organiser tells a person, in a conversation, the kind, place and time.
2. Personal observation, as above.
3. Told by another inhabitant, in an ordinary conversation, one hop further from the source.

Organisers know their own arrangements from the moment it is called. Witnessing preparations is a separate mechanic and is not part of 324. Housemates tell each other like anyone else (D3): no knowledge arrives from sharing a roof.

Organiser by kind (D1 A): the people in `about` for a wedding, feast and funeral. For a harvest feast and harvest supper, the person whose harvest called it. For an apprenticeship recognition, the master and apprentice. For a market and a first-frost gathering, nobody: the first people to know are those who observe it open.

## Design

State, on the person: `knownGatherings`, at most 4 entries. Each entry holds the occasion id, kind, the place and time as that person understands them, the tick they learned it, the route (`organiser`, `invited`, `saw`, `told`) and who told them. An entry is dropped one day after the gathering ends. The person never reads `world.occasions` for a decision. Only the engine reads it, to run the gathering.

Where it plugs in:
- `attendOptions`: for every kind except a funeral, require a live entry whose learned tick is at or before the current tick. Use the person's recorded place and time for the walk. Funeral logic is unchanged.
- `continuingOccasion` and the attend activity: continuing needs the same entry.
- Gathering scoring, the walk and fire tending: `gatheringCalledAt` reads the person's entries, not the world list. No decision path reads another person's entries.
- Telling: reuse the conversation mechanism that already carries news (`news.ts` tellBelief, `gathering_advice.ts`). One topic, "a gathering is on", offered when the speaker has a live entry and the listener has none.
- Eviction at the four-entry cap: the entry for a gathering that has ended goes first, then the one furthest in the future. Eviction of an upcoming gathering is counted and reported as a behavioural loss.

## Requirements and how each is met

1. Physical evidence. Defined above. A status flag alone is never enough. Empty-venue and first-participant cases are covered by the measurement and by tests with a constructed empty venue.
2. Knowledge measured before the decision. The invariant is checked at the moment an attend activity is created (and again when a person starts continuing), not on arrival. A person who sets out without an entry is a violation. The test counts attend activities started without an entry that was learned at or before that tick, and it must be zero over a long run.
3. Cap pressure. A test fills a person's four entries with other gatherings, then calls a relevant one, and checks which entry goes and what the person can still attend. Evictions of upcoming gatherings are counted in the matched-seed measurement.
4. Actor-local knowledge throughout scoring, travelling, continuing attendance and fire tending. A test searches decision code for reads of `world.occasions` outside the engine and `callOccasion`, and checks the touched call sites by behaviour.
5. The 323 documentation row: restored from commit `6794b93b` and `docs/CART_PLAN_PATIENCE_323.md` (commit `ee825422`). The row says what those two sources say and nothing more.
6. Matched-seed measurement of ordinary activation and attendance, by kind, against rules 323 on the same seeds. Collapses are reported as found, with no compensating tuning.

## Rules that must still hold

- Determinism: tellings happen in the existing conversation order. Any chance uses the stateless `hashUnit`, never a new random draw.
- Resource conservation: no items move. The conservation check stays green.
- Save compatibility: gated by `runsRulesVersion(w, 324)`. A world below 324 runs exactly as it does now. The new person field is optional, which the ragged-person save format (version 5) already supports. A load check refuses a malformed entry, the same way the meal records are checked.

## Build steps

1. Claim 324 in `docs/RULES_RANGES.md`.
2. Add the person field, the load check and the version gate.
3. Add the three routes and switch `attendOptions`, continuing attendance and `gatheringCalledAt` to personal knowledge.
4. Tests: nobody starts attending without an entry learned in time; each route works; an older-version world is byte-identical; save round trip; determinism over two loads; the cap test.
5. Re-record golden fingerprints and continuation pins in the same commit.
6. Matched-seed measurement against rules 323, reported by kind.

## Measures after the build

- Attendance per gathering, by kind, against the table above.
- Share of attenders by route.
- Time from call to a person's first knowledge.
- Share of gatherings nobody learned of while open.
- Evictions at the cap, and whether the evicted gathering was later attended.
- Attend activities started without an entry (must be zero).

## Risks

- Attendance could fall for markets and harvest feasts, where nobody is told in advance. The measure shows most first attenders were already near the venue, so the fall may be small. If it is large, that is a finding for Ryan, not something to patch quietly.
- Telling could flood conversations. Mitigation: one topic, only when the listener has no entry, cap of 4 entries.
- Rollback: the change is behind the version gate.
