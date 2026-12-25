// The second thread of an autosave (background_save.ts): it takes the world in pieces, writes the ordinary save, checks that it reads back
// and loads, and stores it. One of these lives for one autosave.
import { storeAutosave } from './save';
import { worldFromPieces } from './world_pieces';
import type { Settings } from '../sim/types';

export type ToSaver = { pieces: string[] } | { store: Settings };
export type FromSaver = { bytes: number } | { refused: string };

const scope = globalThis as unknown as { onmessage: ((e: MessageEvent<ToSaver>) => void) | null; postMessage(m: FromSaver): void };
let pieces: string[] = [];
scope.onmessage = (e) => {
  const m = e.data;
  if ('pieces' in m) {
    for (const p of m.pieces) pieces.push(p);
    return;
  }
  const world = worldFromPieces(pieces);
  pieces = [];
  storeAutosave(world, m.store).then(
    (bytes) => scope.postMessage({ bytes }),
    (err) => scope.postMessage({ refused: err instanceof Error ? err.message : String(err) }),
  );
};
