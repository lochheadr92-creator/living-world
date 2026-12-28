// Isometric projection shared by the renderer, input handling and UI (minimap, fly-to).
// World coordinates are in tiles; tile (i, j) covers [i, i+1) x [j, j+1).
// Screen-space is in pixels at zoom 1.
// The view can be turned and tilted (src/render3d/view_controls.ts). Untouched, every function gives the fixed
// isometric numbers exactly. The angle is viewer state: it is never saved, hashed or read by the simulation.
export const TILE_W = 64;
export const TILE_H = 32;
export const HALF_W = TILE_W / 2;
export const HALF_H = TILE_H / 2;

/** the game's own tilt: 30 degrees above the ground */
export const HOME_PITCH = Math.PI / 6;
export const MIN_PITCH = (20 * Math.PI) / 180;
export const MAX_PITCH = (65 * Math.PI) / 180;

/** turn: radians away from the game's own compass angle. flat and rise: how ground depth and height scale with tilt. */
export const view = { turn: 0, pitch: HOME_PITCH, cos: 1, sin: 0, flat: 1, rise: 1 };

export function setView(turn: number, pitch: number): void {
  const p = Math.max(MIN_PITCH, Math.min(MAX_PITCH, pitch));
  view.turn = turn;
  view.pitch = p;
  view.cos = Math.cos(turn);
  view.sin = Math.sin(turn);
  view.flat = p === HOME_PITCH ? 1 : 2 * Math.sin(p);
  view.rise = p === HOME_PITCH ? 1 : Math.cos(p) / Math.cos(HOME_PITCH);
}

/** world (tiles) -> picture pixels at zoom 1, before the camera */
export function project(x: number, y: number): { sx: number; sy: number } {
  const rx = x * view.cos - y * view.sin;
  const ry = x * view.sin + y * view.cos;
  return { sx: (rx - ry) * HALF_W, sy: (rx + ry) * HALF_H * view.flat };
}

/** picture pixels -> world (tiles) on the ground */
export function unproject(sx: number, sy: number): { x: number; y: number } {
  const a = sx / HALF_W;
  const b = sy / (HALF_H * view.flat);
  const rx = (a + b) / 2;
  const ry = (b - a) / 2;
  return { x: rx * view.cos + ry * view.sin, y: ry * view.cos - rx * view.sin };
}

/** the game's own projection, never turned: for the map in the corner, which stays the same way up */
export function flatProject(x: number, y: number): { sx: number; sy: number } {
  return { sx: (x - y) * HALF_W, sy: (x + y) * HALF_H };
}
export function flatUnproject(sx: number, sy: number): { x: number; y: number } {
  const a = sx / HALF_W;
  const b = sy / HALF_H;
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

/** which of two things on the ground is nearer the eye: larger is nearer */
export function nearness(x: number, y: number): number {
  return x * (view.cos + view.sin) + y * (view.cos - view.sin);
}

/** the step on the ground that goes down the screen: (1, 1) as the game has it */
export function towardEye(): { x: number; y: number } {
  return { x: view.cos + view.sin, y: view.cos - view.sin };
}
