// Standing pair compatibility (rich worlds, rules version 32 and later). A small, deterministic term between two
// people derived from their traits, read where one decides how willing they are toward another: pairs whose natures
// fit interact a little more easily, pairs whose natures clash a little less, so social life varies by who the people
// are and not only by what has happened between them.
//
// The term is an assortative similarity over the five traits. Each trait is standardised to its generation midpoint
// (0.5) and scale (0.2) - the exact constants makeTraits uses - and the two people's z-scores are multiplied and
// averaged. For independent traits the product has mean zero, so the term redistributes willingness across pairs
// without shifting the population average. It is a pure function of the two people's traits: no RNG, no wall clock,
// no saved state, no iteration-order dependence (the trait list is fixed).
import { clamp } from './util';
import type { Person, TraitKey } from './types';

/** The generation at which pair compatibility first applies. Worlds before it keep their recorded behaviour. */
export const PAIR_COMPAT_FROM_VERSION = 32;
/** How much a pair at the extremes of compatibility ([-1, +1]) moves willingness. */
export const PAIR_COMPAT_WILLINGNESS = 0.07;
/** How much the same pair moves the chat option score (a fraction of a willingness-sized effect; chat is more sensitive). */
export const PAIR_COMPAT_CHAT = 0.5;

const TRAITS: TraitKey[] = ['generosity', 'sociability', 'caution', 'diligence', 'curiosity'];
const TRAIT_CENTER = 0.5;
const TRAIT_SCALE = 0.2;
const PAIR_COMPAT_CLAMP = 1;

let pairCompatEnabled = true;
export const pairCompatOn = (): boolean => pairCompatEnabled;
export function setPairCompat(on: boolean): void { pairCompatEnabled = on; }

/** Signed, symmetric, zero-mean compatibility in [-1, +1]. Pure function of the two people's traits. */
export function pairCompat(a: Person, b: Person): number {
  let s = 0;
  for (const k of TRAITS) {
    const x = (a.traits[k] - TRAIT_CENTER) / TRAIT_SCALE;
    const y = (b.traits[k] - TRAIT_CENTER) / TRAIT_SCALE;
    s += x * y;
  }
  return clamp(s / TRAITS.length, -PAIR_COMPAT_CLAMP, PAIR_COMPAT_CLAMP);
}
