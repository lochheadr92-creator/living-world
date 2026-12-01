// Worn ground is drawn as soft patches that run together (src/render/worn_paths.ts): one stamp a worn tile, wide enough to
// meet every neighbour's, darker for more wear, and nothing where the ground is not worn.
import { describe, expect, it } from 'vitest';
import { PATCH_RX, PATCH_RY, WORN_MIN, paintWornPaths, wornAlpha, wornCentre } from '../src/render/worn_paths';
import type { World } from '../src/sim/types';

function land(worn: [number, number, number][]): World {
  const W = 8, H = 8, wear = new Float32Array(W * H);
  for (const [x, y, v] of worn) wear[y * W + x] = v;
  return { W, H, wear } as unknown as World;
}
function paint(w: World, x0 = 0, y0 = 0, x1 = 7, y1 = 7) {
  const stamps: { x: number; y: number; a: number }[] = [];
  const ctx = { globalAlpha: 1, drawImage(_i: unknown, x: number, y: number) { stamps.push({ x, y, a: this.globalAlpha }); } };
  const n = paintWornPaths(ctx as never, w, x0, y0, x1, y1, {} as CanvasImageSource);
  return { n, stamps, alphaAfter: ctx.globalAlpha };
}

describe('worn paths drawn as joined trails', () => {
  it('draws nothing where nothing is worn enough', () => {
    expect(paint(land([])).n).toBe(0);
    expect(paint(land([[3, 3, WORN_MIN]])).n).toBe(0);
    expect(wornAlpha(0)).toBe(0);
  });
  it('stamps one patch a worn tile and leaves the canvas opaque for what is drawn next', () => {
    const r = paint(land([[1, 3, 0.5], [2, 3, 0.5], [3, 4, 0.5]]));
    expect(r.n).toBe(3);
    expect(r.alphaAfter).toBe(1);
  });
  it('more wear is darker, up to a ceiling', () => {
    expect(wornAlpha(0.2)).toBeLessThan(wornAlpha(0.6));
    expect(wornAlpha(0.9)).toBe(wornAlpha(5));
    const r = paint(land([[2, 2, 0.2], [5, 5, 0.9]]));
    expect(r.stamps[0].a).toBeLessThan(r.stamps[1].a);
  });
  it('a patch reaches past the middle of every neighbouring tile, so neighbours join in all eight directions', () => {
    const [ax, ay] = wornCentre(3, 3);
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]]) {
      const [bx, by] = wornCentre(3 + dx, 3 + dy);
      // the midpoint between the two centres lies well inside both patches (under 0.62 of the way to the rim)
      const r = Math.hypot((bx - ax) / 2 / PATCH_RX, (by - ay) / 2 / PATCH_RY);
      expect(r).toBeLessThan(0.62);
    }
  });
  it('a worn tile just outside the view is still drawn, because its patch reaches in', () => {
    expect(paint(land([[5, 3, 0.5]]), 0, 0, 4, 7).n).toBe(1);
    expect(paint(land([[6, 3, 0.5]]), 0, 0, 4, 7).n).toBe(0);
  });
});
