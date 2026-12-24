# Rules 363: hard news

## Before

- Somebody who found a shore dry kept away from it for half a day and told nobody. Water had no entry in what people pass on (`news.ts`).
- A dry spell, a lean season and a flood gave their thought to every living person on the tick they began.

## Change (`src/sim/hard_news.ts`)

**Shore.** A low or dry shore seen less than half a day ago can be told in an ordinary talk, in the hall, or where news is passed. At most one shore is chosen per talk. The telling covers other places the speaker knows within 8 tiles that are in the same state. Each keeps the date and first witness it had, so passing it on never makes it fresher. A newer sighting of a dry shore corrects an older memory of it. The listener then avoids it through the existing `rememberedDry` and `rememberedWaterCost`; nothing was added to the ranking.

**Season.** The thought comes to somebody awake who has seen a wild bush, wild grain or a field for themselves at least a quarter of a day after the season began, or flooded or recovering ground after a flood. Otherwise it comes when somebody who knows tells them. Relief at the end goes to those who felt it.

**Rules 367: the sign has to look poor.** At 363 any bush, wild grain or field seen six hours into the season was enough, even a bush holding all its berries, so people still knew by the calendar. From 367 the bush or grain has to be nearly bare: a quarter of what it can hold, or less. A field no longer counts, because what a person remembers of a field does not say how the season treats it. Floods are unchanged. Switch `rich-no-poor-sign`.

## Limits

- From 367 a bush picked bare by somebody looks the same as one the season left bare. Either counts, but only while a season is under way.

- Wells and stored water are not covered. That water has come back is not told; the memory of a dry shore simply runs out after half a day.
- The thought still ends when the season really ends, which nobody could know in advance. That was so before.
- The public event line ("A dry spell sets in") is for the viewer and still appears at once. Winter is unchanged.
- These thoughts change mood. No new preparation follows from them.

## Ordinary worlds

Measured 23 December 2026 with `scripts/batch_362_observe.ts`, one draw per arm. Output: `C:/dev/lw_labs/batch-362-20261223`.

- **Season**, four fresh worlds to day 60: 1,328 times somebody came to feel a season or a flood, and 195 of those were by being told.
- **Shore**, the same four worlds: never told, because no shore ran low. In rules-358 saves shores run low only in older, larger worlds. From the aspen save of day 180, with a shore low throughout, 7 shore reports reached 2 people in a day and a half. In meadow, low for a third of a day from day 228, none was told. Most people see the same lake for themselves, so there is rarely anybody left to tell. No dry shore was met, and no benefit is claimed.
- **Rules 367**, 24 December 2026, `scripts/batch_r1_observe.ts`, four fresh worlds to day 60, one draw per arm, dry spells and lean seasons only. With the rule 80 of 889 were by being told, against 2 of 897 with it off. Nearly everybody still finds out, because a bare bush is seldom far away. Output: `C:/dev/lw_labs/batch-r1-20261224`.
