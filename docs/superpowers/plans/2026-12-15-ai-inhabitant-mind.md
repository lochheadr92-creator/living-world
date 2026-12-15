# Experimental AI Inhabitant Mind Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans inline. Subagents are prohibited for this task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a reversible, deterministic-testable AI inhabitant experiment with persistent identity, outcome-grounded memory, profile-sensitive choices, exact replay and a truthful first-person transcript.

**Architecture:** Extend the existing external-controller, observation, notebook and transcript path through protocols 37/38. Keep the profile and factual experience log in `world.inhabitants`, outside simulation decision reads; use scripted models for all development evidence.

**Tech Stack:** TypeScript, Vitest, Vite Node, existing OpenAI/Anthropic adapters, existing save/hash/replay infrastructure.

## Global Constraints

- Branch is `experiment/ai-inhabitant-mind`; baseline is `3f34f806c7d609459ac0c3e796aa402759cd550e`.
- Do not merge, commit, push or deploy. Do not make paid API calls.
- Preserve the existing `scripts/cart_episode_observe.ts` modification and every unrelated untracked file.
- Protocols 1–36 and observation shapes 1–18 retain their historical behaviour.
- No new dependencies, simulation rules version, production UI or parallel controller architecture.
- The simulation alone validates and executes actions. Model notes are fallible; only engine-derived records are factual experience.

---

### Task 1: Persistent profile and versioned prompts

**Files:**
- Modify: `src/sim/types.ts:1592-1651`
- Create: `src/agent/profile.ts`
- Modify: `src/agent/protocol.ts`
- Create: `tests/inhabit_mind.test.ts`

**Interfaces:**
- Produces: `InhabitantProfile`, `mindProfile(name, preset)`, `validateProfile(value)`, `PROTOCOL_V37`, `PROTOCOL_V38`, `protocolFor(memory, profile?)`, `protocolHasProfile(protocol)`, `profileFromPrompt(user)`.
- Consumes: existing `buildPrompt`, `observationFromPrompt`, `notesFromPrompt` and protocol version mapping.

- [ ] **Step 1: Write failing profile and prompt tests**

```ts
const a = mindProfile('Pavel', 'neighbourly');
const b = mindProfile('Pavel', 'self-reliant');
expect(a.name).toBe('Pavel');
expect(a.riskTolerance).not.toBe(b.riskTolerance);
expect(validateProfile(a)).toEqual(a);
expect(() => validateProfile({ ...a, riskTolerance: Number.NaN })).toThrow(/riskTolerance/);
const pa = buildPrompt({ observation: obs, memory: true, profile: a, protocol: PROTOCOL_V38 });
expect(profileFromPrompt(pa.user)).toEqual(a);
expect(pa.system).toMatch(/individual identity/);
expect(buildPrompt({ observation: obs, memory: true, protocol: PROTOCOL_V36 }).user).not.toContain('<your_profile>');
```

- [ ] **Step 2: Run the focused test and confirm the missing module fails**

Run: `npx vitest run tests/inhabit_mind.test.ts`
Expected: FAIL because `src/agent/profile.ts` and the new protocol exports do not exist.

- [ ] **Step 3: Add the bounded profile contract**

```ts
export type MindPreset = 'neighbourly' | 'self-reliant';
export function validateProfile(value: unknown): InhabitantProfile {
  // Require all fields, bounded plain strings/lists, no arrays over 12 entries,
  // no string over 240 characters, and finite riskTolerance in [0, 1].
  // Return a structured clone, never the caller's mutable object.
}
export function mindProfile(name: string, preset: MindPreset): InhabitantProfile {
  // Complete presets with real name, distinct traits, preferences, motivations,
  // goals, social tendencies, habits, history and risk tolerance.
}
```

Add the exact profile fields to `InhabitantState` as optional `profile?: InhabitantProfile`. Add protocols 37/38, map both to observation 18, make only 38 a memory protocol, and make `protocolFor(memory, profile = false)` return the old pair when `profile` is false. Add `<your_profile>` only when `buildPrompt` receives a profile; sanitise closing tags as for notes.

- [ ] **Step 4: Run the profile tests and existing protocol tests**

Run: `npx vitest run tests/inhabit_mind.test.ts tests/inhabit_limit_prompt.test.ts tests/inhabitant_versions.test.ts`
Expected: PASS, including `protocolFor(false) === PROTOCOL_V35` and `protocolFor(true) === PROTOCOL_V36`.

### Task 2: Outcome-grounded experience, persistence and replay

**Files:**
- Create: `src/agent/experience.ts`
- Modify: `src/agent/transcript.ts`
- Modify: `src/agent/run.ts`
- Modify: `src/sim/types.ts`
- Test: `tests/inhabit_mind.test.ts`

**Interfaces:**
- Produces: `InhabitantExperience`, `ExperienceLimits`, `DEFAULT_EXPERIENCE_LIMITS`, `validateExperienceLimits`, `rememberObserved`, `rememberRejected`, `experiencesForPrompt`.
- Extends: `SessionOptions.profile?`, `SessionOptions.experienceLimits?`, `TranscriptHeader.profile?`, `TranscriptHeader.experience?`, `Ask.experiences?`, `PromptInput.profile?`, `PromptInput.experiences?`, and `experiencesFromPrompt(user): InhabitantExperience[] | null`.

- [ ] **Step 1: Write failing factual-memory and replay tests**

```ts
const model = stubModel('reject-then-learn', (req) => {
  const o = observationFromPrompt(req.user)!;
  const xs = experiencesFromPrompt(req.user);
  const rejected = xs.some((x) => x.outcome === 'rejected');
  return JSON.stringify({
    choose: rejected ? o.options[0].key : 'teleport:anywhere',
    why: rejected ? 'I remember that the world rejected that attempt' : 'testing authority',
    notes: { journal: rejected ? 'The attempt was rejected' : 'I succeeded' },
  });
});
const live = await runLive(w, id, model, { until: w.tick + 200, memory: true, profile });
expect(live.transcript.calls.some((c) => c.result?.status === 'rejected')).toBe(true);
const xs = live.world.inhabitants![id].experiences!;
expect(xs.some((x) => x.outcome === 'rejected')).toBe(true);
expect(xs.some((x) => x.label === 'teleport:anywhere' && x.outcome === 'success')).toBe(false);
const replay = runReplay(startWorld, live.transcript);
expect(hashWorld(replay.world)).toBe(hashWorld(live.world));
```

Add tests that repeated observations deduplicate, `maxEntries` is enforced, entries with `expires <= tick` disappear, another inhabitant's profile/experience secret never enters the prompt, and malformed limits throw before the stub's call count increments.

- [ ] **Step 2: Run the tests and confirm the missing experience API fails**

Run: `npx vitest run tests/inhabit_mind.test.ts`
Expected: FAIL on the missing experience exports.

- [ ] **Step 3: Implement deterministic factual experience**

```ts
export interface ExperienceLimits { maxEntries: number; ttlTicks: number; shown: number }
export const DEFAULT_EXPERIENCE_LIMITS: Readonly<ExperienceLimits> =
  Object.freeze({ maxEntries: 32, ttlTicks: 7 * DAY, shown: 12 });
```

Use ids `result:<tick>:<label>`, `interaction:<tick>:<purpose>`, `log:<tick>:<kind>:<text>` and `rejected:<call-seq>`. Clean text to 240 characters, deduplicate by id, sort by insertion order, prune expiry and shift old entries beyond the cap. `rememberObserved` reads only the supplied observation. `rememberRejected` takes only tick, call sequence, key and engine reason.

In `TranscriptController.choose`, update experiences only for `protocolHasProfile(header.protocol)` before calculating the world hash and creating the ask. In `notify`, record actual rejection in both live and replay. Clone the profile and limits into the header; restore them in `runReplay` before `verifyHeader`. Never change the old-protocol branch.

- [ ] **Step 4: Run memory, replay and save regression tests**

Run: `npx vitest run tests/inhabit_mind.test.ts tests/inhabitant_memory.test.ts tests/inhabitant.test.ts`
Expected: PASS with exact replay, balanced resources and unchanged legacy tests.

### Task 3: Profile-sensitive deterministic mind and paired experiment

**Files:**
- Modify: `src/agent/stubs.ts`
- Create: `scripts/inhabit_mind.ts`
- Test: `tests/inhabit_mind.test.ts`

**Interfaces:**
- Produces: `mindModel(): ModelClient` reading `profileFromPrompt`, `experiencesFromPrompt`, `notesFromPrompt` and `observationFromPrompt`.
- Consumes: the profile and experience contracts from Tasks 1–2.

- [ ] **Step 1: Write the controlled personality and memory-influence tests**

```ts
const social = { ...baseOption, key: 'socialize:2', kind: 'socialize', label: 'Talk with Ana' };
const gather = { ...baseOption, key: 'gather:8', kind: 'gather', label: 'Pick berries' };
const observation = { ...baseObservation, options: [gather, social] };
const ask = async (profile: InhabitantProfile, experiences: InhabitantExperience[] = []) => {
  const prompt = buildPrompt({ observation, memory: true, profile, protocol: PROTOCOL_V38, experiences });
  return JSON.parse((await mindModel().complete({ ...prompt, maxOutputTokens: 1000 }, new AbortController().signal)).text);
};
expect((await ask(mindProfile('Ben', 'neighbourly'))).choose).toBe('socialize:2');
expect((await ask(mindProfile('Ben', 'self-reliant'))).choose).toBe('gather:8');
```

For memory influence, give the self-reliant profile a factual failed result whose label is `Pick berries`, then assert it selects the available social option and its reason names the earlier failure. Verify both selected keys were offered.

- [ ] **Step 2: Run the tests and confirm the missing stub fails**

Run: `npx vitest run tests/inhabit_mind.test.ts`
Expected: FAIL because `mindModel` is not exported.

- [ ] **Step 3: Implement the small deterministic policy**

Score social options first for `neighbourly`, gather/work options first for `self-reliant`, while preserving immediate critical-need choices and avoiding a rejected key or an option whose label has a recorded failed result when an alternative exists. Return strict JSON with `choose`, `why` and bounded notes. Restate prior notes by id, record the current intention and uncertainty, and cite only current observation references for inferences.

Create the paired runner from one serialized seeded start. Run both presets with `mindModel`, write `neighbourly/transcript.json`, `self-reliant/transcript.json`, replay both, and write `comparison.json` containing start hashes, chosen keys, outcomes, diverged booleans and replay results.

- [ ] **Step 4: Run the deterministic policy tests and paired smoke experiment**

Run: `npx vitest run tests/inhabit_mind.test.ts`
Expected: PASS.
Run: `npx vite-node scripts/inhabit_mind.ts -- --seed meadow --person Pavel --from-day 1 --days 0.25 --out inhabit_out/mind`
Expected: two nonempty transcripts, two exact replays, an explicit divergence result, no network calls.

### Task 4: Truthful first-person report, usage and CLI configuration

**Files:**
- Create: `src/agent/experience_report.ts`
- Modify: `scripts/inhabit.ts`
- Modify: `scripts/inhabit_mind.ts`
- Test: `tests/inhabit_mind.test.ts`

**Interfaces:**
- Produces: `renderExperience(transcript): string`, `usageAndCost(transcript): { input: number | null; output: number | null; cost: number | null }`.
- CLI: `--mind-profile`, `--stub mind`, `--max-input-chars`, `--max-experiences`, `--experience-days`, `--input-cost-per-million`, `--output-cost-per-million`.

- [ ] **Step 1: Write failing report and accounting tests**

```ts
const text = renderExperience(live.transcript);
expect(text).toContain('Recorded event');
expect(text).toContain('My interpretation');
expect(text).toContain('rejected');
expect(text).not.toMatch(/teleport:anywhere[^\n]*success/i);
const usage = usageAndCost(transcriptWithMeasuredUsageAndRates);
expect(usage).toEqual({ input: 1000, output: 100, cost: 0.012 });
```

Include an unfinished applied action and assert the report says it remained under way rather than succeeded. Include absent interactions and assert no partner is invented.

- [ ] **Step 2: Run report tests and confirm the missing renderer fails**

Run: `npx vitest run tests/inhabit_mind.test.ts`
Expected: FAIL on `experience_report.ts` exports.

- [ ] **Step 3: Implement deterministic rendering and usage accounting**

Render only transcript observations, offered labels, proposal reasons, call results, outcome records, profile, experiences and notes. Mark model reasons and notes as interpretation. Treat `applied` without an outcome as unfinished or unknown. Sum only asks with provider usage; if any answered usage is absent, report the available measured sum and mark it incomplete rather than implying a total.

Extend the CLI without renaming world `--profile`. Validate optional prices as finite nonnegative numbers. Store rates in `model.config.costPerMillion`, compute cost only when both rates exist, and write `experience.txt` for profile runs and both paired arms.

- [ ] **Step 4: Run report and existing runner tests**

Run: `npx vitest run tests/inhabit_mind.test.ts tests/inhabit_app.test.ts tests/inhabit_devserver.test.ts`
Expected: PASS; no app behaviour or network contract changes.

### Task 5: Verification and experiment record

**Files:**
- Create: `docs/AI_INHABITANT_MIND.md`
- Create: `inhabit_out/mind/comparison.json` and small text reports through the demonstrator

**Interfaces:**
- Records actual commands, test counts, changed files, demonstration results, measured usage, limitations and unresolved risks.

- [ ] **Step 1: Run static and focused verification**

Run: `npm run typecheck`
Expected: PASS with no TypeScript errors.
Run: `npx vitest run tests/inhabit*.test.ts tests/inhabitant*.test.ts`
Expected: PASS; record exact file/test counts and duration.

- [ ] **Step 2: Run the quick regression suite**

Run: `npm run test:quick`
Expected: PASS. If a failure occurs, rerun it against the baseline only when needed to classify it; never weaken or delete it.

- [ ] **Step 3: Inspect the diff and preserved work**

Run: `git status --short --branch --untracked-files=all`
Run: `git diff --stat`
Run: `git diff -- scripts/cart_episode_observe.ts`
Expected: the cart-observer diff is exactly the 19-insertion/5-deletion pre-existing change; no commits, merges, pushes or unrelated edits.

- [ ] **Step 4: Write the experiment result**

Document the architecture assessment link, changed files, demonstration choices and outcomes, replay/save results, test evidence, token usage and cost status. State explicitly that no live provider was called, the stub is not a live-model quality claim, free-form notes may be wrong, and a short paired run proves mechanism rather than benefit.
