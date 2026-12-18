# Handoff, 19 December 2026: sound mixer (presentation only)

Repo `C:\dev\Claude Experiment\living-world-integrate`, branch `main`, base HEAD `b825ae86` (Scenery 3). Ryan asked for an adjustable
sound mixer so the watcher can set voices, background, ambient and the other sounds separately ("start it now", 19 December 2026).
Not committed and not pushed at the time of writing; Ryan decides the commit.

## What changed

- New `src/audio/mixer.ts`: the seven levels (all sound, nature, village voices, children, farm animals, work, fire), defaults at
  full, cleaning of stored values, and the squared slider-to-gain curve. No simulation imports, because `prefs.ts` uses it.
- `src/audio/soundscape.ts`: one gain per slider between the buses and the master; work, fire, fireside talk and children leave the
  farm bus for their own slider; `setMixer`, `mixer`, `trimTargets`; a recording at 0 is not fetched.
- `src/app/prefs.ts`: `Prefs.mixer`, loaded field by field.
- New `src/ui/mixer_panel.ts` and the sliders button in `src/ui/topbar.ts`; styles at the end of `src/styles.css`.
- Tests: new `tests/soundscape_mixer.test.ts` (12); `tests/prefs_validation.test.ts` expects the new field.
- Docs: `docs/AUDIO_ASSETS.md`, section "Sound mixer". Browser check `scripts/browser/sound_mixer_check.mjs`, evidence
  `viewer_evidence/sound-mixer-20261219/`.
- Existing modules touched, and why: `soundscape.ts` (the gain graph is where levels apply), `prefs.ts` (levels are kept with the other
  listener preferences), `topbar.ts` (the mixer opens beside the speaker button), `styles.css` (the panel), the prefs test (new field).
- Nothing under `src/sim` changed. Rules 323 and save format 5 are unchanged.

## Verified on TheWeapon, 19 December 2026

- `npx tsc --noEmit` exit 0. `npm run build` exit 0 (the known large chunk warning only).
- Focused: 7 files, 53 tests passed (the mixer, the three soundscape files, prefs validation, spectator UI, variety stage 1).
- `npm run test:quick`: 468 files, 4,197 tests passed, 160 s.
- `scripts/browser/sound_mixer_check.mjs` against `npx vite` in headless Chrome: 17 of 17 checks passed (open, sound-off note,
  arrow keys change the level and save it without moving the map, Esc closes and returns focus without changing the selection,
  sound on reaches the target gain, a reload keeps the level, a press outside closes, the panel fits a 390 x 844 screen).
  Screenshots looked at.

Not verified: the full `npm test`, the Android build, and listening on real speakers. Ryan has not heard it yet.

## Open

- `PRODUCT_VISION.md` line 19 says the brief authorises no new controls, and loop OD-03 (new observation controls) is open. This is a
  listener volume setting, asked for directly by Ryan, not a simulation control. Ryan to confirm that reading or say otherwise.
- "Voices" was read as the village voices (the murmur beds and talk round a fire). There is no spoken dialogue audio in the game.
