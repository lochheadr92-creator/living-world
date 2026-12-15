// The crowd layer is two recordings that swell and fade on their own cycles; a distant rural bed rides with the nature layer by day.
import { describe, expect, it } from 'vitest';
import { ruralGain, wallaMix } from '../src/audio/soundscape';

const NAMES = ['walla', 'terrace'] as const;
const level = (m: Record<(typeof NAMES)[number], number>) => Math.sqrt(NAMES.reduce((s, n) => s + m[n] * m[n], 0));

describe('wallaMix', () => {
  it('holds the total level steady at any time', () => {
    for (let t = 0; t < 1200; t += 7) expect(level(wallaMix(t, 0.5))).toBeCloseTo(1, 5);
  });

  it('is deterministic for a time and group size', () => {
    expect(wallaMix(123.4, 0.3)).toEqual(wallaMix(123.4, 0.3));
  });

  it('varies over time: the leading recording changes', () => {
    const lead = new Set<string>();
    for (let t = 0; t < 900; t += 5) {
      const m = wallaMix(t, 0.5);
      lead.add(NAMES.reduce((a, b) => (m[a] >= m[b] ? a : b)));
    }
    expect(lead.size).toBe(2);
  });

  it('leans on the dense exterior crowd for big groups and the terrace for small ones', () => {
    let big = 0, small = 0;
    for (let t = 0; t < 900; t += 5) {
      big += wallaMix(t, 1).walla - wallaMix(t, 1).terrace;
      small += wallaMix(t, 0).walla - wallaMix(t, 0).terrace;
    }
    expect(big).toBeGreaterThan(small);
  });
});

describe('ruralGain', () => {
  it('is silent at night and comes and goes by day', () => {
    for (let t = 0; t < 600; t += 10) expect(ruralGain(t, 0)).toBe(0);
    const day: number[] = [];
    for (let t = 0; t < 600; t += 10) day.push(ruralGain(t, 1));
    expect(Math.max(...day)).toBeGreaterThan(0.8);
    expect(Math.min(...day)).toBeLessThan(0.3);
    expect(Math.min(...day)).toBeGreaterThan(0);
  });
});
