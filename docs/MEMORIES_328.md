# Emotional memories · rules 328

Stage Two of the emotional development plan ([Gate A report](EMOTIONAL_DEVELOPMENT_GATE_A.md), [rules 327](PREFERENCES_327.md)).
Built in the working tree on `main` `ec615344`, uncommitted. Lab arm `rich-no-328`.

## What it does

- A memory forms only from one of the person's own appraisal records (`rules_327.ts`), taken once by the memory consumer
  (`p.taste.credited.mem`, 32 ids): an outcome of strength 5 or more either way, a first finish, a first-made object, a building
  finished, a wolf killed, an injury, a hunt. A loss, a birth, a wedding, a reunion, a rescue and a narrow escape from danger
  become area-less appraisal records that are remembered but never touch a preference.
- Each memory keeps its place (a 4-tile cell), the person it was with when the person's own record names them (an id in the
  thought, their conversation, their activity's person target), its significance (0 to 100), and the appraisal id. It copies
  nothing from grief, grievance, relation or object records. A repeat with the same cause, person and place merges.
- At most 16. Eviction is deterministic: lowest of significance halved every 10 days plus 2 per recall goes first, memories of
  80 or more are protected while any other remains, the older id loses a tie.
- Recall happens only on an event: starting an activity in the memory's area at its place, or the person it is about newly
  coming into sight (checked after `perceive`, only for people holding such memories). One memory per event, one recall per
  memory a day. A warm memory lifts mood through the existing `lift` under the 326 ceilings (`lift:bond:memory` or
  `lift:fun:memory`), a sore one is a small `memory:sore` thought. Each recall is smaller than the last. Recall runs inside
  `withoutAppraisal()`, so it never forms a memory or moves a preference.
- Social approach: warm memories of a person raise approaching them, sore ones lower it, by at most 3, after every hard filter
  and under the rules 327 guards (nothing pressing, no danger, the best option not serving a bodily need). A sore memory never
  lowers an apology or a mediation.
- Held back by decision: no leisure destination is chosen from memory. Hearsay (`p.heard`) is not turned into memories; it
  already informs trust and willingness and stays the one store of told stories.
- Inspector: up to five "Meaningful memory" lines, each naming its appraisal id and the person.
- `p.memories` is absent below 328, in authored worlds and with the switch thrown. Throwing `rich-no-327` also stops new
  memories, because they come from its appraisal records.

## Evidence

VERIFIED in this session unless marked.

- `tests/rules_328.test.ts`, 14 tests: formation and threshold, area-less loss, once per consumer, merge, personality (the
  sociable remember company the reserved let pass), bound and deterministic eviction with protection, version, switch and
  rules 327 dependence, recall on activity start with cooldown and fading and no new record, recall on sight, bounded social
  pull with ids, guards, peacemaking exemption, explanation ids, save, load and validation, replay and continuation of an
  ordinary 328 world with conservation, and no memories in a 327 world. Rules 327 tests (23) and the 326 and 327 pins pass.
  `tsc` clean.
- Rules 327 control worlds are hash-identical before and after the rules 328 code.
- 12-day matched check, 3 seeds × control and 4 nudges, 327 and 328 in one batch (`C:\dev\lw_labs\stage2-20261219\r2`):
  every limit passes in every world (travel, discretionary time, critical needs against the accepted 327 head, population,
  deaths, save size at most 1.03x, runtime). People with memories: 31 to 35 of 32 to 38, 7 to 8 memories each. Recalls by
  day 12: 263 to 331 per world.
- Memory echoes contributed 0.10 to 0.16 points of fun and 0.03 to 0.09 of bond per waking tick in the earlier measurement.
  **VERIFIED correction, 19 December 2026.** A fresh paired run against 326 matched all 360 retained daily
  hashes at 326 and 328. The earlier zero-clipping claim was incorrect. In river at 328 the harvest pride
  thought contributed 0.04414 raw and 0.04352 effective points per waking tick, a loss of 1.40 percent.
  **UNKNOWN** how much of that difference arose from memory. Comparing the two diverged worlds cannot
  establish displacement. Per-source figures for all five draws are in
  `C:/dev/lw_labs/codex-20261219-1056/pair328/328-12-5-accounting.json`.
  Paired runtime ratios against 326 were 1.057, 0.980 and 1.010 in meadow, river and forest.
  Save ratios were 1.098, 1.015 and 1.038. Critical exposure still uses Ryan's 327 reference.
- Repetition: 81 people over 60% of discretionary starts in one area, all existing specialists. Dysfunctional repetition 0.
- Natural chains (memory formed from an appraisal, a later choice changed by it among the same legal candidates, the choice
  executed): Hal (meadow), twice toward a household member he remembers sharing a meal with (#6); Abel (meadow), toward Hal
  after "Hal is back" (#7); Jonas (meadow), twice away from someone he holds a sore memory of; Tomas and Nico (forest). That is
  more than three chains across two worlds on different people, so repeated natural activation is claimed. It is rare: 0 to
  1.2 changed and executed choices per run over 12 days (river had none). The effect of memories on behaviour is small.
- Ordinary design fix during the check: Nico's sore memory had lowered an apology. Sore memories now never lower an apology
  or a mediation; the batch was re-run and still passes.

