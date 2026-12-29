import { runsRulesVersion } from './rulesversion';
import type { Belief, World } from './types';

export const traits379 = ['curiosity','sociability','generosity','caution','diligence'] as const;
export type Trait = typeof traits379[number];
let removed = new Set<Trait>();
export function removePersonality(off: Trait[]) {
  const old = removed;
  removed = new Set([...old,...off]);
  return () => { removed = old; };
}

export const off = (trait: Trait) => removed.has(trait);
export const allOff = () => removed.size === traits379.length;

export function householdFitting(w: World, b?: Belief) {
  return b?.kind === 'site' && b.hearthSite && hasPart(w, 'hearth-help');
}

export const parts380 = ['company', 'quiet', 'sharing', 'hearth-help'] as const;
type Part = typeof parts380[number];
const disabled = new Set<Part>();
export function removePart(part: Part) {
  const already = disabled.has(part);
  disabled.add(part);
  return () => { if (!already) disabled.delete(part); };
}
export function hasPart(w: World, part: Part) {
  return w.settings.dynamics === 'rich' && runsRulesVersion(w, 380)
    && !disabled.has(part) && !off(part === 'sharing' || part === 'hearth-help' ? 'generosity' : 'sociability');
}
