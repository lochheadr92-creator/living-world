# Batch W: walking and free time

Work list items W1 to W5, 26 December 2026. The earlier diagnosis at rules 358 is in `C:/dev/lw_labs/plan-20261222/reports/trips-and-carts.md`.

## The bars, written before any reading

The batch is judged on free time: company plus leisure at it, as a share of waking time, for people of 12 and over (`scripts/free_time_report.ts`). The target is 30%. Walking is in minutes a person a day.

Each item is compared with the same worlds and the item switched off, pooled over four new worlds (meadow, river, gen-1, fern, arrivals on) at days 12, 24, 36 and 48, two days each. One run an arm. Conservation must hold.

| Item | It works if | It did nothing if |
|---|---|---|
| W2, call across | minutes spent walking to somebody "too busy to stop" or "already talking" fall by a third or more, and gifts given and talks held do not fall by more than 10% | they fall by less than a third |
| W3, water at home | some drinks on waking come from the store at home, and fetching grows by less than drinking walks shrink | no home holds water, or fetching grows by as much |
| W4, a full yard cleared | walks to a workshop that end in "no room" at least halve, and a cart can be built from a yard that was full | they do not halve |
| W5, lab test only | company plus leisure rises 8 points, with jobs finished and food held reported beside it | it does not |

If an item misses its bar, that is written here and Ryan decides whether it stays.

## W1. The reading at rules 369

To be added.

## W2. Calling across (rules 370, `src/sim/call_across.ts`)

Somebody used to cross the ground and learn at arm's length that the other was too busy to stop. Now, with the other in sight and between 3 and 8 tiles away, they raise a hand and call. The answer is the one they would have had on arrival (`acceptsTalk` in `src/sim/social.ts`).

- **A nod** is kept until they arrive, and is not decided again. Somebody walking past within 4 tiles waits for them.
- **A shake of the head** ends it where they stand. The same person can be tried again after the time a refusal has always taken.
- A warning goes over whatever the answer, and so does somebody plainly starving or parched.
- The nod is an ordinary dated note of the one who gave it, saved with them. Switch: `rich-no-call-across`.

Limits: nobody calls into or out of a house, and somebody first seen from further away walks until they are within 8 tiles. A person can still start another talk between nodding and being reached.

**Result: it meets its bar.** Four new worlds, days 12 to 48, one run an arm.

| | Before | With it |
|---|---|---|
| walks to somebody too busy or already talking, minutes a person a day | 11.6 | 4.2 |
| talks held, a person a day | 1.78 | 1.87 |
| gifts given, a person a day | 0.29 | 0.34 |
| all walking, minutes a person a day | 529 | 521 |
| free time, share of waking time | 13.8% | 13.6% |

The minutes saved went on other work and walking, as the November tests led us to expect.
