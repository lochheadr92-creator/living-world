# Experimental Conditions

Use the seed button to open the world menu. Expand **Experimental Conditions**, enable the switch, choose a preset or edit the individual controls, then choose **New world**. The ordinary profile, seed, weather difficulty and arrivals controls still apply. The effective configuration shows the founder count and values used for generation. A customised preset retains its other values. Resetting to ordinary defaults turns the switch off.

The viewer can export its experimental report as JSON. An observation window begins at world creation or load. At its duration limit the report freezes and the simulation can continue. Export before leaving a world to retain its measurements. A save preserves the experimental settings and the entire simulation. Loading it begins a fresh measurement window.

## Configuration contract

[The typed catalogue](../src/sim/experiment.ts) is authoritative for display labels, defaults, ranges, dependencies, purpose and phase. Each stable identifier is its section and field name, such as `runtime.hungerDecay`. Presets expand into ordinary catalogue values. An absent `Settings.experiment` runs the ordinary world. Version 1 applies to natural, integrated worlds from rules 305. Older ordinary saves continue through the existing loader.

```ts
const settings = {
  ...currentWorldSettings('normal', 'paired-founders', { immigration: true }),
  experiment: createExperiment({
    initial: { population: 20, stockpileItem: 'workshop', stockpileUnits: 24 },
    runtime: { hungerDecay: 0.5, thirstDecay: 0.5 },
    observation: { durationDays: 2, individuals: true, activityReasons: true },
  }),
};
const world = createWorld(settings);
```

`createExperiment` expands partial caller input. Stored configurations carry `version: 1` and every effective value. Unknown versions, fields, invalid enum values, non-finite numbers, non-integral counts and incompatible starting conditions raise an error before the current game is replaced. A zero founder override inherits the selected profile. Explicit population is bounded to 250 and must accommodate the chosen camps. Other zeroes have their literal meaning. Runtime controls are fixed when the world is created.

| Category | Controls and limits |
| --- | --- |
| Population and environment | Founder count 0–250, camp pattern, outlying group size, founding relationships, age distribution, initial abundance 1–4, source geography. |
| Personality and initial needs | Spread 0–2 around 0.5, bias −0.5 to +0.5 on one of five traits, starting need variation 0–40 points. Traits retain their established bounds. |
| Skills and supplies | Founder expertise pattern, specialist skill and count, supplies, real stockpile contents and total units 0–100, infrastructure. |
| Runtime | Hunger, thirst, social decay, cooling, fatigue accumulation, ageing, skill progression and wild-source refill multipliers 0–4. Lethal deprivation and conception are independently switchable. |
| Observation | Activity counts, individual records and interruption reasons each default on. Duration defaults to one 2,400-tick simulation day. The upper configuration bound is 365,000 days. That bound is input validation, without a demonstrated run at that length. |

The natural generator owns terrain, camps, founders, households, tools, initial sight and the opening ledger. Generation applies circumstances before the first simulation decision. The existing metabolism, needs, conception, ageing, resource and practice paths read runtime settings where they normally change state. The actor option generator and decision ranking receive no preset name.

## Reading an experiment

Under **Environment → Starting landscape**, choose Open plains, Woodlands, Rocky ridges or Lake country. Open plains and Woodlands change forest coverage. Rocky ridges create long bands of stony ground in a seed-dependent direction. Lake country expands the existing seeded lakes and ponds before the generator places shoreline resources. Camps retain their dry starting clearing. Changing terrain can change later placement draws, including founder and resource positions. Early experimental saves use Ordinary and retain their replay hash.

![Terrain generated for the same meadow seed with each of the five landscape selections](EXPERIMENTAL_LANDSCAPES.png)

A run report includes its seed, actual population, start and end ticks, termination reason, effective settings and source revision. A dirty local build adds a digest of its changed source. Activity occupancy is sampled on simulation ticks. A selected production trip can consume time travelling or end without reaching the workshop. Physical production counters separately record worker contributions, batches holding inputs, finished batches, abandoned batches, failed trials and produced units. Reported natural acquisition and total ledger creation/consumption have different scopes. Directed familiarity counts each person's own relation to another actor.

Compare a baseline and an arm on the same profile, population, arrivals policy, seed and simulated duration. Changing camp topology or household composition can change the order and number of generation draws. Changing actions changes later runtime draws. A matched seed supports repeatable comparisons but cannot hold later weather, decisions and opportunities identical after two histories diverge. Starting need variation uses a separate deterministic seed. Equalising five founder traits leaves ages, skills, ID-derived tastes, backgrounds and experiences free to differ. A difference between two inhabitants cannot by itself identify its cause.

Non-lethal deprivation preserves need satisfaction, motivation and deprivation damage down to a positive health floor. Other causes of death remain possible. Reproduction controls conception; it does not remove social choices or cancel an existing pregnancy. Cooling controls losses toward local thermal equilibrium. Safety still responds to observed threats and shelter. Ageing scales biological time since each person's entry, including later births and arrivals. Chronological birth records, gestation and the world calendar retain their own clocks. Skill progression scales earned numeric practice gains, subject to existing skill and lesson caps. Factual technique discovery and transmission continue through their own mechanisms. Source regeneration affects eligible wild-node refill clocks. Seasonal growth, sapling recruitment, farms and hydrology retain independent owners.

## Files and verification

Paths in each row are relative to the indicated directory.

| Directory | Files | Purpose |
| --- | --- | --- |
| `src/sim` | `experiment.ts`, `experiment_presets.ts`, `types.ts` | Typed catalogue, effective configuration, validation, preset expansion and observation hook types. |
| `src/sim` | `worldgen.ts`, `experiment_generation.ts`, `profiles.ts`, `factory.ts`, `buildings.ts` | Generate founding cohorts, geography, valid building footprints, physical stocks and personal starting expertise. Keep labelled diagnostic scenes separate. |
| `src/sim` | `world.ts`, `needs.ts`, `metabolism.ts`, `action_scope.ts`, `lifecycle.ts`, `sources.ts` | Hash causal settings, apply pressures and forecast safe work duration, gate conception and scale eligible source refill. |
| `src/sim` | `people.ts`, `nourishment.ts`, `relations.ts`, `courting.ts`, `options_social.ts`, `social.ts`, `tools.ts` | Apply biological age at founder, birth and arrival entry. Use it in nourishment, courtship and inheritance. Record practice outcomes truthfully. |
| `src/sim` | `act_build.ts`, `act_farm.ts`, `act_production.ts`, `act_resource.ts`, `defence.ts`, `hunting.ts`, `mending.ts`, `play.ts`, `apprentice.ts`, `childhood.ts`, `skill_coaching.ts` | Scale earned skill at the existing sites of work, play and instruction while respecting existing caps. Handcraft emits physical progress and output observations. |
| `src/sim` | `facilities.ts`, `settlement_economy.ts` | Record paid starts, contributions, completions, abandoned batches and output at their owners. Facility bonuses and demand checks use the configured progression and age. |
| `src/app` | `game.ts`, `save.ts`, `inhabit.ts`, `activity_time.ts`, `experiment_report.ts` | Validate before replacement, maintain world settings on restore, select adults by biological age, measure each observation window and export it. |
| `src/ui` | `worldmenu.ts`, `experiment_panel.ts`, `experiment_panel.css` | Collapsible world creation controls, validation, effective summary, resets and JSON report download. |
| `scripts` | `experiment_compare.ts`, `experiment_revision.ts`, `observers/time_budget.ts`, `inhabit.ts`, `replay_check.ts`, `browser/experimental_conditions_check.mjs` | Matched runner, revision provenance, shared lab occupancy definitions, adult selection and rendered desktop/mobile checks. |
| `tests` | `experiment_config.test.ts`, `experiment_generation.test.ts`, `experiment_progression.test.ts`, `experiment_runtime.test.ts`, `experiment_report.test.ts`, `experiment_presets.test.ts`, `experiment_compare.test.ts` | Configuration and disabled compatibility, generation and accounting, pressures and progression, save/load and replay, telemetry purity, preset activation and CLI behaviour. |
| Root and `docs` | `vite.config.ts`, `README.md`, `EXPERIMENTAL_CONDITIONS.md`, `EXPERIMENTAL_CONDITIONS_RESULTS.md` | Embed viewer revision, make the guide discoverable, document controls, scopes, measured behaviour and limitations. |

The pre-edit baseline passed 21 golden, save and saved-lab tests. The final experiment-focused run passed 92 tests in seven files (49.41 seconds). A full suite started during development recorded seven failures in four files. Six exercised intermediate versions of generation, configuration or preset code. The seventh caught two catalogue descriptions using the token reserved by the inhabitant-memory isolation test. After the corrections, all 80 tests in those four files passed together (52.35 seconds). Existing assertions were preserved.

On the finished source, the full `npm test` rerun passed **4,747 tests in 552 files** in **892.42 seconds**. The TypeScript check and Vite production build passed. Vite reported native configuration loader compatibility warnings and a main JavaScript chunk over the configured 900 kB warning threshold.

## Experiment catalogue

“Existing” identifies a mechanic already present in the ordinary simulation. “Extension” identifies the bounded generation or runtime change made to expose the requested control.

| Proposed experiment | Support at investigation | Delivered scope |
| --- | --- | --- |
| Complete Strangers | Extension to household generation | One-person households with no seeded kinship or band familiarity. The first local sight still occurs. Ordinary-age settings can produce unaccompanied children. |
| Established Families | Existing kinship and household mechanics | Generate founding partners and, where numbers permit, children with reciprocal family links. At least two founders per camp are required. |
| Divided Population, The Outsider | Existing multi-hub generator with bounded layout extension | Two separated camps on the selected map; the outsider count sets the smaller or larger outlying cohort explicitly. Prior travel memories are local to each group's region. |
| Generational Imbalance | Extension to founding ages | Choose ordinary mixed ages, working-age founders (20–48), or older founders (64–76). Family mode requires ordinary ages. |
| Empty World, Crowded World | Existing density mechanics | Select a map and founder count separately. At least one founder per active camp; zero uses the profile default. A literally unpopulated world is outside these density controls. |
| Land of Plenty | Extension to initial finite stocks | Scale positive mature source amounts up to their capacities before the opening ledger snapshot. |
| Resource Islands, Unequal Geography | Extension to existing source distribution | Scale quantities in two regional zones, or favour the first of multiple founding camps. Source species and tile position stay physically valid. Local gardens apply abundance only within 16 tiles of a camp. |
| Blank Slate, Extreme Diversity, Trait Bias | Extension to existing founder traits | Set spread to zero, increase it up to 2, or bias one existing trait. Actors use their usual trait-dependent mechanics. |
| Randomised Needs | Extension to existing initial need levels | Apply deterministic founder-specific variation, clipped to 0–100. |
| The Specialist, Distributed Knowledge | Existing proficiencies and personally held procedures, with bounded founder assignment | Select a skill and the number of specialists from founding order, or distribute specialties across eleven skills. Kiln and smith specialties in distributed mode receive relevant initial procedures. |
| Primitive Beginnings, Experienced Founders | Extension using existing background, skill and knowledge fields | Novices start with minimal skill, no advanced procedures and no prior travel memories. Immediate perception still runs. Experienced founders start with skill floors of 1.4; age remains separately configurable. |
| From Nothing, The Inheritance | Existing inventories, durable tools and piles, with bounded initialisation | Remove founding possessions, owned store contents and fuel, or place a specified quantity of a good or material mixture in a physical pile. Starting infrastructure and natural wild stocks have separate controls. |
| Abandoned Village | Existing building and workshop mechanics | A communal storehouse and timber yard begin at 75% condition, available for ordinary use and maintenance. |
| Unfinished Civilisation | Existing construction sites | A household storehouse site starts at zero applied work with three delivered wood, or zero wood under From Nothing. Completion competes with ordinary priorities. Arbitrary in-progress products and production jobs are deferred until generation can establish input reservations, identity, ownership and work provenance for each recipe. |
| Runtime pressures | Existing need, lifecycle, practice and ecology owners with bounded extensions | Each rate is independently configurable. Need lethality and conception are independent switches. Safety is driven by perceived circumstances. Resource refill has the scope described above. |

The current controls select founder cohorts by deterministic creation order. Selecting named individuals after generation, editing arbitrary family trees, changing runtime pressures live, resuming an observation window across application sessions and seeding partially paid workshop batches would require additional interfaces or persisted state.

## Reproducing comparisons

Run from the repository root. Each output directory retains one JSON file per seed/population pair containing all arms, reporting settings, simulation endpoints and paired differences. Use a fresh destination so earlier evidence remains intact.

```powershell
npx vite-node scripts/experiment_compare.ts -- --seeds meadow,river --populations 10,20,50 --days 1 --out C:/dev/lw_labs/conditions-comparison
```

For named presets, supply `--arms ordinary,workshop,civilisation-without-struggle`. For an arbitrary configuration, supply `--config file.json` with either partial catalogue values or a complete saved version-1 configuration. A positive founder override must match the requested population. Use `--ticks` for a shorter smoke interval within the configured observation window.

## Additional controlled runs

The [measurement record](EXPERIMENTAL_CONDITIONS_RESULTS.md) contains the one-day, two-seed, three-population matrix and four-day preset comparisons. Two additional fresh-world comparisons used ordinary weather, arrivals on and the normal map.

| Seed and founders | Actual interval | Arm | Final population | Physical production worker-ticks | Product units | Completed facility batches |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| meadow, 20 | 6 days | Ordinary | 24 | 1,610 | 19 | 0 |
| meadow, 20 | 6 days | The Workshop | 23 | 1,569 | 20 | 0 |
| meadow, 20 | 6 days | Inherited Civilisation | 23 | 1,700 | 28 | 5 |
| conditions, 10 | 12 days | Ordinary | 15 | 2,167 | 24 | 1 |
| conditions, 10 | 12 days | The Thousand-Year Question | 15 | 2,167 | 24 | 1 |

Every row balanced its material ledger. In the six-day comparison, a material pile and lower need pressures produced one additional product without a completed facility batch. The arm with a pre-existing communal timber yard and storehouse completed five batches. That arm also began with a material pile. This single-seed comparison does not isolate the contribution of either building. The millennial configuration ran through its first simulation year, 28,800 ticks out of a configured 28,800,000. Its observed aggregate outcomes matched the ordinary world on this seed. Outcomes over the remaining 999 years are unmeasured.

Raw supplementary reports are local at `C:/dev/lw_labs/experimental_conditions_20261202/reviewed/six_days` and `C:/dev/lw_labs/experimental_conditions_20261202/first_year`. They record their respective source identifiers and observation windows.

## Placement finding and verification limits

Ordinary generation can place a later outcrop or vein on a founder's tile. The 250-founder Town seed `edge2` reproduced this with experimentation disabled. A dense experimental sweep also found future shelter footprints covering founders. Changes to experimental population, layout, age, relationships or infrastructure protect occupied founder tiles during deposit placement and move a founder clear of a planned shelter footprint when needed. After these repairs, 120 seeds with 250 Town founders, divided camps and strangers placed all 30,000 founders on walkable tiles with valid group sizes, material conservation and tool ownership. Neutral and runtime-only arms retain ordinary geometry, including its historical defect.

Desktop and mobile checks cover Chrome at 1440×900, 360×740 and 320×640, with touch emulation at the two smaller sizes. They exercised customisation, both resets, creation failure and retry, JSON download and save/load. Physical handset performance and human usability remain unmeasured. A reloaded custom world retains every effective setting and displays **Custom settings**. Reopening its menu in the same running world retains the selected preset and customised label.

A next measurement stage would hold materials and need rates fixed while varying only the availability of a working timber yard, then compare travel, interruptions, held inputs and completed batches across more seeds and longer windows. A separate engineering increment could persist the observer's counters and cohort identity across save/load for long-duration studies.
