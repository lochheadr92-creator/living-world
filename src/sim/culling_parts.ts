// Rules 298 (culling.ts, `docs/CULLING.md`): the switches of culling, kept apart from the rule so that knowledge.ts can read them without
// importing the option code (which imports the activities, which import knowledge.ts).
import { runsRulesVersion } from './rulesversion';
import type { World } from './types';

export const CULL_FROM = 298;

const on = { crowd: true, scarce: true, old: true, common: true };
export type CullingPart = keyof typeof on;
export const CULLING_PARTS = Object.keys(on) as CullingPart[];
export const cullingPartOn = (part: CullingPart): boolean => on[part];
export function setCulling(enabled: boolean, part?: CullingPart): void {
  if (part) on[part] = enabled;
  else for (const k of CULLING_PARTS) on[k] = enabled;
}
export const runsCulling = (w: World): boolean => w.settings.dynamics === 'rich' && runsRulesVersion(w, CULL_FROM);
export const cullingOn = (w: World, part: CullingPart): boolean => on[part] && runsCulling(w);

export type CullReason = 'crowd' | 'scarce' | 'old';
export const CULL_REASONS: readonly CullReason[] = ['crowd', 'scarce', 'old'];
/** Some reason to cull is switched on: the keeper's memory of an animal then holds when it was born and of which mother. */
export const cullsAtAll = (w: World): boolean => runsCulling(w) && CULL_REASONS.some((r) => on[r]);
