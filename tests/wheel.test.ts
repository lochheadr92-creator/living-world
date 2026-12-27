import { describe, expect, it } from 'vitest';
import { NOTCH, oneClick, panelStep, wheelPixels } from '../src/ui/wheel';

describe('one click of the wheel', () => {
  it('reads lines and pages as pixels', () => {
    expect(wheelPixels({ deltaY: 3, deltaMode: 1 }, 500)).toBe(99);
    expect(wheelPixels({ deltaY: -1, deltaMode: 2 }, 500)).toBe(-500);
    expect(wheelPixels({ deltaY: 200, deltaMode: 0 }, 500)).toBe(200);
  });
  it('zooms the map by one ordinary click even when Windows sends six lines', () => {
    expect(oneClick(200)).toBe(NOTCH);
    expect(oneClick(-200)).toBe(-NOTCH);
    expect(oneClick(6)).toBe(6);
  });
  it('moves a panel by at most a third of what it shows, and a trackpad step not at all differently', () => {
    expect(panelStep(200, 270)).toBeCloseTo(90);
    expect(panelStep(-200, 270)).toBeCloseTo(-90);
    expect(panelStep(200, 900)).toBe(NOTCH);
    expect(panelStep(200, 40)).toBe(32);
    expect(panelStep(4, 270)).toBe(4);
  });
});
