// Rules 370: people call across before walking over to somebody.
//
// Until now somebody crossed the ground to a neighbour and learned only at arm's length that they were too busy to stop, or already
// talking. Now they raise a hand and call once the other is in sight and within calling distance, and the answer comes back at once: the
// very answer they would have had on arrival (social.ts acceptsTalk), given before the walk and not after it.
//
//   a nod      they walk over, and the nod stands until they get there: the one who nodded is not asked to decide again. Somebody
//              passing close by waits for them.
//   a shake    they stay where they are and may ask somebody else. The same person can be tried again after the time a refusal has
//              always taken.
//
// A warning is never called off, and neither is somebody who can be seen to be starving or parched: they go over anyway and ask again.
// The nod is an ordinary short note of the one who gave it (`cooldowns`), saved with them like any other.
import { runsRulesVersion } from './rulesversion';
import type { Person, World } from './types';

let enabled = true;
/** Lab switch (never saved or hashed): `rich-no-call-across`. */
export const callAcrossOn = (): boolean => enabled;
export function setCallAcross(on: boolean): void { enabled = on; }
export const hasCallAcross = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, 370);

/** Within sight (nine tiles) and near enough to be heard. */
export const CALL_REACH = 8;
/** Nearer than this they simply speak. */
export const CALL_FROM = 3;
/** Somebody walking past waits only for one who is this near. */
export const WAIT_REACH = 4;
const NOD = 'nod:';

export const nodded = (w: World, to: Person, from: Person): boolean => hasCallAcross(w) && (from.cooldowns[NOD + to.id] ?? 0) > w.tick;
export function nod(w: World, to: Person, from: Person, ticks: number): void { from.cooldowns[NOD + to.id] = w.tick + ticks; }
export function clearNod(to: Person, from: Person): void { delete from.cooldowns[NOD + to.id]; }
/** Plainly starving or parched: social.ts already makes their asks hard to put off at this mark. */
export const plainlyInNeed = (p: Person): boolean => p.needs.hunger < 38 || p.needs.thirst < 38;
