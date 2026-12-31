// Rules 321: a travel portion, a leaking roof, and an excuse said in passing. Staged checks, not a spontaneous run.
import { afterEach, describe, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { parseIntervention } from '../scripts/lab/lab';
import { newActivity, startActivity } from '../src/sim/activities';
import { claimStoreFood } from '../src/sim/rules_320';
import {
  EXCUSE_CHILD,
  EXCUSE_LINE,
  EXCUSE_STARVING,
  EXCUSE_STORM,
  LEAK_AT,
  LEAK_REASON,
  RULES_321_PARTS,
  TRAVEL_SPOKEN,
  setRules321,
  travelTook,
} from '../src/sim/rules_321';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import { setPromiseOutcomes } from '../src/sim/promise_outcomes';
import { relOf } from '../src/sim/relations';
import { checkCommitments, createRequest, excuseInPassing } from '../src/sim/social';
import type { ActivityKind, Commitment, Person, World } from '../src/sim/types';
import { noteRoofLeak } from '../src/sim/world';
import { addPerson, building, done, stage, type Stage } from './helpers/kit';

function rich(name: string, version = CURRENT_RULES_VERSION): Stage {
  const s = stage(name);
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: version };
  return s;
}

function setHome(s: Stage, p: Person, homeId: number): void {
  const hh = s.w.households.find((h) => h.id === p.hhId);
  if (!hh) throw new Error('no household');
  hh.homeId = homeId;
}

function depart(w: World, p: Person, kind: ActivityKind, tx: number, ty: number, data: Record<string, unknown> = {}): void {
  startActivity(w, p, newActivity(w, p, {
    kind, label: kind, goal: 'staged', tx, ty, spotX: tx, spotY: ty, utility: 10, minCommit: 1, maxTicks: 800, data,
  }));
}

function promise(w: World, helper: Person, other: Person): Commitment {
  const req = createRequest(w, other, helper, { kind: 'wood', item: 'wood', amount: 1, purpose: 'for the pile' });
  req.status = 'promised';
  const c: Commitment = {
    id: w.nextId++, requestId: req.id, kind: 'deliver', to: other.id, item: 'wood', amount: 1, siteId: 0,
    made: w.tick, deadline: w.tick + 4000, status: 'active', delivered: 0,
  };
  helper.commitments.push(c);
  return c;
}

afterEach(() => {
  setRules321(true);
  setPromiseOutcomes(true);
});

describe('rules 321 stays supported in the current version', () => {
  it('is registered, supported, and removable in the lab', () => {
    expect(CURRENT_RULES_VERSION).toBe(385);
    expect(SUPPORTED_RULES_VERSIONS).toEqual(expect.arrayContaining([321, 322, 323, 324, 325, 326, 327, 328, 329, 330, 331, 340, 341, 342, 343, 344, 345, 346, 347, 348, 349, 350, 351, 352, 353, 354, 355, 356, 357, 358, 359, 360, 361, 362, 363, 364, 365, 366, 367, 368, 369, 370, 371, 372, 373, 374, 375, 376, 377, 378, 379, 380, 381, 382, 383, 384, 385]));
    expect(SUPPORTED_RULES_VERSIONS).toContain(320);
    expect(SUPPORTED_RULES_VERSIONS).toContain(319);
    expect(RULES_321_PARTS).toEqual(['travel', 'leak', 'excuse']);
    for (const arm of ['rich-no-321', ...RULES_321_PARTS.map((k) => 'rich-no-321-' + k)]) expect(parseIntervention(arm).spec).toBe(arm);
  });
});

describe('part travel: one unclaimed portion before a long trip', () => {
  it('takes the portion that spoils sooner and leaves food that was spoken for', () => {
    const s = rich('travel-portion');
    const p = addPerson(s, 'Ada', 20, 20);
    const home = building(s, 'hut', 20, 20, p.hhId, { berries: 2, dried_meat: 1, grain: 3, milk: 1 });
    setHome(s, p, home.id);
    done(s);
    claimStoreFood(s.w, p.id, home.id, 'berries', 2, 500, 'meal', 0, 7);
    depart(s.w, p, 'gather', 50, 20);
    expect(p.inv.milk).toBe(1);
    expect(home.store.items.milk ?? 0).toBe(0);
    expect(home.store.items.berries).toBe(2);
    expect(home.store.items.dried_meat).toBe(1);
    expect(home.store.items.grain).toBe(3);
    expect(p.log.some((l) => l.text === travelTook('milk'))).toBe(true);
  });

  it('takes grain when it is the only unclaimed food, and says so when everything is spoken for', () => {
    const grain = rich('travel-grain');
    const g = addPerson(grain, 'Ada', 20, 20);
    const gHome = building(grain, 'hut', 20, 20, g.hhId, { grain: 2 });
    setHome(grain, g, gHome.id);
    done(grain);
    depart(grain.w, g, 'haul', 50, 20);
    expect(g.inv.grain).toBe(1);
    expect(gHome.store.items.grain).toBe(1);

    const held = rich('travel-held');
    const h = addPerson(held, 'Bea', 20, 20);
    const hHome = building(held, 'hut', 20, 20, h.hhId, { berries: 2 });
    setHome(held, h, hHome.id);
    done(held);
    claimStoreFood(held.w, h.id, hHome.id, 'berries', 2, 500, 'care', 0, 9, 'set');
    depart(held.w, h, 'plan_site', 50, 20, { type: 'hut', sx: 48, sy: 20, hh: h.hhId });
    expect(h.inv.berries ?? 0).toBe(0);
    expect(hHome.store.items.berries).toBe(2);
    expect(h.log.some((l) => l.text === TRAVEL_SPOKEN)).toBe(true);
  });

  it('does not pull food from a home the person has left, a nearby job, a full pack, or a storehouse', () => {
    const far = rich('travel-far');
    const fp = addPerson(far, 'Ada', 60, 60);
    const fHome = building(far, 'hut', 20, 20, fp.hhId, { milk: 2 });
    setHome(far, fp, fHome.id);
    done(far);
    depart(far.w, fp, 'gather', 80, 60);
    expect(fp.inv.milk ?? 0).toBe(0);
    expect(fHome.store.items.milk).toBe(2);

    const near = rich('travel-near');
    const np = addPerson(near, 'Bea', 20, 20);
    const nHome = building(near, 'hut', 20, 20, np.hhId, { milk: 2 });
    setHome(near, np, nHome.id);
    done(near);
    depart(near.w, np, 'gather', 22, 21);
    expect(np.inv.milk ?? 0).toBe(0);

    const packed = rich('travel-packed');
    const pp = addPerson(packed, 'Cara', 20, 20, { inv: { fruit: 1 } });
    const pHome = building(packed, 'hut', 20, 20, pp.hhId, { milk: 2 });
    setHome(packed, pp, pHome.id);
    done(packed);
    depart(packed.w, pp, 'gather', 50, 20);
    expect(pp.inv.fruit).toBe(1);
    expect(pHome.store.items.milk).toBe(2);

    const pub = rich('travel-storehouse');
    const sp = addPerson(pub, 'Dara', 20, 20);
    const store = building(pub, 'storehouse', 20, 20, sp.hhId, { milk: 4 });
    setHome(pub, sp, store.id);
    done(pub);
    depart(pub.w, sp, 'haul', 50, 20);
    expect(sp.inv.milk ?? 0).toBe(0);
    expect(store.store.items.milk).toBe(4);
  });

  it('stays off below 321, in an authored world, and with the part thrown', () => {
    for (const [name, version, dynamics, part] of [
      ['travel-320', 320, 'rich', true],
      ['travel-authored', 321, 'authored', true],
      ['travel-off', 321, 'rich', false],
    ] as const) {
      const s = rich(name, version);
      s.w.settings.dynamics = dynamics;
      if (!part) setRules321(false, 'travel');
      const p = addPerson(s, 'Ada', 20, 20);
      const home = building(s, 'hut', 20, 20, p.hhId, { milk: 2 });
      setHome(s, p, home.id);
      done(s);
      depart(s.w, p, 'gather', 50, 20);
      expect(p.inv.milk ?? 0).toBe(0);
      expect(home.store.items.milk).toBe(2);
    }
  });
});

describe('part leak: a roof crossing 25 wakes whoever is asleep under it', () => {
  function sleeper(name: string, version = CURRENT_RULES_VERSION): { s: Stage; p: Person; hut: ReturnType<typeof building> } {
    const s = rich(name, version);
    const p = addPerson(s, 'Ada', 21, 21);
    const hut = building(s, 'hut', 20, 20, p.hhId);
    done(s);
    p.pose = 'sleep';
    p.activity = newActivity(s.w, p, {
      kind: 'sleep', label: 'Sleeping', goal: 'rest', targetId: hut.id, targetType: 'building', here: true, utility: 10,
    });
    return { s, p, hut };
  }

  it('wakes on the crossing in the rain, and not for a worker, a dry day, or a roof already below the line', () => {
    const { s, p, hut } = sleeper('leak-wake');
    hut.condition = LEAK_AT - 1;
    s.w.weather.rain = 0.8;
    noteRoofLeak(s.w, hut, LEAK_AT + 1);
    expect(p.activity).toBeNull();
    expect(p.pose).toBe('stand');
    expect(p.nextThink).toBe(s.w.tick);
    expect(p.log.some((l) => l.text === LEAK_REASON)).toBe(true);
    expect(s.w.byId.has(hut.id)).toBe(true);

    const worker = sleeper('leak-worker');
    worker.p.pose = 'stand';
    worker.p.activity = newActivity(worker.s.w, worker.p, { kind: 'gather', label: 'Gathering', goal: 'food', here: true });
    worker.hut.condition = LEAK_AT - 1;
    worker.s.w.weather.storm = 1;
    noteRoofLeak(worker.s.w, worker.hut, LEAK_AT + 1);
    expect(worker.p.activity?.kind).toBe('gather');
    expect(worker.p.log.some((l) => l.text === LEAK_REASON)).toBe(false);

    const dry = sleeper('leak-dry');
    dry.hut.condition = LEAK_AT - 1;
    dry.s.w.weather.rain = 0;
    dry.s.w.weather.storm = 0;
    noteRoofLeak(dry.s.w, dry.hut, LEAK_AT + 1);
    expect(dry.p.pose).toBe('sleep');
    expect(dry.p.activity?.kind).toBe('sleep');

    const low = sleeper('leak-low');
    low.hut.condition = 10;
    low.s.w.weather.rain = 1;
    noteRoofLeak(low.s.w, low.hut, 12);
    expect(low.p.pose).toBe('sleep');
  });

  it('does not fire on the tick condition reaches 0, nor below 321, nor with the part thrown', () => {
    const gone = sleeper('leak-collapse');
    gone.hut.condition = 0;
    gone.s.w.weather.rain = 1;
    noteRoofLeak(gone.s.w, gone.hut, 0.2);
    expect(gone.p.pose).toBe('sleep');
    expect(gone.p.log.some((l) => l.text === LEAK_REASON)).toBe(false);

    const old = sleeper('leak-320', 320);
    old.hut.condition = LEAK_AT - 1;
    old.s.w.weather.rain = 1;
    noteRoofLeak(old.s.w, old.hut, LEAK_AT + 1);
    expect(old.p.pose).toBe('sleep');

    const off = sleeper('leak-off');
    setRules321(false, 'leak');
    off.hut.condition = LEAK_AT - 1;
    off.s.w.weather.rain = 1;
    noteRoofLeak(off.s.w, off.hut, LEAK_AT + 1);
    expect(off.p.pose).toBe('sleep');
  });
});

describe('part excuse: I can\'t make it, said in passing', () => {
  function pair(name: string, version = CURRENT_RULES_VERSION): { s: Stage; helper: Person; other: Person; c: Commitment } {
    const s = rich(name, version);
    const helper = addPerson(s, 'Ada', 20, 20);
    const other = addPerson(s, 'Bea', 21, 20, { hh: helper.hhId });
    done(s);
    const c = promise(s.w, helper, other);
    return { s, helper, other, c };
  }

  it('closes a promise when the helper is starving and the promisee is within speaking range', () => {
    const { s, helper, other, c } = pair('excuse-hunger');
    helper.needs.hunger = 10;
    helper.activity = newActivity(s.w, helper, { kind: 'eat', label: 'Eating', goal: 'food', need: 'hunger', here: true });
    excuseInPassing(s.w, helper);
    expect(helper.speech?.text).toBe(EXCUSE_LINE);
    expect(c.status).toBe('interrupted');
    expect(c.reason).toBe(EXCUSE_STARVING);
    expect(s.w.requests.find((r) => r.id === c.requestId)?.status).toBe('interrupted');
    expect(helper.log.some((l) => l.text === `Told ${other.name} I can't make it: ${EXCUSE_STARVING}.`)).toBe(true);
    expect(other.log.some((l) => l.text.includes(EXCUSE_LINE) || l.text.includes("can't make it"))).toBe(true);
    expect(relOf(other, helper.id).trust).toBe(9.5);
    expect(relOf(other, helper.id).grievance).toBeNull();
    s.w.tick = c.deadline + 50;
    helper.activity = null;
    checkCommitments(s.w, helper);
    expect(c.status).toBe('interrupted');
    expect(relOf(other, helper.id).grievance).toBeNull();
  });

  it('says nothing when the promisee is out of range, indoors apart, or the helper is still doing that promise', () => {
    const far = pair('excuse-far');
    far.other.x = 30;
    far.helper.needs.hunger = 10;
    excuseInPassing(far.s.w, far.helper);
    expect(far.c.status).toBe('active');
    expect(far.helper.speech).toBeNull();

    const inOut = pair('excuse-indoors');
    inOut.helper.needs.hunger = 10;
    inOut.helper.indoors = 4;
    excuseInPassing(inOut.s.w, inOut.helper);
    expect(inOut.c.status).toBe('active');

    const doing = pair('excuse-doing');
    doing.helper.needs.hunger = 10;
    doing.helper.activity = newActivity(doing.s.w, doing.helper, {
      kind: 'haul', label: 'Hauling', goal: 'the promise', here: true, data: { commitmentId: doing.c.id },
    });
    excuseInPassing(doing.s.w, doing.helper);
    expect(doing.c.status).toBe('active');
    expect(doing.helper.speech).toBeNull();
  });

  it('covers a storm repair and a hungry or hurt child, and stays off below 321', () => {
    const storm = pair('excuse-storm');
    const hut = building(storm.s, 'hut', 18, 18, storm.helper.hhId);
    storm.helper.activity = newActivity(storm.s.w, storm.helper, {
      kind: 'repair', label: 'Mending the roof', goal: 'the roof', targetId: hut.id, targetType: 'building', here: true,
    });
    storm.s.w.weather.storm = 1;
    excuseInPassing(storm.s.w, storm.helper);
    expect(storm.c.status).toBe('interrupted');
    expect(storm.c.reason).toBe(EXCUSE_STORM);

    const care = pair('excuse-child');
    const child = addPerson(care.s, 'Pip', 22, 20, { age: 8, hh: care.helper.hhId });
    child.needs.hunger = 40;
    care.helper.activity = newActivity(care.s.w, care.helper, {
      kind: 'give', label: 'Bring berries to Pip', goal: 'to look after Pip', targetId: child.id, targetType: 'person', here: true,
      data: { careRecipient: child.id },
    });
    excuseInPassing(care.s.w, care.helper);
    expect(care.c.reason).toBe(EXCUSE_CHILD);

    const hurt = pair('excuse-hurt');
    const kid = addPerson(hurt.s, 'Jo', 22, 20, { age: 6, hh: hurt.helper.hhId });
    kid.needs.hunger = 90;
    kid.needs.warmth = 80;
    kid.health = 100;
    kid.injury = { kind: 'cut', since: 0, until: 500, how: 'fell' };
    hurt.helper.activity = newActivity(hurt.s.w, hurt.helper, {
      kind: 'give', label: 'Look after Jo', goal: 'to look after Jo', targetId: kid.id, targetType: 'person', here: true,
      data: { careRecipient: kid.id },
    });
    excuseInPassing(hurt.s.w, hurt.helper);
    expect(hurt.c.reason).toBe(EXCUSE_CHILD);

    const old = pair('excuse-320', 320);
    old.helper.needs.hunger = 10;
    excuseInPassing(old.s.w, old.helper);
    expect(old.c.status).toBe('active');
    expect(old.helper.speech).toBeNull();

    const off = pair('excuse-off');
    setRules321(false, 'excuse');
    off.helper.needs.hunger = 10;
    excuseInPassing(off.s.w, off.helper);
    expect(off.c.status).toBe('active');
  });

  it('does not cancel a nearby promise for a gift when a warm child far away is only a little hungry', () => {
    const { s, helper, c } = pair('excuse-far-gift');
    const child = addPerson(s, 'Pip', 80, 80, { age: 8, hh: helper.hhId });
    child.needs.hunger = 65;
    child.needs.warmth = 90;
    child.health = 100;
    helper.activity = newActivity(s.w, helper, {
      kind: 'give', label: 'Give Pip a ribbon', goal: 'a gift', targetId: child.id, targetType: 'person', here: true,
    });
    excuseInPassing(s.w, helper);
    expect(c.status).toBe('active');
    expect(helper.speech).toBeNull();
  });

  it('lets a silent miss expire, and that miss is a grievance only when outcomes are not recorded', () => {
    const quiet = pair('excuse-quiet');
    quiet.other.x = 40;
    quiet.helper.needs.hunger = 10;
    excuseInPassing(quiet.s.w, quiet.helper);
    quiet.s.w.tick = quiet.c.deadline + 80;
    quiet.helper.activity = null;
    quiet.helper.pose = 'stand';
    checkCommitments(quiet.s.w, quiet.helper);
    expect(quiet.c.status).toBe('expired');
    expect(quiet.c.reason).toContain('cause not established');
    expect(relOf(quiet.other, quiet.helper.id).grievance).toBeNull();
    expect(quiet.helper.speech).toBeNull();

    const blamed = pair('excuse-blamed');
    blamed.other.x = 40;
    setPromiseOutcomes(false);
    blamed.s.w.tick = blamed.c.deadline + 80;
    blamed.helper.activity = null;
    blamed.helper.pose = 'stand';
    checkCommitments(blamed.s.w, blamed.helper);
    expect(blamed.c.status).toBe('broken');
    expect(relOf(blamed.other, blamed.helper.id).grievance?.cause).toBe('broken_promise');
    expect(relOf(blamed.other, blamed.helper.id).grievance?.weight).toBe(38);
  });
});

describe('save and load across 319, 320 and 321', () => {
  it('round-trips a 319 world, a 320 store claim, and a 321 excuse', () => {
    const old = rich('save-319', 319);
    addPerson(old, 'Ada', 20, 20);
    done(old);
    const oldBack = deserializeWorld(serializeWorld(old.w));
    expect(serializeWorld(oldBack)).toBe(serializeWorld(old.w));
    expect(oldBack.settings.rulesVersion).toBe(319);

    const mid = rich('save-320', 320);
    const owner = addPerson(mid, 'Bea', 20, 20);
    const home = building(mid, 'hut', 20, 20, owner.hhId, { berries: 3 });
    done(mid);
    expect(claimStoreFood(mid.w, owner.id, home.id, 'berries', 2, 400, 'meal', 0, 3)).toBeGreaterThan(0);
    const midBack = deserializeWorld(serializeWorld(mid.w));
    expect(serializeWorld(midBack)).toBe(serializeWorld(mid.w));
    expect(midBack.settings.rulesVersion).toBe(320);
    expect([...midBack.reservations.values()].some((r) => r.kind === 'store' && r.amount === 2)).toBe(true);

    const now = rich('save-321');
    const helper = addPerson(now, 'Cara', 20, 20);
    const other = addPerson(now, 'Dara', 21, 20, { hh: helper.hhId });
    const hut = building(now, 'hut', 20, 20, helper.hhId, { milk: 2 });
    setHome(now, helper, hut.id);
    done(now);
    claimStoreFood(now.w, helper.id, hut.id, 'milk', 1, 400, 'winter', 0, 11, 'set');
    const c = promise(now.w, helper, other);
    helper.needs.hunger = 10;
    excuseInPassing(now.w, helper);
    expect(c.status).toBe('interrupted');
    const back = deserializeWorld(serializeWorld(now.w));
    expect(serializeWorld(back)).toBe(serializeWorld(now.w));
    expect(back.settings.rulesVersion).toBe(CURRENT_RULES_VERSION);
    const kept = back.persons.find((p) => p.name === 'Cara');
    expect(kept?.commitments[0]?.status).toBe('interrupted');
    expect(kept?.commitments[0]?.reason).toBe(EXCUSE_STARVING);
    expect(kept?.speech?.text).toBe(EXCUSE_LINE);
    expect([...back.reservations.values()].some((r) => r.kind === 'store' && r.why === 'winter')).toBe(true);
  });
});
