# Living World — Verification Baseline, Evidence Standards & Operational Runbook

## 3.1 Matching Evidence to Claims

The evidence policy in `docs/DEVELOPMENT_POLICY.md` requires each claim to be supported by the appropriate evidence class. Do not substitute one class for another.

| Evidence class | What it establishes | Appropriate evidence |
|---|---|---|
| Correctness | A defect is fixed and the relevant contract holds | Defect reproduction plus passing contract/unit tests |
| Physical Coherence | State transitions preserve physical and accounting invariants | Balanced resource ledgers, released claims, deterministic replay, and save/load continuation equality |
| Readability | The interface and inspector accurately expose underlying state | Rendered UI/inspector artifacts showing actual state without invented motives or stale status |
| Variety & Watchability | The simulation produces identifiable, reproducible behavioural variation | Named, reproducible situations and behavioural differences |
| Aggregate Effectiveness | A change improves outcomes across appropriate conditions | Controlled comparisons with uncertainty (control + nudges + isolated ablation) on an appropriate profile and horizon—not a single staged scene or uncontrolled single-seed trajectory |

## 3.2 Standard Verification Commands

Run commands from:

`C:\dev\Claude Experiment\living-world-integrate`

### Typecheck

```powershell
node node_modules/typescript/bin/tsc --noEmit
```

### Focused / Core Contract Tests

```powershell
node node_modules/vitest/vitest.mjs run tests/meat_item_validation.test.ts tests/helper_learning.test.ts tests/longrun_runner.test.ts
```

### Save / Economy / Continuation Tests

```powershell
node node_modules/vitest/vitest.mjs run tests/save.test.ts tests/economy.test.ts tests/v107_continuation.test.ts
```

## 3.3 Costly / Multi-Seed / Mature Benchmarks

Per `AGENTS.md` policy:

- Runs exceeding approximately three minutes on the 4-core environment, or requiring many Large (160 × 160) seeds, belong on a high-core Windows workstation (such as the 24-core machine referenced in `AGENTS.md`).
- Launch costly ensembles detached with `Start-Process` so session timeouts do not terminate active runs.
- When resuming `scripts/lab.mjs`, reuse the same output directory only for the same rules version and source revision.
- Use a fresh output directory after source changes.

## 3.4 Current State & Practical Notes

The repository examination reported:

- No files in the repository were modified or overwritten during the examination.
- The three reference documents were proposed as standalone source materials under `docs/` or a scratch/report path, pending placement.
- The baseline described was `living-world-integrate`, branch `main`, commit `5c02c1e8`, rules version 322.

## 3.5 Operational Runbook

Before relying on this baseline for implementation or release decisions:

1. Confirm the active checkout is `C:\dev\Claude Experiment\living-world-integrate`.
2. Confirm branch `main` and inspect the current commit; do not assume the recorded commit remains current.
3. Confirm `CURRENT_RULES_VERSION` in `src/sim/rulesversion.ts`.
4. Check the working tree before running or changing anything; preserve existing modified and untracked work.
5. Run the typecheck and focused test groups relevant to the change.
6. For physical-coherence changes, include ledger, deterministic replay, and save/load continuation evidence where applicable.
7. For visual/readability claims, capture the actual rendered UI or inspector state.
8. For ordinary activation or aggregate-effectiveness claims, use controlled multi-seed comparisons at an appropriate profile and horizon.
9. Keep benchmark outputs tied to the exact source revision and rules version. Use a new output directory after source changes.
10. Report what was run, the exact revision, pass/fail outcomes, observed limitations, and which claims remain unverified.

---

**Source baseline supplied:** repository examination of `living-world-integrate`, branch `main`, commit `5c02c1e8`, rules version 322. Commands and policy references are reproduced from the supplied examination and should be checked against the current checkout before execution.
