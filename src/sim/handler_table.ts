// The handler map lives here, not in activities.ts, so the activity modules can register during
// the import of activities.ts. Their registerHandler calls would otherwise run before that map existed.
import type { Activity, ActivityKind, Person, PoseKind, World } from './types';

export type WorkResult = 'continue' | 'done' | `fail:${string}` | `partial:${string}`;

export interface Handler {
  /** Optional physical coordination pause before a travel step. No movement is fabricated. */
  travelBlocker?(world: World, p: Person, a: Activity): string | undefined;
  /** run once on arrival at the work spot; return a string to fail with that reason */
  begin?(world: World, p: Person, a: Activity): string | void;
  /** one tick of work */
  work(world: World, p: Person, a: Activity): WorkResult;
  pose(a: Activity): PoseKind;
  /** called whenever the activity ends for any reason (after claims are released) */
  onEnd?(world: World, p: Person, a: Activity, outcome: string, detail: string): void;
  /** 0..1: how willing the person is to stop for a chat while doing this */
  availability: number;
}

const handlers: Partial<Record<ActivityKind, Handler>> = {};

export function registerHandler(kind: ActivityKind, h: Handler): void {
  handlers[kind] = h;
}

export function handlerOf(kind: ActivityKind): Handler | undefined {
  return handlers[kind];
}
