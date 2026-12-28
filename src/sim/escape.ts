// Rules 374 (review_fixes.ts, part escape): where a flight can actually go.
//
// Before 374 the chosen refuge, or the point ten tiles straight away from the wolf, was walked to whether or not anybody could get
// there. A walk with no route failed at once, the log still said "Made it to safety.", and the same choice came up on the next tick.
import { knownFloodCosts } from './flood';
import { findPath } from './pathfinding';
import { isWalkable } from './registry';
import type { Person, World } from './types';
import { hyp } from './util';

export interface Refuge { x: number; y: number; score: number; what: string; homeId?: number }
export interface Escape extends Refuge { cornered?: boolean }

const reaches = (world: World, p: Person, x: number, y: number): boolean =>
  findPath(world, p.x, p.y, x, y, { exact: { x, y }, cart: p.cartId !== 0, caller: 'flee/try', localCosts: knownFloodCosts(world, p) }) !== null;

/** Refuges in order of preference, then open ground away from the threat, then nowhere. `stand` finds a tile beside a refuge. */
export function escapeTo(world: World, p: Person, threat: { x: number; y: number }, refuges: readonly Refuge[],
  stand: (r: Refuge) => { x: number; y: number } | null): Escape {
  for (const r of refuges.slice().sort((a, b) => b.score - a.score)) {
    const s = stand(r);
    if (s && reaches(world, p, s.x, s.y)) return { ...r, x: s.x, y: s.y };
  }
  const away = Math.atan2(p.y - threat.y, p.x - threat.x);
  const now = hyp(p.x - threat.x, p.y - threat.y);
  for (const dist of [10, 6, 3, 1.5]) {
    for (const turn of [0, 1, -1, 2, -2, 3, -3]) {
      const ang = away + (turn * Math.PI) / 4;
      const x = Math.floor(Math.min(world.W - 2, Math.max(2, p.x + Math.cos(ang) * dist))) + 0.5;
      const y = Math.floor(Math.min(world.H - 2, Math.max(2, p.y + Math.sin(ang) * dist))) + 0.5;
      if (hyp(x - threat.x, y - threat.y) <= now + 0.5) continue;
      if (isWalkable(world, Math.floor(x), Math.floor(y)) && reaches(world, p, x, y)) return { x, y, score: 0, what: 'away from it' };
    }
  }
  return { x: p.x, y: p.y, score: 0, what: 'nowhere to run', cornered: true };
}
