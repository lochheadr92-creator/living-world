// Presentation only. Crowd places and carried timber are read off the draw; nothing is written into the world.
import { describe, expect, it } from 'vitest';
import { TICKS_PER_YEAR } from '../src/sim/constants';
import type { Person, World } from '../src/sim/types';
import { CharacterRenderer } from '../src/render/characters';
import { BODY_CLEAR, FIRE_EXCLUDE, crowdPlaces } from '../src/render/crowd';
import type { CrowdBody, FirePit } from '../src/render/crowd';
import { distanceToShaft, groundWoodBeam, lineSlopeDeg } from '../src/render/grip';
import type { Shaft } from '../src/render/grip';

const TICK = 8000;

function folk(id: number, x: number, y: number, extra: Record<string, unknown> = {}): Person {
  return {
    id, ent: 'person', alive: true, x, y, px: x, py: y, pose: 'stand', heading: 0, pheading: 0,
    needs: { hunger: 80, thirst: 80, energy: 80, warmth: 50, safety: 80, social: 80 },
    mood: { level: 0, thoughts: [] }, relations: {}, commitments: [], inv: {},
    birthTick: TICK - 30 * TICKS_PER_YEAR, pregnantUntil: 0, wave: 0, hhId: 0,
    look: { skin: 1, hair: 1, hairStyle: 0, shirt: 1, pants: 1, hat: 0, build: 1, height: 1 },
    ...extra,
  } as unknown as Person;
}

function worldOf(people: Person[], extra: Record<string, unknown> = {}): World {
  return {
    tick: TICK,
    persons: people,
    byId: new Map(people.map((p) => [p.id, p])),
    conversations: [],
    meals: [],
    buildings: [],
    occasions: [],
    households: [],
    settings: { dynamics: 'rich', rulesVersion: 314 },
    ...extra,
  } as unknown as World;
}

function apart(points: { x: number; y: number }[]): number {
  let best = Infinity;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      best = Math.min(best, Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y));
    }
  }
  return best;
}

type Call = { name: string; args: number[] };

function recordingCtx(): { ctx: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = [];
  const grad = { addColorStop(): void { /* stub */ } };
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get(_target, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => grad;
      if (prop === 'canvas') return { width: 96, height: 96 };
      return (...args: number[]) => {
        calls.push({ name: String(prop), args });
      };
    },
    set: () => true,
  });
  return { ctx, calls };
}

function segments(calls: Call[]): Shaft[] {
  const out: Shaft[] = [];
  let cursor: [number, number] | null = null;
  for (const call of calls) {
    if (call.name === 'beginPath') cursor = null;
    if ((call.name === 'moveTo' || call.name === 'lineTo') && call.args.length >= 2) {
      const next: [number, number] = [call.args[0], call.args[1]];
      if (call.name === 'lineTo' && cursor) {
        const dx = next[0] - cursor[0];
        const dy = next[1] - cursor[1];
        const len = Math.hypot(dx, dy) || 1;
        out.push({ butt: cursor, tip: next, ux: dx / len, uy: dy / len, gripT: 0 });
      }
      cursor = next;
    }
  }
  return out;
}

function drawPerson(person: Person, world: World): { headX: number; headY: number; calls: Call[] } {
  const view = new CharacterRenderer();
  view.updateAll(world, 0, 3);
  const { ctx, calls } = recordingCtx();
  const head = view.draw(ctx, world, person, 0, 3, { selected: false, hovered: false, night: 0 });
  return { ...head, calls };
}

describe('crowd separation', () => {
  it('spreads people piled on one tile around an unlit fire, outside the pit', () => {
    const people = [1, 2, 3, 4, 5].map((id) => folk(id, 5, 5, { pose: 'sit' }));
    const bystander = folk(8, 20, 20, { pose: 'stand' });
    const fire = { id: 9, ent: 'building', type: 'fire', x: 4.5, y: 4.5, w: 1, h: 1, fuel: 0 };
    const world = worldOf([...people, bystander], { buildings: [fire] });
    const view = new CharacterRenderer();
    const places = [...people, bystander].map((p) => view.visualOrigin(world, p, 0));
    const again = [...people, bystander].map((p) => view.visualOrigin(world, p, 0));
    expect(again).toEqual(places);
    const ring = places.slice(0, 5);
    expect(apart(ring)).toBeGreaterThanOrEqual(BODY_CLEAR - 1e-4);
    for (const at of ring) {
      expect(Math.hypot(at.x - 5, at.y - 5)).toBeGreaterThanOrEqual(FIRE_EXCLUDE - 1e-4);
    }
    expect(new Set(ring.map((at) => `${at.x.toFixed(4)},${at.y.toFixed(4)}`)).size).toBe(5);
    expect(places[5].x).toBeCloseTo(20, 5);
    expect(places[5].y).toBeCloseTo(20, 5);
    for (const p of people) {
      expect(p.x).toBe(5);
      expect(p.y).toBe(5);
    }
  });

  it('eases co-located standers apart and leaves a clear ring where it is', () => {
    const piled: CrowdBody[] = [
      { id: 1, x: 3, y: 3, low: false },
      { id: 2, x: 3, y: 3, low: false },
      { id: 3, x: 3.05, y: 3, low: false },
    ];
    const spread = crowdPlaces(piled, []);
    const pts = piled.map((b) => spread.get(b.id)!);
    expect(apart(pts)).toBeGreaterThanOrEqual(BODY_CLEAR - 1e-4);
    expect(crowdPlaces(piled, [])).toEqual(spread);

    const r = 1.6;
    const seated: CrowdBody[] = [0, 1, 2].map((i) => ({
      id: i + 1,
      x: 10 + Math.cos((i * 2 * Math.PI) / 3) * r,
      y: 10 + Math.sin((i * 2 * Math.PI) / 3) * r,
      low: true,
    }));
    const pit: FirePit[] = [{ id: 1, x: 10, y: 10 }];
    const kept = crowdPlaces(seated, pit);
    for (const b of seated) {
      expect(kept.get(b.id)!.x).toBeCloseTo(b.x, 5);
      expect(kept.get(b.id)!.y).toBeCloseTo(b.y, 5);
    }

    const near = crowdPlaces(
      [{ id: 1, x: 0, y: 0, low: false }, { id: 2, x: 0.4, y: 0, low: false }],
      [],
    );
    const shifted = crowdPlaces(
      [{ id: 1, x: 0.02, y: 0.01, low: false }, { id: 2, x: 0.42, y: 0.01, low: false }],
      [],
    );
    expect(shifted.get(1)!.x - near.get(1)!.x).toBeCloseTo(0.02, 5);
    expect(shifted.get(1)!.y - near.get(1)!.y).toBeCloseTo(0.01, 5);
  });

  it('keeps a sitter\'s seat when someone joins or leaves, and leaves a passer-by alone', () => {
    const pit: FirePit[] = [{ id: 9, x: 5, y: 5 }];
    const seats = new Map<number, Map<number, number>>();
    const a: CrowdBody = { id: 1, x: 5, y: 5, low: true };
    const first = crowdPlaces([a], pit, seats);
    const ax = first.get(1)!.x;
    const ay = first.get(1)!.y;
    expect(Math.hypot(ax - 5, ay - 5)).toBeCloseTo(FIRE_EXCLUDE, 5);

    const b: CrowdBody = { id: 2, x: 5, y: 5, low: true };
    const two = crowdPlaces([a, b], pit, seats);
    expect(two.get(1)!.x).toBe(ax);
    expect(two.get(1)!.y).toBe(ay);
    const bx = two.get(2)!.x;
    const by = two.get(2)!.y;
    expect(Math.hypot(bx - ax, by - ay)).toBeGreaterThanOrEqual(BODY_CLEAR - 1e-4);

    const c: CrowdBody = { id: 3, x: 5.02, y: 5, low: true };
    const three = crowdPlaces([a, b, c], pit, seats);
    expect(three.get(1)!.x).toBe(ax);
    expect(three.get(1)!.y).toBe(ay);
    expect(three.get(2)!.x).toBe(bx);
    expect(three.get(2)!.y).toBe(by);
    expect(Math.hypot(three.get(3)!.x - 5, three.get(3)!.y - 5)).toBeCloseTo(FIRE_EXCLUDE, 5);

    const left = crowdPlaces([a, c], pit, seats);
    expect(left.get(1)!.x).toBe(ax);
    expect(left.get(1)!.y).toBe(ay);
    expect(left.get(3)!.x).toBe(three.get(3)!.x);
    expect(left.get(3)!.y).toBe(three.get(3)!.y);

    const walker: CrowdBody = { id: 7, x: 5.5, y: 5, low: false };
    const passing = crowdPlaces([walker], pit);
    expect(passing.get(7)!.x).toBeCloseTo(5.5, 5);
    expect(passing.get(7)!.y).toBeCloseTo(5, 5);
    const withWalker = crowdPlaces([a, c, walker], pit, seats);
    expect(withWalker.get(1)!.x).toBe(ax);
    expect(withWalker.get(1)!.y).toBe(ay);
    expect(withWalker.get(3)!.x).toBe(three.get(3)!.x);
    expect(withWalker.get(3)!.y).toBe(three.get(3)!.y);
  });

  it('eases a render offset across a tick boundary instead of snapping backwards', () => {
    const a = folk(1, 1.4, 0, { px: 1, py: 0, x: 1.4, y: 0 });
    const b = folk(2, 1.1, 0, { px: 1.1, py: 0, x: 1.1, y: 0 });
    const world = worldOf([a, b]);
    const view = new CharacterRenderer();
    const end = view.visualOrigin(world, a, 1);
    // The interpolated point stays at 1.4. The destination has crossed to the other side of b.
    // Separating on that destination would reverse the offset and yank the figure backwards.
    world.tick = TICK + 1;
    a.px = 1.4;
    a.py = 0;
    a.x = 0.85;
    a.y = 0;
    const start = view.visualOrigin(world, a, 0, 1 / 60, false);
    expect(Math.abs(start.x - end.x)).toBeLessThan(0.05);
    expect(Math.abs(start.y - end.y)).toBeLessThan(0.05);

    const fire = { id: 4, ent: 'building', type: 'fire', x: 7.5, y: 7.5, w: 1, h: 1, fuel: 1 };
    const sitter = folk(3, 8, 8, { pose: 'stand' });
    const seated = worldOf([sitter], { buildings: [fire] });
    const glide = new CharacterRenderer();
    const alone = glide.visualOrigin(seated, sitter, 0);
    expect(alone.x).toBeCloseTo(8, 5);
    expect(alone.y).toBeCloseTo(8, 5);
    seated.tick = TICK + 1;
    sitter.pose = 'sit';
    const stepped = glide.visualOrigin(seated, sitter, 0, 1 / 60, false);
    const step = Math.hypot(stepped.x - 8, stepped.y - 8);
    expect(step).toBeGreaterThan(0.02);
    expect(step).toBeLessThan(0.35);
    seated.tick = TICK + 2;
    const cut = glide.visualOrigin(seated, sitter, 0, 1 / 60, true);
    expect(Math.hypot(cut.x - 8, cut.y - 8)).toBeGreaterThanOrEqual(FIRE_EXCLUDE - 1e-4);
    const toward = (stepped.x - 8) * (cut.x - 8) + (stepped.y - 8) * (cut.y - 8);
    expect(toward).toBeGreaterThan(0);
  });
});

describe('seated timber', () => {
  it('lays a shoulder log flat beside a sitter, a sleeper, and a fireside meal', () => {
    const beam = groundWoodBeam([40, 80], 1, 0, 0, 1, 1);
    expect(beam.slopeDeg).toBeGreaterThan(20);
    expect(distanceToShaft([40, 80], { butt: beam.butt, tip: beam.tip, ux: beam.ux, uy: beam.uy, gripT: 0 })).toBeGreaterThan(8);

    const cases: { pose: string; extra: Record<string, unknown> }[] = [
      { pose: 'sit', extra: {} },
      { pose: 'sleep', extra: {} },
      { pose: 'eat', extra: { activity: { kind: 'attend_meal', phase: 'work', data: {} } } },
      { pose: 'stand', extra: { activity: { kind: 'wander', phase: 'work', data: { evening: 'fire' } } } },
    ];
    for (const item of cases) {
      const person = folk(2, 1, 1, { pose: item.pose, inv: { wood: 2 }, ...item.extra });
      const drawn = drawPerson(person, worldOf([person]));
      const longs = segments(drawn.calls).filter((s) => Math.hypot(s.tip[0] - s.butt[0], s.tip[1] - s.butt[1]) > 20);
      expect(longs.length).toBeGreaterThan(0);
      // The log is beside the body. A shoulder beam is centred under the head and would miss this gap.
      for (const s of longs) expect(distanceToShaft([drawn.headX, drawn.headY], s)).toBeGreaterThan(18);
    }

    const standing = folk(2, 1, 1, { pose: 'stand', inv: { wood: 2 } });
    const up = drawPerson(standing, worldOf([standing]));
    const shoulder = segments(up.calls).filter((s) => {
      const len = Math.hypot(s.tip[0] - s.butt[0], s.tip[1] - s.butt[1]);
      const midY = (s.butt[1] + s.tip[1]) / 2;
      const slope = lineSlopeDeg(s.butt, s.tip);
      return len > 16 && slope > 8 && slope < 24 && midY < up.headY + 14;
    });
    expect(shoulder.length).toBeGreaterThan(0);
  });
});
