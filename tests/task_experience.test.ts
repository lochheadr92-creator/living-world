import { describePerson } from '../src/sim/inspect';
import { prepareDirectAttempt, setTaskRouteMemory, setTaskRouteTrace, taskRouteMemoryOn, validateTaskExperience } from '../src/sim/task_experience';
import { expect, it } from 'vitest';
import { addPerson, building, done, stage } from './helpers/kit';
import { newActivity, startActivity, stepActivity, endActivity } from '../src/sim/activities';
import { observe } from '../src/sim/knowledge';
import { conservationReport } from '../src/sim/economy';
import { serializeWorld, deserializeWorld } from '../src/app/save';
import { prepareTaskAttempt, weighTaskExperience } from '../src/sim/task_experience';
import { DAY } from '../src/sim/constants';
import { FLOOD_ROUTE_GAVE_UP } from '../src/sim/flood_access';
import { beginFlood } from '../src/sim/flood';
import { generateOptions } from '../src/sim/decision';
import { stepWorld } from '../src/sim/world';
import { setExternalController } from '../src/sim/external';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import { parseIntervention } from '../scripts/lab/lab';
import { waterScene } from './helpers/water';
import type { Option } from '../src/sim/optutil';
import type { World, Person, ActivityKind, ItemKind, Belief } from '../src/sim/types';
import '../src/sim/world';

function offer(kind: ActivityKind, key: string, targetId: number, need: Option['need'] = null): Option {
  return { kind, key, targetId, need, goal: key, label: key, util: 20, parts: [], eta: 20 };
}
function transfer(w: World, p: Person, o: Option, item: ItemKind, units: number) {
  const a = newActivity(w, p, {
    kind: o.kind, label: o.label, goal: o.goal, targetId: o.targetId,
    targetType: 'building', here: true, data: { items: { [item]: units } }
  });
  prepareTaskAttempt(w, p, a, o);
  startActivity(w, p, a);
  for (let n = 0; n < 600 && p.activity; n++) { w.tick++; stepActivity(w, p); }
  expect(p.activity).toBeFalsy();
}
function scores(w: World, p: Person, ...offers: Option[]) {
  const rows = offers.map(o => ({ o: { ...o }, s: o.util }));
  weighTaskExperience(w, p, rows);
  return rows.map(r => r.s);
}
it('remembers a real failed withdrawal, a physical deposit, and the successful retry', () => {
  const s = stage('task-preparation'), w = s.w;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = 310;
  const p = addPerson(s, 'Ada', 40, 40, { inv: { wood: 6 } });
  const grain = building(s, 'storehouse', 42, 40, 0, { grain: 5 });
  const spare = building(s, 'storehouse', 38, 40);
  done(s); observe(w, p, grain); observe(w, p, spare);
  const take = offer('withdraw', 'take grain', grain.id), unload = offer('deposit', 'leave wood', spare.id);
  transfer(w, p, take, 'grain', 1);
  expect(p.lastResult?.outcome).toBe('failed');
  const before = serializeWorld(w);
  transfer(w, p, unload, 'wood', 1);
  transfer(w, p, take, 'grain', 1);
  expect(p.inv.grain).toBe(1);
  expect(conservationReport(w).ok).toBe(true);
  const f = p.taskExperience!.failures[0];
  expect(f.preparation?.key).toBe(unload.key);
  // Same observed field conditions and pack in a matched fork, changing only personal experience.
  const copy = deserializeWorld(before), q = copy.byId.get(p.id) as Person;
  expect(scores(copy, q, take, unload)).toEqual([20, 20]);
  copy.tick = w.tick; // compare at the time the recovery has actually been learned
  q.taskExperience = structuredClone(p.taskExperience);
  expect(scores(copy, q, take, unload)).toEqual([16, 26]);
  expect(scores(copy, q, take)).toEqual([20]);
  const after = deserializeWorld(serializeWorld(copy));
  expect(scores(after, after.byId.get(q.id) as Person, take, unload)).toEqual([16, 26]);
  q.inv.wood = 5;
  expect(scores(copy, q, take, unload)[1]).toBeLessThan(26);
  q.inv.wood = 6; copy.tick += 3 * DAY;
  expect(scores(copy, q, take, unload)).toEqual([20, 20]);
});
it.each(['build', 'craft', 'socialize', 'rest', 'gather', 'tend'] as const)('uses the shared decision evidence for %s', kind => {
  const s = stage('task-alternative'), w = s.w;
  w.settings.rulesVersion = 310; w.settings.dynamics = 'rich';
  const p = addPerson(s, 'Ada', 40, 40), q = addPerson(s, 'Bea', 42, 40);
  done(s);
  const first = offer(kind, 'first', 7), next = offer(kind, 'second', 8);
  function ended(o: Option, result: 'success' | 'failed' | 'interrupted' | 'partial') {
    const a = newActivity(w, p, { kind: o.kind, label: o.label, goal: o.goal, targetId: o.targetId });
    prepareTaskAttempt(w, p, a, o);
    p.activity = a;
    endActivity(w, p, result, 'staged outcome');
  }
  ended(first, 'interrupted'); ended(first, 'partial');
  expect(p.taskExperience).toBeUndefined();
  ended(first, 'failed'); ended(next, 'success');
  expect(scores(w, p, first, next)).toEqual([16, 24]);
  expect(scores(w, q, first, next)).toEqual([20, 20]);
  ended(first, 'success');
  expect(p.taskExperience!.failures).toHaveLength(0);
  expect(scores(w, p, first, next)).toEqual([22, 22]);
});

it('recognizes direct tasks, bounds personal memory, rejects malformed saves, and keeps observation pure', () => {
  const s = stage('task-retention'), w = s.w;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = 310;
  const p = addPerson(s, 'Ada', 40, 40);
  done(s);
  for (let i = 0; i < 16; i++) {
    const a = newActivity(w, p, { kind: 'rest', label: 'Rest at place ' + i, goal: 'to rest', targetId: 100 + i });
    prepareDirectAttempt(w, p, a);
    p.activity = a;
    endActivity(w, p, 'failed', 'the place was occupied');
  }
  expect(p.taskExperience!.failures).toHaveLength(12);
  expect(p.taskExperience!.failures[0].target).toBe(104);
  const before = serializeWorld(w);
  expect(describePerson(w, p.id)?.taskExperience?.[0]).toContain('the place was occupied');
  expect(serializeWorld(w)).toBe(before);
  const latest = offer('rest', 'Rest at place 15', 115);
  const another = offer('rest', 'Rest elsewhere', 132);
  expect(scores(w, p, latest, another)).toEqual([16, 20]);
  p.taskExperience!.pending = { failure: 0 };
  expect(() => deserializeWorld(serializeWorld(w))).toThrow('Invalid pending task experience');
  delete p.taskExperience!.pending;
  w.settings.rulesVersion = 309;
  expect(() => validateTaskExperience(w)).toThrow('Invalid task experience');
  expect(scores(w, p, latest, another)).toEqual([20, 20]);
});

it('reconsiders approaching someone when their personally visible activity changes', () => {
  const s = stage('task-social-observation'), w = s.w;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = 310;
  const p = addPerson(s, 'Ada', 40, 40), other = addPerson(s, 'Bea', 41, 40);
  done(s);
  const seen = p.seen.find(x => x.id === other.id)!;
  seen.busyTalking = true;
  const ask = offer('socialize', 'invite Bea', other.id, 'social'), alternative = offer('socialize', 'invite Cal', 400, 'social');
  const a = newActivity(w, p, { kind: 'socialize', targetId: other.id, label: ask.label, goal: ask.goal });
  prepareTaskAttempt(w, p, a, ask); p.activity = a; endActivity(w, p, 'failed', 'Bea was too busy to stop');
  expect(scores(w, p, ask, alternative)).toEqual([16, 20]);
  seen.busyTalking = false;
  expect(scores(w, p, ask, alternative)).toEqual([20, 20]);
});

function finish(w: World, p: Person, o: Option, result: 'success' | 'failed' | 'interrupted' | 'partial', detail: string) {
  const a = newActivity(w, p, { kind: o.kind, label: o.label, goal: o.goal, targetId: o.targetId });
  prepareTaskAttempt(w, p, a, o);
  p.activity = a;
  endActivity(w, p, result, detail);
}
function waterMemory(p: Person, id: number, amount: number): Belief {
  const b: Belief = { id, kind: 'water', x: 12, y: 12, amount, max: 8, seen: 0, src: 'seen', from: p.id, learned: 0 };
  p.beliefs[id] = b;
  return b;
}
function ranked(w: World, p: Person, ...offers: Option[]) {
  const rows = offers.map(o => ({ o: { ...o }, s: o.util }));
  weighTaskExperience(w, p, rows);
  return rows;
}

it('remembers a blocked flood route without the pack, and ignores it when the place or the reason changes', () => {
  expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(311);
  expect(SUPPORTED_RULES_VERSIONS).toContain(311);
  const s = stage('task-route'), w = s.w;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = 311;
  const p = addPerson(s, 'Ada', 40, 40), q = addPerson(s, 'Bea', 42, 40);
  done(s);
  waterMemory(p, 71, 8); waterMemory(p, 72, 8);
  const blocked = offer('drink', 'drink:71', 71, 'thirst'), other = offer('drink', 'drink:72', 72, 'thirst');
  blocked.label = 'Go and drink at the water'; other.label = 'Go and drink at the water';
  finish(w, p, blocked, 'interrupted', FLOOD_ROUTE_GAVE_UP);
  finish(w, p, blocked, 'partial', FLOOD_ROUTE_GAVE_UP);
  expect(p.taskExperience).toBeUndefined();
  finish(w, p, blocked, 'failed', FLOOD_ROUTE_GAVE_UP);
  expect(p.taskExperience!.failures).toHaveLength(1);
  expect(p.taskExperience!.failures[0].about).toBe('route');
  expect(p.taskExperience!.failures[0].reason).toBe(FLOOD_ROUTE_GAVE_UP);
  const samePack = ranked(w, p, blocked, other);
  expect(samePack.map(r => r.s)).toEqual([16, 20]);
  expect(samePack[0].o.taskExperienceReason).toBe(`Last attempt at “${blocked.label}” failed: ${FLOOD_ROUTE_GAVE_UP}`);
  p.inv.wood = 1;
  const changedPack = ranked(w, p, blocked, other);
  expect(changedPack.map(r => r.s)).toEqual([16, 20]);
  expect(changedPack[0].o.taskExperienceReason).toContain('What they carry now was not part of that failure.');
  expect(ranked(w, p, blocked).map(r => r.s)).toEqual([20]);
  expect(ranked(w, q, blocked, other).map(r => r.s)).toEqual([20, 20]);
  const gather = offer('gather', 'pick berries', 80, null);
  expect(ranked(w, p, blocked, gather).map(r => r.s)).toEqual([20, 20]);
  p.beliefs[71].amount = 3;
  expect(ranked(w, p, blocked, other).map(r => r.s)).toEqual([20, 20]);
  p.beliefs[71].amount = 8;
  expect(describePerson(w, p.id)?.taskExperience?.[0]).toContain('They remember the route, not what they were carrying.');
  const kept = deserializeWorld(serializeWorld(w));
  const kp = kept.byId.get(p.id) as Person;
  expect(ranked(kept, kp, blocked, other).map(r => r.s)).toEqual([16, 20]);
  const traces: boolean[] = [];
  setTaskRouteTrace(row => traces.push(row.applied));
  try { expect(ranked(w, p, blocked, other).map(r => r.s)).toEqual([16, 20]); }
  finally { setTaskRouteTrace(null); }
  expect(traces).toEqual([true]);
  w.tick += 3 * DAY;
  expect(ranked(w, p, blocked, other).map(r => r.s)).toEqual([20, 20]);
});

it('does not let a pack-related failure, an older world, or the removal arm cross packs', () => {
  const s = stage('task-route-bounds'), w = s.w;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = 311;
  const p = addPerson(s, 'Ada', 40, 40);
  done(s);
  const blocked = offer('drink', 'drink:71', 71, 'thirst'), other = offer('drink', 'drink:72', 72, 'thirst');
  finish(w, p, blocked, 'failed', 'pack is full');
  expect(p.taskExperience!.failures[0].about).toBe('carry');
  expect(scores(w, p, blocked, other)).toEqual([16, 20]);
  p.inv.wood = 2;
  expect(scores(w, p, blocked, other)).toEqual([20, 20]);
  finish(w, p, blocked, 'success', 'done');
  expect(p.taskExperience!.failures).toHaveLength(1);
  p.inv.wood = 0;
  finish(w, p, blocked, 'failed', FLOOD_ROUTE_GAVE_UP);
  p.inv.wood = 1;
  finish(w, p, other, 'success', 'done');
  expect(p.taskExperience!.failures.some(f => f.about === 'route')).toBe(true);
  finish(w, p, blocked, 'success', 'done');
  expect(p.taskExperience!.failures.some(f => f.about === 'route')).toBe(false);
  finish(w, p, blocked, 'failed', FLOOD_ROUTE_GAVE_UP);
  p.inv.stone = 1;
  const arm = parseIntervention('rich-no-task-route-memory');
  expect(arm.summary).toContain('no effect below rules 311');
  const restore = arm.install!();
  try {
    expect(taskRouteMemoryOn()).toBe(false);
    expect(scores(w, p, blocked, other)).toEqual([20, 20]);
    delete p.inv.stone;
    // The earlier drink from this pack is still a success, so the other shore keeps its two points.
    expect(scores(w, p, blocked, other)).toEqual([16, 22]);
  } finally { restore(); }
  expect(taskRouteMemoryOn()).toBe(true);
  p.inv.stone = 1;
  expect(scores(w, p, blocked, other)).toEqual([16, 20]);
  w.settings.rulesVersion = 310;
  const older = stage('task-route-310'), ow = older.w;
  ow.settings.dynamics = 'rich'; ow.settings.rulesVersion = 310;
  const op = addPerson(older, 'Ada', 40, 40);
  done(older);
  finish(ow, op, blocked, 'failed', FLOOD_ROUTE_GAVE_UP);
  expect(op.taskExperience!.failures[0].about).toBeUndefined();
  op.inv.wood = 1;
  expect(scores(ow, op, blocked, other)).toEqual([20, 20]);
  delete op.inv.wood;
  expect(scores(ow, op, blocked, other)).toEqual([16, 20]);
  expect(describePerson(ow, op.id)?.taskExperience?.[0]).not.toContain('what they were carrying');
  op.taskExperience!.failures[0].about = 'route';
  expect(() => validateTaskExperience(ow)).toThrow('Invalid failed task experience');
  delete op.taskExperience!.failures[0].about;
  w.settings.rulesVersion = 311;
  delete p.taskExperience!.failures[0].about;
  expect(() => deserializeWorld(serializeWorld(w))).toThrow('Invalid failed task experience');
});

it('records a real failed flood wait as a route, then uses that memory when the pack has changed', () => {
  const { w, p } = waterScene(311);
  p.cooldowns.pause = 0;
  w.weather.storm = 1;
  expect(beginFlood(w)).toBe(true);
  const drinks = generateOptions(w, p, true, true).options.filter(o => o.kind === 'drink' && o.targetId > 0);
  expect(drinks.length).toBeGreaterThan(1);
  const near = [...drinks].sort((a, b) => Math.hypot(p.beliefs[a.targetId].x - 42, p.beliefs[a.targetId].y - 40) - Math.hypot(p.beliefs[b.targetId].x - 42, p.beliefs[b.targetId].y - 40))[0];
  const far = drinks.find(o => o.targetId !== near.targetId)!;
  const act = near.make?.();
  if (!act) throw new Error('the near water was offered but could not be started');
  act.data.optKey = near.key;
  prepareTaskAttempt(w, p, act, near);
  startActivity(w, p, act);
  const release = setExternalController({ controls: (_w, q) => q.id === p.id, choose: () => ({ kind: 'defer' }) });
  try {
    for (let n = 0; n < 1000 && p.activity?.id === act.id; n++) stepWorld(w);
  } finally { release(); }
  expect(p.activity).toBeFalsy();
  expect(act.blocked).toBe(FLOOD_ROUTE_GAVE_UP);
  const failure = p.taskExperience!.failures.find(f => f.target === near.targetId);
  expect(failure?.about).toBe('route');
  expect(failure?.reason).toBe(FLOOD_ROUTE_GAVE_UP);
  expect(conservationReport(w).ok).toBe(true);
  const again = offer('drink', near.key, near.targetId, 'thirst');
  const elsewhere = offer('drink', far.key, far.targetId, 'thirst');
  again.label = near.label; elsewhere.label = far.label;
  p.inv.wood = 1;
  const rows = ranked(w, p, again, elsewhere);
  expect(rows.map(r => r.s)).toEqual([16, 20]);
  expect(rows[0].o.taskExperienceReason).toContain('What they carry now was not part of that failure.');
  const copy = deserializeWorld(serializeWorld(w));
  expect(serializeWorld(copy)).toBe(serializeWorld(w));
});
