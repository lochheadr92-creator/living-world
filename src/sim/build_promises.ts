import { RULES_384_FROM, runsRulesVersion } from './rulesversion';
import { fractionAvailable, knownConstructionWork } from './construction_finish';
import { siteAllocation } from './reserved_goods';
import { mandate } from './civic_decision';
import type { CivicProject, Participation } from './townships';
import type { Belief, ItemKind, Person, World } from './types';

export const MANDATE_LOST = 'no longer authorised to work for this organiser';
let enabled = true;
export function configureBuildPromises(value: boolean) {
  const before = enabled;
  enabled = value;
  return () => { enabled = before; };
}
export function buildPromises(w: World): boolean {
  return enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_384_FROM);
}

// Judge the public vote including this answer. A first supporter can unlock work,
// and switching sides can leave the vote tied. Never mutate the real roll here.
export function wouldAuthorise(w: World, project: CivicProject, helper: Person, candidate: number): boolean {
  const vote: Participation = { personId: helper.id, supports: candidate, status: 'supporting',
    requestId: 0, since: w.tick, reason: '', work: 0, materials: {} };
  const participants = project.participants.filter(m => m.personId !== helper.id).concat(vote);
  return mandate(w, { ...project, participants }) === candidate;
}

export function needsSupply(w: World, site: Belief): boolean {
  return !knownConstructionWork(w, site.progress ?? 0, fractionAvailable(site));
}

// A blocked site needs an actual route to a contribution. Knowing a recipe
// alone is insufficient to promise a delivery before a deadline.
export function canContribute(w: World, p: Person, site: Belief,
  canFetch: (w: World, p: Person, item: ItemKind) => boolean): boolean {
  if (!needsSupply(w, site)) return true;
  return (Object.keys(site.need ?? {}) as ItemKind[]).some(item =>
    (site.need?.[item] ?? 0) > 0 && (siteCargo(w, p, site.id, item, p.inv[item] ?? 0) > 0 || canFetch(w, p, item)));
}

// The same limit applies when selecting a load and again after the walk.
export function siteCargo(w: World, p: Person, id: number, item: ItemKind, limit: number): number {
  if (!limit || !buildPromises(w) || !p.commitments.length) return limit;
  const { pool, promisedHere } = siteAllocation(p, id, item);
  return Math.min(limit, pool + promisedHere);
}
