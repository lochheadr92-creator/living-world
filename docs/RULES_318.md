# Rules 318: a world that answers

Five small parts, each behind its own switch (`src/sim/rules_318.ts`, gated by `RULES_318_FROM = 318`). All are
rich-only and all read state that already exists and is already saved. Nothing new is saved, no second grid is laid
down, and no random number is drawn anywhere in the part, so a world below 318, an authored world, and a 318 world
with the switches thrown are unchanged to the last digit.

The lab arms are `rich-no-318` (all five off, equal to rules 317) and `rich-no-318-<part>` (one part off).

## 1. Wolves learn from losses (`part wolves`)

A wolf bite within the last day makes the pack bolder. `recentWolfLosses` reads `world.deceased` for
`cause === 'wolf attack'` inside a rolling day (`WOLF_LOSS_WINDOW`), newest first, bounded by a lookback of 64.
`wolfLossBoldness` turns that count into extra chance for `hardship.ts wolfNerve`: +0.04 per recent death, bounded at
three (+0.12). No draw, no new saved field. A world below 318, an authored world, and the thrown part get 0, so the
wolf's own chance is exactly what it was.

## 2. Household / stockpile pressure (`part stores`)

A household whose own stockpile is thin is readier to lay out its first shared storehouse, and its food gathering is
worth a little more. `thinStores` reads the household food the simulation already counts
(`lifecycle.ts householdFoodPerHead`: the members' packs, the home store and the household's other buildings) against
the conception gate's own figure of three portions a head (`THIN_FOOD_PER_HEAD`), giving 0..1. `thinStorePull` adds
`THIN_STORE_LAYOUT_PULL` (6) to a first-storehouse layout and `THIN_STORE_PULL` (4) to a food gathering, scaled by how
thin. It is added in `decision.ts rankOptions` to the food tag and the `plan_site:` key. Children are not pulled.

## 3. Social tension / feud carry-over (`part friction`)

An open grievance, weighted by how sore it is and how fresh, and a fresh quarrel's stay-away, weigh on what that pair
does for each other. `frictionBetween` reads the relations already saved (`grievance.weight`, `grievance.since`,
`avoidUntil`) and returns 0..1. `social.ts willingness` subtracts `FRICTION_WILLINGNESS` (0.12) times it, so the one
asked is a little less ready to answer a request from the one they are sore at. No draw, no new state.

## 4. Trail / path reuse (`part trails`)

Spare time is drawn a little to the ground already walked over. `leisure.ts trailPull` reads `world.wear` only — the
same grid the renderer (`src/render/worn_paths.ts`) and the path cost (`pathfinding.ts tileCost`/`terrainSpeed`) already
use. No second per-tile grid, no new saved state. A tile whose floor coordinates fall outside `[0, W)` or `[0, H)`
pulls 0, the same as unworn ground, so an x past the east edge cannot wrap into the next row. It is added to the tilt
of a non-home haunt, so it changes *which* place spare time goes to, not the spare-time total (which `pickHaunt` keeps
at the old fallback on purpose).

## 5. Clear rejection / inspection reason (`part reasons`)

A declined request keeps short, clear words on the request itself instead of the raw reason code. `refusalReason`
translates the `evaluateRequest` decline reasons (`already promised elsewhere`, `too pressed by their own need`, …);
an unknown reason, and any world below 318 or with the part thrown, keeps the raw code exactly as before. It is applied
at the one place a request is answered (`social.ts`, the decline branch), so the words land on `Request.note` and reach
the inspector and the request record.

A failed attempt whose activity kind is `fuel_fire` is a personal promise attempt, the same record as `visit`, `give`,
`repair`, `build`, `deposit`, `return_tool` and `haul`. Loading a save accepts it (`validatePromiseOutcomes`). Before
this, a world the engine itself wrote was refused with `Invalid personal promise attempt`.

## Limits

- Not measured in an ensemble. The parts are small and bounded, but how often anyone notices them in an ordinary
  unstaged world is open.
- The trails part changes which haunt spare time goes to; it does not change the spare-time total, by design.
- The friction part reads only what the relations already hold (a grievance, a stay-away); a courtship refusal is not
  separately memory-kept, so it carries friction only while the pair is still avoiding each other.