// Rules 321: a portion for the trip, a roof that starts to fail, and a promise said aloud.
// Three parts, one switch each, all rich-only and all at rules 321 or later (src/sim/rulesversion.ts
// RULES_321_FROM). Nothing new is saved and no random number is drawn. A world below 321, an authored
// world, and a part thrown keep the old departure, the old sleep, and the old silent deadline.
//
//   travel  before a haul, a layout or a gather whose place is outside home range, and only while the
//           person is still at the household home, one unclaimed portion comes out of that home. Food
//           spoken for (rules 320) is left where it is. A public storehouse is not that home. Someone
//           already far from the home does not receive the food from nowhere.
//   leak    while it is raining or storming, a building whose condition crosses the leak line wakes
//           whoever is asleep under it, well before the condition-0 collapse. They decide on shelter
//           again. The building is not destroyed and nothing is minted.
//   excuse  an active promise overridden by the helper's own starvation, by care of a hungry, cold or
//           hurt child the helper can see, or by a roof repair in a storm, is said in passing:
//           "I can't make it", within speaking range, and the promise ends as interrupted. It does not
//           wait out the deadline. A gift or a visit is not that care, and a child out of sight is not read.
//
// The lab arms are `rich-no-321` (all three off, equal to rules 320) and `rich-no-321-<part>` (one part off).
import { noteHomeUse } from './found_missing';
import { perishableOf } from './bread_feeds';
import { isHomeType, NUTRITION } from './constants';
import { foodUnits, transfer } from './economy';
import { addLog } from './events';
import { isRich } from './mood';
import { carryCap, stageOf } from './people';
import { senseRadius } from './perception';
import { DISTANT_HYP } from './rules_319';
import { has320 } from './rules_320';
import { RULES_321_FROM, runsRulesVersion } from './rulesversion';
import type { Activity, Building, Commitment, FoodKind, ItemKind, Person, World } from './types';
import { hyp } from './util';

export const RULES_321_PARTS = ['travel', 'leak', 'excuse'] as const;
export type Rules321Part = (typeof RULES_321_PARTS)[number];

const on: Record<Rules321Part, boolean> = { travel: true, leak: true, excuse: true };
export const rules321PartOn = (part: Rules321Part): boolean => on[part];
export function setRules321(enabled: boolean, part?: Rules321Part): void {
  if (part) on[part] = enabled;
  else for (const k of RULES_321_PARTS) on[k] = enabled;
}

/** Rich, at rules 321 or later, and the part not thrown. */
export const has321 = (w: World, part: Rules321Part): boolean => on[part] && isRich(w) && runsRulesVersion(w, RULES_321_FROM);

const TRIP: readonly Activity['kind'][] = ['haul', 'plan_site', 'gather'];
/** Standing at the home, not a walk away from it. Farther than this, the portion is not pulled through the air. */
const HOME_REACH = 3;
/** Condition at which rain or a storm has opened a leak, still far above the collapse at 0. */
export const LEAK_AT = 25;
export const LEAK_REASON = 'the roof above me is starting to fail';
export const TRAVEL_SPOKEN = 'The food at home is already spoken for.';
export const travelTook = (item: string): string => `Took one portion of ${item} before setting out.`;
export const EXCUSE_LINE = "I can't make it";
/** The same reach a passing greeting already uses. */
export const EXCUSE_REACH = 2.8;
export const EXCUSE_STARVING = 'I am too hungry to do it';
export const EXCUSE_CHILD = 'a child needs me first';
export const EXCUSE_STORM = 'the roof will not hold in this storm';
const STARVING = 13;
/** The same hungry line a face already shows (`perception.ts`: hunger below 42). */
const CHILD_HUNGER = 42;
const CHILD_COLD = 34;
const CHILD_HURT = 80;

export interface PassingExcuse {
  commitmentId: number;
  to: number;
  why: string;
}

function homeOf(world: World, p: Person): Building | null {
  const hh = world.households.find((h) => h.id === p.hhId);
  if (!hh) return null;
  const e = world.byId.get(hh.homeId);
  if (!e || e.ent !== 'building' || !isHomeType(e.type) || e.condition <= 0) return null;
  return e;
}

function atHome(p: Person, b: Building): boolean {
  if ((p.indoors ?? 0) === b.id) return true;
  const x = Math.max(b.x, Math.min(p.x, b.x + b.w));
  const y = Math.max(b.y, Math.min(p.y, b.y + b.h));
  return hyp(p.x - x, p.y - y) <= HOME_REACH;
}

function outsideHome(a: Activity, b: Building): boolean {
  return hyp(a.tx - (b.x + b.w / 2), a.ty - (b.y + b.h / 2)) >= DISTANT_HYP;
}

/** Food in this home that nobody has spoken for. With the claim part off, the whole count is free. */
function unclaimed(world: World, b: Building, item: ItemKind): number {
  const have = b.store.items[item] ?? 0;
  if (!has320(world, 'claim')) return have;
  let held = 0;
  for (const r of world.reservations.values()) {
    if (r.kind === 'store' && r.target === b.id && r.item === item && r.expires >= world.tick) held += r.amount;
  }
  return Math.max(0, have - held);
}

function portionOf(world: World, b: Building): FoodKind | null {
  const foods = Object.keys(NUTRITION) as FoodKind[];
  const spareGrain = foods.some((k) => k !== 'grain' && unclaimed(world, b, k) >= 1);
  let best: FoodKind | null = null;
  let rate = -1;
  for (const k of foods) {
    if (spareGrain && k === 'grain') continue;
    if (unclaimed(world, b, k) < 1) continue;
    const r = perishableOf(world, k);
    if (r > rate) {
      best = k;
      rate = r;
    }
  }
  return best;
}

/**
 * One unreserved portion from the household home, taken as the trip starts. Nothing is minted.
 * Returns without a draw when the part is off, the trip is near home, or the person is not at the home.
 */
export function takeTravelPortion(world: World, p: Person, a: Activity): void {
  if (!has321(world, 'travel') || !p.alive) return;
  if (!TRIP.includes(a.kind)) return;
  if (foodUnits(p.inv) > 0) return;
  const home = homeOf(world, p);
  if (!home || !atHome(p, home) || !outsideHome(a, home)) return;
  const item = portionOf(world, home);
  if (!item) {
    const any = (Object.keys(NUTRITION) as FoodKind[]).some((k) => (home.store.items[k] ?? 0) > 0);
    if (any) addLog(world, p, 'need', TRAVEL_SPOKEN);
    return;
  }
  const moved = transfer(world, home.store.items, p.inv, carryCap(world, p), item, 1, 'building:' + home.id, 'person:' + p.id, 'travel portion');
  noteHomeUse(world, p, home, moved, 'took'); // rules 360
  if (moved > 0) addLog(world, p, 'need', travelTook(item));
  else addLog(world, p, 'need', 'No room in the pack for a portion before setting out.');
}

/** True on the tick rain or a storm carries condition down across the leak line, and not on the collapse itself. */
export function roofCrossed(before: number, after: number, wet: boolean): boolean {
  return wet && before > LEAK_AT && after <= LEAK_AT && after > 0;
}

/** Asleep under this building: the pose or the sleep, and either indoors here or aimed at this building. */
export function asleepUnder(p: Person, b: Building): boolean {
  if (!p.alive) return false;
  const sleeping = p.pose === 'sleep' || p.activity?.kind === 'sleep';
  if (!sleeping) return false;
  if ((p.indoors ?? 0) === b.id) return true;
  return !!p.activity && p.activity.targetId === b.id;
}

/** A living child in this helper's sight who is hungry, cold, badly hurt, or injured. Needs are read only after the sight check. */
function childInNeed(world: World, helper: Person, id: number): boolean {
  const e = world.byId.get(id);
  if (!e || e.ent !== 'person' || !e.alive || stageOf(world, e) !== 'child') return false;
  if ((helper.indoors ?? 0) !== (e.indoors ?? 0)) return false;
  if (hyp(e.x - helper.x, e.y - helper.y) > senseRadius(world, helper)) return false;
  return e.needs.hunger < CHILD_HUNGER || e.needs.warmth < CHILD_COLD || e.health < CHILD_HURT || !!e.injury;
}

function emergencyWhy(world: World, p: Person): string | null {
  if (p.needs.hunger < STARVING) return EXCUSE_STARVING;
  const a = p.activity;
  if (!a) return null;
  const ids: number[] = [];
  if (typeof a.data.careRecipient === 'number') ids.push(a.data.careRecipient);
  const supply = a.data.careSupply as { to?: number } | undefined;
  if (supply && typeof supply.to === 'number') ids.push(supply.to);
  if (ids.some((id) => childInNeed(world, p, id))) return EXCUSE_CHILD;
  if (a.kind === 'repair' && world.weather.storm > 0) return EXCUSE_STORM;
  return null;
}

function inSpeakingRange(p: Person, q: Person): boolean {
  if ((p.indoors ?? 0) !== (q.indoors ?? 0)) return false;
  return hyp(q.x - p.x, q.y - p.y) <= EXCUSE_REACH;
}

/**
 * Promises this emergency overrides, whose promisee is close enough to hear. The caller says the line
 * and closes them. A promise the helper is still carrying out is not overridden. No draw.
 */
export function passingExcuses(world: World, p: Person): PassingExcuse[] {
  if (!has321(world, 'excuse') || !p.alive || p.pose === 'sleep' || p.convId) return [];
  if (!p.commitments.some((c) => c.status === 'active')) return [];
  const why = emergencyWhy(world, p);
  if (!why) return [];
  const out: PassingExcuse[] = [];
  for (const c of p.commitments) {
    if (!overridden(p, c) || !hearable(world, p, c)) continue;
    out.push({ commitmentId: c.id, to: c.to, why });
  }
  return out;
}

function overridden(p: Person, c: Commitment): boolean {
  return c.status === 'active' && p.activity?.data.commitmentId !== c.id;
}

function hearable(world: World, p: Person, c: Commitment): boolean {
  const q = world.byId.get(c.to);
  return !!q && q.ent === 'person' && q.alive && inSpeakingRange(p, q);
}
