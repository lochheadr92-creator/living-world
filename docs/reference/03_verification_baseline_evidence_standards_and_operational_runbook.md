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

## 3.4 Original examination notes (historical snapshot)

At the time of the original examination, the repository state was reported as follows. These are historical notes; section 3.6 records the later published and rechecked state.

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


## 3.6 Current repository and evidence baseline (11 December 2026)

This section supersedes the pending-placement description in 3.4. The three reference documents are present under `docs/reference/` and were published in commit `875fd226c40f8fcc440500e01222a02fa0e40d19`. The active checkout was rechecked on `main` at that commit, tracking `origin/main`, with a clean working tree and zero commits ahead or behind. The current rules version is 322 (`src/sim/rulesversion.ts`). Product save format is 5; diagnostic serialization defaults to format 4.

### Evidence already recorded for rules 322

`docs/STORE_INTEGRITY_322.md` records three Normal product worlds with arrivals enabled, seeds `gen-2`, `aspen` and `river`, each run for two days at rules 322:

- 276 food-gathering starts, 12 completed breakfasts and 32 breakfast portions laid across the three worlds.
- Each world conserved inventory and matched its format-4 and format-5 reloads for the next 120 ticks.
- The sample contained no store-food claim or building collapse.
- Population-level benefit was not measured.

This is a small ordinary-world observation plus conservation and continuation evidence for the stated sample. It is not a mature viability run, a multi-seed aggregate comparison, or evidence that the store-claim and collapse paths activated in those worlds.

### Evidence status for this documentation change

This change updates documentation only. It does not change simulation rules, saved state, serialization, UI or runtime scheduling. No new behavioural or aggregate-effectiveness claim is made. The documentation-specific checks and their exact results are recorded in the implementation report/commit accompanying this update. Do not describe a check as passed until its command has completed successfully on the recorded revision.

## 3.7 Verification commands and when to use them

Run from `C:\dev\Claude Experiment\living-world-integrate`.

### Repository and diff integrity

```powershell
git status --short --branch
git diff --check
git diff --stat
```

### TypeScript and focused tests

```powershell
npm run typecheck
```

```powershell
npx vitest run --config vitest.quick.config.ts tests/agent_docs.test.ts
```

For an implementation, run the directly affected contract tests as well as the relevant quick suite:

```powershell
npm run test:quick
```

The repository's quick suite deliberately excludes retained continuation pins, `zz_review` files and the files named in `tests/helpers/slow_tests.ts`. It is a development check, not the full acceptance suite.

### Main-line integration and special suites

```powershell
npm test
```

The full suite is the required suite before merging to `main`. Record file count, test count, duration, worker count and every failure; classify failures against the preceding accepted baseline rather than hiding them.

```powershell
npm run test:evidence
```

Runs the two review tests that consume gitignored evidence and are intentionally excluded from both the quick and full suites.

```powershell
npm run test:archive
```

Runs the retained historical continuation pins below the support floor. Those pins remain preserved but are intentionally outside the ordinary full suite.

A documentation-only change should run the focused documentation guard and `git diff --check`; typecheck is useful as a repository health check but does not validate prose. Run broader suites when a change touches code or when the task's acceptance contract requires them. Never imply that a focused test represents the full suite.

## 3.8 Causal verification record template

For any implementation report or benchmark, record enough provenance for another run to reproduce or challenge the claim:

| Field | Required record |
|---|---|
| Source identity | Full Git commit, branch/worktree, clean/dirty status and hashes of any uncommitted source used |
| Simulation identity | `CURRENT_RULES_VERSION`, world's actual `settings.rulesVersion`, dynamics, save format and lineage where applicable |
| World setup | Profile, map dimensions, seed, founders/camps, immigration, starting settings and any staged intervention |
| Run window | Start/end tick and day, duration/budget, exact stop reason, resumed-save provenance |
| Intervention | Control, nudge, ablation/removal arm and the single difference being tested |
| Causal trace | Actor, observed facts and timestamps, option offered/blocked/ranked, activity ID, travel/arrival, handler result, physical state delta and end reason |
| Accounting | Resource ledger/conservation result, claim/reservation state, ownership and save validation |
| Continuation | Exact save/load boundary, continuation length, state/hash equality criteria and result |
| Viewer evidence | Actual rendered page/inspector/feed/chronicle capture, tied to the same source and save |
| Interpretation | Mechanism proof, ordinary opportunity, ordinary activation, aggregate effect, adverse results, nulls and unverified links kept separate |

Do not count repeated samples of the same person/request as independent opportunities. Report denominators and observation windows. A null means no activation was observed in that sample, not that the mechanism is impossible. A staged fixture proves only the staged conditions. Aggregate benefit requires the project's controlled comparison design, including uncertainty and the relevant control/nudge/ablation arms.

## 3.9 Documentation maintenance policy

- Source code and current tests are authoritative for runtime behaviour. These reference documents are maps and evidence summaries; they must not silently override the implementation.
- Keep `docs/RULES_LOG.md` as the dated, newest-first checkpoint history. Add one paragraph for each new rules version there and the feature's own contract file under `docs/`; do not add per-version checkpoint paragraphs to `AGENTS.md` or copy the entire rules history into this reference set.
- Keep `docs/RULES_RANGES.md` as stream-numbering/provenance information. Confirm `SUPPORTED_RULES_VERSIONS` in `src/sim/rulesversion.ts` before describing compatibility; the numeric interval up to the current version is not necessarily contiguous.
- Preserve historical measurements and verdicts as dated records. If a later run changes the interpretation, add a newer dated correction and link both records rather than silently rewriting the old result.
- When module ownership changes, update section 2.5 and the relevant contract document in the same task. Name the authoritative mutation owner and distinguish it from option builders, adapters, inspectors and validators.
- When the current checkout changes, update the current repository confirmation (commit, branch, rules version, save format, clean/dirty state and check date). Retain original examination baselines only as explicitly historical snapshots.
- Every verification statement must name the source revision and the exact command/run configuration. Record failures, partial runs, budget stops, null activations and adverse outcomes. Do not promote a mechanism test into an ordinary-activation or aggregate-benefit claim.
- Keep edits bounded. Documentation improvements do not authorise unrelated simulation tuning, a new control, or a broader product redesign.
