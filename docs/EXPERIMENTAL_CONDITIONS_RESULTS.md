# Experimental Conditions measurements

2 December 2026, Brisbane. These are fresh ordinary product worlds and matched experimental worlds. Every arm used the normal map, ordinary weather, arrivals enabled and the existing simulation clock. The two seeds were `meadow` and `river`. Each comparison records its effective configuration, revision, simulated duration and termination reason.

## Measurement contract

- **Selection** counts an inhabitant starting a handcraft or workshop activity. The actor can spend the activity travelling, find the place unusable, stop early, or complete it.
- **Production worker-ticks** count an actual handcraft progress increment or a worker contribution to an active workshop batch. A batch has a separate paid start when inputs are held. Completion, shelving and failed trials are separate events. Two people who work during one world tick contribute two worker-ticks.
- **Product units** count physical handcraft and workshop output, including tools, extracted units and carts where applicable. The output can still sit on the shelf. A started trip, a successful activity ending, and a maintenance batch completion can each leave the output count at zero.
- **Waking time** uses living person-ticks observed at each post-step boundary, excluding the lab's sleep category. **Walking** uses walk or run pose. The separate travel category describes the activity's travel phase. The lab work category includes activities such as exploration. Physical production has its own counter.
- **Resources** use the existing conservation equation, opening stocks plus creations less consumption and spoilage, checked against all physical holders. The observation records transfers from a wild source, plot or surface water to a person as acquisitions from nature. Food intake, trade turnover and stock ownership have different meanings.
- **Cross-camp contact** records first sight of another starting inhabitant from a different camp. Each person's nearest camp at the start of the observation window supplies their cohort. The separate directed-familiarity count reads individual relationships. Observation beginning on load measures that window's initial cohort.
- **Reporting scope** includes stated interruption reasons up to 2,048 distinct reason strings, plus the count beyond that limit. Individual records store starting skill, change in skill, activity occupancy and affinity among familiar people. Acquisitions and outputs are counted when the owning mechanics report them. The observer never asks the actor for another decision.

The shared controller and CLI use the same observer. Focused tests checked paired autonomous continuation with and without observation, byte-for-byte save equality, equal RNG state, prior hook delivery and detachment. In a staged timber yard, two paid starts, physical contribution ticks, one shelved batch and one completed batch were independently observed. Actual output matched the facility's recorded produced units. Ordinary-world use is measured below. [Observer tests](../tests/experiment_report.test.ts) · [Runtime modifier tests](../tests/experiment_runtime.test.ts)

## Repeat a comparison

From the repository root, the following command writes one JSON file per seed and population. Each contains every arm's raw report, compact metrics and paired differences. The CLI verifies all parameter combinations and output filenames before starting. Each completed arm is written atomically. An occupied output filename is rejected. If simulation execution fails, the report records the measured duration, fault and potential partial-tick endpoint.

```powershell
npx vite-node scripts/experiment_compare.ts -- --seeds meadow,river --populations 10,20,50 --days 1 --out C:/dev/lw_labs/conditions-repeat
```

Use `--arms ordinary,workshop,civilisation-without-struggle` for named presets. `--config experiment.json` compares an ordinary world with a partial or complete versioned configuration. `--profile normal|town|large|huge` selects the map. `--ticks N` shortens a run within the observation horizon. Without an explicit duration, the runner uses the longest comparison arm's configured duration for the common window. The seed and actual founder count appear in each report. A configured founder count supplies the population if `--populations` is omitted. The CLI and viewer report the checked-out revision with a dirty-source digest where available. A development viewer resolves it at Vite startup, so after hot edits restart the server to capture a fresh digest. The measurements below retain a frozen bundle and its SHA-256 digest. [Comparison runner](../scripts/experiment_compare.ts) · [Project guide](EXPERIMENTAL_CONDITIONS.md)

## One-day individual conditions

Each of the six seed/population pairs ran seven arms for 2,400 ticks apiece. The figures below pool observed counts across the six pairs. Percentages use the pooled waking-person denominator. The abundance arm used 2× initial node fill subject to each physical cap. The pressure arm used one quarter of the ordinary hunger and thirst drains. The stockpile arm placed 60 units of wood, stone and clay at the main camp. The other arms changed one condition each.

| Condition | Production selections | Production worker-ticks | Product units | Interrupted production activities | Walking % of waking time |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ordinary | 64 | 5,142 | 52 | 4 | 37.92 |
| Increased abundance | 57 | 4,438 | 48 | 5 | 38.49 |
| Reduced food and water pressure | 74 | 6,533 | 67 | 5 | 35.49 |
| Non-lethal deprivation | 64 | 5,142 | 52 | 4 | 37.92 |
| Identical founder traits | 61 | 4,968 | 52 | 6 | 37.92 |
| Starting material pile | 68 | 5,516 | 56 | 6 | 38.97 |
| Separated founders | 72 | 6,388 | 67 | 1 | 36.34 |

### Ordinary versus reduced hunger and thirst

The within-pair rows preserve adverse and null outcomes. All recorded physical outputs in this window were handcrafts. None of the 42 worlds started a paid workshop batch.

| Founders | Seed | Ordinary selections / units | Reduced-pressure selections / units | Change in worker-ticks | Ordinary walking % | Reduced-pressure walking % |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 10 | meadow | 4 / 3 | 3 / 3 | +0 | 43.95 | 35.72 |
| 10 | river | 3 / 3 | 3 / 3 | +89 | 34.82 | 30.32 |
| 20 | meadow | 10 / 9 | 9 / 8 | -2 | 40.35 | 35.48 |
| 20 | river | 8 / 5 | 13 / 10 | +473 | 36.64 | 35.97 |
| 50 | meadow | 20 / 17 | 27 / 24 | +646 | 38.85 | 35.53 |
| 50 | river | 19 / 15 | 19 / 19 | +185 | 35.87 | 36.22 |

Product units increased in 3 pairs, tied in 2 and declined in 1. Across the ordinary runs, travel occupied 38.21% of waking person-ticks, social contact 26.5%, the broad work category 21.95% and idle 0.72%. Travel was the largest occupancy category. The two seeds provide descriptive measurements over this first day. They cannot establish a general benefit.

No births or deaths occurred in the one-day window. Every reported non-lethal arm metric matched its ordinary counterpart. The staged mortality test separately activated the deprivation floor at low health and preserved a lethal injury.

### Individual divergence and contact

All six Blank Slate worlds had one distinct initial trait vector. Each row shows the least and greatest observed value across the starting individuals. Skill gain sums changes in the existing numeric skills. Affinity change is the difference between each person's final and initial mean affinity towards their familiar people.

| Founders | Seed | Total skill gain per person | Work occupancy ticks per person | Change in mean familiar affinity |
| ---: | --- | ---: | ---: | ---: |
| 10 | meadow | 0.0040–0.0872 | 0–664 | 0.93 to 3.56 |
| 10 | river | 0.0240–0.1416 | 0–994 | 0.91 to 3.01 |
| 20 | meadow | 0.0080–0.1120 | 0–799 | 0.01 to 1.92 |
| 20 | river | 0.0240–0.1426 | 0–913 | 0.66 to 1.83 |
| 50 | meadow | 0.0030–0.1402 | 0–859 | 0.02 to 1.21 |
| 50 | river | 0.0000–0.1216 | 0–765 | 0.09 to 1.33 |

The equal-trait cohorts developed different skill gains, activity histories and affinity changes. Founding ages, skills, relationships, spatial positions and individual tastes still varied. These observations establish divergence under an equal-trait start, with several possible causes.

Separated starts produced zero cross-camp familiar ties and zero cross-camp sightings at the opening observation in all six worlds. During the first day, 1 of six recorded direct cross-group sight. Observed contact was meadow/50 at tick 906, ending with 27 directed familiar ties across camps. Generation tests inspect wider knowledge channels and physical placement. A quiet first day alone cannot establish indefinite isolation. [Generation checks](../tests/experiment_generation.test.ts)

## Four-day combined presets

Four simulated days equalled 9,600 ticks. There were 20 founders in each world. The Workshop put 36 material units at camp, halved hunger and thirst drain and multiplied fatigue accumulation by 0.75. Civilisation Without Struggle doubled initial abundance and halved hunger, thirst and fatigue pressure.

| Seed | Arm | Production selections | Production worker-ticks | Product units | Interrupted production activities | Walking % of waking time |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| meadow | Ordinary | 15 | 1,139 | 14 | 0 | 42.91 |
| meadow | The Workshop | 14 | 1,033 | 14 | 0 | 42.87 |
| meadow | Civilisation Without Struggle | 14 | 1,088 | 14 | 0 | 40.71 |
| river | Ordinary | 20 | 1,577 | 15 | 5 | 40.76 |
| river | The Workshop | 23 | 1,759 | 18 | 4 | 40.01 |
| river | Civilisation Without Struggle | 22 | 1,833 | 19 | 3 | 39.83 |

The presets produced more handcraft output on river. On meadow the output count was identical across arms and physical production time fell under both presets. Neither combined preset initiated a paid workshop batch during this window. Workshop throughput and sustained settlement development need a longer observation with actual workshops and accessible inputs. Do not infer an interruption recovery rate from a run with no paid batches.

## Evidence and limits

All 48 reviewed runs reached their configured observation horizon and balanced the material ledger at the endpoint. The shared frozen bundle identifies Git checkout `d3540a940fa4bbf88450e72d989ff6d097ce82ec` and SHA-256 `c9628a543045a4b7f861da8b629940b71b98415b6b89b41f3f322c7fae57003b`. These were uncommitted source changes. The code under measurement can be identified by the retained byte-for-byte bundle. [Frozen runner](<C:/dev/lw_labs/experimental_conditions_20261202/reviewed/comparison.mjs>) · [One-day JSON reports](<C:/dev/lw_labs/experimental_conditions_20261202/reviewed/individual>) · [Four-day JSON reports](<C:/dev/lw_labs/experimental_conditions_20261202/reviewed/presets>)

A 60-tick smoke preceded the single-condition measurements. The two seeds, short horizons and normal map limit what can be concluded about long-term divergence, generations, reproduction, resource renewal, or typical production in mature settlements. The interactive viewer samples live simulation ticks regardless of wall time. Restarting or loading starts a fresh observer window. Raw records retain the settings for both arms and the original termination reason.

Five additional worlds extended the observation to six days and one simulation year. Inherited Civilisation completed five paid facility batches on the six-day meadow run. The one-year ordinary and millennial-horizon worlds had matching aggregate outcomes. [Supplementary comparisons and raw report locations](EXPERIMENTAL_CONDITIONS.md#additional-controlled-runs)
