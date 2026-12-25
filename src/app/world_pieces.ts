// A world as a run of small texts, for handing it to another thread without holding this one up.
//
// Writing a whole save is one long call: 2.5 seconds in a town of 281 people. Here the first piece is everything but the people, and each
// person is a piece of their own, a few milliseconds at most. A person holds plain values only, apart from the map of where they have
// been, so nothing has to be looked over value by value on the way (tests/background_save.test.ts keeps that true). The other thread puts
// the world together again and writes the ordinary save from it, which comes out the same to the last character.
import { NOT_SAVED, replacer, reviver } from './save';
import type { Person, World } from '../sim/types';

export function* worldPieces(world: World): Generator<string> {
  const rest: Record<string, unknown> = {};
  // the people keep their place among the other fields: the order of fields is part of a save
  for (const [k, v] of Object.entries(world)) if (!NOT_SAVED.has(k)) rest[k] = k === 'persons' ? null : v;
  yield JSON.stringify(rest, replacer);
  for (const p of world.persons) yield JSON.stringify({ ...p, explored: replacer('explored', p.explored) });
}

export function worldFromPieces(pieces: readonly string[]): World {
  const world = JSON.parse(pieces[0], reviver) as World;
  world.persons = pieces.slice(1).map((text) => {
    const p = JSON.parse(text) as Person;
    p.explored = reviver('explored', p.explored) as Uint8Array;
    return p;
  });
  return world;
}
