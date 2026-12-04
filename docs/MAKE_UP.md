# Make up a closed kindness, a late tool, or a failed mend

Rules 313. Next-work item 12. Item 10, Ryan's review of ordinary seeds, is not this change.

## What the viewer can follow

Someone who still owes a kindness after the week for a thank-you, who is remembered for bringing a tool back late, or whose mend failed, can bring one spare portion of food to that person. The offer names the debt. The other person takes the portion, or turns it away. Taking it is said aloud and written in the feed, and that one record closes. Turning it away moves nothing, and the inspector line stays.

## The chain

The records already existed. A kindness note stays after day 7, when it stops counting as a thank-you (`closedKindness`). A lender's `lateTool` makes `poorBorrower` true for seven days. A failed mend was remembered only by the owner. From 313 the mender also keeps `Relation.failedMend` when the mend failed, not when it was refused.

The owed person, with a spare portion and the other in sight, is offered the ordinary gift talk with that debt named. In contact the other person takes it unless they hold a grievance, the lent tool is still out past its day, or they have no room. One unit moves by `transfer`. A taken kindness note is deleted. A taken late-tool memory is deleted, so the next loan is not refused for that late return. A taken mend sets `MendMemory.madeUp`, so the owner no longer stays away, and the mender's note is deleted.

A turned-away portion sets a one-day cooldown. The record stays.

## What does not change

A kindness inside day 2 to day 7 is still the ordinary thank-you. A refused mend writes nothing on the mender. The portion for a failed mend is not offered on the day the tool comes back. Below 313, in an authored world, and with `rich-no-make-up`, there is no offer and a failed mend writes no mender's note. Out of contact, nothing moves. Nothing is drawn.

Not measured: how often anyone makes this offer in an ordinary unstaged world.

Checked by the staged contract in `tests/make_up.test.ts`.
