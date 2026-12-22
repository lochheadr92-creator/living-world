// Rules 357. Only the two canonical direct stock records have a shorter wire
// form. Leave relays, legacy evidence and irregular records intact for the
// normal validator. A save cannot look up the present contents of a store.
import { hasStockCost, supportsCompactStock } from '../sim/stock_cost';
import { isSolidHome } from '../sim/constants';
import type { StockMemory } from '../sim/stock_observation';
import type { Belief, World } from '../sim/types';

type Flag = 0 | 1;
type Direct = [counted: Flag, capacity: number | null, full: Flag];
type Interior = [...Direct, seen: number, witness: number];

function compact(f: StockMemory): Direct | Interior | undefined {
  if (!f || (f.src !== 'sight' && f.src !== 'seen') || (f.mode !== 'counted' && f.mode !== 'glance')) return;
  if (f.cap !== undefined && (!Number.isFinite(f.cap) || f.cap <= 0)) return;
  if (f.full !== undefined && f.full !== true) return;
  const keys = f.src === 'sight' ? ['mode', 'src'] : ['mode', 'seen', 'learned', 'src', 'from', 'origin', 'hops'];
  if (f.cap !== undefined) keys.push('cap');
  if (f.full) keys.push('full');
  const fields = Object.keys(f);
  if (fields.length !== keys.length || fields.some((field, i) => field !== keys[i])) return;
  const direct: Direct = [f.mode === 'counted' ? 1 : 0, f.cap ?? null, f.full ? 1 : 0];
  if (f.src === 'sight') return direct;
  if (f.from !== 0 || f.hops !== 0 || f.seen === null || f.seen !== f.learned || f.origin === undefined) return;
  return [...direct, f.seen, f.origin];
}

function invalid(): never { throw new Error('Invalid compact stock observation'); }

function expand(row: unknown): StockMemory {
  if (!Array.isArray(row) || (row.length !== 3 && row.length !== 5)) return invalid();
  const [counted, cap, full, seen, origin] = row;
  if ((counted !== 0 && counted !== 1) || (full !== 0 && full !== 1)
      || (cap !== null && (!Number.isFinite(cap) || cap <= 0))) return invalid();
  if (row.length === 5 && (!Number.isSafeInteger(seen) || !Number.isSafeInteger(origin) || origin <= 0)) return invalid();
  const mode = counted ? 'counted' : 'glance';
  const f: StockMemory = row.length === 3 ? { mode, src: 'sight' }
    : { mode, seen, learned: seen, src: 'seen', from: 0, origin, hops: 0 };
  if (cap !== null) f.cap = cap;
  if (full) f.full = true;
  return f;
}

// Keep the key in the same position in row saves and in the shape dictionary
// used by column saves. The live belief and its nested objects stay untouched.
function replaceField(b: Belief, field: string, name: string, value: unknown): Belief {
  return Object.fromEntries(Object.entries(b).map(pair => pair[0] === field ? [name, value] : pair)) as Belief;
}

export function peopleForSave(w: World): World['persons'] {
  if (!hasStockCost(w)) return w.persons;
  return w.persons.map(p => {
    let beliefs: typeof p.beliefs | undefined;
    for (const key in p.beliefs) {
      const b = p.beliefs[key];
      if (Object.hasOwn(b, '__so')) return invalid();
      if (!b.stockObservation) continue;
      if (b.stockObservation.src === 'seen' && (b.kind !== 'building' || !isSolidHome(b.btype))) continue;
      const row = compact(b.stockObservation);
      if (!row) continue;
      beliefs ??= { ...p.beliefs };
      beliefs[key] = replaceField(b, 'stockObservation', '__so', row);
    }
    return beliefs ? { ...p, beliefs } : p;
  });
}

/** Decode before validating dates, witnesses, items and source against the
 * loaded world. The removal switch controls writing, never readability. */
export function restoreStockRecords(w: World): void {
  for (const p of w.persons) for (const key in p.beliefs) {
    const b = p.beliefs[key];
    if (!b || typeof b !== 'object' || !('__so' in b)) continue;
    if (!supportsCompactStock(w) || Object.hasOwn(b, 'stockObservation')) return invalid();
    const record = expand(b.__so);
    if (record.src === 'seen' && (b.kind !== 'building' || !isSolidHome(b.btype))) return invalid();
    p.beliefs[key] = replaceField(b, '__so', 'stockObservation', record);
  }
}
