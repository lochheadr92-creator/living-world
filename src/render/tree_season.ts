// Deterministic, renderer-only seasonal tree appearance. No world state or RNG is touched.
import { DAY, DAYS_PER_YEAR } from '../sim/constants';
import { WINTER_LENGTH } from '../sim/hardship';
import { hashUnit } from '../sim/rng';

export const TREE_SUMMER_STAGE = 0;
export const TREE_AUTUMN_FIRST_STAGE = 1;
export const TREE_AUTUMN_LAST_STAGE = 8;
export const TREE_WINTER_STAGE = 9;
export const TREE_SPRING_FIRST_STAGE = 10;
export const TREE_SPRING_LAST_STAGE = 17;
export const TREE_SEASON_STAGE_COUNT = 18;
export const TREE_PALETTE_COUNT = 3;
export const TREE_LITTER_VARIANT_COUNT = 12;

export interface TreeSeasonTraits {
  palette: number;
  litterVariant: number;
  /** Stable thinning mask: only some trees carry a visible ground-litter cluster. */
  litterPatch: boolean;
  offsetDays: number;
}

export interface TreeSeasonAppearance {
  /** Finite cached visual variant: summer 0, autumn 1–8, bare winter 9, spring 10–17. */
  stage: number;
  /** One of three stable autumn colour families. */
  palette: number;
  /** 0..1 fallen-leaf coverage beneath the tree. */
  litter: number;
  /** Stable variation in the leaf-litter pattern. */
  litterVariant: number;
  /** Stable thinning mask for the ground-litter sprite. */
  litterPatch: boolean;
  /** Stable per-tree calendar displacement, in days. Positive trees lead the calendar. */
  offsetDays: number;
}

const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));
const smoothstep = (n: number): number => {
  const t = clamp01(n);
  return t * t * (3 - 2 * t);
};

function calendarDay(tick: number): number {
  const day = tick / DAY;
  return Math.round((((day % DAYS_PER_YEAR) + DAYS_PER_YEAR) % DAYS_PER_YEAR) * 1e9) / 1e9;
}

/**
 * The existing calendar is authoritative: spring 0–3, summer 3–6, autumn 6–8,
 * winter 8–12. Each tree receives a fixed ±0.7-day displacement from its id and
 * world seed, so the same individual leads or lags by the same amount every year.
 */
export function treeSeasonTraits(treeId: number, worldSeedHash: number): TreeSeasonTraits {
  return {
    offsetDays: (hashUnit(treeId, worldSeedHash, 604) - 0.5) * 1.4,
    palette: Math.min(TREE_PALETTE_COUNT - 1, Math.floor(hashUnit(treeId, worldSeedHash, 605) * TREE_PALETTE_COUNT)),
    litterVariant: Math.floor(hashUnit(treeId, worldSeedHash, 606) * TREE_LITTER_VARIANT_COUNT),
    // Ground litter is patchy, not a full overlapping sprite beneath every tree.
    // Stable hashing keeps the distribution deterministic and independent of sim RNG.
    litterPatch: hashUnit(treeId, worldSeedHash, 607) < 0.45,
  };
}

export function treeSeasonAppearanceFromTraits(tick: number, traits: TreeSeasonTraits): TreeSeasonAppearance {
  const { offsetDays, palette, litterVariant, litterPatch } = traits;
  const day = calendarDay(tick + offsetDays * DAY);
  const winterStart = DAYS_PER_YEAR - WINTER_LENGTH;

  if (day < 3) {
    const progress = day / 3;
    return {
      stage: TREE_SPRING_FIRST_STAGE + Math.round(progress * (TREE_SPRING_LAST_STAGE - TREE_SPRING_FIRST_STAGE)),
      palette,
      litter: 1 - smoothstep(progress),
      litterVariant,
      litterPatch,
      offsetDays,
    };
  }
  if (day < 6) return { stage: TREE_SUMMER_STAGE, palette, litter: 0, litterVariant, litterPatch, offsetDays };
  if (day < winterStart) {
    const progress = clamp01((day - 6) / Math.max(0.001, winterStart - 6));
    return {
      stage: TREE_AUTUMN_FIRST_STAGE + Math.round(progress * (TREE_AUTUMN_LAST_STAGE - TREE_AUTUMN_FIRST_STAGE)),
      palette,
      litter: smoothstep((progress - 0.04) / 0.88),
      litterVariant,
      litterPatch,
      offsetDays,
    };
  }
  return { stage: TREE_WINTER_STAGE, palette, litter: 1, litterVariant, litterPatch, offsetDays };
}

export type TreeLeafColors = readonly [number, number, number, number];

const TREE_GREEN: TreeLeafColors = [0x68894f, 0x8da558, 0xa2b263, 0x617d4a];
const TREE_AUTUMN: readonly (readonly TreeLeafColors[])[] = [
  [[0xd9bd57,0xc99d43,0x9d7938,0x806331],[0xdca04a,0xc77b35,0x9e592e,0x78452c],[0xd28b3e,0xb85d32,0x8e4430,0x653b2b],[0xa8753c,0x89552f,0x70462d,0x533b2a]],
  [[0xe0b84e,0xd19a37,0xa96d2e,0x80522b],[0xe08a36,0xc65c2e,0x963f2d,0x653a2b],[0xc75a32,0xa94331,0x7e352e,0x55342a],[0x9c6035,0x78452d,0x603b2b,0x493328]],
  [[0xd8c15d,0xc5a247,0x9f823d,0x7a6230],[0xc98b43,0xb56c37,0x914e30,0x693f2b],[0xb9533b,0x983e35,0x74352d,0x52332a],[0x93603e,0x754b35,0x5c3d2d,0x453229]],
];
const TREE_SPRING: readonly TreeLeafColors[] = [
  [0x9dbd56,0xb4cb69,0x82a94a,0x668b3c],
  [0x8fb95a,0xa5c66a,0x76a64c,0x5f8f43],
  TREE_GREEN,
];

function mixColor(a: number, b: number, t: number): number {
  const channel = (shift: number) => Math.round(((a >> shift) & 255) + (((b >> shift) & 255) - ((a >> shift) & 255)) * t);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

/** Actual leaf material colours for a cached seasonal variant; never a canopy overlay. */
export function treeLeafColors(stage: number, palette: number): TreeLeafColors {
  const s = Math.max(0, Math.min(TREE_SEASON_STAGE_COUNT - 1, Math.round(stage)));
  if (s === TREE_SUMMER_STAGE || s === TREE_WINTER_STAGE) return TREE_GREEN;
  if (s <= TREE_AUTUMN_LAST_STAGE) {
    const progress = (s - TREE_AUTUMN_FIRST_STAGE) / (TREE_AUTUMN_LAST_STAGE - TREE_AUTUMN_FIRST_STAGE);
    const position = progress * TREE_AUTUMN[0].length;
    const phase = Math.min(TREE_AUTUMN[0].length - 1, Math.floor(position));
    const blend = position - phase;
    const from = phase === 0 ? TREE_GREEN : TREE_AUTUMN[palette % TREE_PALETTE_COUNT][phase - 1];
    const to = TREE_AUTUMN[palette % TREE_PALETTE_COUNT][phase];
    return [0, 1, 2, 3].map(i => mixColor(from[i], to[i], blend)) as unknown as TreeLeafColors;
  }
  const progress = (s - TREE_SPRING_FIRST_STAGE) / (TREE_SPRING_LAST_STAGE - TREE_SPRING_FIRST_STAGE);
  const position = progress * (TREE_SPRING.length - 1);
  const phase = Math.min(TREE_SPRING.length - 2, Math.floor(position));
  const blend = position - phase;
  return [0, 1, 2, 3].map(i => mixColor(TREE_SPRING[phase][i], TREE_SPRING[phase + 1][i], blend)) as unknown as TreeLeafColors;
}

/** Canopy coverage; leaf clusters shrink independently as this value falls. */
export function treeLeafCoverage(stage: number): number {
  const s = Math.max(0, Math.min(TREE_SEASON_STAGE_COUNT - 1, Math.round(stage)));
  if (s === TREE_SUMMER_STAGE) return 1;
  if (s <= TREE_AUTUMN_LAST_STAGE) {
    const progress = (s - TREE_AUTUMN_FIRST_STAGE) / (TREE_AUTUMN_LAST_STAGE - TREE_AUTUMN_FIRST_STAGE);
    return 0.03 + 0.97 * (1 - progress);
  }
  if (s === TREE_WINTER_STAGE) return 0;
  const progress = (s - TREE_SPRING_FIRST_STAGE) / (TREE_SPRING_LAST_STAGE - TREE_SPRING_FIRST_STAGE);
  return 0.03 + 0.97 * progress;
}

/** Darken a packed RGB material without corrupting neighbouring colour channels. */
export function shadeTreeColor(color: number, factor: number): number {
  const r = Math.round(((color >> 16) & 255) * factor);
  const g = Math.round(((color >> 8) & 255) * factor);
  const b = Math.round((color & 255) * factor);
  return (r << 16) | (g << 8) | b;
}

/** Convenience path for tests and callers without a renderer-owned per-tree cache. */
export function treeSeasonAppearance(tick: number, treeId: number, worldSeedHash: number): TreeSeasonAppearance {
  return treeSeasonAppearanceFromTraits(tick, treeSeasonTraits(treeId, worldSeedHash));
}
