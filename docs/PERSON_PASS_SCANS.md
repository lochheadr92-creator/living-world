# Clothing and approaching speakers in the person loop

31 December 2026. Performance repair on combined rules 384. No new rules gate, saved fields, draws or golden changes.

## Scope and review

Each person used to scan all tools for warmth. A travelling listener also scanned the entire population for approaching speakers. During the rotating person loop in stepWorld, person_pass.ts lazily indexes equipped textiles by holder and social activities by listener. Each index is built at most once per pass. Both retain registry order. Outside the loop callers use the original registries. The world-specific entries are discarded in a finally block, including on error.

Caching the heat or the nearest person would be unsafe. Clothing condition, sleep, distances and availability can change inside the loop. The original predicates still inspect the live objects. The first eligible item per kind and the addition order are unchanged. An equal-distance tie still goes to the first speaker in population order.

Transfers unequip items, and cancelled approaches stop qualifying. Putting clothing on, breaking equipped clothing, starting or resuming an approach and converting a trade journey to talk invalidate the affected bucket for the rest of the pass. The next lookup for that key uses the full registry to preserve ordering. Future code that adds candidates or removes an equipped tool without clearing its equipped flag must use the same invalidation hooks.

## Sequential replay

Before was 8a4240b8. After used the same tree with only these scan changes in simulation code. Node 24.19.0, Large natural world, personality-stage2-01, ordinary weather, immigration on, 100 initial people, 72,000 ticks. Both used the previous commitment observer (labs/promises-20261231/final.ts), changing only output prefixes. Local inputs, bundles, daily logs, traces and JSON results are under labs/scans-20261231 in the project folder. Each bundle ran once with Node in that folder, before.cjs then after.cjs in separate processes. No other simulation, build or test job overlapped the timed runs.

| Measure | Before | After |
| --- | ---: | ---: |
| Seconds inside stepWorld including hooks | 397.647 | 372.792 |
| Ticks per second | 181.07 | 193.14 |
| Loop seconds including observer bookkeeping | 404.065 | 379.027 |
| Mean step seconds per day, days 1-5 | 6.697 | 6.635 |
| Days 13-17 | 11.860 | 11.523 |
| Days 26-30 | 22.382 | 20.131 |
| Day 30 alone | 25.987 | 23.951 |

Throughput rose 6.67% and step time fell 6.25%. This is one pair with both changes together. It does not isolate their individual contributions, measure rendering, establish a population scaling law or estimate run-to-run variation. Later days still take much longer.

Both SHA-256 hashes of the final serialized save were
`d589e8ba814372e0b550bcc8ca40cddb95aeb2f0f27df3c3a30bc6ea20d24b91`.
Both saves round-tripped byte for byte and every daily conservation check passed. The commitment activity traces matched byte for byte. All result fields matched after excluding elapsed and step timings, daily clocks and topic and memory timings. This includes 179 living inhabitants, 480 tools, 1,443 accepted chats, 7,688 chat events, 188 commitments, zero broken and two failed. No observer alerts.

## Checks

- node node_modules/vitest/vitest.mjs run --maxWorkers=5 tests/person_pass.test.ts tests/child_conversations_316.test.ts tests/clothing.test.ts tests/exchange_journeys.test.ts tests/golden.test.ts tests/v383_continuation.test.ts passed 53 tests in six files.
- npm run typecheck passed.
- npm test -- --maxWorkers=16 passed 6,234 tests across 715 files in 1,161.68 seconds. The manual reliability test deliberately exercises an overflowing timer.
