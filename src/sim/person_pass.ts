// Candidate lists only, valid during the rotating person loop in stepWorld.
// Keep registry order (ties matter), and read eligibility and values live.
// A null bucket means a new candidate or removal could have invalidated it.
// Outside the loop, including standalone calls, use the original registries.
import type { Person, Tool, World } from './types';

type Buckets<T> = Map<number, T[] | null>;
interface Candidates {
  clothing?: Buckets<Tool>;
  speakers?: Buckets<Person>;
}
const active = new WeakMap<World, Candidates>();

export function beginPersonPass(world: World): void {
  active.set(world, {});
}
export function endPersonPass(world: World): void {
  active.delete(world);
}

function add<T>(index: Buckets<T>, id: number, value: T): void {
  const items = index.get(id);
  if (items) items.push(value);
  else index.set(id, [value]);
}

const empty: readonly never[] = [];
export function clothingCandidates(w: World, holder: number): readonly Tool[] {
  const pass = active.get(w);
  if (!pass) return w.tools;
  if (!pass.clothing) {
    const index: Buckets<Tool> = new Map();
    for (const t of w.tools) if (t.textile?.equipped) add(index, t.holder, t);
    pass.clothing = index;
  }
  const tools = pass.clothing.get(holder);
  return tools === null ? w.tools : tools ?? empty;
}

// Transfers always unequip. A transferred item therefore fails the live check.
// Equipping and breaking can change membership without a transfer.
export function clothingChanged(w: World, holder: number): void {
  active.get(w)?.clothing?.set(holder, null);
}

export function speakerCandidates(w: World, listener: number): readonly Person[] {
  const pass = active.get(w);
  if (!pass) return w.persons;
  if (!pass.speakers) {
    const index: Buckets<Person> = new Map();
    for (const p of w.persons) {
      if (p.activity?.kind === 'socialize') add(index, p.activity.targetId, p);
    }
    pass.speakers = index;
  }
  const people = pass.speakers.get(listener);
  return people === null ? w.persons : people ?? empty;
}

// Ended, suspended or cancelled approaches fail the live activity check.
// A new approach may precede an existing one in world.persons, so don't append.
export function approachStarted(w: World, listener: number): void {
  active.get(w)?.speakers?.set(listener, null);
}
