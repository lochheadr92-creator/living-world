# Fetching the missing wood before making something (experiment, off by default)

`src/sim/own_making.ts`, `src/sim/making_hold.ts`. Built 30 December 2026 on top of the basket experiment
(commit "Experiment, off by default: making something for its own sake"). Merged on 31 December 2026 for lab use only. Both making and fetching remain off by default. No rules version was assigned because
an ordinary world never offers it, records nothing and saves nothing.

## What it does

A grown person who has come to like making things (a positive pull from their own record), and who could weave a basket
for its own sake except that there is no spare wood, may walk to a tree they know of and cut what is missing. Then the
making is offered again by the ordinary route and they choose it or not.

Before this, only a wanted tool sent anybody for wood. A making for its own sake needed wood already in the pack, or six
or more in the house (three for the basket and three kept back). Neither rule changed.

## Switches

- `setOwnMaking('own')`: the chance, with each person's own feelings (the basket experiment).
- `setOwnFetch(true)`: the fetching step. Both are lab switches, never saved or hashed.
- `setOwnDonors(map)`: lab only. A mapped person's pull is read from another person's record at that one read.

## Rules of the trip

- Nothing is offered without a positive pull. No record counts as no evidence of wanting.
- Needs, danger, shelf, cooldown and home checks are those of the making itself. Also refused: an active promise, a plan
  that wants wood, no room in the pack for the shortfall, no known tree with enough.
- The wood is spoken for while the record lasts: it is not spare for another tool, repair or fire. A promise, the cold,
  a full shelf, losing the wish, the wood going elsewhere, a lost trip or one day without sitting down to it lets it go.
  The wood stays in the pack and is spare again.
- After a fetch is given up, the existing 80 tick wait applies. A failed source is avoided as for any gathering.
- A failed trip teaches no dislike (rules 376: no failure site says an experience was bad).
- Saved on the person as `making`, checked on load and hashed only when present.

## Seeing it

The activity reads "Fetching wood to weave a basket". The decision card carries "I like making things". A blocked wish is
listed with the reason. Lab hook `onOwnFetch`: start, obtained, used, abandoned, released, wanted-blocked.

## Tests

`tests/own_fetch.test.ts` (staged scenes): who is offered it, house stock kept, one use counted once, interruption,
lost source, cancellation, save and load mid-trip, the swapped signal, conservation.

## Known limits

- Baskets only, one material.
- A person who has never made anything has no liking, so fetching cannot give a first try.
- The reservation is checked when the person next decides, so a release can lag one decision.
- Gathering wood keeps its ordinary work taste; a liking for making does not override a dislike of cutting wood.

## Study result (31 December 2026): keep it off

Six villages, 18 runs from day 30 to 90. Persistent basket makers among 839 adults: 6 with own pull and no fetching,
1 with fetching, 7 with swapped pull and fetching. Fetching benefit not shown, preference specificity not shown,
visibility not reached, no harm rule triggered. Only 20 of 191 fetch trips ended in a basket. Deaths were 10 with
fetching against 4 without, under the protocol's harm line and not traced.

Two defects were seen and not fixed here:

- About a third of making attempts end at once with "no room to carry the wood", with fetching on or off.
- A world where someone remembers a fractional workshop claim (1.5 wood) saves but will not load
  (`Invalid held earmarks`, `bench_access.ts`). Older than this experiment: the baseline loader rejects it too.

Study protocol, report and reproduction steps: `labs/20261230/personal-fetch-r1/` outside the repository.
