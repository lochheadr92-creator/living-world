# Living World — System Architecture & Execution Model

## 1.1 Repository & Lineage Baseline

- **Active integration checkout:** `C:\dev\Claude Experiment\living-world-integrate` (branch `main`, commit `5c02c1e8`, `CURRENT_RULES_VERSION = 322` in `src/sim/rulesversion.ts`).
- **Historical / sibling checkouts and worktrees:**
  - `C:\dev\Claude Experiment\living-world` — earlier checkout; contains historical/archive commits such as `archive/deepseek-b1-20261211`.
  - Additional sibling worktrees exist under `C:\dev\Claude Experiment\` (`living-world-integrate`, `lw-birth-ask-late-20261203`) and `C:\dev\` (`02-Simulation-Sandbox`, `03-Living-World-V3*`, `lw-anim-merge-20261127`, `lw-exp1-20261201`, `lw-exp2-nextgranary-20261202`, `lw-harvest-recovery-20261203`, `lw-ui-polish-1-20261208`, `lw-wt317-20261207`).

## 1.2 Product Identity & Core Invariants

Living World is a causal, deterministic simulation in TypeScript/Vite with sparse direct controls. It is designed around approximately 100 inhabitants in the Large profile (160 × 160 grid, four camps, immigration on/off depending on experiment) and smaller Normal profiles.

A single current simulation is maintained: new product worlds default to `dynamics: 'rich'` via `currentWorldSettings` in `src/sim/profiles.ts`. `authored` and `rich-unversioned` exist strictly for historical and diagnostic compatibility.

**Non-negotiable invariants:**

- Seeded randomness only; inspection must not perturb simulation state (`hashWorld` / purity checks).
- Local knowledge and plausible inhabitant decisions; no hidden omniscience in planning.
- Explicit resource origins, movement, consumption, and conservation ledgers.
- Save/replay continuity and numeric `rulesVersion` gating (`runsRulesVersion(world, N)` in `src/sim/rulesversion.ts`).

## 1.3 Rules-Version & Compatibility Architecture

Living World separates four distinct versioning concepts, as defined in `docs/DEVELOPMENT_POLICY.md`.

| Dimension | Role | Owner / Location |
|---|---|---|
| Rules version | Generation of simulation behaviour a world runs | `settings.rulesVersion`, `src/sim/rulesversion.ts` |
| Save format | Serialization byte/schema encoding | `VERSION` in `src/app/save.ts` (product format 5; diagnostic format 4) |
| Dynamics | Rule family (rich current vs. authored/absent legacy) | `settings.dynamics` |
| Replay / Lab intervention | Run reproducibility or controlled ablation/nudge | `scripts/statediff.ts`, `scripts/lab/lab.ts` |

**Current baseline:** `CURRENT_RULES_VERSION = 322`.

## 1.4 Key Rules-Version Milestones

### Rules 1–11: Baseline Rich Simulation

- v1 baseline rich simulation.
- v2 household food preparation (`src/sim/provision.ts`).
- v3 physical hut/house occupancy (`docs/HABITATION.md`).
- v4 spears and wolf defence.
- v6 fatal-injury hold.
- v7 household shelter plans (`src/sim/shelter.ts`).
- v8 courier full-pack recovery.
- v11 reconciliation of 8/9 collisions (`docs/CIVILISATION_IMPLEMENTATION.md`).

### Rules 12–58: Township, Settlement & Autonomy Foundations

- v12 township/storehouse coordination.
- v20 household relocation/founding.
- v21 settlement production/flow logs.
- v22 exchange journeys.
- v23 political alignment.
- v24 transmitted household meal practices.
- v25 operational retention/stump replacement/indexed lookup.
- v26 spatial finite-deposit geology.
- v27 night-wait boundary across conversation.
- v28 varied spare time (`src/sim/leisure.ts`).
- v29 event participant snapshots (`src/sim/events.ts`).
- v30 pending layout claims and 90-tick occupancy recovery (`src/sim/layout_claims.ts`).
- v31 individual work tastes (`src/sim/temperament.ts`).
- v32 observer-facing truth (`docs/OBSERVER_TRUTH.md`).
- v33 leave-heaviest-leftover (`src/sim/leave_heaviest.ts`).
- v34 plan reconsideration (`src/sim/intent.ts`).
- v35 crew re-entry consistency (`src/sim/crews.ts`).
- Subsequent versions continue survival, autonomy, and cognition development.

### Rules 59–115: Autonomy & Environment Programme

- v59 cart priority (`cart_priority.ts`).
- v60 recipe choice and workshop progress.
- v61 required-tool loss and recovery.
- v62 same-room care and truthful receipt.
- v63 personal capacity recovery via home store.
- v64 required workshop tools before conveniences.
- v65 running-destination candidate retention (`kept_target.ts`).
- v66 resident return-care.
- v67 stored household water.
- v68 full-pack water-care recovery.
- v69 bounded production graphs.
- v70 learned daily routines (`daily_routines.ts`).
- v71 scoped trips and work spells.
- v72 bounded trip provisions.
- v73 failed-source alternatives.
- v74 personal source experience.
- v75 arrival-only stock knowledge.
- v76 route learning.
- v77 corrected histories.
- v78 direct material receipts.
- v79 witnessed childcare learning.
- v80 completion reports.
- v81 failure explanations.
- v82 heard agreements and death knowledge.
- v83 personally discovered target changes.
- v84 requester withdrawal.
- v85 completed building shares and delay negotiation.
- v86 persistent ecology and field rest.
- v87 finite water budget.
- v88 flood access.
- v89 recoverable timber offcuts.
- v90 meal leftovers.
- v91 shared-place arrangements.
- v92 household continuity.
- v93 physical estate custody.
- v94 living-worker handover.
- v95 observed care acquisition.
- v96 practical warmth duties.
- v97 childcare return.
- v98 heard roof duties.
- v99 prepared project steps.
- v100 heard household supply.
- v101 promised supply non-duplication.
- v102 single roof promise.
- v103 personal decision ledger (`decision_ledger.ts`).
- v104 told at supper.
- v105 location questions.
- v106 care from remembered need (`remembered_need.ts`).
- v107 checked accounts of places.
- v108–110 home replacement, construction completion, and water search.
- v111–112 occasion participation and recovery.
- v113 wild-seed input and mature 45-day runs.
- v114 hungry ripe-grain harvest.
- v115 retained hand-tool prerequisite inputs.

### Rules 116–322: Recent & Active Frontier

The following milestones are explicitly identified in the supplied repository examination:

- v116 LW-01 paused-activity ending ledger.
- v122–133 survival capability families: preservation, indoor hearths, fibre/hide/wool garments and bedding, finite carcasses/butchery, traps/nets, kept sheep, body reserves, and trap reports.
- v134–147 recovered capabilities.
- v148 project material allocation; compact save format 5 is also associated with v148/v151.
- v149–153 survival-chain repairs.
- v154 teller-weighted hearsay.
- v155 care acquisition cleanup.
- v156 child task limits.
- v157–159 carry recovery and hand-feeding.
- v160 loaded spatial-grid ID sorting.
- v161 “place looked empty” ending text.
- v162 shared stone haul/storehouse.
- v163 estate release on household dissolution (`estate_release.ts`).
- v164 proposal belief boundaries (`proposal_belief.ts`).
- v165 fever signs (`fever_sign.ts`).
- v166 visible hunger/thirst signs (`visible_need.ts`).
- v167 knowledge-gated orphan adoption (`known_adoption.ts`).
- v168 knowledge-gated handover (`known_handover.ts`).
- v169 coarse seen stock (`seen_stock.ts`).
- v170 persistent worry about deceased (`known_worry.ts`).
- v171 told/kin home lookup (`known_home.ts`).
- v172 heard helper cap (`heard_helpers.ts`).
- v173 seen dependant signs (`seen_dependant.ts`).
- Later rules through v322 are documented in `STORE_INTEGRITY_322.md`, `RULES_315.md`–`RULES_321.md`, `SOCIAL_GRAVITY.md`, `SOCIAL_SCENES.md`, `ADVERSARIAL_REVIEW_20261204.md`, and `ADVERSARIAL_REVIEW_20261207.md`.

---

**Source baseline supplied:** repository examination of `living-world-integrate`, branch `main`, commit `5c02c1e8`, rules version 322. This document records that examination; it does not independently verify the checkout.
