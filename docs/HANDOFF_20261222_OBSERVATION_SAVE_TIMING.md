# Animal observations, saves and step timing

22 December 2026 · Local `main` at `ec615344`, working Rules 358.
[Previous reassessment](HANDOFF_20261221_REASSESSMENT.md) ·
[Report and evidence](OBSERVATION_SAVE_TIMING.md) · [Repeat procedure](STEP_TIMING.md)

The live controller now distinguishes animals using the person's own
records. Observation 20 and protocols 43–46 preserve older transcripts
through their recorded versions. The misleading wolf label was in the
controller packet. No autonomous hunting rule changed.

Manual saves and autosaves now use format 6. The reader accepts 3–6.
Keep default format 4 for immutable comparisons. All 240 storage checks
preserved both older encodings and reduced bytes. All 24 continued worlds
matched. In Chrome the three day-36 settlements loaded the old save,
recovered both new slots after reload and continued identically. Historical
invalid files remain invalid. Live rules still skip the private 332–339.

180 timed runs reproduced archived histories. The study used the median
of three paired ratios, with five draws per version per wave. Timing for
331 depends on build and cutoff. The private 333–335 short runs exceeded
the cumulative time budget. Against 326, private 338–339 and live 358
exceeded both the time and reference-size budgets at day 36 in Meadow.
The 339/338 and 358/357 increments remained within both. Smaller product
saves do not change the reference comparison.

If work on runtime continues, profile the cumulative cost on those matched
histories and preserve the reference encodings. The last increment alone
does not account for the total. [Life outcomes](DEVELOPMENT_POLICY.md#life-outcomes-and-regressions)
remain evidence to investigate. The death register's handling of multiple
causes is a separate open question. No simulation rules, owner decisions
or historical continuation references changed. No commit or integration.

Production build passed. The full suite passed 5,911 tests in 664 files
using 12 workers in 1,189.54 seconds. The [Brain handoff](file:///C:/dev/brain/daily/2026-12-22-handoff-living-world-animal-observations-lossless-saves-efa7894f.md)
and [project note](file:///C:/dev/brain/projects/claude-living-world.md)
record the verified scope and remaining work.
