# Rules 303: only a wolf calls off a meal

`src/sim/meal_danger.ts`, one switched part (`wolf`), used by `src/sim/meals.ts` `mealTick`. Lab arms `rich-no-meal-danger` and
`rich-no-meal-danger-wolf`. Tests: `tests/meal_danger.test.ts` (staged). Pin: `tests/v303_continuation.*`.

## Why

Ryan, 2 December 2026: "yes" to the breakfast fix, repair R1 of the chain audit at rules 298
(`C:\dev\_claude_scratch\chain-audit-20261130\REPORT.md`). In its ten 90-day `?people=12` worlds, 107 of 235 shared breakfasts
were called off with "a wolf came near". In the 22 it inspected, only the household's own livestock stood near the table, with no wolf
and no deer.

## What stood before

`mealTick` calls off a shared meal that is being arranged, gathered for or eaten as soon as any animal stands within 6 tiles of the
table, at every rules version. Any animal counts: a deer, a hen in the coop beside the home, the household's own sheep in its paddock.
The reason given is always "a wolf came near".

## The rule (rules 303 and later, rich worlds)

Part `wolf`: only a wolf within 6 tiles of the table calls the meal off, with the same reason. Deer and farm animals no longer do.
People still see a wolf, flee it and defend against it by their own rules, and a host who leaves because of danger still ends the meal
(`meals.ts`, unchanged). This part only decides when the table itself is given up. Nothing is saved and nothing is drawn. Below 303,
in authored worlds and with the part switched off, any animal within 6 tiles calls the meal off as before.

## Measured (2 December 2026)

Six ordinary Normal worlds (arrivals on), 20 days each, from `createWorld` at rules 303. Arms: the rule on (control and two one-draw
nudges, the noise floor) and the rule off (`setMealDanger(false)`, the behaviour before 303). Observer and runs:
`C:\dev\_claude_scratch\meal303-20261202\` (`obs.ts`, `runs\`, `report.txt`). These are observations of one draw per arm, not rates.

Shared breakfasts, summed over the six worlds:

| arm | calls | eaten together | called off "a wolf came near" | called off for another reason |
|---|---|---|---|---|
| on | 221 | 152 (69%) | 3 | 63 |
| on, nudge 1 | 232 | 148 (64%) | 0 | 79 |
| on, nudge 2 | 207 | 135 (65%) | 1 | 67 |
| off (as before 303) | 220 | 61 (28%) | 107 (49%) | 48 |

Breakfasts eaten together, by world (on, nudge 1, nudge 2 against off): meadow 27, 33, 21 against 23; river 35, 34, 35 against 6;
cinder 22, 21, 22 against 4; aspen 20, 15, 14 against 8; gen-2 29, 23, 27 against 11; gen-4 19, 22, 16 against 9. In five of the six
the rule-off figure is below every rule-on draw. Meadow had only 4 breakfasts called off by an animal with the rule off, and its figure
falls inside the spread of the draws. The other shared meals: 10 called with the rule off, all 10 called off by an animal; 28 called
across the three rule-on arms, none called off by an animal.

Guardrails: nobody died in any of the 24 runs, and all 24 conserved. Adults below 30 hunger were 0.75% to 2.53% of samples with the
rule on and 0.69% to 1.85% with it off, the same range world by world (the largest gap is river, 0.83% to 0.99% on against 1.22% off).

## Checks

`tests/meal_danger.test.ts` 6 of 6. The full suite 4,639 of 4,639 (542 files, 1014 s). The rules 303 pin, recorded in a clean checkout of 1578c310: gen-2 at tick 48,000, 43 alive, 3 wolves, 44 breakfasts called, 29 eaten, 1 called off by an animal near the table, and a loaded copy continued 120 ticks to the same bytes.

## Limits and what is not shown

- Twenty days, six worlds. Nothing past day 20, no larger town.
- More breakfasts now reach the table, so more end for other reasons, mostly "no guest came". That chain is untouched here.
- A wolf is still judged by where it stands, not by what anyone at the table has seen.
- Not watched in the app.
