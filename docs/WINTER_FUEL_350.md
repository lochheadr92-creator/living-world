# Laying in fuel before winter · rules 350

## What changes

A resident can remember the fuel seen in a hut or house, choose to bring
one spare unit back and put it into the home store. The existing seasonal
cue supplies the date. Spending, repair, cold, hunger, tiredness, physical
access and competing uses still matter. The deposit uses ordinary travel,
entry and nine ticks of work. The job, log and observed stock identify the
result. There is no seasonal grant, claim on other people’s work or
automatic refilling. The stock is still usable after spring arrives.

The provisional target is two logs of loose fuel, counting an offcut
bundle as half a log. Prefer offcuts and leave the weight of a five-grain
trip free. The base score is 30 with ordinary walking cost, a minimum of
8 and no new outdoor trip at night or in known danger. Require recent
firsthand stock and hearth observations within one day, warmth at least
55, hunger and thirst drives at most 30, energy drive at most 45 and no
critical need. Wait 320 ticks after a failure at the place. Leave wood
for a known household site or home below 60 condition. Keep active
delivery, hauling, project, fire and repair claims intact.

## Evidence

VERIFIED in [staged tests](../tests/winter_fuel_350.test.ts). On the
first trial with wood the choice to tend failed. Between seeing the
opportunity and starting it, Ada began planning a basket, claiming the
only log. Replaying the same decision with `rich-no-350` reproduces that
failure. A new tool plan now waits if it would take the last usable log
from an available hearth job in this room. Conversely, a newly claimed
unit is removed from discretionary winter storage options.

In the staged warm spell the ordinary ranking chose a deposit. In a
subsequent staged winter it chose to withdraw and burn the same kind of
fuel. Warmth rose within 180 ticks. The tests cover access, a changed
store, late commitments, loss, the end of the window, spring, an
exterior sight beyond door reach and both save formats. The first
exterior test stood at a door where the contents are visible under
rules 184. It now checks both distances.

UNKNOWN reliability or benefit across winters. The lab links deposits
and later use at the same home by item type. Loose goods have no
individual identity.

[Approved sequence](LIFE_PHASES.md) · `rich-no-350` · [continuation](../tests/v350_continuation.test.ts)
