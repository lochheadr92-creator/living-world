// The wood a person has set out to fetch, or holds, for something they mean to make (own_making.ts). A leaf module, so that
// intent.ts can count it without importing the activity itself. EXPERIMENT, off unless the lab turns it on.
import type { ItemKind, Person } from './types';

let fetching = false;
export const ownFetchOn = (): boolean => fetching;
/** Lab switch, never saved or hashed. */
export function setOwnFetch(value: boolean): void { fetching = value; }

/** Units of `item` in the pack that are spoken for by a making in hand. Nothing while the switch is off. */
export function heldForMaking(p: Person, item: ItemKind): number {
  const m = p.making;
  return fetching && m && m.item === item ? Math.min(m.units, p.inv[item] ?? 0) : 0;
}
