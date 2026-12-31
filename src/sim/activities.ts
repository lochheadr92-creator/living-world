import { approachStarted } from './person_pass';
import { pauseHomePatch } from './home_maintenance';
import { hasGatheringAccess } from './gathering_access';
import { handlerOf as lookupHandler, registerHandler as addHandler } from './handler_table';
import type { ActivityKind } from './types';
import type { Handler } from './handler_table';

export type { Handler, WorkResult } from './handler_table';

export function registerHandler(kind: ActivityKind, h: Handler): void {
  addHandler(kind, h);
}

export function handlerOf(kind: ActivityKind): Handler | undefined {
  return lookupHandler(kind);
}

import {finishTaskAttempt,prepareDirectAttempt} from './task_experience';
import { beginWarmthExperience, noteWarmthExperience, finishWarmthExperience } from './task_warmth';
import { recordOccupationalWork } from './occupation';
import {hasLivedLife} from './lived_life';
import {recordPromiseAttempt,correctPromiseApproach} from './promise_outcomes';
import {hasOccasionRecovery,occasionResumeFailure} from './occasion_recovery';
import {hasSuspendedEndings,ordinaryResumeFailure} from './suspended_endings';
import {runsRulesVersion} from './rulesversion';
import { closeDecision } from './decision_ledger';
import { hasReviewFix } from './review_fixes';
import { floodMovementBlocked, floodSpeed, hasFloodAccess, knownFloodCosts, observeFlood } from './flood';
import { floodEscapePath, waitForFlood } from './flood_access';
import { injuryFactor } from './life';
import {recordRouteDeparture,recordRouteArrival,recordRouteFailure} from './route_learning';
import { hasLayoutClaims, layoutClaimBlock } from './layout_claims';
import { isBoundedNightWait } from './night_wait';
import { hasHabitation, indoorHome, interiorTarget, doorPoint, enterHome, prepareIndoorActivity, staysIndoors } from './habitation';
import { has319 } from './rules_319';
import { takeTravelPortion } from './rules_321';
import { arriveForResidentCare, isResidentCareJourney } from './resident_contact';
import { BASE_SPEED, MIN_COMMIT, REVIEW_EVERY, TURN_RATE } from './constants';
import { childPace } from './child_pace';
import { cartSpeedFactor } from './carts';
import { carryCap } from './people';
import { stageOf } from './people';
import { releaseClaims, weightOf } from './economy';
import { addLog, setResult } from './events';
import { creditShelterFrom } from './intent';
import { recordPay } from './learning';
import { findPath, terrainSpeed, tileCost } from './pathfinding';
import { hashUnit } from './rng';
import { distToFootprint, entityPos, isWalkable } from './registry';
import { ROUTE_REPLANS, hasReviewRepair } from './review_repairs';
import type { Activity, Entity, NeedKey, Person, World } from './types';
import { clamp, hyp, turnToward } from './util';
import {recordRoutine} from './daily_routines';
import {appraiseEnd,noteExposure} from './rules_327';
import {noteBroken,noteFelt,noteMakingEnd,sampleSpell} from './own_making';
import {noticeUse} from './useful_work';
import {recallOnStart} from './rules_328';
import { keepCount, putCountBack } from './picked_up';
import {recordJourney} from './journey_state';
import {startCareJourney,endCareAcquisition} from './care_journey';
import {recordStartNeeds} from './trip_kept';
import { approachingSpeaker, hasCloseTalk, replyHeld } from './child_talk_316';
import { registerActivities } from './activity_register';

registerActivities();

// ───────────────────────── construction ─────────────────────────
export interface NewActivityOpts {
  kind: ActivityKind;
  label: string;
  goal: string;
  need?: NeedKey | null;
  targetId?: number;
  targetType?: string;
  tx?: number;
  ty?: number;
  spotX?: number;
  spotY?: number;
  item?: Activity['item'];
  amount?: number;
  utility?: number;
  minCommit?: number;
  maxTicks?: number;
  duration?: number;
  data?: Record<string, any>;
  /** start directly in the work phase (no travel) */
  here?: boolean;
}

export function newActivity(world: World, p: Person, o: NewActivityOpts): Activity {
  return {
    id: world.nextId++,
    kind: o.kind,
    label: o.label,
    goal: o.goal,
    need: o.need ?? null,
    phase: o.here ? 'work' : 'travel',
    targetId: o.targetId ?? 0,
    targetType: o.targetType ?? '',
    tx: o.tx ?? p.x,
    ty: o.ty ?? p.y,
    spotX: o.spotX ?? p.x,
    spotY: o.spotY ?? p.y,
    item: o.item ?? null,
    amount: o.amount ?? 0,
    start: world.tick,
    minCommit: world.tick + (o.minCommit ?? MIN_COMMIT),
    expire: world.tick + (o.maxTicks ?? 900),
    progress: 0,
    pprogress: 0,
    duration: o.duration ?? 0,
    cycle: 0,
    path: [],
    pi: 0,
    pathTries: 0,
    stuck: 0,
    lastX: p.x,
    lastY: p.y,
    claims: [],
    utility: o.utility ?? 0,
    blocked: '',
    data: o.data ?? {},
  };
}

// ───────────────────────── geometry helpers ─────────────────────────
/** Return a WORLD point inside a walkable neighbouring tile, already centred and jittered.
 * Consumers must use x/y directly: adding a tile-centre offset can put the point inside a solid neighbour.
 * Other people add a soft crowding cost; this is not a seat reservation or admission guarantee. */
export function standSpotFor(world: World, p: Person, e: Entity): { x: number; y: number } | null {
  let fx: number, fy: number, fw: number, fh: number;
  if (e.ent === 'building' || e.ent === 'site') {
    fx = e.x;
    fy = e.y;
    fw = e.w;
    fh = e.h;
  } else {
    fx = Math.floor(entityPos(e).x);
    fy = Math.floor(entityPos(e).y);
    fw = 1;
    fh = 1;
  }
  let best: { x: number; y: number } | null = null;
  let bs = 1e9;
  for (let ty = fy - 1; ty <= fy + fh; ty++) {
    for (let tx = fx - 1; tx <= fx + fw; tx++) {
      if (tx >= fx && tx < fx + fw && ty >= fy && ty < fy + fh) continue;
      if (!isWalkable(world, tx, ty)) continue;
      const cx = tx + 0.5;
      const cy = ty + 0.5;
      let s = hyp(cx - p.x, cy - p.y);
      // crowding: other people already working this target from that tile
      for (const q of world.persons) {
        if (q === p || !q.alive || !q.activity) continue;
        if (q.activity.targetId === e.id && hyp(q.activity.spotX - cx, q.activity.spotY - cy) < 0.9) s += 3.2;
      }
      if (e.ent === 'building' && tx === e.doorX && ty === e.doorY) s -= 2.5;
      s += hashUnit(p.id, tx, ty) * 0.35;
      if (s < bs) {
        bs = s;
        best = { x: cx + (hashUnit(p.id, tx, ty + 7) - 0.5) * 0.3, y: cy + (hashUnit(p.id, tx + 5, ty) - 0.5) * 0.3 };
      }
    }
  }
  return best;
}

export function faceToward(p: Person, x: number, y: number, rate = TURN_RATE): void {
  const dx = x - p.x;
  const dy = y - p.y;
  if (dx * dx + dy * dy < 1e-6) return;
  p.heading = turnToward(p.heading, Math.atan2(dy, dx), rate);
}

// ───────────────────────── movement ─────────────────────────
export function moveSpeed(world: World, p: Person, run = false): number {
  let s = BASE_SPEED;
  const st = stageOf(world, p);
  s *= st === 'child' ? childPace(world, p) : st === 'youth' ? 0.97 : st === 'elder' ? 0.8 : 1; // rules 212 (child_pace.ts): a little one walks slower
  const cap = carryCap(world, p);
  s *= 1 - 0.22 * Math.min(1, weightOf(p.inv) / cap);
  if (p.health < 70) s *= 0.55 + 0.45 * (p.health / 70);
  if (p.injury) s *= injuryFactor(world, p);
  s *= terrainSpeed(world, p.x, p.y);
  s *= floodSpeed(world,p);
  if (p.cartId) s *= cartSpeedFactor(world, p);
  if (world.light < 0.3) s *= 0.93;
  s *= 1 - 0.16 * world.weather.storm;
  if (p.needs.energy < 15) s *= 0.82;
  if (run) s *= 1.42;
  return s;
}

function wearTile(world: World, x: number, y: number): void {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= world.W || ty >= world.H) return;
  const i = ty * world.W + tx;
  const w = world.wear[i] + 0.0028;
  world.wear[i] = w > 1 ? 1 : w;
}

type TravelResult = 'moving' | 'arrived' | 'blocked';

/**
 * Open ground within talking distance of a person, nearest to the walker first. The usual place to stand beside someone is
 * sometimes built over or boxed in (asleep between three lean-tos); any open ground close by will do for a word or a visit.
 */
function groundBeside(world: World, p: Person, a: Activity): { x: number; y: number; path: number[] } | null {
  const cands: { x: number; y: number; d: number }[] = [];
  for (const r of [1.2, 1.7, 2.3]) {
    for (let k = 0; k < 12; k++) {
      const th = (k / 12) * Math.PI * 2;
      const x = a.tx + Math.cos(th) * r;
      const y = a.ty + Math.sin(th) * r;
      if (x < 0.5 || y < 0.5 || x >= world.W - 0.5 || y >= world.H - 0.5) continue;
      if (tileCost(world, Math.floor(y) * world.W + Math.floor(x)) === 0) continue;
      cands.push({ x, y, d: hyp(x - p.x, y - p.y) + r * 0.6 });
    }
  }
  cands.sort((m, n) => m.d - n.d);
  for (const c of cands.slice(0, 5)) {
    const path = findPath(world, p.x, p.y, c.x, c.y, { exact: { x: c.x, y: c.y }, cart: p.cartId !== 0, caller: a.kind + '/beside', localCosts:knownFloodCosts(world,p) });
    if (path) return { x: c.x, y: c.y, path };
  }
  return null;
}

function planPath(world: World, p: Person, a: Activity): boolean {
  const path = findPath(world, p.x, p.y, a.spotX, a.spotY, { exact: { x: a.spotX, y: a.spotY }, cart: p.cartId !== 0, caller: a.kind, localCosts:knownFloodCosts(world,p) });
  if (path === null) {
    if (a.targetType !== 'person') return false;
    const alt = groundBeside(world, p, a);
    if (!alt) return false;
    a.spotX = alt.x;
    a.spotY = alt.y;
    a.path = alt.path;
    a.pi = 0;
    a.data.beside = true; // not the usual spot: do not keep re-planning towards it while they stay put
    return true;
  }
  a.path = path;
  a.pi = 0;
  return true;
}

/** A flood memory is a cause only if removing its costs restores a physical route.
 * The diagnostic route is discarded: nobody walks it or gains knowledge from it. */
function failedTravelPath(world: World, p: Person, a: Activity, considerFlood: boolean): TravelResult {
  if (considerFlood && (!hasGatheringAccess(world) || (knownFloodCosts(world, p) && findPath(world, p.x, p.y, a.spotX, a.spotY, {
    exact: { x: a.spotX, y: a.spotY }, cart: p.cartId !== 0, caller: a.kind + '/cause',
  }) !== null))) return waitForFlood(world, p, a);
  if (hasGatheringAccess(world)) delete a.data.floodWaitSince;
  a.blocked = 'no way to get there';
  return 'blocked';
}

/** rules 282 (review_repairs.ts, part route): the next step goes from a tile one can stand on into one that is solid now and is not the walk's end */
function enteringSolid(world: World, p: Person, a: Activity, nx: number, ny: number): boolean {
  const fx = Math.floor(p.x), fy = Math.floor(p.y), tx = Math.floor(nx), ty = Math.floor(ny);
  if (tx === fx && ty === fy) return false;
  if (tx === Math.floor(a.spotX) && ty === Math.floor(a.spotY)) return false;
  return isWalkable(world, fx, fy) && !isWalkable(world, tx, ty);
}

function stepTravel(world: World, p: Person, a: Activity): TravelResult {
  if(hasFloodAccess(world)){
    if(a.data.floodRetreat&&a.pi>=a.path.length){delete a.data.floodRetreat;a.path=[];a.pi=0;a.pathTries=0;a.blocked='';}
    if(!a.data.floodRetreat&&floodMovementBlocked(world,p,p.x,p.y)){
      observeFlood(world,p);const escape=floodEscapePath(world,p);
      if(!escape)return waitForFlood(world,p,a);
      a.path=escape;a.pi=0;a.data.floodRetreat=true;delete a.data.floodWaitSince;a.blocked='';
    }
    if(a.data.floodWaitSince!==undefined){
      if((world.tick-a.data.floodWaitSince)%30!==0)return waitForFlood(world,p,a);
      observeFlood(world,p);if(!planPath(world,p,a))return failedTravelPath(world,p,a,true);
      delete a.data.floodWaitSince;a.blocked='';
    }
  }
  if (a.path.length === 0 && a.pi === 0 && a.pathTries === 0) {
    a.pathTries = 1;
    if (!planPath(world, p, a)) {
      return failedTravelPath(world, p, a, knownFloodCosts(world, p) !== undefined);
    }
  }
  // chasing a person: the destination is refreshed only while the target is actually in sight,
  // otherwise the walker keeps heading for where they were last seen
  // rules 302 (hide_seek.ts): a child walking off to hide is not walking after the one they talk with
  if ((a.targetType === 'person' || a.targetType === 'animal') && !a.data.hideLeg && (world.tick + p.id) % 10 === 0) {
    const sighted = p.seen.find((s) => s.id === a.targetId);
    if (sighted) {
      // Seeing the recipient outside replaces the remembered indoor destination.
      if (isResidentCareJourney(world,a)) delete a.data.careHome;
      const dx = p.x - sighted.x;
      const dy = p.y - sighted.y;
      const d = hyp(dx, dy) || 1;
      const nx = sighted.x + (dx / d) * 1.2;
      const ny = sighted.y + (dy / d) * 1.2;
      const settled = a.data.beside === true && hyp(sighted.x - a.tx, sighted.y - a.ty) < 1.5;
      if (!settled && hyp(a.spotX - nx, a.spotY - ny) > 1.2) {
        a.data.beside = false;
        a.spotX = nx;
        a.spotY = ny;
        a.tx = sighted.x;
        a.ty = sighted.y;
        if (!planPath(world, p, a)) {
          a.blocked = 'cannot reach them';
          return 'blocked';
        }
      }
    }
  }
  if (a.pi >= a.path.length) return 'arrived';
  let remaining = moveSpeed(world, p, a.data.run === true);
  let moved = 0;
  while (remaining > 1e-7 && a.pi < a.path.length) {
    const wx = a.path[a.pi];
    const wy = a.path[a.pi + 1];
    const dx = wx - p.x;
    const dy = wy - p.y;
    const d = hyp(dx, dy);
    const step=Math.min(d,remaining),nx=d>1e-6?p.x+dx/d*step:p.x,ny=d>1e-6?p.y+dy/d*step:p.y;
    // rules 282 (review_repairs.ts, part route): a site laid across the route since it was planned is not walked through
    if (hasReviewRepair(world, 'route') && (a.data.solidReplans ?? 0) < ROUTE_REPLANS && enteringSolid(world, p, a, nx, ny)) {
      a.data.solidReplans = (a.data.solidReplans ?? 0) + 1;
      if (!planPath(world, p, a)) { a.blocked = 'path blocked'; return 'blocked'; }
      return 'moving';
    }
    if(hasFloodAccess(world)&&(!a.data.floodRetreat||!floodMovementBlocked(world,p,p.x,p.y))&&floodMovementBlocked(world,p,nx,ny)){
      observeFlood(world,p);
      if(a.data.floodObservedAt===undefined){a.data.floodObservedAt=world.tick;addLog(world,p,'work',`Saw flood-affected ground ahead during “${a.label}”; looking for a safe route.`);}
      if(!planPath(world,p,a))return failedTravelPath(world,p,a,true);
      // The encounter is retained in the activity and personal log. A successful new
      // route is not a current blocker while the traveller is moving around it.
      a.blocked='';return 'moving';
    }
    if (d > 1e-6) p.heading = turnToward(p.heading, Math.atan2(dy, dx), TURN_RATE * 1.3);
    if (d <= remaining) {
      p.x = wx;
      p.y = wy;
      remaining -= d;
      moved += d;
      a.pi += 2;
    } else {
      p.x += (dx / d) * remaining;
      p.y += (dy / d) * remaining;
      moved += remaining;
      remaining = 0;
    }
  }
  wearTile(world, p.x, p.y);
  // stuck detection
  if ((world.tick - a.start) % 24 === 23) {
    if (hyp(p.x - a.lastX, p.y - a.lastY) < 0.35) {
      a.stuck++;
      if (a.stuck >= 2) {
        a.stuck = 0;
        a.pathTries++;
        if (a.pathTries > 4 || !planPath(world, p, a)) {
          a.blocked = 'path blocked';
          return 'blocked';
        }
      }
    } else a.stuck = 0;
    a.lastX = p.x;
    a.lastY = p.y;
  }
  return a.pi >= a.path.length && !a.data.floodRetreat ? 'arrived' : 'moving';
}

// ───────────────────────── lifecycle of an activity ─────────────────────────
export function startActivity(world: World, p: Person, a: Activity): void {
  prepareDirectAttempt(world,p,a);
  recordStartNeeds(world, p, a); // rules 265 (trip_kept.ts): the needs it began with, for review to hold a start gate at
  if (p.activity) endActivity(world, p, 'interrupted', 'switched to something else');
  p.activity = a;
  if (a.kind === 'socialize') approachStarted(world, a.targetId);
  recallOnStart(world,p,a); // rules 328 (rules_328.ts): starting something at a remembered place in its area brings the memory back
  startCareJourney(world,p,a);
  if (hasLayoutClaims(world) && a.kind === 'plan_site') {
    const blocked = layoutClaimBlock(world, p, a);
    if (blocked) { endActivity(world, p, 'failed', blocked); return; }
    a.data.layoutClaimed = true;
  }
  const home = interiorTarget(world, a);
  if (home) {
    a.data.homeEntry = true;
    const d = doorPoint(home);
    a.spotX = d.x; a.spotY = d.y;
    a.path = []; a.pi = 0; a.pathTries = 0;
    a.phase = p.indoors === home.id ? 'work' : 'travel';
  } else if (indoorHome(world, p) && staysIndoors(world, p, a)) {
    a.phase = 'work';
  } else if (indoorHome(world, p) && !staysIndoors(world, p, a)) {
    // Even a "here" action must leave before its handler may mutate anything.
    a.data.indoorHere = a.phase === 'work';
    a.phase = 'travel';
    a.path = []; a.pi = 0; a.pathTries = 0;
  }
  a.start = world.tick;
  a.lastX = p.x;
  a.lastY = p.y;
  recordRouteDeparture(world,p,a);
  if (p.activity === a) takeTravelPortion(world, p, a);
  p.nextThink = world.tick + REVIEW_EVERY + Math.floor(hashUnit(p.id, world.tick, 3) * 18);
  world.hooks?.onActivityStart?.(p, a);
  if (a.phase === 'work') beginWork(world, p, a);
  else {
    const dist = hyp(a.spotX - p.x, a.spotY - p.y);
    p.pose = a.data.run ? 'run' : dist < 0.2 ? 'stand' : 'walk';
  }
}

function beginWork(world: World, p: Person, a: Activity): void {
  const careRefused=arriveForResidentCare(world,p,a);
  if(careRefused){endActivity(world,p,'failed',careRefused);return;}
  const home = interiorTarget(world, a);
  if (hasHabitation(world) && a.data.homeEntry && !home) {
    endActivity(world, p, 'failed', 'the home is no longer there'); return;
  }
  if (hasHabitation(world) && a.targetType === 'person') {
    const q = world.byId.get(a.targetId);
    if (q?.ent === 'person' && (p.indoors ?? 0) !== (q.indoors ?? 0)) {
      endActivity(world, p, 'failed', 'they are inside a different space'); return;
    }
  }
  if (home) {
    const refused = enterHome(world, p, home);
    if (refused) { endActivity(world, p, 'failed', refused); return; }
    a.label = (a.kind === 'sleep' ? 'Sleeping' : a.kind === 'flee' ? 'Taking refuge' : a.kind === 'drink' ? 'Drinking stored water' : a.kind==='fuel_fire'?'Tending the hearth': a.kind === 'deposit' ? 'Storing winter fuel' : 'Resting') + ' inside the ' + home.type;
  }
  a.phase = 'work';
  a.progress = 0;
  a.pprogress = 0;
  a.blocked = '';
  const h = handlerOf(a.kind);
  if (h?.begin) {
    const err = h.begin(world, p, a);
    if (typeof err === 'string') {
      endActivity(world, p, 'failed', err);
      return;
    }
  }
  if (p.activity === a && h) {correctPromiseApproach(world,p,a);p.pose = h.pose(a);}
  if (p.activity === a) putCountBack(world, p, a); // rules 233 (picked_up.ts)
  if (p.activity === a) standUnderLeanTo(world, p, a);
  if (p.activity === a) beginWarmthExperience(world, p, a);
}

/** Rules 319 (rules_319.ts, part stand): sleep or warmth at a lean-to is on the shelter tile occupancy already counts. */
function standUnderLeanTo(world: World, p: Person, a: Activity): void {
  if (!has319(world, 'stand')) return;
  if (a.kind !== 'sleep' && !(a.kind === 'rest' && a.need === 'warmth')) return;
  const e = world.byId.get(a.targetId);
  if (!e || e.ent !== 'building' || e.type !== 'lean_to' || e.condition <= 0) return;
  const x = e.x + e.w / 2;
  const y = e.y + e.h / 2;
  p.x = x;
  p.y = y;
  p.px = x;
  p.py = y;
  a.spotX = x;
  a.spotY = y;
}

/** Single place where activities end: every claim is released, the outcome is recorded. */
export function endActivity(world: World, p: Person, outcome: 'success' | 'failed' | 'interrupted' | 'partial', detail: string): void {
  const a = p.activity;
  if (!a) return;
  detail = finishWarmthExperience(world, p, a, outcome, detail);
  // time under shelter is credited to the plan it served before the activity is let go of (rest and sleep alike)
  if(!hasLivedLife(world))creditShelterFrom(p, a);
  // and what a gathering trip came to is written into the person's own estimate of what that kind of work pays them
  recordPay(world, p, a,outcome);
  recordOccupationalWork(world,p,a,outcome);
  recordRoutine(world,p,a,outcome,detail);
  // rules 327 (rules_327.ts): a failure in an area is an appraisal record; a completion only adds to that area's fatigue
  appraiseEnd(world,p,a,outcome,detail);
  noteExposure(world,p,a,outcome);
  noteFelt(world,p,a,outcome); // lab experiment (own_making.ts)
  noteMakingEnd(world,p,a,outcome,detail); // lab experiment (own_making.ts)
  noticeUse(world,p,a); // rules 377 (useful_work.ts): a builder in sight sees what somebody got from their building
  recordJourney(world,p,a,outcome,detail);
  endCareAcquisition(world,p,a,outcome,detail);
  releaseClaims(world, a.claims);
  p.activity = null;
  const h = handlerOf(a.kind);
  if (h?.onEnd) h.onEnd(world, p, a, outcome, detail);
  finishTaskAttempt(world,p,a,outcome,detail);
  recordPromiseAttempt(world,p,a,outcome,detail);
  recordRouteFailure(world,p,a,outcome,detail);
  // anti-thrash: an option that just failed outright (or achieved nothing) is not re-picked straight away
  const optKey = a.data.optKey as string | undefined;
  if (optKey && (outcome === 'failed' || (outcome === 'partial' && a.cycle === 0 && a.progress < 4))) p.cooldowns['opt:' + optKey] = world.tick + 80;
  if (a.kind !== 'converse' || outcome !== 'success' || a.data.childhoodResult) setResult(world, p, a.label, outcome, detail);
  closeDecision(world, p, a, outcome, detail);
  if (outcome === 'failed' && !a.data.logged) addLog(world, p, 'work', `Gave up “${a.label}”: ${detail}.`);
  if (p.pose !== 'sleep' || outcome !== 'interrupted') p.pose = 'stand';
  p.nextThink = world.tick;
  world.hooks?.onActivityEnd?.(p, a, outcome, detail);
}

/** Drop whatever is going on (e.g., death, fleeing) and release everything. */
export function abortActivity(world: World, p: Person, detail: string): void {
  if (p.activity) endActivity(world, p, 'interrupted', detail);
  if (p.suspended) {
    releaseClaims(world, p.suspended.claims);
    p.suspended = null;
  }
}

/** End only the acquisition tied to this now-invalid care purpose. */
export function cancelCareAcquisition(world:World,p:Person,to:number,seen:number,reason:string):void{
 const matches=(a:Activity|null)=>a?.data.careSupply?.to===to&&a.data.careSupply.seen===seen;
 if(matches(p.activity))endActivity(world,p,'interrupted',reason);
 if(matches(p.suspended)){
  const held=p.suspended!;releaseClaims(world,held.claims);p.suspended=null;
  // Rules 155: a paused acquisition stopped this way ends through the common path (rules 116), like the request cancellation in social.ts.
  if(runsRulesVersion(world,155)&&hasSuspendedEndings(world))endSuspended(world,p,held,'interrupted',reason);
 }
}

export function stepActivity(world: World, p: Person): void {
  const a = p.activity;
  if (!a) return;
  sampleSpell(world, p, a); // lab experiment (own_making.ts)
  if (world.tick > a.expire && !isBoundedNightWait(world, a)) {
    endActivity(world, p, a.cycle > 0 ? 'partial' : 'failed', 'took too long');
    return;
  }
  if (hasHabitation(world)) {
    if (a.data.homeEntry && !interiorTarget(world, a)) {
      endActivity(world, p, 'failed', 'the home is no longer there'); return;
    }
    const before = p.indoors;
    const blocked = prepareIndoorActivity(world, p, a);
    if (blocked) { a.blocked = blocked; p.pose = 'stand'; return; }
    if (before && !p.indoors) {
      a.path = []; a.pi = 0; a.pathTries = 0;
      if (a.data.indoorHere) {
        delete a.data.indoorHere;
        beginWork(world, p, a);
        if (p.activity !== a) return;
      }
    }
    if (p.indoors && staysIndoors(world, p, a) && a.phase === 'travel') {
      beginWork(world, p, a);
      if (p.activity !== a) return;
    }
    if (a.targetType === 'person' && !(a.phase === 'travel' && isResidentCareJourney(world,a))) {
      const q = world.byId.get(a.targetId);
      if (q?.ent === 'person' && (p.indoors ?? 0) !== (q.indoors ?? 0)) {
        endActivity(world, p, 'failed', 'they are inside a different space'); return;
      }
    }
  }
  const h = handlerOf(a.kind);
  if (!h) {
    endActivity(world, p, 'failed', 'unknown activity');
    return;
  }
  if(!p.indoors&&a.phase==='work'&&floodMovementBlocked(world,p,p.x,p.y)){
    // Completed transfers/work remain in their real owners. An unfinished cycle must be
    // physically restarted after return; it cannot keep claiming or working across retreat.
    releaseClaims(world,a.claims);a.claims=[];a.phase='travel';a.path=[];a.pi=0;a.pathTries=0;
    a.data.floodInterruptedWorkAt=world.tick;observeFlood(world,p);
    addLog(world,p,'work',`Flood-affected ground interrupted “${a.label}”; retreating with completed work retained.`);
  }
  // Rules 316: after the reply, stay facing for a beat. A walk that the reply itself started
  // (hide-and-seek) is put back when the beat ends. Rules 315 never enters this.
  if (hasCloseTalk(world)) {
    const held = replyHeld(world, p);
    if (a.data.partnerGone && a.kind === 'converse') {
      delete a.data.partnerGone;
      endActivity(world, p, 'interrupted', 'they are gone');
      return;
    }
    if (held && a.kind === 'converse') {
      if (a.phase === 'travel' && a.data.replyTravel == null) {
        a.data.replyTravel = { spotX: a.spotX, spotY: a.spotY, run: a.data.run === true, hideLeg: a.data.hideLeg === true };
      }
      a.phase = 'work';
      a.path = [];
      a.pi = 0;
      faceToward(p, held.x, held.y, 3);
      p.pose = 'talk';
      return;
    }
    const parked = a.data.replyTravel as { spotX: number; spotY: number; run: boolean; hideLeg: boolean } | undefined;
    if (!held && a.kind === 'converse' && parked) {
      delete a.data.replyTravel;
      a.phase = 'travel';
      a.spotX = parked.spotX;
      a.spotY = parked.spotY;
      a.path = [];
      a.pi = 0;
      a.pathTries = 0;
      a.data.run = parked.run;
      if (parked.hideLeg) a.data.hideLeg = true;
    }
  }
  if (a.phase === 'travel') {
    const waiting = h.travelBlocker?.(world,p,a);
    if (waiting) { a.blocked=waiting; p.pose='stand'; return; }
    if (h.travelBlocker) a.blocked='';
    // Rules 316: the person being walked up to waits, once the speaker is close, so they meet.
    if (hasCloseTalk(world) && a.kind !== 'socialize' && a.kind !== 'flee' && a.kind !== 'converse') {
      const speaker = approachingSpeaker(world, p);
      if (speaker) {
        faceToward(p, speaker.x, speaker.y, 3);
        p.pose = 'stand';
        return;
      }
    }
    const r = stepTravel(world, p, a);
    if (r === 'blocked') {
      endActivity(world, p, 'failed', a.blocked || 'path blocked');
      return;
    }
    if (r === 'moving') {
      p.pose = a.data.floodWaitSince!==undefined ? 'stand' : a.data.run ? 'run' : 'walk';
      return;
    }
    p.pose = 'stand';
    recordRouteArrival(world,p,a);
    beginWork(world, p, a);
    if (p.activity !== a) return;
    // a multi-leg handler (a cart going out to the load) may have sent it travelling again: nothing is done until it gets there
    if (a.phase === 'travel') {
      p.pose = a.data.run ? 'run' : 'walk';
      return;
    }
  }
  // A controller may have asked for a bounded spell of this action. This only ever ends it sooner than it would have ended;
  // danger and critical needs keep overriding through their own paths, and the engine still charges every tick actually worked.
  const lim = a.data.limit as Record<string, number> | undefined;
  if (lim && lim.ticks !== undefined) {
    a.data.spent = ((a.data.spent as number) ?? 0) + 1;
    if ((a.data.spent as number) > lim.ticks) {
      endActivity(world, p, a.data.workScope ? 'partial' : 'success', a.data.workScope ? `completed the planned ${lim.ticks}-tick work spell; unfinished work remains at the place` : `stopped after the ${lim.ticks} ticks asked for`);
      return;
    }
  }
  a.pprogress = a.progress;
  noteWarmthExperience(world, p, a);
  const res = h.work(world, p, a);
  if (p.activity !== a) return; // handler ended it itself
  if (res === 'continue') {
    p.pose = h.pose(a);
    return;
  }
  if (res === 'done') {
    endActivity(world, p, 'success', a.blocked || 'done');
    return;
  }
  if (res.startsWith('fail:')) {
    endActivity(world, p, 'failed', res.slice(5));
    return;
  }
  endActivity(world, p, 'partial', res.slice(8));
}

/**
 * Put the current activity on hold (someone started talking to this person).
 * Claims are released; on resume the activity re-arrives and re-claims what it needs.
 */
export function suspendActivity(world: World, p: Person): void {
  const a = p.activity;
  if (!a) return;
  pauseHomePatch(world, p, a);
  noteBroken(a);
  // the progress below is about to be thrown away: credit what it was worth first, or a broken night would count for nothing
  if(!hasLivedLife(world))creditShelterFrom(p, a);
  releaseClaims(world, a.claims);
  if (a.phase === 'work' && !hasOccasionRecovery(world,a)) {
    keepCount(world, p, a); // rules 233 (picked_up.ts): how far the piece in hand had got is kept through the hold
    a.phase = 'travel';
    a.path = [];
    a.pi = 0;
    a.pathTries = 0;
    a.progress = 0;
    a.pprogress = 0;
  }
  // rules 374 (R16): the card says when work was put aside, not when it was begun
  if (hasReviewFix(world, 'escape')) a.data.heldAt = world.tick;
  p.suspended = a;
  p.activity = null;
}

/**
 * End an activity that is not the current one (it was paused) through the single ending path (rules 116, `suspended_endings.ts`).
 * The caller has already taken it off `p.suspended`. Whatever the person is doing now (a conversation) is put back unchanged, with
 * its pose and next-think time, so only the paused work's own records move.
 */
export function endSuspended(world: World, p: Person, a: Activity, outcome: 'failed' | 'interrupted' | 'partial', detail: string): void {
  const current = p.activity, pose = p.pose, nextThink = p.nextThink;
  p.activity = a;
  endActivity(world, p, outcome, detail);
  if (current) { p.activity = current; p.pose = pose; p.nextThink = nextThink; }
}

/** Pick up a suspended activity again if it is still valid. Returns true if resumed. */
export function resumeSuspended(world: World, p: Person): boolean {
  const a = p.suspended;
  if (!a) return false;
  p.suspended = null;
  if (p.activity) return false;
  if (hasOccasionRecovery(world,a)) {
    const failure=occasionResumeFailure(world,p,a);
    if(failure){p.activity=a;endActivity(world,p,'interrupted',failure);return false;}
  } else if (hasSuspendedEndings(world)) {
    const failure = ordinaryResumeFailure(world, a, isBoundedNightWait(world, a));
    if (failure) { endSuspended(world, p, a, failure.outcome, failure.detail); return false; }
  } else {
    if (world.tick > a.expire && !isBoundedNightWait(world, a)) return false;
    if (a.targetId && a.targetType !== 'person' && a.targetType !== 'tile' && !world.byId.has(a.targetId) && !isBoundedNightWait(world, a)) return false;
  }
  p.activity = a;
  if (a.kind === 'socialize') approachStarted(world, a.targetId);
  if (hasLayoutClaims(world) && a.kind === 'plan_site') {
    const blocked = layoutClaimBlock(world, p, a);
    if (blocked) { endActivity(world, p, 'failed', blocked); return false; }
    a.data.layoutClaimed = true;
  }
  a.lastX = p.x;
  a.lastY = p.y;
  a.stuck = 0;
  p.pose = 'stand';
  p.nextThink = world.tick + 20;
  return true;
}

export function canInterruptForTalk(p: Person): number {
  if (p.indoors) return 0;
  if (p.pose === 'sleep' || p.pose === 'run' || p.pose === 'fear') return 0;
  const a = p.activity;
  if (!a) return 1;
  if (a.kind === 'converse' || a.kind === 'flee' || a.kind === 'argue') return 0;
  const h = handlerOf(a.kind);
  const base = h ? h.availability : 0.4;
  if (a.phase === 'travel') return Math.max(base, 0.55);
  return base;
}
