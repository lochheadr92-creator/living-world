// The view can be turned and tilted (src/render/iso.ts). Untouched it must be the fixed isometric view to the last bit, because the flat
// picture, picking and the minimap all read the same functions; turned or tilted, screen and ground must still agree.
import { afterEach, describe, expect, it } from 'vitest';
import { HALF_H, HALF_W, HOME_PITCH, MAX_PITCH, MIN_PITCH, flatProject, nearness, project, setView, towardEye, unproject, view } from '../src/render/iso';
import { clampCamera, screenToWorld, worldToScreen } from '../src/render/camera';

const points: [number, number][] = [[0, 0], [1, 0], [0, 1], [12.25, 40.5], [79.999, 3.1], [160, 160], [-2, 7]];
const angles: [number, number][] = [[Math.PI / 4, HOME_PITCH], [Math.PI / 2, MAX_PITCH], [Math.PI, MIN_PITCH], [-2.3, 0.7]];

afterEach(() => setView(0, HOME_PITCH));

describe('the view', () => {
  it('untouched, gives the fixed isometric numbers exactly', () => {
    for (const [x, y] of points) {
      expect(project(x, y)).toEqual({ sx: (x - y) * HALF_W, sy: (x + y) * HALF_H });
      const at = project(x, y);
      expect(unproject(at.sx, at.sy)).toEqual({ x: (at.sx / HALF_W + at.sy / HALF_H) / 2, y: (at.sy / HALF_H - at.sx / HALF_W) / 2 });
      expect(nearness(x, y)).toBe(x + y);
    }
    expect(towardEye()).toEqual({ x: 1, y: 1 });
    expect([view.flat, view.rise]).toEqual([1, 1]);
  });

  it('turned and tilted, ground to screen and back is the same spot', () => {
    for (const [turn, pitch] of angles) {
      setView(turn, pitch);
      for (const [x, y] of points) {
        const at = project(x, y), back = unproject(at.sx, at.sy);
        expect(back.x).toBeCloseTo(x, 9);
        expect(back.y).toBeCloseTo(y, 9);
        const camera = { x: 100, y: 200, zoom: 1.7 };
        const s = worldToScreen(camera, 1200, 800, x, y), w = screenToWorld(camera, 1200, 800, s.x, s.y);
        expect(w.x).toBeCloseTo(x, 9);
        expect(w.y).toBeCloseTo(y, 9);
      }
    }
  });

  it('keeps the tilt within its limits, and comes back to the home view exactly', () => {
    setView(1, 3);
    expect(view.pitch).toBe(MAX_PITCH);
    setView(1, -3);
    expect(view.pitch).toBe(MIN_PITCH);
    setView(0, HOME_PITCH);
    expect(project(12.25, 40.5)).toEqual({ sx: -904, sy: 844 });
  });

  it('leaves the corner map the same way up', () => {
    setView(2, 0.9);
    expect(flatProject(3, 1)).toEqual({ sx: 2 * HALF_W, sy: 4 * HALF_H });
  });

  it('keeps the middle of the map reachable whichever corner is on top', () => {
    for (const [turn, pitch] of angles) {
      setView(turn, pitch);
      const size = { W: 80, H: 80 }, middle = project(40, 40);
      const camera = { x: middle.sx, y: middle.sy, zoom: 1 };
      clampCamera(camera, size, { w: 1200, h: 800 });
      expect(camera.x).toBeCloseTo(middle.sx, 9);
      expect(camera.y).toBeCloseTo(middle.sy, 9);
      for (const [x, y] of [[0, 0], [80, 0], [0, 80], [80, 80]]) {
        const corner = project(x, y), c = { x: corner.sx, y: corner.sy, zoom: 1 };
        clampCamera(c, size, { w: 1200, h: 800 });
        expect(c.x).toBeCloseTo(corner.sx, 9);
        expect(c.y).toBeCloseTo(corner.sy, 9);
      }
    }
  });
});
