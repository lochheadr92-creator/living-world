# What a helper can learn about food left at a home

Rules 307, 3 December 2026. In the rules 306 `willow` run, Sofia tried to hand two berries to Abel. His pack was full. She completed the promise at his hut at tick 56229. Her private completion record contained the commitment and activity IDs. Abel, elsewhere, immediately got a log message naming the berries. His decision-making memory still recorded only the original promise. At tick 56255 he drew grain for a meal from a different building.

## Delivery and use

The ordinary deposit handler measures how much actually moved into the store. When that transfer finishes the commitment, Sofia can remember the building, item and quantity of that final transfer. Abel can learn the details by seeing the deposit or hearing Sofia report it in person. Hearing a report can end his expectation of further delivery. His personal handover count still measures what reached his hands.

If his older memory of his own home shows no food, a delivery report newer than that memory can make the home eligible for his ordinary eating decision for one day. The usual hunger, travel, access and failed-trip checks apply. Arriving and finding the store empty is a possible outcome. A later exterior sighting can conservatively suppress this extra reason to check because the existing building belief uses one timestamp.

Abel can remember that eating the same kind of food from that store relieved his hunger. This requires a real portion and a positive change in hunger. The personal evidence is linked only when there is one matching recent known delivery. Sofia can witness a directly eaten store portion in the same space, or hear Abel's firsthand account during a later conversation. Only Abel experiences his hunger relief directly. Store inventory is pooled, so neither account identifies which person's individual berries were eaten.

The record covers the transfer that finished a promise. Earlier partial deposits are not reconstructed. A deposit alone, another person's withdrawal or food eaten at another home cannot generate a benefit report. The existing relationship history displays the evidence and its source. These changes leave the choice of whom to visit, what to eat and whether to help again to the inhabitants.

## Verification method

The ordinary comparison used the natural `willow` world, 28 founders, arrivals enabled and the same three founder partnerships as the earlier run. The first cutoff was 24 simulation days, with six additional days for later contact. The observer recorded activity starts and endings, private request memories and physical stock transfers. Rules 306 was run both with the original code and with the revised executable. Rules 307 was run from the same seed without assigning any activities.

## What happened in the 30-day comparison

All six founders lived to tick 72000. At day 24 they had begun 2657 activities. By day 30 they had begun 3395 and ended 3391. The matched runs produced identical activity starts and endings for the six, their observed partner-sourced place reports, recorded transfers involving them, and daily relationship snapshots. Conservation checks passed at every day boundary and at termination.

| Couple | Activities explicitly targeting the partner | Promised transfers deposited at the partner's home | Subsequent meal feedback between partners |
| --- | ---: | ---: | ---: |
| Ivy and Lars | 14 | 0 | 0 |
| Tessa and Vik | 13 | 0 | 0 |
| Sofia and Abel | 16 | 1 | 0 |

Abel asked Sofia for food at tick 55951. Her handover failed because his pack was full. At tick 56229 she deposited two berries at hut 5363 while he was 4.72 tiles away. At tick 56255 he drew grain for a meal from building 10645 and finished eating at tick 56264. He returned to hut 5363 and deposited one stone at tick 56328. Seeing pooled stock gives him no evidence of who put it there. His expectation expired at tick 57838. Hut berry stock fell from two to one at tick 58019, with no identified consumer for that decrease. Bea withdrew the remaining berry at tick 58143 and ate it at tick 58152, gaining 11.98 hunger points across the tick. At tick 60155 Sofia tried to take him grain, but the visit ended because he was inside a different space. She had no recipient account of the berries when she made that choice.

The staged tests exercise a successful in-person report, a real paid meal, use learned from the eater, save/load and restricted visibility. From-seed evidence for these couples stops before Abel learns the location. One seed cannot estimate how often other couples close this loop.

A delivery report can change the recipient's food options. Rules 307 retain the helper's subsequent meal evidence for inspection. [Rules 308 and the multi-seed comparison](HELPER_FOOD_CHOICE.md) connect that evidence to a later food delivery.

The seven focused suites passed 82 tests, including the five new doorstep cases. A separate compatibility run passed all 56 tests across seven files, including the rules 306 continuation and ordinary-world goldens. These groups overlap. All captured fields of the 30-day rules 306 trace also matched the pre-change executable. TypeScript passed. This verification did not include the full test suite.
