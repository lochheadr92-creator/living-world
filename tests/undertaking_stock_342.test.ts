import { deepHash } from './helpers/golden';
import { afterEach, describe, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { hearUndertaking } from '../src/sim/continuity_knowledge';
import { conservationReport } from '../src/sim/economy';
import { delBelief, observe } from '../src/sim/knowledge';
import type { Intention, Items } from '../src/sim/types';
import { addPerson, building, done, site, stage } from './helpers/kit';

import { parseIntervention } from '../scripts/lab/lab';
import { startActivity } from '../src/sim/activities';
import { generateOptions } from '../src/sim/decision';
import { setExternalController } from '../src/sim/external';
import { seesInside } from '../src/sim/home_interior';
import { addToHousehold, createHousehold } from '../src/sim/households';
import { perceive } from '../src/sim/perception';
import { rebuildMobileGrid } from '../src/sim/registry';
import { hasStockObservation, setStockObservation, stockEvidence, stockKnowledge, stockObservationOn } from '../src/sim/stock_observation';
import { hashWorld, stepWorld } from '../src/sim/world';
import { observeNow } from './helpers/inhabit';
import { supperFixture } from './helpers/household_practices';

afterEach(() => { setExternalController(null); setStockObservation(true); });

// STAGED regression for two ordinary delayed failures. Facets come from actual observe;
// the existing household communication function writes the listener's memory.
function fixture(kind: 'counted' | 'glance', version = 342, hidden = 3, ownStock: Items = { grain: 1, wood: 11 }) {
  const s = stage('undertaking-stock-relay'), { w } = s;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = version; w.settings.immigration = true;
  w.tick = 1200; w.light = 0.9;
  Object.assign(w.weather, { temp: 12, rain: 0, storm: 0, kind: 'clear', nextChange: 10000 });
  const a = addPerson(s, 'Teller', 20.5, 62.5, { age: 30, hunger: 95, thirst: 95, energy: 95 });
  const b = addPerson(s, 'Listener', 40.5, 40.5, { hh: a.hhId, age: 30, hunger: 95, thirst: 95, energy: 95 });
  const c = addPerson(s, 'Later listener', 70.5, 70.5, { hh: a.hhId, age: 30, hunger: 95, thirst: 95, energy: 95 });
  const home = building(s, 'hut', 20, 60, a.hhId, ownStock);
  const kiln = building(s, 'kiln', 24, 60, 0, { clay: 3, wood: 4, bricks: 2, grain: hidden });
  const st = site(s, 'bakery', 30, 60, a.hhId, a.id);
  w.households.find(h => h.id === a.hhId)!.homeId = home.id;
  done(s);
  for (const p of [a, b, c]) { p.needs.warmth = 95; p.needs.safety = 95; p.nextThink = 100000; }
  const target = kind === 'counted' ? home : kiln;
  a.x = target.x + 0.5; a.y = target.y + target.h + 0.5;
  observe(w, a, target); observe(w, a, st);
  for (const p of [b, c]) { delBelief(p, target.id); delBelief(p, st.id); }
  a.x = 39.5; a.y = 40.5; b.x = 40.5; b.y = 40.5;
  const plan: Intention = {
    id: w.nextId++, kind: kind === 'counted' ? 'stock' : 'batch',
    goal: kind === 'counted' ? 'put eight units of food by' : 'make bricks for our bakery',
    since: w.tick, until: w.tick + 7200, status: 'active', reason: 'declared staged undertaking',
    setAside: 0, aboutId: target.id, wants: {}, makes: kind === 'counted' ? '' : 'bricks',
    sheltered: 0, worked: 0, ended: 0, reserve: 8, step: '', stepKind: 'none', stepTarget: 0,
    stepItem: null, stepKey: null, blocked: '',
    ...(kind === 'glance' ? { recipe: 'fire_bricks', forSite: st.id } : {}),
  };
  a.intentions.push(plan); w.tick = 1300;
  expect(conservationReport(w).ok).toBe(true);
  expect(serializeWorld(deserializeWorld(serializeWorld(w)))).toBe(serializeWorld(w));
  return { ...s, a, b, c, target, home, kiln, st, plan };
}

function relay(f: ReturnType<typeof fixture>, kind: 'counted' | 'glance') {
  const id = f.w.nextId++;
  expect(hearUndertaking(f.w, f.a, f.b, f.plan.id, id, kind === 'glance' ? 'meal' : undefined)).toBeTruthy();
  expect(f.b.relations[f.a.id].workHeard?.[0]).toMatchObject({ planId: f.plan.id, heardAt: 1300, conversationId: id });
}

describe('rules342 undertaking stock provenance at the existing communication boundary', () => {
  it.each(['counted', 'glance'] as const)('relays %s stock with real teller, capture date and learned date', kind => {
    const f = fixture(kind), source = structuredClone(f.a.beliefs[f.target.id]), rng = [f.w.rng.a, f.w.rng.b, f.w.rng.c, f.w.rng.d];
    relay(f, kind);
    const b = f.b.beliefs[f.target.id];
    expect(b.stockObservation).toMatchObject({ mode: kind, src: 'told', from: f.a.id, seen: 1200, learned: 1300, origin: f.a.id, hops: 1 });
    expect(b.items).toEqual(source.items); expect(f.a.beliefs[f.target.id]).toEqual(source);
    expect(f.c.beliefs[f.target.id]).toBeUndefined();
    expect([f.w.rng.a, f.w.rng.b, f.w.rng.c, f.w.rng.d]).toEqual(rng);
    const v = stockKnowledge(f.w, f.b, b)!;
    expect(v.mode).toBe(kind);
    if (kind === 'counted') expect(v.quantities).toContainEqual({ item: 'grain', kind: 'counted', count: 1 });
    else { expect(v.quantities).toEqual(stockKnowledge(f.w, f.a, source)!.quantities); expect(v.quantities).toContainEqual({ item: 'grain', kind: 'present' }); }
    for (const format of [4, 5] as const) {
      const raw = serializeWorld(f.w, format), twin = deserializeWorld(raw);
      expect(serializeWorld(twin, format)).toBe(raw); expect(deepHash(twin)).toBe(deepHash(f.w));
    }
    expect(conservationReport(f.w).ok).toBe(true);
  });

  it.each(['counted', 'glance'] as const)('rejects a %s record that claims the listener saw the original contents', kind => {
    const f = fixture(kind); relay(f, kind);
    // Simulate the corrupted record from the earlier trial.
    f.b.beliefs[f.target.id].stockObservation = structuredClone(stockEvidence(f.w, f.a.beliefs[f.target.id]));
    expect(f.b.beliefs[f.target.id].stockObservation).toMatchObject({ src: 'seen', from: 0, origin: f.a.id, learned: 1200, hops: 0 });
    expect(() => deserializeWorld(serializeWorld(f.w))).toThrow(/invalid firsthand source/);
  });

  it('rich-no-342 exactly restores old341 state apart from the rules label', () => {
    const old = fixture('counted', 341); relay(old, 'counted');
    const restore = parseIntervention('rich-no-342').install!();
    let removed: ReturnType<typeof fixture>;
    try {
      removed = fixture('counted');
      expect(stockObservationOn()).toBe(false); relay(removed, 'counted');
      expect(removed.b.beliefs[removed.target.id].stockObservation).toBeUndefined();
      expect(() => deserializeWorld(serializeWorld(removed.w))).not.toThrow();
    } finally { restore(); }
    expect(stockObservationOn()).toBe(true);
    const a = JSON.parse(serializeWorld(old.w)), b = JSON.parse(serializeWorld(removed.w));
    b.world.settings.rulesVersion = a.world.settings.rulesVersion;
    expect(b).toEqual(a);
  });

  it('removal prevents stock records in direct observation and subsequent relay', () => {
    setStockObservation(false);
    const f = fixture('counted'); expect(hasStockObservation(f.w)).toBe(false); relay(f, 'counted');
    expect(f.a.beliefs[f.target.id].stockObservation).toBeUndefined();
    expect(f.b.beliefs[f.target.id].stockObservation).toBeUndefined();
    expect(() => deserializeWorld(serializeWorld(f.w))).not.toThrow();
  });

  it('preserves reported contents through an exterior sight and replaces them only after an actual interior sight', () => {
    const f = fixture('counted'); relay(f, 'counted'); const reported = structuredClone(f.b.beliefs[f.home.id].stockObservation);
    f.w.tick = 1500; f.b.x = f.home.x + f.home.w + 5; f.b.y = f.home.y + f.home.h + 0.5;
    expect(seesInside(f.b, f.home)).toBe(false); observe(f.w, f.b, f.home);
    expect(f.b.beliefs[f.home.id]).toMatchObject({ seen: 1500, src: 'seen', origin: f.b.id });
    expect(f.b.beliefs[f.home.id].stockObservation).toEqual(reported);
    expect(() => deserializeWorld(serializeWorld(f.w))).not.toThrow();
    f.w.tick = 1600; f.b.x = f.home.x + 0.5; f.b.y = f.home.y + f.home.h + 0.5;
    observe(f.w, f.b, f.home);
    expect(f.b.beliefs[f.home.id].stockObservation).toMatchObject({ seen: 1600, learned: 1600, src: 'seen', from: 0, origin: f.b.id, hops: 0 });
  });

  it('a second real household report preserves the original count and advances only the actual relay provenance', () => {
    const f = fixture('counted'); relay(f, 'counted');
    f.w.tick = 1400; f.c.x = f.b.x + 1; f.c.y = f.b.y;
    const next = { ...structuredClone(f.plan), id: f.w.nextId++ }; f.b.intentions.push(next);
    expect(hearUndertaking(f.w, f.b, f.c, next.id, f.w.nextId++)).toBeTruthy();
    expect(f.c.beliefs[f.target.id].stockObservation).toMatchObject({ mode: 'counted', seen: 1200, learned: 1400, src: 'told', from: f.b.id, origin: f.a.id, hops: 2 });
    expect(f.c.beliefs[f.target.id].items).toEqual(f.a.beliefs[f.target.id].items);
    expect(() => deserializeWorld(serializeWorld(f.w))).not.toThrow();
  });

  it('a repeated delivery in the same conversation does not refresh contents dates or add a hop', () => {
    const f = fixture('counted'), id = f.w.nextId++;
    expect(hearUndertaking(f.w, f.a, f.b, f.plan.id, id)).toBeTruthy();
    const before = serializeWorld(f.w);
    expect(hearUndertaking(f.w, f.a, f.b, f.plan.id, id)).toBeTruthy();
    expect(serializeWorld(f.w)).toBe(before);
  });

  it('retains unrecorded legacy precision instead of inventing a dated exact household count', () => {
    setStockObservation(false); const f = fixture('counted'); setStockObservation(true); relay(f, 'counted');
    expect(f.b.beliefs[f.target.id].stockObservation).toMatchObject({ mode: 'unrecorded', seen: null, learned: 1300, src: 'told', from: f.a.id });
    expect(stockKnowledge(f.w, f.b, f.b.beliefs[f.target.id])!.quantities.every(q => q.kind === 'present')).toBe(true);
    expect(() => deserializeWorld(serializeWorld(f.w))).not.toThrow();
  });

  it('coarsens a former household count for current household partners without changing the remembered items or full sign', () => {
    const f = fixture('counted', 342, 12, { grain: 40 }), source = structuredClone(f.a.beliefs[f.home.id]);
    expect(source.stockObservation).toMatchObject({ mode: 'counted', full: true, cap: 40 });
    const hh = createHousehold(f.w, f.w.rng); addToHousehold(f.w, f.a, hh); addToHousehold(f.w, f.b, hh);
    expect(f.a.hhId).toBe(f.b.hhId); expect(source.hh).not.toBe(f.a.hhId);
    const originalOwner = f.home.hhId; f.home.hhId = hh.id; // diagnostic remote ownership differs from the retained report
    relay(f, 'counted'); f.home.hhId = originalOwner;
    const copied = f.b.beliefs[f.home.id];
    expect(copied.items).toEqual(source.items);
    expect(copied.stockObservation).toMatchObject({ mode: 'glance', full: true, cap: 40, seen: 1200, learned: 1300, src: 'told', from: f.a.id, origin: f.a.id, hops: 1 });
    expect(stockKnowledge(f.w, f.b, copied)!.quantities[0].kind).toBe('inferred');
    expect(() => deserializeWorld(serializeWorld(f.w))).not.toThrow();
  });

  it('leaves a newer personal observation intact while still hearing the work itself', () => {
    const f = fixture('counted'); f.w.tick = 1400; f.b.x = f.home.x + 0.5; f.b.y = f.home.y + f.home.h + 0.5;
    observe(f.w, f.b, f.home); const own = structuredClone(f.b.beliefs[f.home.id]);
    f.b.x = f.a.x + 1; f.b.y = f.a.y; f.w.tick = 1500;
    expect(hearUndertaking(f.w, f.a, f.b, f.plan.id, f.w.nextId++)).toBeTruthy();
    expect(f.b.beliefs[f.home.id]).toEqual(own);
  });

  it.each(['distance', 'sleep', 'different space', 'different household', 'inactive work'] as const)('keeps the existing %s delivery gate', obstruction => {
    const f = fixture('counted');
    if (obstruction === 'distance') f.b.x = f.a.x + 8;
    if (obstruction === 'sleep') f.b.pose = 'sleep';
    if (obstruction === 'different space') { f.a.x = f.home.x + 0.5; f.a.y = f.home.y + f.home.h + 0.5; f.b.x = f.home.x + 0.5; f.b.y = f.home.y + 0.5; f.b.indoors = f.home.id; }
    if (obstruction === 'different household') addToHousehold(f.w, f.b, createHousehold(f.w, f.w.rng));
    if (obstruction === 'inactive work') { f.plan.status = 'done'; f.plan.ended = f.w.tick; }
    const before = serializeWorld(f.w), id = f.w.nextId;
    expect(hearUndertaking(f.w, f.a, f.b, f.plan.id, id)).toBeNull();
    expect(hearUndertaking(f.w, f.a, f.b, f.plan.id, id, 'meal')).toBeNull();
    expect(serializeWorld(f.w)).toBe(before); expect(f.b.beliefs[f.target.id]).toBeUndefined();
  });

  it('identical legitimate coarse reports produce identical whole default and scored inhabitant packets despite hidden inventory differences', () => {
    const a = fixture('glance', 342, 2), b = fixture('glance', 342, 4);
    expect(a.kiln.store.items).not.toEqual(b.kiln.store.items);
    expect(a.a.beliefs[a.target.id]).toEqual(b.a.beliefs[b.target.id]);
    relay(a, 'glance'); relay(b, 'glance');
    expect(a.b.beliefs).toEqual(b.b.beliefs);
    for (const showScores of [false, true]) {
      const beforeA = serializeWorld(a.w), beforeB = serializeWorld(b.w);
      expect(observeNow(a.w, a.b, showScores)).toEqual(observeNow(b.w, b.b, showScores));
      expect(serializeWorld(a.w)).toBe(beforeA); expect(serializeWorld(b.w)).toBe(beforeB);
    }
  });

  it('actual offered share-work travel conveys counted contents and reloads during the conversation without duplicate delivery', () => {
    const f = fixture('counted'), release = setExternalController({ controls: () => true, choose: () => ({ kind: 'defer' }) });
    try {
      f.b.x = f.a.x + 2.5; rebuildMobileGrid(f.w); perceive(f.w, f.a); perceive(f.w, f.b);
      const attempts: { id: number; outcome?: string; detail?: string }[] = [];
      for (let trial = 0; trial < 3 && !f.b.relations[f.a.id]?.workHeard?.some(h => h.planId === f.plan.id); trial++) {
        while (f.w.tick < (f.a.cooldowns['talk' + f.b.id] ?? 0)) stepWorld(f.w);
        perceive(f.w, f.a); perceive(f.w, f.b);
        const option = generateOptions(f.w, f.a, true, true).options.find(o => o.key === `socialize:${f.b.id}:share_work:${f.plan.id}`);
        expect(option).toBeDefined(); const activity = option!.make!()!; startActivity(f.w, f.a, activity);
        for (let i = 0; i < 180 && f.a.activity && !f.b.relations[f.a.id]?.workHeard?.some(h => h.planId === f.plan.id); i++) stepWorld(f.w);
        attempts.push({ id: activity.id, outcome: f.a.lastResult?.outcome, detail: f.a.lastResult?.detail });
      }
      const heard = f.b.relations[f.a.id]?.workHeard?.find(h => h.planId === f.plan.id);
      expect(heard, JSON.stringify({ tick: f.w.tick, plan: f.plan, aActivity: f.a.activity, bActivity: f.b.activity, aResult: f.a.lastResult, bResult: f.b.lastResult, aLog: f.a.log.slice(-4), bLog: f.b.log.slice(-4), aPause: f.a.cooldowns.pause, bPause: f.b.cooldowns.pause })).toBeDefined(); expect(heard!.conversationId).toBe(f.a.convId);
      expect(attempts[0]).toMatchObject({ outcome: 'failed', detail: 'Listener was too busy to stop' });
      expect(attempts.length).toBeGreaterThan(1);
      expect(f.a.activity?.kind).toBe('converse'); expect(f.a.activity?.id).toBe(attempts.at(-1)!.id);
      expect(f.b.beliefs[f.target.id].stockObservation).toMatchObject({ src: 'told', seen: 1200, learned: heard!.heardAt, from: f.a.id });
      const twin = deserializeWorld(serializeWorld(f.w));
      for (let i = 0; i < 80; i++) { stepWorld(f.w); stepWorld(twin); }
      expect(serializeWorld(twin)).toBe(serializeWorld(f.w)); expect(conservationReport(f.w).ok).toBe(true);
      expect(f.b.relations[f.a.id].workHeard?.filter(h => h.planId === f.plan.id)).toHaveLength(1);
    } finally { release(); }
  });

  it.each([false, true])('a real supper preserves prior news or carries the first stock report after 20 work ticks (first report %s)', firstReport => {
    const f = supperFixture(342), s = { w: f.w, rng: null! };
    const kiln = building(s, 'kiln', 20, 60, 0, { clay: 3, wood: 4, bricks: 2, grain: 3 }), st = site(s, 'bakery', 25, 60, f.a.hhId, f.a.id);
    done(s);
    delBelief(f.b, kiln.id); delBelief(f.b, st.id);
    // STAGED prior physical sightings: a100-tick improvement is too small for ordinary invitation
    // news to replace a personal sight, but the existing work-sharing function accepts strictly newer reports.
    if (firstReport) {
      const at = { x: f.b.x, y: f.b.y }; f.w.tick = 700; f.b.x = kiln.x + 0.5; f.b.y = kiln.y + kiln.h + 0.5;
      observe(f.w, f.b, kiln); f.b.x = at.x; f.b.y = at.y;
    }
    const at = { x: f.a.x, y: f.a.y }; f.w.tick = 800; f.a.x = kiln.x + 0.5; f.a.y = kiln.y + kiln.h + 0.5;
    observe(f.w, f.a, kiln); observe(f.w, f.a, st); f.a.x = at.x; f.a.y = at.y;
    const captured = structuredClone(stockEvidence(f.w, f.a.beliefs[kiln.id]));
    const meal = f.begin(); expect(meal.supperContact?.guests[f.b.id]?.ticks ?? 0).toBeLessThan(20);
    const earlierNews = structuredClone(f.b.beliefs[kiln.id]);
    expect(stockEvidence(f.w, earlierNews!)).toMatchObject(firstReport ? { src: 'seen', seen: 700, origin: f.b.id } : { src: 'told', seen: 800, from: f.a.id });
    const plan: Intention = { id: f.w.nextId++, kind: 'batch', goal: 'make bricks for our bakery', since: f.w.tick, until: f.w.tick + 7200, status: 'active', reason: 'staged work mentioned at actual supper', setAside: 0, aboutId: kiln.id, wants: {}, makes: 'bricks', sheltered: 0, worked: 0, ended: 0, reserve: 8, step: '', stepKind: 'none', stepTarget: 0, stepItem: null, stepKey: null, blocked: '', recipe: 'fire_bricks', forSite: st.id };
    f.a.intentions.push(plan);
    for (let i = 0; i < 600 && !f.b.relations[f.a.id]?.workHeard?.some(h => h.planId === plan.id); i++) stepWorld(f.w);
    const heard = f.b.relations[f.a.id]?.workHeard?.find(h => h.planId === plan.id);
    expect(heard).toMatchObject({ conversationId: meal.id, via: 'meal', aboutId: kiln.id });
    expect(meal.supperContact?.guests[f.b.id]?.ticks).toBeGreaterThanOrEqual(20);
    if (firstReport) expect(f.b.beliefs[kiln.id].stockObservation).toMatchObject({ mode: 'glance', seen: captured!.seen, src: 'told', learned: heard!.heardAt, from: f.a.id, origin: f.a.id, hops: 1 });
    else expect(f.b.beliefs[kiln.id]).toEqual(earlierNews);
    expect(stockKnowledge(f.w, f.b, f.b.beliefs[kiln.id])!.quantities).toContainEqual({ item: 'grain', kind: 'present' });
    expect(() => deserializeWorld(serializeWorld(f.w))).not.toThrow(); expect(conservationReport(f.w).ok).toBe(true);
  });
});
