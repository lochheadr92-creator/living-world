// Scenery Phase 2, homes after dark (docs/SCENERY.md). Presentation only: the three window states and daylight, smoke from the hearth's
// own fuel and heat, the roof stages, the same marks for the same home, and the world left exactly as it was.
import { deepHash } from './helpers/golden';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { serializeWorld } from '../src/app/save';
import { createBuilding } from '../src/sim/buildings';
import { createWorld } from '../src/sim/factory';
import { HEARTH_HEAT_MAX } from '../src/sim/hearth';
import { currentWorldSettings } from '../src/sim/profiles';
import { hashWorld, stepWorld } from '../src/sim/world';
import type { Building, Person, World } from '../src/sim/types';
import {
  AT_HOME,
  BANKED,
  cachedWindowState,
  hearthSmoke,
  roofDecay,
  roofStage,
  windowGlow,
  windowState,
} from '../src/render/home_after_dark';

const world = (seed = 'homes'): World => createWorld(currentWorldSettings('normal', seed, { immigration: false }));

/** a hut for a household, with every member sent far away */
function setup(seed = 'homes'): { w: World; b: Building; members: Person[] } {
  const w = world(seed);
  const hh = w.households.find((h) => h.members.length >= 2)!;
  const b = createBuilding(w, 'hut', w.camp.x + 8, w.camp.y + 8, hh.id);
  hh.homeId = b.id;
  b.inside = [];
  const members = w.persons.filter((p) => p.hhId === hh.id);
  for (const p of members) { p.x = 1; p.y = 1; p.pose = 'stand'; }
  return { w, b, members };
}
const atDoor = (b: Building, p: Person): void => { p.x = b.x + b.w / 2; p.y = b.y + b.h / 2 + 0.8; };

describe('windows', () => {
  it('lit while someone at home is awake', () => {
    const { w, b, members } = setup();
    atDoor(b, members[0]);
    expect(windowState(w, b)).toBe('lit');
  });

  it('lit while someone inside is awake, banked while everyone there sleeps', () => {
    const { w, b, members } = setup();
    b.inside = [members[0].id, members[1].id];
    members[0].pose = 'sleep';
    members[1].pose = 'sleep';
    expect(windowState(w, b)).toBe('banked');
    members[1].pose = 'stand';
    expect(windowState(w, b)).toBe('lit');
  });

  it('dark when nobody is home, or only the dead, or someone of another household', () => {
    const { w, b, members } = setup();
    expect(windowState(w, b)).toBe('dark');
    atDoor(b, members[0]);
    members[0].alive = false;
    expect(windowState(w, b)).toBe('dark');
    const stranger = w.persons.find((p) => p.hhId !== b.hhId && p.alive)!;
    atDoor(b, stranger);
    expect(windowState(w, b)).toBe('dark');
    members[1].x = b.x + b.w / 2 + AT_HOME + 0.1;
    members[1].y = b.y + b.h / 2 + 0.8;
    expect(windowState(w, b)).toBe('dark');
  });

  it('no glow in daylight, full when lit, dimmer when banked', () => {
    expect(windowGlow('lit', 1)).toBe(0);
    expect(windowGlow('banked', 1)).toBe(0);
    expect(windowGlow('lit', 0)).toBe(1);
    expect(windowGlow('banked', 0)).toBe(BANKED);
    expect(windowGlow('dark', 0)).toBe(0);
  });

  it('the per tick cache follows the tick', () => {
    const { w, b, members } = setup();
    expect(cachedWindowState(w, b)).toBe('dark');
    atDoor(b, members[0]);
    expect(cachedWindowState(w, b)).toBe('dark');
    w.tick += 1;
    expect(cachedWindowState(w, b)).toBe('lit');
  });
});

describe('hearth smoke', () => {
  const home = (hearth?: { fuel: number; heat: number }): Building => ({ hearth } as unknown as Building);
  it('none without a hearth, none when cold', () => {
    expect(hearthSmoke(home())).toBeNull();
    expect(hearthSmoke(home({ fuel: 0, heat: 0 }))).toBeNull();
  });
  it('smokes whenever fuel burns, thicker and faster as the heat rises', () => {
    const low = hearthSmoke(home({ fuel: 100, heat: 0 }))!;
    const high = hearthSmoke(home({ fuel: 100, heat: HEARTH_HEAT_MAX }))!;
    expect(low).not.toBeNull();
    expect(high.size).toBeGreaterThan(low.size);
    expect(high.alpha).toBeGreaterThan(low.alpha);
    expect(high.every).toBeLessThan(low.every);
  });
  it('none once the fuel is gone, even while heat remains', () => {
    expect(hearthSmoke(home({ fuel: 0, heat: 4 }))).toBeNull();
    expect(hearthSmoke(home({ fuel: 10, heat: 4 }))).not.toBeNull();
  });
});

describe('roof stages', () => {
  it('follow condition at 60, 50, 35 and 20', () => {
    expect([60, 50, 35, 20].map(roofStage)).toEqual([0, 1, 2, 3]);
    expect([55, 40, 25].map(roofStage)).toEqual([0, 1, 2]);
  });
  it('patches and a sag from 40 down, gaps from 25 down, hashed from the id', () => {
    const b = (id: number, condition: number): Building => ({ id, condition } as Building);
    expect(roofDecay(b(7, 50))).toMatchObject({ stage: 1, patches: [], gaps: [], sag: false });
    expect(roofDecay(b(7, 35)).patches.length).toBe(3);
    expect(roofDecay(b(7, 35)).gaps.length).toBe(0);
    expect(roofDecay(b(7, 20)).gaps.length).toBe(2);
    expect(roofDecay(b(7, 20))).toEqual(roofDecay(b(7, 20)));
    expect(roofDecay(b(7, 20)).patches).not.toEqual(roofDecay(b(8, 20)).patches);
    // the patches stay put as the roof gets worse
    expect(roofDecay(b(7, 20)).patches).toEqual(roofDecay(b(7, 35)).patches);
  });
});

describe('isolation', () => {
  it('leaves the world, its save and its generator exactly as they were over 200 ticks', () => {
    const a = world('homes-iso');
    const z = world('homes-iso');
    for (const w of [a, z]) {
      const hh = w.households[0];
      const h = createBuilding(w, 'hut', w.camp.x + 6, w.camp.y + 6, hh.id);
      hh.homeId = h.id;
    }
    for (let t = 0; t < 200; t++) {
      stepWorld(a);
      stepWorld(z);
      for (const b of a.buildings) {
        windowState(a, b);
        cachedWindowState(a, b);
        hearthSmoke(b);
        roofDecay(b);
      }
    }
    expect(deepHash(a)).toBe(deepHash(z));
    expect([a.rng.a, a.rng.b, a.rng.c, a.rng.d]).toEqual([z.rng.a, z.rng.b, z.rng.c, z.rng.d]);
    expect(serializeWorld(a)).toEqual(serializeWorld(z));
  });

  it('the module imports nothing that writes the world or draws from its generator', () => {
    const src = readFileSync(new URL('../src/render/home_after_dark.ts', import.meta.url), 'utf8');
    const allowed = new Set(['../sim/hearth', '../sim/rng', '../sim/types']);
    for (const m of src.matchAll(/from '(\.\.\/sim\/[^']+)'/g)) expect(allowed.has(m[1])).toBe(true);
    expect(src).toMatch(/import \{ HEARTH_HEAT_MAX \} from '\.\.\/sim\/hearth'/);
    expect(src).toMatch(/import \{ hashUnit \} from '\.\.\/sim\/rng'/);
    expect(src).not.toMatch(/\bRNG\b|\.rng\b|Math\.random|Date\.now|performance\.now/);
    expect(src).not.toMatch(/world\.\w+\.(push|splice|pop|shift)\(|\.hearth\.\w+\s*[-+*]?=[^=]|\.inside\s*=/);
  });
});
