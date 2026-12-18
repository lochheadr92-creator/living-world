# Cart lifecycle baseline at rules 323: method, written before the run

Written 19 December 2026, before any baseline run started. The run is observational. It changes no behaviour and tunes nothing.

## Pinned inputs

- Source: an isolated worktree at commit `509cc983` (rules 323, `CURRENT_RULES_VERSION = 323`), detached, so work on rules 324 cannot touch it.
- Worlds: the registered ordinary seeds `meadow`, `river` and `forest`, `currentWorldSettings('normal', seed, { immigration: false })`, 45 simulated days each (108,000 ticks). One process per seed.
- The observer script is `scripts/cart_lifecycle_baseline.ts`. Its source hash and the hash of every file under `src` are recorded before the run and checked after it. A mismatch voids the run.
- Observer purity: every 2,400 ticks the world is serialised before and after the observer reads it. Any difference stops the run.

## Written to disk as it goes

Each event is appended to `events.jsonl` the moment it happens. A daily line is appended to `daily.jsonl`. `progress.json` is rewritten each simulated day. A run that dies keeps everything written up to that day. A final `report.json` is built from the JSONL by a separate analysis script, so the analysis can be redone without a rerun.

## The ten measures

1. Demand to adoption rate. Every 240 ticks each adult is asked whether a cart is among their demands. Count samples with demand, distinct people with demand, and distinct people who adopted a cart plan (an intention that makes a cart). Rate = people who adopted / people who showed demand.
2. Adoption to completion rate. Cart plans adopted, and how each ended: completed (a cart exists from it), dropped, expired or still active at the horizon.
3. Failure and abandonment reasons. The recorded end reason of each cart plan, the outcome and detail of each failed cart haul, and the reason a cart broke or was lost.
4. Time to first completed cart. Tick and day of the first cart in the world, and of each later one.
5. Materials transported per trip. Weight moved per hauling trip, by trip kind (cart haul and hand haul) and by destination type.
6. Walking time and distance. Ticks spent in travel and tiles walked per trip, split by leg for cart hauls.
7. Loading and unloading overhead. Ticks spent in the work phase of a trip (taking hold, loading, unloading) as a share of the trip.
8. Construction completion times. For each building site, ticks from first sight to completion, and whether a cart delivered to it.
9. Cart utilisation and idle time. For each cart, per day: ticks being pulled, parked loaded, and parked empty (idle).
10. Net productivity against matched controls. Weight delivered per 100 ticks of whole trip, cart trips against hand trips.

## Matched controls and their limit

The control is within the same world: hand-hauling trips made to the same kind of destination. A cart trip is matched to hand trips by destination type (site, store, workshop, other) and straight-line distance band (under 10 tiles, 10 to 25, over 25). A cell is reported only when both sides have at least 5 trips. This is not a randomised comparison. People who pull carts are not chosen at random and their destinations are not either. A matched difference here is a description, not proof that carts cause it. A control arm with carts removed would change behaviour, so it is not part of this baseline.

## What counts as a benefit (fixed now)

A cart is shown to help only if, in matched cells with enough trips on both sides, all three hold across at least two of the three seeds:
- Weight per 100 trip-ticks is higher for cart trips, including loading and unloading ticks.
- Tiles walked per unit of weight moved is lower for cart trips.
- Sites reached by a cart finish no later than comparable sites with hand deliveries only, where there are at least 3 of each by building type.

If the cells are too small, the answer is "not enough trips to say", and that is reported as such. A seed with zero carts built contributes demand and adoption data only.

## What is reported even when it is unwelcome

Zero carts built, cart plans that never finish, and carts that break are results. Nothing is adjusted to make them look better.
