// Presentation only. Ambient wildlife: birds, rabbits, squirrels, frogs, dragonflies, butterflies, midges, bees and fireflies. They live on
// the screen and nowhere else. They are not simulation actors: no ids from the world's counters, no entry in any registry, no draw from the
// simulation's random generator, no write to the world; the world is only read (its terrain, what stands on it, the light, the weather, the
// season, and where people and wild animals are drawn, so that a bird can be startled). Where they stand, and what each one is, is a pure
// hash of the world seed and the block of ground they belong to, so the same world shows the same wildlife on every visit; how they move is
// cosmetic and runs on a clock of its own that stops when the game is paused. Everything is built per 8x8 block of ground that comes into
// view and dropped when it leaves, so the cost follows what is on the screen, not the size of the world.
import type { CameraState } from '../app/game';
import { hashUnit } from '../sim/rng';
import type { Building, Source, World } from '../sim/types';
import { T } from '../sim/types';
import { AmbientGround, GROUND_DETAIL_ZOOM, openGround, seedOf, viewBox, type TileBox } from './ambient_ground';
import { PADDOCK_NEAR_PIECES } from './building_models';
import { SpriteCache, blit, type Sprite } from './sprites';
import { terrainShift } from './variety';

export const BIRD = 0, RABBIT = 1, SQUIRREL = 2, FROG = 3, DRAGONFLY = 4, BUTTERFLY = 5, MIDGES = 6, FIREFLY = 7, BEE = 8;
const KINDS = 9;
/** dragonflies, butterflies, midges, bees and fireflies; the kinds before DRAGONFLY are the animals */
const isInsect = (kind: number): boolean => kind >= DRAGONFLY;
/** kinds that hover over one spot for good and are animated in the drawing alone */
const isSwarm = (kind: number): boolean => kind === MIDGES || kind === BEE;
/** a perched bird is drawn just after the thing it sits on, so the tree, roof or fence never covers it */
const PERCH_EPS = 0.005;
/** actions */
const REST = 0, LOOK = 1, HOP = 2, FLY = 3, CLIMB = 4, FEED = 5;
/** what a creature is standing on */
const GROUND = 0, TREE = 1, ROOF = 2, FENCE = 3, TRUNK = 4;

/** below this zoom nothing is drawn, and a block that is only a few pixels wide is not worth building */
export const WILDLIFE_ZOOM = Math.max(0.65, GROUND_DETAIL_ZOOM - 0.05);
/** from this zoom on every kind is shown and the fuller population is realised; between the two zooms, only the larger animals and a thinner scatter */
const CLOSE_ZOOM = 1.4;
/** the most animals (birds, rabbits, squirrels, frogs) updated and drawn in one frame, at each level of detail */
const CAP = [0, 26, 56];
/** insects have a cap of their own, so a long shore of dragonflies never crowds the animals off the screen (together about the old 36 / 80) */
const INSECT_CAP = [0, 14, 30];
/** the most blocks built in one frame, so scrolling onto new ground never costs a spike */
const BUILD_PER_FRAME = 5;
const BLOCK = 8;
/** largest step of the wildlife clock in one frame, in seconds: fast play does not make animals frantic */
const MAX_STEP = 0.034;

export interface Creature {
  kind: number;
  key: number;
  variant: number;
  /** 1 = drawn at every zoom that shows wildlife, 2 = only when close */
  lod: number;
  /** its share of the population: it is out when the hour, weather and season allow more than this fraction of its kind */
  th: number;
  perch: number;
  perchId: number;
  /** draw depth while sitting on a tree, roof or fence: just after that thing's own depth in the renderer's list */
  perchDepth: number;
  /** used to people (a ground bird that lives beside the settlement): it lets them come closer before it flies */
  bold: boolean;
  /** where it lives: the point it returns to, and the height of its perch */
  homeX: number; homeY: number; homeZ: number;
  /** the movement under way: from a to b between t0 and t1 */
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  t0: number; t1: number;
  act: number;
  arc: number;
  hops: number;
  step: number;
  /** now */
  x: number; y: number; z: number;
  face: number;
  alpha: number;
  pose: number;
  depth: number;
  seenAt: number;
  calmUntil: number;
  awayUntil: number;
  fleeing: boolean;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function fresh(kind: number, key: number, variant: number, lod: number, th: number, x: number, y: number, z: number, perch: number, perchId: number): Creature {
  return {
    kind, key, variant, lod, th, perch, perchId, perchDepth: 0, bold: false, homeX: x, homeY: y, homeZ: z,
    ax: x, ay: y, az: z, bx: x, by: y, bz: z, t0: 0, t1: 0, act: REST, arc: 0, hops: 1, step: 0,
    x, y, z, face: key % 2 ? 1 : -1, alpha: 0, pose: 0, depth: 0, seenAt: -99, calmUntil: 0, awayUntil: 0, fleeing: false,
  };
}

export class AmbientLife {
  readonly ground = new AmbientGround();
  /** what is drawn this frame, in no order (the renderer sorts it with everything else) */
  readonly visible: Creature[] = [];
  /** fireflies on the screen this frame: only their light shows, drawn after the night tint by drawLights */
  readonly lights: Creature[] = [];
  private blocks = new Map<number, Creature[]>();
  private world: World | null = null;
  private seed = 0;
  private clock = 0;
  private frame = 0;
  private level = 0;
  private box: TileBox = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private act = new Float32Array(KINDS);
  private sprites = new SpriteCache();
  private px = new Float32Array(512);
  private py = new Float32Array(512);
  private np = 0;
  private scratch: number[] = [];
  /** how many blocks were built last frame (read by tests) */
  lastBuilt = 0;

  reset(): void {
    this.blocks.clear();
    this.visible.length = 0;
    this.lights.length = 0;
    this.ground.reset();
    this.world = null;
  }

  /**
   * The renderer tells it where each person, wolf and deer it draws stands, so that a bird or rabbit can be startled; nothing is kept past
   * the frame and nothing flows back to the world.
   */
  noteMover(x: number, y: number): void {
    if (this.np < this.px.length) {
      this.px[this.np] = x;
      this.py[this.np] = y;
      this.np++;
    }
  }

  get count(): number {
    let n = 0;
    for (const list of this.blocks.values()) n += list.length;
    return n;
  }

  /** advance the wildlife and list what is on the screen; call once a frame, after the people and wild animals have been noted */
  update(world: World, cam: CameraState, view: { w: number; h: number }, dSim: number): void {
    const people = this.np;
    this.kx.set(this.px.subarray(0, people));
    this.ky.set(this.py.subarray(0, people));
    this.np = 0;
    this.visible.length = 0;
    this.lights.length = 0;
    this.lastBuilt = 0;
    this.frame++;
    if (this.world !== world) {
      this.blocks.clear();
      this.world = world;
      this.seed = seedOf(world);
      this.clock = 0;
    }
    this.clock += Math.min(dSim, MAX_STEP);
    this.level = cam.zoom >= CLOSE_ZOOM ? 2 : cam.zoom >= WILDLIFE_ZOOM ? 1 : 0;
    if (this.level === 0) {
      if (this.blocks.size > 0 && this.frame % 60 === 0) this.blocks.clear();
      return;
    }
    this.activity(world);
    const b = viewBox(world, cam, view, 3, this.box);
    const bx0 = Math.floor(b.x0 / BLOCK), bx1 = Math.floor(b.x1 / BLOCK), by0 = Math.floor(b.y0 / BLOCK), by1 = Math.floor(b.y1 / BLOCK);
    let built = 0, animals = 0, insects = 0;
    const cap = CAP[this.level], insectCap = INSECT_CAP[this.level];
    for (let by = by0; by <= by1; by++) {
      for (let bx = bx0; bx <= bx1; bx++) {
        const key = bx + by * 4096;
        let list = this.blocks.get(key);
        if (!list) {
          if (built >= BUILD_PER_FRAME) continue;
          list = this.realise(world, bx, by);
          this.blocks.set(key, list);
          built++;
        }
        for (const c of list) {
          if (c.lod > this.level) continue;
          const insect = isInsect(c.kind);
          if (insect ? insects >= insectCap : animals >= cap) continue;
          if (!this.step(world, c, people)) continue;
          if (c.kind === FIREFLY) this.lights.push(c);
          else this.visible.push(c);
          if (insect) insects++;
          else animals++;
        }
      }
    }
    this.lastBuilt = built;
    // drop the blocks that have left the screen (a margin of one block keeps a pan back and forth from rebuilding)
    if (this.frame % 30 === 0) {
      for (const key of this.blocks.keys()) {
        const bx = key % 4096, by = Math.floor(key / 4096);
        if (bx < bx0 - 2 || bx > bx1 + 2 || by < by0 - 2 || by > by1 + 2) this.blocks.delete(key);
      }
    }
  }

  /** how much of each kind is about, 0..1, from the light, the weather and the season (all read only) */
  private activity(world: World): void {
    const l = world.light, wet = world.weather.rain + world.weather.storm;
    const sh = terrainShift(world.tick);
    const cold = sh.name === 'winter' || sh.frost > 0.12;
    const a = this.act;
    a[BIRD] = smooth(0.3, 0.5, l) * (1 - smooth(0.35, 0.8, wet));
    a[RABBIT] = smooth(0.1, 0.28, l) * (1 - smooth(0.6, 1.1, wet));
    a[SQUIRREL] = smooth(0.42, 0.58, l) * (1 - smooth(0.3, 0.7, wet)) * (cold ? 0.55 : 1);
    a[FROG] = cold ? 0 : Math.max(0.6 + 0.4 * (1 - smooth(0.5, 0.85, l)), smooth(0.1, 0.5, world.weather.rain));
    a[DRAGONFLY] = cold ? 0 : smooth(0.5, 0.7, l) * (1 - smooth(0.05, 0.2, world.weather.rain));
    a[BUTTERFLY] = sh.butterflies ? smooth(0.55, 0.75, l) * (1 - smooth(0.1, 0.2, world.weather.rain)) : 0;
    a[MIDGES] = cold ? 0 : smooth(0.25, 0.45, l) * (1 - smooth(0.1, 0.3, world.weather.rain));
    // the warm part of the year: all of summer, the end of spring, the start of autumn; nothing once frost or winter comes
    const warm = cold ? 0 : sh.name === 'summer' ? 1 : sh.name === 'spring' ? 0.35 + 0.65 * sh.blend : sh.name === 'autumn' ? 0.6 * (1 - sh.blend) : 0;
    const calm = 1 - smooth(0.55, 0.85, world.weather.wind);
    // fireflies light up as dusk falls and glow through warm nights; rain and a strong wind keep them down
    a[FIREFLY] = warm * calm * (1 - smooth(0.22, 0.45, l)) * (1 - smooth(0.12, 0.35, world.weather.rain));
    // bees work the flowers on bright, dry days
    a[BEE] = warm * calm * smooth(0.55, 0.8, l) * (1 - smooth(0.08, 0.25, world.weather.rain));
  }

  // ───────────────────────── where wildlife is ─────────────────────────
  private realise(world: World, bx: number, by: number): Creature[] {
    const out: Creature[] = [];
    const seed = this.seed;
    const k0 = bx * 7349 + by * 9187;
    const patches = this.scratch;
    patches.length = 0;
    this.ground.patchesIn(world, bx, by, patches);
    let nBut = 0;
    for (let s = 0; s < 5; s++) {
      const roll = hashUnit(k0, s * 31 + 1, seed);
      // the fuller population is a superset of the thinner one: the same hash, a wider threshold
      if (roll > 0.4) continue;
      const lod = roll > 0.24 ? 2 : 1;
      const tx = bx * BLOCK + Math.floor(hashUnit(k0, s * 31 + 2, seed) * BLOCK);
      const ty = by * BLOCK + Math.floor(hashUnit(k0, s * 31 + 3, seed) * BLOCK);
      if (tx < 2 || ty < 2 || tx >= world.W - 2 || ty >= world.H - 2) continue;
      if (this.crowded(out, tx + 0.5, ty + 0.5, 2.4)) continue;
      const key = k0 * 8 + s;
      const c = this.place(world, key, s, lod, tx, ty, patches, nBut);
      if (c) {
        if (c.kind === BUTTERFLY) nBut++;
        out.push(c);
        // a butterfly is seldom alone at a patch
        if (c.kind === BUTTERFLY && hashUnit(k0, s * 31 + 4, seed) < 0.5) {
          const c2 = fresh(BUTTERFLY, key + 4000003, (c.variant + 2) % 5, 2, c.th * 0.9, c.homeX, c.homeY, c.homeZ, GROUND, 0);
          out.push(c2);
        }
      }
    }
    this.water(world, bx, by, k0, out);
    this.bees(k0, patches, out);
    this.fireflies(world, bx, by, k0, out);
    for (const c of out) this.start(c, hashUnit(c.key, 5, seed));
    return out;
  }

  /** bees at some of the block's flower patches (the patch centres this block holds; only drawn close up: they are a few dots) */
  private bees(k0: number, patches: number[], out: Creature[]): void {
    const seed = this.seed;
    for (let p = 0; p < patches.length && p < 4; p += 2) {
      if (hashUnit(k0, 1201 + p, seed) > 0.55) continue;
      out.push(fresh(BEE, k0 * 16 + 7000011 + p, p >> 1, 2, hashUnit(k0, 1211 + p, seed) * 0.5, patches[p], patches[p + 1], 6, GROUND, 0));
    }
  }

  /** fireflies over damp ground and the wood's edge: near water, or on forest floor; a few per block, in some blocks */
  private fireflies(world: World, bx: number, by: number, k0: number, out: Creature[]): void {
    const seed = this.seed, W = world.W;
    if (hashUnit(k0, 1301, seed) > 0.65) return;
    const n = 1 + Math.floor(hashUnit(k0, 1302, seed) * 4);
    for (let j = 0; j < n; j++) {
      const tx = bx * BLOCK + Math.floor(hashUnit(k0, 1310 + j, seed) * BLOCK);
      const ty = by * BLOCK + Math.floor(hashUnit(k0, 1320 + j, seed) * BLOCK);
      if (tx < 2 || ty < 2 || tx >= W - 2 || ty >= world.H - 2) continue;
      const i = ty * W + tx, t = world.terrain[i];
      if (world.occ[i] !== 0 || !(t === T.GRASS || t === T.FOREST || t === T.SAND)) continue;
      if (world.waterDist[i] > 4 && t !== T.FOREST) continue;
      const x = tx + 0.2 + hashUnit(k0, 1330 + j, seed) * 0.6, y = ty + 0.2 + hashUnit(k0, 1340 + j, seed) * 0.6;
      out.push(fresh(FIREFLY, k0 * 16 + 8000011 + j, 0, 1, hashUnit(k0, 1350 + j, seed) * 0.7, x, y, 8 + hashUnit(k0, 1360 + j, seed) * 12, GROUND, 0));
    }
  }

  /** frogs on the shore and dragonflies over the water's edge: found from the block's own shore tiles, so they are not left to chance */
  private water(world: World, bx: number, by: number, k0: number, out: Creature[]): void {
    const seed = this.seed, W = world.W;
    const shore: number[] = [], edge: number[] = [];
    for (let ty = by * BLOCK; ty < by * BLOCK + BLOCK; ty++) {
      for (let tx = bx * BLOCK; tx < bx * BLOCK + BLOCK; tx++) {
        if (tx < 2 || ty < 2 || tx >= W - 2 || ty >= world.H - 2) continue;
        const i = ty * W + tx;
        if (world.occ[i] !== 0) continue;
        const wd = world.waterDist[i], t: number = world.terrain[i];
        if (wd === 1 && (t === T.SAND || t === T.GRASS)) shore.push(i);
        if (wd <= 2 && (t === T.SHALLOW || t === T.SAND || t === T.GRASS)) edge.push(i);
      }
    }
    if (shore.length > 0 && hashUnit(k0, 901, seed) < 0.8) {
      const n = hashUnit(k0, 902, seed) < 0.45 ? 2 : 1;
      for (let j = 0; j < n; j++) {
        const i = shore[Math.floor(hashUnit(k0, 910 + j, seed) * shore.length)];
        const x = (i % W) + 0.2 + hashUnit(k0, 920 + j, seed) * 0.6, y = Math.floor(i / W) + 0.2 + hashUnit(k0, 930 + j, seed) * 0.6;
        if (this.crowded(out, x, y, 1.2)) continue;
        // the first frog of a block shows at every wildlife zoom, a second only close up
        out.push(fresh(FROG, k0 * 16 + 5000011 + j, j, j === 0 ? 1 : 2, hashUnit(k0, 940 + j, seed) * 0.4, x, y, 0, GROUND, 0));
      }
    }
    if (edge.length > 0 && hashUnit(k0, 903, seed) < 0.7) {
      const n = hashUnit(k0, 904, seed) < 0.5 ? 2 : 1;
      for (let j = 0; j < n; j++) {
        const i = edge[Math.floor(hashUnit(k0, 950 + j, seed) * edge.length)];
        const x = (i % W) + 0.5, y = Math.floor(i / W) + 0.5;
        // drawn at a quarter of their old size, dragonflies only read close up
        out.push(fresh(DRAGONFLY, k0 * 16 + 6000011 + j, j, 2, hashUnit(k0, 960 + j, seed) * 0.4, x, y, 15 + hashUnit(k0, 970 + j, seed) * 8, GROUND, 0));
      }
    }
  }

  private crowded(list: Creature[], x: number, y: number, r: number): boolean {
    for (const c of list) if (Math.abs(c.homeX - x) < r && Math.abs(c.homeY - y) < r) return true;
    return false;
  }

  /** decide what, if anything, lives at this tile, from what is around it */
  private place(world: World, key: number, s: number, lod: number, tx: number, ty: number, patches: number[], nBut: number): Creature | null {
    const seed = this.seed;
    const W = world.W;
    const i = ty * W + tx;
    const terr: number = world.terrain[i];
    const wd = world.waterDist[i];
    let tree: Source | null = null, bush: Source | null = null, roof: Building | null = null, fence: Building | null = null;
    let built = false;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const xx = tx + dx, yy = ty + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= world.H) continue;
        const id = world.occ[yy * W + xx];
        if (!id) continue;
        const e = world.byId.get(id);
        if (!e) continue;
        if (e.ent === 'source') {
          if ((e.type === 'tree' || e.type === 'fruit_tree') && e.growth >= 0.55 && !tree) tree = e;
          else if (e.type === 'berry_bush' && !bush) bush = e;
        } else if (e.ent === 'building' || e.ent === 'site') {
          built = true;
          if (e.ent !== 'building' || e.condition <= 0) continue;
          if ((e.type === 'hut' || e.type === 'house' || e.type === 'hall' || e.type === 'barn' || e.type === 'storehouse') && !roof) roof = e;
          else if (e.type === 'paddock' && !fence) fence = e;
        }
      }
    }
    const landOpen = terr === T.GRASS && openGround(world, tx, ty, 0.2) && !roof;
    const w = new Array<number>(KINDS).fill(0);
    if (tree) w[BIRD] += 1.5;
    if (roof) w[BIRD] += 1.1;
    if (fence) w[BIRD] += 0.9;
    // beside the settlement's shelters and fires the open ground belongs to the birds that live off it; rabbits keep to quieter grass
    if (landOpen) w[BIRD] += built ? 1.8 : 0.9;
    if (tree) w[SQUIRREL] += 2.2;
    if (landOpen && !fence) w[RABBIT] += built ? 1 : 3 + (tree || world.terrain[i] === T.FOREST ? 1.2 : 0);
    if ((terr === T.SAND || terr === T.GRASS) && wd <= 1 && wd >= 1 && world.occ[i] === 0 && !roof) w[FROG] += 3;
    if (wd <= 2 && (terr === T.SHALLOW || terr === T.SAND || terr === T.GRASS)) w[DRAGONFLY] += 2.5;
    if (patches.length > nBut * 2) w[BUTTERFLY] += 4;
    if (bush) w[MIDGES] += 1.5;
    let total = 0;
    for (let k = 0; k < KINDS; k++) total += w[k];
    if (total <= 0) return null;
    let pick = hashUnit(key, 11, seed) * total;
    let kind = 0;
    for (; kind < KINDS - 1; kind++) {
      if (pick < w[kind]) break;
      pick -= w[kind];
    }
    const u = (n: number): number => hashUnit(key, 20 + n, seed);
    const th = u(0) * 0.8;
    const variant = Math.floor(u(1) * 5);
    switch (kind) {
      case BIRD: {
        const options: number[] = [];
        if (tree) options.push(TREE);
        if (roof) options.push(ROOF);
        if (fence) options.push(FENCE);
        if (landOpen) options.push(GROUND);
        const where = options[Math.floor(u(2) * options.length)];
        if (where === TREE && tree) {
          const c = fresh(BIRD, key, variant, lod, th, tree.x + 0.5 + (u(3) - 0.5) * 0.5, tree.y + 0.5 + (u(4) - 0.5) * 0.5, treeTop(tree, u(5)), TREE, tree.id);
          c.perchDepth = treeDepth(tree);
          return c;
        }
        if (where === ROOF && roof) {
          const z = roofZ(roof);
          const c = fresh(BIRD, key, variant, lod, th, roof.x + roof.w / 2 + (u(3) - 0.5) * roof.w * 0.5, roof.y + roof.h / 2 + (u(4) - 0.5) * roof.h * 0.3, z, ROOF, roof.id);
          c.perchDepth = roofDepth(roof);
          return c;
        }
        if (where === FENCE && fence) {
          const along = u(3), side = u(4);
          const fx = side < 0.5 ? fence.x + along * fence.w : fence.x + (side < 0.75 ? 0 : fence.w);
          const fy = side < 0.5 ? fence.y + (side < 0.25 ? 0 : fence.h) : fence.y + along * fence.h;
          const c = fresh(BIRD, key, variant, lod, th, fx, fy, 10, FENCE, fence.id);
          c.perchDepth = fenceDepth(fence, side, along);
          return c;
        }
        if (where === GROUND) {
          const c = fresh(BIRD, key, variant, lod, th, tx + 0.2 + u(3) * 0.6, ty + 0.2 + u(4) * 0.6, 0, GROUND, 0);
          c.bold = built;
          return c;
        }
        return null;
      }
      case RABBIT:
        return fresh(RABBIT, key, variant % 3, lod, th, tx + 0.2 + u(3) * 0.6, ty + 0.2 + u(4) * 0.6, 0, GROUND, 0);
      case SQUIRREL:
        return tree ? fresh(SQUIRREL, key, variant % 2, lod, th, tree.x + 0.5, tree.y + 0.5 + 0.55, 0, GROUND, tree.id) : null;
      case FROG:
        return fresh(FROG, key, variant % 2, 2, th, tx + 0.2 + u(3) * 0.6, ty + 0.2 + u(4) * 0.6, 0, GROUND, 0);
      case DRAGONFLY:
        return fresh(DRAGONFLY, key, variant % 2, 2, th, tx + 0.5, ty + 0.5, 15 + u(3) * 9, GROUND, 0);
      case BUTTERFLY: {
        const p = nBut * 2;
        return fresh(BUTTERFLY, key, variant, 1, th, patches[p], patches[p + 1], 12, GROUND, 0);
      }
      case MIDGES: {
        const bs = bush as Source | null;
        return bs ? fresh(MIDGES, key, 0, 2, th, bs.x + 0.5, bs.y + 0.5, 16, GROUND, 0) : null;
      }
    }
    return null;
  }

  // ───────────────────────── how wildlife moves ─────────────────────────
  private start(c: Creature, r: number): void {
    c.t0 = this.clock - r * 3;
    c.t1 = isSwarm(c.kind) ? 1e12 : this.clock + 0.4 + r * 4;
    c.act = REST;
  }

  private go(c: Creature, t0: number, dur: number, bx: number, by: number, bz: number, act: number, arc: number, hops: number): void {
    c.ax = c.x; c.ay = c.y; c.az = c.z;
    c.bx = bx; c.by = by; c.bz = bz;
    c.t0 = t0;
    c.t1 = t0 + Math.max(0.05, dur);
    c.act = act;
    c.arc = arc;
    c.hops = hops;
    const sx = (bx - c.x) - (by - c.y);
    if (Math.abs(sx) > 0.02) c.face = sx > 0 ? 1 : -1;
  }

  /** false while the creature is out of the picture (night, rain, winter, away); true once it has been advanced to the present */
  private step(world: World, c: Creature, people: number): boolean {
    const now = this.clock;
    const al = Math.max(0, Math.min(1, (this.act[c.kind] - c.th) * 6));
    if (al <= 0.02) {
      c.seenAt = -99;
      c.alpha = 0;
      return false;
    }
    if (c.awayUntil > 0) {
      if (now < c.t1) { c.seenAt = now; this.pose(c, now); c.alpha = al; c.depth = c.x + c.y + c.z * 0.02 + 0.02; return true; }
      if (now < c.awayUntil) { c.alpha = 0; c.seenAt = -99; return false; }
      c.awayUntil = 0;
      c.bx = c.homeX; c.by = c.homeY; c.bz = c.homeZ;
      c.x = c.bx; c.y = c.by; c.z = c.bz;
      c.act = REST; c.t0 = now; c.t1 = now + 1;
      if (!this.perchOk(world, c)) c.lod = 9;
    }
    if (c.seenAt < 0 || now - c.seenAt > 3) {
      c.x = c.bx; c.y = c.by; c.z = c.bz;
      c.fleeing = false;
      c.act = REST;
      c.t0 = now;
      c.t1 = isSwarm(c.kind) ? 1e12 : now + 0.3 + hashUnit(c.key, c.step, this.seed) * 3;
    }
    c.seenAt = now;
    if (c.lod === 9) return false;
    let guard = 0;
    while (now >= c.t1 && guard++ < 4) {
      c.x = c.bx; c.y = c.by; c.z = c.bz;
      c.fleeing = false;
      this.decide(world, c);
    }
    if (now >= c.t1) {
      c.x = c.bx; c.y = c.by; c.z = c.bz;
      c.t0 = now;
      c.t1 = now + 1;
      c.act = REST;
    }
    this.pose(c, now);
    if (!c.fleeing && now >= c.calmUntil && people > 0 && (this.frame + c.key) % 6 === 0) this.startle(world, c, now, people);
    c.alpha = al;
    // sitting on a tree, roof or fence it is drawn just after that thing (perchDepth, set where the perch is chosen); in the air or on the
    // ground it sorts by where it is
    c.depth = c.perch === TREE || c.perch === ROOF || c.perch === FENCE
      ? (c.act === FLY ? c.x + c.y + c.z * 0.02 + 0.02 : c.perchDepth)
      : c.x + c.y + 0.02 + (c.act === FLY || c.kind === DRAGONFLY || c.kind === BUTTERFLY ? c.z * 0.02 : 0);
    return true;
  }

  /** where it is now, and which picture of it to draw, from the movement under way */
  private pose(c: Creature, now: number): void {
    const d = c.t1 - c.t0;
    const u = d > 0 && d < 1e11 ? Math.max(0, Math.min(1, (now - c.t0) / d)) : 1;
    switch (c.act) {
      case HOP: {
        c.x = c.ax + (c.bx - c.ax) * u;
        c.y = c.ay + (c.by - c.ay) * u;
        const ph = Math.abs(Math.sin(Math.PI * u * c.hops));
        c.z = c.az + (c.bz - c.az) * u + c.arc * ph;
        c.pose = c.kind === RABBIT ? (ph > 0.4 ? 2 : 3) : c.kind === SQUIRREL ? 1 : c.kind === FROG ? (ph > 0.3 ? 1 : 0) : 0;
        break;
      }
      case FLY: {
        const e = u * u * (3 - 2 * u);
        c.x = c.ax + (c.bx - c.ax) * e;
        c.y = c.ay + (c.by - c.ay) * e;
        c.z = c.az + (c.bz - c.az) * e + c.arc * Math.sin(Math.PI * u);
        if (c.kind === BUTTERFLY) {
          // slow and irregular: a wander about the straight line, never the same path twice
          const w = Math.sin(Math.PI * u);
          c.x += Math.sin(now * 2.7 + c.key) * 0.16 * w;
          c.y += Math.cos(now * 2.1 + c.key * 1.3) * 0.14 * w;
          c.z += Math.sin(now * 3.3 + c.key) * 2 * w;
        } else if (c.kind === FIREFLY) {
          // a slow, looping drift, a little off the straight line
          const w = Math.sin(Math.PI * u);
          c.x += Math.sin(now * 1.3 + c.key) * 0.09 * w;
          c.y += Math.cos(now * 1.1 + c.key * 0.7) * 0.09 * w;
        }
        c.pose = 4 + (Math.floor(now * 14 + c.key) & 3);
        break;
      }
      case CLIMB: {
        const e = u * u * (3 - 2 * u);
        c.x = c.ax + (c.bx - c.ax) * e;
        c.y = c.ay + (c.by - c.ay) * e;
        c.z = c.az + (c.bz - c.az) * e;
        c.pose = 2;
        break;
      }
      default: {
        c.x = c.bx; c.y = c.by; c.z = c.bz;
        c.pose = c.act === FEED ? (c.kind === BIRD ? 1 : c.kind === SQUIRREL ? 3 : 0) : c.act === LOOK && c.kind === RABBIT ? 1 : 0;
        if (c.kind === DRAGONFLY) c.z += Math.sin(now * 5 + c.key) * 1.4;
        if (c.kind === BUTTERFLY) c.z += c.hops === 2 || c.hops === 3 ? 0 : Math.sin(now * 3.3 + c.key) * 1.6;
        if (c.kind === FIREFLY) c.z += Math.sin(now * 1.7 + c.key) * 1.2;
      }
    }
  }

  private kx = new Float32Array(512);
  private ky = new Float32Array(512);
  private keep = 0;

  /** a person, wolf or deer comes near: birds fly, rabbits run or freeze, squirrels go up the tree, frogs hop away */
  private startle(world: World, c: Creature, now: number, people: number): void {
    const R = (c.kind === BIRD ? (c.perch === GROUND ? 3 : c.perch === TREE ? 1.6 : 2.4) : c.kind === RABBIT ? 3.4 : c.kind === SQUIRREL ? 2.4 : c.kind === FROG ? 1.5 : 0)
      * (c.bold ? 0.6 : 1);
    if (R === 0 || c.act === FLY || c.act === CLIMB) return;
    let near = -1, nd = R * R;
    for (let i = 0; i < people; i++) {
      const dx = this.kx[i] - c.x, dy = this.ky[i] - c.y;
      const d = dx * dx + dy * dy;
      if (d < nd) { nd = d; near = i; }
    }
    if (near < 0) return;
    const away = Math.atan2(c.y - this.ky[near], c.x - this.kx[near]);
    const r = (n: number): number => hashUnit(c.key, c.step * 17 + n + 500, this.seed);
    c.step++;
    c.calmUntil = now + 5;
    c.fleeing = true;
    switch (c.kind) {
      case BIRD:
        if (!this.flyToPerch(world, c, now, r, away, 1.1, 5, 12, true)) this.flyAway(c, now, r, away);
        break;
      case RABBIT: {
        // a rabbit that has not been noticed up close often freezes instead
        if (nd > 3.2 && r(0) < 0.45) { c.act = LOOK; c.ax = c.x; c.ay = c.y; c.az = c.z; c.bx = c.x; c.by = c.y; c.bz = c.z; c.t0 = now; c.t1 = now + 2.2; c.calmUntil = now + 2.2; break; }
        const dist = 3.6 + r(1) * 2.6;
        for (let k = 0; k < 4; k++) {
          const a = away + (r(2 + k) - 0.5) * 1.3;
          const tx = c.x + Math.cos(a) * dist, ty = c.y + Math.sin(a) * dist;
          if (!openGround(world, Math.floor(tx), Math.floor(ty), 0.5)) continue;
          const hops = Math.max(2, Math.round(dist / 1));
          this.go(c, now, hops * 0.3, tx, ty, 0, HOP, 3.4, hops);
          c.homeX = tx; c.homeY = ty;
          return;
        }
        c.fleeing = false;
        break;
      }
      case SQUIRREL: {
        if (c.perch === TRUNK) { c.fleeing = false; break; }
        const tree = world.byId.get(c.perchId);
        if (!tree || tree.ent !== 'source') { c.fleeing = false; break; }
        const z = 16 + r(1) * 16;
        this.go(c, now, 0.9, tree.x + 0.68, tree.y + 0.68, z, CLIMB, 0, 1);
        c.perch = TRUNK;
        break;
      }
      case FROG: {
        for (let k = 0; k < 4; k++) {
          const a = away + (r(2 + k) - 0.5) * 1.6;
          const tx = c.x + Math.cos(a) * 1.3, ty = c.y + Math.sin(a) * 1.3;
          const xi = Math.floor(tx), yi = Math.floor(ty);
          if (xi < 1 || yi < 1 || xi >= world.W - 1 || yi >= world.H - 1) continue;
          const i = yi * world.W + xi;
          if ((world.terrain[i] !== T.SAND && world.terrain[i] !== T.GRASS) || world.occ[i] !== 0 || world.waterDist[i] > 2) continue;
          this.go(c, now, 0.5, tx, ty, 0, HOP, 3, 1);
          c.homeX = tx; c.homeY = ty;
          return;
        }
        c.fleeing = false;
        break;
      }
    }
  }

  /** fly to a perch within reach of this creature (a tree, a roof, a fence or open ground), chosen from a few hashed tries, never a search of the world */
  private flyToPerch(world: World, c: Creature, now: number, r: (n: number) => number, dir: number, minD: number, maxD: number, zFly: number, flush: boolean): boolean {
    for (let k = 0; k < 6; k++) {
      const a = dir + (r(10 + k) - 0.5) * (flush ? 1.6 : 6.28);
      const d = minD + r(20 + k) * (maxD - minD);
      const tx = c.x + Math.cos(a) * d, ty = c.y + Math.sin(a) * d;
      const xi = Math.floor(tx), yi = Math.floor(ty);
      if (xi < 2 || yi < 2 || xi >= world.W - 2 || yi >= world.H - 2) continue;
      let perch = -1, pid = 0, px = tx, py = ty, pz = 0, pd = 0;
      const id = world.occ[yi * world.W + xi];
      const e = id ? world.byId.get(id) : undefined;
      if (e && e.ent === 'source' && (e.type === 'tree' || e.type === 'fruit_tree') && e.growth >= 0.55) {
        perch = TREE; pid = e.id; px = e.x + 0.5 + (r(30 + k) - 0.5) * 0.5; py = e.y + 0.5 + (r(40 + k) - 0.5) * 0.5; pz = treeTop(e, r(50 + k));
        pd = treeDepth(e);
      } else if (e && e.ent === 'building' && e.condition > 0 && e.type !== 'paddock' && roofZ(e) > 0 && ROOFED.has(e.type)) {
        perch = ROOF; pid = e.id; px = e.x + e.w / 2 + (r(30 + k) - 0.5) * e.w * 0.4; py = e.y + e.h / 2; pz = roofZ(e);
        pd = roofDepth(e);
      } else if (!id && world.terrain[yi * world.W + xi] === T.GRASS && openGround(world, xi, yi, 0.2)) {
        perch = GROUND; px = xi + 0.25 + r(30 + k) * 0.5; py = yi + 0.25 + r(40 + k) * 0.5;
      }
      if (perch < 0) continue;
      const dist = Math.hypot(px - c.x, py - c.y);
      this.go(c, now, 0.45 + dist * 0.26, px, py, pz, FLY, zFly * 0.35 + dist, 1);
      c.perch = perch; c.perchId = pid; c.perchDepth = pd; c.homeX = px; c.homeY = py; c.homeZ = pz;
      return true;
    }
    return false;
  }

  /** startled with nowhere near to land: it leaves the picture for a while and comes back to where it lives */
  private flyAway(c: Creature, now: number, r: (n: number) => number, dir: number): void {
    const d = 9 + r(60) * 4;
    this.go(c, now, 2.6, c.x + Math.cos(dir) * d, c.y + Math.sin(dir) * d, 46, FLY, 14, 1);
    c.awayUntil = now + 2.6 + 18 + r(61) * 22;
  }

  private perchOk(world: World, c: Creature): boolean {
    if (c.perch === GROUND) return true;
    const e = world.byId.get(c.perchId);
    return !!e && (e.ent === 'source' || e.ent === 'building');
  }

  /** what to do next, from a hash of the creature's key and its step count, so the sequence is the same every visit */
  private decide(world: World, c: Creature): void {
    const now = c.t1;
    const r = (n: number): number => hashUnit(c.key, c.step * 13 + n, this.seed);
    c.step++;
    c.ax = c.x; c.ay = c.y; c.az = c.z;
    if (c.perch !== GROUND && c.perch !== TRUNK && c.kind === BIRD && !this.perchOk(world, c)) {
      // the tree, roof or fence it sat on is gone: it drops to the ground where it is
      c.perch = GROUND; c.perchId = 0; c.homeX = c.x; c.homeY = c.y; c.homeZ = 0;
      this.go(c, now, 0.6, c.x, c.y, 0, HOP, 2, 1);
      return;
    }
    const rest = (min: number, span: number, act = REST): void => {
      c.bx = c.x; c.by = c.y; c.bz = c.z;
      c.act = act; c.t0 = now; c.t1 = now + min + r(1) * span;
      c.hops = 1;
    };
    const near = (rad: number, tries: number): boolean => {
      for (let k = 0; k < tries; k++) {
        const a = r(10 + k) * 6.283, d = 0.6 + r(20 + k) * rad;
        const tx = c.homeX + Math.cos(a) * d, ty = c.homeY + Math.sin(a) * d;
        if (!openGround(world, Math.floor(tx), Math.floor(ty), 0.3)) continue;
        c.bx = tx; c.by = ty;
        return true;
      }
      return false;
    };
    switch (c.kind) {
      case BIRD: {
        const u = r(2);
        if (u < 0.62) {
          rest(1.5, 4, r(3) < 0.3 ? LOOK : REST);
          // a look round: it turns on its perch to face the other way
          if (c.act === LOOK) c.face = -c.face;
        } else if (u < 0.8 && c.perch === GROUND && near(1.4, 3)) this.go(c, now, 0.5, c.bx, c.by, 0, HOP, 1.6, 2);
        else if (u < 0.9 && c.perch === GROUND) rest(1.2, 2, FEED);
        else if (!this.flyToPerch(world, c, now, r, r(4) * 6.28, 2, 6, 14, false)) rest(2, 4);
        break;
      }
      case RABBIT: {
        const u = r(2);
        if (u < 0.7) rest(3, 6, r(3) < 0.35 ? LOOK : REST);
        else if (near(2.6, 4)) {
          const dist = Math.hypot(c.bx - c.x, c.by - c.y);
          const hops = Math.max(1, Math.round(dist / 0.8));
          this.go(c, now, hops * 0.32, c.bx, c.by, 0, HOP, 3.2, hops);
        } else rest(3, 4);
        break;
      }
      case SQUIRREL: {
        const tree = world.byId.get(c.perchId);
        const ok = !!tree && tree.ent === 'source';
        const u = r(2);
        if (!ok) { rest(3, 4); break; }
        if (c.perch === TRUNK) {
          if (u < 0.55) rest(2, 4);
          else {
            this.go(c, now, 1.1, tree.x + 0.5, tree.y + 0.5 + 0.55, 0, CLIMB, 0, 1);
            c.perch = GROUND;
          }
        } else if (u < 0.35) rest(1.5, 3, FEED);
        else if (u < 0.5) rest(2, 3);
        else if (u < 0.78) {
          const a = r(5) * 6.28, d = 0.5 + r(6) * 0.8;
          const tx = tree.x + 0.5 + Math.cos(a) * d, ty = tree.y + 0.5 + Math.sin(a) * d;
          if (openGround(world, Math.floor(tx), Math.floor(ty), 0.4)) this.go(c, now, 0.7, tx, ty, 0, HOP, 1.8, 2);
          else rest(2, 2);
        } else {
          this.go(c, now, 1.3, tree.x + 0.68, tree.y + 0.68, 14 + r(7) * 18, CLIMB, 0, 1);
          c.perch = TRUNK;
        }
        break;
      }
      case FROG: {
        if (r(2) < 0.82 || !near(1.0, 3)) { rest(4, 8); break; }
        const tx = Math.floor(c.bx), ty = Math.floor(c.by), i = ty * world.W + tx;
        if (world.occ[i] !== 0 || world.waterDist[i] > 2 || (world.terrain[i] !== T.SAND && world.terrain[i] !== T.GRASS)) { rest(4, 6); break; }
        this.go(c, now, 0.45, c.bx, c.by, 0, HOP, 2.4, 1);
        break;
      }
      case DRAGONFLY: {
        if (r(2) < 0.35) { rest(0.5, 1.2); break; }
        const a = r(3) * 6.28, d = 0.8 + r(4) * 2.2;
        this.go(c, now, 0.8 + r(5) * 1.2, c.homeX + Math.cos(a) * d, c.homeY + Math.sin(a) * d, 14 + r(6) * 10, FLY, 1.5, 1);
        break;
      }
      case BUTTERFLY: {
        const u = r(2);
        if (u < 0.3) {
          c.bx = c.homeX + (r(3) - 0.5) * 0.7; c.by = c.homeY + (r(4) - 0.5) * 0.7; c.bz = 5;
          this.go(c, now, 1.4 + r(5), c.bx, c.by, 5, FLY, 3, 1);
          c.hops = 3;
        } else if (c.z < 7 && u < 0.7) {
          c.bx = c.x; c.by = c.y; c.bz = c.z; c.act = REST; c.hops = 2; c.t0 = now; c.t1 = now + 2 + r(3) * 3;
        } else {
          const a = r(3) * 6.28, d = 0.6 + r(4) * 2.4;
          this.go(c, now, 2.4 + r(5) * 2.4, c.homeX + Math.cos(a) * d, c.homeY + Math.sin(a) * d, 9 + r(6) * 8, FLY, 2.5, 1);
        }
        break;
      }
      case FIREFLY: {
        // hangs in the air a moment, then drifts a little way about the spot it lives at, low over the grass
        if (r(2) < 0.3) { rest(0.8, 1.6); break; }
        const a = r(3) * 6.28, d = 0.3 + r(4) * 1.3;
        this.go(c, now, 1.8 + r(5) * 2.4, c.homeX + Math.cos(a) * d, c.homeY + Math.sin(a) * d, 6 + r(6) * 16, FLY, 1.2, 1);
        break;
      }
      default:
        c.act = REST; c.t0 = now; c.t1 = now + 1e9;
    }
  }

  // ───────────────────────── drawing ─────────────────────────
  /** draw one creature; the context is already in world pixels (the renderer's camera transform) */
  draw(ctx: CanvasRenderingContext2D, c: Creature, simT: number): void {
    const sx = (c.x - c.y) * 32;
    const gy = (c.x + c.y) * 16;
    const sy = gy - c.z;
    ctx.globalAlpha = c.alpha;
    if (c.kind === MIDGES) {
      ctx.fillStyle = 'rgba(40,36,30,0.75)';
      for (let k = 0; k < 4; k++) {
        const a = simT * (2.1 + k * 0.7) + k * 1.9 + c.key;
        ctx.fillRect(sx + Math.cos(a) * (1.8 + k * 0.5), sy + Math.sin(a * 1.3) * (1 + k * 0.25) - 2, 0.7, 0.7);
      }
      ctx.globalAlpha = 1;
      return;
    }
    if (c.kind === BEE) {
      // two bees working the patch: looping from flower to flower at the height of the blooms, a pause on one now and then
      for (let k = 0; k < 2; k++) {
        const a = simT * (0.9 + k * 0.35) + k * 2.6 + (c.key % 97);
        const hold = Math.sin(a * 0.5) > 0.82 ? 0.15 : 1;
        const bx = sx + Math.sin(a) * (7 + k * 3) * hold + (1 - hold) * (k ? 4 : -4);
        const by = gy - 5 + Math.sin(a * 2) * 2.4 * hold;
        ctx.fillStyle = '#e8b830';
        ctx.fillRect(bx - 0.9, by - 0.55, 1.8, 1.1);
        ctx.fillStyle = 'rgba(40,30,20,0.9)';
        ctx.fillRect(bx - 0.2, by - 0.55, 0.45, 1.1);
      }
      ctx.globalAlpha = 1;
      return;
    }
    if (c.kind === FIREFLY) {
      // only its light shows, in drawLights; nothing to draw in the sorted pass
      ctx.globalAlpha = 1;
      return;
    }
    const fly = c.z > 3 && (c.kind === BIRD || c.kind === DRAGONFLY || c.kind === BUTTERFLY);
    if (c.z > 2 || c.kind === RABBIT || c.kind === SQUIRREL || c.kind === FROG) {
      // shadow on the ground under it, smaller and fainter the higher it is
      const s = c.kind === RABBIT ? 5.5 : c.kind === SQUIRREL ? 4.5 : c.kind === FROG ? 3 : 2.6;
      if (c.perch === GROUND || fly) {
        const h = Math.max(0.35, 1 - Math.min(1, c.z / 60));
        ctx.fillStyle = `rgba(20,25,10,${0.2 * h})`;
        ctx.beginPath();
        ctx.ellipse(sx, gy, s * h, s * 0.5 * h, 0, 0, 6.283);
        ctx.fill();
      }
    }
    const spr = this.sprite(c);
    const sc = c.kind === FROG ? 2 : c.kind === DRAGONFLY ? INSECT_SCALE * 1.8 : c.kind === BUTTERFLY ? INSECT_SCALE * 1.6 : SCALE;
    if (c.face < 0) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(-1, 1);
      blit(ctx, spr, 0, 0, sc);
      ctx.restore();
    } else blit(ctx, spr, sx, sy, sc);
    ctx.globalAlpha = 1;
  }

  /**
   * Fireflies: their light alone, drawn after the night tint so that it is not darkened with everything else (lit windows and fires keep
   * their warmth before it; a firefly is only ever a point of light). The context is in world pixels. Each one blinks on its own slow
   * rhythm, from its key; the glow is one sprite painted once, so a frame allocates nothing.
   */
  drawLights(ctx: CanvasRenderingContext2D, simT: number): void {
    if (this.lights.length === 0) return;
    const glow = this.sprites.get('firefly', 20, 20, 10, 10, paintGlow);
    const prev = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    for (const c of this.lights) {
      const b = blink(simT, c.key) * c.alpha;
      if (b < 0.04) continue;
      ctx.globalAlpha = b;
      blit(ctx, glow, (c.x - c.y) * 32, (c.x + c.y) * 16 - c.z);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = prev;
  }

  private sprite(c: Creature): Sprite {
    const key = `${c.kind}|${c.variant}|${c.pose}`;
    return this.sprites.get(key, 28, 26, 14, 20, (g) => paint(g, c.kind, c.variant, c.pose));
  }
}

/** creatures are drawn a little larger than life so that they read at normal zoom */
const SCALE = 1.35;
/** dragonflies and butterflies are drawn at a quarter of their earlier size */
const INSECT_SCALE = 0.25;
const ROOFED = new Set(['hut', 'house', 'hall', 'barn', 'storehouse']);
const ROOF_Z: Record<string, number> = { hut: 57, house: 60, hall: 70, barn: 70, storehouse: 52 };
function roofZ(b: { type: string }): number { return ROOF_Z[b.type] ?? 0; }
function treeTop(t: Source, u: number): number { return 34 + u * 16 + Math.min(1, t.growth) * 6; }

// The renderer's own depth keys (renderer.ts draw()): a source at x + y + 1, a building at x + y + w + h - 1.5, a paddock's base at x + y
// and each piece of a near side at the point of the fence it stands on. A perched bird goes just after the thing it sits on.
function treeDepth(t: Source): number { return t.x + t.y + 1 + PERCH_EPS; }
function roofDepth(b: Building): number { return b.x + b.y + b.w + b.h - 1.5 + PERCH_EPS; }
function fenceDepth(b: Building, side: number, along: number): number {
  const piece = (Math.min(PADDOCK_NEAR_PIECES - 1, Math.floor(along * PADDOCK_NEAR_PIECES)) + 0.5) / PADDOCK_NEAR_PIECES;
  // the two back sides are drawn with the paddock itself; the near sides are drawn piece by piece, after what stands inside
  if (side < 0.25 || (side >= 0.5 && side < 0.75)) return b.x + b.y + PERCH_EPS;
  if (side < 0.5) return b.x + piece * b.w + b.y + b.h + PERCH_EPS;
  return b.x + b.w + b.y + piece * b.h + PERCH_EPS;
}

/** a firefly's light, 0..1: a soft swell and fade about a second long, every 2.4 to 5 seconds, each on its own beat */
function blink(simT: number, key: number): number {
  const period = 2.4 + ((key % 97) / 97) * 2.6;
  const ph = (((simT / period + (key % 389) / 389) % 1) + 1) % 1;
  return ph < 0.3 ? Math.sin((ph / 0.3) * Math.PI) : 0;
}

/** a firefly's glow: a warm yellow-green point with a soft halo (painted once into the sprite cache) */
function paintGlow(g: CanvasRenderingContext2D): void {
  const halo = g.createRadialGradient(0, 0, 0, 0, 0, 9);
  halo.addColorStop(0, 'rgba(236,255,170,0.95)');
  halo.addColorStop(0.18, 'rgba(206,250,120,0.6)');
  halo.addColorStop(0.5, 'rgba(170,230,90,0.16)');
  halo.addColorStop(1, 'rgba(150,220,80,0)');
  g.fillStyle = halo;
  g.fillRect(-10, -10, 20, 20);
}

const BIRD_COLOURS: Array<[string, string]> = [['#6b5238', '#d8c4a0'], ['#59626c', '#c9ced3'], ['#3f5f86', '#e9e3d0'], ['#7a3a2c', '#e8a07a'], ['#2e2c2c', '#9a9288']];
const BUT_COLOURS = ['#e8a23c', '#f0e8c8', '#6aa0d8', '#d85a7a', '#e8d048'];

/** all creatures are drawn facing right, at a scale that reads at normal zoom; the origin is the point on the ground (or the perch) */
function paint(g: CanvasRenderingContext2D, kind: number, v: number, pose: number): void {
  const e = (x: number, y: number, rx: number, ry: number, col: string, rot = 0): void => {
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(x, y, rx, ry, rot, 0, 6.283);
    g.fill();
  };
  switch (kind) {
    case BIRD: {
      const [body, belly] = BIRD_COLOURS[v % 5];
      if (pose >= 4) {
        const up = (pose & 1) === 0;
        e(0, -4, 3.4, 1.9, body);
        e(1, -4, 2, 1, belly);
        e(3.6, -4.6, 1.3, 1.2, body);
        g.fillStyle = body;
        g.beginPath();
        g.moveTo(-1, -4.5);
        g.lineTo(up ? -3 : -4, up ? -9.5 : -1.5);
        g.lineTo(up ? 1.2 : 2.5, up ? -8 : -1);
        g.fill();
        break;
      }
      const feed = pose === 1;
      e(-0.3, -3.4, 2.7, 2.3, body, -0.35);
      e(0.4, -2.6, 1.7, 1.4, belly);
      e(feed ? 3.2 : 2.4, feed ? -2.2 : -5.6, 1.4, 1.35, body);
      g.fillStyle = '#e0a838';
      g.beginPath();
      g.moveTo(feed ? 4.4 : 3.6, feed ? -2.2 : -5.7);
      g.lineTo(feed ? 5.6 : 4.9, feed ? -1.4 : -5.4);
      g.lineTo(feed ? 4.2 : 3.5, feed ? -1.6 : -5.2);
      g.fill();
      g.fillStyle = body;
      g.fillRect(-4.6, -3.2, 2.6, 0.9);
      g.fillStyle = '#4a3a28';
      g.fillRect(-0.4, -1.2, 0.6, 1.2);
      g.fillRect(0.8, -1.2, 0.6, 1.2);
      break;
    }
    case RABBIT: {
      const fur = v === 0 ? '#8c735a' : v === 1 ? '#a89478' : '#6e6258';
      if (pose === 2) {
        e(0, -5, 4.6, 2.2, fur, -0.25);
        e(4.2, -6.6, 1.8, 1.5, fur);
        e(4.2, -9.2, 0.7, 2, fur, 0.4);
        e(-4.6, -4.6, 1.6, 1.4, '#efe6da');
        break;
      }
      const crouch = pose === 3;
      e(-0.4, crouch ? -2.6 : -3.4, 3.6, crouch ? 2.2 : 3, fur);
      e(2.8, crouch ? -3.6 : -5.8, 1.9, 1.7, fur);
      e(2.6, crouch ? -6 : -9.2 - (pose === 1 ? 1.2 : 0), 0.75, pose === 1 ? 3.1 : 2.4, fur, 0.1);
      e(-3.2, -2.4, 1.3, 1.2, '#efe6da');
      e(3.9, crouch ? -3.7 : -5.9, 0.3, 0.3, '#201810');
      break;
    }
    case SQUIRREL: {
      const fur = v === 0 ? '#9a5a30' : '#7c7468';
      if (pose === 2) {
        // clinging to the trunk, head up
        e(0, -5, 2, 4, fur, 0);
        e(0.6, -10, 1.7, 1.6, fur);
        e(-2.6, -4, 1.6, 4.2, fur, 0.35);
        break;
      }
      e(-3.6, -5.6, 2.3, 4.4, fur, 0.5);
      e(0, -3.4, 3.1, 2.4, fur, -0.2);
      e(2.6, pose === 3 ? -2.8 : -5.6, 1.7, 1.5, fur);
      e(2.4, pose === 3 ? -4.4 : -7.4, 0.5, 0.9, fur);
      e(0.8, -2.4, 1.5, 1.1, '#e4d4bc');
      break;
    }
    case FROG: {
      const col = v === 0 ? '#5b8a3c' : '#6f7f34';
      if (pose === 1) {
        e(0, -3.8, 2.8, 1.5, col, -0.3);
        e(2.4, -4.8, 1.2, 1.1, col);
        g.fillStyle = col;
        g.fillRect(-4, -2.4, 3.4, 0.8);
        break;
      }
      e(0, -1.9, 2.5, 1.7, col);
      e(1.8, -3, 1.1, 1, col);
      e(1.8, -3.8, 0.45, 0.45, '#e8e0a0');
      break;
    }
    case DRAGONFLY: {
      const flap = (pose & 1) === 0;
      g.fillStyle = v === 0 ? '#2f6f9a' : '#3a8f6a';
      g.fillRect(-4.2, -0.5, 8.4, 1);
      e(4.6, 0, 1.1, 1, g.fillStyle as string);
      g.fillStyle = 'rgba(210,235,250,0.65)';
      g.beginPath();
      g.ellipse(-0.6, flap ? -2.4 : -1.2, 3, 0.9, 0.25, 0, 6.283);
      g.ellipse(1.6, flap ? 2.2 : 1.2, 3, 0.9, -0.25, 0, 6.283);
      g.fill();
      break;
    }
    case BUTTERFLY: {
      const col = BUT_COLOURS[v % 5];
      const open = pose === 0 ? 0.35 : (pose & 1) === 0 ? 1 : 0.35;
      g.fillStyle = '#2a2420';
      g.fillRect(-0.4, -1.8, 0.8, 3.2);
      e(-1.8 * open - 0.2, -1.6, 1.8 * open + 0.2, 2.2, col, -0.4);
      e(1.8 * open + 0.2, -1.6, 1.8 * open + 0.2, 2.2, col, 0.4);
      e(-1.4 * open, 0.6, 1.2 * open + 0.15, 1.3, col);
      e(1.4 * open, 0.6, 1.2 * open + 0.15, 1.3, col);
      break;
    }
  }
}
