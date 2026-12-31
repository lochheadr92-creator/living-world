import { beginPersonPass, endPersonPass } from './person_pass';
import { stockFingerprint } from './stock_observation';
import { wellbeingTick } from './wellbeing';
import { recallOnSight, seenIds, watchesFaces } from './rules_328';
import { anticipationTick } from './rules_329';
import { appraiseHope } from './rules_330';
import { STORE_INTEGRITY_FROM, TOOL_PRIDE_FROM, runsRulesVersion } from './rulesversion';
import { quietCompanyStep } from './quiet_company';
import { socialGravityStep } from './social_gravity';
import { runsSeenBuilders } from './bench_access';
import { perishableOf } from './bread_feeds';
import {hasBrewing} from './brewing';
import {updateWells} from './wells';
import {updateGroundwater} from './groundwater';
import {hasNourishment} from './nourishment';
import {livestockTick} from './livestock';
import {gearTick} from './passive_gear';
import {carcassTick,hasCarcasses} from './carcass';
import {clothingTick} from './clothing';
import { updateEcology } from './ecology';
import {hearthTick} from './hearth';
import {runsPreservation} from './preservation';
import {FARM_FOODS,PRESERVED_FOODS} from './constants';
import { updateFlood } from './flood';
import { updateWater } from './hydrology';
import { retainOperationalMemory } from './memory_retention';
import { hasLayoutClaims, layoutFingerprint } from './layout_claims';
import { updateRelocationPressure } from './relocation';
import { leavingHomeTick } from './leaving_home';
import { reviewParticipation } from './townships';
import { hasHabitation } from './habitation';
import { spoilPile, spoilStore, updateHardship } from './hardship';
import { occasionsTick } from './occasions';
import { updateMood } from './mood';
import { illnessTick } from './illness';
import { apprenticeTick } from './apprentice';
import { lifeTickRich } from './life';
import { crowdTick } from './temperament';
import { leisureFingerprint } from './leisure';
import { crewsTick } from './crews';

import { stepActivity, abortActivity, cancelCareAcquisition, endActivity } from './activities';
import { settleIntentions } from './intent';
import {reviewHandovers} from './work_handover';
import {reviewChores} from './chore_handover';
import {reviewCareJourney} from './care_journey';
import { BELIEF_REFRESH_EVERY, DECAY_PER_TICK, PERCEIVE_EVERY, PERISHABLE, PROJECT_PATIENCE, SITE_PATIENCE, isHomeType } from './constants';
import { decide, reviewActivity, urgentInterrupt } from './decision';
import { winterShelterWindow } from './winter_shelter';
import { isProjectSite } from './act_build';
import { cancelSite, destroyBuilding } from './buildings';
import { expireReservations, ledgerSpoil } from './economy';
import { updateCarts } from './carts';
import { updateEnvironment } from './environment';
import { facilityTick, noteSpoiled, spoilMultiplier } from './facilities';
import { cancelMeal, mealTick } from './meals';
import { noteConcerns } from './welfare';
import { addEvent, addLog } from './events';
import { updatePlots } from './farming';
import { welcomeTick } from './welcome';
import { praiseTick } from './praise';
import { CONCEPTION_CHECK_EVERY, LIFE_CHECK_EVERY, adoptOrphans, conceptionTick, deathCauseOf, fatalInjuryHolds, immigrationTick, killPerson, lifeTick } from './lifecycle';
import { updateNeeds } from './needs';
import { perceive, refreshBeliefs } from './perception';
import { fetchTick } from './fetch_home';
import { gridCellChanged, rebuildMobileGrid } from './registry';
import { decayGrievances } from './grievance';
import { tendMissing } from './found_missing';
import { driftRelations } from './relations';
import { bondWorkers, checkCommitments, excuseInPassing, flushDelayedBubbles, callAcross, passingGreetings, updateConversations, updateRequests } from './social';
import { resumeSuspended } from './activities';
import { updateSources } from './sources';
import { releaseStaleBench } from './tools';
import { updateWildlife } from './wildlife';
import { updateWolfFight } from './wolf_fight';
import { updateWolfSkin } from './wolf_skin';
import { LEAK_REASON, asleepUnder, has321, roofCrossed } from './rules_321';
import type { Building, ItemKind, Person, World } from './types';
import { SPOIL_PACK, SPOIL_PILE, SPOIL_STORE, keyAt, keyMix, keyUnit, keyedOn, spoilPrefix } from './keyed_draws';
import { setDownWater } from './home_water';
import { lookNow } from './look_turn';
import { placeMemoryTick } from './place_memory';
import { registerActivities } from './activity_register';

registerActivities();

/** One simulation tick. The only thing that ever mutates the world. */
export function stepWorld(world: World): void {
  const tick = world.tick;

  // previous transforms, so the renderer can interpolate
  for (const p of world.persons) {
    p.px = p.x;
    p.py = p.y;
    p.pheading = p.heading;
  }
  for (const a of world.animals) {
    a.px = a.x;
    a.py = a.y;
    a.pheading = a.heading;
  }

  updateEnvironment(world);
  updateFlood(world);
  updateHardship(world);
  occasionsTick(world);
  crewsTick(world);
  updateWater(world);
  updateEcology(world);
  updateSources(world);
  updatePlots(world);
  updateBuildings(world);
  for (const b of world.buildings) if (b.ops) facilityTick(world, b);
  if (tick % 60 === 7) releaseStaleBench(world);
  expireReservations(world);
  flushDelayedBubbles(world);
  if (tick % 30 === 0) updateRequests(world);
  if (tick % 90 === 0) decayWear(world);
  roadsTick(world);

  updateGroundwater(world); // rules 236 (groundwater.ts)
  updateWells(world);
  clothingTick(world);
  carcassTick(world);
  gearTick(world);
  livestockTick(world);
  updateWildlife(world);
  updateWolfFight(world); // rules 239 (wolf_fight.ts)
  updateWolfSkin(world); // rules 241 (wolf_skin.ts)
  rebuildMobileGrid(world);

  const list = world.persons.slice();
  const n = list.length;
  beginPersonPass(world);
  try {
    for (let i = 0; i < n; i++) {
      const p = list[(i + tick) % n];
      if (!p.alive) continue;
      stepPerson(world, p);
    }
  } finally {
    endPersonPass(world);
  }

  quietCompanyStep(world); // rules 284 (quiet_company.ts, part quiet): being together at rest eases the want of company
  socialGravityStep(world); // rules 314 (social_gravity.ts): a kindness remembered for a few days lapses when its time is up
  updateCarts(world);
  updateConversations(world);
  reviewChores(world); // rules 296 (chore_handover.ts): a keeper who left the household, or whose death the former keeper has learned of
  if (tick % 10 === 3) mealTick(world);

  // slow world processes
  if (tick % LIFE_CHECK_EVERY === 17) for (const p of world.persons.slice()) if (p.alive) lifeTick(world, p);
  if (tick % CONCEPTION_CHECK_EVERY === 91) conceptionTick(world);
  if (tick % 300 === 151) clearStaleSites(world);
  if (tick % 300 === 43) adoptOrphans(world);
  if (tick % 400 === 211) immigrationTick(world);
  if (tick % 60 === 29) praiseTick(world); // rules 260 (praise.ts): a thanks that has lapsed is cleared
  if (tick % 60 === 13) welcomeTick(world); // rules 260 (welcome.ts): a household's record of its arrival is cleared
  if (tick % 120 === 59) spoilGoods(world);

  world.tick++;
}

function stepPerson(world: World, p: Person): void {
  const tick = world.tick;
  // Damage from earlier in this tick (a wolf bite) can already have reached zero. From rules version 6 that is death,
  // settled by the ordinary path before passive recovery can put health back above zero. Older worlds keep the old
  // order: needs run first, and a well-fed, warm person can undo the injury.
  if (p.health <= 0 && fatalInjuryHolds(world)) {
    killPerson(world, p, deathCauseOf(p));
    return;
  }
  updateNeeds(world, p);
  if (tick % 60 === p.id % 60) updateRelocationPressure(world, p);
  leavingHomeTick(world, p); // rules 359 (leaving_home.ts)
  if (tick % 60 === p.id % 60) reviewParticipation(world, p);
  if (tick % 60 === p.id % 60) anticipationTick(world, p); // rules 329 (rules_329.ts): what they look forward to, from their own records
  wellbeingTick(world,p);
  updateMood(world, p);
  illnessTick(world, p);
  apprenticeTick(world, p);
  lifeTickRich(world, p);
  // A first-hand sighting may confirm the home later. Other hopes need only their original check.
  if (p.goal?.done && (p.goal.done === tick || (p.goal.kind === 'home' && tick % 60 === p.id % 60))) appraiseHope(world, p);
  crowdTick(world, p);
  if (p.health <= 0) {
    killPerson(world, p, deathCauseOf(p));
    return;
  }
  // what the world has already decided about this person's own plans, settled on the tick it became due rather than whenever they
  // next happen to think (intent.ts settleIntentions). Rich worlds only, and free for anyone carrying no plans.
  settleIntentions(world, p);
  reviewHandovers(world,p);
  const careEnded=reviewCareJourney(world,p);
  if(careEnded&&p.careJourney)cancelCareAcquisition(world,p,p.careJourney.to,p.careJourney.seen,careEnded);
  if ((tick + p.id) % PERCEIVE_EVERY === 0) fetchTick(world, p); // rules 264 (fetch_home.ts): a search out after dark is watched over here, every third tick, before they look about them
  const looking = lookNow(world, p); // rules 369 (look_turn.ts); every third tick before
  if (looking) {
    // rules 328 (rules_328.ts): someone a memory is about coming newly into sight brings it back; only people with such memories pay for the check
    const faces = watchesFaces(world, p) ? seenIds(p) : null;
    perceive(world, p, looking === 'all');
    if (faces) recallOnSight(world, p, faces);
  }
  if ((tick + p.id) % BELIEF_REFRESH_EVERY === 0) refreshBeliefs(world, p);
  placeMemoryTick(world, p); // rules 368 (place_memory.ts)
  if (p.indoors && (tick + p.id) % 9 === 0) setDownWater(world, p); // rules 371 (home_water.ts)
  if ((tick + p.id) % 12 === 5) noteConcerns(world, p);
  if (p.speech && p.speech.until < tick) p.speech = null;
  callAcross(world, p); // rules 370 (call_across.ts)
  passingGreetings(world, p);
  excuseInPassing(world, p);
  bondWorkers(world, p);
  if ((tick + p.id) % 40 === 0) checkCommitments(world, p);
  if ((tick + p.id) % 240 === 0) {
    retainOperationalMemory(world,p);
    driftRelations(p);
    decayGrievances(world, p);
    if (p.missing || p.homeUse) tendMissing(world, p); // rules 360
  }

  // someone is handing something over: stand still for a moment
  if ((p.cooldowns.pause ?? 0) > tick && !p.activity) {
    p.pose = 'stand';
    return;
  }
  if ((p.cooldowns.pause ?? 0) > tick && p.activity && p.activity.kind !== 'give') {
    p.pose = 'stand';
    return;
  }

  if (!p.activity) {
    if (p.suspended && !p.convId) resumeSuspended(world, p);
    if (!p.activity && tick >= p.nextThink) decide(world, p, 'free');
  } else if (tick >= p.nextThink || urgentInterrupt(world, p)) {
    reviewActivity(world, p);
  }
  stepActivity(world, p);
}

// ───────────────────────── physical world processes ─────────────────────────
/** Rules 321 (rules_321.ts, part leak): rain or a storm crossing the leak line wakes whoever is asleep under that roof. */
export function noteRoofLeak(world: World, b: Building, before: number): void {
  if (!has321(world, 'leak')) return;
  const wet = world.weather.rain > 0.3 || world.weather.storm > 0;
  if (!roofCrossed(before, b.condition, wet)) return;
  for (const p of world.persons) {
    if (!asleepUnder(p, b)) continue;
    if (p.activity) endActivity(world, p, 'interrupted', LEAK_REASON);
    p.pose = 'stand';
    p.nextThink = world.tick;
    addLog(world, p, 'danger', LEAK_REASON);
  }
}

function updateBuildings(world: World): void {
  const w = world.weather;
  const stormy = 1 + 0.45 * w.rain + 1.1 * w.storm;
  for (const b of world.buildings.slice()) {
    if (b.type === 'fire') {
      if (b.fuel > 0) {
        const burn = world.light < 0.5 || w.rain > 0.3 || w.temp < 10 ? 1 : 0.5;
        b.fuel = Math.max(0, b.fuel - burn);
        if (b.fuel === 0) addEvent(world, 'survival', 'The fire has gone out.', [], b.x, b.y);
      }
      continue;
    }
    hearthTick(world,b);
    const before = b.condition;
    b.condition -= DECAY_PER_TICK[b.type] * stormy;
    noteRoofLeak(world, b, before);
    if (b.condition <= 0) {
      for (const p of world.persons) if (p.activity && p.activity.targetId === b.id) abortActivity(world, p, 'the building collapsed');
      destroyBuilding(world, b, 'collapsed from neglect');
      if (runsRulesVersion(world, STORE_INTEGRITY_FROM)) {
        for (const meal of world.meals) {
          if (meal.placeId === b.id && meal.placeName !== 'the fire') cancelMeal(world, meal, 'the place was lost');
        }
      }
    }
  }
}

function decayWear(world: World): void {
  const wear = world.wear;
  const roads = world.roads;
  for (let i = 0; i < wear.length; i++) {
    if (wear[i] > 0) {
      wear[i] *= 0.9965;
      if (wear[i] < 0.01) wear[i] = 0;
    }
    // a road stays worn: the renderer shows it and the walk is faster (pathfinding.ts terrainSpeed reads the wear)
    if (roads && roads[i] && wear[i] < 0.7) wear[i] = 0.7;
  }
}

/**
 * How worn a tile must be, for how many checks (one every 600 ticks), before it is a road; the milestones announced. Wear decays
 * by 0.35% every 90 ticks and a step adds 0.0028, so a tile walked once in 90 ticks settles near 0.8: a road needs a footfall
 * about every 85 ticks, kept up for two days (the first setting, 0.3 for a day, made a fifth of the map a road in twelve days).
 */
const ROAD_WEAR = 0.85;
const ROAD_AFTER = 8;
const ROAD_MILESTONES = [20, 60, 120, 240];

/**
 * Roads (rich only): a path walked hard for about a day hardens into a road that stays, faster to walk and plain to see.
 * Nothing is built: the roads are where people already go, so they say what the settlement's life is shaped like.
 */
function roadsTick(world: World): void {
  if (world.settings.dynamics !== 'rich' || world.tick % 600 !== 450) return;
  const n = world.wear.length;
  const age = (world.roadAge ??= new Uint8Array(n));
  const roads = (world.roads ??= new Uint8Array(n));
  let before = 0;
  let after = 0;
  for (let i = 0; i < n; i++) {
    if (roads[i]) {
      before++;
      after++;
      continue;
    }
    if (world.wear[i] >= ROAD_WEAR) {
      if (age[i] < 255) age[i]++;
      if (age[i] >= ROAD_AFTER) {
        roads[i] = 1;
        after++;
      }
    } else if (age[i] > 0) age[i]--;
  }
  for (const m of ROAD_MILESTONES) {
    if (before < m && after >= m) {
      addEvent(world, 'build', `The paths most walked have hardened into roads: ${after} tiles of road now run through the settlement.`);
      break;
    }
  }
}

/** Perishable goods slowly go off: an explicit, recorded process (never silent). */
export function spoilGoods(world: World): void {
  const rate = 0.011;
  const kd = keyedOn(world, 'spoilage') ? keyAt(world, 'spoilage', world.tick) : undefined; // rules 256 (keyed_draws.ts): each unit has its own key
  // New provisions also deteriorate while carried. Historical pack semantics
  // are untouched; an empty new-kind holding consumes no random draw.
  if(runsPreservation(world)){
    const holdings=[...world.persons.filter(p=>p.alive).map(p=>[p.inv,p.id] as const),...world.carts.map(c=>[c.load,c.id] as const)];
    for(const [items,holder] of holdings)for(const k of [...PRESERVED_FOODS,...(runsRulesVersion(world,267)?FARM_FOODS:[]),...(hasBrewing(world)?['beer'] as const:[]),...(runsRulesVersion(world,146)?['cutting'] as const:[]),...(hasCarcasses(world)?['hide','fat'] as const:[])]){
      const n=items[k]??0;let lost=0;
      const pre=kd===undefined?0:spoilPrefix(kd,SPOIL_PACK,holder,k);
      for(let i=0;i<n;i++)if((kd===undefined?world.rng.next():keyUnit(keyMix(pre,i)))<rate*perishableOf(world,k)*spoilStore(world))lost++;
      if(lost){items[k]=n-lost;if(!items[k])delete items[k];ledgerSpoil(world,k,lost,k==='cutting'?'carried living cutting withered':'carried preserved food spoiled');}
    }
  }
  for (const b of world.buildings) {
    if (b.store.cap <= 0) continue;
    const bad = (b.condition < 40 ? 2 : 1) * spoilMultiplier(world, b);
    for (const k of Object.keys(PERISHABLE) as ItemKind[]) {
      const n = b.store.items[k] ?? 0;
      if (n <= 0) continue;
      let lost = 0;
      const pre = kd === undefined ? 0 : spoilPrefix(kd, SPOIL_STORE, b.id, k);
      for (let i = 0; i < n; i++) if ((kd === undefined ? world.rng.next() : keyUnit(keyMix(pre, i))) < rate * perishableOf(world, k) * bad * spoilStore(world)) lost++;
      if (lost > 0) {
        b.store.items[k] = n - lost;
        if (b.store.items[k] === 0) delete b.store.items[k];
        noteSpoiled(world, b, k, lost);
        ledgerSpoil(world, k, lost, b.type === 'granary' ? 'grain bins: stored food spoiled' : 'stored food spoiled');
      }
    }
  }
  for (const pile of world.piles.slice()) {
    for (const k of Object.keys(PERISHABLE) as ItemKind[]) {
      const n = pile.items[k] ?? 0;
      if (n <= 0) continue;
      let lost = 0;
      const pre = kd === undefined ? 0 : spoilPrefix(kd, SPOIL_PILE, pile.id, k);
      for (let i = 0; i < n; i++) if ((kd === undefined ? world.rng.next() : keyUnit(keyMix(pre, i))) < 0.04 * perishableOf(world, k) * spoilPile(world)) lost++;
      if (lost > 0) {
        pile.items[k] = n - lost;
        if (pile.items[k] === 0) delete pile.items[k];
        ledgerSpoil(world, k, lost, 'left-out food spoiled',pile.gear?.toolId);
      }
    }
    if (!pile.carcass && !pile.gear && Object.keys(pile.items).length === 0) {
      const i = world.piles.indexOf(pile);
      if (i >= 0) world.piles.splice(i, 1);
      world.byId.delete(pile.id);
      const cell = world.grid.cells.find((c) => c.includes(pile));
      if (cell) { cell.splice(cell.indexOf(pile), 1); gridCellChanged(cell); }
    }
  }
}

/** Projects that nobody has touched for days are abandoned, which frees the settlement to start something it can finish. */
function clearStaleSites(world: World): void {
  for (const site of world.sites.slice()) {
    if (world.tick - Math.max(site.lastWorkTick, site.createdTick) < (isProjectSite(site) ? PROJECT_PATIENCE : SITE_PATIENCE)) continue;
    // Rules 47: while the winter window is open, a household home site is not cancelled for idleness. Winter is exactly when
    // a half-finished home must be allowed to wait for its materials and its builders, not be swept up and re-laid in the
    // cold. Below version 47 (and outside the window) a home site idles and is cancelled exactly as it was.
    if (winterShelterWindow(world) && isHomeType(site.type)) continue;
    // someone on their way to it counts as interest
    const attended = world.persons.some((q) => q.alive && q.activity && q.activity.targetId === site.id && (q.activity.kind === 'build' || q.activity.kind === 'haul'));
    if (attended) continue;
    cancelSite(world, site, 'nobody had worked on it for days');
  }
}

// ───────────────────────── state hash (determinism checks, debugging) ─────────────────────────
function fnv(h: number, s: string): number {
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const r4 = (v: number): string => (Math.round(v * 10000) / 10000).toString();

/** A compact fingerprint for quick determinism checks and debugging. It does not cover all state that affects behaviour (personality,
 * partner, next decision tick, next id among others), so an equal hash is not proof of equal worlds: compare saved state for that
 * (deepHash in tests/helpers/golden.ts, tests/state_hash.test.ts). Its value is kept stable for the pins that record it. */
export function hashWorld(world: World, trace?: (part: string) => void): string {
  let h = 2166136261;
  const push = (s: string) => {
    trace?.(s);
    h = fnv(h, s);
  };
  if (world.settings.experiment) {
    const { version, initial, runtime } = world.settings.experiment;
    // The ordinary landscape retains the exact hash representation of early experimental replays.
    const { landscape, ...legacyInitial } = initial;
    push('Experiment' + JSON.stringify({ version, initial: landscape === 'ordinary' ? legacyInitial : initial, runtime }));
  }
  push(`T${world.tick}|${world.rng.a},${world.rng.b},${world.rng.c},${world.rng.d}|${world.weather.kind}`);
  for (const p of world.persons) {
    push(
      `P${p.id}:${r4(p.x)},${r4(p.y)},${r4(p.heading)}|${r4(p.health)}|${NEED_KEYS_STR.map((k) => r4(p.needs[k as keyof Person['needs']])).join(',')}|${JSON.stringify(p.inv)}|${p.hhId}|${p.activity ? p.activity.kind + ':' + p.activity.targetId + ':' + r4(p.activity.progress) + ':' + p.activity.phase : '-'}|${p.commitments.length}`,
    );
    if (p.ageStartTick !== undefined) push('AgeEntry' + p.ageStartTick + ':' + p.birthTick);
    if (hasHabitation(world)) push('IN' + (p.indoors ?? 0));
    if(hasNourishment(world))push('Nourishment'+(p.nourishment??0));
    let aff = 0;
    let fam = 0;
    for (const k in p.relations) {
      aff += p.relations[k as unknown as number].affinity;
      fam += p.relations[k as unknown as number].familiarity;
    }
    push(`R${r4(aff)},${r4(fam)}|B${Object.keys(p.beliefs).length}`);
  }
  for(const t of world.tools)if(t.textile)push('Textile'+t.id+JSON.stringify(t.textile));
  if (world.ecology) push('Ecology' + JSON.stringify(world.ecology));
  if (world.waterBodies) push('WaterBudget' + JSON.stringify(world.waterBodies));
  if (world.groundwater) push('Groundwater' + JSON.stringify(world.groundwater));
  if (world.wolfReturns) push('WolfReturns' + JSON.stringify(world.wolfReturns)); // rules 239 (wolf_fight.ts)
  for (const p of world.persons) if (p.wolfSkins) push('SkinHeld' + p.id + ':' + p.wolfSkins); // rules 241 (wolf_skin.ts)
  for (const b of world.buildings) if (b.wolfSkins) push('SkinHung' + b.id + ':' + b.wolfSkins);
  for (const b of world.buildings) if (b.sawUse) push('SawUse' + b.id + ':' + b.sawUse.join(',')); // rules 377 (useful_work.ts)
  if (world.flood) push('Flood' + JSON.stringify(world.flood));
  for(const p of world.persons)for(const b of Object.values(p.beliefs))if(b.kind==='flood')push('FloodMemory'+p.id+':'+JSON.stringify(b));
  for (const p of world.persons) for (const b of Object.values(p.beliefs)) if (b.stockObservation) push('StockMemory' + p.id + ':' + b.id + ':' + stockFingerprint(world, b));
  for (const p of world.persons) for (const b of Object.values(p.beliefs)) if (b.waterSupply !== undefined) push('WaterMemory' + p.id + ':' + b.id + ':' + b.seen + ':' + b.waterSupply);
  for (const pl of world.plots) if (pl.fallowUntil !== undefined) push('FieldRest' + pl.id + ':' + pl.fallowUntil);
  for (const p of world.persons) for (const b of Object.values(p.beliefs)) if (b.ecology !== undefined || b.fallowUntil !== undefined) push('EcologyMemory' + p.id + ':' + b.id + ':' + b.seen + ':' + b.ecology + ':' + b.fallowUntil);
  for (const s of world.sources) push(`S${s.id}:${s.amount},${r4(s.growth)},${s.reserved}`);
  for (const b of world.buildings) push(`B${b.id}:${b.type},${r4(b.condition)},${r4(b.fuel)},${JSON.stringify(b.store.items)}`);
  for(const b of world.buildings)if(b.hearth)push('Hearth'+b.id+JSON.stringify(b.hearth));
  for(const s of world.sites)if(s.improvement)push('Fitting'+s.id+':'+s.improvement+':'+s.upgradeOf);
  for(const p of world.persons)for(const b of Object.values(p.beliefs))if(b.hearth)push('HearthMemory'+p.id+':'+b.id+JSON.stringify(b.hearth));
  for (const s of world.sites) push(`C${s.id}:${r4(s.work)},${JSON.stringify(s.delivered)},${JSON.stringify(s.used)}`);
  for (const pl of world.plots) push(`L${pl.id}:${pl.state},${r4(pl.progress)},${pl.stock},${pl.seedStock}`);
  for (const pile of world.piles) {push(`I${pile.id}:${JSON.stringify(pile.items)}`);if(pile.gear)push(`Gear:${pile.id}:${JSON.stringify(pile.gear)}`);if(pile.carcass)push(`Carcass:${pile.id}:${pile.since}:${JSON.stringify(pile.carcass)}`);if(pile.mealFood)push(`MealFood:${pile.id}:${JSON.stringify(pile.mealFood)}`);if(pile.estate)push(`Estate:${pile.id}:${JSON.stringify(pile.estate)}`);}
  for(const p of world.persons)for(const b of Object.values(p.beliefs)){if(b.kind==='prey')push(`PreyMemory:${p.id}:${JSON.stringify(b)}`);if(b.gear)push(`GearMemory:${p.id}:${b.id}:${JSON.stringify(b.gear)}`);if(b.gearStock)push(`GearStock:${p.id}:${b.id}:${JSON.stringify(b.gearStock)}`);}
  for(const a of world.animals)if(a.sheep)push(`Sheep:${a.id}:${runsRulesVersion(world,267)?a.type+':'+a.health+':':''}${JSON.stringify(a.sheep)}`);
  for(const p of world.persons)for(const b of Object.values(p.beliefs))if(b.sheep)push(`SheepMemory:${p.id}:${JSON.stringify(b)}`);
  // Rules 266: remembered claims and builder shares affect what a person chooses to collect. Worlds of rules 257 to 265 never hashed them, so they hash as they did.
  if (runsSeenBuilders(world)) for (const p of world.persons) for (const b of Object.values(p.beliefs)) if (b.ops?.held !== undefined || b.ops?.seenBuilders !== undefined) push(`BenchMemory:${p.id}:${b.id}:${JSON.stringify(b.ops.held)}:${JSON.stringify(b.ops.seenBuilders)}`);
  // A wolf that was driven off keeps clear of one person for a while, which changes who it hunts next: that is part of
  // what the world is. Absent on every wolf that was never driven off, so an older world hashes exactly as it did.
  for (const a of world.animals) push(`A${a.id}:${r4(a.x)},${r4(a.y)},${a.state}${a.wary === undefined ? '' : `,w${a.wary},${a.waryOf ?? 0}`}${a.type === 'wolf' && a.health < 100 ? `,h${a.health}` : ''}`);
  for (const t of world.tools) if(t.loan?.home) push('LoanHome'+t.id+':'+t.loan.home+':'+t.loan.lender+':'+t.loan.due);
  // rules 294 (mending.ts): the mark, the custody and the owner's memory; absent before 294, so an older world hashes as it did
  for (const t of world.tools) if (t.mended || t.mending) push('Mend'+t.id+':'+JSON.stringify(t.mended ?? null)+':'+JSON.stringify(t.mending ?? null)+':'+(t.mending && t.loan ? t.loan.lender+','+t.loan.due : ''));
  for (const p of world.persons) for (const [id,r] of Object.entries(p.relations)) if(r.mend) push('MendMemory'+p.id+':'+id+':'+JSON.stringify(r.mend));
  // rules 295 (mending.ts): the remembered sight of somebody at craft work; absent before 295, so an older world hashes as it did
  for (const p of world.persons) for (const [id,r] of Object.entries(p.relations)) if(r.craftSeen) push('CraftSeen'+p.id+':'+id+':'+r.craftSeen.at+':'+r.craftSeen.work);
  // rules 296 (chore_handover.ts): who keeps a household's animals, and an elder's memory of a refusal; absent before 296, so an older world hashes as it did
  for (const hh of world.households) if (hh.chore) push('Chore'+hh.id+':'+JSON.stringify(hh.chore));
  // rules 298 (culling.ts): the cull meat a person carries; absent before 298 (the reason on a culled body and the remembered age are in the carcass and memory lines)
  for (const p of world.persons) if (p.culled) push('Culled'+p.id+':'+p.culled.n+':'+p.culled.at);
  for (const p of world.persons) for (const [id,r] of Object.entries(p.relations)) if(r.choreAsk) push('ChoreAsk'+p.id+':'+id+':'+r.choreAsk.at+':'+r.choreAsk.why);
  for (const p of world.persons) for (const [id,r] of Object.entries(p.relations)) if(r.lateTool) push('LateTool'+p.id+':'+id+':'+r.lateTool.at+':'+r.lateTool.kind);
  // rules 313 (make_up.ts): the mender's own note of a mend that failed; absent until one fails at 313, so an older world hashes as it did
  for (const p of world.persons) for (const [id,r] of Object.entries(p.relations)) if(r.failedMend) push('FailedMend'+p.id+':'+id+':'+r.failedMend.at);
  // rules 314 (social_gravity.ts): a recent kindness between two people; absent until one is noted, so an older world hashes as it did
  for (const p of world.persons) for (const [id,r] of Object.entries(p.relations)) if(r.favorWarmth) push('FavorWarmth'+p.id+':'+id+':'+r.favorWarmth.until+':'+r.favorWarmth.strength);
  for (const p of world.persons) if (p.wellbeing) push('Wellbeing'+p.id+JSON.stringify([p.wellbeing,p.mood,
    Object.entries(p.cooldowns).filter(([k])=>k.startsWith('lift:'))]));
  for (const t of world.tools) if(t.wornOnce||t.freshlyMended)push('Worn'+t.id+':'+Number(!!t.wornOnce)+':'+Number(!!t.freshlyMended));
  // rules 327 (rules_327.ts): learned preferences; absent below 327, so an older world hashes as it did
  for (const p of world.persons) if (p.taste) push('Taste'+p.id+JSON.stringify(p.taste));
  for (const p of world.persons) if (p.felt) push('Felt' + p.id + JSON.stringify(p.felt)); // lab experiment (own_making.ts)
  if (world.feltPool) push('FeltPool' + JSON.stringify(world.feltPool));
  for (const p of world.persons) if (p.making) push('Making' + p.id + JSON.stringify(p.making)); // lab experiment (own_making.ts)
  // rules 328 (rules_328.ts): emotional memories; absent below 328
  for (const p of world.persons) if (p.memories) push('Memories'+p.id+JSON.stringify(p.memories));
  // rules 329 (rules_329.ts): anticipation; absent below 329
  for (const p of world.persons) if (p.looking) push('Looking'+p.id+JSON.stringify(p.looking));
  for (const p of world.persons) if (p.goal?.fulfilment) push('Fulfilment'+p.id+JSON.stringify(p.goal.fulfilment));
  if (runsRulesVersion(world, TOOL_PRIDE_FROM)) {
    for (const p of world.persons) if (p.workmanship) push('Pride'+p.id+JSON.stringify([p.workmanship,p.mood]));
    for (const t of world.tools) push('Maker'+t.id+':'+t.maker+':'+Number(!!t.prideWitnessed));
  }
  for (const t of world.tools) push(`W${t.id}:${t.kind},${t.tier},${r4(t.wear)},${t.holder},${t.ownerHh},${t.loan ? t.loan.borrower : 0}`);
  for (const c of world.carts) push(`K${c.id}:${r4(c.x)},${r4(c.y)},${c.puller},${r4(c.wear)},${JSON.stringify(c.load)}`);
  for (const b of world.buildings) {
    const o = b.ops;
    if (o) push(`F${b.id}:${o.job ? `${o.job.recipe},${o.job.phase},${r4(o.job.progress)},${o.job.burnLeft},${JSON.stringify(o.job.held)}` : '-'}|${o.batches}|${JSON.stringify(o.earmarks)}|${JSON.stringify(o.shares)}`);
  }
  for (const m of world.meals) push(`M${m.id}:${m.status},${m.servings},${m.reserved},${m.arrived.length},${m.ate.length}`);
  // The generation of rules a world runs is part of what world it IS: two worlds alike in every other way but running
  // different rules are not the same world. A world with no rules version adds nothing here, so every legacy and authored
  // world hashes exactly as it did before versioning existed (the golden fingerprints hold that).
  if (world.settings.rulesVersion !== undefined) push(`V${world.settings.rulesVersion}`);
  if (hasLayoutClaims(world)) for (const p of world.persons) if (p.activity?.kind==='plan_site' || p.suspended?.kind==='plan_site') push(`LY${p.id}:${layoutFingerprint(p)}`);
  if (world.settings.dynamics === 'rich') {
    for (const p of world.persons) if (p.alive) push(`D${p.id}:${p.mood ? r4(p.mood.level) + ',' + p.mood.thoughts.length : '-'}`);
    for (const p of world.persons) {
      if (p.goal?.companyHope) push('CompanyHope'+p.id+':'+JSON.stringify(p.goal.companyHope));
      for (const [id,r] of Object.entries(p.relations)) if (r.company) push('Company'+p.id+':'+id+':'+JSON.stringify(r.company));
      for (const [id,r] of Object.entries(p.relations)) if (r.childhood) push('Childhood'+p.id+':'+id+':'+JSON.stringify(r.childhood));
      for (const [id,r] of Object.entries(p.relations)) if (r.courted || r.courtRefused) push('Courted'+p.id+':'+id+':'+JSON.stringify([r.courted, r.courtRefused])); // rules 260 (courting.ts)
      if (p.shown) push('Shown'+p.id+':'+p.shown.join(','));
      for (const i of p.intentions) if (i.shelterChecked !== undefined) push('NightExperience'+p.id+':'+i.id+':'+i.shelterChecked+':'+i.sheltered);
    }
    // a plan's bearing on the world is its kind, its state and the step it is pressing for - not the words it is written in
    for (const c of world.crews ?? []) push(`W${c.id}:${c.members.join('.')}`);
    for (const t of world.traditions ?? []) push(`V${t.id}:${t.kind},${t.status},${t.held},${t.skipped}`);
    for (const o of world.occasions ?? []) if (o.status !== 'done') push(`G${o.id}:${o.kind},${o.status},${o.attended.length}`);
    for (const p of world.persons) {
      const pay = p.payoff ?? {};
      const ks = Object.keys(pay) as (keyof typeof pay)[];
      if (p.alive && ks.length) push(`Y${p.id}:${ks.map((k) => `${k},${pay[k]!.n},${pay[k]!.r}`).join(';')}`);
      for(const k of ks)if(pay[k]?.sources)push('SourceExperience'+p.id+':'+k+JSON.stringify(pay[k]!.sources));
      for(const a of [p.activity,p.suspended])if(a?.data.sourcePayRecorded)push('SourcePayRecorded'+p.id+':'+a.id);
      for(const [id,f] of Object.entries(p.failures))if(f.route)push('RouteExperience'+p.id+':'+id+JSON.stringify(f));
      for(const a of [p.activity,p.suspended])if(a?.data.routeAttempt)push('RouteAttempt'+p.id+':'+a.id+JSON.stringify(a.data.routeAttempt)+':'+!!a.data.routeArrivalRecorded);
    }
    // the trade somebody has settled on bears on what they choose, so it is in the fingerprint like a plan or an estimate
    for (const p of world.persons) if (p.alive && p.trade) push(`T${p.id}:${p.trade.key},${p.trade.since}`);
    for (const p of world.persons) if (p.occupation) push('Occupation'+p.id+JSON.stringify(p.occupation));
    if (world.roads) {
      let n = 0;
      for (let i = 0; i < world.roads.length; i++) n += world.roads[i];
      if (n) push(`R${n}`);
    }
    for (const p of world.persons) if (p.alive && p.crowd) push(`Q${p.id}:${p.crowd}`);
    // where spare time was last spent (version 27; a world below it never has one, so it adds nothing there)
    for (const p of world.persons) if (p.alive && p.leisure) push(`U${p.id}:${leisureFingerprint(p)}`);
    for (const p of world.persons) if (p.alive && (p.goal || p.injury)) push(`L${p.id}:${p.goal ? p.goal.kind + ',' + p.goal.done : '-'}|${p.injury ? p.injury.kind + ',' + p.injury.until : '-'}`);
    for (const p of world.persons) if (p.alive && p.apprentice) push(`A${p.id}:${p.apprentice.master},${p.apprentice.key}`);
    for (const p of world.persons) if (p.alive && p.illness) push(`I${p.id}:${p.illness.since},${r4(p.illness.severity)},${p.illness.rested}`);
    for (const p of world.persons) if (p.alive && p.heard && p.heard.length) push(`H${p.id}:${p.heard.length},${p.heard.map((r) => r.about + r.hops).reduce((a, b) => a + b, 0)}`);
    for (const p of world.persons) if (p.alive && p.intentions.length) push(`N${p.id}:${p.intentions.map((i) => `${i.kind},${i.status},${i.stepKey ?? '-'},${i.setAside}`).join(';')}`);
    // What one person still owes another, and how much of it has really been handed over (Stage D1). The coarse count in the shared
    // part of the fingerprint (`p.commitments.length`) cannot tell an undelivered promise from a kept one, and that difference is
    // exactly what a save has to carry. Authored worlds are untouched: this is inside the rich branch.
    for (const p of world.persons) {
      if (!p.alive) continue;
      const live = p.commitments.filter((c) => c.status === 'active');
      if (live.length) push(`O${p.id}:${live.map((c) => `${c.kind},${c.to},${c.item ?? '-'},${c.amount},${c.delivered ?? 0},${r4(c.contrib ?? 0)}`).join(';')}`);
    }
    // a request outstanding for someone's own project: who asked whom for what, and where it has got to
    for (const r of world.requests) if (r.planId && (r.status === 'pending' || r.status === 'promised')) push(`J${r.id}:${r.from},${r.to},${r.item ?? '-'},${r.amount},${r.status},${r.planId}`);
    for (const p of world.persons) if (p.thanksOwed) push('ThanksOwed' + p.id + ':' + JSON.stringify(p.thanksOwed)); // rules 260 (praise.ts)
    for (const p of world.persons) if (p.lasting) push('LastingName' + p.id + ':' + JSON.stringify(p.lasting)); // rules 366 (lasting_name.ts)
    for (const b of world.buildings) if (b.thanksDue !== undefined) push('ThanksDue' + b.id + ':' + b.thanksDue);
    for (const h of world.households) if (h.arrived !== undefined || h.welcomed) push('Arrived' + h.id + ':' + JSON.stringify([h.arrived, h.welcomed])); // rules 260 (welcome.ts)
    for (const p of world.persons) if (p.lyingIn !== undefined || p.attended !== undefined || p.namedAfter !== undefined || p.birthAsked !== undefined) push('Hearth' + p.id + ':' + JSON.stringify([p.lyingIn, p.attended, p.namedAfter, p.birthAsked])); // rules 261 (birth_help.ts, naming.ts)
    for (const o of world.occasions ?? []) if (o.naming || o.named) push('Naming' + o.id + ':' + JSON.stringify([o.naming, o.named])); // rules 261 (naming.ts)
    for (const b of world.buildings) if (b.sung !== undefined) push('Sung' + b.id + ':' + b.sung); // rules 262 (song.ts)
    for (const o of world.occasions ?? []) if (o.dance) push('Dance' + o.id + ':' + JSON.stringify(o.dance)); // rules 262 (dance.ts)
    for (const p of world.persons) {
      if (p.reunion) push('Reunion' + p.id + ':' + JSON.stringify(p.reunion)); // rules 262 (reunion.ts)
      for (const a of [p.activity, p.suspended]) if (a && (a.data.dance || a.data.reunion)) push('CompanyScene' + p.id + ':' + a.id + ':' + JSON.stringify([a.data.dance, a.data.reunion])); // rules 262 (dance.ts, reunion.ts)
    }
    for (const h of world.households) if (h.settled !== undefined) push('Settled' + h.id + ':' + h.settled); // rules 263 (settle_child.ts)
    for (const o of world.occasions ?? []) if (o.comingOfAge) push('ComingOfAge' + o.id + ':' + JSON.stringify(o.comingOfAge)); // rules 263 (coming_of_age.ts)
    for (const p of world.persons) {
      if (p.lifeEvent?.of !== undefined) push('KinLost' + p.id + ':' + p.lifeEvent.of); // rules 263 (lifechanges.ts onKinLost)
      for (const a of [p.activity, p.suspended]) if (a && (a.data.grief || a.data.settle)) push('KinScene' + p.id + ':' + a.id + ':' + JSON.stringify([a.data.grief, a.data.settle])); // rules 263 (grief_sit.ts, settle_child.ts)
    }
    // rules 264 (standing_up.ts, fetch_home.ts): the scenes of bundle E carried in an activity's data; a project's `spoke` (speak_for.ts) is in the civic projects' own line below
    for (const p of world.persons) {
      for (const a of [p.activity, p.suspended]) if (a && (a.data.side || a.data.sided || a.data.fetch || a.data.fetchWith || a.data.fetchedBy)) push('TogetherScene' + p.id + ':' + a.id + ':' + JSON.stringify([a.data.side, a.data.sided, a.data.fetch, a.data.fetchWith, a.data.fetchedBy]));
    }
    push(`Z${world.hardship ? world.hardship.until : 0}`);
  }
  if (world.townships) {
    push('Civic' + JSON.stringify(world.townships) + JSON.stringify(world.civicProjects ?? []));
    for (const hh of world.households) push(`Member${hh.id}:${hh.townshipId}`);
    for (const p of world.persons) if (p.civicOutcomes) push(`CivicMemory${p.id}:${JSON.stringify(p.civicOutcomes)}`);
  }
  for (const p of world.persons) if (p.gatheringAdvice) push('GatheringAdvice'+p.id+':'+JSON.stringify(p.gatheringAdvice));
  for (const p of world.persons) if (p.knownGatherings) push('KnownGatherings'+p.id+':'+JSON.stringify(p.knownGatherings)); // rules 324 (gathering_knowledge.ts)
  for (const p of world.persons) if (p.lodging) push('Lodging'+p.id+':'+JSON.stringify(p.lodging));
  for (const p of world.persons) if (p.foodLoan) push('FoodLoan'+p.id+':'+JSON.stringify(p.foodLoan));
  for (const p of world.persons) if (p.missing || p.missingPast || p.homeUse) push('Missing'+p.id+':'+JSON.stringify([p.missing,p.missingPast,p.homeUse])); // rules 360 (found_missing.ts)
  for (const p of world.persons) if (p.kindness) push('Kindness'+p.id+':'+JSON.stringify(p.kindness));
  for (const p of world.persons) if (p.heard?.some(r => r.relationshipApplied)) push(`CountedStories${p.id}:${JSON.stringify(p.heard)}`);
  if (world.birthCount !== undefined) push(`Births${world.birthCount}`);
  for (const p of world.persons) {
    for (const id of p.children) {
      const account = p.relations[id]?.birth;
      if (account) push('BirthKnowledge' + p.id + ':' + id + ':' + JSON.stringify(account));
    }
    if (p.heard?.some(r => r.birth)) push('BirthStories' + p.id + ':' + JSON.stringify(p.heard));
    for (const [id,r] of Object.entries(p.relations)) if (r.deathKnown) push(`DeathKnowledge${p.id}:${id}:${JSON.stringify(r.deathKnown)}`);
    if(p.heard?.some(r=>r.death)) push(`DeathStories${p.id}:${JSON.stringify(p.heard)}`);
  }
  for (const g of world.graves) if(g.death) push(`GraveIdentity${g.id}:${JSON.stringify(g.death)}`);
  for(const p of world.persons)for(const c of p.commitments){if(c.delay)push(`PromiseDelay${p.id}:${c.id}:${JSON.stringify(c.delay)}`);if(c.attempt)push(`PromiseAttempt${p.id}:${c.id}:${JSON.stringify(c.attempt)}`);if(c.targetEvidence)push(`PromiseTarget${p.id}:${c.id}:${JSON.stringify(c.targetEvidence)}`);}
  for(const p of world.persons)if(p.exchanges||p.discussions||p.tales)
    push('Conversations'+p.id+JSON.stringify([p.exchanges,p.discussions,p.tales]));
  for(const c of world.conversations)if(c.thread)push('Thread'+c.id+JSON.stringify(c.thread));
  for (const p of world.persons) if (p.socialMemory) push(`SocialMemory${p.id}:${JSON.stringify(p.socialMemory)}`);
  for(const r of world.requests)if(r.helperReceipt)push(`HelperReceipt${r.id}:${JSON.stringify(r.helperReceipt)}`);
  for(const r of world.requests)if(r.helperWork)push(`HelperWork${r.id}:${JSON.stringify(r.helperWork)}`);
  for (const p of world.persons) if (p.heardDemand) push(`HeardDemand${p.id}:${JSON.stringify(p.heardDemand)}`);
  for (const p of world.persons) if (p.customers) push(`Customers${p.id}:${JSON.stringify(p.customers)}`);
  for (const p of world.persons) if (p.background) push(`Background${p.id}:${JSON.stringify(p.background)}`);
  if (world.economicObservations) push('EconomicObservations' + JSON.stringify(world.economicObservations));
  for (const h of world.households) if (h.relocations) push('Relocations' + h.id + JSON.stringify(h.relocations));
  for(const p of world.persons)if(p.sharedSupper)push('SharedSupper'+p.id+JSON.stringify(p.sharedSupper));
  for (const h of world.households) if (h.unfinished) push('Unfinished' + h.id + JSON.stringify(h.unfinished));
  for (const h of world.households) if (h.reserveLaid) push('ReserveLaid' + h.id + JSON.stringify(h.reserveLaid));
  for (const p of world.persons) if (p.winterPractice) push('WinterPractice' + p.id + JSON.stringify(p.winterPractice));
  for (const p of world.persons) {
    if (p.taskExperience) push('TaskExperience' + p.id + JSON.stringify(p.taskExperience));
    for (const a of [p.activity,p.suspended]) if (a?.data.taskAttempt)
      push('TaskAttempt' + a.id + JSON.stringify([a.data.taskAttempt,a.data.taskPlace]));
  }
  for (const p of world.persons) if (p.dailyRoutines) push('DailyRoutines' + p.id + JSON.stringify(p.dailyRoutines));
  for (const p of world.persons) for (const a of [p.activity,p.suspended]) if(a?.data.dailyRoutine) push('RoutineActivity'+p.id+':'+a.id+JSON.stringify(a.data.dailyRoutine));
  if (runsRulesVersion(world, 266)) for (const p of world.persons) for (const a of [p.activity, p.suspended]) {
    if (a?.data.inputWorkshop) push('WorkshopErrand'+p.id+':'+a.id+':'+a.data.inputWorkshop+':'+a.data.inputRecipe);
  }
  for (const p of world.persons) for (const a of [p.activity,p.suspended]) if(a?.data.workScope) push('WorkScope'+p.id+':'+a.id+JSON.stringify(a.data.workScope));
  for (const p of world.persons) if (p.winterMeals) push('WinterMeals' + p.id + JSON.stringify(p.winterMeals));
  for (const p of world.persons) if (p.hauling) push('Hauling' + p.id + JSON.stringify(p.hauling));
  for (const p of world.persons) for (const i of p.intentions) if (i.project) push('Project' + i.id + JSON.stringify(i.project));
  for (const p of world.persons) {
    for (const i of p.intentions) if(i.journey)push('Journey'+i.id+JSON.stringify(i.journey));
    for (const a of [p.activity,p.suspended]) if(a?.data.journeyId||a?.data.journeyRecorded)push('JourneyActivity'+a.id+':'+a.data.journeyId+':'+a.data.journeyRecorded);
  }
  for (const p of world.persons) for (const i of p.intentions) if (i.succeeding) push('Succeeding' + i.id + JSON.stringify(i.succeeding));
  for(const p of world.persons){for(const i of p.intentions)if(i.handoverId!==undefined)push('HandoverPlan'+i.id+':'+i.handoverId);for(const [id,r] of Object.entries(p.relations))if(r.handovers)push('Handovers'+p.id+':'+id+JSON.stringify(r.handovers));}
  for(const p of world.persons)if(p.careJourney)push('CareJourney'+p.id+JSON.stringify(p.careJourney));
  for(const p of world.persons)for(const a of [p.activity,p.suspended])if(a?.data.watchedTicks!==undefined)push('WatchedTicks'+p.id+':'+a.id+':'+a.data.watchedTicks);
  for(const m of world.meals)if(m.breakfast)push('Breakfast'+m.id);
  for(const m of world.meals)if(m.supperContact)push('SupperContact'+m.id+JSON.stringify(m.supperContact));
  for(const m of world.meals)if(m.tableOwnerHh!==undefined)push('MealOwner'+m.id+':'+m.tableOwnerHh);
  for(const m of world.meals)if(m.heard)push('MealKnowledge'+m.id+JSON.stringify(m.heard)+':'+m.replacesMealId+':'+m.replacementId);
  for(const p of world.persons)for(const [id,r] of Object.entries(p.relations))if(r.meeting)push('MeetingExperience'+p.id+':'+id+JSON.stringify(r.meeting));
  for(const p of world.persons)for(const [id,r] of Object.entries(p.relations))if(r.workHeard||r.workTold)push('UndertakingKnowledge'+p.id+':'+id+JSON.stringify([r.workHeard,r.workTold]));
  for(const p of world.persons)if(p.civicAlignment)push('CivicAlignment'+p.id+JSON.stringify(p.civicAlignment));
  if(world.exchangeReceipts)push('ExchangeReceipts'+JSON.stringify(world.exchangeReceipts));
  for (const p of world.persons) { if(p.tradeLeads)push('TradeLeads'+p.id+JSON.stringify(p.tradeLeads));if(p.exchangeJourneys)push('ExchangeJourneys'+p.id+JSON.stringify(p.exchangeJourneys)); }
  for (const p of world.persons) if (p.relocationHardship !== undefined) push('RelocationPressure' + p.id + ':' + p.relocationHardship);
  for (const p of world.persons) if (p.leavingHome) push('LeavingHome' + p.id + ':' + JSON.stringify(p.leavingHome)); // rules 359 (leaving_home.ts)
  for(const p of world.persons)if(p.techniques)push(`Techniques${p.id}:${JSON.stringify(p.techniques)}`);
  for(const p of world.persons)if(p.trials)push(`Trials${p.id}:${JSON.stringify(p.trials)}`);
  for(const c of world.conversations)if(c.lesson)push(`Lesson${c.id}:${JSON.stringify(c.lesson)}`);
  for (const c of world.conversations) if (c.mealTalk) push('MealTalk' + c.id + ':' + JSON.stringify(c.mealTalk));
  for (const c of world.conversations) if (c.data.returnHelpAt !== undefined)
    push('ReturnOffer' + c.id + ':' + JSON.stringify([c.data.returnHelpAt, c.data.items]));
  for (const p of world.persons) {
    for (const [id, r] of Object.entries(p.relations)) if (r.receivedHelp)
      push('ReceivedHelp' + p.id + ':' + id + ':' + JSON.stringify(r.receivedHelp));
    for (const a of [p.activity, p.suspended]) if (a?.data.conv?.returnHelpAt !== undefined)
      push('OfferJourney' + a.id + ':' + JSON.stringify(a.data.conv));
  }
  for(const c of world.conversations)if(c.childhood)push(`ChildTime${c.id}:${JSON.stringify(c.childhood)}`);
  if (world.inhabitants) for (const k of Object.keys(world.inhabitants).sort((a, b) => Number(a) - Number(b))) push(`E${k}:${JSON.stringify(world.inhabitants[Number(k)])}`);
  push(JSON.stringify(world.ledger.created) + JSON.stringify(world.ledger.consumed) + JSON.stringify(world.ledger.spoiled));
  // 'partial' is an answered ask that brought something: counted with 'fulfilled' here, so this number means what it always meant
  push(`Q${world.requests.length},${world.requests.filter((r) => r.status === 'fulfilled' || r.status === 'partial').length}|H${world.households.length}`);
  return h.toString(16).padStart(8, '0');
}

const NEED_KEYS_STR = ['hunger', 'thirst', 'energy', 'warmth', 'safety', 'social'];

export function runTicks(world: World, n: number): void {
  for (let i = 0; i < n; i++) stepWorld(world);
}
