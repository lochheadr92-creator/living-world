import { RULES_344_FROM, runsRulesVersion } from './rulesversion';
import type { World } from './types';

let enabled = true;
export const relationshipContinuityOn = () => enabled;
export function setRelationshipContinuity(on: boolean): void { enabled = on; }
export const hasRelationshipContinuity = (w: World) =>
  enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_344_FROM);
