# Cost of remembering stock · rules 357

## What was expensive

VERIFIED the day 36 meadow save at 356 exceeded its cumulative allowance
by 163,280.45 bytes on average across five draws. Direct observations
accounted for about 234 kB. The existing [stock evidence](REMEMBERED_STOCK_342.md)
shows why deleting dates or replacing interior reports with a building's
last exterior date would be wrong.

## How the repair works

The [save boundary](../src/app/stock_save.ts) writes only canonical direct
observations as `__so` in the same field position. Three entries hold the
counted flag, capacity or null, and full flag. A direct interior sight
adds its own date and witness. The source, learning date, zero teller and
zero relays follow exactly from a direct sight. A report keeps its full
record. Unknown fields and nonstandard order stay in the long form.
The reader checks the shape and version, expands first, then checks the
same dates, witnesses, contents and physical signs as before. Old and
expanded saves retain their original meaning. Formats 4 and 5 use the
same code. No change to how a lab measures bytes.

An [exterior sight](../src/sim/knowledge.ts) still refreshes condition
and the presence of a hearth. The [stock rule](../src/sim/stock_cost.ts)
copies the observer's previous contents without scanning the live store
or tool rack in the common case. The original path preserves field order
where prior textile or tool sightings, facility details or a changed
gear setting complicate a sight. A visible household count can bypass
the discarded estimate. A sight without tool records still gives zero
owned nets and traps. These are local observations. No conversion reads
a remote store or gives a household a new item.

## Evidence

VERIFIED five tests reproduced missing compact records and discarded
reads before the repair. The [contract tests](../tests/stock_cost_357.test.ts)
exercise independent interior dates, remembered heat, full and empty
stores, tools, relays, both formats, old rules, invalid data, the removal
arm and identical continuation. TypeScript passed, 201 tests in 17 files
passed, and an overlapping four-file check passed all 45 tests.

In the first staged version, before also avoiding duplicate household
estimates and gear checks, all 15 pairs from day 12 matched for 300 ticks
with and without the repair, including the full expanded bytes and
conservation. All 30 inputs from days 12 and 36 round-tripped exactly.
The five-draw meadow day 36 means fell by 172,843 bytes in format 4 and
137,284 in format 5. Those [staged checks](file:///C:/dev/lw_labs/life-20261221-0426/cost357a.jsonl)
are separate from the [ordinary simulation limits](LIFE_PHASE_RESULTS.md).
No claim of improved safety or acceptance.

[Approved sequence](LIFE_PHASES.md) · `rich-no-357` · [continuation](../tests/v357_continuation.test.ts)

## Remaining day 36 step cost

VERIFIED the first 75-world [winter check](file:///C:/dev/lw_labs/life-20261221-0426/check357/)
matched all 540 daily measures and both save cutoffs after accounting
for the rules stamp and compact records. Size passed. The cumulative
meadow runtime on three draws was 17,466.82 ms per day, 61.90 ms over
the limit. The five-draw increase was 9.23%.

The person-to-person stock signs used in requests checked all 40 visible
kinds at each meeting. A [bounded check of 1,342 saved inventories](file:///C:/dev/lw_labs/life-20261221-0426/carry-cost.json)
confirmed the same carrying and quantity signs when inspecting the actual
load and sorting just the visible goods into their established order.
The direct cost of 180 passes fell from 767–823 ms to 97–105 ms over
six trials. This measures only the isolated calculation.

The follow-up in [perception](../src/sim/perception.ts) uses that method
within the same 357 switch. New sights always re-read the load. A fish
and three eggs still look different. Invisible kinds remain invisible.
The first food seen still comes from the same ordering even if the person
acquired the goods in reverse order. No new data, preference or capacity.
The original 357 continuation stayed fixed. The absent-good read failed
its regression test before the change. All 142 focused tests, TypeScript
and the build passed afterwards. A single 1,550-tick continuation from
meadow day 12 retained fingerprint `e6146d16` and conservation. The full
comparison is the test for runtime. See [results](LIFE_PHASE_RESULTS.md).
