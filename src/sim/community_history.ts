import { RULES_345_FROM, runsRulesVersion } from './rulesversion';
import type { World } from './types';

let enabled = true;
export const communityHistoryOn = () => enabled;
export function setCommunityHistory(on: boolean): void { enabled = on; }
/** A save can carry a receipt even while the lab has disabled the writer. */
export const carriesCommunityHistory = (w: World) =>
  w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_345_FROM);
export const hasCommunityHistory = (w: World) => enabled && carriesCommunityHistory(w);
