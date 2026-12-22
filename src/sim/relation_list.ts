// One person's relations as a list, in the order Object.values gives them (lowest id first).
//
// Several things look through everybody a person knows on every tick, for a note that almost nobody has: a recent kindness about
// to wear off, a delegation of work. The ids are far apart, so the engine keeps `relations` as a dictionary, and enumerating one
// sorts its keys and makes a fresh array each time. The set of people somebody knows changes only when relations.ts relOf writes
// down a new one. Nothing else adds a relation and nothing removes one (tests/relation_list.test.ts holds the source to that), so
// the list is kept until relOf says otherwise.
//
// The entries ARE the relations, not copies: whatever is written on one is seen through the list at once. The list belongs to the
// `relations` object itself, so another world, or the same world loaded again, has its own. Never saved or hashed.
import type { Person, Relation } from './types';

interface Known {
  /** everybody they know; kept until relOf writes down somebody new */
  list?: readonly Relation[];
  /** those with a note of the two kinds below; kept until relOf has handed out any relation of theirs, which is how a note gets written */
  noted?: Noted;
}
/** Relations that carried the note when they were last looked through. One may have lost it since, so a reader still asks. */
export interface Noted { warmth: readonly Relation[]; handovers: readonly Relation[] }
const known = new WeakMap<Person['relations'], Known>();
const NONE: readonly Relation[] = Object.freeze([]);

function knownOf(p: Person): Known {
  let k = known.get(p.relations);
  if (!k) known.set(p.relations, k = {});
  return k;
}

export function relationsOf(p: Person): readonly Relation[] {
  return knownOf(p).list ??= Object.values(p.relations);
}

/**
 * The relations with a kindness still remembered (social_gravity.ts) or a delegation of work (handover_state.ts), in the order of
 * relationsOf. Both are looked for in everybody on every tick, and hardly anybody has either.
 */
export function notedRelations(p: Person): Noted {
  const k = knownOf(p);
  if (k.noted) return k.noted;
  let warmth = NONE as Relation[], handovers = NONE as Relation[];
  for (const r of relationsOf(p)) {
    if (r.favorWarmth) warmth === NONE ? warmth = [r] : warmth.push(r);
    if (r.handovers) handovers === NONE ? handovers = [r] : handovers.push(r);
  }
  return k.noted = { warmth, handovers };
}

/** relations.ts relOf only: a relation of this person is being handed out, perhaps to be written on; `added` when it is a new one. */
export function relationHandedOut(p: Person, added: boolean): void {
  const k = known.get(p.relations);
  if (!k) return;
  k.noted = undefined;
  if (added) k.list = undefined;
}
