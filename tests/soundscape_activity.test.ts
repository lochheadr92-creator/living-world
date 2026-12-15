// Work, fire and children sounds follow what is on screen: people at work by trade, lit fires and those sitting round them, children together.
import { describe, expect, it } from 'vitest';
import { activityMix, sampleSound, type SoundscapeClock } from '../src/audio/soundscape';
import { TICKS_PER_YEAR } from '../src/sim/constants';
import type { World } from '../src/sim/types';

const none = { chop: 0, build: 0, stone: 0, smith: 0, dig: 0, hearth: 0 };
const clock = (over: Partial<SoundscapeClock> = {}): SoundscapeClock =>
  ({ light: 1, rain: 0, zoom: 1.6, visiblePeople: 0, work: { ...none }, fires: 0, fireside: 0, children: 0, ...over });
const peak = (over: Partial<SoundscapeClock>) => {
  const top: Record<string, number> = {};
  for (let t = 0; t < 400; t += 2) {
    for (const [k, v] of Object.entries(activityMix(clock(over), t))) top[k] = Math.max(top[k] ?? 0, v);
  }
  return top;
};

describe('work, fire and children sounds', () => {
  it('stay silent when nothing that makes them is on screen', () => {
    expect(Object.values(peak({})).every((v) => v === 0)).toBe(true);
  });

  it('give each kind of work its own sound and no other', () => {
    const pairs: [keyof typeof none, string][] = [['chop', 'chop'], ['build', 'hammer'], ['stone', 'stone'], ['smith', 'smith'], ['dig', 'dig']];
    for (const [group, sample] of pairs) {
      const top = peak({ work: { ...none, [group]: 1 } });
      expect(top[sample]).toBeGreaterThan(0.2);
      for (const [, other] of pairs) if (other !== sample) expect(top[other]).toBe(0);
      expect(top.playA + top.fireside).toBe(0);
    }
  });

  it('crackle for a lit fire or a kiln or oven at work, and gather voices round a fire with two or more there, more so at night', () => {
    expect(peak({ fires: 1 }).crackle).toBeGreaterThan(0.5);
    expect(peak({ work: { ...none, hearth: 1 } }).crackle).toBeGreaterThan(0.5);
    expect(peak({ fires: 1, fireside: 1 }).fireside).toBe(0);
    const day = peak({ fires: 1, fireside: 4 }).fireside;
    const night = peak({ fires: 1, fireside: 4, light: 0 }).fireside;
    expect(day).toBeGreaterThan(0.3);
    expect(night).toBeGreaterThan(day);
  });

  it('play children sounds only for children together, drifting between three recordings', () => {
    const alone = peak({ children: 1 });
    expect(alone.playA + alone.playB + alone.playC).toBe(0);
    const group = peak({ children: 4 });
    for (const k of ['playA', 'playB', 'playC']) expect(group[k]).toBeGreaterThan(0.2);
  });

  it('fall silent when zoomed far out', () => {
    const far = peak({ zoom: 0.35, fires: 2, fireside: 5, children: 5, work: { chop: 2, build: 2, stone: 2, smith: 2, dig: 2, hearth: 2 } });
    expect(Object.values(far).every((v) => v === 0)).toBe(true);
  });

  it('counts workers by trade, children, lit fires in view and the people round them', () => {
    const tick = 100 * TICKS_PER_YEAR;
    const person = (id: number, x: number, y: number, age: number, activity: unknown = null, pose = 'stand') =>
      ({ id, alive: true, x, y, pose, birthTick: tick - age * TICKS_PER_YEAR, activity });
    const world = {
      tick, light: 1, weather: { rain: 0 }, settings: { dynamics: 'rich', rulesVersion: 323 },
      buildings: [
        { type: 'fire', x: 0, y: 0, fuel: 3 },
        { type: 'fire', x: 1, y: 1, fuel: 0 },
        { type: 'fire', x: 400, y: 400, fuel: 3 },
      ],
      animals: [],
      persons: [
        person(1, 0.5, 1, 30, { kind: 'build' }),
        person(2, 1, 0.5, 30, { kind: 'till' }),
        person(3, 2, 1, 6),
        person(4, 1.5, 2, 7),
        person(5, 9, 9, 8, null, 'sleep'),
        person(6, 300, 300, 30, { kind: 'build' }),
      ],
    } as unknown as World;
    const c = sampleSound(world, { x: 0, y: 0, zoom: 1 }, { w: 800, h: 600 });
    expect(c.fires).toBe(1);
    expect(c.children).toBe(2);
    expect(c.work).toEqual({ ...none, build: 1, dig: 1 });
    expect(c.fireside).toBe(4);
    expect(c.visiblePeople).toBe(4);
  });
});
