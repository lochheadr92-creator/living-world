import { expect, it } from 'vitest';
import { lifeTrace } from '../scripts/lab/life_trace';
import { addPerson, building, done, learn, stage } from './helpers/kit';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { endActivity, resumeSuspended, startActivity, stepActivity, suspendActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { decide, generateOptions, keptRunningUtility, reviewActivity } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { enterHome, doorPoint } from '../src/sim/habitation';
import { recallsPatch } from '../src/sim/home_maintenance';
import { shelterAt } from '../src/sim/needs';
import { describeTaskExperience } from '../src/sim/task_experience';
import type { Person, World } from '../src/sim/types';

function offer(w: World, p: Person) {
  return generateOptions(w, p, true, true).options.find(o => o.kind === 'repair');
}
function start(w: World, p: Person) {
  const o = offer(w, p)!;
  const a = o.make!()!;
  a.data.optKey = o.key;
  startActivity(w, p, a);
  return a;
}
function scene(v = 347) {
  const s = stage('paused-repair'), { w } = s;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = v;
  const p = addPerson(s, 'Ivo', 31.5, 41.5, { age: 27, hunger: 92, thirst: 92, energy: 90, inv: { wood: 1 } });
  const q = addPerson(s, 'Lia', 40.5, 45.5, { age: 27, hh: p.hhId });
  const b = building(s, 'hut', 40, 40, p.hhId);
  w.households.find(h => h.id === p.hhId)!.homeId = b.id;
  done(s);
  w.tick = 820;
  w.light = 1;
  Object.assign(w.weather, { temp: 9, rain: 0, storm: 0 });
  b.condition = 20.64;
  learn(w, p, b);
  Object.assign(q, doorPoint(b));
  expect(enterHome(w, q, b)).toBeNull();
  const a = start(w, p);
  expect(a.phase).toBe('travel');
  suspendActivity(w, p);
  w.tick += 310;
  return { w, p, q, b, a };
}
function finish(w: World, p: Person) {
  for (let n = 0; p.activity && n < 440; n++) { w.tick++; stepActivity(w, p); }
  expect(p.activity).toBeNull();
  expect(conservationReport(w).ok).toBe(true);
}

it('gives weight to the paused trip even if hunger now precludes a new start', () => {
  function worth(v: number) {
    const { w, p, b, a } = scene(v);
    expect(resumeSuspended(w, p)).toBe(true);
    p.needs.hunger = 47;
    p.needs.thirst = 51;
    expect(offer(w, p)).toBeUndefined();
    const before = serializeWorld(w);
    const score = keptRunningUtility(w, p, a, 'repair:' + b.id);
    expect(score).toBeGreaterThan(0);
    expect(serializeWorld(w)).toBe(before);
    return score!;
  }
  const older = worth(346);
  expect(worth(347)).toBeGreaterThan(older);
  const undo = parseIntervention('rich-no-347').install!();
  try { expect(worth(347)).toBe(older); } finally { undo(); }
});

it('returns to the actual home, uses one wood and improves the shelter felt by the resident', () => {
  const { w, p, q, b, a } = scene();
  const trace = lifeTrace(w);
  w.hooks = { ...trace.hooks, onActivityEnd: trace.end };
  trace.afterTick();
  expect(describeTaskExperience(w, p).join(' ')).toContain('Interrupted');
  const before = shelterAt(w, q.x, q.y, q);
  expect(resumeSuspended(w, p)).toBe(true);
  expect(a.progress).toBe(0);
  expect(offer(w, p)!.parts.some(([key]) => key.includes('repair I had to leave'))).toBe(true);
  finish(w, p);
  const after = shelterAt(w, q.x, q.y, q);
  expect(after.cover).toBeGreaterThan(before.cover);
  expect(after.bonus).toBeGreaterThan(before.bonus);
  expect(trace.day().counts).toMatchObject({ 'repair.resumed': 1, 'repair.occupiedImproved': 1 });
  expect(b.condition).toBeCloseTo(48.64);
  expect(w.ledger.consumed.wood).toBe(1);
  expect(p.taskExperience?.patch).toBeUndefined();
  expect(p.lastResult?.outcome).toBe('partial');
});

it.each(['repair', 'move'] as const)('learns of a change on reaching the roof, no distant update or free credit, %s', change => {
  const { w, p, b } = scene();
  if (change === 'repair') b.condition = 71;
  else b.hhId = 0;
  expect(recallsPatch(w, p, p.beliefs[b.id])).toBe(true);
  expect(resumeSuspended(w, p)).toBe(true);
  finish(w, p);
  expect(p.lastResult?.detail).toMatch(/already been patched|no longer my home/);
  expect(p.inv.wood).toBe(1);
  expect(b.condition).toBe(change === 'repair' ? 71 : 20.64);
  expect(p.taskExperience?.patch).toBeUndefined();
});

it('permits a later attempt after an urgent drink takes priority and does not renew old breaks', () => {
  const { w, p, b } = scene();
  const first = p.taskExperience!.patch!.tick;
  expect(resumeSuspended(w, p)).toBe(true);
  p.needs.thirst = 1;
  reviewActivity(w, p);
  expect(p.activity?.need).toBe('thirst');
  expect(p.taskExperience!.patch!.tick).toBe(first);
  expect(offer(w, p)).toBeUndefined();
  endActivity(w, p, 'interrupted', 'staged end of the trip for water');
  p.needs.thirst = 94;
  expect(offer(w, p)!.parts.some(([key]) => key.includes('repair I had to leave'))).toBe(true);
  w.tick = first + DAY;
  expect(recallsPatch(w, p, p.beliefs[b.id])).toBe(false);
  expect(offer(w, p)!.parts.some(([key]) => key.includes('repair I had to leave'))).toBe(false);
});

it('a newly reserved piece of wood cannot be spent on resumption', () => {
  const { w, p, b } = scene();
  p.intentions.push({ kind: 'tool', status: 'active', wants: { wood: 1 }, aboutId: 0 } as Person['intentions'][number]);
  expect(offer(w, p)).toBeUndefined();
  expect(resumeSuspended(w, p)).toBe(true);
  finish(w, p);
  expect(p.inv.wood).toBe(1);
  expect(b.condition).toBe(20.64);
});

it('can choose a fresh walk with the saved reminder and notices a patch during work', () => {
  const { w, p, b } = scene();
  expect(resumeSuspended(w, p)).toBe(true);
  endActivity(w, p, 'interrupted', 'staged interruption');
  decide(w, p, 'free again');
  expect(p.activity).toMatchObject({ kind: 'repair', targetId: b.id, data: { patchHousehold: p.hhId } });
  for (let i = 0; p.activity?.phase === 'travel' && i < 390; i++) { w.tick++; stepActivity(w, p); }
  expect(p.activity?.phase).toBe('work');
  b.condition = 94;
  finish(w, p);
  expect(p.lastResult?.detail).toContain('already been patched');
  expect(p.inv.wood).toBe(1);
  expect(p.taskExperience?.patch).toBeUndefined();
});

it('rejects an invalid household on the paused trip', () => {
  const { w, p } = scene();
  p.suspended!.data.patchHousehold = 0;
  expect(() => deserializeWorld(serializeWorld(w, 5))).toThrow(/resumed home repair/);
});

it.each([4, 5] as const)('continues from suspension, rejecting impossible dates and older saves, format %i', format => {
  const { w, p } = scene();
  const copy = deserializeWorld(serializeWorld(w, format));
  const other = copy.byId.get(p.id) as Person;
  const original = p.taskExperience!.patch!.tick;
  p.taskExperience!.patch!.tick = w.tick + 1;
  expect(() => deserializeWorld(serializeWorld(w, format))).toThrow(/interrupted home repair/);
  p.taskExperience!.patch!.tick = original;
  w.settings.rulesVersion = 346;
  expect(() => deserializeWorld(serializeWorld(w, format))).toThrow(/home repair/);
  w.settings.rulesVersion = 347;
  for (const [world, worker] of [[w, p], [copy, other]] as const) {
    expect(resumeSuspended(world, worker)).toBe(true);
    finish(world, worker);
  }
  expect(serializeWorld(w, format)).toBe(serializeWorld(copy, format));
});
