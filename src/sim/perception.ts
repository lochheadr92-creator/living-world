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
import { hasVisibleNeed, STARVING_BELOW, PARCHED_BELOW } from './visible_need';
import { waterSupplyNear } from './water_access';
import { observeFlood } from './flood';
import { SENSE_RADIUS } from './constants';
import { indoorHome, sameSpace } from './habitation';
import { ACCESS_CELL, delBelief, learn, observe, putBelief, snapshotEntity, waterBeliefId } from './knowledge';
import { noteCraftSeen } from './mending';
import { isRich } from './mood';
import { rememberRoomContact } from './resident_contact';
import { stageOf } from './people';
import { probe } from './probe';
import { visibleWork } from './trade';
import { distToFootprint, gridQuery, isWaterAccess } from './registry';
import type { Animal, Building, ItemKind, Person, SeenEntity, World } from './types';

import { hyp } from './util';
export function nearLitFire(world: World, x: number, y: number, r: number): Building | null {
  let best: Building | null = null;
  let bd = r;
  for (const b of world.buildings) {
    if (b.type !== 'fire' || b.fuel <= 0) continue;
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

function describeSeenPerson(world: World, e: Person): SeenEntity {
  const carrying: ItemKind[] = [];
  // In a rich world a watcher also sees the difference between somebody carrying a thing and somebody carrying an armful of it.
  // Nothing else is added, and an authored world's `seen` is exactly the record it always was.
  const rich = isRich(world);
  const plenty: ItemKind[] | undefined = rich ? [] : undefined;
  const work = rich ? visibleWork(world, e) : null;
  for (const k of CARRY_KEYS) {
    const n = e.inv[k] ?? 0;
    if (n > 0) carrying.push(k);
    if (plenty && n > 1) plenty.push(k);
  }
  return {
    id: e.id,
    ent: 'person',
    x: e.x,
    y: e.y,
    hungry: e.needs.hunger < 42,
    thirsty: e.needs.thirst < 40,
    tired: e.needs.energy < 25,
    cold: e.needs.warmth < 35,
    hurt: e.health < 60,
    ...(hasFeverSign(world) && looksFeverish(e) ? { feverish: true } : {}),
    ...(hasVisibleNeed(world) && e.needs.hunger < STARVING_BELOW ? { starving: true } : {}),
    ...(hasVisibleNeed(world) && e.needs.thirst < PARCHED_BELOW ? { parched: true } : {}),
    child: stageOf(world, e) === 'child',
    carrying,
    ...(plenty && plenty.length ? { plenty } : {}),
    ...(work ? { work } : {}),
    ...(e.activity?.data.walk && hasCourting(world) ? { walkingOut: true } : {}), // rules 260 (courting.ts)
    ...(e.activity?.data.lyingIn !== undefined && hasBirthHelp(world) ? { lyingIn: true } : {}), // rules 261 (birth_help.ts)
    ...(e.activity?.data.vigil !== undefined && hasVigil(world) ? { sittingUp: true } : {}), // rules 261 (vigil.ts)
    ...((e.activity?.data.grief !== undefined && hasGriefSitting(world)) || (e.activity?.data.settle !== undefined && hasSettling(world)) ? { sittingWith: true } : {}), // rules 263 (grief_sit.ts, settle_child.ts)
    ...(e.activity?.data.fetch?.found !== undefined && hasFetching(world) ? { fetching: true } : {}), // rules 264 (fetch_home.ts)
    asleep: e.pose === 'sleep',
    act: e.activity ? e.activity.kind : '',
    busyTalking: e.convId !== 0,
  };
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
 */
export function perceive(world: World, p: Person): void {
  if (p.reunion) lapseReunion(world, p); // rules 262 (reunion.ts)
  observeFlood(world,p);
  const r = senseRadius(world, p);
  p.seen.length = 0;
  let fresh = 0;
  const home = indoorHome(world, p);
  if (home) {
    if (observe(world, p, home)) fresh++;
    for (const q of world.persons) {
      if (q !== p && q.alive && sameSpace(world, p, q)) {
        const seen=describeSeenPerson(world,q);p.seen.push(seen);rememberRoomContact(world,p,seen,q.hhId===p.hhId,q.name);
        rememberSigns(world,p,seen); // rules 106: a sight indoors keeps how they looked as a sight outdoors does
        noteCraftSeen(world, p, seen, q); // rules 295 (mending.ts): somebody known, seen at craft work, is remembered for it
      }
    }
    p.lastPercept = { tick: world.tick, seen: p.seen.length, newBeliefs: fresh };
    return;
  }

  gridQuery(world.grid, p.x, p.y, r + 2.5, (e) => {
    if (distToFootprint(e, p.x, p.y) > r) return;
    if (e.ent === 'source' && e.type === 'tree' && e.amount < 1) return;
    if (probe.on) probe.perceiveStatic++;
    if (observe(world, p, e)) fresh++;
  });

  gridQuery(world.pgrid, p.x, p.y, r + 1, (e) => {
    if (e === p) return;
    if (e.ent === 'person') {
      if (!e.alive) return;
      if (!sameSpace(world, p, e)) return;
      if (hyp(e.x - p.x, e.y - p.y) > r) return;
      const seenPerson = describeSeenPerson(world, e);
      p.seen.push(seenPerson);
      const before = p.whereabouts[e.id]; // rules 262 (reunion.ts): their own last sighting, read before this one replaces it
      p.whereabouts[e.id] = { x: e.x, y: e.y, tick: world.tick };
      noteReunion(world, p, e, before);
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

  // coarse water-access cells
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
      putBelief(p, { id, kind: 'water', x: tx + 0.5, y: ty + 0.5, amount: 0, max: 0, seen: world.tick, src: 'seen', from: 0, learned: old ? old.learned : world.tick, ...(supply?{waterSupply:supply}:{}) });
    }
  }

  stampExplored(world, p, r);
  p.lastPercept = { tick: world.tick, seen: p.seen.length, newBeliefs: fresh };
  if (probe.on) {
    probe.perceives++;
    probe.perceiveMobile += p.seen.length;
    probe.perceiveFresh += fresh;
  }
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
  for (const key of Object.keys(p.beliefs)) {
    const id = Number(key);
    const b = p.beliefs[id];
    if (b.kind === 'danger') {
      if (world.tick - b.seen > 1600) delBelief(p, id);
      else if (b.amount > 0 && hyp(b.x - p.x, b.y - p.y) < r && !p.seen.some((s) => s.id === id)) b.amount = 0; // they looked, it is gone
      continue;
    }
    if (b.kind === 'water' || b.kind === 'flood') continue;
    if (!world.byId.has(id)) {
      if (hyp(b.x - p.x, b.y - p.y) < r) {observePromiseTarget(world,p,id,b.x,b.y);delBelief(p, id);}
    }
  }
}
