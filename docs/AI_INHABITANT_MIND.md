# Experimental AI inhabitant mind: implementation and measured result

Date: 15 December 2026
Branch: `experiment/ai-inhabitant-mind`
Baseline: `main` at `3f34f806c7d609459ac0c3e796aa402759cd550e`

## Outcome

The smallest complete headless experiment is implemented and uncommitted, as requested. One selected inhabitant now has a validated persistent profile, profile-sensitive deterministic decisions, bounded actor-local factual experiences, separate fallible notes, authoritative engine validation, exact replay, a two-profile comparison and a first-person transcript report.

No live provider was called. No production UI, dependency, deployment or simulation rules-version change was added. The simulation remains the only action authority.

Design and alternatives: `docs/superpowers/specs/2026-12-15-ai-inhabitant-mind-design.md`. Existing architecture: `docs/INHABITANT.md`.

## Architecture

The implementation extends the existing external-controller path rather than creating another controller:

1. `src/sim/external.ts` still limits a controller to the choices the engine offers.
2. `src/agent/observe.ts` still supplies actor-local observation 18; another person's private state is not exposed.
3. Protocols `inhabitant/37` and `/38` add a validated `<your_profile>` block and bounded `<your_experiences>` records. `/38` also retains the existing notebook. Protocols 1–36 retain their previous selection and prompt behaviour.
4. `src/agent/profile.ts` validates and defensively copies a versioned identity using the simulation person's real name. A different profile cannot silently overwrite an existing one.
5. `src/agent/experience.ts` records only observed personal results, interactions, timestamped personal log entries and actual engine rejections. Entries are cleaned, deduplicated, expired by simulation tick, capped and defensively copied for prompts. Defaults are 32 retained entries, 12 shown and seven simulated days.
6. Model-written goals, intentions, inferences, uncertainties and journals remain fallible notes. They never become factual experience. A test model that writes `I succeeded` after an invalid action still leaves a factual `rejected` record.
7. `src/agent/transcript.ts` and `src/agent/run.ts` perform identical experience updates in live and replay, restore the recorded profile and limits before the start-hash check, and retain the existing tick-rewind behaviour.
8. `src/agent/experience_report.ts` separates `Recorded event` from `My interpretation`. Applied but unfinished actions are not called successful, missing interactions are not filled in, and the final sections cover current wants, factual memories, uncertainties and next intentions.

The profile and experience log live in `world.inhabitants`, so generic save/load and world hashes include them. Simulation decision code does not read them.

## Controlled decision evidence

`tests/inhabit_mind.test.ts` supplies the same observation with valid `socialize:2` / `Talk with Ana` and `gather:8` / `Pick berries` options:

- `neighbourly` selects `socialize:2`;
- `self-reliant` selects `gather:8`;
- a factual failed `Pick berries` result makes the self-reliant stub choose the social alternative and name that failure;
- critical hunger overrides the neighbourly social preference;
- every selected key is checked against the actual offers.

This is deterministic test instrumentation, not evidence of live-language-model quality. The scripted policy primarily uses needs, social/practical preferences and failure records; it does not demonstrate nuanced use of every profile field.

## Paired demonstration

Command:

```bash
npx vite-node scripts/inhabit_mind.ts -- --seed meadow --person Pavel --from-day 1 --days 0.25 --out inhabit_out/mind --overwrite
```

Both arms used Pavel (#997), ticks 2400–3000, the same serialized start and identical budgets. The shared hash before adding either profile was `4319d13a`. Choices and end worlds diverged.

| Arm | Calls | Rejected | Live end hash | Replay hash | Result |
| --- | ---: | ---: | --- | --- | --- |
| neighbourly | 10 | 0 | `4d195ac2` | `4d195ac2` | exact |
| self-reliant | 6 | 0 | `b3cb1b18` | `b3cb1b18` | exact |

Observed behaviour:

- Neighbourly Pavel selected requests, chats, offers and swaps, plus one water-fetching action. Recorded outcomes included failed requests/chats/offers, one partial friendly chat, one successful water fetch and one unfinished swap.
- Self-reliant Pavel selected gathering, sheep-grain work and exploration. Recorded outcomes included two successful berry gathers, two interruptions, one partial gather with nothing left and one unfinished exploration.
- Neither paired arm rejected an action. Rejection authority and false-success prose are covered separately by the controlled live/replay test.
- Both final actions remained under way at the window boundary and are reported as `unfinished`, not successful.

Artifacts:

- `inhabit_out/mind/comparison.json` and `comparison.txt`;
- `inhabit_out/mind/neighbourly/{transcript.json,experience.txt,replay.txt}`;
- `inhabit_out/mind/self-reliant/{transcript.json,experience.txt,replay.txt}`.

A separate CLI smoke run exercised `--stub mind --mind-profile self-reliant --memory --max-input-chars 100000 --max-experiences 16 --experience-days 3 --input-cost-per-million 10 --output-cost-per-million 20`. It used protocol 38, recorded the supplied rates, wrote `experience.txt`, and replayed one decision exactly to hash `b80655b7`. Artifacts are under `inhabit_out/mind_cli/`.

## Usage and cost

The paired run used `stub:mind`: no provider tokens were reported and no API cost was incurred. `usageAndCost` sums only actual provider usage, marks incomplete measurements, and calculates a cost only for complete API usage with both explicit nonnegative rates. Stub and manual runs never acquire an implied API cost from supplied rates.

The accounting test measures 1000 input and 100 output tokens at rates 10 and 20 per million, yielding `0.012` in the supplied rate units. Missing usage or rates produces no cost estimate.

## Verification

Observed commands and results:

```text
npm run typecheck
PASS, no TypeScript errors.

npx vitest run tests/inhabit*.test.ts tests/inhabitant*.test.ts
19 files passed; 114 tests passed; 23.03 s.

npm run test:quick
460 files passed; 4069 tests passed; 80.36 s.

npx vite-node scripts/inhabit.ts -- --mode replay --transcript inhabit_out/mind_cli/transcript.json --out inhabit_out/mind_cli
PASS; one decision consumed; end hash b80655b7 matched.
```

The focused tests also cover save/load identity and experience persistence, exact replay after a rejected action, resource conservation, another inhabitant's private data staying out of prompts, malformed profiles and limits failing before model use, factual-memory cap/expiry/deduplication, and truthful report/accounting behaviour. Existing app, manual, proposal, memory and historical-protocol tests passed within the groups above.

A final `npm test` attempt on 15 December 2026 reached the 300-second command limit before completion and reported one failure in `tests/day_observers.test.ts`: `TripShape snapshots tiny-gather pack claims without changing the world` expected every tiny-gather audit to have non-null `wantedUnits`. Re-running that file alone reproduced the same failure (1 failed, 9 passed; 18.77 s). The experiment and documentation tests then passed again (2 files, 18 tests; 4.68 s). The observer test does not import the experiment modules, and the experiment makes no simulation-behaviour change; the failure is recorded here rather than claimed as fixed or proven pre-existing. Existing Vite native-config and headless-renderer warnings also appeared.

## Changed files

- `src/sim/types.ts`: optional profile and factual experience state;
- `src/agent/profile.ts`: validation and two presets;
- `src/agent/experience.ts`: bounded factual experience;
- `src/agent/protocol.ts`: protocols 37/38 and prompt blocks;
- `src/agent/transcript.ts`, `src/agent/run.ts`: live/replay integration;
- `src/agent/stubs.ts`: deterministic profile-sensitive test double;
- `src/agent/experience_report.ts`: first-person rendering and usage accounting;
- `scripts/inhabit.ts`, `scripts/inhabit_mind.ts`: CLI and paired experiment;
- `tests/inhabit_mind.test.ts`: controlled evidence;
- this document and the design/plan under `docs/superpowers/`.

The unrelated `scripts/cart_episode_observe.ts` modification remains exactly 19 insertions and 5 deletions. Existing assessment outputs, `LIVING WORLD — RULES.txt`, and `inhabit_out_pilot_20261215/standard.txt` remain untouched. Nothing was committed, merged, pushed or deployed.

## Limits and unresolved risks

- This proves the mechanism, not behavioural benefit, live-model performance or long-horizon stability.
- One person, one seed and a quarter-day paired window cannot support an aggregate claim.
- Factual experience is limited to actor-local fields and rejection notifications. It is not a complete autobiography, and expiry/caps intentionally forget.
- Model notes may still be wrong or dishonest; the report labels them as interpretation rather than correcting their prose.
- The deterministic stub is deliberately simple. A live model may not follow the profile or use factual memories as intended.
- No current provider price or live token total is known. Cost remains unestimated without complete measured usage and explicit rates.
- The experiment is reversible and isolated on its branch, but it has not been integrated into `main`.
