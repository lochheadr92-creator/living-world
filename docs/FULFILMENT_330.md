# Personal fulfilment at rules 330

19 December 2026. Ryan approved the sequence in [Gate A](EMOTIONAL_DEVELOPMENT_GATE_A.md).
Rules 327 and 328 met the applicable short limits, including Ryan's revised critical reference.
The Stage Four condition is met by adding one bounded field to the existing hope.

## What the person carries forward

**VERIFIED** in controlled checks. `life.ts` already awards a reached hope its three-day thought.
After that check, `world.ts` lets the person appraise a first-hand milestone once.
A home needs a personal observation of a sound roof at or after the achievement.
The staggered 60-tick check allows a later sighting. A report from someone else is insufficient.
An elder's revised hope depends on their own continuing company and help record.
A trade is the skill the person actually chose. A family needs the existing partner and child links.

For two hopes whose global progress could leak private information, the person can instead take
satisfaction from a concrete contribution. A harvest of their own planting can count toward
keeping supplies. Giving needed goods or witnessing the completion of a building they helped
finish can matter to someone hoping for a good name. Neither a food total nor anyone else's
opinion enters the credit. The inspector says exactly what the person did. Receiving help,
harvesting another person's planting and hearing about a project do not qualify.

The first qualifying record per hope is retained in `p.goal.fulfilment`. It keeps the appraisal
id, tick, hope, source and area. A successor inherits the previous record until another
milestone replaces it. Existing goal history already prevents taking up the same kind twice.
An expired credit still prevents a second payout. The last milestone survives eviction from
the short appraisal list. It is validated on load and included in the world hash. No new field
is written below 330, in authored worlds or with the `rich-no-330` arm installed from day zero.

**VERIFIED** the new credit grants no mood, skills, standing, goods or opportunity. A new hope
appraisal has null area and weight 1. It creates neither a learned preference nor a vivid memory.
Existing successful contributions keep their original mood and learning, and reuse that exact
appraisal id. The only additional effect is on the relative appeal of related legal options.

## Provisional values and limits

The pull is at most 2 points and fades linearly to zero in 12 days. Multiply 2 by
`0.5 + 0.5 × trait`, by `0.75 + preference / 400`, and by the fraction of time remaining.
Trait is diligence for the chosen trade, sociability for family, generosity for a contribution
and caution for the home or a harvest. An active dislike cancels the pull. Ignore effects below
0.05. A changed trade no longer draws the person to their old one. Repair applies only to their
own known home for a home milestone. The family pull applies only to a partner or child in sight.
The revised hope uses visible, familiar companions. The existing 14-tile stroll limit, survival
guard, leading care and commitments restrict the effect. No destination is added.

**VERIFIED** the inspector and decision reason include the retained id. The controlled scene in
`tests/rules_330.test.ts` places a real tree and two legal actions at a staged score crossover.
The alternate leads to quiet time, the enabled ranking leads to wood, and the person starts and
finishes gathering. Stock conservation holds. The crossed scores demonstrate possibility only.

## Deliberate limits

| Candidate | Boundary |
|---|---|
| Mastery and craft | A self-chosen trade can matter. A threshold for mastery would duplicate skill progression. No separate credit for tool ownership or repeated crafting. |
| Usefulness | Only actual giving and witnessed completed construction count. No inferred gratitude or respect. |
| Raising children | Family links support the reached aspiration. They do not establish the quality of parenting or a particular episode of care. |
| Teaching | The apprentice's improvement alone does not establish that the teacher learned of a specific milestone. |
| Comfortable home | Sound condition can be witnessed. Bedding, warmth and comfort already have their own effects. |
| Personal projects | No generic credit for finishing any plan. Routine batch completion can recur and lacks a unique milestone in goal history. |
| Close relationships | Family and revised continuing company are supported. Friendship and partner milestones already have relationship and memory records. |
| Security | Planting and harvesting give personal evidence. A household stock total could reveal unseen transfers. |
| Exploration | Discovery has its own credit and no matching existing life hope. |
| Other ambitions | No new aspiration type, occupation, or second goal history. Destination recall remains separate. |

## Verification

**VERIFIED** TypeScript emitted no diagnostics. The focused check passed 86 tests across
12 files including the four prior continuation references. The quick suite passed 4,323 tests
across 480 files in 205.42 seconds. The saved screenshot `inspect-330.png` shows Emre
(1107) in a new ordinary river world at tick 130. The family milestone linked to appraisal 1 fit
the 456-pixel inspector column on desktop. A separate mobile check at 390 × 844
showed the same line within 274 pixels of available text width in `inspect-330-mobile.png`.

**VERIFIED** The exact decision observer runs separately from the timed comparison.
For each actual free choice it compares copies of the same legal options immediately
before setup. The alternate is a score comparison only. A matching activity id is
followed to its actual outcome. See [the measurement protocol](EMOTIONAL_DEVELOPMENT_RESULTS.md).

### Matched 12-day worlds

**VERIFIED** in `C:/dev/lw_labs/codex-20261219-1056/pair330`. All 180 daily hashes of
rules 326 match the retained baseline. The primary three draws flagged critical exposure
in forest at 1.098% against a 0.908% ceiling. Adding nudges 3 and 4 to both sides increased
the reference variability. Forest then passed with 1.058% against 1.298%. Treat this as
sensitive to which draws were included. **The death limit failed.** The first report missed
two deaths by looking for them in the living list. The registry records Ada in meadow nudge 1
at tick 23214 from a wolf attack and Yusuf in river nudge 3 at tick 23522 from exposure.
Meadow averaged 0.333 deaths in the first three draws. Meadow and river each averaged 0.2
over five against zero. See [survival and attribution](EMOTIONAL_DEVELOPMENT_RESULTS.md#survival).
Other limits passed. The table gives expanded means with the limits in parentheses.

| Seed | Travel % ≤ | Discretionary % ≥ | Critical % ≤ | Alive ≥ | Runtime ≤ 1.10 | Save ≤ 1.15 |
|---|---:|---:|---:|---:|---:|---:|
| meadow | 38.263 (39.744) | 41.428 (39.832) | 2.139 (3.230) | 34.2 (31.4) | 1.067 | 1.094 |
| river | 40.624 (43.263) | 47.841 (45.227) | 2.237 (2.455) | 37.8 (36.8) | 0.982 | 1.036 |
| forest | 37.975 (40.117) | 49.191 (47.373) | 1.058 (1.298) | 32.6 (31.0) | 1.034 | 1.031 |

**VERIFIED** Against the accepted 327 reference, forest warmth exposure rose from 0.646%
to 0.755% and exhaustion from 0.171% to 0.191%. Pia (9198, nudge 1) spent 2,840 waking
ticks critically cold and 1,431 exhausted out of 6,394 awake. Rolf (9214, nudge 4) had
1,975 and 1,253 at 327. Concurrent deficits are counted separately under Gate A.
The five-draw mean of the summed need shares also rose against the original 326 figures
in all three worlds. Meadow mean mood fell from −4.450 to −4.658 and productive work
fell from 16.768% to 15.911%. River mean mood moved from −1.169 to −0.790 and forest from
−2.219 to −2.093. See `comparison-12-5.md`, `stage-330-5_check.json` and
`330-12-5-accounting.json` for distribution, spread, raw and clipped amounts.
No simultaneous displacement of existing stored lifts was found. Refused lifts are unmeasured.

**VERIFIED** Concentration increased in three meadow draws and one river draw. All 132
concentrated person-runs were social. At most 2.95% of their dominant starts were linked
to a preference change by the existing screen. None changed under critical pressure.
Wes (1028, meadow nudge 2) had 48 social starts in 60 opportunities and one preference
link. Yusuf (8504, river nudge 1) had 22 of 33, no such link and 19 failures among 27
social endings across all decisions. `v330-details-5.json` names each person and draw.
**LIKELY** specialisation under the existing screen. **UNKNOWN** how many attempts that
failed were individually reasonable.

**VERIFIED** Meadow travel rose by 0.411 percentage points, above the 0.361 investigation
trigger. Travel from discretionary opportunities fell by 0.098 points. Travel from
decisions with a dominant choice rose by 0.209 points, and travel from starts outside the
observer's classified free decisions rose by 0.279. The attribution depends on matching
the actual choice. The pre-tick prediction match rate in meadow fell from 92.1% to 73.3%.
The exact replay below checks actions directly.

### Exact decision replay

**VERIFIED** The initial diagnostic reused the blocked list in child decisions. All 36
control hashes matched while the final saves differed by eight duplicated list entries.
A staged check failed with two entries instead of one. After isolating the list, the focused
check passed all 88 tests in 13 files, including the new 330 pin. The new `trace330b` replay
matched 360 daily hashes and all 30 full saves byte for byte. This check covers 326 and 330.

**VERIFIED** In meadow, walking or running to explore rose 0.235 points, giving rose
0.162 and wandering rose 0.151. Building fell 0.152 and gathering fell 0.135. All journeys
on activities whose first choice changed in an exact comparison together occupied 0.193%
of waking ticks. That is less than the 0.411-point increase. **UNKNOWN** indirect causes,
including changed population and paths. No alternate journey was executed.

**VERIFIED** Across the 15 ordinary 330 worlds, 245 milestones comprised 88 homes, 77 trades,
26 harvests, 24 buildings, 16 gifts and 14 families. The fulfilment term changed first place
46 times. All 46 started, with 32 successes, nine failures, four partial outcomes and one
interruption. In the three controls eight changed, all started and six succeeded. Sven
(1000, meadow) harvested his own grain at tick 9937, appraisal 23. At tick 10417, his first
three options were plant 1473, plant 1252 and gather 3386. Removing the milestone put gather
3386 first, followed by the two planting options in order. He started activity 4956 and
finished planting at 10463. Petra (899, forest) harvested instead of gathering grain for
sheep at tick 8415. Jax (1145, river) failed on an occupied gathering attempt before two later
successful ones. See `exact-v330-12.json`. These establish repeated activation only.

**VERIFIED** The exact concentration audit identified Thea (1139, river) in the control
and nudges 2 and 4. In the control she tried to play with Edda (1146) at ticks 10241,
16739 and 19139 instead of Nico (1140). Two attempts failed and one was interrupted.
Appraisal 4 at tick 7111 was relief from danger. The unrelated action target had been
credited as a participant. Across 15 worlds, the screen found 28 such attributions plus one
toy observation linked to the wrong person. Thirteen of 26 memory-led changes involved a
flagged link. Another 27 memories of a birth, reunion, rescue or naming lacked a subject.
The historical 328–330 versions retain this defect for replay. Correct it in the memory
consumer at 331 and repeat the audit. See `credit-review-v330-12.json` and
`pair330/concentration-v330-12.md`. **UNKNOWN** wider benefit and Ryan's acceptance.
