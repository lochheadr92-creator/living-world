import { RULES_340_FROM, runsRulesVersion } from './rulesversion';
import type { Building, World } from './types';

let enabled = true;
export const homeProtectionOn = () => enabled;
export function setHomeProtection(value: boolean): void { enabled = value; }
export const hasHomeProtection = (w: World) =>
  enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_340_FROM);

/** Only for an occupied, standing home. Walls still shelter people as the roof deteriorates. */
export function homeProtection(room: Pick<Building, 'type' | 'condition'>) {
  const cover = 0.75 + 0.25 * Math.min(1, room.condition / 30);
  return { bonus: (room.type === 'house' ? 16 : 12) * cover, cover, kind: 'hut' as const };
}
