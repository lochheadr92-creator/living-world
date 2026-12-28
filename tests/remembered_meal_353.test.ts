import { deepHash } from './helpers/golden';
import { afterEach, expect, it } from 'vitest';
import { lifeTrace } from '../scripts/lab/life_trace';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { endActivity, startActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { generateOptions, rankOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { think } from '../src/sim/mood';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { answerMeal, recallMeal, setRememberedMeal } from '../src/sim/remembered_meal';
import type { Conversation, Person, World } from '../src/sim/types';
import { hashWorld, stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, stage } from './helpers/kit';

afterEach(() => setRememberedMeal(true));

function scene(version = 353, sociability = 1) {
  const s = stage('meal-memory'), { w } = s;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const needs = { age: 30, hunger: 70, thirst: 100, energy: 100, traits: { sociability: 1, generosity: 1 } };
  const a = addPerson(s, 'Ada', 42, 24, { ...needs, traits: { ...needs.traits, sociability } });
  const b = addPerson(s, 'Bea', 44, 24, { ...needs, hh: a.hhId });
  const home = building(s, 'hut', 44, 22, a.hhId, { bread: 3 });
  w.households.find(h => h.id === a.hhId)!.homeId = home.id;
  done(s);
  for (const [p, q] of [[a, b], [b, a]]) {
    learn(w, p, home);
    perceive(w, p);
    p.nextThink = 99999;
    relOf(p, q.id).affinity = 42;
  }
  const talk = () => ({ a: a.id, b: b.id, purpose: 'chat', data: {}, start: w.tick, phase: 1 } as Conversation);
  return { w, a, b, home, talk };
}

function breakfast(sociability = 1) {
  const f = scene(353, sociability), { w, a, b, home } = f;
  const options = (p: Person) => generateOptions(w, p, true, true).options;
  const invite = options(a).find(o => o.key.startsWith('breakfast:'))!;
  startActivity(w, a, invite.make!()!);
  until(w, () => w.meals.some(m => m.accepted.includes(b.id)));
  const meal = w.meals.find(m => m.breakfast)!;
  for (let i = 0; i < 500 && meal.status !== 'done' && meal.status !== 'cancelled'; i++) {
    for (const [p, kind] of [[a, 'host_meal'], [b, 'attend_meal']] as const) {
      if (p.activity) continue;
      const o = options(p).find(o => o.kind === kind);
      if (o) startActivity(w, p, o.make!()!);
    }
    stepWorld(w);
  }
  expect(meal.end).toBe('2 ate together');
  expect(home.store.items.bread).toBe(1);
  // The diners can start unrelated work on different ticks after eating.
  // Stage the next choice when both have free hands.
  for (const p of [a, b]) {
    if (p.activity) endActivity(w, p, 'interrupted', 'staged break after breakfast');
    p.nextThink = 99999;
  }
  for (const [p, q] of [[a, b], [b, a]]) {
    expect(p.memories?.find(m => m.cause === 'shared_meal')?.who).toBe(q.id);
    p.needs.social = 12;
  }
  // Skip a day in this fixture, keeping the actual diners, meal memories and supplies.
  w.tick += DAY;
  w.light = 1;
  perceive(w, a);
  perceive(w, b);
  return f;
}

function until(w: World, ready: () => boolean) {
  for (let i = 0; i < 450 && !ready(); i++) stepWorld(w);
  expect(ready()).toBe(true);
}

function ask(sociability = 1) {
  const f = breakfast(sociability), { w, a, b } = f;
  const trace = lifeTrace(w);
  w.hooks = { ...trace.hooks, onActivityEnd: trace.end };
  const best = rankOptions(generateOptions(w, a, true, true))[0];
  expect(best.key).toBe('socialize:' + b.id + ':chat');
  startActivity(w, a, best.make!()!);
  until(w, () => !!w.conversations[0]?.mealTalk);
  expect(a.speech?.text).toContain('meal I shared');
  return { ...f, trace, talk: w.conversations[0] };
}

it('takes an actual shared breakfast through a later chat, a reply and a single company thought', () => {
  const { w, a, b, home, talk, trace } = ask();
  const restored = deserializeWorld(serializeWorld(w, 5));
  expect(deepHash(restored)).toBe(deepHash(w));
  until(w, () => !!talk.mealTalk?.reply);
  expect(talk.mealTalk?.reply).toBe('recognised');
  expect(b.speech?.text).toContain('sitting down');
  until(w, () => !w.conversations.length);
  until(restored, () => !restored.conversations.length);
  expect(serializeWorld(restored)).toBe(serializeWorld(w));
  for (const p of [a, b]) {
    expect(p.lastInteraction?.detail).toContain('Both remembered eating together');
    const thoughts = p.mood?.thoughts.filter(t => t.kind === 'lift:bond:company');
    expect(thoughts).toHaveLength(1);
    expect(thoughts![0].why).toContain('remembering that meal');
    expect(thoughts![0].value).toBeLessThanOrEqual(6.5);
    expect(p.memories?.filter(m => m.cause === 'shared_meal')).toHaveLength(1);
  }
  expect(home.store.items.bread).toBe(1);
  expect(conservationReport(w).ok).toBe(true);
  expect(trace.day().counts).toMatchObject({ 'mealTalk.recognised': 1, 'mealTalk.enjoyed': 2 });
});

it('does not pay for an interruption even after a matching reply', () => {
  const { w, a, b, talk, trace } = ask();
  until(w, () => !!talk.mealTalk?.reply);
  b.x += 16;
  stepWorld(w);
  expect(a.lastInteraction?.detail).toContain('cut short');
  expect(a.mood?.thoughts.some(t => t.why.includes('remembering that meal'))).toBe(false);
  expect(trace.day().counts['mealTalk.interrupted']).toBe(1);
});

it('lets individual sociability shape the thought without adding a second reward', () => {
  const { w, a, b, talk } = ask(0.1);
  until(w, () => !w.conversations.length);
  expect(talk.mealTalk?.reply).toBe('recognised');
  const values = (p: Person) => p.mood?.thoughts.filter(t => t.kind === 'lift:bond:company').map(t => t.value);
  expect(values(a)).toHaveLength(1);
  expect(values(b)).toHaveLength(1);
  expect(values(a)![0]).toBeLessThan(values(b)![0]);
});

function remembered(version = 353) {
  const f = scene(version), { w, a, b } = f;
  w.tick = 400;
  w.light = 1;
  think(w, a, 'shared_meal', 6, DAY / 2, 'sat down to a shared meal', b.id);
  think(w, b, 'shared_meal', 6, DAY / 2, 'sat down to a shared meal', a.id);
  w.tick += DAY;
  a.needs.social = 20;
  return f;
}

it.each(['sated', 'recent', 'avoiding', 'urgent', 'unseen', 'other topic', 'earlier', 'removed'])('skips the topic when %s', key => {
  const { w, a, b, talk } = remembered(key === 'earlier' ? 352 : 353);
  const c = talk();
  if (key === 'removed') setRememberedMeal(false);
  if (key === 'sated') a.needs.social = 80;
  if (key === 'recent') w.tick--;
  if (key === 'avoiding') a.relations[b.id].avoidUntil = w.tick + 10;
  if (key === 'urgent') a.needs.hunger = 1;
  if (key === 'unseen') b.x += 15;
  if (key === 'other topic') c.data.kidTopic = 'play';
  expect(recallMeal(w, c, a, b)).toBeUndefined();
  expect(a.memories![0].discussed).toBeUndefined();
  expect(c.mealTalk).toBeUndefined();
});

it('makes a particular memory available only once to either speaker', () => {
  const { w, a, b, talk } = remembered();
  const c = talk();
  expect(recallMeal(w, c, a, b)).toContain('meal');
  expect(answerMeal(w, c, b, a)).toContain('I do');
  w.tick += 2 * DAY;
  b.needs.social = 10;
  expect(recallMeal(w, talk(), a, b)).toBeUndefined();
  expect(recallMeal(w, { ...talk(), a: b.id, b: a.id }, b, a)).toBeUndefined();
});

it('distinguishes a one-sided memory and a meal on a different day', () => {
  for (const mismatch of ['diner', 'date']) {
    const { w, a, b, talk } = remembered();
    const c = talk();
    if (mismatch === 'diner') b.memories![0].who = 0;
    else b.memories![0].at--;
    expect(recallMeal(w, c, a, b)).toContain('meal');
    expect(answerMeal(w, c, b, a)).toContain('can’t quite place');
    expect(c.mealTalk?.reply).toBe('uncertain');
    expect(b.memories![0].discussed).toBeUndefined();
  }
});

it('validates the time, version and live conversation at a save boundary', () => {
  const { w, a, talk } = ask();
  const load = () => deserializeWorld(serializeWorld(w));
  expect(load().conversations[0].mealTalk).toEqual(talk.mealTalk);
  const old = hashWorld(w);
  talk.mealTalk!.asked++;
  expect(hashWorld(w)).not.toBe(old);
  expect(load).toThrow(/conversation about a meal/);
  talk.mealTalk!.asked--;
  w.settings.rulesVersion = 352;
  expect(load).toThrow(/shared meal recollection/);
  w.settings.rulesVersion = 353;
  a.memories!.find(m => m.discussed)!.discussed = w.tick + 1;
  expect(load).toThrow(/shared meal recollection/);
});
