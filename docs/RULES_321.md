# Rules 321: a portion for the trip, a failing roof, and a promise said aloud

Three parts, each behind its own switch (`src/sim/rules_321.ts`, gated by `RULES_321_FROM = 321`). All are rich-only.
A world below 321, an authored world, and a thrown part keep the old departure, the old sleep, and the old silent deadline.

The new mechanic is saying, in passing, that a promise cannot be kept. The same version takes one portion before a long
trip, using the household-store claim from rules 320, and wakes sleepers when the roof they are under starts to fail,
which is the shelter chain rules 319 already stands them on.

Nothing new is saved. No random number is drawn. No food is minted, and a collapse still destroys the building on its own.

The lab arms are `rich-no-321` (all three off, equal to rules 320) and `rich-no-321-<part>` (one part off).

## 1. One portion before a long trip (`part travel`)

A haul, a layout (`plan_site`) or a gather whose place is at least 16 tiles from the household home, the same
distance rules 319 already calls distant, takes one portion as it starts. The person has to be at that home
(indoors there, or within 3 tiles of the building). Someone already out of reach does not receive the food.

The portion is one unit that nobody has spoken for. A meal, a care errand or a winter reserve (rules 320) is left
in the store. Raw grain is passed over while any other unclaimed food is there, and among the rest the more
perishable unit is the one taken. The home is a lean-to, a hut or a house. A public storehouse is not used.
A pack that already holds food, or that has no room, takes nothing from the store. The ledger says
`Took one portion of milk before setting out.` or `The food at home is already spoken for.`

## 2. Wake when the roof starts to fail (`part leak`)

Rain above 0.3, or any storm, wears a building down on the existing decay. The tick that carries its condition
from above 25 to 25 or below, while the building is still standing, wakes whoever is asleep under it. Asleep
means the sleep pose or a sleep activity, and either they are indoors there or the sleep is aimed at that
building. The ledger says `the roof above me is starting to fail`, the sleep ends, and they are stood up so
the next decision can look for shelter. A later collapse at condition 0 is unchanged, and it is not also this wake.

## 3. "I can't make it" (`part excuse`)

An active promise is overridden when the helper is starving (hunger below 13), when the activity is care of a
child the helper can see who is hungry (hunger below 42, the same line a face already shows), cold or hurt,
or when the activity is a roof repair during a storm. Care is the activity's care recipient, or the person a
care supply is going to. A gift or a visit aimed at a child is not that care, and a child out of sight is not
read. If that helper is within 2.8 tiles of the promisee, in the same indoors or outdoors, and is not asleep and not already in a
conversation, they say `I can't make it`. The promise becomes `interrupted`, with the reason
`I am too hungry to do it`, `a child needs me first`, or `the roof will not hold in this storm`. The request
is settled the same way. The promisee loses 0.5 trust and 0.2 affinity. No grievance is opened.

A promise the helper is still carrying out (the activity names that commitment) is not overridden. A promisee
farther than speaking range is not told, and the deadline is then whatever it already was. Saying it does not
draw a random number, and it is not gated on the greeting roll.

## Limits

The portion is taken once, at the start of the trip. A trip that fails immediately does not put the portion back.
The leak wakes sleepers only, and only on the crossing, so a roof that stays below 25 does not wake them every tick.
The excuse closes the promise on the spot. It does not extend the deadline, and it does not replace the older
set-aside that a critical need already stamps for the deadline to read.
