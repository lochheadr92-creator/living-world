import { describe, expect, it } from 'vitest';
import { DAY, TICKS_PER_YEAR } from '../src/sim/constants';
import { hashString } from '../src/sim/rng';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { treeSeasonAppearance } from '../src/render/variety';
import { treeLeafColors, treeLeafCoverage } from '../src/render/tree_season';

const day = (n: number) => n * DAY;
const seed = 0x51a7;

describe('seasonal tree appearance', () => {
  it('derives full summer, progressive autumn, bare winter and returning spring from the existing calendar', () => {
    const summer = treeSeasonAppearance(day(4.5), 17, seed);
    const autumn = treeSeasonAppearance(day(7.2), 17, seed);
    const winter = treeSeasonAppearance(day(9.5), 17, seed);
    const spring = treeSeasonAppearance(day(1.5), 17, seed);

    expect(summer.stage).toBe(0);
    expect(summer.litter).toBe(0);
    expect(autumn.stage).toBeGreaterThanOrEqual(1);
    expect(autumn.stage).toBeLessThanOrEqual(8);
    expect(autumn.litter).toBeGreaterThan(0);
    expect(winter.stage).toBe(9);
    expect(winter.litter).toBe(1);
    expect(spring.stage).toBeGreaterThanOrEqual(10);
    expect(spring.stage).toBeLessThanOrEqual(17);
    expect(spring.litter).toBeGreaterThanOrEqual(0);
    expect(spring.litter).toBeLessThan(1);
  });

  it('changes leaf colour and canopy coverage progressively through autumn and spring', () => {
    const autumnCoverage = Array.from({ length: 8 }, (_, i) => treeLeafCoverage(i + 1));
    const springCoverage = Array.from({ length: 8 }, (_, i) => treeLeafCoverage(i + 10));
    expect(autumnCoverage.every((value, i) => i === 0 || value <= autumnCoverage[i - 1])).toBe(true);
    expect(springCoverage.every((value, i) => i === 0 || value >= springCoverage[i - 1])).toBe(true);
    expect(treeLeafCoverage(9)).toBe(0);
    expect(treeLeafColors(1, 0)).not.toEqual(treeLeafColors(8, 0));
    expect(treeLeafColors(10, 0)).not.toEqual(treeLeafColors(17, 0));
  });

  it('gives neighbouring trees different but repeatable seasonal timing', () => {
    const nearAutumn = Array.from({ length: 120 }, (_, i) => treeSeasonAppearance(day(6.2), i + 1, seed));
    expect(new Set(nearAutumn.map(x => x.offsetDays)).size).toBeGreaterThan(100);
    expect(new Set(nearAutumn.map(x => x.stage)).size).toBeGreaterThan(1);
    for (let id = 1; id <= 120; id++) {
      expect(treeSeasonAppearance(day(6.2), id, seed)).toEqual(treeSeasonAppearance(day(6.2), id, seed));
    }
  });

  it('keeps each tree offset and autumn palette stable across repeated years', () => {
    for (let id = 1; id <= 80; id++) {
      const first = treeSeasonAppearance(day(7.1), id, seed);
      const nextYear = treeSeasonAppearance(day(7.1) + TICKS_PER_YEAR, id, seed);
      expect(nextYear).toEqual(first);
    }
  });

  it('changes appearance with the world seed without touching simulation randomness', () => {
    const a = treeSeasonAppearance(day(7.1), 42, seed);
    const b = treeSeasonAppearance(day(7.1), 42, seed + 1);
    expect(a.offsetDays).not.toBe(b.offsetDays);
    expect(a.palette).not.toBe(b.palette);
  });

  it('reconstructs the same tree appearance from the saved tick, world seed and source id', () => {
    const world = createWorld(currentWorldSettings('normal', 'seasonal-save-roundtrip'));
    const tree = world.sources.find(source => source.type === 'tree');
    expect(tree).toBeDefined();
    world.tick = day(7.1);
    const before = treeSeasonAppearance(world.tick, tree!.id, hashString(world.seed));
    const saved = JSON.stringify({ tick: world.tick, seed: world.seed, treeId: tree!.id });
    const loaded = JSON.parse(saved) as { tick: number; seed: string; treeId: number };
    expect(treeSeasonAppearance(loaded.tick, loaded.treeId, hashString(loaded.seed))).toEqual(before);
  });
});
