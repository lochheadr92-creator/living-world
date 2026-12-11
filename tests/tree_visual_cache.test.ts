import { describe, expect, it } from 'vitest';
import { hashString } from '../src/sim/rng';
import { DAY } from '../src/sim/constants';
import { treeSeasonAppearance } from '../src/render/tree_season';
import { TreeSeasonVisualCache } from '../src/render/tree_visual_cache';

describe('tree season visual cache', () => {
  it('reuses a tree appearance at the same tick and refreshes it when the tick changes', () => {
    const cache = new TreeSeasonVisualCache();
    const seed = hashString('cache-seed');
    const first = cache.get(17, DAY * 6, seed);

    expect(cache.get(17, DAY * 6, seed)).toBe(first);

    const next = cache.get(17, DAY * 7, seed);
    expect(next).not.toBe(first);
    expect(next).toEqual(treeSeasonAppearance(DAY * 7, 17, seed));
  });

  it('thins ground-litter patches deterministically across the forest', () => {
    const seed = hashString('litter-density');
    const first = Array.from({ length: 1000 }, (_, i) => treeSeasonAppearance(DAY * 9, i + 1, seed).litterPatch);
    const repeat = Array.from({ length: 1000 }, (_, i) => treeSeasonAppearance(DAY * 9, i + 1, seed).litterPatch);

    expect(repeat).toEqual(first);
    const density = first.filter(Boolean).length / first.length;
    expect(density).toBeGreaterThan(0.40);
    expect(density).toBeLessThan(0.50);
  });

  it('rebuilds cached traits when the world seed changes', () => {
    const cache = new TreeSeasonVisualCache();
    const firstSeed = hashString('first-world');
    const secondSeed = hashString('second-world');
    const first = cache.get(42, DAY * 6.5, firstSeed);

    const second = cache.get(42, DAY * 6.5, secondSeed);
    expect(second).toEqual(treeSeasonAppearance(DAY * 6.5, 42, secondSeed));
    expect(second).not.toBe(first);
    expect(cache.size).toBe(1);
  });

  it('keeps the memo bounded and evicts the oldest tree entry first', () => {
    const cache = new TreeSeasonVisualCache(2);
    const seed = hashString('bounded-world');

    const first = cache.get(1, DAY * 6.5, seed);
    cache.get(2, DAY * 6.5, seed);
    cache.get(3, DAY * 6.5, seed);

    expect(cache.size).toBe(2);
    expect(cache.get(1, DAY * 6.5, seed)).not.toBe(first);
    expect(cache.size).toBe(2);
  });

  it('clears renderer memo state without affecting deterministic reconstruction', () => {
    const cache = new TreeSeasonVisualCache();
    const seed = hashString('clear-world');
    const before = cache.get(91, DAY * 8, seed);

    cache.clear();

    expect(cache.size).toBe(0);
    expect(cache.get(91, DAY * 8, seed)).toEqual(before);
  });
});
