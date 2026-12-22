// Rules 342: describe the stock evidence already held in a Belief, without changing the rules-169 item proxy.
// One facet follows its contents through observation, retained interiors and conversation. There is no new stock history.
import { isSolidHome, ITEM_LABEL, WEIGHT } from './constants';
import { weightOf } from './economy';
import { hasOwnStores, isOwnBuilding } from './own_stores';
import { glancedItems, hasSeenStock } from './seen_stock';
import { textileGoods } from './textile_stock';
import { RULES_342_FROM, runsRulesVersion } from './rulesversion';
import type { Belief, Entity, ItemKind, Items, Person, World } from './types';

export interface StockObservation {
  mode: 'counted' | 'glance' | 'unrecorded';
  /** Original contents observation, which can be older than the enclosing building sight. */
  seen: number | null;
  learned: number | null;
  src: 'seen' | 'told' | 'unrecorded';
  from: number;
  origin?: number;
  hops?: number;
  full?: true;
  /** Capacity seen with the contents; absent when a legacy record did not retain it. */
  cap?: number;
}

/** A direct sight of an open container already has a witness and a date on
 * the belief. A home can be seen again without looking inside, so homes
 * and all reports keep the independent contents record. */
type Sight = Pick<StockObservation, 'mode' | 'full' | 'cap'> & { src: 'sight'; seen?: never };
export type StockMemory = StockObservation | Sight;
export interface StockKnowledge {
  status: 'unknown' | 'observed';
  scope: 'contents' | 'catch' | 'carcass-parts';
  mode: StockObservation['mode'];
  seen: number | null;
  learned: number | null;
  src: StockObservation['src'];
  from: number;
  origin?: number;
  hops?: number;
  stale: boolean | null;
  full?: true;
  /** A trap's remembered body reference is not evidence of present recoverable parts. Derived, never saved. */
  trap?: { bodyId: number | null; body?: StockKnowledge };
  quantities: { item: string; kind: 'counted' | 'present' | 'inferred'; count?: number; basis?: string }[];
  empty?: true;
  otherKindsAbsent?: true;
}

let enabled = true;
export const stockObservationOn = (): boolean => enabled;
export function setStockObservation(on: boolean): void { enabled = on; }
export const hasStockObservation = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_342_FROM);

const isStock = (b: Belief): boolean => b.kind === 'building' || b.kind === 'cart' || b.kind === 'pile';
const keys = (items: Items): ItemKind[] => (Object.keys(items) as ItemKind[]).filter(k => (items[k] ?? 0) > 0).sort();
const textiles = (w: World): Set<ItemKind> => new Set(textileGoods(w));

/** Called only at the existing direct-observation boundary, before a home's unseen interior is restored. */
export function recordStockObservation(w: World, p: Person, e: Entity, b: Belief): void {
  if (!hasStockObservation(w) || !isStock(b) || !b.items || (e.ent === 'pile' && (e.gear || e.carcass))) return;
  const exact = !hasSeenStock(w) || (e.ent === 'building' && hasOwnStores(w) && isOwnBuilding(p, e));
  const mode = exact ? 'counted' : 'glance';
  const facet: StockMemory = isSolidHome(b.btype)
    ? { mode, seen: w.tick, learned: w.tick, src: 'seen', from: 0, origin: p.id, hops: 0 }
    : { mode, src: 'sight' };
  if (e.ent === 'building' || e.ent === 'cart') {
    const cap = e.ent === 'building' ? e.store.cap : e.cap;
    if (cap > 0) {
      facet.cap = cap;
      if (weightOf(e.ent === 'building' ? e.store.items : e.load) + 1e-9 >= cap) facet.full = true;
    }
  }
  b.stockObservation = facet;
}

/** Historical inference is deliberately independent of the holder's CURRENT household and of live entities. */
function legacyEvidence(w: World, b: Belief): StockObservation {
  const interiorDateLost = w.settings.dynamics === 'rich' && runsRulesVersion(w, 184) && b.kind === 'building' && (b.btype === 'hut' || b.btype === 'house');
  const oldCounts = w.settings.dynamics !== 'rich' || !runsRulesVersion(w, 169);
  const clearGlance = !oldCounts && (b.kind === 'cart' || b.kind === 'pile' || (b.kind === 'building' && !b.hh && !interiorDateLost));
  const facet: StockObservation = {
    mode: oldCounts ? 'counted' : clearGlance ? 'glance' : 'unrecorded',
    seen: interiorDateLost ? null : b.seen,
    learned: interiorDateLost && b.src === 'seen' ? null : b.learned,
    src: interiorDateLost && b.src === 'seen' ? 'unrecorded' : b.src,
    from: b.src === 'told' ? b.from : 0,
  };
  if (!interiorDateLost) {
    if (b.origin !== undefined) facet.origin = b.origin;
    if (b.hops !== undefined) facet.hops = b.hops;
  }
  // In a clear rules-169 glance, only the full-container encoding can raise a non-textile above one.
  // Its original capacity was not saved, so this retains the sign without fabricating a per-kind count or weight.
  if (clearGlance && b.kind !== 'pile' && keys(b.items ?? {}).some(k => !textiles(w).has(k) && (b.items![k] ?? 0) > 1)) facet.full = true;
  return facet;
}

export function stockEvidence(w: World, b: Belief): StockObservation {
  const f = b.stockObservation;
  if (!f) return legacyEvidence(w, b);
  if (f.src !== 'sight') return f;
  // A traveller can arrive with an older sight. The contents were learned
  // when seen, even when the enclosing belief was added at arrival.
  return { ...f, src: 'seen', seen: b.seen, learned: b.seen, from: b.from, origin: b.origin, hops: b.hops };
}

/** World generation dates the initial sight after observing each place. */
export function dateInitialStock(b: Belief): void {
  const f = b.stockObservation;
  if (f?.src === 'seen') f.seen = f.learned = b.seen;
}

/** The timestamp and identity on a shared sight are part of its meaning. */
export function stockFingerprint(w: World, b: Belief): string {
  return JSON.stringify([stockEvidence(w, b), b.items]);
}

/** The same report can refresh the exterior without refreshing the stock inside.
 * Only the speaker's record supplies a capacity for coarsening a household count. */
export function tellStockObservation(w: World, speaker: Person, listener: Person, b: Belief, copy: Belief): void {
  const old = listener.beliefs[b.id];
  if (isSolidHome(b.btype) && old?.items && (!b.items || old.stockObservation?.seen != null
      && old.stockObservation.seen >= (b.stockObservation?.seen ?? -Infinity))) {
    copy.items = { ...old.items };
    if (old.stockObservation) copy.stockObservation = { ...old.stockObservation }; else delete copy.stockObservation;
    if (old.tools) copy.tools = [...old.tools]; else delete copy.tools;
    if (old.textileStock) copy.textileStock = structuredClone(old.textileStock); else delete copy.textileStock;
    if (old.gearStock) copy.gearStock = structuredClone(old.gearStock); else delete copy.gearStock;
    return;
  }
  if (b.items) copy.items = { ...b.items }; else delete copy.items;
  if (!isStock(b) || !b.items || b.gear || b.carcassParts) { delete copy.stockObservation; return; }
  const before = stockEvidence(w, b);
  const facet: StockObservation = { ...before, src: 'told', from: speaker.id, learned: w.tick };
  if (before.origin !== undefined) facet.origin = before.origin;
  if (before.hops !== undefined) facet.hops = before.hops + 1;
  else if (before.src === 'seen') facet.hops = 1;
  if (hasOwnStores(w) && hasSeenStock(w) && b.kind === 'building' && !!b.hh && b.hh !== listener.hhId) {
    copy.items = glancedItems(w, b.items, facet.cap ?? Infinity);
    if (facet.mode === 'counted') facet.mode = 'glance';
  }
  copy.stockObservation = facet;
}

/** Defensible lower bounds for a remembered load. A fullness proxy never becomes a per-kind cargo manifest. */
export function knownStockMinimum(w: World, b: Belief): { items: Items; minimumWeight: number; appearedFull: boolean } {
  const facet = stockEvidence(w, b), exactTextiles = textiles(w), items: Items = {};
  for (const k of keys(b.items ?? {})) items[k] = facet.mode === 'counted' || exactTextiles.has(k) ? b.items![k] : 1;
  const minimumWeight = Math.max(weightOf(items), facet.full && facet.cap !== undefined ? facet.cap : 0);
  return { items, minimumWeight, appearedFull: !!facet.full };
}

/** Pure actor-local view. It never reads the world index, present stock, current ownership or an unseen building. */
export function stockKnowledge(w: World, p: Person, b: Belief): StockKnowledge | undefined {
  if (!isStock(b)) return undefined;
  let facet = stockEvidence(w, b);
  const scope: StockKnowledge['scope'] = b.gear ? 'catch' : b.carcassParts ? 'carcass-parts' : 'contents';
  if (scope !== 'contents') facet = { mode: 'counted', seen: b.seen, learned: b.learned, src: b.src, from: b.from, ...(b.origin !== undefined ? { origin: b.origin } : {}), ...(b.hops !== undefined ? { hops: b.hops } : {}) };
  const out: StockKnowledge = {
    status: b.items || scope !== 'contents' ? 'observed' : 'unknown',
    scope, mode: facet.mode, seen: facet.seen, learned: facet.learned, src: facet.src, from: facet.from,
    ...(facet.origin !== undefined ? { origin: facet.origin } : {}), ...(facet.hops !== undefined ? { hops: facet.hops } : {}),
    stale: facet.seen === null ? null : w.tick - facet.seen > 1800, quantities: [],
  };
  if (out.status === 'unknown') {
    out.mode = 'unrecorded'; out.seen = null; out.learned = null; out.src = 'unrecorded'; out.from = 0; out.stale = null;
    delete out.origin; delete out.hops;
    return out;
  }
  if (scope === 'catch') {
    if (b.gear!.kind === 'trap') {
      const id = b.gear!.bodyId, bodyId = typeof id === 'number' && id > 0 ? id : null;
      out.mode = id === undefined ? 'unrecorded' : 'glance';
      out.trap = { bodyId };
      if (id === null || id === 0) out.empty = true;
      const body = bodyId ? p.beliefs[bodyId] : undefined;
      // Only an independently observed body supplies parts, with its own timestamp and source. Never follow a live entity.
      if (body?.kind === 'pile' && body.carcassParts && !body.gear) out.trap.body = stockKnowledge(w, p, body);
      return out;
    }
    out.quantities = [{ item: 'fish', kind: 'counted', count: b.gear!.catch, basis: 'observed catch' }];
    if (b.gear!.catch === 0) out.empty = true;
    return out;
  }
  if (scope === 'carcass-parts') {
    out.quantities = Object.keys(b.carcassParts!).sort().map(item => ({ item, kind: 'counted' as const, count: b.carcassParts![item as keyof typeof b.carcassParts]!, basis: 'parts still inside the carcass; not withdrawable goods' }));
    if (!out.quantities.some(q => (q.count ?? 0) > 0)) out.empty = true;
    return out;
  }
  const present = keys(b.items!), exactTextiles = textiles(w);
  if (facet.full) out.full = true;
  for (const item of present) {
    if (facet.mode === 'counted' || exactTextiles.has(item)) out.quantities.push({ item, kind: 'counted', count: b.items![item], ...(facet.mode !== 'counted' ? { basis: 'counted textile exception' } : {}) });
    else if (facet.full && facet.cap !== undefined && present.length === 1) out.quantities.push({ item, kind: 'inferred', count: Math.ceil((facet.cap - 1e-9) / WEIGHT[item]), basis: 'Fullness gives a minimum. This is not a count.' });
    else out.quantities.push({ item, kind: 'present' });
  }
  // Workplaces already expose precise inputs and completed output through their dated facility record.
  // A batch's prospective yields are not existing stock and are never included.
  if (b.ops) for (const item of [...new Set([...keys(b.ops.inputs), ...keys(b.ops.output)])].sort()) {
    const count = (b.ops.inputs[item] ?? 0) + (b.ops.output[item] ?? 0);
    const q: StockKnowledge['quantities'][number] = { item, kind: 'counted', count, basis: 'observed workplace input/output record' };
    const idx = out.quantities.findIndex(v => v.item === item);
    if (idx < 0) out.quantities.push(q); else out.quantities[idx] = q;
  }
  out.quantities.sort((a, z) => a.item.localeCompare(z.item));
  if (!out.quantities.length) out.empty = true;
  out.otherKindsAbsent = true;
  return out;
}

/** Shared wording for the restricted packet and the existing viewer knowledge list. */
export function stockKnowledgeText(view: StockKnowledge, nameOf: (id: number) => string, age: (tick: number) => string): string {
  const subject = view.scope === 'catch' ? 'Catch' : view.scope === 'carcass-parts' ? 'Carcass parts' : 'Contents';
  if (view.status === 'unknown') return subject + ' unknown. No contents observation is recorded.';
  const label = (item: string): string => ITEM_LABEL[item as ItemKind] ?? item.replaceAll('_', ' ');
  const quantities = view.quantities.map(q => q.kind === 'present' ? label(q.item) + ' was present (quantity unknown)' : q.kind === 'inferred' ? label(q.item) + ' at least ' + q.count + ' (inferred from fullness)' : label(q.item) + ' ' + q.count + ' (counted' + (q.basis?.includes('workplace') ? ' workplace stock' : '') + ')');
  const trapText = view.trap?.bodyId ? 'The trap had a recorded catch (#' + view.trap.bodyId + '). What remains now is uncertain.'
    : view.empty ? 'No caught body was recorded at that observation.' : 'Trap catch was not recorded. Contents are unknown.';
  const text = [view.trap ? trapText : (view.empty ? subject + ' appeared empty' : quantities.join('. ')) + '.'];
  if (view.scope === 'carcass-parts') text.push('These parts remain in the carcass and are not withdrawable goods.');
  if (view.full) text.push('The container appeared full.');
  text.push(view.seen === null ? (view.trap ? 'Trap observation date was not recorded.' : 'Contents observation date was not recorded.') : (view.trap ? 'Trap observed ' : 'Contents observed ') + age(view.seen) + '.');
  if (view.src === 'told') text.push('Told by ' + nameOf(view.from) + (view.learned === null ? '' : ' ' + age(view.learned)) + ((view.hops ?? 1) > 1 ? ' (' + view.hops + ' mouths)' : '') + '.');
  else if (view.src === 'seen') text.push('Seen first-hand.');
  else text.push('Original source was not recorded.');
  if (view.mode === 'unrecorded') text.push('Original counting precision was not recorded.');
  if (view.stale) text.push('This contents observation may be out of date.');
  if (view.trap?.body) text.push('Separate remembered body. ' + stockKnowledgeText(view.trap.body, nameOf, age));
  else if (view.trap?.bodyId) text.push('Remaining parts are unknown.');
  return text.join(' ');
}

/** Present facets are validated, never silently repaired. Older saves with no facet retain their old contract. */
export function validateStockObservations(w: World): void {
  const allowed = new Set(['mode', 'seen', 'learned', 'src', 'from', 'origin', 'hops', 'full', 'cap']);
  const tick = (n: unknown): boolean => Number.isSafeInteger(n) && (n as number) <= w.tick;
  for (const p of w.persons) for (const b of Object.values(p.beliefs)) {
    const record = b.stockObservation;
    if (record === undefined) continue;
    const bad = (reason: string): never => { throw new Error('Invalid stock observation for person ' + p.id + ', belief ' + b.id + ': ' + reason); };
    if (w.settings.dynamics !== 'rich' || !runsRulesVersion(w, RULES_342_FROM)) bad('unsupported rules');
    if (!record || typeof record !== 'object' || Array.isArray(record) || !isStock(b) || !b.items || b.gear || b.carcassParts) bad('wrong belief');
    if (record.src === 'sight') {
      if (b.src !== 'seen' || isSolidHome(b.btype) || record.mode === 'unrecorded') bad('invalid firsthand source');
      if (Object.keys(record).some(k => !['src','mode','cap','full'].includes(k))) bad('invalid sight');
    } else if (Object.keys(record).some(k => !allowed.has(k))) bad('unknown field');
    const f = stockEvidence(w, b);
    if (!['counted', 'glance', 'unrecorded'].includes(f.mode) || !['seen', 'told', 'unrecorded'].includes(f.src)) bad('invalid evidence kind');
    if ((f.seen !== null && !tick(f.seen)) || (f.learned !== null && !tick(f.learned))) bad('invalid date');
    if (f.mode !== 'unrecorded' && f.seen === null) bad('missing capture date');
    if (f.seen !== null && f.learned !== null && f.seen > f.learned) bad('capture after learning');
    if (!Number.isSafeInteger(f.from) || f.from < 0) bad('invalid teller');
    if (f.origin !== undefined && (!Number.isSafeInteger(f.origin) || f.origin <= 0)) bad('invalid origin');
    if (f.hops !== undefined && (!Number.isSafeInteger(f.hops) || f.hops < 0)) bad('invalid relay count');
    if (f.src === 'seen' && (f.from !== 0 || f.origin !== p.id || f.hops !== 0 || f.seen === null || f.learned !== f.seen)) bad('invalid firsthand source');
    if (f.src === 'told' && (f.from <= 0 || f.learned === null || (f.hops !== undefined && f.hops < 1))) bad('invalid telling');
    if (f.src === 'unrecorded' && f.from !== 0) bad('invalid unknown source');
    if (f.full !== undefined && (f.full !== true || b.kind === 'pile' || !keys(b.items!).length)) bad('invalid full sign');
    if (f.cap !== undefined && (!Number.isFinite(f.cap) || f.cap <= 0 || b.kind === 'pile')) bad('invalid capacity');
    for (const [kind, n] of Object.entries(b.items!)) if (!Object.hasOwn(WEIGHT, kind) || !Number.isSafeInteger(n) || n < 0) bad('invalid remembered items');
  }
}
