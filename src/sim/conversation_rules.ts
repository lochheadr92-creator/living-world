import {runsRulesVersion,RULES_382_FROM} from './rulesversion';
import type {World} from './types';

export const PARTS = ['topics','turns','memory','voice','reports','stories'] as const;
type Part = typeof PARTS[number];
let enabled = new Set<Part>(PARTS);
export function configureChat(parts: readonly Part[]) {
  const before = enabled;
  enabled = new Set(parts);
  return () => { enabled = before; };
}
export function talks(w: World, part: Part) {
  return enabled.has(part) && w.settings.dynamics === 'rich' && runsRulesVersion(w,RULES_382_FROM);
}
