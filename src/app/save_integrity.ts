// Load-time integrity of resource quantities and handcart links (save repair, no rules version, no format change).
//
// Two checks, both about data a save can carry that no running world produces:
//  1. validateQuantities: every count in an item container is a finite number of at least 0, under a known item name. A bad count is
//     refused, never repaired: a repair would invent or erase goods and break the conservation totals. Fractions are NOT refused:
//     the rules never promised whole numbers (a source's amount and a sheep's wool are fractional), so only the impossible is rejected.
//  2. reconcileCarts: a link to a cart that is not in the world is cleared and recorded. A link that two parties dispute is refused.
// A world whose links are already consistent passes through unchanged, so a clean save loads exactly as before.
import { WEIGHT } from '../sim/constants';
import type { Cart, Person, World } from '../sim/types';

export interface LoadRepair {
  kind: 'cart-link-cleared';
  cart: number;
  person: number;
  detail: string;
}

const repairLog = new WeakMap<object, LoadRepair[]>();

/** What loading this world changed to make it consistent. Empty when nothing was wrong. The stored save is never touched by a load. */
export function loadRepairsOf(w: World): readonly LoadRepair[] {
  return repairLog.get(w) ?? [];
}

function note(w: World, r: LoadRepair): void {
  const list = repairLog.get(w);
  if (list) list.push(r);
  else repairLog.set(w, [r]);
}

function checkItems(where: string, items: unknown): void {
  if (items === undefined || items === null) return;
  if (typeof items !== 'object' || Array.isArray(items)) throw new Error(`invalid save: ${where} is not a set of counts`);
  for (const [k, v] of Object.entries(items as Record<string, unknown>)) {
    if (!Object.hasOwn(WEIGHT, k)) throw new Error(`invalid save: ${where} holds an unknown item "${k}"`);
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Error(`invalid save: ${where} holds an impossible count of ${k}`);
  }
}

function checkAmount(where: string, v: unknown): void {
  if (v === undefined) return;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Error(`invalid save: ${where} holds an impossible amount`);
}

export function validateQuantities(w: World): void {
  for (const p of w.persons) checkItems('a pack', p.inv);
  for (const b of w.buildings ?? []) {
    checkItems('a store', b.store?.items);
    checkItems('a workshop job', b.ops?.job?.held);
  }
  for (const s of w.sites ?? []) {
    checkItems('a site requirement', s.required);
    checkItems('a site delivery', s.delivered);
    checkItems('a site tally', s.used);
  }
  for (const pile of w.piles ?? []) {
    checkItems('a pile', pile.items);
    checkItems('a carcass', pile.carcass?.remaining);
  }
  for (const c of w.carts ?? []) checkItems('a cart load', c.load);
  for (const m of w.meals ?? []) checkItems('a meal table', m.table);
  const ledger = w.ledger;
  if (ledger) for (const part of ['initial', 'created', 'consumed', 'spoiled'] as const) checkItems(`the ${part} ledger`, ledger[part]);
  for (const s of w.sources ?? []) checkAmount('a source', s.amount);
  for (const pl of w.plots ?? []) {
    checkAmount('a plot', pl.stock);
    checkAmount('a plot', pl.seedStock);
  }
  for (const b of w.waterBodies ?? []) checkAmount('a water body', b.amount);
  for (const g of Object.values(w.groundwater ?? {})) checkAmount('groundwater', g.amount);
}

/**
 * After byId exists. The pairing is person.cartId <-> cart.puller, set and cleared together by hitch and unhitch.
 *  - Refused (two accounts of one cart, or a pointer at something that is not a cart): a person pulls a cart that has no puller,
 *    or that another person pulls; a person's link names an id that is something other than a cart.
 *  - Cleared and recorded (only one side exists, which is what the running world does on its next tick anyway): a person's link
 *    to a cart that is gone; a cart whose puller is gone, dead, not a person, or holds nothing / another cart; a dead person's link.
 * The cart itself, its load and position are never touched, so the goods stay where they were.
 */
export function reconcileCarts(w: World): void {
  const carts = new Map<number, Cart>();
  for (const c of w.carts) carts.set(c.id, c);
  const clear = (c: Cart | null, p: Person | null, detail: string): void => {
    note(w, { kind: 'cart-link-cleared', cart: c?.id ?? p?.cartId ?? 0, person: p?.id ?? c?.puller ?? 0, detail });
    if (c) c.puller = 0;
    if (p) p.cartId = 0;
  };
  for (const p of w.persons) {
    if (!p.cartId) {
      if (p.cartId !== 0) throw new Error('invalid save: a handcart link is not an id');
      continue;
    }
    if (!Number.isSafeInteger(p.cartId) || p.cartId < 0) throw new Error('invalid save: a handcart link is not an id');
    const c = carts.get(p.cartId);
    if (!c) {
      if (w.byId.has(p.cartId)) throw new Error('invalid save: a person pulls something that is not a handcart');
      clear(null, p, `${p.name} was pulling cart ${p.cartId}, which is not in the world`);
      continue;
    }
    if (!p.alive) {
      clear(c.puller === p.id ? c : null, p, `${p.name} is dead and was still recorded as pulling cart ${c.id}`);
      continue;
    }
    if (c.puller === 0) throw new Error('invalid save: a person pulls a handcart that records no puller');
    if (c.puller !== p.id) throw new Error('invalid save: two people are recorded as pulling one handcart');
  }
  for (const c of w.carts) {
    if (!c.puller) continue;
    const e = w.byId.get(c.puller);
    if (!e || e.ent !== 'person') {
      clear(c, null, `cart ${c.id} named ${c.puller} as its puller, who is not a person in the world`);
      continue;
    }
    if (!e.alive || e.cartId !== c.id) {
      clear(c, null, `cart ${c.id} named ${e.name} as its puller, but ${e.name} ${e.alive ? 'was not pulling it' : 'is dead'}`);
    }
  }
}
