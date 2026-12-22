# Wellbeing handoff for rules 326

Ryan authorised the wider mood catalogue including compliments after the rules 325 trial. The [implemented contract](WELLBEING_326.md) supersedes the proposal for current behaviour. The [first-year comparison](WELLBEING_326_RESULTS.md) covers three matching seeds. Local changes on main at 801afdce include the earlier uncommitted 325 work. Keep unrelated snapshot work separate.

## Verification

- npm.cmd run typecheck passed. The focused run below passed 128 tests across 12 files. The full suite was not repeated at 326. An earlier Windows PowerShell authorisation failure in longrun_runner remains unverified.
- Each final day-12 save passed load, resource balance and 90 ticks of deterministic continuation. The forest inspector showed Mira's home, grain harvest, food storage and first hammer effects with time remaining.
- Use fresh output directories for new observations. The final runs are under assessment_out/final/mood326-<seed>. Compare with days 1 through 12 under assessment_out/mood325-<seed>. Exclude preliminary 326 runs outside final.

```powershell
node node_modules/vitest/vitest.mjs run --maxWorkers=3 tests/wellbeing_326.test.ts tests/tool_pride_325.test.ts tests/rules_version.test.ts tests/rules_321.test.ts tests/recovered_mood_guard.test.ts tests/achievement.test.ts tests/clothing.test.ts tests/mending.test.ts tests/toys.test.ts tests/v321_continuation.test.ts tests/v322_continuation.test.ts tests/social_gravity.test.ts
```

## Interpretation

Mood rose in all three worlds. Travel also rose in all three and leisure fell in two. One ordinary compliment, from Kaia to Hal about his basket, demonstrates activation. Its frequency remains uncertain. The scoring comparison measures changed preferences among available candidates. It cannot establish what would have happened after taking another option. Long-run benefit, tuning and owner acceptance remain open.
