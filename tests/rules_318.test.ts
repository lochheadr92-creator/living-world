// Rules 318: a world that answers. Five small parts, each staged here and checked against a rules 317 world and
// against the part thrown. Everything is STAGED: it checks a rule, it is not an example of spontaneous behaviour.
import { describe, expect, it } from 'vitest';
import { serializeWorld, deserializeWorld } from '../src/app/save';
import { newActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { wolfNerve } from '../src/sim/hardship';
import { recordPromiseAttempt } from '../src/sim/promise_outcomes';
import { openGrievance } from '../src/sim/grievance';
import { putBelief } from '../src/sim/knowledge';
import { TRAIL_PULL, trailPull } from '../src/sim/leisure';
import { makeCtx } from '../src/sim/optutil';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import { nearestHub } from '../src/sim/settlements';
import {
  FRICTION_WILLINGNESS,
  RULES_318_PARTS,
  THIN_FOOD_PER_HEAD,
  THIN_STORE_PULL,
  WOLF_LOSS_BOLD,
  WOLF_LOSS_WINDOW,
  frictionBetween,
  refusalReason,
  rules318PartOn,
  setRules318,
  thinStores,
  thinStorePull,
  wolfLossBoldness,
} from '../src/sim/rules_318';
import { willingness } from '../src/sim/social';
import type { Commitment } from '../src/sim/types';
import { addPerson, done, stage, type Stage } from './helpers/kit';

function rich318(name: string, version = CURRENT_RULES_VERSION): Stage {
  const s = stage(name);
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: version };
  // the flat stage world starts empty; these parts read a person and their household, so stage two
  addPerson(s, 'Ada', 20, 20, { age: 30 });
  addPerson(s, 'Bea', 24, 20, { age: 30 });
  return s;
}

/** every part back on, so a thrown switch cannot leak between tests */
function restore(): void {
  setRules318(true);
}

describe('rules 318 stays supported', () => {
  it('is registered and supported', () => {
    expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(318);
    expect(SUPPORTED_RULES_VERSIONS).toContain(318);
    expect(RULES_318_PARTS).toEqual(['wolves', 'stores', 'friction', 'trails', 'reasons']);
  });
});

describe('part wolves: a wolf bite within the last day makes the pack bolder', () => {
  it('reads the deaths the world already keeps, in a rolling day', () => {
    const s = rich318('wolf-loss');
    const w = s.w;
    expect(wolfLossBoldness(w)).toBe(0);
    w.deceased.push({ id: 900, name: 'Ada', tick: w.tick - 10, cause: 'wolf attack', age: 30 });
    expect(wolfLossBoldness(w)).toBe(WOLF_LOSS_BOLD);
    // a death older than the window does not count
    w.deceased.length = 0;
    w.deceased.push({ id: 901, name: 'Bea', tick: w.tick - WOLF_LOSS_WINDOW - 1, cause: 'wolf attack', age: 30 });
    expect(wolfLossBoldness(w)).toBe(0);
    // a different cause does not count
    w.deceased.length = 0;
    w.deceased.push({ id: 902, name: 'Cam', tick: w.tick - 10, cause: 'fever', age: 30 });
    expect(wolfLossBoldness(w)).toBe(0);
    restore();
  });

  it('raises the wolf chance, bounded, and only at 318', () => {
    const s = rich318('wolf-bold');
    const w = s.w;
    const before = wolfNerve(w);
    w.deceased.push({ id: 900, name: 'Ada', tick: w.tick, cause: 'wolf attack', age: 30 });
    const after = wolfNerve(w);
    expect(after.chanceDay).toBeCloseTo(before.chanceDay + WOLF_LOSS_BOLD, 10);
    expect(after.chanceNight).toBeCloseTo(before.chanceNight + WOLF_LOSS_BOLD, 10);
    expect(after.rangeDay).toBe(before.rangeDay);
    expect(after.fire).toBe(before.fire);
    // bounded: however many died, the chance never rises past 3x the one killing
    w.deceased.length = 0;
    for (let i = 0; i < 50; i++) w.deceased.push({ id: 900 + i, name: 'X', tick: w.tick, cause: 'wolf attack', age: 30 });
    expect(wolfNerve(w).chanceDay).toBeCloseTo(before.chanceDay + WOLF_LOSS_BOLD * 3, 10);
    // a rules 317 world is unchanged
    s.w.settings = { ...s.w.settings, rulesVersion: 317 };
    expect(wolfNerve(s.w).chanceDay).toBe(before.chanceDay);
    restore();
  });

  it('is unchanged when the part is thrown', () => {
    const s = rich318('wolf-off');
    const w = s.w;
    setRules318(false, 'wolves');
    w.deceased.push({ id: 900, name: 'Ada', tick: w.tick, cause: 'wolf attack', age: 30 });
    expect(wolfLossBoldness(w)).toBe(0);
    expect(wolfNerve(w).chanceDay).toBe(0.06);
    restore();
  });
});

describe('part stores: a thin household is readier to lay out a first storehouse', () => {
  it('reads the household stockpile through the existing figure, 0..1', () => {
    const s = rich318('thin-stores');
    const w = s.w;
    const ada = s.w.persons[0];
    // no food at all: as thin as it gets
    ada.inv = {};
    expect(thinStores(w, ada)).toBeCloseTo(1, 10);
    // exactly the conception gate's own figure: not thin
    ada.inv = { grain: THIN_FOOD_PER_HEAD };
    expect(thinStores(w, ada)).toBe(0);
    // half of it: half thin
    ada.inv = { grain: Math.ceil(THIN_FOOD_PER_HEAD / 2) };
    const half = thinStores(w, ada);
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(1);
    restore();
  });

  it('pulls a thin household food option up, and leaves a full one alone', () => {
    const s = rich318('store-pull');
    const w = s.w;
    const ada = w.persons[0];
    ada.inv = {};
    const ctx = makeCtx(w, ada, false);
    expect(thinStorePull(ctx, 'gather')).toBeCloseTo(THIN_STORE_PULL, 10);
    expect(thinStorePull(ctx, 'lay out')).toBeCloseTo(THIN_STORE_PULL * 1.5, 10);
    expect(thinStorePull(ctx, 'none')).toBe(0);
    // the same option for a household with plenty is untouched
    ada.inv = { grain: 40 };
    expect(thinStorePull(makeCtx(w, ada, false), 'gather')).toBe(0);
    // a rules 317 world is unchanged
    w.settings = { ...w.settings, rulesVersion: 317 };
    ada.inv = {};
    expect(thinStorePull(makeCtx(w, ada, false), 'gather')).toBe(0);
    restore();
  });

  it('is unchanged when the part is thrown', () => {
    const s = rich318('store-off');
    const w = s.w;
    setRules318(false, 'stores');
    const ada = w.persons[0];
    ada.inv = {};
    expect(thinStorePull(makeCtx(w, ada, false), 'gather')).toBe(0);
    restore();
  });
});

describe('part friction: an open grievance weighs on what a pair does for each other', () => {
  it('is 0 without a grievance and rises with one, lowering the answer by exactly the friction term', () => {
    const s = rich318('friction');
    const w = s.w;
    const [a, b] = w.persons;
    expect(frictionBetween(w, a, b)).toBe(0);
    // the same pair, same tick: willingness differs only by the friction term (the jitter is a pure function of the ids and the tick)
    const before = willingness(w, a, b, 0.4);
    openGrievance(w, a, b, 'refusal', 'staged soreness', 50);
    const f = frictionBetween(w, a, b);
    expect(f).toBeGreaterThan(0);
    expect(f).toBeLessThanOrEqual(1);
    expect(willingness(w, a, b, 0.4)).toBeCloseTo(before - FRICTION_WILLINGNESS * f, 10);
    restore();
  });

  it('is unchanged below 318 and when the part is thrown', () => {
    const s = rich318('friction-off');
    const w = s.w;
    const [a, b] = w.persons;
    openGrievance(w, a, b, 'refusal', 'staged soreness', 50);
    w.settings = { ...w.settings, rulesVersion: 317 };
    expect(frictionBetween(w, a, b)).toBe(0);
    w.settings = { ...w.settings, rulesVersion: 318 };
    setRules318(false, 'friction');
    expect(frictionBetween(w, a, b)).toBe(0);
    restore();
  });
});

describe('part trails: spare time is drawn to the ground already walked', () => {
  it('reads world.wear only, and only at 318', () => {
    const s = rich318('trails');
    const w = s.w;
    const ada = w.persons[0];
    w.light = 1;
    w.tick = DAY * 0.4;
    // a stand of trees Ada knows of, placed from the settlement hub (the door of a person with no home building)
    const hub = nearestHub(w, ada.x, ada.y);
    const tx = Math.floor(hub.x) + 8, ty = Math.floor(hub.y + 2);
    putBelief(ada, { id: w.nextId++, kind: 'tree', x: tx, y: ty, amount: 1, max: 1, seen: w.tick, src: 'seen', from: 0, learned: w.tick });
    const i = ty * w.W + tx;
    // unworn ground: no trails pull; well-worn ground: the full TRAIL_PULL, read from world.wear only
    w.wear[i] = 0;
    expect(trailPull(w, tx, ty)).toBe(0);
    w.wear[i] = 1;
    expect(trailPull(w, tx, ty)).toBe(TRAIL_PULL);
    // a rules 317 world is unchanged
    w.settings = { ...w.settings, rulesVersion: 317 };
    expect(trailPull(w, tx, ty)).toBe(0);
    restore();
  });

  it('is unchanged when the part is thrown', () => {
    const s = rich318('trails-off');
    const w = s.w;
    const ada = w.persons[0];
    const hub = nearestHub(w, ada.x, ada.y);
    const tx = Math.floor(hub.x) + 8, ty = Math.floor(hub.y + 2);
    const i = ty * w.W + tx;
    w.wear[i] = 1;
    setRules318(false, 'trails');
    expect(trailPull(w, tx, ty)).toBe(0);
    restore();
  });

  it('pulls nothing from ground outside the map, so a bad x cannot wrap into the next row', () => {
    const s = rich318('trails-bounds');
    const w = s.w;
    // wear at the start of row 1 is what an unguarded floor(x) === W would read from y = 0
    w.wear[w.W] = 1;
    expect(trailPull(w, w.W, 0)).toBe(0);
    expect(trailPull(w, -1, 0)).toBe(0);
    expect(trailPull(w, 0, -1)).toBe(0);
    expect(trailPull(w, 0, w.H)).toBe(0);
    w.wear[0] = 1;
    expect(trailPull(w, 0, 0)).toBe(TRAIL_PULL);
    restore();
  });
});

describe('a failed fuel_fire promise attempt loads', () => {
  it('round-trips the attempt the engine records', () => {
    const s = rich318('fuel-fire-attempt');
    done(s);
    const w = s.w;
    const ada = w.persons[0];
    const bea = w.persons[1];
    const c: Commitment = {
      id: w.nextId++,
      requestId: 0,
      kind: 'work',
      to: bea.id,
      item: null,
      amount: 1,
      siteId: 0,
      made: w.tick,
      deadline: w.tick + DAY,
      status: 'active',
      destKind: 'building',
      destId: 1,
      milestone: 'fire kept',
      delivered: 0,
      contrib: 0,
    };
    ada.commitments.push(c);
    const act = newActivity(w, ada, {
      kind: 'fuel_fire',
      label: 'Feeding the fire',
      goal: 'to keep the fire burning as promised',
      targetId: 1,
      targetType: 'building',
      here: true,
      data: { commitmentId: c.id },
    });
    recordPromiseAttempt(w, ada, act, 'failed', 'the rain put it out');
    expect(c.attempt?.kind).toBe('fuel_fire');
    expect(c.attempt?.reason).toBe('the rain put it out');
    const raw = serializeWorld(w);
    const copy = deserializeWorld(raw);
    const loaded = copy.persons.find((p) => p.id === ada.id)!.commitments.find((x) => x.id === c.id)!;
    expect(loaded.attempt?.kind).toBe('fuel_fire');
    expect(loaded.attempt?.phase).toBe('work');
    expect(loaded.attempt?.reason).toBe('the rain put it out');
    expect(serializeWorld(copy)).toBe(raw);
    restore();
  });
});

describe('part reasons: a declined request keeps short, clear words', () => {
  it('translates the reason at 318 and keeps the raw code below it', () => {
    const s = rich318('reasons');
    const w = s.w;
    expect(refusalReason(w, 'committed')).toBe('already promised elsewhere');
    expect(refusalReason(w, 'own_need')).toBe('too pressed by their own need');
    expect(refusalReason(w, 'no_item')).toBe('had none to spare');
    // an unknown reason keeps the raw code, as before (the old code replaced the underscore the same way)
    expect(refusalReason(w, 'something_new')).toBe('something new');
    w.settings = { ...w.settings, rulesVersion: 317 };
    expect(refusalReason(w, 'committed')).toBe('committed');
    restore();
  });

  it('is unchanged when the part is thrown', () => {
    const s = rich318('reasons-off');
    setRules318(false, 'reasons');
    expect(refusalReason(s.w, 'committed')).toBe('committed');
    restore();
  });
});