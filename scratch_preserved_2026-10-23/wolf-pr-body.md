Inhabitants can now make an owned spear after locally encountering wolves and choose active defence alongside flight and home refuge. The action requires a carried, usable spear and a fit adult; it approaches or faces the visible wolf, spends time, wears the tool, and can fail. Indoor residents cannot defend through walls or count as outdoor helpers.

Rules version 4 adds this behaviour after habitation (version 3). Versions 1–3 retain their rules, with an unchanged pre-defence version-3 continuation reference. The original experimental wolf-v3 branch uses an incompatible meaning of version 3; its saves must remain with that source. This PR excludes the separate mood-ranking candidate.

Two review defects are repaired with discriminating regression tests: newly chosen defence now interrupts sleep and committed work, and approaching a stationary wolf initializes a new path. The defender still waits for an approaching wolf, and unfit defenders can flee.

Validation: 887 tests in 86 files passed; focused defence/habitation/reference checks 69/69; production build/typecheck and historical goldens passed. Browser checks passed for defence (5/5), habitation (10/10), and the saved autonomous scene (4/4). No valid tests or baseline expectations were weakened or re-recorded.

Autonomous example, Normal/meadow, no arrivals: Sofia crafted her spear at tick 11948 and chose to protect Abel at 12017. The wolf left at 12049 before a strike; the result is partial, with no defence success credited and no tool wear. Across 12 days there were two spear crafts, one defence start and zero resolved attempts. Separately, 40 staged encounters produced 18 drive-offs and 22 failures; action-off produced no attempts. Neither is a village-wide survival benefit claim.

Contract, provenance, screenshots and exact commands: docs/WOLF_DEFENCE.md and wolf_evidence/RUN.md. The original wolf checkout and mixed wolf/mood candidate are preserved. Independent approval remains outstanding. The existing fatal-bite/passive-healing ordering issue and stale legacy ensemble baseline are documented and remain separate work. No broad acceptance ensemble or baseline replacement was run.
