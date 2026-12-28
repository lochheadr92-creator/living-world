import { deepHash } from './helpers/golden';
import { afterEach, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { delBelief, observe } from '../src/sim/knowledge';
import { tellBelief } from '../src/sim/news';
import { perceive } from '../src/sim/perception';
import { currentWorldSettings } from '../src/sim/profiles';
import { hasStockCost, setStockCost, stockCostOn } from '../src/sim/stock_cost';
import { stockKnowledge } from '../src/sim/stock_observation';
import { mintTool } from '../src/sim/tools';
import type { Items } from '../src/sim/types';
import { hashWorld, stepWorld } from '../src/sim/world';
import { stockFixture } from './helpers/stock_knowledge';

afterEach(() => setStockCost(true));
const remove = () => parseIntervention('rich-no-357').install!()!;

it('reads a visible load in its original order without probing every absent good', () => {
  const { w, p, teller } = stockFixture(357);
  // Reversed insertion order, a single fish, a zero and two kinds with no visible sign.
  const items: Items = { bedding: 2, egg: 3, charcoal: 0, trap: 2, net: 1, wood: 4, fish: 1, berries: 2 };
  const reads = new Set<string>();
  teller.inv = new Proxy(items, { get: (target, key) => {
    if (typeof key === 'string') reads.add(key);
    return Reflect.get(target, key);
  } });
  const sight = () => {
    perceive(w, p);
    return p.seen.find(s => s.id === teller.id)!;
  };
  const first = sight();
  expect(first.carrying).toEqual(['berries', 'fish', 'wood', 'egg', 'bedding']);
  expect(first.plenty).toEqual(['berries', 'wood', 'egg', 'bedding']);
  expect(reads.has('iron')).toBe(false);
  const restore = remove();
  expect(sight()).toEqual(first);
  expect(reads.has('iron')).toBe(true);
  restore();
  // A later sight in the same tick must reflect the transfer, even if someone else saw the earlier load.
  items.wood = 1;
  delete items.berries;
  p.inv.wood = (p.inv.wood ?? 0) + 3;
  p.inv.berries = (p.inv.berries ?? 0) + 2;
  expect(sight()).toMatchObject({ carrying: ['fish', 'wood', 'egg', 'bedding'], plenty: ['egg', 'bedding'] });
  expect(first.plenty).toEqual(['berries', 'wood', 'egg', 'bedding']);
});

it('preserves empty, hidden-only and single visible loads without fabricating an armful', () => {
  const { w, p, teller } = stockFixture(357);
  for (const goods of [{}, { net: 2, trap: 1 }, { wood: 1 }, { cheese: 1, grain: 1, meat: 1 }]) {
    teller.inv = goods;
    perceive(w, p);
    const first = p.seen.find(s => s.id === teller.id)!;
    expect(first).toBeDefined();
    expect(first).not.toHaveProperty('plenty');
    const restore = remove();
    perceive(w, p);
    expect(p.seen.find(s => s.id === teller.id)).toEqual(first);
    restore();
  }
});

it.each([4, 5, 6] as const)('retains every direct sight and report in format %i, including a newer exterior date', format => {
  const { w, p, kin, home, full } = stockFixture(357);
  w.tick = 1350;
  p.x = home.x + home.w + 4;
  observe(w, p, home);
  expect(p.beliefs[home.id].seen).toBe(1350);
  expect(p.beliefs[home.id].stockObservation?.seen).toBe(1200);
  w.tick++;
  expect(tellBelief(w, p, kin, p.beliefs[full.id])).toBe(true);
  expect(kin.beliefs[full.id].stockObservation?.src).toBe('told');
  const memories = JSON.stringify(w.persons.map(q => q.beliefs)), fingerprint = hashWorld(w);
  const compact = serializeWorld(w, format);
  expect(compact.includes('"__so"')).toBe(true);
  expect(compact.includes('"src":"told"')).toBe(true);
  expect(JSON.stringify(w.persons.map(q => q.beliefs))).toBe(memories);
  const restore = remove();
  const open = serializeWorld(w, format);
  expect(open.includes('"__so"')).toBe(false);
  expect(compact.length).toBeLessThan(open.length);
  // A lab switch cannot make a previously written save unreadable.
  const back = deserializeWorld(compact);
  expect(serializeWorld(back, format)).toBe(open);
  expect(hashWorld(back)).toBe(fingerprint);
  expect(JSON.stringify(back.persons.map(q => q.beliefs))).toBe(memories);
  restore();
  expect(serializeWorld(deserializeWorld(open), format)).toBe(compact);
  expect(serializeWorld(back, format)).toBe(compact);
  expect(conservationReport(back).ok).toBe(true);
});

it.each([false, true])('can observe an exterior without consulting the hidden store or rack, remembered = %s', remembered => {
  const { w, p, home } = stockFixture(357);
  home.hearth = { fuel: 83, heat: 6 };
  p.indoors = home.id;
  observe(w, p, home);
  p.indoors = 0;
  home.hearth = { fuel: 0, heat: 0 };
  p.x = home.x + home.w + 5;
  if (!remembered) delBelief(p, home.id);
  const earlier = p.beliefs[home.id];
  w.tick = 1671;
  home.condition = 27;
  const fail = () => { throw Error('read hidden contents'); };
  const outside = new Proxy(home, { get: (target, key) => key === 'store' ? fail() : Reflect.get(target, key) });
  const local = new Proxy(w, { get: (target, key) => key === 'tools' ? fail() : Reflect.get(target, key) });
  expect(observe(local, p, outside)).toBe(!remembered);
  const b = p.beliefs[home.id];
  expect(b).toMatchObject({ seen: w.tick, cond: 27, origin: p.id });
  expect(b.hearth).toEqual(remembered
    ? { fuel: 83, heat: 6, seen: 1200 } : { fuel: null, heat: null, seen: w.tick });
  expect(stockKnowledge(w, p, b)).toMatchObject(remembered
    ? { status: 'observed', seen: 1200, mode: 'counted' } : { status: 'unknown', seen: null });
  if (remembered) {
    expect(b.items).not.toBe(earlier.items);
    expect(b.stockObservation).not.toBe(earlier.stockObservation);
    expect(b.gearStock?.items).not.toBe(earlier.gearStock?.items);
    expect(b.items).toEqual(earlier.items);
  }
});

it('rejects malformed, ambiguous and wrong-version encodings before any use of the memory', () => {
  const { w, p, home, shared } = stockFixture(357);
  // Force the documented row fallback to exercise explicit belief fields.
  p.reunion = undefined;
  const raw = JSON.parse(serializeWorld(w));
  expect(Array.isArray(raw.world.persons)).toBe(true);
  const beliefs = raw.world.persons.find((q: { id: number }) => q.id === p.id).beliefs;
  const b = beliefs[home.id];
  const good = b.__so;
  expect(good).toEqual([1, home.store.cap, 0, w.tick, p.id]);
  for (const value of [null, {}, [], [0], [1, 40, 0, 12], [1, 40, 0, 12, p.id, 0],
    [2, 40, 0], ['1', 40, 0], [1, -1, 0], [1, 40, false], [1, 40, 2],
    [1, 40, 0], [1, 40, 0, w.tick + 1, p.id], [1, 40, 0, w.tick, p.id + 1]]) {
    b.__so = value;
    expect(() => deserializeWorld(JSON.stringify(raw))).toThrow(/stock observation/i);
  }
  b.__so = good;
  b.stockObservation = p.beliefs[home.id].stockObservation;
  expect(() => deserializeWorld(JSON.stringify(raw))).toThrow(/stock observation/i);
  delete b.stockObservation;
  const open = beliefs[shared.id].__so;
  beliefs[shared.id].__so = good;
  expect(() => deserializeWorld(JSON.stringify(raw))).toThrow(/stock observation/i);
  beliefs[shared.id].__so = open;
  raw.world.settings.rulesVersion = 356;
  expect(() => deserializeWorld(JSON.stringify(raw))).toThrow(/stock observation/i);
});

it('matches full observation including access limits, gear, textiles and a subsequent exterior', () => {
  function visit() {
    const { w, p, home, full, empty, cart, pile, shared, workshop } = stockFixture(357, { garment: 1, grain: 4 });
    mintTool(w, 'garment', 0, p.hhId, home.id, home.store.items, p.id, 'staged garment', false);
    mintTool(w, 'net', 0, p.hhId, home.id, home.store.items, p.id, 'staged net', false);
    for (const e of [home, full, empty, cart, pile, shared, workshop]) observe(w, p, e);
    const inside = p.beliefs[home.id];
    expect(inside.gearStock?.items.net).toBe(1);
    expect(inside.textileStock?.items.garment).toBe(1);
    expect(p.beliefs[empty.id].gearStock?.items).toEqual({ net: 0, trap: 0 });
    expect(p.beliefs[full.id].stockObservation?.full).toBe(true);
    p.x = home.x + home.w + 4;
    w.tick++;
    observe(w, p, home);
    const outside = p.beliefs[home.id];
    expect(outside.tools).toEqual(inside.tools);
    expect(outside.textileStock).toEqual(inside.textileStock);
    expect(outside.stockObservation?.seen).toBe(1200);
    return JSON.stringify([inside, p.beliefs]);
  }
  const current = visit(), restore = remove();
  expect(visit()).toBe(current);
  restore();
});

it('never compacts away an invalid or extra field on the original record', () => {
  const { w, p, home } = stockFixture(357);
  const b = p.beliefs[home.id], good = b.stockObservation!;
  for (const wrong of [{ learned: 1199 }, { full: false }, { cap: null }, { extra: 9 }, { from: 1 }]) {
    b.stockObservation = { ...good, ...wrong } as typeof good;
    expect(() => deserializeWorld(serializeWorld(w))).toThrow(/stock observation/i);
  }
});

it('does nothing below 357 or outside integrated rules and restores a nested removal', () => {
  const { w } = stockFixture(356);
  const legacy = serializeWorld(w);
  expect(legacy).not.toContain('"__so":');
  const first = remove();
  expect(serializeWorld(w)).toBe(legacy);
  w.settings.rulesVersion = 357;
  const second = remove();
  second();
  expect(stockCostOn()).toBe(false);
  first();
  expect(hasStockCost(w)).toBe(true);
  w.settings.dynamics = 'authored';
  expect(hasStockCost(w)).toBe(false);
  expect(serializeWorld(w)).not.toContain('"__so":');
});

it('continues the same life from a generated save including negative dates with either path', () => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 357 });
  const compact = serializeWorld(w);
  expect(w.persons.some(p => Object.values(p.beliefs).some(b => b.stockObservation && b.seen < 0))).toBe(true);
  const back = deserializeWorld(compact);
  expect(deepHash(back)).toBe(deepHash(w));
  for (let i = 0; i < 60; i++) stepWorld(back);
  const restore = remove();
  for (let i = 0; i < 60; i++) stepWorld(w);
  expect(deepHash(w)).toBe(deepHash(back));
  expect(serializeWorld(w)).toBe(serializeWorld(back));
  restore();
  expect(conservationReport(back).ok).toBe(true);
});
