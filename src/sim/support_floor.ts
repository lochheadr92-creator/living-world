/**
 * The oldest rules version the project still keeps (Ryan's decision of 20 November 2026).
 *
 * What it governs today: the continuation pins of versions below it are left out of `npm test` and run with
 * `npm run test:archive` (tests/helpers/archived_pins.ts, vite.config.ts, vitest.archive.config.ts).
 *
 * Loading: the game refuses a save below the floor and says why (app/save.ts loadGame, loadAutosave); nothing stored is
 * changed. deserializeWorld still reads such worlds for the archived pins and tools (SUPPORTED_RULES_VERSIONS is
 * unchanged). Removing the gates of the versions below the floor from src/sim is a later step, its own change.
 */
export const RULES_SUPPORT_FLOOR = 250;
