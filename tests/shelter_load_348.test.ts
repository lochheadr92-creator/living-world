import { expect, it } from 'vitest';
import { lifeTrace } from '../scripts/lab/life_trace';
import { addPerson, building, done, learn, site, stage } from './helpers/kit';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity, stepActivity } from '../src/sim/activities';
import { decide, generateOptions } from '../src/sim/decision';
import { conservationReport, transfer } from '../src/sim/economy';
import { reviewIntentions } from '../src/sim/intent';
import type { Person, World } from '../src/sim/types';

function scene(wood: number, version = 348, promised = 0) {
  const s = stage('carrying-for-my-hut'), { w } = s;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const p = addPerson(s, 'Tamsin', 39.5, 41.5, { age: 24, hunger: 95, thirst: 92, energy: 90, inv: { wood } });
  const lean = building(s, 'lean_to', 40, 40, p.hhId, { berries: 10 });
  w.households.find(h => h.id === p.hhId)!.homeId = lean.id;
  const home = site(s, 'hut', 44, 40, p.hhId, p.id, { stone: 4 });
  const spare = building(s, 'storehouse', 55, 49, 0, { wood: 8 });
  done(s);
  w.tick = 1000;
  w.light = 1;
  learn(w, p, lean, home);
  start(w, p, 'build');
  finish(w, p);
  expect(home.work).toBeGreaterThan(0);
  expect(p.lastResult?.detail).toMatch(/no materials/);
  if (promised) promise(w, p, promised);
  const plan = reviewIntentions(generateOptions(w, p, true))!;
  expect(plan?.kind).toBe('shelter');
  return { w, p, home, plan, spare };
}
function promise(w: World, p: Person, amount: number) {
  p.commitments.push({ id: w.nextId++, requestId: 0, kind: 'deliver', to: 999, item: 'wood',
    status: 'active', siteId: 0, amount, made: w.tick, deadline: w.tick + 1200 });
}
function offer(w: World, p: Person, kind = 'haul') {
  return generateOptions(w, p, true, true).options.find(o => o.kind === kind);
}
function start(w: World, p: Person, kind = 'haul') {
  const o = offer(w, p, kind)!;
  const a = o.make!()!;
  a.data.optKey = o.key;
  startActivity(w, p, a);
  return a;
}
function finish(w: World, p: Person) {
  for (let i = 0; i < 500 && p.activity; i++) { w.tick++; stepActivity(w, p); }
  expect(p.activity).toBeNull();
  expect(conservationReport(w).ok).toBe(true);
}

it('reproduces the older short-load dead end and over-allocation of a different promise', () => {
  const first = scene(2, 347);
  expect(first.plan.stepKind).toBe('get');
  expect(offer(first.w, first.p)).toBeUndefined();
  const second = scene(4, 347, 2);
  expect(start(second.w, second.p).data.items.wood).toBe(4);
});
it('brings the available share to a known unfinished home and makes real building work possible', () => {
  const { w, p, plan, home } = scene(2);
  const trace = lifeTrace(w);
  w.hooks = { ...trace.hooks, onActivityEnd: trace.end };
  expect(plan.stepKind).toBe('deliver');
  expect(offer(w, p, 'build')).toBeUndefined();
  const a = start(w, p);
  expect(a.data.items).toEqual({ wood: 2 });
  expect(plan.worked).toBe(0);
  finish(w, p);
  expect(plan.worked).toBe(2);
  expect(home.delivered.wood).toBe(2);
  const prior = home.work;
  start(w, p, 'build');
  finish(w, p);
  expect(home.work).toBeGreaterThan(prior);
  expect(trace.day().counts).toMatchObject({ 'load.allocatedPartialThenWork': 1 });
  expect((home.delivered.wood ?? 0) + (home.used.wood ?? 0)).toBe(2);
});
it('honours earlier and later claims at choice and transfer', () => {
  const { w, p, plan, home } = scene(4, 348, 2);
  const a = start(w, p);
  expect(a.data.items.wood).toBe(2);
  promise(w, p, 1);
  finish(w, p);
  expect(p.inv.wood).toBe(3);
  expect(home.delivered.wood).toBe(1);
  expect(plan.worked).toBe(1);
});

it.each([7, 8])('acts on the shortage last seen and rechecks after another delivery of %i wood', n => {
  const { w, p, home, spare, plan } = scene(2);
  const stated = () => generateOptions(w, p, true, true).blocked.find(o => o.kind === 'build' && o.targetId === home.id)?.blocked;
  expect(stated()).toContain('8 wood');
  expect(transfer(w, spare.store.items, home.delivered, 9999, 'wood', n, 'building:' + spare.id,
    'site:' + home.id, 'staged delivery by another builder')).toBe(n);
  expect(stated()).toContain('8 wood');
  expect(start(w, p).data.items.wood).toBe(2);
  finish(w, p);
  expect(p.inv.wood).toBe(n - 6);
  expect(plan.worked).toBe(8 - n);
  expect(home.delivered.wood).toBe(8);
  expect(p.lastResult?.outcome).toBe(n === 8 ? 'failed' : 'success');
});

it.each(['cancel', 'change', 'promise', 'claim'] as const)('keeps the load after a change during the trip, %s', why => {
  const { w, p, home, plan } = scene(2);
  start(w, p);
  if (why === 'cancel') { plan.status = 'dropped'; plan.wants = {}; }
  if (why === 'change') home.hhId = 0;
  if (why === 'promise') promise(w, p, 2);
  if (why === 'claim') p.intentions.unshift({ ...plan, id: w.nextId++, kind: 'tool', aboutId: 0, wants: { wood: 2 } });
  finish(w, p);
  expect(p.lastResult?.outcome).toBe('failed');
  expect(p.inv.wood).toBe(2);
  expect(home.delivered.wood ?? 0).toBe(0);
  expect(plan.worked).toBe(0);
});

it('does not reserve an entire pack for a late project or displace a critical drink', () => {
  const { w, p, plan } = scene(5);
  p.intentions.push({ ...plan, id: w.nextId++, kind: 'tool', aboutId: 0, wants: { wood: 2 } });
  expect(offer(w, p)?.make!()?.data.items.wood).toBe(4);
  p.needs.thirst = 1;
  expect(offer(w, p)).toBeUndefined();
});

it.each([4, 5] as const)('preserves allocation through a save and rejects a false ticket in format %i', format => {
  const { w, p, plan } = scene(2);
  const a = start(w, p);
  expect(a.data.shelterLoad).toBe(plan.id);
  const copy = deserializeWorld(serializeWorld(w, format));
  a.data.shelterLoad = -1;
  expect(() => deserializeWorld(serializeWorld(w, format))).toThrow(/shelter load/);
  a.data.shelterLoad = plan.id;
  w.settings.rulesVersion = 347;
  expect(() => deserializeWorld(serializeWorld(w, format))).toThrow(/shelter load/);
  w.settings.rulesVersion = 348;
  finish(w, p);
  finish(copy, copy.byId.get(p.id) as Person);
  expect(serializeWorld(w, format)).toBe(serializeWorld(copy, format));
});

it('reproduces the prior option when the feature is removed', () => {
  const undo = parseIntervention('rich-no-348').install!();
  try {
    const { w, p, plan } = scene(2);
    expect(plan.stepKind).toBe('get');
    expect(offer(w, p)).toBeUndefined();
  } finally { undo(); }
});

it('uses the ordinary ranking to deliver a useful partial load at the stall', () => {
  const { w, p, home } = scene(2);
  decide(w, p, 'stopped building');
  expect(p.activity).toMatchObject({ kind: 'haul', targetId: home.id, data: { items: { wood: 2 } } });
  finish(w, p);
  expect(home.delivered.wood).toBe(2);
});
