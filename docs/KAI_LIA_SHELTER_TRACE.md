# Kai and Lia in the cold

**VERIFIED · 20 December 2026 · rules 331 · meadow nudge 1** Every time
Kai lost health to cold he was **inside** his household's hut. The damaged
roof gave him half the usual protection. Lia found and delivered all the
wood for her lean-to. Maren finished it 245 ticks after Lia died.

Both survived through day 36 in each of the two recorded alternatives.
Ines and Ulric still died in all three histories, at different times.

[Open the three histories at the same tick](file:///C:/dev/lw_labs/kai-lia-20261219-1826/shelter.html)
on Ryan's machine. The selector follows either person. The dashed lines under
**Test weaker cover** are calculations on their recorded routes.

Ryan approved this investigation on 20 December, after the
[emotional development comparison](EMOTIONAL_DEVELOPMENT_RESULTS.md#did-the-new-choices-affect-survival).
The hold stays in place. No product code, tuning, rule or acceptance limit changed.

## Three histories of one world

**VERIFIED** The original ran autonomously. Each existing diagnostic replay
omitted the four direct emotional adjustments at **one** ranking. The simulation
still chose and executed the action. Weather matched on all 12,000 observed ticks.

| Observation | Original | Kai's choice changed | Lia's choice changed |
|---|---:|---:|---:|
| Ivo finished a patch on hut 8149 | Never | 74921 | 77763 and 85193 |
| Sleepers woken by the leak at 76349 | 5 | 0 | 5 |
| Kai's ticks of cold damage through 83952 | 2,313 | 0 | 0 |
| Kai's outcome by day 36 | Died at 83952 | 100 health | 100 health |
| Lia's site had all four wood | 82984 | 79626 | 79432 |
| Lean-to completed | 84459 by Maren | 81665 by Lia | 79514 by Lia |
| Lia's ticks of cold damage through 84214 | 2,914 | 1,642 | 1,707 |
| Lia's outcome by day 36 | Died at 84214 | 48.747 health | 49.035 health |

Cold costs health at warmth 6 or below. Counts start at tick 74400 and end
at the person's original death tick, inclusive, in all three histories. These
counts measure time taking damage. The development gate measures time with
critical needs and remains unchanged.

### How the roof diverged

**VERIFIED** At tick 74400 the hut's condition was 29.36. Below 30 it gives
5 degrees of insulation and blocks half the rain. A sound hut gives 10 and
blocks all rain. A separate rule wakes sleepers when a wet roof crosses 25.
Kai's admission check returned no refusal throughout his observed life.

- **Original.** At 74431 Kai watched bugs. The roof woke all five sleepers
  at 76349. Ivo felled a tree at 77656 and set out to repair the hut at
  77729. He paused for foraging practice with Orla. When that ended at 78056
  he still held the wood and had done no repair work.
- **Kai's changed choice.** He tried to tell Felix something. The attempt
  failed at 74511 because Felix was already talking. At 74541 Ivo chose to
  bring Kai grain instead of sawing planks. He switched to collecting wood,
  got one piece from the kiln at 74650 and started the repair at 74759.
  He spent it at 74921, lifting condition from 28.37 to 56.37 before the storm.
- **Lia's changed choice.** At 75547 she chatted with Quinn instead of
  attending the naming feast. The same leak still woke the household. Ivo's
  first different task came at 77124, gathering for Orla at berry bush 806
  instead of 827. He later collected wood at 77684 and completed a patch
  at 77763, lifting condition from 20.64 to 48.64. His second patch came
  after both original deaths.

**VERIFIED** In the original at 78057 Ivo's hunger and thirst drives both
exceeded the repair start threshold. The review still valued the existing
trip at 30.951. Bringing Basil berries scored 48.960, above the switch
threshold of 43.236. Ivo had last seen Basil outside at 77937. Basil went
inside at 77938. The attempted handover failed immediately across the
room boundary. Ivo kept his wood. No patch followed. Each finished patch in
the other histories took 52 ticks of work and spent one wood for 28 condition.
The activity ended as partial when there was no material for another cycle.

See [roof wear](../src/sim/world.ts), [cover and heat](../src/sim/needs.ts),
[care and repairs](../src/sim/options_work.ts), [reviews](../src/sim/decision.ts),
[contact](../src/sim/activities.ts) and [repair work](../src/sim/act_build.ts).

### Why Kai got a fever

**VERIFIED** Kai woke too cold at 78510 and repeatedly sheltered at home.
He carried a berry. From 79786 to 81867 eating it passed the initial checks.
Warmth below 14 made staying home the only remaining option at six fresh
decisions and 28 reviews of an activity in progress. All six fresh decisions
were indoors. Four preceded the fever. At 81914 his warmth had risen to 17.42
and fullness had fallen to 14.65. He chose the berry and finished eating at
81923, still indoors.

| Fever check at 81371 | Original | Kai changed | Lia changed |
|---|---:|---:|---:|
| Warmth | 0.078 | 10.640 | 10.645 |
| Fullness, recorded as hunger | 25.726 | 47.247 | 34.732 |
| Onset probability | 0.000898484 | 0.000299495 | 0.000299495 |
| Same draw | 0.000421074 | 0.000421074 | 0.000421074 |
| Fever began | Yes | No | No |

Warmth below 30 multiplied risk by four in **all three** histories.
Only the original also had fullness below 30, tripling that risk. Energy
was 100 in each. Removing either multiplier puts the original risk below
the draw. Kai ate at 79112 in the replay with his choice changed. In the
other he ate at 79125 and 80364. These histories also differed in food
deliveries, sleep and movement.

**VERIFIED** Cold took 80.929 health and fever took 19.071. The fever
label was set at 83471 when health fell below 20 during an illness check.
At 83952 cold took the last 0.009. The register retained fever.
This distinction matters when interpreting the existing death totals.
The recorded entry is unchanged.

See the [critical priority](../src/sim/decision.ts), [thresholds](../src/sim/constants.ts),
[fever check](../src/sim/illness.ts) and [register](../src/sim/lifecycle.ts).

### Why Lia's wood arrived late

**VERIFIED** Lia tended the shared fire at 77918 with her last wood and
laid out site 38040 at 77983. Fire 993 ran out at 78419. She woke too cold
at 78508. Until the fire was refuelled at 79115, she received fire heat
for zero of 696 ticks. In the other histories she received heat for 696
and 490 ticks in the same interval. She had already taken 802, 0 and 180
ticks of cold damage respectively by 79514, when the earliest lean-to was completed.

1. Lia had all four wood by 78906. Her plan still said to get wood. It
   reserved all four, and critical warmth postponed changing the step to
   delivery. At 26 site checks, including eight fresh decisions, the site
   calculation saw four needed, four carried and zero available to deliver.
   At 79201 building there ranked first in a review. The minimum time she
   had committed to resting had yet to elapse.
2. At 81992 the plan advanced to delivery. Hunger pressure still blocked
   site options. At 82619 the site calculation counted all four. Lia went
   to the hall, then started the delivery at 82823 and finished at 82984.
3. At 82985 building was available. Lia chose sleep beside fire 993. She
   woke too cold at 83049. Two warming actions completed at 83289 and
   83529. The fire stayed lit, yet warmth fell from 19.98 to 9.51 to 2.58.
   At 83529 the air was −8.61 °C. With rain and distance from the fire,
   her warmth was moving towards just 1.17.
4. At 84214 Lia died of exposure while heading to gather. Cold had taken
   101.989 health, offset by 1.989 recovery. The site still held all four
   wood and had zero work. Her one-person household dissolved. Maren began
   building on the public site at 84354 and completed lean-to 41489 at
   84459. Looking only for Lia's completed buildings misses that outcome.

**VERIFIED** All three sites were at (43, 40). In the Kai replay Lia first
received her own lean-to's protection at 81666, then slept under it at
85649. In the Lia replay those ticks were 79515 and 80262. The earlier
80179 record is the start of the sleep action, including travel. The lean-to
offers local cover even while awake. In both alternatives Lia also lost nine
health around a wolf encounter and took exhaustion damage.

See [shelter plans](../src/sim/intent.ts), [material claims](../src/sim/reserved_goods.ts),
[site options](../src/sim/options_work.ts), [warming](../src/sim/act_misc.ts),
[lean-to use](../src/sim/habitation.ts) and [household dissolution](../src/sim/households.ts).

## How much protection the shelters provided

**VERIFIED · arithmetic only** Reconstructing warmth from weather, cover,
fire, clothing, hearth and recorded hall increments reproduced all 67,368
live person-ticks exactly. A second calculation held the observed routes
and actions fixed. For Kai it substituted the damaged hut's insulation and
rain cover whenever the repaired hut was sound. For Lia it removed only
the thermal protection of her own lean-to. No other cover overlapped it
during those samples.

| Ticks of cold damage through each original death tick | Kai's choice changed | Lia's choice changed |
|---|---:|---:|
| Kai observed → damaged roof on the same route | 0 → 2,436 | 0 → 2,576 |
| Lia observed → no heat or rain protection from her lean-to | 1,642 → 2,133 | 1,707 → 2,031 |

**LIKELY** The roof's insulation mattered directly for Kai. Lia's earlier access
to fire also mattered. Her exposure had already diverged before any lean-to
could help. **UNKNOWN** Which interactions were necessary for survival, whether
Kai would have chosen to eat earlier, and how often either pattern occurs.
There is no additional independent sample, population benefit or gate pass here.

## Verification and scope

**VERIFIED** Local `main` at `ec6153446a259bc44f20b988a63a3cbff3e9ebcd`
contains rules 324. The uncommitted simulation was rules 331. The 1,398
input files matched the prior measurement. Isolated observers used the
[earlier recorded histories](file:///C:/dev/lw_labs/codex-20261219-1056/impact36/consequences.md).
The common save was recovered from day 12 through 31. All 19 additional
daily hashes and sizes matched. All 15 later daily checks passed hash,
size, stock conservation and reload checks. All three final saves matched
their respective recordings byte for byte. A separate check of options before
and after filtering matched the original saves for days 33–35 byte for byte.

[Local evidence and verification commands](file:///C:/dev/lw_labs/kai-lia-20261219-1826/README.md)
include the [measurements](file:///C:/dev/lw_labs/kai-lia-20261219-1826/evidence.json),
[per-tick data](file:///C:/dev/lw_labs/kai-lia-20261219-1826/ticks.csv) and
[checks](file:///C:/dev/lw_labs/kai-lia-20261219-1826/findings-checked.json).

## Proposed next action for Ryan's decision

Test whether Kai would choose to eat his own berry if it stayed eligible
while he was already inside and critically cold. Replay only this case in
isolation. Keep the same ranking, room, safety checks, food cost, time cost
and heat loss. Check his next choice, fever risk and outcome. The hold and
existing limits still apply. No repair or integration is authorised.
