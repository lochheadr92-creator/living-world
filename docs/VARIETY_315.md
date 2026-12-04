# Rules 315: seasonal gatherings, spare time, and a sharper map

A rich world at rules 315 gains three small beats and three spare-time plays. A new woodlands, rocky-ridges or lake-country world also starts with a more distinct ground. An ordinary map is laid out as before.

## What was already there

A harvest feast is called once 25 units of grain have been brought in (`noteHarvest`). The market and the yearly traditions already gather people at the hall or the fire. Children already play guessing games and, from rules 211, play alone at stones, bugs and sticks. The evening fire already has its own story. The five landscapes already differ: woodlands are thicker, ridges stonier, lake-country wetter.

## What this adds

Both outcomes use one gate, `hasVariety` in `src/sim/variety_315.ts`: rich dynamics, rules 315 or later, and the lab switch on.

- **A gathering that does not spend food.** On the first autumn day (day of year 6) a harvest supper is called when grain is already in a building store or a living pack. The grain is only read. On the first winter day (day of year 8) a first-frost gathering is called at the same hall or fire. When an apprenticeship is completed, a short recognition is called for the pupil. Going scores about 16, and it is not offered once hunger or thirst is below 55 or energy is below 40, so a meal, a drink or a rest still wins. Eight people at a supper or a frost gathering can found that tradition. A recognition does not. The older harvest feast is untouched.
- **A spare hour when nothing presses.** A child may play tag with another child within 6 tiles. Anyone older may skip stones on sand or grass with water one or two tiles down, within 6 tiles. An elder may tell a story in the evening beside a lit fire, with somebody within 5 tiles. Each is the ordinary wander, lasts 80 ticks, and on finishing lifts the mood of the player and of a partner still nearby. Nothing is picked up or put down. The poses are drawn in `src/render/characters.ts` from `activity.data.play`.
- **A new map with a personality.** Woodlands lower the forest threshold by 0.08. Rocky ridges lower the rock threshold by 0.09 and place twice the ore veins. Lake-country asks for 1.6 times the fishing spots and up to four wild-grain stands on a wet shore. Those stands are initial stock, so the ledger still balances. Ordinary and open plains, and every world below 315, add nothing and draw nothing extra. The lab arm `rich-no-variety` removes the gatherings, the plays and the map bias together.

## What was checked

`tests/variety_315.test.ts` locks the rules 314 worldgen hashes and a 40-step hash recorded before this change, and checks that rules 315 runs the new beats with the ledger in balance. No ordinary unstaged world was measured for how often anyone goes. The page was not watched.

## Limits

The supper does not cook or serve the grain. The story is not the evening fire's chronicle retelling. Shore grain is wild grain, not a new reed item. A save from 314 stays on 314 until somebody raises its rules version.
