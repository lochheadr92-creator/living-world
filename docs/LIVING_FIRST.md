# The living before the dead (rules 299)

Source: `src/sim/living_first.ts` (the rule and its switch), called from `carcass.ts` (`carcassOptions`). Lab arms `rich-no-living-first` and `rich-no-living-first-living`.

Ryan, 30 November 2026: "continue down the list with defaulted answers", item 4, after a read-only trace of housed animals starving at rules 298 (`C:\dev\lw_labs\housed-hunger-20261130`).

## What stood before (rules 298)

From rules 269 the meat of a household's own farm animal that has died is recovered at a pull of at least 85 ("recover household livestock before it spoils"), whatever else the keeper knows. That is more than any care of the living animals is worth: prepared feed 47, feed left at the pen 52, feed asked for 52, water left at the pen 60, water the keeper reckons short 70 (rules 297).

The trace ran four rules 297 checkpoint saves for ten days at rules 298. In river from day 50, chickens died one by one of hunger in a coop whose single keeper knew the trough was empty. In his household's starving stretch, butchering the dead was the commonest thing that beat the feed (66 of 443 keeper decisions), and butchering took 22% of those keepers' time against 7% on feed work. Each death left a body, each body was butchered first, and the next animal died meanwhile.

## What 299 does

One switched part, `living`. While a person reckons, from their own memory, that housing of their own household holds animals they remember that will run out of feed within a day (`feedRunsOut`, grain or hay as the residents eat it) or will run out of water within a day (half of the two days of drinking that rules 297 `waterLow` asks for, since under two days is the ordinary state of a stocked pen), the meat of the household's dead animal is worth `LIVING_WAIT_PULL` (46), or the person's own need of the meat when that is more, and not 85. That is below every care of the living at its pressing weight (47, 52, 60, 70) and above most ordinary work. The body still decays on its old clock, and the amount a keeper takes from it is the same as before. What the person reckons is their own memory of the housing and its residents, not the real store: a coop remembered stocked keeps the pull of 85 even if the real store has since been emptied.

Nothing is saved and no random draw is taken. Rich worlds at rules 299 and later only. Below 299, with the part off, and in authored worlds, rules 298 is unchanged.

## Why 46 and not the body's ordinary worth

The first draft left the body at what any body's meat is worth to the person (their hunger, and 24 more with under two portions of food), so it often lay unbutchered for days. Rules 298 culls no animal while a body of the household's still holds meat ("the last body of ours is not butchered yet"), so in the meadow checkpoint run culls fell from 34 to 18 and hunger deaths in housing rose from 0 to 6. At 46 the body is still butchered as soon as no care of the living is on offer.

## Measured

Four rules 297 checkpoint saves (cinder day 80, cinder day 110, meadow day 90, river day 50), ten days each at rules 299, three arms and three runs a stretch: the part off (equal to rules 298), the first draft, and the rule as built (`C:\dev\lw_labs\living299-20261130`, probe and tables in `C:\dev\_claude_scratch\housed-hunger-20261130`; reps.mjs prints them). The three runs are the save as it is and the save nudged by one and by two random draws; the nudge by two came out identical to the unnudged run in several stretches, so each stretch has two independent draws, and the stretches differ by more than the arms do. These are observations of 36 runs, not rates. Sums of the four stretch means:

| | part off | first draft | rule as built |
|---|---:|---:|---:|
| hunger deaths in housing | 25.3 | 17.7 | 25.3 |
| thirst deaths in housing | 1.3 | 0 | 0 |
| culls | 124.7 | 90.7 | 110.3 |
| farm animals at the end | 218.7 | 255.7 | 234.3 |
| keeper time butchering (sum of four percentages) | 45.5 | 28.2 | 31.3 |
| keeper time on feed work (sum of four percentages) | 44.2 | 61.0 | 55.5 |
| meat spoiled | 53.7 | 37.7 | 66.0 |
| meat eaten | 519.7 | 398.3 | 483.0 |
| people hungry (sum of four percentages) | 4.9 | 5.9 | 4.8 |
| people who died | 0.7 | 0.3 | 0.3 |

The ledger was in balance in all 36 runs.

What it shows: the rule does what it says. Keepers whose living animals are short spend less time butchering (45.5 to 31.3) and more on feed work (44.2 to 55.5), and more animals are alive at the end (218.7 to 234.3). It does not show that housed animals starve less: hunger deaths in housing are 25.3 with the part off and 25.3 as built, and the stretches differ by more than that (river day 50 off: 15, 9 and 12). The first draft had fewer hunger deaths (17.7) but cut culls by a quarter, which is what the tuning to 46 repaired; at 46 the hunger deaths came back to where they were. The meat left lying (spoiled, 53.7 to 66.0) went up.

## Switch

`rich-no-living-first` (and `rich-no-living-first-living`, the same, as there is one part) puts the pull of 85 back at rules 299.

## Evidence

`tests/living_first.test.ts` (7), each with the contrast below rules 299: rules 299 is current and supported with one part; with the coop remembered out of grain the dead hen waits at 46 at 299 and is butchered first at 298; with water remembered short and grain for days it waits for the water; with the coop remembered stocked the pull of 85 stands, even when the real store has since been emptied; with the part off, and in an authored world, 299 offers and runs what 298 does; the lab arms remove the part and put it back; nothing is saved. `tests/v299_continuation.*`: the continuation pin.

## Not measured, and limits

- Whether the starving of housed animals falls over a longer stretch; ten days from a checkpoint, two real draws a stretch.
- What else holds a household's keeper from the feed: this rule moves only the dead animal's meat out of the way. A keeper with no grain to give still cannot feed anybody.
- Meat that lies longer spoils: spoiled meat went up from 53.7 to 66.0.
- The look in the app, and any ordinary-world measurement.
