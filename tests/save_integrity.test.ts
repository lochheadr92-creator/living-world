// Load-time integrity (src/app/save_integrity.ts): impossible counts are refused, a cart link to nothing is cleared and
// recorded, disputed cart links are refused, and a consistent save loads exactly as before. Every world here is STAGED.
import { deepHash } from './helpers/golden';
import { describe, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { loadRepairsOf } from '../src/app/save_integrity';
import { hitch, newCart } from '../src/sim/carts';
import { makeSource } from '../src/sim/sources';
import type { Cart, Person, World } from '../src/sim/types';
import { hashWorld, stepWorld } from '../src/sim/world';
import { addPerson, done, stage } from './helpers/kit';

interface Rig { w: World; a: Person; b: Person; cart: Cart }

function rig(hitched = true): Rig {
  const s = stage('save-integrity');
  const a = addPerson(s, 'Ann', 10, 10);
  const b = addPerson(s, 'Ben', 14, 10);
  const cart = newCart(s.w, 11, 10, 0);
  if (hitched) expect(hitch(s.w, a, cart)).toBe(true);
  return { w: done(s), a, b, cart };
}

const roundTrip = (w: World) => deserializeWorld(serializeWorld(w));

describe('a consistent save', () => {
  it('loads with no repair and serialises to the same text', () => {
    const { w } = rig();
    const raw = serializeWorld(w);
    const back = deserializeWorld(raw);
    expect(loadRepairsOf(back)).toHaveLength(0);
    expect(serializeWorld(back)).toBe(raw);
  });

  it('accepts a fractional count: the rules never promised whole numbers', () => {
    const { w, cart } = rig();
    cart.load.wood = 1.5;
    expect(() => roundTrip(w)).not.toThrow();
  });
});

describe('impossible counts are refused', () => {
  const bad: [string, (r: Rig) => void, RegExp][] = [
    ['a negative count in a pack', (r) => { r.a.inv.wood = -1; }, /impossible count of wood/],
    ['a count that is not finite (saved as null)', (r) => { r.a.inv.wood = Infinity; }, /impossible count of wood/],
    ['a count that is a string', (r) => { (r.a.inv as Record<string, unknown>).wood = '3'; }, /impossible count of wood/],
    ['an unknown item name', (r) => { (r.a.inv as Record<string, unknown>).unobtainium = 2; }, /unknown item "unobtainium"/],
    ['a pack that is a list', (r) => { (r.a as unknown as Record<string, unknown>).inv = [1, 2]; }, /not a set of counts/],
    ['a negative cart load', (r) => { r.cart.load.stone = -0.5; }, /impossible count of stone/],
    ['a negative ledger total', (r) => { r.w.ledger.created.wood = -3; }, /impossible count of wood/],
    ['a negative source amount', (r) => { makeSource(r.w, 'tree', 28, 28, 20).amount = -1; }, /impossible amount/],
  ];
  for (const [name, tamper, why] of bad) {
    it(name, () => {
      const r = rig();
      tamper(r);
      expect(() => roundTrip(r.w)).toThrow(why);
    });
  }

  it('refuses rather than repairs: the original text is not altered', () => {
    const r = rig();
    r.a.inv.wood = -1;
    const raw = serializeWorld(r.w);
    const copy = String(raw);
    expect(() => deserializeWorld(raw)).toThrow();
    expect(raw).toBe(copy);
  });
});

describe('cart links', () => {
  it('clears a person link to a cart that is not in the world, and records it', () => {
    const r = rig();
    r.a.cartId = 99999 as number;
    r.w.nextId = Math.max(r.w.nextId, 100000);
    r.cart.puller = 0;
    const back = roundTrip(r.w);
    const ann = back.persons.find((p) => p.name === 'Ann')!;
    expect(ann.cartId).toBe(0);
    const log = loadRepairsOf(back);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ kind: 'cart-link-cleared', person: ann.id });
  });

  it('clears a cart whose puller is gone, and the result equals the world saved without that claim', () => {
    const r = rig(false);
    r.cart.puller = 88888;
    r.w.nextId = Math.max(r.w.nextId, 100000);
    const repaired = roundTrip(r.w);
    expect(loadRepairsOf(repaired)).toHaveLength(1);
    r.cart.puller = 0;
    const clean = roundTrip(r.w);
    expect(serializeWorld(repaired)).toBe(serializeWorld(clean));
    for (let i = 0; i < 40; i++) {
      stepWorld(repaired);
      stepWorld(clean);
    }
    expect(deepHash(repaired)).toBe(deepHash(clean));
  });

  it('clears a cart claimed by someone who is not pulling it (what the next tick would do)', () => {
    const r = rig(false);
    r.cart.puller = r.b.id;
    const back = roundTrip(r.w);
    expect(back.carts[0].puller).toBe(0);
    expect(loadRepairsOf(back)).toHaveLength(1);
  });

  it('clears the link of someone who is dead, on both sides', () => {
    const r = rig();
    r.a.alive = false;
    const back = roundTrip(r.w);
    expect(back.persons.find((p) => p.name === 'Ann')!.cartId).toBe(0);
    expect(back.carts[0].puller).toBe(0);
    expect(loadRepairsOf(back).length).toBeGreaterThan(0);
  });

  it('refuses a person pulling a cart that records no puller', () => {
    const r = rig();
    r.cart.puller = 0;
    expect(() => roundTrip(r.w)).toThrow(/records no puller/);
  });

  it('refuses two people recorded as pulling one cart', () => {
    const r = rig();
    r.b.cartId = r.cart.id;
    expect(() => roundTrip(r.w)).toThrow(/two people/);
  });

  it('refuses a link that names something that is not a cart', () => {
    const r = rig(false);
    r.b.cartId = r.a.id;
    expect(() => roundTrip(r.w)).toThrow(/not a handcart/);
  });

  it('repairs the same way every time: two loads continue identically', () => {
    const r = rig();
    r.a.cartId = 77777 as number;
    r.w.nextId = Math.max(r.w.nextId, 100000);
    r.cart.puller = 0;
    const raw = serializeWorld(r.w);
    const one = deserializeWorld(raw);
    const two = deserializeWorld(raw);
    for (let i = 0; i < 60; i++) {
      stepWorld(one);
      stepWorld(two);
    }
    expect(deepHash(one)).toBe(deepHash(two));
  });
});
