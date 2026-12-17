// Scenery Phase 3, workshops show the batch they run (docs/SCENERY.md). Display only: nothing here is stored on the world, hashed or
// saved, and nothing reads the simulation's random stream. The kiln's smoke and mouth glow, the smithy's sparks, the stacks of bricks,
// charcoal, iron, offcuts and bread, and the sawdust that flies from the trestle were already drawn from real state (workstate.ts,
// effects.ts, the STOCK slots in buildings.ts) and are not drawn a second time. This file adds only what was missing:
//  - barrels at a brewery from its beer, and hay stacked at a barn from its hay (no stock, no pile; size in steps, capped);
//  - a quarry's cut face that deepens as the outcrop it works (ops.depositId) runs down, against that outcrop's own max;
//  - the hand mill's runner stone turning, only while someone is turning it;
//  - steam from the bakery oven's mouth while a batch bakes, and sawdust lying under the trestle while the timber yard is worked.
import { hashUnit } from '../sim/rng';
import type { Building, World } from '../sim/types';
import { workState } from './workstate';

/** where a pile stands, in the building's own footprint coordinates, and how high it is lifted (px) when stacked on others */
export interface PileSpot {
  fx: number;
  fy: number;
  z: number;
}

/** how many pieces a pile of `have` shows: none for none, one more for every `per`, never more than `max` */
export function pileCount(have: number, per: number, max: number): number {
  return have > 0 ? Math.min(max, Math.ceil(have / per)) : 0;
}

/** A brewing batch makes 4 beer; a barrel stands for up to 3 of it, four at most. */
export const BARRELS = { per: 3, max: 4 };
/** Barrels stand at the front right of the floor, clear of the vats, the trough and the door column. The fourth sits on two others. */
export const BARREL_SPOTS: readonly PileSpot[] = [
  { fx: 1.62, fy: 1.86, z: 0 },
  { fx: 1.9, fy: 1.66, z: 0 },
  { fx: 1.9, fy: 1.36, z: 0 },
  { fx: 1.76, fy: 1.76, z: 9 },
];

/** A barn holds 24; a stack stands for up to 4 hay, three at most. */
export const HAY = { per: 4, max: 3 };
/** Against the barn's front wall, right of its big door, the third stack on top of the first two. */
export const HAY_SPOTS: readonly PileSpot[] = [
  { fx: 2.32, fy: 1.92, z: 0 },
  { fx: 2.72, fy: 1.92, z: 0 },
  { fx: 2.52, fy: 1.92, z: 8 },
];

/** the barrels a brewery shows for the beer in its store (none for any other building) */
export function breweryBarrels(b: Building): readonly PileSpot[] {
  if (b.type !== 'brewery') return [];
  return BARREL_SPOTS.slice(0, pileCount(b.store.items.beer ?? 0, BARRELS.per, BARRELS.max));
}

/** the hay stacks a barn shows for the hay in its store (none for any other building) */
export function barnHay(b: Building): readonly PileSpot[] {
  if (b.type !== 'barn') return [];
  return HAY_SPOTS.slice(0, pileCount(b.store.items.hay ?? 0, HAY.per, HAY.max));
}

/**
 * Is a footprint point on or against the door? The door tile is (doorX, doorY), one tile wide, just in front of the footprint's
 * front-left corner (sim/buildings.ts doorFor), and the straight way in runs up that column to the front wall.
 */
export function onDoorway(b: Building, s: PileSpot): boolean {
  const dx = b.x + s.fx - b.doorX;
  const dy = b.y + s.fy - b.doorY;
  return dx >= -0.1 && dx <= 1.1 && dy >= -0.6;
}

export type QuarryDepth = 0 | 1 | 2 | 3;

/**
 * How deep a quarry's cut face has gone, from the stone left in the outcrop it works against that outcrop's max: 0 from three quarters
 * left, 1 from half, 2 from a quarter, 3 below a quarter. An outcrop that is gone from the world (worked out and removed) is 3. A quarry
 * with no deposit recorded shows nothing (null).
 */
export function quarryDepth(world: World, b: Building): QuarryDepth | null {
  if (b.type !== 'quarry') return null;
  const id = b.ops?.depositId ?? 0;
  if (!id) return null;
  const dep = world.byId.get(id);
  if (!dep || dep.ent !== 'source') return 3;
  const left = dep.max > 0 ? Math.max(0, Math.min(1, dep.amount / dep.max)) : 0;
  return left >= 0.75 ? 0 : left >= 0.5 ? 1 : left >= 0.25 ? 2 : 3;
}

/** the mill turns only while someone is putting work into its batch (workstate.ts `working`) */
export function millTurning(world: World, b: Building): boolean {
  return b.type === 'mill' && workState(world, b).working;
}

/** radians a second the runner stone turns at */
export const MILL_SPEED = 1.7;

/**
 * The angle of the runner stone's handle: turning with simulation time while it is being worked, otherwise at rest at an angle fixed
 * by the building id (so it looks the same after a reload; it jumps to rest when the work stops).
 */
export function millAngle(id: number, simT: number, turning: boolean): number {
  const rest = hashUnit(id, 0, 83) * Math.PI * 2;
  return turning ? rest + simT * MILL_SPEED : rest;
}

/** the bakery oven steams from its mouth only while a batch is in the oven (the burn phase) */
export function ovenSteam(world: World, b: Building): boolean {
  return b.type === 'bakery' && workState(world, b).burning;
}

/** fresh sawdust lies under the trestle only while someone is working the timber yard's batch */
export function sawdustBed(world: World, b: Building): boolean {
  return b.type === 'timber_yard' && workState(world, b).working;
}
