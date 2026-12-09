// Rules 318: a world that answers. Five small parts, one switch each, all rich-only and all at rules 318 or later
// (src/sim/rulesversion.ts RULES_318_FROM). Everything below reads state that already exists and is already saved:
// world.deceased, the relations, the walk-wear grid world.wear, the remembered food of a household. Nothing new is
// saved, no second grid is laid down, and no random number is drawn anywhere in this file, so a world below 318, an
// authored world, and a 318 world with the switches thrown are unchanged to the last digit.
//
//   wolves    a wolf bite within the last day makes the pack bolder: the chance a wolf goes for somebody rises, read
//             from world.deceased (deathCause 'wolf attack'), no draw and no new saved field (hardship.ts wolfNerve).
//   stores    a household whose own stockpile is thin is readier to lay out its first shared storehouse, and its
//             food gathering is worth a little more. Rules 318–321 used the demographic stock count. Rules 322
//             uses the actor's pack and dated observations or reports of their household's stores.
//   friction  an open grievance, weighted by how sore and how fresh, and a stay-away still in force, weigh on what
//             that pair does for each other: the one asked is a little less ready to answer a request from the one
//             they are sore at (social.ts willingness). A courtship refusal is not kept on its own; it counts only
//             while avoidUntil still applies. Read from the relations already saved; no draw.
//   trails    the ground a person has walked over is read for where to spend spare time: a haunt on well-worn ground
//             scores a little higher (leisure.ts trailPull). Read from world.wear only, and only for a tile inside
//             the map; ground outside the map pulls 0. No new grid, no new state.
//   reasons   a declined request keeps a short, clear reason on the request itself, and a ranked option that was
//             ruled out says why in the decision record (optutil.ts Option.blocked, types.ts Request.note).
//
// The lab arms are `rich-no-318` (all five off, equal to rules 317) and `rich-no-318-<part>` (one part off).
import { DAY } from './constants';
import { householdFoodPerHead } from './lifecycle';
import { foodUnits } from './economy';
import { householdById, membersOf } from './households';
import { isRich } from './mood';
import { RULES_318_FROM, STORE_INTEGRITY_FROM, runsRulesVersion } from './rulesversion';
import type { Ctx, Option } from './optutil';
import type { Person, World } from './types';

export const RULES_318_PARTS = ['wolves', 'stores', 'friction', 'trails', 'reasons'] as const;
export type Rules318Part = (typeof RULES_318_PARTS)[number];

const on: Record<Rules318Part, boolean> = { wolves: true, stores: true, friction: true, trails: true, reasons: true };
export const rules318PartOn = (part: Rules318Part): boolean => on[part];
export function setRules318(enabled: boolean, part?: Rules318Part): void {
  if (part) on[part] = enabled;
  else for (const k of RULES_318_PARTS) on[k] = enabled;
}

/** Rich, at rules 318 or later, and the part not thrown. The one gate every part below asks. */
export const has318 = (w: World, part: Rules318Part): boolean => on[part] && isRich(w) && runsRulesVersion(w, RULES_318_FROM);

// ───────────────────────── part 1: wolves learn from losses ─────────────────────────
/** how long a fresh wolf killing still makes the pack bolder, in ticks (one day) */
export const WOLF_LOSS_WINDOW = DAY;
/** the chance a wolf goes for somebody rises by this much, while a killing within the last day is on the record */
export const WOLF_LOSS_BOLD = 0.04;
/** how many of the recent deaths count (a rolling window keeps the list short; the rest are older than a day) */
const WOLF_LOSS_LOOKBACK = 64;

/**
 * How many people died of a wolf attack within the last day, newest first, read from the deaths the world already
 * keeps (world.deceased, saved with it). A world below 318, an authored world, and the part thrown get 0, so the
 * wolf's own chance is exactly what it was.
 */
export function recentWolfLosses(world: World): number {
  if (!has318(world, 'wolves')) return 0;
  let n = 0;
  const d = world.deceased;
  for (let i = d.length - 1; i >= 0 && n < WOLF_LOSS_LOOKBACK; i--) {
    const e = d[i];
    if (world.tick - e.tick > WOLF_LOSS_WINDOW) break; // the list is in tick order, so nothing older is found after this
    if (e.cause === 'wolf attack') n++;
  }
  return n;
}

/**
 * The boldness a fresh loss adds to a wolf's chance of going for somebody. Bounded: one killing is worth the full
 * 0.04, and the chance never rises past 0.12 a day or 0.4 a night however many died. Read by hardship.ts wolfNerve.
 */
export function wolfLossBoldness(world: World): number {
  const n = recentWolfLosses(world);
  if (n <= 0) return 0;
  return Math.min(WOLF_LOSS_BOLD * n, WOLF_LOSS_BOLD * 3);
}

// ───────────────────────── part 2: household / stockpile pressure ─────────────────────────
/** what a household's own remembered food is worth per head before it counts as thin (the conception gate's own figure) */
export const THIN_FOOD_PER_HEAD = 3;
/** the flat utility a food gathering of a thin household gains */
export const THIN_STORE_PULL = 4;
/** the flat utility a first-storehouse layout of a thin household gains */
export const THIN_STORE_LAYOUT_PULL = 6;

/**
 * How thin this person's household's food is, 0..1: 0 at or above THIN_FOOD_PER_HEAD per head, 1 at none. The reading
 * uses the historical demographic figure through rules 321. From 322 only the actor's pack and remembered
 * household stores contribute. Household size is the same demographic denominator in both readings.
 */
export function thinStores(world: World, p: Person, heads?: number): number {
  let per: number;
  if (runsRulesVersion(world, STORE_INTEGRITY_FROM)) {
    let known = foodUnits(p.inv);
    for (const id of p.bykind.building ?? []) {
      const b = p.beliefs[id];
      if (b?.hh && b.hh === p.hhId && b.items) known += foodUnits(b.items);
    }
    const count = heads ?? membersOf(world, householdById(world, p.hhId)).length;
    per = known / Math.max(1, count);
  } else per = householdFoodPerHead(world, p);
  return Math.max(0, Math.min(1, 1 - per / THIN_FOOD_PER_HEAD));
}

export function thinStoreOptionKind(world: World, o: Option): 'gather' | 'lay out' | 'none' {
  if (!runsRulesVersion(world, STORE_INTEGRITY_FROM))
    return o.tag === 'food' ? 'gather' : o.key.startsWith('plan_site:') ? 'lay out' : 'none';
  if (o.kind === 'gather' && o.tag === 'food') return 'gather';
  return o.firstStorehouse ? 'lay out' : 'none';
}

/** The pull a thin household's food gathering or first storehouse layout gains. 0 below 318, authored, when thin is not thin, or kind 'none'. */
export function thinStorePull(ctx: Ctx, kind: 'gather' | 'lay out' | 'none'): number {
  const { world, p } = ctx;
  if (kind === 'none' || !has318(world, 'stores') || ctx.stage === 'child') return 0;
  const thin = thinStores(world, p, ctx.members.length);
  if (thin <= 0) return 0;
  const base = kind === 'gather' ? THIN_STORE_PULL : THIN_STORE_LAYOUT_PULL;
  return base * thin;
}

// ───────────────────────── part 3: social tension / feud carry-over ─────────────────────────
/** the willingness a sore pair loses when the one asked answers a request from the one they are sore at */
export const FRICTION_WILLINGNESS = 0.12;
/** an open grievance older than this no longer carries friction of its own (it is on the way out anyway) */
export const FRICTION_MEMORY = Math.round(DAY * 3);

/**
 * The friction this person carries against the other, 0..1: an open grievance, weighted by how sore it is and how
 * fresh, plus a half while they are still steering clear of them after a quarrel. Read from the relations already
 * saved (grievance.weight, grievance.since, avoidUntil); no draw, no new state.
 */
export function frictionBetween(world: World, B: Person, A: Person): number {
  if (!has318(world, 'friction')) return 0;
  const r = B.relations[A.id];
  if (!r) return 0;
  let f = 0;
  const g = r.grievance;
  if (g && g.weight > 0 && world.tick - g.since <= FRICTION_MEMORY) {
    const age = 1 - (world.tick - g.since) / FRICTION_MEMORY; // a fresh wound carries more than an old one
    f += Math.min(1, g.weight / 100) * age;
  }
  if (r.avoidUntil > world.tick) f += 0.5;
  return Math.min(1, f);
}

// ───────────────────────── part 5: clear rejection reason (the words) ─────────────────────────
/** the short, clear words a declined request keeps on the request itself (types.ts Request.note already holds a note) */
const REFUSAL_WORDS: Record<string, string> = {
  no_item: 'had none to spare',
  no_place: 'had nowhere to leave it',
  overdue_loan: 'the last loan is still out',
  own_need: 'too pressed by their own need',
  unwilling: 'said they could not take it on',
  disliked: 'did not care for the asker',
  committed: 'already promised elsewhere',
  enough: 'had already given enough',
  in_use: 'had the thing in use',
  making: 'was already making one',
};

/** The clear reason a decline keeps. At 318 with the part on it is the short words; otherwise the raw code, as before. */
export function refusalReason(world: World, reason: string): string {
  if (!has318(world, 'reasons')) return reason.replace('_', ' ');
  return REFUSAL_WORDS[reason] ?? reason.replace('_', ' ');
}

// ───────────────────────── validation and inspection ─────────────────────────
/** Nothing in this file adds saved state, so there is nothing to validate beyond the version gate itself. */
export function validateRules318(_world: World): void {
  // kept for symmetry with the other rules modules and for the save validator's list; rules 318 saves nothing new
}

/** What the inspector says about a person's standing in the five parts. Empty below 318 or with the part thrown. */
export function describeRules318(world: World, p: Person): string[] {
  const out: string[] = [];
  if (has318(world, 'wolves')) {
    const n = recentWolfLosses(world);
    if (n > 0) out.push(`A wolf attack within the last day makes the pack bolder (${n} ${n === 1 ? 'death' : 'deaths'} on the record).`);
  }
  if (has318(world, 'stores')) {
    const thin = thinStores(world, p);
    if (thin > 0) out.push(`The household's remembered food is thin (${Math.round(thin * 100)}% of the way to none); gathering and a first storehouse are worth a little more.`);
  }
  if (has318(world, 'friction')) {
    const sore = Object.entries(p.relations).filter(([, r]) => r.grievance && r.grievance.weight > 0).length;
    if (sore > 0) out.push(`${sore} open ${sore === 1 ? 'grievance' : 'grievances'} weigh on what ${sore === 1 ? 'it' : 'they'} do for each other.`);
  }
  if (has318(world, 'trails')) {
    const worn = wornNear(world, p.x, p.y, 3);
    if (worn > 0) out.push(`${worn} well-worn ${worn === 1 ? 'tile' : 'tiles'} within three of where they stand: spare time is drawn to the ground already walked.`);
  }
  return out;
}

/** How many tiles within `r` of (x, y) are worn past the drawing threshold (world.wear only; no new grid). */
export function wornNear(world: World, x: number, y: number, r: number): number {
  if (!has318(world, 'trails')) return 0;
  const { W, H, wear } = world;
  const cx = Math.floor(x), cy = Math.floor(y);
  let n = 0;
  for (let ty = Math.max(0, cy - r); ty <= Math.min(H - 1, cy + r); ty++) {
    for (let tx = Math.max(0, cx - r); tx <= Math.min(W - 1, cx + r); tx++) {
      if (wear[ty * W + tx] > 0.06) n++;
    }
  }
  return n;
}
