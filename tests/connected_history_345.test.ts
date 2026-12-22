import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { endActivity, newActivity, startActivity, stepActivity } from '../src/sim/activities';
import { conservationReport, produce } from '../src/sim/economy';
import { setExternalController } from '../src/sim/external';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { historyEventDestination } from '../src/ui/connected_history';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { observeInhabitant } from '../src/agent/observe';
import { DAY } from '../src/sim/constants';
import { connectedHistory, connectedReel, connectedStories, type ConnectedStory } from '../src/sim/connected_history';
import { decide, generateOptions, rankOptions } from '../src/sim/decision';
import type { DecisionEntry } from '../src/sim/decision_ledger';
import { describeEntity, describePerson } from '../src/sim/inspect';
import type { CommunityReceipt } from '../src/sim/settlement_economy';
import { hashWorld, stepWorld } from '../src/sim/world';
import type { ItemKind, Person, World } from '../src/sim/types';
import { afterEach, describe, expect, it } from 'vitest';
import { relationshipHistory } from '../src/sim/history';
import { startArgument } from '../src/sim/social';
import { addPerson, building, done, learn, stage } from './helpers/kit';

function argument(version = 344) {
  const s = stage('connected-history-event');
  s.w.settings.dynamics = 'rich'; s.w.settings.rulesVersion = version;
  const a = addPerson(s, 'Ann', 40, 40, { age: 30 });
  const b = addPerson(s, 'Bob', 41, 40, { age: 30 });
  const w = done(s);
  startArgument(w, a, b, 'the well');
  const event = w.events.find(e => e.text.includes('argued over the well'))!;
  return { w, a, b, event };
}

describe('existing relationship event links', () => {
  it('reads the exact retained event instead of denying an existing link', () => {
    const { w, a, event } = argument();
    const rows = relationshipHistory(w, a).join('\n');
    expect(rows).toContain(`Event #${event.id}`);
    expect(rows).toContain(event.text);
    expect(rows).not.toContain('Event link not recorded.');
  });
  it('distinguishes an identified but no longer retained event from an unlinked note', () => {
    const { w, a, event } = argument();
    w.events = []; w.chronicle = [];
    expect(relationshipHistory(w, a).join('\n')).toContain(`Event #${event.id} is no longer retained`);
  });
  it('keeps the correct historical unlinked negative case', () => {
    const { w, a } = argument(181);
    expect(relationshipHistory(w, a).join('\n')).toContain('Event link not recorded.');
  });
});

// STAGED projection records. Real capture/finite-transfer checks belong to community_history_345 tests.
// These cases test whether a viewer tells the truth about valid retained evidence, including its absences.
function fixture() {
  const s = stage('connected-history-projection');
  s.w.settings.dynamics = 'rich'; s.w.settings.rulesVersion = 345;
  const a = addPerson(s, 'Ann', 40, 40, { age: 30 });
  const b = addPerson(s, 'Bob', 41, 40, { age: 30 });
  const c = addPerson(s, 'Cora', 42, 40, { age: 30 });
  const store = building(s, 'storehouse', 44, 40, 0, { grain: 12 });
  const well = building(s, 'well', 38, 44);
  const w = done(s); w.tick = 1000;
  w.economicObservations = { since: 0, production: [], flows: [], communitySince: 0, communityDropped: 0, community: [] };
  return { ...s, w, a, b, c, store, well };
}
function record(f: ReturnType<typeof fixture>, kind: CommunityReceipt['kind'], person: Person, buildingId: number, tick: number, n = 1, item: ItemKind = 'grain') {
  const r: CommunityReceipt = { kind, personId: person.id, buildingId, activityId: f.w.nextId++, firstTick: tick, lastTick: tick, amount: n, ...(kind === 'repair' ? {} : { item }) };
  f.w.economicObservations!.community!.push(r);
  f.w.economicObservations!.community!.sort((a, b) => a.lastTick - b.lastTick || a.activityId - b.activityId);
  return r;
}
function foodPair() { const f = fixture(); record(f, 'deposit', f.a, f.store.id, 100, 12); record(f, 'eat', f.b, f.store.id, 200, 3); return f; }
function loan(f: ReturnType<typeof fixture>, outcome: DecisionEntry['outcome'] = 'success') {
  const receipt = { item: 'fish' as const, amount: 1, tick: 100, eventKind: 'conversation' as const, eventId: f.w.nextId++ };
  const memory = { requestId: f.w.nextId++, otherId: f.a.id, siteId: 0, tick: 100, outcome: 'fulfilled', reason: 'food from home: a portion lent', role: 'asker' as const, task: { kind: 'food' as const, item: 'fish' as const, asked: 1, offered: 1, receipt } };
  f.b.socialMemory = [memory];
  const d: DecisionEntry = { tick: 400, trigger: 'need low', key: `socialize:${f.a.id}:offer`, chosen: 'Offer food to Ann', kind: 'socialize', targetId: f.a.id, forPlan: 0, activityId: f.w.nextId++, passedOver: ['rest'], setAside: [], socialInfluence: { otherId: f.a.id, reason: 'a portion owed', value: 12, loanAt: 100 }, ...(outcome ? { outcome, detail: outcome === 'failed' ? 'Ann is too busy to stop' : outcome === 'interrupted' ? 'danger interrupted the approach' : 'conversation done', endedAt: 450 } : {}) };
  f.b.decisions = [d]; return { memory, d };
}
const storyText = (s: ConnectedStory) => [...s.steps, ...s.additional].map(x => x.text).join('\n') + '\n' + s.limits.join('\n');
const byKind = (w: World, kind: ConnectedStory['kind']) => connectedStories(w).filter(s => s.kind === kind);

describe('retained shared food and building connections', () => {
  it('shows exact deposit and later use amounts without assigning mixed units or intent', () => {
    const f = foodPair(), s = byKind(f.w, 'shared-food')[0];
    expect(s.complete).toBe(true); expect(s.placeId).toBe(f.store.id);
    expect(storyText(s)).toContain('Ann put 12 grain'); expect(storyText(s)).toContain('Bob ate 3 grain');
    expect(storyText(s)).toContain('do not identify whose food units'); expect(storyText(s)).toContain('intended to feed');
    expect(s.steps.map(x => x.tick)).toEqual([100, 200]);
  });
  it('keeps intervening deposits, different foods and partial physical use factual', () => {
    const f = foodPair(); record(f, 'deposit', f.c, f.store.id, 150, 2, 'berries');
    const s = byKind(f.w, 'shared-food')[0];
    expect(s.complete).toBe(true); expect(s.steps[0].text).toContain('Cora put 2 berries');
    expect(s.additional.some(x => x.text.includes('Ann put 12 grain'))).toBe(true);
    expect(storyText(s)).not.toMatch(/Cora fed Bob|Cora.s berries reached Bob/);
    expect(connectedHistory(f.w, f.a.id).stories.find(x => x.kind === 'shared-food')!.steps[0].text).toContain('Ann put 12 grain');
  });
  it('does not make a complete chain from earlier, simultaneous, own or other-place use', () => {
    for (const variant of ['earlier', 'same tick', 'own', 'other place'] as const) {
      const f = fixture(); record(f, 'deposit', f.a, f.store.id, 200);
      record(f, 'eat', variant === 'own' ? f.a : f.b, variant === 'other place' ? f.well.id : f.store.id, variant === 'earlier' ? 100 : variant === 'same tick' ? 200 : 300);
      expect(byKind(f.w, 'shared-food')[0].complete, variant).toBe(false);
    }
  });
  it('does not turn failed activity text, current stock or no retained use into a delivery', () => {
    const f = fixture(); f.a.lastResult = { tick: 100, label: 'deposit grain', outcome: 'failed', detail: 'full store' };
    expect(byKind(f.w, 'shared-food')).toHaveLength(0);
    record(f, 'deposit', f.a, f.store.id, 200);
    expect(byKind(f.w, 'shared-food')[0].limits.join(' ')).toContain('does not establish that nobody benefited');
  });
  it('honours aggregate work intervals instead of assuming order inside one span', () => {
    const f = fixture(), d = record(f, 'deposit', f.a, f.store.id, 100, 4); d.lastTick = 300;
    record(f, 'eat', f.b, f.store.id, 200);
    expect(byKind(f.w, 'shared-food')[0].complete).toBe(false);
    record(f, 'eat', f.b, f.store.id, 301);
    expect(byKind(f.w, 'shared-food')[0].complete).toBe(true);
  });
  it('shows a finisher without erasing earlier unrecorded builders', () => {
    const f = fixture(); f.well.built = 100; f.well.builtBy = [f.a.id];
    record(f, 'drink', f.b, f.well.id, 200, 1, 'water');
    const s = byKind(f.w, 'building-use').find(s => s.placeId === f.well.id)!;
    expect(s.complete).toBe(true); expect(s.steps[0].text).toBe('Finished by: Ann.');
    expect(storyText(s)).toContain('not sole-creator credit');
    expect(storyText(s)).toContain('Bob drank 1 water');
    expect(storyText(s)).toContain('separately from completion');
  });
  it('uses all recorded civic work and material contributors without elevating the finisher event', () => {
    const f = fixture(); f.store.built = 100; f.store.builtBy = [f.a.id, f.c.id]; f.store.builtAll = true;
    f.w.civicProjects = [{ id: f.w.nextId++, townshipId: 0, siteId: 900, organiserId: f.a.id, proposed: 10, reason: 'staged shared storage', status: 'completed', outcome: 'finished', ended: 100, buildingId: f.store.id, participants: [
      { personId: f.a.id, requestId: 0, since: 10, status: 'supporting', reason: 'shared work', materials: { wood: 3 }, work: 20 },
      { personId: f.c.id, requestId: 0, since: 10, status: 'supporting', reason: 'shared work', materials: { stone: 2 }, work: 80 },
    ] }];
    record(f, 'withdraw', f.b, f.store.id, 200, 2);
    const s = byKind(f.w, 'building-use')[0];
    expect(s.steps[0].text).toContain('Recorded construction contributors: Ann, Cora');
    expect(s.steps[0].text).toContain('Ann: 20 work, 3 wood'); expect(s.steps[0].text).toContain('Cora: 80 work, 2 stone');
    expect(s.people).toEqual(expect.arrayContaining([f.a.id, f.b.id, f.c.id]));
  });
  it('shows actual repair gain, later use and the limit of causal attribution', () => {
    const f = fixture(); record(f, 'repair', f.a, f.well.id, 100, 0.375); record(f, 'draw', f.b, f.well.id, 200, 2, 'water');
    const s = byKind(f.w, 'building-use')[0];
    expect(s.complete).toBe(true); expect(storyText(s)).toContain('raising its condition by 0.375 points');
    expect(storyText(s)).toContain('Bob drew 2 water'); expect(storyText(s)).toContain('does not establish that this repair was necessary');
  });
  it('does not treat the same worker alone using their own repair as another person benefiting', () => {
    const f = fixture(); record(f, 'repair', f.a, f.well.id, 100, 1); record(f, 'drink', f.a, f.well.id, 200, 1, 'water');
    expect(byKind(f.w, 'building-use')[0].complete).toBe(false);
  });
  it('retains a truthful unknown name/location when current entities disappear', () => {
    const f = foodPair(); f.w.byId.delete(f.store.id); f.w.buildings = f.w.buildings.filter(b => b !== f.store);
    f.w.byId.delete(f.a.id); f.w.persons = f.w.persons.filter(p => p !== f.a);
    const s = byKind(f.w, 'shared-food')[0];
    expect(s.complete).toBe(true); expect(s.title).toContain(`shared place #${f.store.id}`);
    expect(s.links.find(l => l.id === f.store.id)?.available).toBe(false);
    expect(s.links.find(l => l.id === f.a.id)).toEqual({ id: f.a.id, label: `Person #${f.a.id}`, available: false });
    expect(s.targetId).toBe(f.b.id);
  });
  it('expires only the viewer projection and never reconstructs old rows from generic logs', () => {
    const f = foodPair(), before = JSON.stringify(f.w.economicObservations);
    f.a.log.push({ tick: 100, kind: 'work', text: 'Put 12 grain into the storehouse.' });
    f.w.tick = 200 + 4 * DAY + 1;
    expect(byKind(f.w, 'shared-food')).toHaveLength(0);
    expect(JSON.stringify(f.w.economicObservations)).toBe(before);
    expect(connectedHistory(f.w, f.store.id).retention).toContain('Missing records do not mean nothing happened');
  });
});

describe('retained relationship influence, with execution and evidence kept separate', () => {
  for (const outcome of ['success', 'failed', 'interrupted', 'partial'] as const) it(`joins actual source receipt to a selected loan attempt ending ${outcome}`, () => {
    const f = fixture(); loan(f, outcome);
    const s = byKind(f.w, 'loan-follow-up')[0];
    expect(s.complete).toBe(true); expect(s.steps[0].text).toContain('Ann handed 1 fish to Bob');
    expect(storyText(s)).toContain(`attempt ended ${outcome}`);
    expect(storyText(s)).toContain('not by itself proof that repayment goods were handed over');
    expect(storyText(s)).toContain('does not establish that removing the rating factor');
  });
  it('keeps an unknown ending incomplete and does not imply a failed promise', () => {
    const f = fixture(), { d } = loan(f); delete d.outcome; delete d.endedAt; delete d.detail;
    const s = byKind(f.w, 'loan-follow-up')[0];
    expect(s.complete).toBe(false); expect(storyText(s)).toContain('ending of this attempt is not retained');
    expect(storyText(s)).not.toContain('broke');
  });
  it('requires the same original handover date and participants; lodging is not silently made food help', () => {
    for (const why of ['date', 'partner', 'task', 'absent'] as const) {
      const f = fixture(), { memory } = loan(f);
      if (why === 'date') memory.task.receipt.tick++;
      if (why === 'partner') memory.otherId = f.c.id;
      if (why === 'task') memory.task.kind = 'lodging' as 'food';
      if (why === 'absent') f.b.socialMemory = [];
      const s = byKind(f.w, 'loan-follow-up')[0];
      expect(s.complete, why).toBe(false); expect(storyText(s)).toContain('obligation can also come from lodging');
    }
  });
  it('can read the lender\'s actual counterpart receipt without changing the borrower\'s knowledge', () => {
    const f = fixture(), { memory } = loan(f);
    f.a.socialMemory = [{ ...memory, role: 'helper', otherId: f.b.id }]; f.b.socialMemory = [];
    const before = JSON.stringify(f.b);
    expect(byKind(f.w, 'loan-follow-up')[0].complete).toBe(true);
    expect(JSON.stringify(f.b)).toBe(before);
  });
  it('labels a kindness term as a rating contribution, without attaching a nearby gift as its cause', () => {
    const f = fixture(), { d } = loan(f); d.socialInfluence = { otherId: f.a.id, reason: 'a recent kindness between us', value: 2.5 };
    const s = byKind(f.w, 'rating-factor')[0];
    expect(s.complete).toBe(false); expect(storyText(s)).toContain('rating included +2.5');
    expect(storyText(s)).not.toContain('handed 1 fish'); expect(storyText(s)).toContain('source of the recent kindness is not identified');
    expect(connectedReel(f.w)).toHaveLength(0);
  });
  it('does not invent autonomous influence for an ordinary old or manual decision', () => {
    const f = fixture(), { d } = loan(f); delete d.socialInfluence;
    expect(byKind(f.w, 'loan-follow-up')).toHaveLength(0); expect(byKind(f.w, 'rating-factor')).toHaveLength(0);
  });
});

describe('fixed manual selection, compatibility and purity', () => {
  it('keeps exactly the declared latest-three order with one entry per place/pair', () => {
    const f = foodPair(); f.store.built = 50; f.store.builtBy = [f.c.id];
    record(f, 'repair', f.a, f.well.id, 250); record(f, 'drink', f.b, f.well.id, 300, 1, 'water'); loan(f);
    const third = building({ w: f.w, rng: f.rng }, 'storehouse', 50, 40);
    record(f, 'deposit', f.a, third.id, 500); record(f, 'eat', f.c, third.id, 600);
    const before = JSON.stringify(f.w.economicObservations), chosen = connectedReel(f.w);
    expect(chosen).toHaveLength(3); expect(chosen.map(s => s.tick)).toEqual([600, 450, 300]);
    expect(new Set(chosen.map(s => s.group)).size).toBe(3);
    expect(JSON.stringify(f.w.economicObservations)).toBe(before);
    expect(connectedReel(f.w)).toEqual(chosen);
  });
  it('uses stable ties and excludes incomplete histories from optional reel links', () => {
    const f = foodPair(); f.store.built = 50; f.store.builtBy = [f.c.id];
    expect(connectedReel(f.w)[0].key).toBe(`building:${f.store.id}`);
    const { d } = loan(f); delete d.outcome; delete d.endedAt; delete d.detail;
    expect(connectedReel(f.w).every(s => s.kind !== 'loan-follow-up')).toBe(true);
  });
  it('finds retained event text in the chronicle and exposes a real event link', () => {
    const { w, a, event } = argument(); w.chronicle = [event]; w.events = [];
    expect(relationshipHistory(w, a).join('\n')).toContain(`Event #${event.id}`);
    const s = connectedHistory(w, a.id).stories.find(s => s.kind === 'event-link')!;
    expect(s.steps.some(step => step.eventId === event.id && step.text.includes(event.text))).toBe(true);
  });
  it('keeps the new global view opt-in and repeated reads preserve bytes, fingerprint, RNG and actor packets', () => {
    const f = foodPair(); loan(f);
    const ctx = generateOptions(f.w, f.b, true, true), ranked = rankOptions(ctx);
    const packet = JSON.stringify(observeInhabitant(f.w, f.b, ctx, ranked));
    const raw = serializeWorld(f.w), hash = hashWorld(f.w), rng = JSON.stringify(f.w.rng);
    expect(describePerson(f.w, f.b.id)!.connectedHistory).toBeUndefined();
    expect(describeEntity(f.w, f.store.id)!.connectedHistory).toBeUndefined();
    for (let i = 0; i < 4; i++) {
      expect(describePerson(f.w, f.b.id, { connectedHistory: true })!.connectedHistory!.stories.length).toBeGreaterThan(0);
      expect(describeEntity(f.w, f.store.id, { connectedHistory: true })!.connectedHistory!.stories.length).toBeGreaterThan(0);
      connectedReel(f.w); relationshipHistory(f.w, f.b);
    }
    expect(serializeWorld(f.w)).toBe(raw); expect(hashWorld(f.w)).toBe(hash); expect(JSON.stringify(f.w.rng)).toBe(rng);
    expect(JSON.stringify(observeInhabitant(f.w, f.b, ctx, ranked))).toBe(packet);
    expect(packet).not.toContain('communityReceipts'); expect(packet).not.toContain('connectedHistory');
  });
  for (const format of [4, 5] as const) it(`retains the same projection across format ${format} save/reload`, () => {
    const f = foodPair(); loan(f);
    const expected = connectedHistory(f.w, f.b.id), raw = serializeWorld(f.w, format), copy = deserializeWorld(raw);
    expect(serializeWorld(copy, format)).toBe(raw); expect(connectedHistory(copy, f.b.id)).toEqual(expected);
  });
  it('does not backfill community history for an old save', () => {
    const f = fixture(); f.w.settings.rulesVersion = 344; delete f.w.economicObservations;
    const raw = serializeWorld(f.w), copy = deserializeWorld(raw);
    expect(connectedHistory(copy, f.store.id).stories).toHaveLength(0);
    expect(connectedHistory(copy, f.store.id).retention).toContain('Earlier contributions and use may still have happened');
    expect(serializeWorld(copy)).toBe(raw);
  });
});

afterEach(() => setExternalController(null));

// Check where evidence begins and ends.
it('keeps interleaved segments of one physical activity separate and still joins later use', () => {
  const f = fixture(), first = record(f, 'deposit', f.a, f.store.id, 100, 2);
  record(f, 'deposit', f.c, f.store.id, 110, 1, 'fruit');
  const last = record(f, 'deposit', f.a, f.store.id, 120, 3); last.activityId = first.activityId;
  record(f, 'eat', f.b, f.store.id, 130, 1);
  const s = byKind(f.w, 'shared-food')[0];
  expect(s.steps[0].text).toContain('Ann put 3 grain'); expect(s.steps[0].tick).toBe(120);
  expect(s.additional.find(step => step.tick === 100)?.text).toContain('Ann put 2 grain');
  const copy = deserializeWorld(serializeWorld(f.w)); expect(connectedHistory(copy, f.store.id)).toEqual(connectedHistory(f.w, f.store.id));
});
it('labels rounded repair gains and never displays a tiny positive gain as zero', () => {
  for (const [gain, wording] of [[0.123456789, 'about 0.1235'], [0.00000001, 'less than 0.0001']] as const) {
    const f = fixture(); record(f, 'repair', f.a, f.well.id, 100, gain); record(f, 'drink', f.b, f.well.id, 200, 1, 'water');
    const before = JSON.stringify(f.w.economicObservations), s = byKind(f.w, 'building-use')[0];
    expect(s.steps[0].text).toContain(`condition by ${wording} points`);
    expect(s.steps[0].text).not.toContain('by 0 points'); expect(JSON.stringify(f.w.economicObservations)).toBe(before);
  }
});
it('never navigates an unlocated retained event to the default (0,0)', () => {
  const { w, a, b, event } = argument(); event.x = event.y = 0;
  expect(historyEventDestination(w, event.id)).toEqual({ id: a.id });
  w.byId.delete(a.id); w.byId.delete(b.id);
  expect(historyEventDestination(w, event.id)).toBeNull();
  expect(relationshipHistory(w, a).join('\n')).toContain(event.text);
  event.x = 12; expect(historyEventDestination(w, event.id)).toEqual({ x: 12, y: 0 });
  w.events = []; w.chronicle = []; expect(historyEventDestination(w, event.id)).toBeNull();
});

function physicalUntil(w: World, done: () => boolean, limit = 500) {
  for (let i = 0; i < limit && !done(); i++) stepWorld(w);
  expect(done(), JSON.stringify({ tick: w.tick, people: w.persons.map(p => ({ name: p.name, result: p.lastResult, activity: p.activity?.kind, conversation: p.convId })) })).toBe(true);
}
function physicalLoan() {
  const s = stage('food-next-door'), w = s.w;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = 345;
  const a = addPerson(s, 'Bo', 42, 24, { age: 32, hunger: 88, thirst: 95, energy: 95, traits: { sociability: 1 } });
  const b = addPerson(s, 'Lena', 44, 24, { age: 34, hunger: 95, thirst: 95, energy: 95, traits: { generosity: 0.25, sociability: 1 } });
  const c = addPerson(s, 'Cora', 44, 25, { age: 30, hunger: 95, thirst: 95, energy: 95, traits: { sociability: 1 } });
  const home = building(s, 'hut', 44, 22, b.hhId, { bread: 5 });
  const own = building(s, 'hut', 39, 22, a.hhId);
  w.households.find(h => h.id === b.hhId)!.homeId = home.id; w.households.find(h => h.id === a.hhId)!.homeId = own.id;
  done(s); setExternalController({ controls: () => true, choose: () => ({ kind: 'defer' }) });
  for (const p of [a, b, c]) { p.nextThink = 1e9; p.needs.warmth = p.needs.safety = 95; learn(w, p, home, own); perceive(w, p); }
  relOf(a, b.id).affinity = 35; relOf(b, a.id).affinity = 25;
  const ask = generateOptions(w, a, true, true).options.find(o => o.key === `socialize:${b.id}:request:pantry`)!;
  expect(ask).toBeDefined(); startActivity(w, a, ask.make!()!);
  physicalUntil(w, () => !!a.foodLoan); const loanAt = a.foodLoan!.at;
  expect(a.socialMemory?.some(m => m.task?.receipt?.tick === loanAt && m.task.receipt.amount > 0)).toBe(true);
  physicalUntil(w, () => !a.convId);
  w.tick += DAY; // Explicit staged due date; the earlier loan really travelled and handed over finite food.
  produce(w, a.inv, 100, 'fruit', 5, 'staged later repayment supplies');
  for (const p of [a, b, c]) perceive(w, p);
  expect(conservationReport(w).ok).toBe(true);
  return { w, a, b, c, loanAt };
}
function autonomousRepay(f: ReturnType<typeof physicalLoan>) {
  setExternalController({ controls: (_w, p) => p.id !== f.a.id, choose: () => ({ kind: 'defer' }) });
  decide(f.w, f.a, 'staged ordinary utility choice'); // Use real options and scores.
  const d = f.a.decisions!.at(-1)!;
  expect(d.key, JSON.stringify(f.a.lastDecision)).toMatch(/:repay-food$/);
  expect(d.socialInfluence).toMatchObject({ otherId: f.b.id, reason: 'a portion owed', loanAt: f.loanAt });
  expect(f.a.activity?.id).toBe(d.activityId); expect(d.outcome).toBeUndefined();
  // Defer unrelated choices while the selected activity runs normally.
  setExternalController({ controls: () => true, choose: () => ({ kind: 'defer' }) });
  return d;
}
function exportConnectionCase(f: ReturnType<typeof physicalLoan>, name: string) {
  const dir = process.env.LW345_CONNECTION_EXPORT_DIR; if (!dir) return;
  mkdirSync(dir, { recursive: true }); const raw = serializeWorld(f.w, 5);
  expect(serializeWorld(deserializeWorld(raw), 5)).toBe(raw); expect(conservationReport(f.w).ok).toBe(true);
  writeFileSync(`${dir}/${name}.save.json`, raw, { flag: 'wx' });
  writeFileSync(`${dir}/${name}.manifest.json`, JSON.stringify({ classification: 'staged actual pantry loan and autonomous utility repayment selection; not ordinary population evidence', rules: 345, tick: f.w.tick, borrower: f.a.id, lender: f.b.id, loanAt: f.loanAt, decisions: f.a.decisions, story: connectedHistory(f.w, f.a.id), conservation: conservationReport(f.w), sha256: createHash('sha256').update(raw).digest('hex') }, null, 2), { flag: 'wx' });
}
it('keeps the same selected ID through approach, conversation opening, real handover and final ending', () => {
  const f = physicalLoan(), d = autonomousRepay(f), id = d.activityId;
  physicalUntil(f.w, () => !!f.a.convId);
  const conversation = f.w.conversations.find(c => c.id === f.a.convId)!;
  expect(f.a.activity?.kind).toBe('converse'); expect(f.a.activity?.id).toBe(id);
  expect(conversation.data.giftReceipt).toBeUndefined(); expect(d.outcome).toBeUndefined();
  expect(byKind(f.w, 'loan-follow-up')[0].complete).toBe(false);
  physicalUntil(f.w, () => !!conversation.data.giftReceipt);
  expect(conversation.data.giftReceipt.outcome).toBe('received gift'); expect(f.a.foodLoan).toBeUndefined();
  expect(d.outcome).toBeUndefined(); expect(byKind(f.w, 'loan-follow-up')[0].complete).toBe(false);
  physicalUntil(f.w, () => !f.a.convId);
  expect(d.activityId).toBe(id); expect(d.outcome).toBe('success'); expect(d.detail).toBe('finished a conversation');
  expect(d.endedAt).toBe(f.a.lastInteraction?.tick); expect(f.a.lastInteraction?.outcome).toBe('repaid food loan');
  const story = byKind(f.w, 'loan-follow-up')[0]; expect(story.complete).toBe(true);
  expect(story.steps[0].tick).toBe(f.loanAt); expect(story.steps.at(-1)?.tick).toBe(d.endedAt);
  expect(conservationReport(f.w).ok).toBe(true); exportConnectionCase(f, 'loan-repayment-completed');
});
it('records a real selected approach failing when its intended listener starts another conversation', () => {
  const f = physicalLoan(), d = autonomousRepay(f);
  const chat = newActivity(f.w, f.c, { kind: 'socialize', label: 'Chat with Lena', goal: 'staged competing conversation', targetId: f.b.id, targetType: 'person', here: true, maxTicks: 500, data: { purpose: 'chat', conv: {} } });
  startActivity(f.w, f.c, chat); stepActivity(f.w, f.c);
  expect(f.b.convId).toBeGreaterThan(0); expect(f.a.convId).toBe(0);
  physicalUntil(f.w, () => d.outcome !== undefined);
  expect(d.outcome).toBe('failed'); expect(d.detail).toContain('already talking');
  expect(f.a.foodLoan?.at).toBe(f.loanAt); expect(byKind(f.w, 'loan-follow-up')[0].complete).toBe(true);
  expect(storyText(byKind(f.w, 'loan-follow-up')[0])).not.toContain('refused to repay');
  expect(conservationReport(f.w).ok).toBe(true); exportConnectionCase(f, 'loan-repayment-busy');
});
for (const delivered of [false, true]) it(`preserves the actual interrupted ending, positive repayment already delivered=${delivered}`, () => {
  const f = physicalLoan(), d = autonomousRepay(f);
  physicalUntil(f.w, () => !!f.a.convId);
  const conversation = f.w.conversations.find(c => c.id === f.a.convId)!;
  if (delivered) physicalUntil(f.w, () => !!conversation.data.giftReceipt);
  endActivity(f.w, f.a, 'interrupted', 'staged competing responsibility');
  expect(d.outcome).toBe('interrupted'); expect(d.detail).toBe('staged competing responsibility');
  expect(!!f.a.foodLoan).toBe(!delivered); expect(byKind(f.w, 'loan-follow-up')[0].complete).toBe(true);
  expect(storyText(byKind(f.w, 'loan-follow-up')[0])).toContain('attempt ended interrupted');
  expect(conservationReport(f.w).ok).toBe(true);
  if (delivered) exportConnectionCase(f, 'loan-repayment-interrupted-after-delivery');
});

it('keeps a recent whole segment whose first operation predates the last-operation window', () => {
  const f = fixture(); f.w.tick = 4 * DAY + 500;
  const deposit = record(f, 'deposit', f.a, f.store.id, 400, 2); deposit.lastTick = 600;
  record(f, 'eat', f.b, f.store.id, 700, 1);
  const view = connectedHistory(f.w, f.store.id);
  expect(view.stories.find(s => s.kind === 'shared-food')!.steps[0]).toMatchObject({ tick: 400, until: 600 });
  expect(view.retention).toContain('whose last operation is within ticks 500');
  expect(view.retention).toContain('An aggregated segment may have started earlier');
});
