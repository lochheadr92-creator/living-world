# Being useful (rules 377)

Branch `claude/useful-work-377`, built on `claude/r32-lessons` (rules 376). Integrated on 31 December 2026 as rules 385. Original 377 saves retain this rule. Versions 378 through 384 retain their previous behaviour. The measurements below concern the isolated experiment only.

## The rule

A builder who sees somebody else get something from their building feels useful (+3 mood for a day, provisional), remembers it, and
has a line in their log: "Felt useful, seeing Clara drink from the shallow well I helped build."

- No liking moves. The record has no subject, and the person is named only in the words, so it draws them to nobody either.
- The user must have got something: water drunk or drawn, food eaten, goods taken or put by, over 8 energy from sleep, labour put
  into a batch. Read from their own activity, not from its outcome. Rest and warming are left out: nothing records what they gave.
- Seen first-hand: awake, same space, within 3 tiles, no wall between (`wellbeing.ts sees`).
- Not their own use or a fellow builder's. Not within a day of finishing.
- Once for each builder and building, at most once a day. A refused moment is not used up.
- Saved as `sawUse` on the building. Worlds below 377 are unchanged.

Lab arms: `rich-no-377` (equal to 376) and `rich-377-as-building` (comparison only: the moment also raises the liking for building).

## Evidence

Definitions were frozen before each set: `labs/20261229/useful-work/DEFINITIONS.md` and `DEFINITIONS_CONFIRM.md`. Scripts:
`scratch/20261229/useful-work`. Watched and unwatched runs of one 30 day world end with the same saved state. Goods balance in every run.

Main set: ten worlds at 30 days, five of them at 90. Difference from the rule being off, same seeds. `*` is over twice the standard error.

| Measure | Off 30d | Useful | As building | Off 90d | Useful | As building |
|---|---|---|---|---|---|---|
| Mean liking for building, among builders | 11.7 | -0.7 | +2.9* | 14.8 | 0.0 | +1.6* |
| Builders whose strongest liking is building | 9.2% | +2.2 | +6.8* | 15.9% | +2.4* | +6.1* |
| Work time spent building | 14.0% | -0.3 | -0.1 | 12.8% | -0.1 | 0.0 |
| Spread of building liking, comparable builders | 5.1 | -0.3 | +1.2* | 6.4 | +0.6 | +0.7 |
| Distance between comparable builders' likings | 32.9 | +0.8 | +0.8 | 33.4 | +0.8 | +0.2 |
| Different strongest likings | 3.7 | +0.1 | +0.1 | 3.8 | -0.2 | -0.3 |

The +2.4 points at 90 days met the failure standard, so it was tested alone on twelve new 90 day worlds. It did not repeat: -1.5
points, 95% range -4.5 to +1.5, up in 3 of 12. In those worlds building liking moved +0.1 (-0.5 to +0.8) and building time 0.0.

Moments: 28 per world in 30 days, reaching 17 of about 28 builders. By 90 days 42 to 45 of about 66 builders have had one.
Sleep in a hut is the commonest (28%), then goods put by in a lean-to, hut, cellar or granary, and drinking at a well.

## Reading

- VERIFIED in these worlds: the moment happens often enough to be seen, and most builders get one.
- No repeatable sign that it turns people into builders or makes them alike. An effect of a point or so either way is not excluded.
- Crediting building instead does push people toward building as a favourite. It did not make them spend more time on it.
- It does not create different interests, and was not built to: it carries no route to a choice. The larger distance between
  people at 90 days in the second set (+1.8, up in 9 of 12) had the opposite sign at 30 days, so by the frozen standard it is not a finding.
- Not judged: how it reads to somebody watching.
