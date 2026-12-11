# Living World — Causal Chains, Subsystem Ownership & Known Gaps

## 2.1 End-to-End Causal Chain Model

Major simulation capabilities are evaluated across eleven transitions:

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
