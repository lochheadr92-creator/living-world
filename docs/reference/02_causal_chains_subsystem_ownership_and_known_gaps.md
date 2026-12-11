# Living World — Causal Chains, Subsystem Ownership & Known Gaps

## 2.1 End-to-End Causal Chain Model

Major simulation capabilities are summarised below in five grouped transitions; section 2.4 expands them into a twelve-step diagnostic sequence:

1. Local Observation → Retained Knowledge / Belief
2. Eligible Decision → Chosen Intention
3. Prerequisites & Resource Claims → Accepted Physical Action
4. Interruption or Completion → Resource & Social Consequences
5. Saved State → Later Behaviour → Viewer Understanding

Across `docs/DEPENDENCY_CHAIN_PROGRAMME.md`, `docs/AUTONOMY_VALIDATION.md`, and `docs/ADVERSARIAL_REVIEW_20261207.md`, the central architectural pattern is:

### Staged / Mechanism Proof vs. Ordinary Activation

Many multi-step chains (for example, cart assembly → hauling → construction; water-care recovery; roof repair duties; workshop chains) are proven end-to-end in staged scenarios or focused contract tests. However, they show low, zero, or noisy ordinary activation in unguided multi-day runs.

Likely contributing constraints include:

- Competing survival drives: hunger, thirst, warmth, and sleep.
- Travel-time overhead.
- Pack-capacity constraints.
- Prerequisite scarcity.

A staged test demonstrates that a mechanism can work under constructed conditions. It does not, by itself, demonstrate that the mechanism activates reliably or produces an aggregate benefit in ordinary simulation.

### Epistemic / Omniscience Hardening

A sustained multi-version effort, especially rules 164–173 and earlier A7/A8 slices, has replaced direct world-state reads with locally perceived signs, told/seen beliefs, dated accounts, and explicit knowledge of death and whereabouts.

The design objective is that inhabitants act on information they could plausibly have acquired, rather than hidden global state.

## 2.2 Subsystem Map & Status Classification

| Domain / Capability | Status | Key Modules / Docs | Primary Caveats & Open Gaps |
|---|---|---|---|
| Decision Ranking & Leisure | Implemented & connected | `src/sim/decision.ts`, `src/sim/leisure.ts`, `src/sim/temperament.ts`, `src/sim/daily_routines.ts` | Work tastes (+/-1.5) do not override survival/social needs; leisure places are gated by beliefs, danger, and time of day. |
| Food, Water & Winter Provisioning | Implemented; ordinary efficacy partial | `src/sim/provision.ts`, `src/sim/hardship.ts`, `src/sim/hungry_harvest.ts`, `src/sim/stored_water.ts`, `src/sim/water_care_capacity.ts` | Adverse multi-day runs still occur (e.g. rules-114 forest day-45 zero-survivor outcome retained as historical evidence); full packs still create friction despite hand-feeding (159) and home-store deposits (63/68). |
| Habitation, Shelter & Estate Custody | Implemented & connected | `src/sim/shelter.ts`, `src/sim/layout_claims.ts`, `src/sim/home_replacement.ts`, `src/sim/estate_release.ts` | Rules 163 releases estate parcels on household dissolution; loaned tools and meal leftovers remain noted open items in the programme register. |
| Production, Tools & Carts | Staged proven; ordinary cart use sparse/null in short screens | `src/sim/batch_plan.ts`, `src/sim/cart_priority.ts`, `src/sim/kept_target.ts`, `src/sim/project_hand_inputs.ts`, `src/sim/ready_step.ts` | Saw-vs-hammer, tool-loss recovery, and prepared-step completion work in staged runs; ordinary 45-day Normal runs often yield zero carts. |
| Social, Care & Knowledge Propagation | Active frontier; partial coverage | `src/sim/social.ts`, `src/sim/remembered_need.ts`, `src/sim/seen_dependant.ts`, `src/sim/known_adoption.ts`, `src/sim/known_handover.ts`, `src/sim/known_worry.ts`, `src/sim/known_home.ts`, `src/sim/heard_helpers.ts` | Sight/belief boundaries tightened; teller reliability, overheard beliefs, and full cross-story/disease extensions remain staged across programme rows. |
| Causal Inspection & AI Seam | Connected (bounded) | `src/sim/decision_ledger.ts`, `src/sim/proposals.ts`, `src/sim/external.ts`, `src/agent/` | Decision ledger links decisions to activities and endings (with LW-01 paused-activity endings from rules 116); observation-to-later-consequence links remain a programme target. |

## 2.3 Interpretation Rules for Status

Use these distinctions when assessing a subsystem:

- **Implemented** means the mechanism exists in the codebase.
- **Connected** means the mechanism is wired into the relevant simulation flow.
- **Staged proven** means a controlled scenario demonstrates the mechanism under specified conditions.
- **Ordinary activation** means the mechanism occurs in unguided runs without manually constructing its prerequisites.
- **Aggregate effectiveness** means controlled comparisons show a repeatable population- or system-level benefit over an appropriate horizon.

Do not collapse these categories into a single “working” label. In particular, staged proof must not be presented as evidence of ordinary activation or aggregate effectiveness.

---

**Source baseline supplied:** repository examination of `living-world-integrate`, branch `main`, commit `5c02c1e8`, rules version 322. Caveats and gaps are the findings recorded in that examination, not independently re-audited here.


## 2.4 Expanded causal-chain diagnostic

Use this sequence to find the first broken transition. Do not jump directly from an intended goal to the final outcome; preserve the actor, tick, knowledge and physical state at each boundary.

1. **World opportunity exists.** The relevant source, person, building, site, animal, need or environmental condition exists and is eligible in the physical world. Check the domain owner and the world-tick cadence in `src/sim/world.ts`.
2. **Observation is due.** The actor reaches a perception pass at the relevant tick. Check `stepPerson`, `PERCEIVE_EVERY`, and the relevant belief-refresh cadence. A condition existing in the world does not mean this person has seen it.
3. **Observation is lawful and in range.** `perception.ts` applies sensing radius, visibility, distance, same-space and entity-specific rules. Confirm that the actor could actually observe the fact at that time.
4. **Knowledge is retained correctly.** `knowledge.ts` snapshots and stores the observation; specialised knowledge modules may add dated accounts, source reliability, remembered signs or personal histories. Check freshness, source, observer, origin and whether hearsay is allowed to replace the prior account.
5. **A candidate option is constructed.** The relevant `options_*` or domain option builder must produce an option from the actor's available state and knowledge. If absent, inspect its explicit gates and blocked reason before inspecting ranking.
6. **The option survives eligibility filters.** `decision.ts rankOptions` applies child/task limits, relief protection, critical-need priority, danger response, cooldowns and other hard filters. A high utility score cannot rescue an option removed by a hard filter.
7. **The candidate is selected and aligned with a plan.** `decision.ts` ranks the remaining options; `intent.ts` supplies plan continuity, next-step and abandonment logic. A plan being present does not prove its next action is feasible or selected.
8. **The activity is successfully created and started.** `launch` calls the option factory and `startActivity`. Check target/standing position, activity data, ownership, pack room, reservations and any start-time validation. Resource claims are conditional: not every activity reserves goods or slots.
9. **Travel and arrival succeed.** `activities.ts` and `pathfinding.ts` own travel progression. Check path existence, terrain, flood/access rules, carrying speed, target movement/removal, expiry and arrival-time revalidation. A plan or accepted activity is not proof of arrival.
10. **The domain handler performs physical work.** The registered handler's `begin`, `work` and optional `onEnd` own the activity-specific effect. Check the actual stock/condition/ownership before and after; do not infer a transfer or construction from an activity label.
11. **The activity closes and consequences settle.** `endActivity` is the common end path: it releases activity claims, invokes the handler's end hook, records learning/routine/journey/promise outcomes, sets the result and closes the linked decision-ledger entry. Verify the resource ledger, request/commitment state, ownership and event records separately.
12. **The consequence survives and is understood later.** Check later observation, memory refresh, subsequent decisions, save/load continuation and the actual inspector/feed/chronicle output. A feed line or decision-ledger entry is not proof that the underlying state is correct; rendered explanation must agree with it.

### First-failure worksheet

For a single trace, record:

- World seed/profile, dynamics, rules version, source revision and exact tick range.
- Actor ID and household; actor's position, life stage, needs, inventory, activity and private plan.
- What the actor had actually seen or been told, with belief source and observation/learning tick.
- The option key, label, utility, blocked reason, hard filter, ranked position and alternatives.
- Activity ID, kind, target, plan ID, phase, path/arrival result, claims and expiry.
- Handler begin/work result and physical before/after state.
- Every item transfer/create/consume/spoil entry and claim release relevant to the action.
- End outcome and exact reason; request, promise, relation, ownership and event changes.
- What the actor later learns, what they do next, and what the viewer can actually inspect.
- Whether the trace is staged, an ordinary-world opportunity, an ordinary activation or a measured aggregate comparison.

Stop at the earliest transition that contradicts its contract. Later symptoms may be downstream effects; fixing them first risks masking the cause.

## 2.5 Subsystem ownership map (current source ownership)

“Owner” here means the module responsible for the authoritative transition or mutation. It does not mean every related field is physically declared there: shared types live in `types.ts`, and supporting modules supply bounded services.

| Subsystem | Primary owner(s) | Inputs and outputs | Invariants / diagnostic boundary |
|---|---|---|---|
| Tick orchestration | `world.ts` | Runs world processes and each person's ordered pass; increments the tick | One deterministic mutation schedule. Diagnose cadence/order here before assuming a subsystem did not run. |
| Environment and spatial access | `environment.ts`, `hydrology.ts`, `flood.ts`, `ecology.ts`, `registry.ts`, `pathfinding.ts` | Weather, water, terrain/ecology and spatial indexes feed movement and source access | Physical state and access must agree; path/visibility/access are distinct questions. |
| Perception and personal knowledge | `perception.ts`, `knowledge.ts`, plus specialised knowledge modules | Nearby physical facts become actor-specific snapshots, beliefs, signs, whereabouts and dated accounts | Local sensing and freshness rules; a world fact is not automatically an actor fact. Use the specialised module for the particular memory type. |
| Option generation and choice | `decision.ts`, `optutil.ts`, `options_survival.ts`, `options_work.ts`, `options_social.ts`, `options_places.ts`, `production.ts`, `journey.ts` and domain option builders | Actor state/knowledge and legal physical possibilities become candidate options, blocked reasons and a ranked choice | Eligibility filters precede utility ranking. Inspect the builder and the filter that removed an option before tuning scores. |
| Persistent intentions | `intent.ts`, with project/plan helpers such as `project_graph.ts`, `project_step.ts`, `project_compile.ts` | A longer goal is adopted, stepped, resumed, set aside, completed or abandoned | Intentions do not create resources or bypass ordinary activities; each step must be feasible and physically executed. |
| Activity lifecycle and movement | `activities.ts`, `handler_table.ts`, `activity_register.ts`, `pathfinding.ts` | Creates activities, moves actors, validates arrival, advances work and ends activities | Common end path releases claims and closes outcomes. Domain handlers own the actual task effect. |
| Physical task effects | `act_resource.ts`, `act_build.ts`, `act_farm.ts`, `act_production.ts`, `act_misc.ts`, `meals.ts`, `welfare.ts`, `social.ts` | Registered handlers mutate the relevant source, store, site, building, plot, person or social record | Confirm the physical state transition, not just the activity name, log line or successful handler return. |
| Resource accounting and claims | `economy.ts`, with domain-specific transfer callers | Creates, consumes, spoils and transfers goods; claims and releases units/slots/plots; reports conservation | Every movement has an origin/destination and every create/consume/spoil is accounted for. Claims must be released on failure, interruption, expiry and target removal. |
| Social and communication state | `social.ts` plus focused owners such as `reputation.ts`, `promise_knowledge.ts`, `promise_outcomes.ts`, `continuity_knowledge.ts`, `known_*` and relationship modules | Talks, requests, commitments, refusals, promises, news and relationship consequences | A request, promise, heard fact and completed delivery are separate states. Check who knows what and who owns each obligation. |
| Decision and event observability | `decision_ledger.ts`, `events.ts`, `inspect.ts` and inspector modules | Records the decision as made, activity outcome, feed/chronicle events and rendered explanations | Observability must report actual state. The decision ledger is bounded and not read by simulation decisions; it cannot be treated as a causal engine. |
| Save/replay compatibility | `src/app/save.ts`, `rulesversion.ts`, and domain validators | Encodes/decodes the world, validates references and module-owned state, checks rules generation/lineage | Save format, rules version and dynamics are distinct. A successful save is not proof of correct continuation; compare exact continuation where required. |

### Ownership rules for future changes

- Put a behavioural rule beside the module that owns the state transition, not in a report/inspector adapter.
- Reuse `economy.ts` for physical accounting and the common activity end path for cleanup.
- Keep actor knowledge actor-local. If a decision needs a fact, identify how that actor observed or learned it.
- Keep scheduling in the existing tick path unless a measured need justifies a new cadence.
- Do not make the decision ledger, feed text, inspector labels or probe counters authoritative simulation state.
- Update the relevant contract and tests alongside the owning implementation; update the rules checkpoint and continuation evidence when behaviour or compatibility requires it.

## 2.6 Current-code confirmation and limits

The ownership map above was checked against the live source at `875fd226` on 11 December 2026, including `world.ts`, `perception.ts`, `knowledge.ts`, `decision.ts`, `intent.ts`, `activities.ts`, `activity_register.ts`, `handler_table.ts`, `decision_ledger.ts`, `economy.ts`, `events.ts` and `save.ts`.

This is a module-ownership map and diagnostic aid, not a fresh behavioural audit. The ordinary-activation and aggregate-effectiveness gaps in section 2.2 remain open unless a newer named evidence record closes them. The 7 December adversarial review is a targeted review of two specific defects, not a line audit of all subsystems. Rules 322's store/food observations are recorded in `docs/STORE_INTEGRITY_322.md`; they do not establish a population-level benefit.
