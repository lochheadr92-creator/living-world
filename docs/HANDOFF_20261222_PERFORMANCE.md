# Simulation performance

22 December 2026 · Local `main` at `ec615344`, working Rules 358.
[Report](SIMULATION_PERFORMANCE_OPTIMISATION.md) · [Timing method](STEP_TIMING.md)

Rules 358 now costs 14.71% less than the original 326 over 36 Meadow days, from
+10.02% in the same study, and 22.47% less than the original 358. Every history
compared is byte for byte the same. The full suite passed 5,925 tests in 665
files and the production build passed.

The changes are in 46 files under `src/sim`, `scripts/perf/`, an attach option
in `scripts/browser/cdp.mjs` and `tests/performance_reads.test.ts`. They are
uncommitted, on top of the earlier uncommitted work. The tree before the work is
kept in `C:/dev/lw_labs/perf-opt-20261222/base-src`.

Not done: a real phone, a drawing profile, the autosave stall (0.85 s at 4×
throttle), a constant-load repeat, and the evidence and archive suites.

Write memories and relations only through `putBelief`, `delBelief` and `relOf`.
