// Lean-to picture only. The meshes face the camera, and a sleeper is drawn on the straw
// between the back slope and the front posts. Nothing here touches the simulation.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { leanToBedPoint, leanToGeometry, leanToRoofZ, leanToSortKey } from '../src/render/building_models';
import { leanToAlcove } from '../src/render/characters';
import type { Activity, Building, Person, World } from '../src/sim/types';

function points(model: { vertices: number[] }): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  for (let i = 0; i < model.vertices.length; i += 10) out.push([model.vertices[i], model.vertices[i + 1], model.vertices[i + 2]]);
  return out;
}

function lean(id = 9): Building {
  return {
    ent: 'building', id, type: 'lean_to', x: 10, y: 20, w: 1, h: 1, condition: 80,
    hhId: 1, store: { items: {}, cap: 12 }, fuel: 0, builtTick: 0, doorX: 10, doorY: 21, variant: 0, inside: [],
  };
}

function sleeper(over: { id?: number; x?: number; y?: number; pose?: Person['pose']; activity?: Partial<Activity> } = {}): Person {
  const activity = {
    id: 1, kind: 'sleep', label: 'Sleeping', goal: '', need: 'energy', phase: 'work',
    targetId: 9, targetType: 'building', tx: 10.5, ty: 21.5, spotX: 10.5, spotY: 21.5,
    item: null, amount: 0, start: 0, minCommit: 0, expire: 0, progress: 0, data: {},
    ...over.activity,
  } as Activity;
  return { alive: true, id: over.id ?? 4, x: over.x ?? 10.6, y: over.y ?? 21.4, pose: over.pose ?? 'sleep', activity } as Person;
}

describe('lean-to facing', () => {
  it('puts the tall opening down-screen and the low roof at the back', () => {
    expect(leanToRoofZ(0.08)).toBeLessThan(20);
    expect(leanToRoofZ(0.96)).toBeGreaterThan(38);
    const { back, front } = leanToGeometry(1);
    const rear = points(back);
    const mouth = points(front);
    const backPosts = rear.filter((p) => p[1] < 0.2 && p[2] > 8);
    const frontPosts = mouth.filter((p) => p[1] > 0.8 && p[2] > 30);
    expect(backPosts.length).toBeGreaterThan(0);
    expect(frontPosts.length).toBeGreaterThan(0);
    expect(Math.max(...backPosts.map((p) => p[2]))).toBeLessThan(22);
    expect(Math.max(...frontPosts.map((p) => p[2]))).toBeGreaterThan(36);
    const straw = rear.filter((p) => p[2] > 1.2 && p[2] < 3 && p[0] > 0.15 && p[0] < 0.85 && p[1] > 0.15 && p[1] < 0.7);
    expect(straw.length).toBeGreaterThan(0);
    expect(mouth.some((p) => p[1] < 0.6)).toBe(false);
    const backRoof = rear.filter((p) => p[2] > 12 && p[1] < 0.6);
    const frontEave = mouth.filter((p) => p[2] > 30 && p[1] > 0.7);
    expect(backRoof.length).toBeGreaterThan(0);
    expect(frontEave.length).toBeGreaterThan(0);
  });
});

describe('alcove depth', () => {
  const home = lean();

  it('draws the straw and the back slope, then the body, then the front posts, then the door tile', () => {
    const back = leanToSortKey(home, 'back');
    const front = leanToSortKey(home, 'front');
    const door = (home.doorX + 0.5) + (home.doorY + 0.5);
    for (let id = 1; id <= 40; id++) {
      const bed = leanToBedPoint(home, id);
      const depth = bed.x + bed.y;
      expect(bed.x).toBeGreaterThan(home.x);
      expect(bed.x).toBeLessThan(home.x + home.w);
      expect(bed.y).toBeGreaterThan(home.y);
      expect(bed.y).toBeLessThan(home.y + home.h);
      expect(back).toBeLessThan(depth);
      expect(depth).toBeLessThan(front);
    }
    expect(front).toBeLessThan(door);
  });

  it('tucks a working sleeper or a warmth rest onto the straw and leaves everyone else outside', () => {
    const asleep = sleeper({});
    const shelter = sleeper({ id: 5, pose: 'sit', activity: { kind: 'rest', need: 'warmth', phase: 'work' } });
    const travelling = sleeper({ id: 6, activity: { phase: 'travel' } });
    const far = sleeper({ id: 8, x: 14, y: 24 });
    const resting = sleeper({ id: 10, activity: { kind: 'rest', need: 'energy' } });
    const vigil = sleeper({ id: 11, activity: { kind: 'rest', need: 'warmth', data: { vigil: 1 } } });
    const people = [asleep, shelter, travelling, far, resting, vigil];
    const world = { byId: new Map([[home.id, home]]), persons: people } as World;
    const bed = leanToAlcove(world, asleep);
    expect(bed).toEqual({ id: home.id, ...leanToBedPoint(home, asleep.id) });
    expect(leanToAlcove(world, shelter)?.id).toBe(home.id);
    expect(leanToAlcove(world, travelling)).toBeNull();
    expect(leanToAlcove(world, far)).toEqual({ id: home.id, ...leanToBedPoint(home, far.id) });
    expect(leanToAlcove(world, resting)).toBeNull();
    expect(leanToAlcove(world, vigil)).toBeNull();
    const hut = { ...home, type: 'hut' as const };
    const walled = { byId: new Map([[home.id, hut]]), persons: people } as World;
    expect(leanToAlcove(walled, asleep)).toBeNull();
    const crowd = [1, 2, 3, 4].map((id) => sleeper({ id }));
    const capped = { byId: new Map([[home.id, home]]), persons: crowd } as World;
    expect(leanToAlcove(capped, crowd[0])?.id).toBe(home.id);
    expect(leanToAlcove(capped, crowd[3])).toBeNull();
  });
});

describe('wiring', () => {
  it('splits the lean-to around the drawn body and does not read a simulation edit', () => {
    const renderer = readFileSync('src/render/renderer.ts', 'utf8');
    const characters = readFileSync('src/render/characters.ts', 'utf8');
    expect(renderer).toContain('leanToSortKey(b, \'back\')');
    expect(renderer).toContain('leanToSortKey(b, \'front\')');
    expect(renderer).toContain('drawLeanToFront');
    expect(characters).toContain('if (inAlcove) pose = alcovePose(a?.kind ?? \'rest\');');
    expect(characters).toContain('const bed = leanToAlcove(world, p)');
  });
});
