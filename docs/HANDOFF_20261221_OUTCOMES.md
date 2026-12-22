# Living World · Simulation outcomes and Rules 358

21 December 2026 · Observed on local `main` at `ec615344`. The working copy
already included uncommitted Rules 325–358. No staging, commit, push or
integration. The separate 331 hold and 332–339 candidate remain unchanged.

## Standing decision

Read [Life outcomes and regressions](DEVELOPMENT_POLICY.md#life-outcomes-and-regressions)
and the [Brain decision](file:///C:/dev/brain/decisions/manual/claude-living-world/2026-12-21-life-outcomes-and-regressions.md).
Ryan superseded outcome-only failures and holds across the project.
People may die and settlements may disappear. Report what happened, look
for a broken contract, defect or substantial unintended systemic regression,
and keep evidence quality, effectiveness claims and engineering costs separate.

`scripts/gates.ts` reports investigation signals and rejects incompatible
comparisons. `scripts/stage_check.mjs` preserves per-seed observations, adds
`outcomes` and `engineering` to JSON, and reports costs separately.
`scripts/repetition_check.mjs` keeps the critical preference contract and
can take the registered branch list. A successful report command alone
confers no acceptance. No simulation change, version bump or new baseline.

## Rules 358

[Behaviour passes](FIRE_CHECK_358_REASSESSMENT.md). The mortality hold is
superseded. Checking a remembered fire led to a completed warmer activity in
all three settlements. The evidence cannot establish a population benefit.
River's increased cold exposure is unresolved. The day-36 Meadow save
exceeded the cumulative +15% budget. Step time remains a single batch.
The standalone 358 patch requires the local predecessor tree.

## Verification

**TURN_INTEGRATION_VERIFIED** for the reporting change on the local tree.
[Focused verification](file:///C:/dev/lw_labs/outcomes-358-20261221-1156Z/focused-final.log)
passed 65 tests in 11 files, including both continuation pins, the fire check,
lab integrity, and [outcome report contracts](../tests/life_outcomes.test.ts).
`npm run typecheck` passed. The [quick suite](file:///C:/dev/lw_labs/outcomes-358-20261221-1156Z/quick-final.log)
passed 4,859 tests in 510 files with 12 workers in 175.86 seconds.
The [reassessment](file:///C:/dev/lw_labs/outcomes-358-20261221-1156Z/reassess.log)
matched 60 receipts, 120 saved endpoints and 270 comparisons. No new sample.

The [original 358 verification](file:///C:/dev/lw_labs/fire-check-358-20261221-1019Z/verification.txt)
includes a production build and 5,858 tests in 660 files with the lab idle
(12 workers, 1,016.60 s). Those were earlier results. The reporting change
did not rerun that full suite or build. Consult the separate timing and
death-register questions in Brain before treating them as settled.
