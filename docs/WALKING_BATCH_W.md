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

Tool: `scripts/day_reading.ts`. New worlds: meadow, river, gen-1 and fern at days 12, 24, 36 and 48, two days each. Old towns: saves of aspen and cedar at day 120, aspen at day 240, meadow and river at day 48, raised to rules 369. One run each.

| Minutes a person a day, people of 12 and over | New worlds | Old towns |
|---|---|---|
| free time, share of waking time | 13.8% | 14.0% |
| walking | 529 (57% of waking time) | 561 (62%) |
| walks that came to nothing on arrival | 48 | 63 |
| walks turned back part way | 87 | 117 |
| walking to somebody too busy or already talking | 11.6 | 13.5 |
| walking to a workshop with no room | 3.9 | 0 |
| walking to a drink | 41 | 59 |
| homes with any water in them | 0.2% | 0.2% |

**Which walks.** In new worlds the largest are putting things in a store (94 minutes), gathering (77), going to bed (43), drinking (41) and going to talk to somebody (29).

**Why so few things are put down at a time.** Seven walks to a store in ten leave two units or fewer. Of those walks:

- 41% left everything the person had of it;
- 41% kept one or two back for themselves;
- 12% set out to leave more, and less was taken;
- 5% kept more than two back.

The walk before it was most often a gathering or another delivery of two units or fewer. So the loads are small because little is picked up at a time. People are not holding much back at the store. Carrying more on each trip would have to start at the gathering end. Nothing in this batch does that.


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

## W3. Water at home (rules 371, `src/sim/home_water.ts`)

People could always drink from a store at home, and no home ever held any water. Now somebody already standing at a well, with nothing pressing, draws up to three more for the house when they remember its store as half empty or less. They set it down when they next come in at their own door. Nobody makes a journey for it. A household likes to have a drink each by it, from two to six. Switch: `rich-no-home-water`.

The first version ran only in the afternoon and was wanted too little. It put water in 7% of homes. The one below replaced it.

**Result: it meets its bar.** Same four worlds and days, with calling across on in both.

| | Before | With it |
|---|---|---|
| homes with water in them | 0.3% | 42% |
| drinks on waking that came from the store at home | 1 of 558 | 160 of 482 |
| walking to a drink, minutes a person a day | 43.4 | 23.5 |
| fetching water, minutes a person a day | 12.1 | 13.1 |
| all walking, minutes a person a day | 521 | 499 |
| free time, share of waking time | 13.6% | 14.9% |
| gifts given, a person a day | 0.34 | 0.27 |

Old towns gain less: 28% of homes hold water in aspen and cedar over the four days after a day-120 save was raised to these rules.

Limit: two drinks on waking in three are still taken at a well.

## W4. A full workshop cleared (rules 372, `src/sim/full_yard.ts`)

A workshop holds a fixed weight. River's timber yard stood at 67 to 69 of 70 for weeks with twenty wood, twenty offcuts, nine fibre and a finished sawing that could not be put down. People went on walking there.

- **They remember it as full.** Whoever saw the workshop in the last half day neither goes to work there nor brings anything for it, when by their own record the product would not fit.
- **Somebody clears it.** A person its stock is open to takes a load away: offcuts first, then fibre, wood and stone beyond what two batches need. Offcuts are stacked at home for the hearth.

Switch: `rich-no-full-yard`.

| | Before | With it |
|---|---|---|
| walks to a workshop with no room, minutes a person a day | 2.58 | 0.05 |
| arrivals at one, over 32 days in four worlds | 76 | 1 |
| days a timber yard stood full, four worlds to day 50 | 44 | 4 |
| carts built, four worlds to day 50 | 9 | 12 |
| all walking, minutes a person a day | 499 | 508 |
| free time, share of waking time | 14.9% | 14.7% |

**Result: it meets the first half of its bar. The second half turned out to be a poor test.** The bar asked that a cart can be built from a yard that was full. It can, and it could before. To look, worlds were run with the clearing switched off until a yard had filled, then switched on.

- gen-1's yard had stood full for weeks. With clearing on from day 45 it turned out a cart on day 52. Left alone it turned one out on day 57.
- River's yard, with clearing on from day 42, turned one out on day 44. Left alone, on day 45.

So a full yard delays a cart and does not stop it. The rise from 9 carts to 12 is nearly all gen-1, which went from 1 to 8. River went from 3 to 0, and fern and meadow hardly moved. One run an arm cannot say that clearing brings more carts.

Two people died in river with it and none without. Both were killed by a wolf, on days 9 and 46.

## W5. A free block in the day (lab test only, nothing built)

Approved as a lab test after W1 to W4. The gate was put into the lab's own copy of `src/sim/decision.ts`, so nothing in `src/` changed. From a fixed hour until dark, people of 12 and over with nothing critical and no danger about were offered no new stocking, making, building, field or exploring work. What they were already doing stayed offered. Fires, meals, animals, water, care, repairs and promises were never touched. Two hours were tried: from 0.62 of the day and from 0.50, which is midday.

New worlds ran under ordinary rules 372 to day 34, then with the gate, read at days 36 and 46. The day-120 saves of aspen and cedar had the gate from the first tick and were read over four days.

| | New, no gate | From 0.62 | From midday | Old towns, no gate | From 0.62 | From midday |
|---|---|---|---|---|---|---|
| free time, share of waking time | 14.5% | 15.6% | 19.1% | 14.1% | 16.8% | 19.5% |
| jobs finished, a person a day | 6.7 | 5.5 | 4.5 | 5.9 | 5.2 | 4.3 |
| food held, units a head | 11.2 | 10.4 | 8.9 | 13.3 | 13.1 | 12.1 |
| walking, minutes a person a day | 518 | 502 | 485 | 579 | 562 | 551 |

**Result: it misses its bar in both.** The bar was 8 points. Half of every day closed to new work gave 4.6 points in new worlds and 5.3 in old towns, for a third fewer jobs finished in new worlds and about a quarter fewer in old ones. River held 4.4 a head at day 46 with the midday gate and 6.2 without. River lost one person with either gate and two without. Cedar lost two in every arm. No new world was run past day 48, so a longer cost in food is unknown.

## What the batch did for free time

Free time went from 13.8% to 14.7% in new worlds, and the target is 30%. Walking fell from 529 to 508 minutes. Each rule did the job it was given. The minutes it saved went on other work, and closing half the day to new work did not turn enough of them into company or leisure either.
