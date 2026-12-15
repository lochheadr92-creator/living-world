// Presentation only. Ground details of the living world: flower patches that sway, mushroom clusters, fallen branches and logs, moss
// around rocks. Everything is a pure function of the world seed, the tile and the tick, drawn after the ground and before anything that
// stands on it. It reads the world and never writes it; it draws no simulation random numbers (only the pure hashes of sim/rng) and
// keeps nothing the simulation could see. Placement is the same on every visit to the same world.
import type { CameraState } from '../app/game';
import { hashString, hashUnit } from '../sim/rng';
import type { Source, World } from '../sim/types';
import { T } from '../sim/types';
import { screenToWorld } from './camera';
import { SpriteCache, blit, ellipse, groundShadow, type Sprite } from './sprites';
import { seasonAt, swayGain } from './variety';

/** Below this zoom the details are left out: they would be a few pixels across and the frame is already at its widest. */
export const GROUND_DETAIL_ZOOM = 0.7;
/** Tiles per chunk side; a chunk's details are built once, then only drawn while it is in view. */
const CH = 16;
/** most blooms drawn in one frame */
const MAX_BLOOMS = 900;

const seedCache = new WeakMap<World, number>();
/** the world seed as a number, for the pure hashes below (never the simulation's own generator) */
export function seedOf(world: World): number {
  let s = seedCache.get(world);
  if (s === undefined) {
    s = hashString(world.seed);
    seedCache.set(world, s);
  }
  return s;
}

export interface TileBox { x0: number; y0: number; x1: number; y1: number }

/** the tiles a view covers, with a margin, clamped to the map (used by both ambient modules so they cull the same way) */
export function viewBox(world: World, cam: CameraState, view: { w: number; h: number }, margin: number, out: TileBox): TileBox {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < 4; i++) {
    const p = screenToWorld(cam, view.w, view.h, i & 1 ? view.w : 0, i & 2 ? view.h : 0);
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  out.x0 = Math.max(0, Math.floor(minX - margin));
  out.y0 = Math.max(0, Math.floor(minY - margin));
  out.x1 = Math.min(world.W - 1, Math.ceil(maxX + margin));
  out.y1 = Math.min(world.H - 1, Math.ceil(maxY + margin));
  return out;
}

/** the source standing on a tile, if there is one */
export function sourceAt(world: World, x: number, y: number): Source | null {
  if (x < 0 || y < 0 || x >= world.W || y >= world.H) return null;
  const id = world.occ[y * world.W + x];
  if (!id) return null;
  const e = world.byId.get(id);
  return e && e.ent === 'source' ? e : null;
}

/** open ground with nothing standing on it: not water, not blocked, not a worn path */
export function openGround(world: World, x: number, y: number, wearLimit = 0.12): boolean {
  if (x < 1 || y < 1 || x >= world.W - 1 || y >= world.H - 1) return false;
  const i = y * world.W + x;
  const t = world.terrain[i];
  return (t === T.GRASS || t === T.FOREST) && world.occ[i] === 0 && world.solid[i] === 0 && world.wear[i] < wearLimit;
}

/** is any building (or building site) within one tile of this tile? Details keep clear of doorsteps and walls. */
export function nearBuilding(world: World, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= world.W || yy >= world.H) continue;
      const id = world.occ[yy * world.W + xx];
      if (!id) continue;
      const e = world.byId.get(id);
      if (e && e.ent !== 'source') return true;
    }
  }
  return false;
}

function treeNext(world: World, x: number, y: number): boolean {
  const a = sourceAt(world, x + 1, y), b = sourceAt(world, x - 1, y), c = sourceAt(world, x, y + 1), d = sourceAt(world, x, y - 1);
  return (a?.type === 'tree') || (b?.type === 'tree') || (c?.type === 'tree') || (d?.type === 'tree');
}

// ───────────────────────── seasons ─────────────────────────
/** how much of the year's flowers are out, 0..1; it eases across each change of season rather than switching */
export function bloomFactor(tick: number): number {
  const s = seasonAt(tick);
  const level = (n: string): number => (n === 'summer' ? 1 : n === 'spring' ? 0.7 : n === 'autumn' ? 0.45 : 0);
  return level(s.name) + (level(s.toward) - level(s.name)) * s.blend;
}

function mushroomFactor(tick: number): number {
  const s = seasonAt(tick);
  const level = (n: string): number => (n === 'autumn' ? 1 : n === 'spring' ? 0.7 : n === 'summer' ? 0.3 : 0);
  return level(s.name) + (level(s.toward) - level(s.name)) * s.blend;
}

// ───────────────────────── what a chunk holds ─────────────────────────
const THEMES: readonly (readonly string[])[] = [
  ['#f5d44e', '#f2f2ee'],
  ['#e86a8a', '#f2f2ee', '#f5d44e'],
  ['#b794f0', '#e86a8a'],
  ['#ffb04a', '#f5d44e'],
];
const BLOOM_COLOURS: string[] = [];
for (const th of THEMES) for (const c of th) if (!BLOOM_COLOURS.includes(c)) BLOOM_COLOURS.push(c);

interface Chunk {
  /** blooms: x, y (tiles), phase, stem height, colour index, how early in the year it opens (0..1) */
  blooms: Float32Array;
  /** mushroom caps: x, y (tiles), variant, how early they show (0..1) */
  caps: Float32Array;
  /** fallen branches and logs: x, y, variant, 0 = branch / 1 = log */
  wood: Float32Array;
  /** moss at the foot of a rock: x, y, radius */
  moss: Float32Array;
  /** centres of the flower patches, where butterflies and small insects gather: x, y */
  patches: Float32Array;
}

export class AmbientGround {
  private chunks = new Map<number, Chunk>();
  private signature = '';
  private sprites = new SpriteCache();
  private world: World | null = null;
  private box: TileBox = { x0: 0, y0: 0, x1: 0, y1: 0 };
  // scratch for one frame of heads, so drawing allocates nothing
  private headX = new Float32Array(MAX_BLOOMS);
  private headY = new Float32Array(MAX_BLOOMS);
  private headC = new Uint8Array(MAX_BLOOMS);
  private headR = new Float32Array(MAX_BLOOMS);
  /** how many blooms were drawn last frame (read by the tests and the measurement) */
  lastBlooms = 0;

  reset(): void {
    this.chunks.clear();
    this.signature = '';
    this.world = null;
  }

  private ensure(world: World): void {
    // What stands on the ground decides where details may lie, so the chunks are rebuilt (lazily) when something is built or felled.
    const sig = `${world.sources.length}|${world.buildings.length}|${world.sites.length}|${world.plots.length}|${world.graves.length}`;
    if (this.world !== world || sig !== this.signature) {
      this.chunks.clear();
      this.world = world;
      this.signature = sig;
    }
  }

  private chunkAt(world: World, cx: number, cy: number): Chunk {
    const key = cx + cy * 4096;
    let c = this.chunks.get(key);
    if (!c) {
      c = build(world, cx, cy);
      this.chunks.set(key, c);
    }
    return c;
  }

  /** flower-patch centres inside one 8x8 block of tiles (cx, cy in blocks), for the butterflies; allocates only the rare result */
  patchesIn(world: World, bx: number, by: number, out: number[]): void {
    this.ensure(world);
    const chunk = this.chunkAt(world, Math.floor((bx * 8) / CH), Math.floor((by * 8) / CH));
    const p = chunk.patches;
    for (let i = 0; i < p.length; i += 2) {
      if (Math.floor(p[i] / 8) === bx && Math.floor(p[i + 1] / 8) === by) out.push(p[i], p[i + 1]);
    }
  }

  /** draws in the world (iso plane) transform, after the ground and before the sorted things */
  draw(ctx: CanvasRenderingContext2D, world: World, cam: CameraState, view: { w: number; h: number }, simT: number): void {
    this.lastBlooms = 0;
    if (cam.zoom < GROUND_DETAIL_ZOOM) return;
    this.ensure(world);
    const b = viewBox(world, cam, view, 2, this.box);
    const tick = world.tick;
    const bloom = bloomFactor(tick);
    const mush = mushroomFactor(tick);
    const gain = swayGain(tick) * (0.55 + world.weather.wind * 2.1);
    const z = cam.zoom;
    const offX = view.w / 2 - cam.x * z;
    const offY = view.h / 2 - cam.y * z;
    const onScreen = (wx: number, wy: number): boolean => {
      const px = (wx - wy) * 32 * z + offX;
      const py = (wx + wy) * 16 * z + offY;
      return px > -40 && px < view.w + 40 && py > -40 && py < view.h + 60;
    };
    let n = 0;
    for (let cy = Math.floor(b.y0 / CH); cy <= Math.floor(b.y1 / CH); cy++) {
      for (let cx = Math.floor(b.x0 / CH); cx <= Math.floor(b.x1 / CH); cx++) {
        const c = this.chunkAt(world, cx, cy);
        // moss under rocks, flat on the ground
        for (let i = 0; i < c.moss.length; i += 3) {
          const x = c.moss[i], y = c.moss[i + 1];
          if (!onScreen(x, y)) continue;
          const sx = (x - y) * 32, sy = (x + y) * 16, r = c.moss[i + 2];
          ellipse(ctx, sx, sy + 3, 17 * r, 7 * r, 'rgba(82,130,58,0.34)');
          ellipse(ctx, sx - 5 * r, sy + 1, 9 * r, 4 * r, 'rgba(104,152,66,0.3)');
        }
        // fallen wood, mushrooms: still things, drawn as cached sprites
        for (let i = 0; i < c.wood.length; i += 4) {
          const x = c.wood[i], y = c.wood[i + 1];
          if (!onScreen(x, y) || world.wear[Math.floor(y) * world.W + Math.floor(x)] > 0.3) continue;
          blit(ctx, c.wood[i + 3] === 1 ? this.logSprite(c.wood[i + 2]) : this.branchSprite(c.wood[i + 2]), (x - y) * 32, (x + y) * 16);
        }
        if (mush > 0.02) {
          for (let i = 0; i < c.caps.length; i += 4) {
            if (c.caps[i + 3] > mush) continue;
            const x = c.caps[i], y = c.caps[i + 1];
            if (!onScreen(x, y)) continue;
            blit(ctx, this.capSprite(c.caps[i + 2]), (x - y) * 32, (x + y) * 16);
          }
        }
      }
    }
    // flowers: the stems sway and are stroked in one go; the heads are gathered and drawn a colour at a time
    if (bloom > 0.02) {
      ctx.strokeStyle = 'rgba(58,108,48,0.85)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let cy = Math.floor(b.y0 / CH); cy <= Math.floor(b.y1 / CH); cy++) {
        for (let cx = Math.floor(b.x0 / CH); cx <= Math.floor(b.x1 / CH); cx++) {
          const c = this.chunkAt(world, cx, cy);
          for (let i = 0; i < c.blooms.length && n < MAX_BLOOMS; i += 6) {
            if (c.blooms[i + 5] > bloom) continue;
            const x = c.blooms[i], y = c.blooms[i + 1];
            if (!onScreen(x, y)) continue;
            const h = c.blooms[i + 3];
            const lean = Math.sin(simT * 1.45 + c.blooms[i + 2]) * gain * (h / 5);
            const bx = (x - y) * 32, by = (x + y) * 16;
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + lean, by - h);
            this.headX[n] = bx + lean;
            this.headY[n] = by - h;
            this.headC[n] = c.blooms[i + 4];
            this.headR[n] = 1.5 + (c.blooms[i + 2] % 1) * 0.7;
            n++;
          }
        }
      }
      ctx.stroke();
    }
    this.lastBlooms = n;
    for (let ci = 0; ci < BLOOM_COLOURS.length; ci++) {
      let started = false;
      for (let k = 0; k < n; k++) {
        if (this.headC[k] !== ci) continue;
        if (!started) {
          ctx.fillStyle = BLOOM_COLOURS[ci];
          ctx.beginPath();
          started = true;
        }
        ctx.moveTo(this.headX[k] + this.headR[k], this.headY[k]);
        ctx.arc(this.headX[k], this.headY[k], this.headR[k], 0, Math.PI * 2);
      }
      if (started) ctx.fill();
    }
  }

  /**
   * A little moss on the upper left of a rock, drawn right after the rock itself so it lies on it. Rocks beside trees or water, which
   * stay damp, carry it. Same stone every visit (hashed from the rock's id and the world seed).
   */
  drawRockMoss(ctx: CanvasRenderingContext2D, s: Source, world: World): void {
    if (s.type !== 'rock' || s.amount <= 0) return;
    const seed = seedOf(world);
    if (hashUnit(s.id, seed, 311) > 0.7) return;
    const damp = world.waterDist[s.y * world.W + s.x] <= 4 || sourceAt(world, s.x + 1, s.y)?.type === 'tree' || sourceAt(world, s.x, s.y + 1)?.type === 'tree'
      || sourceAt(world, s.x - 1, s.y)?.type === 'tree' || sourceAt(world, s.x, s.y - 1)?.type === 'tree';
    if (!damp) return;
    const f = Math.max(0.5, Math.min(1, s.amount / Math.max(1, s.max)));
    const x = (s.x - s.y) * 32, y = (s.x + s.y + 1) * 16 + 2;
    ctx.fillStyle = 'rgba(92,142,60,0.5)';
    for (let i = 0; i < 4; i++) {
      const ox = (-11 + hashUnit(s.id, seed, 312 + i) * 15) * f;
      const oy = -(9 + hashUnit(s.id, seed, 320 + i) * 12) * f;
      ctx.beginPath();
      ctx.ellipse(x + ox, y + oy, (2 + hashUnit(s.id, seed, 328 + i) * 2.4) * f, (1.2 + hashUnit(s.id, seed, 336 + i)) * f, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ───────────────────────── sprites, painted once ─────────────────────────
  private capSprite(variant: number): Sprite {
    const v = variant | 0;
    return this.sprites.get(`cap${v}`, 12, 10, 6, 8, (ctx) => {
      const cols = [['#d9473f', '#f6efe0'], ['#b98a56', '#efe3c8'], ['#9a6f4a', '#e8dcc0'], ['#e6b34a', '#f4ecd2']][v % 4];
      for (let k = 0; k < 3; k++) {
        const ox = (k - 1) * 3.2 + (k === 1 ? 0.6 : 0), h = 2.6 + (k === 1 ? 1.6 : 0);
        ctx.fillStyle = cols[1];
        ctx.fillRect(ox - 0.5, -h, 1, h);
        ctx.fillStyle = cols[0];
        ctx.beginPath();
        ctx.ellipse(ox, -h, 1.9, 1.3, 0, Math.PI, 0);
        ctx.fill();
        if (v % 4 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.fillRect(ox - 0.6, -h - 0.9, 0.7, 0.7);
        }
      }
    });
  }

  private branchSprite(variant: number): Sprite {
    const v = variant | 0;
    return this.sprites.get(`branch${v}`, 30, 14, 15, 9, (ctx) => {
      groundShadow(ctx, 9, 2.6, 0.18, 1);
      ctx.lineCap = 'round';
      const flip = v % 2 ? -1 : 1;
      ctx.strokeStyle = '#6a4a2e';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-9 * flip, 1.5);
      ctx.lineTo(8 * flip, -1.5);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#7b5a38';
      ctx.beginPath();
      ctx.moveTo(-1 * flip, 0.2);
      ctx.lineTo(3 * flip, -4);
      ctx.moveTo(4 * flip, -0.6);
      ctx.lineTo(9 * flip, 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(90,140,60,0.7)';
      ctx.fillRect(-3 * flip, 0.2, 2, 1.2);
    });
  }

  private logSprite(variant: number): Sprite {
    const v = variant | 0;
    return this.sprites.get(`log${v}`, 40, 20, 20, 13, (ctx) => {
      groundShadow(ctx, 13, 3.6, 0.24, 1.5);
      const flip = v % 2 ? -1 : 1;
      // a trunk lying along the iso diagonal: bark body, a lighter cut end, a cap of moss on the top
      ctx.fillStyle = '#6b4a30';
      ctx.beginPath();
      ctx.moveTo(-12 * flip, 1);
      ctx.lineTo(10 * flip, -5);
      ctx.lineTo(12 * flip, 0);
      ctx.lineTo(-10 * flip, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#8a6240';
      ctx.beginPath();
      ctx.moveTo(-12 * flip, 1);
      ctx.lineTo(10 * flip, -5);
      ctx.lineTo(10.6 * flip, -3.4);
      ctx.lineTo(-11.4 * flip, 2.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d2b07c';
      ctx.beginPath();
      ctx.ellipse(11 * flip, -2.4, 1.6, 2.6, 0.2 * flip, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,46,26,0.8)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.arc(11 * flip, -2.4, 0.9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(96,150,62,0.8)';
      ctx.beginPath();
      ctx.ellipse(-2 * flip, -0.6, 5.5, 1.7, -0.25 * flip, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

// ───────────────────────── building a chunk ─────────────────────────
function build(world: World, cx: number, cy: number): Chunk {
  const seed = seedOf(world);
  const x0 = cx * CH, y0 = cy * CH;
  const blooms: number[] = [];
  const caps: number[] = [];
  const wood: number[] = [];
  const moss: number[] = [];
  const patches: number[] = [];
  // flower patches: at most one in each block of 4x4 tiles
  for (let by = y0; by < y0 + CH; by += 4) {
    for (let bx = x0; bx < x0 + CH; bx += 4) {
      const k = bx * 7919 + by;
      if (hashUnit(k, seed, 301) > 0.34) continue;
      const px = bx + Math.floor(hashUnit(k, seed, 302) * 4);
      const py = by + Math.floor(hashUnit(k, seed, 303) * 4);
      if (px >= world.W || py >= world.H || world.terrain[py * world.W + px] !== T.GRASS || !openGround(world, px, py) || world.waterDist[py * world.W + px] < 2 || nearBuilding(world, px, py)) continue;
      const theme = THEMES[Math.floor(hashUnit(k, seed, 304) * THEMES.length)];
      const cxp = px + 0.5, cyp = py + 0.5;
      patches.push(cxp, cyp);
      const count = 5 + Math.floor(hashUnit(k, seed, 305) * 5);
      for (let n = 0; n < count; n++) {
        const a = hashUnit(k, seed, 310 + n) * Math.PI * 2;
        const r = Math.sqrt(hashUnit(k, seed, 330 + n)) * 0.95;
        const x = cxp + Math.cos(a) * r, y = cyp + Math.sin(a) * r;
        if (!openGround(world, Math.floor(x), Math.floor(y)) || world.terrain[Math.floor(y) * world.W + Math.floor(x)] !== T.GRASS) continue;
        const colour = theme[hashUnit(k, seed, 350 + n) < 0.65 ? 0 : 1 + Math.floor(hashUnit(k, seed, 370 + n) * (theme.length - 1))];
        blooms.push(x, y, hashUnit(k, seed, 390 + n) * 6.28, 3.2 + hashUnit(k, seed, 410 + n) * 3, BLOOM_COLOURS.indexOf(colour), hashUnit(k, seed, 430 + n));
      }
    }
  }
  for (let y = y0; y < Math.min(world.H, y0 + CH); y++) {
    for (let x = x0; x < Math.min(world.W, x0 + CH); x++) {
      const i = y * world.W + x;
      const t = world.terrain[i];
      const key = x * 73856093 ^ y * 19349663;
      // rocks: moss at the foot, on damp ground
      if (world.occ[i]) {
        const s = sourceAt(world, x, y);
        if (s && s.type === 'rock' && hashUnit(s.id, seed, 311) <= 0.7) moss.push(x + 0.5, y + 0.5, 0.75 + hashUnit(s.id, seed, 340) * 0.5);
        continue;
      }
      if (t !== T.GRASS && t !== T.FOREST) continue;
      if (!openGround(world, x, y) || nearBuilding(world, x, y)) continue;
      const beside = treeNext(world, x, y);
      // mushrooms: on forest floor beside trees, in small groups
      if (t === T.FOREST && beside && hashUnit(key, seed, 441) < 0.3) {
        const c = 2 + Math.floor(hashUnit(key, seed, 442) * 3);
        const variant = Math.floor(hashUnit(key, seed, 443) * 4);
        for (let n = 0; n < c; n++) {
          caps.push(x + 0.25 + hashUnit(key, seed, 450 + n) * 0.5, y + 0.25 + hashUnit(key, seed, 460 + n) * 0.5, variant, hashUnit(key, seed, 470 + n));
        }
      }
      // fallen branches and the odd log, close to trees
      if (beside) {
        const r = hashUnit(key, seed, 480);
        if (r < 0.16) wood.push(x + 0.3 + hashUnit(key, seed, 481) * 0.4, y + 0.3 + hashUnit(key, seed, 482) * 0.4, Math.floor(hashUnit(key, seed, 483) * 4), r < 0.03 ? 1 : 0);
      }
    }
  }
  return { blooms: new Float32Array(blooms), caps: new Float32Array(caps), wood: new Float32Array(wood), moss: new Float32Array(moss), patches: new Float32Array(patches) };
}
