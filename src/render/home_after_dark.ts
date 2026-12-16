// Scenery Phase 2, homes after dark (docs/SCENERY.md). Display only: nothing here is stored on the world, hashed or saved, and nothing
// reads the simulation's random stream. Three readings of a home's real state:
//  - its windows: lit while a living member is in or at the home and awake, a dim banked glow while everyone there sleeps, dark when
//    nobody is home (workstate.ts homeOccupied, the older rule, lit them for anyone of the household nearby, asleep or not);
//  - its chimney smoke, from the indoor hearth's own fuel and heat (hearth.ts burns one unit of fuel a tick and builds heat from it),
//    whenever that fire burns rather than only on an evening with the household near (the older rule in effects.ts);
//  - its roof, which wears in stages as condition falls.
import { HEARTH_HEAT_MAX } from '../sim/hearth';
import { hashUnit } from '../sim/rng';
import type { Building, World } from '../sim/types';

export type WindowState = 'lit' | 'banked' | 'dark';

/** a member "at" the home: inside it, or within the radius homeOccupied has always used */
export const AT_HOME = 3.6;
/** how bright a banked window is against a lit one */
export const BANKED = 0.3;

export function windowState(world: World, b: Building): WindowState {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2 + 0.8;
  let asleep = false;
  for (const p of world.persons) {
    if (!p.alive || p.hhId !== b.hhId) continue;
    if (!b.inside.includes(p.id) && Math.hypot(p.x - cx, p.y - cy) >= AT_HOME) continue;
    if (p.pose !== 'sleep') return 'lit';
    asleep = true;
  }
  return asleep ? 'banked' : 'dark';
}

/** 1 lit, BANKED banked, 0 dark */
export const windowStrength = (s: WindowState): number => (s === 'lit' ? 1 : s === 'banked' ? BANKED : 0);

/** how dark it is for the glow pass (effects.ts drawGlows): 0 in full daylight, 1 at night */
export const glowDark = (light: number): number => 1 - Math.min(1, light * 1.15);

/** A window's glow strength now: none in daylight (dark at most 0.25, as before), else by the window state. */
export const windowGlow = (s: WindowState, light: number): number => (glowDark(light) > 0.25 ? windowStrength(s) : 0);

/** Once per simulation tick per home, one map per World object (a new world or a loaded save starts empty). */
const windows = new WeakMap<World, { tick: number; homes: Map<number, WindowState> }>();

export function cachedWindowState(world: World, b: Building): WindowState {
  let c = windows.get(world);
  if (!c || c.tick !== world.tick) {
    c = { tick: world.tick, homes: new Map() };
    windows.set(world, c);
  }
  let s = c.homes.get(b.id);
  if (!s) {
    s = windowState(world, b);
    c.homes.set(b.id, s);
  }
  return s;
}

export interface HearthSmoke {
  /** seconds between puffs */
  every: number;
  size: number;
  alpha: number;
}

/**
 * Smoke from the indoor hearth, only while its fuel burns (fuel above 0): a puff every 0.95 s at no heat down to every 0.35 s when
 * fully stoked, larger and denser with the heat. Out of fuel, cold, or no hearth: none (a real fire only, as the older rule held).
 */
export function hearthSmoke(b: Building): HearthSmoke | null {
  const h = b.hearth;
  if (!h || (h.fuel ?? 0) <= 0) return null;
  const heat = Math.max(0, Math.min(1, (h.heat ?? 0) / HEARTH_HEAT_MAX));
  return { every: 0.95 - 0.6 * heat, size: 2 + 1.4 * heat, alpha: 0.24 + 0.16 * heat };
}

export type RoofStage = 0 | 1 | 2 | 3;

/** 0 sound (55 and up), 1 the older wear marks (below 55), 2 patches and a sagging line (below 40), 3 gaps to the rafters (below 25) */
export function roofStage(condition: number): RoofStage {
  if (condition >= 55) return 0;
  if (condition >= 40) return 1;
  if (condition >= 25) return 2;
  return 3;
}

export interface RoofMark {
  /** offsets from the roof's middle, as fractions of the roof's spread (u) and of its height band (v) */
  u: number;
  v: number;
  r: number;
}

/** Where a home's patches and gaps sit: hashed from the building id, so the same in every frame and after a reload. */
export function roofDecay(b: Building): { stage: RoofStage; patches: RoofMark[]; gaps: RoofMark[]; sag: boolean } {
  const stage = roofStage(b.condition);
  const mark = (i: number, salt: number): RoofMark => ({
    u: hashUnit(b.id, i, salt) - 0.5,
    v: hashUnit(b.id, i, salt + 1) - 0.35,
    r: 0.5 + hashUnit(b.id, i, salt + 2) * 0.5,
  });
  const patches = stage >= 2 ? [0, 1, 2].map((i) => mark(i, 61)) : [];
  const gaps = stage >= 3 ? [0, 1].map((i) => mark(i, 71)) : [];
  return { stage, patches, gaps, sag: stage >= 2 };
}
