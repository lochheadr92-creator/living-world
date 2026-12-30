import { winterFuelRefusal } from './winter_fuel';
import { supplyRefusal } from './domestic_heat';
import { siteCargo } from './build_promises';
import { homeCargo, homeLoadRefusal, homeProject, hasShelterLoad } from './shelter_load';
import { recordCommunityOperation } from './settlement_economy';
import { lift } from './mood';
import { practiceGain } from './experiment';
import { checkGatheringPlace } from './gathering_advice';
import { clearanceBlocker, DISMANTLE_TICKS, takeDownEmptyShelter } from './retire_lean_to';
import { mealEatsWhatItTook, mealLeaves } from './light_pack';
import {recordDoorMeal} from './doorway_meal';
import { nutritionOf } from './bread_feeds';
import { childHeavyTask, CHILD_HEAVY_REASON } from './child_tasks';
import { childWorkBlock, noteChildWork, practiceScale } from './three_ages';
import {hasRods} from './fishing_rods';
import { depositableOutput } from './occupation_storage';
import {communalSpare,communalStockBlock,communalRoom} from './communal_stock';
import {cullGiftBlock,cullGiftGiven,cullGiftTaken} from './culling';
import {cellarAccess} from './cellars';
import {isWellAction,wellSource} from './wells';
import {takeNutrition} from './nourishment';
import {ownedGearRules,ownedGearAt} from './gear_stock';
import {pileAccessBlocker} from './pile_access';
import {runsPreservation,preservationCollectionReason,PRESERVATION_COLLECTION_WAIT} from './preservation';
import {saveSeedFromGrain} from './wild_seed';
import { harvestPressure } from './ecology';
import { hasFloodAccess } from './flood';
import { drawWater, hasWaterBudget } from './hydrology';
import { observeShore, waterContact, workingWater } from './water_access';
import {isStoredDrink,storedWaterSource} from './stored_water_access';
import {projectAvailable} from './project_step';
import { relocationPackingBlocker } from './relocation';
import { spareSeed } from './seed_storage';
import { careFoodAvailable, careWaterAvailable, careStoreBlocker } from './care_capacity';
import {careJourneyReceipt} from './care_journey';
import { runsRulesVersion } from './rulesversion';
import { mayCollectMaterialStock } from './material_stock';
import { creditProject, mayWorkProject } from './townships';
import { endActivity, faceToward, registerHandler } from './activities';
import type { WorkResult } from './activities';
import { DAY, LOAN_TERM, NUTRITION, SOURCE_SKILL, SKILL_MAX, WATER_VALUE, WORK, isHomeType } from './constants';
import { notePractice } from './apprentice';
import { riskOfHarm } from './life';
import { onTheft } from './misdeeds';
import { noteHomeUse } from './found_missing';
import {
  addItem,
  claimUnits,
  consume,
  foodUnits,
  gatherFromSource,
  invRoom,
  ledgerConsume,
  pickFood,
  produce,
  releaseClaims,
  roomFor,
  transfer,
} from './economy';
import { addFx, addLog } from './events';
import { noteSalvageDelivered, noteTaken, takenLine } from './taken_from';
import { clearFailure, noteFailure, observe, delBelief, isWaterBeliefId } from './knowledge';
import { mayDeposit, noteDeposit, noteWithdraw, withdrawAllowance } from './facilities';
import { hasCivicFoodBenefit, recordCivicBenefit, recordCivicFoodBenefit } from './civic_benefit';
import { carryCap, stageOf } from './people';
import { taskMultiplier, wearFor } from './tools';
import type { ToolTask } from './tools';
import { adjustRel } from './relations';
import { contestLost, creditContribution, fulfillCommitment } from './social';
import {hasDoorDeliveryKnowledge} from './promise_knowledge';
import { fellTree } from './sources';
import { isWater } from './registry';
import { isToolItem, toolById } from './toolreg';
import { noteLoanStorage } from './household_loans';
import { hasHouseholdLoans } from './loan_history';
import { creditHauled, creditStocked } from './intent';
import { noteHauled } from './transport';
import { customerSuppliedAtSite } from './customers';
import { noteWinterMeal } from './winter_practice';
import { reservedFor } from './reserved_goods';
import { hasWinterReserve, isFoodKind, storageFoods } from './provision';
import { availableStoreFood, claimStoreFood, clearOverflow, noteStoreFull, spendStoreClaim } from './rules_320';
import { hasDeliveryPlace } from './delivery_place';
import { personById } from './registry';
import { eatsAtTheStore } from './tableeating';
import type { Activity, FoodKind, Items, ItemKind, Person, Source, ToolKind, World } from './types';
import { clamp, hyp } from './util';
import { grainSeedRoll } from './keyed_draws';

// ───────────────────────── helpers ─────────────────────────
function skillOf(p: Person, s: Source): number {
  return p.skills[SOURCE_SKILL[s.type]];
}

function toolTask(s: Source,world:World): ToolTask | null {
  if(s.type==='fish_spot'&&hasRods(world))return 'fish';
  switch (s.type) {
    case 'tree':
      return 'chop';
    case 'rock':
    case 'outcrop':
    case 'clay_pit':
    case 'ore_vein':
      return 'mine';
    case 'berry_bush':
    case 'fruit_tree':
    case 'hay_meadow':
    case 'wild_grain':
      return 'forage';
    default:
      return null;
  }
}

function toolMult(world: World, p: Person, s: Source): number {
  const t = toolTask(s,world);
  return t ? taskMultiplier(world, p, t) : 1;
}

function cycleDuration(world: World, p: Person, s: Source): number {
  const base = WORK[s.type] ?? 30;
  let d = (base * toolMult(world, p, s)) / skillOf(p, s);
  d *= 1 + 0.12 * world.weather.rain + 0.1 * world.weather.storm;
  if (p.needs.energy < 25) d *= 1.2;
  return Math.max(6, Math.round(d));
}

function sourceOf(world: World, a: Activity): Source | null {
  const e = world.byId.get(a.targetId);
  return e && e.ent === 'source' ? e : null;
}

// ───────────────────────── gather ─────────────────────────
function startCycle(world: World, p: Person, a: Activity, s: Source): string | null {
  if (s.type === 'tree' && s.amount < 1) return 'nothing to take yet';
  const id = claimUnits(world, p.id, s, 1, cycleDuration(world, p, s) + 40);
  if (!id) {
    return s.amount <= 0 ? 'nothing left' : 'someone else is already taking it';
  }
  a.claims.push(id);
  a.progress = 0;
  a.pprogress = 0;
  a.duration = cycleDuration(world, p, s);
  return null;
}

function gatherPose(a: Activity) {
  switch (a.data.stype as string) {
    case 'tree':
      return 'chop' as const;
    case 'rock':
      return 'mine' as const;
    case 'fish_spot':
      return 'fish' as const;
    default:
      return 'pick' as const;
  }
}

registerHandler('gather', {
  availability: 0.38,
  pose: gatherPose,
  begin(world, p, a) {
    const s = sourceOf(world, a);
    if (!s) {
      delBelief(p, a.targetId);
      return 'it is gone';
    }
    a.data.stype = s.type;
    checkGatheringPlace(world,p,s);
    observe(world, p, s); // arriving, they see its real state
    if (childHeavyTask(world, p, s.type)) return CHILD_HEAVY_REASON; // rules 156: refused on arrival and on resumption
    const young = childWorkBlock(world, p, s.type); // rules 213 (three_ages.ts): the same, for a child's food gathering
    if (young) return young;
    faceToward(p, s.x + 0.5, s.y + 0.5, 3);
    const err = startCycle(world, p, a, s);
    if (err) {
      a.blocked = err;
      if (err.startsWith('someone')) a.data.contest = true;
      // Resuming after company re-enters begin. Earlier paid units still belong
      // to this activity, just as when a later cycle runs out during work.
      if (world.settings.dynamics==='rich' && runsRulesVersion(world,121) && a.cycle>0) {
        endActivity(world,p,'partial',err);return;
      }
      return err;
    }
  },
  work(world, p, a): WorkResult {
    const s = sourceOf(world, a);
    if (!s) return a.cycle > 0 ? 'partial:the source disappeared' : 'fail:the source disappeared';
    faceToward(p, s.x + 0.5, s.y + 0.5);
    a.progress++;
    if (a.progress === Math.floor(a.duration * 0.55)) {
      addFx(world, s.type === 'tree' ? 'chop' : s.type === 'rock' ? 'mine' : s.type === 'fish_spot' ? 'splash' : 'pick', s.x + 0.5, s.y + 0.5, 0);
    }
    if (a.progress < a.duration) return 'continue';

    // the claimed unit is taken from the source and put into the pack
    releaseClaims(world, a.claims);
    let got = 0;
    if (a.data.purpose === 'eat' && invRoom(world, p, s.item) < 1 && NUTRITION[s.item as FoodKind] !== undefined && p.needs.hunger < 85 && s.amount >= 1) {
      // a full pack must not mean going hungry: eat it right there (the unit leaves the source and is consumed)
      s.amount -= 1;
      harvestPressure(world, s, 1);
      ledgerConsume(world, s.item, 1, 'eaten at the source');
      takeNutrition(world,p,nutritionOf(world,s.item as FoodKind));
      p.lastAteTick = world.tick;
      addFx(world, 'eat', p.x, p.y, 0);
      got = 1;
    } else {
      got = gatherFromSource(world, s, p, 1);
    }
    if (got <= 0) {
      a.blocked = invRoom(world, p, s.item) < 1 ? 'pack is full' : 'nothing left';
      return a.cycle > 0 ? `partial:${a.blocked}` : `fail:${a.blocked}`;
    }
    s.lastTaker = p.id;
    s.lastTakeTick = world.tick;
    a.cycle++;
    p.stats.gathered++;
    const task = toolTask(s,world);
    if (task) wearFor(world, p, task, a.duration);
    const sk = SOURCE_SKILL[s.type];
    if (s.type === 'tree' || s.type === 'rock') riskOfHarm(world, p, s.type, 0.004);
    const practice = 0.004 * practiceScale(world, p); // rules 213: what gathering teaches a child is scaled by age
    p.skills[sk] = Math.min(SKILL_MAX, p.skills[sk] + practiceGain(world, practice));
    notePractice(world, p, sk, practice);
    let retained=got;
    if (s.type === 'wild_grain' && grainSeedRoll(world, p.id, s.id)) {
      // shell some of the grain heads for seed
      retained-=saveSeedFromGrain(world,p);
    }
    if(a.data.careSupply)a.data.careAcquired=(a.data.careAcquired??0)+retained;
    observe(world, p, s);
    clearFailure(p, s.id);
    if (s.type === 'tree' && s.amount <= 0 && s.growth >= 0.55) {
      fellTree(world, s);
      delBelief(p, s.id);
      a.blocked = 'felled the tree';
      return a.cycle >= a.amount ? 'done' : 'partial:the tree is used up';
    }
    if (a.cycle >= a.amount || (a.data.purpose === 'eat' && p.needs.hunger >= 88)) {
      a.blocked = '';
      return 'done';
    }
    if (invRoom(world, p, s.item) < 1 && !(a.data.purpose === 'eat' && NUTRITION[s.item as FoodKind] !== undefined)) {
      a.blocked = 'pack is full';
      return 'partial:pack is full';
    }
    const err = startCycle(world, p, a, s);
    if (err) {
      a.blocked = err;
      return `partial:${err}`;
    }
    return 'continue';
  },
  onEnd(world, p, a, outcome, detail) {
    noteChildWork(world, p, a); // rules 213: a child of seven to eleven rests from gathering after a stretch of it
    const s = sourceOf(world, a);
    const name = a.data.stype ? String(a.data.stype).replace('_', ' ') : 'source';
    if (outcome === 'failed' || (outcome === 'partial' && a.cycle === 0)) {
      if (a.targetId) noteFailure(world, p, a.targetId, detail);
      const arrived=!runsRulesVersion(world,75)||a.phase==='work';
      if (s&&arrived) observe(world, p, s);
      a.data.logged = true;
      addLog(world, p, 'work', `${detail === 'nothing left' ? 'The ' + name + ' was empty when I got there' : 'Could not use the ' + name + ': ' + detail}.${arrived?'':' I did not reach it; its current stock is unknown.'}`);
      if (arrived&&(a.data.contest || detail.startsWith('someone'))) {
        if (s && s.lastTaker && s.lastTaker !== p.id && world.tick - s.lastTakeTick < 60) contestLost(world, p, s.lastTaker, s);
      }
    } else if (a.cycle > 0) {
      addLog(world, p, 'work', `Gathered ${a.cycle} ${s ? s.item : 'items'} from the ${name}.`);
      if (s && s.amount <= 0 && s.type !== 'tree') addLog(world, p, 'info', `The ${name} has been picked clean.`);
    }
  },
});

// ───────────────────────── eat ─────────────────────────
/** What a meal AT a store (`a.data.table`, rules version 9; tableeating.ts) is taken from: the store or pile itself, or null once it is gone. */
function tableItems(world: World, a: Activity): Items | null {
  const e = world.byId.get(a.targetId);
  return e && e.ent === 'building' ? e.store.items : e && e.ent === 'pile' ? e.items : null;
}

/** Rules 206 (light_pack.ts): the portions a meal took from a store that are still in the pack, or null when there are none (and before 206). */
function mealStill(p: Person, a: Activity): Items | null {
  const meal = a.data.meal as Record<string, number> | undefined;
  if (!meal) return null;
  const left: Items = {};
  let any = false;
  for (const key of Object.keys(meal)) { const n = Math.min(meal[key] ?? 0, p.inv[key as ItemKind] ?? 0); if (n > 0) { left[key as ItemKind] = n; any = true; } }
  return any ? left : null;
}

function eatTick(world: World, p: Person, a: Activity): WorkResult {
  if(a.data.table){const block=cellarAccess(world,p,world.byId.get(a.targetId));if(block)return `fail:${block}`;}
  if(a.data.table){const blocked=pileAccessBlocker(p,world.byId.get(a.targetId));if(blocked)return `fail:${blocked}`;}
  a.progress++;
  if (a.progress < a.duration) return 'continue';
  const k = a.data.food as FoodKind;
  // a meal at a store is eaten out of the store, through the same ledger entry as a bite out of a pack
  const table = a.data.table ? tableItems(world, a) : null;
  if (a.data.table && !table) return a.cycle > 0 ? 'done' : 'fail:the store is gone';
  const from = table ?? p.inv;
  // rules 46: a bite taken at the granary's bins is a bite out of the household's share (or the ration), and stops at it
  const store = a.data.table ? world.byId.get(a.targetId) : undefined;
  const atStore = !!store && store.ent === 'building';
  if (atStore && isFoodKind(k) && availableStoreFood(world, store.id, p.id, k) < 1) return a.cycle > 0 ? 'done' : 'fail:somebody else had finished the food';
  const rack = !!store&&store.ent==='building'&&store.type==='food_rack'&&runsPreservation(world);
  const bins = !!store && store.ent === 'building' && (store.type === 'granary' && hasWinterReserve(world) || rack);
  if(bins&&runsPreservation(world)&&withdrawAllowance(world,store,p,k,1)<1)return a.cycle>0?'done':'fail:the food is no longer ours to take';
  if (bins && ((a.data.ration as number) ?? 0) < 1) return a.cycle > 0 ? 'done' : 'fail:nothing of ours left in the bins';
  const eaten = consume(world, from, k, 1, 'eaten');
  if (atStore && eaten > 0) recordCommunityOperation(world, p, store, a, 'eat', eaten, k);
  if (atStore && eaten > 0 && isFoodKind(k)) spendStoreClaim(world, store.id, p.id, k, eaten);
  if (bins && eaten > 0) {
    noteWithdraw(world, store, p, k, eaten);
    a.data.ration = ((a.data.ration as number) ?? 0) - eaten;
  }
  if (a.data.table && eaten === 0 && a.cycle === 0) return 'fail:somebody else had finished the food';
  if (eaten > 0) {
    const storeBite = a.kind === 'eat_store' && (a.data.table || (a.data.meal?.[k] ?? 0) >= eaten);
    const hungerBefore = p.needs.hunger;
    { const meal = a.data.meal as Record<string, number> | undefined; if (meal && (meal[k] ?? 0) > 0) meal[k] -= eaten; }
    takeNutrition(world,p,nutritionOf(world,k));
    if(!a.data.table&&!storeBite&&k==='bread'&&hungerBefore>=40&&p.needs.hunger>=75)
      lift(world,p,'comfort','meal',3,800,'Enjoyed a filling meal of bread.',undefined,2400);
    if (storeBite) recordDoorMeal(world, p, a, k, hungerBefore);
    p.lastAteTick = world.tick;
    a.cycle++;
    addFx(world, 'eat', p.x, p.y, 0);
  }
  // a controller may have asked for a bounded meal: these only ever stop the meal sooner than it would have ended
  const lim = a.data.limit as Record<string, number> | undefined;
  if (lim) {
    if (lim.portions !== undefined && a.cycle >= lim.portions) return 'done';
    if (lim.untilHunger !== undefined && p.needs.hunger >= lim.untilHunger) return 'done';
  }
  const mealLeft = a.data.table ? null : mealStill(p, a);
  const next = mealLeft ? pickFood(mealLeft, p.needs.hunger, world) : pickFood(bins&&runsPreservation(world)?Object.fromEntries(Object.entries(from).filter(([key])=>withdrawAllowance(world,store,p,key as ItemKind,1)>=1)):from, p.needs.hunger, world);
  const keepFood = (a.data.keep as number) ?? 0;
  const foodLeft = Object.keys(p.inv).reduce((s, key) => s + (NUTRITION[key as FoodKind] ? (p.inv[key as ItemKind] ?? 0) : 0), 0);
  if (!next || p.needs.hunger >= 88 || (keepFood > 0 && foodLeft <= keepFood && p.needs.hunger > 55)) return 'done';
  a.data.food = next;
  a.progress = 0;
  a.duration = WORK.eat;
  return 'continue';
}

registerHandler('eat', {
  availability: 0.55,
  pose: () => 'eat',
  begin(world, p, a) {
    const k = pickFood(p.inv, p.needs.hunger, world);
    if (!k) return 'no food on me';
    a.data.food = k;
    a.duration = WORK.eat;
  },
  work: (world, p, a) => eatTick(world, p, a),
});

registerHandler('eat_store', {
  availability: 0.4,
  pose: () => 'eat',
  begin(world, p, a) {
    {const block=cellarAccess(world,p,world.byId.get(a.targetId));if(block)return block;}
    const e = world.byId.get(a.targetId);
    if (!e || (e.ent !== 'building' && e.ent !== 'pile')) {
      delBelief(p, a.targetId);
      return 'it is gone';
    }
    {const blocked=pileAccessBlocker(p,e);if(blocked)return blocked;}
    observe(world, p, e);
    const live = e.ent === 'building' ? e.store.items : e.items;
    const items: Record<string, number> = { ...live };
    if (e.ent === 'building') {
      for (const key of Object.keys(items) as ItemKind[]) {
        if (!isFoodKind(key)) continue;
        const n = Math.min(items[key] ?? 0, availableStoreFood(world, e.id, p.id, key));
        if (n > 0) items[key] = n;
        else delete items[key];
      }
    }
    // rules 205 (light_pack.ts): the meal eats what it takes from the store and leaves the ration the person arrived with
    const rationLeft = mealLeaves(world, foodUnits(p.inv), stageOf(world, p) === 'child');
    let want = Math.ceil((92 - p.needs.hunger) / 18);
    // rules 46: at a granary the meal is bounded by the household's share or the emergency ration (facilities.ts), checked unit by
    // unit against the bins as they are now, and each unit taken is booked against the share
    const bins = e.ent === 'building' && (e.type === 'granary' && hasWinterReserve(world) || e.type==='food_rack'&&runsPreservation(world));
    // the allowance is asked once per kind, for the whole meal, and spent unit by unit: the emergency ration is a ration, not a
    // right renewed with every bite
    const budget: Partial<Record<ItemKind, number>> = {};
    const allowed = (k: ItemKind): number => (budget[k] ??= bins && e.ent === 'building' ? withdrawAllowance(world, e, p, k, want) : want);
    const mealFood=(hunger:number)=>pickFood(bins&&runsPreservation(world)?Object.fromEntries(Object.entries(items).filter(([key])=>allowed(key as ItemKind)>=1)):items,hunger,world);
    let tookAny = false;
    for (let guard = 0; guard < 12 && want > 0; guard++) {
      const k = mealFood(p.needs.hunger + (a.cycle * 14));
      if (!k) break;
      if (bins && allowed(k) < 1) break;
      // rules 320: the copy above only chooses the meal. Each unit taken from a building stops at food somebody else has spoken for.
      let take = 1;
      if (e.ent === 'building' && isFoodKind(k)) {
        take = Math.min(1, availableStoreFood(world, e.id, p.id, k));
        if (take < 1) {
          delete items[k];
          continue;
        }
      }
      const got = transfer(world, live, p.inv, carryCap(world, p), k, take, e.ent === 'building' ? 'building:' + e.id : 'pile:' + e.id, 'person:' + p.id, 'eat from store');
      if (!got) break;
      if (e.ent === 'building' && isFoodKind(k)) {
        spendStoreClaim(world, e.id, p.id, k, got);
        const left = (items[k] ?? 0) - got;
        if (left > 0) items[k] = left;
        else delete items[k];
      }
      if (bins) {
        noteWithdraw(world, e, p, k, got);
        budget[k] = (budget[k] ?? 0) - got;
      }
      tookAny = true;
      want--;
      a.cycle++;
      // rules 206 (light_pack.ts): what the meal took from the store, so that it is eaten before the person's own ration
      if (mealEatsWhatItTook(world)) { const meal = (a.data.meal ??= {}) as Record<string, number>; meal[k] = (meal[k] ?? 0) + got; }
    }
    if (!tookAny) {
      // Version 9: nothing could be moved into the pack. If that is because the pack is full and the store DOES hold food, the
      // meal is eaten at the store (tableeating.ts); the store is not written off, because it is not empty.
      const k = eatsAtTheStore(world) ? mealFood(p.needs.hunger) : null;
      if (k && (!bins || allowed(k) >= 1)) {
        a.data.table = true;
        a.data.food = k;
        a.duration = WORK.eat;
        a.data.keep = 0;
        if (bins) a.data.ration = allowed(k); // the meal at the bins stops at the ration
        return;
      }
      noteFailure(world, p, a.targetId, 'no food there');
      return 'there is no food there';
    }
    observe(world, p, e);
    if (e.ent === 'building') noteHomeUse(world, p, e, a.cycle, 'ate'); // rules 360
    // taken from another household's store (rich only): who saw decides what it costs
    if (a.data.steal && e.ent === 'building') onTheft(world, p, e, a.cycle);
    if (hasCivicFoodBenefit(world)) a.data.took = a.cycle; // rules 49: what left the store for the pack (the meal's own count restarts at the first bite)
    a.cycle = 0;
    const k = pickFood(mealStill(p, a) ?? p.inv, p.needs.hunger, world);
    if (!k) return 'could not take food';
    a.data.food = k;
    a.duration = WORK.eat;
    a.data.keep = rationLeft;
  },
  work: (world, p, a) => eatTick(world, p, a),
  onEnd(world, p, a, outcome, detail) {
    if (outcome === 'success') addLog(world, p, 'need', 'Ate a meal from the stores.');
    // rules 49 (civic_benefit.ts): a meal from a public storehouse is a benefit received, counted once when the meal ends by what
    // actually left the store for this person: the units moved to the pack at the start (a.data.took), or the bites eaten at the
    // table. Nothing is counted for arriving or for an empty store.
    {
      const e = world.byId.get(a.targetId);
      const took = (a.data.took as number) ?? 0;
      const ate = a.data.table ? a.cycle : 0;
      const units = took + ate;
      if (e && e.ent === 'building' && e.hhId === 0 && e.type === 'storehouse' && units > 0 && a.data.food) recordCivicFoodBenefit(world, p, e, a.data.food as ItemKind, units);
      // rules 53 (winter_practice.ts): a winter meal from the household's own store or a granary counts toward the practice
      if (e && e.ent === 'building' && outcome === 'success') noteWinterMeal(world, p, e, units);
    }
    if (a.data.table) {
      // A meal at a store was taken a bite at a time, so what it came to is known only now: the belief about the store is
      // refreshed as it stands after the meal, and a meal at another household's store is reported once, for what was eaten.
      const e = world.byId.get(a.targetId);
      if (e && (e.ent === 'building' || e.ent === 'pile') && !pileAccessBlocker(p,e)) {
        observe(world, p, e);
        if (e.ent === 'building') noteHomeUse(world, p, e, a.cycle, 'ate'); // rules 360
        if (a.data.steal && e.ent === 'building') onTheft(world, p, e, a.cycle);
        if (outcome === 'failed' && foodUnits(e.ent === 'building' ? e.store.items : e.items) <= 0) noteFailure(world, p, a.targetId, 'no food there');
      }
    }
  },
});

// ───────────────────────── drink / water ─────────────────────────
function waterFacing(world: World, p: Person): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bd = 99;
  const tx = Math.floor(p.x);
  const ty = Math.floor(p.y);
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (isWater(world, tx + dx, ty + dy)) {
        const d = hyp(dx, dy);
        if (d < bd) {
          bd = d;
          best = { x: tx + dx + 0.5, y: ty + dy + 0.5 };
        }
      }
    }
  }
  return best;
}

/** A remembered drinking place nobody can walk to is not worth remembering: forget it so another (or a search) takes over. */
function forgetUnreachableWater(world: World, p: Person, a: Activity, outcome: string, detail: string): void {
  // A temporary remembered hazard changes the route, not the existence of the shore.
  if(hasFloodAccess(world)&&a.data.floodWaitSince!==undefined)return;
  if (outcome === 'failed' && isWaterBeliefId(world, a.targetId) && /no way|blocked/.test(detail)) delBelief(p, a.targetId);
}

function beginNaturalWater(world: World, p: Person, a: Activity): string | undefined {
  const here=waterContact(world,p);
  if(!here)return 'not at an accessible water shore';
  observeShore(world,p);
  if(here.body.amount<1)return 'the water source is dry';
  a.data.wx=here.x;a.data.wy=here.y;a.data.waterBody=here.body.id;
}

registerHandler('drink', {
  availability: 0.55,
  pose: () => 'drink',
  begin(world, p, a) {
    if(isWellAction(a)){
      const well=wellSource(world,p,a);if(!well)return 'the well is inaccessible';
      observe(world,p,well);if((well.store.items.water??0)<1)return 'the well is empty';
      a.duration=8;return;
    }
    if(isStoredDrink(world,a)){
      const store=storedWaterSource(world,p,a);
      if(!store)return 'the household water store is inaccessible';
      observe(world,p,store);
      if((store.store.items.water??0)<1)return 'no water left in the home store';
      a.duration=8;return;
    }
    if (a.data.fromInv) {
      if ((p.inv.water ?? 0) < 1) return 'no water on me';
      a.duration = 8;
      return;
    }
    if(hasWaterBudget(world)) {
      const blocked=beginNaturalWater(world,p,a);if(blocked)return blocked;
      a.duration=8;return;
    }
    const w = waterFacing(world, p);
    if (!w) {
      // the remembered spot was not actually at the water
      delBelief(p, a.targetId);
      return 'no water here';
    }
    a.data.wx = w.x;
    a.data.wy = w.y;
    a.duration = Math.ceil((97 - p.needs.thirst) / 2.8) + 3;
    addFx(world, 'splash', w.x, w.y, 0);
  },
  onEnd(world, p, a, outcome, detail) {
    forgetUnreachableWater(world, p, a, outcome, detail);
  },
  work(world, p, a): WorkResult {
    if (a.data.fromInv || isStoredDrink(world,a) || isWellAction(a)) {
      const store=isWellAction(a)?wellSource(world,p,a):isStoredDrink(world,a)?storedWaterSource(world,p,a):null;
      if(isWellAction(a)&&!store)return 'fail:the well is inaccessible';
      if(isStoredDrink(world,a)&&!store)return 'fail:the household water store is inaccessible';
      const supply=store?store.store.items:p.inv;
      a.progress++;
      if (a.progress < a.duration) return 'continue';
      if(store)observe(world,p,store); // a failed sip also reveals the now-empty store
      if (consume(world, supply, 'water', 1, 'drunk') < 1) return 'fail:no water left';
      if (store && isWellAction(a)) recordCommunityOperation(world, p, store, a, 'drink', 1, 'water');
      if(store)observe(world,p,store);
      p.needs.thirst = clamp(p.needs.thirst + WATER_VALUE, 0, 100);
      a.cycle++;
      if (p.needs.thirst >= 88 || (supply.water ?? 0) < 1) return 'done';
      a.progress = 0;
      return 'continue';
    }
    if(hasWaterBudget(world)) {
      const body=workingWater(world,p,a);
      if(!body)return a.cycle>0?'partial:cannot reach that shore now':'fail:cannot reach that shore now';
      faceToward(p,a.data.wx,a.data.wy,3);a.progress++;
      if(a.progress<a.duration)return 'continue';
      observeShore(world,p);
      const got=drawWater(world,body,1);
      if(!got)return a.cycle>0?'partial:the water source is dry':'fail:the water source is dry';
      ledgerConsume(world,'water',got,'drunk at natural water');
      p.needs.thirst=clamp(p.needs.thirst+WATER_VALUE,0,100);a.cycle++;a.progress=0;
      observeShore(world,p);addFx(world,'splash',a.data.wx,a.data.wy,0);
      return p.needs.thirst>=88?'done':'continue';
    }
    faceToward(p, a.data.wx, a.data.wy, 3);
    a.progress++;
    p.needs.thirst = clamp(p.needs.thirst + 2.8, 0, 100);
    if (a.progress >= a.duration || p.needs.thirst >= 97) return 'done';
    return 'continue';
  },
});

registerHandler('fetch_water', {
  availability: 0.5,
  pose: () => 'drink',
  begin(world, p, a) {
    if(isWellAction(a)){
      const well=wellSource(world,p,a);if(!well)return 'the well is inaccessible';
      observe(world,p,well);if((well.store.items.water??0)<1)return 'the well is empty';
      a.duration=WORK.water;a.progress=0;return;
    }
    if(hasWaterBudget(world)) {
      const blocked=beginNaturalWater(world,p,a);if(blocked)return blocked;
      a.duration=WORK.water;a.progress=0;return;
    }
    const w = waterFacing(world, p);
    if (!w) {
      delBelief(p, a.targetId);
      return 'no water here';
    }
    a.data.wx = w.x;
    a.data.wy = w.y;
    a.duration = WORK.water;
    a.progress = 0;
  },
  onEnd(world, p, a, outcome, detail) {
    forgetUnreachableWater(world, p, a, outcome, detail);
  },
  work(world, p, a): WorkResult {
    if(isWellAction(a)){
      const well=wellSource(world,p,a);if(!well)return a.cycle>0?'partial:the well is inaccessible':'fail:the well is inaccessible';
      faceToward(p,well.x+well.w/2,well.y+well.h/2,3);
      if(++a.progress<a.duration)return 'continue';
      observe(world,p,well);
      if((well.store.items.water??0)<1)return a.cycle>0?'partial:the well is empty':'fail:the well is empty';
      const got=transfer(world,well.store.items,p.inv,carryCap(world,p),'water',1,'building:'+well.id,'person:'+p.id,'water drawn from well');
      if(!got)return a.cycle>0?'partial:pack is full':'fail:pack is full';
      if(a.data.careSupply)a.data.careAcquired=(a.data.careAcquired??0)+got;
      observe(world,p,well);a.cycle++;a.progress=0;
      return a.cycle>=a.amount?'done':'continue';
    }
    const body=hasWaterBudget(world)?workingWater(world,p,a):undefined;
    if(hasWaterBudget(world)&&!body)return a.cycle>0?'partial:cannot reach that shore now':'fail:cannot reach that shore now';
    faceToward(p, a.data.wx, a.data.wy, 3);
    a.progress++;
    if (a.progress < a.duration) return 'continue';
    if(body)observeShore(world,p);
    if(body&&roomFor(p.inv,carryCap(world,p),'water',world)<1)return a.cycle>0?'partial:cannot carry more':'fail:cannot carry more';
    const got = body ? drawWater(world,body,1) : produce(world, p.inv, carryCap(world, p), 'water', 1, 'water drawn from the lake');
    if(body&&!got)return a.cycle>0?'partial:the water source is dry':'fail:the water source is dry';
    if(body&&got){addItem(p.inv,'water',got);world.hooks?.onTransfer?.({from:'water:'+body.id,to:'person:'+p.id,item:'water',n:got,reason:'natural water drawn'});observeShore(world,p);}
    if (got <= 0) return a.cycle > 0 ? 'partial:cannot carry more' : 'fail:cannot carry more';
    if(a.data.careSupply)a.data.careAcquired=(a.data.careAcquired??0)+got;
    addFx(world, 'splash', a.data.wx, a.data.wy, 0);
    a.cycle++;
    a.progress = 0;
    if (a.cycle >= a.amount) return 'done';
    if (roomFor(p.inv, carryCap(world, p), 'water') < 1) return 'partial:pack is full';
    return 'continue';
  },
});

// ───────────────────────── deposit / withdraw ─────────────────────────
function containerItems(world: World, id: number): { items: Items; cap: number; kind: 'building' | 'site' | 'pile' } | null {
  const e = world.byId.get(id);
  if (!e) return null;
  if (e.ent === 'building') return { items: e.store.items, cap: e.store.cap, kind: 'building' };
  if (e.ent === 'site') return { items: e.delivered, cap: 9999, kind: 'site' };
  if (e.ent === 'pile') return { items: e.items, cap: 9999, kind: 'pile' };
  return null;
}

function transferDuration(want: Record<string, number>): number {
  return 6 + Object.keys(want).length * 3;
}

registerHandler('deposit', {
  availability: 0.45,
  pose: () => 'store',
  begin(world, p, a) {
    {const block=communalStockBlock(world,p,a);if(block)return block;}
    {const block=cullGiftBlock(world,a);if(block)return block;} // rules 298 (culling.ts) part common
    {const block=cellarAccess(world,p,world.byId.get(a.targetId));if(block)return block;}
    const careBlocked = careStoreBlocker(world, p, a);
    if (careBlocked) return careBlocked;
    if (a.data.overflow) clearOverflow(world, p.id);
    const c = containerItems(world, a.targetId);
    if (!c) {
      delBelief(p, a.targetId);
      return 'the place is gone';
    }
    const e = world.byId.get(a.targetId)!;
    if(e.ent==='pile'&&e.gear)return 'keep loose goods separate from deployed gear';
    if(e.ent==='pile'&&e.carcass)return 'keep loose goods separate from the body';
    if(e.ent==='pile'&&e.mealFood)return 'keep other goods separate from the leftover meal food';
    if(e.ent==='pile'&&e.estate)return 'keep new goods separate from these belongings';
    observe(world, p, e);
    const winterBlock = winterFuelRefusal(world, p, a, e.ent === 'building' ? e : undefined);
    if (winterBlock) return winterBlock;
    a.duration = transferDuration(a.data.items ?? {});
    const door = e.ent === 'building' || e.ent === 'site' ? { x: e.x + e.w / 2, y: e.y + e.h / 2 } : { x: p.x, y: p.y };
    a.tx = door.x;
    a.ty = door.y;
  },
  work(world, p, a): WorkResult {
    {const block=communalStockBlock(world,p,a);if(block)return `fail:${block}`;}
    {const block=cullGiftBlock(world,a);if(block)return `fail:${block}`;}
    {const block=cellarAccess(world,p,world.byId.get(a.targetId));if(block)return `fail:${block}`;}
    const careBlocked = careStoreBlocker(world, p, a);
    if (careBlocked) return `fail:${careBlocked}`;
    faceToward(p, a.tx, a.ty);
    a.progress++;
    if (a.progress < a.duration) return 'continue';
    const c = containerItems(world, a.targetId);
    if (!c) return 'fail:the place is gone';
    const want = (a.data.items ?? {}) as Record<string, number>;
    let moved = 0;
    let partial = false;
    let roomShort = false;
    const refused: Record<string, number> = {};
    const e = world.byId.get(a.targetId)!;
    if(e.ent==='pile'&&e.gear)return 'fail:keep loose goods separate from deployed gear';
    if(e.ent==='pile'&&e.carcass)return 'fail:keep loose goods separate from the body';
    if(e.ent==='pile'&&e.mealFood)return 'fail:keep other goods separate from the leftover meal food';
    if(e.ent==='pile'&&e.estate)return 'fail:keep new goods separate from these belongings';
    const winterBlock = winterFuelRefusal(world, p, a, e.ent === 'building' ? e : undefined);
    if (winterBlock) {
      if (e.ent === 'building' && p.indoors === e.id) observe(world, p, e);
      return `fail:${winterBlock}`;
    }
    const keep = a.data.meatStoreKeep;
    let shareable = 0;
    if (typeof keep === 'number') {
      if (e.ent !== 'building' || !(e.type === 'storehouse' || (e.hhId === p.hhId && (isHomeType(e.type) || e.type === 'cellar')))) {
        return 'fail:this is no longer a store for our food';
      }
      shareable = storageFoods(world).reduce((n,k)=>n + Math.max(0,(p.inv[k] ?? 0) - reservedFor(world,p,k)),0) - keep;
    }
    const loanTool = a.data.householdLoan ? toolById(world,a.data.householdLoan) : undefined;
    if (a.data.householdLoan && (!hasHouseholdLoans(world) || !loanTool?.loan || loanTool.loan.home !== a.targetId ||
        e?.ent !== 'building' || e.hhId !== p.hhId || Object.keys(want).length !== 1 || want[loanTool.kind] !== 1))
      return 'fail:the household loan is no longer here';
    for (const k of Object.keys(want)) {
      let n = Math.min(want[k], p.inv[k as ItemKind] ?? 0);
      if (typeof keep === 'number') {
        n = Math.min(n, shareable, (p.inv[k as ItemKind] ?? 0) - reservedFor(world,p,k as ItemKind));
        if (n < want[k]) partial = true;
      }
      if (a.data.occupationStore) {
        n=Math.min(n,depositableOutput(world,p,a.targetId,k as ItemKind));
        if (n<want[k]) partial=true;
        if (n<1) continue;
      }
      if(a.data.communalStock){
        n=Math.min(n,communalSpare(world,p,k as ItemKind),communalRoom(world,a.targetId,k as ItemKind));
        if(n<=0){partial=true;continue;}
      }
      if(a.data.projectSupply&&runsRulesVersion(world,69)){
        const plan=p.intentions.find(i=>i.id===a.data.projectSupply&&i.status==='active'&&i.project);
        if(!plan)return 'fail:the project was cancelled';
        if(!plan.project!.nodes.some(node=>node.destination===a.targetId&&node.item===k))return 'fail:that delivery is not a project prerequisite';
        n=Math.min(n,projectAvailable(world,p,plan,k as ItemKind));
        if(n<=0)return 'fail:the material is needed for another plan or promise';
        if(n<want[k])partial=true;
      }
      if (a.data.careStore && runsRulesVersion(world, 63)) {
        const water = a.data.careWaterStore && runsRulesVersion(world, 68);
        n = Math.min(n, water ? careWaterAvailable(world, p, a.data.careRecipient as number) : careFoodAvailable(world, p, a.data.careRecipient as number, k as ItemKind));
        if (n <= 0) return water ? 'fail:the water is now needed for my own needs, others or promises' : 'fail:the food is now needed for my own needs, others or promises';
        if (n < want[k]) partial = true;
      }
      if (a.data.seedStash && world.settings.dynamics === 'rich' && runsRulesVersion(world,58)) {
        if (e.ent !== 'building' || !isHomeType(e.type) || e.hhId !== a.data.seedOwner || p.hhId !== a.data.seedOwner) return 'fail:the seed store is no longer our home';
        if (k !== 'seeds') return 'fail:only spare seed belongs in this trip';
        n = Math.min(n, spareSeed(p, world));
        if (n === 0) return 'fail:the seed is now needed for planting or promises';
        if (n < want[k]) partial = true;
      }
      if (n <= 0) continue;
      if (e.ent === 'building' && !mayDeposit(e, k as ItemKind) && !cullGiftTaken(world, a, e, k as ItemKind)) { // rules 298 (culling.ts): a hall takes the meat of a cull
        partial = true;
        continue;
      }
      const m = transfer(world, p.inv, c.items, c.cap, k as ItemKind, n, 'person:' + p.id, c.kind + ':' + a.targetId, 'deposit',loanTool?.id);
      moved += m;
      shareable -= m;
      if (m < n) {
        partial = true;
        roomShort = true;
        refused[k] = (refused[k] ?? 0) + (n - m);
      }
      if (m > 0) {
        a.data.moved = { ...(a.data.moved ?? {}), [k]: ((a.data.moved ?? {})[k] ?? 0) + m };
        if(a.data.careStore)careJourneyReceipt(world,p,a.data.careRecipient as number,{[k]:m},true);
        if (loanTool) noteLoanStorage(world,p,loanTool,true);
        else if (e.ent === 'building' && isToolItem(k as ItemKind)) donateToRack(world, e.id, p, k as ToolKind, m);
        if (e.ent === 'building') {
          noteDeposit(world, e, p, k as ItemKind, m);
          // a food reserve is credited where the food actually moves, not from the store looking full afterwards
          if (isFoodKind(k as ItemKind) && a.data.mode !== 'promise') creditStocked(p, e.id, m, e.ent === 'building' && e.type === 'granary' && hasWinterReserve(world));
          if (isFoodKind(k as ItemKind) && a.data.careStore) claimStoreFood(world, p.id, e.id, k as ItemKind, m, DAY, 'care', a.data.careRecipient as number, a.id, 'add');
          const reserve = p.intentions.find((i) => i.status === 'active' && i.kind === 'stock' && i.cue === 'season');
          if (isFoodKind(k as ItemKind) && reserve) claimStoreFood(world, p.id, e.id, k as ItemKind, m, Math.max(1, reserve.until - world.tick), 'winter', 0, reserve.id, 'add');
          if (a.data.destSite) creditContribution(p, a.data.destSite as number, 12 * m);
        }
        if (e.ent === 'site' && e.contrib) e.contrib[p.hhId] = (e.contrib[p.hhId] ?? 0) + m;
      }
    }
    if (e.ent === 'building' || e.ent === 'site' || e.ent === 'pile') observe(world, p, e);
    // Only what the store's weight cap refused. A ration kept back, or a good the place does not take, is not this load.
    if (roomShort && Object.keys(refused).length) noteStoreFull(world, p, a.targetId, refused);
    if (moved === 0) {
      if (a.data.mode === 'promise' && a.data.commitmentId) {
        const cm = p.commitments.find((x) => x.id === (a.data.commitmentId as number));
        if (cm) {
          cm.blocked = partial ? 'no room in the store to leave it' : 'had nothing to leave';
          cm.blockedAt = world.tick;
        }
      }
      return partial ? 'fail:no room' : 'fail:nothing to put down';
    }
    a.cycle = moved;
    cullGiftGiven(world, p, a, a.data.moved as Record<string, number> | undefined); // rules 298 (culling.ts) part common: the feed line, and the count of cull meat carried
    // rules 48 (delivery_place.ts): left at the agreed place, the promise and the request record what actually arrived, once
    if (a.data.mode === 'promise' && a.data.commitmentId && hasDeliveryPlace(world)) {
      const cm = p.commitments.find((x) => x.id === (a.data.commitmentId as number));
      const gotHere = cm && cm.item ? ((a.data.moved ?? {}) as Record<string, number>)[cm.item] ?? 0 : 0;
      if (cm && cm.item && gotHere > 0) {
        cm.delivered = (cm.delivered ?? 0) + gotHere;
        const rq = world.requests.find((x) => x.id === cm.requestId);
        if (rq) rq.delivered = (rq.delivered ?? 0) + gotHere;
        const A = personById(world, cm.to);
        if (A && !hasDoorDeliveryKnowledge(world)) addLog(world, A, 'social', `${p.name} left ${gotHere} ${cm.item} at our door, as promised.`);
        addLog(world, p, 'social', `Left ${gotHere} ${cm.item} at ${A?.name ?? 'their'}’s door, as promised.`);
        if ((cm.delivered ?? 0) >= cm.amount) {
          const drop = hasDoorDeliveryKnowledge(world) && cm.destKind === 'building' && cm.destId === a.targetId && e.ent === 'building'
            ? { buildingId: e.id, item: cm.item, amount: gotHere } : undefined;
          fulfillCommitment(world, p, cm.id, drop);
        }
      }
      // a promise left at the door is not a deposit of one's own: nothing is credited to a reserve plan or a site
      a.data.moved = {};
    }
    if (p.errand && p.errand.targetId === a.targetId) p.errand = null;
    if (c.kind === 'site') {
      addFx(world, 'deliver', e.ent === 'site' ? e.x + e.w / 2 : p.x, e.ent === 'site' ? e.y + e.h / 2 : p.y, 0);
    }
    return partial ? a.data.careStore ? a.data.careWaterStore && runsRulesVersion(world, 68) ? 'partial:only water that remained spare and fit was left' : 'partial:only food that remained spare and fit was left' : 'partial:no room for everything' : 'done';
  },
  onEnd(world, p, a, outcome) {
    if (a.cycle > 0) {
      const moved = a.data.moved as Record<string, number> | undefined;
      const txt = moved ? Object.entries(moved).map(([k, n]) => `${n} ${k}`).join(', ') : `${a.cycle} items`;
      const e = world.byId.get(a.targetId);
      const where = e && e.ent === 'site' ? 'the building site' : e && e.ent === 'building' ? 'the ' + (e.type === 'storehouse' ? 'storehouse' : a.data.cullGift && e.type === 'hall' ? 'hall' : 'home store') : 'the pile';
      // a left-over put down to make room says so (leave_heaviest.ts); every other deposit reads exactly as it always did
      addLog(world, p, 'work', typeof a.data.leftAt === 'string' ? `Left ${txt} at ${a.data.leftAt} to free my hands.` : `Put ${txt} into ${where}${a.data.winterFuel ? ' for winter' : ''}.`);
    }
  },
});

registerHandler('haul', {
  availability: 0.45,
  pose: () => 'store',
  begin: (world, p, a) => {
    const h = world.byId.get(a.targetId);
    if (!h || h.ent !== 'site') {
      delBelief(p, a.targetId);
      return 'the site is gone (finished or abandoned)';
    }
    if (!mayWorkProject(world, p, h.id)) return 'has not agreed to this public project';
    observe(world, p, h);
    const refused = homeLoadRefusal(world, p, a, h);
    if (refused) return refused;
    a.duration = transferDuration(a.data.items ?? {});
    a.tx = h.x + h.w / 2;
    a.ty = h.y + h.h / 2;
  },
  work(world, p, a): WorkResult {
    faceToward(p, a.tx, a.ty);
    a.progress++;
    if (a.progress < a.duration) return 'continue';
    const site = world.byId.get(a.targetId);
    if (!site || site.ent !== 'site') return 'fail:the site is gone';
    if (!mayWorkProject(world, p, site.id)) return 'fail:participation withdrawn';
    const refused = homeLoadRefusal(world, p, a, site);
    if (refused) { observe(world, p, site); return `fail:${refused}`; }
    const home = hasShelterLoad(world) && site.hhId === p.hhId && isHomeType(site.type)
      ? homeProject(p, site.id) : undefined;
    const want = (a.data.items ?? {}) as Record<string, number>;
    let moved = 0;
    let reserved = false;
    for (const k of Object.keys(want)) {
      const need = (site.required[k as ItemKind] ?? 0) - (site.delivered[k as ItemKind] ?? 0) - (site.used[k as ItemKind] ?? 0);
      const held = home ? homeCargo(world, p, home, k as ItemKind) : siteCargo(world, p, site.id, k as ItemKind, p.inv[k as ItemKind] ?? 0);
      if (need > 0 && held < (p.inv[k as ItemKind] ?? 0)) reserved = true;
      const n = Math.min(want[k], held, Math.max(0, need));
      if (n <= 0) continue;
      const m = transfer(world, p.inv, site.delivered, 9999, k as ItemKind, n, 'person:' + p.id, 'site:' + site.id, 'delivery');
      moved += m;
      if (m > 0) creditProject(world, p, site.id, k as ItemKind, m);
      if (m > 0) noteSalvageDelivered(world, p, site.id, k as ItemKind, m);
      if (m > 0 && site.contrib) site.contrib[p.hhId] = (site.contrib[p.hhId] ?? 0) + m;
      if (m > 0) a.data.moved = { ...(a.data.moved ?? {}), [k]: ((a.data.moved ?? {})[k] ?? 0) + m };
    }
    observe(world, p, site);
    // credit a shelter plan at the one place material actually moves into a site, so a plan can only call itself finished
    // on what this person's own hands carried (intent.ts creditHauled; it does nothing for any other kind of plan)
    if (moved > 0) creditHauled(p, site.id, moved);
    // rules 55 (transport.ts): what really reached the site on foot is the experience a cart is wanted on
    if (moved > 0) noteHauled(world, p, (a.data.moved ?? {}) as Partial<Items>);
    // rules 51 (customers.ts): a haul to a customer's own household site supplies what they asked for
    if (moved > 0) customerSuppliedAtSite(world, p, site.hhId, site.id, (a.data.moved ?? {}) as Partial<Items>);
    if (moved > 0) site.lastWorkTick = world.tick;
    if (p.errand && p.errand.targetId === site.id) p.errand = null;
    if (moved > 0) {
      for (const c of p.commitments) {
        if (c.status !== 'active' || c.siteId !== site.id) continue;
        c.contrib = (c.contrib ?? 0) + 40;
        const got = a.data.moved as Record<string, number> | undefined;
        if (c.kind === 'haul' && c.item && got && got[c.item]) {
          c.delivered = (c.delivered ?? 0) + got[c.item];
          if ((c.delivered ?? 0) >= c.amount) fulfillHaul(world, p, c);
        }
      }
    }
    if (moved === 0 && reserved) return 'fail:the materials are reserved elsewhere';
    if (moved === 0) return 'fail:the site no longer needs that';
    a.cycle = moved;
    addFx(world, 'deliver', site.x + site.w / 2, site.y + site.h / 2, 0);
    // the household that owns the site notices who helped
    if (site.hhId && site.hhId !== p.hhId) {
      for (const q of world.persons) {
        if (q.alive && q.hhId === site.hhId && hyp(q.x - p.x, q.y - p.y) < 8) adjustRel(q, p.id, world.tick, { aff: 1.8, trust: 1.5, fam: 0.5, note: `helped build our ${site.type.replace('_', '-')}` });
      }
    }
    return 'done';
  },
  onEnd(world, p, a) {
    if (a.cycle > 0) {
      const moved = a.data.moved as Record<string, number> | undefined;
      const txt = moved ? Object.entries(moved).map(([k, n]) => `${n} ${k}`).join(', ') : `${a.cycle} items`;
      addLog(world, p, 'work', `Delivered ${txt} to the building site.`);
    }
  },
});

registerHandler('withdraw', {
  availability: 0.45,
  pose: () => 'store',
  begin(world, p, a) {
    {const block=cellarAccess(world,p,world.byId.get(a.targetId));if(block)return block;}
    const blocked = relocationPackingBlocker(world,p,a); if (blocked) return blocked;
    const c = containerItems(world, a.targetId);
    if (!c) {
      delBelief(p, a.targetId);
      return 'the place is gone';
    }
    const e = world.byId.get(a.targetId)!;
    {const blocked=pileAccessBlocker(p,e);if(blocked)return blocked;}
    const supply = supplyRefusal(world, p, a, e.ent === 'building' ? e : undefined);
    if (supply) {
      if (e.ent === 'building' && p.indoors === e.id) observe(world, p, e);
      return supply;
    }
    observe(world, p, e);
    if (a.data.materialStock && (e.ent !== 'building' || !mayCollectMaterialStock(p, e, world, a.data.materialStock))) return 'this material store is no longer shared or ours';
    if (a.data.clearLeanTo) {
      if (e.ent !== 'building') return 'the shelter is gone';
      const reason = clearanceBlocker(world, p, e);
      if (reason) return reason;
      a.data.items = { ...e.store.items };
    }
    a.duration = transferDuration(a.data.items ?? {});
    if (a.data.clearLeanTo) a.duration += DISMANTLE_TICKS;
    a.tx = e.ent === 'building' || e.ent === 'site' ? e.x + e.w / 2 : p.x;
    a.ty = e.ent === 'building' || e.ent === 'site' ? e.y + e.h / 2 : p.y;
  },
  work(world, p, a): WorkResult {
    {const block=cellarAccess(world,p,world.byId.get(a.targetId));if(block)return `fail:${block}`;}
    const blocked = relocationPackingBlocker(world,p,a); if (blocked) return `fail:${blocked}`;
    const waitingAt=world.byId.get(a.targetId),waitingBuilding=waitingAt?.ent==='building'?waitingAt:undefined;
    const requested=(a.data.items??{}) as Items;
    const waiting=preservationCollectionReason(world,p,waitingBuilding,requested);
    if(waiting&&waitingBuilding&&!Object.entries(requested).some(([k,n])=>
      (waitingBuilding.store.items[k as ItemKind]??0)>0&&withdrawAllowance(world,waitingBuilding,p,k as ItemKind,n!)>0&&invRoom(world,p,k as ItemKind)>0)){
      if((a.data.preservationWait??0)>=PRESERVATION_COLLECTION_WAIT)return `fail:${waiting}; leave and try later`;
      a.data.preservationWait=(a.data.preservationWait??0)+1;a.blocked=waiting;
      return 'continue';
    }
    if(a.data.preservationWait!==undefined)a.blocked='';
    faceToward(p, a.tx, a.ty);
    a.progress++;
    if (a.progress < a.duration) return 'continue';
    const c = containerItems(world, a.targetId);
    if (!c) return 'fail:the place is gone';
    if (a.data.clearLeanTo) {
      if (!waitingBuilding) return 'fail:the shelter is gone';
      const reason = clearanceBlocker(world, p, waitingBuilding);
      if (reason) return `fail:${reason}`;
    }
    const want = (a.data.items ?? {}) as Record<string, number>;
    let moved = 0;
    const took: Record<string, number> = {};
    const e = world.byId.get(a.targetId);
    {const blocked=pileAccessBlocker(p,e);if(blocked)return `fail:${blocked}`;}
    const supply = supplyRefusal(world, p, a, e?.ent === 'building' ? e : undefined);
    if (supply) {
      if (e?.ent === 'building' && p.indoors === e.id) observe(world, p, e);
      return `fail:${supply}`;
    }
    if (a.data.materialStock && (!e || e.ent !== 'building' || !mayCollectMaterialStock(p, e, world, a.data.materialStock))) {
      if (e) observe(world, p, e);
      return 'fail:this material store is no longer shared or ours';
    }
    const loanTool = a.data.householdLoan ? toolById(world,a.data.householdLoan) : undefined;
    if (a.data.householdLoan && (!hasHouseholdLoans(world) || !loanTool?.loan || loanTool.loan.home !== a.targetId ||
        e?.ent !== 'building' || e.hhId !== p.hhId || Object.keys(want).length !== 1 || want[loanTool.kind] !== 1))
      return 'fail:the household loan is no longer here';
    for (const k of Object.keys(want)) {
      let n = want[k];
      if (e && e.ent === 'building') n = withdrawAllowance(world, e, p, k as ItemKind, n);
      if (e && e.ent === 'building' && isFoodKind(k as ItemKind)) n = Math.min(n, availableStoreFood(world, e.id, p.id, k as ItemKind));
      if (n <= 0) continue;
      const gear=ownedGearRules(world,k as ItemKind),record=loanTool ?? (gear?ownedGearAt(world,p,a.targetId,k as ItemKind)[0]:undefined);
      if(gear&&!record)continue;
      const m = transfer(world, c.items, p.inv, carryCap(world, p), k as ItemKind, gear?Math.min(n,1):n, c.kind + ':' + a.targetId, 'person:' + p.id, 'withdraw',record?.id);
      moved += m;
      if (m > 0) took[k] = (took[k] ?? 0) + m;
      if (m > 0 && e && e.ent === 'building') {
        if (isFoodKind(k as ItemKind)) spendStoreClaim(world, e.id, p.id, k as ItemKind, m);
        noteWithdraw(world, e, p, k as ItemKind, m);
        recordCivicBenefit(world, p, e, k as ItemKind, m);
        if (loanTool) noteLoanStorage(world,p,loanTool,false);
        else if (isToolItem(k as ItemKind)) borrowFromRack(world, p, k as ToolKind, m);
      }
    }
    if (e) observe(world, p, e);
    const cleared = a.data.clearLeanTo && waitingBuilding && takeDownEmptyShelter(world, p, waitingBuilding);
    if (moved === 0 && cleared) return 'done';
    if (moved === 0) {
      noteFailure(world, p, a.targetId, 'nothing there to take');
      return 'fail:there was nothing to take';
    }
    a.cycle = moved;
    if (e?.ent === 'building') noteHomeUse(world, p, e, foodUnits(took), 'took'); // rules 360
    noteTaken(world, p, e, took, a.id);
    return 'done';
  },
  onEnd(world, p, a) {
    if (a.cycle > 0) addLog(world, p, 'work', takenLine(world, p, a.id) ?? `Took ${a.cycle} item${a.cycle > 1 ? 's' : ''} from storage.`);
  },
});

/** A tool left on a shared rack is no longer anyone's own: it becomes the settlement's, free to be borrowed and brought back. */
function donateToRack(world: World, buildingId: number, p: Person, kind: ToolKind, n: number): void {
  if(ownedGearRules(world,kind))return;
  let left = n;
  for (const t of world.tools) {
    if (left <= 0) break;
    if (t.holder === buildingId && t.kind === kind && t.ownerHh === p.hhId && !t.loan) {
      t.ownerHh = 0;
      left--;
    }
  }
}

function fulfillHaul(world: World, p: Person, c: import('./types').Commitment): void {
  fulfillCommitment(world, p, c.id);
}

/** A tool taken off a shared rack belongs to someone else (or to nobody): it comes with a promise to return it. */
function borrowFromRack(world: World, p: Person, kind: ToolKind, n: number): void {
  let left = n;
  for (const t of world.tools) {
    if (left <= 0) break;
    if (t.holder === p.id && t.kind === kind && !t.loan && t.ownerHh !== p.hhId) {
      t.loan = { lender: 0, borrower: p.id, due: world.tick + LOAN_TERM };
      left--;
    }
  }
}
