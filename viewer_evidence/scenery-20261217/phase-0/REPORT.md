# Scenery Phase 0 evidence, 17 December 2026

Command: `node scripts/browser/scenery_check.mjs http://127.0.0.1:5273/ phase-0 full`, headless Chrome on TheWeapon, dev server already running. Code at HEAD cf60559f plus the new check script and docs, with no drawing change.

- Captures: 16 JPEGs (two seeds, day and night, camp at three zooms, one home at close zoom). The pictures were saved but not looked at in this session, so no visual claim is made about them.
- Frame cost: Large profile (160x160, 100 founders), paused, median of three 2 s samples with the flags "on" and "off" alternated. Flags do not exist yet, so the on and off gap is the noise floor. Table in `docs/HANDOFF_20261217_SCENERY.md`, raw numbers in `results.json`.
- Drawn versus never drawn: both seeds identical for hash, save, continued hash and continued save after a save and load.
- Not measured: GPU time, Android, a real window. Far zoom noise (up to 3.8 ms on 75 ms) is about the size of the 5 percent budget.
