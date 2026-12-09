// Rules 320: a full store, food spoken for, and food that will not keep. Three parts, one switch each, all
// rich-only and all at rules 320 or later (src/sim/rulesversion.ts RULES_320_FROM). A world below 320, an
// authored world, and a part thrown keep the old deposit, the old free store, and the old portion choice.
// No random number is drawn.
//
//   overflow  a deposit that stops because the store's weight cap is full is not the end of the load. The
//             person says the store they know is full, and the next choice is another known store with room,
//             their own pile, or a site that still needs what they are holding.
//   claim     food in a household store, a granary or a cellar can be spoken for: a called meal, food left
//             for a child, or a winter reserve under way. A housemate cannot take those units. The claim
//             ends when that errand finishes, is given up, or runs out of time.
//   spoil     a meal still passes over raw grain while anything else is there, and among what remains it
//             leans a little toward what spoils sooner.
//
// The lab arms are `rich-no-320` (all three off, equal to rules 319) and `rich-no-320-<part>` (one part off).
import { perishableOf } from './bread_feeds';
import { isHomeType, NUTRITION, WEIGHT } from './constants';
import { addLog } from './events';
import { isObserving } from './lifechanges';
import { mayTakeKnownPile } from './meal_leftovers';
import { isRich } from './mood';
import { isFoodKind } from './provision';
import { acceptedAt, isFacilityType } from './recipes';
import { storeCapOf } from './farm_scale';
import { RULES_320_FROM, STORE_INTEGRITY_FROM, runsRulesVersion } from './rulesversion';
import { mayWorkProject } from './townships';
import type { Belief, Building, BuildingType, FoodKind, ItemKind, Items, Person, Reservation, World } from './types';
import { hyp } from './util';

export const RULES_320_PARTS = ['overflow', 'claim', 'spoil'] as const;
export type Rules320Part = (typeof RULES_320_PARTS)[number];

const on: Record<Rules320Part, boolean> = { overflow: true, claim: true, spoil: true };
export const rules320PartOn = (part: Rules320Part): boolean => on[part];
export function setRules320(enabled: boolean, part?: Rules320Part): void {
  if (part) on[part] = enabled;
  else for (const k of RULES_320_PARTS) on[k] = enabled;
}

/** Rich, at rules 320 or later, and the part not thrown. */
export const has320 = (w: World, part: Rules320Part): boolean => on[part] && isRich(w) && runsRulesVersion(w, RULES_320_FROM);

/** Said when a deposit stops on a full store, and when that store is passed over afterwards. */
export const STORE_FULL = 'the store I know is already full';
export const OVERFLOW_STORE = 'the first store is full, so this one has room';
export const OVERFLOW_PILE = 'the store is full, so it goes on our pile';
export const OVERFLOW_SITE = 'the store is full, and the site still needs it';
/** How far a perishability rate pulls a portion. Small beside the fit of the portion to the hunger. */
export const SPOIL_BIAS = 0.35;
const OVERFLOW_FOR = 800;

export interface StoreOverflow {
  person: number;
  from?: number;
  /** Historical origin only. Never a destination or an observation that the person saw the collapse. */
  removedStore?: number;
  items: Items;
  until: number;
}

export interface OverflowChoice {
  belief: Belief | null;
  where: 'building' | 'pile' | 'site';
  items: Items;
  goal: string;
  label: string;
  /** stores already known to be full, including the one just left */
  skipped: number[];
}

function weightOf(items: Items): number {
  let w = 0;
  for (const k in items) w += (items[k as ItemKind] ?? 0) * (WEIGHT[k as ItemKind] ?? 0);
  return w;
}

function roomIn(items: Items, cap: number, k: ItemKind): number {
  const unit = WEIGHT[k] ?? 1;
  if (unit <= 0) return 0;
  return Math.max(0, Math.floor((cap - weightOf(items) + 1e-9) / unit));
}

function beliefsOf(p: Person, kind: Belief['kind']): Belief[] {
  const ids = p.bykind[kind];
  if (!ids) return [];
  const out: Belief[] = [];
  for (let i = 0; i < ids.length; i++) {
    const b = p.beliefs[ids[i]];
    if (b) out.push(b);
  }
  return out;
}

function stillHolding(p: Person, items: Items): Items {
  const left: Items = {};
  for (const k of Object.keys(items) as ItemKind[]) {
    const n = Math.min(items[k] ?? 0, p.inv[k] ?? 0);
    if (n > 0) left[k] = n;
  }
  return left;
}

function householdStore(b: Belief, hh: number): boolean {
  if (b.kind !== 'building' || !b.btype) return false;
  if (b.btype === 'storehouse' || b.btype === 'granary' || b.btype === 'cellar') return true;
  return isHomeType(b.btype) && b.hh === hh;
}

/** Only called for the building types admitted by householdStore. Capacity is a known property of the type. */
function overflowStore(world: World, b: Belief) {
  if (runsRulesVersion(world, STORE_INTEGRITY_FROM)) {
    const type = b.btype as BuildingType;
    return { type, items: b.items ?? {}, cap: storeCapOf(world, type), workplace: isFacilityType(type) };
  }
  const e = world.byId.get(b.id);
  return e?.ent === 'building' ? { type: e.type, items: e.store.items, cap: e.store.cap, workplace: !!e.ops } : null;
}

/** A home or a storehouse takes a load. A workplace takes only what its own work uses. A cellar takes food. */
function takes(e: NonNullable<ReturnType<typeof overflowStore>>, k: ItemKind): boolean {
  if (e.type === 'cellar') return k === 'flour' || Object.prototype.hasOwnProperty.call(NUTRITION, k);
  if (!e.workplace) return true;
  return acceptedAt(e.type).includes(k);
}

/** Estimate the load the destination can take. From 322, building space comes from the carrier's memory. */
function fitting(world: World, b: Belief, where: OverflowChoice['where'], items: Items): Items {
  const fit: Items = {};
  if (where === 'pile') {
    for (const k of Object.keys(items) as ItemKind[]) if ((items[k] ?? 0) > 0) fit[k] = items[k];
    return fit;
  }
  if (where === 'site') {
    const e = world.byId.get(b.id);
    for (const k of Object.keys(items) as ItemKind[]) {
      const need = e?.ent === 'site'
        ? Math.max(0, (e.required[k] ?? 0) - (e.delivered[k] ?? 0) - (e.used[k] ?? 0))
        : (b.need?.[k] ?? 0);
      const n = Math.min(items[k] ?? 0, need);
      if (n > 0) fit[k] = n;
    }
    return fit;
  }
  const store = overflowStore(world, b);
  if (!store) return fit;
  let space = store.cap - weightOf(store.items);
  for (const k of Object.keys(items) as ItemKind[]) {
    if (!takes(store, k)) continue;
    const n = Math.min(items[k] ?? 0, roomIn(store.items, store.cap, k), Math.floor((space + 1e-9) / (WEIGHT[k] ?? 1)));
    if (n > 0) {
      fit[k] = n;
      space -= n * (WEIGHT[k] ?? 1);
    }
  }
  return fit;
}

function nearer(p: Person, a: Belief | null, b: Belief): Belief {
  if (!a) return b;
  return hyp(b.x - p.x, b.y - p.y) < hyp(a.x - p.x, a.y - p.y) ? b : a;
}

/**
 * Remember that this deposit stopped because the store could not take the rest, and keep the remainder for the
 * next choice. The line is the same line the later decision uses when it passes the store by.
 */
export function noteStoreFull(world: World, p: Person, from: number, items: Items): void {
  if (!has320(world, 'overflow')) return;
  const left = stillHolding(p, items);
  if (!Object.keys(left).length) return;
  const list = (world.overflows ??= []);
  const prev = list.find((o) => o.person === p.id);
  if (prev) {
    prev.from = from;
    delete prev.removedStore;
    prev.items = left;
    prev.until = world.tick + OVERFLOW_FOR;
  } else list.push({ person: p.id, from, items: left, until: world.tick + OVERFLOW_FOR });
  addLog(world, p, 'work', STORE_FULL);
}

export function clearOverflow(world: World, personId: number): void {
  if (!world.overflows) return;
  world.overflows = world.overflows.filter((o) => o.person !== personId);
  if (!world.overflows.length) delete world.overflows;
}

/**
 * The second place for a load that just found a full store. Another known store with room, then a pile they
 * may use, then a site that still needs some of it. Null when the part is off or nothing of the load remains.
 */
export function overflowChoice(world: World, p: Person): OverflowChoice | null {
  if (!has320(world, 'overflow') || !world.overflows) return null;
  const note = world.overflows.find((o) => o.person === p.id);
  if (!note) return null;
  if (note.until < world.tick) {
    if (!isObserving()) clearOverflow(world, p.id);
    return null;
  }
  const items = stillHolding(p, note.items);
  if (!Object.keys(items).length) {
    if (!isObserving()) clearOverflow(world, p.id);
    return null;
  }
  if (!isObserving()) note.items = items;
  const skipped: number[] = [];
  let store: Belief | null = null;
  for (const b of beliefsOf(p, 'building')) {
    if (!householdStore(b, p.hhId)) continue;
    const known = overflowStore(world, b);
    const fit = fitting(world, b, 'building', items);
    const refused = b.id === (note.from ?? note.removedStore);
    if (!Object.keys(fit).length || refused) {
      // The store just left is full. Another store is full only when it would have taken some of this load and cannot.
      const wouldTake = !!known && (Object.keys(items) as ItemKind[]).some((k) => (items[k] ?? 0) > 0 && takes(known, k));
      if (refused || wouldTake) skipped.push(b.id);
      continue;
    }
    store = nearer(p, store, b);
  }
  if (store) {
    return { belief: store, where: 'building', items: fitting(world, store, 'building', items), goal: OVERFLOW_STORE, label: 'Leave the rest at the other store', skipped };
  }
  let pile: Belief | null = null;
  for (const b of beliefsOf(p, 'pile')) {
    if (!mayTakeKnownPile(p, b) || b.state === 'gear' || b.state === 'carcass') continue;
    pile = nearer(p, pile, b);
  }
  if (pile) return { belief: pile, where: 'pile', items: fitting(world, pile, 'pile', items), goal: OVERFLOW_PILE, label: 'Leave the rest on our pile', skipped };
  let site: Belief | null = null;
  for (const b of beliefsOf(p, 'site')) {
    if (!mayWorkProject(world, p, b.id)) continue;
    if (!Object.keys(fitting(world, b, 'site', items)).length) continue;
    site = nearer(p, site, b);
  }
  if (site) return { belief: site, where: 'site', items: fitting(world, site, 'site', items), goal: OVERFLOW_SITE, label: 'Take the rest to the site', skipped };
  return skipped.length ? { belief: null, where: 'building', items: {}, goal: STORE_FULL, label: '', skipped } : null;
}

function dropClaim(world: World, id: number): void {
  world.reservations.delete(id);
}

function storeClaimable(e: Building): boolean {
  return isHomeType(e.type) || e.type === 'granary' || e.type === 'cellar';
}

function storeClaims(world: World, buildingId: number, item: ItemKind): Reservation[] {
  const out: Reservation[] = [];
  for (const r of world.reservations.values()) {
    if (r.kind === 'store' && r.target === buildingId && r.item === item && r.expires >= world.tick) out.push(r);
  }
  return out;
}

/**
 * Speak for `amount` of `item` in a household store. `set` makes the claim that size. `add` grows the one
 * already spoken for the same errand. Returns the reservation id, or 0 when nothing could be spoken for.
 */
export function claimStoreFood(
  world: World, owner: number, buildingId: number, item: ItemKind, amount: number, ttl: number,
  why: 'meal' | 'care' | 'winter', forId = 0, about = 0, mode: 'set' | 'add' = 'set',
): number {
  if (!has320(world, 'claim') || amount <= 0 || ttl <= 0 || !isFoodKind(item)) return 0;
  const e = world.byId.get(buildingId);
  if (!e || e.ent !== 'building' || !storeClaimable(e)) return 0;
  const have = e.store.items[item] ?? 0;
  const mine = storeClaims(world, buildingId, item).find((r) => r.owner === owner && r.why === why && r.about === about);
  const others = storeClaims(world, buildingId, item).reduce((n, r) => n + (r === mine ? 0 : r.amount), 0);
  const want = mode === 'add' ? (mine?.amount ?? 0) + amount : amount;
  const n = Math.min(want, Math.max(0, have - others));
  if (n < 1) {
    if (mine) dropClaim(world, mine.id);
    return 0;
  }
  if (mine) {
    mine.amount = n;
    mine.expires = world.tick + ttl;
    mine.forId = forId;
    return mine.id;
  }
  const id = world.nextId++;
  world.reservations.set(id, { id, owner, kind: 'store', target: buildingId, amount: n, expires: world.tick + ttl, item, why, forId, about });
  return id;
}

/** How much of `item` in this store `taker` may still take. Claims of other people are not theirs. */
export function availableStoreFood(world: World, buildingId: number, taker: number, item: ItemKind): number {
  const e = world.byId.get(buildingId);
  if (!e || e.ent !== 'building') return 0;
  const have = e.store.items[item] ?? 0;
  if (!has320(world, 'claim') || !isFoodKind(item) || !storeClaimable(e)) return have;
  let held = 0;
  for (const r of storeClaims(world, buildingId, item)) {
    if (r.owner === taker || r.forId === taker) continue;
    held += r.amount;
  }
  return Math.max(0, have - held);
}

/** The taker has used some of what they, or the person they spoke for, had claimed. */
export function spendStoreClaim(world: World, buildingId: number, taker: number, item: ItemKind, n: number): void {
  if (!has320(world, 'claim') || n <= 0) return;
  let left = n;
  for (const r of storeClaims(world, buildingId, item)) {
    if (left <= 0) break;
    if (r.owner !== taker && r.forId !== taker) continue;
    const use = Math.min(left, r.amount);
    r.amount -= use;
    left -= use;
    if (r.amount <= 0) dropClaim(world, r.id);
  }
}

/** The errand these claims were for has finished, been given up, or no longer exists. */
export function releaseClaimsAbout(world: World, about: number): void {
  if (!about) return;
  for (const r of [...world.reservations.values()]) {
    if (r.kind === 'store' && r.about === about) dropClaim(world, r.id);
  }
}

/** A called meal whose pack will not cover the table speaks for the shortfall in the home store. */
export function holdMealFood(world: World, host: Person, meal: { id: number; breakfast?: boolean; accepted: number[]; invited?: number[]; at: number; status: string }): void {
  if (!has320(world, 'claim') || meal.breakfast || meal.status === 'done' || meal.status === 'cancelled') return;
  const hh = world.households.find((h) => h.id === host.hhId);
  const home = hh ? world.byId.get(hh.homeId) : undefined;
  if (!home || home.ent !== 'building' || !storeClaimable(home)) return;
  let carried = 0;
  for (const k of Object.keys(NUTRITION) as FoodKind[]) carried += host.inv[k] ?? 0;
  // The host plus whoever was asked, or whoever has already accepted, whichever is more. The pack check
  // will not seat a guest the pack cannot feed, so the store is spoken for while that food is still at home.
  const asked = (meal.invited ?? []).filter((id) => id !== host.id).length;
  const short = Math.max(meal.accepted.length, asked) + 1 - carried;
  if (short <= 0) {
    releaseClaimsAbout(world, meal.id);
    return;
  }
  const kind = (Object.keys(NUTRITION) as FoodKind[]).find((k) => (home.store.items[k] ?? 0) > 0);
  if (!kind) return;
  claimStoreFood(world, host.id, home.id, kind, short, Math.max(1, meal.at - world.tick + 200), 'meal', 0, meal.id, 'set');
}

/** The portion bias: higher perishability scores a little lower (a lower score is the one taken). 0 when the part is off. */
export function spoilBias(world: World | undefined, item: FoodKind): number {
  if (!world || !has320(world, 'spoil')) return 0;
  // The rate the world already uses, so a loaf that keeps (bread_feeds.ts) is not treated as the old quicker bread.
  return perishableOf(world, item) * SPOIL_BIAS;
}



/** A 320/321 snapshot can prove the identity of a recently lost store through its saved collapse effect.
 * Older uncorroborated dangling ids are refused. Effects are never used to decide simulation behaviour. */
function legacyStoreWorld(w: World): boolean {
  return runsRulesVersion(w, RULES_320_FROM) && !runsRulesVersion(w, STORE_INTEGRITY_FROM) && isRich(w);
}

function recordedDeath(w: World, id: number): boolean {
  return Number.isSafeInteger(id) && id > 0 && id < w.nextId && !w.byId.has(id)
    && w.deceased.some(d => d.id === id && Number.isSafeInteger(d.tick) && d.tick >= 0 && d.tick <= w.tick);
}

export function hasRecordedCollapse(w: World, id: number): boolean {
  return Number.isSafeInteger(id) && id > 0 && id < w.nextId && !w.byId.has(id)
    && Array.isArray(w.fx) && w.fx.some(f => f.type === 'collapse' && f.a === id && Number.isSafeInteger(f.tick) && f.tick >= 0 && f.tick <= w.tick);
}

export function validateRules320(w: World): void {
  const late = runsRulesVersion(w, RULES_320_FROM);
  for (const [key, r] of w.reservations) {
    if (r.kind !== 'store') continue;
    if (key !== r.id || !Number.isSafeInteger(r.id) || r.id < 1 || r.id >= w.nextId) throw new Error('invalid save: a store claim id');
    if (!late) throw new Error('invalid save: a store claim before rules 320');
    if (!r.item || (r.why !== 'meal' && r.why !== 'care' && r.why !== 'winter') || !Number.isInteger(r.amount) || r.amount < 1) throw new Error('invalid save: a store claim');
    if (w.byId.get(r.owner)?.ent !== 'person' || !isFoodKind(r.item)) throw new Error('invalid save: a store claim');
    if (legacyStoreWorld(w) && hasRecordedCollapse(w, r.target)) {
      if (!Number.isSafeInteger(r.expires) || r.expires < 0 ||
          (r.forId && w.byId.get(r.forId)?.ent !== 'person' && !recordedDeath(w, r.forId))) throw new Error('invalid save: a store claim');
      w.reservations.delete(r.id);
    } else {
      const target = w.byId.get(r.target);
      if (target?.ent !== 'building' || !storeClaimable(target)) throw new Error('invalid save: a store claim names somebody or somewhere missing');
    }
  }
  if (!w.overflows) return;
  if (!late) throw new Error('invalid save: a store overflow before rules 320');
  if (!Array.isArray(w.overflows)) throw new Error('invalid save: store overflows');
  for (const o of w.overflows) {
    const lostCarrier = !w.byId.has(o.person) && legacyStoreWorld(w) && recordedDeath(w, o.person);
    if ((!lostCarrier && w.byId.get(o.person)?.ent !== 'person') || !Number.isSafeInteger(o.until) || o.until < 0 || !o.items || typeof o.items !== 'object'
        || Array.isArray(o.items) || !Object.keys(o.items).length
        || !Object.entries(o.items).every(([k, n]) => Object.hasOwn(WEIGHT, k) && Number.isFinite(n) && n > 0)) throw new Error('invalid save: a store overflow');
    if (o.removedStore !== undefined) {
      if (o.from !== undefined || !Number.isSafeInteger(o.removedStore) || o.removedStore < 1
          || o.removedStore >= w.nextId || w.byId.has(o.removedStore)) throw new Error('invalid save: a collapsed overflow origin');
    } else if (o.from !== undefined && legacyStoreWorld(w) && hasRecordedCollapse(w, o.from)) {
      o.removedStore = o.from;
      delete o.from;
    } else {
      const origin = o.from === undefined ? undefined : w.byId.get(o.from);
      if (origin?.ent !== 'building' && origin?.ent !== 'pile' && origin?.ent !== 'site') throw new Error('invalid save: a store overflow');
    }
    if (lostCarrier) clearOverflow(w, o.person);
  }
}
