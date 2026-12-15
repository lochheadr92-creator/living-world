// The distant rural bed rides with the nature layer by day.
import { describe, expect, it } from 'vitest';
import { ruralGain } from '../src/audio/soundscape';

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
