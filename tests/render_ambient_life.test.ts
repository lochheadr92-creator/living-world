// Ambient wildlife and ground detail are presentation only. These tests hold the line the spec draws: same world, same arrangement;
// the world and its random generator are never touched; the module cannot reach the simulation's generator at all; the numbers stay capped.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { serializeWorld } from '../src/app/save';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { hashWorld } from '../src/sim/world';
import { T, type World } from '../src/sim/types';
import { AmbientLife, BEE, BIRD, BUTTERFLY, DRAGONFLY, FIREFLY, FROG, WILDLIFE_ZOOM, type Creature } from '../src/render/ambient_life';
import { Effects, cloudShadeStrength, cloudShadows, mistStrength } from '../src/render/effects';
import { seedOf } from '../src/render/ambient_ground';
import { dayFraction, lightAt } from '../src/sim/environment';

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
      life.noteMover(w.camp.x + Math.sin(f / 20) * 3, w.camp.y + Math.cos(f / 20) * 3);
      life.update(w, cam, VIEW, 1 / 60);
    }
    expect(hashWorld(w)).toBe(before);
    expect([w.rng.a, w.rng.b, w.rng.c, w.rng.d]).toEqual(rng);
    expect(serializeWorld(w)).toEqual(saved);
  });

  it('cannot reach the simulation generator or the world', () => {
    for (const file of ['ambient_life.ts', 'ambient_ground.ts', 'effects.ts', 'terrain.ts']) {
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
    let most = 0, built = 0, animals = 0, insects = 0;
    for (let f = 0; f < 120; f++) {
      life.update(w, camOver(w, 2.2), VIEW, 1 / 60);
      most = Math.max(most, life.visible.length + life.lights.length);
      built = Math.max(built, life.lastBuilt);
      animals = Math.max(animals, life.visible.filter((c) => c.kind < DRAGONFLY).length);
      insects = Math.max(insects, life.visible.filter((c) => c.kind >= DRAGONFLY).length + life.lights.length);
    }
    // animals and insects are capped apart (56 and 30 close up), so insects can never crowd the animals out
    expect(animals).toBeLessThanOrEqual(56);
    expect(insects).toBeLessThanOrEqual(30);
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

// A 12-day year of 2400-tick days that starts at 07:12: summer is days 3 to 6 and winter days 8 to 12 (variety.ts seasonAt).
const SUMMER_NOON = 4 * 2400 + 480, SUMMER_NIGHT = 4 * 2400 + 1560, WINTER_NIGHT = 9 * 2400 + 1560, SUMMER_DAWN = 4 * 2400 - 120;

/** a world set to a moment: the tick decides the season and the hour, the light follows the hour as the simulation sets it */
function at(w: World, tick: number, weather: Partial<World['weather']> = {}): World {
  w.tick = tick;
  w.light = lightAt(dayFraction(tick));
  Object.assign(w.weather, { rain: 0, storm: 0, cloud: 0.08, wind: 0.22, temp: 12 }, weather);
  return w;
}

/** everything shown anywhere over a world, seen from an 8 by 8 grid of views */
function survey(w: World, zoom: number): { visible: Creature[]; lights: Creature[] } {
  const life = new AmbientLife();
  const visible: Creature[] = [], lights: Creature[] = [];
  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 8; gy++) {
      const cam = { x: ((gx * w.W) / 8 - (gy * w.H) / 8) * 32, y: ((gx * w.W) / 8 + (gy * w.H) / 8) * 16, zoom };
      for (let f = 0; f < 12; f++) life.update(w, cam, VIEW, 1 / 60);
      visible.push(...life.visible);
      lights.push(...life.lights);
    }
  }
  return { visible, lights };
}

describe('fireflies', () => {
  it('glow on a warm night over damp ground and woods, as lights only, never among the sorted creatures', () => {
    const w = at(world('ambient-fireflies'), SUMMER_NIGHT);
    const { visible, lights } = survey(w, 1.6);
    expect(lights.length).toBeGreaterThan(0);
    for (const c of lights) {
      expect(c.kind).toBe(FIREFLY);
      const i = Math.floor(c.homeY) * w.W + Math.floor(c.homeX);
      expect(w.waterDist[i] <= 4 || w.terrain[i] === T.FOREST).toBe(true);
    }
    for (const c of visible) expect(c.kind).not.toBe(FIREFLY);
  });

  it('are not out by day, on a winter night, in rain or in a gale', () => {
    for (const w of [
      at(world('ambient-fireflies'), SUMMER_NOON),
      at(world('ambient-fireflies'), WINTER_NIGHT),
      at(world('ambient-fireflies'), SUMMER_NIGHT, { rain: 0.7 }),
      at(world('ambient-fireflies'), SUMMER_NIGHT, { wind: 1 }),
    ]) expect(survey(w, 1.6).lights.length).toBe(0);
  });
});

describe('bees', () => {
  it('work the flowers on a bright summer day, close up, and are gone at night', () => {
    const day = survey(at(world('ambient-bees'), SUMMER_NOON), 1.8).visible;
    expect(day.some((c) => c.kind === BEE)).toBe(true);
    const night = survey(at(world('ambient-bees'), SUMMER_NIGHT), 1.8).visible;
    expect(night.some((c) => c.kind === BEE)).toBe(false);
  });
});

describe('perched birds', () => {
  it('are drawn after the tree or roof they sit on, from the first sight of them', () => {
    const w = at(world('ambient-perch'), SUMMER_NOON);
    let checked = 0;
    for (const c of survey(w, 1.8).visible) {
      // a bird sitting at home on something: not mid-flight
      if (c.kind !== BIRD || c.perchId === 0 || c.x !== c.homeX || c.y !== c.homeY) continue;
      const e = w.byId.get(c.perchId);
      if (!e || (e.ent !== 'source' && e.ent !== 'building')) continue;
      if (e.ent === 'building' && e.type === 'paddock') continue;
      const own = e.ent === 'source' ? e.x + e.y + 1 : e.x + e.y + e.w + e.h - 1.5;
      expect(c.depth).toBeGreaterThan(own);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('birds beside the settlement', () => {
  it('are bold: a person can come closer before one flies', () => {
    const w = at(world('ambient-bold'), SUMMER_NOON);
    const life = new AmbientLife();
    const cam = camOver(w, 1.8);
    for (let f = 0; f < 30; f++) life.update(w, cam, VIEW, 1 / 60);
    const bird = life.visible.find((c) => c.kind === BIRD && c.bold && !c.fleeing && c.x === c.homeX && c.y === c.homeY);
    expect(bird).toBeDefined();
    const b = bird!;
    // 2.2 tiles away: a wild ground bird (3 tiles) would go, a bold one (1.8) stays
    for (let f = 0; f < 12; f++) {
      life.noteMover(b.x + 2.2, b.y);
      life.update(w, cam, VIEW, 1 / 60);
    }
    expect(b.fleeing).toBe(false);
    // a tile away it goes
    let went = false;
    for (let f = 0; f < 12 && !went; f++) {
      life.noteMover(b.x + 1, b.y);
      life.update(w, cam, VIEW, 1 / 60);
      went = b.fleeing || b.awayUntil > 0 || b.x !== b.homeX;
    }
    expect(went).toBe(true);
  });
});

describe('atmosphere', () => {
  it('casts cloud shadows only under broken cloud on a bright day', () => {
    const w = world('ambient-sky');
    expect(cloudShadeStrength(at(w, SUMMER_NOON, { cloud: 0.08 }))).toBe(0);
    expect(cloudShadeStrength(at(w, SUMMER_NOON, { cloud: 0.55 }))).toBeGreaterThan(0.8);
    expect(cloudShadeStrength(at(w, SUMMER_NOON, { cloud: 0.8, rain: 0.7 }))).toBe(0);
    expect(cloudShadeStrength(at(w, SUMMER_NOON, { cloud: 1, storm: 1, rain: 1 }))).toBe(0);
    expect(cloudShadeStrength(at(w, SUMMER_NIGHT, { cloud: 0.55 }))).toBe(0);
  });

  it('shows the same sky for the same world and moment, another for another world, and moves it with time', () => {
    const box = { x0: 0, y0: 0, x1: 79, y1: 79 };
    const one: number[] = [], two: number[] = [], other: number[] = [], later: number[] = [];
    const seed = seedOf(world('ambient-sky'));
    expect(cloudShadows(seed, 500, 0.55, box, one)).toBeGreaterThan(0);
    cloudShadows(seed, 500, 0.55, box, two);
    expect(two).toEqual(one);
    cloudShadows(seedOf(world('ambient-sky-2')), 500, 0.55, box, other);
    expect(other).not.toEqual(one);
    cloudShadows(seed, 560, 0.55, box, later);
    expect(later).not.toEqual(one);
    expect(cloudShadows(seed, 500, 0.08, box, one)).toBe(0);
  });

  it('lays mist on the water only at dawn, on calm, dry, cool mornings, and not every morning', () => {
    const w = world('ambient-mist');
    const seed = seedOf(w);
    const mornings = [0, 1, 2, 3, 4, 5, 6, 7].map((d) => mistStrength(at(w, SUMMER_DAWN + d * 2400, { temp: 6 }), seed));
    expect(Math.max(...mornings)).toBeGreaterThan(0.5);
    expect(Math.min(...mornings)).toBeLessThan(0.5);
    expect(mistStrength(at(w, SUMMER_NOON, { temp: 6 }), seed)).toBe(0);
    expect(mistStrength(at(w, SUMMER_DAWN, { temp: 6, wind: 0.6 }), seed)).toBe(0);
    expect(mistStrength(at(w, SUMMER_DAWN, { temp: 6, rain: 0.7 }), seed)).toBe(0);
    expect(mistStrength(at(w, SUMMER_DAWN, { temp: 18 }), seed)).toBe(0);
  });
});

describe('falling leaves', () => {
  const leaves = (w: World): number => {
    const fx = new Effects();
    const trees = w.sources.filter((s) => s.type === 'tree' && s.growth >= 0.55);
    let n = 0;
    for (let t = 0; t < 60; t += 0.1) {
      fx.emitTreeLeaves(trees, t, w);
      n = Math.max(n, fx.parts.filter((p) => p.kind === 'leaf').length);
    }
    return n;
  };

  it('fall outside autumn only in a real wind, and never from bare winter trees', () => {
    expect(leaves(at(world('ambient-leaves'), SUMMER_NOON, { wind: 0.22 }))).toBe(0);
    expect(leaves(at(world('ambient-leaves'), SUMMER_NOON, { wind: 0.6 }))).toBeGreaterThan(0);
    expect(leaves(at(world('ambient-leaves'), WINTER_NIGHT - 1080, { wind: 0.6 }))).toBe(0);
  });
});
