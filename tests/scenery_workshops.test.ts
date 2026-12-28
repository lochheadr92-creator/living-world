// Scenery Phase 3, workshops show the batch they run (docs/SCENERY.md). Presentation only: every pile against present and absent stock,
// the mill, the oven steam and the sawdust against burning, working and idle, the quarry face against the outcrop it works, and the
// world left exactly as it was.
import { deepHash } from './helpers/golden';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { serializeWorld } from '../src/app/save';
import { createBuilding } from '../src/sim/buildings';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { hashWorld, stepWorld } from '../src/sim/world';
import type { Building, Source, World } from '../src/sim/types';
import {
  BARREL_SPOTS,
  BARRELS,
  HAY,
  HAY_SPOTS,
  barnHay,
  breweryBarrels,
  millAngle,
  millTurning,
  onDoorway,
  ovenSteam,
  pileCount,
  quarryDepth,
  sawdustBed,
} from '../src/render/workshop_looks';

const world = (seed = 'shops'): World => createWorld(currentWorldSettings('normal', seed, { immigration: false }));

function place(w: World, type: Building['type']): Building {
  return createBuilding(w, type, w.camp.x + 9, w.camp.y + 9, w.households[0].id);
}

type Phase = 'idle' | 'working' | 'worked-earlier' | 'burning';
/** give a workshop a batch in the given phase (workstate.ts reads job.phase, job.recipe and ops.present) */
function run(w: World, b: Building, recipe: string, phase: Phase): void {
  const ops = b.ops!;
  ops.present = {};
  if (phase === 'idle') {
    ops.job = null;
    return;
  }
  ops.job = { recipe, phase: phase === 'burning' ? 'burn' : 'work' } as unknown as NonNullable<typeof ops.job>;
  if (phase === 'working') ops.present[1] = w.tick;
  if (phase === 'worked-earlier') ops.present[1] = w.tick - 500;
}

describe('piles follow stock', () => {
  it('no stock, no pile; one more piece for each step; capped', () => {
    expect(pileCount(0, 3, 4)).toBe(0);
    expect(pileCount(-1, 3, 4)).toBe(0);
    expect(pileCount(1, 3, 4)).toBe(1);
    expect(pileCount(3, 3, 4)).toBe(1);
    expect(pileCount(4, 3, 4)).toBe(2);
    expect(pileCount(99, 3, 4)).toBe(4);
  });

  it('barrels at a brewery from its beer only', () => {
    const w = world();
    const b = place(w, 'brewery');
    expect(breweryBarrels(b)).toEqual([]);
    b.store.items.grain = 12;
    expect(breweryBarrels(b)).toEqual([]);
    b.store.items.beer = 4;
    expect(breweryBarrels(b).length).toBe(2);
    b.store.items.beer = 100;
    expect(breweryBarrels(b).length).toBe(BARRELS.max);
    const other = place(w, 'barn');
    other.store.items.beer = 10;
    expect(breweryBarrels(other)).toEqual([]);
  });

  it('hay at a barn from its hay only', () => {
    const w = world();
    const b = place(w, 'barn');
    expect(barnHay(b)).toEqual([]);
    b.store.items.stock_feed = 10;
    expect(barnHay(b)).toEqual([]);
    b.store.items.hay = 1;
    expect(barnHay(b).length).toBe(1);
    b.store.items.hay = 24;
    expect(barnHay(b).length).toBe(HAY.max);
    const other = place(w, 'brewery');
    other.store.items.hay = 10;
    expect(barnHay(other)).toEqual([]);
  });

  it('a pile growing never moves the pieces already there, and no piece stands on the door column', () => {
    const w = world();
    const brewery = place(w, 'brewery');
    brewery.store.items.beer = 3;
    const one = breweryBarrels(brewery);
    brewery.store.items.beer = 12;
    expect(breweryBarrels(brewery).slice(0, 1)).toEqual(one);
    const barn = place(w, 'barn');
    for (const s of BARREL_SPOTS) {
      expect(onDoorway(brewery, s)).toBe(false);
      expect(s.fx).toBeLessThanOrEqual(brewery.w);
      expect(s.fy).toBeLessThanOrEqual(brewery.h);
    }
    for (const s of HAY_SPOTS) {
      expect(onDoorway(barn, s)).toBe(false);
      expect(s.fx).toBeLessThanOrEqual(barn.w);
      expect(s.fy).toBeLessThanOrEqual(barn.h);
    }
    // the door column itself is caught
    expect(onDoorway(barn, { fx: 0.5, fy: 1.9, z: 0 })).toBe(true);
  });
});

describe('the quarry face', () => {
  function quarry(): { w: World; b: Building; dep: Source } {
    const w = world('quarry');
    const dep = w.sources.find((s) => s.item === 'stone' && s.max > 0)!;
    const b = place(w, 'quarry');
    b.ops!.depositId = dep.id;
    return { w, b, dep };
  }

  it('deepens in steps as the outcrop it works runs down, against its own max', () => {
    const { w, b, dep } = quarry();
    const at = (frac: number) => {
      dep.amount = dep.max * frac;
      return quarryDepth(w, b);
    };
    expect([1, 0.75, 0.6, 0.5, 0.3, 0.25, 0.1, 0].map(at)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it('nothing without a deposit recorded, the deepest once the outcrop is gone, nothing for other buildings', () => {
    const { w, b } = quarry();
    b.ops!.depositId = 0;
    expect(quarryDepth(w, b)).toBeNull();
    b.ops!.depositId = 987654321;
    expect(quarryDepth(w, b)).toBe(3);
    expect(quarryDepth(w, place(w, 'kiln'))).toBeNull();
  });
});

describe('burning, working and idle', () => {
  const phases: Phase[] = ['idle', 'worked-earlier', 'working', 'burning'];

  it('the mill turns only while it is being worked', () => {
    const w = world();
    const b = place(w, 'mill');
    const seen = phases.map((ph) => (run(w, b, 'mill_flour_separate', ph), millTurning(w, b)));
    expect(seen).toEqual([false, false, true, false]);
  });

  it('the oven steams only while its batch bakes', () => {
    const w = world();
    const b = place(w, 'bakery');
    const seen = phases.map((ph) => (run(w, b, 'bake_bread', ph), ovenSteam(w, b)));
    expect(seen).toEqual([false, false, false, true]);
  });

  it('sawdust lies under the trestle only while the yard is worked', () => {
    const w = world();
    const b = place(w, 'timber_yard');
    const seen = phases.map((ph) => (run(w, b, 'saw_planks', ph), sawdustBed(w, b)));
    expect(seen).toEqual([false, false, true, false]);
  });

  it('none of them on another kind of building', () => {
    const w = world();
    const b = place(w, 'kiln');
    run(w, b, 'fire_bricks', 'working');
    expect(millTurning(w, b)).toBe(false);
    expect(sawdustBed(w, b)).toBe(false);
    run(w, b, 'fire_bricks', 'burning');
    expect(ovenSteam(w, b)).toBe(false);
  });

  it('the mill handle rests at the same angle for the same mill, moves only while turning', () => {
    expect(millAngle(7, 0, false)).toBe(millAngle(7, 50, false));
    expect(millAngle(7, 3, false)).not.toBe(millAngle(8, 3, false));
    expect(millAngle(7, 2, true)).not.toBe(millAngle(7, 3, true));
    expect(millAngle(7, 0, true)).toBe(millAngle(7, 0, false));
  });
});

describe('isolation', () => {
  it('leaves the world, its save and its generator exactly as they were over 200 ticks', () => {
    const a = world('shops-iso');
    const z = world('shops-iso');
    for (const w of [a, z]) for (const t of ['brewery', 'barn', 'mill', 'bakery', 'timber_yard', 'quarry'] as const) place(w, t);
    for (let t = 0; t < 200; t++) {
      stepWorld(a);
      stepWorld(z);
      for (const b of a.buildings) {
        breweryBarrels(b);
        barnHay(b);
        quarryDepth(a, b);
        millTurning(a, b);
        ovenSteam(a, b);
        sawdustBed(a, b);
      }
    }
    expect(deepHash(a)).toBe(deepHash(z));
    expect([a.rng.a, a.rng.b, a.rng.c, a.rng.d]).toEqual([z.rng.a, z.rng.b, z.rng.c, z.rng.d]);
    expect(serializeWorld(a)).toEqual(serializeWorld(z));
  });

  it('the modules import nothing that writes the world or draws from its generator', () => {
    for (const file of ['workshop_looks.ts', 'workshop_sprites.ts']) {
      const src = readFileSync(new URL(`../src/render/${file}`, import.meta.url), 'utf8');
      const allowed = new Set(['../sim/rng', '../sim/types']);
      for (const m of src.matchAll(/from '(\.\.\/sim\/[^']+)'/g)) expect(allowed.has(m[1])).toBe(true);
      expect(src).not.toMatch(/\bRNG\b|\.rng\b|Math\.random|Date\.now|performance\.now/);
      expect(src).not.toMatch(/\.store\.items\.\w+\s*[-+*]?=[^=]|\.ops!?\.\w+\s*=[^=]|world\.\w+\.(push|splice|pop|shift)\(/);
    }
  });
});
