import { beliefsOfKinds } from './belief_reads';
import { winterFuelOption } from './winter_fuel';
import { fuelInRoom } from './domestic_heat';
import { homeProject, homeCargo, hasShelterLoad } from './shelter_load';
import { recallsPatch } from './home_maintenance';
import { hasGatheringKnowledge } from './gathering_knowledge'; // rules 324
import { hasHouseholdLoans } from './loan_history';
import { hasMending, heldForMending } from './mending';
import { remembersRetiredShelter } from './retire_lean_to';
import {herdReasons} from './herd_value';
import {houses} from './farm_species';
import {HOUSING_NEED_FROM,housingWanted} from './livestock_housing';
import { FARM_FOODS } from './constants';
import { eveningFireOptions } from './evening_fire';
import { hallEveningOptions } from './hall_repair';
import { farmDraw } from './farm_draw';
import { grainGoesToBins } from './grain_kept';
import { plotsWanted } from './farm_scale';
import { spearReady, spearWorth, toolRecipe, wantsSpearReady } from './wooden_spear';
import { toyOptions } from './toys';
import { ownMakingOptions } from './own_making';
import { heldForMaking } from './making_hold';
import { hungerToActOn, providePull } from './child_feeding';
import { HAD_FOOD_REASON, hasHandoverTruth, recentlyHadFood } from './handover_outcome';
import { firstHomePassesCap } from './home_first';
import { BASKET_ROOM_WEIGHT, basketRoomShort, basketWant, basketWorth, hasBasketRoom, hasBasketWant } from './carry_more';
import { hasLocalDeath, knowsDeath } from './death_knowledge';
import { mealOf } from './meals';
import { GATHERING_FUEL, GATHERING_LEAD, GATHERING_WEIGHT, hasGatheringFire } from './swap_and_fire';
import {addSharedProjectOption} from './shared_projects';
import {hasRods} from './fishing_rods';
import {hasCellars,cellarDemand} from './cellars';
import {wellDemand,hasWells,wellFetchOptions} from './wells';
import { householdFitting } from './personality_rules';
import {knownColdHearth} from './hearth';
import {hasLivedLife} from './lived_life';
import {hasChildhood} from './childhood_rules';
import {reservedFor} from './reserved_goods';
import {toolCapacityBlock} from './tool_feasibility';
import {harvestPackFull} from './hungry_harvest';
import {hasCriticalSearch} from './water_search';
import {hungryHarvestOptions} from './hungry_harvest';
import { hasEcology } from './ecology';
import {mayTakeKnownPile} from './pile_access';
import {hasOffcuts} from './offcuts';
import { homeWaterOption } from './home_water';
import {hasPromiseExpectations,promisedPerson,promisedLocation} from './promise_expectations';
import { hasTownships, mayWorkProject, participation, townshipOf } from './townships';
import { newActivity } from './activities';
import { freeInv, freeOf, planDeliveringTo, preparingReserve } from './intent';
import { setToolWant } from './intent_hooks';
import { durableReserve, homeStoreBelief, sharesFreshMeat, storageFoods } from './provision';
import { RATION_WEIGHT, hasPackMaterials, packFullWorth, rationApplies, rationKeep, tripWaitsForFillingPack } from './light_pack';
import { explainsHousing } from './shelter';
import {hasHomeReplacement,layoutHome} from './home_replacement';
import { buildPromises, needsSupply, siteCargo } from './build_promises';
import { fractionAvailable, knownConstructionWork } from './construction_finish';
import {waterSearchPurpose} from './water_search';
import { WINTER_SHELTER_BOOST, winterCue, winterShelterWindow } from './winter_shelter';
import { LARDER_PER_MEMBER, larderHoldsHut } from './hut_before_larder';
import { makesSpears } from './defence';
import { isThreat } from './wildlife';
import { BUILD_DEF, DAY, FIRE_MAX_FUEL, REPAIR_USES, SUNRISE, TOOLS, TOOL_RECIPE, WEIGHT, WORK, homeNoun, isHomeType, isSolidHome } from './constants';
import { openSitesNear, repairMaterial } from './act_build';
import { rulesOf, within } from './rules';
import { runsRulesVersion } from './rulesversion';
import { keepCurrent } from './kept_target';
import { residentCareOptions } from './resident_care';
import {prioritizeCareReturn} from './care_supply';
import {activeCareJourney} from './care_journey';
import {hasWarmthDuty,fuelAvailable} from './warmth_duty';
import { LOW_FIRE_REASON, has319, lowFireFetch } from './rules_319';
import { STORE_FULL, overflowChoice } from './rules_320';
import {hasRepairDuty,roofDuty,repairSupplies} from './repair_duty';
import {promisedSupply,promisedText} from './promised_supply';
import {knownNeeds} from './remembered_need';
import { baseHub, nearestHub } from './settlements';
import { collectMaterialStock, depositLead } from './production';
import { rememberedMaterialStores, usesMaterialStock } from './material_stock';
import { STORED_STONE_UTILITY, hasFirstStorehouse, hasKnownFirstStorehouse, hasStoredStoneCue, knownSolidHomeNear, knownStoreHoldsStone, noFirstStorehouse, noKnownStorehouseNear } from './shared_stone';
import { seedStorageOption } from './seed_storage';
import { isFacilityType } from './recipes';
import { toolsHeldBy } from './toolreg';
import { findBuildSpot } from './buildings';
import { foodUnits, invRoom, invWeight, roomFor } from './economy';
import { dayFraction } from './environment';
import { findPlotSpot } from './farming';
import { delBelief, missingMaterials, noteFailure, recentFailure } from './knowledge';
import { careStoreOption, careWaterStoreOption } from './care_capacity';
import { SOURCE_NOUN, SOURCE_VERB } from './labels';
import { carryCap, stageOf } from './people';
import { fireCommitment, hasPracticalCare } from './responsibilities';
import { birthHelpCommitmentOption } from './birth_help';
import { fetchCommitmentOption } from './fetch_home';
import { Scorer, addBlocked, addOption, beliefsByKind, countBeliefsOfKind, dangerAt, eta, foodCount, pen, rankWaterSpots, sourceUsable, spotNear, traitMods, whereIs } from './optutil';
import type { Ctx } from './optutil';
import { foragePlans } from './options_survival';
import { affinityOf } from './relations';
import { hashUnit } from './rng';
import { hauntsFor, leisureOn, pickHaunt } from './leisure';
import { soloPlayOptions, varietyPlayOptions } from './play';
import { leaveHeaviestOption } from './leave_heaviest';
import { ranOutWorth } from './builder_fetches';
import type { Belief, BeliefKind, BuildingType, Commitment, FoodKind, Items, ItemKind, Person, SourceType, ToolKind, World } from './types';
import { hasFoodFetch } from './food_help';
import { hasDeliveryPlace } from './delivery_place';
import { reportedDoorMeal } from './doorway_meal';
import './batch_plan';
import { isFood } from './social';
import { T } from './types';

import { payNudge } from './learning';
import { hyp } from './util';
import {projectAvailable,projectCraftPlan} from './project_step';
import { SITE_REFUSED_REST, hasKnownSites } from './known_people';
import { recordGatherDiagnostic } from './gather_diagnostics';
const unitsOf = (n: number | undefined): number => n ?? 0;

// ───────────────────────── household situation ─────────────────────────
export interface HhState {
  foodStock: number;
  foodTarget: number;
  shortage: number;
  homeFood: number;
  homeSeeds: number;
}

export function hhState(ctx: Ctx): HhState {
  const { p, world } = ctx;
  let homeFood = 0;
  let homeSeeds = 0;
  for (const b of beliefsByKind(p, ['building'])) {
    if(hasCellars(world)&&b.hh===p.hhId&&b.btype==='cellar')homeFood+=foodCount(b.items??{});
    if (b.hh === p.hhId && isHomeType(b.btype)) {
      homeFood += foodCount(b.items ?? {});
      homeSeeds += unitsOf(b.items?.seeds);
    }
  }
  const mem = Math.max(1, ctx.members.length);
  const foodStock = ctx.food + homeFood;
  const foodTarget = (ctx.dependents.length > 0 || mem > 1 ? 6 : 4.5) * mem;
  const shortage = Math.max(0, Math.min(1, 1 - foodStock / foodTarget));
  return { foodStock, foodTarget, shortage, homeFood, homeSeeds };
}

export function nightMult(ctx: Ctx): number {
  return ctx.night ? 0.22 : 1;
}

export function weatherMult(ctx: Ctx): number {
  const w = ctx.world.weather;
  return 1 - 0.55 * w.storm * traitMods(ctx.p).caution - 0.15 * w.rain * traitMods(ctx.p).caution;
}

/**
 * Where this person's settlement is, for the rules that count things "in the same settlement" (rules.ts): their home, or the camp if
 * they have none. With the ordinary rules that radius is the whole world, so this makes no difference.
 */
export function settlementAnchor(ctx: Ctx): { x: number; y: number } {
  const home = ctx.home;
  if (home) return { x: home.x + home.w / 2, y: home.y + home.h / 2 };
  const hub = nearestHub(ctx.world, ctx.p.x, ctx.p.y);
  return { x: hub.x, y: hub.y };
}

// One decision asks about the same few households over and over: once for every building and every site of theirs that this person
// knows. Nobody dies, moves house or comes of age, and nobody's regard changes, while somebody is making up their mind, so each
// household is looked at once per decision. The answers go with the decision's own Ctx.
interface Neighbours { regard: number; dwellers: number; strong: number }
const neighbours = new WeakMap<Ctx, Map<number, Neighbours>>();
function neighboursOf(ctx: Ctx, hhId: number): Neighbours {
  let known = neighbours.get(ctx);
  if (!known) neighbours.set(ctx, known = new Map());
  let n = known.get(hhId);
  if (n) return n;
  n = { regard: -100, dwellers: 0, strong: 0 };
  for (const q of ctx.world.persons) {
    if (!q.alive || q.hhId !== hhId) continue;
    n.regard = Math.max(n.regard, affinityOf(ctx.p, q.id));
    n.dwellers++;
    const st = stageOf(ctx.world, q);
    if (st === 'adult' || st === 'youth') n.strong++;
  }
  known.set(hhId, n);
  return n;
}

export function friendlyTo(ctx: Ctx, hhId: number): number {
  return neighboursOf(ctx, hhId).regard;
}

/**
 * How much fuel the camp fire should hold right now. By day a little is enough; from the afternoon on it has to be built up
 * so that it lasts until sunrise, because nobody is awake to feed it in the small hours.
 */
export function fireFuelWanted(world: Ctx['world']): number {
  const frac = dayFraction(world.tick);
  const eveningComing = frac > 0.55 || frac < SUNRISE;
  if (!eveningComing) return 500;
  const untilDawn = ((SUNRISE - frac + 1) % 1) * DAY;
  return Math.min(FIRE_MAX_FUEL * 0.8, untilDawn + 250);
}

/**
 * How much does keeping this building sound matter to this person? 1 for their own home (or the storehouse),
 * less for a neighbour's home when the people living there cannot easily manage it themselves (only elders and children)
 * and the helper is the sort to lend a hand, 0 for everything else.
 */
export function repairStake(ctx: Ctx, b: Belief): number {
  if (remembersRetiredShelter(ctx, b) && !roofDuty(ctx.p, b.id)) return 0;
  if (b.btype === 'storehouse' || b.hh === ctx.p.hhId) return 1;
  if(hasWells(ctx.world)&&b.btype==='well'&&b.hh===0)return 0.5+0.5*ctx.p.traits.generosity;
  // having promised to mend it
  if (ctx.p.commitments.some((c) => c.status === 'active' && c.kind === 'work' && c.destKind === 'building' && c.destId === b.id)) return 1;
  // a common hall, granary or workshop belongs to everybody: those who use it keep it up
  if (b.hh === 0 && isFacilityType(b.btype as BuildingType) && b.btype !== undefined) return 0.5 + 0.5 * ctx.p.traits.generosity;
  if (!isHomeType(b.btype) || !b.hh) return 0;
  const { p } = ctx;
  const { dwellers, strong } = neighboursOf(ctx, b.hh);
  if (dwellers === 0) return 0;
  const f = friendlyTo(ctx, b.hh);
  if (strong === 0) return f >= 5 || p.traits.generosity > 0.6 ? 0.5 + 0.5 * p.traits.generosity : 0;
  return f >= 30 ? 0.25 + 0.25 * p.traits.generosity : 0;
}

/** should this person consider a site (by its owner household) to be theirs or a friend's to help with? */
/** a building site in words that read naturally after "for" / "to finish" */
export function siteNoun(why: string, btype?: string): string {
  const t = (btype ?? 'building').replace('_', '-');
  if (why === 'a shared project') return `the shared ${t}`;
  if (why === 'a promise I made') return `the ${t} I promised to help with`;
  return `${why} ${t}`;
}

export function siteRelation(ctx: Ctx, b: Belief): { ok: boolean; mult: number; why: string } {
  const member = participation(ctx.world, ctx.p, b.id);
  if (!mayWorkProject(ctx.world, ctx.p, b.id)) return { ok: false, mult: 0, why: 'has not agreed to this public project' };
  if (member?.status === 'supporting') return { ok: true, mult: 1, why: 'a public project I support' };
  if (b.hh === ctx.p.hhId) return { ok: true, mult: 1, why: 'my household’s' };
  // a workshop, granary or hall will serve everyone: people are glad to help raise one
  if (b.btype && isFacilityType(b.btype as BuildingType)) return { ok: true, mult: 0.38 + 0.5 * ctx.p.traits.generosity + 0.22 * ctx.p.traits.sociability, why: 'a shared project' };
  if (b.hh === 0) return { ok: true, mult: 0.45 + 0.7 * ctx.p.traits.generosity, why: 'a shared project' };
  const f = friendlyTo(ctx, b.hh ?? 0);
  if (f >= 28) return { ok: true, mult: 0.35 + (f - 28) / 100 + 0.25 * ctx.p.traits.generosity, why: 'a friend’s' };
  return { ok: false, mult: 0, why: 'belongs to people they hardly know' };
}

// ───────────────────────── food stockpiling ─────────────────────────
function optStockpile(ctx: Ctx): void {
  const { world, p } = ctx;
  if (ctx.drives.hunger > 22) return; // personal hunger is handled elsewhere
  const hs = hhState(ctx);
  const tm = traitMods(p);
  let depHunger = 0;
  // rules 106 (remembered_need.ts): a dependant out of sight counts as they looked when last seen, not as they are
  for (const d of ctx.dependents) { const kn = knownNeeds(world, p, d, ctx.seenPersons.some((s) => s.id === d.id)); if (kn) depHunger = Math.max(depHunger, Math.max(0, 55 - kn.hunger) / 55); }
  const providerBonus = (ctx.dependents.length > 0 ? 7 : 0) + providePull(world, p, ctx.members); // rules 214: more for each under-twelve at home
  const base = (9 + 26 * hs.shortage + providerBonus + 18 * depHunger) * tm.work * nightMult(ctx) * weatherMult(ctx);
  // Somebody who has taken on putting a reserve by still gets the option when the ambient urge is below the floor - the plan
  // is their reason, and an option that is never generated cannot be a step. The urgency itself is unchanged, so this only
  // decides whether the choice is OFFERED; the plan's own bounded nudge (intent.ts NUDGE) still has to beat everything else.
  // `preparingReserve` is false for every plan kind that existed before rules version 2, so this reads the same in an older
  // world as it always did.
  const prepping = preparingReserve(p);
  if (base < 6 && !prepping) return;
  if (ctx.food >= 8) return; // already carrying plenty: bring it home instead
  // rules 46: a season reserve is put by in what keeps. Grain spoils at a fifth of the rate of berries (constants.ts PERISHABLE),
  // so a plan for the winter gathers grain when the person knows a wild grain source worth the walk, and only falls back to
  // any food when none is; a hardship plan and every world below 46 gather as before.
  const durable = durableReserve(world, p);
  const before = ctx.options.length;
  foragePlans(ctx, { urgency: base, mode: 'stock', baseLabel: hs.shortage > 0.5 ? 'household is short of food' : durable ? 'putting grain by for the winter' : prepping ? 'putting food by for the household' : 'building a food reserve', only: durable ? 'grain' : undefined });
  if (durable && ctx.options.length === before) foragePlans(ctx, { urgency: base, mode: 'stock', baseLabel: 'putting food by for the winter (no grain to be had)' });
}

function optDepositFood(ctx: Ctx): void {
  const { world, p } = ctx;
  const smallPack = hasChildhood(world) && ctx.stage === 'child';
  // rules 205 (light_pack.ts): with a home store they know, one portion is the ration and the rest is more than they need to carry
  // rules 208: not for a child, whose pack of five the rule was never sized for
  const ration = rationApplies(world, ctx.stage === 'child') && !!homeStoreBelief(p);
  const keepSelf = rationKeep(world, ration, ctx.drives.hunger > 0 ? 3 : 2);
  const foodKinds = storageFoods(world);
  const sharingMeat = sharesFreshMeat(world) && ((p.inv.meat ?? 0) > 0 || (p.inv.pork ?? 0) > 0);
  const countUnreserved = smallPack || ration || sharingMeat;
  const unreserved = countUnreserved ? Object.fromEntries(foodKinds.map(k=>[k,Math.max(0,(p.inv[k]??0)-reservedFor(world,p,k))])) : p.inv;
  // rules 243 (grain_kept.ts): with a granary known, grain is for the bins (production.ts optGranaryStore), not for here
  const grainOut = grainGoesToBins(world) && beliefsByKind(p, ['building']).some((b) => b.btype === 'granary');
  const surplus = (countUnreserved ? foodKinds.reduce((n,k)=>n+(unreserved[k]??0),0) : ctx.food) - keepSelf - (grainOut ? unreserved.grain ?? 0 : 0);
  const partialReserve=hasLivedLife(world)&&preparingReserve(p);
  // rules 204 (carry_more.ts): the pack is what keeps the basket's wood from being fetched, so one spare portion is worth taking home
  const roomShort = basketRoomStall(ctx);
  if (surplus < (partialReserve||smallPack||roomShort||ration?1:2)) return;
  // lab only (light_pack.ts setFillingTrips, off in every world): the ration's trip home waits for a filling pack
  if (ration && !partialReserve && !smallPack && !roomShort && tripWaitsForFillingPack(world, surplus, invWeight(p), carryCap(world, p))) return;
  for (const b of beliefsByKind(p, ['building'])) {
    const cellar=hasCellars(world)&&b.btype==='cellar'&&b.hh===p.hhId;
    const mine = b.hh === p.hhId && (isHomeType(b.btype)||cellar);
    const comm = b.btype === 'storehouse';
    if (!mine && !comm) continue;
    if(surplus<2&&!mine)continue;
    const used = Object.entries(b.items ?? {}).reduce((s, [k, n]) => s + (n ?? 0) * WEIGHT[k as ItemKind], 0);
    const cap = BUILD_DEF[b.btype as BuildingType].cap;
    if (cap - used < ((partialReserve||smallPack||ration)&&mine?1:2)) {
      addBlocked(ctx, 'deposit', 'Store food', b.id, 'remembers it being full', 'store');
      continue;
    }
    const e = eta(ctx, b.x, b.y);
    const sc = new Scorer()
      .add('surplus food', 10 + Math.min(surplus, 8) * 1.2)
      .add(mine ? 'for my household' : 'for everyone', mine ? 4 + ctx.dependents.length * 3 : 2 + 5 * p.traits.generosity)
      .add('walking', -pen(e));
    if(cellar)sc.add('the cool cellar slows spoilage',7);
    if (roomShort && mine) sc.add('room in my pack for the basket’s wood', BASKET_ROOM_WEIGHT);
    if (ration && mine) {
      sc.add('more food than I need to carry', RATION_WEIGHT);
      const full = packFullWorth(invWeight(p), carryCap(world, p));
      if (full > 0) sc.add('my pack is filling up', full);
    }
    if (sc.total < 8 && !(smallPack && mine)) continue;
    const items: Record<string, number> = {};
    // Pack in storage order, keeping a ration for the walk back.
    let toStore = surplus;
    let space = cap - used;
    for (const k of foodKinds) {
      const have = grainOut && k === 'grain' ? 0 : unreserved[k] ?? 0;
      const give = sharingMeat ? Math.min(have, toStore, Math.floor(space / WEIGHT[k])) : Math.min(have, toStore);
      if (give > 0) {
        items[k] = give;
        toStore -= give;
        space -= give * WEIGHT[k];
      }
    }
    if (sharingMeat && Object.keys(items).length === 0) {
      addBlocked(ctx, 'deposit', 'Store food', b.id, 'no carried surplus portion fits the remembered space', 'store');
      continue;
    }
    if(smallPack&&mine&&!Object.keys(items).some(k=>(items[k]??0)>0&&cap-used>=WEIGHT[k as ItemKind])){
      addBlocked(ctx,'deposit','Bring food home',b.id,'no carried surplus portion fits the remembered space','store');continue;
    }
    if(smallPack&&mine&&sc.total<8)sc.add('return a small surplus home',8-sc.total);
    addOption(ctx, {
      kind: 'deposit',
      label: cellar ? 'Store food in the cellar' : mine ? 'Bring food home' : 'Add food to the storehouse',
      goal: mine ? 'to feed the household' : 'to share with the community',
      need: null,
      util: (smallPack && mine ? Math.max(8,sc.total) : sc.total) * nightMult(ctx),
      parts: sc.parts,
      eta: e + 20,
      key: `deposit:${b.id}:food`, cargo:items,
      targetId: b.id,
      tag: 'store',
      make: () => {
        const spot = spotNear(world, p, b);
        if (!spot) return null;
        return newActivity(world, p, {
          kind: 'deposit',
          label: cellar ? 'Carrying food into the cellar' : mine ? 'Bringing food home' : 'Taking food to the storehouse',
          goal: mine ? 'to feed the household' : 'to share with the community',
          targetId: b.id,
          targetType: 'building',
          tx: b.x,
          ty: b.y,
          spotX: spot.x,
          spotY: spot.y,
          utility: sc.total,
          minCommit: 40,
          maxTicks: 600,
          data: { items, ...(sharingMeat && (items.meat || items.pork) ? { meatStoreKeep: keepSelf } : {}), ...(roomShort && mine ? { basketRoom: true } : {}), ...(ration && mine ? { ration: true } : {}) },
        });
      },
    });
  }
}

/** Rules 320: the rest of a load that just found a full store. One follow-on deposit, to a place they can name. */
function optOverflow(ctx: Ctx): void {
  const { world, p } = ctx;
  const choice = overflowChoice(world, p);
  if (!choice) return;
  for (const id of choice.skipped) addBlocked(ctx, 'deposit', 'Leave the rest', id, STORE_FULL, 'store');
  const b = choice.belief;
  if (!b || !Object.keys(choice.items).length) return;
  const spot = spotNear(world, p, b);
  if (!spot) return;
  const walk = eta(ctx, b.x, b.y);
  const sc = new Scorer().add(choice.goal, 32).add('walking', -pen(walk));
  const targetType = choice.where === 'building' ? 'building' : choice.where === 'site' ? 'site' : 'pile';
  addOption(ctx, {
    kind: 'deposit',
    label: choice.label,
    goal: choice.goal,
    need: null,
    util: Math.max(28, sc.total) * nightMult(ctx),
    parts: sc.parts,
    eta: walk + 20,
    key: `overflow:${b.id}`,
    cargo: choice.items,
    targetId: b.id,
    tag: 'store',
    make: () => newActivity(world, p, {
      kind: 'deposit',
      label: choice.label,
      goal: choice.goal,
      targetId: b.id,
      targetType,
      tx: b.x,
      ty: b.y,
      spotX: spot.x,
      spotY: spot.y,
      utility: sc.total,
      minCommit: 40,
      maxTicks: 600,
      data: { items: { ...choice.items }, overflow: true },
    }),
  });
}

/** Rules 204 (carry_more.ts): does this grown person want a basket whose wood will not fit in the pack as it is? */
function basketRoomStall(ctx: Ctx): boolean {
  const { world, p } = ctx;
  if (!hasBasketRoom(world) || ctx.stage === 'child' || (p.inv.basket ?? 0) > 0) return false;
  const missing = TOOL_RECIPE.basket.wood - freeOf(p, 'wood');
  const room = invRoom(world, p, 'wood');
  if (missing <= 0 || room >= missing) return false;
  return basketRoomShort(world, wantedTool(ctx) === 'basket', missing, room);
}

// ───────────────────────── materials ─────────────────────────
export interface MatNeed {
  siteId?: number;
  item: ItemKind;
  n: number;
  base: number;
  why: string;
  tag: string;
}

export function relevantSites(ctx: Ctx): { b: Belief; rel: ReturnType<typeof siteRelation> }[] {
  const out: { b: Belief; rel: ReturnType<typeof siteRelation> }[] = [];
  for (const b of beliefsByKind(ctx.p, ['site'])) {
    if (!mayWorkProject(ctx.world, ctx.p, b.id)) continue;
    const rel = siteRelation(ctx, b);
    const committed = ctx.p.commitments.some((c) => c.status === 'active' && c.siteId === b.id);
    if (rel.ok || committed) out.push({ b, rel: committed ? { ok: true, mult: Math.max(rel.mult, 1), why: 'a promise I made' } : rel });
  }
  return out;
}

export function materialNeeds(ctx: Ctx): MatNeed[] {
  const { p, world } = ctx;
  const needs: MatNeed[] = [];
  for(const b of beliefsByKind(p,['building']))if(knownColdHearth(ctx,b)&&!fuelInRoom(ctx,b)&&fuelAvailable(world,p,'offcuts')<1)needs.push({item:'wood',n:2,base:34,why:'to fuel our cold home hearth',tag:'fire'});
  for (const { b, rel } of relevantSites(ctx)) {
    const blockedBuilder = buildPromises(world) && p.commitments.some(c =>
      c.kind === 'help_build' && c.status === 'active' && c.siteId === b.id) && needsSupply(world, b);
    for (const k in b.need ?? {}) {
      let n = unitsOf(b.need?.[k as ItemKind]);
      // rules 101 (promised_supply.ts): what somebody promised to bring for this site is not fetched again meanwhile
      const promised = n > 0 ? promisedSupply(world, p, k as ItemKind, b.id) : null;
      if (promised) { n = Math.max(0, n - promised.amount); const reason = promisedText(promised, k as ItemKind); if (!ctx.blocked.some((o) => o.targetId === b.id && o.blocked === reason)) addBlocked(ctx, 'gather', `Get ${k} for ${siteNoun(rel.why, b.btype)}`, b.id, reason, 'site'); }
      // rules 232 (builder_fetches.ts): what a site lacks counts for more to the builder who lately stopped there for want of it
      if (n <= 0) continue;
      const supply = blockedBuilder || buildPromises(world) && p.commitments.some(c =>
        c.kind === 'haul' && c.status === 'active' && c.siteId === b.id && c.item === k);
      const base = 34 * rel.mult + 4 + ranOutWorth(world, p, b.id);
      needs.push({ item: k as ItemKind, n, base: supply ? Math.max(50, base) : base,
        why: supply ? 'to keep my promise to help build' : `for ${siteNoun(rel.why, b.btype)}`, tag: 'site', siteId: b.id });
    }
  }
  // repairs
  for (const b of beliefsByKind(p, ['building'])) {
    if (b.btype === 'fire') {
      const fuel = (b.fuel ?? 0) - (world.tick - b.seen) * 0.85;
      const duty=hasWarmthDuty(world)&&fireCommitment(p,b.id);
      if(duty){
        if(fuel<FIRE_MAX_FUEL*0.8&&fuelAvailable(world,p,'offcuts')<1){
          const covered=has319(world,'fetch')&&fuelAvailable(world,p,'wood')<1;
          if(!covered)needs.push({item:'wood',n:1,base:48,why:`to obtain fuel for the fire I promised to keep (#${b.id})`,tag:'fire'});
        }
        continue;
      }
      if (fuel < fireFuelWanted(world)) {
        const need=hasOffcuts(world)?Math.max(0,2-freeOf(p,'offcuts')*0.5):2;
        // The draw stays, so a world at 319 calls it exactly when 318 did. The empty pack is the short fetch below,
        // which does not take store timber; pushing this need as well would send gatherMaterial into the stores.
        if (need>0&&hashUnit(p.id, Math.floor(world.tick / 400), b.id) < 0.3 + 0.45 * p.traits.generosity) {
          const emptyPack = has319(world, 'fetch') && fuelAvailable(world, p, 'offcuts') < 1 && fuelAvailable(world, p, 'wood') < 1;
          if (!emptyPack) needs.push({ item: 'wood', n: need, base: 24 + 6 * p.traits.generosity, why: 'to keep the fire going', tag: 'fire' });
        }
      }
      continue;
    }
    const duty=hasRepairDuty(world)&&roofDuty(p,b.id);
    if(duty){
      if((b.cond??100)<62&&!repairMaterial({type:(b.btype??'hut') as BuildingType},repairSupplies(world,p,b.id)))needs.push({item:'wood',n:1,base:48,why:`to obtain a wood patch for the roof I promised to repair (#${b.id})`,tag:'repair-duty'});
      continue;
    }
    const stake = repairStake(ctx, b);
    if (stake > 0 && (b.cond ?? 100) < (stake === 1 ? 55 : 45)) {
      const cond = b.cond ?? 55;
      const own = stake === 1;
      const kind = (b.btype ?? 'building').replace('_', '-');
      const use = REPAIR_USES[(b.btype ?? 'hut') as BuildingType] ?? 'wood';
      needs.push({ item: use, n: use === 'wood' ? 2 : 1, base: (25 + (55 - cond) * 0.3) * stake, why: own ? `to repair the ${kind}` : `to help keep a neighbour’s ${kind} standing`, tag: 'repair' });
    }
  }
  // a tool this person wants
  const tool = wantedTool(ctx);
  if (tool) {
    const r = toolRecipe(world, tool);
    // rules 204 (carry_more.ts): the wood for a basket is worth a little more than the makings of another tool
    if (r.wood) needs.push({ item: 'wood', n: r.wood, base: 15 * p.traits.diligence + 6 + basketWorth(world, tool) + spearWorth(world, tool), why: `to make ${/^[aeiou]/.test(tool) ? 'an' : 'a'} ${tool}`, tag: 'craft' });
    if (r.stone) needs.push({ item: 'stone', n: r.stone, base: 15 * p.traits.diligence + 6, why: `to make ${/^[aeiou]/.test(tool) ? 'an' : 'a'} ${tool}`, tag: 'craft' });
  }
  // a worn tool is mended with a handle, or at a pinch a piece of wood
  for (const t of toolsHeldBy(world, p.id)) {
    if (t.wear >= 55 && (p.inv.handles ?? 0) < 1 && (p.inv.wood ?? 0) < 1 && t.kind !== 'jar' && !t.mending) {
      needs.push({ item: 'wood', n: 1, base: 12 + (t.wear - 55) * 0.35, why: `to mend my ${TOOL_RECIPE[t.kind].label}`, tag: 'craft' });
      break;
    }
  }
  return needs;
}

setToolWant((ctx) => wantedTool(ctx));

/** every tool somebody can make by hand; the water jar is fired at a kiln, not whittled, so it is not one of them */
export type HandTool = 'axe' | 'pick' | 'hoe' | 'basket' | 'hammer' | 'saw' | 'spear' | 'rod';

let workshopTools = true;
export const workshopToolsOn = (): boolean => workshopTools;
export function setWorkshopTools(on: boolean): void { workshopTools = on; }
function workshopTool(ctx: Ctx): HandTool | null {
  if (!workshopTools || ctx.world.settings.dynamics !== 'rich' || !runsRulesVersion(ctx.world, 57) || ctx.stage === 'child') return null;
  const tool = ctx.toolWanted?.kind;
  return tool && tool !== 'jar' && tool !== 'garment' && tool !== 'blanket' && tool !== 'bedding' && tool !== 'net' && tool !== 'trap' && tool !== 'gloves' && tool !== 'shoes' && tool !== 'toy' && !(ctx.p.inv[tool] ?? 0) ? tool : null;
}

export function wantedTool(ctx: Ctx): HandTool | null {
  const { p, world } = ctx;
  if (ctx.stage === 'child') return null;
  const prerequisite = workshopTool(ctx);
  if (prerequisite && !toolCapacityBlock(world,p,prerequisite)) return prerequisite;
  const has = (t: ToolKind) => (p.inv[t] ?? 0) > 0;
  const knowTrees = countBeliefsOfKind(p, 'tree') >= 3;
  const knowRocks = countBeliefsOfKind(p, 'rock') >= 1;
  const farming = world.plots.some((pl) => pl.hhId === p.hhId) || ctx.seeds > 0;
  const builds = p.stats.built > 0 || beliefsByKind(p, ['site']).some((s) => s.hh === p.hhId);
  const options: { t: HandTool; w: number }[] = [];
  if(hasRods(world)&&!has('rod')&&beliefsByKind(p,['fish_spot']).some(b=>b.amount>0&&world.tick-b.seen<DAY))options.push({t:'rod',w:1.8*p.skills.fish});
  // rules 204 (carry_more.ts): every grown person without a basket wants one; before 204 only after gathering more than six units
  const basketW = has('basket') ? 0 : basketWant(world, p.stats.gathered, p.skills.forage);
  if (basketW > 0) options.push({ t: 'basket', w: basketW });
  if (!has('axe') && knowTrees && p.stats.gathered > 3) options.push({ t: 'axe', w: p.skills.wood * 1.4 });
  if (!has('hoe') && farming) options.push({ t: 'hoe', w: p.skills.farm * 1.3 });
  if (!has('pick') && knowRocks && knowTrees) options.push({ t: 'pick', w: p.skills.stone });
  if (!has('hammer') && builds && p.stats.gathered > 6) options.push({ t: 'hammer', w: p.skills.build * 1.25 });
  if (!has('saw') && p.skills.carpentry > 1.04 && knowTrees && p.stats.crafted >= 1) options.push({ t: 'saw', w: p.skills.carpentry * 1.2 });
  // planks are wanted and there is a yard to work them at: the saw is what makes the difference
  const planksWanted = beliefsByKind(p, ['site']).some((s) => unitsOf(s.need?.planks) > 0) && beliefsByKind(p, ['building']).some((b) => b.btype === 'timber_yard');
  if (planksWanted && !has('saw') && knowTrees && p.skills.carpentry >= 0.95) options.push({ t: 'saw', w: 3 });
  // iron tools are forged with a hammer: someone who would swap a wearing tool for an iron one, and knows a smithy, needs their own
  if (!has('hammer') && beliefsByKind(p, ['building']).some((b) => b.btype === 'smithy') && toolsHeldBy(world, p.id).some((t) => t.tier === 0 && t.kind !== 'basket' && t.kind !== 'jar' && t.kind !== 'rod' && t.wear >= 18)) options.push({ t: 'hammer', w: 2 });
  // A SPEAR, from rules version 4 (defence.ts). The reason has to be local and real: a wolf in sight now, or one this
  // person saw within the last day and remembers where. Somebody who has never met one does not want a spear, so a
  // quiet village arms nobody; and the weight is deliberately in the same band as the other wants (an axe reaches about
  // 2.5, a basket about 2) rather than above them, so meeting a wolf is a reason to get one, not a reason to drop
  // everything. One is enough: `has('spear')` ends it.
  // rules 240 (wooden_spear.ts): and from 240 every grown person without one wants one, a little below the other tools
  if (makesSpears(world) && !has('spear')) {
    if (metAWolfLately(ctx)) options.push({ t: 'spear', w: 2.2 });
    else if (wantsSpearReady(world)) options.push({ t: 'spear', w: spearReady() });
  }
  if (!options.length) return null;
  options.sort((x, y) => y.w - x.w);
  const first = options.find(o=>!toolCapacityBlock(world,p,o.t))?.t ?? null;
  // rules 204 (carry_more.ts): the basket's new eagerness does not put aside a tool whose makings are already in hand
  if (first === 'basket' && hasBasketWant(world) && !makingsInHand(world, p, 'basket')) {
    const ready = options.find(o => o.t !== 'basket' && !toolCapacityBlock(world,p,o.t) && makingsInHand(world, p, o.t));
    if (ready) return ready.t;
  }
  return first;
}
/** Does this person hold, free of any plan of theirs, everything the hand tool is made of? */
const makingsInHand = (world: World, p: Person, t: HandTool): boolean => freeOf(p, 'wood') >= toolRecipe(world, t).wood && freeOf(p, 'stone') >= toolRecipe(world, t).stone;

/** Has this person actually met a wolf lately - one in sight now, or one they saw and remember from within the last day? */
export function metAWolfLately(ctx: Ctx): boolean {
  const { world, p } = ctx;
  if (ctx.dangers.length) return true;
  for (const s of p.seen) if (isThreat(world, s)) return true;
  for (const b of beliefsByKind(p, ['danger'])) if (world.tick - b.seen < DAY) return true;
  return false;
}

export type RawMaterial = 'wood' | 'stone' | 'clay' | 'ore';
export const RAW_KINDS: Record<RawMaterial, BeliefKind[]> = { wood: ['tree'], stone: ['rock', 'outcrop'], clay: ['clay_pit'], ore: ['ore_vein'] };
export const isRawMaterial = (k: ItemKind): k is RawMaterial => k === 'wood' || k === 'stone' || k === 'clay' || k === 'ore';

export function gatherMaterial(ctx: Ctx, item: RawMaterial, want: number, base: number, why: string, tag: string, siteId?:number): void {
  const { world, p } = ctx;
  if (usesMaterialStock(world, tag === 'promise' ? 'promise' : 'plan')) {
    const stores = rememberedMaterialStores(world, p, item).map(b => ({ b, e: eta(ctx, b.x, b.y) }));
    stores.sort((a, b) => a.e - b.e);
    for (const { b } of keepCurrent(ctx, stores, 2, c => `collect:${c.b.id}:${item}`)) collectMaterialStock(ctx, b, item, want, base, why, tag);
  }
  const tm = traitMods(p);
  const kinds: BeliefKind[] = RAW_KINDS[item];
  const cands: { b: Belief; est: number; e: number; score: number }[] = [];
  for (const b of beliefsByKind(p, kinds)) {
    const u = sourceUsable(ctx, b, 1);
    if (!u.ok) continue;
    const e = eta(ctx, b.x, b.y);
    const dng = dangerAt(ctx, b.x, b.y);
    let crowd = 0;
    for (const s of ctx.seenPersons) if (s.act === 'gather' && hyp(s.x - b.x, s.y - b.y) < 3) crowd++;
    const score = base - pen(e) - 24 * dng * tm.caution - Math.max(0, crowd - 1) * 5;
    cands.push({ b, est: u.est, e, score });
  }
  cands.sort((a, b) => b.score - a.score);
  if (cands.length) seedStorageOption(ctx, item, base, why, nightMult(ctx) * weatherMult(ctx));
  if (cands.length && world.settings.dynamics === 'rich' && runsRulesVersion(world, 58) && invRoom(world, p, item) < 1)
    addBlocked(ctx, 'gather', `Get ${item} ${why}`, 0, `no room in my pack for one ${item}`, tag);
  for (const c of keepCurrent(ctx, cands, 2, c => `gather:${c.b.id}`)) {
    const type = c.b.kind as SourceType;
    const room = roomFor(p.inv, 9999, item) && invRoom(world, p, item);
    if (room < 1) continue;
    const units = Math.max(1, Math.min(want, Math.floor(c.est), room));
    const sc = new Scorer().add(why, base).add('walking', -pen(c.e));
    const sk = p.skills[type === 'tree' ? 'wood' : 'stone'];
    sc.add('good at it', (sk - 1) * 5);
    const pay = payNudge(world, p, type,c.b.id);
    if (pay) sc.add(pay.label, pay.value);
    const dng = dangerAt(ctx, c.b.x, c.b.y);
    if (dng > 0) sc.add('wolf nearby', -24 * dng * tm.caution);
    const util = sc.total * nightMult(ctx) * weatherMult(ctx);
    const expected = c.e + units * WORK[type];
    addOption(ctx, {
      kind: 'gather',
      label: `${SOURCE_VERB[type]} ${why}`,
      goal: `${why}`,
      need: null,
      util,
      parts: sc.parts,
      eta: expected,
      scopeEstimate: {walk:c.e,work:WORK[type],amount:units,item},
      ...(pay?.sourceReason?{selectionReason:pay.sourceReason}:{}),
      ...(runsRulesVersion(world,73)&&siteId?{purposeSite:siteId}:{}),
      key: `gather:${c.b.id}`,
      targetId: c.b.id,
      tag,
      yields: item,
      make: () => {
        const spot = spotNear(world, p, c.b);
        if (!spot) return null;
        const activity = newActivity(world, p, {
          kind: 'gather',
          label: SOURCE_VERB[type],
          goal: why,
          targetId: c.b.id,
          targetType: 'source',
          tx: c.b.x,
          ty: c.b.y,
          spotX: spot.x,
          spotY: spot.y,
          amount: units,
          utility: util,
          minCommit: 80,
          maxTicks: 1300,
          // `eta` is the expectation the person's own estimate of what pays is later judged against (learning.ts)
          data: { purpose: tag, stype: type, eta: expected },
        });
        recordGatherDiagnostic(activity, { item, requestedUnits: want, believedSourceUnits: Math.floor(c.est), wantedUnits: Math.min(want, Math.floor(c.est)), roomUnits: room, plannedUnits: units });
        return activity;
      },
    });
  }
  if (!cands.length) {
    addBlocked(ctx, 'gather', `Get ${item} ${why}`, 0, `does not know any ${SOURCE_NOUN[RAW_KINDS[item][0] as SourceType]} worth visiting`, tag);
  }
}

function optMaterials(ctx: Ctx): void {
  const needs = materialNeeds(ctx);
  if (!needs.length) return;
  const byItem: Record<string, { n: number; base: number; why: string; tag: string; siteId?:number }> = {};
  for (const n of needs) {
    const cur = byItem[n.item];
    if (!cur) byItem[n.item] = { n: n.n, base: n.base, why: n.why, tag: n.tag, siteId:n.siteId };
    else {
      cur.n += n.n;
      if (n.base > cur.base) {
        cur.base = n.base;
        cur.why = n.why;
        cur.tag = n.tag;
        cur.siteId=n.siteId;
      }
    }
  }
  const wanted = new Set(Object.keys(byItem) as ItemKind[]);
  for (const item of ['wood', 'stone', 'clay', 'ore'] as const) {
    const need = byItem[item];
    if (!need) continue;
    // what one of their own plans has spoken for does not count toward this need: otherwise they would stop fetching because the
    // basket's wood is in the pack, and then not hand that wood over either
    const have = hasRepairDuty(ctx.world)&&need.tag==='repair-duty'?repairSupplies(ctx.world,ctx.p,0)[item]??0:hasWarmthDuty(ctx.world)&&need.tag==='fire'&&item==='wood'?fuelAvailable(ctx.world,ctx.p,'wood'):freeOf(ctx.p, item);
    const missing = need.n - have;
    if (missing <= 0) continue;
    if (ctx.drives.hunger > 30 || ctx.drives.thirst > 30) continue;
    // Version 33: a gather with no room to start may be preceded by leaving a left-over nothing wants (leave_heaviest.ts)
    leaveHeaviestOption(ctx, { item, base: need.base * traitMods(ctx.p).work, why: need.why, sources: RAW_KINDS[item], mult: nightMult(ctx) * weatherMult(ctx), wanted });
    gatherMaterial(ctx, item, missing, need.base * traitMods(ctx.p).work, need.why, need.tag, need.siteId);
  }
}

// ───────────────────────── building ─────────────────────────
function optSites(ctx: Ctx): void {
  const { world, p } = ctx;
  const tm = traitMods(p);
  if (ctx.drives.hunger > 35 || ctx.drives.thirst > 35 || ctx.drives.energy > 45) return;
  for (const { b, rel } of relevantSites(ctx)) {
    const e = eta(ctx, b.x, b.y);
    // Rules 47: a home of the person's own household gets the winter nudge to be finished before winter (winter_shelter.ts).
    const ownHomeSite = b.hh === p.hhId && isHomeType(b.btype);
    const fail = recentFailure(world, p, b.id, 250);
    if (fail) {
      addBlocked(ctx, 'build', 'Work on the building site', b.id, `tried recently: ${fail.reason}`, 'site');
      continue;
    }
    const pledged = p.commitments.some(c => c.status === 'active' && c.siteId === b.id);
    const committed = participation(world, p, b.id)?.status === 'supporting' || pledged;
    const motive = buildPromises(world) && !pledged ? 'I support this project' : 'I promised';
    // deliver what I am carrying. A promise outranks a plan of my own, so a promised delivery may still use material my own plan
    // had spoken for (the plan then says, truthfully, that it is short again); an unpromised errand may not.
    // The second exception is a plan's OWN delivery: a shelter plan that spoke for four wood for THIS site must be able to see
    // those four wood when the time comes to carry them (intent.ts planDeliveringTo). Without it the reservation that keeps the
    // wood out of the fire would also keep it out of the hut, which is a deadlock the plan made for itself.
    const ownPlan = planDeliveringTo(p, b.id) !== null;
    const home = ownHomeSite && hasShelterLoad(world) ? homeProject(p, b.id) : undefined;
    const items: Record<string, number> = {};
    let any = false;
    for (const k in b.need ?? {}) {
      const unclaimed = committed || ownPlan ? (p.inv[k as ItemKind] ?? 0) : freeOf(p, k as ItemKind);
      const have = home ? Math.min(unclaimed, homeCargo(world, p, home, k as ItemKind)) : siteCargo(world, p, b.id, k as ItemKind, unclaimed);
      const give = Math.min(have, unitsOf(b.need?.[k as ItemKind]));
      if (give > 0) {
        items[k] = give;
        any = true;
      }
    }
    if (any) {
      const sc = new Scorer().add('carrying what it needs', 36 * rel.mult + 8).add('walking', -pen(e));
      if (committed) sc.add(motive, 20);
      if (ranOutWorth(world, p, b.id) > 0) sc.add('the building stopped for want of this', ranOutWorth(world, p, b.id));
      if (winterCue(world) && ownHomeSite) sc.add('winter is coming', WINTER_SHELTER_BOOST);
      // rules 205 (light_pack.ts): the proper place for what a site needs is the site, and a filling pack is a reason to go now
      const packFull = hasPackMaterials(world) ? packFullWorth(invWeight(p), carryCap(world, p)) : 0;
      if (packFull > 0) sc.add('my pack is filling up', packFull);
      const util = sc.total * weatherMult(ctx);
      addOption(ctx, {
        kind: 'haul',
        label: `Deliver materials to the ${(b.btype ?? 'building').replace('_', '-')} site`,
        goal: `to help finish ${siteNoun(rel.why, b.btype)}`,
        need: null,
        util,
        parts: sc.parts,
        eta: e + 20,
        key: `haul:${b.id}`,
        targetId: b.id,
        tag: 'site',
        make: () => {
          const spot = spotNear(world, p, b);
          if (!spot) return null;
          return newActivity(world, p, {
            kind: 'haul',
            label: `Delivering ${Object.keys(items).join(' & ')} to the building site`,
            goal: `to help finish ${siteNoun(rel.why, b.btype)}`,
            targetId: b.id,
            targetType: 'site',
            tx: b.x,
            ty: b.y,
            spotX: spot.x,
            spotY: spot.y,
            utility: util,
            minCommit: 40,
            maxTicks: 800,
            data: home ? { items, shelterLoad: home.id } : { items },
          });
        },
      });
    }
    // A neighbour can bring materials above, but cannot fit a household's hearth.
    if (householdFitting(world, b) && b.hh !== p.hhId) {
      addBlocked(ctx, 'build', 'Fit the hearth', b.id, 'only the household can install its hearth', 'site');
      continue;
    }
    // work on it
    const avail = fractionAvailable(b);
    const done = b.progress ?? 0;
    const canWork = knownConstructionWork(world,done,avail);
    if (!canWork) {
      // rules 32+: derive the shortfall from the site's ledger (required minus delivered minus used), not the stale
      // belief snapshot, so the reason does not list material that has already been delivered. The text is part of the
      // serialized decision record, so this is versioned.
      // On the journey for a household home, only the remembered shortage is known.
      const siteEnt = buildPromises(world) || ownHomeSite && hasShelterLoad(world) ? undefined : world.byId.get(b.id);
      const shortfall = runsRulesVersion(world, 32) && siteEnt && siteEnt.ent === 'site' ? missingMaterials(siteEnt) : b.need ?? {};
      const miss = Object.entries(shortfall)
        .map(([k, n]) => `${n} ${k}`)
        .join(', ');
      addBlocked(ctx, 'build', 'Work on the building site', b.id, `site is waiting for materials (${miss || 'unknown'})`, 'site');
      for (const cm of p.commitments) if (cm.status === 'active' && cm.siteId === b.id && cm.kind === 'help_build') markBlocked(ctx, cm, `the site was waiting for ${miss || 'materials'}`);
      continue;
    }
    const sc = new Scorer().add('building work to do', 33 * tm.work * rel.mult + 4).add('walking', -pen(e)).add('good builder', (p.skills.build - 1) * 6);
    // Working on the walls cannot discharge a promise to bring a named item.
    if (committed && (!buildPromises(world) || !pledged ||
      p.commitments.some(c => c.status === 'active' && c.siteId === b.id && c.kind !== 'haul'))) sc.add(motive, 26);
    if (winterCue(world) && ownHomeSite) sc.add('winter is coming', WINTER_SHELTER_BOOST);
    const util = sc.total * nightMult(ctx) * weatherMult(ctx);
    addOption(ctx, {
      kind: 'build',
      label: `Build the ${(b.btype ?? 'building').replace('_', '-')}`,
      goal: `to finish ${siteNoun(rel.why, b.btype)}`,
      need: null,
      util,
      parts: sc.parts,
      eta: e + 100,
      scopeEstimate: {walk:e,work:100},
      key: `build:${b.id}`,
      targetId: b.id,
      tag: 'site',
      make: () => {
        const spot = spotNear(world, p, b);
        if (!spot) return null;
        return newActivity(world, p, {
          kind: 'build',
          label: `Building the ${(b.btype ?? 'building').replace('_', '-')}`,
          goal: `to finish ${siteNoun(rel.why, b.btype)}`,
          targetId: b.id,
          targetType: 'site',
          tx: b.x,
          ty: b.y,
          spotX: spot.x,
          spotY: spot.y,
          utility: util,
          minCommit: 120,
          maxTicks: 1400,
        });
      },
    });
  }
}

/**
 * Why this household is not laying a home out, in one phrase, for the list of opportunities not taken.
 *
 * It exists because the gates below used to drop the housing question in SILENCE: a lone adult who will never lay out a
 * hut, or a household that has not got a day's food by, showed a card with nothing about their home on it at all. The
 * reason a person is NOT doing something is part of following them (README, "the reason each was not taken"), and the rule
 * that actually stopped them is the honest thing to show.
 *
 * It cannot change a decision - a blocked entry has no utility, never enters `ctx.options`, and so is never ranked or
 * chosen - but it is NOT free either: the list is part of the decision record, which is serialized and included in the
 * deep state fingerprint. Adding an entry therefore changes saved state, which is why it is gated on the rules version
 * (`explainsHousing`) exactly like a behavioural change, so that a version-6 world comes back as it was recorded.
 */
function noteHousingBlock(ctx: Ctx, type: BuildingType, reason: string): void {
  if (!explainsHousing(ctx.world)) return;
  addBlocked(ctx, 'plan_site', `Lay out a ${BUILD_DEF[type].label}`, 0, reason, 'build');
}

/**
 * Rules 162: this settlement has a solid home and no storehouse standing or being built, and this person knows enough of the land to lay
 * the first one out. It then does not wait on the household's own open site, the open-site cap, the household's food or a generous
 * temperament: a store for everyone is what a group that has gathered does (review_evidence/stone-haul-20261106).
 */
function firstStorehouseWanted(ctx: Ctx): boolean {
  const { world, p } = ctx;
  if (!hasFirstStorehouse(world)) return false;
  const anchor = settlementAnchor(ctx);
  if (hasKnownFirstStorehouse(world)) {
    // rules 192: judged from what this person believes of the settlement, never from the world's register (gap G32)
    if (!noKnownStorehouseNear(ctx, anchor.x, anchor.y)) return false;
    if (!knownSolidHomeNear(ctx, anchor.x, anchor.y)) return false;
  } else {
    if (!noFirstStorehouse(world, anchor.x, anchor.y)) return false;
    const radius = rulesOf(world).facilityRadius;
    if (!world.buildings.some((b) => isSolidHome(b.type) && within(radius, anchor.x, anchor.y, b.x + b.w / 2, b.y + b.h / 2))) return false;
  }
  return countBeliefsOfKind(p, 'tree') >= 3 && countBeliefsOfKind(p, 'rock') >= 1;
}

/** The first storehouse's reason; at 192 it says why now: the home the person knows of, and that they know of no store. */
function firstStorehouseWhy(ctx: Ctx): string {
  const why = 'the first shared storehouse, a place to keep stone, wood and tools for everyone';
  if (!hasKnownFirstStorehouse(ctx.world)) return why;
  const anchor = settlementAnchor(ctx);
  const home = knownSolidHomeNear(ctx, anchor.x, anchor.y);
  return `${why}, now that a ${homeNoun(home?.btype)} stands here and I know of no store`;
}

/** Decide to start a new building: shelter first, then a proper hut, then shared structures. */
function optPlanBuild(ctx: Ctx): void {
  const { world, p, hh } = ctx;
  if (!hh || ctx.stage === 'child') return;
  if (world.settings.scene !== 'natural') return; // staged scenes stay exactly as staged
  const home=layoutHome(ctx);
  const wantsHome = !home || home.type === 'lean_to';
  if (ctx.drives.hunger > 28 || ctx.drives.thirst > 28) {
    if (wantsHome) noteHousingBlock(ctx, home ? 'hut' : 'lean_to', ctx.drives.hunger > 28 ? 'too hungry to start a building' : 'too thirsty to start a building');
    return;
  }
  const tm = traitMods(p);
  const firstStore = firstStorehouseWanted(ctx);
  let storeOnly = false; // rules 162: a gate that would have stopped every layout lets only the first storehouse through
  let homeOnly = false; // rules 203 (home_first.ts): past the site cap a household's first roof is still laid out, and nothing else
  // Rules 47: while the winter window is open, a household's own home is not blocked from being laid out by its own
  // workshop site, so only a home the household has already started counts against starting one. Below 47 (and outside the
  // window) a workshop occupies the household's site slot exactly as it always did.
  const ownHomeOnly = winterShelterWindow(world) && wantsHome;
  const mySites = beliefsByKind(p, ['site']).filter((b) => b.hh === hh.id && (!ownHomeOnly || isHomeType(b.btype)));
  if (mySites.length > 0) {
    // Not a dead end: the household has already started something, and the site's own card, the build and haul options and
    // (from rules version 7) the shelter plan are where a viewer follows it from here.
    if (wantsHome) noteHousingBlock(ctx, home ? 'hut' : 'lean_to', `the household has already laid out a ${BUILD_DEF[(mySites[0].btype ?? 'hut') as BuildingType].label}`);
    if (!firstStore) return;
    storeOnly = true;
  }
  // rules 373: one a housemate marked out is known of once seen or told of (`mySites` above)
  if (!hasKnownSites(world) && world.sites.filter((s) => s.hhId === hh.id && (!ownHomeOnly || isHomeType(s.type))).length > 0) { // someone in my household already started one
    if (!firstStore) return;
    storeOnly = true;
  }
  const rules = rulesOf(world);
  const anchor = settlementAnchor(ctx);
  const open = hasKnownSites(world)
    ? beliefsByKind(p, ['site']).filter((b) => rules.siteRadius === Infinity || within(rules.siteRadius, anchor.x, anchor.y, b.x, b.y)).length
    : openSitesNear(world, anchor);
  if (!ownHomeOnly && open >= rules.maxOpenSites) {
    // rules 203: the cap does not hold a household's first roof (a hut for those without a solid home, a lean-to for the homeless)
    const firstHome = wantsHome && firstHomePassesCap(world, home ? 'hut' : 'lean_to', home?.type);
    if (wantsHome && !firstHome) noteHousingBlock(ctx, home ? 'hut' : 'lean_to', 'too much already being built here at once');
    if (!firstStore && !firstHome) return;
    if (firstHome) homeOnly = true;
    else storeOnly = true;
  }
  const hs = hhState(ctx);
  const knowTrees = countBeliefsOfKind(p, 'tree') >= 3;
  const knowRocks = countBeliefsOfKind(p, 'rock') >= 1;
  const members = ctx.members.length;
  const frac = dayFraction(world.tick);
  const duskish = frac > 0.62 || frac < 0.28;

  const stoneCue = (type: BuildingType): number => (hasStoredStoneCue(world) && knownStoreHoldsStone(ctx, BUILD_DEF[type].stone) ? STORED_STONE_UTILITY : 0);
  const tryPlan = (type: BuildingType, base: number, why: string): void => {
    if (storeOnly && type !== 'storehouse') return;
    if (homeOnly && !isHomeType(type) && !(type === 'storehouse' && firstStore)) return;
    const key = -1000 - Object.keys(BUILD_DEF).indexOf(type);
    const refused = hasKnownSites(world) ? recentFailure(world, p, key, SITE_REFUSED_REST) : undefined;
    if (refused && refused.reason !== 'no suitable spot') {
      addBlocked(ctx, 'plan_site', `Lay out a ${BUILD_DEF[type].label}`, 0, `was turned back lately: ${refused.reason}`, 'build');
      return;
    }
    if (recentFailure(world, p, key, 700)) {
      addBlocked(ctx, 'plan_site', `Lay out a ${BUILD_DEF[type].label}`, 0, 'could not find a good spot recently', 'build');
      return;
    }
    const sc = new Scorer().add(why, base * tm.work);
    if (duskish && type === 'lean_to') sc.add('night is coming', 8);
    if (winterCue(world) && (type === 'lean_to' || type === 'hut')) sc.add('winter is coming', WINTER_SHELTER_BOOST);
    const util = sc.total * nightMult(ctx) * weatherMult(ctx);
    addOption(ctx, {
      kind: 'plan_site',
      label: `Lay out a ${BUILD_DEF[type].label}`,
      goal: why,
      need: null,
      util,
      parts: sc.parts,
      eta: 60,
      key: `plan_site:${type}`,
      ...(type === 'storehouse' && firstStore ? { firstStorehouse: true as const } : {}),
      targetId: 0,
      tag: 'build',
      make: () => {
        const hub = (hasTownships(world) && type === 'storehouse' ? townshipOf(world, p) : undefined) ?? (hasHomeReplacement(world)?nearestHub(world,home?.x??p.x,home?.y??p.y):baseHub(world,p,ctx.home));
        const ax = home ? home.x : hub.x;
        const ay = home ? home.y : hub.y;
        let spot = null as { x: number; y: number } | null;
        if (type === 'storehouse') spot = findBuildSpot(world, p, type, hub.x, hub.y, 4, 11, 7);
        else if (type === 'fire') spot = findBuildSpot(world, p, type, ax, ay, 3, 9, 5);
        else spot = findBuildSpot(world, p, type, ax, ay, 4, 16, type === 'hut' ? 8 : 6);
        if (!spot) {
          noteFailure(world, p, key, 'no suitable spot');
          return null;
        }
        const d = BUILD_DEF[type];
        const sx = spot.x;
        const sy = spot.y;
        // stand just in front of where it will be
        const stand = { x: sx + 0.5, y: sy + d.h + 0.5 };
        return newActivity(world, p, {
          kind: 'plan_site',
          label: `Marking out a ${d.label}`,
          goal: why,
          tx: sx + d.w / 2,
          ty: sy + d.h / 2,
          spotX: stand.x,
          spotY: stand.y,
          utility: util,
          minCommit: 60,
          maxTicks: 700,
          data: { type, sx, sy, hh: hh.id },
        });
      },
    });
    addSharedProjectOption(ctx,type,ctx.options.at(-1));
  };

  if(home && runsRulesVersion(world,267) && knowTrees){
    // only animals and the places that could house them are asked about below
    const beliefs=beliefsOfKinds(p,['livestock','building','site']);
    const stock=beliefs.filter(b=>b.sheep && (!b.sheep.hhId || b.sheep.hhId===p.hhId));
    const byNeed=runsRulesVersion(world,HOUSING_NEED_FROM); // rules 291 (livestock_housing.ts): housing by need
    for(const type of ['chicken_cage','paddock','barn'] as const){
      let suitable:Belief[];
      if(byNeed){
        const wanted=housingWanted(world,beliefs,hh.id,type);
        if(!wanted)continue;
        suitable=wanted;
      }else{
        if(beliefs.some(b=>b.hh===hh.id && b.btype===type))continue;
        suitable=stock.filter(b=>b.sheep?.species&&houses(type,b.sheep.species));
        if(!suitable.length)continue;
      }
      const best=Math.max(...suitable.map(b=>herdReasons(ctx,b).reduce((sum,r)=>sum+r[1],0)));
      tryPlan(type,(type==='barn'?27:32)+Math.max(-8,Math.min(18,best)),'house the livestock I have seen');
    }
  }
  if (!home) {
    if (knowTrees) {
      const urgent = 22 + (hs.shortage < 0.6 ? 6 : 0) + 4 * Math.min(members, 3);
      tryPlan('lean_to', urgent, 'no shelter of our own yet');
    } else noteHousingBlock(ctx, 'lean_to', 'does not know of three trees to cut');
  } else if (home.type === 'lean_to') {
    // The conditions for a household in a lean-to to lay out a proper hut. They are UNCHANGED except that, from rules
    // version 9, a household of one may build one too: the labour and the materials never needed a crew, only the rule
    // did. Each one still says when it is the one holding things up, instead of the whole question disappearing.
    const secure = !larderHoldsHut(world, hs.foodStock, members); // rules 193: no larder test at all
    if (secure && knowTrees && knowRocks && (members >= 2 || runsRulesVersion(world, 9)) && world.tick > 1500) {
      tryPlan('hut', 11 + 4 * Math.min(members, 4) + 6 * (hs.shortage < 0.3 ? 1 : 0) + stoneCue('hut'), 'to build a proper hut');
    } else if (!secure) {
      noteHousingBlock(ctx, 'hut', `the household has only ${Math.floor(hs.foodStock)} food to hand and wants ${LARDER_PER_MEMBER * members} before starting a hut`);
    } else if (members < 2 && !runsRulesVersion(world, 9)) {
      noteHousingBlock(ctx, 'hut', 'a hut is a job for a household of two or more');
    } else {
      const why = !knowTrees
        ? 'does not know of three trees to cut'
        : !knowRocks
          ? 'does not know where to break stone'
          : 'too early in the settlement for a hut';
      noteHousingBlock(ctx, 'hut', why);
    }
  }
  const coolStore=cellarDemand(ctx);if(coolStore&&knowTrees&&knowRocks)tryPlan('cellar',coolStore+stoneCue('cellar'),'keep our spare food cool for later meals');
  const waterJourney=home&&knowTrees&&knowRocks?wellDemand(ctx,home.x,home.y):0;
  if(waterJourney)tryPlan('well',waterJourney+stoneCue('well'),'shorten the daily water journey from home');
  // shared storehouse, once the settlement has a few solid homes
  // (with scaled rules, "the settlement" is what lies within the settlement radius; with the ordinary rules it is the whole world)
  const sameSettlement = (x: number, y: number): boolean => within(rules.facilityRadius, anchor.x, anchor.y, x, y);
  const huts = hasTownships(world)
    ? beliefsByKind(p, ['building']).filter(b => b.btype && isSolidHome(b.btype as BuildingType) && sameSettlement(b.x, b.y)).length
    : world.buildings.filter((b) => isSolidHome(b.type) && sameSettlement(b.x + b.w / 2, b.y + b.h / 2)).length;
  // How many stores they know of in their own settlement, standing or being built. The ordinary world allows one, so this is the
  // rule it always had; a town may come to want another, and does so once the settlement has a solid home for each store it has
  // (a hundred people carrying everything to one hut is what the single allowance did to them).
  const stores = beliefsByKind(p, ['building', 'site']).filter((b) => b.btype === 'storehouse' && sameSettlement(b.x, b.y)).length;
  if (firstStore) {
    const spirit = (p.traits.generosity + p.traits.sociability + p.traits.diligence) / 3;
    tryPlan('storehouse', 30 + 10 * spirit, firstStorehouseWhy(ctx));
  } else if (stores < rules.facilityAllowance && huts >= stores + 1 && knowTrees && knowRocks && (hasKnownSites(world) || !world.sites.some((s) => s.type === 'storehouse' && sameSettlement(s.x + s.w / 2, s.y + s.h / 2)))) {
    const spirit = (p.traits.generosity + p.traits.sociability + p.traits.diligence) / 3;
    if (hs.shortage < 0.5 && spirit > 0.46) tryPlan('storehouse', 8 + 22 * spirit, 'a shared storehouse for the settlement');
  }
}

/**
 * Rules 202 (swap_and_fire.ts): is a gathering this person can know of called at this fire? An occasion that is open, or due within
 * GATHERING_LEAD ticks, at that place (a funeral only for somebody who knows the death, as the attend option asks), or their own
 * called meal that is to be held there. The occasion list is what the attend option already reads.
 */
function gatheringCalledAt(ctx: Ctx, fireId: number): boolean {
  const { world, p } = ctx;
  if (hasGatheringKnowledge(world)) {
    // rules 324 (gathering_knowledge.ts): only a gathering this person knows is on, by their own record of it; a funeral still asks for the death
    for (const e of p.knownGatherings ?? []) if (e.placeId === fireId && e.learned <= world.tick && world.tick >= e.at - GATHERING_LEAD && world.tick <= e.until) return true;
    for (const o of world.occasions ?? []) {
      if (o.kind !== 'funeral' || o.status === 'done' || o.placeId !== fireId || world.tick < o.at - GATHERING_LEAD || world.tick > o.until) continue;
      if (hasLocalDeath(world) && !o.about.some((id) => knowsDeath(p, id))) continue;
      return true;
    }
    const m2 = mealOf(world, p);
    return !!m2 && m2.placeId === fireId && (m2.status === 'inviting' || m2.status === 'gathering');
  }
  for (const o of world.occasions ?? []) {
    if (o.status === 'done' || o.placeId !== fireId || world.tick < o.at - GATHERING_LEAD || world.tick > o.until) continue;
    if (o.kind === 'funeral' && hasLocalDeath(world) && !o.about.some((id) => knowsDeath(p, id))) continue;
    return true;
  }
  const m = mealOf(world, p);
  return !!m && m.placeId === fireId && (m.status === 'inviting' || m.status === 'gathering');
}

/** Rules 319 (rules_319.ts, part fetch): the pack has no spare fuel, so go and get a little. Offcuts, else one new log. */
function offerLowFireFetch(ctx: Ctx, fire: Belief): void {
  const { world, p } = ctx;
  const fetched = lowFireFetch(world, p);
  if (!fetched) return;
  const src = fetched.belief;
  const e = eta(ctx, src.x, src.y);
  const sc = new Scorer().add(LOW_FIRE_REASON, 28).add('walking', -pen(e));
  const util = sc.total * nightMult(ctx) * weatherMult(ctx);
  addOption(ctx, {
    kind: fetched.kind,
    label: fetched.item === 'offcuts' ? 'Fetch offcuts for the fire' : 'Fetch a log for the fire',
    goal: LOW_FIRE_REASON,
    need: null,
    util,
    parts: sc.parts,
    eta: e + (fetched.kind === 'gather' ? 40 : 20),
    key: `fetch-fuel:${fire.id}`,
    targetId: src.id,
    tag: 'fire',
    yields: fetched.item,
    make: () => {
      const spot = spotNear(world, p, src);
      if (!spot) return null;
      if (fetched.kind === 'withdraw') {
        return newActivity(world, p, {
          kind: 'withdraw',
          label: 'Fetching fuel for the fire',
          goal: LOW_FIRE_REASON,
          targetId: src.id,
          targetType: src.kind === 'pile' ? 'pile' : 'building',
          tx: src.x,
          ty: src.y,
          spotX: spot.x,
          spotY: spot.y,
          utility: util,
          minCommit: 30,
          maxTicks: 700,
          data: { items: { [fetched.item]: fetched.amount } },
        });
      }
      const activity = newActivity(world, p, {
        kind: 'gather',
        label: 'Chopping a log for the fire',
        goal: LOW_FIRE_REASON,
        targetId: src.id,
        targetType: 'source',
        tx: src.x,
        ty: src.y,
        spotX: spot.x,
        spotY: spot.y,
        amount: 1,
        utility: util,
        minCommit: 40,
        maxTicks: 700,
        data: { purpose: 'fire', stype: 'tree', eta: e + 40 },
      });
      // unsaved observer measurement only (off by default), the same fields gatherMaterial records: one log asked for, the tree believed to hold at least one
      recordGatherDiagnostic(activity, { item: 'wood', requestedUnits: 1, believedSourceUnits: Math.floor(src.amount), wantedUnits: Math.min(1, Math.floor(src.amount)), roomUnits: invRoom(world, p, 'wood'), plannedUnits: 1 });
      return activity;
    },
  });
}

// ───────────────────────── repairs & the fire ─────────────────────────
function optRepairAndFire(ctx: Ctx): void {
  const { world, p } = ctx;
  const tm = traitMods(p);
  if (ctx.drives.hunger > 30 || ctx.drives.thirst > 30) return;
  for (const b of beliefsByKind(p, ['building'])) {
    const e = eta(ctx, b.x, b.y);
    if (b.btype === 'fire') {
      const fuel = (b.fuel ?? 0) - (world.tick - b.seen) * 0.85;
      const wanted = fireFuelWanted(world);
      // wood a plan of theirs has spoken for is not firewood
      const item=hasOffcuts(world)&&fuelAvailable(world,p,'offcuts')>=1?'offcuts':'wood';
      const spare = fuelAvailable(world,p, item);
      const promised = fireCommitment(p, b.id);
      if (fuel > wanted && !promised) continue;
      // rules 202 (swap_and_fire.ts): a gathering called at this fire is a reason to feed it before it is low.
      // Read before the empty-pack branch. gatheringCalledAt only reads; it draws nothing.
      const gathering = hasGatheringFire(world) && fuel < GATHERING_FUEL && gatheringCalledAt(ctx, b.id);
      const wantsFuel = ctx.night || world.light < 0.55 || world.weather.rain > 0.3 || fuel < 150 || wanted > 500 || promised || gathering;
      if (spare < 1) {
        // rules 319 (rules_319.ts, part fetch): nothing spare in the pack, so fetch a little instead of feeding now
        if (wantsFuel) offerLowFireFetch(ctx, b);
        continue;
      }
      if (!wantsFuel) continue;
      const lack = Math.max(0, Math.min(1, (wanted - fuel) / wanted));
      const cold = ctx.drives.warmth > 15;
      const sc = new Scorer().add(wanted > 500 ? 'the fire has to last the night' : 'the fire is getting low', 10 + 14 * lack + (ctx.night ? 8 : 0) + 8 * p.traits.generosity).add('walking', -pen(e));
      if (promised) sc.add('promised to keep it going', 18);
      if (cold) sc.add('cold', ctx.drives.warmth * 0.55);
      if (gathering) sc.add('a gathering is called at this fire', GATHERING_WEIGHT);
      addOption(ctx, {
        kind: 'fuel_fire',
        label: item==='offcuts'?'Add recovered offcuts to the fire':'Add wood to the fire',
        goal: hasWarmthDuty(world)&&promised?`to keep fire #${b.id} burning as promised`:cold ? 'to keep the fire burning and get warm' : 'to keep the fire burning',
        need: cold ? 'warmth' : null,
        util: sc.total,
        parts: sc.parts,
        eta: e + 30,
        key: `fuel:${b.id}`,
        targetId: b.id,
        tag: 'fire',
        make: () => {
          const spot = spotNear(world, p, b);
          if (!spot) return null;
          return newActivity(world, p, {
            kind: 'fuel_fire',
            label: 'Feeding the fire',
            goal: hasWarmthDuty(world)&&promised?`to keep fire #${b.id} burning as promised`:'to keep the fire burning',
            targetId: b.id,
            targetType: 'building',
            tx: b.x,
            ty: b.y,
            spotX: spot.x,
            spotY: spot.y,
            amount: Math.min(fuelAvailable(world,p,item), item==='offcuts'?6:3),
            ...(item==='offcuts'||hasWarmthDuty(world)&&promised?{data:{...(item==='offcuts'?{fuelItem:item}:{}),...(hasWarmthDuty(world)&&promised?{commitmentId:promised.id}:{})}}:{}),
            utility: sc.total,
            minCommit: 30,
            maxTicks: 500,
          });
        },
      });
      continue;
    }
    const duty=hasRepairDuty(world)&&roofDuty(p,b.id),stake = repairStake(ctx, b);
    if (stake > 0 && (b.cond ?? 100) < (duty?62:stake === 1 ? 60 : 45)) {
      // the material a plan of theirs has spoken for counts only for the thing that plan is about: the wood meant for their own
      // roof is not wood for a neighbour's. (For the plan's own building it is the plan's step, and the whole pack counts.)
      const forThis = p.intentions.some((i) => i.status === 'active' && i.aboutId === b.id);
      if (!repairMaterial({ type: (b.btype ?? 'hut') as BuildingType }, hasRepairDuty(world)?repairSupplies(world,p,b.id):forThis ? p.inv : freeInv(p))) continue;
      const fail = recentFailure(world, p, b.id, 300);
      if (fail) continue;
      const own = stake === 1;
      const cond = b.cond ?? 60;
      // a roof that has all but gone is an emergency in cold or wet weather
      const chill = Math.max(0, Math.min(1, (10 - world.weather.temp) / 15)) + 0.4 * Math.min(1, world.weather.rain + world.weather.storm);
      const sc = new Scorer().add(duty?'I promised to patch this roof':own ? 'needs repair' : 'a neighbour’s home is falling apart', duty?48:(18 + (60 - cond) * 0.6) * (1 + 0.5 * Math.min(1, chill)) * tm.work * stake).add('walking', -pen(e));
      if (winterCue(world) && own) sc.add('winter is coming', WINTER_SHELTER_BOOST);
      const returning = !duty && recallsPatch(world, p, b);
      if (returning && !ctx.critical && !ctx.dangers.length) sc.add('finish the repair I had to leave', 10);
      const util = sc.total * (cond < 35 ? Math.max(nightMult(ctx), 0.55) : nightMult(ctx)) * weatherMult(ctx);
      addOption(ctx, {
        kind: 'repair',
        label: own ? `Repair the ${BUILD_DEF[(b.btype ?? 'hut') as BuildingType].label}` : `Help repair a neighbour’s ${BUILD_DEF[(b.btype ?? 'hut') as BuildingType].label}`,
        goal: duty?'to patch the roof as promised':own ? 'to keep it sound' : 'to keep a neighbour’s roof over their head',
        need: null,
        util,
        parts: sc.parts,
        eta: e + 80,
        key: `repair:${b.id}`,
        targetId: b.id,
        tag: 'repair',
        make: () => {
          const spot = spotNear(world, p, b);
          if (!spot) return null;
          return newActivity(world, p, {
            kind: 'repair',
            label: `Repairing the ${BUILD_DEF[(b.btype ?? 'hut') as BuildingType].label}`,
            goal: duty?'to patch the roof as promised':'to keep it sound',
            targetId: b.id,
            targetType: 'building',
            ...(returning ? { data: { patchHousehold: p.hhId } } : {}),
            ...(duty?{data:{commitmentId:duty.id}}:{}),
            tx: b.x,
            ty: b.y,
            spotX: spot.x,
            spotY: spot.y,
            utility: util,
            minCommit: 60,
            maxTicks: 700,
          });
        },
      });
    }
  }
}

// ───────────────────────── crafting ─────────────────────────
function optCraft(ctx: Ctx): void {
  if (craftNeedsBlock(ctx)) return;
  craftCandidates(ctx);
}

/** Production discovers its required tool after ordinary work options have been built.
 * Reuse hand crafting and local material acquisition for that one actual prerequisite.
 * Existing choices (including borrowing later in socialOptions) remain on offer. */
export function workshopToolOptions(ctx: Ctx): void {
  const tool = workshopTool(ctx);
  if (!tool || craftNeedsBlock(ctx)) return;
  const scratch: Ctx = { ...ctx, options: [], blocked: [] };
  craftOption(scratch, tool);
  const r = toolRecipe(ctx.world, tool);
  const forPlan = ctx.p.intentions.some(i => i.status === 'active' && i.kind === 'tool' && i.makes === tool);
  const project = projectCraftPlan(ctx,tool);
  for (const item of ['wood', 'stone'] as const) {
    const have = project ? projectAvailable(ctx.world,ctx.p,project,item) : forPlan ? ctx.p.inv[item] ?? 0 : freeOf(ctx.p, item);
    const short = r[item] - have;
    if (short > 0) gatherMaterial(scratch, item, short, 15 * ctx.p.traits.diligence + 6,
      `to make a ${tool} for ${ctx.toolWanted!.for}`, 'craft');
  }
  // The earlier work pass may already offer the same physical trip for another purpose.
  // Keep its established amount/ordering; another copy must not buy another draw in decide.
  const keys = new Set(ctx.options.map(o => o.key));
  for (const o of scratch.options) {
    if (!keys.has(o.key)) { ctx.options.push(o); keys.add(o.key); }
    else if (ctx.toolWanted?.required && o.key === `craft:${tool}`) {
      // Rules 64: an earlier generic craft offer keeps its score, place and ordering, but now
      // knows the specific work this tool is required for. Preserve that cause at action start.
      const prior = ctx.options.find(candidate => candidate.key === o.key)!;
      if (prior.goal === o.goal) continue;
      prior.goal = o.goal;
      const make = prior.make;
      if (make) prior.make = () => { const a = make(); if (a) a.goal = o.goal; return a; };
    }
  }
  for (const o of scratch.blocked) if (!ctx.blocked.some(b => b.key === o.key && b.blocked === o.blocked)) ctx.blocked.push(o);
}

/** The existing work gate, shared with the inhabitant explanation; no thresholds change. */
function craftNeedsBlock(ctx: Ctx): string | null {
  const needs = [ctx.drives.hunger > 30 ? 'eat' : '', ctx.drives.thirst > 30 ? 'drink' : ''].filter(Boolean);
  return needs.length ? `Needs to ${needs.join(' and ')} before starting tool work, even if not yet critically low.` : null;
}

/** Pure observer derivation. Reuse material/allocation/workspace checks without invoking make. */
export function blockedCraftNeeds(ctx: Ctx): Ctx['blocked'] {
  const reason = craftNeedsBlock(ctx);
  if (!reason || ctx.stage === 'child') return [];
  const scratch: Ctx = { ...ctx, options: [], blocked: [], observer: true };
  craftCandidates(scratch);
  return scratch.options.map(o => ({ ...o, make: undefined, blocked: reason }));
}

function craftCandidates(ctx: Ctx): void {
  const { p } = ctx;
  // What they would want to make now, AND anything a plan of their own is about. The two can differ: what is most worth making
  // changes as someone learns the country and picks up skills, and without this the step a plan was carrying - the one it fetched
  // the materials for - would simply stop being on offer, and the project would end as "had the makings but never sat down to it".
  const tools: ToolKind[] = [];
  const want = wantedTool(ctx);
  if (want) tools.push(want);
  for (const i of p.intentions) {
    if (i.status === 'active' && i.kind === 'tool' && i.makes && !tools.includes(i.makes as ToolKind)) tools.push(i.makes as ToolKind);
  }
  for (const t of tools) craftOption(ctx, t as HandTool);
}

function craftOption(ctx: Ctx, tool: HandTool): void {
  const { world, p } = ctx;
  if ((p.inv[tool] ?? 0) > 0) return; // they already have one
  const r = toolRecipe(world, tool);
  // The tool a live plan of theirs is about may use that plan's own allocation; any other tool may use only what no plan has spoken
  // for - the same rule the site deliveries, the camp fire and a neighbour's roof already follow (intent.ts freeOf). Without this,
  // the wood someone had set aside for a basket could go into an axe instead.
  const forPlan = p.intentions.some((i) => i.status === 'active' && i.kind === 'tool' && i.makes === tool);
  const project = projectCraftPlan(ctx,tool);
  const haveWood = project ? projectAvailable(world,p,project,'wood') : forPlan ? ctx.wood - heldForMaking(p, 'wood') : freeOf(p, 'wood');
  const haveStone = project ? projectAvailable(world,p,project,'stone') : forPlan ? ctx.stone : freeOf(p, 'stone');
  if (haveWood < r.wood || haveStone < r.stone) return;
  // workspace: home, storehouse, or the fire
  let best: Belief | null = null;
  let bd = 1e9;
  for (const b of beliefsByKind(p, ['building'])) {
    if (!(b.hh === p.hhId || b.btype === 'storehouse' || b.btype === 'fire')) continue;
    const d = hyp(b.x - p.x, b.y - p.y);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  if (!best) return;
  const target = best;
  const e = eta(ctx, target.x, target.y);
  // a spear is not made to work faster; it is made because there are wolves about, and the reason it is offered says so
  const why = workshopTool(ctx) === tool ? `to begin ${ctx.toolWanted!.for}` : tool === 'spear' ? 'to have something to face a wolf with' : 'to work faster';
  const sc = new Scorer().add(tool === 'spear' ? 'wolves about and nothing to face one with' : `wants ${/^[aeiou]/.test(tool) ? 'an' : 'a'} ${tool}`, 17 + 8 * p.traits.diligence).add('walking', -pen(e));
  const worth = basketWorth(world, tool) + spearWorth(world, tool); // rules 240 (wooden_spear.ts): a spear's making is worth as much more
  if (worth > 0) sc.add(tool === 'spear' ? 'nobody should meet a wolf empty-handed' : 'a basket carries half as much again', worth);
  const util = sc.total * nightMult(ctx);
  addOption(ctx, {
    kind: 'craft',
    label: `Make ${/^[aeiou]/.test(tool) ? 'an' : 'a'} ${tool}`,
    goal: why,
    need: null,
    util,
    parts: sc.parts,
    eta: e + r.work,
    key: `craft:${tool}`,
    targetId: target.id,
    tag: 'craft',
    make: () => {
      const spot = spotNear(world, p, target);
      if (!spot) return null;
      return newActivity(world, p, {
        kind: 'craft',
        label: `Making ${/^[aeiou]/.test(tool) ? 'an' : 'a'} ${tool}`,
        goal: why,
        targetId: target.id,
        targetType: 'building',
        tx: target.x,
        ty: target.y,
        spotX: spot.x,
        spotY: spot.y,
        utility: util,
        minCommit: 80,
        maxTicks: 700,
        data: { tool, ...(project ? {forPlan:project.id,projectCraft:project.id} : {}) },
      });
    },
  });
}

// ───────────────────────── farming ─────────────────────────
function optFarm(ctx: Ctx): void {
  hungryHarvestOptions(ctx);
  const { world, p, hh } = ctx;
  if (!hh || ctx.stage === 'child') return;
  if (ctx.drives.hunger > 30 || ctx.drives.thirst > 30 || ctx.drives.energy > 40) return;
  const tm = traitMods(p);
  const hs = hhState(ctx);
  const mem = ctx.members.length;
  const mult = nightMult(ctx) * weatherMult(ctx) * tm.work;
  const seedsAvail = ctx.seeds;

  const myPlots = beliefsByKind(p, ['plot']).filter((b) => b.hh === hh.id);
  const wantPlots = plotsWanted(world, mem, hs.shortage > 0.4); // rules 244 (farm_scale.ts): a plot and one a head
  const insecure = 8 * hs.shortage + farmDraw(world, p); // rules 255 (farm_draw.ts): farming draws people, most when the wild food they know is thinning

  for (const b of myPlots) {
    const e = eta(ctx, b.x, b.y);
    const fail = recentFailure(world, p, b.id, 220);
    if (fail) {
      addBlocked(ctx, 'tend', 'Work the field', b.id, `tried recently: ${fail.reason}`, 'farm');
      continue;
    }
    const mk = (kind: 'till' | 'plant' | 'tend' | 'harvest', label: string, goal: string, util: number, parts: [string, number][], rest = false) => {
      addOption(ctx, {
        kind,
        label,
        goal,
        need: null,
        util,
        parts,
        eta: e + 60,
        key: `${kind}:${b.id}`,
        targetId: b.id,
        tag: 'farm',
        make: () => {
          const spot = spotNear(world, p, b);
          if (!spot) return null;
          return newActivity(world, p, {
            kind,
            label,
            goal,
            targetId: b.id,
            targetType: 'plot',
            ...(rest ? {data:{ecologyRest:true}} : {}),
            tx: b.x,
            ty: b.y,
            spotX: spot.x,
            spotY: spot.y,
            utility: util,
            minCommit: 60,
            maxTicks: 700,
          });
        },
      });
    };
    if (b.state === 'tilling') {
      const sc = new Scorer().add('unfinished ground', 22 * mult + insecure).add('walking', -pen(e));
      mk('till', 'Finish preparing the field', 'to ready the ground for seed', sc.total, sc.parts);
    } else if (b.state === 'tilled') {
      const worn = hasEcology(world) && (b.ecology === 'worn' || b.ecology === 'strained');
      if (hasEcology(world) && (b.fallowUntil ?? 0) > world.tick) {
        addBlocked(ctx, 'plant', 'Plant seed', b.id, 'remembers this field was prepared to rest before another crop', 'farm');
        continue;
      }
      if (worn && hs.foodStock >= 2) {
        const sc = new Scorer().add(`remembered ${b.ecology} field needs rest before another crop`, (b.ecology === 'worn' ? 42 : 36) * mult).add('walking', -pen(e));
        mk('tend', 'Prepare the field to rest', 'to let the ground recover before another crop', sc.total, sc.parts, true);
      }
      if (seedsAvail >= 1) {
        const sc = new Scorer().add('seed in hand, ground ready', 34 * mult + insecure).add('walking', -pen(e));
        if (worn) sc.add(`remembered ${b.ecology} ground may yield less`, b.ecology === 'worn' ? -10 : -4);
        mk('plant', 'Plant seed', 'to grow a crop', sc.total, sc.parts);
      } else {
        addBlocked(ctx, 'plant', 'Plant seed', b.id, 'has no seeds', 'farm');
      }
    } else if (b.state === 'growing') {
      const last = p.cooldowns['tend' + b.id] ?? -9999;
      if (world.tick - last > 900) {
        const sc = new Scorer().add('crop needs care', 19 * mult + insecure * 0.5).add('walking', -pen(e));
        mk('tend', 'Tend the crops', 'to help the crop grow', sc.total, sc.parts);
      }
    } else if (b.state === 'ripe') {
      if (world.settings.dynamics === 'rich' && runsRulesVersion(world, 309)
          && world.tick - b.seen < DAY && b.cropSeeds === 0 && b.amount >= 1
          && invRoom(world, p, 'grain') < 1) {
        const evidence = b.src === 'seen' ? 'last saw only grain here' : 'was told only grain remained here';
        addBlocked(ctx, 'harvest', 'Harvest the crop', b.id, evidence + ' and has no room for grain', 'farm');
        const keep: Partial<Record<ItemKind, number>> = {};
        for (const need of materialNeeds(ctx)) keep[need.item] = (keep[need.item] ?? 0) + need.n;
        leaveHeaviestOption(ctx, {
          item: 'grain', base: 38 * Math.max(0.8, mult) + insecure * 1.2,
          why: 'for the grain in the field (' + evidence + ')', sources: null, mult: 1,
          wanted: new Set(), keep,
        });
        continue;
      }
      if(harvestPackFull(ctx)){addBlocked(ctx,'harvest','Harvest the crop',b.id,'no room to carry grain or seed from the crop','farm');continue;}
      const sc = new Scorer().add('ripe crop', 38 * Math.max(0.8, mult) + insecure * 1.2).add('walking', -pen(e));
      mk('harvest', 'Harvest the crop', 'to bring in food and seed', sc.total, sc.parts);
    }
  }

  // break new ground
  const plotsNow = world.plots.filter((pl) => pl.hhId === hh.id).length;
  if (seedsAvail >= 1 && plotsNow < wantPlots && !myPlots.some((b) => b.state === 'tilling')) {
    const plantable = myPlots.filter((b) => b.state === 'tilled' && (!hasEcology(world) || (b.fallowUntil ?? 0) <= world.tick)).length;
    if (plantable < seedsAvail) {
      const key = -2000;
      if (!recentFailure(world, p, key, 800)) {
        const sc = new Scorer().add('seed to sow, ground to prepare', (17 + insecure + (hs.shortage > 0.3 ? 4 : 0)) * mult);
        addOption(ctx, {
          kind: 'till',
          label: 'Break ground for a new plot',
          goal: 'to grow food near home',
          need: null,
          util: sc.total,
          parts: sc.parts,
          eta: 80,
          key: 'till:new',
          targetId: 0,
          tag: 'farm',
          make: () => {
            const spot = findPlotSpot(world, p);
            if (!spot) {
              noteFailure(world, p, key, 'no good farmland');
              return null;
            }
            return newActivity(world, p, {
              kind: 'till',
              label: 'Breaking new ground',
              goal: 'to grow food near home',
              tx: spot.x + 0.5,
              ty: spot.y + 0.5,
              spotX: spot.spotX ?? spot.x + 0.5,
              spotY: spot.spotY ?? spot.y + 1.5,
              utility: sc.total,
              minCommit: 80,
              maxTicks: 700,
              data: { px: spot.x, py: spot.y, hh: hh.id },
            });
          },
        });
      }
    }
  }
  // seeds in the home store but none on me
  if (seedsAvail < 1 && hs.homeSeeds >= 1 && (myPlots.some((b) => b.state === 'tilled') || plotsNow < wantPlots)) {
    for (const b of beliefsByKind(p, ['building'])) {
      if (b.hh !== hh.id || !isHomeType(b.btype) || unitsOf(b.items?.seeds) < 1) continue;
      const e = eta(ctx, b.x, b.y);
      const sc = new Scorer().add('seed for planting is at home', 20 * mult).add('walking', -pen(e));
      const n = Math.min(unitsOf(b.items?.seeds), 3);
      addOption(ctx, {
        kind: 'withdraw',
        label: 'Take seed from the home store',
        goal: 'to plant a crop',
        need: null,
        util: sc.total,
        parts: sc.parts,
        eta: e + 20,
        key: `withdraw:${b.id}:seeds`,
        targetId: b.id,
        tag: 'farm',
        make: () => {
          const spot = spotNear(world, p, b);
          if (!spot) return null;
          return newActivity(world, p, {
            kind: 'withdraw',
            label: 'Taking seed from the store',
            goal: 'to plant a crop',
            targetId: b.id,
            targetType: 'building',
            tx: b.x,
            ty: b.y,
            spotX: spot.x,
            spotY: spot.y,
            utility: sc.total,
            maxTicks: 500,
            data: { items: { seeds: n } },
          });
        },
      });
    }
  }
}

// ───────────────────────── belongings left lying about ─────────────────────────
/** What the dead (or the careless) left on the ground is picked up and put to use. */
function optSalvage(ctx: Ctx): void {
  const { world, p } = ctx;
  if (ctx.stage === 'child' || ctx.drives.hunger > 35 || ctx.drives.thirst > 35) return;
  const tm = traitMods(p);
  let considered = 0;
  for (const b of beliefsByKind(p, ['pile'])) {
    if(runsRulesVersion(world,93)&&!mayTakeKnownPile(p,b))continue;
    if (++considered > 10) break;
    const items = b.items ?? {};
    const want: Items = {};
    let value = 0;
    for (const t of TOOLS) {
      if (unitsOf(items[t]) > 0 && unitsOf(p.inv[t]) === 0) {
        want[t] = 1;
        value += 10;
      }
    }
    for (const k of ['seeds', 'wood', 'stone', 'planks', 'bricks', 'handles', 'charcoal', 'iron', 'clay', 'ore', 'flour', 'bread', 'berries', 'fruit', 'fish', 'grain', 'meat', 'dried_fish', 'smoked_fish', 'dried_meat', 'smoked_meat', 'rendered_fat', ...FARM_FOODS] as const) {
      const n = unitsOf(items[k]);
      if (n <= 0) continue;
      const heavy = k === 'wood' || k === 'stone' || k === 'planks' || k === 'bricks' || k === 'clay' || k === 'ore';
      const take = Math.min(n, invRoom(world, p, k), heavy ? 4 : 6);
      if (take <= 0) continue;
      want[k] = take;
      value += take * (k === 'seeds' ? 2 : heavy ? 1.4 : 1.8);
    }
    if (value < 4) continue;
    const dng = dangerAt(ctx, b.x, b.y);
    const e = eta(ctx, b.x, b.y);
    const sc = new Scorer().add('belongings lying about', (8 + Math.min(14, value)) * tm.work).add('walking', -pen(e));
    if (dng > 0) sc.add('wolf nearby', -24 * dng * tm.caution);
    const util = sc.total * nightMult(ctx) * weatherMult(ctx);
    addOption(ctx, {
      kind: 'withdraw',
      label: 'Gather up what was left behind',
      goal: 'to put left-behind belongings to use',
      need: null,
      util,
      parts: sc.parts,
      eta: e + 30,
      key: `withdraw:${b.id}:salvage`,
      targetId: b.id,
      tag: 'salvage',
      make: () => {
        const spot = spotNear(world, p, b);
        if (!spot) return null;
        return newActivity(world, p, {
          kind: 'withdraw',
          label: 'Gathering up what was left behind',
          goal: 'to put left-behind belongings to use',
          targetId: b.id,
          targetType: 'pile',
          tx: b.x,
          ty: b.y,
          spotX: spot.x,
          spotY: spot.y,
          utility: util,
          maxTicks: 600,
          data: { items: want },
        });
      },
    });
  }
}

// ───────────────────────── water for others ─────────────────────────
function optWaterRun(ctx: Ctx): void {
  const { world, p } = ctx;
  if (ctx.drives.thirst > 20 || ctx.stage === 'child') return;
  if (ctx.water >= 2) return;
  let need = 0;
  // rules 106 (remembered_need.ts): a dependant out of sight counts as they looked when last seen, not as they are
  for (const d of ctx.dependents) { const kn = knownNeeds(world, p, d, ctx.seenPersons.some((s) => s.id === d.id)); if (kn) need = Math.max(need, Math.max(0, 52 - kn.thirst) / 52); }
  const growing = world.plots.some((pl) => pl.hhId === p.hhId && pl.state === 'growing');
  const base = 7 + 28 * need + (growing ? 5 : 0);
  if (base < 11) return;
  wellFetchOptions(ctx,need>0?3:2,base*traitMods(p).work*nightMult(ctx),need>0?'to bring water to the household':'to water the crops','water');
  const spot = rankWaterSpots(ctx, 1)[0];
  if (!spot) return;
  const b = spot.b;
  const e = spot.e;
  const sc = new Scorer().add(need > 0 ? 'someone at home is thirsty' : 'water for the crops', base * traitMods(p).work).add('walking', -pen(e));
  if (spot.dng > 0) sc.add('wolf nearby', -30 * spot.dng * traitMods(p).caution);
  if (spot.trouble > 0) sc.add('was driven off near here', -16 * spot.trouble);
  if (spot.supplyCost) sc.add(`remembered ${b.waterSupply} water (observed at tick ${b.seen})`,-spot.supplyCost);
  addOption(ctx, {
    kind: 'fetch_water',
    label: 'Fetch water',
    goal: need > 0 ? 'to bring water to the household' : 'to water the crops',
    need: null,
    util: sc.total * nightMult(ctx),
    parts: sc.parts,
    eta: e + 60,
    scopeEstimate: {walk:e,work:WORK.water,amount:Math.min(need>0?3:2,invRoom(world,p,'water')),item:'water'},
    key: 'fetch_water',
    targetId: b.id,
    tag: 'water',
    make: () => {
      const spot = spotNear(world, p, b);
      if (!spot) {
        delBelief(p, b.id);
        return null;
      }
      return newActivity(world, p, {
        kind: 'fetch_water',
        label: 'Fetching water',
        goal: need > 0 ? 'to bring water to the household' : 'to water the crops',
        targetId: b.id,
        targetType: 'tile',
        tx: spot.x,
        ty: spot.y,
        spotX: spot.x,
        spotY: spot.y,
        amount: need > 0 ? 3 : 2,
        utility: sc.total,
        minCommit: 40,
        maxTicks: 700,
      });
    },
  });
}

// ───────────────────────── exploring ─────────────────────────
function optExplore(ctx: Ctx): void {
  const { world, p } = ctx;
  if (ctx.stage === 'child') return;
  // someone hungry with no known way to eat has every reason to go looking
  const noFoodLead = ctx.drives.hunger > 25 && !ctx.options.some((o) => o.tag === 'food' && (o.kind === 'gather' || o.kind === 'eat' || o.kind === 'eat_store'));
  const noWaterLead = ctx.drives.thirst > 18 && !ctx.options.some((o) => o.tag === 'water');
  const waterSearch=waterSearchPurpose(ctx,noWaterLead);
  if(ctx.night&&!waterSearch?.afterDark)return;
  // timber is wanted (a house to raise, a roof to mend) but there is no tree they know of left to fell
  const woodWanted = ctx.wood < 2 && materialNeeds(ctx).some((n) => n.item === 'wood');
  const noWoodLead = woodWanted && !ctx.options.some((o) => o.kind === 'gather' && (o.tag === 'site' || o.tag === 'repair' || o.tag === 'fire' || o.tag === 'craft'));
  // a workshop that cannot be started for want of clay, ore or a big outcrop: go and look
  const dLead = depositLead(ctx);
  const noLead = noFoodLead || noWaterLead || noWoodLead || !!dLead;
  if (!noLead && (ctx.drives.hunger > 40 || ctx.drives.thirst > 40 || ctx.drives.energy > 40)) return;
  if (world.tick - p.lastExploreTick < (noLead ? 250 : 520) && !(hasCriticalSearch(world) && waterSearch?.afterDark)) return;
  const tm = traitMods(p);
  const foodKnown = countBeliefsOfKind(p, 'berry_bush') + countBeliefsOfKind(p, 'fruit_tree') + countBeliefsOfKind(p, 'wild_grain') + countBeliefsOfKind(p, 'fish_spot');
  const hs = hhState(ctx);
  let base = 4 + 14 * tm.explore;
  // the strongest reason to go looking counts; reasons do not stack up
  let lead = 0;
  if (noFoodLead) lead = Math.max(lead, 8 + ctx.drives.hunger * 0.25);
  if (noWaterLead) lead = Math.max(lead, 10 + ctx.drives.thirst * 0.4);
  if (noWoodLead) lead = Math.max(lead, 16);
  if (dLead) lead = Math.max(lead, 14);
  if (foodKnown < 4) lead = Math.max(lead, 14);
  if (hs.shortage > 0.5) lead = Math.max(lead, 10);
  if (countBeliefsOfKind(p, 'tree') < 3 || countBeliefsOfKind(p, 'rock') < 1) lead = Math.max(lead, 6);
  base += lead;
  if (ctx.dangers.length) base -= 8 * tm.caution;
  if (ctx.stage === 'elder') base *= 0.5; // the old stay closer to home
  if (base < 8) return;
  // an ore hunt goes where ore grows: the deposit band worldgen uses (24-46 tiles out, under stony ground). Idle
  // curiosity reaches only 24 + 10*curiosity (about 34 for a curious adult), which never meets the band - measured:
  // a 160-day ordinary run builds a kiln, a bakery and a yard but never starts a smithy, and its iron count is zero.
  const oreHunt = dLead?.what === 'ore_vein';
  const rMin = oreHunt ? 24 : 11;
  const rMax = oreHunt ? 44 + 6 * p.traits.curiosity : 24 + 10 * p.traits.curiosity;
  // pick a frontier: sample points and prefer those whose surroundings are unexplored
  let best: { x: number; y: number; score: number } | null = null;
  const hub = nearestHub(world, p.x, p.y);
  const ax = waterSearch?.x ?? (ctx.home ? ctx.home.x : hub.x);
  const ay = waterSearch?.y ?? (ctx.home ? ctx.home.y : hub.y);
  for (let i = 0; i < 16; i++) {
    const ang = hashUnit(p.id, Math.floor(world.tick / 60), i * 7) * Math.PI * 2;
    const r = rMin + hashUnit(p.id, Math.floor(world.tick / 60), i * 13 + 1) * (rMax - rMin);
    const x = Math.floor(ax + Math.cos(ang) * r);
    const y = Math.floor(ay + Math.sin(ang) * r);
    if (x < 3 || y < 3 || x >= world.W - 3 || y >= world.H - 3) continue;
    const idx = y * world.W + x;
    const t = world.terrain[idx];
    if (t === T.DEEP || t === T.SHALLOW || world.solid[idx]) continue;
    if (recentFailure(world, p, -(idx + 10), 1500)) continue;
    let unknown = 0;
    let stony = 0;
    for (let k = 0; k < 9; k++) {
      const xx = Math.min(world.W - 1, Math.max(0, x + ((k % 3) - 1) * 4));
      const yy = Math.min(world.H - 1, Math.max(0, y + (Math.floor(k / 3) - 1) * 4));
      if (p.explored[yy * world.W + xx] === 0) unknown++;
      if (world.terrain[yy * world.W + xx] === T.STONY) stony++;
    }
    if (unknown < 3) continue;
    const dng = dangerAt(ctx, x, y, 12);
    // the hunt leans toward stony ground, where ore veins actually grow (worldgen puts every vein under it)
    const score = unknown * 2 - hyp(x - p.x, y - p.y) * 0.12 - dng * 14 * tm.caution + hashUnit(p.id, i, 3) * 1.5 + (oreHunt ? stony * 2.5 : 0);
    if (!best || score > best.score) best = { x, y, score };
  }
  if (!best) return;
  const target = best;
  const e = hyp(target.x - p.x, target.y - p.y) * 1.18 / Math.max(0.03, ctx.speed);
  const sc = new Scorer().add('curiosity', base * (hs.shortage > 0.6 ? 1 : 0.9)).add('walking', -pen(e) * 0.5).add(ctx.night&&waterSearch?.afterDark?'critical thirst after dark':'daylight to spare', 2);
  addOption(ctx, {
    kind: 'explore',
    label: noWaterLead ? 'Search for water' : noWoodLead && !noFoodLead ? 'Look for timber' : dLead && !noFoodLead ? `Look for ${dLead.what === 'clay_pit' ? 'clay' : dLead.what === 'ore_vein' ? 'ore' : 'stone'}` : 'Explore somewhere new',
    goal: noWaterLead ? 'to find water' : noWoodLead && !noFoodLead ? 'to find trees to fell' : dLead && !noFoodLead ? dLead.why : foodKnown < 4 || noFoodLead ? 'to look for food sources' : 'to see what is out there',
    need: noWaterLead ? 'thirst' : noFoodLead ? 'hunger' : null,
    util: sc.total * weatherMult(ctx),
    parts: sc.parts,
    eta: e + 20,
    ...(lead===0 && hyp(target.x-p.x,target.y-p.y)<=14 ? {nearbyFrontier:true as const} : {}),
    key: 'explore',
    targetId: 0,
    tag: 'explore',
    make: () => {
      const spot = spotNear(world, p, { id: 0, kind: 'building', x: target.x + 0.5, y: target.y + 0.5, amount: 0, max: 0, seen: 0, src: 'seen', from: 0, learned: 0 });
      if (!spot) {
        noteFailure(world, p, -(target.y * world.W + target.x + 10), 'unreachable');
        return null;
      }
      return newActivity(world, p, {
        kind: 'explore',
        label: waterSearch?.label ?? (noWoodLead && !noFoodLead ? 'Looking for timber' : 'Exploring'),
        goal: waterSearch?.goal ?? (noWoodLead && !noFoodLead ? 'to find trees to fell' : foodKnown < 4 ? 'to look for food sources' : 'to see what is out there'),
        ...(waterSearch?{need:waterSearch.need}:{}),
        tx: spot.x,
        ty: spot.y,
        spotX: spot.x,
        spotY: spot.y,
        utility: sc.total,
        minCommit: 120,
        maxTicks: 1100,
        data: { where: `the ${directionName(world, spot.x, spot.y)}` },
      });
    },
  });
}

function directionName(world: World, x: number, y: number): string {
  const hub = nearestHub(world, x, y);
  const dx = x - hub.x;
  const dy = y - hub.y;
  const sx = dx - dy;
  const sy = dx + dy;
  const ang = Math.atan2(sx, -sy);
  const names = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  return names[Math.round(((ang + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8] + ' country';
}

// ───────────────────────── looking after others ─────────────────────────
function optCare(ctx: Ctx): void {
  const { world, p } = ctx;
  if (ctx.stage === 'child') return;
  const roomContacts=residentCareOptions(ctx);
  if (ctx.dependents.length === 0) return;
  const tm = traitMods(p);
  for (const d of ctx.dependents) {
    if (roomContacts.has(d.id)) continue;
    const child = stageOf(world, d) === 'child';
    // where are they? only what this person has actually seen
    const seenNow = ctx.seenPersons.find((s) => s.id === d.id);
    const wh = p.whereabouts[d.id];
    // rules 106 (remembered_need.ts): out of sight, how they LOOKED when last seen stands for how they are; before 106 the
    // live figures were read whether or not the carer could see them
    const read = knownNeeds(world, p, d, !!seenNow);
    // rules 214 (child_feeding.ts): a child due a meal by the carer's own memory counts as that hungry, whether or not they look it
    const kn = read && { ...read, hunger: hungerToActOn(world, p, d, read.hunger) };
    if (!kn) {
      if (wh && world.tick - wh.tick <= 700) addBlocked(ctx, 'give', `Care for ${d.name}`, d.id, 'has not seen how they are', 'care');
      else addBlocked(ctx, 'give', `Care for ${d.name}`, d.id, 'does not know where they are', 'care');
      continue;
    }
    const hungry = kn.hunger < (child ? 66 : 50);
    const thirsty = kn.thirst < (child ? 58 : 46);
    const cold = kn.warmth < 34;
    if (!hungry && !thirsty && !cold) continue;
    if (!seenNow && (!wh || world.tick - wh.tick > 700)) {
      addBlocked(ctx, 'give', `Care for ${d.name}`, d.id, 'does not know where they are', 'care');
      continue;
    }
    const lookedSo = kn.lookedAt !== undefined ? ` (looked so when I last saw them, tick ${kn.lookedAt})` : '';
    // someone who is asleep or already holding food does not need it pressed on them
    if (seenNow && seenNow.asleep && kn.hunger > 18 && kn.thirst > 18) continue;
    // (rules 45: any food they carry counts, bread and meat included; before 45 only the four wild kinds were looked for)
    if (seenNow && !thirsty && seenNow.carrying.some((k) => (runsRulesVersion(world, 45) ? isFood(k) : k === 'berries' || k === 'fruit' || k === 'fish' || k === 'grain'))) continue;
    if ((d.cooldowns.fedUntil ?? 0) > world.tick) continue;
    // rules 157 (handover_outcome.ts): food is not brought to a dependant seen holding food, thirsty or not, nor, out of sight,
    // to one last reached holding food; water still is
    const hadFood = hasHandoverTruth(world) && (seenNow ? seenNow.carrying.some((k) => isFood(k)) : recentlyHadFood(world, p, d.id));
    const px = seenNow ? seenNow.x : wh!.x;
    const py = seenNow ? seenNow.y : wh!.y;
    const e = eta(ctx, px, py);
    const give: Items = {};
    let what = '';
    if (hungry && !hadFood && (runsRulesVersion(world, 45) ? foodUnits(p.inv) : ctx.food) > 0) {
      // give what fits best
      // rules 45: a carer holding only bread or meat is no longer empty-handed towards a hungry dependant
      const kinds: ItemKind[] = runsRulesVersion(world, 45) ? ['berries', 'fruit', 'grain', 'fish', 'bread', 'meat', 'dried_fish', 'smoked_fish', 'dried_meat', 'smoked_meat', 'rendered_fat', ...FARM_FOODS] : ['berries', 'fruit', 'grain', 'fish'];
      const k = kinds.find((x) => (p.inv[x] ?? 0) > 0);
      if (k) {
        give[k] = Math.min(p.inv[k] ?? 0, kn.hunger < 25 ? 3 : 2);
        what = k;
      }
    }
    if (thirsty && ctx.water > 0) {
      give.water = 1;
      what = what ? what + ' and water' : 'water';
    }
    if (Object.keys(give).length === 0) {
      if (hadFood && hungry) addBlocked(ctx, 'give', `Care for ${d.name}`, d.id, seenNow ? 'is carrying food already' : HAD_FOOD_REASON, 'care');
      continue;
    }
    const sev = Math.max(hungry ? (child ? 68 : 50) - kn.hunger : 0, thirsty ? (child ? 60 : 46) - kn.thirst : 0);
    let sc = new Scorer().add(`${d.name} needs ${what}${lookedSo}`, (26 + sev * 0.9) * tm.give).add('walking', -pen(e));
    const rel = p.relations[d.id];
    if (rel?.kin === 'child' || rel?.kin === 'parent' || rel?.kin === 'partner') sc.add('family', 8);
    const foodBase = (26 + Math.max(0, (child ? 68 : 50) - kn.hunger) * 0.9) * tm.give
      + (rel?.kin === 'child' || rel?.kin === 'parent' || rel?.kin === 'partner' ? 8 : 0);
    if (careStoreOption(ctx, d, give, foodBase, px, py)) {
      for (const k of Object.keys(give) as ItemKind[]) if (isFood(k)) delete give[k];
      if (!Object.keys(give).length) continue;
      what = Object.keys(give).join(' and ');
      sc = new Scorer().add(`${d.name} needs ${what}${lookedSo}`, (26 + Math.max(0, (child ? 60 : 46) - kn.thirst) * 0.9) * tm.give).add('walking', -pen(e));
      if (rel?.kin === 'child' || rel?.kin === 'parent' || rel?.kin === 'partner') sc.add('family', 8);
    }
    const waterBase = (26 + Math.max(0, (child ? 60 : 46) - kn.thirst) * 0.9) * tm.give
      + (rel?.kin === 'child' || rel?.kin === 'parent' || rel?.kin === 'partner' ? 8 : 0);
    if (careWaterStoreOption(ctx, d, give, waterBase, px, py)) {
      delete give.water;
      if (!Object.keys(give).length) continue;
      what = Object.keys(give).join(' and ');
      sc = new Scorer().add(`${d.name} needs ${what}${lookedSo}`, foodBase).add('walking', -pen(e));
    }
    addOption(ctx, {
      kind: 'give',
      label: `Bring ${what} to ${d.name}`,
      goal: `to look after ${d.name}`,
      need: null,
      util: sc.total,
      parts: sc.parts,
      eta: e + 20,
      key: `give:${d.id}`,
      targetId: d.id,
      tag: 'care',
      make: () => {
        const spot = { x: px, y: py };
        return newActivity(world, p, {
          kind: 'give',
          label: `Bringing ${what} to ${d.name}`,
          goal: `to look after ${d.name}`,
          targetId: d.id,
          targetType: 'person',
          tx: px,
          ty: py,
          spotX: spot.x,
          spotY: spot.y,
          utility: sc.total,
          minCommit: 40,
          maxTicks: 600,
          data: { items: give, mode: 'care', ...(activeCareJourney(p)?.to===d.id?{residentCare:true}:{}) },
        });
      },
    });
  }
}

// ───────────────────────── promises ─────────────────────────
/**
 * Remember what has been standing in the way of a promise, so that if it fails the reason is on record. Only the person's own
 * deciding writes it: the inspector asking what they could do leaves the promise as it was.
 */
function markBlocked(ctx: Ctx, c: Commitment, why: string): void {
  if (ctx.observer) return;
  c.blocked = why;
  c.blockedAt = ctx.world.tick;
}

function optCommitments(ctx: Ctx): void {
  const { world, p } = ctx;
  for (const c of p.commitments) {
    if (c.status !== 'active' && !(hasHouseholdLoans(world) && c.kind === 'return_tool' &&
        world.tools.some(t => t.id === c.toolId && t.loan?.borrower === p.id && t.loan.lender === c.to))) continue;
    if (c.kind === 'work' && c.milestone === 'attended') {
      // rules 261 (birth_help.ts): a promise to be with a woman when her child comes: go and stay with her
      birthHelpCommitmentOption(ctx, c);
      continue;
    }
    if (c.kind === 'work' && c.milestone === 'fetched') {
      // rules 264 (fetch_home.ts): a promise to go with somebody to look for one of their household after dark: go and keep beside them
      fetchCommitmentOption(ctx, c);
      continue;
    }
    if (c.kind === 'work' && c.milestone === 'watched') {
      // a promise to keep an eye on a child (responsibilities.ts): go and stay with them
      const actualChild=world.byId.get(c.destId??0);
      const child=hasPromiseExpectations(world)?promisedPerson(world,p,c.destId??0):actualChild?.ent==='person'&&actualChild.alive?actualChild:null;
      if(!child)continue;
      const loc=hasPromiseExpectations(world)?promisedLocation(p,child.id):whereIs(ctx,child.id,0)??(hasPracticalCare(world)?null:{x:(child as Person).x,y:(child as Person).y});
      if (!loc || (hasPracticalCare(world) && (p.cooldowns['check' + child.id] ?? 0) > world.tick)) {
        markBlocked(ctx, c, !loc ? 'does not know where the child is' : 'lost contact; waiting before looking again');
        addBlocked(ctx, 'visit', `Keep an eye on ${child.name}`, child.id, !loc ? 'does not know where the child is' : 'lost contact; waiting before looking again', 'promise');
        continue;
      }
      const e = eta(ctx, loc.x, loc.y);
      const to = world.byId.get(c.to);
      const askerName=hasPromiseExpectations(world)?promisedPerson(world,p,c.to)?.name??'someone':to&&to.ent==='person'?to.name:'someone';
      const sc = new Scorer().add(`promised ${askerName} to keep an eye on ${child.name}`, 48).add('walking', -pen(e));
      addOption(ctx, {
        kind: 'visit',
        label: `Keep an eye on ${child.name} as promised`,
        goal: `to keep my promise to watch ${child.name}`,
        need: null,
        util: sc.total,
        parts: sc.parts,
        eta: e + 300,
        key: `watch:${child.id}`,
        targetId: child.id,
        tag: 'promise',
        make: () =>
          newActivity(world, p, {
            kind: 'visit',
            label: `Keeping an eye on ${child.name}`,
            goal: `to keep my promise to watch ${child.name}`,
            targetId: child.id,
            targetType: 'person',
            tx: loc.x,
            ty: loc.y,
            spotX: loc.x,
            spotY: loc.y,
            utility: sc.total,
            minCommit: 100,
            maxTicks: 900,
            data: { watch: true, commitmentId: c.id, items: {}, sticky: true },
          }),
      });
      continue;
    }
    if (c.kind === 'deliver' && c.item) {
      const actualRecipient=world.byId.get(c.to);
      const to=hasPromiseExpectations(world)?promisedPerson(world,p,c.to):actualRecipient?.ent==='person'&&actualRecipient.alive?actualRecipient:null;
      if(!to)continue;
      const have = p.inv[c.item] ?? 0;
      const remaining = c.amount - (c.delivered ?? 0);
      if (remaining <= 0) continue;
      if (have >= remaining || (have >= 1 && world.tick - c.made > 600)) {
        // rules 48 (delivery_place.ts): the agreed place is the asker's home; leaving it there is the ordinary deposit, credited
        // to the promise by what actually moves. Offered beside the hand-over; the walk decides which is nearer.
        const place = c.destKind === 'building' && c.destId && hasDeliveryPlace(world) ? p.beliefs[c.destId] : undefined;
        if (place && place.kind === 'building') {
          const e2 = eta(ctx, place.x, place.y);
          const sc2 = new Scorer().add(`promised ${to.name} ${c.item}`, 54 + 10 * Math.max(0, (p.relations[c.to]?.trust ?? 10) / 100)).add('leaving it at their door', -2).add('walking', -pen(e2));
          const experience = reportedDoorMeal(world, p, c);
          if (experience) sc2.add(`${to.name} reported a meal helped here (request #${experience.requestId})`, experience.bonus);
          const leave: Items = { [c.item]: Math.min(have, remaining) };
          addOption(ctx, {
            kind: 'deposit',
            label: `Leave ${c.item} at ${to.name}’s ${homeNoun((place.btype ?? 'hut') as BuildingType)} as promised`,
            goal: `to keep my promise to ${to.name}`,
            need: null,
            util: sc2.total,
            parts: sc2.parts,
            eta: e2 + 20,
            key: `leave:${place.id}:promise:${c.id}`,
            targetId: place.id,
            tag: 'promise',
            make: () => {
              const spot = spotNear(world, p, place);
              if (!spot) return null;
              return newActivity(world, p, {
                kind: 'deposit',
                label: `Leaving ${c.item} at ${to.name}’s ${homeNoun((place.btype ?? 'hut') as BuildingType)} (promised)`,
                goal: `to keep my promise to ${to.name}`,
                targetId: place.id,
                targetType: 'building',
                tx: place.x,
                ty: place.y,
                spotX: spot.x,
                spotY: spot.y,
                utility: sc2.total,
                minCommit: 40,
                maxTicks: 700,
                data: { items: leave, mode: 'promise', commitmentId: c.id },
              });
            },
          });
        }
        const loc = hasPromiseExpectations(world)?promisedLocation(p,c.to):whereIs(ctx, c.to, c.siteId);
        if (!loc) {
          addBlocked(ctx, 'give', `Keep promise to ${to.name}`, c.to, 'does not know where to find them', 'promise');
          markBlocked(ctx, c, 'did not know where to find them');
          continue;
        }
        const hx = loc.x;
        const hy = loc.y;
        const e = eta(ctx, hx, hy);
        const sc = new Scorer().add(`promised ${to.name} ${c.item}`, 54 + 10 * Math.max(0, (p.relations[c.to]?.trust ?? 10) / 100)).add('walking', -pen(e));
        const give: Items = { [c.item]: Math.min(have, remaining) };
        addOption(ctx, {
          kind: 'give',
          label: `Take ${c.item} to ${to.name} as promised`,
          goal: `to keep my promise to ${to.name}`,
          need: null,
          util: sc.total,
          parts: sc.parts,
          eta: e,
          key: `give:${c.to}:promise`,
          targetId: c.to,
          tag: 'promise',
          make: () =>
            newActivity(world, p, {
              kind: 'give',
              label: `Bringing ${c.item} to ${to.name} (promised)`,
              goal: `to keep my promise to ${to.name}`,
              targetId: c.to,
              targetType: 'person',
              tx: hx,
              ty: hy,
              spotX: hx,
              spotY: hy,
              utility: sc.total,
              minCommit: 60,
              maxTicks: 700,
              data: { items: give, mode: 'promise', commitmentId: c.id },
            }),
        });
      } else {
        // need to get it first
        const before = ctx.options.length;
        if (c.item === 'wood' || c.item === 'stone' || c.item === 'clay' || c.item === 'ore') {
          gatherMaterial(ctx, c.item, remaining - have, 52, `to keep my promise to ${to.name}`, 'promise');
        } else if (c.item === 'water') {
          // handled by water run with a bump below
          optPromisedWater(ctx, remaining - have, to.name);
        } else {
          // rules 45: a promise names the food kind the helper knows a source of, so only that kind is foraged for it
          foragePlans(ctx, { urgency: 54, mode: 'stock', baseLabel: `promised ${to.name} food`, only: hasFoodFetch(world) && isFood(c.item) ? (c.item as FoodKind) : undefined });
        }
        if (ctx.options.length === before) markBlocked(ctx, c, `no ${c.item} to be had from anywhere they know of`);
      }
    } else if (c.kind === 'haul' && c.item) {
      // bring a stated quantity to a named place: the delivery itself is the ordinary site-haul option, made urgent by the promise
      const remaining = c.amount - (c.delivered ?? 0);
      if (remaining <= 0) continue;
      const dest = c.siteId ? p.beliefs[c.siteId] : undefined;
      if (!dest) {
        markBlocked(ctx, c, 'does not know where the site is');
        addBlocked(ctx, 'haul', `Haul ${c.item} as promised`, c.siteId, 'does not know where the site is', 'promise');
        continue;
      }
      const have = p.inv[c.item] ?? 0;
      if (have < remaining) {
        const before = ctx.options.length;
        if (isRawMaterial(c.item)) gatherMaterial(ctx, c.item, remaining - have, 50, 'to keep my promise to bring it', 'promise');
        if (ctx.options.length === before && !isRawMaterial(c.item)) {
          // finished goods come from the workshops, through the ordinary supply planning (see production.ts); if that finds nothing it is a blocker
          if (!ctx.options.some((o) => o.tag === 'site' || o.tag === 'craft')) markBlocked(ctx, c, `no ${c.item} to be had`);
        } else if (ctx.options.length === before && buildPromises(world) && invRoom(world, p, c.item) < 1) {
          markBlocked(ctx, c, `no room to carry ${c.item}`);
        } else if (ctx.options.length === before && buildPromises(world)) {
          markBlocked(ctx, c, `could not gather or collect ${c.item} directly`);
        } else if (ctx.options.length === before) markBlocked(ctx, c, `no ${c.item} to be had from anywhere they know of`);
      }
    } else if (c.kind === 'return_tool' && c.toolId) {
      const t = world.tools.find((x) => x.id === c.toolId);
      const lender = world.byId.get(c.to);
      if (!t || !t.loan || t.holder !== p.id || !lender || lender.ent !== 'person' || !lender.alive) continue;
      if (hasHouseholdLoans(world) && t.loan.home && world.tick < t.loan.due - 120) continue;
      // rules 294 (mending.ts): a tool taken in to mend is not carried back until the work is done or the day is nearly up
      if (heldForMending(world, t, c.deadline)) continue;
      const mendJob = hasMending(world) ? t.mending : undefined;
      // give it back when finished with it, or when it is due
      const usingNow = !!p.activity && p.activity.phase === 'work' && (p.activity.kind === 'gather' || p.activity.kind === 'operate' || p.activity.kind === 'build' || p.activity.kind === 'repair' || p.activity.kind === 'till' || p.activity.kind === 'tend');
      const dueSoon = world.tick > c.deadline - 500;
      if (usingNow && !dueSoon) continue;
      const loc = whereIs(ctx, c.to, 0);
      if (!loc) {
        addBlocked(ctx, 'give', `Return the ${t.kind}`, c.to, 'does not know where to find them', 'promise');
        markBlocked(ctx, c, 'did not know where to find them');
        continue;
      }
      const e = eta(ctx, loc.x, loc.y);
      const sc = new Scorer().add(mendJob ? (mendJob.result ? `finished with ${lender.name}’s ${t.kind}` : `took in ${lender.name}’s ${t.kind} to mend`) : `borrowed ${lender.name}’s ${t.kind}`, (dueSoon || mendJob ? 46 : 26) + 6 * (p.relations[c.to]?.trust ?? 10) / 100).add('walking', -pen(e));
      addOption(ctx, {
        kind: 'give',
        label: `Take ${lender.name}’s ${t.kind} back`,
        goal: `to keep my promise to return it`,
        need: null,
        util: sc.total,
        parts: sc.parts,
        eta: e,
        key: `give:${c.to}:return:${t.id}`,
        targetId: c.to,
        tag: 'promise',
        make: () =>
          newActivity(world, p, {
            kind: 'give',
            label: `Returning ${lender.name}’s ${t.kind}`,
            goal: 'to keep my promise to return it',
            targetId: c.to,
            targetType: 'person',
            tx: loc.x,
            ty: loc.y,
            spotX: loc.x,
            spotY: loc.y,
            utility: sc.total,
            minCommit: 40,
            maxTicks: 700,
            data: { items: {}, mode: 'return', toolId: t.id, commitmentId: c.id },
          }),
      });
    }
  }
}

function optPromisedWater(ctx: Ctx, n: number, who: string): void {
  const { world, p } = ctx;
  const spot = rankWaterSpots(ctx, 1)[0];
  if (!spot) return;
  const b = spot.b;
  const e = spot.e;
  const sc = new Scorer().add(`promised ${who} water`, 52).add('walking', -pen(e));
  if (spot.dng > 0) sc.add('wolf nearby', -30 * spot.dng * traitMods(p).caution);
  if (spot.trouble > 0) sc.add('was driven off near here', -16 * spot.trouble);
  if (spot.supplyCost) sc.add(`remembered ${b.waterSupply} water (observed at tick ${b.seen})`,-spot.supplyCost);
  addOption(ctx, {
    kind: 'fetch_water',
    label: 'Fetch water as promised',
    goal: `to keep my promise to ${who}`,
    need: null,
    util: sc.total,
    parts: sc.parts,
    eta: e + 40,
    scopeEstimate: {walk:e,work:WORK.water,amount:Math.min(Math.max(1,n),invRoom(world,p,'water')),item:'water'},
    key: 'fetch_water:promise',
    targetId: b.id,
    tag: 'promise',
    make: () => {
      const spot = spotNear(world, p, b);
      if (!spot) {
        delBelief(p, b.id);
        return null;
      }
      return newActivity(world, p, {
        kind: 'fetch_water',
        label: 'Fetching water (promised)',
        goal: `to keep my promise to ${who}`,
        targetId: b.id,
        targetType: 'tile',
        spotX: spot.x,
        spotY: spot.y,
        tx: spot.x,
        ty: spot.y,
        amount: Math.max(1, n),
        utility: sc.total,
        minCommit: 40,
        maxTicks: 600,
      });
    },
  });
}

// ───────────────────────── empty houses ─────────────────────────
function optClaimHome(ctx: Ctx): void {
  const { world, p, hh } = ctx;
  if (!hh || ctx.stage === 'child') return;
  for (const b of beliefsByKind(p, ['building'])) {
    if (b.hh !== 0 || !isHomeType(b.btype)) continue;
    const e0 = world.byId.get(b.id);
    if (!e0 || e0.ent !== 'building' || e0.hhId !== 0) continue; // belief only; checked in reality on arrival
    if (ctx.home && (isSolidHome(ctx.home.type) || b.btype === 'lean_to')) continue;
    const e = eta(ctx, b.x, b.y);
    const sc = new Scorer().add('an empty home nobody uses', (ctx.home ? 18 : 30) * traitMods(p).work).add('walking', -pen(e));
    addOption(ctx, {
      kind: 'claim_home',
      label: `Move into the empty ${homeNoun(b.btype)}`,
      goal: 'to have a better home',
      need: null,
      util: sc.total * nightMult(ctx),
      parts: sc.parts,
      eta: e + 20,
      key: `claim_home:${b.id}`,
      targetId: b.id,
      tag: 'home',
      make: () => {
        const spot = spotNear(world, p, b);
        if (!spot) return null;
        return newActivity(world, p, { kind: 'claim_home', label: 'Moving in', goal: 'to have a better home', targetId: b.id, targetType: 'building', tx: b.x, ty: b.y, spotX: spot.x, spotY: spot.y, utility: sc.total, maxTicks: 600 });
      },
    });
  }
}

// ───────────────────────── fallback ─────────────────────────
function optIdle(ctx: Ctx): void {
  const { world, p } = ctx;
  // version 27: several places to spend spare time, not one (leisure.ts); an older world keeps its single fallback below
  if (leisureOn(world)) {
    optLeisure(ctx);
    // rules 211 (play.ts): what a child with nothing pressing may do alone, offered after the spare-time walk so that the walk
    // stays the first of its kind
    soloPlayOptions(ctx);
    // rules 315 (play.ts): tag, stone-skipping and a fireside story, after the older plays
    varietyPlayOptions(ctx);
    // rules 215 (toys.ts): a toy carved for a child, handed over, played with
    toyOptions(ctx);
    // rules 216 (evening_fire.ts): an evening by the fire, in company
    eveningFireOptions(ctx);
    // rules 281 (hall_repair.ts, part evening): or an evening at the hall, in company and out of the weather
    hallEveningOptions(ctx);
    ownMakingOptions(ctx, nightMult(ctx) * weatherMult(ctx)); // lab experiment, off by default (own_making.ts)
    return;
  }
  const hub = nearestHub(world, p.x, p.y);
  const ax = ctx.home ? ctx.home.doorX + 0.5 : hub.x;
  const ay = ctx.home ? ctx.home.doorY + 0.5 : hub.y + 2;
  const sc = new Scorer().add('nothing pressing', 6);
  addOption(ctx, {
    kind: 'wander',
    label: 'Potter about near home',
    goal: 'nothing needs doing right now',
    need: null,
    util: sc.total,
    parts: sc.parts,
    eta: 40,
    key: 'wander',
    targetId: 0,
    tag: 'idle',
    make: () => {
      for (let i = 0; i < 8; i++) {
        const ang = hashUnit(p.id, world.tick, i) * Math.PI * 2;
        const r = 1.5 + hashUnit(p.id, world.tick, i + 11) * 4.5;
        const x = ax + Math.cos(ang) * r;
        const y = ay + Math.sin(ang) * r;
        const tx = Math.floor(x);
        const ty = Math.floor(y);
        if (tx > 1 && ty > 1 && tx < world.W - 1 && ty < world.H - 1 && !world.solid[ty * world.W + tx] && world.terrain[ty * world.W + tx] !== T.DEEP && world.terrain[ty * world.W + tx] !== T.SHALLOW) {
          return newActivity(world, p, { kind: 'wander', label: 'Pottering about', goal: 'nothing needs doing right now', spotX: x, spotY: y, tx: x, ty: y, utility: sc.total, minCommit: 20, maxTicks: 300 });
        }
      }
      return newActivity(world, p, { kind: 'wander', label: 'Standing about', goal: 'nothing needs doing right now', here: true, utility: sc.total, minCommit: 10, maxTicks: 200 });
    },
  });
}

/** Rules version 27: the fallback, at one of several places a person knows (leisure.ts). Still the one 'wander' option, still worth 6. */
/** Pure local destination selection; estimating an idle walk must not consume a random draw. */
function leisureDestination(ctx:Ctx,ax:number,ay:number,reach:number):{x:number;y:number}|null{
 const {world,p}=ctx;
 for(let i=0;i<8;i++){
  const ang=hashUnit(p.id,world.tick,i)*Math.PI*2,r=1.5+hashUnit(p.id,world.tick,i+11)*reach;
  const x=ax+Math.cos(ang)*r,y=ay+Math.sin(ang)*r,tx=Math.floor(x),ty=Math.floor(y);
  if(tx>1&&ty>1&&tx<world.W-1&&ty<world.H-1&&!world.solid[ty*world.W+tx]&&world.terrain[ty*world.W+tx]!==T.DEEP&&world.terrain[ty*world.W+tx]!==T.SHALLOW)return {x,y};
 }
 return null;
}

function optLeisure(ctx: Ctx): void {
  const { world, p } = ctx;
  const { h, sc } = pickHaunt(ctx, hauntsFor(ctx));
  const home = h.key === 'home';
  const destination=hasLivedLife(world)?leisureDestination(ctx,h.x,h.y,home?4.5:3):null;
  const duration=destination?eta(ctx,destination.x,destination.y)+38:40;
  addOption(ctx, {
    kind: 'wander',
    label: h.label,
    goal: 'nothing needs doing right now',
    need: null,
    util: sc.total,
    parts: sc.parts,
    eta: duration,
    key: 'wander',
    targetId: 0,
    tag: 'idle',
    make: () => {
      if(destination){
        const a=newActivity(world,p,{kind:'wander',label:h.doing,goal:'nothing needs doing right now',spotX:destination.x,spotY:destination.y,tx:destination.x,ty:destination.y,utility:sc.total,minCommit:20,maxTicks:Math.max(300,Math.ceil(duration)+120)});
        if(a)a.data.haunt=h.key;
        return a;
      }
      const reach = home ? 4.5 : 3;
      for (let i = 0; i < 8; i++) {
        const ang = hashUnit(p.id, world.tick, i) * Math.PI * 2;
        const r = 1.5 + hashUnit(p.id, world.tick, i + 11) * reach;
        const x = h.x + Math.cos(ang) * r;
        const y = h.y + Math.sin(ang) * r;
        const tx = Math.floor(x);
        const ty = Math.floor(y);
        if (tx > 1 && ty > 1 && tx < world.W - 1 && ty < world.H - 1 && !world.solid[ty * world.W + tx] && world.terrain[ty * world.W + tx] !== T.DEEP && world.terrain[ty * world.W + tx] !== T.SHALLOW) {
          const a = newActivity(world, p, { kind: 'wander', label: h.doing, goal: 'nothing needs doing right now', spotX: x, spotY: y, tx: x, ty: y, utility: sc.total, minCommit: 20, maxTicks: 300 });
          if (a) a.data.haunt = h.key;
          return a;
        }
      }
      // a place with no standing spot is not worth the trip; at the door, standing where they are will do
      const a = newActivity(world, p, { kind: 'wander', label: 'Standing about', goal: 'nothing needs doing right now', here: true, utility: sc.total, minCommit: 10, maxTicks: 200 });
      if (a) a.data.haunt = 'home';
      return a;
    },
  });
}

export function workOptions(ctx: Ctx): void {
  optStockpile(ctx);
  optDepositFood(ctx);
  winterFuelOption(ctx);
  optOverflow(ctx);
  optMaterials(ctx);
  optSites(ctx);
  optPlanBuild(ctx);
  optRepairAndFire(ctx);
  optCraft(ctx);
  optFarm(ctx);
  optWaterRun(ctx);
  homeWaterOption(ctx); // rules 371 (home_water.ts)
  optCare(ctx);
  optCommitments(ctx);
  optSalvage(ctx);
  optClaimHome(ctx);
  optExplore(ctx);
  optIdle(ctx);
  prioritizeCareReturn(ctx);
}
