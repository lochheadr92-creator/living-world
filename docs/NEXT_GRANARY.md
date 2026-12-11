# Rules 304: the next granary (measured, rejected at stage 1, uncommitted)

`src/sim/next_granary.ts`, one switch (`setNextGranary`), used by `src/sim/production.ts` `optGranaryStore`. Lab arm
`rich-no-next-granary`. Tests: `tests/next_granary.test.ts` (8, staged), `tests/v304_continuation.*` (pin, **provisional**: recorded from
an uncommitted tree on top of `81bbe74a`; re-record from a clean checkout of the landing commit before it is relied on).

## Status

Built and measured as Experiment 2, on the word of Ryan (2 December 2026, "proceed" after `C:\dev\_claude_scratch\arch-challenge-20261130\GRANARY_FLOW_TRACE.md`
section 7). **Verdict: rejected at stage 1** under criteria written down before any run. Full record, tables and the departures:
`C:\dev\_claude_scratch\arch-challenge-20261130\EXPERIMENT_2_RESULTS.md`. Nothing here is committed, pushed or merged, and the claim row for
304 in `docs/RULES_RANGES.md` is uncommitted too. Whether the build is kept, reworked or dropped, and whether the 304 claim is released, is
Ryan's call.

## Why

In the trace, 53% of the refused granary deposits (a person walks to a granary, finds it full, and the deposit fails "no room") were made
while another granary the person knew had room. `optGranaryStore` offered only the first of `facilitiesOf(ctx, 'granary')`, which is sorted
nearest first, so a person who had once stood at a full granary was offered it again.

## The rule (rules 304 and later, rich worlds)

`granaryToOffer`: of the granaries the person knows and may use, nearest first, offer the nearest one the person does **not remember as
full**. "Remembered as full" is the glance's own sign (`seen_stock.ts`, rules 169): the remembered weight of the store equals its capacity
(`storeCapOf(w, 'granary')`, 480). If every one is remembered full, the nearest is offered, as before. The person's own beliefs only; nothing
is saved and nothing is drawn. Below 304, in authored worlds and with the switch off, the nearest is offered as before.

## Measured (2 December 2026)

Six ordinary Normal worlds with arrivals (meadow, river, cinder, aspen at 60 days; cinder and river at 90), four arms each: on, off, off with
one nudge, off with two. Reference = the three off arms. The off arm equals `main` (rules 303) activity for activity (meadow, 60 days).

| measure (pooled over the six worlds) | on | reference mean | reference spread |
|---|---|---|---|
| refused granary deposits with another known granary having 50 or more free, per 1,000 adult activities | 0.51 | 6.33 | per world 0.0 to 16.4 |
| all refused granary deposits, per 1,000 adult activities | 11.9 | 13.9 | |
| buildings at the end | 96.3 | 101.1 | 97.8 to 104.0 (**adverse**) |
| deaths | 1.17 | 0.33 | 0.0 to 1.0 (**adverse**, seven deaths in all against two) |
| wasted travel, per 1,000 adult activities | 111.6 | 107.8 | 104.2 to 110.2 (**adverse**) |
| crop left to rot | 3,792 | 3,924 | 3,640 to 4,116 |
| ripe grain left in the field at the end | 128 | 154 | 115 to 185 |
| stored grain in buildings at the end | 1,030 | 864 | 796 to 946 |

The target measure fell to 2% to 14% of the reference mean in each world (8% pooled). Nothing at the level of the settlement improved beyond the reference spread,
and three of the not-worse checks failed. The mean walk of a successful deposit rose in all six worlds (57.6 against 54.0 ticks,
pooled), and the wasted travel that rose is mostly deposits ended by "something better came up" (+2.1 per 1,000). That is a post-hoc
reading of the activity records (`obs/e2_waste.mjs`), not a tested cause.
