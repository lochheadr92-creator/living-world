# Assessment of the Rules 312 adversarial audit — 4 December 2026

**Verdict: the headline does not hold on this checkout.** One crafted-save validation gap is real. The support-floor and CI claims describe recorded choices. The determinism claims were not reproduced. No source, test, save format, rules policy, CI workflow, or GitHub setting was changed by this assessment.

## Resolution — 4 December 2026

The sections below are the assessment at `fd923d49`. Line numbers there are that checkout. The repair after the assessment does not change `RULES_SUPPORT_FLOOR`, the save format version, or `CURRENT_RULES_VERSION`.

| Item | Status after the repair |
|---|---|
| AR-06 | Fixed for the confirmed accepts. `nextId` must be a safe integer of at least 1, and each stored entity id must be a safe integer of at least 1 and below that counter. Format-4 columns use the format-5 name and length checks (`__proto__`, `constructor`, `prototype`, duplicates, and column length). An explored mask is checked against the huge-map cap, 256×256, before it is allocated, and a run must stay inside that length. The follow-up below covers the format-3 and envelope checks. |
| AR-07 | Deferred. Refusing a save below the floor in `deserializeWorld` is not in this build: 487 tests across 188 active files still round-trip a pre-250 save. The gates of those versions in `src/sim` are not removed. |
| AR-08 | The automatic push and pull-request job runs `npm run test:quick` after typecheck and build. The full suite stays on the manual job. |
| AR-09 | Still not a hashed determinism defect. Observer passes no longer increment `probe.generations` or `probe.optionsGenerated`. |
| AR-10 | A non-finite `from` or `days` falls back to the default. `maxCalls` counts a successful upstream call. A call in flight reserves a slot until it finishes, so concurrent requests cannot pass the cap, and a failed call releases its slot. A headerless local POST is still accepted. `window.__game` and the README dependency sentence were not changed. |
| AR-11 | The eight bare side-effect activity imports now go through `registerActivities()`. File size, the validator list, and `vite.config.ts` were not changed. |

The repair is covered by `tests/adversarial_20261204.test.ts`. The held-needs observer look is recorded in `keptNeedsReviews` and left out of `generations` (`tests/trip_kept.test.ts`, `docs/KEPT_TARGET.md`).

## Follow-up — 4 December 2026

AR-11's eight bare side-effect activity imports are gone. `registerActivities()` in `src/sim/activity_register.ts` imports the same eight modules and is called from `world.ts`, `decision.ts`, and `activities.ts`. Importing `activities.ts` or `decision.ts` on its own registers the handlers that import used to miss. `rulesversion.ts`, the hand-written validator list, and `vite.config.ts` were not changed.

The format-3 and envelope checks still open after the first repair are now refused: a null file, a missing world, a person list that is not a list, a binary field that is not base64 text, and a belief row whose shape index is out of range. A legitimate format-3 file still loads. A stored entity id below 1 is refused with the id-counter error. Refusing a numbered rules version below 250 in `deserializeWorld` is deferred: 487 tests across 188 active files still round-trip a pre-250 save. The gates below 250 in `src/sim` are not removed.

## Provenance

The assessed document is the local HTML report "Rules 312 leaves critical save-load, determinism, and CI gates exposed" (`adversarial_review_lochheadr92_creator_living_world_rules_312 (1).html`). It says it audited GitHub `lochheadr92-creator/living-world` at commit `38ce43d` (Rules 312) on 4 December 2026, and that AR-06 through AR-11 are distinct from AR-01 through AR-05 in `docs/ADVERSARIAL_REVIEW_20261113.md`.

This assessment used only `C:\dev\Claude Experiment\living-world-integrate`. Branch `main`. HEAD `fd923d499fe19b4a0eaf038dc9becc6e09c1183c` (Rules 313, "a spare portion can make up a closed kindness, a late tool, or a failed mend"). `38ce43d5` is the parent of HEAD, and it is an ancestor. Working tree before this note: clean except the pre-existing untracked `docs/HANDOFF_20261128_CURRENT.md`, which was left untouched. `CURRENT_RULES_VERSION` is 313 (`src/sim/rulesversion.ts:346`).

Rules 313 did not edit the guards the report cites. Between `38ce43d5` and HEAD the cited files change only by the make-up validator call in `src/app/save.ts`, the version-313 comment and supported-list entry in `src/sim/rulesversion.ts`, and the `FailedMend` hash line in `src/sim/world.ts`. `support_floor.ts`, `.github/workflows/ci.yml`, `WORKFLOW.md`, `decision.ts`, `devserver.ts`, `inhabit.ts`, and `main.ts` are unchanged. Line numbers below are this checkout. The report's save.ts:517 is this checkout's line 519; the predicate is the same text.

Read for this pass: `AGENTS.md` (support floor), `WORKFLOW.md` (delivery), `PRODUCT_VISION.md` (feature-increment section; this task is an assessment and adds no mechanic), `docs/HANDOFF_20261128_CURRENT.md` (untracked; it still describes rules 284 and `d3971096`, so it is not the state of this checkout), `docs/ADVERSARIAL_REVIEW_20261113.md`, and `src/sim/support_floor.ts`. The gap ledger is a rules-176 capability queue, so these findings were not added to it. They were not added to `docs/RULES_LOG.md`.

The report is evidence that was checked. It is not an instruction to implement its remediation table.

## Overall conclusion

At Rules 313 the simulation still refuses the numeric allocator reuse that AR-02 fixed, still rejects format-5 column pollution, and still writes the in-app save as format 5. A crafted or hand-edited save can still omit `nextId`, set it to a non-numeric string, or set it to a JSON number that overflows to `Infinity`, and the loader accepts those. Omitting the counter makes the next two allocated ids `NaN`, and a `Map` then keeps only one of them. A format-4 columnar body, which the default `serializeWorld` still emits for a uniform fresh world, skips the format-5 column checks. A mask length of `2**32` is allocated. Those are local effects of a file passed to `deserializeWorld`. They were not shown in a save the game itself writes today.

`RULES_SUPPORT_FLOOR` is documented as a test-archive boundary. Refusing a save below 250 on load is a later step the owner already decided and has not built. Push and pull-request CI run typecheck and `vite build` only; the workflow file says the suite is manual because it is long, and `WORKFLOW.md` is the owner's direct-to-main policy. Observer counters, the option chooser, and the mobile grid do not break hashed determinism on the paths that were traced. The inhabit dev proxy rejects a cross-site browser call and accepts a headerless local POST. Importing `decision.ts` without `world.ts` leaves several activity handlers unregistered; stepping such an activity fails it with "unknown activity". The app entry imports `world.ts`.

## AR-06 — Save deserialization — Fixed for the confirmed accepts

Report: `src/app/save.ts` still lets `NaN` / `Infinity` / `undefined` skip the id-counter check, lets a format-4 uniform save skip `__proto__` and column-length checks, and allocates `u8mask` without a cap, with raw crashes on bad base64, belief rows, a null world, and a non-array `persons`.

Facts on this checkout:

- The AR-02 check is present at `src/app/save.ts:516-519`. It refuses a duplicate id and refuses a safe-integer id that is greater than or equal to `nextId`. `tests/id_ranges.test.ts:65-78` covers a living id copied into `nextId`, at rules 228 and 234. It does not cover a missing counter, a non-numeric counter, or `Infinity`.
- A fresh rich rules-313 world (`natural('ar06-probe')`) serializes with `serializeWorld`'s default as format 4, and its people are columns (`__cols`, `n`, `d`, `shapes`) with no `orders`. `unpackPersons` (`src/app/save.ts:322-331`) runs the `__proto__` / `constructor` / `prototype` and column-length checks only when `orders` or `order` is present. Format 5 is covered by `tests/save_columns.test.ts:32-40`, which expects a throw on an unsafe key. The in-app hand save and autosave pass `VERSION` (`src/app/save.ts:123`, calls at lines 669 and 814), and `VERSION` is 5. Load still accepts formats 3, 4, and 5 (`READABLE` at line 124).
- Probe, same world, then `deserializeWorld` on the edited JSON:
  - A good save loads. The file counter was 1003; `newId` returned 1003.
  - `"nextId":1e309` loads with `nextId === Infinity`. The following `newId` throws `the id counter has reached the range kept for water knowledge` (`src/sim/id_ranges.ts:49-51`, because this world is rich and at 313). It does not return a colliding id.
  - Deleting `nextId` loads. Two following `newId` calls both return `NaN`. `byId.set` of the second replaces the first (`storedIsSecond: true`). `checkCounter` does not reject `NaN`, because `NaN >= WATER_IDS_FROM` is false.
  - `"nextId":"nope"` loads, and `newId` returns `NaN`. Comparison `id >= "nope"` is false, so line 519 does not throw.
  - `"nextId":null` and `"nextId":0` are refused with `invalid save: the id counter is not beyond the ids in use`.
  - `JSON.parse('{"nextId":NaN}')` throws `SyntaxError`. A standard JSON save cannot contain a `NaN` token. `JSON.stringify` would also have written `null`.
  - Person id `-7` loads and `byId.has(-7)` is true. The next allocated id stays the ordinary counter. Line 519 does not require `id >= 1`.
  - Shortening the format-4 `ent` column by one value loads. One of 28 people has `ent === undefined`. That world was not stepped.
  - A format-4 column named `__proto__` whose values are `{polluted: true}` loads. The first person reads `.polluted === true`, and that person's prototype is not `Object.prototype`. A fresh `{}` does not see `polluted`. `Object.prototype` gained no marker. This is a per-person prototype assignment. Global prototype pollution was not produced.
  - `u8mask` with `n: 4` and a run of 100 loads as a `Uint8Array` of length 4, filled. `fill` clamps. There is no write past the array.
  - `n: -1` throws `RangeError: Invalid typed array length` from the `Uint8Array` constructor (`src/app/save.ts:177-178`).
  - `n: 1.5` loads as length 1.
  - `n: 2**32` loads as a `Uint8Array` of length 4294967296. There is no cap in the reviver.
  - `r` omitted throws `TypeError: v.r is not iterable`.
  - `__ta: 'u8'` with `d: 123` loads as a `Uint8Array` of length 2. `b64ToBytes` (`src/app/save.ts:133-137`) is typed as taking a string and was called with a number; `atob` coerced it. It did not throw.
  - `world: null` throws `TypeError: Cannot read properties of null (reading 'settings')` at `src/app/save.ts:363`.
  - `persons: null` throws `TypeError: w.persons is not iterable` at the loop on line 372.
- `unpackBeliefs` (`src/app/save.ts:311-318`) indexes `shapes[row[0]]` with no bounds test. An out-of-range index was not probed.

Interpretation: a file that reaches `deserializeWorld` can be accepted with a `NaN` allocator, a negative id, a person missing `ent`, or a replaced person prototype, and it can force a multi-gigabyte mask allocation. Those paths are local to whoever supplies the JSON. The game's own current save calls write format 5. The report's picture of a silent collision for every bad `nextId`, of a global `__proto__` bypass, and of a base64 crash does not match these runs. `null` and `0` are already refused. `Infinity` on a current rich world fails at the next allocation instead of colliding. Null worlds and null person lists fail with a `TypeError`; `loadGame` catches that and returns false (`src/app/save.ts:784-790`). That is an unstructured error, and the running world is not replaced when the throw happens inside `loadGame` before `restoreWorld`.

## AR-07 — Legacy saves below Rules 250 — Partially confirmed, not changed

Report: the floor excludes old pins from `npm test`, `save.ts` never enforces it, `SUPPORTED_RULES_VERSIONS` still accepts older saves, and pre-250 play is an active untested path because the refusal was never implemented.

Facts:

- `src/sim/support_floor.ts:1-11` states the floor governs which continuation pins `npm test` runs. It states that loading is not governed yet, that a save below the floor still loads, and that refusing such a save and deleting old gates are later steps.
- `AGENTS.md` records the same owner decision (Ryan, 20 November 2026): until the refusal lands, a save below the floor still loads, and `npm test` does not check that it runs as it did.
- `vite.config.ts:17-19` excludes `pinFiles().archived` from the default Vitest run. `package.json` has `test:archive`. `.github/workflows/ci.yml` does not run `test:archive` or `npm test`.
- `save.ts` does not import `RULES_SUPPORT_FLOOR`. `validateRulesVersion` (`src/sim/rulesversion.ts:381-386`) accepts any entry in `SUPPORTED_RULES_VERSIONS`. That list includes 249 and 250 (`rulesversion.ts:349`). A rich world created at rules 249 serialized and loaded: `accepted rules=249 people=28`.

Interpretation: the load behaviour and the missing archive job match the report. They are the behaviour the floor comment and `AGENTS.md` say is in force until a separate change. This assessment does not treat that unfinished step as a newly discovered omission, and it does not propose implementing the refusal.

## AR-08 — Push and pull-request CI never runs the suite — Quick suite added; full suite still manual

Report: the automatic job runs only `npm run typecheck` and `npx vite build`; `vitest run` is `workflow_dispatch` only; combined with direct-to-main delivery and `noUnusedLocals: false`, regressions can land on `main` with a green check.

Facts:

- `.github/workflows/ci.yml:1-41` matches that split. The file's own header says there was no CI, that every push and pull request is typechecked and built, and that the full suite runs when started by hand because it is long.
- The `suite` job is gated by `github.event_name == 'workflow_dispatch' && inputs.suite` (line 30). `npm run test:quick` does not appear in the workflow. No other file under `.github/` runs Vitest.
- `WORKFLOW.md:7-16` is the owner decision of 21 October 2026: no mandatory pull request, integrate directly into main when the task authorises it, and run checks appropriate to the change. It is a committed agent policy, not a GitHub ruleset (`WORKFLOW.md:44-47`). The 21 October 2026 note says main was unprotected. This assessment did not query GitHub for today's rulesets.
- `tsconfig.json:9-10` sets `noUnusedLocals` and `noUnusedParameters` to false. That allows unused bindings. It does not by itself accept a determinism change.

Interpretation: the automatic job does not run the suite. That is what the workflow file says it does. A green Actions check on push means typecheck and build passed. It does not mean `npm test` passed. Whether `test:quick` should be added is an owner decision about this delivery policy. This assessment does not propose editing the workflow.

## AR-09 — Hidden global state and intra-tick drift — Not confirmed; observer counters gated

Report: observer mode mutates `probe`, module-level `chooser` leaks across worlds, `runsOneTick` clears the external controller, the save string is parsed twice, and `mobileGrid` goes stale inside a tick, eroding determinism.

Facts:

- `generateOptions` with `observer === true` runs inside `whileObserving` (`src/sim/decision.ts:69-71`, `src/sim/lifechanges.ts:41-47`). `whileObserving` only increments a counter so an expired life event is not deleted (`lifechanges.ts:54-57`). `collectOptions` still increments `probe.generations` and `probe.optionsGenerated` when `probe.on` is true (`decision.ts:91-94`), including the observer pass. `probe.on` defaults to false (`src/sim/probe.ts:144`). The same file says the counters are never saved and never hashed. Searches show `probe.on = true` in lab scripts and tests, not in `src/app` or `src/ui`. The inspector calls `generateOptions(world, p, true, true)` (`src/sim/inspect.ts:508`). With the default flag, that call does not touch the counters.
- `chooser` is a module variable (`decision.ts:108-118`). The comment says it is kept beside the world, not saved, not hashed, and off unless asked for. `setOptionChooser('random')` is used by `scripts/bench.ts` and by the lab, which returns a restore to `'utility'` (`scripts/lab/lab.ts`). `tests/chooser.test.ts` resets it in `afterEach`. No path was found that changes one world's hash because another world exists.
- `runsOneTick` (`src/app/save.ts:763-772`) calls `setExternalController(null)` and calls the function that call returns in `finally`. `setExternalController` returns a restore of the previous controller (`src/sim/external.ts:51-57`). The controller is set aside for the spare tick and put back. `restoreChecked` (`save.ts:776-778`) deserializes once for the world it will keep and once inside `runsOneTick` for a tick that is discarded. The comment at lines 759-761 says the spare copy is how a save that cannot run a tick is refused before the running world is replaced.
- `rebuildMobileGrid` runs once before the person loop (`src/sim/world.ts:123-131`). `pgrid` is rebuilt there and in worldgen. `src/sim/perception.ts:164` reads it. Nothing else inserts into `pgrid` during `stepPerson`. Later people in the tick therefore see positions from that rebuild. The person order rotates with the tick (`world.ts:128`). The grid does not. The same seed still walks the same positions. No hash divergence was run for this.

Interpretation: the four mechanisms are not a determinism break on the paths above. Observer passes can inflate probe totals when a script has already turned the probe on. That changes a diagnostic counter. It does not change a saved world. The double parse is the spare-tick check. The stale mobile grid is a deterministic start-of-tick snapshot.

## AR-10 — Dev proxy and URL parameters — Query and call cap fixed

Report: headerless local callers can use the developer's model key, failed requests burn `maxCalls`, `days=Infinity` and `from=1e309` pass, `window.__game` is always exposed, and the README's "no runtime dependencies" conflicts with Capacitor.

Facts:

- `scripts/inhabit/devserver.ts` is a Vite plugin with `apply: 'serve'` (lines 171-176). `vite.config.ts:11` binds the dev server to `127.0.0.1:5273`, matching `README.md`. `checkCaller` (lines 79-95) requires `application/json`. It checks `Origin` only when the header is present, and `Sec-Fetch-Site` only when that header is present.
- A direct call of `modelEndpoint` with `maxCalls: 1` and a client that throws: a POST with only `content-type: application/json` returned `502 {"error":"upstream failed"}` and constructed the client once. The next POST on that same endpoint returned `429` and did not construct the client again. `calls++` is before `await clientFor` (lines 136-139). The file header says the cap includes retries. A cross-site `Origin` plus `Sec-Fetch-Site: cross-site` returned `403`. The matching same-origin pair returned `200` from a fake client.
- `inhabitConfigFromUrl('?inhabit=Ada&days=Infinity&from=1e309')` (`src/app/inhabit.ts:56-57`) yields `fromDay` and `days` both `Infinity`. `start` (`inhabit.ts:238-243`) sets `target` to `Math.round(Infinity * DAY)`, which is `Infinity`, and the loop condition is `tick < target`. This page loop was not started.
- `src/main.ts:45-47` assigns `window.__game` and `window.__renderer`. The comment says they are handles for debugging and the automated browser checks. No untrusted script loader was reviewed. The report itself left `src/ui/` unreviewed.
- `README.md:27` says "No runtime dependencies". `package.json` `dependencies` lists `@capacitor/android` and `@capacitor/core`. No file under `src/` imports `@capacitor`. The following sentence of the README describes the optional inhabit experiment.

Interpretation: a process on this machine can POST JSON to the dev server without browser headers and spend the shell's model key, including one failed client construction against the cap. A browser cross-site request that sends `Origin` or `Sec-Fetch-Site` is refused, which is the check the file describes. The non-finite inhabit query is a real input to the fast-forward loop. It is a query on a local page. Capacitor is a package dependency of the native shell and is not imported by the simulation sources. The README sentence is inaccurate as a description of `package.json`.

## AR-11 — Rule-by-file fan-out — Partially confirmed, not changed

Report: about 79 imports, 8 side-effect imports, and a 97.3 KB `rulesversion.ts` make silent missing handlers and missing validators recurring. `vite.config.ts` raises `chunkSizeWarningLimit` to 900 and casts the config `as any`.

Facts:

- `src/sim/world.ts` has 76 `import` lines. Eight of them are bare side-effect imports: line 24 and lines 35-41 (`act_resource`, `act_build`, `act_farm`, `act_production`, `meals`, `welfare`, `act_misc`, `social`). The comment on line 23 says those imports register activity handlers. `src/sim/rulesversion.ts` is 101,168 bytes. `save.ts` is 858 lines, `decision.ts` 569, `world.ts` 602. `vite.config.ts:13` sets `chunkSizeWarningLimit: 900`, and line 24 is `as any`.
- Handlers register when their module is imported (`registerHandler` in `src/sim/activities.ts:57`). Isolated processes:
  - Importing only `activities.ts`: `gather`, `drink`, `fetch_water`, `sleep`, `till`, `build`, `operate`, `socialize`, `hunt`, and `defend` are all missing.
  - Importing `decision.ts` and not `world.ts`: `build`, `socialize`, `hunt`, and `defend` are registered; `gather`, `drink`, `fetch_water`, `sleep`, `till`, and `operate` are missing.
  - Importing `world.ts`: all ten are registered.
- `stepActivity` (`activities.ts:515-518`) ends a missing handler with `failed` / `unknown activity`. It does not keep running the activity without a handler.
- `src/app/game.ts` imports `stepWorld` from `world.ts` and steps through that. Many tests import `generateOptions` from `decision.ts`. Option generation does not execute activity handlers. An exhaustive check that every stepping test also imports `world.ts` was not done.
- No current missing `validate*` call was identified. Rules 313 added `validateMakeUp` beside the other validators. That shows the list is still extended by hand. It is not evidence of a validator that is absent today.

Interpretation: import order decides which handlers exist, and that was demonstrated outside the app. The app path loads `world.ts`. A missing handler fails the activity in the open. File size and the hand-written validator list are maintenance costs. They do not, by themselves, establish a silent wiring omission in the running game.

## Corrections

- The report's commit is not this checkout. Assessed behaviour is Rules 313 at `fd923d49`. The parent `38ce43d5` is Rules 312. The three high findings' guard code is the same as on that parent, apart from line shift.
- `NaN` is not a JSON token the loader can see. `null` and `0` are already refused by the AR-02 check. `Infinity` on a current rich world is accepted and then rejected by `checkCounter` on the next id. The demonstrated collision is the omitted or non-numeric counter, which allocates `NaN`.
- Format-5 saves already reject an unsafe column name. The skipped checks are the format-4 columnar path. Current in-app saves request format 5. A crafted body can still say version 4. The `__proto__` result changed one person's prototype and did not change `Object.prototype`.
- An overlong `u8mask` run is clamped. A negative length throws `RangeError`. A non-string base64 payload was coerced into a short `Uint8Array` rather than crashing. A null world and a null `persons` throw `TypeError` and do not load.
- The support floor's failure to refuse old saves is the documented current policy, including the sentence that `npm test` does not cover those saves.
- CI omitting Vitest is the workflow file's stated design, read with `WORKFLOW.md`. Unused-local checks are a separate compiler flag.
- `runsOneTick` restores the external controller. The mobile grid's staleness is deterministic. `chooser` and `probe` are documented non-hashed switches. `probe` stays off unless a script turns it on.
- The dev proxy's cross-site check refuses a request that carries a foreign `Origin` or a non-same-origin `Sec-Fetch-Site`. The headerless acceptance is the remaining local path. Counting a failed call matches the file's "retries included" cap; the increment also covers a client that throws before any provider call.
- `?days=Infinity` and `?from=1e309` do become `Infinity`. The fast-forward loop was not executed.
- Missing activity handlers are real for a partial import and are not silent at `stepActivity`. The app imports `world.ts`.

## Open questions and unverified surfaces

- GitHub branch protection and rulesets were not queried. `WORKFLOW.md` records an unprotected main as of 21 October 2026.
- The short-column world was not stepped, so the effect of a person with `ent === undefined` after the load is unknown.
- `unpackBeliefs` with an out-of-range shape index was not probed.
- An authored world, or a world below rules 234, with `nextId: 1e309` was not loaded. On those worlds `checkCounter` does not apply the water-range throw.
- No ordinary save written by the format-5 in-app path was mutated. The crafted cases started from `serializeWorld`'s format-4 default.
- `src/ui/` XSS, Capacitor WebView permissions, and `src/sim/external.ts` behaviour beyond the controller restore were not reviewed, matching the report's own exclusions.
- The full suite, `test:quick`, and `test:archive` were not run. No browser session was opened. The probe was `npx vite-node` on temporary scripts outside the repo.

## Proposed remediation

Only for behaviour confirmed above. These are recommendations, not an instruction to implement them in this assessment.

1. AR-06, the demonstrated accepts. Before the id loop, require `Number.isSafeInteger(w.nextId)` and `w.nextId >= 1`, and keep the existing "beyond every id in use" test so an omitted counter and a non-numeric counter are refused. Require each stored id to be a safe integer `>= 1`. Run the format-5 column-name and column-length checks for format-4 column bodies as well, including `__proto__`, `constructor`, and `prototype`. Cap `u8mask` `n` at the explored-mask size the world can actually hold, and reject a non-string `d` before `b64ToBytes`. Add focused fixture tests next to `tests/id_ranges.test.ts` and `tests/save_columns.test.ts`. Leave format 5 as the in-app encoding.
2. AR-10, the inhabit query only. Treat a non-finite `from` or `days` as the ordinary default in `inhabitConfigFromUrl`. The headerless dev-server POST is confirmed and is limited to `vite` serve on `127.0.0.1`. A bearer token is an owner choice; this note does not rank it above the save checks. Cross-site browser requests are already refused.

No code change is proposed for AR-07, AR-08, AR-09, or AR-11. AR-07's refusal is already the recorded later step. AR-08's suite split is the current delivery policy. AR-09 did not show a hashed divergence. AR-11's missing handlers fail closed and the app loads `world.ts`.

The repair that followed implemented the confirmed AR-06 accepts except the stored-id `>= 1` check and the base64 string check, the AR-10 query defaults, successful-only `maxCalls` with an in-flight reservation, the observer probe-counter gate, and `npm run test:quick` on the automatic CI job. AR-07 and AR-11 were left as proposed.

## Verification and limits

- `git rev-parse --abbrev-ref HEAD`, `git rev-parse HEAD`, `git status --short`, and `git diff --stat 38ce43d5 HEAD` on the cited files. Status before this note: `?? docs/HANDOFF_20261128_CURRENT.md` only. Ancestor check of `38ce43d5` succeeded.
- `npx vite-node` on three temporary handler scripts and two temporary save/proxy scripts under `%TEMP%`. Those scripts were not added to the repo. Results are the figures in the finding sections. Vite printed its existing native-config warning about extensionless imports.
- No `npm test`, no `test:quick`, no lab, no edit to `src/`, `tests/`, `.github/`, `package.json`, or rules-version policy.
