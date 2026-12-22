// STAGED contract regressions for gathering access. These do not establish ordinary uptake.
// The clean scene reproduces the geometry in Nova's historical evidence without loading or editing her life.
import { afterEach, describe, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { setGatheringAccess } from '../src/sim/gathering_access';
import { newActivity, standSpotFor, startActivity, suspendActivity, resumeSuspended, stepActivity } from '../src/sim/activities';
import { destroyBuilding } from '../src/sim/buildings';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { setExternalController } from '../src/sim/external';
import { beginFlood, knownFloodCosts, observeFlood } from '../src/sim/flood';
import { knowsGathering, learnGathering } from '../src/sim/gathering_knowledge';
import { presentAt } from '../src/sim/market_contact';
import { callOccasion } from '../src/sim/occasions';
import { findPath } from '../src/sim/pathfinding';
import { isWalkable } from '../src/sim/registry';
import { T } from '../src/sim/types';
import type { Activity, Person } from '../src/sim/types';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, stage } from './helpers/kit';
import { floodScene } from './helpers/flood';

const CANDIDATE = 343;
afterEach(() => setGatheringAccess(true));

function gatheringScene(version = CANDIDATE, crowded = false, withWorker = false) {
  const s = stage('gathering-access-geometry'), w = s.w;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  // Reproduce the recorded deterministic standing-point jitter in a new, balanced test world.
  w.nextId = 1957;
  const p = addPerson(s, 'Ari', 36.415522614773366, 42.37348208187613, {
    age: 30, hunger: 98, thirst: 98, energy: 98, traits: { sociability: 1 }, inv: { bread: 3, water: 3 },
  });
  const fire = building(s, 'fire', 39, 37);
  const hut = building(s, 'hut', 39, 39, p.hhId, { grain: 8 });
  w.households.find(h => h.id === p.hhId)!.homeId = hut.id;
  if (crowded) {
    building(s, 'hut', 38, 35);
    building(s, 'hut', 40, 36);
    building(s, 'hut', 37, 37);
  }
  let worker: Person | undefined;
  if (withWorker) {
    const point = standSpotFor(w, p, fire)!;
    worker = addPerson(s, 'Bo', point.x, point.y, {
      age: 30, hh: p.hhId, hunger: 98, thirst: 98, energy: 98,
    });
    worker.needs.warmth = 50;
    worker.needs.safety = 98;
    fire.fuel = 1000; // Declared initial fuel in this clean staged world, before its ledger snapshot.
  }
  done(s);
  learn(w, p, fire, hut);
  p.needs.warmth = 98;
  p.needs.safety = 98;
  p.needs.social = 30;
  p.nextThink = 0;
  const o = callOccasion(w, 'feast', [])!;
  o.at = w.tick;
  o.until = w.tick + 600;
  o.status = 'gathering';
  learnGathering(w, p, o, 'told');
  return { s, w, p, fire, hut, o, worker };
}

function offered(f: ReturnType<typeof gatheringScene>) {
  return generateOptions(f.w, f.p, true, true).options.find(x => x.key === 'attend:' + f.o.id);
}

function startOffered(f: ReturnType<typeof gatheringScene>): Activity {
  const opt = offered(f);
  expect(opt, 'the known, eligible gathering is offered').toBeTruthy();
  const a = opt!.make!();
  expect(a, 'an available standing position creates the journey').toBeTruthy();
  a!.data.optKey = opt!.key;
  startActivity(f.w, f.p, a!);
  return a!;
}

function holdChoices(p: Person) {
  return setExternalController({ controls: (_w, who) => who.id === p.id, choose: () => ({ kind: 'defer' }) });
}

describe('the standing point is already a world coordinate', () => {
  it('returns a deterministic point inside a walkable tile without consuming simulation randomness', () => {
    const { w, p, fire } = gatheringScene();
    const rng = JSON.stringify(w.rng);
    const a = standSpotFor(w, p, fire)!;
    expect(a).toEqual(standSpotFor(w, p, fire));
    expect(isWalkable(w, Math.floor(a.x), Math.floor(a.y))).toBe(true);
    expect(a.x % 1).toBeGreaterThanOrEqual(0.35);
    expect(a.x % 1).toBeLessThanOrEqual(0.65);
    expect(a.y % 1).toBeGreaterThanOrEqual(0.35);
    expect(a.y % 1).toBeLessThanOrEqual(0.65);
    expect(JSON.stringify(w.rng)).toBe(rng);
  });

  it.each([false, true])('an offered gathering preserves the reachable point beside the hut (occupied neighbours %s)', crowded => {
    const f = gatheringScene(CANDIDATE, crowded);
    const spot = standSpotFor(f.w, f.p, f.fire)!;
    expect(findPath(f.w, f.p.x, f.p.y, spot.x, spot.y, { exact: spot })).not.toBeNull();
    const old = { x: spot.x + 0.5, y: spot.y + 0.5 };
    expect(isWalkable(f.w, Math.floor(old.x), Math.floor(old.y)), 'the historical extra offset enters the adjacent hut').toBe(false);
    expect(findPath(f.w, f.p.x, f.p.y, old.x, old.y, { exact: old })).toBeNull();
    const a = offered(f)!.make!()!;
    expect({ x: a.spotX, y: a.spotY }).toEqual(spot);
    expect(isWalkable(f.w, Math.floor(a.spotX), Math.floor(a.spotY))).toBe(true);
  });

  it('walks to a valid alternative while another actual worker occupies the preferred neighbouring point', () => {
    const f = gatheringScene(CANDIDATE, false, true), { w, p, fire, o } = f, q = f.worker!;
    const occupied = { x: q.x, y: q.y };
    expect(standSpotFor(w, p, fire)).toEqual(occupied);
    // The existing soft crowd cost recognises a worker targeting the fire itself.
    // Attendance targets the occasion ID; this does not claim a hard seat cap or reservation.
    const working = newActivity(w, q, {
      kind: 'warm', label: 'Warming beside the fire', goal: 'get warm', need: 'warmth',
      targetId: fire.id, targetType: 'building', tx: fire.x, ty: fire.y,
      spotX: q.x, spotY: q.y, here: true, amount: 600,
    });
    startActivity(w, q, working);
    expect(q.activity?.phase).toBe('work');
    const available = standSpotFor(w, p, fire)!;
    expect([Math.floor(available.x), Math.floor(available.y)])
      .not.toEqual([Math.floor(occupied.x), Math.floor(occupied.y)]);
    expect(isWalkable(w, Math.floor(available.x), Math.floor(available.y))).toBe(true);
    const a = startOffered(f);
    expect({ x: a.spotX, y: a.spotY }).toEqual(available);
    const release = setExternalController({
      controls: (_w, who) => who.id === p.id || who.id === q.id,
      choose: () => ({ kind: 'defer' }),
    });
    try {
      const before = { x: p.x, y: p.y };
      for (let n = 0; n < 250 && a.phase !== 'work' && p.activity?.id === a.id; n++) {
        const last = { x: p.x, y: p.y };
        stepWorld(w);
        expect(Math.hypot(p.x - last.x, p.y - last.y)).toBeLessThan(0.2);
        expect(isWalkable(w, Math.floor(p.x), Math.floor(p.y))).toBe(true);
        expect(q.activity?.id).toBe(working.id);
        expect({ x: q.x, y: q.y }).toEqual(occupied);
      }
      expect(Math.hypot(p.x - before.x, p.y - before.y)).toBeGreaterThan(1);
      expect(a.phase).toBe('work');
      expect({ x: p.x, y: p.y }).toEqual(available);
      expect(working.progress).toBeGreaterThan(0);
      expect(presentAt(w, p, o)).toBe(true);
      expect(o.attended).toEqual([p.id]);
      for (let n = 0; n < 30; n++) stepWorld(w);
      expect(a.progress).toBeGreaterThanOrEqual(30);
      expect(q.activity?.id).toBe(working.id);
      expect(conservationReport(w).ok).toBe(true);
    } finally { release(); }
  });

  it('the isolated removal restores the prior coordinate and flood boundaries', () => {
    setGatheringAccess(false);
    const f = gatheringScene(), spot = standSpotFor(f.w, f.p, f.fire)!;
    const a = offered(f)!.make!()!;
    expect({ x: a.spotX, y: a.spotY }).toEqual({ x: spot.x + 0.5, y: spot.y + 0.5 });
    const flood = floodVisit(true), release = holdChoices(flood.p);
    try { stepWorld(flood.w); expect(flood.a.data.floodWaitSince).toBeDefined(); }
    finally { release(); }
  });

  it('keeps the old conversion at rules 342', () => {
    const f = gatheringScene(342), spot = standSpotFor(f.w, f.p, f.fire)!;
    const a = offered(f)!.make!()!;
    expect({ x: a.spotX, y: a.spotY }).toEqual({ x: spot.x + 0.5, y: spot.y + 0.5 });
  });

  it('does not invent a place to stand when all neighbouring tiles are solid', () => {
    const f = gatheringScene();
    for (let y = 36; y <= 38; y++) for (let x = 38; x <= 40; x++) {
      if (x === 39 && y === 37) continue;
      f.w.solid[y * f.w.W + x] = 1;
    }
    expect(standSpotFor(f.w, f.p, f.fire)).toBeNull();
    expect(offered(f)!.make!()).toBeNull();
    expect(f.o.attended).toEqual([]);
  });
});

describe('a known gathering is a physical journey and a bounded visit', () => {
  it('walks from outside the venue, participates, saves, resumes and completes one admission', () => {
    const f = gatheringScene(), { w, p, o } = f;
    const a = startOffered(f), release = holdChoices(p);
    const ends: string[] = [];
    w.hooks = { onActivityEnd: (_p, ended, result) => { if (ended.id === a.id) ends.push(result); } };
    try {
      expect(o.attended).toEqual([]);
      const start = { x: p.x, y: p.y };
      for (let n = 0; n < 250 && a.phase !== 'work' && p.activity?.id === a.id; n++) {
        const before = { x: p.x, y: p.y };
        stepWorld(w);
        expect(Math.hypot(p.x - before.x, p.y - before.y), 'real movement has a per-tick cost').toBeLessThan(0.2);
        expect(isWalkable(w, Math.floor(p.x), Math.floor(p.y))).toBe(true);
      }
      expect(Math.hypot(p.x - start.x, p.y - start.y)).toBeGreaterThan(1);
      expect(a.phase).toBe('work');
      expect(presentAt(w, p, o)).toBe(true);
      expect(o.attended).toEqual([p.id]);
      for (let n = 0; n < 20; n++) stepWorld(w);
      expect(a.progress).toBeGreaterThan(0);
      expect(generateOptions(w, p, true, true).options.find(x => x.key === a.data.optKey)?.label).toContain('Stay at');
      const copy = deserializeWorld(serializeWorld(w));
      for (let n = 0; n < 350 && p.activity?.id === a.id; n++) { stepWorld(w); stepWorld(copy); }
      delete w.hooks;
      expect(ends).toEqual(['success']);
      expect(a.progress).toBeGreaterThanOrEqual(a.duration);
      expect(o.attended).toEqual([p.id]);
      expect(serializeWorld(w)).toBe(serializeWorld(copy));
      expect(conservationReport(w).ok).toBe(true);
      expect(offered(f)).toBeUndefined();
    } finally { delete w.hooks; release(); }
  });

  it('finishes an already meaningful visit normally at the exact closing tick', () => {
    const f = gatheringScene(), { w, p, o } = f;
    const a = startOffered(f), release = holdChoices(p);
    try {
      for (let n = 0; n < 250 && a.phase !== 'work' && p.activity?.id === a.id; n++) stepWorld(w);
      expect(a.phase).toBe('work');
      for (let n = 0; n < 30; n++) stepWorld(w);
      const progress = a.progress;
      expect(progress).toBeGreaterThanOrEqual(30);
      expect(progress).toBeLessThan(a.duration);
      o.until = w.tick;
      expect(presentAt(w, p, o)).toBe(false);
      // Exercise the handler boundary before occasionsTick changes the status to done.
      stepActivity(w, p);
      expect(p.activity).toBeNull();
      expect(p.lastResult?.outcome).toBe('success');
      expect(p.lastResult?.detail).not.toMatch(/no longer|gone/);
      expect(a.progress).toBe(progress);
      expect(o.attended).toEqual([p.id]);
    } finally { release(); }
  });

  it('does not admit a new arrival at the exact closing tick', () => {
    const f = gatheringScene(), { w, p, o, fire } = f;
    const spot = standSpotFor(w, p, fire)!;
    p.x = spot.x; p.y = spot.y;
    const a = startOffered(f);
    o.until = w.tick;
    stepActivity(w, p);
    expect(p.activity).toBeNull();
    expect(p.lastResult?.outcome).toBe('failed');
    expect(p.lastResult?.detail).toContain('over');
    expect(a.progress).toBe(0);
    expect(o.attended).toEqual([]);
  });

  it('does not turn knowledge, invitation or an offered option into remote admission', () => {
    const f = gatheringScene();
    f.p.x = 39.5;
    f.p.y = 57.5;
    delete f.p.knownGatherings;
    expect(offered(f)).toBeUndefined();
    expect(learnGathering(f.w, f.p, f.o, 'invited')).toBe(true);
    expect(knowsGathering(f.p, f.o.id, f.w.tick)?.route).toBe('invited');
    expect(offered(f)).toBeTruthy();
    expect(f.o.attended).toEqual([]);
    startOffered(f);
    expect(f.o.attended).toEqual([]);
  });

  it('fails a genuinely inaccessible journey rather than admitting the person remotely', () => {
    const f = gatheringScene(), { w, p, o } = f;
    p.x = 39.5; p.y = 44.5;
    for (let y = 34; y <= 40; y++) for (let x = 36; x <= 42; x++) {
      if (x === 36 || x === 42 || y === 34 || y === 40) w.terrain[y * w.W + x] = T.DEEP;
    }
    const a = startOffered(f), release = holdChoices(p);
    try {
      stepWorld(w);
      expect(p.activity?.id).not.toBe(a.id);
      expect(p.lastResult?.outcome).toBe('failed');
      expect(p.lastResult?.detail).not.toMatch(/flood/);
      expect(o.attended).toEqual([]);
    } finally { release(); }
  });

  it.each(['travel', 'work'] as const)('does not complete attendance after the venue is destroyed during %s', phase => {
    const f = gatheringScene(), { w, p, o, fire } = f;
    const opt = offered(f)!, a = opt.make!()!, spot = standSpotFor(w, p, fire)!;
    // Isolate venue revalidation from the separate coordinate regression: supply the already-valid stand point.
    a.spotX = spot.x; a.spotY = spot.y; a.data.optKey = opt.key;
    startActivity(w, p, a);
    const release = holdChoices(p), endings: string[] = [];
    w.hooks = { onActivityEnd: (_p, ended, outcome) => { if (ended.id === a.id) endings.push(outcome); } };
    try {
      if (phase === 'work') {
        for (let n = 0; n < 250 && a.phase !== 'work' && p.activity?.id === a.id; n++) stepWorld(w);
        expect(a.phase).toBe('work');
        expect(o.attended).toEqual([p.id]);
      } else { stepWorld(w); expect(a.phase).toBe('travel'); }
      const social = p.needs.social;
      destroyBuilding(w, fire, 'staged venue loss');
      for (let n = 0; n < 450 && p.activity?.id === a.id; n++) stepWorld(w);
      expect(endings).toEqual(['failed']);
      expect(p.lastResult?.detail).toMatch(/place|venue|gone/);
      expect(p.needs.social, 'lost access gives no further gathering benefit').toBeLessThanOrEqual(social);
      if (phase === 'travel') expect(o.attended).toEqual([]);
    } finally { delete w.hooks; release(); }
  });

  it.each(['expired', 'venue lost'] as const)('ends a paused journey honestly when %s', cause => {
    const f = gatheringScene(), a = startOffered(f);
    suspendActivity(f.w, f.p);
    if (cause === 'expired') { f.o.status = 'done'; f.o.until = f.w.tick; }
    else f.fire.condition = 0;
    expect(resumeSuspended(f.w, f.p)).toBe(false);
    expect(f.p.suspended).toBeNull();
    expect(f.p.activity).toBeNull();
    expect(f.p.lastResult?.outcome).toBe('interrupted');
    expect(f.p.lastResult?.detail).toMatch(cause === 'expired' ? /over/ : /gone/);
    expect(f.o.attended).toEqual([]);
    expect(a.progress).toBe(0);
  });
});

function floodVisit(solid: boolean, version = CANDIDATE) {
  const f = floodScene(version);
  f.p.needs.hunger = 98;
  f.p.needs.thirst = 98;
  f.p.needs.energy = 98;
  f.p.needs.warmth = 98;
  f.p.cooldowns.pause = 0;
  if (solid) building(f, 'hut', 46, 44, f.p.hhId);
  beginFlood(f.w);
  f.p.x = 39.5;
  observeFlood(f.w, f.p);
  expect(knownFloodCosts(f.w, f.p)?.size).toBeGreaterThan(0);
  f.p.x = 36.5;
  const target = solid ? { x: 46.5, y: 44.5 } : { x: 41.5, y: 40.5 };
  const a = newActivity(f.w, f.p, {
    kind: 'wander', label: 'Staged physical visit', goal: 'reach the remembered place',
    tx: target.x, ty: target.y, spotX: target.x, spotY: target.y,
  });
  startActivity(f.w, f.p, a);
  return { ...f, a, target };
}

describe('flood failure explanations follow the established obstruction', () => {
  it('does not blame an unrelated remembered flood for a solid destination', () => {
    const { w, p, a, target } = floodVisit(true), release = holdChoices(p);
    try {
      expect(findPath(w, p.x, p.y, target.x, target.y)).toBeNull();
      stepWorld(w);
      expect(a.data.floodWaitSince).toBeUndefined();
      expect(p.activity).toBeNull();
      expect(p.lastResult?.outcome).toBe('failed');
      expect(p.lastResult?.detail).not.toMatch(/flood/i);
    } finally { release(); }
  });

  it('preserves the old flood attribution at rules 342', () => {
    const { w, p, a } = floodVisit(true, 342), release = holdChoices(p);
    try { stepWorld(w); expect(a.data.floodWaitSince).toBeDefined(); expect(p.activity?.id).toBe(a.id); }
    finally { release(); }
  });

  it('still waits for an actually flood-blocked destination and releases the activity after the bound', () => {
    const { w, p, a, target } = floodVisit(false), release = holdChoices(p);
    try {
      expect(findPath(w, p.x, p.y, target.x, target.y)).not.toBeNull();
      expect(findPath(w, p.x, p.y, target.x, target.y, { localCosts: knownFloodCosts(w, p) })).toBeNull();
      for (let n = 0; n < 30; n++) stepWorld(w);
      expect(a.data.floodWaitSince).toBeDefined();
      expect(p.pose).toBe('stand');
      const copy = deserializeWorld(serializeWorld(w));
      for (let n = 0; n < 190; n++) { stepWorld(w); stepWorld(copy); }
      expect(p.activity).toBeNull();
      expect(p.lastResult?.outcome).toBe('failed');
      expect(p.lastResult?.detail).toContain('flood route stayed blocked');
      expect(serializeWorld(w)).toBe(serializeWorld(copy));
      expect(conservationReport(w).ok).toBe(true);
    } finally { release(); }
  });
});
