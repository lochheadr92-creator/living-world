# Weather protection in enclosed homes

Ryan requested stronger protection on 21 December 2026. This change follows
331 in the mapped checkout. The separate candidate uses 332–339. Those
versions remain unsupported here. The hold on 331 still applies.

## What changes indoors

**VERIFIED** The existing door and occupancy checks determine who gets
protection. A standing hut or house now buffers the cold more effectively.
The roof gradually admits more rain below 30 condition. A repair restores
protection as condition rises. Roof leaks can still wake sleepers, fuel
still matters and a collapsed building provides no indoor protection.

| Condition | Hut bonus, old → new | House bonus, old → new | Rain blocked, old → new |
|---|---:|---:|---:|
| 30 or higher | 10 → 12 | 14 → 16 | 100% → 100% |
| 15 | 5 → 10.5 | 7 → 14 | 50% → 87.5% |
| 3 | 5 → 9.3 | 7 → 12.4 | 50% → 77.5% |

The provisional 340 values give the walls 75% of protection and the
remaining 25% to the roof, scaled linearly over its last 30 condition.
The bonus enters the usual temperature calculation. Warmth changes over
time. No heat source, inventory, knowledge, choice or saved field was added.
Halls, lean-tos and outdoor positions keep their previous rules.

[Rules 340](../src/sim/rules_340.ts) only runs in rich worlds at 340 or
later via [shelterAt](../src/sim/needs.ts). The lab arm `rich-no-340`
restores the old calculation. Older saves continue under their recorded rules.

## Checks on ordinary life

**VERIFIED** The original meadow nudge 1 day 33 save was continued for
2,400 ticks twice at 340, with protection off and on. No actions or weather
were forced. Restoring only the version stamp on the removal run reproduced
the original day 34 save byte for byte.

| End-of-tick observations | Removed | Enabled |
|---|---:|---:|
| Live person-ticks | 133,858 | 133,814 |
| Indoors | 58,265 | 68,396 |
| Warmth below 14 | 51,705 | 30,546 |
| Warmth at or below 6 | 29,463 | 17,250 |
| Kai at or below 6 | 950 | 0 |
| Kai's final health | 52.48 | 100 |
| Death records at end | 2 | 2 |

Actions and time indoors diverged. The counts include those effects.
This one day cannot show whether Kai survives the following days.

**VERIFIED** A separate short check resumed the day 36 control, nudge 1
and nudge 2 saves for each seed. Each arm ran 120 ticks. Mean indoor
person-ticks over the three histories were 396.33 → 390.33 in meadow,
28.33 → 28.33 in river and 326.67 → 326.67 in forest. Neither arm saw
warmth below 14 in those nine windows. All 20 continuations passed
conservation and exact save reload. These are short checks only.

**UNKNOWN** Population benefit and long-term balance. No new acceptance
limits adopted. For a subsequent comparison I propose requiring less time
at damaging warmth across matched winter histories with no increase in
deaths or critical needs, and keeping all existing gates.

Typecheck passed. The old version registration test first expected 331.
It now checks 340 and retains its earlier supported versions. The focused
suite passed 135 tests, including goldens and the 331 pin. The new 340
continuation pin passed separately. See the [contract tests](../tests/home_protection_340.test.ts)
and [local evidence](file:///C:/dev/lw_labs/home-protection-20261221/).
