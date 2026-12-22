import { isHomeType } from './constants';
import { availableForProject } from './reserved_goods';
import { RULES_348_FROM, runsRulesVersion } from './rulesversion';
import type { Activity, Intention, ItemKind, Person, Site, World } from './types';

let enabled = true;
export const shelterLoadOn = () => enabled;
export function setShelterLoad(on: boolean): void { enabled = on; }
const supported = (w: World) => w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_348_FROM);
export const hasShelterLoad = (w: World) => enabled && supported(w);

export function homeProject(p: Person, site: number): Intention | undefined {
  return p.intentions.find(i => i.status === 'active' && i.kind === 'shelter' && i.aboutId === site);
}

/** Own allocated share plus surplus. An explicit haul to this very site can also use its own promise. */
export function homeCargo(w: World, p: Person, plan: Intention, item: ItemKind): number {
  const available = availableForProject(w, p, plan, item);
  let pool = p.inv[item] ?? 0, promisedHere = 0;
  for (const c of p.commitments) {
    if (c.status !== 'active' || c.item !== item || (c.kind !== 'deliver' && c.kind !== 'haul')) continue;
    const units = Math.min(pool, Math.max(0, c.amount - (c.delivered ?? 0)));
    pool -= units;
    if (c.kind === 'haul' && c.siteId === plan.aboutId) promisedHere += units;
  }
  return available + promisedHere;
}

/** The work happens at the site, after the walk. A cancelled plan cannot spend its old allocation. */
export function homeLoadRefusal(w: World, p: Person, a: Activity, site: Site): string | undefined {
  if (a.data.shelterLoad === undefined || !hasShelterLoad(w)) return;
  if (!p.hhId || site.hhId !== p.hhId || !isHomeType(site.type)) return 'this is no longer my household’s home site';
  if (homeProject(p, site.id)?.id !== a.data.shelterLoad) return 'I am no longer bringing these materials for my home';
}

export function validateShelterLoads(w: World): void {
  for (const p of w.persons) for (const a of [p.activity, p.suspended]) {
    const id = a?.data.shelterLoad;
    if (id !== undefined && (!supported(w) || a!.kind !== 'haul' || a!.targetType !== 'site'
        || !Number.isSafeInteger(id) || id <= 0))
      throw new Error('invalid save: shelter load');
  }
}
