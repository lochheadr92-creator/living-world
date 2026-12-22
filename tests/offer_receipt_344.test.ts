// Staged conversations with real transfers and interruptions.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { afterEach, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { Game } from '../src/app/game';
import { InhabitDriver } from '../src/app/inhabit';
import type { InhabitConfig } from '../src/app/inhabit';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { rememberObserved } from '../src/agent/experience';
import { emptyNotes } from '../src/agent/memory';
import { stubModel } from '../src/agent/model';
import { mindProfile } from '../src/agent/profile';
import { buildPrompt, observationFromPrompt, protocolFor } from '../src/agent/protocol';
import { runLive, runReplay } from '../src/agent/run';
import { endActivity, newActivity, startActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { conservationReport, consume, invRoom, produce } from '../src/sim/economy';
import { setExternalController } from '../src/sim/external';
import { interactionViews } from '../src/sim/inspect_work';
import { carryCap } from '../src/sim/people';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { hasRelationshipContinuity, relationshipContinuityOn, setRelationshipContinuity } from '../src/sim/relationship_continuity';
import type { Conversation, InhabitantState, Person, World } from '../src/sim/types';
import { hashWorld, stepWorld } from '../src/sim/world';
import { lastInhabitantSummary } from '../src/ui/inhabit_summary';
import { observeNow } from './helpers/inhabit';
import { addPerson, building, done, learn, stage } from './helpers/kit';
import { coachingFixture, coachingTick, startCoaching } from './helpers/skill_coaching';

afterEach(() => { setExternalController(null); setRelationshipContinuity(true); });
function until(w: World, predicate: () => boolean, limit = 500): void {
  for (let i = 0; i < limit && !predicate(); i++) stepWorld(w);
  expect(predicate(), JSON.stringify({ tick: w.tick, results: w.persons.map(p => ({ id: p.id, result: p.lastResult, activity: p.activity?.kind })) })).toBe(true);
}
function scene(loan = false, version = 344) {
  const s = stage('food-next-door'), w = s.w;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = version;
  const a = addPerson(s, 'Bo', 42, 24, { age: 32, inv: loan ? {} : { fruit: 5 }, hunger: loan ? 88 : 95, thirst: 95, energy: 95, traits: { sociability: 1 } });
  const b = addPerson(s, 'Lena', 44, 24, { age: 34, inv: {}, hunger: 95, thirst: 95, energy: 95, traits: { generosity: 0.25, sociability: 1 } });
  const home = building(s, 'hut', 44, 22, b.hhId, { bread: 5 });
  w.households.find(h => h.id === b.hhId)!.homeId = home.id; done(s);
  setExternalController({ controls: () => true, choose: () => ({ kind: 'defer' }) });
  for (const p of [a, b]) { p.nextThink = 1e9; p.needs.warmth = p.needs.safety = 95; learn(w, p, home); perceive(w, p); }
  relOf(a, b.id).affinity = 35; relOf(b, a.id).affinity = 25;
  const transfers: { tick: number; item: string; n: number; reason: string; from?: string; to?: string; distance: number }[] = [];
  w.hooks = { onTransfer: row => { if (row.reason === 'offered gift' || row.reason === 'neighbour household food') transfers.push({ ...row, tick: w.tick, distance: Math.hypot(a.x - b.x, a.y - b.y) }); } };
  let loanConversation = 0;
  if (loan) {
    const ask = generateOptions(w, a, true, true).options.find(o => o.key === 'socialize:' + b.id + ':request:pantry');
    expect(ask).toBeDefined(); startActivity(w, a, ask!.make!()!); until(w, () => !!a.foodLoan);
    loanConversation = a.convId;
    expect(loanConversation).toBeGreaterThan(0);
    expect(a.foodLoan?.lender).toBe(b.id); expect(a.inv.bread).toBe(1); expect(home.store.items.bread).toBe(4);
    until(w, () => !a.convId); w.tick += DAY; // STAGED due date after a real loan and finished conversation.
    produce(w, a.inv, 100, 'fruit', 5, 'staged later food available for repayment');
    for (const p of [a, b]) perceive(w, p);
  }
  expect(conservationReport(w).ok).toBe(true);
  return { w, a, b, home, transfers, loan, loanConversation };
}
type Fixture = ReturnType<typeof scene>;
function begin(f: Fixture, spec?: { purpose?: Conversation['purpose']; conv?: Record<string, unknown> }): Conversation {
  const { w, a, b } = f, purpose = spec?.purpose ?? 'offer';
  const offered = f.loan && !spec ? generateOptions(w, a, true, true).options.find(o => o.key.endsWith(':repay-food')) : null;
  if (f.loan && !spec) expect(offered, 'the existing due-loan option must be offered').toBeDefined();
  const activity = offered ? offered.make!()! : newActivity(w, a, {
    kind: 'socialize', label: 'Offer fruit to Lena', goal: 'staged actual handover', targetId: b.id, targetType: 'person',
    tx: b.x, ty: b.y, spotX: b.x - 1.3, spotY: b.y, utility: 100, minCommit: 4000, maxTicks: 400,
    data: { purpose, conv: spec?.conv ?? { items: { fruit: 3 } } },
  });
  startActivity(w, a, activity); until(w, () => !!a.convId);
  const c = w.conversations.find(c => c.id === a.convId)!;
  expect(c.purpose).toBe(purpose); expect(b.convId).toBe(c.id);
  expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThanOrEqual(1.6); return c;
}
function handover(f: Fixture, c: Conversation, amount = f.loan ? 1 : 3): void {
  until(f.w, () => !!c.data.giftReceipt);
  const rows = f.transfers.filter(x => x.reason === 'offered gift');
  expect(rows).toHaveLength(1); expect(rows[0].n).toBe(amount);
  expect(rows[0].distance).toBeLessThanOrEqual(1.6);
  expect(c.data.giftReceipt.outcome).toBe('received gift'); expect(c.data.giftReceipt.detail).toMatch(/^Received /);
  if (f.loan) { expect(f.a.foodLoan).toBeUndefined(); expect(f.w.events.some(e => e.text.includes('repaid Lena'))).toBe(true); }
  expect(conservationReport(f.w).ok).toBe(true);
}
function expected(f: Fixture, interrupted = false): void {
  const prefix = interrupted ? 'Conversation cut short after handover. ' : '';
  expect(f.a.lastInteraction?.outcome).toBe(f.loan ? 'repaid food loan' : 'gave gift');
  expect(f.b.lastInteraction?.outcome).toBe(f.loan ? 'received repayment' : 'received gift');
  expect(f.a.lastInteraction?.detail.startsWith(prefix + (f.loan ? 'Repaid the food loan with ' : 'Gave '))).toBe(true);
  expect(f.b.lastInteraction?.detail.startsWith(prefix + (f.loan ? 'Received repayment of ' : 'Received '))).toBe(true);
}
/** Optional export of the same staged fixture for a browser check. No writes in normal tests. */
function exportStaged(f: Fixture, name: string): void {
  const dir = process.env.LW344_EXPORT_DIR; if (!dir) return;
  const raw = serializeWorld(f.w, 5); expect(serializeWorld(deserializeWorld(raw), 5)).toBe(raw);
  expect(conservationReport(f.w).ok).toBe(true); mkdirSync(dir, { recursive: true });
  writeFileSync(dir + '/' + name + '.save.json', raw, { flag: 'wx' });
  writeFileSync(dir + '/' + name + '.manifest.json', JSON.stringify({
    classification: 'staged physical handover', rules: f.w.settings.rulesVersion,
    tick: f.w.tick, sha256: createHash('sha256').update(raw).digest('hex'), giver: f.a.id, receiver: f.b.id,
    records: [f.a, f.b].map(p => ({ id: p.id, name: p.name, record: p.lastInteraction })),
    transfers: f.transfers, conservation: conservationReport(f.w),
  }, null, 2), { flag: 'wx' });
}

it.each([false, true])('records each participant perspective after an actual offer, repayment=%s', loan => {
  const f = scene(loan), c = begin(f); handover(f, c); until(f.w, () => !f.a.convId); expected(f);
  exportStaged(f, loan ? 'repayment' : 'gift');
});
it.each([false, true])('records the real handover and subsequent interruption separately, repayment=%s', loan => {
  const f = scene(loan), c = begin(f); handover(f, c); const receipt = structuredClone(c.data.giftReceipt);
  endActivity(f.w, f.a, 'interrupted', 'staged competing responsibility after delivery');
  expect(c.data.giftReceipt).toEqual(receipt); expect(f.a.convId).toBe(0); expect(f.b.convId).toBe(0); expected(f, true);
  expect(conservationReport(f.w).ok).toBe(true); exportStaged(f, loan ? 'interrupted-repayment' : 'interrupted-gift');
});
it('registers a rich-only switch and restores its prior value through the actual lab removal', () => {
  const f = scene(); expect(hasRelationshipContinuity(f.w)).toBe(true);
  f.w.settings.rulesVersion = 343; expect(hasRelationshipContinuity(f.w)).toBe(false);
  f.w.settings.rulesVersion = 344; f.w.settings.dynamics = 'authored'; expect(hasRelationshipContinuity(f.w)).toBe(false);
  setRelationshipContinuity(false); const restore = parseIntervention('rich-no-344').install!();
  expect(relationshipContinuityOn()).toBe(false); restore(); expect(relationshipContinuityOn()).toBe(false);
});
it.each([false, true])('keeps exact 343 public receipt semantics, including after interruption, repayment=%s', loan => {
  for (const interrupted of [false, true]) {
    const f = scene(loan, 343), c = begin(f); handover(f, c); const receipt = structuredClone(c.data.giftReceipt);
    if (interrupted) endActivity(f.w, f.a, 'interrupted', 'staged competing responsibility after delivery');
    else until(f.w, () => !f.a.convId);
    for (const p of [f.a, f.b]) { expect(p.lastInteraction?.outcome).toBe(receipt.outcome); expect(p.lastInteraction?.detail).toBe(receipt.detail); }
  }
});
it.each(['missing goods', 'limited room'] as const)('reports only actual partial goods and retains the remainder clause: %s', why => {
  const f = scene(); let amount = 5, items = { fruit: 8 };
  if (why === 'limited room') {
    produce(f.w, f.b.inv, carryCap(f.w, f.b), 'wood', 100, 'staged full pack');
    consume(f.w, f.b.inv, 'wood', 1, 'staged room for one fruit'); amount = invRoom(f.w, f.b, 'fruit'); items = { fruit: 3 };
    expect(amount).toBeGreaterThan(0); expect(amount).toBeLessThan(3);
  }
  const c = begin(f, { conv: { items } }); handover(f, c, amount); const detail = c.data.giftReceipt.detail;
  expect(detail).toBe('Received ' + amount + ' fruit; the rest could not be handed over');
  until(f.w, () => !f.a.convId); expected(f);
  expect(f.a.lastInteraction?.detail).toBe('Gave ' + amount + ' fruit; the rest could not be handed over');
  expect(f.b.lastInteraction?.detail).toBe(detail); expect(conservationReport(f.w).ok).toBe(true);
});
it.each(['empty giver', 'full receiver'] as const)('does not fabricate a gift on zero transfer: %s', why => {
  const f = scene(), c = begin(f);
  if (why === 'empty giver') consume(f.w, f.a.inv, 'fruit', 100, 'staged food used before answer');
  else produce(f.w, f.b.inv, carryCap(f.w, f.b), 'wood', 100, 'staged recipient pack filled');
  until(f.w, () => !!c.data.giftReceipt); const receipt = structuredClone(c.data.giftReceipt);
  expect(receipt.outcome).toBe('nothing received'); expect(f.transfers.filter(t => t.reason === 'offered gift')).toHaveLength(0);
  until(f.w, () => !f.a.convId);
  for (const p of [f.a, f.b]) { expect(p.lastInteraction?.outcome).toBe(receipt.outcome); expect(p.lastInteraction?.detail).toBe(receipt.detail); }
  expect(conservationReport(f.w).ok).toBe(true);
});
it.each(['no spare', 'superseded loan', 'full receiver'] as const)('retains a real outstanding loan when repayment cannot occur: %s', why => {
  const f = scene(true), c = begin(f);
  if (why === 'no spare') for (const item of ['bread', 'fruit'] as const) consume(f.w, f.a.inv, item, 100, 'staged food spent before answer');
  else if (why === 'superseded loan') f.a.foodLoan!.at++;
  else produce(f.w, f.b.inv, carryCap(f.w, f.b), 'wood', 100, 'staged lender pack filled');
  const loan = structuredClone(f.a.foodLoan); until(f.w, () => !!c.data.giftReceipt);
  expect(c.data.giftReceipt.outcome).toBe('nothing received'); expect(f.a.foodLoan).toEqual(loan);
  expect(f.transfers.filter(t => t.reason === 'offered gift')).toHaveLength(0);
  until(f.w, () => !f.a.convId);
  for (const p of [f.a, f.b]) expect(p.lastInteraction?.outcome).toBe('nothing received');
  expect(f.w.events.some(e => e.text.includes('repaid Lena'))).toBe(false); expect(conservationReport(f.w).ok).toBe(true);
});
it.each([false, true])('keeps cut-short without any delivered-goods claim before the reply, repayment=%s', loan => {
  const f = scene(loan), c = begin(f), outstanding = structuredClone(f.a.foodLoan);
  expect(c.data.giftReceipt).toBeUndefined(); endActivity(f.w, f.a, 'interrupted', 'staged urgent departure before answer');
  expect(f.transfers.filter(t => t.reason === 'offered gift')).toHaveLength(0); expect(f.a.foodLoan).toEqual(outstanding);
  for (const p of [f.a, f.b]) { expect(p.lastInteraction?.outcome).toBe('cut short'); expect(p.lastInteraction?.detail).toBe('one of them had to go'); }
});

/** Normalise ONLY exact verified lastInteraction outcome/detail differences and the declared rules label. */
function sameExceptReceipts(old: World, now: World, loan: boolean, interrupted: boolean, removed = false, loanConversation = 0): number {
  const before = JSON.parse(serializeWorld(old)), after = JSON.parse(serializeWorld(now));
  expect(before.world.settings.rulesVersion).toBe(343); expect(after.world.settings.rulesVersion).toBe(344);
  after.world.settings.rulesVersion = before.world.settings.rulesVersion; after.rulesGeneration = before.rulesGeneration;
  if (loan && !removed) {
    // The original loan also happened in these worlds. Check all three records independently
    // before comparing every remaining byte of the save through repayment.
    const request = before.world.requests[0];
    expect(request).toMatchObject({ status: 'fulfilled', delivered: 1, milestone: 'neighbour pantry' });
    const receipt = { item: 'bread', amount: request.delivered, tick: request.resolved, eventKind: 'conversation', eventId: loanConversation };
    expect(request.helperReceipt).toBeUndefined();
    expect(after.world.requests[0].helperReceipt).toEqual(receipt);
    request.helperReceipt = receipt;
    expect(before.world.persons).toHaveLength(2);
    for (const [i, person] of before.world.persons.entries()) {
      const contact = person.socialMemory[0];
      expect(contact.requestId).toBe(request.id);
      expect(contact.task.receipt).toBeUndefined();
      expect(after.world.persons[i].socialMemory[0].task.receipt).toEqual(receipt);
      contact.task.receipt = receipt;
    }
  }
  let changes = 0;
  // Format4 deliberately falls back to row objects when optional person field sets differ.
  const rows = (value: any): { id: number; lastInteraction?: Person['lastInteraction'] }[] => Array.isArray(value)
    ? value : value.d.id.map((id: number, i: number) => ({ id, lastInteraction: value.d.lastInteraction?.[i] }));
  const oldRows = rows(before.world.persons), newRows = rows(after.world.persons);
  expect(newRows.map(p => p.id)).toEqual(oldRows.map(p => p.id));
  for (let i = 0; i < oldRows.length; i++) {
    const a = oldRows[i].lastInteraction, b = newRows[i].lastInteraction;
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    if (!a || !b) throw new Error('Unexpected missing participant record');
    expect(removed).toBe(false); expect(a.purpose).toBe('offer'); expect(a.outcome).toBe('received gift'); expect(a.detail.startsWith('Received ')).toBe(true);
    const giver = a.role === 'asked', prefix = interrupted ? 'Conversation cut short after handover. ' : '', goods = a.detail.slice('Received '.length);
    expect(b).toEqual({ ...a, outcome: loan ? giver ? 'repaid food loan' : 'received repayment' : giver ? 'gave gift' : 'received gift',
      detail: prefix + (loan ? giver ? 'Repaid the food loan with ' : 'Received repayment of ' : giver ? 'Gave ' : 'Received ') + goods });
    b.outcome = a.outcome; b.detail = a.detail; changes++;
  }
  expect(JSON.stringify(after)).toBe(JSON.stringify(before)); return changes;
}
it.each([false, true])('changes only verified receipts while eligible company, physical state, actions and RNG stay identical, repayment=%s', loan => {
  for (const interrupted of [false, true]) {
    const old = scene(loan, 343), now = scene(loan, 344), c0 = begin(old), c1 = begin(now);
    expect(now.loanConversation).toBe(old.loanConversation);
    sameExceptReceipts(old.w, now.w, loan, interrupted, false, old.loanConversation);
    let changed = 0, didInterrupt = false;
    for (let i = 0; i < 120; i++) {
      stepWorld(old.w); stepWorld(now.w);
      if (interrupted && !didInterrupt && c0.data.giftReceipt) {
        expect(c1.data.giftReceipt).toEqual(c0.data.giftReceipt);
        endActivity(old.w, old.a, 'interrupted', 'paired departure after delivery');
        endActivity(now.w, now.a, 'interrupted', 'paired departure after delivery'); didInterrupt = true;
      }
      changed += sameExceptReceipts(old.w, now.w, loan, interrupted, false, old.loanConversation);
    }
    expect(changed).toBeGreaterThan(0); expect(c1.data.giftReceipt).toEqual(c0.data.giftReceipt);
    expect(now.transfers).toEqual(old.transfers); expect(now.a.relations).toEqual(old.a.relations); expect(now.b.relations).toEqual(old.b.relations);
    if (!interrupted) {
      expect(now.a.relations[now.b.id].company?.helped).toBe(1);
      expect(now.b.relations[now.a.id].company).toBeDefined();
    }
    expect(conservationReport(old.w).ok && conservationReport(now.w).ok).toBe(true);
  }
});
it.each([false, true])('rich-no-344 is full-save identical  to 343 except the rules label, repayment=%s', loan => {
  const restore = parseIntervention('rich-no-344').install!();
  try {
    const old = scene(loan, 343), now = scene(loan, 344); begin(old); begin(now);
    for (let i = 0; i < 120; i++) { stepWorld(old.w); stepWorld(now.w); expect(sameExceptReceipts(old.w, now.w, loan, false, true)).toBe(0); }
    expect(now.a.lastInteraction?.outcome).toBe('received gift'); expect(now.a.relations[now.b.id].company?.helped).toBe(1);
  } finally { restore(); }
});
for (const loan of [false, true]) for (const format of [4, 5] as const) for (const boundary of ['before reply', 'after handover', 'after completion'] as const) {
  it('continues exactly through format' + format + ' at ' + boundary + ', repayment=' + loan, () => {
    const f = scene(loan), c = begin(f);
    if (boundary !== 'before reply') handover(f, c);
    if (boundary === 'after completion') until(f.w, () => !f.a.convId);
    const raw = serializeWorld(f.w, format), copy = deserializeWorld(raw);
    expect(serializeWorld(copy, format)).toBe(raw);
    for (let i = 0; i < 130; i++) { stepWorld(f.w); stepWorld(copy); }
    expect(serializeWorld(copy, format)).toBe(serializeWorld(f.w, format)); expected(f);
    expect(conservationReport(copy).ok && conservationReport(f.w).ok).toBe(true);
  });
}
it('keeps an ordinary completed chat unchanged', () => {
  const old = scene(false, 343), now = scene(false, 344);
  begin(old, { purpose: 'chat', conv: {} }); begin(now, { purpose: 'chat', conv: {} });
  until(old.w, () => !old.a.convId); until(now.w, () => !now.a.convId);
  expect(now.a.lastInteraction?.purpose).toBe('chat'); expect(now.a.lastInteraction?.outcome).toBe('friendly');
  expect(sameExceptReceipts(old.w, now.w, false, false)).toBe(0);
});
it('does not relabel an actual make-up portion from its separate answer path', () => {
  const f = scene(); f.w.tick = 10 * DAY;
  f.a.kindness = { helper: f.b.id, household: f.a.hhId!, at: f.w.tick - 8 * DAY, reason: 'grief visit' };
  for (const p of [f.a, f.b]) perceive(f.w, p);
  const o = generateOptions(f.w, f.a, true, true).options.find(o => o.key.endsWith(':offer:make-up'));
  expect(o).toBeDefined(); startActivity(f.w, f.a, o!.make!()!); until(f.w, () => !!f.a.convId);
  const c = f.w.conversations.find(c => c.id === f.a.convId)!; until(f.w, () => !f.a.kindness); until(f.w, () => !f.a.convId);
  expect(f.a.inv.fruit).toBe(4); expect(f.b.inv.fruit).toBe(1); expect(c.data.giftReceipt).toBeUndefined();
  for (const p of [f.a, f.b]) expect(p.lastInteraction?.outcome).toBe('friendly');
  expect(conservationReport(f.w).ok).toBe(true);
});
it('keeps the actual coaching result when it takes priority', () => {
  const f = coachingFixture(); f.w.settings.rulesVersion = 344; const c = startCoaching(f);
  expect(c.skillLesson?.outcome).toBe('learning');
  for (let i = 0; i < 240; i++) coachingTick(f);
  expect(f.p.lastInteraction?.outcome).toBe('learned'); expect(f.q.lastInteraction?.outcome).toBe('learned');
  expect(c.data.giftReceipt).toBeUndefined(); expect(f.p.skills.wood).toBeCloseTo(.74); expect(conservationReport(f.w).ok).toBe(true);
});
it('keeps actual childhood completion distinct from handover', () => {
  const s = stage('receipt-childhood'), w = s.w; w.settings.rulesVersion = 344; w.settings.dynamics = 'rich'; w.tick = DAY;
  const p = addPerson(s, 'Kit', 40, 40, { age: 8, traits: { sociability: 1 } }), q = addPerson(s, 'Ada', 41.5, 40, { age: 35, traits: { sociability: 1 } }); done(s);
  setExternalController({ controls: () => true, choose: () => ({ kind: 'defer' }) });
  for (const x of [p, q]) { x.nextThink = 1e9; x.needs = { hunger: 95, thirst: 95, energy: 95, warmth: 95, safety: 95, social: 90 }; }
  Object.assign(relOf(p, q.id), { affinity: 60, trust: 40, familiarity: 5, kin: 'parent' }); Object.assign(relOf(q, p.id), { affinity: 60, trust: 40, familiarity: 5, kin: 'child' });
  perceive(w, p); const o = generateOptions(w, p, true, true).options.find(o => o.key === 'socialize:' + q.id + ':family_time');
  expect(o).toBeDefined(); startActivity(w, p, o!.make!()!); until(w, () => !!w.conversations[0]?.childhood);
  const c = w.conversations[0]; until(w, () => !p.convId); expect(c.data.giftReceipt).toBeUndefined();
  expect(p.lastInteraction?.outcome).toContain('completed'); expect(q.lastInteraction?.outcome).toContain('completed'); expect(conservationReport(w).ok).toBe(true);
});

it.each([false, true])('exposes each actual perspective through observation, factual memory, manual summary and a pure previous-talk inspector, repayment=%s', loan => {
  const f = scene(loan), c = begin(f); handover(f, c);
  endActivity(f.w, f.a, 'interrupted', 'staged departure after delivery');
  for (const p of [f.a, f.b]) {
    const raw = serializeWorld(f.w), hash = hashWorld(f.w), rng = JSON.stringify(f.w.rng), obs = observeNow(f.w, p);
    expect(obs.doing.lastInteraction?.outcome).toBe(p.lastInteraction?.outcome);
    expect(obs.doing.lastInteraction?.detail).toContain('Conversation cut short after handover. ');
    expect(obs.doing.lastInteraction!.detail.length).toBeLessThanOrEqual(160);
    for (const version of [1, 2]) expect(observeNow(f.w, p, false, version).doing.lastInteraction).toBeUndefined();
    for (const version of [3, 18, 19]) expect(observeNow(f.w, p, false, version).doing.lastInteraction?.outcome).toBe(p.lastInteraction?.outcome);
    expect(interactionViews(f.w, p).previous?.outcome).toContain(p.lastInteraction!.detail);
    // Explicitly interrupted work has the same timestamp and retains the established work-wins-ties policy.
    expect(obs.doing.lastResult?.t).toBe(obs.doing.lastInteraction?.t);
    expect(lastInhabitantSummary(obs.doing)).toBe('Talking with ' + (p === f.a ? f.b.name : f.a.name) + ' \u2014 interrupted');
    expect(serializeWorld(f.w)).toBe(raw); expect(hashWorld(f.w)).toBe(hash); expect(JSON.stringify(f.w.rng)).toBe(rng);
    const state: InhabitantState = { since: f.w.tick, turns: 0, fallbacks: 0, experiences: [] };
    rememberObserved(state, obs, f.w.tick); rememberObserved(state, obs, f.w.tick);
    const memories = state.experiences!.filter(x => x.kind === 'interaction'); expect(memories).toHaveLength(1);
    expect(memories[0].outcome).toBe(p.lastInteraction!.outcome); expect(memories[0].detail).toBe(obs.doing.lastInteraction!.detail);
    for (const memory of [false, true]) for (const profiled of [false, true]) {
      const protocol = protocolFor(memory, profiled), prompt = buildPrompt({ observation: obs, protocol, memory, ...(memory ? { notes: emptyNotes() } : {}), ...(profiled ? { profile: mindProfile(p.name, 'self-reliant'), experiences: state.experiences } : {}) });
      expect(observationFromPrompt(prompt.user)?.doing.lastInteraction).toEqual(obs.doing.lastInteraction);
    }
    expect(serializeWorld(f.w)).toBe(raw); // external factual state was separate from autonomous world state
  }
});
it.each([false, true])('records an actual offered repayment in the live transcript and replays exact profile/memory combinations, memory=%s', async memory => {
  for (const profiled of [false, true]) {
    const f = scene(true); f.a.nextThink = 0; f.a.cooldowns.pause = 0; setExternalController(null); const start = serializeWorld(f.w);
    const model = stubModel('actual-offer-receipt', req => {
      const obs = observationFromPrompt(req.user)!;
      const pick = obs.options.find(o => o.key.endsWith(':repay-food')) ?? obs.options.find(o => o.key === 'pause') ?? obs.options[0];
      return JSON.stringify({ choose: pick.key, why: 'Return a spare portion through the offered action' });
    });
    const live = await runLive(f.w, f.a.id, model, { until: f.w.tick + 180, memory, ...(profiled ? { profile: mindProfile(f.a.name, 'self-reliant') } : {}) });
    const call = live.transcript.calls.find(c => c.result?.key?.endsWith(':repay-food'));
    expect(call?.result?.status).toBe('applied'); const row = live.transcript.outcomes.find(r => r.call === call!.seq);
    expect(row?.outcome).toBe('partial'); expect(row?.detail).toMatch(/^Repaid the food loan with /);
    expect(live.transcript.header.protocol).toBe(protocolFor(memory, profiled));
    expect(live.transcript.asks.some(a => a.observation.doing.lastInteraction?.outcome === 'repaid food loan')).toBe(true);
    const replay = runReplay(deserializeWorld(start), live.transcript); expect(serializeWorld(replay.world)).toBe(serializeWorld(live.world));
    expect(conservationReport(live.world).ok).toBe(true);
  }
});
it('delivers the completed result through a real waiting manual driver without advancing the world while it is read', async () => {
  const f = scene(true), c = begin(f); handover(f, c); until(f.w, () => !f.a.convId);
  f.a.nextThink = 0; f.a.cooldowns.pause = 0; setExternalController(null);
  const cfg: InhabitConfig = { person: f.a.name, api: 'openai', model: 'manual', effort: '', memory: false, showScores: false, fromDay: 0, days: null, seed: f.w.seed, harsh: false, rich: true, size: 'normal', arrivals: true, manual: true };
  const game = new Game(f.w.settings); game.world = f.w; const driver = new InhabitDriver(game, cfg);
  try {
    await driver.start(); game.setSpeed(16);
    for (let n = 0; n < 100 && !driver.manual()!.waiting(); n++) game.advance(.1);
    const waiting = driver.manual()!.waiting(); expect(waiting).not.toBeNull(); const obs = observationFromPrompt(waiting!.user)!;
    expect(obs.doing.lastInteraction?.outcome).toBe('repaid food loan'); expect(lastInhabitantSummary(obs.doing)).toContain('repaid food loan');
    const raw = serializeWorld(game.world), rng = JSON.stringify(game.world.rng), tick = game.world.tick;
    for (let n = 0; n < 10; n++) { interactionViews(game.world, f.a); lastInhabitantSummary(obs.doing); game.advance(.1); }
    expect(serializeWorld(game.world)).toBe(raw); expect(game.world.tick).toBe(tick); expect(JSON.stringify(game.world.rng)).toBe(rng);
    expect(driver.transcriptNow()!.asks.some(a => a.observation.doing.lastInteraction?.outcome === 'repaid food loan')).toBe(true);
  } finally { driver.stop(); }
  expect(driver.manual()!.waiting()).toBeNull();
});

it('preserves an unfamiliar stored receipt instead of guessing a repayment description', () => {
  const f = scene(true), c = begin(f); handover(f, c);
  // A compatibility-only record variant, after proved transfer; it is not an ordinary-world claim.
  c.data.giftReceipt.detail = 'A legacy handover description without the recognised prefix.';
  const receipt = structuredClone(c.data.giftReceipt); until(f.w, () => !f.a.convId);
  for (const p of [f.a, f.b]) { expect(p.lastInteraction?.outcome).toBe(receipt.outcome); expect(p.lastInteraction?.detail).toBe(receipt.detail); }
  expect(c.data.giftReceipt).toEqual(receipt); expect(f.a.foodLoan).toBeUndefined(); expect(conservationReport(f.w).ok).toBe(true);
});
it('preserves the existing topic suffix after the actual goods description without touching its internal receipt', () => {
  const f = scene(), c = begin(f); handover(f, c);
  // Staged topic metadata exercises the real noteKidTopic suffix path at conversation completion.
  c.data.kidTopic = 'report'; const receipt = structuredClone(c.data.giftReceipt);
  const raw = serializeWorld(f.w); expect(serializeWorld(deserializeWorld(raw))).toBe(raw);
  until(f.w, () => !f.a.convId); expected(f);
  for (const p of [f.a, f.b]) expect(p.lastInteraction?.detail).toContain('; report (affinity ');
  expect(c.data.giftReceipt).toEqual(receipt); expect(receipt.detail).toBe('Received 3 fruit');
});
