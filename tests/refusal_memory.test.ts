// Rules 301 (refusal memory): src/sim/full_store.ts (part store) and src/sim/hungry_harvest.ts (part crop).
// Every situation here is STAGED. It shows the mechanism (what is written, what is read, when it is forgotten, what the switches and the
// older rules do). It is not evidence that the change helps; that is the measured experiment in docs/REFUSAL_MEMORY.md.
import { afterEach, describe, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { startActivity, stepActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { invRoom, roomFor, snapshotInitial } from '../src/sim/economy';
import { createPlot } from '../src/sim/farming';
import { FULL_STORE_BLOCK, FULL_STORE_MEMORY, foundFullStore, fullStoreKey, noteFullStore, refusedGoods, setFullStoreMemory } from '../src/sim/full_store';
import { HARVEST_ROOM_KEY, HARVEST_ROOM_MEMORY, setHarvestRoom } from '../src/sim/hungry_harvest';
import { noteFailure, observe, recentFailure } from '../src/sim/knowledge';
import { plotFailureKey } from '../src/sim/farming';
import { plantingFailure } from '../src/sim/forestry';
import { makeFarmAnimal } from '../src/sim/livestock';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import { serializeWorld, deserializeWorld } from '../src/app/save';
import { stepWorld } from '../src/sim/world';
import { createBuilding } from '../src/sim/buildings';
import { addItem } from '../src/sim/economy';
import { updateEnvironment } from '../src/sim/environment';
import { RNG } from '../src/sim/rng';
import { testKit } from '../src/sim/scenes';
import { makeSource } from '../src/sim/sources';
import { settingsFor } from './helpers/util';
import { conservationReport } from '../src/sim/economy';
import type { Building, Items, Person, World } from '../src/sim/types';
import { hungryHarvestScene } from './helpers/hungry_harvest';
import { addPerson, building, done, learn, stage } from './helpers/kit';

afterEach(() => { setFullStoreMemory(true); setHarvestRoom(true); });

/** run the person's current activity to its end, a tick at a time */
function finish(w: World, p: Person, limit = 2500): void { for (let n = 0; n < limit && p.activity; n++) { w.tick++; stepActivity(w, p); } }
const lastEnd = (p: Person) => p.lastResult;

// ───────────────────────── part store ─────────────────────────

/** Hana, grown and fed, carrying grain, and a granary near her that she has seen empty and that is, now, full to the cap (staged). */
function granaryScene(version = CURRENT_RULES_VERSION, o: { inv?: Items; fill?: boolean } = {}) {
  const s = stage('refusal-memory-store'), w = s.w;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const p = addPerson(s, 'Hana', 40.5, 40.5, { age: 32, hunger: 100, thirst: 100, energy: 100, traits: { diligence: 0.5, generosity: 0.4, curiosity: 0.2, sociability: 0.5 }, inv: o.inv ?? { grain: 10 } });
  const home = building(s, 'hut', 36, 36, p.hhId, {});
  w.households.find((h) => h.id === p.hhId)!.homeId = home.id;
  const gran = building(s, 'granary', 44, 40, 0, {});
  done(s);
  w.tick = 1000;
  learn(w, p, home, gran); // she has seen it with room
  if (o.fill !== false) { fillWith(gran, 'grain'); snapshotInitial(w); } // it filled after she saw it; the accounting starts from the staged state
  return { s, w, p, home, gran };
}
function fillWith(b: Building, k: 'grain' | 'bread' | 'flour'): void { b.store.items[k] = (b.store.items[k] ?? 0) + roomFor(b.store.items, b.store.cap, k); }
const offersGranary = (w: World, p: Person, gran: Building) => generateOptions(w, p, true, true).options.some((o) => o.kind === 'deposit' && o.targetId === gran.id);
const blockedGranary = (w: World, p: Person, gran: Building) => generateOptions(w, p, true, true).blocked.filter((o) => o.kind === 'deposit' && o.targetId === gran.id).map((o) => o.blocked);
/** the deposit she actually makes, from the option the engine offers */
function tryDeposit(x: ReturnType<typeof granaryScene>): void {
  const o = generateOptions(x.w, x.p, true, true).options.find((q) => q.kind === 'deposit' && q.targetId === x.gran.id);
  expect(o, 'the granary deposit is on offer').toBeDefined();
  startActivity(x.w, x.p, o!.make!()!);
  finish(x.w, x.p);
}
const noCooldowns = (p: Person) => { p.cooldowns = {}; };

describe('rules 301 part store: remembering a store that had no room', () => {
  it('is a supported current version, and both parts are lab arms', () => {
    expect(SUPPORTED_RULES_VERSIONS).toContain(301);
    expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(301);
    for (const arm of ['rich-no-full-store-memory', 'rich-no-harvest-room']) expect(parseIntervention(arm).spec).toBe(arm);
  });

  it('a full granary is offered the first time, the refusal is written, and the memory is on a derived key, never the store id', () => {
    const x = granaryScene();
    expect(offersGranary(x.w, x.p, x.gran), 'she believes it has room').toBe(true);
    tryDeposit(x);
    expect(lastEnd(x.p)?.outcome).toBe('failed');
    expect(lastEnd(x.p)?.detail).toBe('no room');
    const key = fullStoreKey(x.gran.id);
    expect(x.p.failures[key]?.reason).toBe('no room:grain@' + x.p.failures[key].tick);
    expect(x.p.failures[x.gran.id], 'nothing under the store id: unrelated readers (eating from a home store) look there').toBeUndefined();
    expect(recentFailure(x.w, x.p, x.gran.id, 1e9)).toBeUndefined();
  });

  it('the derived key cannot meet any other failure key on the largest map, or an entity id', () => {
    const W = 256, cells = W * W;
    const lowest = Math.min(-100000 - cells, -300000 - cells, -(cells + 10), -2001);
    expect(lowest).toBeGreaterThan(-10_000_000);
    for (const id of [0, 1, 999, 318_000, 5_000_000]) {
      expect(fullStoreKey(id)).toBeLessThanOrEqual(-10_000_000);
      expect(fullStoreKey(id)).not.toBe(id);
    }
    expect(fullStoreKey(7)).not.toBe(fullStoreKey(8));
    const s = stage('key'); const w = s.w; done(s);
    expect(plotFailureKey(w, 0, 0)).toBeGreaterThan(-10_000_000);
    expect(plantingFailure(w, 0, 0)).toBeGreaterThan(-10_000_000);
  });

  it('while it is remembered the deposit is not offered, and it is listed as set aside with the reason; after 400 ticks it is offered again', () => {
    const x = granaryScene();
    tryDeposit(x);
    noCooldowns(x.p); // isolate the memory from the 80 tick option cooldown that always applied
    expect(offersGranary(x.w, x.p, x.gran)).toBe(false);
    expect(blockedGranary(x.w, x.p, x.gran)).toContain(FULL_STORE_BLOCK);
    x.w.tick = x.p.failures[fullStoreKey(x.gran.id)].tick + FULL_STORE_MEMORY - 1;
    expect(offersGranary(x.w, x.p, x.gran), 'still within the memory').toBe(false);
    x.w.tick = x.p.failures[fullStoreKey(x.gran.id)].tick + FULL_STORE_MEMORY;
    expect(offersGranary(x.w, x.p, x.gran), 'a store is not believed full a sixth of a day later').toBe(true);
  });

  it('an offer that includes goods that were not refused goes ahead; only an offer of nothing but refused goods is held back', () => {
    const x = granaryScene();
    noteFailure(x.w, x.p, fullStoreKey(x.gran.id), 'no room:grain@' + x.w.tick);
    expect(foundFullStore(x.w, x.p, x.gran.id, { grain: 4 })).toBe(true);
    expect(foundFullStore(x.w, x.p, x.gran.id, { grain: 4, bread: 2 })).toBe(false);
    expect(foundFullStore(x.w, x.p, x.gran.id, { bread: 2 })).toBe(false);
    noteFailure(x.w, x.p, fullStoreKey(x.gran.id), 'no room:bread@' + x.w.tick + '+grain@' + x.w.tick);
    expect(foundFullStore(x.w, x.p, x.gran.id, { grain: 4, bread: 2 })).toBe(true);
    expect(foundFullStore(x.w, x.p, x.gran.id, { bread: 2, flour: 1 })).toBe(false);
    expect(foundFullStore(x.w, x.p, x.gran.id + 1, { grain: 4 }), 'another store is another memory').toBe(false);
  });

  it('a refusal of one good does not erase the memory of another, and each good is forgotten 400 ticks after its own refusal', () => {
    // measured at chicken cages in the first stage 1 build: grain refused, then water, then grain offered again, then water, and so on
    const x = granaryScene(CURRENT_RULES_VERSION, { inv: { grain: 8, water: 3 }, fill: false });
    fillWith(x.gran, 'grain');
    const act = (items: Record<string, number>) => ({ data: { items }, phase: 'work' }) as never;
    const t0 = x.w.tick;
    noteFullStore(x.w, x.p, act({ grain: 8 }), x.gran);
    x.w.tick = t0 + 9;
    noteFullStore(x.w, x.p, act({ water: 3 }), x.gran);
    expect(foundFullStore(x.w, x.p, x.gran.id, { grain: 8 }), 'grain is still remembered after water was refused').toBe(true);
    expect(foundFullStore(x.w, x.p, x.gran.id, { water: 3 })).toBe(true);
    expect(foundFullStore(x.w, x.p, x.gran.id, { grain: 8, water: 3 })).toBe(true);
    x.w.tick = t0 + FULL_STORE_MEMORY;
    expect(foundFullStore(x.w, x.p, x.gran.id, { grain: 8 }), 'grain was refused 400 ticks ago').toBe(false);
    expect(foundFullStore(x.w, x.p, x.gran.id, { water: 3 }), 'water was refused only 391 ticks ago').toBe(true);
    x.w.tick = t0 + 9 + FULL_STORE_MEMORY;
    expect(foundFullStore(x.w, x.p, x.gran.id, { water: 3 })).toBe(false);
    // a later refusal drops what has aged out of the record
    noteFullStore(x.w, x.p, act({ water: 3 }), x.gran);
    expect(Object.keys(refusedGoods(x.p.failures[fullStoreKey(x.gran.id)].reason))).toEqual(['water']);
  });

  it('only a refusal for want of room is written: a store that had room, or a refusal on the way, writes nothing', () => {
    const x = granaryScene(CURRENT_RULES_VERSION, { inv: { grain: 8, bread: 4 }, fill: false });
    const act = (phase: 'work' | 'travel') => ({ data: { items: { grain: 8, bread: 4 } }, phase }) as never;
    noteFullStore(x.w, x.p, act('work'), x.gran);
    expect(x.p.failures[fullStoreKey(x.gran.id)], 'it had room for both').toBeUndefined();
    fillWith(x.gran, 'grain');
    noteFullStore(x.w, x.p, act('travel'), x.gran);
    expect(x.p.failures[fullStoreKey(x.gran.id)], 'she had not arrived').toBeUndefined();
    x.p.inv.bread = 0;
    noteFullStore(x.w, x.p, act('work'), x.gran);
    expect(Object.keys(refusedGoods(x.p.failures[fullStoreKey(x.gran.id)]?.reason ?? '')), 'only what she carried and the store could not take').toEqual(['grain']);
    x.p.inv.bread = 4;
    noteFullStore(x.w, x.p, act('work'), x.gran);
    expect(x.p.failures[fullStoreKey(x.gran.id)]?.reason, 'item keys sorted, each with its tick').toBe('no room:bread@' + x.w.tick + '+grain@' + x.w.tick);
  });

  it('moving anything into the store afterwards forgets the memory', () => {
    const x = granaryScene();
    tryDeposit(x);
    expect(x.p.failures[fullStoreKey(x.gran.id)]).toBeDefined();
    x.gran.store.items.grain = 0; // somebody took the grain out (staged)
    noCooldowns(x.p);
    x.w.tick += 100;
    x.p.failures[fullStoreKey(x.gran.id)].tick = x.w.tick; // still fresh, so the offer is held back
    expect(offersGranary(x.w, x.p, x.gran)).toBe(false);
    x.w.tick += FULL_STORE_MEMORY;
    expect(offersGranary(x.w, x.p, x.gran)).toBe(true);
    tryDeposit(x);
    expect(lastEnd(x.p)?.outcome).toMatch(/success|partial/);
    expect(x.p.failures[fullStoreKey(x.gran.id)], 'the success cleared it').toBeUndefined();
  });

  it('does nothing in a world below 301, with the switch thrown, or in an authored world', () => {
    const old = granaryScene(298);
    tryDeposit(old);
    expect(Object.keys(old.p.failures).some((k) => Number(k) <= -10_000_000)).toBe(false);
    noCooldowns(old.p);
    expect(offersGranary(old.w, old.p, old.gran), 'as before 301').toBe(true);

    setFullStoreMemory(false);
    const off = granaryScene();
    tryDeposit(off);
    expect(Object.keys(off.p.failures).some((k) => Number(k) <= -10_000_000)).toBe(false);
    noCooldowns(off.p);
    expect(offersGranary(off.w, off.p, off.gran)).toBe(true);
    setFullStoreMemory(true);

    const auth = granaryScene();
    auth.w.settings.dynamics = 'authored';
    expect(foundFullStore(auth.w, auth.p, auth.gran.id, { grain: 1 })).toBe(false);
  });

  it('a person whose failure memory holds a full store still saves, loads and continues exactly the same', () => {
    const x = granaryScene();
    tryDeposit(x);
    const key = fullStoreKey(x.gran.id);
    const copy = deserializeWorld(serializeWorld(x.w));
    const q = copy.persons.find((m) => m.id === x.p.id)!;
    expect(q.failures[key]?.reason).toBe(x.p.failures[key].reason);
    expect(Object.keys(refusedGoods(q.failures[key].reason))).toEqual(['grain']);
    for (let i = 0; i < 300; i++) { stepWorld(x.w); stepWorld(copy); }
    expect(serializeWorld(copy)).toBe(serializeWorld(x.w));
    expect(conservationReport(x.w).ok).toBe(true);
  });

  it('the livestock station deposit is not offered again either (staged barn that filled after she saw it)', () => {
    const s = stage('refusal-memory-barn'), w = s.w;
    w.settings.dynamics = 'rich';
    w.settings.rulesVersion = CURRENT_RULES_VERSION;
    const ada = addPerson(s, 'Ada', 40.5, 26.5, { age: 30, hunger: 95, thirst: 95, energy: 95, inv: { grain: 6 } });
    const home = building(s, 'hut', 40, 24, ada.hhId, { grain: 4 });
    w.households.find((h) => h.id === ada.hhId)!.homeId = home.id;
    const pen = building(s, 'barn', 36, 30, ada.hhId, {});
    const pigs = [0, 1].map((i) => { const a = makeFarmAnimal(w, pen.doorX, pen.doorY, 'pig', i ? 'm' : 'f'); Object.assign(a.sheep!, { hhId: ada.hhId, housing: pen.id, food: 40, water: 2, tether: { x: pen.doorX, y: pen.doorY, condition: 100 } }); return a; });
    done(s);
    w.tick = 3 * DAY + 900;
    learn(w, ada, home, pen, ...pigs);
    const key = `farm_store:${pen.id}:grain`;
    const offered = () => generateOptions(w, ada, true, true).options.some((o) => o.key === key);
    expect(offered(), 'she believes the trough is empty').toBe(true);
    pen.store.items.grain = roomFor(pen.store.items, pen.store.cap, 'grain'); // it filled while she was away
    const o = generateOptions(w, ada, true, true).options.find((q) => q.key === key)!;
    startActivity(w, ada, o.make!()!);
    finish(w, ada);
    expect(lastEnd(ada)?.detail).toBe('no room');
    expect(Object.keys(refusedGoods(ada.failures[fullStoreKey(pen.id)]?.reason ?? ''))).toEqual(['grain']);
    noCooldowns(ada);
    // she is now beside the barn and has re-seen it full, which already hides the offer by itself: put the old belief back to isolate the memory
    learn(w, ada, pen);
    ada.beliefs[pen.id].items = {};
    expect(offered(), 'held back by her own memory although her belief says empty').toBe(false);
    expect(generateOptions(w, ada, true, true).blocked.some((b) => b.targetId === pen.id && b.blocked === FULL_STORE_BLOCK)).toBe(true);
  });
});

// ───────────────────────── part crop ─────────────────────────

/** A plot she knows is ripe with grain and no seed left; her pack has room for one seed and for no grain (staged). */
function cropScene(version = CURRENT_RULES_VERSION) {
  const x = hungryHarvestScene(version, { wood: 5, water: 1, seeds: 1 });
  x.p.needs.hunger = 95;
  x.plot.seedStock = 0;
  observe(x.w, x.p, x.plot);
  return x;
}
const offersHarvest = (w: World, p: Person) => generateOptions(w, p, true, true).options.some((o) => o.kind === 'harvest');
function harvestOnce(x: ReturnType<typeof cropScene>): void {
  const o = generateOptions(x.w, x.p, true, true).options.find((q) => q.kind === 'harvest');
  expect(o, 'the harvest is on offer').toBeDefined();
  startActivity(x.w, x.p, o!.make!()!);
  finish(x.w, x.p, 900);
}

describe('rules 301 part crop: no discretionary harvest that took nothing', () => {
  it('the first harvest is offered, takes nothing, and the refusal is kept on the fixed personal key', () => {
    const x = cropScene();
    expect(invRoom(x.w, x.p, 'grain')).toBe(0);
    expect(invRoom(x.w, x.p, 'seeds')).toBe(1);
    expect(offersHarvest(x.w, x.p), 'the belief shows grain stock and cannot show that there is no seed').toBe(true);
    harvestOnce(x);
    expect(lastEnd(x.p)?.outcome).toBe('failed');
    expect(lastEnd(x.p)?.detail).toBe('cannot carry any more');
    expect(x.p.failures[HARVEST_ROOM_KEY]?.reason).toBe('cannot carry any more');
    expect(x.p.failures[x.plot.id], 'not on the plot').toBeUndefined();
    expect(HARVEST_ROOM_KEY).toBe(-2001); // -2000 is breaking new ground
  });

  it('the next discretionary harvest, at this or another plot, is not offered while the pack still has no room for grain', () => {
    const x = cropScene();
    harvestOnce(x);
    x.p.cooldowns = {};
    expect(offersHarvest(x.w, x.p)).toBe(false);
    const other = createPlot(x.w, 44, 42, x.p.hhId); other.state = 'ripe'; other.progress = 1; other.stock = 4; other.seedStock = 0; other.ripeTick = x.w.tick;
    observe(x.w, x.p, other);
    expect(generateOptions(x.w, x.p, true, true).options.filter((o) => o.kind === 'harvest').length).toBe(0);
    expect(generateOptions(x.w, x.p, true, true).blocked.some((b) => b.kind === 'harvest' && /took nothing/.test(b.blocked ?? ''))).toBe(true);
  });

  it('it clears itself the moment the pack has room for a grain, and it ages out after 400 ticks', () => {
    const x = cropScene();
    harvestOnce(x);
    x.p.cooldowns = {};
    x.p.inv.wood = 0; // she put the wood down
    expect(invRoom(x.w, x.p, 'grain')).toBeGreaterThan(0);
    expect(offersHarvest(x.w, x.p)).toBe(true);
    x.p.inv.wood = 5;
    x.p.inv.water = 1;
    expect(invRoom(x.w, x.p, 'grain')).toBe(0);
    expect(offersHarvest(x.w, x.p)).toBe(false);
    x.w.tick = x.p.failures[HARVEST_ROOM_KEY].tick + HARVEST_ROOM_MEMORY;
    expect(offersHarvest(x.w, x.p), 'a full pack that is still full 400 ticks later gets one more try').toBe(true);
  });

  it('the hungry-harvest offer is unchanged: a hungry person with room for a grain is still offered the ripe household crop', () => {
    const x = cropScene();
    harvestOnce(x);
    x.p.cooldowns = {};
    x.p.inv = { water: 3 };
    x.p.needs.hunger = 10;
    const hungry = generateOptions(x.w, x.p, true, true).options.find((o) => o.kind === 'harvest');
    expect(hungry?.label).toBe('Harvest food from the ripe crop');
  });

  it('a seed that is there is still taken: a harvest that takes seed is not a refusal', () => {
    const x = cropScene();
    x.plot.seedStock = 1;
    observe(x.w, x.p, x.plot);
    harvestOnce(x);
    expect(lastEnd(x.p)?.outcome).toBe('success');
    expect(x.p.failures[HARVEST_ROOM_KEY]).toBeUndefined();
    expect(x.p.inv.seeds).toBe(2);
  });

  it('does nothing in a world below 301 or with the switch thrown', () => {
    const old = cropScene(298);
    harvestOnce(old);
    expect(old.p.failures[HARVEST_ROOM_KEY]).toBeUndefined();
    old.p.cooldowns = {};
    expect(offersHarvest(old.w, old.p)).toBe(true);
    setHarvestRoom(false);
    const off = cropScene();
    harvestOnce(off);
    expect(off.p.failures[HARVEST_ROOM_KEY]).toBeUndefined();
    off.p.cooldowns = {};
    expect(offersHarvest(off.w, off.p)).toBe(true);
  });
});

// ───────────────────────── a plan whose deposit step is held back ─────────────────────────
// The brief's stop condition: "a stock plan thrashes when its deposit step is blocked". A winter food reserve takes grain to the granary
// (intent.ts stockStep, key `bring:<granary>:grain`); the step is only an option the plan tilts, so a held-back offer must leave the plan
// alone (no re-adoption, no flip between set aside and resumed) and must not make the person keep walking to a store she found full.
describe('rules 301: a stock plan whose granary step is held back does not thrash', () => {
  function run(memory: boolean) {
    setFullStoreMemory(memory);
    const w: World = testKit.flatWorld(settingsFor('refusal-plan', { scene: 'natural', dynamics: 'rich', rulesVersion: CURRENT_RULES_VERSION }));
    const ann = testKit.addPerson(w, new RNG(29), { name: 'Ann', x: 40.5, y: 40.5, hunger: 92, thirst: 92, energy: 92 });
    const home = createBuilding(w, 'hut', 41, 40, ann.hhId);
    w.households.find((h) => h.id === ann.hhId)!.homeId = home.id;
    addItem(home.store.items, 'berries', 2);
    addItem(ann.inv, 'grain', 9);
    const gran = createBuilding(w, 'granary', 46, 40, 0);
    observe(w, ann, makeSource(w, 'berry_bush', 38, 41, 30));
    testKit.finish(w, 'natural');
    ann.cooldowns.trade = 1e12;
    w.tick = 15000; // inside the two days before winter: the 'season' cue
    updateEnvironment(w);
    observe(w, ann, gran); // she believes it has room
    addItem(gran.store.items, 'grain', roomFor(gran.store.items, gran.store.cap, 'grain')); // it is full (a ledger mismatch is fine here: nothing checks conservation)
    const refusals: number[] = [];
    const seen = new Map<number, string[]>();
    w.hooks = { onActivityEnd: (p, a, outcome, detail) => { if (p.id === ann.id && a.kind === 'deposit' && a.targetId === gran.id && outcome === 'failed' && detail === 'no room') refusals.push(w.tick); } };
    for (let i = 0; i < 1500; i++) {
      addItem(gran.store.items, 'grain', roomFor(gran.store.items, gran.store.cap, 'grain')); // a live granary spoils grain and makes room: keep it full (staged)
      stepWorld(w);
      for (const q of ann.intentions) if (q.kind === 'stock') { const h = seen.get(q.id) ?? []; if (h[h.length - 1] !== q.status) h.push(q.status); seen.set(q.id, h); }
    }
    return { refusals, plans: [...seen.entries()], setAside: ann.intentions.filter((q) => q.kind === 'stock').map((q) => q.setAside ?? 0) };
  }
  it('keeps one plan, never flips it back and forth, and is never back at the full granary within the memory', () => {
    const without = run(false);
    const withMemory = run(true);
    const gaps = (r: number[]) => r.slice(1).map((t, i) => t - r[i]);
    expect(without.refusals.length, 'without the memory she goes again and again').toBeGreaterThanOrEqual(2);
    expect(withMemory.refusals.length).toBeGreaterThanOrEqual(1);
    expect(withMemory.refusals.length).toBeLessThanOrEqual(without.refusals.length);
    for (const g of gaps(withMemory.refusals)) expect(g, 'never back within the memory').toBeGreaterThanOrEqual(FULL_STORE_MEMORY);
    expect(withMemory.plans.length, 'no re-adoption: at most the plan that was taken on').toBeLessThanOrEqual(Math.max(1, without.plans.length));
    for (const [, history] of withMemory.plans) expect(history.length, `plan statuses ${history.join('>')}`).toBeLessThanOrEqual(3);
    for (const n of withMemory.setAside) expect(n).toBeLessThanOrEqual(3);
    setFullStoreMemory(true);
  });
});
