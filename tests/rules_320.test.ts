// Rules 320: a full store, food spoken for, and food that spoils sooner. Staged checks, not a spontaneous run.
import { afterEach, describe, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { parseIntervention } from '../scripts/lab/lab';
import { newActivity, startActivity, stepActivity } from '../src/sim/activities';
import { createSite, makeHousePile } from '../src/sim/buildings';
import { conservationReport, expireReservations, pickFood, transfer } from '../src/sim/economy';
import { stepWorld } from '../src/sim/world';
import { decide, generateOptions } from '../src/sim/decision';
import { settleIntentions } from '../src/sim/intent';
import { cancelMeal } from '../src/sim/meals';
import {
  overflowChoice,
  OVERFLOW_PILE,
  OVERFLOW_SITE,
  OVERFLOW_STORE,
  RULES_320_PARTS,
  STORE_FULL,
  availableStoreFood,
  claimStoreFood,
  holdMealFood,
  setRules320,
} from '../src/sim/rules_320';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import type { Intention, ItemKind, Items, Meal, Person, World } from '../src/sim/types';
import { addPerson, building, done, learn, site, stage, type Stage } from './helpers/kit';

function rich(name: string, version = CURRENT_RULES_VERSION): Stage {
  const s = stage(name);
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: version };
  return s;
}

function runHere(w: World, p: Person, targetId: number, items: Partial<Record<ItemKind, number>>, data: Record<string, unknown> = {}): void {
  const a = newActivity(w, p, {
    kind: 'deposit', label: 'Putting it down', goal: 'staged', targetId, targetType: 'building',
    here: true, utility: 10, minCommit: 1, maxTicks: 80, data: { items, ...data },
  });
  startActivity(w, p, a);
  for (let n = 0; n < 40 && p.activity; n++) stepActivity(w, p);
}

function stockPlan(w: World, homeId: number): Intention {
  return {
    id: w.nextId++, kind: 'stock', goal: 'put food by for the winter', since: 0, until: w.tick + 5000, status: 'active',
    reason: 'staged', setAside: 0, aboutId: homeId, wants: {}, makes: '', reserve: 50, cue: 'season',
    sheltered: 0, worked: 0, ended: 0, step: '', stepKind: 'none', stepTarget: 0, stepItem: null, stepKey: null, blocked: '',
  };
}

afterEach(() => setRules320(true));

describe('rules 320 stays supported', () => {
  it('is registered, supported, and removable in the lab', () => {
    expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(320);
    expect(SUPPORTED_RULES_VERSIONS).toContain(320);
    expect(RULES_320_PARTS).toEqual(['overflow', 'claim', 'spoil']);
    for (const arm of ['rich-no-320', ...RULES_320_PARTS.map((k) => 'rich-no-320-' + k)]) expect(parseIntervention(arm).spec).toBe(arm);
  });
});

describe('part overflow: a full store is not the end of the load', () => {
  it('routes the rest to another known store, and says the first one is full', () => {
    const s = rich('overflow-store');
    const p = addPerson(s, 'Ada', 20, 20, { inv: { wood: 2 } });
    const home = building(s, 'lean_to', 22, 22, p.hhId, { stone: 4 });
    const store = building(s, 'storehouse', 30, 30);
    done(s);
    learn(s.w, p, home, store);
    runHere(s.w, p, home.id, { wood: 2 });
    expect(p.inv.wood).toBe(2);
    expect(p.log.some((l) => l.text === STORE_FULL)).toBe(true);
    const ctx = generateOptions(s.w, p, true, true);
    const opt = ctx.options.find((o) => o.key === `overflow:${store.id}`);
    expect(opt?.goal).toBe(OVERFLOW_STORE);
    expect(opt?.label).toBe('Leave the rest at the other store');
    expect(ctx.blocked.some((o) => o.targetId === home.id && o.blocked === STORE_FULL)).toBe(true);
    expect(ctx.blocked.some((o) => o.blocked === 'remembers it being full')).toBe(false);
    expect(opt?.make).toBeTypeOf('function');
    const act = opt!.make!();
    expect(act?.data.overflow).toBe(true);
    startActivity(s.w, p, act!);
    for (let n = 0; n < 400 && p.activity; n++) stepActivity(s.w, p);
    expect(store.store.items.wood ?? 0).toBe(2);
    expect(p.inv.wood ?? 0).toBe(0);
    expect(s.w.overflows).toBeUndefined();
  });

  it('uses the household pile when no other store has room', () => {
    const s = rich('overflow-pile');
    const p = addPerson(s, 'Ada', 20, 20, { inv: { wood: 2 } });
    const home = building(s, 'lean_to', 22, 22, p.hhId, { stone: 4 });
    done(s);
    const pile = makeHousePile(s.w, 26, 26, { stone: 1 }, 'ours');
    expect(pile).toBeTruthy();
    learn(s.w, p, home, pile!);
    runHere(s.w, p, home.id, { wood: 2 });
    const ctx = generateOptions(s.w, p, true, true);
    const opt = ctx.options.find((o) => o.key === `overflow:${pile!.id}`);
    expect(opt?.goal).toBe(OVERFLOW_PILE);
    expect(opt?.label).toBe('Leave the rest on our pile');
  });

  it('takes the rest to a site that still needs it', () => {
    const s = rich('overflow-site');
    const p = addPerson(s, 'Ada', 20, 20, { inv: { wood: 2 } });
    const home = building(s, 'lean_to', 22, 22, p.hhId, { stone: 4 });
    const hut = site(s, 'hut', 28, 28, p.hhId, p.id);
    done(s);
    learn(s.w, p, home, hut);
    runHere(s.w, p, home.id, { wood: 2 });
    const ctx = generateOptions(s.w, p, true, true);
    const opt = ctx.options.find((o) => o.key === `overflow:${hut.id}`);
    expect(opt?.goal).toBe(OVERFLOW_SITE);
    expect(opt?.label).toBe('Take the rest to the site');
  });

  it('does nothing below 320 or with the part thrown, and still says a food store is remembered full', () => {
    const lay = (version: number) => {
      const s = rich('overflow-off-' + version, version);
      const p = addPerson(s, 'Ada', 20, 20, { inv: { berries: 4 } });
      const home = building(s, 'lean_to', 22, 22, p.hhId, { stone: 4 });
      done(s);
      learn(s.w, p, home);
      return { s, p, home };
    };
    const old = lay(319);
    runHere(old.s.w, old.p, old.home.id, { berries: 2 });
    expect(old.s.w.overflows).toBeUndefined();
    expect(old.p.log.some((l) => l.text === STORE_FULL)).toBe(false);
    expect(generateOptions(old.s.w, old.p, true, true).blocked.some((o) => o.blocked === 'remembers it being full')).toBe(true);
    const off = lay(320);
    setRules320(false, 'overflow');
    runHere(off.s.w, off.p, off.home.id, { berries: 2 });
    expect(off.s.w.overflows).toBeUndefined();
    expect(generateOptions(off.s.w, off.p, true, true).options.some((o) => o.key.startsWith('overflow:'))).toBe(false);
  });
});

describe('part claim: store food another person already counted on', () => {
  it('a called meal speaks for the home store, and calling it off lets the food go', () => {
    const s = rich('claim-meal');
    const host = addPerson(s, 'Ada', 20, 20, { inv: {} });
    const mate = addPerson(s, 'Bea', 21, 20, { hh: host.hhId });
    const home = building(s, 'hut', 24, 24, host.hhId, { berries: 3 });
    done(s);
    const hh = s.w.households.find((h) => h.id === host.hhId)!;
    hh.homeId = home.id;
    const meal: Meal = {
      id: s.w.nextId++, host: host.id, placeId: home.id, placeName: 'home', x: 24, y: 24, created: 0, at: s.w.tick + 400,
      invited: [mate.id], accepted: [], arrived: [], ate: [], missed: {}, table: {}, servings: 0, reserved: 0, status: 'inviting', end: '',
    };
    s.w.meals.push(meal);
    holdMealFood(s.w, host, meal);
    expect(availableStoreFood(s.w, home.id, mate.id, 'berries')).toBe(1);
    expect(availableStoreFood(s.w, home.id, host.id, 'berries')).toBe(3);
    cancelMeal(s.w, meal, 'staged');
    expect(availableStoreFood(s.w, home.id, mate.id, 'berries')).toBe(3);
    expect(claimStoreFood(s.w, host.id, building(s, 'storehouse', 40, 40).id, 'berries', 1, 100, 'meal', 0, meal.id)).toBe(0);
  });

  it('care food and a winter reserve stay spoken for, and the reserve ends with the plan', () => {
    const s = rich('claim-care');
    const carer = addPerson(s, 'Ada', 20, 20, { inv: { berries: 2, milk: 2 } });
    const child = addPerson(s, 'Bea', 21, 20, { hh: carer.hhId, age: 6 });
    const other = addPerson(s, 'Cara', 21, 21, { hh: carer.hhId });
    const home = building(s, 'hut', 24, 24, carer.hhId);
    done(s);
    learn(s.w, carer, home);
    const plan = stockPlan(s.w, home.id);
    carer.intentions.push(plan);
    runHere(s.w, carer, home.id, { berries: 2 }, { careStore: true, careRecipient: child.id, careOwner: carer.hhId });
    runHere(s.w, carer, home.id, { milk: 2 });
    expect(home.store.items.berries).toBe(2);
    expect(availableStoreFood(s.w, home.id, other.id, 'berries')).toBe(0);
    expect(availableStoreFood(s.w, home.id, child.id, 'berries')).toBe(2);
    expect(availableStoreFood(s.w, home.id, other.id, 'milk')).toBe(0);
    expect(availableStoreFood(s.w, home.id, carer.id, 'milk')).toBe(2);
    plan.until = s.w.tick - 1;
    settleIntentions(s.w, carer);
    expect(plan.status).not.toBe('active');
    expect(availableStoreFood(s.w, home.id, other.id, 'milk')).toBe(2);
    expect(availableStoreFood(s.w, home.id, other.id, 'berries')).toBe(0);
  });

  it('a store claim round-trips, and a world below 320 cannot carry one', () => {
    const s = rich('claim-save');
    const owner = addPerson(s, 'Ada', 20, 20);
    const other = addPerson(s, 'Bea', 21, 20, { hh: owner.hhId });
    const home = building(s, 'hut', 24, 24, owner.hhId, { berries: 3 });
    done(s);
    const id = claimStoreFood(s.w, owner.id, home.id, 'berries', 2, 500, 'meal', 0, 7);
    expect(id).toBeGreaterThan(0);
    s.w.overflows = [{ person: owner.id, from: home.id, items: { wood: 1 }, until: s.w.tick + 100 }];
    const back = deserializeWorld(serializeWorld(s.w));
    expect(serializeWorld(back)).toBe(serializeWorld(s.w));
    expect(availableStoreFood(back, home.id, other.id, 'berries')).toBe(1);
    expect(back.overflows?.[0]?.items.wood).toBe(1);
    s.w.settings.rulesVersion = 319;
    expect(() => deserializeWorld(serializeWorld(s.w))).toThrow(/store claim before rules 320/);
  });

  it('eating at the hut stops at the one berry a housemate has not spoken for', () => {
    const s = rich('claim-eat');
    const host = addPerson(s, 'Ada', 20, 20, { inv: {} });
    const mate = addPerson(s, 'Ben', 21, 20, { hh: host.hhId, inv: {} });
    const home = building(s, 'hut', 20, 20, host.hhId, { berries: 3 });
    done(s);
    claimStoreFood(s.w, host.id, home.id, 'berries', 2, 500, 'meal', 0, 7);
    expect(availableStoreFood(s.w, home.id, mate.id, 'berries')).toBe(1);
    mate.needs.hunger = 10;
    startActivity(s.w, mate, newActivity(s.w, mate, {
      kind: 'eat_store', label: 'Eating at home', goal: 'food', targetId: home.id, targetType: 'building', here: true,
    }));
    expect(mate.inv.berries ?? 0).toBe(1);
    expect(home.store.items.berries).toBe(2);
  });
});

describe('a store collapsing after a deposit', () => {
  function setup(mode: 'claim' | 'overflow', version = CURRENT_RULES_VERSION, housemateAge = 6, cargo: Items = {}) {
    const s = rich('saved-' + mode, version), w = s.w;
    const care = mode === 'claim';
    const p = addPerson(s, 'P', 20, 20, { inv: care ? { berries: 2 } : { wood: 2 } });
    const q = addPerson(s, 'Q', 21, 20, { hh: p.hhId, age: housemateAge, inv: cargo });
    const b = building(s, care ? 'hut' : 'lean_to', 22, 22, p.hhId, care ? {} : { stone: 4 });
    const other = building(s, 'hut', 40, 20, p.hhId, { fish: 2 });
    done(s);
    learn(w, p, b, other);
    const intact = claimStoreFood(w, q.id, other.id, 'fish', 2, 700, 'care', q.id);
    runHere(w, p, b.id, care ? { berries: 2 } : { wood: 2 },
      care ? { careStore: true, careRecipient: q.id, careOwner: p.hhId } : {});
    if (care) expect([...w.reservations.values()]).toContainEqual(expect.objectContaining({ kind: 'store', target: b.id, amount: 1 }));
    else expect(w.overflows).toContainEqual(expect.objectContaining({ from: b.id, items: { wood: 2 } }));
    p.cooldowns.pause = q.cooldowns.pause = 1e12;
    b.condition = 1e-8;
    return { w, b, p, other, intact };
  }

  it('preserves the refused load when a housemate later dismantles the emptied lean-to', () => {
    const { w, p, b, other } = setup('overflow', 322, 35);
    const housemate = w.persons[1];
    housemate.x = b.doorX; housemate.y = b.doorY;
    w.households[0].homeId = other.id;
    learn(w, housemate, b, other);
    const clear = generateOptions(w, housemate, true, true).options.find(o => o.key === 'clear-lean-to:' + b.id);
    expect(clear?.make).toBeDefined();
    startActivity(w, housemate, clear!.make!()!);
    for (let n = 0; housemate.activity && n < 800; n++) { w.tick++; stepActivity(w, housemate); }
    expect(w.byId.has(b.id)).toBe(false);
    expect(w.overflows?.[0]).toMatchObject({ person: p.id, removedStore: b.id, items: { wood: 2 } });
    for (const format of [4, 5] as const) {
      const back = deserializeWorld(serializeWorld(w, format));
      expect(back.persons[0].inv.wood).toBe(2);
      expect(conservationReport(back).ok).toBe(true);
    }
  });

  it.each([4, 5] as const)('settles only the dead carrier’s refused cargo and recovers the old record, format %i', format => {
    for (const version of [321, 322]) {
      const { w, b, p, intact } = setup('overflow', version, 35, { berries: 2 });
      const q = w.persons[1];
      runHere(w, q, b.id, { berries: 2 });
      const oldNotes = JSON.parse(serializeWorld(w, format)).world.overflows;
      expect(oldNotes).toHaveLength(2);
      stepWorld(w);
      p.health = 0;
      stepWorld(w);
      expect(w.deceased.some(d => d.id === p.id)).toBe(true);
      expect(w.piles.some(pile => pile.items.wood === 2)).toBe(true);
      expect(w.piles.some(pile => pile.items.stone === 4)).toBe(true);
      expect(q.inv.berries).toBe(2);
      expect(w.overflows).toEqual([{ person: q.id, items: { berries: 2 }, until: 800, removedStore: b.id }]);
      expect(w.reservations.has(intact)).toBe(true);
      const bytes = serializeWorld(w, format);
      const twin = deserializeWorld(bytes);
      const wire = JSON.parse(bytes);
      wire.world.overflows = oldNotes;
      if (version === 321) {
        expect(serializeWorld(deserializeWorld(JSON.stringify(wire)), format)).toBe(bytes);
        wire.world.overflows[0].person = wire.world.nextId++;
      }
      expect(() => deserializeWorld(JSON.stringify(wire))).toThrow(/invalid save/);
      stepWorld(twin);
      stepWorld(w);
      expect(serializeWorld(twin, format)).toBe(serializeWorld(w, format));
      expect(conservationReport(w).ok).toBe(true);
    }
  });

  it.each([4, 5] as const)('recovers a collapsed store’s claim when its beneficiary also died, format %i', format => {
    const { w, b } = setup('claim', 321);
    const before = JSON.parse(serializeWorld(w, format)).world.reservations.__map as [number, {target: number, forId: number}][];
    const claim = before.find(([, r]) => r.target === b.id)!;
    w.persons[1].health = 0;
    stepWorld(w);
    const valid = serializeWorld(w, format), wire = JSON.parse(valid);
    wire.world.reservations.__map.push(claim);
    const back = deserializeWorld(JSON.stringify(wire));
    expect(serializeWorld(back, format)).toBe(valid);
    expect(conservationReport(back).ok).toBe(true);
    claim[1].forId = wire.world.nextId++;
    expect(() => deserializeWorld(JSON.stringify(wire))).toThrow(/invalid save/);
  });

  for (const mode of ['claim', 'overflow'] as const) {
    it.each([4, 5] as const)(mode + ' reconciles at collapse and round-trips format %i', format => {
      const { w, b, p, other, intact } = setup(mode);
      const previous = serializeWorld(w, format);
      const twin = deserializeWorld(previous);
      for (let i = 0; i < 2; i++) {
        stepWorld(w);
        stepWorld(twin);
        expect(w.byId.has(b.id)).toBe(false);
        expect([...w.reservations.values()].some(r => r.target === b.id)).toBe(false);
        expect(w.piles.map(pile => pile.items)).toContainEqual(mode === 'claim' ? { berries: 1 } : { stone: 4 });
        if (mode === 'overflow') {
          expect(w.overflows?.[0]).toEqual({ person: p.id, removedStore: b.id, items: { wood: 2 }, until: 800 });
          expect(overflowChoice(w, p)?.belief?.id).toBe(other.id);
        }
        const bytes = serializeWorld(w, format);
        expect(serializeWorld(twin, format)).toBe(bytes);
        const back = deserializeWorld(bytes);
        expect(serializeWorld(back, format)).toBe(bytes);
        expect(back.persons.find(a => a.id === p.id)!.inv).toEqual(mode === 'claim' ? { berries: 1 } : { wood: 2 });
        expect(back.reservations.get(intact)?.amount).toBe(2);
        expect(conservationReport(back).ok).toBe(true);
      }
      expect(deserializeWorld(previous).byId.has(b.id)).toBe(true);
      w.tick = 800;
      expect(!!overflowChoice(w, p)).toBe(mode === 'overflow');
      w.tick++;
      expect(overflowChoice(w, p)).toBeNull();
      expireReservations(w);
      expect(w.overflows).toBeUndefined();
      expect(w.reservations.has(intact)).toBe(false);
    });

    it.each([4, 5] as const)(mode + ' recovers an evidenced legacy collapse in format %i', format => {
      const { w, b, p, intact } = setup(mode, 321);
      const prior = JSON.parse(serializeWorld(w, format)).world;
      stepWorld(w);
      const wire = JSON.parse(serializeWorld(w, format));
      // Restore exactly the two fields as written by 321 after this transition.
      wire.world.reservations = prior.reservations;
      if (mode === 'overflow') wire.world.overflows = prior.overflows;
      const back = deserializeWorld(JSON.stringify(wire));
      expect(back.settings.rulesVersion).toBe(321);
      expect(back.byId.has(b.id)).toBe(false);
      expect(back.reservations.get(intact)?.amount).toBe(2);
      expect([...back.reservations.values()].some(r => r.target === b.id)).toBe(false);
      if (mode === 'overflow') expect(back.overflows?.[0]).toEqual({ person: p.id, removedStore: b.id, items: { wood: 2 }, until: 800 });
      expect(conservationReport(back).ok).toBe(true);
      expect(serializeWorld(deserializeWorld(serializeWorld(back, format)), format)).toBe(serializeWorld(back, format));
      wire.world.fx = [];
      expect(() => deserializeWorld(JSON.stringify(wire))).toThrow(/invalid save/);
      if (mode === 'overflow') {
        const invalid = JSON.parse(serializeWorld(back, format));
        invalid.world.overflows[0].from = b.id;
        expect(() => deserializeWorld(JSON.stringify(invalid))).toThrow(/invalid save/);
        delete invalid.world.overflows[0].from;
        invalid.world.overflows[0].from = p.id;
        delete invalid.world.overflows[0].removedStore;
        expect(() => deserializeWorld(JSON.stringify(invalid))).toThrow(/invalid save/);
        delete invalid.world.overflows[0].from;
        invalid.world.overflows[0].removedStore = b.id;
        invalid.world.overflows[0].items.wood = -1;
        expect(() => deserializeWorld(JSON.stringify(invalid))).toThrow(/invalid save/);
      }
    });
  }
});

describe('part spoil: eat what will not keep', () => {
  it('prefers milk to dried meat when the fit is the same, and still spares grain', () => {
    const now = rich('spoil-now').w;
    const before = rich('spoil-before', 319).w;
    // Hunger 82 leaves a deficit of 18. Dried meat (22) and milk (14) are the same distance, so dried meat won by being listed first.
    expect(pickFood({ dried_meat: 1, milk: 1 }, 82, before)).toBe('dried_meat');
    expect(pickFood({ dried_meat: 1, milk: 1 }, 82, now)).toBe('milk');
    expect(pickFood({ grain: 2, milk: 1 }, 82, now)).toBe('milk');
    expect(pickFood({ grain: 2 }, 82, now)).toBe('grain');
    setRules320(false, 'spoil');
    expect(pickFood({ dried_meat: 1, milk: 1 }, 82, now)).toBe('dried_meat');
  });
});

it.each([4, 5] as const)('releases the worker slot of a collapsed upgrade during a handover (format %i)', format => {
  const s = rich('collapse-during-handover'), w = s.w;
  const builder = addPerson(s, 'Builder', 23, 23, { age: 35 });
  const giver = addPerson(s, 'Giver', 23, 23, { hh: builder.hhId, age: 40, inv: { berries: 1 } });
  const home = building(s, 'hut', 22, 22, builder.hhId, { fish: 2 });
  done(s);
  const site = createSite(w, 'house', home.x, home.y, builder.hhId, builder.id, { upgradeOf: home.id });
  learn(w, builder, site);
  startActivity(w, builder, newActivity(w, builder, { kind: 'build', label: 'Work on the upgrade',
    goal: 'shelter', targetId: site.id, targetType: 'site', here: true }));
  expect([...w.reservations.values()]).toContainEqual(expect.objectContaining({ kind: 'slot', target: site.id }));
  startActivity(w, giver, newActivity(w, giver, { kind: 'give', label: 'Hand over a berry',
    goal: 'care', targetId: builder.id, targetType: 'person', here: true, data: { items: { berries: 1 } } }));
  expect(builder.cooldowns.pause).toBeGreaterThan(w.tick + 1);
  home.condition = 1e-8;
  stepWorld(w);
  expect(w.byId.has(site.id)).toBe(false);
  expect([...w.reservations.values()].some(r => r.target === site.id)).toBe(false);
  const twin = deserializeWorld(serializeWorld(w, format));
  for (let i = 0; i < 20; i++) { stepWorld(w); stepWorld(twin); }
  expect(serializeWorld(twin, format)).toBe(serializeWorld(w, format));
  expect(conservationReport(w).ok).toBe(true);
});

it('ranks a refused load using remembered room until the carrier reaches the other store', () => {
  const s = rich('remote-overflow', 322), w = s.w;
  const p = addPerson(s, 'P', 21, 20, { age: 35, hunger: 90, inv: { berries: 2 } });
  const donor = addPerson(s, 'D', 61, 40, { age: 36, inv: { grain: 6 } });
  const first = building(s, 'lean_to', 22, 20, p.hhId, { stone: 4 });
  const next = building(s, 'lean_to', 60, 39, p.hhId, { stone: 2 });
  done(s);
  p.x = next.doorX; p.y = next.doorY; learn(w, p, next);
  p.x = first.doorX; p.y = first.doorY; learn(w, p, first);
  runHere(w, p, first.id, { berries: 2 });
  const full = deserializeWorld(serializeWorld(w));
  const store = full.buildings.find(b => b.id === next.id)!;
  expect(transfer(full, full.persons[1].inv, store.store.items, store.store.cap, 'grain', 6,
    'person:' + donor.id, 'building:' + store.id, 'put away')).toBe(6);
  for (const live of [w, full]) {
    const carrier = live.persons[0];
    expect(carrier.beliefs[next.id].items).toEqual({ stone: 2 });
    decide(live, carrier, 'take the rest elsewhere');
    expect(carrier.activity?.data.optKey).toBe('overflow:' + next.id);
    for (let i = 0; i < 1000 && carrier.activity; i++) { live.tick++; stepActivity(live, carrier); }
    expect(carrier.activity).toBeNull();
    const arrived = live.buildings.find(b => b.id === next.id)!;
    expect(carrier.beliefs[next.id].items).toEqual(arrived.store.items);
    expect(carrier.inv.berries ?? 0).toBe(live === full ? 2 : 0);
    expect(arrived.store.items.berries ?? 0).toBe(live === full ? 0 : 2);
    expect(conservationReport(live).ok).toBe(true);
  }
});
