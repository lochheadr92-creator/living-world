// What people of a saved world remember, sorted by a trial rule: how much would have to stay as a record of one thing, and how much could
// be kept as "there are trees over there" or let go. Reads only. Work list item R8 (25 December 2026); the rule was written before the count.
//   npx vite-node scripts/memory_census.ts -- --load <save> [--out file.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { deserializeWorld } from '../src/app/save';
import { DAY, isHomeType } from '../src/sim/constants';
import type { Belief, Person } from '../src/sim/types';
import { argsOf } from './world_args';

const { opt } = argsOf(process.argv);
const path = opt('load', '');
if (!path) throw new Error('--load <save>');
const w = deserializeWorld(readFileSync(path, 'utf8'));

/** ordinary places, of which one is much like another */
const PLACES = new Set(['tree', 'rock', 'berry_bush', 'fruit_tree', 'wild_grain', 'hay_meadow', 'fish_spot', 'clay_pit', 'ore_vein', 'outcrop', 'plot', 'pile', 'building', 'site', 'cart', 'grave']);
const SKIP = new Set(['beliefs', 'bykind', 'explored', 'relations', 'whereabouts', 'log', 'seen', 'told', 'asked', 'newsTold', 'newsHeld', 'look', 'cooldowns']);

/** every number the rest of the person's own state holds: what they are doing, mean to do, have failed at, promised or lived through */
function pointedAt(p: Person): Set<number> {
  const out = new Set<number>();
  const walk = (v: unknown, depth: number): void => {
    if (typeof v === 'number') { if (Number.isSafeInteger(v) && v > 0) out.add(v); return; }
    if (!v || typeof v !== 'object' || depth > 7) return;
    for (const [k, x] of Object.entries(v)) {
      if (/tick|seen|since|until|^at$|learned|deadline|made|expires|ended|resolved/i.test(k) && typeof x === 'number') continue;
      if (/^\d+$/.test(k) && !Array.isArray(v)) out.add(Number(k)); // records keyed by the thing itself, such as failures
      walk(x, depth + 1);
    }
  };
  for (const [k, v] of Object.entries(p)) if (!SKIP.has(k)) walk(v, 0);
  return out;
}

type Tally = Record<string, number>;
const add = (t: Tally, k: string, n = 1): void => { t[k] = (t[k] ?? 0) + n; };
const kinds: Tally = {}, bytes: Tally = {}, kept: Tally = {}, why: Tally = {}, age: Tally = {}, goneByKind: Tally = {}, keptNear: Tally = {};
const perPerson: number[] = [], perKept: number[] = [], perFunctional: number[] = [];
let total = 0, gone = 0, totalBytes = 0, keptBytes = 0;
const ageOf = (b: Belief): string => { const d = (w.tick - b.seen) / DAY; return d < 1 ? 'a under 1 day' : d < 3 ? 'b 1 to 3' : d < 12 ? 'c 3 to 12' : d < 48 ? 'd 12 to 48' : 'e over 48'; };

for (const p of w.persons) {
  if (!p.alive) continue;
  const all = Object.values(p.beliefs), refs = pointedAt(p);
  const reason = (b: Belief): string => !PLACES.has(b.kind) ? 'not a place' : p.hhId && b.hh === p.hhId ? 'own household' : refs.has(b.id) ? 'pointed at'
    : b.src === 'told' && (p.relations[b.from]?.trust ?? 0) >= 20 ? 'told by somebody trusted' : b.kind === 'building' && !isHomeType(b.btype as never) ? 'shared building' : '';
  // what choosing needs: of each kind, the twelve nearest home and the twelve seen last
  const home = p.hhId ? w.households.find((h) => h.id === p.hhId) : undefined, hb = home?.homeId ? w.byId.get(home.homeId) : undefined;
  const hx = hb && 'x' in hb ? hb.x : p.x, hy = hb && 'y' in hb ? hb.y : p.y;
  const usable = new Set<number>();
  for (const k of new Set(all.map((b) => b.kind))) {
    const of = all.filter((b) => b.kind === k);
    for (const b of of.slice().sort((a, c) => Math.hypot(a.x - hx, a.y - hy) - Math.hypot(c.x - hx, c.y - hy)).slice(0, 12)) usable.add(b.id);
    for (const b of of.sort((a, c) => c.seen - a.seen).slice(0, 12)) usable.add(b.id);
  }
  let k = 0, f = 0;
  for (const b of all) {
    const size = JSON.stringify(b).length, r = reason(b);
    total++; totalBytes += size; add(kinds, b.kind); add(bytes, b.kind, size); add(age, ageOf(b));
    if (PLACES.has(b.kind) && !w.byId.has(b.id)) { gone++; add(goneByKind, b.kind); }
    if (r) { k++; keptBytes += size; add(kept, b.kind); add(why, r); }
    if (r || usable.has(b.id)) { f++; add(keptNear, b.kind); }
  }
  perPerson.push(all.length); perKept.push(k); perFunctional.push(f);
}
const q = (a: number[], at: number): number => a.sort((x, y) => x - y)[Math.floor(at * (a.length - 1))];
const pc = (n: number, d = total): number => +(100 * n / d).toFixed(1);
const row = {
  save: path.replace(/^.*[\\/]/, ''), day: w.tick / DAY, people: perPerson.length, records: total, aPerson: { median: q(perPerson, .5), max: q(perPerson, 1) },
  stayPercent: pc(perKept.reduce((a, b) => a + b, 0)), stayBytesPercent: pc(keptBytes, totalBytes), stayMedian: q(perKept, .5),
  withNearestAndLatest: { percent: pc(perFunctional.reduce((a, b) => a + b, 0)), median: q(perFunctional, .5), max: q(perFunctional, 1) },
  gonePercent: pc(gone), goneByKind, age: Object.fromEntries(Object.entries(age).sort().map(([a, n]) => [a, pc(n)])), kinds, kept, keptNear, why,
  things: { trees: w.sources.filter((s) => s.type === 'tree').length, plots: w.plots.length, piles: w.piles.length, buildings: w.buildings.length },
};
if (opt('out', '')) writeFileSync(opt('out', ''), JSON.stringify(row, null, 1));
console.log(JSON.stringify(row));
