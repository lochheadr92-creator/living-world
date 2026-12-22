import { checkCounter } from './id_ranges';
import { reconcileRemovedStore } from './store_removal';
import { runsRulesVersion, STORE_INTEGRITY_FROM } from './rulesversion';
import type { Building, Entity, Person, Plot, Site, SpatialGrid, Source, World } from './types';
import { T } from './types';
import { paddockGroundOpen } from './open_paddock';

import { hyp } from './util';
// ───────── spatial grid ─────────
export const GRID_CELL = 8;

export function makeGrid(W: number, H: number): SpatialGrid {
  const cw = Math.ceil(W / GRID_CELL);
  const ch = Math.ceil(H / GRID_CELL);
  const cells: Entity[][] = [];
  for (let i = 0; i < cw * ch; i++) cells.push([]);
  return { cell: GRID_CELL, cw, ch, cells };
}

function cellIndex(g: SpatialGrid, x: number, y: number): number {
  const cx = Math.min(g.cw - 1, Math.max(0, Math.floor(x / g.cell)));
  const cy = Math.min(g.ch - 1, Math.max(0, Math.floor(y / g.cell)));
  return cy * g.cw + cx;
}

export function gridInsert(g: SpatialGrid, e: Entity, x: number, y: number): void {
  const cell = g.cells[cellIndex(g, x, y)];
  cell.push(e);
  gridCellChanged(cell);
}

export function gridRemove(g: SpatialGrid, e: Entity, x: number, y: number): void {
  const arr = g.cells[cellIndex(g, x, y)];
  const i = arr.indexOf(e);
  if (i >= 0) arr.splice(i, 1);
  gridCellChanged(arr);
}

// The ground each thing of a cell stands on, side by side in one array (x0, y0, x1, y1 for each, in the order of the cell). What
// stands on the ground never moves, so this is worked out once per cell and thrown away when the cell gains or loses something.
// Kept beside the cell and not in it: never saved, and a loaded world has its own cells.
const footprints = new WeakMap<Entity[], Float64Array>();
/** Whoever changes a cell without gridInsert or gridRemove has to say so. */
export function gridCellChanged(cell: Entity[]): void {
  footprints.delete(cell);
}
function footprintsOf(cell: Entity[]): Float64Array {
  let f = footprints.get(cell);
  if (f && f.length === cell.length * 4) return f;
  f = new Float64Array(cell.length * 4);
  for (let i = 0; i < cell.length; i++) {
    const e = cell[i];
    const wide = e.ent === 'building' || e.ent === 'site';
    f[i * 4] = e.x;
    f[i * 4 + 1] = e.y;
    f[i * 4 + 2] = e.x + (wide ? e.w : 1);
    f[i * 4 + 3] = e.y + (wide ? e.h : 1);
  }
  footprints.set(cell, f);
  return f;
}

/**
 * For the grid of things that stand still (`world.grid`): call cb for everything whose footprint is within `r` of the point, in the
 * order gridQuery(g, x, y, r + margin) meets it. It is that query with `distToFootprint(e, x, y) > r` turned away beforehand, which
 * is three things in four, and without having to look at the thing itself to turn it away. cb must not add to or take from the grid.
 */
export function gridQueryStanding(g: SpatialGrid, x: number, y: number, r: number, margin: number, cb: (e: Entity) => void): void {
  const reach = r + margin;
  const x0 = Math.max(0, Math.floor((x - reach) / g.cell));
  const x1 = Math.min(g.cw - 1, Math.floor((x + reach) / g.cell));
  const y0 = Math.max(0, Math.floor((y - reach) / g.cell));
  const y1 = Math.min(g.ch - 1, Math.floor((y + reach) / g.cell));
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const arr = g.cells[cy * g.cw + cx];
      const n = arr.length;
      if (!n) continue;
      const f = footprintsOf(arr);
      for (let i = 0, j = 0; i < n; i++, j += 4) {
        // the arithmetic of distToFootprint
        const dx = Math.max(f[j] - x, 0, x - f[j + 2]);
        if (dx > r) continue;
        const dy = Math.max(f[j + 1] - y, 0, y - f[j + 3]);
        if (dy > r || hyp(dx, dy) > r) continue;
        cb(arr[i]);
      }
    }
  }
}

/** Call cb for every entity whose cell overlaps the square [x±r, y±r]. Caller filters by true distance. */
export function gridQuery(g: SpatialGrid, x: number, y: number, r: number, cb: (e: Entity) => void): void {
  const x0 = Math.max(0, Math.floor((x - r) / g.cell));
  const x1 = Math.min(g.cw - 1, Math.floor((x + r) / g.cell));
  const y0 = Math.max(0, Math.floor((y - r) / g.cell));
  const y1 = Math.min(g.ch - 1, Math.floor((y + r) / g.cell));
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const arr = g.cells[cy * g.cw + cx];
      for (let i = 0; i < arr.length; i++) cb(arr[i]);
    }
  }
}

/** Re-bucket persons and animals (they move every tick). */
export function rebuildMobileGrid(world: World): void {
  const g = world.pgrid;
  for (let i = 0; i < g.cells.length; i++) g.cells[i].length = 0;
  for (const p of world.persons) if (p.alive) gridInsert(g, p, p.x, p.y);
  for (const a of world.animals) gridInsert(g, a, a.x, a.y);
  for (const c of world.carts) gridInsert(g, c, c.x, c.y);
}

// ───────── ids and registration ─────────
export function newId(world: World): number {
  return checkCounter(world, world.nextId++); // rules 234 (id_ranges.ts): never into the range kept for water knowledge
}

export const inBounds = (world: World, tx: number, ty: number): boolean => tx >= 0 && ty >= 0 && tx < world.W && ty < world.H;

const solidEpochs = new WeakMap<object, number>();

/**
 * How many times the set of tiles nothing can step onto has changed in this world. A result that depends only on that set (a search that
 * found no way from one tile to another) is still the result as long as this number is. Not part of the world or a save.
 */
export function solidEpoch(world: World): number {
  return solidEpochs.get(world) ?? 0;
}

export function solidChanged(world: World): void {
  solidEpochs.set(world, (solidEpochs.get(world) ?? 0) + 1);
}

function setFootprint(world: World, e: { x: number; y: number; w: number; h: number; id: number }, solid: boolean, occ: boolean): void {
  solidChanged(world);
  for (let yy = e.y; yy < e.y + e.h; yy++) {
    for (let xx = e.x; xx < e.x + e.w; xx++) {
      if (!inBounds(world, xx, yy)) continue;
      const i = yy * world.W + xx;
      world.solid[i] = solid ? 1 : 0;
      world.occ[i] = occ ? e.id : 0;
    }
  }
}

export function registerSource(world: World, s: Source): void {
  world.sources.push(s);
  world.byId.set(s.id, s);
  gridInsert(world.grid, s, s.x + 0.5, s.y + 0.5);
  const i = s.y * world.W + s.x;
  world.occ[i] = s.id;
  if (s.solid) {
    world.solid[i] = 1;
    solidChanged(world);
  }
}

export function unregisterSource(world: World, s: Source): void {
  const i = world.sources.indexOf(s);
  if (i >= 0) world.sources.splice(i, 1);
  world.byId.delete(s.id);
  gridRemove(world.grid, s, s.x + 0.5, s.y + 0.5);
  const t = s.y * world.W + s.x;
  if (world.occ[t] === s.id) world.occ[t] = 0;
  if (s.solid) {
    world.solid[t] = 0;
    solidChanged(world);
  }
}

export function registerBuilding(world: World, b: Building): void {
  world.buildings.push(b);
  buildingsChanged(world);
  world.byId.set(b.id, b);
  gridInsert(world.grid, b, b.x + b.w / 2, b.y + b.h / 2);
  // rules 300 (open_paddock.ts): a paddock's ground is not solid, and stays the paddock's
  const open = paddockGroundOpen(world, b.type);
  setFootprint(world, b, !open, true);
  if (open) markPen(world, b, true);
}

// rules 300 (open_paddock.ts): which tiles are the ground of an open paddock, for the cost of a path across one. Derived from the
// buildings as they are registered, never saved.
const penTiles = new WeakMap<World, Uint8Array>();
let penWorld: World | undefined;
let penOf: Uint8Array | undefined;
function markPen(world: World, e: { x: number; y: number; w: number; h: number }, pen: boolean): void {
  let tiles = penTiles.get(world);
  if (!tiles) {
    if (!pen) return;
    tiles = new Uint8Array(world.W * world.H);
    penTiles.set(world, tiles);
    penWorld = undefined;
  }
  for (let yy = e.y; yy < e.y + e.h; yy++) for (let xx = e.x; xx < e.x + e.w; xx++) if (inBounds(world, xx, yy)) tiles[yy * world.W + xx] = pen ? 1 : 0;
}
/** this tile is the ground of an open paddock */
export function penTile(world: World, i: number): boolean {
  if (world !== penWorld) { penWorld = world; penOf = penTiles.get(world) ?? buildPenTiles(world); }
  return penOf !== undefined && penOf[i] === 1;
}
/** A world that was loaded, or copied, did not register its buildings one by one: build the table from the buildings it has. */
function buildPenTiles(world: World): Uint8Array | undefined {
  for (const b of world.buildings) if (paddockGroundOpen(world, b.type)) markPen(world, b, true);
  return penTiles.get(world);
}

// What can shelter or warm somebody who is out of doors: a few of the buildings, asked about for everybody on every tick.
interface OpenAir { of: Building[]; n: number; fires: Building[]; roofs: Building[] }
const openAir = new WeakMap<World, OpenAir>();
/** A building was put up, taken down or rebuilt as another kind (buildings.ts completeSite). */
export function buildingsChanged(world: World): void {
  openAir.delete(world);
}
function openAirOf(world: World): OpenAir {
  let o = openAir.get(world);
  if (!o || o.of !== world.buildings || o.n !== world.buildings.length) {
    o = { of: world.buildings, n: world.buildings.length, fires: world.buildings.filter((b) => b.type === 'fire'), roofs: world.buildings.filter((b) => b.type === 'lean_to' || b.type === 'hall') };
    openAir.set(world, o);
  }
  return o;
}
/** Every fire, lit or not, in the order of world.buildings. */
export const firesOf = (world: World): readonly Building[] => openAirOf(world).fires;
/** Every lean-to and hall, in the order of world.buildings: the roofs one can stand under without going indoors. */
export const openRoofsOf = (world: World): readonly Building[] => openAirOf(world).roofs;

export function unregisterBuilding(world: World, b: Building): void {
  reconcileRemovedStore(world, b.id);
  const i = world.buildings.indexOf(b);
  if (i >= 0) world.buildings.splice(i, 1);
  buildingsChanged(world);
  world.byId.delete(b.id);
  gridRemove(world.grid, b, b.x + b.w / 2, b.y + b.h / 2);
  setFootprint(world, b, false, false);
  markPen(world, b, false);
}

export function registerSite(world: World, s: Site): void {
  world.sites.push(s);
  world.byId.set(s.id, s);
  gridInsert(world.grid, s, s.x + s.w / 2, s.y + s.h / 2);
  // an upgrade is worked on beside the home it replaces; the home keeps its footprint
  if (!s.upgradeOf) setFootprint(world, s, true, true);
}

export function unregisterSite(world: World, s: Site): void {
  // A builder may be paused mid-handover and unable to release their slot this tick.
  if (runsRulesVersion(world, STORE_INTEGRITY_FROM) || (s.upgradeOf && !world.byId.has(s.upgradeOf))) {
    for (const [id, claim] of world.reservations) {
      if (claim.kind === 'slot' && claim.target === s.id) world.reservations.delete(id);
    }
  }
  const i = world.sites.indexOf(s);
  if (i >= 0) world.sites.splice(i, 1);
  world.byId.delete(s.id);
  gridRemove(world.grid, s, s.x + s.w / 2, s.y + s.h / 2);
  if (!s.upgradeOf) setFootprint(world, s, false, false);
}

export function registerPlot(world: World, p: Plot): void {
  world.plots.push(p);
  world.byId.set(p.id, p);
  gridInsert(world.grid, p, p.x + 0.5, p.y + 0.5);
  world.occ[p.y * world.W + p.x] = p.id;
}

export function registerGeneric(world: World, e: Entity): void {
  switch (e.ent) {
    case 'pile':
      world.piles.push(e);
      gridInsert(world.grid, e, e.x + 0.5, e.y + 0.5);
      break;
    case 'grave':
      world.graves.push(e);
      gridInsert(world.grid, e, e.x + 0.5, e.y + 0.5);
      world.occ[e.y * world.W + e.x] = e.id;
      world.solid[e.y * world.W + e.x] = 1;
      solidChanged(world);
      break;
    case 'person':
      world.persons.push(e);
      break;
    case 'animal':
      world.animals.push(e);
      break;
    case 'cart':
      world.carts.push(e);
      break;
    default:
      throw new Error('use dedicated register for ' + e.ent);
  }
  world.byId.set(e.id, e);
}

export function unregisterPile(world: World, e: Entity & { ent: 'pile' }): void {
  const i = world.piles.indexOf(e);
  if (i >= 0) world.piles.splice(i, 1);
  world.byId.delete(e.id);
  gridRemove(world.grid, e, e.x + 0.5, e.y + 0.5);
}

// ───────── tile queries ─────────
export function isWalkable(world: World, tx: number, ty: number): boolean {
  if (!inBounds(world, tx, ty)) return false;
  const i = ty * world.W + tx;
  return world.terrain[i] !== T.DEEP && world.solid[i] === 0;
}

export function isWater(world: World, tx: number, ty: number): boolean {
  if (!inBounds(world, tx, ty)) return false;
  const t = world.terrain[ty * world.W + tx];
  return t === T.DEEP || t === T.SHALLOW;
}

/** A buildable tile: dry, free, not occupied. */
export function isFreeLand(world: World, tx: number, ty: number): boolean {
  if (!inBounds(world, tx, ty)) return false;
  const i = ty * world.W + tx;
  const t = world.terrain[i];
  return (t === T.GRASS || t === T.SAND || t === T.FOREST) && world.solid[i] === 0 && world.occ[i] === 0;
}

/** Does this walkable tile touch water (so a person standing there can scoop or drink)? */
export function isWaterAccess(world: World, tx: number, ty: number): boolean {
  if (!isWalkable(world, tx, ty)) return false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && isWater(world, tx + dx, ty + dy)) return true;
    }
  }
  return false;
}

/** The nearest walkable tile beside water to (x, y), within `maxR` tiles. Shorelines change (buildings, trees), so remembered spots get re-resolved. */
export function findWaterAccessNear(world: World, x: number, y: number, maxR = 4): { x: number; y: number } | null {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let best: { x: number; y: number } | null = null;
  let bd = 1e9;
  for (let dy = -maxR; dy <= maxR; dy++) {
    for (let dx = -maxR; dx <= maxR; dx++) {
      const d = hyp(dx, dy);
      if (d > maxR || d >= bd) continue;
      if (isWaterAccess(world, cx + dx, cy + dy)) {
        bd = d;
        best = { x: cx + dx + 0.5, y: cy + dy + 0.5 };
      }
    }
  }
  return best;
}

export function entityPos(e: Entity): { x: number; y: number } {
  switch (e.ent) {
    case 'person':
    case 'animal':
    case 'cart':
      return { x: e.x, y: e.y };
    case 'building':
    case 'site':
      return { x: e.x + e.w / 2, y: e.y + e.h / 2 };
    default:
      return { x: e.x + 0.5, y: e.y + 0.5 };
  }
}

/** Distance from a point to the rectangle footprint of an entity (0 inside). */
export function distToFootprint(e: Entity, x: number, y: number): number {
  if (e.ent === 'building' || e.ent === 'site') {
    const dx = Math.max(e.x - x, 0, x - (e.x + e.w));
    const dy = Math.max(e.y - y, 0, y - (e.y + e.h));
    return hyp(dx, dy);
  }
  if (e.ent === 'person' || e.ent === 'animal' || e.ent === 'cart') return hyp(e.x - x, e.y - y);
  const dx = Math.max(e.x - x, 0, x - (e.x + 1));
  const dy = Math.max(e.y - y, 0, y - (e.y + 1));
  return hyp(dx, dy);
}

export function personById(world: World, id: number): Person | undefined {
  const e = world.byId.get(id);
  return e && e.ent === 'person' ? e : undefined;
}

