// Rules 303 (src/sim/meal_danger.ts): only a wolf calls off a meal. Every situation here is STAGED: it checks a rule, it is not an example of
// spontaneous behaviour. The ordinary-world origin is repair R1 of the chain audit at rules 298 (docs/MEAL_DANGER.md): shared breakfasts
// called off "a wolf came near" while only the household's own livestock stood near the table. Each check goes through the real meal
// code (breakfast option, mealTick), with the rules-302 contrast, the part's switch and the lab arm.
import { afterEach, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { startActivity } from '../src/sim/activities';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { makeFarmAnimal } from '../src/sim/livestock';
import { MEAL_DANGER_PARTS, MEAL_DANGER_RANGE, callsOffMeal, mealDangerOn, mealDangerPartOn, setMealDanger } from '../src/sim/meal_danger';
import { mealTick } from '../src/sim/meals';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import type { Animal, Meal, World } from '../src/sim/types';
import { makeWolf } from '../src/sim/wildlife';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, stage } from './helpers/kit';

afterEach(() => { setMealDanger(true); });

type Kind = 'sheep' | 'chicken' | 'deer' | 'wolf';
/**
 * Ada and her housemate Bea at home with three portions of bread, fond of each other, early on a rich day. Ada asks Bea to breakfast
 * and Bea accepts. Nothing else lives in the world.
 */
function breakfast(version: number) {
  const s = stage(`meal-danger-${version}`), w = s.w;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const needs = { hunger: 70, thirst: 100, energy: 100, traits: { sociability: 1, generosity: 1 } };
  const host = addPerson(s, 'Ada', 42, 24, needs);
  const guest = addPerson(s, 'Bea', 44, 24, { ...needs, hh: host.hhId });
  const home = building(s, 'hut', 44, 22, host.hhId, { bread: 3 });
  w.households.find((h) => h.id === host.hhId)!.homeId = home.id;
  done(s);
  for (const p of [host, guest]) { learn(w, p, home); perceive(w, p); p.nextThink = 99999; }
  relOf(guest, host.id).affinity = 100;
  relOf(host, guest.id).affinity = 100;
  const invite = generateOptions(w, host, true, true).options.find((o) => o.key.startsWith('breakfast:'));
  expect(invite, 'Ada is offered a breakfast').toBeTruthy();
  startActivity(w, host, invite!.make!()!);
  for (let i = 0; i < 300 && !w.meals.some((m) => m.accepted.includes(guest.id)); i++) stepWorld(w);
  const meal = w.meals.find((m) => m.breakfast)!;
  expect(meal?.accepted).toContain(guest.id);
  expect(w.animals.length).toBe(0);
  return { w, host, guest, home, meal };
}

/** An animal of the kind standing `d` tiles east of the table (a farm animal belongs to the household). */
function near(w: World, meal: Meal, kind: Kind, d = 3, hhId = 0): Animal {
  const a = kind === 'wolf' || kind === 'deer' ? makeWolf(w, meal.x + d, meal.y, kind) : makeFarmAnimal(w, meal.x + d, meal.y, kind, 'f');
  if (a.sheep) a.sheep.hhId = hhId;
  w.animals.push(a);
  return a;
}

/** One pass of the meal upkeep with the animal standing still: is the meal still on, and why it ended if not. */
function afterTick(w: World, meal: Meal): string {
  mealTick(w);
  return meal.status === 'cancelled' ? `cancelled: ${meal.end}` : meal.status;
}

it('rules 303 is the current version and is supported', () => {
  expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(303);
  expect(SUPPORTED_RULES_VERSIONS).toContain(303);
  expect(SUPPORTED_RULES_VERSIONS).toContain(302);
  expect(MEAL_DANGER_PARTS).toEqual(['wolf']);
  expect(MEAL_DANGER_RANGE).toBe(6);
});

it("the household's own sheep, a hen or a deer by the table called the breakfast off at rules 302, and does not at 303", () => {
  for (const kind of ['sheep', 'chicken', 'deer'] as const) {
    const old = breakfast(302);
    near(old.w, old.meal, kind, 3, old.host.hhId);
    expect(afterTick(old.w, old.meal), `${kind} at 302`).toBe('cancelled: a wolf came near');
    const now = breakfast(303);
    near(now.w, now.meal, kind, 3, now.host.hhId);
    expect(afterTick(now.w, now.meal), `${kind} at 303`).not.toMatch(/^cancelled/);
  }
});

it('a wolf by the table still calls the breakfast off at rules 303, with the same reason', () => {
  const { w, meal } = breakfast(303);
  near(w, meal, 'wolf', 3);
  expect(afterTick(w, meal)).toBe('cancelled: a wolf came near');
});

it('a wolf at the edge of the range: inside it calls the meal off, at the range it does not', () => {
  const inside = breakfast(303);
  near(inside.w, inside.meal, 'wolf', MEAL_DANGER_RANGE - 0.1);
  expect(afterTick(inside.w, inside.meal)).toBe('cancelled: a wolf came near');
  const outside = breakfast(303);
  near(outside.w, outside.meal, 'wolf', MEAL_DANGER_RANGE);
  expect(afterTick(outside.w, outside.meal)).not.toMatch(/^cancelled/);
});

it('the switch thrown, the lab arm and an authored world keep the rules 302 behaviour at 303', () => {
  setMealDanger(false, 'wolf');
  expect(mealDangerPartOn('wolf')).toBe(false);
  const off = breakfast(303);
  near(off.w, off.meal, 'sheep', 3, off.host.hhId);
  expect(afterTick(off.w, off.meal)).toBe('cancelled: a wolf came near');
  setMealDanger(true);

  const arm = parseIntervention('rich-no-meal-danger') as { install(): () => void };
  const undo = arm.install();
  expect(mealDangerPartOn('wolf')).toBe(false);
  const armed = breakfast(303);
  near(armed.w, armed.meal, 'deer', 3);
  expect(afterTick(armed.w, armed.meal)).toBe('cancelled: a wolf came near');
  undo();
  expect(mealDangerPartOn('wolf')).toBe(true);

  // authored worlds offer no breakfast, so the guard itself is asked: any animal near a table counts there, as before
  const s = stage('meal-danger-authored');
  s.w.settings.dynamics = 'authored';
  s.w.settings.rulesVersion = 303;
  const w = done(s);
  const sheep = makeFarmAnimal(w, 40, 40, 'sheep', 'f');
  expect(mealDangerOn(w, 'wolf')).toBe(false);
  expect(callsOffMeal(w, sheep)).toBe(true);
});

it("at rules 303 the breakfast is laid and eaten with the household's sheep grazing beside the table", () => {
  const { w, host, guest, home, meal } = breakfast(303);
  const sheep = near(w, meal, 'sheep', 2.5, host.hhId);
  const options = (p: typeof host) => generateOptions(w, p, true, true).options;
  for (let i = 0; i < 500 && meal.status !== 'done' && meal.status !== 'cancelled'; i++) {
    for (const [p, kind] of [[host, 'host_meal'], [guest, 'attend_meal']] as const) {
      if (!p.activity) {
        const o = options(p).find((candidate) => candidate.kind === kind);
        if (o) startActivity(w, p, o.make!()!);
      }
    }
    // the sheep stays beside the table, as a tethered or penned animal would
    sheep.x = meal.x + 2.5; sheep.y = meal.y;
    stepWorld(w);
  }
  expect(meal.end).toBe('2 ate together');
  expect(home.store.items.bread).toBe(1);
  expect(w.events.some((e) => e.text.includes('hosted a shared breakfast'))).toBe(true);
  expect(conservationReport(w).ok).toBe(true);
});
