# Familiarity and renewed appreciation at rules 331

> [Reassessed 21 December 2026](RULES_331_339_REASSESSMENT.md). Adaptation passes its behavioural checks. The outcome hold below is historical. Timing remains unresolved across batches.

19 December 2026. Stage Five of [Ryan's approved plan](EMOTIONAL_DEVELOPMENT_GATE_A.md).
**VERIFIED · HOLD, 20 December 2026** The [final comparison](EMOTIONAL_DEVELOPMENT_RESULTS.md#final-comparison)
missed limits for runtime, survival, critical exposure and population. The separate
save correction passed its checks. Earlier results below are dated evidence.

The new capability is to regain appreciation after a break. The same recent experience now
informs the existing memory, anticipation and purpose systems. It never creates a destination.

## What changes

**VERIFIED** in [controlled checks](../tests/rules_331.test.ts). Rules 327 already let
preferences fade and recent successful work temporarily lose its appeal. Those rules and all
landed constants are unchanged. The following values for 331 are provisional.

* A positive memory of a place and activity keeps an effective recall count. Within one day
  the old count carries forward in full. Between one and four days it falls linearly to zero.
  Add one for the new reminder, round to three decimal places and cap at 99. Use this in
  the existing diminishing return formula in place of the lifetime count. Keep the one-day
  cooldown and the lifetime count for eviction. A four-day gap can restore the original
  response at the current significance. No gap can multiply it beyond a first recall.
* Only admission to a real gathering records a visit. Store at most one visit per market,
  feast, harvest feast, supper, first frost and craft celebration. Repeated invitations,
  missed journeys and waiting do not qualify. Each arrival has an appraisal id with
  weight 1 and no area. It makes no new preference, vivid memory, milestone or mood payment.
  Only a later moment of looking forward to that kind of gathering has its initial lift
  scaled by `1 / (1 + 0.5 × remaining count)`, using the same time window. The attendance
  score, physical admission and enjoyment at the gathering are unchanged.
* A personal trade, harvest or construction milestone reuses the rules 327 exposure of the
  corresponding work. Multiply only its extra score by the fraction remaining after fatigue.
  Each affected term uses that fraction once. The milestone continues to age. No extra
  exposure counter or per-tick search is needed. Failed work gives no satiation.

**VERIFIED** the new divisor excludes painful memories, memories of particular people,
company, caring and area-less relief. Wedding and funeral attendance does not train
expectations of a generic social reward. Home safety, giving and close relationships keep
their original fulfilment. The existing hardship and recovery thoughts still distinguish
relief from ordinary comfort. Neither deprivation nor the severity of a need feeds familiarity.
No new reward for hunger, thirst, cold, exhaustion or danger was added. Repeated meals,
praise for objects and preferred walks retain their own existing limits. No new food,
object or destination preferences were introduced.

The app shows recent reminders and past real admissions with the supporting appraisal id.
A partially reduced work contribution says why the extra pull is smaller. The same activity
may still win. Once a contribution is zero it supplies no reason on the option.
The saved fields are optional, hashed and validated, absent before 331 and in authored
worlds. `rich-no-331` removes these three effects and leaves the attribution repair active.

## Who was involved

**VERIFIED** [the 330 trace](FULFILMENT_330.md) showed that the memory consumer could
pick an unrelated conversation or destination as the subject of an event. In 331 only a
named loss or argument, or a participant supplied by the source of the experience, can
establish that link. Examples include a rescue, a story, a reunion, a parent and child,
and a meal with one identifiable companion. An attempted delivery can be about its intended
recipient without asserting that the two met. Self-links and unknown people are excluded.
No general contact list or new relationship state was added. Older replays keep their
original behaviour. The [participant tests](../tests/memory_attribution.test.ts) cover the
earlier result and the repair.

**VERIFIED** The first `pair331` comparison passed all numerical limits in three and five
draws. It also exposed an unsupported first-hand memory. At tick 21917 Cora's birth record
was in cell (8, 11), Abel's in (8, 15). Their four-tile cells put them at least 12 tiles
apart, beyond the nine-tile sight ceiling. The river control and nudges 2 and 4 each
showed Abel recalling Mona's birth three times. His appraisal was 18. At 330 an out-of-range river father
also recorded the birth, then without the subject link. See `pair331/parents-v331-12.json`.

**VERIFIED** A controlled birth reproduced this at 331. The first test failed with a
memory of Ines despite a distance of 20 tiles. The memory consumer now reuses
`wellbeing.sees` for the other parent. A sighting of the newborn within ordinary perception,
awake and in the same space, is marked as seen. The parent giving birth has direct experience.
A distant or sleeping father receives no first-hand birth appraisal or memory.
Rules 330 and earlier keep their previous behaviour. There is no retroactive credit.

**VERIFIED** The earlier family event in `lifecycle.giveBirth` still assigns family links
and a birth thought to both parents immediately. Changing when family news reaches a distant
parent goes beyond this memory repair and awaits Ryan's decision.

**VERIFIED** The same first comparison found one case of capped mood displacement.
In forest nudge 2, stored company lost 86.216 mood point-ticks when the additional
thoughts competed for the existing cap. That figure sums the small reductions
across the affected ticks. No ceiling changed. See `pair331/displaced-12-5.json`.

## The event an explanation points to

**VERIFIED** The second set of 30 runs, `pair331b`, reproduced the 180 baseline hashes
and 15 full saves and met the short numerical limits. At tick 21917 Cora's appraisal
31 recorded Mona's birth. Abel no longer retained a birth memory. In the 15 amended
worlds, 46 of 2,869 memories with a matching preference cause still described an older
example. A merged memory kept the first explanation but moved the id to the latest event.
Lena (908, forest control) described her first basket under appraisal 19 for her first
pick. In three more cases the strongest single memory had the opposite sign to the net
pull. In meadow nudge 2 Jonas's shared meal with Isla outweighed either setback separately
but both setbacks together gave a net −0.48. See `pair331b/memory-explain-v331-12.json`.

**VERIFIED** Both staged checks failed before the repair. At 331 the latest example
now travels with its id. Merging requires the same area, cause, participant and place.
The card presents an example without claiming the identical event occurred repeatedly.
A decision cites the strongest experience supporting the direction of the net score.
The same mixed experience still lowers the option from 10 to 9.52. There is no new
scoring term or increase in memory capacity. The amended focused run passed 189 tests
in 22 files and the type check passed. Earlier versions keep the original behaviour.

## Staged evidence

**VERIFIED** In the quiet-place case one reminder gave 1.9 mood points, a second after
one day gave 1.3, the next after two days gave 1.2 and the next after four days restored
1.9. A competing, stronger thought blocked admission. The repeated exposure test reached
the count limit and then recovered. Matched brief deprivation of each of the five essential
needs gave exactly the same later appreciation as staying supplied. An actual feast
admission reduced the next brief expectation from 2 to 1.3. The feast itself retained its
ordinary thought. A new kind of gathering and another person were unaffected.

**VERIFIED** In the [staged woodcutting check](../tests/rules_330.test.ts) Anne finished
three trips to a real tree. At the crossover of two staged options she then preferred
a break. With adaptation removed, woodcutting ranked first on the same pair. Anne started
sitting alone. The original test expected a successful rest and failed. The ordinary
review offered a third option, asking Sol where food could be found. She interrupted the
break to ask. The regression check now requires actual time sitting, this specific switch,
no reward for completing the break, a retained liking and trade, and conserved stock.
This demonstrates a start and an interruption. It does not demonstrate a completed rest.

**VERIFIED** The desktop and 390 × 844 mobile checks showed Tomas (1128, river, tick 3132)
recognising his first woodcutting memory, appraisal 1. The two-line mobile text fit the
274-pixel column. See `inspect-331.png` and `inspect-331-mobile.png` under
`C:/dev/lw_labs/codex-20261219-1056/`. These are browser checks with emulated dimensions.
Physical phone use is **UNKNOWN**.

## Ordinary worlds after both corrections

**VERIFIED** The amended head passed 4,346 quick tests in 482 files in 194.88 seconds.
The new 12-day run `pair331c` met the numerical limits at both three and five draws.
All 180 baseline hashes and 15 full 326 saves reproduced. Each column gives the
five-draw 331 mean and its limit in parentheses. Runtime and save ratios compare to
326 within the batch. Critical shares use the accepted 327 reference. No deaths.

| Seed | Travel % ≤ | Discretionary % ≥ | Critical % ≤ | Alive ≥ | Runtime ≤ 1.10 | Save ≤ 1.15 |
|---|---:|---:|---:|---:|---:|---:|
| meadow | 37.663 (39.744) | 40.641 (39.832) | 2.576 (3.230) | 34.6 (31.4) | 1.067 | 1.108 |
| river | 40.698 (43.263) | 48.867 (45.227) | 2.038 (2.455) | 37.4 (36.8) | 0.984 | 1.027 |
| forest | 37.791 (40.117) | 49.151 (47.373) | 0.876 (1.298) | 32.2 (31.0) | 1.038 | 1.030 |

**VERIFIED** In the final saves, all 2,869 memory examples with a retained preference
cause matched its text and area. All three conflicting sets of memories still existed.
Zora (6502, river nudge 3) continued to have a −0.6 adjustment, now explained by her
failed delivery to Kaia (#15) instead of Kaia's enjoyment of a toy (#13).
In the forest control Lena's card showed her first pick with id 19 in both places.
See `inspect-event-331-mobile.png` and `lena.log` for the 390 × 844 viewport.
Across the 15 paired final saves only text changed from `pair331b`. There were 56
changed memory descriptions, five activity or decision explanations and one thought.
The daily measurements outside timings, samples, hashes and sizes agreed in all
180 comparisons. See `pair331c/explanations-12.json`.

**VERIFIED** The observer counted 132 admitted reminders after at least four days away,
including 44 in meadow, 47 in river and 41 in forest. The forest company displacement
of 86.216 point-ticks remained. Compared with 326, critical exposure rose in all three
seeds. Mood fell in meadow and forest. Two individual meadow timings exceeded 1.10,
at 1.148 and 1.215. The seed mean stayed within the limit.

**VERIFIED** Concentration exceeded the reference count in meadow nudges 1, 2 and 4.
All 128 concentrated person-runs across the three seeds were social. The initial screen
linked zero of Kai's 54 social starts in 69 opportunities to preference changes in
the meadow control. He also concentrated at 326. Tessa in forest nudge 1 had one
such link in 52 social starts. See `pair331c/v331-details-5.json` for the full list.
**LIKELY** specialisation by that screen. The longer comparison and decision audit
are recorded in [the final report](EMOTIONAL_DEVELOPMENT_RESULTS.md).

## What the first 36 days exposed

**VERIFIED** The initial 36-day comparison failed the forest population limit and
the river death limit. See [the survival review](EMOTIONAL_DEVELOPMENT_RESULTS.md#survival).
Two separate defects surfaced in the same sample. Neither has been shown to cause a death.

* In river nudge 3 Clara learned of Sana's death from the grave at tick 63345.
  Appraisal 10 named Sana, but the memory lost her id because she had already left the
  live index. At 331 the existing personal death notice both identifies the deceased and
  distinguishes hearing the news from seeing a marker or witnessing a death. The
  inspector now uses the notice without appending “with someone”.
* A leading promise can be a visit, withdrawal, gathering trip or delivery. The kind
  alone missed those steps. At tick 24745 in meadow control, anticipation moved Maren
  from collecting promised stone to attending the naming feast. In river nudge 3 a
  preference moved Kai from his promised visit to Ivy at childbirth to giving grain to
  Dara. At 331 the four learned ranking adjustments now yield to a leading promise
  identified by the existing option tag or fulfilment kind. Anticipation also respects
  care tagged on a delivery, as purpose already did. These checks protect a task only
  when it already leads. Routine help remains a choice.

**VERIFIED** An isolated replay recorded 26 different first choices involving a promise
and 918 involving care when removing one term or all direct terms. Some alternatives
served the same obligation. Among 924 identified recipients, none showed an urgent
hunger or thirst cue at the decision. No observed hunger or thirst meter reached zero
in the following 600 ticks. Nineteen lost some health and eleven observations ended
early at day 36. See `duties36/duties-36.md` and the detailed JSON alongside it. These
lab-only follow-ups never feed an inhabitant's choices.

**VERIFIED** [Loss attribution](../tests/memory_attribution.test.ts) failed for reports,
markers and witnesses before the correction. The [obligation cases](../tests/rules_331.test.ts)
also failed before the correction. The combined checks passed, including the unchanged
330 cases. Both repairs follow the 331 version boundary independently of familiarity.
There is no new tuning value. The existing 326–330 recordings remain fixed.

### Twelve days with the loss and obligation repairs

**VERIFIED** The source digest in `provenance-before331d.json` matched after the
30 timed runs in `pair331d`. All 180 daily hashes and sizes and 15 complete 326 saves
matched `pair331c`. Both the original and expanded short comparisons passed. The table
gives the five-draw means and the limit in parentheses. Critical exposure uses 327
while the remaining comparisons use 326.

| Measure | Meadow | River | Forest |
|---|---:|---:|---:|
| Travel % ≤ | 37.678 (39.744) | 40.698 (43.263) | 37.821 (40.117) |
| Discretionary % ≥ | 40.683 (39.832) | 48.867 (45.227) | 49.138 (47.373) |
| Critical exposure % ≤ | 2.427 (3.230) | 2.038 (2.455) | 0.872 (1.298) |
| Alive ≥ | 34.6 (31.4) | 37.4 (36.8) | 32.2 (31.0) |
| Deaths | 0 | 0 | 0 |
| Step time ≤ 1.10× | 1.067× | 0.991× | 1.016× |
| Save size ≤ 1.15× | 1.111× | 1.027× | 1.029× |

**VERIFIED** Critical exposure was lower than the approved 327 references of 2.715%,
2.121% and 0.957%, yet higher than 326 at 1.988%, 1.829% and 0.656%. Mood fell from
−4.450 to −4.552 in meadow and −2.219 to −2.248 in forest. River rose from −1.169
to −0.455. In forest nudge 2, 86.216 mood point-ticks of company were displaced.
The concentration trigger fired for the same three meadow draws. All 127 flags
were social. See `pair331d/stage-331-5_check.md`, `comparison-12-5.md`,
`displaced-12-5.json` and `v331-details-5.json` in that folder.

### A welcome completed after the arrival record cleared

**VERIFIED · 20 December 2026** This is a save blocker found during the 331 comparison.
It uses the 331 boundary independently of familiarity. It changes no admission, gift,
score, thought or need. The original rules 260 validator requires an arrival tick for
a list of welcomers. It still rejects an orphaned list.

In `final36b` 89 of 90 saves for days 12 and 36 reloaded with identical bytes,
fingerprints and balanced stock. River nudge 1 at 331 failed on day 36. Starting with
the actual day-12 save reproduced all 24 later daily hashes, sizes and the same bad
terminal save. Hal (33047) arrived at tick 67011. His household Moss had a home at
67471. Otto (3374) started the welcome at 67492. The arrival record cleared while they
talked. At 67514 neither field was present. At 67562 `completeWelcome` had recreated
`welcomed: [3374]` without `arrived`. From then on, `welcomeTick` skipped that record.

At 331 the talk can still deliver information and food and change both relationships.
The list is now extended only while its arrival exists. The other change is to
untimed evidence. A resident who never immigrated used to have no recent history
in the death trace. The observer retains the same rolling window starting with the
first observation of any person. It adds nothing to a game save.

**VERIFIED** A staged late completion and a resident observation failed before the
repairs. All 35 welcome checks and 60 checks in seven other files passed afterwards.
Replaying the in-progress conversation from 67493 through day 36 confirmed that all
eight affected daily saves loaded, conserved stock and re-serialised exactly.
The day-36 bytes were identical to the original with only the 18-byte orphaned list
omitted. The original files remain in `final36b`. See `arrival-replay-before/check.json`,
`arrival-replay-after/check.json` and `reloaded-final36b-before.json` in the evidence
folder. Previously invalid saves remain invalid. No earlier rules version was changed.
