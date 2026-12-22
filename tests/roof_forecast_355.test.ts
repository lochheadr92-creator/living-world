import { expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { lifeTrace } from '../scripts/lab/life_trace';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity, stepActivity } from '../src/sim/activities';
import { DAY, FIRE_FUEL_PER_WOOD } from '../src/sim/constants';
import { decide, generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { doorPoint } from '../src/sim/habitation';
import { hearthTick } from '../src/sim/hearth';
import { updateNeeds } from '../src/sim/needs';
import { perceive } from '../src/sim/perception';
import { roofEnoughForNow } from '../src/sim/roof_forecast';
import type { Person, World } from '../src/sim/types';
import { addPerson, building, done, learn, stage } from './helpers/kit';

function outside(version = 355, temp = 5, stored = 2) {
  const s = stage('heat-at-home'), { w } = s;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const p = addPerson(s, 'Ada', 41.5, 44.5, { age: 31, energy: 90, hunger: 95, thirst: 95, inv: { wood: 1 } });
  const home = building(s, 'hut', 40, 40, p.hhId, stored ? { wood: stored } : {});
  home.hearth = { fuel: 0, heat: 0 };
  w.households.find(h => h.id === p.hhId)!.homeId = home.id;
  done(s);
  w.tick = 860;
  w.light = 1;
  Object.assign(w.weather, { temp, rain: 0.5, storm: 0 });
  p.needs.warmth = 34;
  Object.assign(p, doorPoint(home));
  learn(w, p, home);
  const options = () => generateOptions(w, p, true, true).options;
  const feed = () => options().find(o => o.key === 'hearth_fuel:' + home.id);
  return { w, p, home, options, feed };
}

function advance(w: World, p: Person, ticks: number) {
  for (let i = 0; i < ticks; i++) {
    w.tick++;
    for (const b of w.buildings) hearthTick(w, b);
    updateNeeds(w, p);
    perceive(w, p);
    stepActivity(w, p);
  }
  expect(conservationReport(w).ok).toBe(true);
}

it.each([354, 355])('reproduces proposing an unnecessary fire outside and refusing inside at %i without the forecast', version => {
  const undo = version === 355 ? parseIntervention('rich-no-355').install!() : undefined;
  try {
    const { w, p, home, feed } = outside(version);
    startActivity(w, p, feed()!.make!()!);
    advance(w, p, 1);
    expect(p.indoors).toBe(home.id);
    expect(p.lastResult).toMatchObject({ outcome: 'failed', detail: 'the room is warm enough for now' });
    expect(p.inv.wood).toBe(1);
  } finally { undo?.(); }
});

it('observes the old autonomous choice and failure at the door with one log and no stored wood', () => {
  for (const version of [354, 355]) {
    const { w, p, home } = outside(version, 5, 0);
    p.needs.warmth = 50;
    const trace = lifeTrace(w);
    w.hooks = { ...trace.hooks, onActivityEnd: trace.end };
    decide(w, p, 'daytime');
    const key = 'hearth_fuel:' + home.id;
    if (version === 354) {
      expect(p.activity?.data.optKey).toBe(key);
      advance(w, p, 1);
      expect(trace.day().counts).toMatchObject({ 'roof.fuel_fire.failed': 1, 'fuel.roomAlreadyWarm': 1 });
    } else {
      expect(p.activity).not.toBeNull();
      expect(p.activity?.data.optKey).not.toBe(key);
      expect(trace.day().counts['roof.proposed.fuel_fire']).toBeUndefined();
    }
  }
});

it('skips unnecessary gathering and feeding but keeps physical shelter and warming', () => {
  const { w, p, home, options, feed } = outside();
  const before = serializeWorld(w);
  expect(feed()).toBeUndefined();
  expect(options().filter(o => o.tag === 'fire')).toHaveLength(0);
  const shelter = options().find(o => o.key === 'rest:home:' + home.id);
  expect(serializeWorld(w)).toBe(before);
  startActivity(w, p, shelter!.make!()!);
  advance(w, p, 60);
  expect(p.indoors).toBe(home.id);
  expect(p.needs.warmth).toBeGreaterThan(34);
  expect(home.hearth).toEqual({ fuel: 0, heat: 0 });
  expect(home.store.items.wood).toBe(2);
  expect(p.inv.wood).toBe(1);
});

it('uses seen roof wear and current weather without reading live indoor heat', () => {
  const { w, p, home, feed } = outside(355, -2);
  expect(feed()).toBeUndefined();
  home.condition = 5;
  expect(feed()).toBeUndefined();
  learn(w, p, home);
  expect(feed()).toBeDefined();
  home.hearth!.heat = 18;
  expect(feed()).toBeDefined();
  expect(p.beliefs[home.id].hearth?.heat).toBeNull();
  w.weather.temp = 8;
  expect(feed()).toBeUndefined();
});

it('leaves a missing, remote or old roof account uncertain', () => {
  const { w, p, home } = outside();
  const b = p.beliefs[home.id];
  expect(roofEnoughForNow(w, p, b)).toBe(true);
  expect(roofEnoughForNow(w, p, { ...b, cond: undefined })).toBe(false);
  expect(roofEnoughForNow(w, p, { ...b, hh: p.hhId + 1 })).toBe(false);
  expect(roofEnoughForNow(w, p, { ...b, src: 'told' })).toBe(false);
  w.tick += DAY + 1;
  expect(roofEnoughForNow(w, p, b)).toBe(false);
});

it('can still bring a real log through the door in cold weather and continue from a save', () => {
  const { w, p, home, feed } = outside(355, -11);
  startActivity(w, p, feed()!.make!()!);
  advance(w, p, 3);
  const back = deserializeWorld(serializeWorld(w, 5));
  advance(w, p, 21);
  advance(back, back.byId.get(p.id) as Person, 21);
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(p.inv.wood ?? 0).toBe(0);
  expect(home.hearth!.fuel).toBe(FIRE_FUEL_PER_WOOD);
  expect(home.hearth!.heat).toBe(0);
  advance(w, p, 1);
  advance(back, back.byId.get(p.id) as Person, 1);
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(home.hearth!.fuel).toBe(FIRE_FUEL_PER_WOOD - 1);
  expect(home.hearth!.heat).toBeGreaterThan(0);
});

it('can still find a room warmed by someone else on arrival', () => {
  const { w, p, home, feed } = outside(355, -11);
  startActivity(w, p, feed()!.make!()!);
  home.hearth!.heat = 17;
  advance(w, p, 1);
  expect(p.lastResult?.detail).toBe('the room is warm enough for now');
  expect(p.inv.wood).toBe(1);
});
