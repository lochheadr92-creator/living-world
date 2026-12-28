// Staged pantry handovers, real contact and the expiry of favours at rules 344.
import { deepHash } from './helpers/golden';
import { afterEach, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { OBSERVATION_VERSION, observeInhabitant } from '../src/agent/observe';
import { PROTOCOL_V42, observationVersionFor } from '../src/agent/protocol';
import { endActivity, startActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { routineContext } from '../src/sim/daily_routines';
import { generateOptions, rankOptions } from '../src/sim/decision';
import { conservationReport, consume, produce, roomFor } from '../src/sim/economy';
import { helperExperience, setHelperLearning } from '../src/sim/helper_learning';
import { relationshipHistory } from '../src/sim/history';
import { describePerson } from '../src/sim/inspect';
import { carryCap } from '../src/sim/people';
import { perceive } from '../src/sim/perception';
import { quietCompanyStep } from '../src/sim/quiet_company';
import { adjustRel, relLabel, relOf } from '../src/sim/relations';
import { hashUnit } from '../src/sim/rng';
import { rememberRequest } from '../src/sim/social_memory';
import { hasRelationshipContinuity, relationshipContinuityOn, setRelationshipContinuity } from '../src/sim/relationship_continuity';
import { FAVOR_LIFE, favorSeek, socialGravityStep } from '../src/sim/social_gravity';
import type { ItemKind, Request, World } from '../src/sim/types';
import { hashWorld, stepWorld } from '../src/sim/world';
import { parseIntervention } from '../scripts/lab/lab';
import { addPerson, building, done, learn, pin, stage } from './helpers/kit';

afterEach(() => { setRelationshipContinuity(true); setHelperLearning(true); });

type TransferRow = { from: string; to: string; item: ItemKind; n: number; reason: string; tick: number; distance: number };
function pantryScene(version = 344, generosity = 0.25) {
  const s = stage('food-next-door'), { w } = s;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = version;
  const asker = addPerson(s, 'Bo', 42, 24, { age: 32, inv: {}, hunger: 88, thirst: 95, energy: 95 });
  const giver = addPerson(s, 'Lena', 44, 24, { age: 34, inv: {}, traits: { generosity, sociability: 1 }, hunger: 95, thirst: 95, energy: 95 });
  const outsider = addPerson(s, 'Uninvolved neighbour', 70, 60, { age: 35, hunger: 95, thirst: 95, energy: 95 });
  const home = building(s, 'hut', 44, 22, giver.hhId, { bread: 5 });
  w.households.find(h => h.id === giver.hhId)!.homeId = home.id;
  done(s);
  for (const p of [asker, giver, outsider]) p.nextThink = 1e9;
  pin(outsider); // Only the unrelated bystander is frozen; participants must really approach and talk.
  for (const p of [asker, giver]) { learn(w, p, home); perceive(w, p); }
  relOf(giver, asker.id).affinity = generosity === 1 ? 100 : generosity === 0 ? -80 : 25;
  const transfers: TransferRow[] = [];
  w.hooks = { onTransfer: row => { if (row.reason === 'neighbour household food') transfers.push({ ...row, tick: w.tick, distance: Math.hypot(asker.x - giver.x, asker.y - giver.y) }); } };
  return { w, asker, giver, outsider, home, transfers };
}
type PantryScene = ReturnType<typeof pantryScene>;
function ask(f: PantryScene): void {
  const option = generateOptions(f.w, f.asker, true, true).options.find(o => o.key === `socialize:${f.giver.id}:request:pantry`);
  expect(option, 'a real local pantry option must be offered').toBeDefined();
  const act = option!.make!(); expect(act).toBeTruthy();
  startActivity(f.w, f.asker, act!);
  expect(f.asker.activity?.phase).toBe('travel');
}
function until(w: World, predicate: () => boolean, limit = 450): void {
  for (let i = 0; i < limit && !predicate(); i++) stepWorld(w);
  expect(predicate(), `expected boundary within ${limit} physical ticks`).toBe(true);
}
function pending(f: PantryScene): Request {
  ask(f);
  until(f.w, () => f.w.requests.some(r => r.from === f.asker.id && r.to === f.giver.id && r.status === 'pending'));
  expect(f.asker.convId).toBeGreaterThan(0); expect(f.giver.convId).toBe(f.asker.convId);
  return f.w.requests.find(r => r.from === f.asker.id && r.to === f.giver.id)!;
}
function fulfilled(f: PantryScene): Request {
  ask(f);
  until(f.w, () => f.w.requests.some(r => r.from === f.asker.id && r.to === f.giver.id && r.status === 'fulfilled'));
  return f.w.requests.find(r => r.from === f.asker.id && r.to === f.giver.id)!;
}
function assertNoReceipt(f: PantryScene, request?: Request): void {
  expect(request?.helperReceipt).toBeUndefined();
  for (const p of [f.asker, f.giver, f.outsider]) expect((p.socialMemory ?? []).some(m => m.task?.receipt)).toBe(false);
  expect(f.asker.foodLoan).toBeUndefined(); expect(f.asker.inv.bread ?? 0).toBe(0);
  expect(f.transfers).toEqual([]); expect(conservationReport(f.w).ok).toBe(true);
}
function noReceiptFields(w: World): unknown {
  const raw = JSON.parse(serializeWorld(w, 4));
  raw.world.settings.rulesVersion = 343;
  for (const r of raw.world.requests) delete r.helperReceipt;
  for (const p of raw.world.persons) for (const m of p.socialMemory ?? []) if (m.task) delete m.task.receipt;
  return raw;
}

it.each([false, true])('retains the actual physical pantry handover in both personal receipts, gift=%s', gift => {
  const f = pantryScene(344, gift ? 1 : 0.25), start = { x: f.asker.x, y: f.asker.y };
  const r = fulfilled(f), moved = f.transfers[0], conversationId = f.asker.convId;
  expect(f.transfers).toHaveLength(1);
  expect(moved).toMatchObject({ from: `building:${f.home.id}`, to: `person:${f.asker.id}`, item: 'bread', n: 1 });
  expect(moved.distance).toBeLessThanOrEqual(1.6); expect(moved.tick).toBeGreaterThan(0);
  expect({ x: f.asker.x, y: f.asker.y }).not.toEqual(start);
  expect(r).toMatchObject({ from: f.asker.id, to: f.giver.id, status: 'fulfilled', offered: 1, delivered: 1, item: null });
  expect(r.helperReceipt).toEqual({ item: 'bread', amount: 1, tick: moved.tick, eventKind: 'conversation', eventId: f.asker.convId });
  expect(r.note).toContain(gift ? ' gave ' : ' lent ');
  expect(f.home.store.items.bread).toBe(4); expect(f.asker.inv.bread).toBe(1);
  expect(f.asker.foodLoan).toEqual(gift ? undefined : { lender: f.giver.id, at: moved.tick });
  for (const [p, role, other] of [[f.asker, 'asker', f.giver], [f.giver, 'helper', f.asker]] as const) {
    const m = p.socialMemory?.find(x => x.requestId === r.id);
    expect(m).toMatchObject({ role, otherId: other.id, outcome: 'fulfilled', tick: moved.tick, task: { kind: 'food', item: null, asked: 1, offered: 1, receipt: r.helperReceipt } });
    expect(relationshipHistory(f.w, p).join(' ')).toContain(`Last direct receipt: 1 bread, tick ${moved.tick}, conversation #${conversationId}`);
  }
  until(f.w, () => !f.asker.convId);
  for (const p of [f.asker, f.giver]) expect(relationshipHistory(f.w, p).join(' ')).toContain(`Last direct receipt: 1 bread, tick ${moved.tick}, conversation #${conversationId}`);
  expect(f.outsider.socialMemory ?? []).toEqual([]);
  expect(helperExperience(f.w, f.asker, f.giver.id, 'food', 'bread').bonus).toBe(0);
  const before = serializeWorld(f.w), rng = { ...f.w.rng }, fingerprint = hashWorld(f.w);
  rememberRequest(f.w, r); relationshipHistory(f.w, f.asker); describePerson(f.w, f.asker.id);
  const ctx = generateOptions(f.w, f.asker, true, true); observeInhabitant(f.w, f.asker, ctx, rankOptions(ctx), { version: 19 });
  expect(serializeWorld(f.w)).toBe(before); expect(hashWorld(f.w)).toBe(fingerprint); expect({ ...f.w.rng }).toEqual(rng);
  for (const format of [4, 5] as const) {
    const raw = serializeWorld(f.w, format), copy = deserializeWorld(raw);
    expect(serializeWorld(copy, format)).toBe(raw); expect(conservationReport(copy).ok).toBe(true);
    expect(copy.persons.find(p => p.id === f.asker.id)?.socialMemory).toEqual(f.asker.socialMemory);
  }
});

it.each([false, true])('keeps 343/removal physical outcomes and existing relationship rewards, gift=%s', gift => {
  const old = pantryScene(343, gift ? 1 : 0.25); fulfilled(old);
  expect(old.w.requests[0].helperReceipt).toBeUndefined();
  const removed = pantryScene(344, gift ? 1 : 0.25), restore = parseIntervention('rich-no-344').install!();
  try { expect(relationshipContinuityOn()).toBe(false); fulfilled(removed); } finally { restore(); }
  const current = pantryScene(344, gift ? 1 : 0.25); fulfilled(current);
  expect(removed.w.requests[0].helperReceipt).toBeUndefined(); expect(current.w.requests[0].helperReceipt).toBeDefined();
  expect(noReceiptFields(removed.w)).toEqual(noReceiptFields(old.w));
  expect(noReceiptFields(current.w)).toEqual(noReceiptFields(old.w));
  expect(current.asker.relations).toEqual(old.asker.relations); expect(current.giver.relations).toEqual(old.giver.relations);
});

it('respects the existing helper-learning removal when a transfer succeeds', () => {
  setHelperLearning(false);
  const f = pantryScene(), r = fulfilled(f);
  expect(r.helperReceipt).toBeUndefined(); expect(f.asker.socialMemory?.find(m => m.requestId === r.id)?.task?.receipt).toBeUndefined();
  expect(f.asker.foodLoan?.lender).toBe(f.giver.id); expect(f.transfers).toHaveLength(1); expect(conservationReport(f.w).ok).toBe(true);
});

it('does not record receipt or obligation when real full hands prevent transfer', () => {
  const f = pantryScene(), r = pending(f);
  produce(f.w, f.asker.inv, carryCap(f.w, f.asker), 'wood', 100, 'staged competing carried load');
  expect(roomFor(f.asker.inv, carryCap(f.w, f.asker), 'bread')).toBe(0);
  until(f.w, () => r.status !== 'pending');
  expect(r.status).toBe('failed'); expect(r.note).toContain('carry'); expect(f.home.store.items.bread).toBe(5);
  assertNoReceipt(f, r);
});

it.each(['food exhausted', 'home no longer assigned'] as const)('rechecks the actual pantry at the handover: %s', change => {
  const f = pantryScene(), r = pending(f);
  if (change === 'food exhausted') consume(f.w, f.home.store.items, 'bread', 5, 'staged prior household consumption');
  else f.w.households.find(h => h.id === f.giver.hhId)!.homeId = 0;
  until(f.w, () => r.status !== 'pending');
  expect(r.status).toBe('declined'); assertNoReceipt(f, r);
});

it('preserves an actual unwilling refusal without a receipt or implied inability', () => {
  const f = pantryScene(344, 0);
  // The prior negative relation makes food unwillingness certain, while this staged
  // pure acceptance bucket permits the separate conversation to be heard.
  let block = 0; while (block < 1000 && hashUnit(f.giver.id, f.asker.id, block) >= 0.1) block++;
  expect(block).toBeLessThan(1000); f.w.tick = block * 16;
  const r = pending(f);
  until(f.w, () => r.status !== 'pending');
  expect(r.status).toBe('declined'); expect(r.outcome).toBe('refused');
  expect(f.asker.socialMemory?.find(m => m.requestId === r.id)?.outcome).toBe('declined');
  expect(helperExperience(f.w, f.asker, f.giver.id, 'food', 'bread')).toEqual({ bonus: 0, reason: '' });
  assertNoReceipt(f, r);
});

it('keeps a busy approach distinct from a refused food request', () => {
  const f = pantryScene();
  // Staged acceptance boundary: pick a pure hash bucket above the existing maximum0.97;
  // this changes no score, randomness state or physical movement rule.
  let block = 0; while (block < 1000 && hashUnit(f.giver.id, f.asker.id, block) < 0.97) block++;
  expect(block).toBeLessThan(1000); f.w.tick = block * 16;
  ask(f); until(f.w, () => !!f.asker.lastResult);
  expect(f.asker.lastResult?.outcome).toBe('failed'); expect(f.asker.lastResult?.detail).toContain('too busy to stop');
  expect(f.w.requests).toEqual([]); expect(f.asker.cooldowns['talk' + f.giver.id]).toBeGreaterThan(f.w.tick);
  expect(f.asker.socialMemory ?? []).toEqual([]); assertNoReceipt(f);
});

it('does not turn a conversation cut short before delivery into a gift, loan or refusal', () => {
  const f = pantryScene(), r = pending(f);
  endActivity(f.w, f.asker, 'interrupted', 'staged urgent responsibility before handover');
  expect(f.asker.convId).toBe(0); expect(f.giver.convId).toBe(0);
  expect(f.asker.lastInteraction?.outcome).toBe('cut short'); expect(f.giver.lastInteraction?.outcome).toBe('cut short');
  expect(r.status).not.toBe('fulfilled'); expect(r.status).not.toBe('declined');
  for (let i = 0; i < 35; i++) stepWorld(f.w);
  assertNoReceipt(f, r);
});

it.each([4, 5] as const)('replays an actual pending pantry conversation across save format%s without duplicate receipt', format => {
  const f = pantryScene(), r = pending(f), raw = serializeWorld(f.w, format), copy = deserializeWorld(raw);
  expect(serializeWorld(copy, format)).toBe(raw); expect(r.helperReceipt).toBeUndefined();
  for (let i = 0; i < 140; i++) { stepWorld(f.w); stepWorld(copy); }
  expect(serializeWorld(copy, format)).toBe(serializeWorld(f.w, format));
  const restored = copy.requests.find(q => q.id === r.id)!;
  expect(restored.status).toBe('fulfilled'); expect(restored.helperReceipt?.amount).toBe(1);
  const person = copy.persons.find(p => p.id === f.asker.id)!;
  expect(person.socialMemory?.filter(m => m.requestId === r.id)).toHaveLength(1);
  expect(f.transfers).toHaveLength(1); expect(conservationReport(f.w).ok).toBe(true); expect(conservationReport(copy).ok).toBe(true);
});

function expiryScene(version = 344) {
  const s = stage('relationship-expiry-boundary'), { w } = s;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = version; w.tick = 100;
  const a = addPerson(s, 'Ari', 30, 30, { age: 35, energy: 30 });
  const b = addPerson(s, 'Bea', 32, 30, { age: 33, energy: 90 }); done(s);
  // The supplied relationship receives a favour through real quiet company.
  const r = relOf(a, b.id); r.kin = 'sibling'; r.lastMet = 100; r.familiarity = 3; r.affinity = 7; r.trust = 14; r.debt = 0.5;
  r.history = Array.from({ length: 6 }, (_, i) => ({ tick: 90 + i, text: `earlier retained note ${i}` }));
  quietCompanyStep(w); expect(r.favorWarmth?.until).toBe(100 + FAVOR_LIFE);
  b.x = 60; b.px = 60; w.tick = r.favorWarmth!.until;
  return { w, a, b, r };
}
function physical(w: World): unknown {
  return { tick: w.tick, rng: { ...w.rng }, ledger: structuredClone(w.ledger), events: structuredClone(w.events), people: w.persons.map(p => ({ id: p.id, x: p.x, y: p.y, px: p.px, py: p.py, needs: { ...p.needs }, inv: { ...p.inv }, activity: structuredClone(p.activity), hhId: p.hhId, alive: p.alive })) };
}

it('expires favour once with bounded history and no invented meeting, feelings, family contact or physics', () => {
  const { w, a, b, r } = expiryScene(), before = physical(w), feelings = [r.affinity, r.trust, r.familiarity, r.debt], context = routineContext(w, a);
  expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(20); expect(context.contact).toBe('0:');
  expect(favorSeek(w, a, b.id)).toBe(0); socialGravityStep(w);
  expect(r.favorWarmth).toBeUndefined(); expect(r.lastMet).toBe(100);
  expect([r.affinity, r.trust, r.familiarity, r.debt]).toEqual(feelings); expect(routineContext(w, a)).toEqual(context);
  expect(r.history).toHaveLength(6); expect(r.history[0].text).toBe('earlier retained note 1');
  expect(r.history.at(-1)).toEqual({ tick: w.tick, text: 'a recent kindness wore off' }); expect(physical(w)).toEqual(before);
  const once = serializeWorld(w); socialGravityStep(w); expect(serializeWorld(w)).toBe(once);
  const ctx = generateOptions(w, a, true, true), obs = observeInhabitant(w, a, ctx, rankOptions(ctx), { version: 19 });
  expect(obs.people.relations.find(x => x.id === b.id)?.lastMet).not.toContain('just now');
  const copy = deserializeWorld(serializeWorld(w, 5)); expect(deepHash(copy)).toBe(deepHash(w)); expect(conservationReport(copy).ok).toBe(true);
});

it('keeps the exact expiry boundary reloadable and leaves a still-live favour unchanged', () => {
  const { w, r } = expiryScene(); w.tick--;
  const live = serializeWorld(w, 5); socialGravityStep(w); expect(serializeWorld(w, 5)).toBe(live);
  w.tick++; const raw = serializeWorld(w, 5), copy = deserializeWorld(raw);
  expect(serializeWorld(copy, 5)).toBe(raw); socialGravityStep(w); socialGravityStep(copy);
  expect(serializeWorld(copy, 5)).toBe(serializeWorld(w, 5)); expect(r.lastMet).toBe(100);
});

it('does not erase an independently applied contact update on the expiry tick', () => {
  const { w, a, b, r } = expiryScene();
  adjustRel(a, b.id, w.tick, { fam: 0.5, note: 'separately observed contact at this tick' });
  const genuine = r.lastMet; socialGravityStep(w);
  expect(r.lastMet).toBe(genuine); expect(r.history.at(-2)?.text).toBe('separately observed contact at this tick');
  expect(r.history.at(-1)?.text).toBe('a recent kindness wore off'); expect(r.familiarity).toBe(3.5);
});

it('preserves 343 expiry semantics exactly under the 344 removal, while authored worlds add nothing', () => {
  const old = expiryScene(343); socialGravityStep(old.w);
  expect(old.r.lastMet).toBe(old.w.tick); expect(routineContext(old.w, old.a).contact).toContain(String(old.b.id));
  const removed = expiryScene(344), restore = parseIntervention('rich-no-344').install!();
  try { expect(hasRelationshipContinuity(removed.w)).toBe(false); socialGravityStep(removed.w); } finally { restore(); }
  const a = JSON.parse(serializeWorld(old.w)), b = JSON.parse(serializeWorld(removed.w)); b.world.settings.rulesVersion = a.world.settings.rulesVersion;
  expect(b).toEqual(a);
  const s = stage('authored-relationship-continuity'); s.w.settings.dynamics = 'authored'; s.w.settings.rulesVersion = 344;
  addPerson(s, 'Unchanged', 35, 35); done(s); const before = serializeWorld(s.w);
  expect(hasRelationshipContinuity(s.w)).toBe(false); socialGravityStep(s.w); expect(serializeWorld(s.w)).toBe(before);
});

it('exposes the existing active favour without relabelling friendship or changing observation19/protocol42', () => {
  const { w, a, b, r } = expiryScene(); w.tick = r.favorWarmth!.until - DAY + 10;
  const label = relLabel(r), before = serializeWorld(w), rng = { ...w.rng };
  const first = describePerson(w, a.id)!, second = describePerson(w, a.id)!;
  const view = first.relationships.find(x => x.id === b.id)!;
  expect(view.favorWarmth).toBe('a recent kindness, for 1 more day'); expect(view.label).toBe(label); expect(second).toEqual(first);
  expect(view.favorWarmth).not.toContain('lent'); expect(view.favorWarmth).not.toContain('bread');
  const ctx = generateOptions(w, a, true, true), obs = observeInhabitant(w, a, ctx, rankOptions(ctx));
  expect(OBSERVATION_VERSION).toBe(20); expect(observationVersionFor(PROTOCOL_V42)).toBe(19);
  expect(obs.people.relations.find(x => x.id === b.id)).not.toHaveProperty('favorWarmth');
  expect(serializeWorld(w)).toBe(before); expect({ ...w.rng }).toEqual(rng);
});

it('lets the viewer enumerate a weak favour tie beyond 14 while retaining the inhabitant and history caps', () => {
  const s = stage('relationship-viewer-all'), { w } = s; w.settings.dynamics = 'rich'; w.settings.rulesVersion = 344; w.tick = 100;
  const a = addPerson(s, 'Viewer subject', 35, 35, { age: 35, energy: 30 });
  const weak = addPerson(s, 'Quiet companion', 37, 35, { age: 33, energy: 90 });
  const others = Array.from({ length: 15 }, (_, i) => addPerson(s, `Known neighbour ${i}`, 60 + i % 5, 48 + Math.floor(i / 5), { age: 32 }));
  done(s);
  const tie = relOf(a, weak.id); tie.affinity = -0.55; tie.familiarity = 9.5; tie.lastMet = 70;
  for (let i = 0; i < others.length; i++) { const r = relOf(a, others[i].id); r.affinity = 5 + i; r.familiarity = 3; r.lastMet = 80 + i; }
  quietCompanyStep(w); expect(tie.favorWarmth).toBeDefined();
  const before = serializeWorld(w), rng = { ...w.rng }, view = describePerson(w, a.id)!;
  expect(view.relationships).toHaveLength(16);
  expect(view.relationships.findIndex(r => r.id === weak.id)).toBeGreaterThanOrEqual(14);
  expect(view.relationships.find(r => r.id === weak.id)).toMatchObject({ label: 'Acquaintance', favorWarmth: 'a recent kindness, for 3 more days' });
  const ctx = generateOptions(w, a, true, true), obs = observeInhabitant(w, a, ctx, rankOptions(ctx), { version: 19 });
  expect(obs.people.relations).toHaveLength(14); expect(obs.people.relations.some(r => r.id === weak.id)).toBe(false);
  expect(relationshipHistory(w, a).filter(row => row.includes(': trust '))).toHaveLength(12);
  expect(describePerson(w, a.id)).toEqual(view); expect(serializeWorld(w)).toBe(before); expect({ ...w.rng }).toEqual(rng);
});

it('keeps the actual first pantry-loan receipt visible when the conversation is cut short after handover', () => {
  const f = pantryScene(), r = fulfilled(f);
  expect(f.transfers).toHaveLength(1); expect(r.helperReceipt?.amount).toBe(1);
  expect(f.asker.socialMemory?.find(m => m.requestId === r.id)?.task?.receipt).toEqual(r.helperReceipt);
  endActivity(f.w, f.asker, 'interrupted', 'staged urgent departure after physical receipt');
  expect(f.asker.lastInteraction?.outcome).toBe('cut short'); expect(f.asker.convId).toBe(0);
  expect(f.asker.foodLoan?.lender).toBe(f.giver.id); expect(r.status).toBe('fulfilled');
  const before = serializeWorld(f.w), history = relationshipHistory(f.w, f.asker).join(' ');
  expect(history).toContain(`${f.giver.name}: relationship measures not recorded.`);
  expect(f.asker.relations[f.giver.id]).toBeUndefined();
  const copy = deserializeWorld(serializeWorld(f.w, 5)), copiedAsker = copy.persons.find(p => p.id === f.asker.id)!;
  expect(serializeWorld(copy, 5)).toBe(serializeWorld(f.w, 5));
  expect(relationshipHistory(copy, copiedAsker).join(' ')).toBe(history);
  expect(copiedAsker.relations[f.giver.id]).toBeUndefined();
  expect(history).toContain(`Request #${r.id}`); expect(history).toContain('Last direct receipt: 1 bread');
  expect(history).toContain(' lent '); expect(serializeWorld(f.w)).toBe(before); expect(conservationReport(f.w).ok).toBe(true);
});

it('bounds the pure receipt-only history union to 12 partners and 3 receipts without replacing real contact dates', () => {
  // Synthetic retained memories isolate the reader's bounds only. Actual material delivery,
  // participant attribution and interruption are established by the physical tests above.
  const s = stage('bounded-receipt-history'), { w } = s; w.settings.dynamics = 'rich'; w.settings.rulesVersion = 344; w.tick = 100;
  const a = addPerson(s, 'Reader', 35, 35, { age: 35 }), b = addPerson(s, 'Receipt partner', 37, 35, { age: 34 });
  const many = Array.from({ length: 14 }, (_, i) => addPerson(s, `Retained partner ${i}`, 60 + i % 5, 48 + Math.floor(i / 5), { age: 32 }));
  const recent = addPerson(s, 'Recent actual relation', 40, 50, { age: 33 }), old = addPerson(s, 'Old actual relation', 42, 50, { age: 34 }); done(s);
  Object.assign(relOf(a, recent.id), { familiarity: 2, lastMet: 95 }); Object.assign(relOf(a, old.id), { familiarity: 2, lastMet: 5 });
  const memory = (requestId: number, otherId: number, tick: number) => ({ requestId, otherId, siteId: 0, tick, outcome: 'interrupted' as const, reason: 'unit retained request outcome', role: 'asker' as const });
  a.socialMemory = [0, 1, 2, 3].map(i => memory(1001 + i, b.id, 70 + i));
  a.socialMemory.push(...many.map((p, i) => memory(1010 + i, p.id, 20 + i)), memory(1099, old.id, 99));
  const before = serializeWorld(w), rows = relationshipHistory(w, a), text = rows.join(' ');
  const headers = rows.filter(row => row.includes(': trust ') || row.endsWith(': relationship measures not recorded.'));
  expect(headers).toHaveLength(12); expect(headers[0]).toContain(recent.name);
  expect(headers.filter(row => row.startsWith(b.name + ':'))).toHaveLength(1);
  expect(headers.some(row => row.startsWith(old.name + ':'))).toBe(false); // Existing relation still orders by lastMet5, not memory99.
  expect(text).not.toContain('Request #1001,'); for (const id of [1002, 1003, 1004]) expect(text).toContain(`Request #${id},`);
  expect(a.relations[b.id]).toBeUndefined(); expect(a.relations[old.id].lastMet).toBe(5);
  expect(serializeWorld(w)).toBe(before); expect({ ...w.rng }).toEqual({ ...deserializeWorld(before).rng });
});
