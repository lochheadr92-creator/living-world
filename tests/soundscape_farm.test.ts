import { describe, expect, it } from 'vitest';
import { farmMix, sampleSound, settlementMix } from '../src/audio/soundscape';

const clock = (farm: { chicken: number; cow: number; goat: number }, over: Record<string, number> = {}) =>
  ({ light: 1, rain: 0, zoom: 1.6, visiblePeople: 0, farm, ...over });

describe('farm and village sound beds', () => {
  it('stay silent when no farm animals are on screen', () => {
    const g = farmMix(clock({ chicken: 0, cow: 0, goat: 0 }), 31);
    expect(Object.values(g).every((v) => v === 0)).toBe(true);
  });

  it('belong to the species in view: chickens give hens, cows give cow and pasture, goats give goat calls', () => {
    let hens = 0, cow = 0, goat = 0, rooster = 0, pasture = 0;
    for (let t = 0; t < 300; t += 3) {
      const c = farmMix(clock({ chicken: 5, cow: 0, goat: 0 }), t);
      hens = Math.max(hens, c.hens); rooster = Math.max(rooster, c.rooster);
      expect(c.cow + c.pasture + c.goat).toBe(0);
      const w = farmMix(clock({ chicken: 0, cow: 4, goat: 0 }), t);
      cow = Math.max(cow, w.cow); pasture = Math.max(pasture, w.pasture);
      expect(w.hens + w.rooster + w.goat).toBe(0);
      goat = Math.max(goat, farmMix(clock({ chicken: 0, cow: 0, goat: 3 }), t).goat);
    }
    for (const v of [hens, rooster, cow, pasture, goat]) expect(v).toBeGreaterThan(0.2);
  });

  it('fall quiet at night, in heavy rain and when zoomed far out', () => {
    const f = { chicken: 5, cow: 5, goat: 5 };
    const day = farmMix(clock(f), 40);
    const night = farmMix(clock(f, { light: 0 }), 40);
    expect(night.hens + night.rooster + night.cow + night.goat).toBe(0);
    expect(night.pasture).toBeLessThan(day.pasture);
    const far = farmMix(clock(f, { zoom: 0.35 }), 40);
    expect(Object.values(far).every((v) => v === 0)).toBe(true);
    const rain = farmMix(clock(f, { rain: 1 }), 40);
    expect(rain.hens).toBeLessThan(day.hens);
  });

  it('cycle the village voice recordings so each one is heard and none is constant', () => {
    const seen = { murmur: [] as number[], hamlet: [] as number[], market: [] as number[] };
    for (let t = 0; t < 600; t += 5) {
      const m = settlementMix(t);
      (Object.keys(seen) as (keyof typeof seen)[]).forEach((k) => seen[k].push(m[k]));
    }
    for (const k of Object.keys(seen) as (keyof typeof seen)[]) {
      expect(Math.max(...seen[k])).toBeGreaterThan(0.5);
      expect(Math.min(...seen[k])).toBeLessThan(0.3 + (k === 'murmur' ? 0.3 : 0));
    }
  });

  it('counts only farm animals inside the viewport, and sheep with goats', () => {
    const an = (type: string, x: number, y: number) => ({ type, x, y });
    const world = {
      persons: [], light: 1, weather: { rain: 0 },
      animals: [an('chicken', 0, 0), an('chicken', 1, 1), an('cow', 0, 0), an('sheep', 1, 0), an('goat', 0, 1), an('wolf', 0, 0), an('pig', 0, 0), an('chicken', 400, 400)],
    } as never;
    const c = sampleSound(world, { x: 0, y: 0, zoom: 1 }, { w: 800, h: 600 });
    expect(c.farm).toEqual({ chicken: 2, cow: 1, goat: 2 });
  });
});
