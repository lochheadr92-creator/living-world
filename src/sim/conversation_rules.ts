import {runsRulesVersion,RULES_382_FROM,RULES_383_FROM} from './rulesversion';
import type {World} from './types';

export const PARTS = ['topics','turns','memory','voice','reports','stories'] as const;
type Part = typeof PARTS[number];
let extended=true;
export function configureDepth(value:boolean){
  const previous=extended;
  extended=value;
  return ()=>{extended=previous;};
}
export function depthEnabled(w:World){
  return extended && w.settings.dynamics==='rich' && runsRulesVersion(w,RULES_383_FROM);
}
let enabled = new Set<Part>(PARTS);
export function configureChat(parts: readonly Part[]) {
  const before = enabled;
  enabled = new Set(parts);
  return () => { enabled = before; };
}
export function talks(w: World, part: Part) {
  return enabled.has(part) && w.settings.dynamics === 'rich' && runsRulesVersion(w,RULES_382_FROM);
}
