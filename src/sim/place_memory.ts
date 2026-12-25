// Rules 368: every six hours a person lets go of ordinary places that are much like ones they still remember.
//
// By day 240 each person held some 1,200 to 1,500 records, most of them about one tree, plot, heap or home among hundreds. Of each
// ordinary kind they now keep the nearest to home, the latest learned, and one for every part of the country they know, so that
// "there are trees over there" outlives the single trees. Kept whatever the count: their household's things, shared buildings, the
// homes of kin and friends, and anything their own plans, promises or memories name. Animals, dangers, water, floods, carts and
// deposits have limits of their own or are few, and are left alone.
//
// Nothing new is saved. What is let go is learned again by seeing it or being told, like anything else.
import { DAY, isHomeType } from './constants';
import { delBelief } from './knowledge';
import { runsRulesVersion } from './rulesversion';
import type { Belief, BeliefKind, Person, World } from './types';
import { hyp } from './util';

let enabled = true;
/** Lab switch (never saved or hashed): `rich-no-place-memory`. */
export const placeMemoryOn = (): boolean => enabled;
export function setPlaceMemory(on: boolean): void { enabled = on; }
export const hasPlaceMemory = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, 368);

const ORDINARY: readonly BeliefKind[] = ['tree', 'rock', 'berry_bush', 'fruit_tree', 'wild_grain', 'plot', 'pile', 'building', 'site', 'grave'];
export const KEEP_NEAREST = 5;
export const KEEP_LATEST = 5;
/** the side, in tiles, of a part of the country */
export const COUNTRY = 20;
/** somebody they like this well is a friend whose home they do not forget */
const FRIEND = 20;

/** What a person is doing, means to do, promised or lived through names a place under one of these. */
const NAMES_A_PLACE = /(place|home|site|dest|store|source|body|grave|about|building|workshop|holder|target)(Id)?$/i;
/** The memory itself, and long lists with no place of their own in them. */
const NOT_READ = new Set(['beliefs', 'bykind', 'explored', 'relations', 'whereabouts', 'log', 'seen', 'told', 'asked', 'newsTold', 'newsHeld', 'look', 'cooldowns', 'failures', 'path']);
/** Of another household's, these are like any other. Its workshops may be open to them, so those stay. */
const PRIVATE = new Set(['cellar', 'chicken_cage', 'paddock', 'barn', 'food_rack']);
const likeOthers = (b: Belief): boolean => isHomeType(b.btype as never) || (!!b.hh && PRIVATE.has(b.btype ?? ''));

function named(p: Person): Set<number> {
  const out = new Set<number>();
  const read = (v: object, depth: number): void => {
    for (const k in v) {
      const x = (v as Record<string, unknown>)[k];
      if (typeof x === 'number') { if (p.beliefs[x] && NAMES_A_PLACE.test(k)) out.add(x); }
      else if (x && typeof x === 'object' && depth < 7 && !NOT_READ.has(k)) read(x, depth + 1);
    }
  };
  read(p, 0);
  for (const id in p.relations) {
    const r = p.relations[id];
    if (!r.kin && r.affinity < FRIEND) continue;
    const home = p.whereabouts[+id]?.room?.homeId; // the room they were seen in or told of
    if (home) out.add(home);
  }
  return out;
}

/** A felled tree or a worked-out rock does not come back; a bush does. */
const spent = (b: Belief): boolean => (b.kind === 'tree' || b.kind === 'rock') && b.amount <= 0;

/** Returns how many places were let go. */
export function settlePlaces(w: World, p: Person): number {
  let keep: Set<number> | null = null, gone = 0;
  const hh = p.hhId ? w.households.find((h) => h.id === p.hhId) : undefined;
  const home = hh?.homeId ? w.byId.get(hh.homeId) : undefined;
  const hx = home && 'x' in home ? home.x : p.x, hy = home && 'y' in home ? home.y : p.y;
  for (const kind of ORDINARY) {
    const ids = p.bykind[kind];
    if (!ids || ids.length <= KEEP_NEAREST + KEEP_LATEST) continue;
    keep ??= named(p);
    const all = ids.map((id) => p.beliefs[id]), far = new Map(all.map((b) => [b, hyp(b.x - hx, b.y - hy)]));
    const some = all.filter((b) => !spent(b));
    const near = some.slice().sort((a, b) => far.get(a)! - far.get(b)! || a.id - b.id);
    for (const b of near.slice(0, KEEP_NEAREST)) keep.add(b.id);
    for (const b of all.slice().sort((a, b) => b.learned - a.learned || a.id - b.id).slice(0, KEEP_LATEST)) keep.add(b.id);
    const parts = new Set<number>();
    const part = (b: Belief): number => Math.floor(b.y / COUNTRY) * 4096 + Math.floor(b.x / COUNTRY);
    for (const b of some) if (keep.has(b.id)) parts.add(part(b));
    for (const b of some.slice().sort((a, b) => b.learned - a.learned || a.id - b.id)) if (!parts.has(part(b))) { parts.add(part(b)); keep.add(b.id); }
    for (const b of all) {
      if (keep.has(b.id) || (p.hhId && b.hh === p.hhId) || (kind === 'building' && !likeOthers(b))) continue;
      delBelief(p, b.id);
      gone++;
    }
  }
  return gone;
}

/** What was only passed in the street is gone again in hours: over a whole day they pick up some 300 such sights. */
const EVERY = DAY / 4;
/** Each person on a tick of their own, so no one tick pays for everybody. */
export function placeMemoryTick(w: World, p: Person): void {
  if ((w.tick + p.id * 7) % EVERY !== 0 || !hasPlaceMemory(w)) return;
  if (p.activity?.kind === 'explore') return; // what an outing found is counted when it ends (act_misc.ts)
  settlePlaces(w, p);
}
