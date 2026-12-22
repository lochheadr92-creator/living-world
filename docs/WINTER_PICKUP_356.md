# Keeping supplies for use · rules 356

## Why the fuel kept moving

VERIFIED in the 36-day rules 350 observation. In forest control, 902
stored wood at 69779, collected it at 69789 and stored it again at
69799. Two other cases replayed from day 12 with matching daily hashes
and resource accounts. In forest nudge 3, 908 fetched two offcuts from
6712 for fire 895 at 43300. After succeeding at 43309 the resident put
one back at 43319 and then the other. In forest nudge 2, 3672 kept
collecting wood for sheep care and returning it to 8359. The preparation
option treated carried material as spare even when the resident had just
fetched it to use.

## Change

In [winter_pickup.ts](../src/sim/winter_pickup.ts) the decision and
the transfer check the same evidence. Keep the wood required by the
person’s existing animal care calculation. Keep a matching personal
last successful withdrawal at this store for less than one day, or
until a later success replaces it. A low fire fetch from a store is
for offcuts. Wood from a tree has no such receipt. This uses no new
saved fields, world knowledge or change to earlier balance values.

## Evidence and limits

VERIFIED in [the focused tests](../tests/winter_pickup_356.test.ts).
A staged resident really burned both offcuts. The checks cover spare
wood, a late competing need, the earlier version, removal and reload.

In two 250-tick forks from 43298 and 46180 the earlier version and
removal at 356 repeated the unwanted trips. With 356 both loops stopped.
See `check356final`, `fuel-repeat.cjs`, `wood-repeat.cjs` and
`fork-fuel.cjs` in [the evidence directory](file:///C:/dev/lw_labs/life-20261221-0426/).
The first person did other work and did not finish heating the room in
that interval. The second kept withdrawing grain and depositing it as
food. That behaviour also occurred with winter preparation removed.
The separate grain decision remains with Ryan. No food rule changed.

UNKNOWN ordinary reliability, net effect on heat or survival and Ryan’s
acceptance. See [the comparison record](LIFE_PHASE_RESULTS.md).

[Approved sequence](LIFE_PHASES.md) · `rich-no-356` · [continuation](../tests/v356_continuation.test.ts)
