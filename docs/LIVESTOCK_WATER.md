# Livestock water (rules 292)

Source: `src/sim/livestock_water.ts`, called from `livestockOptions`, `livestockMaterials` and the `animal_work` handler in `src/sim/livestock.ts`.

## What stood before

A trace of three fresh 60-day worlds at rules 290 (meadow, river, cinder; `C:\dev\lw_labs\animals\trace-*.out`) found that all 39 farm-animal deaths were neglect: health falls 0.025 a tick while an animal has no food or no water, and nothing heals it. 33 of the 39 died of thirst with food left. Every one was a household's animal. Wild ones stayed healthy. Every kept animal was dead by day 30 to 50.

The causes in the code at rules 291:

- A housed animal drinks only from its housing's store (`updateSheep`), and an animal in a barn, chicken cage or paddock away from its door never forages.
- A keeper was asked for water (`livestockMaterials`, the demand that leads to `fetch_water`) only once a dated memory said one of the household's animals was thirsty. Feed was stocked ahead (grain feed while the trough is below 6, hay for an animal about to be housed), water was not. The founders' coop (`founding_coop.ts`) starts with 3 water, which its chickens drink in the first days, and nobody refilled it. Its chickens died in it with food left.
- A keeper stocking housing kept one unit of carried water back, so a trip with two units left one.
- Stocking counted only unowned animals as about to be housed. Since rules 291 a household lays out a pen only for its own tethered animals, so such a pen was never stocked, and leading an animal in (`house`) waits for a pen stocked with feed and water for one more (`herd_value.ts` stockedForAnother). Animals were almost never housed.
- A tethered animal forages only within two tiles of its tether. Without water there it dies unless a keeper sees it thirsty in time.

## What 292 does

Four parts, switched separately. Rich worlds at rules 292 and later only. Nothing is saved and the rule makes no random draw.

- **ahead**: a keeper wants water whenever housing of the household has residents, or is being readied for an animal, and its remembered store holds less than the stocking target: two units per resident, two more while an animal is about to be housed. The thirsty-animal request still stands beside it. The keeper asks for the shortfall, at most four units (one fetch brings two to four), and one more while `full` is off since one unit is then kept back. The founders' coop is household housing with residents, so this part refills it; the separate `coop` part suggested for 292 was not needed.
- **own**: the household's own tethered animals without housing, of a species the housing takes, count as about to be housed when its feed and water are stocked, as unowned animals already did. This stocks hay, grain and prepared feed as well as water, because `house` needs both, so it is a part of its own and can be measured apart from water.
- **full**: a keeper bringing water to housing leaves all they carry, up to four units, not three less one. A keeper whose own thirst is below 40 still keeps one unit back.
- **tether**: a tethered animal of the household without housing, that its keeper has not seen for half a day and beside which (within three tiles) the keeper remembers no water, is taken water as a thirsty one is: the `water` animal work is offered and two units of water are asked for. Since the keeper acts on a memory, the animal may not be thirsty on arrival: with this part the work tops it up while it has less than 1.9 units, to at most 2 (the saved maximum). This uses the existing work rather than a new one. Leading a tethered animal to water was not chosen: there is no such work, and `house` already takes tethered animals into stocked housing once `ahead` and `own` stock it.

Below 292, and in authored worlds, the rules 291 code runs unchanged. At 292 with every part off, the options and requests are those of 291 (`tests/livestock_water.test.ts`).

Lab arms: `rich-no-livestock-water` (every part off, equal to 291), `rich-no-livestock-water-ahead`, `rich-no-livestock-water-own`, `rich-no-livestock-water-full` and `rich-no-livestock-water-tether`.

## Measured (29 November 2026, partial; corrected the same day)

Ryan stopped the measurement before the 120-day runs at 292 finished, so this is the 60-day trace only: three fresh worlds at rules 292 (`C:\dev\lw_labs\water292\trace292-*.out`) against the rules 290 trace (`C:\dev\lw_labs\animals\trace-*.out`). Each world starts with the same 10 farm animals. Births are deaths plus survivors less the 10 founders.

| World | Deaths 290 | Deaths 292 | Births 290 | Births 292 | Alive at day 60, 290 | Alive at day 60, 292 |
|---|---|---|---|---|---|---|
| meadow | 13 | 40 | 3 | 30 | 0 | 0 |
| river | 13 | 31 | 3 | 24 | 0 | 3 (two sheep, a goat) |
| cinder | 13 | 11 | 3 | 3 | 0 | 2 (a cock, a bull) |

An earlier version of this section said every farm animal died at 292 and gave river 21 births and cinder 1. That was wrong: it took deaths less founders as births and did not read the survivors. The figures above are from the traces' own lists.

What this shows: kept chickens lived long enough to breed many times over in two worlds, and five founders in two worlds lived to day 60, but no herd lasted: 32 of the 82 deaths were newborns dying at 1.67 days, and most of the rest were thirst in housing. Water ahead of need is not enough on its own. Not measured: the 120-day runs at 292, effects on people's thirst and time.

Still open (rules 293 and after): animals never heal; newborns start with no food or water; pens collapse and their animals are left tethered beside them; breeding pairs split across households; no wild regeneration.
