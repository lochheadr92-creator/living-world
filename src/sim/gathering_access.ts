import { presentAt } from './market_contact';
import { RULES_343_FROM, runsRulesVersion } from './rulesversion';
import type { Occasion, Person, World } from './types';

let enabled = true;
export const gatheringAccessOn = () => enabled;
export function setGatheringAccess(on: boolean): void { enabled = on; }
export const hasGatheringAccess = (world: World) =>
  enabled && world.settings.dynamics === 'rich' && runsRulesVersion(world, RULES_343_FROM);

/** Physical access can be lost after an offered journey or an earlier admission. */
export function attendanceAccessFailure(world: World, p: Person, o: Occasion): string | null {
  if (!hasGatheringAccess(world)) return null;
  const place = world.byId.get(o.placeId);
  if (!place || place.ent !== 'building' || place.condition <= 0) return 'the gathering place is gone';
  if (o.status === 'gathering' && world.tick < o.until && !presentAt(world, p, o)) return 'I am no longer at the gathering';
  return null;
}
