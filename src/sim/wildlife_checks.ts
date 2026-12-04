// Slots a wolf reads when it chooses someone and when it would bite. They live here, not in wildlife.ts,
// so defence.ts can fill them while wildlife.ts is still loading. That file is imported very early, and its own
// import chain reaches the activity modules; those import defence, whose top-level registration would otherwise
// touch bindings wildlife.ts had not initialised yet. Null until defence registers, so a build without that module
// behaves as wildlife always did.
import type { Animal, Person, World } from './types';

type WolfCheck = (world: World, a: Animal, p: Person) => boolean;

let waryCheck: WolfCheck | null = null;
let facingCheck: WolfCheck | null = null;

/** A person who drove this wolf off with a spear is left alone for a while (defence.ts, rules version 4). */
export function setWaryCheck(fn: WolfCheck): void {
  waryCheck = fn;
}

/**
 * Whether this person is squared up to this wolf with a spear in hand (defence.ts, rules version 4). The wolf
 * hesitates while that exchange is settled, for at most one attempt, and then either breaks off or bites.
 */
export function setFacingCheck(fn: WolfCheck): void {
  facingCheck = fn;
}

export function wolfWaryOf(world: World, a: Animal, p: Person): boolean {
  return waryCheck !== null && waryCheck(world, a, p);
}

export function wolfFacing(world: World, a: Animal, p: Person): boolean {
  return facingCheck !== null && facingCheck(world, a, p);
}
