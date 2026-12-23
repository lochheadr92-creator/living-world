// Rules 364 (src/sim/child_breakfast.ts): a child who accepts breakfast at home can walk to the table and eat. STAGED.
import { afterEach, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { parseIntervention } from '../scripts/lab/lab';
import { startActivity } from '../src/sim/activities';
import { setChildBreakfast } from '../src/sim/child_breakfast';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { stageOf } from '../src/sim/people';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import type { Person } from '../src/sim/types';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, stage } from './helpers/kit';

afterEach(() => setChildBreakfast(true));

/** One parent, one child, three loaves at home. The parent asks, the child says yes, and each takes only what the engine offers them. */
function morning(version: number, twin = false) {
  const s = stage('breakfast-child');
  let w = s.w;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const needs = { hunger: 70, thirst: 100, energy: 100, traits: { sociability: 1, generosity: 1 } };
  const parent = addPerson(s, 'Ada', 42, 24, { ...needs, age: 30 });
  const child = addPerson(s, 'Mia', 44, 24, { ...needs, hh: parent.hhId, age: 8 });
  const home = building(s, 'hut', 44, 22, parent.hhId, { bread: 3 });
  w.households.find((h) => h.id === parent.hhId)!.homeId = home.id;
  done(s);
  for (const p of [parent, child]) { learn(w, p, home); perceive(w, p); p.nextThink = 99999; }
  relOf(child, parent.id).affinity = 100;
  relOf(parent, child.id).affinity = 100;
  expect(stageOf(w, child)).toBe('child');
  const options = (p: Person) => generateOptions(w, p, true, true).options;
  startActivity(w, parent, options(parent).find((o) => o.key.startsWith('breakfast:'))!.make!()!);
  for (let i = 0; i < 300 && !w.meals.some((m) => m.accepted.includes(child.id)); i++) stepWorld(w);
  expect(w.meals[0]?.accepted).toContain(child.id);
  if (twin) w = deserializeWorld(serializeWorld(w));
  let offered = false;
  for (let i = 0; i < 900 && w.meals[0].status !== 'done' && w.meals[0].status !== 'cancelled'; i++) {
    for (const [id, kind] of [[parent.id, 'host_meal'], [child.id, 'attend_meal']] as const) {
      const p = w.persons.find((q) => q.id === id)!;
      if (p.activity) continue;
      const o = options(p).find((c) => c.kind === kind);
      if (!o) continue;
      if (kind === 'attend_meal') offered = true;
      startActivity(w, p, o.make!()!);
    }
    stepWorld(w);
  }
  return { w, parent, child, home, offered, meal: w.meals[0] };
}

it('a parent and a child eat breakfast together from rules 364', () => {
  for (const twin of [false, true]) {
    const { w, child, parent, offered, meal } = morning(364, twin);
    expect(offered).toBe(true);
    expect(meal.end).toBe('2 ate together');
    expect([...meal.ate].sort()).toEqual([parent.id, child.id].sort());
    expect(w.buildings[0].store.items.bread).toBe(1);
    expect(conservationReport(w).ok).toBe(true);
  }
});

it('before 364, or with the switch off, the child who said yes never comes', () => {
  const before = morning(363);
  expect(before.offered).toBe(false);
  expect(before.meal.status).toBe('cancelled');
  expect(before.meal.ate).toEqual([]);
  setChildBreakfast(false);
  expect(morning(364).offered).toBe(false);
});

it('a child is offered no meal to host and no ordinary shared meal', () => {
  const { w, child } = morning(364);
  const p = w.persons.find((q) => q.id === child.id)!;
  w.meals = [];
  expect(generateOptions(w, p, true, true).options.filter((o) => o.tag === 'meal')).toEqual([]);
  expect(parseIntervention('rich-no-child-breakfast').spec).toBe('rich-no-child-breakfast');
});
