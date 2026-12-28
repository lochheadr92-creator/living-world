import { markFailure } from './failure_lessons';
import { noteHomeUse } from './found_missing';
import { childMayGo, hasChildBreakfast } from './child_breakfast';
import { breakfastOption, breakfastStore, hasBreakfast } from './breakfast';
import { FARM_FOODS } from './constants';
import {hasBrewing,layMealDrinks,sipMealDrink} from './brewing';
import { nutritionOf } from './bread_feeds';
import { LARDER_FETCH_WEIGHT, hasMealLarder, mealWindowOpen } from './company';
import {takeNutrition} from './nourishment';
import { supperWeight, supperContact, noteSupperPortion, finishSupperPractice } from './household_practices';
import {hasMealLeftovers} from './meal_leftovers';
import {hasMeetingKnowledge,hearInvitation,hearReply,personalMeal,endMeetingKnowledge,updateMeetingKnowledge,canForgetMeeting,atMeeting,receiveMeetingCancellation,acknowledgeMeetingCancellation} from './meeting_knowledge';
import { MEAL_JOIN, mealJoinEase, seatAtStartingMeal, startingMeal } from './social_gravity';
import { faceToward, newActivity, registerHandler, standSpotFor } from './activities';
import { hallNewsPhase, standableMealSpot } from './hall_repair';
import { hasReviewFix } from './review_fixes';
import { isRich, think } from './mood';
import { expose } from './illness';
import type { WorkResult } from './activities';
import { DAY, NUTRITION, workRules } from './constants';
import { dropNear } from './buildings';
import { consume, foodUnits, pickFood, transfer } from './economy';
import { dayFraction } from './environment';
import { addEvent, addFx, addLog, say as speak } from './events';
import { pickNews, tellBelief } from './news';
import { noteContact, observeOffer } from './transmission';
import type { Ctx } from './optutil';
import { Scorer, addBlocked, addOption, beliefsByKind, eta, pen, spotNear, traitMods } from './optutil';
import { personById } from './registry';
import { adjustRel } from './relations';
import { hashUnit } from './rng';
import type { Activity, FoodKind, Items, ItemKind, Meal, Person, World } from './types';
import { SOCIABLE, isReserved } from './people';

import { hyp } from './util';
import { MEAL_DANGER_RANGE, callsOffMeal } from './meal_danger';
import { availableStoreFood, holdMealFood, releaseClaimsAbout, spendStoreClaim } from './rules_320';
import { STORE_INTEGRITY_FROM, runsRulesVersion } from './rulesversion';
/**
 * Shared meals, as one interaction from start to finish:
 *   invitation (a real conversation) → acceptance (a servings reservation) → travel to a physical place → the host sets out
 *   food that actually exists (it leaves their pack for the table) → people eat it, a serving each, one unit at a time → the
 *   meal ends in a named way. Every other ending (no food, nobody came, danger, an urgent need, the place lost) is recorded
 *   with its reason, and an invitation that fails is not repeated for a long time.
 */
export const MEAL_LEAD = 520;
export const HOST_COOLDOWN_DONE = DAY;
export const HOST_COOLDOWN_FAILED = Math.round(DAY * 1.5);
export const INVITE_COOLDOWN = Math.round(DAY * 0.9);
const MAX_GUESTS = 4;

const bubble = (world: World, p: Person, text: string, kind: 'say' | 'ask' | 'happy' = 'say', ticks = 54): void => speak(world, p, text, kind, ticks);

// ───────────────────────── lookups ─────────────────────────
/** The meal this person is hosting or has accepted an invitation to (still to happen or under way). */
export function mealOf(world: World, p: Person): Meal | null {
  for (const m of world.meals) {
    if(hasMeetingKnowledge(world)){const known=personalMeal(m,p);if(known&&known.status!=='done'&&known.status!=='cancelled')return known;continue;}
    if (m.status === 'done' || m.status === 'cancelled') continue;
    if (m.host === p.id || m.accepted.includes(p.id)) return m;
  }
  return null;
}

export function previousMealOf(world: World, p: Person): Meal | null {
  for (let i = world.meals.length - 1; i >= 0; i--) {
    const m = world.meals[i];
    if(hasMeetingKnowledge(world)){const known=personalMeal(m,p);if(known&&(known.status==='done'||known.status==='cancelled'))return known;continue;}
    if ((m.status === 'done' || m.status === 'cancelled') && (m.host === p.id || m.invited.includes(p.id))) return m;
  }
  return null;
}

/** Servings of the host's own food spoken for by a meal they have called: not theirs to give away meanwhile. */
export function mealReserved(world: World, p: Person): number {
  let n = 0;
  if(hasMeetingKnowledge(world)){for(const m of world.meals){const k=m.heard?.[p.id];if(!m.breakfast&&m.host===p.id&&k&&!k.ended&&!k.sawTable)n+=k.accepted.length+1;}return n;}
  for (const m of world.meals) if (!m.breakfast && m.host === p.id && (m.status === 'inviting') && foodUnits(m.table) === 0) n += m.reserved + 1;
  return n;
}

function tableUnits(m: Meal): number {
  return foodUnits(m.table);
}

// ───────────────────────── where ─────────────────────────
interface Place {
  id: number;
  name: string;
  x: number;
  y: number;
  hall: boolean;
}

/** A place for people to gather: the hall if one is known, otherwise the host's own home door or a lit fire. */
function placeFor(ctx: Ctx): Place | null {
  const { p } = ctx;
  let best: { pl: Place; score: number } | null = null;
  for (const b of beliefsByKind(p, ['building'])) {
    if (b.btype === 'hall' && (b.cond ?? 100) > 15) {
      const d = hyp(b.x - p.x, b.y - p.y);
      const score = 20 - d * 0.2;
      if (!best || score > best.score) best = { pl: { id: b.id, name: 'the communal hall', x: b.x, y: b.y + 2.4, hall: true }, score };
    } else if (b.btype === 'fire' && (b.fuel ?? 0) - (ctx.world.tick - b.seen) > 300) {
      const d = hyp(b.x - p.x, b.y - p.y);
      const score = 6 - d * 0.2;
      if (!best || score > best.score) best = { pl: { id: b.id, name: 'the fire', x: b.x + 0.5, y: b.y + 1.6, hall: false }, score };
    }
  }
  return best ? best.pl : null;
}

// ───────────────────────── deciding to host ─────────────────────────
/** Rules 200 (company.ts, part larder): the food this person believes their own home store holds; 0 before 200. */
function larderFood(ctx: Ctx): number {
  if (!hasMealLarder(ctx.world) || !ctx.home) return 0;
  const b = ctx.p.beliefs[ctx.home.id];
  return b ? foodUnits(b.items ?? {}) : 0;
}

function spareFood(ctx: Ctx): number {
  const { p } = ctx;
  const keep = 2 + ctx.dependents.length * 2;
  return Math.max(0, foodUnits(p.inv) + larderFood(ctx) - keep);
}

function hostingWindow(ctx: Ctx): boolean {
  const f = dayFraction(ctx.world.tick); // the same clock everyone else sleeps and works by
  return mealWindowOpen(ctx.world, f); // 0.50 to 0.68: an invitation made in the afternoon puts the meal (MEAL_LEAD later) at dusk; rules 200 (company.ts) opens it at 0.35
}

export function mealOptions(ctx: Ctx): void {
  const { world, p } = ctx;
  if (!workRules(world.settings.scene)) return;
  if (ctx.stage === 'child') {
    if (!hasChildBreakfast(world)) return;
    const breakfast = mealOf(world, p);
    if (childMayGo(ctx, breakfast)) guestOptions(ctx, breakfast); // rules 364
    return;
  }
  const mine = mealOf(world, p);
  if (mine) {
    // a meal already called is kept unless something truly pressing has come up
    if (ctx.criticals.length === 0 && ctx.drives.thirst < 70 && ctx.drives.energy < 60) {
      if (mine.host === p.id) hostOptions(ctx, mine);
      else guestOptions(ctx, mine);
    }
    return;
  }
  const joining = startingMeal(ctx);
  if (joining) {
    const sc = new Scorer().add('a meal already starting with someone I know', MEAL_JOIN);
    const here = hyp(p.x - joining.x, p.y - joining.y) <= 4;
    addOption(ctx, {
      kind: 'attend_meal',
      label: `Join the meal already starting at ${joining.placeName}`,
      goal: 'to sit down with them',
      need: 'social',
      util: sc.total,
      parts: sc.parts,
      eta: eta(ctx, joining.x, joining.y) + 40,
      key: `attend_meal:${joining.id}:join`,
      targetId: joining.placeId,
      tag: 'meal',
      make: () => {
        if (!seatAtStartingMeal(world, p, joining)) return null;
        return newActivity(world, p, {
          kind: 'attend_meal',
          label: `Joining the meal at ${joining.placeName}`,
          goal: 'to sit down with them',
          need: 'social',
          targetId: joining.placeId,
          targetType: 'building',
          tx: joining.x,
          ty: joining.y,
          spotX: here ? p.x : joining.x,
          spotY: here ? p.y : joining.y,
          here,
          utility: sc.total,
          minCommit: 240,
          maxTicks: 1500,
          data: { mealId: joining.id, sticky: true },
        });
      },
    });
  }
  breakfastOption(ctx);
  if (ctx.drives.hunger > 24 || ctx.drives.thirst > 24 || ctx.drives.energy > 40) return;
  replacementOptions(ctx);
  // an invitation to extend: only to friends or housemates, and only with food actually in hand
  if ((p.cooldowns.hostMeal ?? 0) > world.tick) return;
  if (!hostingWindow(ctx)) return;
  const spare = spareFood(ctx);
  if (spare < 3) return;
  const place = placeFor(ctx);
  if (!place) {
    addBlocked(ctx, 'socialize', 'Invite people to a meal', 0, 'knows of no hall or fire to gather at', 'meal');
    return;
  }
  const tm = traitMods(p);
  let best: { q: Person; s: number } | null = null;
  for (const s of ctx.seenPersons) {
    if (s.asleep || s.busyTalking || s.child) continue;
    const q = personById(world, s.id);
    if (!q || !q.alive) continue;
    if (!hasMeetingKnowledge(world)&&mealOf(world, q)) continue;
    if ((p.cooldowns['invite' + q.id] ?? 0) > world.tick) continue;
    const rel = p.relations[q.id];
    const aff = rel?.affinity ?? 0;
    if (aff < 6 && q.hhId !== p.hhId) continue;
    if (rel && rel.avoidUntil > world.tick) continue;
    const d = hyp(s.x - p.x, s.y - p.y);
    if (d > 14) continue;
    const score = aff * 0.1 + (s.hungry ? 3 : 0) - d * 0.15;
    if (!best || score > best.s) best = { q, s: score };
  }
  if (!best) return;
  const q = best.q;
  const sc = new Scorer()
    .add('food to share and good company to share it with', (7 + 14 * (p.traits.sociability * 0.6 + p.traits.generosity * 0.4)) * tm.social)
    .add('walking', -pen(hyp(q.x - p.x, q.y - p.y) * 6));
  if (place.hall) sc.add('a hall to eat in', 3);
  if(hasMeetingKnowledge(world)&&p.relations[q.id]?.meeting?.outcome==='ate')sc.add('I remember sharing food with them',2);
  const practice=supperWeight(world,p);if(practice)sc.add('the learned practice of sharing supper',practice);
  if (sc.total < 7) return;
  const s = ctx.seenPersons.find((x) => x.id === q.id)!;
  const e = (hyp(s.x - p.x, s.y - p.y) * 1.18) / Math.max(0.03, ctx.speed);
  addOption(ctx, {
    kind: 'socialize',
    label: `Invite ${q.name} to eat together at ${place.name}`,
    goal: 'to share a meal',
    need: 'social',
    util: sc.total,
    parts: sc.parts,
    eta: e + 70,
    key: `socialize:${q.id}:invite`,
    targetId: q.id,
    tag: 'meal',
    make: () => {
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      const dist = hyp(dx, dy) || 1;
      return newActivity(world, p, {
        kind: 'socialize',
        label: `Inviting ${q.name} to a meal`,
        goal: 'to share a meal',
        need: 'social',
        targetId: q.id,
        targetType: 'person',
        tx: s.x,
        ty: s.y,
        spotX: s.x + (dx / dist) * 1.35,
        spotY: s.y + (dy / dist) * 1.35,
        utility: sc.total,
        minCommit: 40,
        maxTicks: 420,
        data: { purpose: 'invite', conv: { mealPlan: { placeId: place.id, placeName: place.name, x: place.x, y: place.y } } },
      });
    },
  });
}

function hostOptions(ctx: Ctx, m: Meal): void {
  const { world, p } = ctx;
  const tooLate = world.tick > m.at + 700;
  if (tooLate) return;
  // keep inviting while there is room at the table
  if (!m.breakfast && m.status === 'inviting' && m.invited.length < MAX_GUESTS && m.accepted.length + 1 < Math.min(MAX_GUESTS + 1, foodUnits(p.inv) + larderFood(ctx)) && world.tick < m.at - 240) {
    for (const s of ctx.seenPersons) {
      if (s.asleep || s.busyTalking || s.child) continue;
      const q = personById(world, s.id);
      if (!q || m.invited.includes(q.id) || !hasMeetingKnowledge(world)&&mealOf(world, q)) continue;
      if ((p.cooldowns['invite' + q.id] ?? 0) > world.tick) continue;
      const rel = p.relations[q.id];
      if ((rel?.affinity ?? 0) < 6 && q.hhId !== p.hhId) continue;
      if (rel && rel.avoidUntil > world.tick) continue;
      const d = hyp(s.x - p.x, s.y - p.y);
      if (d > 11) continue;
      const sc = new Scorer().add('room at the table', 22).add('walking', -pen(d * 6));
      const e = (d * 1.18) / Math.max(0.03, ctx.speed);
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      const dist = hyp(dx, dy) || 1;
      addOption(ctx, {
        kind: 'socialize',
        label: `Invite ${q.name} to the meal`,
        goal: 'to share a meal',
        need: 'social',
        util: sc.total,
        parts: sc.parts,
        eta: e + 70,
        key: `socialize:${q.id}:invite2`,
        targetId: q.id,
        tag: 'meal',
        make: () =>
          newActivity(world, p, {
            kind: 'socialize',
            label: `Inviting ${q.name} to the meal`,
            goal: 'to share a meal',
            need: 'social',
            targetId: q.id,
            targetType: 'person',
            tx: s.x,
            ty: s.y,
            spotX: s.x + (dx / dist) * 1.35,
            spotY: s.y + (dy / dist) * 1.35,
            utility: sc.total,
            minCommit: 40,
            maxTicks: 420,
            data: { purpose: 'invite', conv: { mealId: m.id } },
          }),
      });
      break;
    }
  }
  // rules 200 (company.ts, part larder): a host whose pack would not lay the table for those who accepted takes the food from home first
  const accepted = hasMeetingKnowledge(world) ? m.heard?.[p.id]?.accepted.length ?? 0 : m.accepted.length;
  const short = accepted + 1 - foodUnits(p.inv);
  const larder = hasMealLarder(world) && ctx.home ? p.beliefs[ctx.home.id] : undefined;
  const tableLaid = hasMeetingKnowledge(world) ? !!m.heard?.[p.id]?.sawTable : m.status !== 'inviting'; // a host's own copy of the meal stays 'inviting' once laid
  if (!m.breakfast && larder && m.status === 'inviting' && !tableLaid && accepted > 0 && short > 0) {
    const kind = (Object.keys(NUTRITION) as FoodKind[]).find((k) => (larder.items?.[k] ?? 0) > 0);
    if (kind) {
      const e = eta(ctx, larder.x, larder.y);
      const sc = new Scorer().add('guests are coming and the food is at home', LARDER_FETCH_WEIGHT).add('walking', -pen(e) * 0.3);
      addOption(ctx, {
        kind: 'withdraw',
        label: 'Take food for the meal from the home store',
        goal: 'to lay the table for the guests I invited',
        need: null,
        util: sc.total,
        parts: sc.parts,
        eta: e + 20,
        key: `withdraw:${larder.id}:meal`,
        targetId: larder.id,
        tag: 'meal',
        make: () => {
          const spot = spotNear(world, p, larder);
          if (!spot) return null;
          return newActivity(world, p, {
            kind: 'withdraw',
            label: 'Taking food for the meal from the store',
            goal: 'to lay the table for the guests I invited',
            targetId: larder.id,
            targetType: 'building',
            tx: larder.x,
            ty: larder.y,
            spotX: spot.x,
            spotY: spot.y,
            utility: sc.total,
            minCommit: 120,
            maxTicks: 500,
            data: { items: { [kind]: short } },
          });
        },
      });
    }
  }
  // go and lay the table, in time
  const place = hasMeetingKnowledge(world)?p.beliefs[m.placeId]:world.byId.get(m.placeId);
  const px = m.x;
  const py = m.y;
  const eHome = (hyp(px - p.x, py - p.y) * 1.18) / Math.max(0.03, ctx.speed);
  const due = m.at - eHome - 140;
  if ((!hasMeetingKnowledge(world)||m.accepted.length>0) && (m.breakfast || world.tick >= Math.min(due, m.at - 160)) && (m.status === 'inviting' || m.status === 'gathering') && (place || m.placeName === 'the fire')) {
    const sc = new Scorer().add('guests are coming: lay the table', 60).add('walking', -pen(eHome) * 0.3);
    addOption(ctx, {
      kind: 'host_meal',
      label: `Lay out the meal at ${m.placeName}`,
      goal: 'to feed the guests I invited',
      need: null,
      util: sc.total,
      parts: sc.parts,
      eta: eHome + 80,
      key: `host_meal:${m.id}`,
      targetId: m.placeId,
      tag: 'meal',
      make: () => {
        const spot = mealSpot(world, p, m);
        return newActivity(world, p, {
          kind: 'host_meal',
          label: `Going to lay the table at ${m.placeName}`,
          goal: 'to feed the guests I invited',
          targetId: m.placeId,
          targetType: 'building',
          tx: px,
          ty: py,
          spotX: spot.x,
          spotY: spot.y,
          utility: sc.total,
          minCommit: 200,
          maxTicks: 1500,
          data: { mealId: m.id, sticky: true },
        });
      },
    });
  }
}

/** A single fresh invitation after a personally failed meal; each listener must hear and answer. */
function replacementOptions(ctx:Ctx):void{
 const {world,p}=ctx;if(!hasMeetingKnowledge(world)||spareFood(ctx)<3)return;
 const place=placeFor(ctx);if(!place)return;
 for(const old of world.meals.slice().reverse()){
  const k=old.heard?.[p.id];if(old.host!==p.id||old.replacesMealId||old.replacementId||!k?.ended||k.ateAt!==undefined||!k.accepted.length||world.tick-k.ended.tick<120||world.tick-k.ended.tick>DAY)continue;
  const seen=ctx.seenPersons.find(s=>k.accepted.includes(s.id)&&!s.asleep&&!s.busyTalking&&hyp(s.x-p.x,s.y-p.y)<=14);if(!seen)continue;
  const q=personById(world,seen.id);if(!q)continue;
  const sc=new Scorer().add('our previous meal failed; propose one new time with more preparation',24).add('walking',-pen(hyp(seen.x-p.x,seen.y-p.y)*6));
  addOption(ctx,{kind:'socialize',label:`Arrange another meal with ${q.name}`,goal:'to agree a new time and place after our failed meal',need:'social',util:sc.total,parts:sc.parts,eta:eta(ctx,seen.x,seen.y)+70,key:`socialize:${q.id}:reschedule:${old.id}`,targetId:q.id,tag:'meal',
   make:()=>newActivity(world,p,{kind:'socialize',label:`Proposing another meal to ${q.name}`,goal:'to agree a replacement meal',need:'social',targetId:q.id,targetType:'person',tx:seen.x,ty:seen.y,spotX:seen.x-1.35,spotY:seen.y,utility:sc.total,minCommit:40,maxTicks:420,
    data:{purpose:'invite',conv:{replacesMealId:old.id,mealPlan:{placeId:place.id,placeName:place.name,x:place.x,y:place.y}}}})});
  break;
 }
}

function guestOptions(ctx: Ctx, m: Meal): void {
  const { world, p } = ctx;
  if (m.arrived.includes(p.id)) return;
  const e = eta(ctx, m.x, m.y);
  // leave early enough to arrive when the meal starts
  if (!m.breakfast && world.tick < m.at - e - 160) return;
  if (world.tick > m.at + 500) return;
  const hostName=hasMeetingKnowledge(world)?m.heard?.[p.id]?.hostName:personById(world,m.host)?.name;
  const sc = new Scorer().add(`promised to eat with ${hostName??'them'}`, 58).add('walking', -pen(e) * 0.3);
  addOption(ctx, {
    kind: 'attend_meal',
    label: `Go to the shared meal at ${m.placeName}`,
    goal: 'to eat together as agreed',
    need: null,
    util: sc.total,
    parts: sc.parts,
    eta: e + 40,
    key: `attend_meal:${m.id}`,
    targetId: m.placeId,
    tag: 'meal',
    make: () => {
      const spot = mealSpot(world, p, m);
      return newActivity(world, p, {
        kind: 'attend_meal',
        label: `Going to eat at ${m.placeName}`,
        goal: 'to eat together as agreed',
        targetId: m.placeId,
        targetType: 'building',
        tx: m.x,
        ty: m.y,
        spotX: spot.x,
        spotY: spot.y,
        utility: sc.total,
        minCommit: 240,
        maxTicks: 1500,
        data: { mealId: m.id, sticky: true },
      });
    },
  });
}

/** Somewhere to stand at the place: next to the hall or fire itself, spread out so people do not stack up. */
function mealSpot(world: World, p: Person, m: Meal): { x: number; y: number } {
  const e = hasMeetingKnowledge(world)?undefined:world.byId.get(m.placeId);
  if (e) {
    const spot = standSpotFor(world, p, e);
    if (spot) return spot;
  }
  // rules 281 (hall_repair.ts, part table): a spot that cannot be stood on becomes the nearest one that can
  return standableMealSpot(world, { x: m.x + (hashUnit(p.id, m.id, 3) - 0.5) * 2.2, y: m.y + 0.6 + (hashUnit(p.id, m.id, 4) - 0.2) * 1.4 });
}

// ───────────────────────── conversations (called from social.ts) ─────────────────────────
export interface MealPlan {
  breakfast?: true;
  placeId: number;
  placeName: string;
  x: number;
  y: number;
}

export function inviteAsk(world: World, A: Person, B: Person, d: { mealId?: number; mealPlan?: MealPlan;replacesMealId?:number },conversationId?:number): number {
  const previous=d.replacesMealId?world.meals.find(m=>m.id===d.replacesMealId):undefined;
  if(hasMeetingKnowledge(world)&&d.replacesMealId){
    const k=previous?.heard?.[A.id];
    if(!previous||previous.host!==A.id||previous.replacesMealId||previous.replacementId||!k?.ended||k.ateAt!==undefined||!k.accepted.includes(B.id)||mealOf(world,A)||!d.mealPlan||!conversationId||foodUnits(A.inv)<3)return 0;
    if(!receiveMeetingCancellation(world,A,B,previous.id,conversationId))return 0;
  }
  let m = d.mealId ? world.meals.find((x) => x.id === d.mealId) : undefined;
  if(hasMeetingKnowledge(world)&&m&&(m.host!==A.id||m.heard?.[A.id]?.ended||m.invited.length>=MAX_GUESTS&&!m.invited.includes(B.id)))return 0;
  if (!m && d.mealPlan) {
    if (d.mealPlan.breakfast) {
      const home = breakfastStore(world,A,d.mealPlan.placeId);
      if (!hasBreakfast(world) || A.hhId !== B.hhId || !home || foodUnits(home.store.items) < 3 ||
          mealOf(world,A) || (A.cooldowns.breakfast ?? 0) > world.tick) return 0;
      A.cooldowns.breakfast = world.tick + DAY / 2;
    }
    if(hasMealLeftovers(world)&&world.meals.length>=60){
      const old=world.meals.findIndex(x=>(x.status==='done'||x.status==='cancelled')&&tableUnits(x)===0&&canForgetMeeting(world,x));
      if(old<0){bubble(world,A,'There are too many meals still being arranged. Let us finish those first.');return 0;}
      world.meals.splice(old,1);
    }
    m = {
      id: world.nextId++,
      host: A.id,
      placeId: d.mealPlan.placeId,
      placeName: d.mealPlan.placeName,
      x: d.mealPlan.x,
      y: d.mealPlan.y,
      created: world.tick,
      ...(d.mealPlan.breakfast ? { breakfast: true as const } : {}),
      at: world.tick + (d.mealPlan.breakfast ? 260 : MEAL_LEAD),
      invited: [],
      accepted: [],
      arrived: [],
      ate: [],
      missed: {},
      table: {},
      servings: 0,
      reserved: 0,
      status: 'inviting',
      end: '',
    };
    world.meals.push(m);
    if(hasMeetingKnowledge(world)){
      if(previous){m.replacesMealId=previous.id;previous.replacementId=m.id;}
      const experience=A.relations[B.id]?.meeting;
      if(!m.breakfast&&(previous||experience&&experience.outcome!=='ate'))m.at+=240;
    }
    if(hasMealLeftovers(world))m.tableOwnerHh=A.hhId;
    if (!hasMealLeftovers(world)&&world.meals.length > 60) world.meals.splice(0, world.meals.length - 60);
    addLog(world, A, 'social', `Decided to share a meal at ${m.placeName}.`);
  }
  if (!m) return 0;
  d.mealId = m.id;
  if (!m.invited.includes(B.id)) m.invited.push(B.id);
  holdMealFood(world, A, m);
  hearInvitation(world,m,A,B,conversationId);
  bubble(world, A, m.breakfast ? `Breakfast at home together, ${B.name}?` : hasMeetingKnowledge(world)&&previous?`Our earlier meal did not work out. Shall we meet at ${m.placeName} instead, with more time to prepare?`:m.placeName === 'the communal hall' ? `Eat with us at the hall tonight, ${B.name}?` : `Come and eat with us by the fire, ${B.name}?`, 'ask', 62);
  return m.id;
}

export function inviteRespond(world: World, A: Person, B: Person, mealId: number): void {
  const m = world.meals.find((x) => x.id === mealId);
  if(hasMeetingKnowledge(world)&&m?.replacesMealId)acknowledgeMeetingCancellation(world,A,B,m.replacesMealId);
  if (!m || (hasMeetingKnowledge(world)?!m.heard?.[A.id]||!!m.heard[A.id].ended:m.status !== 'inviting')) {
    bubble(world, B, 'Sounds nice — but it seems the plan fell through.', 'say', 52);
    return;
  }
  const rel = B.relations[A.id];
  if(hasMeetingKnowledge(world)&&m.heard?.[B.id]?.reply!=='pending')return;
  const aff = rel?.affinity ?? 0;
  const hungry = B.needs.hunger < 70;
  let why = '';
  if (mealOf(world, B)) why = 'already promised to eat elsewhere';
  else if (B.needs.thirst < 22 || B.needs.hunger < 12 || B.needs.energy < 14) why = 'had more pressing needs';
  else if (rel && rel.avoidUntil > world.tick) why = 'was not on good terms with the host';
  else if ((hasMeetingKnowledge(world)?m.heard![A.id].accepted.length:m.accepted.length) + 1 >= Math.min(MAX_GUESTS + 1, m.breakfast ? foodUnits(breakfastStore(world,A,m.placeId)?.store.items ?? {}) - 1 : foodUnits(A.inv))) why = 'there was no room at the table';
  // a reserved person often declines a crowded table, and that is not a slight (rich only)
  else if (isRich(world) && isReserved(B) && (hasMeetingKnowledge(world)?m.heard![A.id].accepted.length:m.accepted.length) >= 3 && hashUnit(B.id, A.id, world.tick >> 4) < 0.6) why = 'would rather eat quietly tonight';
  else {
    const w = 0.34 + 0.4 * B.traits.sociability + 0.3 * Math.max(0, aff) / 100 + (hungry ? 0.18 : 0) + (B.hhId === A.hhId ? 0.2 : 0) - 0.4 * (Math.max(0, 40 - B.needs.energy) / 40) + mealJoinEase(world, A, B, m);
    if (hashUnit(B.id, A.id, world.tick >> 4) > w) why = 'preferred to stay on with their own plans';
  }
  noteContact(world, 'invitation', A.id, B.id, `${m.id}:${world.tick}`);
  if (why) {
    hearReply(world,m,A,B,why);
    m.missed[B.id] = `declined: ${why}`;
    if (!m.breakfast) A.cooldowns['invite' + B.id] = world.tick + INVITE_COOLDOWN;
    bubble(world, B, why === 'there was no room at the table' ? 'Save it for the others — thank you.' : m.breakfast ? 'Thank you, but I have other plans this morning.' : 'Thank you, but not tonight.', 'say', 52);
    addLog(world, A, 'social', `${B.name} could not come to the meal (${why}).`);
    return;
  }
  m.accepted.push(B.id);
  holdMealFood(world, A, m);
  hearReply(world,m,A,B,'');
  m.reserved = m.accepted.length;
  // the invitation carries the place with it: the guest now knows where to go (and how old that knowledge is)
  const pb = A.beliefs[m.placeId];
  if (pb) observeOffer(world, 'invite', A, B, pb, () => tellBelief(world, A, B, pb));
  bubble(world, B, 'I’d love to.', 'happy', 50);
  addLog(world, B, 'social', `Promised to eat with ${A.name} at ${m.placeName}.`);
  if (!m.breakfast) A.cooldowns['invite' + B.id] = world.tick + INVITE_COOLDOWN;
  adjustRel(B, A.id, world.tick, { aff: 0.8, trust: 0.5, note: `${A.name} invited me to eat` });
  B.nextThink = world.tick;
}

// ───────────────────────── endings ─────────────────────────
export function cancelMeal(world: World, m: Meal, why: string,actor?:Person): void {
  if (m.status === 'done' || m.status === 'cancelled') return;
  releaseClaimsAbout(world, m.id);
  m.status = 'cancelled';
  m.end = why;
  returnTable(world, m);
  if(hasMeetingKnowledge(world)){
    if(actor&&actor.id===m.host){endMeetingKnowledge(world,m,actor,{source:'own choice',reason:why});if(!m.breakfast)actor.cooldowns.hostMeal=world.tick+HOST_COOLDOWN_FAILED;}
    for(const [id,k] of Object.entries(m.heard??{})){const p=personById(world,Number(id));if(p&&atMeeting(p,k)&&k.sawTable)endMeetingKnowledge(world,m,p,{source:'local experience',reason:k.ateAt!==undefined?'I ate at the table':'The table stopped serving; I do not know every cause'});}
    if(m.accepted.length)addEvent(world,'social',`The shared meal at ${m.placeName} was called off (${why}).`,[m.host,...m.accepted].slice(0,3),m.x,m.y);
    return;
  }
  const host = personById(world, m.host);
  if (host) {
    host.cooldowns.hostMeal = world.tick + HOST_COOLDOWN_FAILED;
    addLog(world, host, 'social', `The meal at ${m.placeName} did not happen: ${why}.`);
  }
  for (const id of m.accepted) {
    if (m.arrived.includes(id) && m.ate.includes(id)) continue;
    const g = personById(world, id);
    if (g) {
      m.missed[id] ??= why;
      addLog(world, g, 'social', `The meal at ${m.placeName} was called off: ${why}.`);
      g.nextThink = world.tick;
    }
  }
  if (m.accepted.length > 0 || m.invited.length > 1) addEvent(world, 'social', `The shared meal at ${m.placeName} was called off (${why}).`, [m.host, ...m.accepted].slice(0, 3), m.x, m.y);
}

/** Close an older orphaned table at its saved location. Some older tables have no custody record. */
export function recoverLostMeal(world: World, m: Meal): void {
  if (!Object.entries(m.table).every(([k, n]) => Number.isSafeInteger(n) && n >= 0 &&
      (Object.hasOwn(NUTRITION, k) || (k === 'beer' && hasBrewing(world))))) throw new Error('invalid save: meal table contents');
  if (!m.tableOwnerHh) {
    dropNear(world, m.x, m.y, m.table, `Food left from meal #${m.id} at ${m.placeName}`);
    m.table = {};
  }
  cancelMeal(world, m, 'the place was lost');
}

function returnTable(world: World, m: Meal): void {
  if(hasMealLeftovers(world)){
    if(tableUnits(m)<=0&&!(hasBrewing(world)&&(m.table.beer??0)>0))return;
    // The table is an outdoor holding at the gathering place, not the host's remote pack.
    // Preserve its owner and origin; collection uses ordinary travel and timed withdrawal.
    const hhId=m.tableOwnerHh;
    if(!hhId)throw new Error('Table food has no supplying household');
    const pile=dropNear(world,m.x,m.y,m.table,`Food left from meal #${m.id} at ${m.placeName}`,0,{mealId:m.id,hostId:m.host,hhId});
    if(!pile)throw new Error('Could not retain meal food');
    pile.items={};
    for(const k of Object.keys(m.table) as ItemKind[])transfer(world,m.table,pile.items,Infinity,k,m.table[k]??0,'meal:'+m.id,'pile:'+pile.id,'left at the meal site');
    return;
  }
  const host = personById(world, m.host);
  for (const k of Object.keys(m.table) as ItemKind[]) {
    const n = m.table[k] ?? 0;
    if (n <= 0) continue;
    let left = n;
    if (host) left -= transfer(world, m.table, host.inv, 99, k, n, 'meal:' + m.id, 'person:' + host.id, 'table cleared');
    if (left > 0) {
      const part: Items = { [k]: left } as Items;
      dropNear(world, m.x, m.y, part, 'left from a meal');
      m.table[k] = (m.table[k] ?? 0) - left;
    }
    if ((m.table[k] ?? 0) <= 0) delete m.table[k];
  }
}

function finishMeal(world: World, m: Meal): void {
  if (m.ate.length < 2) {
    cancelMeal(world, m, 'only the host sat down to it');
    return;
  }
  releaseClaimsAbout(world, m.id);
  m.status = 'done';
  m.end = `${m.ate.length} ate together`;
  if (!m.breakfast) finishSupperPractice(world,m);
  returnTable(world, m);
  const host = personById(world, m.host);
  if (host && (!hasMeetingKnowledge(world)||atMeeting(host,m))) {
    if (!m.breakfast) host.cooldowns.hostMeal = world.tick + HOST_COOLDOWN_DONE;
    if(hasMeetingKnowledge(world)&&m.heard?.[host.id]?.sawTable)endMeetingKnowledge(world,m,host,{source:'local experience',reason:m.heard[host.id].ateAt!==undefined?'I ate at the shared table':'The shared meal here finished'});
  }
  const ate = m.ate.map((id) => personById(world, id)).filter((x): x is Person => !!x);
  for (const a of ate)
    for (const b of ate) {
      if (a.id >= b.id) continue;
      // who really ate together, from the full membership and once per meal: the host counts only if they ate too
      noteContact(world, 'meal', a.id, b.id, m.id);
      adjustRel(a, b.id, world.tick, { aff: 1.2, trust: 0.6, fam: 0.8, note: 'ate together' });
      adjustRel(b, a.id, world.tick, { aff: 1.2, trust: 0.6, fam: 0.8, note: 'ate together' });
    }
  for (const a of ate) {
    a.needs.social = Math.min(100, a.needs.social + 18);
    // a full table lifts the sociable more (rich only)
    think(world, a, 'shared_meal', 6 + (isRich(world) && a.traits.sociability > SOCIABLE && ate.length >= 4 ? 4 : 0), DAY / 2, 'sat down to a shared meal',
      ate.length === 2 ? ate.find(x => x.id !== a.id && a.seen.some(s => s.ent === 'person' && s.id === x.id))?.id : undefined);
    addLog(world, a, 'social', `Shared a meal at ${m.placeName} with ${ate.filter((x) => x !== a).map((x) => x.name).slice(0, 3).join(', ') || 'no one else'}.`);
  }
  if (host && ate.length >= 2) addEvent(world, 'social', `${host.name} hosted a shared ${m.breakfast ? 'breakfast' : 'meal'} at ${m.placeName}: ${ate.length} sat down together.`, ate.map((x) => x.id).slice(0, 4), m.x, m.y);
}

// ───────────────────────── upkeep ─────────────────────────
export function mealTick(world: World): void {
  for (const m of world.meals) {
    const knownCancellation=updateMeetingKnowledge(world,m);
    if(knownCancellation)cancelMeal(world,m,knownCancellation,personById(world,m.host)??undefined);
    if (m.status === 'done' || m.status === 'cancelled') continue;
    const host = personById(world, m.host);
    if (!host || !host.alive) {
      cancelMeal(world, m, 'the host died');
      continue;
    }
    m.accepted = m.accepted.filter((id) => personById(world, id));
    if (m.placeName !== 'the fire' && !world.byId.has(m.placeId)) {
      cancelMeal(world, m, 'the place was lost');
      continue;
    }
    // danger puts an end to a meal: any animal near the table, and from rules 303 (meal_danger.ts) only a wolf
    if (world.animals.some((a) => hyp(a.x - m.x, a.y - m.y) < MEAL_DANGER_RANGE && callsOffMeal(world, a))) {
      cancelMeal(world, m, 'a wolf came near');
      continue;
    }
    if (m.status === 'inviting') {
      if (m.accepted.length === 0 && world.tick > m.at - 120) cancelMeal(world, m, m.invited.length ? 'nobody could come' : 'nobody was invited');
      else if (world.tick > m.at + 40 && tableUnits(m) === 0) cancelMeal(world, m, 'the host never got the table laid (food or time ran short)');
    } else if (m.status === 'gathering') {
      const present = m.accepted.filter((id) => m.arrived.includes(id));
      if (m.accepted.length === 0) {
        cancelMeal(world, m, 'the guests could not come');
        continue;
      }
      const allHere = present.length === m.accepted.length;
      if (world.tick >= m.at || allHere) {
        // guests who are not here by the start are given a little longer; then the meal goes ahead without them
        if (allHere || world.tick >= m.at + 160) {
          for (const id of m.accepted) if (!m.arrived.includes(id)) m.missed[id] = 'did not arrive';
          if (m.arrived.length === 0 && present.length === 0 && world.tick >= m.at + 160) cancelMeal(world, m, 'no guest came');
          else m.status = 'eating';
        }
      }
      if (world.tick > m.at + 900) cancelMeal(world, m, 'it never got going');
    } else if (m.status === 'eating') {
      const diners = [m.host, ...m.arrived];
      const done = diners.every((id) => m.ate.includes(id) || !personById(world, id));
      if (done || tableUnits(m) === 0 || world.tick > m.at + 1100) finishMeal(world, m);
    }
  }
  hallGossip(world);
}

/** People gathered in a hall exchange what they know — only with those actually sitting there, and one telling at a time. */
function hallGossip(world: World): void {
  // rules 281 (hall_repair.ts, part news): before 281 the phase was 17, never reached inside mealTick (tick % 10 === 3)
  if (world.tick % 90 !== hallNewsPhase(world)) return;
  for (const b of world.buildings) {
    if (b.type !== 'hall') continue;
    const present: Person[] = [];
    for (const p of world.persons) {
      if (!p.alive || p.pose === 'sleep' || p.convId) continue;
      if (p.indoors && hasReviewFix(world, 'halltalk')) continue; // rules 375: somebody behind a closed door is not in the hall
      if (hyp(p.x - (b.x + b.w / 2), p.y - (b.y + b.h / 2)) <= 4) present.push(p);
    }
    if (present.length < 2) continue;
    const i = Math.floor(hashUnit(b.id, world.tick, 5) * present.length);
    const j = (i + 1 + Math.floor(hashUnit(b.id, world.tick, 6) * (present.length - 1))) % present.length;
    const S = present[i];
    const L = present[j];
    if (S === L) continue;
    noteContact(world, 'hall', S.id, L.id, `${b.id}:${world.tick}`);
    const news = pickNews(world, S, L, 1);
    for (const n of news) if (observeOffer(world, 'hall', S, L, n, () => tellBelief(world, S, L, n))) addFx(world, 'sparkle', S.x, S.y, 0);
  }
}

// ───────────────────────── activities ─────────────────────────
function mealById(world: World, a: Activity): Meal | undefined {
  return world.meals.find((x) => x.id === (a.data.mealId as number));
}

function eatServing(world: World, m: Meal, p: Person): boolean {
  const k = pickFood(m.table, p.needs.hunger, world) as FoodKind | null;
  if (!k) return false;
  if (consume(world, m.table, k, 1, 'eaten at a shared meal') < 1) return false;
  takeNutrition(world,p,nutritionOf(world,k));
  p.lastAteTick = world.tick;
  if (!m.breakfast) noteSupperPortion(world,m,p);
  sipMealDrink(world,p,m);
  addFx(world, 'eat', p.x, p.y, 0);
  return true;
}

registerHandler('host_meal', {
  availability: 0.1,
  pose: (a) => (a.data.eating ? 'eat' : a.data.laid ? 'sit' : 'store'),
  begin(world, p, a) {
    const m = mealById(world, a);
    if(hasMeetingKnowledge(world)){
      const k=m?.heard?.[p.id];if(!m||m.host!==p.id||!k||k.ended)return 'I no longer have this hosting arrangement';
      if(!atMeeting(p,k))return 'must reach the agreed place outdoors';
      if(!k.accepted.length){cancelMeal(world,m,'nobody accepted the invitation',p);return 'nobody accepted the invitation';}
      if(m.status==='done'||m.status==='cancelled'){endMeetingKnowledge(world,m,p,{source:'local experience',reason:'I reached the place, but this meal is no longer being served'});return 'the meal is not being served here';}
    }
    if (!m || m.status === 'done' || m.status === 'cancelled') return 'the meal was called off';
    a.duration = 30;
    if (m.status === 'inviting') {
      // Breakfast comes from the home. Other shared meals come from the host’s pack.
      if(hasMealLeftovers(world))m.tableOwnerHh=p.hhId;
      const need = (hasMeetingKnowledge(world)?m.heard?.[p.id]?.accepted.length??0:m.accepted.length) + 1;
      const home = m.breakfast ? breakfastStore(world,p,m.placeId) : null;
      const stock = m.breakfast ? home?.store.items ?? {} : p.inv;
      const source = home ? 'building:' + home.id : 'person:' + p.id;
      let have = foodUnits(stock) - (m.breakfast ? 1 : 0);
      if (have < need) {
        cancelMeal(world, m, m.breakfast ? 'the home no longer had two portions to share and one to keep' : 'the host did not have enough food after all',p);
        markFailure(world, a, 'unmet');
        return 'not enough food to lay a table';
      }
      let left = need + (m.breakfast ? 0 : Math.min(1, have - need));
      const order: FoodKind[] = ['bread', 'meat', 'fish', 'fruit', 'grain', 'berries', 'dried_fish', 'smoked_fish', 'dried_meat', 'smoked_meat', 'rendered_fat', ...FARM_FOODS];
      const claimedStore = home && runsRulesVersion(world, STORE_INTEGRITY_FROM) ? home : null;
      const available = (kind: FoodKind) => claimedStore
        ? availableStoreFood(world, claimedStore.id, p.id, kind)
        : stock[kind] ?? 0;
      // The portion kept at home may itself be claimed. Check the whole menu before moving any food.
      if (claimedStore && order.reduce((total, kind) => total + available(kind), 0) < need) {
        cancelMeal(world, m, 'too much of the food at home was spoken for', p);
        markFailure(world, a, 'unmet');
        return 'not enough available food to lay a table';
      }
      for (const k of order) {
        const n = Math.min(left, available(k));
        if (n > 0) {
          const t = transfer(world, stock, m.table, 99, k, n, source, 'meal:' + m.id, 'set out for a shared meal');
          if (claimedStore) spendStoreClaim(world, claimedStore.id, p.id, k, t);
          if (home) noteHomeUse(world, p, home, t, 'table'); // rules 360
          left -= t;
        }
        if (left <= 0) break;
      }
      if (!m.breakfast) layMealDrinks(world,p,m,need);
      m.servings = tableUnits(m);
      have = m.servings;
      if (have < need) {
        cancelMeal(world, m, 'the host did not have enough food after all',p);
        markFailure(world, a, 'unmet');
        return 'not enough food to lay a table';
      }
      m.status = 'gathering';
      if(hasMeetingKnowledge(world)&&m.heard?.[p.id])m.heard[p.id].sawTable=true;
      addFx(world, 'built', m.x, m.y, 0);
      bubble(world, p, 'Come and eat — the table is ready.', 'say', 60);
    }
  },
  work(world, p, a): WorkResult {
    const m = mealById(world, a);
    if(hasMeetingKnowledge(world)&&m){const k=m.heard?.[p.id];if(!k||!atMeeting(p,k))return 'fail:must remain at the agreed table outdoors';}
    if (!m) return 'fail:the meal was called off';
    if (m.status === 'cancelled') return 'fail:the meal was called off';
    if (m.status === 'done') return 'done';
    faceToward(p, m.x, m.y - 1);
    a.data.laid = true;
    if (m.status === 'eating') {
      a.data.eating = true;
      a.progress++;
      if (a.progress >= 22 && !m.ate.includes(p.id)) {
        if (eatServing(world, m, p)) {
          if(hasMeetingKnowledge(world)&&m.heard?.[p.id])m.heard[p.id].ateAt=world.tick;
          m.ate.push(p.id);
          a.cycle++;
        } else if (m.breakfast) return 'fail:the food ran out';
        else m.ate.push(p.id);
        a.progress = 0;
        // eating from one table: a fever at it passes more surely than in talk (rich only)
        for (const id of m.ate) {
          const q = id === p.id ? null : personById(world, id);
          if (q && q.alive) expose(world, q, p, 0.15);
        }
      }
      return 'continue';
    }
    return 'continue';
  },
  onEnd(world, p, a, outcome, detail) {
    const m = mealById(world, a);
    if (m && (m.status === 'inviting' || m.status === 'gathering') && outcome !== 'success') {
      // the host was pulled away before the meal began
      if (m.host === p.id) cancelMeal(world, m, detail.includes('wolf') || detail.includes('danger') ? 'danger' : `the host had to leave (${detail})`,p);
    }
  },
});

registerHandler('attend_meal', {
  availability: 0.1,
  pose: (a) => (a.data.eating ? 'eat' : 'sit'),
  begin(world, p, a) {
    const m = mealById(world, a);
    if(hasMeetingKnowledge(world)){
      const k=m?.heard?.[p.id];if(!m||!k||k.reply!=='accepted'||k.ended)return 'I no longer have this accepted arrangement';
      if(!atMeeting(p,k))return 'must reach the agreed place outdoors';
      k.arrivedAt=world.tick;a.duration=24;faceToward(p,k.x,k.y-1);
      if(m.status==='done'||m.status==='cancelled'){a.label='Waiting at the agreed meal place';return;}
      k.sawTable=tableUnits(m)>0;
    }
    if (!m || m.status === 'done' || m.status === 'cancelled') return 'the meal was called off';
    if (!m.arrived.includes(p.id)) m.arrived.push(p.id);
    a.duration = 24;
    faceToward(p, m.x, m.y - 1);
  },
  work(world, p, a): WorkResult {
    const m = mealById(world, a);
    if(hasMeetingKnowledge(world)){
      const k=m?.heard?.[p.id];if(!m||!k)return 'fail:the heard arrangement is no longer retained';
      if(!atMeeting(p,k))return 'fail:must remain at the agreed place outdoors';
      if(k.ended)return k.ateAt!==undefined?'done':`fail:${k.ended.reason}`;
      if(p.needs.thirst<14||p.needs.energy<8)return 'fail:an urgent need of my own came first';
      if(world.tick>k.at+500){endMeetingKnowledge(world,m,p,{source:'own timeout',reason:'I waited through the agreed window; the cause is unknown'});markFailure(world, a, 'unmet');return 'fail:the agreed waiting window passed';}
      if(m.status==='done'||m.status==='cancelled'){a.label='Waiting at the agreed meal place';return 'continue';}
      k.sawTable=tableUnits(m)>0;
    }
    if (!m) return 'fail:the meal was called off';
    if (m.status === 'cancelled') return 'fail:the meal was called off';
    if (m.status === 'done') return m.ate.includes(p.id) ? 'done' : 'fail:it was over before they ate';
    // an urgent need of their own ends the wait
    if (p.needs.thirst < 14 || p.needs.energy < 8) {
      m.missed[p.id] = 'left to see to an urgent need';
      m.arrived = m.arrived.filter((x) => x !== p.id);
      return 'fail:an urgent need of their own came first';
    }
    faceToward(p, m.x, m.y - 1);
    if (m.status === 'eating') {
      a.data.eating = true;
      if (!m.breakfast) supperContact(world,m,p);
      a.progress++;
      if (a.progress >= a.duration && !m.ate.includes(p.id)) {
        if (eatServing(world, m, p)) {
          if(hasMeetingKnowledge(world)&&m.heard?.[p.id]){m.heard[p.id].ateAt=world.tick;endMeetingKnowledge(world,m,p,{source:'local experience',reason:'I ate at the shared table'});}
          m.ate.push(p.id);
          a.cycle++;
          return 'done';
        }
        // the table ran out before their turn
        m.missed[p.id] = 'the food ran out';
        return 'fail:the food ran out';
      }
    }
    return 'continue';
  },
  onEnd(world, p, a, outcome, detail) {
    const m = mealById(world, a);
    if(hasMeetingKnowledge(world)&&m&&outcome!=='success')endMeetingKnowledge(world,m,p,{source:'own choice',reason:detail});
    if (m && outcome !== 'success' && m.status !== 'done' && m.status !== 'cancelled') {
      m.arrived = m.arrived.filter((x) => x !== p.id);
      m.missed[p.id] ??= detail;
      if (m.accepted.includes(p.id) && !m.ate.includes(p.id)) m.accepted = m.accepted.filter((x) => x !== p.id);
    }
  },
});
