// Worn ground (desire paths and roads) drawn as soft trails that run into one another, not one diamond a tile.
// Presentation only: it reads world.wear and draws; nothing in the simulation changes.
//
// Each worn tile lays down one soft-edged patch, wider than the tile and fading to nothing at its rim, with the centre
// nudged a little off the grid. Where two worn tiles are neighbours, in any of the eight directions, their patches
// overlap and the eye reads one continuous track: a diagonal run is a line, a bend is a curve, and a well-trodden yard
// is one patch. More feet give a darker patch. One small image stamped a worn tile, so it costs about what the diamonds did.
import { hashUnit } from '../sim/rng';
import type { World } from '../sim/types';

/** half the patch's width and height on screen at zoom 1 (a tile is 32 by 16 from its centre to its corners) */
export const PATCH_RX = 60;
export const PATCH_RY = PATCH_RX / 2;
/** wear under this is not drawn (as before) */
export const WORN_MIN = 0.06;

/** how strongly a tile's patch is laid down, for its wear */
export function wornAlpha(wear: number): number {
  return wear > WORN_MIN ? Math.min(0.5, wear * 0.58) : 0;
}

/** where a tile's patch is centred, in world pixels: the middle of the tile, nudged */
export function wornCentre(x: number, y: number): [number, number] {
  return [(x - y) * 32 + (hashUnit(x, y, 3) - 0.5) * 9, (x + y) * 16 + 16 + (hashUnit(x, y, 4) - 0.5) * 4.5];
}

let patch: CanvasImageSource | null = null;
/** the one patch: earth colour, full at the middle and falling away smoothly to nothing at the rim */
function patchImage(): CanvasImageSource {
  if (patch) return patch;
  const c = document.createElement('canvas');
  c.width = PATCH_RX * 2;
  c.height = PATCH_RY * 2;
  const g = c.getContext('2d')!;
  g.scale(1, 0.5);
  const grad = g.createRadialGradient(PATCH_RX, PATCH_RX, 0, PATCH_RX, PATCH_RX, PATCH_RX);
  // (1 - r^2)^2: flat in the middle, no hard rim
  for (let k = 0; k <= 10; k++) {
    const r = k / 10;
    grad.addColorStop(r, `rgba(150,112,70,${((1 - r * r) ** 2).toFixed(3)})`);
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, PATCH_RX * 2, PATCH_RX * 2);
  patch = c;
  return c;
}

type Stamp = Pick<CanvasRenderingContext2D, 'drawImage' | 'globalAlpha'>;

/** Stamp the worn tiles of x0..x1, y0..y1 (and one tile beyond, whose patches reach in). Returns how many were drawn. */
export function paintWornPaths(ctx: Stamp, world: World, x0: number, y0: number, x1: number, y1: number, image: CanvasImageSource = patchImage()): number {
  const { W, H, wear } = world;
  let n = 0;
  for (let y = Math.max(0, y0 - 1); y <= Math.min(H - 1, y1 + 1); y++) {
    for (let x = Math.max(0, x0 - 1); x <= Math.min(W - 1, x1 + 1); x++) {
      const a = wornAlpha(wear[y * W + x]);
      if (a <= 0) continue;
      const [cx, cy] = wornCentre(x, y);
      ctx.globalAlpha = a;
      ctx.drawImage(image, cx - PATCH_RX, cy - PATCH_RY);
      n++;
    }
  }
  ctx.globalAlpha = 1;
  return n;
}
