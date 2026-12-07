// Rules 319: dusk, the low-fire fetch, and standing under the lean-to. Staged checks, not a spontaneous run.
import { afterEach, describe, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { newActivity, startActivity } from '../src/sim/activities';
import { makeHousePile } from '../src/sim/buildings';
import { DAY, START_FRAC } from '../src/sim/constants';
import { because, generateOptions, rankOptions } from '../src/sim/decision';
import { dayFraction, lightAt } from '../src/sim/environment';
import { putBelief } from '../src/sim/knowledge';
import { makeCtx } from '../src/sim/optutil';
import type { Option } from '../src/sim/optutil';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import {
  DUSK_AWAY,
  DUSK_AWAY_PULL,
  DUSK_COMPANY,
  DUSK_FIRE,
  DUSK_SHELTER,
  DUSK_STAY_PULL,
  FIRE_FULL,
  LEAN_TO_FULL,
  LOW_FIRE_REASON,
  RULES_319_PARTS,
  duskPull,
  isDusk,
  setRules319,
} from '../src/sim/rules_319';
import { makeSource } from '../src/sim/sources';
import type { Intention, Person, World } from '../src/sim/types';
import { addPerson, building, done, learn, site, stage, type Stage } from './helpers/kit';

function rich(name: string, version = CURRENT_RULES_VERSION): Stage {
  const s = stage(name);
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: version };
  return s;
}

/** Put the clock on a day fraction and the light on the curve, unless a light is given. */
function setFrac(w: World, frac: number, light?: number): void {
  let tick = Math.round((frac - START_FRAC) * DAY);
  if (tick < 0) tick += DAY;
  w.tick = tick;
  w.light = light ?? lightAt(dayFraction(w.tick));
}

function opt(partial: Partial<Option> & Pick<Option, 'kind' | 'key' | 'util'>): Option {
  return {
    label: partial.key,
    goal: 'staged',
    need: null,
    parts: [],
    eta: 30,
    targetId: 0,
    make: () => null,
    ...partial,
  };
}

function planWantingWood(w: World): Intention {
  return {
    id: w.nextId++, kind: 'shelter', goal: 'build our home', since: 0, until: 4800, status: 'active',
    reason: 'declared staged plan', setAside: 0, aboutId: 0, wants: { wood: 2 }, makes: '',
    sheltered: 0, worked: 0, ended: 0, step: '', stepKind: 'none', stepTarget: 0, stepItem: null, stepKey: null, blocked: '',
  };
}

function fed(p: Person): void {
  p.needs.hunger = 95;
  p.needs.thirst = 95;
  p.needs.energy = 90;
  p.needs.warmth = 80;
  p.needs.safety = 90;
  p.needs.social = 70;
}

afterEach(() => setRules319(true));

describe('rules 319 stays supported', () => {
  it('is registered and supported', () => {
    expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(319);
    expect(SUPPORTED_RULES_VERSIONS).toContain(319);
    expect(RULES_319_PARTS).toEqual(['dusk', 'fetch', 'stand']);
  });
});

describe('part dusk: adults wind down when the light is dusk', () => {
  it('reads the dusk window and the light curve, and not dawn or noon light', () => {
    const s = rich('dusk-light');
    const p = addPerson(s, 'Ada', 20, 20, { age: 30 });
    done(s);
    setFrac(s.w, 0.76);
    expect(dayFraction(s.w.tick)).toBeGreaterThanOrEqual(0.74);
    expect(dayFraction(s.w.tick)).toBeLessThan(0.84);
    expect(isDusk(s.w)).toBe(true);
    s.w.light = 1;
    expect(isDusk(s.w)).toBe(false);
    setFrac(s.w, 0.28);
    expect(isDusk(s.w)).toBe(false);
    setFrac(s.w, 0.5);
    expect(isDusk(s.w)).toBe(false);
    s.w.settings = { ...s.w.settings, rulesVersion: 318 };
    setFrac(s.w, 0.76);
    expect(isDusk(s.w)).toBe(false);
    s.w.settings = { ...s.w.settings, dynamics: 'authored', rulesVersion: 319 };
    expect(isDusk(s.w)).toBe(false);
    setRules319(false, 'dusk');
    s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: 319 };
    expect(isDusk(s.w)).toBe(false);
    void p;
  });

  it('lowers a distant outdoor job and raises the fire, shelter and close company for an adult or an elder', () => {
    const s = rich('dusk-score');
    const p = addPerson(s, 'Ada', 20, 20, { age: 30, hunger: 100, thirst: 100, energy: 90 });
    done(s);
    setFrac(s.w, 0.76);
    fed(p);
    p.mood = undefined;
    putBelief(p, { id: s.w.nextId++, kind: 'water', x: p.x, y: p.y, amount: 8, max: 8, seen: s.w.tick, src: 'seen', from: 0, learned: s.w.tick });
    putBelief(p, { id: s.w.nextId++, kind: 'berry_bush', x: p.x + 1, y: p.y, amount: 4, max: 4, seen: s.w.tick, src: 'seen', from: 0, learned: s.w.tick });
    const near = s.w.nextId++;
    putBelief(p, { id: near, kind: 'building', x: p.x + 2, y: p.y, amount: 0, max: 0, seen: s.w.tick, src: 'seen', from: 0, learned: s.w.tick });
    const farId = s.w.nextId++;
    putBelief(p, { id: farId, kind: 'building', x: p.x + 30, y: p.y, amount: 0, max: 0, seen: s.w.tick, src: 'seen', from: 0, learned: s.w.tick });
    const ctx = makeCtx(s.w, p, true);
    const far = opt({ kind: 'gather', key: 'gather:far', util: 50, eta: 80, scopeEstimate: { walk: 60, work: 10, amount: 1, item: 'wood' } });
    const fire = opt({ kind: 'fuel_fire', key: 'fuel:near', util: 42, eta: 20, tag: 'fire' });
    const bed = opt({ kind: 'sleep', key: 'sleep:1', util: 10, need: 'energy' });
    const company = opt({ kind: 'socialize', key: 'talk:near', util: 10, targetId: near });
    const distantTalk = opt({ kind: 'socialize', key: 'talk:far', util: 10, targetId: farId });
    ctx.options = [far, fire, bed, company, distantTalk];
    const ranked = rankOptions(ctx);
    expect(far.duskReason).toBe(DUSK_AWAY);
    expect(duskPull(s.w, p, far)).toBe(DUSK_AWAY_PULL);
    expect(fire.duskReason).toBe(DUSK_FIRE);
    expect(bed.duskReason).toBe(DUSK_SHELTER);
    expect(company.duskReason).toBe(DUSK_COMPANY);
    expect(duskPull(s.w, p, company)).toBe(DUSK_STAY_PULL);
    expect(distantTalk.duskReason).toBeUndefined();
    expect(ranked[0].key).toBe('fuel:near');
    expect(because(fire)).toContain(DUSK_FIRE);
    const youth = addPerson(s, 'Pip', 21, 20, { age: 14 });
    expect(duskPull(s.w, youth, far)).toBe(0);
    const child = addPerson(s, 'Nan', 21, 21, { age: 8 });
    expect(duskPull(s.w, child, fire)).toBe(0);
    const elder = addPerson(s, 'Eve', 22, 20, { age: 70 });
    const again = opt({ kind: 'haul', key: 'haul:far', util: 20, eta: 90, scopeEstimate: { walk: 70, work: 10, amount: 1, item: 'wood' } });
    expect(duskPull(s.w, elder, again)).toBe(DUSK_AWAY_PULL);
    const cutting = opt({ kind: 'tree_work', key: 'tree_cutting:1', util: 40, eta: 80, targetId: farId });
    expect(duskPull(s.w, p, cutting)).toBe(DUSK_AWAY_PULL);
    expect(cutting.duskReason).toBe(DUSK_AWAY);
    const nearPlant = opt({ kind: 'tree_work', key: 'plant_tree:near', util: 40, eta: 40, targetId: near });
    expect(duskPull(s.w, p, nearPlant)).toBe(0);
    setRules319(false, 'dusk');
    const off = opt({ kind: 'gather', key: 'gather:off', util: 50, eta: 80, scopeEstimate: { walk: 60, work: 10, amount: 1, item: 'wood' } });
    expect(duskPull(s.w, p, off)).toBe(0);
  });
});

describe('part fetch: an empty pack goes for the fire it knows', () => {
  function scene(name: string, version = CURRENT_RULES_VERSION) {
    const s = rich(name, version);
    const p = addPerson(s, 'Ada', 20, 20, { age: 30 });
    done(s);
    fed(p);
    const fire = building(s, 'fire', 22, 20, 0);
    fire.fuel = 40;
    learn(s.w, p, fire);
    return { s, p, fire };
  }

  it('takes offcuts first, and does not take store wood or wood a plan has spoken for', () => {
    const { s, p, fire } = scene('fetch-offcuts');
    const pile = makeHousePile(s.w, 21, 21, { offcuts: 3 }, 'offcuts');
    expect(pile).not.toBeNull();
    const store = building(s, 'storehouse', 30, 20, 0, { wood: 8 });
    learn(s.w, p, pile!, store);
    p.inv.wood = 2;
    p.intentions.push(planWantingWood(s.w));
    const ctx = generateOptions(s.w, p, true, true);
    const fetched = ctx.options.find((o) => o.key === `fetch-fuel:${fire.id}`);
    expect(fetched?.goal).toBe(LOW_FIRE_REASON);
    expect(fetched?.targetId).toBe(pile!.id);
    expect(fetched?.yields).toBe('offcuts');
    expect(ctx.options.some((o) => o.key === `fuel:${fire.id}`)).toBe(false);
    expect(ctx.options.some((o) => o.goal === 'to keep the fire going')).toBe(false);
    const act = fetched!.make!();
    expect(act?.kind).toBe('withdraw');
    expect(act?.goal).toBe(LOW_FIRE_REASON);
    expect(act?.data.items.offcuts).toBeGreaterThan(0);
    expect(act?.data.items.wood).toBeUndefined();
    expect(p.inv.wood).toBe(2);
    expect(store.store.items.wood).toBe(8);
  });

  it('fetches one new log from a known tree when there are no offcuts, and still leaves the store', () => {
    const { s, p, fire } = scene('fetch-tree');
    const store = building(s, 'storehouse', 30, 20, 0, { wood: 8 });
    const tree = makeSource(s.w, 'tree', 26, 22, 4);
    const hut = site(s, 'hut', 24, 24, p.hhId, p.id);
    learn(s.w, p, store, tree, hut);
    const ctx = generateOptions(s.w, p, true, true);
    const fetched = ctx.options.find((o) => o.key === `fetch-fuel:${fire.id}`);
    expect(fetched?.goal).toBe(LOW_FIRE_REASON);
    expect(fetched?.targetId).toBe(tree.id);
    expect(fetched?.kind).toBe('gather');
    const act = fetched!.make!();
    expect(act?.kind).toBe('gather');
    expect(act?.amount).toBe(1);
    expect(act?.targetId).toBe(tree.id);
    expect(act?.data.items).toBeUndefined();
    expect(store.store.items.wood).toBe(8);
    expect(ctx.options.some((o) => o.goal === LOW_FIRE_REASON && o.targetId === store.id)).toBe(false);
  });

  it('offers nothing when the only wood is in a store, and nothing below 319 or with the part thrown', () => {
    const { s, p, fire } = scene('fetch-none');
    const store = building(s, 'storehouse', 30, 20, 0, { wood: 8 });
    learn(s.w, p, store);
    const ctx = generateOptions(s.w, p, true, true);
    expect(ctx.options.some((o) => o.key.startsWith('fetch-fuel:'))).toBe(false);
    expect(store.store.items.wood).toBe(8);
    const old = scene('fetch-318', 318);
    const oldStore = building(old.s, 'storehouse', 30, 20, 0, { wood: 4 });
    const oldPile = makeHousePile(old.s.w, 21, 21, { offcuts: 2 }, 'offcuts');
    learn(old.s.w, old.p, oldStore, oldPile!);
    expect(generateOptions(old.s.w, old.p, true, true).options.some((o) => o.key.startsWith('fetch-fuel:'))).toBe(false);
    setRules319(false, 'fetch');
    const off = scene('fetch-off');
    const pile = makeHousePile(off.s.w, 21, 21, { offcuts: 2 }, 'offcuts');
    learn(off.s.w, off.p, pile!);
    expect(generateOptions(off.s.w, off.p, true, true).options.some((o) => o.key === `fetch-fuel:${off.fire.id}`)).toBe(false);
    void fire;
  });

  it('feeds the fire from spare offcuts already in the pack instead of going to fetch', () => {
    const { s, p, fire } = scene('fetch-spare');
    p.inv.offcuts = 2;
    const ctx = generateOptions(s.w, p, true, true);
    expect(ctx.options.some((o) => o.key === `fetch-fuel:${fire.id}`)).toBe(false);
    expect(ctx.options.some((o) => o.key === `fuel:${fire.id}`)).toBe(true);
  });
});

describe('part stand: the lean-to tile and a full place', () => {
  it('stands sleep and warmth on the lean-to tile, and not on the grass or under a hut', () => {
    const s = rich('stand-tile');
    const p = addPerson(s, 'Ada', 20, 20, { age: 30 });
    const lean = building(s, 'lean_to', 24, 20, 0);
    done(s);
    lean.hhId = p.hhId;
    const sleep = newActivity(s.w, p, {
      kind: 'sleep', label: 'Sleeping', goal: 'to recover energy', need: 'energy',
      targetId: lean.id, targetType: 'building', here: true,
      spotX: lean.doorX + 0.5, spotY: lean.doorY + 0.5,
    });
    startActivity(s.w, p, sleep);
    expect(p.x).toBeCloseTo(lean.x + lean.w / 2);
    expect(p.y).toBeCloseTo(lean.y + lean.h / 2);
    expect(sleep.spotX).toBeCloseTo(p.x);
    expect(sleep.spotY).toBeCloseTo(p.y);
    expect(Math.floor(p.x)).toBe(lean.x);
    expect(Math.floor(p.y)).toBe(lean.y);

    const q = addPerson(s, 'Bea', 20, 22, { age: 30, hh: p.hhId });
    const warm = newActivity(s.w, q, {
      kind: 'rest', label: 'Sheltering', goal: 'to get warm', need: 'warmth',
      targetId: lean.id, targetType: 'building', here: true,
      spotX: lean.doorX + 0.5, spotY: lean.doorY + 0.5,
    });
    startActivity(s.w, q, warm);
    expect(q.x).toBeCloseTo(lean.x + lean.w / 2);
    expect(warm.spotX).toBeCloseTo(q.x);

    const hut = building(s, 'hut', 28, 20, p.hhId);
    const r = addPerson(s, 'Cam', 27, 20, { age: 30, hh: p.hhId });
    const elsewhere = r.x;
    const atHut = newActivity(s.w, r, {
      kind: 'sleep', label: 'Sleeping', goal: 'to recover energy', need: 'energy',
      targetId: hut.id, targetType: 'building', here: true, spotX: r.x, spotY: r.y,
    });
    startActivity(s.w, r, atHut);
    expect(r.x).toBeCloseTo(elsewhere);

    setRules319(false, 'stand');
    const t = addPerson(s, 'Dee', 18, 20, { age: 30, hh: p.hhId });
    const left = newActivity(s.w, t, {
      kind: 'sleep', label: 'Sleeping', goal: 'to recover energy', need: 'energy',
      targetId: lean.id, targetType: 'building', here: true, spotX: t.x, spotY: t.y,
    });
    startActivity(s.w, t, left);
    expect(t.x).toBeCloseTo(18);
    expect(left.spotX).toBeCloseTo(18);
  });

  it('says why a full lean-to and a full fire were passed over', () => {
    const s = rich('stand-full');
    const p = addPerson(s, 'Ada', 20, 30, { age: 30, energy: 15, hunger: 90, thirst: 90 });
    p.needs.warmth = 20;
    const lean = building(s, 'lean_to', 22, 30, p.hhId);
    const others = [0, 1, 2].map((i) => addPerson(s, 'S' + i, 23, 30, { age: 30, hh: p.hhId }));
    done(s);
    s.w.weather.rain = 0.6;
    learn(s.w, p, lean);
    for (const q of others) {
      q.activity = newActivity(s.w, q, { kind: 'sleep', label: 'Sleeping', goal: 'rest', need: 'energy', targetId: lean.id, targetType: 'building', here: true });
    }
    const ctx = generateOptions(s.w, p, true, true);
    expect(ctx.options.some((o) => o.key === `sleep:${lean.id}` || o.key === `rest:home:${lean.id}`)).toBe(false);
    expect(ctx.blocked.some((o) => o.blocked === LEAN_TO_FULL)).toBe(true);

    const old = rich('stand-318', 318);
    const a = addPerson(old, 'Ada', 20, 30, { age: 30, energy: 15, hunger: 90, thirst: 90 });
    a.needs.warmth = 20;
    const oldLean = building(old, 'lean_to', 22, 30, a.hhId);
    const prior = [0, 1, 2].map((i) => addPerson(old, 'S' + i, 23, 30, { age: 30, hh: a.hhId }));
    done(old);
    learn(old.w, a, oldLean);
    for (const q of prior) q.activity = newActivity(old.w, q, { kind: 'sleep', label: 'Sleeping', goal: 'rest', need: 'energy', targetId: oldLean.id, targetType: 'building', here: true });
    const then = generateOptions(old.w, a, true, true);
    expect(then.options.some((o) => o.key === `sleep:${oldLean.id}`)).toBe(false);
    expect(then.blocked.some((o) => o.blocked === LEAN_TO_FULL)).toBe(false);
  });

  it('records the full fire when a fifth person would sit down', () => {
    const evening = DAY + Math.round(0.36 * DAY);
    const s = rich('stand-fire');
    s.w.tick = evening;
    const ada = addPerson(s, 'Ada', 40, 30, { age: 35 });
    const others = [0, 1, 2, 3].map((i) => addPerson(s, 'P' + i, 41, 31, { age: 34, hh: ada.hhId }));
    const fire = building(s, 'fire', 46, 28);
    fire.fuel = 80;
    done(s);
    for (const person of [ada, ...others]) {
      person.needs = { hunger: 95, thirst: 95, energy: 90, warmth: 95, safety: 95, social: 50 };
      learn(s.w, person, fire);
    }
    for (const q of others) {
      q.x = fire.x + 1.5;
      q.y = fire.y + 2.5;
      const sitting = newActivity(s.w, q, {
        kind: 'wander', label: 'Sitting by the fire', goal: 'to sit in company',
        spotX: q.x, spotY: q.y, tx: q.x, ty: q.y, here: true,
      });
      sitting.data.evening = 'fire';
      sitting.data.fireId = fire.id;
      q.activity = sitting;
    }
    const ctx = generateOptions(s.w, ada, true, true);
    expect(ctx.options.some((o) => o.key === 'evening:fire')).toBe(false);
    expect(ctx.blocked.some((o) => o.blocked === FIRE_FULL)).toBe(true);
  });
});

describe('rules 319 saves nothing new', () => {
  it('round-trips a dusk world', () => {
    const s = rich('save-319');
    addPerson(s, 'Ada', 20, 20, { age: 30 });
    done(s);
    setFrac(s.w, 0.76);
    expect(isDusk(s.w)).toBe(true);
    const raw = serializeWorld(s.w);
    const back = deserializeWorld(raw);
    expect(serializeWorld(back)).toBe(raw);
    expect(back.settings.rulesVersion).toBe(CURRENT_RULES_VERSION);
    expect(isDusk(back)).toBe(true);
  });
});
