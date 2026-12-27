# One evolving Living World

Decision: 2026-10-17, at the owner's request. This supersedes the earlier requirement to maintain authored and rich as separate product modes.

## Delivery workflow

The authoritative standing rules are in [WORKFLOW.md](../WORKFLOW.md), loaded by both
`AGENTS.md` and `CLAUDE.md`. Only an explicit owner instruction may change those rules.

Owner decision, 2026-10-21: PRs and repeated independent reviews are not mandatory project
steps. Implement the bounded change, inspect it, fix concrete findings, run appropriate
checks, and record the outcome. Once a finding is repaired and covered by relevant
regression evidence, close it; do not automatically impose another independent review.
Revisit it when relevant code changes, new evidence or an unresolved defect warrant it.

Use a branch when isolation helps. Commit logical changes and, when the owner authorizes
integration, integrate into main and push normally. Open a PR only when explicitly
requested by the owner. A review record is evidence, not an approval
gate. Do not fabricate independent approval, weaken tests, rewrite history, force-push,
expose secrets or bypass repository protections. If GitHub requires a PR, identify that
actual setting so the owner can decide whether to change it.

This supersedes the old branch-specific "draft PR; never merge" instruction and the
automatic re-review requirement added to the wolf-defence handoff. It does not change
simulation acceptance criteria, compatibility obligations or evidence limits.

## Product direction

Owner decision, 1 November 2026: before planning or implementing a feature, apply
[Feature increments: new capability and stronger connections](../PRODUCT_VISION.md#feature-increments-new-capability-and-stronger-connections).
Each feature adds one meaningful new inhabitant capability and strengthens existing systems
through the same causal chain, with evidence for both outcomes. Necessary connecting repairs
belong to that feature; unrelated work does not. Dedicated repair, compatibility, performance
and documentation tasks do not require a new mechanic. This adds no approval process and
does not change the compatibility or evidence rules below.

The authoritative product brief is [PRODUCT_VISION.md](../PRODUCT_VISION.md) (owner decision,
2026-10-22): Living World is an autonomous world game with few direct controls, supported by a
causal, deterministic simulation. People live their own lives; the viewer follows individuals,
households, relationships, places and changes over time. The simulation is the foundation and the
observable experience is the product. That brief holds the product direction and the development
priorities; this file holds the engineering policy — acceptance, evidence, compatibility and rules
versions. The section below remains in force and is now one part of that wider brief.

Living World has one current simulation. New worlds use the integrated behavior previously offered as "Rich dynamics"; the world menu no longer asks people to enable it. Useful improvements belong permanently in that simulation after appropriate verification. Do not build a second product branch merely to preserve old behavior indefinitely.

The internal settings value remains `dynamics: 'rich'`. It is a compatibility identifier, not a new feature users must discover. `currentWorldSettings` in `src/sim/profiles.ts` is the product entry point for new worlds. The app controller also defaults to current rules. The older low-level `defaultSettings`, `settingsForProfile` and `restartSettings` helpers retain historical semantics for diagnostic scripts and fixtures; product callers must use the current entry point.

This transition promotes the existing integrated rules to the product default. It does not establish that every existing system improves outcomes. The measurements and outstanding limitations in EMERGENCE.md and RICH_WORLD.md still stand. No weights, survival rules or individual feature mechanisms are retuned by this decision.

## Saves and historical behavior

Loading is not a migration to a different simulation. A saved world's explicit `rich`, explicit `authored`, or absent dynamics value is preserved. Absent values retain their legacy meaning. Existing replay transcripts use their recorded settings. New worlds created after loading a legacy save use current rules, and the menu explains this distinction.

The old `rich` browser preference is retired and cannot silently keep a new installation on legacy rules. Inhabitant URLs default to current rules; an explicit `rich=0` remains available for reproducing a legacy experiment.

Keep legacy code only where it serves a concrete save, replay, test or experiment contract. Do not remove those paths without a separately tested migration/retirement plan. Likewise, do not turn this compatibility obligation into a ban on improving the current simulation. Historical Git revisions and retained artifacts provide older source baselines; the current compatibility branch is not a guarantee of replaying every historical release.

## Matching evidence to the claim

Different claims need different evidence. These are distinct purposes, not tiers of a new
approval process: identify what the change actually claims, bring the evidence that answers it,
and say which checks you ran.

| Claim | What answers it |
|---|---|
| **Correctness** | Reproduce the defect, then demonstrate the repaired contract with appropriate tests. |
| **Physical coherence** | Show that decisions, actions, resources, locations, ownership and saved state agree: the ledger balances, claims are released, the world saves and continues. |
| **Readability** | A rendered example showing what the interface actually communicates. |
| **Variety and watchability** | Concrete, meaningful situations and differences, named and reproducible. |
| **Aggregate effectiveness** | Comparative measurement with uncertainty, against the same baseline with the mechanism disabled, plus the project's relevant control/nudge reference and ablations. |

Stated explicitly, because these are the substitutions that are easiest to make by accident:

- A feature can be valuable without improving survival or another aggregate metric.
- A null aggregate result does not automatically make a feature worthless.
- A successful scene does not prove an aggregate benefit.
- Visual activity alone does not prove autonomous behaviour.
- A staged fixture must be labelled staged.
- Mechanism tests, rendered evidence, human usability evidence and ensemble results answer
  different questions, and none of them substitutes for another.

Automated browser evidence shows that the page renders real state and that a path through it
works. It does not by itself prove human comprehension or usability; a claim about what a person
understands or finds usable needs evidence from people. Likewise, do not claim that a change is
more engaging to people without evidence appropriate to that claim. Claims such as fewer deaths,
better food security, more productivity or stronger specialisation are aggregate claims and need
the measurement in the last row above, not a scene.

This section sharpens how the existing checks are read and discards none of them. The regression
suite, the resource-conservation contracts, the historical goldens, the version continuation
references and every rules-version requirement in this file apply exactly as written. Where
broader acceptance wording elsewhere reads as "one kind of evidence covers every claim", it is
revised by this section rather than by quietly dropping a check.

## Life outcomes and regressions

Ryan's decision of 21 December 2026 applies across Living World. It supersedes
outcome-only pass, fail and hold language in older plans, prompts, reports and
handoffs. Preserve the original measurements and dated decisions. A separate
hold on a particular change stays in place until addressed on its own terms.

**A life can end badly and the mechanic can still pass.** There is no acceptable
death quota, minimum surviving population or guarantee of a thriving settlement.
Ordinary risk, illness, scarcity, bad decisions, chance deaths and extinction are
possible outcomes. A person who survives can still expose a bug.

1. **Test what the change promises.** Check what the person knew, the options
   actually available, the choice, work, interruptions, costs and consequences.
   Distinguish being able to try from completing the work and from benefiting.
2. **Report what happened.** Include adverse, neutral and favourable results.
   Count deaths by recorded cause and examine contributing events where possible.
   Keep the registered draws. Identify repeated histories separately and give
   denominators, time windows and uncertainty. Keep individual and settlement
   results visible even when a pooled average moves the other way.
3. **Investigate signals.** Changes in mortality, population, exposure, travel,
   free time, mood, production, concentration or repetition can point to a
   problem. Look for evidence such as impossible knowledge, a missing legal
   choice, a retry loop, or a new rule systematically displacing necessary
   work. A single trace can prove a broken contract. To attribute a wider
   regression, establish a substantial unintended pattern and a credible causal
   link using comparable histories, traces or a controlled comparison. Record
   unresolved causes as unknown. Avoid assuming either a defect or bad luck.
4. **Give separate findings.** Fail behaviour for a broken contract, demonstrated
   defect or substantial unintended systemic regression. A numerical flag alone
   never fails, holds or demands a new approval. Benefits still need evidence
   appropriate to the claim. Do not change the simulation, retry seeds, omit
   adverse draws or move a reference to obtain a preferred outcome.

`scripts/gates.ts` compares compatible ensembles. `scripts/stage_check.mjs`
reports programme comparisons, including both historical death references at
day 36. `scripts/repetition_check.mjs` separates unusual repetition from a
preference overriding a critical choice. `INVESTIGATE` identifies evidence to
examine. An in-band result also gives no guarantee of correctness.

Determinism, save and replay compatibility, conservation, provenance, truthful
observations and applicable tests remain requirements. Invalid evidence cannot
support a verdict. Report engineering limits separately, including the existing
life-phase budgets of +10% runtime and +15% save size. Respect the measurement
protocol and distinguish a batch observation from an acceptance decision.

## When a change becomes standard

1. State the intended observable behavior and the subsystem that owns it.
2. Demonstrate the causal chain: local evidence, eligible decision, action, actual state mutation, saved consequence and inspectable result.
3. Run focused contract tests and relevant integration, deterministic replay, save and regression checks. Use rendered checks for user-facing changes.
4. For claims of effectiveness, use a bounded experiment against the same current baseline with the relevant mechanism disabled, plus the project's control/nudge reference. Report magnitude, uncertainty, adverse effects and null results. Component tests alone do not demonstrate aggregate benefit. Match the evidence to the claim (see the section above): a change that claims no aggregate benefit does not need an ensemble, and a change that claims one cannot substitute a scene for it.
5. Integrate the accepted behavior into the current simulation. Update deliberate behavior baselines only with the reason and evidence; never adjust expectations merely to hide a defect. Existing features with incomplete evidence stay explicitly unverified for those claims.

Experimental controls belong in the lab or development configuration. Prefer narrowly scoped interventions over an ever-growing alternative "old world". Record compound interventions honestly: `rich-no-trades` disables trades and apprenticeship together, so it cannot establish the isolated effect of trades.

## Ordinary-world activation (owner decision, 23 December 2026)

A behavioural feature is not finished when it is verified only in staged cases. Before its checkpoint is
recorded, the feature must either be observed at least once in an ordinary current-rules seeded world — via
`npm run census`, `scripts/find_moments.ts`, `scripts/invariants.ts`, or an equivalent current-run trace — or
the checkpoint must record an explicit null (activated zero times in N ordinary days) together with the reason
that null is acceptable. "UNKNOWN ordinary frequency and benefit" is a finding to resolve, not an end state.

This does not add an aggregate-benefit ensemble to every feature. Mechanism evidence (staged, labelled) and
ordinary-world activation are different claims, exactly as "Matching evidence to the claim" sets out, and stay
separate. A feature that never activates in ordinary play is either not yet connected to a real want, or is a
deliberate dormant capability (for example the smithy, which waits on a want nobody has had); the checkpoint
must say which, and a deliberate dormant capability must be one the product direction actually wants.

## Rules versions (Stage 0)

`settings.rulesVersion` says which generation of simulation BEHAVIOUR a world runs. `src/sim/rulesversion.ts` owns the whole
question - the current version, what is supported, validation, what a given world runs, and eligibility for behaviour added
later - and nothing else compares a version number to a literal (`tests/rules_version.test.ts` holds that).

Four version-like things exist here and they are not interchangeable:

| | what it says | where |
|---|---|---|
| **rules version** | which generation of behaviour a world runs | `settings.rulesVersion`, `src/sim/rulesversion.ts` |
| **save format** | how the bytes are written | `VERSION` in `src/app/save.ts` (product format 6, stable diagnostic encoding 4) |
| **dynamics** | which family of rules: current (`rich`) or legacy (`authored`/absent) | `settings.dynamics` |
| **replay fingerprint / lab intervention** | that one run reproduced another; a deliberate experimental change | `scripts/statediff.ts`, `scripts/lab/lab.ts` |

**Version 1** is the integrated behaviour as it stood on 2026-10-18: mood, hardship, private plans, learning, trades and
apprenticeship, the second rich pass, the rich-only town corrections and the project ask as written then. It is the first
baseline this project can hold itself to; it is **not** a claim to reproduce any particular earlier release.

**Version 2** (2026-10-18) adds HOUSEHOLD FOOD PREPARATION and nothing else: an adult may take on a private plan to put a
modest food reserve into their own household's home store, set going either by what they can see of that household's food or
by the approach of winter, and carried out with the gathering and depositing that already existed. The whole of it is
`src/sim/provision.ts` and the `stock` plan kind in `src/sim/intent.ts`, every part gated on `runsRulesVersion(world, 2)`.
Nothing else was retuned: winter, lean seasons, hunger, yields, spoilage and starting resources are exactly version 1's. See
`docs/RICH_WORLD.md` for the contract and the measurement.

**Version 3** (2026-10-19) adds actual hut/house occupancy: entry through the
door, indoor sleep/rest/refuge, exit before outdoor work, and physical indoor protection and perception.
See `docs/HABITATION.md`. The owner chose habitation first. Version-2 continuation is pinned by `tests/v2_continuation.expected.json`,
captured from `1a13408` before habitation was implemented.

**Version 4** (implemented 2026-10-20; integration into main verified 2026-10-21 at `9a082d6`) adds owned spears and active
responses to visible wolves while preserving indoor safety. Version-3 continuation is pinned
by `tests/v3_continuation.expected.json`, captured from main `a5530cf` before defence was imported.
The parallel experimental wolf-v3 branch used a conflicting number: its saves must stay with
that revision, not be silently interpreted as habitation. See `docs/WOLF_DEFENCE.md`.

**Version 5 is not a generation of this build.** The unintegrated `codex/wolf-habitation-integration`
candidate used 5 for a mood-ranking correction. That correction is not in main. A save stamped 5 is
refused. It is not run as version 4 and not run as version 6. There is no migration and no
provenance field that could tell those experimental saves apart from a later product version, so
the number stays unsupported.

**Version 6** (2026-10-22) holds a fatal injury. If health is already zero when a person is stepped,
death is settled by the existing `killPerson` path before passive recovery in `updateNeeds` can
raise it. The cause already recorded, including `wolf attack`, is the cause that is kept. People
still above zero keep the old recovery. Versions 1–4 keep the old order, in which a favourable
body can undo a bite that had already reached zero. Version-4 continuation is pinned by
`tests/v4_continuation.expected.json`, captured from main `0d39350` before this repair. The lab
switch `rich-no-fatal-hold` removes only this hold. It does not change wolf damage, healing rates,
defence, habitation or preparation, and it changes nothing on an earlier rules version.

**Version 7** (2026-10-22) adds HOUSEHOLD SHELTER PLANS and nothing else: an adult whose household they believe has no
proper home, and which has already laid a site out for one, may take on an ordinary private plan to fetch that site's
missing material and carry it there. The whole of it is `src/sim/shelter.ts` plus the `shelter` plan kind in
`src/sim/intent.ts`, every part gated on `runsRulesVersion(world, 7)`. Laying out a site, building it, owning it and
living in it are unchanged; what changes is that the material is now fetched on purpose instead of arriving by chance.
The recorded explanation of why a household is NOT building (`options_work.ts noteHousingBlock`, and the ordering of the
recorded blocked list in `decision.ts`) is gated on the same version, because the decision record is serialized and
deep-hashed: an entry that changes nothing anybody does still changes saved state. Version-6 continuation is pinned by
`tests/v6_continuation.expected.json`, captured from `b050816` before any of it existed. The lab switch
`rich-no-shelter` removes only the plan. Nothing else was retuned. See `docs/HOUSEHOLD_HOME.md`.

**Version 8** (2026-10-23) recovers the full-pack construction-material courier fallback. An accepted gift can become an ordinary haul promise if the recipient has no room, the helper remembers a site needing that material, and needs/commitment capacity allow. Only rich worlds running version 8 or later use it. `tests/v7_continuation.expected.json` was recorded from `fb6e8a5` before the behavior was added. The save format, historical references and all other rules remain unchanged. See [COURIER_RECOVERY.md](COURIER_RECOVERY.md).

**How a version is proved not to have leaked.** A test that checks the version LABEL is not enough: a gate that leaked would
keep the label and change the world. Before version 2 was written, `scripts/v1_reference.ts --write` recorded
`tests/v1_continuation.expected.json` - two rich worlds stamped `rulesVersion: 1`, run, written out and read back through the
real save path, then continued, with the compact and deep hashes AND plain counts (people alive, live plans by kind, food in
home stores) at each checkpoint. One case ends in the window before winter, where a seasonal behaviour would be adopted.
`tests/v1_continuation.test.ts` compares against it on every pass. **Re-recording that file to make a change pass would
delete the only evidence of the leak**; a failure means the gate is wrong. Every later version should extend it the same way:
record the reference from the revision before the new behaviour exists.

**What carries it.** New product worlds get the current version at creation (`currentWorldSettings`, the app's constructor and
every restart, and inhabitant links that are not explicitly legacy). It is preserved by saving, loading, app restore, world
cloning and lab forks, and replay configuration, and it is part of the state fingerprint (`hashWorld`) so that two worlds
running different rules are not mistaken for the same world. Loading a supported version runs **that** version; nothing
substitutes the latest.

**Rejection.** A version this build does not support - a future one, a withdrawn one, or a value that is not a positive whole
number - is refused in `deserializeWorld`, before the active world is replaced, so a refused load leaves the running world
exactly as it was. `saveGame` refuses for the same reason rather than overwriting a good save with a world it could not read
back.

**Unversioned worlds.** Several historical implementations all carried `dynamics: 'rich'`, and which one made a given save
cannot be recovered from the file, from a timestamp or from which fields a person happens to have. So an absent rules version
stays absent: it is explicitly legacy, it is preserved through ordinary load and save, no original version is invented for it,
and it is never eligible for gameplay added at a later version. Its documented compatibility baseline is the implementation at
the introduction of versioning - which means **exact historical replay of such a world is not guaranteed**. Converting one to
current rules deliberately is a separate job; there is no automatic migration and no destructive one. Historical diagnostic
fixtures (the goldens, `defaultSettings`, `settingsForProfile`, `restartSettings`) stay unversioned on purpose.

**Runs from the command line.** A script that builds a FRESH world uses `freshRunSettings` (`src/sim/profiles.ts`), so a
current run is stamped exactly as a new world in the app is. `--dynamics` takes three values: `rich` (the current
simulation, current version), `authored` (the legacy rules, unversioned) and `rich-unversioned` (a rich world deliberately
left on the legacy baseline, for reproducing a measurement made before versions existed). Loading, forking or replaying an
existing world keeps the settings it was recorded with. `settingsForProfile`, `restartSettings` and `defaultSettings` stay
unversioned whatever is asked for: fixtures and historical diagnostics are built on them.

Lab rows carry `rulesVersion` beside `dynamics`, explicitly `null` when unversioned - a version is never inferred from the
word "rich". The resume guard (`scripts/lab/guard.ts`, run by `scripts/lab.mjs` before it creates anything or starts a
worker) refuses a directory whose rows were run under different rules, including two runs that are both rich but of
different generations, and it reads the existing files without rewriting or relabelling them. `scripts/gates.ts` compares
the rules version as well, so a gate cannot silently check one generation against a baseline from another. None of this is
source provenance: two runs of the same version from different revisions are still different experiments, so use a fresh
directory after any source change and record HEAD and the diff.

**A new rules version needs a matching reference.** `scripts/gates.ts` compares
like with like and refuses otherwise, rules version included. Every recorded baseline (`docs/gates.json`,
`docs/gates-rich.json`) is unversioned, so the first run at a new version is refused by name - correctly, since "both
rich" has never meant "the same rules". Recording a baseline from the candidate and then checking the candidate against
it is not acceptance; it is a comparison with itself. What stands in its place, and what was actually done for version 2
(`gate_v2_unversioned/FINDING.md`): the older generation proved unchanged by the goldens, the version-1 continuation
reference and an unversioned ensemble at the gated profile; the test suite; a bounded ablation of the new behaviour
against a nudge floor; and the browser checks. A baseline for the new version is recorded AFTER the merge, so that the
next change at that version can be compared on the same basis.

**Changing behaviour from here on.** A change that is meant to alter outcomes - a new decision rule, or a tuned parameter that
moves them - raises `CURRENT_RULES_VERSION` and adds the new number to `SUPPORTED_RULES_VERSIONS`. The new behaviour is gated
by `runsRulesVersion(world, N)` at the point where it is decided, with the previous branch kept for worlds that run an earlier
version, so a version-1 save still behaves as version 1. Keeping the number while dropping the old branch is not versioning;
it is a relabelled breaking change. A change that cannot alter outcomes - instrumentation, rendering, a refactor - does not
raise the version. Bug fixes that change behaviour are behavioural changes.

## Lab defaults and provenance

**Version 30 — pending layout claims and occupancy recovery (2026-10-26).**
`layout_claims.ts` derives execution reservations from accepted, active, living,
unexpired layout owners. One home layout per household and one-tile footprint
separation are enforced at acceptance/re-acquisition and validated again on arrival
and commit. A temporarily occupied footprint may wait 90 ticks under its original
activity expiry; access is always rechecked. Rules 29 and earlier keep their recorded
behaviour, proved against a pre-change full serialized reference. Candidate search,
personal beliefs, option scores, resource supply and construction caps are unchanged.
Activity metadata is already saved; no format migration or protocol change.
The architecture and failure/recovery contract are in [LAYOUT_CLAIMS.md](LAYOUT_CLAIMS.md).

**Version 29 — event participant snapshots (2026-10-26).** `addEvent` copies the
participant list at creation. A later crew join cannot rewrite the formation event
or alter story eligibility through a shared array. This is versioned because
`pickStory` reads those IDs. Rules 28 and earlier retain their recorded alias
semantics; existing saves are not migrated or relabelled. The full serialized
rules-28 continuation reference was recorded before the fix, including both
uninterrupted and restored outcomes. `tests/event_history.test.ts` covers real crew
formation, save/load, a later join, historical participant lists and story eligibility.
The save format and existing historical references are unchanged.

`lab_seed.ts`, the lab runner, inhabitant live/standard runs, replay-check fresh-world runs, activity-mix and cascade commands now default to current (`rich`) rules. Explicit `--dynamics authored` remains available for historical comparisons. Replay of an existing transcript retains its settings.

The lab runner defaults to `current_lab_out` and refuses to mix existing legacy rows with a current run. That guard checks dynamics only; it does not establish matching source revisions. Use a fresh output directory after a source/configuration change, record HEAD and any dirty diff, and retain the exact command and measurement script. Do not overwrite older reports or reinterpret old measurements as evidence for today's code. Historical commands that omitted dynamics may need explicit `--dynamics authored` to reproduce their original configuration.

Do not launch expensive ensembles just because a feature now runs by default. Define the question, metric, workload and interpretation first, and follow the repository's run-budget instructions.

## Verification of this transition

`tests/current_world.test.ts` covers new-world rules, all product profiles, retirement of the browser preference, inhabitant URL defaults, preserved save settings and full saved-state equality after continuation, and starting a new current world after loading a legacy save. Controller tests compare current app runs with current headless reference worlds. `tests/lab_defaults.test.ts` checks that the changed lab default rejects old outputs without modifying them or starting workers.

Historical goldens remain compatibility checks, not the definition of the current product. This transition does not re-record them or change the save format.

## Civilisation reconciliation (2026-10-24)

Versions 8/9 collided across divergent branches. Local-main meanings (ore search,
warmth and single-adult shelter) and version 10 smithy fuel are preserved. Version
11 adds courier recovery and full-pack store eating. Save envelopes identify
`main-iron-warmth-smithy`; untagged 8/9 saves are rejected as ambiguous, preserved
in their original form, and must be opened with their original build. No guessed
migration is supported. See CIVILISATION_IMPLEMENTATION.md for source provenance.

Version 12: persistent household township membership and public storehouse coordination,
with explicit conversation, voluntary support, recorded physical contributions, bounded
witnessed organiser outcomes, and conservative public-footprint access validation.
Version 11 continuation was pinned before this stage. See CIVILISATION_IMPLEMENTATION.md.

**Version 20** adds household relocation agreements and runtime founding. Locally remembered
opportunities and sustained hunger can lead to co-present consent, real packing/travel,
ordinary shelter construction and explicit establishment. Old property remains owned;
refusal, separation, urgent needs and failure remain possible. `relocation.ts` owns the
records and options; [RELOCATION.md](RELOCATION.md) defines the bounded contract. Version-19
continuation was pinned in `801123e` before this change. `rich-no-relocation` is lab-only.

**Version 21** records bounded settlement production and gross resource-flow observations
at actual extraction, harvest, completed-workshop and transfer boundaries. No decision,
inventory, RNG or timing rule changes. The new state is versioned because it is saved and
hashed. See ECONOMY.md. Immutable v20 continuation reference: `05cf09e`.

### Rules version 22 — personally informed exchange journeys

A co-present conversation can transmit a bounded trade lead. A voluntary physical
journey follows that remembered place and hands off to the existing barter conversation;
urgent needs still interrupt, missing counterparties and refusals are recorded. Receipt
history records actual completed swaps. See ECONOMY.md for ownership, alternatives and
retention. Immutable version-21 continuation reference: `ee822f3`. No historical save
is migrated; the lab can disable the new mechanism with `rich-no-exchange-journeys`.

### Rules version 23 — remembered political alignment

Actual proposals and accepted support retain bounded personal choices across projects.
Repeated prior support affects the existing comparison of rival coordinators; derived
factions describe those choices without granting an office or reading private histories
for other inhabitants' decisions. See RICH_WORLD.md. `rich-no-political-alignment` is
the lab ablation. Rules-22 reference `f6496e5` was captured before implementation.

### Rules version 24 — transmitted household practice

Two completed shared meals establish the host's practice of sharing supper. A child
(including an adult child) acquires it through two later meals with a knowledgeable
parent, actual portions and at least 20 co-present work ticks per meal. Knowledge
encourages a later invitation without bypassing needs, food, capacity or acceptance.
No initial holders or automatic inheritance. Existing meal execution owns the costs;
`household_practices.ts` owns bounded provenance. Lab: `rich-no-household-practices`.
Rules-23 continuation was committed at `0878bf4` before this behaviour. Older worlds
retain their rules and acquire no practice records. See HOUSEHOLD_HOME.md.

### Rules version 25 — operational retention

Only rich version-25 worlds replace a previous cosmetic stump on the same tile and
expire the five audited families of per-person deadlines. Earlier saves retain their
stored semantics. Deceased identities, graves, kinship, relationships, grievances,
whereabouts and permanent learning provenance are preserved. Historical lookup uses
an unsaved append-only index with the same first-match result on every rules version.
`rich-no-memory-retention` retains operational records for lab comparisons. Immutable
v24 continuation was committed first at `7444c80`. Details and limits: SCALING.md.

### Rules version 26 — spatial finite-deposit geology

New current worlds vary clay, ore and outcrop quantities through independent seeded
spatial fields. Source placement, ordinary food/water, starting equipment, generation
RNG draws and inhabitant knowledge boundaries remain unchanged. Existing saved source
amounts are authoritative; loading never recomputes geology. Rules-25 continuation was
pinned at `5ba25f9`. `setDepositGeology(false)` is a generation-only lab ablation;
ordinary post-fork interventions cannot retroactively change initial geology. The
bounded control/nudge/ablation probe is `scripts/geology_smoke.ts`. See ECONOMY.md.

## Rules 27: night wait across conversation

The offered "stay until it is light" action carries an absolute daylightAt boundary in
its saved Activity.data. Conversation suspension may reset work progress but cannot
restart the night. Rest execution reports daylight or a genuine missing/lost shelter;
ordinary work suspension, urgent overrides and past rules are unchanged. Reference:
tests/v26_continuation.expected.json, recorded before this change at 34b96b1.
Lab-only ablation: rich-no-night-wait-boundary. Evidence: docs/INHABITANT_FIXES.md.

### Rules version 28 — varied spare time

Rich worlds at version 28 or later spend spare time in more than one place. The single
fallback "potter about near home" (fixed score 6) is still ONE option worth exactly 6, so it
competes with work, plans and survival exactly as before; what changes is WHICH place it is:
the person's door, the square, the water's edge or a stand of trees, only places they already
believe in, never near a believed danger, door only after dark. A change of scene, a hashed
personal taste per kind of place, an evening pull to the square for the sociable and the
cost of the walk choose among them (`src/sim/leisure.ts`; the parts show in the decision
"because"). New state: `p.leisure.recent`, saved and fingerprinted; absent below 28 and in
authored worlds. Rules-27 continuation pinned first (`tests/v27_continuation.expected.json`). Lab ablation:
`rich-no-leisure`. Mechanism check: `scripts/leisure_check.ts`. This is mechanism evidence
(places visited, evening gathering); no aggregate benefit is claimed. See EMERGENCE.md.

## Rules-27 save provenance (2026-10-25 delivery check)

Unmerged 007b9d5 used 27 for leisure, conflicting with main's 1981f26 night-wait meaning.
That work was rebased as rules 28 at 1d2c54b, but both old 27 builds wrote the same lineage.
New main-27 envelopes include rulesGeneration: main-night-wait-boundary-27. Untagged or
foreign-generation 27 saves are rejected without changing the original storage or running
world. Use the exact originating build for old unmarked files; there is no safe automatic
migration. Rules <=26 and their immutable references are untouched. Do not merge the
abandoned leisure-27 branch (`007b9d5`). Rules 28 is the varied spare time rebase of that work, delivered separately
(see "Rules version 28" above); this provenance task itself did not deliver it.

### Rules version 31 — individual work tastes (integrated 2026-10-27)

Temperament owns one fixed liking and one dislike among eight kinds of work, derived
from immutable world seed and person ID. No new saved fields or RNG draws. Rules 28
continuation was recorded from main d84e5ea before this behaviour (3c4f35d).
Integration pins the rules-30 full serialized continuation before importing the feature. Only rich worlds running 31+ participate. `rich-no-work-tastes` removes this alone.

Decision ranking applies +/-1.5 among eligible work alternatives with no need target,
then preserves the previous maximum work score. Thus tastes cannot promote work above
a competing meal, drink, sleep, warmth, flight, social or leisure option. A changed work
winner names its actual liking/dislike in the existing decision explanation. This does
not change skills, recipes, claims, yields, effort, goals, or trade adoption.

Two approaches considered: save a separate preference list, or derive a fixed disposition
inside temperament. Derivation avoids a second saved source of truth; changing the hash,
list or tilt later requires another rules generation. An unavailable favourite supplies
no option and no work. Failure/interruption and resource accounting remain with the
existing activity handlers. Historical worlds retain their rules; no migration.

Integration provenance (2026-10-27): candidate `e415b4b` called this feature rules 29,
but published main independently used 29 for event snapshots and 30 for layout claims.
The feature now starts at 31. Original candidate saves remain with their original build;
never relabel them as main-29 or 31. New main-29 saves carry
`rulesGeneration: main-event-participant-snapshots-29`. Untagged or foreign-generation
29 saves are refused because both old builds wrote indistinguishable provenance.
This also affects old untagged main-29 saves; use their original main build to read them.
Rules 30 envelopes and simulation semantics are unchanged. The immutable v29 expected
hashes are retained; its digest helper omits only the newly added envelope marker to
compare the original bytes, while actual save/load uses and validates the marked envelope.
Both independent rules-28 references survive (the candidate reference has a distinct
`v28_work_tastes` filename). Neither expected reference was regenerated.

### Rules version 32 — observer-facing truth (2026-10-28)

Two presentation changes that make the viewer's text match the ledger, combined because both change serialized state. First, `options_work.ts` `optSites` derives a stalled site's "waiting for materials" reason from `missingMaterials` (required minus delivered minus used) rather than the person's stale belief snapshot. Second, `knowledge.ts` `observe` writes one `info` log line when a person re-sights a source their own belief said held 2+ units and it is now bare or at most half full. `p.log` is not hashed but is serialized, so both are gated on `runsRulesVersion(world, 32)`; below 32 nothing changes, and no decision reads the new text. The rules-31 continuation reference was recorded from `4d3f35b` before either behaviour. Contract: `docs/OBSERVER_TRUTH.md`.

### Rules version 33 — leave the heaviest left-over (2026-10-28)

A person who is short of wood or stone, knows a source worth the walk, and has no room for one more of it, because the pack is full of wood or stone that nothing they do asks for, may now also go and leave the heaviest such stack at a storehouse or shared workplace they already know that takes it. Before 33 the gather was silently not offered. The whole of it is `src/sim/leave_heaviest.ts` plus one call in `optMaterials` (`options_work.ts`) and a log line in the existing deposit handler (`act_resource.ts`); the trip is an ordinary `deposit`, so the unit moves through `transfer` with the usual ledger entry, store capacity and workplace acceptance, and nothing is claimed or reserved. Every part is gated on `runsRulesVersion(world, 33)`. The rules-32 full serialized continuation was recorded from `073ddb3` before any of it existed (`tests/v32_continuation.expected.json`). Lab ablation `rich-no-leave-heaviest` removes only this and changes nothing below 33. No score, weight or threshold of any other option changed. Contract, measurement and limits: [LEAVE_HEAVIEST.md](LEAVE_HEAVIEST.md). This is mechanism evidence only; no benefit to survival, food or output is claimed.

### Rules version 34 — plan reconsideration (2026-10-28)

A private plan whose material the person knows no source of (with anything left, counting regrowth) and no one has promised to
bring is relinquished with that reason, instead of being retried forever. `src/sim/intent.ts reviewIntentions` owns the rule,
read from the person's own beliefs and requests only; `rich-no-reconsider` is the lab ablation. The rules-33 continuation
reference was recorded from `39c3027` before this behaviour. Contract: `docs/PLAN_RECONSIDER.md`.

### Rules version 35 — crew re-entry consistency (2026-10-28)

A member who left a crew over a grievance against one of its members is not readmitted while that grievance persists, so departure
and re-entry no longer contradict each other in one maintenance cycle. `src/sim/crews.ts crewsTick` owns the rule; the rules-34
continuation reference was recorded from `31cdc6e` before it. Contract: `docs/CREW_REENTRY.md`.
