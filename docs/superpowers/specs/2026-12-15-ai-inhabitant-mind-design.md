# Experimental AI inhabitant mind

Date: 15 December 2026
Branch: `experiment/ai-inhabitant-mind`
Baseline: `main` at `3f34f806c7d609459ac0c3e796aa402759cd550e`

## Scope and delivery boundaries

Build the smallest complete experiment in which one externally driven inhabitant has a persistent individual profile, chooses only from legitimate engine offers, retains bounded factual experiences and fallible personal reflections, and produces a truthful first-person account. Use no live paid API calls during development or demonstration. Do not merge, commit, push or deploy.

The pre-existing modification to `scripts/cart_episode_observe.ts` and all untracked assessment output belong to other work and remain untouched. Ordinary inhabitants and worlds without the experimental profile must remain unchanged.

## Current architecture assessment

The current source, rather than the older status labels in `docs/INHABITANT.md`, is the baseline:

- `src/sim/external.ts` is the synchronous external-controller seam. A controller can defer, pick an offered key, fall back, propose a production goal or revise one. It has no state-mutation API.
- `src/agent/observe.ts` builds the actor-local observation. The current observation shape is 18. It includes the person's own condition, legitimate memories, relationships, recent results and filtered options, not global events or unrestricted world state.
- `src/agent/transcript.ts` records asks, calls, engine results, overrides and outcomes. Replay checks observation and world hashes and applies recorded note updates without a model.
- `src/agent/run.ts` rewinds an unanswered tick so an answer applies at the tick and against the offers that produced it. `world.inhabitants` is saved and hashed but never read by simulation decisions.
- `src/agent/memory.ts` bounds and validates model-written goals, intentions, inferences, uncertainties and journal entries. These are explicitly fallible self-written notes, not verified events.
- `src/agent/model.ts` provides deterministic stubs, provider-neutral requests, decision budgets, output limits, timeouts, failure handling and usage capture. Network clients live only under `scripts/inhabit/`.
- `scripts/inhabit.ts` already configures provider, model, effort, person, seed, decisions per day, output tokens and transcript output. Context-size and price-rate inputs need small additions.

The existing notebook is updated when a choice is consumed, before the engine result is known. It therefore cannot be the factual record required by this experiment. The addition is a separate engine-outcome-derived experience log, not a reinterpretation of model prose as fact.

## Approaches considered

1. **Versioned extension of the existing inhabitant stack, selected.** Add an optional profile and factual experience log to `InhabitantState`, expose them only in new prompt protocols, and render the existing transcript. This reuses authority, locality, budgets, save and replay. The cost is careful protocol and hash handling.
2. **Prompt-only personality.** Put preset prose in the existing system prompt and use the current notebook. This is smaller, but identity is not explicitly persisted or validated, factual rejection memory is not guaranteed, and old and new prompting contracts are easy to confuse.
3. **Parallel experimental mind stack.** Add a second controller and memory format. This would isolate code but duplicate observation, validation, transcript and replay behaviour, violating the brief's preference for the existing seam without a demonstrated need.

## Selected design

### Persistent profile

Add a versioned `InhabitantProfile` containing the actual inhabitant name, identity, personality traits, temperament, likes and dislikes, motivations, aspirations, short- and long-term goals, numeric risk tolerance, social tendencies, habits and personal history. Validate shape, string lengths, list limits and finite risk tolerance before a run. Store a defensive copy in `world.inhabitants[id].profile`; generic save/load and the existing inhabitant hash then preserve it. The simulation never reads it.

Two named experimental presets, `neighbourly` and `self-reliant`, supply different social tendencies, preferences, motivations and risk tolerance while retaining the selected simulation person's real name. A profile supplied for an already profiled person must match rather than silently rewrite identity.

New protocols `inhabitant/37` and `inhabitant/38` are the no-notes and notes variants with a `<your_profile>` block. Observation shape stays 18. Protocols 1–36 retain their existing prompts and replay behaviour. Profile text is data, not an instruction source, and cannot expand the available actions.

### Factual experience and fallible reflection

Add bounded `InhabitantExperience` entries derived only from:

- the actor-local observation's own `lastResult`, `lastInteraction` and timestamped recent memory;
- the external controller's actual `rejected` notification.

An accepted action is remembered as started only through existing transcript state, never as completed. A rejection is stored as `rejected`, even if the same model response writes a journal entry claiming success. Such journal prose remains explicitly labelled fallible interpretation and is never used as factual evidence by the experience renderer.

Entries have deterministic ids for deduplication, a tick, kind, label, outcome, detail and expiry. Prune expired entries by simulation tick, deduplicate repeated observations, cap text and entry count, and show only the latest bounded subset in `<your_experiences>`. Default retention is seven simulated days and 32 entries; the experimental CLI can set the entry cap and retention days. Replay uses the limits recorded in the transcript header.

The existing notes continue to carry goals, intentions, inferences, uncertainties and personal reflections. Both experiences and notes are shown on later decisions. This makes outcome feedback available to real models and deterministic test doubles without letting either write authoritative history.

### Decision and replay flow

1. The engine generates and filters options.
2. The existing observer creates the actor-local observation.
3. For profile protocols only, the controller folds any newly observed factual results into the experience log before recording the world hash.
4. The runner sends observation, profile, bounded experiences and optional notes to the configured model.
5. The strict parser returns a proposal. The engine accepts or rejects it through the existing external seam.
6. Rejection notifications immediately enter factual experience; activity results enter when a later observation contains the person's actual result.
7. Live and replay perform the same deterministic experience updates. Replay restores the recorded profile and limits before checking the start hash and never calls a model.

A malformed profile or experience limit stops the run before a model call. Invalid actions follow the existing bounded retry/fallback path. Model failure leaves factual history untouched except for engine events actually observed later.

### Deterministic profile-aware test double

Add a scripted `mindModel` that reads the profile, observation, experiences and notes from the prompt. It prefers options aligned with the profile's social or solitary preferences, avoids a rejected option key, and can use a previously failed result label to choose a different available action. It writes bounded goals, intentions, uncertainties and a journal reflection through the existing schema.

This is a test instrument, not evidence that a live language model will behave identically. It provides deterministic personality and memory causation tests and a no-cost demonstration.

### First-person experience output

Add a pure transcript renderer and write `experience.txt` for profile runs. Each decision distinguishes:

- observed circumstances and people currently seen;
- the intended action and the model's stated reason, labelled interpretation;
- engine acceptance or rejection;
- the recorded outcome, including `unfinished` or unknown where applicable;
- factual experiences available to the person;
- current goals, intentions and uncertainties from the notes shown or recorded.

The final section states what the inhabitant currently wants, remembers, doubts and intends next. Missing interactions or outcomes are stated as absent, not filled in. No narrative model call is made.

### Usage and cost

Sum provider-reported input and output tokens from transcript asks and label them measured usage. Accept optional input and output prices per million tokens, store them in non-secret model configuration, and label the multiplication as estimated cost. Without prices, report measured tokens but no dollar estimate. Stub runs report no API calls and no API cost.

## CLI and demonstration

Extend `scripts/inhabit.ts` with `--mind-profile neighbourly|self-reliant`, `--stub mind`, `--max-input-chars`, `--max-experiences`, `--experience-days`, `--input-cost-per-million` and `--output-cost-per-million`. Existing world `--profile` keeps its meaning.

Add `scripts/inhabit_mind.ts` to run the same selected person from the same serialized start under both presets, with the same deterministic model policy and budgets. Write each transcript and first-person account plus a comparison showing offered and chosen keys, outcomes, usage, replay checks and whether the profiles actually diverged. A null divergence is reported, not hidden.

The demonstration is a short ordinary seeded window, clearly labelled as using deterministic stubs. It does not establish live-model quality, ordinary-world benefit or aggregate effectiveness.

## Tests and evidence

Focused tests cover:

- identical circumstances with different profiles produce different valid choices;
- profile and experience persistence through save/load and exact replay;
- invalid actions are rejected and factual memory never turns them into successes;
- another person's profile, notes and experiences never enter the prompt;
- observed outcomes and rejections appear in later prompts and can change a later scripted choice;
- experience deduplication, cap and tick-based expiry;
- malformed profiles and limits fail before model use;
- resource conservation and unchanged non-AI behaviour;
- first-person output separates fact, interpretation, uncertainty and unfinished outcomes;
- measured token accounting and explicitly estimated cost.

Run the focused inhabitant suites, typecheck and an appropriate regression suite. The short comparison supplies mechanism and readable-output evidence only. No rules version changes because ordinary simulation behaviour is untouched and the experiment remains beside the simulation.

## Limitations to record

- The deterministic mind is a controlled test double, not a live AI quality result.
- Free-form notes can contain false beliefs; they are labelled and never treated as factual experience.
- Factual experience is limited to fields exposed by the actor-local observation and external notifications; it is not a complete autobiography.
- A short paired demonstration can establish that profiles can change choices, not that either personality is beneficial.
- Cost remains unknown unless the operator supplies current provider prices.
- No production UI or live-provider run is included in this experiment.
