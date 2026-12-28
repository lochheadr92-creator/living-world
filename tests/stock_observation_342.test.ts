import { deepHash } from './helpers/golden';
import { afterEach, describe, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { newActivity, startActivity, stepActivity } from '../src/sim/activities';
import { CARCASS_LIFETIME, carcassTick, makeCarcass } from '../src/sim/carcass';
import { makeHousePile } from '../src/sim/buildings';
import { conservationReport, weightOf } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { seesInside } from '../src/sim/home_interior';
import { delBelief, observe } from '../src/sim/knowledge';
import { tellBelief } from '../src/sim/news';
import { gearTick } from '../src/sim/passive_gear';
import { currentWorldSettings } from '../src/sim/profiles';
import { hashString, hashUnit } from '../src/sim/rng';
import { setSeenStock } from '../src/sim/seen_stock';
import { makeSource } from '../src/sim/sources';
import { hasStockObservation, knownStockMinimum, setStockObservation, stockEvidence, stockKnowledge, stockKnowledgeText, stockObservationOn, validateStockObservations } from '../src/sim/stock_observation';
import { mintTool } from '../src/sim/tools';
import { makeWolf } from '../src/sim/wildlife';
import { hashWorld, stepWorld } from '../src/sim/world';
import type { Belief, Person, World } from '../src/sim/types';
import { addPerson, building, done, stage } from './helpers/kit';
import { stockFixture } from './helpers/stock_knowledge';

afterEach(() => { setStockObservation(true); setSeenStock(true); });
const view = (w: World, p: Person, id: number) => stockKnowledge(w, p, p.beliefs[id])!;
const text = (w: World, p: Person, id: number) => stockKnowledgeText(view(w, p, id), n => w.persons.find(q => q.id === n)?.name ?? '#' + n, t => (w.tick - t) + ' ticks ago');

describe('rules 342: dated stock evidence follows the existing belief', () => {
  it('retains the original pre-arrival dates in a generated world and both save formats', () => {
    const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion: 342 });
    let earlier = 0;
    for (const p of w.persons) for (const b of Object.values(p.beliefs)) {
      if (!b.stockObservation || b.seen >= 0) continue;
      earlier++;
      expect(stockEvidence(w, b)).toMatchObject({ seen: b.seen, learned: b.seen, origin: p.id, src: 'seen' });
    }
    expect(earlier).toBeGreaterThan(0);
    for (const format of [4, 5] as const) {
      const bytes = serializeWorld(w, format);
      expect(serializeWorld(deserializeWorld(bytes), format)).toBe(bytes);
    }
  });

  it.each([341, 342])('limits relief after scarcity to a real sight of the stored food at %i', version => {
    const s = stage('stock-after-hunger'), { w } = s;
    w.settings.dynamics = 'rich'; w.settings.rulesVersion = version; w.tick = 800;
    const p = addPerson(s, 'Bay', 28.5, 40.5, { hunger: 75 });
    const home = building(s, 'hut', 20, 40, p.hhId, { berries: 5 });
    w.households.find(h => h.id === p.hhId)!.homeId = home.id;
    done(s);
    p.wellbeing = { objects: [], receipts: [], scarcity: 740 };
    delBelief(p, home.id);
    expect(seesInside(p, home)).toBe(false);
    observe(w, p, home);
    expect(p.beliefs[home.id].items).toBeUndefined();
    expect(p.wellbeing.scarcity).toBe(version === 341 ? undefined : 740);
    p.x = home.x + 0.5; p.y = home.y + home.h + 0.5; w.tick++;
    expect(seesInside(p, home)).toBe(true);
    observe(w, p, home);
    expect(p.wellbeing.scarcity).toBeUndefined();
    expect(p.beliefs[home.id].items?.berries).toBe(5);
    expect(conservationReport(w).ok).toBe(true);
  });

  it('keeps a newer personal count when a later report only refreshes the exterior', () => {
    const { w, p, home, kin } = stockFixture();
    kin.x = p.x; kin.y = p.y; w.tick = 1400;
    observe(w, kin, home);
    const latest = structuredClone(kin.beliefs[home.id].stockObservation);
    w.tick = 1700; p.x = home.x + home.w + 4;
    expect(seesInside(p, home)).toBe(false);
    observe(w, p, home);
    expect(p.beliefs[home.id].stockObservation?.seen).toBe(1200);
    w.tick = 1800;
    expect(tellBelief(w, p, kin, p.beliefs[home.id])).toBe(true);
    expect(kin.beliefs[home.id].seen).toBe(1700);
    expect(kin.beliefs[home.id].stockObservation).toEqual(latest);
    expect(view(w, kin, home.id)).toMatchObject({ seen: 1400, src: 'seen', origin: kin.id });
    expect(serializeWorld(deserializeWorld(serializeWorld(w)))).toBe(serializeWorld(w));
  });

  it('does not read a remote store capacity when telling someone about an earlier count', () => {
    const { w, p, ownCellar, stranger } = stockFixture();
    const seen = p.beliefs[ownCellar.id];
    const cap = ownCellar.store.cap;
    // A later hidden change cannot make a partial past sight look full.
    ownCellar.store.cap = weightOf(ownCellar.store.items);
    w.tick += 30;
    expect(tellBelief(w, p, stranger, seen)).toBe(true);
    expect(stranger.beliefs[ownCellar.id].items).toEqual({ fish: 1, grain: 1 });
    expect(stranger.beliefs[ownCellar.id].stockObservation?.cap).toBe(cap);
  });

  it('distinguishes an actually counted one from presence one without changing the proxy or physical stock', () => {
    const { w, p, home, shared } = stockFixture();
    expect(p.beliefs[home.id].items?.grain).toBe(1);
    expect(p.beliefs[shared.id].items?.grain).toBe(1);
    expect(shared.store.items.grain).toBe(12);
    expect(view(w, p, home.id)).toMatchObject({ status: 'observed', mode: 'counted', seen: 1200, src: 'seen', origin: p.id, hops: 0, quantities: expect.arrayContaining([{ item: 'grain', kind: 'counted', count: 1 }]) });
    expect(view(w, p, shared.id)).toMatchObject({ status: 'observed', mode: 'glance', seen: 1200, quantities: [{ item: 'grain', kind: 'present' }] });
    expect(text(w, p, shared.id)).toContain('quantity unknown');
    expect(text(w, p, home.id)).toContain('grain 1 (counted)');
    expect(conservationReport(w).ok).toBe(true);
  });

  it('preserves all household members counts and keeps other households, owned carts and piles coarse', () => {
    const { w, p, kin, ownCellar, theirs, cart, pile } = stockFixture();
    expect(view(w, p, ownCellar.id).mode).toBe('counted');
    expect(view(w, p, theirs.id).quantities).toEqual([{ item: 'fish', kind: 'present' }, { item: 'grain', kind: 'present' }]);
    expect(view(w, p, cart.id).quantities).toEqual([{ item: 'wood', kind: 'present' }]);
    expect(view(w, p, pile.id).quantities).toEqual([{ item: 'fish', kind: 'present' }]);
    kin.x = p.x; kin.y = p.y; observe(w, kin, ownCellar);
    expect(view(w, kin, ownCellar.id).quantities).toEqual([{ item: 'fish', kind: 'counted', count: 4 }, { item: 'grain', kind: 'counted', count: 9 }]);
  });

  it('does not promote a mixed full-container stand-in into an exact split', () => {
    const { w, p, full } = stockFixture();
    expect(weightOf(full.store.items)).toBe(full.store.cap);
    expect(p.beliefs[full.id].items).not.toEqual(full.store.items);
    expect(view(w, p, full.id)).toMatchObject({ full: true, mode: 'glance', quantities: [{ item: 'grain', kind: 'present' }, { item: 'wood', kind: 'present' }] });
    expect(knownStockMinimum(w, p.beliefs[full.id])).toEqual({ items: { grain: 1, wood: 1 }, minimumWeight: full.store.cap, appearedFull: true });
    expect(text(w, p, full.id)).toContain('container appeared full');
  });

  it('labels a single-kind full container as a lower-bound inference, distinct from a counted capacity-sized household stock', () => {
    const { w, p, full } = stockFixture(342, { grain: 12 }, { grain: 160 });
    expect(full.store.cap).toBe(160);
    expect(view(w, p, full.id).quantities).toEqual([{ item: 'grain', kind: 'inferred', count: 160, basis: expect.stringContaining('not a count') }]);
    expect(text(w, p, full.id)).toContain('at least 160');
  });

  it('retains the exact textile exception beside uncertain ordinary food', () => {
    const { w, p, shared } = stockFixture(342, { grain: 12, garment: 3 });
    expect(view(w, p, shared.id).quantities).toEqual([{ item: 'garment', kind: 'counted', count: 3, basis: 'counted textile exception' }, { item: 'grain', kind: 'present' }]);
    expect(knownStockMinimum(w, p.beliefs[shared.id]).items).toEqual({ garment: 3, grain: 1 });
  });

  it('separates a confirmed empty open store from a home interior never observed', () => {
    const { w, p, empty, unseen } = stockFixture();
    expect(p.beliefs[empty.id].items).toEqual({});
    expect(p.beliefs[unseen.id].items).toBeUndefined();
    expect(view(w, p, empty.id)).toMatchObject({ status: 'observed', empty: true, otherKindsAbsent: true, seen: 1200 });
    expect(view(w, p, unseen.id)).toEqual({ status: 'unknown', scope: 'contents', mode: 'unrecorded', seen: null, learned: null, src: 'unrecorded', from: 0, stale: null, quantities: [] });
    expect(text(w, p, empty.id)).toContain('appeared empty');
    expect(text(w, p, unseen.id)).toContain('Contents unknown');
  });

  it('keeps the actual contents date and firsthand source when a later roof-only sight refreshes the enclosing home', () => {
    const { w, p, home } = stockFixture();
    const before = structuredClone(p.beliefs[home.id].stockObservation);
    p.x = 26.5; p.y = 62.5; w.tick = 3201;
    expect(seesInside(p, home)).toBe(false);
    home.condition = 0.65; observe(w, p, home);
    expect(p.beliefs[home.id].seen).toBe(3201);
    expect(p.beliefs[home.id].cond).toBe(0.65);
    expect(p.beliefs[home.id].stockObservation).toEqual(before);
    expect(view(w, p, home.id)).toMatchObject({ seen: 1200, learned: 1200, src: 'seen', stale: true });
    expect(text(w, p, home.id)).toContain('2001 ticks ago');
    expect(text(w, p, home.id)).toContain('out of date');
  });

  it('preserves secondhand provenance through exterior refresh and only a later real interior sight replaces it', () => {
    const { w, p, teller, unseen } = stockFixture();
    delBelief(p, unseen.id); teller.x = unseen.x + 0.5; teller.y = unseen.y + unseen.h + 0.5;
    w.tick = 1300; observe(w, teller, unseen);
    w.tick = 1400; expect(tellBelief(w, teller, p, teller.beliefs[unseen.id])).toBe(true);
    expect(view(w, p, unseen.id)).toMatchObject({ src: 'told', seen: 1300, learned: 1400, from: teller.id, origin: teller.id, hops: 1, mode: 'glance' });
    w.tick = 1500; observe(w, p, unseen);
    expect(p.beliefs[unseen.id].src).toBe('seen');
    expect(view(w, p, unseen.id)).toMatchObject({ src: 'told', seen: 1300, learned: 1400, from: teller.id });
    expect(text(w, p, unseen.id)).toContain('Told by Teller 100 ticks ago');
    p.x = unseen.x + 0.5; p.y = unseen.y + unseen.h + 0.5; w.tick = 1600; observe(w, p, unseen);
    expect(view(w, p, unseen.id)).toMatchObject({ src: 'seen', seen: 1600, learned: 1600, from: 0, origin: p.id, hops: 0, mode: 'glance' });
  });

  it('passes counted household knowledge to kin but coarsens it outside and never upgrades a returning relay', () => {
    const { w, p, kin, stranger, home } = stockFixture();
    delBelief(kin, home.id); delBelief(stranger, home.id);
    w.tick = 1300; expect(tellBelief(w, p, kin, p.beliefs[home.id])).toBe(true);
    expect(view(w, kin, home.id)).toMatchObject({ mode: 'counted', seen: 1200, learned: 1300, from: p.id, hops: 1 });
    w.tick = 1400; expect(tellBelief(w, p, stranger, p.beliefs[home.id])).toBe(true);
    expect(view(w, stranger, home.id)).toMatchObject({ mode: 'glance', seen: 1200, learned: 1400, from: p.id });
    delBelief(kin, home.id); w.tick = 1500;
    expect(tellBelief(w, stranger, kin, stranger.beliefs[home.id])).toBe(true);
    expect(view(w, kin, home.id)).toMatchObject({ mode: 'glance', src: 'told', seen: 1200, learned: 1500, from: stranger.id, origin: p.id, hops: 2 });
    expect(view(w, kin, home.id).quantities.find(q => q.item === 'grain')).toEqual({ item: 'grain', kind: 'present' });
  });

  it('a household change alone cannot reinterpret a past glance or erase a past count', () => {
    const { w, p, teller, theirs, home } = stockFixture();
    expect(view(w, p, theirs.id).mode).toBe('glance');
    p.hhId = teller.hhId;
    expect(view(w, p, theirs.id).mode).toBe('glance');
    expect(view(w, p, home.id).mode).toBe('counted');
    w.tick = 1300; observe(w, p, theirs);
    expect(view(w, p, theirs.id)).toMatchObject({ mode: 'counted', seen: 1300 });
    expect(view(w, p, theirs.id).quantities.find(q => q.item === 'grain')?.count).toBe(9);
  });

  it('does not consult a remote entity or fresh ownership while describing a remembered store', () => {
    const { w, p, shared } = stockFixture();
    const held = p.beliefs[shared.id], expected = stockKnowledge(w, p, held);
    shared.store.items = { fish: 99 }; shared.store.cap = 999; shared.hhId = p.hhId;
    w.byId.delete(shared.id); w.buildings = w.buildings.filter(b => b.id !== shared.id);
    expect(stockKnowledge(w, p, held)).toEqual(expected);
    expect(knownStockMinimum(w, held)).toEqual({ items: { grain: 1 }, minimumWeight: 1, appearedFull: false });
  });

  it('projects old unannotated knowledge conservatively without migration or current-household inference', () => {
    const { w, p, home, shared, full } = stockFixture(341);
    const before = serializeWorld(w), rng = [w.rng.a, w.rng.b, w.rng.c, w.rng.d];
    expect(view(w, p, home.id)).toMatchObject({ mode: 'unrecorded', seen: null, learned: null, src: 'unrecorded' });
    expect(view(w, p, shared.id).quantities).toEqual([{ item: 'grain', kind: 'present' }]);
    expect(view(w, p, full.id)).toMatchObject({ full: true, quantities: [{ item: 'grain', kind: 'present' }, { item: 'wood', kind: 'present' }] });
    expect(knownStockMinimum(w, p.beliefs[full.id]).minimumWeight).toBe(3);
    p.hhId = 987654; expect(view(w, p, home.id).mode).toBe('unrecorded'); p.hhId = home.hhId;
    expect(serializeWorld(w)).toBe(before); expect([w.rng.a, w.rng.b, w.rng.c, w.rng.d]).toEqual(rng);
    expect(Object.values(p.beliefs).every(b => b.stockObservation === undefined)).toBe(true);
  });

  it('retains pre169 exact knowledge without treating all historical ones as presence', () => {
    const { w, p, shared } = stockFixture(168, { grain: 1 });
    expect(view(w, p, shared.id)).toMatchObject({ mode: 'counted', quantities: [{ item: 'grain', kind: 'counted', count: 1 }] });
  });

  it('captures counted knowledge when the existing coarse-observation switch is disabled', () => {
    setSeenStock(false);
    const { w, p, shared } = stockFixture(342, { grain: 12 });
    expect(view(w, p, shared.id)).toMatchObject({ mode: 'counted', quantities: [{ item: 'grain', kind: 'counted', count: 12 }] });
  });

  it('adds no facet at old rules or with removal and keeps the predecessor bytes after only a rules-label normalization', () => {
    const old = stockFixture(341);
    setStockObservation(false); const removed = stockFixture(342);
    expect(stockObservationOn()).toBe(false); expect(hasStockObservation(removed.w)).toBe(false);
    expect(Object.values(removed.p.beliefs).every(b => b.stockObservation === undefined)).toBe(true);
    removed.w.settings.rulesVersion = 341;
    expect(serializeWorld(removed.w)).toBe(serializeWorld(old.w));
  });

  it('saves and reloads the facets exactly in both existing save formats, with deterministic continuation', () => {
    const { w } = stockFixture();
    for (const format of [4, 5] as const) {
      const bytes = serializeWorld(w, format), copy = deserializeWorld(bytes);
      expect(serializeWorld(copy, format)).toBe(bytes);
      expect(deepHash(copy)).toBe(deepHash(w));
    }
    const copy = deserializeWorld(serializeWorld(w));
    for (let i = 0; i < 25; i++) { stepWorld(w); stepWorld(copy); }
    expect(serializeWorld(copy)).toBe(serializeWorld(w));
    expect(conservationReport(w).ok).toBe(true);
  });

  it('includes each semantic facet in the world fingerprint without changing the remembered item proxy', () => {
    const { w, p, shared } = stockFixture();
    const b = p.beliefs[shared.id], f = stockEvidence(w, b), base = structuredClone(f), hash = hashWorld(w), items = structuredClone(b.items);
    expect(b.stockObservation?.src).toBe('sight');
    const at = b.seen; b.seen--; b.learned--;
    expect(hashWorld(w)).not.toBe(hash);
    b.seen = b.learned = at;
    expect(hashWorld(w)).toBe(hash);
    const changes = [{ mode: 'unrecorded' }, { seen: 1199 }, { learned: 1199 }, { src: 'told' }, { from: 9 }, { origin: 9 }, { hops: 1 }, { full: true }, { cap: 161 }];
    for (const change of changes) {
      p.beliefs[shared.id].stockObservation = { ...base, ...change } as typeof f;
      expect(hashWorld(w), JSON.stringify(change)).not.toBe(hash);
      expect(p.beliefs[shared.id].items).toEqual(items);
    }
    p.beliefs[shared.id].stockObservation = base;
    expect(hashWorld(w)).toBe(hash);
  });

  it('rejects malformed, future, unsupported and wrongly owned facets instead of silently dropping them', () => {
    const { w, p, shared, bush } = stockFixture();
    const b = p.beliefs[shared.id], base = structuredClone(stockEvidence(w, b));
    const mutations: unknown[] = [null, [], { ...b.stockObservation, seen: 1200 }, { ...b.stockObservation, mode: 'unrecorded' }, { ...base, extra: 1 }, { ...base, mode: 'exact-ish' }, { ...base, seen: 1201 }, { ...base, learned: 1201 }, { ...base, origin: 0 }, { ...base, origin: 999 }, { ...base, hops: -1 }, { ...base, hops: 1 }, { ...base, learned: 1199 }, { ...base, from: 8 }, { ...base, full: false }, { ...base, cap: -1 }, { ...base, src: 'told', from: 0 }, { ...base, mode: 'counted', seen: null }];
    for (const malformed of mutations) {
      b.stockObservation = malformed as Belief['stockObservation'];
      expect(() => deserializeWorld(serializeWorld(w)), JSON.stringify(malformed)).toThrow(/stock observation/i);
    }
    b.stockObservation = base;
    p.beliefs[bush.id].stockObservation = base;
    expect(() => validateStockObservations(w)).toThrow(/wrong belief/);
    delete p.beliefs[bush.id].stockObservation;
    w.settings.rulesVersion = 341;
    expect(() => deserializeWorld(serializeWorld(w))).toThrow(/unsupported rules/);
  });
});

// Paid physical gear work creates this state; no belief or catch metadata is fabricated.
function deployedTrap() {
  const s = stage('stock-trap-catch'), w = s.w; w.settings.dynamics = 'rich'; w.settings.rulesVersion = 342;
  const p = addPerson(s, 'Trapper', 40.5, 40.5), tree = makeSource(w, 'tree', 41, 40, 5);
  const tool = mintTool(w, 'trap', 0, p.hhId, p.id, p.inv, p.id, 'staged starting trap', false);
  done(s); observe(w, p, tree);
  startActivity(w, p, newActivity(w, p, { kind: 'gear_work', label: 'Set trap', goal: 'return for a possible catch', here: true, targetId: tree.id, targetType: 'source', data: { op: 'place', toolId: tool.id }, maxTicks: 400 }));
  for (let i = 0; i < 500 && p.activity; i++) { w.tick++; stepActivity(w, p); }
  expect(p.activity).toBeNull();
  const trap = w.piles.find(b => b.gear?.kind === 'trap')!;
  expect(trap).toBeDefined();
  return { ...s, p, trap };
}

describe('special observed containers keep their established meaning', () => {
  it('does not call a real caught-body link an empty fish catch or read hidden carcass survival', () => {
    const { w, p, trap } = deployedTrap();
    let deer = makeWolf(w, 41, 41, 'deer');
    for (let i = 0; hashUnit(hashString(w.seed) ^ 0x79ae, trap.id + trap.gear!.cycle, deer.id) >= 0.55; i++) {
      if (i > 100) throw new Error('No deterministic staged trap encounter found');
      deer.x = 60; deer.y = 60; deer = makeWolf(w, 41, 41, 'deer');
    }
    w.tick = trap.gear!.readyAt; gearTick(w); observe(w, p, trap);
    const corpse = w.piles.find(b => b.carcass?.animalId === deer.id)!;
    expect(corpse).toBeDefined(); expect(trap.gear!.bodyId).toBe(corpse.id);
    expect(p.beliefs[trap.id].gear!.catch).toBe(0);
    expect(p.beliefs[corpse.id]).toBeUndefined();
    expect(view(w, p, trap.id).empty).toBeUndefined();
    expect(view(w, p, trap.id).quantities.some(q => q.item === 'fish')).toBe(false);
    expect(text(w, p, trap.id)).not.toContain('appeared empty');
    const twin = deserializeWorld(serializeWorld(w)), q = twin.persons.find(q => q.id === p.id)!;
    w.tick = corpse.since + CARCASS_LIFETIME; carcassTick(w);
    w.tick += 121; carcassTick(w); twin.tick = w.tick;
    expect(w.byId.has(corpse.id)).toBe(false); expect(twin.byId.has(corpse.id)).toBe(true);
    expect(p.beliefs[trap.id]).toEqual(q.beliefs[trap.id]);
    expect(view(w, p, trap.id)).toEqual(view(twin, q, trap.id));
    expect(conservationReport(w).ok).toBe(true); expect(conservationReport(twin).ok).toBe(true);
  });

  it('describes a genuinely empty trap without inventing an observed fish quantity', () => {
    const { w, p, trap } = deployedTrap();
    w.tick = trap.gear!.readyAt; gearTick(w); observe(w, p, trap);
    expect(trap.gear!.bodyId).toBeNull(); expect(w.piles.some(b => b.carcass)).toBe(false);
    expect(view(w, p, trap.id).empty).toBe(true);
    expect(view(w, p, trap.id).quantities).toEqual([]);
    expect(text(w, p, trap.id)).not.toContain('fish');
    expect(conservationReport(w).ok).toBe(true);
  });

  it('never interprets the old huge-pile encoding sentinel as a real container capacity', () => {
    for (const version of [341, 342]) {
      const s = stage('stock-huge-pile'), w = s.w;
      w.settings.dynamics = 'rich'; w.settings.rulesVersion = version;
      const p = addPerson(s, 'Reader', 40.5, 40.5);
      const pile = makeHousePile(w, 41, 40, { wood: 6000 }, 'staged huge heap')!;
      done(s); observe(w, p, pile);
      expect(p.beliefs[pile.id].items!.wood).toBeGreaterThan(1);
      expect(view(w, p, pile.id).full).toBeUndefined();
      expect(view(w, p, pile.id).quantities).toEqual([{ item: 'wood', kind: 'present' }]);
      expect(knownStockMinimum(w, p.beliefs[pile.id])).toEqual({ items: { wood: 1 }, minimumWeight: 2, appearedFull: false });
      expect(conservationReport(w).ok).toBe(true);
    }
  });

  it('reports actual carcass parts as recoverable body parts, never as an empty generic pile or ready food', () => {
    const s = stage('stock-carcass'), w = s.w; w.settings.dynamics = 'rich'; w.settings.rulesVersion = 342;
    const p = addPerson(s, 'Hunter', 40.5, 40.5), deer = makeWolf(w, 41.5, 40.5, 'deer'); done(s);
    const body = makeCarcass(w, deer, p)!; observe(w, p, body);
    const v = view(w, p, body.id);
    expect(v.scope).toBe('carcass-parts'); expect(v.empty).toBeUndefined();
    expect(v.quantities).toEqual(expect.arrayContaining([{ item: 'meat', kind: 'counted', count: 4, basis: expect.stringContaining('not withdrawable') }]));
    expect(p.beliefs[body.id].stockObservation).toBeUndefined();
    expect(text(w, p, body.id)).toContain('not withdrawable goods');
    expect(conservationReport(w).ok).toBe(true);
  });

  it('observes a physically caught fish as catch rather than an empty generic gear pile', () => {
    const s = stage('stock-gear'), w = s.w; w.settings.dynamics = 'rich'; w.settings.rulesVersion = 342;
    const p = addPerson(s, 'Fisher', 40.5, 40.5), fish = makeSource(w, 'fish_spot', 41, 40, 3);
    const net = mintTool(w, 'net', 0, p.hhId, p.id, p.inv, p.id, 'staged equipment', false); done(s); observe(w, p, fish);
    startActivity(w, p, newActivity(w, p, { kind: 'gear_work', label: 'Set net', goal: 'fish later', here: true, targetId: fish.id, targetType: 'source', data: { op: 'place', toolId: net.id }, maxTicks: 400 }));
    for (let i = 0; i < 500 && p.activity; i++) { w.tick++; stepActivity(w, p); }
    expect(p.activity).toBeNull();
    const pile = w.piles.find(b => b.gear)!; expect(pile).toBeDefined();
    w.tick = pile.gear!.readyAt; gearTick(w); observe(w, p, pile);
    const caught = pile.items.fish ?? 0; expect(caught).toBeGreaterThan(0);
    expect(view(w, p, pile.id)).toMatchObject({ scope: 'catch', quantities: [{ item: 'fish', kind: 'counted', count: caught, basis: expect.stringContaining('observed catch') }] });
    expect(view(w, p, pile.id).empty).toBeUndefined();
    expect(p.beliefs[pile.id].stockObservation).toBeUndefined();
    expect(conservationReport(w).ok).toBe(true);
  });
});
