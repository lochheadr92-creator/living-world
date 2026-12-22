import { DAY } from './constants';
import { livestockMaterials } from './livestock';
import { makeCtx, type Ctx } from './optutil';
import { RULES_356_FROM, runsRulesVersion } from './rulesversion';
import { taskLearningOn } from './task_experience';
import type { Person, World } from './types';

let enabled = true;
export const winterPickupOn = () => enabled;
export function setWinterPickup(on: boolean): void { enabled = on; }

/** Keep known animal supplies and give the last collection from this home
 * a chance to be used before counting the same kind of fuel as surplus. */
export function stillForUse(w: World, p: Person, home: number, k: 'wood' | 'offcuts', ctx?: Ctx): boolean {
  if (!enabled || w.settings.dynamics !== 'rich' || !runsRulesVersion(w, RULES_356_FROM)) return false;
  // The same known sheep and binding supply drive collection. Taking out
  // a second material en route cannot make the first one spare.
  if (k === 'wood') {
    const wanted = livestockMaterials(ctx ?? makeCtx(w, p, false)).wood;
    if (wanted && (p.inv.wood ?? 0) <= wanted) return true;
  }
  if (!taskLearningOn()) return false;
  const s = p.taskExperience?.successes.at(-1);
  if (s?.kind !== 'withdraw' || s.target !== home || s.tick > w.tick || w.tick - s.tick >= DAY) return false;
  // A low-fire fetch withdraws offcuts. The corresponding wood job cuts a tree.
  return s.key === `collect:${home}:${k}` || s.key === `hearth_supply:${home}:${k}`
    || (k === 'offcuts' && s.key.startsWith('fetch-fuel:'));
}
