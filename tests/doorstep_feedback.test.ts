import type {Person} from '../src/sim/types';
import {decide, generateOptions} from '../src/sim/decision';
import {perceive} from '../src/sim/perception';
import {leaveHome} from '../src/sim/habitation';
import {serializeWorld, deserializeWorld} from '../src/app/save';
import {recentlyLeftFood} from '../src/sim/promise_knowledge';
import {recordDoorMeal, reportedDoorMeal, shareDoorMeal} from '../src/sim/doorway_meal';
import {DAY} from '../src/sim/constants';
import {abortConversationFor} from '../src/sim/social';
import {expect, it} from 'vitest';
import {building, pin} from './helpers/kit';
import {foodHelpScene} from './helpers/food_help';
import {observe} from '../src/sim/knowledge';
import {endActivity, newActivity, startActivity} from '../src/sim/activities';
import {stepWorld} from '../src/sim/world';
import {conservationReport, gatherFromSource, transfer} from '../src/sim/economy';

function promisedFoodAwayFromHome(rulesVersion: number, witnessAtDoor = false) {
  const f = foodHelpScene({version: rulesVersion, source: 'fish_spot'});
  const hut = building(f.s, 'hut', 44, 38, f.ada.hhId);
  f.w.households.find(h => h.id === f.ada.hhId)!.homeId = hut.id;
  observe(f.w, f.ben, hut);
  observe(f.w, f.ada, hut);
  f.ask();
  const req = f.w.requests.find(r => r.from === f.ada.id && r.to === f.ben.id);
  expect(req?.status).toBe('promised');
  const cm = f.ben.commitments.find(c => c.requestId === req!.id)!;
  expect(cm.destId).toBe(hut.id);
  endActivity(f.w, f.ada, 'interrupted', 'staged absence');
  f.ada.x = 20.5;
  f.ada.y = 70.5;
  pin(f.ada);
  f.release();
  for (let i = 0; i < 2500 && cm.status === 'active'; i++) {
    if (witnessAtDoor && f.ben.activity?.kind === 'deposit' && f.ben.activity.phase === 'work') {
      f.ada.x = f.ben.x;
      f.ada.y = f.ben.y;
    }
    stepWorld(f.w);
  }
  expect(cm.status).toBe('done');
  expect(hut.store.items.fish).toBe(req!.delivered);
  expect(req!.delivered).toBeGreaterThan(0);
  expect(conservationReport(f.w).ok).toBe(true);
  return {...f, hut, req: req!, cm};
}

it('retains the rules 306 doorstep log on the old delivery pathway', () => {
  const f = promisedFoodAwayFromHome(306);
  expect(f.ada.log.some(l => /left \d+ fish at our door, as promised/.test(l.text))).toBe(true);
  expect(f.ada.socialMemory?.find(m => m.requestId === f.req.id)?.expectation?.received).toBe(0);
});

it('the recipient can witness a real deposit without receiving it in their pack', () => {
  const f = promisedFoodAwayFromHome(307, true);
  const memory = recollection(f, f.ada);
  expect(memory?.completion).toMatchObject({source: 'observed completion',
    doorDelivery: {buildingId: f.hut.id, item: 'fish', amount: f.req.delivered}});
  expect(memory?.expectation?.received).toBe(0);
  expect(memory?.task?.receipt).toBeUndefined();
});

type DeliveryScene = ReturnType<typeof promisedFoodAwayFromHome>;
function recollection(f: DeliveryScene, p: Person) {
  return p.socialMemory?.find(m => m.requestId === f.req.id);
}

function bringTogether(f: DeliveryScene) {
  leaveHome(f.w, f.ada);
  leaveHome(f.w, f.ben);
  f.ben.x = f.ada.x + 0.5;
  f.ben.y = f.ada.y;
  for (const person of [f.ada, f.ben]) {
    for (const need of ['hunger', 'thirst', 'energy', 'warmth', 'safety'] as const) person.needs[need] = 100;
    pin(person);
  }
  perceive(f.w, f.ben);
  perceive(f.w, f.ada);
}

// The rendezvous and decision to start talking are staged. The news owner runs the exchange.
function chat(f: DeliveryScene, speaker: Person, listener: Person, interruptBeforeNews = false, askForFood = false) {
  if (speaker.activity) endActivity(f.w, speaker, 'interrupted', 'staged conversation');
  if (listener.activity) endActivity(f.w, listener, 'interrupted', 'staged conversation');
  speaker.cooldowns.pause = 0;
  listener.cooldowns.pause = 0;
  const a = newActivity(f.w, speaker, {kind: 'socialize', label: 'Chat', goal: 'staged meeting',
    targetType: 'person', targetId: listener.id, tx: listener.x, ty: listener.y,
    spotX: speaker.x, spotY: speaker.y, minCommit: 100, maxTicks: 600, data: askForFood ?
      {purpose: 'request', conv: {reqKind: 'food', item: null, amount: 2}} : {purpose: 'chat', conv: {}}});
  startActivity(f.w, speaker, a);
  for (let i = 0; i < 600 && (speaker.activity?.id === a.id || speaker.convId); i++) {
    stepWorld(f.w);
    if (interruptBeforeNews && speaker.convId) {
      abortConversationFor(f.w, speaker);
      break;
    }
  }
  pin(speaker);
  pin(listener);
}

it('a deposit is known to its helper, reaches the absent recipient only through contact, and stays distinct from personal receipt', () => {
  const f = promisedFoodAwayFromHome(307);
  const actual = recollection(f, f.ben)?.completion;
  expect(actual?.doorDelivery).toMatchObject({buildingId: f.hut.id, item: 'fish', amount: f.req.delivered});
  expect(recollection(f, f.ada)?.completion).toBeUndefined();
  expect(f.ada.log.some(l => /left \d+ fish at our door/.test(l.text))).toBe(false);
  expect(recentlyLeftFood(f.w, f.ada, f.ada.beliefs[f.hut.id])).toBeUndefined();
  const homeMealOption = () => generateOptions(f.w, f.ada, true, true).options.find(o => o.key === `eat_store:${f.hut.id}`);
  f.ada.needs.hunger = 35;
  expect(homeMealOption()).toBeUndefined();
  const stockBeforeTalk = {...f.hut.store.items};
  bringTogether(f);
  chat(f, f.ben, f.ada, true);
  expect(recollection(f, f.ada)?.completion).toBeUndefined();
  chat(f, f.ben, f.ada);
  const heard = recollection(f, f.ada);
  expect(heard?.completion?.source).toBe('helper report');
  expect(heard?.completion?.doorDelivery).toEqual(actual?.doorDelivery);
  expect(heard?.expectation?.received).toBe(0);
  expect(heard?.task?.receipt).toBeUndefined();
  expect(f.hut.store.items).toEqual(stockBeforeTalk);
  expect(recentlyLeftFood(f.w, f.ada, f.ada.beliefs[f.hut.id])).toBeDefined();
  f.ada.needs.hunger = 35;
  expect(homeMealOption()?.selectionReason).toMatch(/check whether there is food/);
  expect(recentlyLeftFood(f.w, f.ada, {...f.ada.beliefs[f.hut.id], seen: f.w.tick})).toBeUndefined();
  expect(recentlyLeftFood(f.w, f.ada, {...f.ada.beliefs[f.hut.id], id: 99001})).toBeUndefined();
  const depositTime = heard!.completion!.completedAt;
  expect(recentlyLeftFood({...f.w, tick: depositTime + DAY + 1}, f.ada, f.ada.beliefs[f.hut.id])).toBeUndefined();
  const copied = deserializeWorld(serializeWorld(f.w));
  expect(copied.persons.find(p => p.id === f.ada.id)?.socialMemory).toEqual(f.ada.socialMemory);
  expect(conservationReport(f.w).ok).toBe(true);
});

function deliveredAndReported(rulesVersion: number) {
  const f = promisedFoodAwayFromHome(rulesVersion);
  bringTogether(f);
  chat(f, f.ben, f.ada);
  const learned = recollection(f, f.ada)?.completion?.doorDelivery;
  expect(learned?.useFeedback).toBeUndefined();
  // The eater returns home. The helper remains at the rendezvous and cannot see into the home.
  f.ada.x = f.hut.doorX + 0.5;
  f.ada.y = f.hut.doorY + 0.5;
  f.ada.cooldowns.pause = 0;
  f.ada.needs.hunger = 35;
  perceive(f.w, f.ada);
  const choice = generateOptions(f.w, f.ada, true, true).options.find(o => o.kind === 'eat_store' && o.targetId === f.hut.id);
  expect(choice?.make).toBeDefined();
  const meal = choice!.make!()!;
  startActivity(f.w, f.ada, meal);
  const initialConsumption = f.w.ledger.consumed.fish ?? 0;
  for (let i = 0; i < 600 && !learned?.useFeedback; i++) stepWorld(f.w);
  expect(f.w.ledger.consumed.fish).toBeGreaterThan(initialConsumption);
  expect(learned?.useFeedback).toMatchObject({source: 'ate at the store', activityId: meal.id});
  expect(learned?.useFeedback?.hungerRelief).toBeGreaterThan(0);
  expect(recollection(f, f.ben)?.completion?.doorDelivery?.useFeedback).toBeUndefined();
  shareDoorMeal(f.w, f.ada, f.ben, 1);
  expect(recollection(f, f.ben)?.completion?.doorDelivery?.useFeedback).toBeUndefined();
  bringTogether(f);
  f.ben.indoors = f.hut.id;
  shareDoorMeal(f.w, f.ada, f.ben, 1);
  expect(recollection(f, f.ben)?.completion?.doorDelivery?.useFeedback).toBeUndefined();
  leaveHome(f.w, f.ben);
  bringTogether(f);
  chat(f, f.ada, f.ben);
  expect(recollection(f, f.ben)?.completion?.doorDelivery?.useFeedback).toMatchObject({
    source: 'recipient report', activityId: meal.id, ateAt: learned?.useFeedback?.ateAt, hungerRelief: learned?.useFeedback?.hungerRelief
  });
  expect(conservationReport(f.w).ok).toBe(true);
  return f;
}

it('records a funded store bite, keeps hunger relief private until the recipient talks to the helper, and survives continuation', () => {
  const f = deliveredAndReported(307);
  const copy = deserializeWorld(serializeWorld(f.w));
  for (let i = 0; i < 120; i++) { stepWorld(f.w); stepWorld(copy); }
  expect(serializeWorld(copy)).toEqual(serializeWorld(f.w));
});

it('a reported meal changes the helper’s next ordinary delivery decision in a matched fork', () => {
  const f = deliveredAndReported(308);
  // Stage a second request and food to fulfil it. The choice of delivery method is left to decide().
  bringTogether(f);
  transfer(f.w, f.ben.inv, f.hut.store.items, f.hut.store.cap, 'fish', f.ben.inv.fish ?? 0,
    'person:' + f.ben.id, 'building:' + f.hut.id, 'staged supplies');
  expect(f.ben.inv.fish ?? 0).toBe(0);
  f.ada.needs.hunger = 35;
  chat(f, f.ada, f.ben, false, true);
  const later = f.ben.commitments.find(c => c.requestId !== f.req.id && c.kind === 'deliver' && c.status === 'active');
  expect(later).toMatchObject({item: 'fish', to: f.ada.id, destId: f.hut.id});
  expect(gatherFromSource(f.w, f.source!, f.ben, later!.amount)).toBe(later!.amount);
  // The recipient and her store are equidistant from the helper. Both routes are viable.
  const place = f.ben.beliefs[f.hut.id];
  f.ada.x = place.x;
  f.ada.y = place.y - 4;
  f.ben.x = place.x - 2;
  f.ben.y = place.y - 2;
  perceive(f.w, f.ben);
  if (f.ben.activity) endActivity(f.w, f.ben, 'interrupted', 'staged free decision');
  f.ben.cooldowns.pause = 0;
  const snapshot = serializeWorld(f.w);
  function choose(withReport: boolean, neutralMood: boolean) {
    const w = deserializeWorld(snapshot);
    const helper = w.persons.find(p => p.id === f.ben.id)!;
    if (!withReport) delete recollection(f, helper)!.completion!.doorDelivery!.useFeedback;
    if (neutralMood) helper.mood!.level = 0;
    decide(w, helper, 'free');
    return {w, helper};
  }
  // Ben's current mood favours handing it over. A report alone does not always change the winner.
  for (const withReport of [false, true]) expect(choose(withReport, false).helper.activity).toMatchObject({kind: 'give', targetId: f.ada.id});
  // In two otherwise identical forks with neutral mood, the account changes which route he starts.
  const control = choose(false, true), reported = choose(true, true);
  expect(control.helper.activity).toMatchObject({kind: 'give', targetId: f.ada.id});
  expect(reported.helper.activity).toMatchObject({kind: 'deposit', targetId: f.hut.id});
  expect(reported.helper.lastDecision?.because).toContain('reported');
  const cm = reported.helper.commitments.find(c => c.id === later!.id)!;
  const activityId = reported.helper.activity!.id;
  for (let i = 0; i < 700 && cm.status === 'active'; i++) stepWorld(reported.w);
  const outcome = reported.helper.socialMemory?.find(m => m.requestId === cm.requestId)?.completion;
  expect(outcome).toMatchObject({activityId, doorDelivery: {buildingId: f.hut.id, item: 'fish', amount: cm.amount}});
  expect(conservationReport(reported.w).ok).toBe(true);
});

it('limits the learned route preference to the recipient, place, later food promise and age of the meal', () => {
  const f = deliveredAndReported(308);
  const later = {...f.cm, requestId: f.w.nextId, item: 'berries' as const};
  const own = recollection(f, f.ben)!;
  const meal = own.completion!.doorDelivery!.useFeedback!;
  const read = (age: number) => reportedDoorMeal({...f.w, tick: meal.ateAt + age}, f.ben, later);
  expect(read(4 * DAY)).toEqual({bonus: 4, requestId: f.req.id});
  expect(read(4 * DAY + 1)).toEqual({bonus: 2, requestId: f.req.id});
  expect(read(12 * DAY)).toEqual({bonus: 2, requestId: f.req.id});
  expect(read(12 * DAY + 1)).toBeUndefined();
  expect(reportedDoorMeal(f.w, f.ben, f.cm)).toBeUndefined();
  expect(reportedDoorMeal(f.w, f.ben, {...later, item: 'wood'})).toBeUndefined();
  expect(reportedDoorMeal(f.w, f.ben, {...later, to: f.ben.id})).toBeUndefined();
  expect(reportedDoorMeal(f.w, f.ben, {...later, destId: f.w.nextId})).toBeUndefined();
  expect(reportedDoorMeal(f.w, f.ada, later)).toBeUndefined();
  f.w.settings.rulesVersion = 307;
  expect(reportedDoorMeal(f.w, f.ben, later)).toBeUndefined();
  f.w.settings.rulesVersion = 308;
  own.completion!.doorDelivery!.useFeedback = {source: 'saw the meal', activityId: meal.activityId, ateAt: meal.ateAt, learnedAt: meal.ateAt};
  expect(reportedDoorMeal(f.w, f.ben, later)).toBeUndefined();
});

it('requires one matching known delivery and limits a table witness to what they saw', () => {
  const f = promisedFoodAwayFromHome(307);
  bringTogether(f);
  chat(f, f.ben, f.ada);
  const record = recollection(f, f.ada)!;
  const drop = record.completion!.doorDelivery!;
  const observed = recollection(f, f.ben)!.completion!.doorDelivery!;
  // Exercise the post-bite knowledge contract in isolation. The funded activity is covered above.
  const meal = newActivity(f.w, f.ada, {kind: 'eat_store', label: 'Eat', goal: 'eat', targetType: 'building',
    targetId: f.hut.id, tx: f.hut.x, ty: f.hut.y, spotX: f.hut.x, spotY: f.hut.y,
    minCommit: 1, maxTicks: 50, data: {table: true}});
  const hungerBefore = f.ada.needs.hunger - 5;
  recordDoorMeal(f.w, f.ada, {...meal, kind: 'eat'}, 'fish', hungerBefore);
  recordDoorMeal(f.w, f.ada, meal, 'berries', hungerBefore);
  recordDoorMeal(f.w, f.ada, {...meal, targetId: f.ada.id}, 'fish', hungerBefore);
  recordDoorMeal(f.w, f.ada, meal, 'fish', f.ada.needs.hunger);
  expect(drop.useFeedback).toBeUndefined();
  const second = structuredClone(record);
  second.requestId += 10000;
  f.ada.socialMemory!.push(second);
  recordDoorMeal(f.w, f.ada, meal, 'fish', hungerBefore);
  expect(drop.useFeedback).toBeUndefined();
  expect(second.completion!.doorDelivery!.useFeedback).toBeUndefined();
  f.ada.socialMemory!.pop();
  // They can see one another, but only Ada is close enough to see the household store.
  f.ada.x = f.hut.x - 0.5;
  f.ben.x = f.hut.x - 3;
  f.ada.y = f.ben.y = f.hut.y + 0.5;
  recordDoorMeal(f.w, f.ada, meal, 'fish', hungerBefore);
  expect(drop.useFeedback?.hungerRelief).toBe(5);
  expect(observed.useFeedback).toBeUndefined();
  delete drop.useFeedback;
  f.ada.indoors = f.hut.id;
  f.ben.indoors = f.hut.id;
  f.ada.x = f.ben.x = f.hut.x;
  f.ada.y = f.ben.y = f.hut.y;
  recordDoorMeal(f.w, f.ada, meal, 'fish', hungerBefore);
  const ownMeal = recollection(f, f.ada)!.completion!.doorDelivery!.useFeedback!;
  expect(ownMeal.hungerRelief).toBe(5);
  expect(observed.useFeedback?.source).toBe('saw the meal');
  expect(observed.useFeedback?.hungerRelief).toBeUndefined();
  observed.useFeedback!.hungerRelief = 5;
  expect(() => deserializeWorld(serializeWorld(f.w))).toThrow(/doorstep meal feedback/);
  delete observed.useFeedback!.hungerRelief;
  ownMeal.ateAt = record.completion!.tick - 1;
  expect(() => deserializeWorld(serializeWorld(f.w))).toThrow(/doorstep meal feedback/);
});
