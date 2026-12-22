import { expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { createBuilding } from '../src/sim/buildings';
import { doorPoint, enterHome, leaveHome } from '../src/sim/habitation';
import { shelterAt, updateNeeds } from '../src/sim/needs';
import { RNG } from '../src/sim/rng';
import { isSupportedRulesVersion } from '../src/sim/rulesversion';
import { testKit } from '../src/sim/scenes';
import { settingsFor } from './helpers/util';

function home(type: 'hut' | 'house', rulesVersion = 340) {
  const w = testKit.flatWorld(settingsFor('home-cover', { dynamics: 'rich', rulesVersion, immigration: false }));
  const p = testKit.addPerson(w, new RNG(32), { name: 'Ada', x: 36.5, y: 42.5, age: 25 });
  const b = createBuilding(w, type, 40, 40, p.hhId);
  w.households.find(h => h.id === p.hhId)!.homeId = b.id;
  testKit.finish(w, 'natural');
  Object.assign(p, doorPoint(b));
  expect(enterHome(w, p, b)).toBeNull();
  return { w, p, b, protection: () => shelterAt(w, p.x, p.y, p) };
}

it.each(['hut', 'house'] as const)('keeps partial protection inside a worn %s', type => {
  const { w, p, b, protection } = home(type);
  const full = type === 'house' ? 16 : 12;
  for (const [condition, cover] of [[100, 1], [30, 1], [29.97, 0.99975], [15, 0.875], [3, 0.775]]) {
    b.condition = condition;
    expect(protection().cover).toBeCloseTo(cover, 8);
    expect(protection().bonus).toBeCloseTo(full * cover, 8);
  }
  const back = deserializeWorld(serializeWorld(w));
  expect(shelterAt(back, p.x, p.y, back.persons.find(x => x.id === p.id))).toEqual(protection());
  leaveHome(w, p);
  expect(protection().cover).toBe(0);
});

it('slows actual cold loss in rain without granting immediate warmth', () => {
  const { w, p, b, protection } = home('hut');
  b.condition = 15;
  Object.assign(w.weather, { temp: -10, rain: 1 });
  p.needs.warmth = 40;
  const back = deserializeWorld(serializeWorld(w));
  const prior = back.persons.find(x => x.id === p.id)!;
  const restore = parseIntervention('rich-no-340').install!();
  try {
    expect(protection()).toMatchObject({ bonus: 5, cover: 0.5 });
    updateNeeds(back, prior);
  } finally { restore(); }
  updateNeeds(w, p);
  expect(p.needs.warmth).toBeLessThan(40);
  expect(p.needs.warmth).toBeGreaterThan(prior.needs.warmth);
});

it('preserves earlier homes and leaves isolated candidate versions unsupported', () => {
  const { b, protection } = home('house', 331);
  b.condition = 29;
  expect(protection()).toMatchObject({ bonus: 7, cover: 0.5 });
  b.condition = 30;
  expect(protection()).toMatchObject({ bonus: 14, cover: 1 });
  for (let v = 332; v < 340; v++) expect(isSupportedRulesVersion(v)).toBe(false);
});
