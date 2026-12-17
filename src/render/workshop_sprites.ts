// Scenery Phase 3: the look of what workshop_looks.ts decides to show. Piles are drawn once into the SpriteCache and blitted; ground
// marks and the turning mill handle are a few strokes. Drawn inside the building's own call, so they take its depth and the night tint.
import type { Building, World } from '../sim/types';
import { barnHay, breweryBarrels, millAngle, millTurning, quarryDepth, sawdustBed, type PileSpot } from './workshop_looks';
import { SpriteCache, blit, ellipse, line, poly, type Pt } from './sprites';

const iso = (wx: number, wy: number): [number, number] => [(wx - wy) * 32, (wx + wy) * 16];

export function barrelSprite(cache: SpriteCache) {
  return cache.get('ws:barrel', 24, 30, 12, 24, (ctx) => {
    ellipse(ctx, 0, 1, 7, 2.6, 'rgba(25,20,10,0.28)');
    // a standing cask: bellied staves, two iron hoops, a lid
    poly(ctx, [[-5.4, -14], [5.4, -14], [6.6, -7], [5.4, 0], [-5.4, 0], [-6.6, -7]], '#8f6338', '#4e3420', 0.8);
    poly(ctx, [[0.8, -14], [5.4, -14], [6.6, -7], [5.4, 0], [0.8, 0]], '#7a522d');
    for (const hy of [-11.2, -2.8]) line(ctx, [-6.1, hy], [6.1, hy], '#3c3a38', 1.3);
    for (const sx of [-3, 2.8]) line(ctx, [sx, -13.6], [sx, -0.4], 'rgba(60,38,20,0.45)', 0.6);
    ellipse(ctx, 0, -14, 5.4, 1.9, '#a77a4a');
    ellipse(ctx, 0, -14, 3.6, 1.1, '#8a6238');
  });
}

export function hayStackSprite(cache: SpriteCache) {
  return cache.get('ws:hay', 30, 26, 15, 20, (ctx) => {
    ellipse(ctx, 0, 1, 10, 3.4, 'rgba(25,20,10,0.26)');
    poly(ctx, [[-9.5, 0], [-8.5, -8], [-3, -12.6], [4, -12.4], [8.8, -8], [9.5, 0]], '#d8b864', '#9c7f3a', 0.8);
    poly(ctx, [[2, -12.4], [4, -12.4], [8.8, -8], [9.5, 0], [3, 0]], '#c4a453');
    for (let i = 0; i < 6; i++) line(ctx, [-7 + i * 2.8, -10 + (i % 2) * 1.5], [-6.4 + i * 2.8, -1], '#b0913f', 0.6);
    line(ctx, [-9, -5], [9.2, -4.4], '#8a6a2e', 1);
  });
}

function pile(ctx: CanvasRenderingContext2D, b: Building, spr: ReturnType<typeof barrelSprite>, s: PileSpot): void {
  const [x, y] = iso(b.x + s.fx, b.y + s.fy);
  blit(ctx, spr, x, y - s.z);
}

/** Marks on the ground under the building (drawn right after its first sprite layer): a quarry's deepening pit, a sawdust bed. */
export function drawWorkshopGround(ctx: CanvasRenderingContext2D, b: Building, world: World): void {
  if (b.type === 'quarry') {
    const d = quarryDepth(world, b);
    if (!d) return;
    // a darker hollow at the foot of the cut face, reaching further out at each stage, with pale fresh cuts in the face above it
    const out = 0.12 + 0.12 * d;
    const P = (fx: number, fy: number, z = 0): Pt => {
      const [x, y] = iso(b.x + fx, b.y + fy);
      return [x, y - z];
    };
    poly(ctx, [P(0.66, 1.29), P(1.34, 1.29), P(1.3, 1.29 + out), P(0.7, 1.29 + out)], `rgba(52,48,40,${0.3 + 0.12 * d})`);
    poly(ctx, [P(0.74, 1.29), P(1.26, 1.29), P(1.22, 1.29 + out * 0.6), P(0.78, 1.29 + out * 0.6)], `rgba(30,28,24,${0.18 + 0.1 * d})`);
    for (let i = 0; i < d * 2; i++) {
      const fx = 0.7 + 0.1 * i;
      line(ctx, P(fx, 1.28, 4 + (i % 3) * 5), P(fx + 0.06, 1.28, 10 + (i % 3) * 5), 'rgba(246,244,234,0.7)', 1);
    }
    return;
  }
  if (b.type === 'timber_yard' && sawdustBed(world, b)) {
    const [x, y] = iso(b.x + 1.55, b.y + 1.62);
    ellipse(ctx, x, y, 11, 3.6, 'rgba(232,212,160,0.75)');
    ellipse(ctx, x + 3, y + 0.6, 6, 2, 'rgba(244,228,186,0.8)');
  }
}

/** What stands in front of the building (drawn after its stock): barrels, hay, the mill's turning handle. */
export function drawWorkshopFront(ctx: CanvasRenderingContext2D, cache: SpriteCache, b: Building, world: World, simT: number): void {
  if (b.type === 'brewery') {
    for (const s of breweryBarrels(b)) pile(ctx, b, barrelSprite(cache), s);
  } else if (b.type === 'barn') {
    for (const s of barnHay(b)) pile(ctx, b, hayStackSprite(cache), s);
  } else if (b.type === 'mill') {
    // a handle peg on the runner stone of the hand mill, going round while someone turns it
    const a = millAngle(b.id, simT, millTurning(world, b));
    const [cx, cy] = iso(b.x + 1, b.y + 1.02);
    const top = cy - 20;
    const [ex, ey] = iso(b.x + 1 + Math.cos(a) * 0.3, b.y + 1.02 + Math.sin(a) * 0.3);
    line(ctx, [cx, top], [ex, ey - 20], '#5a3f27', 2.2);
    line(ctx, [ex, ey - 20], [ex, ey - 30], '#7a5634', 2.6);
    ellipse(ctx, ex, ey - 30.5, 1.8, 1.1, '#a27a4f');
  }
}
