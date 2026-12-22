import { DAY, isSolidHome } from './constants';
import { RULES_347_FROM, runsRulesVersion } from './rulesversion';
import type { Activity, Belief, Building, Person, World } from './types';

let enabled = true;
export const homeMaintenanceOn = () => enabled;
export function setHomeMaintenance(on: boolean): void { enabled = on; }
const supported = (w: World) => w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_347_FROM);
export const hasHomeMaintenance = (w: World) => enabled && supported(w);

export interface InterruptedPatch {
  home: number;
  household: number;
  tick: number;
  activity: number;
}

function noticedWear(p: Person, b: Belief | undefined): b is Belief {
  return !!b && b.kind === 'building' && b.src === 'seen' && isSolidHome(b.btype)
    && !!p.hhId && b.hh === p.hhId && (b.cond ?? 0) > 0 && b.cond! < 60;
}

/** A break in an actual job. A second pause cannot extend the first one's lifetime. */
export function pauseHomePatch(w: World, p: Person, a: Activity): void {
  if (a.kind !== 'repair' || a.cycle || a.data.commitmentId || !hasHomeMaintenance(w)) return;
  const b = p.beliefs[a.targetId];
  if (!noticedWear(p, b) || (a.data.patchHousehold && a.data.patchHousehold !== p.hhId)) return;
  a.data.patchHousehold = p.hhId;
  const memory = p.taskExperience ??= { failures: [], successes: [] };
  if (!recallsPatch(w, p, b))
    memory.patch = { home: b.id, household: p.hhId, tick: w.tick, activity: a.id };
}

export function recallsPatch(w: World, p: Person, b: Belief | undefined): boolean {
  const m = p.taskExperience?.patch;
  return !!m && m.home === b?.id && m.household === p.hhId && w.tick - m.tick < DAY
    && noticedWear(p, b) && hasHomeMaintenance(w);
}

/** Called only for a place just observed or one reached by the worker. */
export function reconsiderPatch(w: World, p: Person, b: Building): void {
  const m = p.taskExperience?.patch;
  if (m && m.home === b.id && hasHomeMaintenance(w) && (b.condition >= 60 || b.condition <= 0 ||
      m.household !== p.hhId || p.hhId !== b.hhId || !isSolidHome(b.type) || w.tick - m.tick >= DAY))
    delete p.taskExperience!.patch;
}

/** Arrival and the physical work recheck the real roof, including a change while walking. */
export function patchRefusal(w: World, p: Person, a: Activity, b: Building): string | undefined {
  if (!a.data.patchHousehold || !hasHomeMaintenance(w)) return;
  if (a.data.patchHousehold !== p.hhId || p.hhId !== b.hhId || !isSolidHome(b.type) || b.condition <= 0)
    return 'this is no longer my home';
  if (!a.cycle && b.condition >= 60) return 'the roof has already been patched';
}

export function validatePatch(w: World, p: Person): void {
  const m = p.taskExperience?.patch;
  const id = (v: number) => Number.isSafeInteger(v) && v > 0;
  if (m !== undefined && (!supported(w) || !m || !id(m.home) || !id(m.household) || !id(m.activity)
      || !Number.isSafeInteger(m.tick) || m.tick < 0 || m.tick > w.tick))
    throw new Error('invalid save: interrupted home repair');
  for (const a of [p.activity, p.suspended]) {
    if (a?.data.patchHousehold !== undefined && (!supported(w) || a.kind !== 'repair' || !id(a.data.patchHousehold)))
      throw new Error('invalid save: resumed home repair');
  }
}
