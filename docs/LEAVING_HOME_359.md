# A home of one's own, rules 359

22 December 2026. Local branch `claude/leaving-home-359` on `9dee14f6` (rules 358). No integration approval.

## The gap

`createHousehold` ran only for founders (`worldgen.ts`), arrivals (`lifecycle.ts`), a relocation that split a household
(`relocation.ts`) and staged scenes. A person raised in a household could join somebody else's by partnering. They never
set up one of their own.

## What is new, and what it strengthens

1. **New capability.** A grown person in a household a parent keeps can decide to leave it, say so, get a home and move in,
   alone or with a partner who lives there too.
2. **Stronger connections.**
   - *Look-ins* (`welfare.ts`). The existing visit, which carried food and water to somebody in a bad way, now also takes
     a grown child back to the parents they left once those have been out of sight for a day and a half. They look at the old
     home they remember (`optutil.ts` `whereIs`), take what they can spare, and hand it over only if it is needed.
   - *The hope for a home* (`life.ts`). A parent's hut used to fulfil it. Under a parent's roof it now stands at a quarter,
     as a lean-to does. A hut of their own fulfils it.
   - *The household split* (`relocation.ts`). The split is now one function, `splitHousehold`, used by both.

## The chain and its states

One record, `Person.leavingHome`, in `src/sim/leaving_home.ts`. It draws no random numbers.

| Phase | What has happened | What moves it on |
|---|---|---|
| none | no reason | a reason, noticed at one of eight checks a day |
| `considering` | a reason nobody has been told | a day with a reason, no reason to stay, and the partner or a parent in sight, awake and free |
| `agreed` | a partner at home said yes | saying it to a parent |
| `looking` | said aloud, eight days to manage it | an empty home they remember within 40 tiles, or a lean-to they lay out near the family |
| `settled` | moved in, household split | nothing, it records the parents left and the visits |
| `ended` | given up, with the reason | four days' rest, then a reason can start it again |

**Reasons.** Soreness with a grown person at home. A partner in the same household. More people than the remembered home
has beds for. An unmet hope for a home of their own. They set how much the steps are worth. There is no age limit beyond
being an adult, no quota and no promise of success.

**The physical work.** The site is an ordinary household site. Fetching, hauling and building are the ordinary options,
so anyone at home who has seen the site can help. There is no nudge for the work.

**The move.** At the door the place itself is checked. The leaver, an agreed partner who has been told where it is, and
their young children (unless the other parent is staying) become a household owning that home. The old household keeps its
home, stores, plots, animals and name. Each person keeps what they carry. Kinship does not change.

## Staying, refusing, failing

- **Stays:** a child or an old parent would be left with nobody able at home, illness, injury or poor health, a household
  journey, somebody else at home already leaving, no home at all yet, winter or the days before it, too little food at home as
  they remember it, no empty home and too few known trees, the household's own home still being built.
- **Refused:** the partner may say no. A parent who is laid up with nobody else at home asks them to stay.
- **Interrupted:** each step is an ordinary activity. A need, danger or somebody walking off ends it and it is offered again.
- **Overtaken:** the empty home is taken first, so they look again. The site lapses, so they may lay out another. The
  family loses its own home and the lean-to becomes theirs, so the attempt ends. The leaver joins another household, or
  the old home falls to them, and it ends.
- **Partner lost:** it ends if the home was for the two of them. Otherwise they go on alone.
- **The leaver dies:** the site stays an ordinary household site.
- **Given up:** an idle site is abandoned and its materials stay there as a heap.

## What the viewer sees

The feed says when a couple agrees, when it is said aloud and why, when it is given up and why, the move, and the first
look-in. The person card's household lines give the present phase and reason. The list of things not done says what holds
them back. The new household's line names who founded it, where earlier ones say that the cause is not recorded.

## Limits known from the code

- A lean-to in use as a leaver's new home is not cleared, filled or counted as an old shelter by the family. Something
  already in it when they move in goes with it, as it does in a relocation.
- Only parents of the leaver are visited. Siblings and the partner's parents are not.
- Buildings in the old home are not inherited by the child who left.
- A person who came home to a widowed parent and heads the household is not "at a parent's". They never leave under this rule.

Removal arm: `rich-no-leaving-home`. Tests: `tests/leaving_home_359.test.ts` (all staged), pin
`tests/v359_continuation.test.ts`. Ordinary-world counts: `scripts/leaving_home_observe.ts`.

## Ordinary worlds

VERIFIED, 22 and 23 December 2026. Normal worlds, arrivals on, 60 days, one draw each, counted by
`scripts/leaving_home_observe.ts`, which only reads. The first three seeds were fixed beforehand. The other three were picked
because a founder's child in them is within two years of sixteen, so their counts are not a rate.

| Seed | Grown in a parent's home | Considered | Said aloud | Laid out a lean-to | Moved | Gave up |
|---|---|---|---|---|---|---|
| gen-2 | 2 | 1 | 1 | 0 (empty hut) | 1 | 0 |
| river | 0 | 0 | 0 | 0 | 0 | 0 |
| forest | 0 | 0 | 0 | 0 | 0 | 0 |
| odette (picked) | 2 | 2 | 1 | 1 | 1 | 0 |
| fern (picked) | 2 | 2 | 1 | 1 | 1 | 0 |
| harbour (picked) | 2 | 1 | 1 | 1 | 1 | 0 |

- **What limits it first is age.** Sixty days are five years. Nobody in river or forest turned sixteen, and only eight people did in
  the six worlds.
- **What holds somebody back most is winter**, then the moment. The two who never said it by day 60 (Zora in odette, Wes in fern)
  were both a partner's case. In fern, of 91 samples in which nothing held the person back, the listener was not in sight and awake in
  50, a need pressed in 23 and other work ranked higher in 18. Nobody goes looking for the partner or parent. That gate
  was left as it is.
- **Help was real.** Another person carried or built for all three lean-tos. In odette one was the leaver's mother.
- **The look-in is rare.** One visit in the four worlds with a move. They live near enough to have seen the parents within
  half a day in most samples.
- **Removal arm.** Run on gen-2, river, forest and odette, nobody considered it. River and forest ended with the same
  fingerprint as at 359. In gen-2 and odette the histories part, with 1 and 0 deaths on both sides. No benefit or harm is claimed.
- Conservation held and the final save reloaded to the same bytes in every run. Giving up was never seen outside the staged tests.
