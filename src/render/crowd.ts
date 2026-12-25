// Render-only spacing. The simulation still stores one coordinate per person; this pass
// only chooses where that person is drawn. It is not saved and it is not hashed.
// A fire has a fixed ring of seats. A resting person keeps the seat they were given
// until they leave that fire, and a newcomer takes a free seat. People already clear
// of the pit and of each other stay on the simulation point. Walking past a fire does
// not take a seat and is not pushed out to the rim.
import { hashUnit } from '../sim/rng';

/** Centres stay this far from a fire's middle, clear of the coals and the flame. */
export const FIRE_EXCLUDE = 1.22;
/** Drawn bodies closer than this are eased apart. About one body-width, in tiles. */
export const BODY_CLEAR = 0.62;
/** Fixed seats around a pit. The chord at FIRE_EXCLUDE is just over one body. */
export const SLOT_COUNT = 12;
/** A resting person this close to a pit may hold one of its seats. */
export const FIRE_SEAT = 2;
/** A sitter already this close to someone, or inside the pit, takes a free seat. */
const STACK = 0.22;
/** A correction further than this is left, unless it would put someone back in a fire. */
const MAX_NUDGE = 3;
const ITERS = 12;

const RESTING = new Set<string>([
  'sleep', 'sit', 'eat', 'meal_sit', 'meal_eat',
  'fire_sit', 'fire_listen', 'fire_story', 'fire_sing', 'fire_thanks', 'fire_address',
  'warm', 'comfort', 'alone', 'rest', 'lyingin',
]);

/** Sitting, eating, or sleeping, including the fire-seat and meal animations. */
export function isRestingFigure(pose: string, anim: string): boolean {
  return RESTING.has(pose) || RESTING.has(anim);
}

export interface CrowdBody {
  id: number;
  x: number;
  y: number;
  /** Sitting, eating, or sleeping, and not walking. These are the people who can hold a fire seat. */
  low: boolean;
}

export interface FirePit {
  id: number;
  /** World centre of the pit, lit or not. */
  x: number;
  y: number;
}

/** fire id → (person id → seat index). Render-only. Pass the same map each frame so a seat sticks. */
export type FireSlots = Map<number, Map<number, number>>;

function pairAng(a: number, b: number): number {
  const lo = a < b ? a : b;
  const hi = a < b ? b : a;
  return hashUnit(lo, hi, 3) * Math.PI * 2;
}

function slotAngle(fireId: number, index: number): number {
  return hashUnit(fireId, 17, 3) * Math.PI * 2 + (index * Math.PI * 2) / SLOT_COUNT;
}

function slotAt(f: FirePit, index: number): { x: number; y: number } {
  const ang = slotAngle(f.id, index);
  return { x: f.x + Math.cos(ang) * FIRE_EXCLUDE, y: f.y + Math.sin(ang) * FIRE_EXCLUDE };
}

function inside(x: number, y: number, fires: readonly FirePit[]): FirePit | null {
  let hit: FirePit | null = null;
  for (const f of fires) {
    if (Math.hypot(x - f.x, y - f.y) < FIRE_EXCLUDE - 1e-6) hit = f;
  }
  return hit;
}

function nearestPit(x: number, y: number, pits: readonly FirePit[], reach: number): FirePit | null {
  let best: FirePit | null = null;
  let bestD = reach;
  for (const f of pits) {
    const d = Math.hypot(x - f.x, y - f.y);
    if (d < bestD - 1e-9 || (best && Math.abs(d - bestD) <= 1e-9 && f.id < best.id)) {
      best = f;
      bestD = d;
    }
  }
  return best;
}

/**
 * Drawn targets for this frame. `slots` remembers who sits where. Omit it and each call
 * seats from scratch; pass the same map and a person keeps their seat while they stay.
 */
export function crowdPlaces(
  bodies: readonly CrowdBody[],
  fires: readonly FirePit[],
  slots: FireSlots = new Map(),
): Map<number, { x: number; y: number }> {
  const pos = new Map<number, { x: number; y: number }>();
  const home = new Map<number, { x: number; y: number }>();
  for (const b of bodies) {
    pos.set(b.id, { x: b.x, y: b.y });
    home.set(b.id, { x: b.x, y: b.y });
  }
  const byId = new Map(bodies.map((b) => [b.id, b]));
  const pits = fires.slice().sort((a, b) => a.id - b.id);
  const live = new Set(pits.map((f) => f.id));
  for (const id of [...slots.keys()]) if (!live.has(id)) slots.delete(id);

  const locked = new Set<number>();
  for (const f of pits) {
    const members = bodies
      .filter((b) => b.low && nearestPit(b.x, b.y, pits, FIRE_SEAT)?.id === f.id)
      .map((b) => b.id)
      .sort((a, b) => a - b);
    if (members.length === 0) {
      slots.delete(f.id);
      continue;
    }
    let book = slots.get(f.id);
    if (!book) {
      book = new Map();
      slots.set(f.id, book);
    }
    const memberSet = new Set(members);
    for (const id of [...book.keys()]) if (!memberSet.has(id)) book.delete(id);

    const piled = (id: number): boolean => {
      const q = pos.get(id)!;
      if (Math.hypot(q.x - f.x, q.y - f.y) < FIRE_EXCLUDE - 1e-6) return true;
      return members.some((other) => other !== id && Math.hypot(q.x - pos.get(other)!.x, q.y - pos.get(other)!.y) < STACK);
    };
    const holding = members.filter((id) => book!.has(id) || piled(id));
    const taken = new Set<number>();
    for (const id of holding) {
      const seat = book.get(id);
      if (seat !== undefined) taken.add(seat);
    }
    for (const id of holding) {
      if (book.has(id)) continue;
      const q = pos.get(id)!;
      let best = -1;
      let bestD = Infinity;
      for (let i = 0; i < SLOT_COUNT; i++) {
        if (taken.has(i)) continue;
        const seat = slotAt(f, i);
        const d = Math.hypot(q.x - seat.x, q.y - seat.y);
        if (best < 0 || d < bestD - 1e-9 || (Math.abs(d - bestD) <= 1e-9 && i < best)) {
          best = i;
          bestD = d;
        }
      }
      if (best < 0) continue;
      book.set(id, best);
      taken.add(best);
    }
    for (const id of holding) {
      const seat = book.get(id);
      if (seat === undefined) continue;
      const at = slotAt(f, seat);
      const q = pos.get(id)!;
      q.x = at.x;
      q.y = at.y;
      locked.add(id);
    }
  }

  const ids = bodies.map((b) => b.id).sort((a, b) => a - b);
  // every pair is looked at on every pass and every frame, so places and seats are read from lists here, not looked up by id
  const at = ids.map((id) => pos.get(id)!);
  const seated = ids.map((id) => locked.has(id));
  for (let iter = 0; iter < ITERS; iter++) {
    let moved = false;
    for (let i = 0; i < ids.length; i++) {
      const a = at[i];
      const aLocked = seated[i];
      for (let j = i + 1; j < ids.length; j++) {
        const b = at[j];
        let dx = b.x - a.x;
        if (dx >= BODY_CLEAR || dx <= -BODY_CLEAR) continue;
        let dy = b.y - a.y;
        if (dy >= BODY_CLEAR || dy <= -BODY_CLEAR) continue;
        const bLocked = seated[j];
        if (aLocked && bLocked) continue;
        let d = Math.hypot(dx, dy);
        if (d >= BODY_CLEAR - 1e-6) continue;
        if (d < 1e-4) {
          const ang = pairAng(ids[i], ids[j]);
          dx = Math.cos(ang);
          dy = Math.sin(ang);
          d = 1;
        }
        const ux = dx / d;
        const uy = dy / d;
        const gap = BODY_CLEAR - Math.min(d, BODY_CLEAR);
        if (aLocked) {
          b.x += ux * gap;
          b.y += uy * gap;
        } else if (bLocked) {
          a.x -= ux * gap;
          a.y -= uy * gap;
        } else {
          const push = gap / 2;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
        }
        moved = true;
      }
    }
    if (!moved) break;
  }

  for (const id of ids) {
    if (locked.has(id)) continue;
    const q = pos.get(id)!;
    const o = home.get(id)!;
    const dx = q.x - o.x;
    const dy = q.y - o.y;
    const m = Math.hypot(dx, dy);
    if (m <= MAX_NUDGE) continue;
    const cx = o.x + (dx / m) * MAX_NUDGE;
    const cy = o.y + (dy / m) * MAX_NUDGE;
    if (inside(cx, cy, pits)) continue;
    const body = byId.get(id)!;
    const crowded = ids.some((other) => other !== id && Math.hypot(cx - pos.get(other)!.x, cy - pos.get(other)!.y) < BODY_CLEAR - 1e-4);
    if (body.low && crowded) continue;
    q.x = cx;
    q.y = cy;
  }
  return pos;
}
