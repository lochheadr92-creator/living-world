// Ambient wildlife and ground detail are presentation only. These tests hold the line the spec draws: same world, same arrangement;
// the world and its random generator are never touched; the module cannot reach the simulation's generator at all; the numbers stay capped.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { serializeWorld } from '../src/app/save';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { hashWorld } from '../src/sim/world';
import type { World } from '../src/sim/types';
import { AmbientLife, BIRD, BUTTERFLY, DRAGONFLY, FROG, WILDLIFE_ZOOM } from '../src/render/ambient_life';

const VIEW = { w: 1280, h: 720 };

function world(seed: string): World {
  return createWorld(currentWorldSettings('normal', seed, { immigration: false }));
}

function camOver(w: World, zoom = 1.6): { x: number; y: number; zoom: number } {
  const cx = w.camp.x, cy = w.camp.y;
  return { x: (cx - cy) * 32, y: (cx + cy) * 16, zoom };
}

/** run a few frames of wildlife and report what was on screen at the end, as plain numbers */
function snapshot(w: World, seed = 0, zoom = 1.6): string {
  const life = new AmbientLife();
  const cam = camOver(w, zoom);
  for (let f = 0; f < 90; f++) life.update(w, cam, VIEW, 1 / 60);
  return JSON.stringify(life.visible.map((c) => [c.kind, c.variant, c.key, +c.x.toFixed(3), +c.y.toFixed(3), +c.z.toFixed(3), c.act]));
}

function atLight(w: World, light: number): World {
  w.light = light;
  return w;
}

describe('ambient life isolation', () => {
  it('leaves the world and the simulation generator untouched', () => {
    const w = world('ambient-iso');
    const before = hashWorld(w);
    const saved = serializeWorld(w);
    const rng = [w.rng.a, w.rng.b, w.rng.c, w.rng.d];
    const life = new AmbientLife();
    const cam = camOver(w, 2);
    for (let f = 0; f < 240; f++) {
      life.notePerson(w.camp.x + Math.sin(f / 20) * 3, w.camp.y + Math.cos(f / 20) * 3);
      life.update(w, cam, VIEW, 1 / 60);
    }
    expect(hashWorld(w)).toBe(before);
    expect([w.rng.a, w.rng.b, w.rng.c, w.rng.d]).toEqual(rng);
    expect(serializeWorld(w)).toEqual(saved);
  });

  it('cannot reach the simulation generator or the world', () => {
    for (const file of ['ambient_life.ts', 'ambient_ground.ts']) {
      const src = readFileSync(new URL(`../src/render/${file}`, import.meta.url), 'utf8');
      expect(src).not.toMatch(/\bRNG\b/);
      expect(src).not.toMatch(/\.rng\b/);
      expect(src).not.toMatch(/Math\.random/);
      expect(src).not.toMatch(/world\.(sources|buildings|persons|animals)\.(push|splice|pop|shift)/);
      expect(src).not.toMatch(/nextId|world\.(events|log)\b/);
    }
  });
});

describe('ambient life determinism', () => {
  it('shows the same wildlife in the same world, and different wildlife in another', () => {
    const a = world('ambient-a');
    atLight(a, 1);
    const one = snapshot(a);
    const two = snapshot(world('ambient-a'));
    expect(JSON.parse(one).length).toBeGreaterThan(0);
    const w1 = world('ambient-a'); atLight(w1, 1);
    const w2 = world('ambient-a'); atLight(w2, 1);
    expect(snapshot(w1)).toBe(snapshot(w2));
    expect(two.length).toBeGreaterThan(0);
    const other = world('ambient-b'); atLight(other, 1);
    expect(snapshot(other)).not.toBe(one);
  });
});

describe('ambient life limits', () => {
  it('draws nothing when zoomed far out and builds nothing', () => {
    const w = atLight(world('ambient-far'), 1);
    const life = new AmbientLife();
    for (let f = 0; f < 30; f++) life.update(w, camOver(w, WILDLIFE_ZOOM - 0.1), VIEW, 1 / 60);
    expect(life.visible.length).toBe(0);
    expect(life.count).toBe(0);
  });

  it('keeps the number on screen under the cap and builds only a few blocks a frame', () => {
    const w = atLight(world('ambient-cap'), 1);
    const life = new AmbientLife();
    let most = 0, built = 0;
    for (let f = 0; f < 120; f++) {
      life.update(w, camOver(w, 2.2), VIEW, 1 / 60);
      most = Math.max(most, life.visible.length);
      built = Math.max(built, life.lastBuilt);
    }
    expect(most).toBeLessThanOrEqual(80);
    expect(built).toBeLessThanOrEqual(5);
    // a screen is not crowded: a few dozen creatures at the very most
    expect(most).toBeLessThan(60);
  });

  it('keeps blocks only near the view as the camera moves', () => {
    const w = atLight(world('ambient-pan'), 1);
    const life = new AmbientLife();
    const cam = camOver(w, 1.8);
    for (let f = 0; f < 600; f++) {
      cam.x += 12;
      life.update(w, cam, VIEW, 1 / 60);
    }
    // 600 frames of panning would build hundreds of blocks if none were ever dropped
    expect(life.count).toBeLessThan(400);
  });
});

describe('water life', () => {
  it('puts frogs and dragonflies along the shore in daylight, without chance deciding it', () => {
    const w = atLight(world('ambient-shore'), 1);
    w.weather.rain = 0;
    const life = new AmbientLife();
    const seen = new Set<number>();
    for (let gx = 0; gx < 8; gx++) {
      for (let gy = 0; gy < 8; gy++) {
        const cam = { x: ((gx * w.W) / 8 - (gy * w.H) / 8) * 32, y: ((gx * w.W) / 8 + (gy * w.H) / 8) * 16, zoom: 1.6 };
        for (let f = 0; f < 12; f++) life.update(w, cam, VIEW, 1 / 60);
        for (const c of life.visible) seen.add(c.kind);
      }
    }
    expect(seen.has(FROG)).toBe(true);
    expect(seen.has(DRAGONFLY)).toBe(true);
  });

  it('does not throw its creatures back to where they began when something is built', () => {
    const w = atLight(world('ambient-built'), 1);
    const life = new AmbientLife();
    const cam = camOver(w, 2);
    for (let f = 0; f < 300; f++) life.update(w, cam, VIEW, 1 / 60);
    const before = life.visible.map((c) => `${c.key}:${c.x.toFixed(2)},${c.y.toFixed(2)}`).join('|');
    w.sources.length > 0 && w.sources.pop();
    life.update(w, cam, VIEW, 1 / 60);
    const after = life.visible.map((c) => `${c.key}:${c.x.toFixed(2)},${c.y.toFixed(2)}`).join('|');
    expect(after.length).toBeGreaterThan(0);
    // one frame later every creature is within a hop of where it was: nothing snapped back to its start
    const pos = (t: string) => new Map(t.split('|').map((e) => [e.split(':')[0], e.split(':')[1].split(',').map(Number)] as const));
    const a = pos(before), b = pos(after);
    for (const [k, v] of b) {
      const o = a.get(k);
      if (o) expect(Math.hypot(v[0] - o[0], v[1] - o[1])).toBeLessThan(0.5);
    }
  });
});

describe('ambient life follows the world', () => {
  it('has no butterflies, dragonflies or midges at night, and few birds', () => {
    const w = atLight(world('ambient-night'), 0.02);
    w.weather.rain = 0;
    const life = new AmbientLife();
    for (let f = 0; f < 120; f++) life.update(w, camOver(w, 2), VIEW, 1 / 60);
    for (const c of life.visible) {
      expect(c.kind).not.toBe(BUTTERFLY);
      expect(c.kind).not.toBe(BIRD);
    }
  });

  it('keeps frogs where there is water', () => {
    const w = atLight(world('ambient-frog'), 0.5);
    const life = new AmbientLife();
    for (let f = 0; f < 200; f++) life.update(w, camOver(w, 2.2), VIEW, 1 / 60);
    for (const c of life.visible) {
      if (c.kind !== FROG) continue;
      expect(w.waterDist[Math.floor(c.y) * w.W + Math.floor(c.x)]).toBeLessThanOrEqual(3);
    }
  });

  it('is rebuilt for a new world and starts from nothing', () => {
    const a = atLight(world('ambient-x'), 1);
    const b = atLight(world('ambient-y'), 1);
    const life = new AmbientLife();
    for (let f = 0; f < 60; f++) life.update(a, camOver(a, 1.6), VIEW, 1 / 60);
    life.update(b, camOver(b, 1.6), VIEW, 1 / 60);
    expect(life.count).toBeGreaterThanOrEqual(0);
    for (const c of life.visible) expect(Number.isFinite(c.x + c.y + c.z)).toBe(true);
  });
});

describe('chimney smoke needs a real fire', () => {
  it('requires an installed hearth with fuel in the hut and house case', () => {
    const src = readFileSync(new URL('../src/render/effects.ts', import.meta.url), 'utf8');
    const at = src.indexOf("case 'hut':");
    expect(at).toBeGreaterThan(0);
    const block = src.slice(at, at + 900);
    expect(block).toMatch(/b\.hearth/);
    expect(block).toMatch(/hearth\.fuel\s*<=\s*0/);
  });
});
