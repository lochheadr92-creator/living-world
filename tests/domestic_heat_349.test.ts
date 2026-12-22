import { expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { addPerson, building, done, learn, stage } from './helpers/kit';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity, stepActivity } from '../src/sim/activities';
import { decide, generateOptions } from '../src/sim/decision';
import { consume, conservationReport } from '../src/sim/economy';
import { doorPoint, enterHome } from '../src/sim/habitation';
import { hearthTick } from '../src/sim/hearth';
import { updateNeeds } from '../src/sim/needs';
import { perceive } from '../src/sim/perception';
import { REVIEW_EVERY } from '../src/sim/constants';
import type { Items, Person, World } from '../src/sim/types';

function room(version = 349, stock: Items = { wood: 1 }, pack: Items = {}, inside = true) {
  const s = stage('heat-at-home'), { w } = s;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const p = addPerson(s, 'Ada', 41.5, 44.5, { age: 31, energy: 90, hunger: 95, thirst: 95, inv: pack });
  const home = building(s, 'hut', 40, 40, p.hhId, stock);
  home.hearth = { fuel: 0, heat: 0 };
  w.households.find(h => h.id === p.hhId)!.homeId = home.id;
  done(s);
  w.tick = 860;
  w.light = 1;
  Object.assign(w.weather, { temp: -11, rain: 0.5, storm: 0 });
  p.needs.warmth = 34;
  Object.assign(p, doorPoint(home));
  if (inside) expect(enterHome(w, p, home)).toBeNull();
  learn(w, p, home);
  return { w, p, home };
}
function options(w: World, p: Person) {
  return generateOptions(w, p, true, true).options;
}
function tick(w: World, p: Person) {
  w.tick++;
  for (const b of w.buildings) hearthTick(w, b);
  updateNeeds(w, p);
  perceive(w, p);
  stepActivity(w, p);
}
function work(w: World, p: Person) {
  for (let i = 0; i < 90 && p.activity; i++) tick(w, p);
  expect(p.activity).toBeNull();
  expect(conservationReport(w).ok).toBe(true);
}

it('reproduces leaving the home to withdraw the indoor fuel under the previous rules', () => {
  const { w, p, home } = room(348);
  const draw = options(w, p).find(o => o.kind === 'withdraw' && o.targetId === home.id && o.tag === 'fire')!;
  expect(draw).toBeDefined();
  startActivity(w, p, draw.make!()!);
  expect(p.activity?.phase).toBe('travel');
  tick(w, p);
  expect(p.indoors).toBeFalsy();
});

it.each(['wood', 'offcuts'] as const)('takes one available %s indoors, tends the hearth and feels later heat', item => {
  const { w, p, home } = room(349, { [item]: 1 });
  const before = serializeWorld(w);
  const draw = options(w, p).find(o => o.kind === 'withdraw' && o.targetId === home.id && o.tag === 'fire');
  expect(draw?.need).toBe('warmth');
  expect(serializeWorld(w)).toBe(before);
  decide(w, p, 'cooling room');
  expect(p.activity).toMatchObject({ kind: 'withdraw', phase: 'work', data: { hearthSupply: item } });
  expect(home.store.items[item]).toBe(1);
  work(w, p);
  expect(p.indoors).toBe(home.id);
  expect(p.inv[item]).toBe(1);
  expect(home.hearth!.heat).toBe(0);
  decide(w, p, 'collected fuel');
  expect(p.activity).toMatchObject({ kind: 'fuel_fire', phase: 'work', targetId: home.id });
  work(w, p);
  expect(p.inv[item] ?? 0).toBe(0);
  expect(home.store.items[item] ?? 0).toBe(0);
  expect(home.hearth!.fuel).toBe(item === 'wood' ? 380 : 190);
  expect(home.hearth!.heat).toBe(0);
  const cold = p.needs.warmth;
  for (let i = 0; i < 180; i++) tick(w, p);
  expect(home.hearth!.heat).toBeGreaterThan(0);
  expect(p.needs.warmth).toBeGreaterThan(cold);
  expect(conservationReport(w).ok).toBe(true);
});

const indoor = (w: World, p: Person) => options(w, p).find(o => o.key.startsWith('hearth_supply:'));

it('keeps the stock for later when heat remaining in the room suffices', () => {
  const { w, p, home } = room();
  home.hearth!.heat = 17;
  // A change in the room has no effect on the choice before perception.
  expect(indoor(w, p)).toBeDefined();
  learn(w, p, home);
  expect(indoor(w, p)).toBeUndefined();
  expect(home.store.items.wood).toBe(1);
  expect(options(w, p).some(o => o.key === 'hearth_fuel:' + home.id)).toBe(false);
});

it('prefers one offcut bundle and cannot use a timeworn sight, a full pack or an exterior glimpse', () => {
  const { w, p, home } = room(349, { wood: 3, offcuts: 2 });
  expect(indoor(w, p)?.make!()?.data.items).toEqual({ offcuts: 1 });
  w.tick += REVIEW_EVERY * 2 + 1;
  expect(indoor(w, p)).toBeUndefined();
  const out = room(349, { wood: 2 }, {}, false);
  expect(indoor(out.w, out.p)).toBeUndefined();
  const full = room(349, { wood: 1 }, { stone: 20 });
  expect(indoor(full.w, full.p)).toBeUndefined();
  learn(w, p, home);
  p.needs.thirst = 1;
  expect(indoor(w, p)).toBeUndefined();
});

it.each(['taken', 'full', 'claim', 'door'] as const)('rechecks the draw before transferring, %s', change => {
  const { w, p, home } = room();
  startActivity(w, p, indoor(w, p)!.make!()!);
  if (change === 'taken') consume(w, home.store.items, 'wood', 1, 'staged competing use');
  if (change === 'full') home.hearth!.fuel = 1450;
  if (change === 'claim') p.commitments.push({ id: w.nextId++, requestId: 0, kind: 'deliver', item: 'wood', amount: 1,
    status: 'active', siteId: 0, made: w.tick, deadline: w.tick + 1000, to: 999 });
  if (change === 'door') p.indoors = 0;
  work(w, p);
  expect(p.lastResult?.outcome).toBe('failed');
  expect(p.inv.wood ?? 0).toBe(0);
  expect(home.store.items.wood ?? 0).toBe(change === 'taken' ? 0 : 1);
});

it.each([4, 5] as const)('continues a draw in format %i and rejects unrelated goods and an earlier version', format => {
  const { w, p } = room();
  const a = indoor(w, p)!.make!()!;
  startActivity(w, p, a);
  tick(w, p);
  const copy = deserializeWorld(serializeWorld(w, format));
  a.data.items.stone = 1;
  expect(() => deserializeWorld(serializeWorld(w, format))).toThrow(/hearth supply/);
  delete a.data.items.stone;
  w.settings.rulesVersion = 348;
  expect(() => deserializeWorld(serializeWorld(w, format))).toThrow(/hearth supply/);
  w.settings.rulesVersion = 349;
  work(w, p);
  work(copy, copy.byId.get(p.id) as Person);
  expect(serializeWorld(w, format)).toBe(serializeWorld(copy, format));
});

it('keeps the original outdoor withdrawal on isolated removal', () => {
  const undo = parseIntervention('rich-no-349').install!();
  try {
    const { w, p, home } = room();
    expect(indoor(w, p)).toBeUndefined();
    const old = options(w, p).find(o => o.kind === 'withdraw' && o.targetId === home.id && o.tag === 'fire');
    expect(old?.need).toBeNull();
  } finally { undo(); }
});

it.each(['fuel', 'heat'] as const)('keeps fuel in hand when another source suffices during the job, %s', change => {
  const { w, p, home } = room(349, {}, { wood: 1 });
  const tend = options(w, p).find(o => o.key === 'hearth_fuel:' + home.id)!;
  startActivity(w, p, tend.make!()!);
  if (change === 'fuel') home.hearth!.fuel = 900;
  else home.hearth!.heat = 17;
  work(w, p);
  expect(p.inv.wood).toBe(1);
  expect(p.lastResult?.detail).toMatch(/warm enough|already has fuel/);
});
