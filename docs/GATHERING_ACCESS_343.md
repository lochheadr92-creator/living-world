# Reaching a gathering · rules 343

## A journey with a real destination

At 342 a second half-tile offset put a valid approach to a gathering inside a neighbouring building. At 343 the visitor uses the point returned by the existing standing-place search. The venue must still exist, the visit must still be open and the person must be there. A person who arrives early can wait. An interruption earns no time at the gathering. An invitation or a chosen walk alone earns no admission.

If travel fails with known flood costs, a diagnostic path search checks the same destination and vehicle without those costs. Its path is discarded. A physical obstruction then ends the attempt honestly. Only a real flood obstruction gets the existing bounded wait. This also applies to other journeys through the same travel code.

The external transcript now uses the original decision tick to include an immediate failure. This reporting correction adds no simulation state. Optional lab callbacks observe the option after its ordinary setup and the ranking during a review.

## Evidence

VERIFIED in staged Chromium at 342 and 343. The original obstruction reproduced. At 343 Ari walked from outside, arrived, paused for conversation, resumed after a save, finished once and conserved stock. Enclosing the venue still prevented admission. All 21 checks passed including inspector purity and a 390-pixel viewport in `C:/dev/lw_labs/life-20261221-0426/gather343b`. The first run timed out during application startup. The retry waited for the real page before running the same checks.

The contracts in `tests/gathering_access_343.test.ts` cover a solid target, actual flooding, missing routes, crowding and the closing tick. `tests/inhabit_same_tick_result.test.ts` checks the transcript boundary. No new saved field. UNKNOWN population benefit and reliability.

[Approved sequence](LIFE_PHASES.md) · `rich-no-343` · [continuation](../tests/v343_continuation.test.ts)
