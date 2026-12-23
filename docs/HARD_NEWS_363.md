# Rules 363: hard news

## Before

- Somebody who found a shore dry kept away from it for half a day and told nobody. Water had no entry in what people pass on (`news.ts`).
- A dry spell, a lean season and a flood gave their thought to every living person on the tick they began.

## Change (`src/sim/hard_news.ts`)

**Shore.** A low or dry shore seen less than half a day ago can be told in an ordinary talk, in the hall, or where news is passed. At most one shore is chosen per talk. The telling covers other places the speaker knows within 8 tiles that are in the same state. Each keeps the date and first witness it had, so passing it on never makes it fresher. A newer sighting of a dry shore corrects an older memory of it. The listener then avoids it through the existing `rememberedDry` and `rememberedWaterCost`; nothing was added to the ranking.

**Season.** The thought comes to somebody awake who has seen a wild bush, wild grain or a field for themselves at least a quarter of a day after the season began, or flooded or recovering ground after a flood. Otherwise it comes when somebody who knows tells them. Relief at the end goes to those who felt it.

## Limits

- Wells and stored water are not covered. That water has come back is not told; the memory of a dry shore simply runs out after half a day.
- The thought still ends when the season really ends, which nobody could know in advance. That was so before.
- The public event line ("A dry spell sets in") is for the viewer and still appears at once. Winter is unchanged.
- These thoughts change mood. No new preparation follows from them.
