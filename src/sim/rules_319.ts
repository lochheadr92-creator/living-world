// Rules 319: evening, the fire, and the lean-to. Three parts, one switch each, all rich-only and all at rules 319
// or later (src/sim/rulesversion.ts RULES_319_FROM). Nothing new is saved and no random number is drawn here.
// A world below 319, an authored world, and a part thrown keep the old scores, the old fuel errand and the old
// standing place.
//
//   dusk    an adult or an elder, while the day is in the dusk window and the light matches that window of the
//           existing curve, scores a long outdoor job a little lower and feeding the fire, shelter and close
//           company a little higher (decision.ts rankOptions).
//   fetch   a known fire that wants fuel, and a pack with no spare wood or offcuts, offers one short fetch.
//           Offcuts from a pile or a store they may take come first. Otherwise one new log from a known tree.
//           Wood in a store or on a site is not that fetch, and wood a plan has spoken for stays in the pack.
//   stand   sleep or warmth under a lean-to is stood on the lean-to tile, the same tile occupancy already counts.
//           A full lean-to (three) or a full fire (four sitters) says why it was passed over.
//
// The lab arms are `rich-no-319` (all three off, equal to rules 318) and `rich-no-319-<part>` (one part off).
import { beliefsOf, beliefsOfKinds } from './belief_reads';
import { isHomeType, SUNSET } from './constants';
import { invRoom } from './economy';
import { dayFraction, lightAt } from './environment';
import { isRich } from './mood';
import { mayTakeKnownPile } from './pile_access';
import { stageOf } from './people';
import { RULES_319_FROM, runsRulesVersion } from './rulesversion';
import type { Option } from './optutil';
import type { Belief, Person, World } from './types';
import { hyp } from './util';

export const RULES_319_PARTS = ['dusk', 'fetch', 'stand'] as const;
export type Rules319Part = (typeof RULES_319_PARTS)[number];

const on: Record<Rules319Part, boolean> = { dusk: true, fetch: true, stand: true };
export const rules319PartOn = (part: Rules319Part): boolean => on[part];
export function setRules319(enabled: boolean, part?: Rules319Part): void {
  if (part) on[part] = enabled;
  else for (const k of RULES_319_PARTS) on[k] = enabled;
}

/** Rich, at rules 319 or later, and the part not thrown. */
export const has319 = (w: World, part: Rules319Part): boolean => on[part] && isRich(w) && runsRulesVersion(w, RULES_319_FROM);

/** The dusk window phaseName already uses, read from the same sunset constants. */
const DUSK_LO = SUNSET - 0.03;
const DUSK_HI = SUNSET + 0.07;
/** A long outdoor job loses this much at dusk. */
export const DUSK_AWAY_PULL = -6;
/** Feeding the fire, shelter and close company gain this much at dusk. */
export const DUSK_STAY_PULL = 5;
/** Walk cost, in the option's own scope estimate, past which outdoor work counts as far. */
export const DISTANT_WALK = 48;
/** Believed distance, in tiles, past which outdoor work counts as far. */
export const DISTANT_HYP = 16;
/** Believed distance within which company counts as close. */
export const CLOSE_HYP = 8;

export const DUSK_AWAY = 'dusk, and that work is a long way off';
export const DUSK_FIRE = 'dusk, and the fire wants feeding';
export const DUSK_SHELTER = 'dusk, and shelter is the place to be';
export const DUSK_COMPANY = 'dusk, and someone close is company';
export const LOW_FIRE_REASON = 'the fire we know is getting low';
export const LEAN_TO_FULL = 'the lean-to already has three people under it';
export const FIRE_FULL = 'the fire already has four people sitting';

const OUTDOOR = new Set(['gather', 'hunt', 'explore', 'haul', 'till', 'plant', 'tend', 'harvest', 'tree_work']);

/**
 * True when this world is in the dusk the light curve already draws: the day fraction is in
 * [SUNSET-0.03, SUNSET+0.07) and world.light sits in the band lightAt takes across that window.
 * Dawn can share the brightness. It is not this window. A dusk fraction with noon light is not dusk.
 */
export function isDusk(world: World): boolean {
  if (!has319(world, 'dusk')) return false;
  const frac = dayFraction(world.tick);
  if (frac < DUSK_LO || frac >= DUSK_HI) return false;
  const bright = lightAt(DUSK_LO);
  const dim = lightAt(DUSK_HI - 1e-4);
  const low = Math.min(bright, dim);
  const high = Math.max(bright, dim);
  return world.light >= low - 1e-3 && world.light <= high + 1e-3;
}

function grown(world: World, p: Person): boolean {
  const s = stageOf(world, p);
  return s === 'adult' || s === 'elder';
}

function farOutdoor(p: Person, o: Option): boolean {
  if (!OUTDOOR.has(o.kind)) return false;
  if ((o.scopeEstimate?.walk ?? 0) >= DISTANT_WALK) return true;
  const b = p.beliefs[o.targetId];
  return !!b && hyp(b.x - p.x, b.y - p.y) >= DISTANT_HYP;
}

function closeCompany(p: Person, o: Option): boolean {
  if (o.kind !== 'converse' && o.kind !== 'socialize') return false;
  const b = p.beliefs[o.targetId];
  return !!b && hyp(b.x - p.x, b.y - p.y) <= CLOSE_HYP;
}

function sheltering(o: Option): boolean {
  if (o.kind === 'sleep') return true;
  if (o.kind !== 'rest' && o.kind !== 'warm') return false;
  return o.need === 'warmth' || o.tag === 'warmth';
}

/**
 * The dusk pull for one option. 0 for a child or a youth, off dusk, below 319, authored, or with the part thrown.
 * Sets duskReason when it applies. No draw.
 */
export function duskPull(world: World, p: Person, o: Option): number {
  if (!isDusk(world) || !grown(world, p)) return 0;
  if (farOutdoor(p, o)) { o.duskReason = DUSK_AWAY; return DUSK_AWAY_PULL; }
  if (o.kind === 'fuel_fire' || o.key.startsWith('fetch-fuel:')) { o.duskReason = DUSK_FIRE; return DUSK_STAY_PULL; }
  if (sheltering(o)) { o.duskReason = DUSK_SHELTER; return DUSK_STAY_PULL; }
  if (o.key === 'evening:fire') { o.duskReason = DUSK_COMPANY; return DUSK_STAY_PULL; }
  if (closeCompany(p, o)) { o.duskReason = DUSK_COMPANY; return DUSK_STAY_PULL; }
  return 0;
}

export interface LowFireFetch {
  belief: Belief;
  item: 'offcuts' | 'wood';
  amount: number;
  kind: 'withdraw' | 'gather';
}

function nearer(p: Person, a: Belief | null, b: Belief): Belief {
  if (!a) return b;
  return hyp(b.x - p.x, b.y - p.y) < hyp(a.x - p.x, a.y - p.y) ? b : a;
}

/**
 * Where an empty pack can get a little fuel for a fire it already knows. Offcuts first, from a pile they may
 * take or from their own home or a storehouse. Otherwise one new log from a known tree. Never a store's wood
 * and never a site's wood: that timber stays for the building it was kept for. Null when nothing legal is known.
 */
export function lowFireFetch(world: World, p: Person): LowFireFetch | null {
  if (!has319(world, 'fetch')) return null;
  let off: Belief | null = null;
  for (const b of beliefsOfKinds(p, ['building', 'pile'])) {
    if ((b.items?.offcuts ?? 0) < 1) continue;
    const pile = b.kind === 'pile' && mayTakeKnownPile(p, b);
    const held = b.kind === 'building' && (b.btype === 'storehouse' || (b.hh === p.hhId && isHomeType(b.btype)));
    if (pile || held) off = nearer(p, off, b);
  }
  if (off) {
    const amount = Math.min(2, off.items?.offcuts ?? 0, invRoom(world, p, 'offcuts'));
    if (amount >= 1) return { belief: off, item: 'offcuts', amount, kind: 'withdraw' };
  }
  let tree: Belief | null = null;
  for (const b of beliefsOf(p, 'tree')) {
    if (b.amount >= 1) tree = nearer(p, tree, b);
  }
  if (!tree || invRoom(world, p, 'wood') < 1) return null;
  return { belief: tree, item: 'wood', amount: 1, kind: 'gather' };
}

/** Nothing in this file adds saved state. */
export function validateRules319(_world: World): void {
  // kept for symmetry with the other rules modules; rules 319 saves nothing new
}
