// Rules 315 (docs/VARIETY_315.md): seasonal gatherings, a few spare-time plays, and a sharper
// starting landscape. The lab arm is `rich-no-variety`. Nothing here draws, and rules 314 and
// earlier, authored worlds, and the switch thrown take none of it.
import { runsRulesVersion } from './rulesversion';
import type { World } from './types';

export const VARIETY_FROM = 315;

let enabled = true;
export const varietyOn = (): boolean => enabled;
/** Lab switch `rich-no-variety` (never saved or hashed). */
export function setVariety(on: boolean): void { enabled = on; }

export const hasVariety = (world: World): boolean =>
  enabled && world.settings.dynamics === 'rich' && runsRulesVersion(world, VARIETY_FROM);

export interface PresetBias {
  /** Added to the woodland forest threshold. Negative means more forest. */
  forestDelta: number;
  /** Added to the ridge rock threshold. Negative means more stone. */
  rockDelta: number;
  /** Multiplier on the fishing-spot count. 1 keeps the old count and the old draw. */
  fishMul: number;
  /** Multiplier on the ore-vein count. 1 keeps the old count. */
  oreMul: number;
  /** Extra wild-grain stands on a wet shore. 0 places none and draws nothing. */
  reeds: number;
}

const NONE: PresetBias = { forestDelta: 0, rockDelta: 0, fishMul: 1, oreMul: 1, reeds: 0 };

/** Terrain bias for a new world. Ordinary, open plains, and every world below 315 get NONE. */
export function presetBias(world: World): PresetBias {
  if (!hasVariety(world)) return NONE;
  const land = world.settings.experiment?.initial.landscape ?? 'ordinary';
  if (land === 'woodlands') return { forestDelta: -0.08, rockDelta: 0, fishMul: 1, oreMul: 1, reeds: 0 };
  if (land === 'rocky-ridges') return { forestDelta: 0, rockDelta: -0.09, fishMul: 1, oreMul: 2, reeds: 0 };
  if (land === 'lake-country') return { forestDelta: 0, rockDelta: 0, fishMul: 1.6, oreMul: 1, reeds: 4 };
  return NONE;
}
