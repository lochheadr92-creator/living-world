// Rules 320: a full store, food spoken for, and food that spoils sooner. Staged checks, not a spontaneous run.
import { afterEach, describe, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { parseIntervention } from '../scripts/lab/lab';
import { newActivity, startActivity, stepActivity } from '../src/sim/activities';
import { makeHousePile } from '../src/sim/buildings';
import { pickFood } from '../src/sim/economy';
import { generateOptions } from '../src/sim/decision';
import { settleIntentions } from '../src/sim/intent';
import { cancelMeal } from '../src/sim/meals';
import {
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
import type { Intention, ItemKind, Meal, Person, World } from '../src/sim/types';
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
