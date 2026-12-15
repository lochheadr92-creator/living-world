// The crowd layer is four recordings that swell and fade on their own cycles.
import { describe, expect, it } from 'vitest';
import { wallaMix } from '../src/audio/soundscape';

const NAMES = ['walla', 'terrace', 'pubA', 'pubB'] as const;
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
    expect(lead.size).toBeGreaterThanOrEqual(3);
  });

  it('leans on the dense exterior crowd for big groups and the terrace for small ones', () => {
    let big = 0, small = 0;
    for (let t = 0; t < 900; t += 5) {
      big += wallaMix(t, 1).walla - wallaMix(t, 1).terrace;
      small += wallaMix(t, 0).walla - wallaMix(t, 0).terrace;
    }
    expect(big).toBeGreaterThan(small);
  });

  it('keeps the pub recordings in the background', () => {
    let pub = 0, rest = 0;
    for (let t = 0; t < 900; t += 5) {
      const m = wallaMix(t, 0.5);
      pub += m.pubA * m.pubA + m.pubB * m.pubB;
      rest += m.walla * m.walla + m.terrace * m.terrace;
    }
    expect(pub).toBeLessThan(rest);
  });
});
