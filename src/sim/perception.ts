import { meetChild } from './family_news';
import { hasStockCost } from './stock_cost';
import { lostHome } from './wellbeing';
import { FARM_FOODS } from './constants';
import {runsRulesVersion} from './rulesversion';
import {hasPromiseTargets,observePromiseTarget} from './promise_targets';
import { rememberSigns } from './remembered_need';
import { hasFeverSign, looksFeverish } from './fever_sign';
import { hasCourting } from './meeting';
import { hasBirthHelp, hasVigil } from './hearth_scenes';
import { hasGriefSitting, hasSettling } from './kin_scenes';
import { hasFetching } from './together_scenes';
import { lapseReunion, noteReunion } from './reunion';
import { hasVisibleNeed, STARVING_BELOW, PARCHED_BELOW, HUNGRY_BELOW, THIRSTY_BELOW } from './visible_need';
import { waterSupplyNear } from './water_access';
import { observeFlood } from './flood';
import { SENSE_RADIUS } from './constants';
import { indoorHome, sameSpace } from './habitation';
import { ACCESS_CELL, delBelief, learn, observe, putBelief, snapshotEntity, waterBeliefId, type Look } from './knowledge';
import { doubtsSource } from './source_learning';
import { noteCraftSeen } from './mending';
import { isRich } from './mood';
import { rememberRoomContact } from './resident_contact';
import { stageOf } from './people';
import { probe } from './probe';
import { visibleWork } from './trade';
import { noteBeliefWrite } from './transmission';
import { firesOf, gridQuery, gridQueryStanding, isWaterAccess } from './registry';
import { markHolders } from './toolreg';
import type { Animal, BeliefKind, Building, ItemKind, Person, SeenEntity, World } from './types';

import { hyp } from './util';
export function nearLitFire(world: World, x: number, y: number, r: number): Building | null {
  let best: Building | null = null;
  let bd = r;
  for (const b of firesOf(world)) {
    if (b.fuel <= 0) continue;
    const d = hyp(b.x + 0.5 - x, b.y + 0.5 - y);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best;
}

/** How far a person can see right now: reduced by darkness and bad weather, extended near firelight. */
export function senseRadius(world: World, p: Person): number {
  let light = world.light;
  if (light < 0.8 && nearLitFire(world, p.x, p.y, 7)) light = Math.max(light, 0.85);
  let r = SENSE_RADIUS * (0.5 + 0.5 * light);
  r *= 1 - 0.14 * world.weather.rain - 0.12 * world.weather.storm;
  if (stageOf(world, p) === 'child') r *= 0.88;
  return r;
}

const CARRY_KEYS: ItemKind[] = ['berries', 'fruit', 'fish', 'grain', 'bread', 'meat', 'seeds', 'water', 'wood', 'stone', 'clay', 'ore', 'planks', 'handles', 'bricks', 'charcoal', 'iron', 'flour', 'axe', 'pick', 'hoe', 'basket', 'hammer', 'saw', 'jar', 'spear', 'dried_fish', 'smoked_fish', 'dried_meat', 'smoked_meat', 'rendered_fat', ...FARM_FOODS, 'fibre', 'garment', 'blanket', 'bedding'];

// Requests can pick the first food the observer saw. Preserve the existing
// display order regardless of the order in which the person acquired it.
const carryOrder = new Map(CARRY_KEYS.map((kind, index) => [kind, index]));

function describeSeenPerson(world: World, e: Person): SeenEntity {
  const carrying: ItemKind[] = [];
  // In a rich world a watcher also sees the difference between somebody carrying a thing and somebody carrying an armful of it.
  // Nothing else is added, and an authored world's `seen` is exactly the record it always was.
  const rich = isRich(world);
  const plenty: ItemKind[] | undefined = rich ? [] : undefined;
  const work = rich ? visibleWork(world, e) : null;
  if (plenty && hasStockCost(world)) {
    // Re-read the actual load at each encounter. Items can move between
    // two observations even within one tick.
    for (const field in e.inv) {
      const k = field as ItemKind;
      if (!((e.inv[k] ?? 0) > 0)) continue;
      const rank = carryOrder.get(k);
      if (rank === undefined) continue;
      // put it in its place among the few already found
      let i = carrying.length;
      for (; i > 0 && carryOrder.get(carrying[i - 1])! > rank; i--) carrying[i] = carrying[i - 1];
      carrying[i] = k;
    }
    for (let i = 0; i < carrying.length; i++) if (e.inv[carrying[i]]! > 1) plenty.push(carrying[i]);
  } else for (const k of CARRY_KEYS) {
    const n = e.inv[k] ?? 0;
    if (n > 0) carrying.push(k);
    if (plenty && n > 1) plenty.push(k);
  }
  // Written field by field, in the order a saved sight has always had: this runs for every pair of people in view of each other,
  // and the optional signs were each a temporary object to be spread, nearly always an empty one.
  const needs = e.needs, a = e.activity;
  const seen = {
    id: e.id,
    ent: 'person',
    x: e.x,
    y: e.y,
    hungry: needs.hunger < HUNGRY_BELOW,
    thirsty: needs.thirst < THIRSTY_BELOW,
    tired: needs.energy < 25,
    cold: needs.warmth < 35,
    hurt: e.health < 60,
  } as SeenEntity;
  if (e.illness && hasFeverSign(world) && looksFeverish(e)) seen.feverish = true;
  if (needs.hunger < STARVING_BELOW && hasVisibleNeed(world)) seen.starving = true;
  if (needs.thirst < PARCHED_BELOW && hasVisibleNeed(world)) seen.parched = true;
  seen.child = stageOf(world, e) === 'child';
  seen.carrying = carrying;
  if (plenty && plenty.length) seen.plenty = plenty;
  if (work) seen.work = work;
  if (a) {
    const d = a.data;
    if (d.walk && hasCourting(world)) seen.walkingOut = true; // rules 260 (courting.ts)
    if (d.lyingIn !== undefined && hasBirthHelp(world)) seen.lyingIn = true; // rules 261 (birth_help.ts)
    if (d.vigil !== undefined && hasVigil(world)) seen.sittingUp = true; // rules 261 (vigil.ts)
    if ((d.grief !== undefined && hasGriefSitting(world)) || (d.settle !== undefined && hasSettling(world))) seen.sittingWith = true; // rules 263 (grief_sit.ts, settle_child.ts)
    if (d.fetch?.found !== undefined && hasFetching(world)) seen.fetching = true; // rules 264 (fetch_home.ts)
  }
  seen.asleep = e.pose === 'sleep';
  seen.act = a ? a.kind : '';
  seen.busyTalking = e.convId !== 0;
  return seen;
}

function describeSeenAnimal(e: Animal): SeenEntity {
  return {
    id: e.id,
    ent: 'animal',
    x: e.x,
    y: e.y,
    hungry: false,
    thirsty: false,
    tired: false,
    cold: false,
    hurt: false,
    child: false,
    carrying: [],
    asleep: false,
    act: '',
    busyTalking: false,
  };
}

/** Mark the map tiles around a person as explored. */
export function stampExplored(world: World, p: Person, r: number): void {
  const cx = Math.floor(p.x);
  const cy = Math.floor(p.y);
  if (Math.abs(cx - p.stampX) + Math.abs(cy - p.stampY) < 2) return;
  p.stampX = cx;
  p.stampY = cy;
  const R = Math.ceil(r);
  const r2 = r * r;
  const W = world.W;
  for (let dy = -R; dy <= R; dy++) {
    const yy = cy + dy;
    if (yy < 0 || yy >= world.H) continue;
    for (let dx = -R; dx <= R; dx++) {
      const xx = cx + dx;
      if (xx < 0 || xx >= W) continue;
      if (dx * dx + dy * dy <= r2) p.explored[yy * W + xx] = 1;
    }
  }
}

/**
 * world state -> local perception.
 * Only things within the person's sensing radius become observations; everything seen is snapshotted into beliefs.
 * Without `places` only people, carts and animals are looked at (rules 369, look_turn.ts).
 */
export function perceive(world: World, p: Person, places = true): void {
  if (p.reunion) lapseReunion(world, p); // rules 262 (reunion.ts)
  observeFlood(world,p);
  const r = senseRadius(world, p);
  p.seen.length = 0;
  let fresh = 0;
  const home = indoorHome(world, p);
  if (home) {
    if (places && observe(world, p, home)) fresh++;
    for (const q of world.persons) {
      if (q !== p && q.alive && sameSpace(world, p, q)) {
        const seen=describeSeenPerson(world,q);p.seen.push(seen);rememberRoomContact(world,p,seen,q.hhId===p.hhId,q.name);
        meetChild(world, p, q);
        rememberSigns(world,p,seen); // rules 106: a sight indoors keeps how they looked as a sight outdoors does
        noteCraftSeen(world, p, seen, q); // rules 295 (mending.ts): somebody known, seen at craft work, is remembered for it
      }
    }
    p.lastPercept = { tick: world.tick, seen: p.seen.length, newBeliefs: fresh };
    return;
  }

  if (places) {
    const look: Look = { holds: markHolders(world), doubts: doubtsSource(world, p) };
    gridQueryStanding(world.grid, p.x, p.y, r, 2.5, (e) => {
      if (e.ent === 'source' && e.type === 'tree' && e.amount < 1) return;
      if (probe.on) probe.perceiveStatic++;
      if (observe(world, p, e, look)) fresh++;
    });
  }

  gridQuery(world.pgrid, p.x, p.y, r + 1, (e) => {
    if (e === p) return;
    if (e.ent === 'person') {
      if (!e.alive) return;
      if (!sameSpace(world, p, e)) return;
      if (hyp(e.x - p.x, e.y - p.y) > r) return;
      const seenPerson = describeSeenPerson(world, e);
      p.seen.push(seenPerson);
      meetChild(world, p, e);
      const before = p.whereabouts[e.id]; // rules 262 (reunion.ts): their own last sighting, read before this one replaces it
      noteReunion(world, p, e, before);
      if (before && before.from === undefined && before.room === undefined) {
        // their own earlier sighting of the same person out of doors is brought up to date where it stands
        before.x = e.x;
        before.y = e.y;
        before.tick = world.tick;
      } else p.whereabouts[e.id] = { x: e.x, y: e.y, tick: world.tick };
      // rules 106 (remembered_need.ts): how they looked goes with the note of where they were
      rememberSigns(world, p, seenPerson);
      noteCraftSeen(world, p, seenPerson, e); // rules 295 (mending.ts): somebody known, seen at craft work, is remembered for it
    } else if (e.ent === 'cart') {
      if (hyp(e.x - p.x, e.y - p.y) > r) return;
      if (observe(world, p, e)) fresh++;
    } else if (e.ent === 'animal') {
      if (hyp(e.x - p.x, e.y - p.y) > r) return;
      p.seen.push(describeSeenAnimal(e));
      // a deer (rich worlds only) is seen but is no danger to remember
      if(e.sheep){if(observe(world,p,e))fresh++;return;}
      if (e.type === 'deer') {if(world.settings.dynamics==='rich'&&runsRulesVersion(world,127)&&observe(world,p,e))fresh++;return;}
      const b = snapshotEntity(world, e, world.tick);
      if (b) {
        learn(p, b);
        fresh++;
      }
    }
  });

  if (places) fresh += lookAtShores(world, p, r);

  stampExplored(world, p, r);
  p.lastPercept = { tick: world.tick, seen: p.seen.length, newBeliefs: fresh };
  if (probe.on) {
    probe.perceives++;
    probe.perceiveMobile += p.seen.length;
    probe.perceiveFresh += fresh;
  }
}

/** The coarse water-access cells in sight. Returns how many were new to them. */
function lookAtShores(world: World, p: Person, r: number): number {
  let fresh = 0;
  const cw = Math.ceil(world.W / ACCESS_CELL);
  const c0x = Math.max(0, Math.floor((p.x - r) / ACCESS_CELL));
  const c1x = Math.min(cw - 1, Math.floor((p.x + r) / ACCESS_CELL));
  const c0y = Math.max(0, Math.floor((p.y - r) / ACCESS_CELL));
  const c1y = Math.min(Math.ceil(world.H / ACCESS_CELL) - 1, Math.floor((p.y + r) / ACCESS_CELL));
  for (let cy = c0y; cy <= c1y; cy++) {
    for (let cx = c0x; cx <= c1x; cx++) {
      const idx = cy * cw + cx;
      let t = world.accessCell[idx];
      if (t < 0) continue;
      if (world.solid[t]) {
        // something has been built (or has grown) on the remembered shore tile: find the shore tile that is now usable
        t = refreshAccessCell(world, idx);
        if (t < 0) continue;
      }
      const tx = t % world.W;
      const ty = Math.floor(t / world.W);
      if (hyp(tx + 0.5 - p.x, ty + 0.5 - p.y) > r) continue;
      const id = waterBeliefId(world, idx);
      const old = p.beliefs[id];
      if (!old) fresh++;
      const supply=waterSupplyNear(world,tx+0.5,ty+0.5);
      if (old && old.kind === 'water' && old.src === 'seen' && old.from === 0 && old.origin === undefined && old.hops === undefined && !old.waterSupply === !supply) {
        // the same shore seen again (knowledge.ts, "looking again"): `learned` keeps its first date, as below
        old.x = tx + 0.5;
        old.y = ty + 0.5;
        old.seen = world.tick;
        if (supply) old.waterSupply = supply;
        noteBeliefWrite();
        continue;
      }
      putBelief(p, { id, kind: 'water', x: tx + 0.5, y: ty + 0.5, amount: 0, max: 0, seen: world.tick, src: 'seen', from: 0, learned: old ? old.learned : world.tick, ...(supply?{waterSupply:supply}:{}) });
    }
  }
  return fresh;
}

/** Re-pick the usable shore tile of one coarse cell (the old one was built over). Returns its index, or -1 if the cell has no shore left. */
export function refreshAccessCell(world: World, cellIdx: number): number {
  const cw = Math.ceil(world.W / ACCESS_CELL);
  const cx = cellIdx % cw;
  const cy = Math.floor(cellIdx / cw);
  const mx = cx * ACCESS_CELL + ACCESS_CELL / 2;
  const my = cy * ACCESS_CELL + ACCESS_CELL / 2;
  let best = -1;
  let bd = 1e9;
  for (let y = cy * ACCESS_CELL; y < Math.min(world.H, (cy + 1) * ACCESS_CELL); y++) {
    for (let x = cx * ACCESS_CELL; x < Math.min(world.W, (cx + 1) * ACCESS_CELL); x++) {
      if (!isWaterAccess(world, x, y)) continue;
      const d = hyp(x + 0.5 - mx, y + 0.5 - my);
      if (d < bd) {
        bd = d;
        best = y * world.W + x;
      }
    }
  }
  world.accessCell[cellIdx] = best;
  return best;
}

/**
 * Housekeeping on memory: things that visibly no longer exist are forgotten, and old danger sightings fade.
 * A person only notices a change if they are close enough to see the spot again.
 */
export function refreshBeliefs(world: World, p: Person): void {
  if(hasPromiseTargets(world)&&(p.pose==='sleep'||p.activity?.kind==='sleep'))return;
  if (indoorHome(world, p)) return; // cannot inspect the outside world through walls
  const r = senseRadius(world, p) * 0.92;
  // Read through the per-kind index: nothing here concerns water or floods, and nothing is changed while a list is being read.
  const faded: number[] = [], gone: number[] = [];
  for (const id of p.bykind.danger ?? []) {
    const b = p.beliefs[id];
    if (world.tick - b.seen > 1600) faded.push(id);
    else if (b.amount > 0 && hyp(b.x - p.x, b.y - p.y) < r && !p.seen.some((s) => s.id === id)) b.amount = 0; // they looked, it is gone
  }
  for (const kind in p.bykind) {
    if (kind === 'danger' || kind === 'water' || kind === 'flood') continue;
    const ids = p.bykind[kind as BeliefKind]!;
    for (let i = 0; i < ids.length; i++) {
      if (world.byId.has(ids[i])) continue;
      const b = p.beliefs[ids[i]];
      if (hyp(b.x - p.x, b.y - p.y) < r) gone.push(ids[i]);
    }
  }
  for (const id of faded) delBelief(p, id);
  // Each loss can be noted in the person's own record, so they are taken in the order of the memory itself: lowest id first.
  if (gone.length > 1) gone.sort((a, b) => a - b);
  for (const id of gone) {
    const b = p.beliefs[id];
    lostHome(world,p,id);observePromiseTarget(world,p,id,b.x,b.y);delBelief(p, id);
  }
}
