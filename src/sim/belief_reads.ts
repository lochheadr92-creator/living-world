// Reading one person's memory by kind, without walking all of it.
//
// A person of a mature settlement remembers several hundred things, and most questions are about one kind of them: the
// animals, the buildings, the bodies. `Person.bykind` already lists the ids of each kind (knowledge.ts putBelief and delBelief are
// the only writers of both, and the list is saved with the person). These readers return what
//
//     Object.values(p.beliefs).filter((b) => b.kind === kind)
//
// returns, in the same order. That order is ascending id (integer keys are enumerated that way), and `bykind` is in the order things
// were learned, so it has to be put back: a choice between two equally near places falls to the first one met.
// Flood signs have negative ids, which are enumerated last and in insertion order, so they are not offered here.
//
// The lists are kept until the person's memory of that kind changes. A list holds the beliefs themselves, so it can only be wrong when
// one is put in, replaced or taken out, and knowledge.ts, the one writer, says so each time (`listChanged`). It hangs from the
// person's own index: another world, or the same one loaded again, starts with none. At most one list and one ordered list for each
// kind is held for each person, each no longer than the index it was read from. Never saved or hashed.
//
// The lists are shared by everybody who asks, so they are read only. Copy one before sorting it.
import type { Belief, BeliefKind, Person } from './types';

export type ListedKind = Exclude<BeliefKind, 'flood'>;

interface Lists { learned: Partial<Record<BeliefKind, readonly Belief[]>>; ordered: Partial<Record<BeliefKind, readonly Belief[]>> }
const kept = new WeakMap<Person['bykind'], Lists>();
const NONE: readonly Belief[] = Object.freeze([]);

function listsOf(p: Person): Lists {
  let l = kept.get(p.bykind);
  if (!l) kept.set(p.bykind, l = { learned: {}, ordered: {} });
  return l;
}

/** knowledge.ts putBelief and delBelief only: this person's beliefs of this kind are no longer the same ones. */
export function listChanged(p: Person, kind: BeliefKind): void {
  const l = kept.get(p.bykind);
  if (!l) return;
  if (l.learned[kind]) l.learned[kind] = undefined;
  if (l.ordered[kind]) l.ordered[kind] = undefined;
}

/** Every belief of one kind in the order it was learned: the order of `bykind`. */
export function beliefsLearned(p: Person, kind: BeliefKind): readonly Belief[] {
  const ids = p.bykind[kind];
  if (!ids || !ids.length) return NONE;
  const l = listsOf(p);
  let list = l.learned[kind];
  if (!list) {
    const out: Belief[] = [];
    for (let i = 0; i < ids.length; i++) out.push(p.beliefs[ids[i]]);
    l.learned[kind] = list = out;
  }
  return list;
}

const byId = (a: Belief, b: Belief): number => a.id - b.id;
function inOrder(list: readonly Belief[]): readonly Belief[] {
  for (let i = 1; i < list.length; i++) if (list[i].id < list[i - 1].id) return list.slice().sort(byId);
  return list;
}

/** Every belief of one kind, lowest id first. */
export function beliefsOf(p: Person, kind: ListedKind): readonly Belief[] {
  const list = beliefsLearned(p, kind);
  if (list.length < 2) return list;
  const l = listsOf(p);
  return l.ordered[kind] ??= inOrder(list);
}

/** Every belief of these kinds together, lowest id first whatever its kind. */
export function beliefsOfKinds(p: Person, kinds: readonly ListedKind[]): readonly Belief[] {
  const all: Belief[] = [];
  for (const kind of kinds) for (const b of beliefsLearned(p, kind)) all.push(b);
  return inOrder(all);
}

/** Is there a belief of this kind that passes? Asked in no particular order, so `test` must only read. */
export function anyBelief(p: Person, kind: ListedKind, test: (b: Belief) => boolean): boolean {
  const list = beliefsLearned(p, kind);
  for (let i = 0; i < list.length; i++) if (test(list[i])) return true;
  return false;
}

export const knowsKind = (p: Person, kind: ListedKind): boolean => (p.bykind[kind]?.length ?? 0) > 0;
