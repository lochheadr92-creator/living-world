# People act on what they know of each other (rules 373)

Work list item 5, 27 December 2026: G24, G26, G31 and G32, what was left of G94, and G33 in the viewer. The four pieces fix the same fault, a decision that read another person's true state, so they are one change with one rules number. Code: `src/sim/known_people.ts`.

| Part | Before | Now |
|---|---|---|
| `teller` | Asking somebody to watch a child or attend a birth copied the asker's sighting as if the helper had been there. An answer resting on hearsay was given as the answerer's own sight. | The note names who told it. Past one mouth it also names the first witness and counts the mouths, and the answerer says they were told. |
| `dependant` | Who relies on somebody came from true health, seen or not. | A child by age. A grown person when they look hurt now, or were seen hurt lately and the worry is still held. |
| `sites` | Planning a building read the world's list of sites, so a housemate's new site was known at once. | Only sites seen or told of count. The ground still refuses a second one, and whoever is refused leaves that kind of building alone for a day. |
| `home` | A bed or a portion could be asked of a stranger because the game knew they lived behind the nearest door. | Asked only of kin, somebody no longer a stranger, or somebody met inside that home. |

The person card now shows the first witness and the number of people for remembered places and sightings that came through more than one (G33).

Lab: `rich-no-known-people` removes all four parts, `rich-no-known-people-<part>` one. Worlds below 373 are unchanged.

## Looked at and left alone

The ledger also named `lifechanges.ts`, `birth_help.ts` and `facilities.ts` for G26. The first two compare a person's own household with somebody else's, or are asked by the woman's own housemates, who know who lives with them. The third is an owner letting somebody in. None needed changing.

## Ordinary worlds

`scripts/known_people_reading.ts`, one run an arm. Output: `C:/dev/lw_labs/batch-b5-20261227`. New worlds are meadow, river, gen-1 and fern to day 30. Old towns are the day-120 saves of aspen, cedar, meadow and gen-1, raised from rules 358 and run for four days.

| | New, on | New, off | Old, on | Old, off |
|---|---|---|---|---|
| asked for a portion from a neighbour's home | 776 | 991 | 954 | 1,124 |
| asked for a bed | 270 | 305 | 451 | 545 |
| buildings laid out | 371 | 356 | 66 | 69 |
| turned back: the household already had a home under way | 24 | 27 | 5 | 4 |
| deaths | 0 | 1 | 3 | 3 |

- **`home` acts often.** Both asks fell in all four old towns. In new worlds portions fell in three of four and beds in three of four.
- **`sites` does not send people round in circles.** Refusals over a housemate's home stayed about the same.
- **`teller` never came up.** Nobody was asked to watch a child or passed on a sighting with the rule on, in 120 new world days and 16 old town days. One told sighting appeared with it off. The channels themselves are rare. The part is kept because it makes a record honest and costs nothing when unused.
- **`dependant` made almost no difference.** No grown housemate was truly in need and unknown to their household at any reading, in about 200,000 pairs read with the rule on. In old meadow somebody looked hurt but could manage, at 18 readings.
- Step time was within the spread of the runs: 26.6 and 26.4 ms in aspen, 21.4 and 21.9 in cedar. Goods balanced in every run.

One run an arm cannot show an effect on deaths, food or growth, and none is claimed.

## Limits

- Being past strangers stands for having been told where somebody lives. If they move, it is known at once.
- An adult who looks hurt (health under 60) counts as relying on others. True need used to start at 35, or 70 for an elder.
- An elder who is frail but does not look hurt is no longer counted.
