import type { World } from './types';

/** Stock has left this store. A refused load is still in its carrier's pack. */
export function reconcileRemovedStore(w: World, buildingId: number): void {
  for (const [id, r] of w.reservations) {
    if (r.kind === 'store' && r.target === buildingId) w.reservations.delete(id);
  }
  for (const note of w.overflows ?? []) {
    if (note.from === buildingId) {
      note.removedStore = buildingId;
      delete note.from;
    }
  }
}
