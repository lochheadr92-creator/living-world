# Food found missing · Rules 360

22 December 2026 · Branch `claude/found-missing-360`, built on rules 358 at `9dee14f6`.

**359 is held by another branch.** This tree goes from 358 to 360 and refuses a
359 save. If 359 lands first, rebase this on it and record the 360 pin again.

## The gap

A theft nobody saw was known to the thief alone ([misdeeds.ts](../src/sim/misdeeds.ts)).
The household that lost the food never noticed. Rules 342 dated each firsthand
count of an own store, and nothing compared one count with the next.

## What is new, and what is stronger

* **New capability.** A person can find food gone from their own store, ask about
  it, carry a dated and uncertain worry, and act on that worry.
* **Stronger connection.** The dated counts of rules 342 now change what somebody
  does. The witness story of [reputation.ts](../src/sim/reputation.ts) can reach the
  household it concerns, and a taking nobody at home saw can end in amends or in
  the existing grievance.

## States

| State | How it starts | How it ends |
|---|---|---|
| Asking at home | Two of their own counts, 90 ticks to a day apart, leave at least 2 portions unaccounted for | A housemate accounts for it, everybody at home has been asked, or 1.5 days pass |
| Worried | Everybody at home has been asked and at least 2 portions are still missing. After 1.5 days only the grown people need to have been asked. Somebody living alone starts here | Explained, owned up to, quiet, lapsed after 3 days, or the store stops being theirs |
| Has a name | A witness, or somebody who heard the witness, says who took it, or a neighbour last saw somebody within 3 tiles of the store | That person is asked once, dies to the holder's knowledge, or the matter ends |
| Closed | One short record of how it ended | Replaced by the next one |

**What is allowed for first.** Their own takings, the average that turns in that
time, grain if the household keeps animals, and one portion per half day for each
housemate not yet asked. Before anybody remarks on it, one standard deviation of
spoilage is allowed as well.

**Who can answer, and from what.** Everybody answers from their own memory only.
A housemate knows their last ten takings, and one who accounts for half of
the loss or more has explained it. A neighbour knows a story they hold or
their own last sight of somebody. The person asked knows what they took or were
given. No code in `src/sim` gives the holder the true taker.

**What they do.** Ask a housemate, ask up to three neighbours, look in on the store
(caution 0.45 or more), or ask the named person.

**The person asked** can say it was given to them, own up and give back what they
can spare, or say it was not them. A guilty denial and an innocent one are the same
words. The asker accepts it or goes on suspecting, by trust. Only a told-of taking
that stays denied opens a grievance, at weight 20 against 45 for a catch.

**A wrong suspicion** is possible, because a sighting is not a taking. If the food
is later accounted for, the asker takes it back and a grievance from it closes.

## Refusals

Nothing is noticed by a child, from a glance, from a told count, from another
household's or a shared store, from two looks under 90 ticks apart or over a day
apart, or while another matter is open. Nobody is worried while a grown housemate
is still to be asked, nor before 1.5 days while a child is. Nobody names a friend (affinity 35 and trust 30) on a
sighting alone, and a very cautious person (over 0.75) does not raise one.

## Saved, bounded, removable

`p.missing`, `p.missingPast`, `p.homeUse` (ten at most, three days) and
`store` on a story of a taking. At most eight people are asked. The load check
refuses anything else, and refuses all of it below 360. No random draw. The count
is compared where the exact count is already made
([knowledge.ts](../src/sim/knowledge.ts) `observe`), at constant cost until 90 ticks have
passed. One neighbour's sightings are read only when that neighbour is asked.
The switch is `rich-no-found-missing`.

## Evidence

[Staged tests](../tests/found_missing_360.test.ts) cover every state above, a save in
the middle, refused saves, and the removal arm against 358 over three River days.
The [360 pin](../tests/v360_continuation.test.ts) is gen-2 at ticks 600 and 720.

## Ordinary-world results

**No notice followed a theft, because there was no theft.** Normal rich worlds,
immigration on, 60 days each, one run per seed and arm, at `a1ee48db`, counted by
[the observer](../scripts/found_missing_observe.ts).

| | Meadow | River | Forest | Total |
|---|---|---|---|---|
| Real thefts, seen or not | 0 | 0 | 0 | 0 |
| Notices | 10 | 7 | 6 | 23 |
| Explained by a housemate (once after a worry) | 6 | 3 | 3 | 12 |
| Somebody at home was never asked, let go | 3 | 3 | 1 | 7 |
| Household left that store | 1 | 1 | 1 | 3 |
| Worries | 1 | 0 | 1 | 2 |
| Worries with no theft behind them | 1 | 0 | 1 | 2 |
| Still open at day 60 | 0 | 0 | 0 | 0 |
| Names given, people asked by name | 0 | 0 | 0 | 0 |

That is about one notice in eight world-days and one worry in 90. One worry was a
housemate's meal, cleared half a day later. The other was three portions that had
turned, never explained. With `rich-no-found-missing` there were no notices and no
thefts. The arms diverge, so no life outcome is attributed. The allowances were
adjusted after looking at these same seeds, so the false alarm figures are fitted to
them and are not an independent estimate.

A staged check took four portions from unattended homes, in the same seeds over
24 days, at `a87fe9ca`. Only four homes qualified, all of one or two people, and two
losses were noticed. That is too few for a rate.

**Is it worth having?** As a story about theft, not on this evidence: names, denials
and amends were only ever seen in staged tests. What ordinary worlds show is a
small household misunderstanding about once a week, usually settled at home and
usually only in the log. In a larger household a theft of four or five portions is
mostly put down to ordinary meals.
