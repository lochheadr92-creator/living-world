# Living World — System Architecture & Execution Model

## 1.1 Repository & Lineage Baseline

- **Original examination snapshot (historical):** `C:\dev\Claude Experiment\living-world-integrate` (branch `main`, commit `5c02c1e8`, `CURRENT_RULES_VERSION = 322` in `src/sim/rulesversion.ts`). The current checkout is recorded in section 1.7.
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


## 1.5 Runtime execution lifecycle (verified at HEAD 875fd226)

The runtime has one world-level mutation entry point: `stepWorld(world)` in `src/sim/world.ts`. It advances one simulation tick. The renderer interpolates from prior transforms; it does not own simulation progression.

### Tick and person order

1. `stepWorld` records previous person/animal transforms, then advances environment, flood, hardship, occasions, crews, water, ecology, sources, plots, buildings/facilities, reservations, roads, groundwater, wells, clothing, carcasses, gear, livestock, wildlife and wolf processes.
2. It rebuilds the mobile spatial grid and visits a snapshot of the person list in a tick-rotated order: `list[(i + tick) % n]`. This is deliberate deterministic ordering, not a random shuffle.
3. `stepPerson` resolves fatal injury where the applicable rule requires it, updates needs and personal state, settles intentions and handovers, then performs due local observation and belief refresh.
4. Social contact and commitment checks run before the person's pause/decision gate. A person without an activity may resume suspended work or decide when `nextThink` is due. A person with an activity reviews it when due or when an urgent interruption applies.
5. The current activity advances through `stepActivity`. After the person pass, world-level social/meal and slow processes run, then `world.tick` increments.

The exact order is code-owned by `src/sim/world.ts`; this summary is a navigation aid. When diagnosing a timing-sensitive issue, inspect the live function rather than assuming this prose includes every conditional cadence.

### Decision-to-outcome path

```mermaid
flowchart TD
  A[World tick: stepWorld] --> B[stepPerson: needs and personal state]
  B --> C[perceive: local observations]
  C --> D[knowledge: beliefs and remembered accounts]
  D --> E[decision: build legal options]
  E --> F[rankOptions: filters and utility]
  F --> G[intent: plan alignment and next step]
  G --> H[startActivity]
  H --> I[Travel and arrival validation]
  I --> J[Domain handler: physical work]
  J --> K{Outcome}
  K -->|success / partial| L[Physical and social consequences]
  K -->|failed / interrupted| M[Reason and recovery state]
  L --> N[endActivity: release claims and close records]
  M --> N
  N --> O[Later observation, memory and decisions]
  O --> P[save / load continuation and viewer inspection]
```

This is a conceptual path, not a claim that every activity uses every stage. Some activities begin at the current tile; some do not reserve resources; some are interrupted before arrival; and some domain effects occur in world-level ticks rather than through a person activity.

### Stage responsibilities

- **World scheduling:** `world.ts` owns tick order and the cadence at which person and world processes run.
- **Local observation:** `perception.ts` determines what is sensed and snapshots entities through `knowledge.ts`. The sensing radius depends on light, weather and life stage; indoor observation follows the same-space path.
- **Belief storage and update:** `knowledge.ts` owns belief insertion, replacement, deletion and per-kind indexing. `learn` preserves a fresher existing account over older information. Specialised modules own their own belief semantics and are called by perception/news flows.
- **Option construction and ranking:** `decision.ts` gathers options from survival, work, production, social, place, journey and other option builders, applies hard eligibility filters, then ranks legal choices. The inspector's observer path is guarded separately so asking what someone could do does not mutate simulation state.
- **Private plans:** `intent.ts` owns the lifecycle of persistent intentions (adoption, step selection, set-aside, resumption, completion and abandonment). A plan is not itself a physical action; its current step must still become an ordinary activity.
- **Activity lifecycle:** `activities.ts` owns activity creation, travel/work progression, start and end. `handler_table.ts` defines the handler contract; `activity_register.ts` loads the domain registrations. Domain handlers in `act_resource.ts`, `act_build.ts`, `act_farm.ts`, `act_production.ts`, `act_misc.ts`, `social.ts`, `meals.ts` and `welfare.ts` own their specific work effects.
- **Movement:** `activities.ts` coordinates travel and activity phase; `pathfinding.ts`, `registry.ts`, `habitation.ts`, `environment.ts` and flood-access modules supply path, access and movement constraints.
- **Resource accounting:** `economy.ts` owns common transfer, create, consume, claim/release and conservation operations. Domain handlers decide which transaction is appropriate; they should not silently bypass the ledger.
- **Decision outcome trace:** `decision_ledger.ts` writes at decision time from `decision.ts` and closes the matching activity entry from `activities.ts`. It is bounded personal inspection history and is explicitly not read by simulation decisions.
- **Feed and chronicle:** `events.ts` owns event/log/result recording and bounded feed/chronicle retention. It records outcomes; it is not a substitute for checking the physical state or resource ledger.
- **Persistence and compatibility:** `src/app/save.ts` serializes and deserializes the world and invokes reconciliation/validation. `src/sim/rulesversion.ts` owns supported rules generations and version eligibility. Domain modules own their validators for domain state. Save format, rules version and dynamics are separate dimensions.

## 1.6 Rules history and compatibility index

Use the repository records as the complete index; do not try to infer the history from this overview's selected milestone list.

| Scope | Navigation summary | Authoritative detail |
|---|---|---|
| Rules 1–11 | Initial integrated simulation, household food preparation, habitation, defence, shelter and early recovery | `docs/RULES_LOG.md`; feature contracts linked from each checkpoint |
| Rules 12–58 | Township, settlement, exchange, ecology, social foundations, personal plans and early autonomy | `docs/RULES_LOG.md` |
| Rules 59–115 | Autonomy, production, tools, journeys, household supply, local knowledge and decision-ledger foundations | `docs/RULES_LOG.md`, `docs/DEPENDENCY_CHAIN_PROGRAMME.md` |
| Rules 116–173 | Activity endings, survival capability families, physical custody and progressively tighter knowledge boundaries | `docs/RULES_LOG.md`, `docs/SURVIVAL_CAPABILITIES.md`, feature contracts |
| Rules 174–255 | Gap/repair streams, growth, household stores, settlement and resource-chain development | `docs/RULES_LOG.md`, `docs/RULES_RANGES.md`, `docs/GROWTH_PLAN.md` |
| Rules 256–322 | Keyed draws, social scenes, livestock, personal learning, social gravity, close talk, and current store/food integrity | `docs/RULES_LOG.md`; especially `docs/VARIETY_315.md`, `docs/CHILD_TALK_316.md`, `docs/AUDIT_LINKS_317.md` and `docs/RULES_318.md`–`docs/RULES_321.md` and `docs/STORE_INTEGRITY_322.md` |

`docs/RULES_LOG.md` is the chronological checkpoint record: each entry states what changed, what was measured and where evidence lives. Historical entries are not silently rewritten when later evidence changes the interpretation. `docs/RULES_RANGES.md` records stream claims and numbering provenance; it is not a substitute for the checkpoint history.

The current code's `SUPPORTED_RULES_VERSIONS` in `src/sim/rulesversion.ts` is the compatibility authority. At this snapshot it contains 304 supported values from 1 through 322; not every integer in that interval is supported. Version 5 is an explicitly rejected experimental generation, and other gaps include unused, skipped or unintegrated numbers. Never infer support from a number being lower than the current version. Use `validateRulesVersion`, `runsRulesVersion` and the recorded lineage rules.

## 1.7 Current repository confirmation

The original examination recorded commit `5c02c1e8`. The three reference documents were subsequently published in commit `875fd226c40f8fcc440500e01222a02fa0e40d19`. On 11 December 2026 the active checkout was rechecked at that commit on `main`, tracking `origin/main`, with a clean working tree and zero ahead/behind commits. `CURRENT_RULES_VERSION` remains 322. Product save format is 5; diagnostic serialization defaults to format 4. This is a repository-state confirmation, not a new simulation benchmark.
