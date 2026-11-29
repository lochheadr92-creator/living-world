// Rules 298 (`docs/CULLING.md`): culling for the common table. Ryan, 30 November 2026: "When they reach a certain age or a certain number or
// a certain threshold, people then kill the chickens and animals for food", and "We should turn it into community available food."
//
// What stood before (rules 129 to 297; livestock.ts, carcass.ts, options_work.ts, options_survival.ts):
//   - A kept animal was killed only as a last resort: a keeper below 45 in hunger, carrying under two portions of food, with no known food
//     sooner. In three 120-day worlds at rules 297 it happened 0 times, while 12 to 55 housed animals a world died of hunger: flocks grew to
//     what the housing holds (rules 297 part brake stops breeding only into an empty store) and past what their keepers fed.
//   - Nothing was done about an old animal: no kind has a lifespan or any effect of age.
//   - The shared storehouse and the halls held no food. Anybody may eat from a storehouse ("Eat from the storehouse") and surplus food may
//     be put in one, at a low weight; a hall's store took no fresh meat and nobody ate from it (a shared meal there is the host's own food).
//
// Four separately switched parts (`rich-no-culling`, `rich-no-culling-<part>`):
//
//   crowd   A keeper culls one grown animal from housing of their own household when they remember it nearly full: residents at or above
//           its capacity less CROWD_MARGIN (a coop of 12 at 10, a barn of 8 at 6, a paddock of 6 at 4). One at a time, so it stops at 9, 5, 3.
//   scarce  A keeper culls when the feed they know of for that housing (the trough as they remember it less what the residents ate since,
//           what they carry, and what they remember in the home store) is under SCARCE_DAYS of the residents' need. One day, not two:
//           rules 297 part feed keeps only two days ahead, so "under two days" is the ordinary state of a stocked trough.
//   old     An animal past OLD_FACTOR times the age at which its kind is grown is culled while it is still worth eating.
//   common  Of the fresh meat a person recovers from a culled body, the household keeps COMMON_KEEP_SHARE (half, rounded up, at least
//           COMMON_KEEP_MIN), or more where it needs more to hold half a day of meals for its members (provision.ts LOW_FOOD_DAYS, counting
//           the home store as remembered and the rest of the pack); a household that needs all of it keeps it all. The rest is carried
//           to a hall they know, or else a shared storehouse, and left there for everyone. From 298 a hall's store takes that meat and
//           anybody may eat from a hall as from the storehouse.
//
// Which animal: grown, of that housing, not carrying young, not a mother of young not yet grown, and never the last grown male or the last
// grown female of its kind in that housing. Males first, then the oldest. For want of feed only (part scarce), when no grown animal may
// go, the oldest of the young goes, while another of its kind and sex stays: starving is the alternative. The choice is made from what
// the keeper remembers (their own animals' sex, whether grown, carrying young, when born and of which mother: the last two are remembered
// from 298), and checked against the animal and the pen when the keeper stands beside it; a failed check ends the work with its reason.
//
// The act is the slaughter work that already existed (160 ticks at the animal), and the body is the ordinary body: the household's own,
// butchered through the rules 269 recovery, decaying if it is left. Saved: the reason on the body, the count of culled meat a person
// carries, and the two remembered facts. No random draw. Rich worlds at rules 298 and later only; with every part off rules 297 is unchanged.
import { newActivity } from './activities';
import { choreStanding } from './chore_handover';
import { BUILD_DEF, DAY, WEIGHT } from './constants';
import { weightOf } from './economy';
import { addEvent, addLog } from './events';
import { FARM_SPECIES, farmEnabled, housingCapacity, speciesOf } from './farm_species';
import { delBelief, recentFailure } from './knowledge';
import { dailyFeed, expectedHousingFeed, feedKind } from './livestock_upkeep';
import { addBlocked, addOption, pen, spotNear } from './optutil';
import type { Ctx } from './optutil';
import { DAY_FOOD, LOW_FOOD_DAYS, foodCarried, homeStoreBelief, reserveHeld } from './provision';
import { reservedFor } from './reserved_goods';
import type { Activity, Animal, Belief, Building, BuildingType, Entity, FarmSpecies, ItemKind, Person, Pile, World } from './types';

import { CULL_REASONS as REASONS, cullingOn, cullsAtAll, runsCulling as runs } from './culling_parts';
import type { CullReason } from './culling_parts';
export { CULL_FROM, CULLING_PARTS, cullingOn, cullingPartOn, cullsAtAll, setCulling } from './culling_parts';
export type { CullReason, CullingPart } from './culling_parts';

/** Part crowd: housing is nearly full at its capacity less this many. */
export const CROWD_MARGIN = 2;
/** Part scarce: days of the residents' feed the keeper must know of. */
export const SCARCE_DAYS = 1;
/** Part old: an animal is old at this many times the age at which its kind is grown (a chicken at 39 days, a pig or goat at 55, a sheep at 63, a cow at 118). */
export const OLD_FACTOR = 8;
export const oldAge = (species: FarmSpecies): number => OLD_FACTOR * FARM_SPECIES[species].mature;
/** What the choice is worth before the walk, by reason. Routine work scores 30 to 47; water the animals are short of 70, feed about to run out 52. */
export const CULL_BASE: Record<CullReason, number> = { crowd: 46, scarce: 48, old: 42 };
/** Part scarce: the worth while an animal of that housing is remembered hungry: above another trip for grain (52), below water the animals are short of (60 and 70). */
export const SCARCE_HUNGRY_BASE = 56;
/** Part common: the share of a cull a household keeps and the least it keeps, the worth of carrying the rest to the common table, and how long the meat counts as a cull's. */
export const COMMON_KEEP_SHARE = 0.5, COMMON_KEEP_MIN = 1, COMMON_BASE = 50, CULL_MEAT_HOLD = DAY;

const NAMES: Record<FarmSpecies, { f: string; m: string }> = {
  chicken: { f: 'hen', m: 'rooster' }, sheep: { f: 'ewe', m: 'ram' }, pig: { f: 'sow', m: 'boar' }, goat: { f: 'nanny goat', m: 'billy goat' }, cow: { f: 'cow', m: 'bull' },
};
export const animalName = (species: string | undefined, sex: 'f' | 'm', isGrown = true): string => (isGrown ? '' : 'young ') + NAMES[(species ?? 'sheep') as FarmSpecies][sex];
const penLabel = (type: string | undefined): string => BUILD_DEF[(type ?? 'barn') as BuildingType].label;
const speciesIn = (b: Belief): FarmSpecies => (b.sheep?.species ?? 'sheep') as FarmSpecies;

/** The feed of `kind` a keeper knows of for housing: the trough as expected, what they carry unspoken for, and what they remember at home. */
function knownFeed(ctx: Ctx, station: Belief, residents: Belief[], kind: 'grain' | 'hay'): number {
  const { world: w, p } = ctx;
  return expectedHousingFeed(w, station, residents, kind) + Math.max(0, (p.inv[kind] ?? 0) - reservedFor(w, p, kind)) + (homeStoreBelief(p)?.items?.[kind] ?? 0);
}

/** The words of a reason, for the option and for the feed. */
function reasonText(reason: CullReason, station: Belief | undefined, victim: { species: string | undefined; sex: 'f' | 'm' }): string {
  if (reason === 'crowd') return `the ${penLabel(station?.btype)} is nearly full`;
  if (reason === 'scarce') return 'the feed we have will not last them a day';
  return `this ${animalName(victim.species, victim.sex)} is old and still worth eating`;
}

/** By the keeper's memory: may this resident be culled at all, whatever the reason? */
function spared(ours: Belief[], residents: Belief[], b: Belief): string | undefined {
  const s = b.sheep!;
  if (!s.adult) return 'not grown';
  if (s.pregnant) return 'carrying young';
  if (ours.some((o) => o.sheep!.dam === b.id && !o.sheep!.adult)) return 'with young not yet grown';
  if (!residents.some((o) => o !== b && speciesIn(o) === speciesIn(b) && o.sheep!.sex === s.sex && o.sheep!.adult)) return 'the last grown one of its sex';
}

type Pick = { victim: Belief; reason: CullReason } | { blocked: CullReason };
/**
 * The animal a keeper would cull from one housing of the household, and why, from what they remember; `blocked` when a reason holds and every
 * animal it could fall on is spared. Reasons in the order crowd, scarce, old; among those not spared, males first, then the oldest, then by id.
 */
export function cullPick(ctx: Ctx, station: Belief, ours: Belief[]): Pick | null {
  const w = ctx.world, residents = ours.filter((b) => b.sheep!.housing === station.id);
  if (!residents.length) return null;
  const free = residents.filter((b) => !spared(ours, residents, b));
  const order = (a: Belief, b: Belief): number => (a.sheep!.sex === b.sheep!.sex ? 0 : a.sheep!.sex === 'm' ? -1 : 1) || (a.sheep!.born ?? w.tick) - (b.sheep!.born ?? w.tick) || a.id - b.id;
  let held: CullReason | null = null;
  for (const reason of REASONS) {
    if (!cullingOn(w, reason)) continue;
    let pool: Belief[] | null = null;
    if (reason === 'crowd') { if (residents.length >= housingCapacity(station.btype as BuildingType) - CROWD_MARGIN) pool = free; }
    else if (reason === 'scarce') {
      const kinds = (['grain', 'hay'] as const).filter((k) => { const day = dailyFeed(residents, k); return day > 0 && knownFeed(ctx, station, residents, k) < SCARCE_DAYS * day; });
      if (kinds.length) {
        pool = free.filter((b) => kinds.includes(feedKind(b.sheep!.species)));
        // with no grown animal that may go, starving is the alternative: the oldest of the young, while another of its kind and sex stays
        if (!pool.length) pool = residents.filter((b) => !b.sheep!.adult && kinds.includes(feedKind(b.sheep!.species)) && residents.some((o) => o !== b && speciesIn(o) === speciesIn(b) && o.sheep!.sex === b.sheep!.sex))
          .sort((a, b) => (a.sheep!.born ?? w.tick) - (b.sheep!.born ?? w.tick) || a.id - b.id).slice(0, 1);
      }
    } else {
      const aged = (b: Belief): boolean => b.sheep!.born !== undefined && w.tick - b.sheep!.born >= oldAge(speciesIn(b));
      if (residents.some(aged)) pool = free.filter(aged);
    }
    if (!pool) continue;
    if (pool.length) return { victim: pool.slice().sort(order)[0], reason };
    held ??= reason;
  }
  return held ? { blocked: held } : null;
}

/**
 * The cull a keeper is offered: one animal from each housing of the household where a reason holds. `ours` are the animals of the household
 * they remember; `work` is the length of the slaughter work (livestock.ts). By day, with no critical need; never the former keeper of rules 296.
 */
export function cullOptions(ctx: Ctx, ours: Belief[], work: number): void {
  const { world: w, p } = ctx;
  if (!cullsAtAll(w) || !farmEnabled(w) || ctx.critical || ctx.night || choreStanding(ctx)?.role === 'former') return;
  const beliefs = Object.values(p.beliefs);
  const body = beliefs.some((b) => b.kind === 'pile' && b.state === 'carcass' && !!b.carcassLivestock && b.hh === p.hhId && (b.carcassParts?.meat ?? 0) > 0);
  for (const h of beliefs) {
    if (h.kind !== 'building' || h.hh !== p.hhId || !housingCapacity(h.btype as BuildingType) || (h.cond ?? 100) <= 0) continue;
    const pick = cullPick(ctx, h, ours);
    if (!pick) continue;
    if ('blocked' in pick) { addBlocked(ctx, 'animal_work', `Cull from the ${penLabel(h.btype)}`, h.id, `${pick.blocked === 'old' ? 'an animal there is old' : reasonText(pick.blocked, h, { species: undefined, sex: 'f' })}, but every grown animal it could be is the last of a breeding pair, carrying young or with young`, 'animals'); continue; }
    const v = pick.victim, s = v.sheep!, name = animalName(s.species, s.sex, s.adult), label = `Cull a ${name} from the ${penLabel(h.btype)}`;
    if (body) { addBlocked(ctx, 'animal_work', label, v.id, 'the last body of ours is not butchered yet', 'animals'); continue; }
    if (recentFailure(w, p, v.id, 240)) continue;
    // for want of feed, with an animal of that housing remembered hungry, the cull comes before another trip for grain (wanted at 52)
    const base = pick.reason === 'scarce' && ours.some((b) => b.sheep!.housing === h.id && b.sheep!.hungry) ? SCARCE_HUNGRY_BASE : CULL_BASE[pick.reason];
    const travel = Math.hypot(p.x - v.x, p.y - v.y) / Math.max(0.03, ctx.speed), walk = -pen(travel) * 0.6, util = base + walk;
    if (util < 5) continue;
    const goal = 'turn an animal we cannot keep into food';
    // She stands at the trough, where feed and water are left (livestock.ts): the spot 1.2 tiles from a housed animal toward the walker can
    // fall inside the pen, and a walk to an animal has no other ground to fall back on (activities.ts planPath). `beside` keeps the spot.
    // An animal remembered further than a tile and a half from the trough (grazing by a paddock) is walked to as any animal is.
    const def = BUILD_DEF[h.btype as BuildingType], troughX = h.x - def.w / 2 + 0.5, troughY = h.y + def.h / 2 + 0.5, atTrough = Math.hypot(v.x - troughX, v.y - troughY) <= 1.5;
    const spotX = atTrough ? troughX : v.x, spotY = atTrough ? troughY : v.y;
    addOption(ctx, {
      kind: 'animal_work', key: `sheep:cull:${v.id}`, label, goal, need: null, util, parts: [[reasonText(pick.reason, h, { species: s.species, sex: s.sex }) + (base === SCARCE_HUNGRY_BASE ? ', and they are going hungry' : ''), base], ['walking', walk]],
      eta: travel + work, targetId: v.id, tag: 'animals',
      make: () => newActivity(w, p, { kind: 'animal_work', label, goal, need: null, targetId: v.id, targetType: 'animal', tx: v.x, ty: v.y, spotX, spotY, utility: util, minCommit: 20, maxTicks: 900, data: { op: 'slaughter', cull: pick.reason, ...(atTrough ? { beside: true } : {}) } }),
    });
  }
}

const grown = (a: Animal): boolean => a.sheep!.growth >= FARM_SPECIES[speciesOf(a)].mature;
/**
 * Beside the animal, the keeper sees it and its pen as they are: why this cull is not done after all, or nothing. The same rules as the
 * choice, read from the world: the work fails with the reason and the keeper remembers the failure (livestock.ts issue).
 */
export function cullRefusal(w: World, p: Person, a: Animal, reason: unknown): string | undefined {
  if (!REASONS.includes(reason as CullReason) || !cullingOn(w, reason as CullReason)) return 'no cull is called for';
  const s = a.sheep!, home = w.byId.get(s.housing ?? 0);
  if (home?.ent !== 'building') return 'the animal is not in our housing';
  const herd = w.animals.filter((o) => o.sheep?.housing === home.id && o.health > 0);
  if (!grown(a)) {
    // only for want of feed, and only while another of its kind and sex stays (the keeper chose it because no grown animal could go)
    if (reason !== 'scarce') return 'it is not grown';
    if (!herd.some((o) => o !== a && o.type === a.type && o.sheep!.sex === s.sex)) return `it is the last ${s.sex === 'm' ? 'male' : 'female'} of its kind there`;
  } else {
    if (s.pregnancy) return 'she is carrying young';
    if (w.animals.some((o) => o.sheep?.hhId === s.hhId && o.health > 0 && o.sheep.parents[0] === a.id && !grown(o))) return 'she has young not yet grown';
    if (!herd.some((o) => o !== a && o.type === a.type && o.sheep!.sex === s.sex && grown(o))) return `it is the last grown ${s.sex === 'm' ? 'male' : 'female'} of its kind there`;
  }
  if (reason === 'crowd' && herd.length < housingCapacity(home.type) - CROWD_MARGIN) return 'the pen is not crowded after all';
  if (reason === 'scarce') {
    const kind = feedKind(a.type), day = herd.reduce((n, o) => n + (feedKind(o.type) === kind ? FARM_SPECIES[speciesOf(o)].feed : 0), 0);
    const have = (home.store.items[kind] ?? 0) + (home.store.items.stock_feed ?? 0) / 2 + Math.max(0, (p.inv[kind] ?? 0) - reservedFor(w, p, kind)) + (homeStoreBelief(p)?.items?.[kind] ?? 0);
    if (have >= SCARCE_DAYS * day) return 'there is feed for them after all';
  }
  if (reason === 'old' && w.tick - s.born < oldAge(speciesOf(a))) return 'it is not old';
}

/** The cull is done: the body carries its reason, the keeper no longer remembers the animal as living, and the settlement hears of it. */
export function noteCull(w: World, p: Person, was: { id: number; species: FarmSpecies; sex: 'f' | 'm'; housing?: number; grown: boolean }, body: Pile | null, reason: CullReason): void {
  if (!body?.carcass) return;
  body.carcass.cull = reason;
  delBelief(p, was.id);
  // whoever was looking saw it killed: a sighting of an animal that is no longer there reads as a danger until the next look (wildlife.ts isThreat)
  for (const q of w.persons) if (q.seen.some((s) => s.id === was.id)) q.seen = q.seen.filter((s) => s.id !== was.id);
  const home = w.byId.get(was.housing ?? 0), name = animalName(was.species, was.sex, was.grown);
  const why = reason === 'crowd' ? `the ${home?.ent === 'building' ? BUILD_DEF[home.type].label : 'pen'} was nearly full` : reason === 'scarce' ? 'the feed would not last the others' : 'it was old and still worth eating';
  const line = `${p.name} culled a ${name}: ${why}.`;
  addEvent(w, 'life', line, [p.id], body.x, body.y);
  addLog(w, p, 'work', line);
}

/** Part common: a portion of fresh meat recovered from a culled body is counted on the person who carries it (carcass.ts butcher). */
export function noteCullMeat(w: World, p: Person, body: Pile): void {
  if (!body.carcass?.cull || !cullingOn(w, 'common')) return;
  p.culled = { n: (p.culled?.n ?? 0) + 1, at: w.tick };
}

const fresh = (w: World, p: Person, k: 'meat' | 'pork'): number => Math.max(0, Math.floor((p.inv[k] ?? 0) - reservedFor(w, p, k)));

/** Part common: what a household keeps of the cull meat a person carries, and whether it is short of food by its own count. */
export function cullShare(ctx: Ctx): { carried: number; keep: number; gift: number; short: boolean } | null {
  const { world: w, p } = ctx;
  if (!cullingOn(w, 'common') || !p.culled) return null;
  const carried = Math.min(p.culled.n, fresh(w, p, 'meat') + fresh(w, p, 'pork'));
  if (carried < 1) return null;
  const members = Math.max(1, ctx.members.length), home = homeStoreBelief(p);
  // what the household needs of this meat to reach the line below which it can see it is short (provision.ts LOW_FOOD_DAYS): half a day of
  // meals for its members, counting the home store as remembered and the rest of this pack
  const lacks = Math.ceil(LOW_FOOD_DAYS * DAY_FOOD * members - ((home ? reserveHeld(w, p, home) : 0) + foodCarried(p) - carried));
  const keep = Math.min(carried, Math.max(COMMON_KEEP_MIN, Math.ceil(carried * COMMON_KEEP_SHARE), lacks));
  return { carried, keep, gift: carried - keep, short: lacks >= carried };
}

/** Part common: a hall's store is eaten from as the storehouse is (options_survival.ts optEat). */
export const commonTable = (w: World, b: Belief): boolean => cullingOn(w, 'common') && b.kind === 'building' && b.btype === 'hall' && b.hh === 0 && (b.cond ?? 100) > 0;

/** Part common: carry the cull meat the household does not keep to a hall the person knows, or else a shared storehouse. */
export function cullGiftOptions(ctx: Ctx): void {
  const { world: w, p } = ctx;
  if (ctx.stage === 'child' || ctx.critical || ctx.night || ctx.dangers.length) return;
  const share = cullShare(ctx);
  if (!share) return;
  const what = 'Take meat from our cull to the common table';
  if (share.gift < 1) { addBlocked(ctx, 'deposit', what, 0, share.short ? 'our household is short of food: the meat stays with us' : 'the household keeps this much for its own meals', 'store'); return; }
  const room = (b: Belief): number => Math.floor((BUILD_DEF[b.btype as BuildingType].cap - weightOf(b.items ?? {})) / WEIGHT.meat);
  const places = Object.values(p.beliefs).filter((b) => b.kind === 'building' && b.hh === 0 && (b.btype === 'hall' ? (b.cond ?? 100) > 15 : b.btype === 'storehouse' && (b.cond ?? 100) > 0) && !recentFailure(w, p, b.id, 320) && room(b) >= 1)
    .sort((a, b) => (a.btype === b.btype ? 0 : a.btype === 'hall' ? -1 : 1) || Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y) || a.id - b.id);
  const b = places[0];
  if (!b) { addBlocked(ctx, 'deposit', what, 0, 'knows of no hall or shared storehouse with room: the meat stays with us', 'store'); return; }
  const n = Math.min(share.gift, room(b)), meat = Math.min(n, fresh(w, p, 'meat')), pork = Math.min(n - meat, fresh(w, p, 'pork'));
  const items: Partial<Record<ItemKind, number>> = { ...(meat ? { meat } : {}), ...(pork ? { pork } : {}) };
  const where = b.btype === 'hall' ? 'the hall' : 'the storehouse', travel = Math.hypot(b.x - p.x, b.y - p.y) / Math.max(0.03, ctx.speed), walk = -pen(travel) * 0.6, util = COMMON_BASE + walk;
  if (util < 5) return;
  const label = `Take ${n} of the meat from our cull to ${where}`, goal = 'food for everyone from the animals we culled';
  addOption(ctx, {
    kind: 'deposit', cargo: items, key: `cull_gift:${b.id}`, label, goal, need: null, util,
    parts: [[`our household keeps ${share.keep} of ${share.carried}; the rest is for the common table`, COMMON_BASE], ['walking', walk]], eta: travel + 20, targetId: b.id, tag: 'store',
    make: () => { const spot = spotNear(w, p, b); return spot ? newActivity(w, p, { kind: 'deposit', label, goal, targetId: b.id, targetType: 'building', tx: b.x, ty: b.y, spotX: spot.x, spotY: spot.y, utility: util, minCommit: 30, maxTicks: 600, data: { items, cullGift: true } }) : null; },
  });
}

const isCommonPlace = (e: Entity | undefined): e is Building => e?.ent === 'building' && e.hhId === 0 && (e.type === 'hall' || e.type === 'storehouse') && e.condition > 0;
/** Part common (act_resource.ts deposit): the gift is left only at a standing hall or storehouse that is everybody's. */
export function cullGiftBlock(w: World, a: Activity): string | null {
  if (!a.data.cullGift) return null;
  return cullingOn(w, 'common') && isCommonPlace(w.byId.get(a.targetId)) ? null : 'the common table is no longer there';
}
/** Part common: a hall's store takes the fresh meat of a cull, which it takes from nobody else (facilities.ts mayDeposit). */
export const cullGiftTaken = (w: World, a: Activity, b: Building, item: ItemKind): boolean => !!a.data.cullGift && cullingOn(w, 'common') && b.type === 'hall' && (item === 'meat' || item === 'pork');
/** Part common: the meat has been left. It is the settlement's now; the feed says who brought it and from what. */
export function cullGiftGiven(w: World, p: Person, a: Activity, moved: Record<string, number> | undefined): void {
  if (!a.data.cullGift) return;
  const b = w.byId.get(a.targetId), n = (moved?.meat ?? 0) + (moved?.pork ?? 0);
  if (!isCommonPlace(b) || n < 1) return;
  const line = `${p.name} brought ${n} portion${n === 1 ? '' : 's'} of meat from the household's cull to the ${b.type}.`;
  addEvent(w, 'social', line, [p.id], p.x, p.y);
  addLog(w, p, 'social', line);
  delete p.culled; // what she still carries is the household's share
}

/** The count of cull meat lapses with the meat: eaten, put down, or a day old. Called with the livestock, every 120 ticks. */
export function cullTick(w: World): void {
  if (!runs(w) || w.tick % 120 !== 61) return;
  for (const p of w.persons) {
    const c = p.culled;
    if (!c) continue;
    const have = Math.floor((p.inv.meat ?? 0) + (p.inv.pork ?? 0));
    if (!p.alive || have < 1 || w.tick - c.at > CULL_MEAT_HOLD) delete p.culled;
    else if (c.n > have) p.culled = { n: have, at: c.at };
  }
}

/** Load: the three things 298 saves. A remembered mother may be dead; only the shape of her id is checked. */
export function validateCulling(w: World): void {
  const int = (n: unknown): boolean => Number.isSafeInteger(n) && Number(n) >= 0;
  for (const p of w.persons) {
    const c = p.culled;
    if (c !== undefined && (!c || !runs(w) || !int(c.n) || c.n < 1 || !int(c.at) || c.at > w.tick || Object.keys(c).length !== 2)) throw Error('Invalid count of cull meat');
    for (const b of Object.values(p.beliefs)) {
      const s = b.sheep;
      if (!s || (s.born === undefined && s.dam === undefined)) continue;
      if (!runs(w) || !int(s.born) || s.born! > w.tick || (s.dam !== undefined && (!int(s.dam) || s.dam < 1 || s.dam === b.id))) throw Error('Invalid remembered age of an animal');
    }
  }
  for (const b of w.piles) {
    const c = b.carcass;
    if (c?.cull !== undefined && (!runs(w) || !REASONS.includes(c.cull) || !c.hhId || !Object.hasOwn(FARM_SPECIES, c.species))) throw Error('Invalid culled body');
  }
}
