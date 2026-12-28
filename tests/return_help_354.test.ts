import { deepHash } from './helpers/golden';
import { afterEach, expect, it } from 'vitest';
import { lifeTrace } from '../scripts/lab/life_trace';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { endActivity, startActivity } from '../src/sim/activities';
import { connectedHistory } from '../src/sim/connected_history';
import { DAY } from '../src/sim/constants';
import { decide, generateOptions, rankOptions } from '../src/sim/decision';
import { conservationReport, consume } from '../src/sim/economy';
import { describePerson } from '../src/sim/inspect';
import { perceive } from '../src/sim/perception';
import { rebuildMobileGrid } from '../src/sim/registry';
import { relOf } from '../src/sim/relations';
import { recentHelp, returnReason, setReturnHelp } from '../src/sim/return_help';
import type { Person, World } from '../src/sim/types';
import { hashWorld, stepWorld } from '../src/sim/world';
import { addPerson, done, pin, stage } from './helpers/kit';

afterEach(() => setReturnHelp(true));
const offer = (w: World, p: Person, q: Person) => generateOptions(w, p, true, true).options
  .find(o => o.key === 'socialize:' + q.id + ':offer');
function until(w: World, reached: () => boolean) {
  for (let i = 0; i < 350 && !reached(); i++) stepWorld(w);
  expect(reached()).toBe(true);
}
function setup(version = 354, hunger = 33) {
  const s = stage('help-recalled'), { w } = s;
  w.settings.rulesVersion = version;
  w.settings.dynamics = 'rich';
  const needs = { age: 31, hunger: 95, thirst: 95, energy: 95, traits: { generosity: 1, sociability: 0.8 } };
  const a = addPerson(s, 'Ada', 40, 40, { ...needs, hunger, inv: { water: 4 } });
  const b = addPerson(s, 'Bea', 44, 40, { ...needs, inv: { berries: 6 } });
  const c = addPerson(s, 'Cal', 35, 40, needs);
  done(s);
  pin(c);
  w.tick = 875;
  w.light = 1;
  for (const p of [a, b]) {
    p.nextThink = 99999;
    p.needs.warmth = p.needs.safety = 100;
    perceive(w, p);
  }
  const trace = lifeTrace(w);
  w.hooks = { ...trace.hooks, onActivityEnd: trace.end };
  return { w, a, b, c, trace };
}

function first(version = 354, hunger = 33) {
  const f = setup(version, hunger), { w, a, b } = f;
  const o = offer(w, b, a)!;
  expect(o.parts.some(([k]) => k === 'they helped me before')).toBe(false);
  startActivity(w, b, o.make!()!);
  until(w, () => !!w.conversations.length);
  until(w, () => !w.conversations.length);
  expect(a.inv.berries).toBe(2);
  expect(b.inv.berries).toBe(4);
  expect(conservationReport(w).ok).toBe(true);
  return f;
}

function later() {
  const f = first(), { w, a, b } = f;
  const source = a.relations[b.id].receivedHelp!;
  expect(source).toMatchObject({ item: 'berries', amount: 2 });
  // Stage the next day's needs. Preserve the first handover and both packs.
  w.tick += DAY;
  w.light = 1;
  a.needs.hunger = 90;
  b.needs.thirst = 18;
  for (const p of [a, b]) {
    if (p.activity) endActivity(w, p, 'interrupted', 'staged next day');
    p.nextThink = 99999;
    perceive(w, p);
  }
  return { ...f, source };
}

function approach() {
  const f = later(), { w, a, b, source } = f;
  expect(describePerson(w, a.id)?.relationships.find(r => r.id === b.id)?.favorWarmth).toContain('2 berries');
  decide(w, a, 'free');
  expect(a.activity?.data.conv?.returnHelpAt).toBe(source.at);
  expect(a.decisions?.at(-1)?.socialInfluence?.help).toEqual(source);
  until(w, () => w.conversations[0]?.phase === 2);
  expect(a.speech?.text).toContain('helped me');
  return f;
}

it('a real handover can lead to a later voluntary offer with a different resource and no return chain', () => {
  const { w, a, b, c, trace, source } = approach();
  const back = deserializeWorld(serializeWorld(w, 5));
  expect(deepHash(back)).toBe(deepHash(w));
  until(w, () => !w.conversations.length);
  until(back, () => !back.conversations.length);
  expect(serializeWorld(back)).toBe(serializeWorld(w));
  expect(a.inv.water).toBe(3);
  expect(b.inv.water).toBe(1);
  expect(a.lastInteraction?.outcome).toBe('gave gift');
  expect(a.relations[b.id].receivedHelp).toBeUndefined();
  expect(b.relations[a.id].receivedHelp).toBeUndefined();
  expect(c.relations[a.id]?.receivedHelp).toBeUndefined();
  expect(a.commitments).toHaveLength(0);
  expect(a.foodLoan).toBeUndefined();
  expect(conservationReport(w).ok).toBe(true);
  expect(trace.day().counts).toMatchObject({ 'help.start': 1, 'help.given': 1 });
  const story = connectedHistory(w, a.id).stories.find(s => s.title.includes('remembered help'))!;
  expect(story.steps[0].tick).toBe(source.at);
  expect(story.steps.map(s => s.text).join(' ')).toMatch(/2 berries.*Gave .*water/);
});

it('can change the preferred person among two legitimate offers without changing either need', () => {
  const { w, a, b, c } = later();
  c.needs.thirst = b.needs.thirst;
  Object.assign(c, { x: a.x, y: a.y + 1.5 });
  relOf(a, c.id).affinity = a.relations[b.id].affinity + 7;
  rebuildMobileGrid(w);
  perceive(w, a);
  const ranked = () => rankOptions(generateOptions(w, a, true, true)).filter(o => o.tag === 'offer');
  const before = serializeWorld(w);
  const choices = ranked();
  expect(choices[0].targetId).toBe(b.id);
  expect(choices[0].selectionReason).toContain('2 berries');
  expect(choices.find(o => o.targetId === c.id)?.selectionReason).toBeUndefined();
  setReturnHelp(false);
  expect(ranked()[0].targetId).toBe(c.id);
  expect(serializeWorld(w)).toBe(before);
});

it.each(['resolved', 'lost', 'interrupted'] as const)('keeps the earlier kindness without a second handover when %s', outcome => {
  const { w, a, b, trace, source } = approach();
  if (outcome === 'resolved') b.needs.thirst = 95;
  if (outcome === 'lost') consume(w, a.inv, 'water', 4, 'staged loss in transit');
  if (outcome === 'interrupted') endActivity(w, a, 'interrupted', 'an urgent need');
  until(w, () => !w.conversations.length);
  expect(a.relations[b.id].receivedHelp).toEqual(source);
  expect(b.inv.water ?? 0).toBe(0);
  expect(a.lastInteraction?.outcome).toBe(outcome === 'interrupted' ? 'cut short' : 'nothing received');
  expect(trace.day().counts['help.empty']).toBe(1);
  expect(conservationReport(w).ok).toBe(true);
});

it('counts an offer once if suspended work also ends on the reply tick', () => {
  const { w, a, b, trace } = setup();
  let extra = 0;
  // Reproduce the two end callbacks from river tick 27351 without changing either pack.
  w.hooks!.onActivityEnd = (p, activity, outcome, detail) => {
    if (p === a && activity.kind === 'converse') {
      extra++;
      trace.end(p, { ...activity, kind: 'gather', data: {} }, 'interrupted', 'suspended work ended');
    }
    trace.end(p, activity, outcome, detail);
  };
  startActivity(w, b, offer(w, b, a)!.make!()!);
  until(w, () => !!w.conversations.length);
  until(w, () => !w.conversations.length);
  expect(extra).toBe(1);
  const observed = trace.day();
  expect(observed.counts).toMatchObject({ 'offer.gave gift': 1, 'offer.received gift': 1 });
  expect(observed.examples['offer.received gift'][0].kind).toBe('converse');
  expect(a.inv.berries).toBe(2);
});

it('requires an actual transfer before remembering help', () => {
  const { w, a, b } = setup();
  startActivity(w, b, offer(w, b, a)!.make!()!);
  until(w, () => w.conversations[0]?.phase === 2);
  endActivity(w, b, 'interrupted', 'cut short before the handover');
  expect(a.inv.berries ?? 0).toBe(0);
  expect(a.relations[b.id]?.receivedHelp).toBeUndefined();
});

it('waits a day, expires after twelve and leaves promises, disagreements and urgent needs alone', () => {
  const { w, a, b } = first();
  const note = a.relations[b.id].receivedHelp!;
  expect(returnReason(w, a, b.id)).toBeUndefined();
  w.tick = note.at + DAY;
  expect(returnReason(w, a, b.id)).toEqual(note);
  a.foodLoan = { at: note.at, lender: b.id };
  expect(returnReason(w, a, b.id)).toBeUndefined();
  delete a.foodLoan;
  a.relations[b.id].avoidUntil = w.tick + 50;
  expect(returnReason(w, a, b.id)).toBeUndefined();
  w.tick += 100;
  a.needs.energy = 1;
  expect(returnReason(w, a, b.id)).toBeUndefined();
  w.tick = note.at + 12 * DAY;
  expect(recentHelp(w, a, b.id)).toBeUndefined();
});

it('checks both saved perspectives and the time on a pending offer', () => {
  const { w, a, b, source } = approach();
  const load = () => deserializeWorld(serializeWorld(w));
  expect(load().persons.find(p => p.id === a.id)?.relations[b.id].receivedHelp).toEqual(source);
  const old = hashWorld(w);
  source.amount = 0;
  expect(hashWorld(w)).not.toBe(old);
  expect(load).toThrow(/remembered help/);
  source.amount = 2;
  w.conversations[0].data.returnHelpAt = w.tick + 1;
  expect(load).toThrow(/return of help/);
  w.conversations[0].data.returnHelpAt = source.at;
  w.conversations[0].data.items = { water: 0.5 };
  expect(load).toThrow(/return of help/);
  w.conversations[0].data.items = { water: 1 };
  w.settings.rulesVersion = 353;
  expect(load).toThrow('Invalid social choice evidence');
  delete a.decisions!.at(-1)!.socialInfluence;
  expect(load).toThrow('Invalid remembered help');
});

it('checks the approach before conversation and rejects a mixed obligation', () => {
  const { w, a } = later();
  decide(w, a, 'free');
  expect(deepHash(deserializeWorld(serializeWorld(w)))).toBe(deepHash(w));
  a.activity!.data.conv!.kindnessAt = w.tick;
  expect(() => deserializeWorld(serializeWorld(w))).toThrow('Invalid return of help');
});

it.each([353, 354])('reproduces refusing food because of hunger at %i with the feature absent', version => {
  setReturnHelp(version === 353);
  const { w, a, b } = setup(version);
  startActivity(w, b, offer(w, b, a)!.make!()!);
  until(w, () => !b.activity);
  expect(b.log.at(-1)?.text).toContain('more pressing needs');
  expect(a.inv.berries).toBeUndefined();
});

it.each(['cold', 'thirst', 'gone'] as const)('keeps the refusal for an unmet need or missing goods when %s', issue => {
  const { w, a, b } = setup();
  startActivity(w, b, offer(w, b, a)!.make!()!);
  if (issue === 'cold') a.needs.warmth = 1;
  if (issue === 'thirst') a.needs.thirst = 23;
  if (issue === 'gone') consume(w, b.inv, 'berries', 6, 'lost en route');
  until(w, () => !b.activity);
  expect(b.log.at(-1)?.text).toContain('more pressing needs');
  expect(a.relations[b.id]?.receivedHelp).toBeUndefined();
  expect(conservationReport(w).ok).toBe(true);
});

it.each([353, 354])('preserves ordinary giving without a new memory at %i with the feature absent', version => {
  setReturnHelp(version === 353);
  const { a, b } = first(version, 40);
  expect(a.relations[b.id].receivedHelp).toBeUndefined();
});
