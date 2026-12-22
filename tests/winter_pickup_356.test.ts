import { expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity, stepActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { decide, generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { doorPoint, enterHome } from '../src/sim/habitation';
import { makeSheep } from '../src/sim/livestock';
import { stillForUse } from '../src/sim/winter_pickup';
import { prepareTaskAttempt } from '../src/sim/task_experience';
import type { Items, Person, World } from '../src/sim/types';
import { lifeTrace } from '../scripts/lab/life_trace';
import { parseIntervention } from '../scripts/lab/lab';
import { addPerson, building, done, learn, stage } from './helpers/kit';

function room(version: number, stock: Items, inv: Items = {}) {
  const s = stage('winter-fuel'), { w } = s;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const p = addPerson(s, 'Ada', 41.5, 44.5, { age: 31, energy: 90, hunger: 95, thirst: 95, inv });
  const home = building(s, 'hut', 40, 40, p.hhId, stock);
  home.hearth = { fuel: 0, heat: 0 };
  w.households.find(h => h.id === p.hhId)!.homeId = home.id;
  const fire = building(s, 'fire', 47, 43, 0);
  fire.fuel = 40;
  const sheep = makeSheep(w, 71.5, 65.5, 'f');
  done(s);
  w.tick = 6 * DAY + 860;
  w.light = 1;
  Object.assign(w.weather, { temp: 21, rain: 0, storm: 0 });
  p.needs.warmth = 85;
  Object.assign(p, doorPoint(home));
  expect(enterHome(w, p, home)).toBeNull();
  learn(w, p, home, fire);
  const trace = lifeTrace(w);
  w.hooks = { ...trace.hooks, onActivityEnd: trace.end };
  return { w, p, home, fire, sheep, trace };
}

function finish(w: World, p: Person) {
  for (let i = 0; i < 130 && p.activity; i++) {
    w.tick++;
    stepActivity(w, p);
  }
  expect(p.activity).toBeNull();
  expect(conservationReport(w).ok).toBe(true);
}

function take(w: World, p: Person, key: string) {
  const o = generateOptions(w, p, true).options.find(o => o.key === key)!;
  expect(o.kind).toBe('withdraw');
  const a = o.make!()!;
  a.data.optKey = o.key;
  prepareTaskAttempt(w, p, a, o);
  startActivity(w, p, a);
  finish(w, p);
  expect(p.lastResult?.outcome).toBe('success');
}

const store = (w: World, p: Person) => generateOptions(w, p, true, true).options.find(o => o.key.startsWith('winter_fuel:'));

it.each([355, 356])('reproduces the immediate reversal at %i with the correction absent', version => {
  const restore = version === 356 ? parseIntervention('rich-no-356').install!() : undefined;
  try {
    const { w, p, home, fire, trace } = room(version, { offcuts: 2 });
    take(w, p, 'fetch-fuel:' + fire.id);
    expect(p.inv.offcuts).toBe(2);
    expect(home.store.items.offcuts ?? 0).toBe(0);
    decide(w, p, 'after fetching');
    expect(p.activity?.data.winterFuel).toBe('offcuts');
    finish(w, p);
    expect(home.store.items.offcuts).toBe(1);
    expect(trace.day().counts['winter.putBack']).toBe(1);
  } finally { restore?.(); }
});

it('keeps the fetched offcuts available to a real fire job after reload without choosing the job for the person', () => {
  const { w, p, home, fire } = room(356, { offcuts: 2 });
  take(w, p, 'fetch-fuel:' + fire.id);
  const before = serializeWorld(w);
  for (const format of [4, 5] as const) {
    const loaded = deserializeWorld(serializeWorld(w, format));
    const q = loaded.byId.get(p.id) as Person;
    expect(store(loaded, q)).toBeUndefined();
    expect(stillForUse(loaded, q, home.id, 'wood')).toBe(false);
    expect(stillForUse(loaded, q, fire.id, 'offcuts')).toBe(false);
    const use = generateOptions(loaded, q).options.find(o => o.key === 'fuel:' + fire.id)!;
    expect(use.kind).toBe('fuel_fire');
    startActivity(loaded, q, use.make!()!);
    finish(loaded, q);
    expect(q.inv.offcuts ?? 0).toBe(0);
    expect(loaded.buildings.find(b => b.id === fire.id)!.fuel).toBeGreaterThan(40);
  }
  expect(serializeWorld(w)).toBe(before);
  decide(w, p, 'after fetching');
  expect(p.activity).toBeTruthy();
  expect(p.activity?.data.winterFuel).toBeUndefined();
});

it('applies only to the kind collected from this home, only while that success is recent', () => {
  const { w, p, home } = room(356, { wood: 1 });
  take(w, p, 'collect:' + home.id + ':wood');
  expect(p.inv.wood).toBe(1);
  expect(store(w, p)).toBeUndefined();
  expect(stillForUse(w, p, home.id, 'wood')).toBe(true);
  expect(stillForUse(w, p, home.id, 'offcuts')).toBe(false);
  w.tick += DAY;
  expect(stillForUse(w, p, home.id, 'wood')).toBe(false);
});

it.each([1, 2, 3])('uses the same known sheep requirement as the collection trip with %i logs', wood => {
  const { w, p, sheep } = room(356, {}, { wood, fibre: 1 });
  expect(store(w, p)?.cargo).toEqual({ wood: 1 });
  learn(w, p, sheep);
  expect(!!store(w, p)).toBe(wood > 2);
  expect(conservationReport(w).ok).toBe(true);
});

it('checks knowledge again at the store and leaves other preparations possible', () => {
  const { w, p, home, sheep } = room(356, {}, { wood: 2, fibre: 1 });
  const job = store(w, p)!.make!()!;
  learn(w, p, sheep);
  startActivity(w, p, job);
  finish(w, p);
  expect(p.lastResult?.detail).toContain('need that for work');
  expect(p.inv.wood).toBe(2);
  expect(home.store.items.wood ?? 0).toBe(0);
  const other = room(356, {}, { wood: 2, offcuts: 1, fibre: 1 });
  learn(other.w, other.p, other.sheep);
  expect(store(other.w, other.p)?.cargo).toEqual({ offcuts: 1 });
});
