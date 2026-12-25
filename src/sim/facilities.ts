import { completedTool, successfulUse } from './tool_pride';
import { ageYears } from './people';
import { practiceGain } from './experiment';
import {mineDepositProblem} from './recovered_workshops';
import {hasCellars,cellarAccepts} from './cellars';
import {recipeAvailable} from './recipes';
import { recordWorkshopOutput } from './settlement_economy';
import {preservationStartBlocker,preservationCanAdvance,preservationReady} from './preservation';
import { hasOffcuts, recoveredOffcuts } from './offcuts';
import { techniqueBlocker, techniqueLacking, trialAllowed, trialFinished } from './techniques';
import { runsRulesVersion } from './rulesversion';
import { openToAll } from './open_workplaces';
import { hasKnownRation, knownHungryDependant } from './known_ration';
import { notePractice, onSharedWork } from './apprentice';
import { DAY, GRANARY_NEGLECT_MULT, GRANARY_SPOIL, GRANARY_TEND_EVERY, SKILL_GAIN, SKILL_MAX, WEIGHT } from './constants';
import { addItem, ledgerConsume, ledgerCreate, weightOf, takeFrom, foodUnits } from './economy';
import { addEvent, addFx, addLog } from './events';
import { newCart } from './carts';
import { RECIPE_BY_ID, acceptedAt, isFacilityType, newOps, recipesAt } from './recipes';
import type { Recipe } from './recipes';
import { largerBatches } from './oven_load';
import { personById } from './registry';
import { affinityOf } from './relations';
import { benchTool, mintTool, recipeToolMultiplier, wearTool } from './tools';
import { bestOf } from './toolreg';
import { hasBenchAccess, heldAtSight, runsSeenBuilders, sharesAtSight } from './bench_access';
import type { Building, BuildingType, Earmark, FacilitySnapshot, FacilityState, Items, ItemKind, Job, Person, Source, World } from './types';
import { SPOIL_SHARE, keyAt, keyMix, keyUnit, keyedOn, spoilPrefix } from './keyed_draws';

/** A batch nobody has worked on for this long is shelved: its inputs go back on the shelves unharmed. */
export const STALL_LIMIT = DAY * 2;
// Rules 50: a batch left in its work phase is not lost to its own maker. Before 50 any job under way answered every operate with
// "a batch is already under way", so a person called away mid-batch (thirst, a wolf, night) could never come back to it, and the
// batch sat until the stall limit shelved it: the 45-day chain audits show kilns "busy" for days with nothing being made.
// The maker may get back to their own batch at any time; anyone with access may pick up a batch nobody has worked for
// RESUME_AFTER ticks. Nothing is drawn from the shelves again: the job keeps its inputs, its progress and its client.
export const RESUME_AFTER = 300;
let batchResume = true;
/** Lab switch `rich-no-batch-resume`: a batch under way blocks every operate as before 50; no effect below 50. */
export function setBatchResume(on: boolean): void {
  batchResume = on;
}
export const batchResumeOn = (): boolean => batchResume;
export const hasBatchResume = (world: World): boolean => batchResume && world.settings.dynamics === 'rich' && runsRulesVersion(world, 50);
let requiredToolRecovery = true;
export const requiredToolRecoveryOn = (): boolean => requiredToolRecovery;
export function setRequiredToolRecovery(on: boolean): void { requiredToolRecovery = on; }
export const hasRequiredToolRecovery = (world: World): boolean => requiredToolRecovery && world.settings.dynamics === 'rich' && runsRulesVersion(world, 61);
/** Is this the job that `p` may get back to: the same recipe, still being worked, theirs or abandoned long enough? */
export function resumableJob(world: World, b: Building, p: Person, r: Recipe): boolean {
  const job = b.ops?.job;
  if (!hasBatchResume(world) || !job || job.phase !== 'work' || (RECIPE_BY_ID[job.recipe]?.scaleOf ?? job.recipe) !== r.id) return false;
  if (!mayUse(world, p, b)) return false;
  return job.client === p.id || world.tick - job.lastWork > RESUME_AFTER;
}
/** Finished goods and delivered inputs are held for whoever they belong to this long, then become the workplace's own stock. */
export const EARMARK_TERM = Math.round(DAY * 1.5);

export function opsOf(b: Building): FacilityState | null {
  if (!isFacilityType(b.type)) return null;
  if (!b.ops) b.ops = newOps();
  return b.ops;
}

// ───────────────────────── who may use a workplace ─────────────────────────
export type AccessLevel = 'owner' | 'communal' | 'builder' | 'friend' | 'none';

/**
 * Ownership and access, as documented in docs/ECONOMY.md:
 *   – a workplace laid out by one household belongs to it; one built by several (no household with a clear majority of the effort) belongs to everyone;
 *   – owners and communal workplaces are open to everybody they belong to;
 *   – a household that did at least a fifth of the building work may use it too;
 *   – anyone else may use it if one of the owners counts them a friend (affinity of 12 or more) — and the goods they bring and make remain theirs.
 */
export function accessLevel(world: World, p: Person, b: Building): AccessLevel {
  const earned = earnedAccess(world, p, b);
  // rules 207 (open_workplaces.ts): a workplace is open to everyone; somebody with no earned access comes in as a guest, at the level
  // a friend of the household already has: what they bring and make is theirs, and the workplace's own stock is not
  return earned === 'none' && openToAll(world, b.type) ? 'friend' : earned;
}

/** The access a person has by ownership, by having built, or by friendship: every level before rules 207, and still what decides whose the stock is. */
export function earnedAccess(world: World, p: Person, b: Building): AccessLevel {
  if (b.hhId === 0) return 'communal';
  if (p.hhId === b.hhId) return 'owner';
  const share = b.ops?.builders[p.hhId] ?? 0;
  if (share >= 0.2) return 'builder';
  for (const q of world.persons) if (q.alive && q.hhId === b.hhId && affinityOf(p, q.id) >= 12 && affinityOf(q, p.id) >= 6) return 'friend';
  return 'none';
}

export function mayUse(world: World, p: Person, b: Building): boolean {
  return accessLevel(world, p, b) !== 'none';
}

/** Is the workplace's own stock (not earmarked for anyone) open to this person? */
function houseStockOpen(level: AccessLevel): boolean {
  return level === 'owner' || level === 'communal' || level === 'builder';
}

// ───────────────────────── stock accounting inside a workplace ─────────────────────────
function liveEarmarks(world: World, ops: FacilityState): Earmark[] {
  return ops.earmarks.filter((e) => e.until > world.tick && e.n > 0);
}

function earmarkedTotal(world: World, ops: FacilityState, item: ItemKind): number {
  let n = 0;
  for (const e of liveEarmarks(world, ops)) if (e.item === item) n += e.n;
  return n;
}

function earmarkedTo(world: World, ops: FacilityState, item: ItemKind, owner: number): number {
  let n = 0;
  for (const e of liveEarmarks(world, ops)) if (e.item === item && e.owner === owner) n += e.n;
  return n;
}

/** How many units of `item` in this store this person may take or use right now. */
export function usableUnits(world: World, b: Building, p: Person, item: ItemKind): number {
  const have = b.store.items[item] ?? 0;
  const ops = b.ops;
  if (!ops) return have;
  const level = accessLevel(world, p, b);
  const mine = Math.min(have, earmarkedTo(world, ops, item, p.id));
  const free = Math.max(0, have - earmarkedTotal(world, ops, item));
  return Math.min(have, mine + (houseStockOpen(level) ? free : 0));
}

/** Take `n` units of `item` for a person's use from the store, earmarked units first. */
function drawStock(world: World, b: Building, p: Person, item: ItemKind, n: number): number {
  const ops = b.ops!;
  const m = Math.min(n, usableUnits(world, b, p, item));
  if (m <= 0) return 0;
  let left = m;
  for (const e of ops.earmarks) {
    if (left <= 0) break;
    if (e.item !== item || e.owner !== p.id || e.until <= world.tick) continue;
    const t = Math.min(e.n, left);
    e.n -= t;
    left -= t;
  }
  ops.earmarks = ops.earmarks.filter((e) => e.n > 0);
  takeFrom(b.store.items, item, m);
  return m;
}

export function addEarmark(world: World, b: Building, e: Omit<Earmark, 'until'> & { term?: number }): void {
  const ops = opsOf(b);
  if (!ops) return;
  const until = world.tick + (e.term ?? EARMARK_TERM);
  const found = ops.earmarks.find((x) => x.kind === e.kind && x.item === e.item && x.owner === e.owner && x.until > world.tick);
  if (found) {
    found.n += e.n;
    found.until = until;
  } else ops.earmarks.push({ kind: e.kind, item: e.item, n: e.n, owner: e.owner, until, reason: e.reason });
}

function expireEarmarks(world: World, ops: FacilityState): void {
  if (!ops.earmarks.length) return;
  ops.earmarks = ops.earmarks.filter((e) => e.until > world.tick && e.n > 0);
}

/** Keep earmarks honest when the store has lost goods (spoilage, collapse): nobody can hold a claim on more than is there. */
function trimEarmarks(b: Building): void {
  const ops = b.ops;
  if (!ops) return;
  const byItem: Record<string, number> = {};
  for (const e of ops.earmarks) byItem[e.item] = (byItem[e.item] ?? 0) + e.n;
  for (const k of Object.keys(byItem)) {
    const have = b.store.items[k as ItemKind] ?? 0;
    let over = byItem[k] - have;
    if (over <= 0) continue;
    for (let i = ops.earmarks.length - 1; i >= 0 && over > 0; i--) {
      const e = ops.earmarks[i];
      if (e.item !== k) continue;
      const t = Math.min(e.n, over);
      e.n -= t;
      over -= t;
    }
  }
  ops.earmarks = ops.earmarks.filter((e) => e.n > 0);
}

// ───────────────────────── what goes in and out of a workplace's store ─────────────────────────
/** May this person put this item into the building's store (the store is for the work done there)? */
export function mayDeposit(b: Building, item: ItemKind): boolean {
  if(b.type==='cellar')return cellarAccepts(item);
  if (!b.ops) return true;
  return acceptedAt(b.type).includes(item);
}

/** A deposit by someone who is not of the owning household is theirs to use in their own batch. */
export function noteDeposit(world: World, b: Building, p: Person, item: ItemKind, n: number): void {
  if (n <= 0) return;
  const ops = b.ops;
  if (!ops) return;
  if (b.type === 'granary') {
    const sh = (ops.shares[p.hhId] ??= {});
    sh[item] = (sh[item] ?? 0) + n;
    return;
  }
  const level = accessLevel(world, p, b);
  if (level === 'friend' || level === 'builder') addEarmark(world, b, { kind: 'in', item, n, owner: p.id, reason: 'brought for their own batch' });
}

/** How many units this person may take out of the building's store. */
export function withdrawAllowance(world: World, b: Building, p: Person, item: ItemKind, want: number): number {
  const ops = b.ops;
  const have = b.store.items[item] ?? 0;
  if (!ops) return Math.min(want, have);
  if (b.type === 'granary') {
    const share = ops.shares[p.hhId]?.[item] ?? 0;
    let allow = share;
    // an emergency ration: anyone starving, or with a starving child in the house, may take a little beyond their share
    if (allow < want && (p.needs.hunger < 25 || hasHungryDependent(world, p)) && accessLevel(world, p, b) !== 'none') allow = Math.max(allow, Math.min(3, have));
    return Math.min(want, have, allow);
  }
  if (b.type === 'hall') return Math.min(want, have, accessLevel(world, p, b) === 'none' ? 0 : have);
  const lvl = accessLevel(world, p, b);
  if (lvl === 'none') return 0;
  return Math.min(want, usableUnits(world, b, p, item));
}

function hasHungryDependent(world: World, p: Person): boolean {
  if (hasKnownRation(world)) return knownHungryDependant(world, p); // rules 177: what the person knows of a housemate, not their live state
  return world.persons.some((q) => q.alive && q.hhId === p.hhId && q.id !== p.id && q.needs.hunger < 30 && (ageYears(world, q) < 16 || q.health < 60));
}

/** Called after a person has taken goods out. Keeps earmarks and granary shares in step. */
export function noteWithdraw(world: World, b: Building, p: Person, item: ItemKind, n: number): void {
  const ops = b.ops;
  if (!ops || n <= 0) return;
  if (b.type === 'granary') {
    const sh = (ops.shares[p.hhId] ??= {});
    let left = n;
    const own = Math.min(sh[item] ?? 0, left);
    sh[item] = (sh[item] ?? 0) - own;
    left -= own;
    if (left > 0) {
      // an emergency ration: it comes out of the shares of those with the most, and is owed
      let guard = 0;
      while (left > 0 && guard++ < 20) {
        let rich = 0;
        let best = 0;
        for (const hid of Object.keys(ops.shares)) {
          const v = ops.shares[Number(hid)][item] ?? 0;
          if (v > best && Number(hid) !== p.hhId) {
            best = v;
            rich = Number(hid);
          }
        }
        if (!rich) break;
        ops.shares[rich][item] = best - 1;
        left--;
      }
    }
    for (const hid of Object.keys(ops.shares)) {
      const sh2 = ops.shares[Number(hid)];
      if ((sh2[item] ?? 0) <= 0) delete sh2[item];
    }
    return;
  }
  // earmarked goods leave the claim with the person who took them
  let left = n;
  for (const e of ops.earmarks) {
    if (left <= 0) break;
    if (e.item === item && e.owner === p.id) {
      const t = Math.min(e.n, left);
      e.n -= t;
      left -= t;
    }
  }
  ops.earmarks = ops.earmarks.filter((e) => e.n > 0);
}

// ───────────────────────── spoilage (called from the world's slow process) ─────────────────────────
/** Multiplier on how fast perishable goods go off in this building. */
export function spoilMultiplier(world: World, b: Building): number {
  if(hasCellars(world)&&b.type==='cellar'&&b.condition>0)return 0.15;
  if (b.type === 'granary') {
    const ops = b.ops;
    const tended = ops ? world.tick - Math.max(ops.tended, b.builtTick) < GRANARY_TEND_EVERY : true;
    return tended ? GRANARY_SPOIL : GRANARY_NEGLECT_MULT;
  }
  return 1;
}

/** Granary shares follow losses: the spoilage falls on households in proportion to what they have in the bins. */
export function noteSpoiled(world: World, b: Building, item: ItemKind, lost: number): void {
  const ops = b.ops;
  if (!ops || b.type !== 'granary' || lost <= 0) return;
  for (let i = 0; i < lost; i++) {
    let total = 0;
    for (const hid of Object.keys(ops.shares)) total += ops.shares[Number(hid)][item] ?? 0;
    if (total <= 0) break;
    let pick = (keyedOn(world, 'spoilage') ? keyUnit(keyMix(spoilPrefix(keyAt(world, 'spoilage', world.tick), SPOIL_SHARE, b.id, item), i)) : world.rng.next()) * total; // rules 256 (keyed_draws.ts)
    for (const hid of Object.keys(ops.shares)) {
      const v = ops.shares[Number(hid)][item] ?? 0;
      if (pick < v) {
        ops.shares[Number(hid)][item] = v - 1;
        break;
      }
      pick -= v;
    }
  }
  for (const hid of Object.keys(ops.shares)) {
    const sh = ops.shares[Number(hid)];
    if ((sh[item] ?? 0) <= 0) delete sh[item];
  }
}

/** Anything in the granary's bins that no household owns (grain from before the shares, or left by a household that is gone) is the commons'. */
export function commonsStock(b: Building, item: ItemKind): number {
  const ops = b.ops;
  if (!ops) return 0;
  let owned = 0;
  for (const hid of Object.keys(ops.shares)) owned += ops.shares[Number(hid)][item] ?? 0;
  return Math.max(0, (b.store.items[item] ?? 0) - owned);
}

// ───────────────────────── jobs ─────────────────────────
function bump(items: Items, k: ItemKind, n: number): void {
  items[k] = (items[k] ?? 0) + n;
}

export function recipeOf(job: Job): Recipe {
  return RECIPE_BY_ID[job.recipe];
}

/** The rate at which this person's work moves a batch along (1 = a worker of skill 1.0 without the helpful tool). */
export function workRate(world: World, p: Person, r: Recipe, toolMult: number): number {
  const skill = r.skill ? p.skills[r.skill] : 1;
  const tired = p.needs.energy < 25 ? 0.75 : 1;
  const weather = 1 - 0.1 * world.weather.rain;
  return (skill * tired * weather) / toolMult;
}

/** The tool a worker would use for this recipe: one they carry, or one lying on the workshop's rack. */
export function recipeTool(world: World, p: Person, b: Building, r: Recipe): { tool: ReturnType<typeof bestOf>; bench: boolean } {
  if (!r.tool) return { tool: null, bench: false };
  const own = bestOf(world, p.id, r.tool.kind, p.id);
  if (own) return { tool: own, bench: false };
  const t = benchTool(world, p, b.id, r.tool.kind);
  return { tool: t, bench: !!t };
}

export function outputWeight(r: Recipe, world:World): number {
  let w = recoveredOffcuts(world,r)*WEIGHT.offcuts;
  for (const k of Object.keys(r.outputs) as ItemKind[]) w += (r.outputs[k] ?? 0) * WEIGHT[k];
  if (r.toolOut) w += WEIGHT[r.toolOut.kind];
  return w;
}

function storeFreeWeight(b: Building): number {
  return b.store.cap - weightOf(b.store.items);
}

function depositOf(world: World, b: Building): Source | null {
  const id = b.ops?.depositId ?? 0;
  if (!id) return null;
  const e = world.byId.get(id);
  return e && e.ent === 'source' ? e : null;
}

/** Why this person cannot start this recipe here right now ('' if they can). The text is what the inspector shows. */
export function startBlocker(world: World, b: Building, p: Person, r: Recipe, trial = false): string {
  if(!recipeAvailable(world,r))return 'this recipe is not available under these rules';
  const accessibleFood=r.preservation?foodUnits(Object.fromEntries(Object.keys(b.store.items).map(k=>[k,usableUnits(world,b,p,k as ItemKind)]))):0;
  const preservationBlock=preservationStartBlocker(world,p,r,accessibleFood);
  if(preservationBlock)return preservationBlock;
  const ops = opsOf(b);
  if (!ops) return 'not a workplace';
  if (r.at !== b.type) return 'wrong kind of workplace';
  const technique = techniqueBlocker(world,p,r.id);
  // rules 52: a trial of the procedure, when the person may try it untaught, is not blocked by not knowing it
  if(technique&&!(trial&&trialAllowed(world,p,techniqueLacking(world,p,r.id)!)))return technique;
  if (ops.job && !resumableJob(world, b, p, r)) return ops.job.phase === 'burn' ? 'the fire is already burning a batch' : ops.job.phase === 'ready' ? 'finished goods are waiting for room' : 'a batch is already under way';
  if (!mayUse(world, p, b)) return 'not theirs to use';
  if (b.condition < 12) return 'too run down to use';
  if (r.tool?.required) {
    const own = bestOf(world, p.id, r.tool.kind, p.id);
    const bench = bestOf(world, b.id, r.tool.kind, p.id);
    if (!own && !(bench && !(bench.loan && bench.loan.borrower !== p.id && bench.loan.due > world.tick))) return `needs a ${r.tool.kind === 'pick' ? 'pickaxe' : r.tool.kind}`;
  }
  const need: Items = {};
  for (const k of Object.keys(r.inputs) as ItemKind[]) bump(need, k, r.inputs[k] ?? 0);
  for (const k of Object.keys(r.fuel) as ItemKind[]) bump(need, k, r.fuel[k] ?? 0);
  for (const k of Object.keys(need) as ItemKind[]) {
    const have = usableUnits(world, b, p, k);
    if (have < (need[k] ?? 0)) return `lacks ${(need[k] ?? 0) - have} ${k}`;
  }
  if (r.fromDeposit) {
    const problem=mineDepositProblem(world,b);if(problem)return problem;
    const dep = depositOf(world, b);
    if (!dep) return b.type==='mine'?'no ore vein to mine':'no stone outcrop to cut';
    if (dep.amount - dep.reserved < r.fromDeposit.n) return b.type==='mine'?'the vein is worked out':'the outcrop is worked out';
  }
  const out = outputWeight(r,world);
  if (out > 0 && storeFreeWeight(b) < out) {
    // inputs leave the store when the job starts, so they free up room
    const freed = weightOfList(r.inputs) + weightOfList(r.fuel);
    if (storeFreeWeight(b) + freed < out) return 'no room in the store for the product';
  }
  return '';
}

function weightOfList(items: Items): number {
  let w = 0;
  for (const k of Object.keys(items) as ItemKind[]) w += (items[k] ?? 0) * WEIGHT[k];
  return w;
}

/** Start a batch. Inputs and fuel leave the shelves (they still exist: they are held by the batch). Returns an error text or null. */
export function startJob(world: World, b: Building, p: Person, r: Recipe, client: number, purpose: string, destSite = 0, trial = false): string | null {
  if(r.preservation&&(!Number.isSafeInteger(client)||client<=0))return 'a preservation batch needs an identified owner';
  // rules 50: getting back to a batch under way is not starting one; the job stands as it is
  if (resumableJob(world, b, p, r)) return null;
  // rules 249 (oven_load.ts): the largest batch the shelves cover, the base batch when none of the larger ones can be started
  for (const bigger of largerBatches(world, r)) {
    if (!startBlocker(world, b, p, bigger, trial)) { r = bigger; break; }
  }
  const why = startBlocker(world, b, p, r, trial);
  if (why) return why;
  const ops = opsOf(b)!;
  const held: Items = {};
  for (const k of Object.keys(r.inputs) as ItemKind[]) {
    const m = drawStock(world, b, p, k, r.inputs[k] ?? 0);
    if (m > 0) bump(held, k, m);
  }
  for (const k of Object.keys(r.fuel) as ItemKind[]) {
    const m = drawStock(world, b, p, k, r.fuel[k] ?? 0);
    if (m > 0) bump(held, k, m);
  }
  if (r.fromDeposit) {
    const dep = depositOf(world, b);
    if (dep) {
      dep.amount -= r.fromDeposit.n;
      bump(held, r.fromDeposit.item, r.fromDeposit.n);
      world.hooks?.onTransfer?.({ from: 'source:' + dep.id, to: 'building:' + b.id, item: r.fromDeposit.item, n: r.fromDeposit.n, reason: b.type==='mine'?'extracted from the vein':'cut from the outcrop' });
    }
  }
  const job: Job = {
    recipe: r.id,
    client,
    purpose,
    destSite,
    phase: 'work',
    started: world.tick,
    lastWork: world.tick,
    progress: 0,
    total: r.work,
    burnLeft: 0,
    burnTotal: r.burn,
    held,
    workers: {},
    blocked: '',
    ...(trial && techniqueLacking(world, p, r.id) ? { trial: p.id } : {}),
  };
  ops.job = job;
  world.hooks?.onProduction?.('batchStarted', r.id, 1, undefined, b);
  ops.lastBlocker = '';
  return null;
}

/** Can this person lend a hand to the batch under way? */
export function joinBlocker(world: World, b: Building, p: Person): string {
  const job = b.ops?.job;
  if (!job) return 'nothing is being made';
  const r = recipeOf(job);
  if(!recipeAvailable(world,r))return 'this recipe is not available under these rules';
  if (job.phase !== 'work') return job.phase === 'burn' ? r.passive?'it is fermenting; there is nothing to do but wait':r.preservation==='dry'?'it is drying; there is nothing to do but wait':'it is burning; there is nothing to do but wait' : 'finished, waiting for room';
  const technique = techniqueBlocker(world,p,r.id);
  if(technique)return technique;
  if (!mayUse(world, p, b)) return 'not theirs to use';
  if (r.tool?.required && !bestOf(world, p.id, r.tool.kind, p.id) && !bestOf(world, b.id, r.tool.kind, p.id)) return `needs a ${r.tool.kind}`;
  const busy = Object.keys(b.ops!.present).filter((k) => world.tick - b.ops!.present[Number(k)] < 20 && Number(k) !== p.id).length;
  if (busy >= r.workers) return 'as many people as can work on it are already at it';
  return '';
}

/** One tick of work on the running batch. Returns whether it is still going. */
export function workJob(world: World, b: Building, p: Person): 'continue' | 'worked' | 'stopped' | 'missing_tool' | 'preservation_failed' | 'workshop_blocked' {
  const ops = b.ops;
  const job = ops?.job;
  if (!ops || !job || job.phase !== 'work') return 'stopped';
  const r = recipeOf(job);
  if(!recipeAvailable(world,r))return 'stopped';
  if(b.type==='mine'||b.type==='mill'||b.type==='brewery'){
    const dx=Math.max(b.x-p.x,0,p.x-(b.x+b.w)),dy=Math.max(b.y-p.y,0,p.y-(b.y+b.h));
    if(!mayUse(world,p,b)||b.condition<12||Math.hypot(dx,dy)>1.5){ops.lastBlocker='the workshop is no longer accessible, standing or within reach';return 'workshop_blocked';}
  }
  if(r.preservation){
    if(!mayUse(world,p,b)){ops.lastBlocker='the rack is no longer theirs to use';return 'preservation_failed';}
    if(!preservationCanAdvance(world,b))return 'preservation_failed';
  }
  if(techniqueBlocker(world,p,r.id)&&job.trial!==p.id)return 'stopped';
  const { tool } = recipeTool(world, p, b, r);
  // The last tick a tool survives is valid work. Once absent, paid inputs/progress wait for a replacement.
  if (hasRequiredToolRecovery(world) && r.tool?.required && !tool) return 'missing_tool';
  const mult = r.tool ? recipeToolMultiplier(tool, r.tool.speed) : 1;
  const rate = workRate(world, p, r, mult);
  job.progress += rate;
  job.lastWork = world.tick;
  job.workers[p.id] = (job.workers[p.id] ?? 0) + 1;
  ops.present[p.id] = world.tick;
  world.hooks?.onProduction?.('batchWork', r.id);
  ops.contributions[p.id] = (ops.contributions[p.id] ?? 0) + 1;
  ops.lastRun = world.tick;
  if (tool && r.tool) {
    if (rate > 0) successfulUse(world,p,tool);
    wearTool(world, tool, 1);
  }
  if (job.progress >= job.total) {
    endWorkPhase(world, b, p);
    return 'worked';
  }
  return 'continue';
}

function endWorkPhase(world: World, b: Building, worker: Person): void {
  const ops = b.ops!;
  const job = ops.job!;
  const r = recipeOf(job);
  if (r.burn > 0) {
    // light the fire: fuel is spent now
    for (const k of Object.keys(r.fuel) as ItemKind[]) {
      const n = Math.min(job.held[k] ?? 0, r.fuel[k] ?? 0);
      if (n > 0) {
        takeFrom(job.held, k, n);
        ledgerConsume(world, k, n, 'burned as fuel');
        bump(ops.consumed, k, n);
      }
    }
    job.phase = 'burn';
    job.burnLeft = r.burn;
    if(r.preservation!=='dry'&&!r.passive)addFx(world, 'smoke', b.x + b.w / 2, b.y + 0.3, b.id);
    return;
  }
  finishJob(world, b, worker);
}

/** Per-tick upkeep of a workplace: the fire burns on without anybody there, stalled batches are shelved, claims lapse. */
export function facilityTick(world: World, b: Building): void {
  const ops = b.ops;
  if (!ops) return;
  const job = ops.job;
  if (job && preservationCanAdvance(world,b)) {
    if (job.phase === 'burn') {
      job.burnLeft--;
      if (job.burnLeft <= 0) finishJob(world, b);
    } else if (job.phase === 'ready') {
      if ((world.tick + b.id) % 30 === 0) finishJob(world, b);
    } else if (job.phase === 'work' && !recipeOf(job).preservation && world.tick - job.lastWork > STALL_LIMIT) {
      shelveJob(world, b, 'nobody came back to it');
    }
  }
  if ((world.tick + b.id) % 60 === 0) {
    expireEarmarks(world, ops);
    trimEarmarks(b);
    for (const k of Object.keys(ops.present)) if (world.tick - ops.present[Number(k)] > 400) delete ops.present[Number(k)];
  }
}

/** A batch nobody finishes: its inputs go back on the shelves (recorded), nothing is lost. */
export function shelveJob(world: World, b: Building, why: string): void {
  const ops = b.ops;
  const job = ops?.job;
  if (!ops || !job) return;
  const r = recipeOf(job);
  // Perishable paid work cannot become fresh raw stock by cancellation.
  if(r.preservation){job.blocked=why+'; the paid batch remains on the rack';ops.lastBlocker=job.blocked;return;}
  for (const k of Object.keys(job.held) as ItemKind[]) {
    const n = job.held[k] ?? 0;
    if (n <= 0) continue;
    addItem(b.store.items, k, n);
  }
  addEvent(world, 'work', `A batch of ${r.label} at the ${b.type.replace('_', ' ')} was set aside (${why}); its materials went back on the shelves.`, [], b.x + b.w / 2, b.y + b.h / 2);
  ops.job = null;
  ops.lastBlocker = why;
  world.hooks?.onProduction?.('batchAbandoned', r.id, 1, why);
}

/** The batch is done: inputs are used up, products appear in the store and are held for whoever asked for them. */
export function finishJob(world: World, b: Building, worker?: Person): boolean {
  const ops = b.ops;
  const job = ops?.job;
  if (!ops || !job) return false;
  const r = recipeOf(job);
  if(!preservationReady(world,job,r))return false;
  const offcuts = recoveredOffcuts(world,r);
  const out = outputWeight(r,world);
  // the held inputs are not in the store, so the product needs its own room
  if (out > 0 && storeFreeWeight(b) < out && !r.cartOut) {
    job.phase = 'ready';
    job.blocked = 'the store is full: there is no room for the finished goods';
    ops.lastBlocker = job.blocked;
    return false;
  }
  // fuel for recipes with no separate burn phase is spent now
  for (const k of Object.keys(r.fuel) as ItemKind[]) {
    const n = Math.min(job.held[k] ?? 0, r.fuel[k] ?? 0);
    if (n > 0) {
      takeFrom(job.held, k, n);
      ledgerConsume(world, k, n, 'burned as fuel');
      bump(ops.consumed, k, n);
    }
  }
  // inputs: the part that becomes product is used, the rest is waste (both recorded)
  const stuff = r.fromDeposit ? [] : (Object.keys(r.inputs) as ItemKind[]);
  for (const k of stuff) {
    const n = Math.min(job.held[k] ?? 0, r.inputs[k] ?? 0);
    if (n <= 0) continue;
    takeFrom(job.held, k, n);
    const recovered = k==='wood'?Math.min(n,offcuts*0.5):0;
    const waste = Math.max(0,Math.min(n, r.waste[k] ?? 0)-recovered);
    if (n - waste - recovered > 0) ledgerConsume(world, k, n - waste - recovered, `used in ${r.label}`);
    if (recovered > 0) ledgerConsume(world,k,recovered,`converted to recoverable offcut fuel from ${r.label}`);
    if (waste > 0) {
      ledgerConsume(world, k, waste, `wasted: ${r.wasteWhy}`);
      ops.wasted[r.wasteWhy] = (ops.wasted[r.wasteWhy] ?? 0) + waste;
    }
    bump(ops.consumed, k, n);
  }
  // anything else still held (should not happen) returns to the shelves
  for (const k of Object.keys(job.held) as ItemKind[]) {
    const n = job.held[k] ?? 0;
    if (n <= 0) continue;
    if (r.fromDeposit && k === r.fromDeposit.item) continue;
    addItem(b.store.items, k, n);
    delete job.held[k];
  }
  const client = job.client;
  const clientP = personById(world, client);
  // rules 52 (techniques.ts): a batch run untaught counts as an attempt; the inputs above are spent either way, and only the
  // attempt that works out the procedure goes on to make the goods
  if (job.trial) {
    const trialist = personById(world, job.trial);
    const kind = trialist ? techniqueLacking(world, trialist, r.id) : undefined;
    if (kind && trialist) {
      const spent: Items = {};
      for (const k of Object.keys(r.inputs) as ItemKind[]) if ((r.inputs[k] ?? 0) > 0) spent[k] = r.inputs[k];
      for (const k of Object.keys(r.fuel) as ItemKind[]) if ((r.fuel[k] ?? 0) > 0) spent[k] = (spent[k] ?? 0) + (r.fuel[k] ?? 0);
      if (!trialFinished(world, trialist, kind, spent, b.type.replace('_', ' '))) {
        world.hooks?.onProduction?.('batchFailed', r.id, 1, 'failed technique trial');
        ops.wasted['a failed attempt'] = (ops.wasted['a failed attempt'] ?? 0) + 1;
        ops.job = null;
        ops.lastBlocker = '';
        return true;
      }
    }
  }
  // products
  if (r.fromDeposit) {
    const n = job.held[r.fromDeposit.item] ?? 0;
    if (n > 0) {
      addItem(b.store.items, r.fromDeposit.item, n);
      bump(ops.produced, r.fromDeposit.item, n);
      recordWorkshopOutput(world,b,r.fromDeposit.item,n);
      if (client) addEarmark(world, b, { kind: 'out', item: r.fromDeposit.item, n, owner: client, reason: job.purpose });
    }
    delete job.held[r.fromDeposit.item];
  }
  const outputs:Items=offcuts?{...r.outputs,offcuts}:r.outputs;
  for (const k of Object.keys(outputs) as ItemKind[]) {
    // what is cut from a deposit was moved above, not made: it must not be created a second time
    if (r.fromDeposit && r.fromDeposit.item === k) continue;
    const n = outputs[k] ?? 0;
    if (n <= 0) continue;
    addItem(b.store.items, k, n);
    ledgerCreate(world, k, n, k==='offcuts'?`recovered fuel from ${r.label}`:`made ${r.label}`);
    bump(ops.produced, k, n);
    recordWorkshopOutput(world,b,k,n);
    if (client) addEarmark(world, b, { kind: 'out', item: k, n, owner: client, reason: job.purpose });
  }
  if (r.toolOut) {
    const ownerHh = clientP ? clientP.hhId : b.hhId;
    const maker = Object.keys(job.workers).map(Number).sort((x, y) => (job.workers[y] ?? 0) - (job.workers[x] ?? 0))[0] ?? 0;
    const made=mintTool(world, r.toolOut.kind, r.toolOut.tier, ownerHh, b.id, b.store.items, maker, `made ${r.label}`);
    if (worker && worker.id === maker) completedTool(world, worker, made);
    if(made.textile&&r.toolOut.textileMaterial)made.textile.material=r.toolOut.textileMaterial;
    bump(ops.produced, r.toolOut.kind, 1);
    recordWorkshopOutput(world,b,r.toolOut.kind,1);
    if (client) addEarmark(world, b, { kind: 'out', item: r.toolOut.kind, n: 1, owner: client, reason: job.purpose });
  }
  if (r.cartOut) {
    const ownerHh = clientP ? clientP.hhId : b.hhId;
    newCart(world, b.doorX + 0.5, b.doorY + 0.5, ownerHh);
    world.hooks?.onProduction?.('output', 'cart', 1, undefined, b);
  }
  // effect on the workplace itself
  if (r.id === 'tend_granary') ops.tended = world.tick;
  world.hooks?.onProduction?.('batchCompleted', r.id);
  ops.batches++;
  ops.lastRun = world.tick;
  // skill comes from finished work: everyone who put in a fair share learns a little, less the better they already are
  if (r.skill) {
    const total = Object.values(job.workers).reduce((s, v) => s + v, 0) || 1;
    for (const k of Object.keys(job.workers)) {
      const q = personById(world, Number(k));
      if (!q || job.workers[Number(k)] / total < 0.2) continue;
      const base = SKILL_GAIN[r.skill as keyof typeof SKILL_GAIN] ?? 0.012;
      const gain = base * Math.max(0.15, (SKILL_MAX - q.skills[r.skill]) / (SKILL_MAX - 0.7));
      q.skills[r.skill] = Math.min(SKILL_MAX, q.skills[r.skill] + practiceGain(world, gain));
      notePractice(world, q, r.skill, gain);
    }
    // a job done together is where a tradesperson may take on an apprentice (rich only)
    const together = Object.keys(job.workers)
      .map((k) => personById(world, Number(k)))
      .filter((q): q is Person => !!q && q.alive);
    onSharedWork(world, together, r.skill);
  }
  // who did it
  const names = Object.keys(job.workers)
    .map((k) => personById(world, Number(k))?.name)
    .filter((n): n is string => !!n);
  const doers = names.length ? names.slice(0, 2).join(' and ') : 'Someone';
  addEvent(world, 'work', `${doers} finished ${r.label} at the ${b.type.replace('_', ' ')}.`, Object.keys(job.workers).map(Number).slice(0, 3), b.x + b.w / 2, b.y + b.h / 2);
  for (const k of Object.keys(job.workers)) {
    const q = personById(world, Number(k));
    if (q) {
      q.stats.crafted++;
      addLog(world, q, 'work', `Finished ${r.label} at the ${b.type.replace('_', ' ')}.${offcuts?` Recovered ${offcuts} offcut fuel bundle${offcuts>1?'s':''} into its store.`:''}`);
    }
  }
  addFx(world, 'built', b.x + b.w / 2, b.y + b.h / 2, b.id);
  ops.job = null;
  return true;
}

// ───────────────────────── views ─────────────────────────
interface Goods { ins: ReadonlySet<ItemKind>; outs: ReadonlySet<ItemKind> }
const goods: [Map<BuildingType, Goods>, Map<BuildingType, Goods>] = [new Map(), new Map()];
/**
 * What goes into and comes out of the work of a kind of workplace. The recipes are a fixed table, and the one thing about a world
 * that enters is whether offcuts are recovered (offcuts.ts), so each answer is worked out once and never changes.
 */
function goodsAt(world: World, type: BuildingType): Goods {
  const kept = goods[hasOffcuts(world) ? 1 : 0];
  let g = kept.get(type);
  if (g) return g;
  const ins = new Set<ItemKind>();
  const outs = new Set<ItemKind>();
  for (const r of recipesAt(type)) {
    if(recoveredOffcuts(world,r)>0)outs.add('offcuts');
    for (const k of Object.keys(r.inputs) as ItemKind[]) ins.add(k);
    for (const k of Object.keys(r.fuel) as ItemKind[]) ins.add(k);
    for (const k of Object.keys(r.outputs) as ItemKind[]) outs.add(k);
    if (r.toolOut) outs.add(r.toolOut.kind);
  }
  kept.set(type, g = { ins, outs });
  return g;
}

export function facilitySnapshot(world: World, b: Building): FacilitySnapshot | undefined {
  const ops = b.ops;
  if (!ops) return undefined;
  const job = ops.job;
  const inputs: Items = {};
  const output: Items = {};
  const { ins, outs } = goodsAt(world, b.type);
  for (const field in b.store.items) {
    const k = field as ItemKind;
    const n = b.store.items[k] ?? 0;
    if (n <= 0) continue;
    if (outs.has(k)) output[k] = n;
    else if (ins.has(k)) inputs[k] = n;
  }
  const dep = depositOf(world, b);
  const rr = job ? recipeOf(job) : null;
  const seen: FacilitySnapshot = {
    job: job ? (rr?.scaleOf ?? job.recipe) : null,
    progress: job ? Math.min(1, job.progress / Math.max(1, job.total)) : 0,
    burn: job && job.phase !== 'work' && job.burnTotal > 0 ? 1 - Math.max(0, job.burnLeft) / job.burnTotal : 0,
    output,
    inputs,
    blocked: ops.lastBlocker,
    deposit: dep ? dep.amount : -1,
    yields: rr ? { ...rr.outputs, ...(recoveredOffcuts(world,rr)>0?{offcuts:recoveredOffcuts(world,rr)}:{}), ...(rr.fromDeposit ? { [rr.fromDeposit.item]: rr.fromDeposit.n } : {}), ...(rr.toolOut ? { [rr.toolOut.kind]: 1 } : {}) } : {},
    readyAt: job ? (job.phase === 'burn' ? world.tick + job.burnLeft : job.phase === 'ready' ? world.tick : world.tick + Math.max(0, job.total - job.progress) + job.burnTotal) : 0,
    client: job ? job.client : 0,
    tended: ops.tended,
  };
  // rules 257 (bench_access.ts): what is earmarked to whom at this sight
  if (hasBenchAccess(world)) {
    seen.held = heldAtSight(world, ops.earmarks);
    if (runsSeenBuilders(world)) seen.seenBuilders = sharesAtSight(ops.builders);
  }
  return seen;
}

/** Record a reason why nobody could get on (shown in the inspector). */
export function noteBlocker(b: Building, why: string): void {
  if (b.ops) b.ops.lastBlocker = why;
}
