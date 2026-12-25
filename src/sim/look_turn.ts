// Rules 369: people look about them on a turn, and at once when it matters.
//
// Until now everybody looked over everything within reach every third tick: every tree, wall and heap, though none of it had moved.
// Looking was about 40% of a step in an old town. People and animals, which do move, are looked at every sixth tick now, and places
// every twelfth, in which somebody walks about a tile and a half of the nine they can see.
//
// Two things cannot wait. With a dangerous animal about, people and animals are looked at every third tick as before. And somebody
// with nothing in hand looks over everything before choosing what to do next.
//
// Nothing new is saved: the turn is worked out from the tick and the person's number.
import { PERCEIVE_EVERY } from './constants';
import { runsRulesVersion } from './rulesversion';
import type { Person, World } from './types';
import { isThreat } from './wildlife';

let enabled = true;
/** Lab switch (never saved or hashed): `rich-no-look-turn`. */
export const lookTurnOn = (): boolean => enabled;
export function setLookTurn(on: boolean): void { enabled = on; }
export const hasLookTurn = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, 369);

/** in looks of PERCEIVE_EVERY ticks: every other one for people and animals, every fourth for places as well */
const PEOPLE = 2, PLACES = 4;
/** further than anyone sees (constants.ts sense radius 9), so the closer watch begins before the animal comes into sight */
export const WATCH = 14;

function threatAbout(w: World, p: Person): boolean {
  if (p.indoors) return false;
  for (const a of w.animals) if (Math.abs(a.x - p.x) < WATCH && Math.abs(a.y - p.y) < WATCH && isThreat(w, a)) return true;
  return false;
}

export type LookNow = 'all' | 'people' | null;

/** What this person looks at on this tick. */
export function lookNow(w: World, p: Person): LookNow {
  const at = w.tick + p.id, third = at % PERCEIVE_EVERY === 0;
  if (!hasLookTurn(w)) return third ? 'all' : null;
  if (!p.activity && w.tick - p.lastPercept.tick >= PERCEIVE_EVERY) return 'all';
  if (!third) return null;
  // the number again, so that neighbours in number do not all take the same turn
  const turn = at / PERCEIVE_EVERY + p.id;
  if (turn % PLACES === 0) return 'all';
  return turn % PEOPLE === 0 || threatAbout(w, p) ? 'people' : null;
}
