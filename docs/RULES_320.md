# Rules 320: a full store, food spoken for, and food that spoils sooner

Three parts, each behind its own switch (`src/sim/rules_320.ts`, gated by `RULES_320_FROM = 320`). All are rich-only.
A world below 320, an authored world, and a thrown part keep the old deposit, the old free store, and the old portion.

The new mechanic is speaking for food that is already in the household store. The same chain gives a full store somewhere
else to put the load, and eats what will not keep before what will.

The lab arms are `rich-no-320` (all three off, equal to rules 319) and `rich-no-320-<part>` (one part off).

## 1. The rest of a full store (`part overflow`)

A deposit that stops because the store's own weight cap cannot take the rest is not the end of the load. Only that
refusal counts. Food kept back as a ration, or a good the place does not accept, is not this remainder.

The person says `the store I know is already full`. The next choice is one place they can name, in this order:
another known store with room (a storehouse, their own home, a granary or a cellar, and only for goods that place
takes), a pile they may use, or a site that still needs some of what they are holding. The reasons are
`the first store is full, so this one has room`, `the store is full, so it goes on our pile`, and
`the store is full, and the site still needs it`.

A store already known to be full, including the one just left, is passed over with `the store I know is already full`.
The older food-deposit sentence `remembers it being full` is unchanged. The note lasts 800 ticks, is saved on
`world.overflows`, and is dropped when the follow-on deposit begins or the goods are no longer in the pack.
An inspector reading the options does not clear or rewrite the note.

## 2. Food spoken for in the home store (`part claim`)

Food in a home, a granary or a cellar can be spoken for. A public storehouse cannot. The claim is a reservation of
kind `store`. It does not change a source's reserved count.

A called meal, other than breakfast, speaks for the seats the pack cannot yet cover: the host plus whoever was
asked or has accepted, whichever is more. The claim is refreshed when someone is asked and when someone accepts,
and it is released when the meal is called off or finishes. A care deposit speaks for what was actually put in the
store, for the carer and the person it was for, until it is eaten or a day passes. A winter reserve speaks for food
put in while that plan is active, and lets go when the plan finishes, is given up, or the person dies.

`availableStoreFood` is what a taker may still take. Someone else's claim is not theirs. The claim's owner and the
person it was for may take it, and taking it spends the claim. A withdrawal, a meal at the store, and eating from
the store all use that count.

## 3. Eat what spoils sooner (`part spoil`)

`pickFood` still passes over raw grain while anything else is there. Among what remains, the score leans toward
what spoils sooner by `0.35` times the perishability the world already uses (so bread that keeps is the slow rate,
not the old one). The pull is small beside how well a portion fits the hunger. No random number is drawn.

## Limits

A workplace that does not take the good is not called full. The follow-on is an ordinary deposit, so a second full
store can start the same note again. A care claim stays after a successful deposit until the food is eaten or the
day ends. A meal claim follows the invitation, and the old pack check still decides whether a guest can accept.
Nothing here mints food.
