# Refusal memory (rules 301)

**Status: an experiment, not accepted. Built in the worktree `C:/dev/lw-exp1-20261201` (branch `claude/exp1-full-store-301-20261201`); its code, tests and provisional pin are in commit 53a2ec08 on that branch, which another session made and pushed to `origin/claude/exp1-full-store-301-20261201` (not on `main`); this file and the rules log paragraph are uncommitted. Stage 1 (screening) did not pass the criteria fixed beforehand; stages 2 and 3 were not run.** The design, the criteria and every number are in `C:/dev/_claude_scratch/arch-challenge-20261130/EXPERIMENT_1_DESIGN.md` and `EXPERIMENT_1_RESULTS.md` (outside the repo). This file records what the code does.

## What it changes

People repeated actions that had just been refused for want of room, because nothing remembered the refusal:

- A deposit to a full store was offered again as soon as the 80 tick option cooldown ended (43% of repeats start 80 to 200 ticks after the last refusal). The deposit handler never wrote a failure for a full store, and the generators of the deposit (`production.ts depositLeaf`, `livestock.ts` station deposit) read none.
- "Harvest the crop" was offered when the pack could take no grain and the plot had no seed left, so `harvestPlot` took nothing and the handler ended "cannot carry any more". Its offer guard (`harvestPackFull`) is blocked only when neither grain nor seed fits.

Two parts, each behind its own switch and the rules gate (`rich` and `runsRulesVersion(world, 301)`), and nothing is drawn:

**Part store** (`src/sim/full_store.ts`, switch `setFullStoreMemory`, lab arm `rich-no-full-store-memory`).
- Write: when a deposit ends failed with "no room" after the person arrived, each good they carried and offered that the store had no room for (`roomFor < 1`) is remembered as `no room:<good>@<tick>`, goods sorted, on `p.failures[-10,000,000 - storeId]`. A refusal for another reason (the person's own reservations, a store that does not take the item) writes nothing.
- Key: derived, never the store's id. `p.failures[id]` is read by unrelated code (`options_survival.ts` stops a person eating from a home store with a recent failure). The key is below `plotFailureKey` (above -165,536 on a 256 by 256 map), `plantingFailure` (above -365,536), the `options_work.ts` unreachable key (above -65,546) and tilling (-2000).
- Read: `depositLeaf` and the livestock station deposit hold an offer back ("found it full a short while ago", listed as blocked) when every good offered was refused at that store within `FULL_STORE_MEMORY` = 400 ticks of its own refusal. An offer with any good not refused goes ahead.
- Forget: a refusal adds to the goods still remembered (so grain and then water are both held; a plain `noteFailure` would have replaced the first with the second), each good lapses 400 ticks after its own refusal, and the whole record is cleared when the same person next moves anything into that store (the brief's wording; see the open points).

**Part crop** (`src/sim/hungry_harvest.ts`, switch `setHarvestRoom`, lab arm `rich-no-harvest-room`).
- The plot belief carries grain stock only (`knowledge.ts`: `b.amount = e.stock`), no seed stock, so the offer cannot be matched to the handler from what the person believes. The handler's own "cannot carry any more" is remembered instead (`act_farm.ts`, one line in the harvest `onEnd`) on the fixed personal key -2001 (tilling is -2000).
- Read: the discretionary harvest of a ripe plot (`options_work.ts optFarm`) is held back while that record is under 400 ticks old and the pack still has no room for a grain. It clears itself when the pack has room. The hungry-harvest offer (`hungryHarvestOptions`) is unchanged.
- Known cost: a person whose pack cannot take grain is also not offered a harvest at a plot that does have seed, for up to 400 ticks, until the pack has room for grain.

## Tests

`tests/refusal_memory.test.ts` (18 tests, all staged: they show the mechanism, not a benefit), `tests/v301_continuation.test.ts` with `tests/helpers/v301ref.ts`, `scripts/v301_reference.ts` and `tests/v301_continuation.expected.json`. The pin is **provisional**: it was recorded from an uncommitted worktree on top of `2cb771d1` (`source.uncommitted: true`, before the commit above) and must be re-recorded from a clean checkout of the landing commit after rules 299 and 300 have landed.

## Measured (stage 1, 4 seeds, 60 days, ordinary worlds; both parts on against both off and its two one-draw nudges)

- Prompt repeat refusals per 1,000 adult activities fall from 15.5 to 23.0 (reference means) to 0.14 to 0.97 in every seed (96% to 99%). Each part off brings its own class back. Both off is the old rules activity for activity.
- Not met: wasted travel did not fall (117.5 against 112.2 per 1,000); two seeds each had one death where the reference arms had none; stored grain was below the reference spread in two seeds (level when pooled, 646 against 641).
- As expected, nothing rots less (grain spoiled 2,869 against 3,051, noise): the granary is still full.

## Open points for the owner

- The forget clause clears the whole record when anything moves into the store, which re-opens a heavy good after a light one is accepted; forgetting only the goods that moved keeps the intent. Not built.
- Stages 2 and 3 of the brief were not run.
