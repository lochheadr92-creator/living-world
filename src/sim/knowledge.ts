import { hasPart } from './personality_rules';
import { hasReviewFix } from './review_fixes';
import { listChanged } from './belief_reads';
import { reconsiderPatch } from './home_maintenance';
import { farmEnabled, speciesOf, maturity } from './farm_species';
import {rememberGrave} from './personal_places';
import {ownedGearRules,ownedGearIn} from './gear_stock';
import { biological, conditionAt, ecologicalSign, hasEcology, rememberedGrowth } from './ecology';
import { deathStory, hasLocalDeath } from './death_knowledge';
import { SOURCE_REGROW, DAY } from './constants';
import { wildPlenty } from './plenty';
import {correctSourceExperience} from './source_learning';
import { checkAccount } from './checked_accounts';
import { glancedItems } from './seen_stock';
import { hasStockObservation, recordStockObservation } from './stock_observation';
import { hasStockCost, retainSimpleInterior } from './stock_cost';
import { facilitySnapshot,usableUnits } from './facilities';
import {textileGoods} from './textile_stock';
import { toolsHeldBy } from './toolreg';
import { noteBeliefWrite } from './transmission';
import { addLog } from './events';
import { SOURCE_NOUN } from './labels';
import { isEmptyFood } from './empty_news';
import { waterIdBase } from './id_ranges';
import { runsRulesVersion } from './rulesversion';
import { interiorHidden, keepUnseenInterior } from './home_interior';
import { confirmedFood } from './wellbeing';
import { ownStoreItems } from './own_stores';
import { compareCounts } from './found_missing';
import { cullsAtAll } from './culling_parts';
import type { SheepMemory } from './livestock';
import type { Belief, BeliefKind, Building, Entity, Items, Person, Plot, Source, Tool, World } from './types';

/** synthetic belief ids for coarse water-access cells (ids below 1e6 are real entities) */
export const WATER_ID_BASE = 1_000_000;
export const ACCESS_CELL = 4;

/** rules 234 (id_ranges.ts): the base is out of the id counter's reach; a world made before keeps one million */
export function waterBeliefId(world: World, cellIdx: number): number {
  return waterIdBase(world) + cellIdx;
}

export function isWaterBeliefId(world: World, id: number): boolean {
  return id >= waterIdBase(world);
}

function blank(id: number, kind: BeliefKind, x: number, y: number, tick: number): Belief {
  return { id, kind, x, y, amount: 0, max: 0, seen: tick, src: 'seen', from: 0, learned: tick };
}

function buildingExterior(e: Building, tick: number): Belief {
  const b = blank(e.id, 'building', e.x + e.w / 2, e.y + e.h / 2, tick);
  b.btype = e.type;
  b.hh = e.hhId;
  b.cond = e.condition;
  b.fuel = e.fuel;
  if (e.hearth) b.hearth = { fuel: null, heat: null, seen: tick };
  return b;
}

function buildingSight(world: World, e: Building, tick: number, held?: Tool[], counted?: Items): Belief {
  const b = buildingExterior(e, tick);
  b.items = counted ?? glancedItems(world, e.store.items, e.store.cap);
  if (e.ops) b.ops = facilitySnapshot(world, e);
  const racked = held ?? toolsHeldBy(world, e.id);
  if (racked.length) b.tools = racked.map(t => t.kind);
  return b;
}

/**
 * Snapshot an entity as it is right now. Used when a person actually observes it. `held`, when given, is toolsHeldBy(world, e.id)
 * as the caller has just read it, so that one sight of a building scans the tool records once.
 */
export function snapshotEntity(world: World, e: Entity, tick: number, held?: Tool[]): Belief | null {
  switch (e.ent) {
    case 'source': {
      const b = blank(e.id, e.type, e.x + 0.5, e.y + 0.5, tick);
      b.amount = e.amount;
      b.max = e.max;
      if (hasEcology(world) && biological(e)) b.ecology = ecologicalSign(conditionAt(world, e.x, e.y));
      return b;
    }
    case 'building': return buildingSight(world, e, tick, held);
    case 'cart': {
      const b = blank(e.id, 'cart', e.x, e.y, tick);
      b.items = glancedItems(world, e.load, e.cap);
      b.state = e.puller ? 'pulled' : 'parked';
      b.hh = e.ownerHh;
      return b;
    }
    case 'site': {
      const b = blank(e.id, 'site', e.x + e.w / 2, e.y + e.h / 2, tick);
      b.btype = e.type;
      b.hh = e.hhId;
      b.need = missingMaterials(e);
      if (e.improvement === 'hearth' && hasPart(world, 'hearth-help')) b.hearthSite = true;
      if (hasReviewFix(world, 'unseen')) b.worked = Math.max(e.lastWorkTick, e.createdTick);
      b.progress = e.workTotal > 0 ? e.work / e.workTotal : 0;
      return b;
    }
    case 'plot': {
      const b = blank(e.id, 'plot', e.x + 0.5, e.y + 0.5, tick);
      b.state = e.state;
      b.progress = e.progress;
      b.hh = e.hhId;
      b.amount = e.stock;
      if (world.settings.dynamics === 'rich' && runsRulesVersion(world, 309) && e.state === 'ripe') b.cropSeeds = e.seedStock;
      if (hasEcology(world)) {
        b.ecology = ecologicalSign(conditionAt(world, e.x, e.y));
        if (e.fallowUntil !== undefined) b.fallowUntil = e.fallowUntil;
      }
      return b;
    }
    case 'pile': {
      const b = blank(e.id, 'pile', e.x + 0.5, e.y + 0.5, tick);
      b.items = glancedItems(world, e.items, 9999);
      if(e.gear){const g=e.gear,t=world.tools.find(t=>t.id===g.toolId);b.items={};b.hh=g.hhId;b.state='gear';b.gear={kind:g.kind,toolId:g.toolId,hhId:g.hhId,readyAt:g.readyAt,state:g.state,checked:g.checked,bodyId:g.bodyId,wear:t?.wear??100,catch:e.items.fish??0};}
      if(e.carcass){b.state='carcass';b.hh=e.carcass.hhId;b.carcassParts={...e.carcass.remaining};
        const species=e.carcass.species;
        if(runsRulesVersion(world,269)&&species!=='deer'&&species!=='wolf')b.carcassLivestock=species;}
      if(e.mealFood)b.hh=e.mealFood.hhId;
      if(e.estate)b.hh=e.estate.hhId;
      return b;
    }
    case 'grave': {
      return blank(e.id, 'grave', e.x + 0.5, e.y + 0.5, tick);
    }
    case 'animal': {
      if(e.sheep){
        const s=e.sheep,b=blank(e.id,'livestock',e.x,e.y,tick);
        // field by field in the order a saved memory has them
        const m={hhId:s.hhId,sex:s.sex} as SheepMemory;
        if(farmEnabled(world)){m.species=speciesOf(e);m.housing=s.housing;m.ready=(s.produceWork??0)>=DAY&&(e.type==='chicken'||(s.lactatingUntil??0)>tick);}
        if(cullsAtAll(world)){m.born=s.born;if(s.parents.length)m.dam=s.parents[0];}
        m.adult=s.growth>=maturity(world,e);m.hungry=s.food<=22;m.thirsty=s.water<=1;m.wool=s.wool;m.tether=s.tether?.condition??0;m.pregnant=!!s.pregnancy;m.breedAfter=s.breedAfter;
        b.sheep=m;
        return b;
      }
      if(e.type==='deer'&&world.settings.dynamics==='rich'&&runsRulesVersion(world,127)){const b=blank(e.id,'prey',e.x,e.y,tick);b.amount=1;b.max=1;return b;}
      const b = blank(e.id, 'danger', e.x, e.y, tick);
      b.amount = 1;
      return b;
    }
    default:
      return null;
  }
}

/** What a site still lacks (required minus delivered minus already used). */
export function missingMaterials(site: { required: Items; delivered: Items; used: Items }): Items {
  const need: Items = {};
  for (const k in site.required) {
    const key = k as keyof Items;
    const m = (site.required[key] ?? 0) - (site.delivered[key] ?? 0) - (site.used[key] ?? 0);
    if (m > 0) need[key] = m;
  }
  return need;
}

/** Store a belief and keep the per-kind index in step. All writes go through here. */
export function putBelief(p: Person, b: Belief): void {
  noteBeliefWrite(); // diagnostics only (transmission.ts); a no-op unless a run has switched them on
  const old = p.beliefs[b.id];
  p.beliefs[b.id] = b;
  listChanged(p, b.kind);
  if (!old) {
    (p.bykind[b.kind] ??= []).push(b.id);
  } else if (old.kind !== b.kind) {
    const arr = p.bykind[old.kind];
    if (arr) arr.splice(arr.indexOf(b.id), 1);
    listChanged(p, old.kind);
    (p.bykind[b.kind] ??= []).push(b.id);
  }
  // Moving animals are remembered as four dated sightings, not a growing global herd map.
  if(b.kind==='livestock')capSightings(p,'livestock',12);
  if(b.kind==='prey')capSightings(p,'prey',4);
}

/**
 * Keep the `keep` freshest sightings of one kind and forget the rest. The candidates are read from the per-kind index and not
 * from a scan of the whole memory (about 800 beliefs, on every sighting of an animal). The result is the same: the index holds
 * exactly the beliefs of that kind (every write and delete goes through putBelief and delBelief), and the order, freshest first
 * and then the higher id, is total because ids are unique, so the sort does not depend on the order it is given.
 */
function capSightings(p: Person, kind: 'livestock' | 'prey', keep: number): void {
  const ids = p.bykind[kind];
  if (!ids || ids.length <= keep) return;
  const sightings = ids.map((id) => p.beliefs[id]).sort((a, b) => b.seen - a.seen || b.id - a.id);
  for (const old of sightings.slice(keep)) delBelief(p, old.id);
}

export function delBelief(p: Person, id: number): void {
  const old = p.beliefs[id];
  if (!old) return;
  delete p.beliefs[id];
  listChanged(p, old.kind);
  const arr = p.bykind[old.kind];
  if (arr) {
    const i = arr.indexOf(id);
    if (i >= 0) arr.splice(i, 1);
  }
}

/** Insert or refresh a belief. Fresher information wins; hearsay never overrides a fresher personal observation. */
export function learn(p: Person, b: Belief): boolean {
  const old = p.beliefs[b.id];
  if (!old) {
    putBelief(p, b);
    return true;
  }
  if (b.seen >= old.seen) putBelief(p, b);
  return false;
}

export function forget(p: Person, id: number): void {
  delBelief(p, id);
}

/** rules 32+: log it when a source the person believed held 2+ units turns out bare or at most half full. */
function noteDepletedSource(world: World, p: Person, e: Source, b: Pick<Belief, 'amount'>): void {
  const old = p.beliefs[e.id];
  if (!old || old.amount < 2) return;
  if (b.amount * 2 > old.amount) return; // still more than half of what they believed
  const age = ((world.tick - old.seen) / 600).toFixed(1);
  const who = old.src === 'told'
    ? `${old.from ? (world.byId.get(old.from) as Person | undefined)?.name ?? 'someone' : 'someone'} had described`
    : 'I had remembered';
  const state = b.amount <= 0 ? 'was bare' : `was down to ${b.amount}`;
  addLog(world, p, 'info', `The ${SOURCE_NOUN[e.type] ?? e.type} ${who} (about ${old.amount}, ${age} min old) ${state} when I got close.`);
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€ looking again at what one has already seen for oneself â”€â”€â”€â”€â”€â”€â”€â”€â”€
//
// Nearly every sight is of something the person saw a moment ago, and the only thing new about it is the date. A second look used
// to build the whole record again and put it in the place of the first. Where the record would come out with the same fields, the
// one they have is brought up to date instead. Three things have to hold, and each is checked:
//   * the record is this person's own first-hand sight of the same thing. Anything told, or found by the loader to lack an origin,
//     is replaced by a new record, as it always was;
//   * the new record would have exactly the same optional fields. The order of fields is part of a save, and a field that appears
//     or goes has its place;
//   * only plain fields of the record itself are written. Things that hold goods (buildings, carts, heaps, sites) always get a new
//     record: what hangs from one (`items`, `need`) can be shared with somebody who was told, and each sight of it stands by itself.
const ownSight = (p: Person, old: Belief | undefined, kind: BeliefKind): old is Belief =>
  old !== undefined && old.src === 'seen' && old.origin === p.id && old.hops === 0 && old.kind === kind;

function seenAgain(world: World, old: Belief): false {
  noteBeliefWrite();
  old.seen = world.tick;
  old.learned = world.tick;
  return false;
}

function observeSource(world: World, p: Person, e: Source, doubts: boolean): boolean {
  const old = p.beliefs[e.id];
  const signed = hasEcology(world) && biological(e);
  const again = ownSight(p, old, e.type) && (old.ecology !== undefined) === signed;
  const b = again ? null : snapshotEntity(world, e, world.tick)!;
  if (b) {
    b.origin = p.id;
    b.hops = 0;
  }
  if (doubts) correctSourceExperience(world,p,e.id,e.amount);
  // rules 107 (checked_accounts.ts): a told account of this place, now seen in person, is held to its teller on grounds
  if (old && old.src === 'told') checkAccount(world, p, old, e.amount, estimatedAmount(world, old));
  if (runsRulesVersion(world, 32)) noteDepletedSource(world, p, e, e);
  let learned = false;
  if (b) learned = learn(p, b);
  else {
    old.x = e.x + 0.5;
    old.y = e.y + 0.5;
    old.amount = e.amount;
    old.max = e.max;
    if (signed) old.ecology = ecologicalSign(conditionAt(world, e.x, e.y));
    seenAgain(world, old);
  }
  const now = b ?? old;
  if (world.hooks?.onNews && isEmptyFood(now)) world.hooks.onNews({ kind: 'direct-empty', beliefId: now.id, seen: now.seen, age: 0, origin: p.id, from: p.id, hops: 0 });
  return learned;
}

function observePlot(world: World, p: Person, e: Plot): boolean {
  const old = p.beliefs[e.id];
  const seeds = world.settings.dynamics === 'rich' && runsRulesVersion(world, 309) && e.state === 'ripe';
  const signed = hasEcology(world);
  const fallow = signed && e.fallowUntil !== undefined;
  if (ownSight(p, old, 'plot') && (old.cropSeeds !== undefined) === seeds && (old.ecology !== undefined) === signed && (old.fallowUntil !== undefined) === fallow
    && !(seeds && e.seedStock === undefined)) {
    old.state = e.state;
    old.progress = e.progress;
    old.hh = e.hhId;
    old.amount = e.stock;
    if (seeds) old.cropSeeds = e.seedStock;
    if (signed) old.ecology = ecologicalSign(conditionAt(world, e.x, e.y));
    if (fallow) old.fallowUntil = e.fallowUntil;
    return seenAgain(world, old);
  }
  const b = snapshotEntity(world, e, world.tick)!;
  b.origin = p.id;
  b.hops = 0;
  return learn(p, b);
}

/**
 * What somebody looking at everything around them finds out once for the whole look, instead of again for each thing in it. Nothing
 * a look does can change either answer from no to yes, and it is thrown away when the look is over.
 */
export interface Look {
  /** toolreg.ts markHolders: does this place hold any tool at all? */
  holds: (holderId: number) => boolean;
  /** source_learning.ts doubtsSource: is there anywhere they once found empty, for a sight of it to correct? */
  doubts: boolean;
}

/** Direct observation of one entity by one person. Returns true if this was new to them. */
export function observe(world: World, p: Person, e: Entity, look?: Look): boolean {
  if (e.ent === 'source') return observeSource(world, p, e, !look || look.doubts);
  if (e.ent === 'plot') return observePlot(world, p, e);
  if (p.taskExperience?.patch && e.ent === 'building') reconsiderPatch(world, p, e);
  if (hasLocalDeath(world) && e.ent==='grave' && e.death && !p.indoors && p.pose!=='sleep' && Math.hypot(p.x-e.x,p.y-e.y)<=10) deathStory(world,p,e.death,'grave');
  if(e.ent==='grave')rememberGrave(world,p,e);
  // One scan of the tool records serves the rack of a building and both counts of owned gear below (it was three scans). Nothing
  // between here and those counts moves, makes or lends a tool: the calls in between only read.
  const gearSeen = ownedGearRules(world,'net')&&(e.ent==='building'||e.ent==='cart'||e.ent==='pile')&&!(e.ent==='pile'&&e.gear);
  const direct = e.ent === 'building' && hasStockObservation(world);
  const hidden = direct && interiorHidden(world, p, e);
  const compact = (direct || gearSeen) && hasStockCost(world);
  if (hidden && compact && !e.ops) {
    const exterior = buildingExterior(e, world.tick);
    if (retainSimpleInterior(exterior, p.beliefs[e.id], gearSeen)) {
      exterior.origin = p.id;
      exterior.hops = 0;
      return learn(p, exterior);
    }
  }
  const held = e.ent === 'building' || gearSeen ? (look && !look.holds(e.id) ? [] : toolsHeldBy(world, e.id)) : undefined;
  // An exact household count replaces a glance at the same contents.
  const own = e.ent === 'building' && !hidden ? ownStoreItems(world, p, e) : null;
  const b = compact && own && e.ent === 'building'
    ? buildingSight(world, e, world.tick, held, own)
    : snapshotEntity(world, e, world.tick, held);
  if (!b) return false;
  if (own) {
    if (e.ent === 'building') compareCounts(world, p, e, p.beliefs[e.id], own); // rules 360
    b.items = own;
    if(p.wellbeing?.scarcity!==undefined)confirmedFood(world,p,e.id,(own.bread??0)+(own.fish??0)+(own.berries??0)+(own.fruit??0));
  }
  if(e.ent==='building'&&world.settings.dynamics==='rich'&&runsRulesVersion(world,124)){
    const goods=textileGoods(world),store=e.store.items;
    let any=false;
    for(let i=0;i<goods.length&&!any;i++)any=(store[goods[i]]??0)>0;
    if(any){
      const items:Items={};
      for(const k of goods)items[k]=usableUnits(world,e,p,k);
      b.textileStock={observer:p.id,items};
    }
  }
  if(e.ent==='building'&&e.hearth){
    if(p.indoors===e.id)b.hearth={...e.hearth,seen:world.tick};
    else if(p.beliefs[e.id]?.hearth)b.hearth={...p.beliefs[e.id].hearth!};
  }
  if (gearSeen && held && compact && !held.length) {
    // Without any tool records neither kind can be held for this household.
    b.gearStock = { observer: p.id, items: { net: 0, trap: 0 } };
  } else if(gearSeen&&held){
    b.gearStock={observer:p.id,items:Object.fromEntries((['net','trap'] as const).map(k=>[k,Math.min(ownedGearIn(held,p,k).length,e.ent==='building'?usableUnits(world,e,p,k):Infinity)]))};
  }
  if (!hidden) recordStockObservation(world, p, e, b);
  if (e.ent === 'building' && (!direct || hidden)) keepUnseenInterior(world, p, e, b);
  b.origin = p.id;
  b.hops = 0;
  return learn(p, b);
}

/** People understand roughly how fast things regrow, so a stale "empty" memory slowly turns hopeful. */
export function estimatedAmount(world: World, b: Belief): number {
  if (b.kind === 'berry_bush' || b.kind === 'fruit_tree' || b.kind === 'wild_grain' || b.kind === 'fish_spot' || b.kind === 'rock') {
    const every = SOURCE_REGROW[b.kind as Source['type']];
    if (every > 0) {
      const gained = Math.floor((world.tick - b.seen) * rememberedGrowth(world, b) * wildPlenty(world, b.kind) / every); // rules 226 (plenty.ts): what is expected follows the faster regrowth
      return Math.min(b.max, b.amount + Math.max(0, gained));
    }
  }
  return b.amount;
}

export function noteFailure(world: World, p: Person, id: number, reason: string): void {
  const f = p.failures[id];
  if (f) {
    delete f.resolved;
    f.tick = world.tick;
    f.reason = reason;
    f.count++;
  } else {
    p.failures[id] = { tick: world.tick, reason, count: 1 };
  }
}

export function recentFailure(world: World, p: Person, id: number, within: number): { tick: number; reason: string; count: number } | undefined {
  const f = p.failures[id];
  if (f && !f.resolved && world.tick - f.tick < within) return f;
  return undefined;
}

/** Operational readers must not mistake retained, corrected route history for a present failure. */
export function currentFailure(world: World, p: Person, id: number): Person['failures'][number] | undefined {
  const f = p.failures[id];
  return f?.resolved && runsRulesVersion(world, 77) ? undefined : f;
}

export function clearFailure(p: Person, id: number): void {
  if(p.failures[id]?.route){p.failures[id].resolved=true;return;}
  delete p.failures[id];
}

export function countBeliefs(p: Person): number {
  let n = 0;
  for (const k in p.bykind) n += p.bykind[k as BeliefKind]?.length ?? 0;
  return n;
}
