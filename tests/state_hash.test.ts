// R27: what hashWorld does not see, and the full saved-state comparison does.
import { describe, expect, it } from 'vitest';
import { createWorld } from '../src/sim/factory';
import { hashWorld, stepWorld } from '../src/sim/world';
import type { World } from '../src/sim/types';
import { currentSettings } from './helpers/current';
import { deepHash } from './helpers/golden';

const make = (): World => { const w = createWorld(currentSettings('state-hash')); for (let i = 0; i < 60; i++) stepWorld(w); return w; };

describe('the compact hash has limited authority', () => {
  const changes: [string, (w: World) => void][] = [
    ['generosity', (w) => { w.persons[0].traits.generosity += 0.1; }],
    ['partner', (w) => { w.persons[0].partnerId = w.persons[1].id + 1000; }],
    ['next decision tick', (w) => { w.persons[0].nextThink += 7; }],
    ['next entity id', (w) => { w.nextId += 1; }],
  ];
  it.each(changes)('a changed %s is seen by the full comparison only', (_name, change) => {
    const a = make(), b = make();
    expect(deepHash(a)).toBe(deepHash(b));
    change(b);
    expect(hashWorld(b)).toBe(hashWorld(a));
    expect(deepHash(b)).not.toBe(deepHash(a));
  });
});
