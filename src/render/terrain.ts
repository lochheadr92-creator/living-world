import {addShoreFoam,paintShoreFoam} from './shore_foam';
import type { CameraState } from '../app/game';
import { waterBodyAt, waterSign } from '../sim/hydrology';
import { floodAt } from '../sim/flood';
import { hashString, hashUnit } from '../sim/rng';
import { T } from '../sim/types';
import type { World } from '../sim/types';
import { fbm } from '../sim/worldgen';
import { SpriteCache, blit, mix } from './sprites';
import { swayGain, terrainShift } from './variety';
import { paintWornPaths } from './worn_paths';
import { project, unproject } from './iso';

const STEPS = 24; // was 8: eight flat shades read as hard-edged patches on large meadows
const RELIEF_LEVELS = 6;
const RELIEF_LIGHT = Array.from({ length: RELIEF_LEVELS }, (_, k) => `rgba(255,247,205,${((k + 1) * 0.02).toFixed(3)})`);
const RELIEF_DARK = Array.from({ length: RELIEF_LEVELS }, (_, k) => `rgba(10,28,18,${((k + 1) * 0.026).toFixed(3)})`);
const EDGE_TO_FOREST = ['rgba(60,118,58,0.14)', 'rgba(60,118,58,0.24)'];
const EDGE_TO_GRASS = ['rgba(120,186,86,0.14)', 'rgba(120,186,86,0.24)'];
function ramp(a: string, b: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < STEPS; i++) out.push(mix(a, b, i / (STEPS - 1)));
  return out;
}

const PAL = {
  [T.DEEP]: ramp('#245c93', '#3b86bd'),
  [T.SHALLOW]: ramp('#49aec6', '#7ad3de'),
  [T.SAND]: ramp('#dac88c', '#f0e2b2'),
  [T.GRASS]: ramp('#69ad4c', '#8fd069'),
  [T.FOREST]: ramp('#4c8745', '#639f56'),
  [T.STONY]: ramp('#979689', '#b5b4a8'),
} as const;

const TUFT_LIGHT = 'rgba(151,190,102,0.85)';
const TUFT_DARK = 'rgba(69,118,62,0.78)';
/** water rings, from newly made to nearly gone */
const RING_COLOURS = ['rgba(255,255,255,0.34)', 'rgba(255,255,255,0.2)', 'rgba(255,255,255,0.09)'];

export interface View {
  w: number;
  h: number;
}

export class TerrainPainter {
  private readonly details = new SpriteCache();
  /** this frame's water rings, reused from frame to frame so drawing them allocates nothing */
  private readonly rings: number[] = [];
  private tint: Float32Array;
  /** signed relief shade level per tile, -5 (dark) to 5 (lit); light comes from the upper left of the screen */
  private shadeIdx: Int8Array;
  /** forest and meadow edge blend: +1/+2 meadow tile beside forest, -1/-2 forest tile beside meadow */
  private blendIdx: Int8Array;
  private world: World;
  private seedNum: number;

  constructor(world: World) {
    this.world = world;
    this.seedNum = hashString(world.seed) & 0xffff;
    const { W, H } = world;
    this.tint = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const big = fbm(x / 9, y / 9, this.seedNum + 41, 3);
        const small = hashUnit(x, y, this.seedNum) * 0.22;
        this.tint[y * W + x] = Math.min(0.999, Math.max(0, big * 0.85 + small * 0.4));
      }
    }
    this.shadeIdx = new Int8Array(W * H);
    this.blendIdx = new Int8Array(W * H);
    this.buildRelief();
  }

  /**
   * Render-only depth. The simulation has no elevation, so a smooth height field is derived from the seed
   * and used purely for shading: slopes that face the light (upper left) brighten, the others darken, and
   * land beside water reads as a bank. Forest and meadow also blend across their shared edge. Nothing here
   * moves a tile, a person or a building, and the result is deterministic per seed.
   */
  private buildRelief(): void {
    const { W, H } = this.world;
    const terrain = this.world.terrain;
    const elev = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const t = terrain[y * W + x];
        let e = fbm(x / 22, y / 22, this.seedNum + 77, 2);
        if (t === T.STONY) e += 0.12;
        else if (t === T.DEEP) e = -0.2;
        else if (t === T.SHALLOW) e = -0.1;
        elev[y * W + x] = e;
      }
    }
    const at = (x: number, y: number): number => elev[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))];
    const kindAt = (x: number, y: number): number => (x < 0 || y < 0 || x >= W || y >= H ? -1 : terrain[y * W + x]);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const t = terrain[i];
        if (t === T.DEEP || t === T.SHALLOW) continue;
        const lit = (at(x + 1, y) - at(x - 1, y)) + 0.45 * (at(x, y + 1) - at(x, y - 1));
        const r = Math.max(-0.09, Math.min(0.075, lit * 1.1));
        const n = Math.min(RELIEF_LEVELS, Math.round(Math.abs(r) / 0.0125));
        this.shadeIdx[i] = r < 0 ? -n : n;
        if (t === T.GRASS || t === T.FOREST) {
          const want = t === T.GRASS ? T.FOREST : T.GRASS;
          let c = 0;
          if (kindAt(x + 1, y) === want) c++;
          if (kindAt(x - 1, y) === want) c++;
          if (kindAt(x, y + 1) === want) c++;
          if (kindAt(x, y - 1) === want) c++;
          const lvl = c === 0 ? 0 : c === 1 ? 1 : 2;
          this.blendIdx[i] = t === T.GRASS ? lvl : -lvl;
        }
      }
    }
  }

  private drawGroundTexture(ctx: CanvasRenderingContext2D, x: number, y: number, variant: number): void {
    const texture = this.details.get(`ground:${variant}`,64,32,32,16,(stamp) => {
      for (let i = 0; i < 68; i++) {
        const fx = hashUnit(variant,i,92)-.5, fy = hashUnit(variant,i,93)-.5;
        const px = (fx-fy)*30, py = (fx+fy)*15;
        const detail = hashUnit(variant,i,94);
        stamp.fillStyle = detail > .5 ? 'rgba(250,239,178,.10)' : 'rgba(70,65,40,.09)';
        stamp.beginPath();
        stamp.ellipse(px,py,.5+detail*2,.25+detail*.63,-.27,0,Math.PI*2);
        stamp.fill();
      }
    },3);
    blit(ctx,texture,x,y+16);
  }

  /** visible tile rectangle for the current camera */
  private bounds(cam: CameraState, vw: number, vh: number): { x0: number; x1: number; y0: number; y1: number } {
    const world = this.world;
    const corners = [
      [0, 0],
      [vw, 0],
      [0, vh],
      [vw, vh],
    ];
    let minX = 1e9;
    let maxX = -1e9;
    let minY = 1e9;
    let maxY = -1e9;
    for (const [px, py] of corners) {
      const sx = (px - vw / 2) / cam.zoom + cam.x;
      const sy = (py - vh / 2) / cam.zoom + cam.y;
      const { x, y } = unproject(sx, sy);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    return {
      x0: Math.max(0, Math.floor(minX) - 1),
      x1: Math.min(world.W - 1, Math.ceil(maxX) + 1),
      y0: Math.max(0, Math.floor(minY) - 1),
      y1: Math.min(world.H - 1, Math.ceil(maxY) + 4),
    };
  }

  /** The soil edge of the diorama block, visible below the front (south-west and south-east) sides. */
  drawBlockEdges(ctx: CanvasRenderingContext2D): void {
    const { W, H } = this.world;
    const D = 62;
    const P = (x: number, y: number): [number, number] => [(x - y) * 32, (x + y) * 16];
    const bands: [number, string, string][] = [
      [6, '#6cab4f', '#4f8f43'],
      [26, '#92683f', '#7a5433'],
      [20, '#6f4e30', '#5b3f27'],
      [10, '#4c3a2b', '#3a2c21'],
    ];
    // soft ground shadow under the block
    for (let k = 0; k < 3; k++) {
      const o = D + 10 + k * 12;
      ctx.fillStyle = `rgba(6,12,18,${0.16 - k * 0.04})`;
      ctx.beginPath();
      const a = P(0, H);
      const b = P(W, H);
      const c = P(W, 0);
      ctx.moveTo(a[0] - 8, a[1] + 4);
      ctx.lineTo(b[0], b[1] + o);
      ctx.lineTo(c[0] + 8, c[1] + 4);
      ctx.lineTo(c[0], c[1] + D * 0.4);
      ctx.lineTo(b[0], b[1] + D * 0.9);
      ctx.lineTo(a[0], a[1] + D * 0.9);
      ctx.closePath();
      ctx.fill();
    }
    const face = (p0: [number, number], p1: [number, number], dark: number, edgeKey: number, n: number) => {
      let z0 = 0;
      for (const [hgt, c1, c2] of bands) {
        const g = ctx.createLinearGradient(0, p0[1] + z0, 0, p0[1] + z0 + hgt + Math.abs(p1[1] - p0[1]));
        g.addColorStop(0, shadeCss(c1, dark));
        g.addColorStop(1, shadeCss(c2, dark));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(p0[0], p0[1] + z0);
        ctx.lineTo(p1[0], p1[1] + z0);
        ctx.lineTo(p1[0], p1[1] + z0 + hgt + 0.6);
        ctx.lineTo(p0[0], p0[1] + z0 + hgt + 0.6);
        ctx.closePath();
        ctx.fill();
        z0 += hgt;
      }
      // pebbles and roots in the soil, and vertical weathering streaks
      ctx.lineWidth = 1;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const x = p0[0] + (p1[0] - p0[0]) * t;
        const y = p0[1] + (p1[1] - p0[1]) * t;
        const r = hashUnit(i, edgeKey, 7);
        ctx.strokeStyle = `rgba(30,20,10,${0.08 + r * 0.14})`;
        ctx.beginPath();
        ctx.moveTo(x, y + 8);
        ctx.lineTo(x, y + 8 + 14 + r * 30);
        ctx.stroke();
        if (r > 0.55) {
          ctx.fillStyle = r > 0.8 ? 'rgba(180,176,165,0.55)' : 'rgba(40,28,18,0.35)';
          ctx.beginPath();
          ctx.ellipse(x + (r - 0.5) * 8, y + 18 + hashUnit(i, edgeKey, 9) * 24, 2.4 + r * 2, 1.6 + r, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    face(P(0, H), P(W, H), 1, 1, W * 2); // south-west face (left)
    face(P(W, H), P(W, 0), 0.74, 2, H * 2); // south-east face (right)
  }

  draw(ctx: CanvasRenderingContext2D, cam: CameraState, view: View, t: number, wind: number): void {
    const world = this.world;
    const { W } = world;
    const shift = terrainShift(world.tick);
    const gain = swayGain(world.tick);
    const b = this.bounds(cam, view.w, view.h);
    const z = cam.zoom;
    const margin = 70;
    const offX = view.w / 2 - cam.x * z;
    const offY = view.h / 2 - cam.y * z;

    // pass 1: ground tiles
    const lightP: (Path2D | undefined)[] = [];
    const darkP: (Path2D | undefined)[] = [];
    const toForestP: (Path2D | undefined)[] = [];
    const toGrassP: (Path2D | undefined)[] = [];
    const addTo = (arr: (Path2D | undefined)[], k: number, sx: number, sy: number): void => {
      const path = arr[k] ?? (arr[k] = new Path2D());
      path.moveTo(sx, sy);
      path.lineTo(sx + 32.2, sy + 16);
      path.lineTo(sx, sy + 32);
      // no closePath: filling closes each piece by itself, and Chrome measures the whole path again at every closePath on a Path2D
      path.lineTo(sx - 32.2, sy + 16);
    };
    for (let y = b.y0; y <= b.y1; y++) {
      for (let x = b.x0; x <= b.x1; x++) {
        const sx = (x - y) * 32;
        const sy = (x + y) * 16;
        const px = sx * z + offX;
        const py = sy * z + offY;
        if (px < -margin * z || px > view.w + margin * z || py < -margin * z || py > view.h + margin * z) continue;
        const i = y * W + x;
        const type = world.terrain[i] as 0 | 1 | 2 | 3 | 4 | 5;
        let k = Math.floor(this.tint[i] * STEPS);
        if (type === T.DEEP || type === T.SHALLOW) {
          const wave = Math.sin(t * 0.85 + x * 0.52 + y * 0.37) + 0.6 * Math.sin(t * 1.4 - x * 0.31 + y * 0.6);
          k = Math.max(0, Math.min(STEPS - 1, k + Math.round(wave * 0.9 * (STEPS / 8))));
        }
        const waterBody=waterBodyAt(world,x,y),supply=waterBody?waterSign(waterBody):undefined;
        const flood=floodAt(world,x,y);
        let fill = flood==='flooded' ? mix(PAL[type][k],'#4d96b7',0.78) : flood==='recovering' ? mix(PAL[type][k],'#705a45',0.65) : supply==='dry' ? '#a69b7a' : supply==='low' ? mix(PAL[type][k],'#b6ad87',0.5) : PAL[type][k];
        if ((type === T.GRASS || type === T.FOREST) && flood !== 'flooded' && supply !== 'dry' && supply !== 'low') {
          fill = mix(fill, type === T.FOREST ? shift.foliage : shift.grass, shift.amount);
          if (shift.frost > 0) fill = mix(fill, '#e7eef2', shift.frost);
        }
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 0.6);
        ctx.lineTo(sx + 32.9, sy + 16);
        ctx.lineTo(sx, sy + 32.6);
        ctx.lineTo(sx - 32.9, sy + 16);
        ctx.closePath();
        ctx.fill();
        if (shift.name === 'spring' && type === T.GRASS && flood !== 'flooded' && hashUnit(x, y, 315) < 0.07) {
          ctx.fillStyle = shift.flower;
          ctx.fillRect(sx + (hashUnit(x, y, 316) - 0.5) * 8, sy + 10, 1.7, 1.7);
        }
        if (z >= 1.15 && type !== T.DEEP && type !== T.SHALLOW && flood !== 'flooded') {
          this.drawGroundTexture(ctx, sx, sy, (x + y * 3) % 7);
        }
        if (type !== T.DEEP && type !== T.SHALLOW && flood !== 'flooded') {
          const bl = this.blendIdx[i];
          if (bl > 0) addTo(toForestP, bl - 1, sx, sy);
          else if (bl < 0) addTo(toGrassP, -bl - 1, sx, sy);
          const sh = this.shadeIdx[i];
          if (sh > 0) addTo(lightP, sh - 1, sx, sy);
          else if (sh < 0) addTo(darkP, -sh - 1, sx, sy);
        }
      }
    }

    for (let k = 0; k < 2; k++) {
      const a = toForestP[k];
      if (a) { ctx.fillStyle = EDGE_TO_FOREST[k]; ctx.fill(a); }
      const g = toGrassP[k];
      if (g) { ctx.fillStyle = EDGE_TO_GRASS[k]; ctx.fill(g); }
    }
    for (let k = 0; k < RELIEF_LEVELS; k++) {
      const l = lightP[k];
      if (l) { ctx.fillStyle = RELIEF_LIGHT[k]; ctx.fill(l); }
      const d = darkP[k];
      if (d) { ctx.fillStyle = RELIEF_DARK[k]; ctx.fill(d); }
    }

    // pass 2: wear (desire paths, one soft connected shape: worn_paths.ts), shore foam, water glints, decor
    paintWornPaths(ctx, world, b.x0, b.y0, b.x1, b.y1);
    const detail = z >= 0.5;
    const foam:(Path2D|undefined)[][]=[[],[]];
    ctx.lineCap = 'round';
    // batched strokes
    const tuftL = new Path2D();
    const tuftD = new Path2D();
    const reeds: { x: number; y: number; h: number; s: number }[] = [];
    const flowers: { x: number; y: number; c: string }[] = [];
    // rings on open water (x, y, radius and age band per ring), stroked after the tiles in three bands; young rings are the brightest
    const rings = z >= 0.8 ? this.rings : null;
    if (rings) rings.length = 0;
    const rain = world.weather.rain;
    for (let y = b.y0; y <= b.y1; y++) {
      for (let x = b.x0; x <= b.x1; x++) {
        const sx = (x - y) * 32;
        const sy = (x + y) * 16;
        const px = sx * z + offX;
        const py = sy * z + offY;
        if (px < -margin * z || px > view.w + margin * z || py < -margin * z || py > view.h + margin * z) continue;
        const i = y * W + x;
        const type = world.terrain[i];
        const waterBody=waterBodyAt(world,x,y),dryWater=waterBody&&waterSign(waterBody)==='dry';
        if ((type === T.SHALLOW || type === T.DEEP) && !dryWater) {
          // foam where water meets land
          const edges: [number, number, number, number, number, number][] = [
            // neighbour dx, dy, edge from (x1,y1) to (x2,y2) in sprite px relative to tile top vertex
            [1, 0, 32, 16, 0, 32],
            [0, 1, -32, 16, 0, 32],
            [-1, 0, -32, 16, 0, 0],
            [0, -1, 32, 16, 0, 0],
          ];
          for (const [dx, dy, ex, ey, fx, fy] of edges) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= world.H) continue;
            const nt = world.terrain[ny * W + nx];
            if (nt === T.SHALLOW || nt === T.DEEP) continue;
            if(z>=.8){addShoreFoam(foam,x,y,sx,sy,ex,ey,fx,fy);continue;}
            // draw a bright wavering line along the shared edge
            const a = 0.34 + 0.22 * Math.sin(t * 1.3 + x * 0.9 + y * 0.7);
            ctx.strokeStyle = `rgba(255,255,255,${a})`;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            if (dx === 1) {
              ctx.moveTo(sx + 32, sy + 16);
              ctx.lineTo(sx, sy + 32);
            } else if (dy === 1) {
              ctx.moveTo(sx - 32, sy + 16);
              ctx.lineTo(sx, sy + 32);
            } else if (dx === -1) {
              ctx.moveTo(sx, sy);
              ctx.lineTo(sx - 32, sy + 16);
            } else {
              ctx.moveTo(sx, sy);
              ctx.lineTo(sx + 32, sy + 16);
            }
            ctx.stroke();
          }
          if (detail && hashUnit(x, y, 11) < 0.55) {
            // light glints drifting across the surface
            const ph = t * 0.9 + hashUnit(x, y, 12) * 6.28;
            const a = Math.max(0, Math.sin(ph)) * (type === T.DEEP ? 0.28 : 0.4);
            if (a > 0.04) {
              const gx = sx + (hashUnit(x, y, 13) - 0.5) * 30 + Math.sin(ph * 0.5) * 3;
              const gy = sy + 16 + (hashUnit(x, y, 14) - 0.5) * 12;
              ctx.strokeStyle = `rgba(255,255,255,${a})`;
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(gx - 4, gy);
              ctx.lineTo(gx + 4, gy);
              ctx.stroke();
            }
          }
          if (rings) this.addRipples(rings, x, y, sx, sy, t, type === T.DEEP, rain);
          continue;
        }
        if (!detail) continue;
        const r = hashUnit(x, y, 21);
        if (type === T.GRASS || type === T.FOREST) {
          const n = type === T.GRASS ? 2 : 1;
          for (let k = 0; k < n; k++) {
            const fx = 0.15 + hashUnit(x, y, 30 + k) * 0.7;
            const fy = 0.15 + hashUnit(x, y, 40 + k) * 0.7;
            if (hashUnit(x, y, 50 + k) > (type === T.GRASS ? 0.62 : 0.3)) continue;
            const gx = (x + fx - (y + fy)) * 32;
            const gy = (x + fx + (y + fy)) * 16;
            const sway = Math.sin(t * 1.7 + x * 1.3 + y) * wind * 1.4 * gain;
            const path = k % 2 ? tuftD : tuftL;
            const h = 4.3 + hashUnit(x,y,63+k)*2.8;
            for (const side of [-1,0,1]) {
              const endX = gx + side*3.3+sway, endY = gy-h+Math.abs(side)*1.5;
              path.moveTo(gx+side*.66-.51,gy);
              path.quadraticCurveTo(gx+side*1.3-.53+sway*.45,gy-h*.53,endX,endY);
              path.quadraticCurveTo(gx+side*2+.6+sway*.45,gy-h*.49,gx+side*.66+.5,gy); // filled, so not closed: see addTo
            }
          }
          if (type === T.GRASS && r < 0.075) {
            const fx = 0.2 + hashUnit(x, y, 60) * 0.6;
            const fy = 0.2 + hashUnit(x, y, 61) * 0.6;
            const cols = ['#f5d44e', '#f2f2ee', '#e86a8a', '#b794f0', '#ffb04a'];
            flowers.push({ x: (x + fx - (y + fy)) * 32, y: (x + fx + (y + fy)) * 16, c: cols[Math.floor(hashUnit(x, y, 62) * cols.length)] });
          }
          if (type === T.FOREST && r < 0.06) {
            // fallen leaves / mushroom
            const gx = sx + (hashUnit(x, y, 70) - 0.5) * 30;
            const gy = sy + 16 + (hashUnit(x, y, 71) - 0.5) * 12;
            ctx.fillStyle = hashUnit(x, y, 72) > 0.5 ? 'rgba(210,150,70,0.7)' : 'rgba(220,70,60,0.85)';
            ctx.beginPath();
            ctx.ellipse(gx, gy, 2.2, 1.3, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (type === T.SAND) {
          if (r < 0.06) {
            const gx = sx + (hashUnit(x, y, 80) - 0.5) * 34;
            const gy = sy + 16 + (hashUnit(x, y, 81) - 0.5) * 12;
            ctx.fillStyle = 'rgba(255,248,232,0.8)';
            ctx.beginPath();
            ctx.ellipse(gx, gy, 2.2, 1.3, 0.4, 0, Math.PI * 2);
            ctx.fill();
          }
          if (world.waterDist[i] <= 2 && r > 0.82) reeds.push({ x: sx + (hashUnit(x, y, 90) - 0.5) * 22, y: sy + 17 + (hashUnit(x, y, 91) - 0.5) * 8, h: 14 + hashUnit(x, y, 92) * 10, s: hashUnit(x, y, 93) * 6 });
        } else if (type === T.STONY && r < 0.14) {
          const gx = sx + (hashUnit(x, y, 100) - 0.5) * 34;
          const gy = sy + 16 + (hashUnit(x, y, 101) - 0.5) * 12;
          ctx.fillStyle = 'rgba(88,88,82,0.55)';
          ctx.beginPath();
          ctx.ellipse(gx, gy, 2.6, 1.6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if (rings && rings.length > 0) {
      ctx.lineWidth = 0.9;
      for (let band = 0; band < 3; band++) {
        ctx.strokeStyle = RING_COLOURS[band];
        ctx.beginPath();
        for (let j = 0; j < rings.length; j += 4) {
          if (rings[j + 3] !== band) continue;
          const cx = rings[j], cy = rings[j + 1], r = rings[j + 2];
          ctx.moveTo(cx + r, cy);
          ctx.ellipse(cx, cy, r, r * 0.45, 0, 0, Math.PI * 2);
        }
        ctx.stroke();
      }
    }
    if (detail) {
      ctx.fillStyle = TUFT_DARK;
      ctx.fill(tuftD);
      ctx.fillStyle = TUFT_LIGHT;
      ctx.fill(tuftL);
      for (const f of flowers) {
        ctx.fillStyle = 'rgba(60,110,50,0.8)';
        ctx.fillRect(f.x - 0.4, f.y - 3, 0.9, 3);
        ctx.fillStyle = f.c;
        ctx.beginPath();
        ctx.arc(f.x, f.y - 3.4, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const rd of reeds) {
        const sway = Math.sin(t * 1.3 + rd.s) * wind * 2.4 * gain;
        ctx.strokeStyle = '#6e8a45';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let k = -1; k <= 1; k++) {
          ctx.moveTo(rd.x + k * 2, rd.y);
          ctx.quadraticCurveTo(rd.x + k * 2.6 + sway * 0.4, rd.y - rd.h * 0.5, rd.x + k * 3 + sway, rd.y - rd.h * (k === 0 ? 1 : 0.8));
        }
        ctx.stroke();
        ctx.fillStyle = '#7a5a34';
        ctx.fillRect(rd.x + sway - 1, rd.y - rd.h - 3, 2.4, 5);
      }
    }
    paintShoreFoam(ctx,foam,t);
  }

  /**
   * Rings spreading on open water. On a still surface a ring is rare (something touched the water: a fly, a fish rising) and slow, with
   * an inner echo; in rain the drops ring the whole surface, small and quick, more as the rain gets heavier. Each ring's place and moment
   * is a hash of the tile, the world seed and its time slot, so the water looks the same on a revisit and nothing is kept between frames.
   */
  private addRipples(rings: number[], x: number, y: number, sx: number, sy: number, t: number, deep: boolean, rain: number): void {
    const wet = rain > 0.08;
    const n = wet && rain > 0.45 ? 2 : 1;
    const seed = this.seedNum;
    for (let k = 0; k < n; k++) {
      const period = wet ? 0.9 + hashUnit(x, y, 140 + k) * 0.7 : 4 + hashUnit(x, y, 140 + k) * 5;
      const cyc = t / period + hashUnit(x, y, 150 + k);
      const slot = Math.floor(cyc);
      const chance = wet ? 0.12 + rain * 0.4 : deep ? 0.012 : 0.03;
      if (hashUnit(x * 131 + slot, y * 71 + k * 17, seed + 160) > chance) continue;
      const u = cyc - slot;
      const fx = 0.2 + hashUnit(x * 7 + slot, y, seed + 170 + k) * 0.6;
      const fy = 0.2 + hashUnit(x, y * 7 + slot, seed + 180 + k) * 0.6;
      const cx = sx + (fx - fy) * 32, cy = sy + (fx + fy) * 16;
      const band = u < 0.34 ? 0 : u < 0.67 ? 1 : 2;
      const r = wet ? 1 + u * 5.5 : 1.5 + u * 10;
      rings.push(cx, cy, r, band);
      if (!wet && u > 0.25) rings.push(cx, cy, r * 0.55, band);
    }
  }

  /** Dim the tiles a person has never seen (for the knowledge overlay). */
  drawUnexplored(ctx: CanvasRenderingContext2D, cam: CameraState, view: View, explored: Uint8Array): void {
    const world = this.world;
    const b = this.bounds(cam, view.w, view.h);
    const z = cam.zoom;
    const offX = view.w / 2 - cam.x * z;
    const offY = view.h / 2 - cam.y * z;
    ctx.fillStyle = 'rgba(8,14,24,0.5)';
    ctx.beginPath();
    for (let y = b.y0; y <= b.y1; y++) {
      for (let x = b.x0; x <= b.x1; x++) {
        if (explored[y * world.W + x]) continue;
        const a = project(x, y), b = project(x + 1, y), c = project(x + 1, y + 1), d = project(x, y + 1);
        const px = c.sx * z + offX;
        const py = c.sy * z + offY;
        if (px < -120 * z || px > view.w + 120 * z || py < -120 * z || py > view.h + 120 * z) continue;
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.lineTo(c.sx, c.sy);
        ctx.lineTo(d.sx, d.sy);
        ctx.closePath();
      }
    }
    ctx.fill();
  }
}

function shadeCss(c: string, f: number): string {
  const v = c.replace('#', '');
  const n = parseInt(v, 16);
  const r = Math.min(255, ((n >> 16) & 255) * f);
  const g = Math.min(255, ((n >> 8) & 255) * f);
  const b = Math.min(255, (n & 255) * f);
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}
