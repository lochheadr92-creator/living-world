import { expect, it } from 'vitest';
import { lifeTrace } from '../scripts/lab/life_trace';
import { parseIntervention } from '../scripts/lab/lab';
import { addPerson, building, done, learn, stage } from './helpers/kit';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity, stepActivity } from '../src/sim/activities';
import { DAY, TICKS_PER_YEAR } from '../src/sim/constants';
import { decide, generateOptions } from '../src/sim/decision';
import { conservationReport, consume, transfer } from '../src/sim/economy';
import { doorPoint, enterHome, leaveHome } from '../src/sim/habitation';
import { hearthTick } from '../src/sim/hearth';
import { updateNeeds } from '../src/sim/needs';
import { perceive } from '../src/sim/perception';
import type { Items, Person, World } from '../src/sim/types';

function scene(pack: Items = { wood: 1 }, stock: Items = {}, tick = 6 * DAY + 860) {
  const s = stage('winter-fuel'), { w } = s;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = 350;
  const p = addPerson(s, 'Ada', 41.5, 44.5, { age: 31, energy: 90, hunger: 95, thirst: 95, inv: pack });
  const home = building(s, 'hut', 40, 40, p.hhId, stock);
  home.hearth = { fuel: 0, heat: 0 };
  w.households.find(h => h.id === p.hhId)!.homeId = home.id;
  done(s);
  w.tick = tick;
  w.light = 1;
  Object.assign(w.weather, { temp: 21, rain: 0, storm: 0 });
  p.needs.warmth = 85;
  Object.assign(p, doorPoint(home));
  expect(enterHome(w, p, home)).toBeNull();
  learn(w, p, home);
  return { w, p, home };
}
function offer(w: World, p: Person) {
  return generateOptions(w, p, true, true).options.find(o => o.key.startsWith('winter_fuel:'));
}
function step(w: World, p: Person) {
  w.tick++;
  for (const b of w.buildings) hearthTick(w, b);
  updateNeeds(w, p);
  perceive(w, p);
  stepActivity(w, p);
}
function work(w: World, p: Person) {
  for (let i = 0; i < 150 && p.activity; i++) step(w, p);
  expect(p.activity).toBeNull();
  expect(conservationReport(w).ok).toBe(true);
}
function promise(w: World, p: Person) {
  p.commitments.push({ id: w.nextId++, requestId: 0, kind: 'deliver', item: 'wood', amount: 1,
    status: 'active', siteId: 0, made: w.tick, deadline: w.tick + 1000, to: 999 });
}

it.each(['wood', 'offcuts'] as const)('chooses to lay in %s and can use the stock in winter', item => {
  const { w, p, home } = scene({ [item]: 1 });
  const trace = lifeTrace(w);
  w.hooks = { ...trace.hooks, onActivityEnd: trace.end };
  const before = serializeWorld(w);
  expect(offer(w, p)?.cargo).toEqual({ [item]: 1 });
  expect(serializeWorld(w)).toBe(before);
  decide(w, p, 'preparing');
  expect(p.activity).toMatchObject({ kind: 'deposit', phase: 'work', data: { winterFuel: item } });
  expect(p.activity!.label).toContain('winter fuel');
  expect(home.store.items[item] ?? 0).toBe(0);
  work(w, p);
  expect(p.indoors).toBe(home.id);
  expect(p.inv[item] ?? 0).toBe(0);
  expect(home.store.items[item]).toBe(1);
  expect(p.beliefs[home.id].items?.[item]).toBe(1);
  expect(home.hearth).toEqual({ fuel: 0, heat: 0 });
  // Stage the next cold spell. The person must still choose and do each job.
  w.tick = 8 * DAY + 860;
  w.weather.temp = -11;
  p.needs.warmth = 34;
  learn(w, p, home);
  decide(w, p, 'cold');
  expect(p.activity?.data.hearthSupply).toBe(item);
  work(w, p);
  expect(home.store.items[item] ?? 0).toBe(0);
  if (item === 'wood') {
    const copy = deserializeWorld(serializeWorld(w));
    const old = copy.byId.get(p.id) as Person;
    const undo = parseIntervention('rich-no-350').install!();
    try {
      decide(copy, old, 'tending');
      expect(old.intentions.some(i => i.status === 'active' && i.kind === 'tool' && i.makes === 'basket')).toBe(true);
      expect(old.lastResult?.detail).toMatch(/no unreserved fuel/);
      expect(old.inv.wood).toBe(1);
      expect(conservationReport(copy).ok).toBe(true);
    } finally { undo(); }
  }
  decide(w, p, 'tending');
  expect(p.activity?.kind).toBe('fuel_fire');
  work(w, p);
  expect(home.hearth!.fuel).toBe(item === 'wood' ? 380 : 190);
  const cold = p.needs.warmth;
  for (let i = 0; i < 180; i++) step(w, p);
  expect(p.needs.warmth).toBeGreaterThan(cold);
  trace.afterTick();
  expect(trace.day().counts).toMatchObject({ 'fuel.indoorDraw': 1, 'fuel.indoorFeed': 1, 'fuel.indoorWarmer': 1,
    'winter.preparedFeed': 1, 'winter.preparedWarmer': 1 });
  expect(conservationReport(w).ok).toBe(true);
});

it('walks back and enters through the door for the physical transfer', () => {
  const { w, p, home } = scene();
  expect(leaveHome(w, p)).toBeNull();
  p.y += 3;
  const a = offer(w, p)!.make!()!;
  startActivity(w, p, a);
  expect(a.phase).toBe('travel');
  expect(home.store.items.wood ?? 0).toBe(0);
  work(w, p);
  expect(p.indoors).toBe(home.id);
  expect(home.store.items.wood).toBe(1);
});

it.each(['stale', 'told', 'no count', 'cold', 'thirst', 'repair', 'promise', 'no fuel', 'no hearth', 'old rules', 'authored'] as const)
('requires a free unit, current sight, time and safety, %s', reason => {
  const { w, p, home } = scene();
  const b = p.beliefs[home.id];
  if (reason === 'stale') b.stockObservation!.seen = w.tick - DAY;
  if (reason === 'told') b.src = 'told';
  if (reason === 'no count') b.stockObservation!.mode = 'glance';
  if (reason === 'cold') w.weather.temp = -15;
  if (reason === 'thirst') p.needs.thirst = 9;
  if (reason === 'repair') b.cond = 40;
  if (reason === 'promise') promise(w, p);
  if (reason === 'no fuel') consume(w, p.inv, 'wood', 1, 'another job');
  if (reason === 'no hearth') delete b.hearth;
  if (reason === 'old rules') w.settings.rulesVersion = 349;
  if (reason === 'authored') w.settings.dynamics = 'authored';
  expect(offer(w, p)).toBeUndefined();
});

it('leaves room for food, prefers offcuts and respects the remaining half unit', () => {
  expect(offerFor({ wood: 1 }, { berries: 35 })).toBeUndefined();
  expect(offerFor({ wood: 2 }, { wood: 1, offcuts: 1 })).toBeUndefined();
  expect(offerFor({ wood: 1, offcuts: 1 }, { wood: 1, offcuts: 1 })).toEqual({ offcuts: 1 });
  expect(offerFor({ wood: 1, offcuts: 1 }, { wood: 2 })).toBeUndefined();
  function offerFor(pack: Items, stock: Items) {
    const { w, p } = scene(pack, stock);
    return offer(w, p)?.cargo;
  }
});

it.each(['taken', 'supplied', 'claim', 'access', 'winter', 'hearth'] as const)('rechecks at transfer, %s', change => {
  const { w, p, home } = scene({ wood: change === 'supplied' ? 2 : 1 }, { wood: 1 });
  startActivity(w, p, offer(w, p)!.make!()!);
  if (change === 'taken') consume(w, p.inv, 'wood', 1, 'another job');
  if (change === 'supplied') {
    transfer(w, p.inv, home.store.items, home.store.cap, 'wood', 1, 'person:' + p.id, 'building:' + home.id, 'deposit');
  }
  if (change === 'claim') promise(w, p);
  if (change === 'access') home.hhId = 999;
  if (change === 'winter') w.tick = 8 * DAY;
  if (change === 'hearth') delete home.hearth;
  work(w, p);
  expect(p.lastResult?.outcome).toBe('failed');
  expect(p.inv.wood ?? 0).toBe(change === 'taken' ? 0 : 1);
  expect(home.store.items.wood).toBe(change === 'supplied' ? 2 : 1);
});

it('does not read a loss through the wall or replace fuel by decree in spring', () => {
  const { w, p, home } = scene({ wood: 1 }, { wood: 2 });
  expect(leaveHome(w, p)).toBeNull();
  p.y = home.y + home.h + 4;
  consume(w, home.store.items, 'wood', 1, 'another person took fuel');
  learn(w, p, home);
  expect(p.beliefs[home.id].items?.wood).toBe(2);
  expect(offer(w, p)).toBeUndefined();
  Object.assign(p, doorPoint(home));
  learn(w, p, home);
  expect(p.beliefs[home.id].items?.wood).toBe(1);
  expect(enterHome(w, p, home)).toBeNull();
  learn(w, p, home);
  expect(offer(w, p)).toBeDefined();
  w.tick = TICKS_PER_YEAR + 860;
  learn(w, p, home);
  expect(offer(w, p)).toBeUndefined();
  expect(home.store.items.wood).toBe(1);
  expect(conservationReport(w).ok).toBe(true);
});

it.each([4, 5] as const)('preserves the job in format %i and rejects invalid cargo and earlier rules', format => {
  const { w, p } = scene();
  const a = offer(w, p)!.make!()!;
  startActivity(w, p, a);
  step(w, p);
  const copy = deserializeWorld(serializeWorld(w, format));
  a.data.items.stone = 1;
  expect(() => deserializeWorld(serializeWorld(w, format))).toThrow(/winter fuel/);
  delete a.data.items.stone;
  w.settings.rulesVersion = 349;
  expect(() => deserializeWorld(serializeWorld(w, format))).toThrow(/winter fuel/);
  w.settings.rulesVersion = 350;
  work(w, p);
  work(copy, copy.byId.get(p.id) as Person);
  expect(serializeWorld(w, format)).toBe(serializeWorld(copy, format));
});

it('can remove winter fuel alone', () => {
  const { w, p } = scene();
  const undo = parseIntervention('rich-no-350').install!();
  try { expect(offer(w, p)).toBeUndefined(); } finally { undo(); }
  expect(offer(w, p)).toBeDefined();
});
