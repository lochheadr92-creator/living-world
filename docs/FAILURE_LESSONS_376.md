# What a failed activity teaches (rules 376)

Works list item R32. Merged to `main` on 29 December 2026.

## What changed

- A failed activity no longer lowers a liking or leaves an emotional memory by itself.
- An owning system can mark a failure `'bad'` (teaches as before) or `'unmet'` (a commitment to somebody fell through) with
  `markFailure`. Message text is never read. No current site marks `'bad'`. Meals, meal hosting, one welfare visit and two
  hand-over paths mark `'unmet'`.
- Unchanged: practical and route learning, cooldowns, last result, injuries, arguments and every other source of feelings,
  accounting, save format 6, and every rules version below 376.

## Lab arms

| Arm | Spec | Behaviour |
|---|---|---|
| A | `rich-no-376` | rules 375 |
| B | `control` | the change above |
| C | removed | B, plus one mild lesson when a marked commitment to the same target fails on 3 days within 10. Experiment only. |
| D | removed | the same rule on every failure. Reference only. |

C and D were lab experiments. They and their saved record were taken out before the merge; their figures below stay as evidence.

## Evidence

Ordinary seeded worlds (normal, not harsh, immigration on). Seeds five-lives-01, five-cases-02, five-cases-03, e1-base-04,
e1-base-05, r32-06 to r32-10 for 30 days; the first five again for 90 days. Raw output: `labs/20261229/r32-compare`.
Scripts: `scratch/20261229/r32`. A rules 375 world built on this branch ends with the same hash as on d295c154
(five-lives-01, 30 days, `48374ca13728d278`), with the measurement probe attached.

Mean per world.

| Measure | A 30d | B 30d | C 30d | D 30d | A 90d | B 90d | C 90d | D 90d |
|---|---|---|---|---|---|---|---|---|
| People alive | 49.5 | 51.1 | 51.1 | 51.0 | 125.0 | 122.2 | 122.2 | 123.2 |
| With a liking of 20 or more | 30.8 | 36.3 | 36.3 | 37.0 | 82.4 | 97.2 | 97.2 | 94.8 |
| With a dislike of -10 or worse | 20.1 | 0.3 | 0.3 | 0.2 | 74.8 | 0.2 | 0.2 | 0.4 |
| With a dislike of -20 or worse | 11.9 | 0 | 0 | 0 | 56.6 | 0 | 0 | 0 |
| Negative lesson points | -2570 | -116 | -116 | -165 | -18859 | -460 | -460 | -901 |
| Memories held | 527 | 472 | 472 | 472 | 1465 | 1297 | 1299 | 1290 |
| Memories of failures | 124 | 0 | 0 | 0 | 526 | 0 | 0 | 0 |
| First choices changed by feelings | 180 | 154 | 154 | 159 | 1881 | 1474 | 1477 | 1500 |
| Failed activities | 2680 | 2717 | 2717 | 2742 | 19490 | 19614 | 19609 | 20110 |
| Same failure repeated within a day | 446 | 470 | 470 | 497 | 4279 | 4610 | 4607 | 4977 |
| Completed actions | 13890 | 14068 | 14068 | 14075 | 78350 | 77377 | 77380 | 79123 |
| Completed give | 246 | 257 | 257 | 254 | 1556 | 1442 | 1439 | 1511 |
| Completed socialise | 3086 | 3077 | 3077 | 3084 | 15127 | 14602 | 14591 | 14668 |
| Walked per 100 person ticks | 4.0 | 3.9 | 3.9 | 3.9 | 4.4 | 4.3 | 4.3 | 4.4 |
| Leisure share | 0.0149 | 0.0155 | 0.0155 | 0.0155 | 0.0167 | 0.0186 | 0.0185 | 0.0191 |
| Company and leisure share | 0.157 | 0.159 | 0.159 | 0.159 | 0.153 | 0.154 | 0.154 | 0.154 |
| Hungry share | 0.484 | 0.481 | 0.481 | 0.479 | 0.462 | 0.456 | 0.456 | 0.457 |
| Cold exposure | 0.0142 | 0.0133 | 0.0133 | 0.0134 | 0.0132 | 0.0122 | 0.0122 | 0.0121 |
| Spread of likings between people | 6.9 | 6.0 | 6.0 | 6.0 | 9.0 | 6.8 | 6.8 | 6.7 |
| Different strongest dislikes | 9.2 | 3.4 | 3.4 | 4.1 | 11.6 | 4.0 | 4.0 | 6.0 |

"First choices changed" counts decisions where removing the person's likings and memories changes the top option.

## Reading

- B removes the false source. It does not create credible negative experience. Arguments and injuries are nearly all that
  is left, so almost nobody holds a dislike and people differ less from each other.
- No clear behaviour gain or loss. Completed actions, giving and socialising move a few percent in both directions
  between world sets. Matched worlds diverge after the first changed choice.
- C: the rule never fired in 30 days and twice across five 90 day worlds. 412 failures were marked `'unmet'` over those
  90 day worlds, almost never three days running on the same target. The experiment gives no evidence for adopting it.
- Life outcomes: no hunger, thirst or exposure deaths in any run. All deaths at 90 days: A 3, B 3. In five-cases-03
  (A 1, B 2) both arms' deaths are recorded as old age; Hana in B died with warmth at 2, and whether cold contributed is
  unknown. Hungry share is lower
  in 3 of 5 and cold exposure in 4 of 5 at 90 days. Births at 90 days: A 120, B 105, mostly two worlds; 30 day births go
  the other way (A 35, B 40). No causal path identified; unresolved.

## Personal costs (investigated, not implemented)

Arm A, ten 30 day worlds, 26,798 failures. A tick is 36 seconds.

- Median failed activity: about 1 tile walked, 10 ticks run.
- 2.4% walked 40 tiles or more, or ran 200 ticks (2 hours) or more. 1.0% ended with energy under 30.
- The commonest reason among those costly ones is "took too long", which is itself mechanical.
- 166 costly ones were meals or hand-overs.
- The same person, job and target failing on 3 days within 10 (any cause) happens often, about 1,600 groups; marked
  commitments almost never.

LIKELY: cost is a better basis than failure or recurrence, but elapsed time and distance alone do not show that effort
was wasted (some work progress is kept), and nothing records what a person gave up. An owner would have to record the
loss. Injury already teaches through its own source.

## Decision

29 December 2026: B is permanent, and the three day rule is removed (Ryan). `'unmet'` marks stay and teach nothing.
Merged without a new full suite run, at Ryan's request: type check, the tests of this area and the continuation pins were run.
Next: a credible source of dislikes.
