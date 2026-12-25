// The autosave without the freeze. The world is handed to a second thread a few people at a time, with frames drawn in between, and that
// thread does the rest: writing the save, compressing it, loading it to check it, and storing it (save_worker.ts).
//
// The world stands still while it is handed over (Game.holding), so every piece is of the same tick. If anything moves it on all the same,
// a single step or another world loaded, the autosave is dropped and the older one stays. Where there is no second thread, or it dies,
// the autosave is written on the page's own thread as it always was.
import { autosaveGame, describeAutosave, autosaveInfoOf, type SaveTarget } from './save';
import { validateRulesVersion } from '../sim/rulesversion';
import { worldPieces } from './world_pieces';
import type { FromSaver, ToSaver } from './save_worker';

/** real milliseconds of handing over between two frames: about what one step costs in the towns where this takes more than a moment, so frames stay as long as they were */
export const SLICE_MS = 50;

export interface HoldTarget extends SaveTarget { holding: boolean }
export interface SaverThread {
  postMessage(m: ToSaver): void;
  terminate(): void;
  onmessage: ((e: MessageEvent<FromSaver>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
}

/** after the next frame, or soon if none is being drawn (a hidden tab) */
const afterFrame = (): Promise<void> => new Promise((resolve) => {
  let done = false;
  const go = (): void => { if (!done) { done = true; resolve(); } };
  // the timer lets the frame that was asked for be drawn before the next pieces are taken
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(go, 0));
  setTimeout(go, 200);
});

export function backgroundAutosave(start: () => SaverThread, turn: () => Promise<void> = afterFrame, clock: () => number = () => performance.now()): (game: HoldTarget) => Promise<boolean> {
  let broken = false;
  return async (game) => {
    if (game.worldFaulted || !validateRulesVersion(game.settings.rulesVersion).ok) return false;
    let thread: SaverThread | null = null;
    if (!broken) try { thread = start(); } catch { broken = true; }
    if (!thread) return autosaveGame(game);
    const saver = thread, { world } = game, { tick } = world, settings = { ...game.settings }, info = autosaveInfoOf(game);
    let lost = false;
    const answer = new Promise<FromSaver>((resolve) => {
      saver.onmessage = (e) => resolve(e.data);
      saver.onerror = () => { lost = broken = true; resolve({ refused: 'the saving thread stopped' }); };
    });
    try {
      game.holding = true;
      let from = clock(), pieces: string[] = [];
      for (const piece of worldPieces(world)) {
        pieces.push(piece);
        if (clock() - from < SLICE_MS) continue;
        saver.postMessage({ pieces });
        pieces = [];
        await turn();
        if (lost || game.worldFaulted || game.world !== world || world.tick !== tick) return false;
        from = clock();
      }
      saver.postMessage({ pieces });
      game.holding = false;
      saver.postMessage({ store: settings });
      const got = await answer;
      return 'bytes' in got && describeAutosave({ ...info, bytes: got.bytes });
    } catch {
      return false;
    } finally {
      game.holding = false;
      saver.terminate();
    }
  };
}
