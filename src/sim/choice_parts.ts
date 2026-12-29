import type { World } from './types';
import { runsRulesVersion } from './rulesversion';

export const parts = ['selection', 'boredom', 'experience'] as const;
type Part = typeof parts[number];
let removed: readonly Part[] = [];
export function removeChoices(off: readonly Part[]) {
  const previous = removed;
  removed = [...previous, ...off];
  return () => { removed = previous; };
}
export function choices(w: World, part: Part): boolean {
  return w.settings.dynamics === 'rich' && runsRulesVersion(w, 378) && !removed.includes(part);
}
