import { setCommunityHistory } from '../src/sim/community_history';
// STAGED owning-boundary checks. Actual-handler cases are distinct from ring/validation unit fixtures.
import { afterEach, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { observeInhabitant } from '../src/agent/observe';
import { endActivity, newActivity, standSpotFor, startActivity } from '../src/sim/activities';
import { repairMaterial } from '../src/sim/act_build';
import { DAY } from '../src/sim/constants';
import { generateOptions, rankOptions } from '../src/sim/decision';
import { conservationReport, gatherFromSource, transfer } from '../src/sim/economy';
import { observe } from '../src/sim/knowledge';
import { perceive } from '../src/sim/perception';
import { communityReceipts, communityWindow, COMMUNITY_HISTORY_CAP, COMMUNITY_HISTORY_LIFE,
  recordCommunityOperation, validateEconomicObservations } from '../src/sim/settlement_economy';
import type { Activity, ActivityKind, Building, Person, World } from '../src/sim/types';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, stage } from './helpers/kit';
import { makeSource } from '../src/sim/sources';

afterEach(() => setCommunityHistory(true));

function fixture(type: 'storehouse' | 'well', full = false, version = 345, seed = 'community-345-boundary') {
  const s = stage(seed), w = s.w;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = version;
  const p = addPerson(s, 'Recorder', 39.5, 40.5, { age: 30, hunger: 38, thirst: 36, energy: 100,
    inv: full ? { stone: 20 } : { grain: 2, wood: 1 } });
  const b = building(s, type, 44, 38, 0, type === 'well' ? { water: 10 } : { berries: 8 });
  done(s); p.nextThink = 1e9; observe(w, p, b); perceive(w, p);
  return { w, p, b };
}
function begin(w: World, p: Person, b: Building, kind: ActivityKind, data: Record<string, unknown> = {}, amount = 1) {
  const spot = standSpotFor(w, p, b); expect(spot).toBeTruthy();
  const a = newActivity(w, p, { kind, label: kind, goal: 'staged physical boundary', targetId: b.id,
    targetType: 'building', tx: b.x + b.w / 2, ty: b.y + b.h / 2, spotX: spot!.x, spotY: spot!.y,
    minCommit: 600, maxTicks: 1200, amount, data });
  expect(a).toBeTruthy(); startActivity(w, p, a!); p.nextThink = 1e9; return a!;
}
function run(w: World, p: Person, b: Building, kind: ActivityKind, data: Record<string, unknown> = {}, amount = 1) {
  const start = [p.x, p.y], a = begin(w, p, b, kind, data, amount);
  for (let n = 0; n < 700 && p.activity?.id === a.id; n++) stepWorld(w);
  expect(p.activity?.id).not.toBe(a.id); expect([p.x, p.y]).not.toEqual(start);
  expect(conservationReport(w).ok).toBe(true); p.nextThink = 1e9; return a;
}
const rows = (w: World) => w.economicObservations?.community ?? [];

it('keeps a positive same-town public food deposit with actor, place and actual units', () => {
  const { w, p, b } = fixture('storehouse'), a = run(w, p, b, 'deposit', { items: { grain: 2 } });
  expect(b.store.items.grain).toBe(2); expect(p.inv.grain ?? 0).toBe(0); expect(p.lastResult?.outcome).toBe('success');
  expect(rows(w)).toEqual([expect.objectContaining({ kind: 'deposit', personId: p.id, buildingId: b.id, activityId: a.id, item: 'grain', amount: 2 })]);
});
it.each([['community-339-boundary', 0], ['community-345-boundary', 1]] as const)('keeps actual full-pack table food consumption separate from withdrawals and spoilage in %s', (seed, spoiled) => {
  const { w, p, b } = fixture('storehouse', true, 345, seed), before = b.store.items.berries!, a = run(w, p, b, 'eat_store');
  expect(a.data.table).toBe(true); expect(a.cycle).toBeGreaterThan(0);
  expect(w.ledger.spoiled.berries ?? 0).toBe(spoiled);
  expect(w.ledger.consumed.berries).toBe(a.cycle);
  expect(before - b.store.items.berries!).toBe(a.cycle + spoiled);
  expect(rows(w)).toEqual([expect.objectContaining({ kind: 'eat', personId: p.id, buildingId: b.id, item: 'berries', amount: a.cycle })]);
});
it('labels food taken into a pack as withdrawal, not proven store consumption', () => {
  const { w, p, b } = fixture('storehouse'), a = run(w, p, b, 'withdraw', { items: { berries: 2 } });
  expect(p.inv.berries).toBe(2);
  expect(rows(w)).toEqual([expect.objectContaining({ kind: 'withdraw', item: 'berries', amount: 2, activityId: a.id })]);
});
it.each(['drink', 'fetch_water'] as const)('keeps actual well water at the %s boundary after physical approach', kind => {
  const { w, p, b } = fixture('well'), a = run(w, p, b, kind, { fromWell: true }, 2);
  expect(a.cycle).toBeGreaterThan(0);
  if (kind === 'drink') expect(w.ledger.reasons['-drunk']).toBe(a.cycle); else expect(p.inv.water).toBe(a.cycle);
  expect(rows(w)).toEqual([expect.objectContaining({ kind: kind === 'drink' ? 'drink' : 'draw', personId: p.id, buildingId: b.id, item: 'water', amount: a.cycle })]);
});
it('keeps raw positive repair gain even when remaining work runs out of material', () => {
  const { w, p, b } = fixture('storehouse'); b.condition = 40;
  const gain = repairMaterial(b, p.inv)!.gain, a = run(w, p, b, 'repair');
  expect(a.cycle).toBe(1); expect(b.condition).toBeGreaterThan(40); expect(b.condition).toBeLessThan(92);
  expect(p.lastResult?.outcome).toBe('partial');
  expect(rows(w)).toEqual([expect.objectContaining({ kind: 'repair', personId: p.id, buildingId: b.id, activityId: a.id })]);
  expect(rows(w)[0].amount).toBeCloseTo(gain, 10); // Raw floating-point gain is retained, not rounded by the recorder.
});
it('retains paid partial consumption when an actual activity is interrupted', () => {
  const { w, p, b } = fixture('well'), a = begin(w, p, b, 'drink', { fromWell: true });
  for (let n = 0; n < 500 && a.cycle < 1; n++) stepWorld(w);
  expect(a.cycle).toBe(1); expect(p.activity?.id).toBe(a.id); const before = structuredClone(rows(w));
  endActivity(w, p, 'interrupted', 'staged competing responsibility');
  expect(rows(w)).toEqual(before); expect(rows(w)[0].amount).toBe(1); expect(p.lastResult?.outcome).toBe('interrupted');
  expect(conservationReport(w).ok).toBe(true);
});

// Ring/validator unit fixture: explicit work poses at legal adjacent starting positions,
// actual finite transfers, no claim that this fixture is an autonomous journey.
function boundary() {
  const s = stage('community-345-ring'), w = s.w; w.settings.dynamics = 'rich'; w.settings.rulesVersion = 345;
  const p = addPerson(s, 'Depositor', 43.5, 38.5, { age: 30, inv: { grain: 4 } });
  const q = addPerson(s, 'Receiver', 43.5, 39.5, { age: 32, inv: {} });
  const b = building(s, 'storehouse', 44, 38); done(s);
  const make = (who: Person, kind: ActivityKind): Activity => {
    const a = newActivity(w, who, { kind, label: kind, goal: 'staged accounting boundary', targetId: b.id, targetType: 'building',
      tx: b.x, ty: b.y, spotX: who.x, spotY: who.y, minCommit: 60, maxTicks: 600, data: { items: { grain: 1 } } })!;
    a.phase = 'work'; who.activity = a; return a;
  };
  const a = make(p, 'deposit'), c = make(q, 'withdraw');
  const put = () => transfer(w, p.inv, b.store.items, b.store.cap, 'grain', 1, 'person:' + p.id, 'building:' + b.id, 'staged deposit');
  const take = () => transfer(w, b.store.items, q.inv, 100, 'grain', 1, 'building:' + b.id, 'person:' + q.id, 'staged withdrawal');
  const back = () => transfer(w, q.inv, p.inv, 100, 'grain', 1, 'person:' + q.id, 'person:' + p.id, 'staged return');
  return { w, p, q, b, a, c, put, take, back };
}
it('coalesces only globally consecutive operations and preserves interleaved A, B, A segments', () => {
  const f = boundary(); expect(f.put()).toBe(1); f.w.tick++; expect(f.put()).toBe(1);
  expect(rows(f.w)).toHaveLength(1); expect(rows(f.w)[0]).toMatchObject({ firstTick: 0, lastTick: 1, amount: 2 });
  f.w.tick++; expect(f.take()).toBe(1); f.w.tick++; expect(f.put()).toBe(1);
  expect(rows(f.w).map(r => [r.kind, r.firstTick, r.lastTick, r.amount])).toEqual([['deposit', 0, 1, 2], ['withdraw', 2, 2, 1], ['deposit', 3, 3, 1]]);
  expect(() => validateEconomicObservations(f.w)).not.toThrow(); expect(conservationReport(f.w).ok).toBe(true);
});
it('caps saved segments, counts actual evictions, and expires purely until the next write', () => {
  const f = boundary();
  for (let n = 0; n < COMMUNITY_HISTORY_CAP / 2 + 3; n++) { expect(f.put()).toBe(1); f.w.tick++; expect(f.take()).toBe(1); f.back(); f.w.tick++; }
  expect(rows(f.w)).toHaveLength(COMMUNITY_HISTORY_CAP); expect(communityWindow(f.w).dropped).toBe(6);
  const saved = JSON.stringify(f.w.economicObservations); f.w.tick += COMMUNITY_HISTORY_LIFE + 1;
  expect(communityReceipts(f.w)).toEqual([]); expect(JSON.stringify(f.w.economicObservations)).toBe(saved);
  expect(communityWindow(f.w).windowFrom).toBe(f.w.tick - COMMUNITY_HISTORY_LIFE);
  expect(f.put()).toBe(1); expect(rows(f.w)).toHaveLength(1); expect(communityWindow(f.w).dropped).toBe(198);
  expect(() => validateEconomicObservations(f.w)).not.toThrow(); expect(conservationReport(f.w).ok).toBe(true);
});
it.each(['zero', 'remote', 'private', 'travel', 'other activity'] as const)('rejects %s evidence without allocating observer state', condition => {
  const f = boundary();
  if (condition === 'remote') f.p.x = 12;
  if (condition === 'private') f.b.hhId = f.p.hhId;
  if (condition === 'travel') f.a.phase = 'travel';
  if (condition === 'other activity') f.a.kind = 'wander';
  recordCommunityOperation(f.w, f.p, f.b, f.a, 'deposit', condition === 'zero' ? 0 : 1, 'grain');
  expect(f.w.economicObservations).toBeUndefined();
});
it('does not turn a failed empty or capacity-zero physical transfer into a receipt', () => {
  const f = boundary(); expect(f.take()).toBe(0);
  expect(transfer(f.w, f.p.inv, f.b.store.items, 0, 'grain', 1, 'person:' + f.p.id, 'building:' + f.b.id, 'full')).toBe(0);
  expect(f.w.economicObservations).toBeUndefined(); expect(conservationReport(f.w).ok).toBe(true);
});
it.each([4, 5] as const)('round-trips the early community-only wrapper in format %s', format => {
  const f = boundary(); f.put();
  expect(f.w.economicObservations).toMatchObject({ communityOnly: true, since: 0, communitySince: 0, production: [], flows: [] });
  const raw = serializeWorld(f.w, format); expect(serializeWorld(deserializeWorld(raw), format)).toBe(raw);
});
it.each([false, true])('preserves legacy economic since and lets the first genuine old writer own it, oldFirst=%s', oldFirst => {
  const f = boundary(), source = makeSource(f.w, 'tree', 42, 42, 10);
  if (oldFirst) { f.w.tick = 2; expect(gatherFromSource(f.w, source, f.p, 1)).toBe(1); }
  f.w.tick = 7; expect(f.put()).toBe(1);
  expect(f.w.economicObservations!.communitySince).toBe(7); expect(f.w.economicObservations!.since).toBe(oldFirst ? 2 : 7);
  expect(f.w.economicObservations!.communityOnly).toBe(oldFirst ? undefined : true);
  f.w.tick = 13; expect(gatherFromSource(f.w, source, f.p, 1)).toBe(1);
  expect(f.w.economicObservations!.since).toBe(oldFirst ? 2 : 13); expect(f.w.economicObservations!.communityOnly).toBeUndefined();
  for (const format of [4, 5] as const) { const raw = serializeWorld(f.w, format); expect(serializeWorld(deserializeWorld(raw), format)).toBe(raw); }
});
it.each(['future', 'zero', 'kind', 'item', 'time', 'extra', 'marker', 'duplicate'] as const)('rejects malformed new community %s on actual load', mutation => {
  const f = boundary(); f.put(); const o = f.w.economicObservations!, row = o.community![0] as unknown as Record<string, unknown>;
  if (mutation === 'future') row.personId = f.w.nextId;
  if (mutation === 'zero') row.amount = 0;
  if (mutation === 'kind') row.kind = 'invented';
  if (mutation === 'item') row.item = 'stone';
  if (mutation === 'time') row.lastTick = f.w.tick + 1;
  if (mutation === 'extra') row.motive = 'feed that person';
  if (mutation === 'marker') o.since++;
  if (mutation === 'duplicate') o.community!.push({ ...o.community![0] });
  expect(() => deserializeWorld(serializeWorld(f.w))).toThrow(/community/i);
});
it('retains old/removal exact saved behaviour while new records leave actor observations unchanged', () => {
  const old = fixture('storehouse', false, 344), off = fixture('storehouse', false, 345), current = fixture('storehouse', false, 345);
  run(old.w, old.p, old.b, 'deposit', { items: { grain: 2 } });
  setCommunityHistory(false); run(off.w, off.p, off.b, 'deposit', { items: { grain: 2 } }); setCommunityHistory(true);
  run(current.w, current.p, current.b, 'deposit', { items: { grain: 2 } });
  off.w.settings.rulesVersion = 344; expect(serializeWorld(off.w)).toBe(serializeWorld(old.w));
  expect(old.w.economicObservations).toBeUndefined(); expect(current.w.economicObservations!.communityOnly).toBe(true);
  for (const version of [1, 18, 19] as const) {
    const before = serializeWorld(current.w), ctx = generateOptions(current.w, current.p, true, true);
    const observed = observeInhabitant(current.w, current.p, ctx, rankOptions(ctx), { version });
    const saved = current.w.economicObservations; delete current.w.economicObservations;
    const again = generateOptions(current.w, current.p, true, true);
    expect(observeInhabitant(current.w, current.p, again, rankOptions(again), { version })).toEqual(observed);
    current.w.economicObservations = saved; expect(serializeWorld(current.w)).toBe(before);
  }
  delete current.w.economicObservations; current.w.settings.rulesVersion = 344;
  expect(serializeWorld(current.w)).toBe(serializeWorld(old.w));
});
it.each([4, 5] as const)('resumes a physically drinking activity without duplicating paid units, format %s', format => {
  const f = fixture('well'), a = begin(f.w, f.p, f.b, 'drink', { fromWell: true });
  for (let n = 0; n < 500 && a.cycle < 1; n++) stepWorld(f.w);
  expect(a.cycle).toBe(1); const loaded = deserializeWorld(serializeWorld(f.w, format));
  for (let n = 0; n < 90; n++) { stepWorld(f.w); stepWorld(loaded); }
  expect(serializeWorld(loaded, format)).toBe(serializeWorld(f.w, format)); expect(conservationReport(f.w).ok).toBe(true);
});

function exportCase(name: string, w: World, actors: number[], b: Building): void {
  const out = process.env.LW345_EXPORT_DIR; if (!out) return;
  fs.mkdirSync(out, { recursive: true }); const file = path.join(out, name + '.save.json');
  fs.writeFileSync(file, serializeWorld(w, 5), { flag: 'wx' });
  fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify({ classification: 'staged-actual-handler', name, save: file, rules: w.settings.rulesVersion, tick: w.tick, actors, building: b.id, receipts: rows(w) }, null, 2), { flag: 'wx' });
}
it.each(['storehouse', 'well'] as const)('connects actual two-person use at a %s for an optional staged browser export', type => {
  const s = stage('community-345-' + type), w = s.w; w.settings.rulesVersion = 345; w.settings.dynamics = 'rich';
  const donor = addPerson(s, 'Contributor', 39.5, 40.5, { age: 30, inv: { grain: 2, wood: 1 }, hunger: 95, thirst: 95, energy: 100 });
  const user = addPerson(s, 'Later user', 37.5, 40.5, { age: 32, inv: { stone: 20 }, hunger: 38, thirst: 36, energy: 100 });
  const b = building(s, type, 44, 38, 0, type === 'well' ? { water: 10 } : {}); if (type === 'well') b.condition = 40;
  done(s); for (const p of [donor, user]) { p.nextThink = 1e9; observe(w, p, b); perceive(w, p); }
  run(w, donor, b, type === 'well' ? 'repair' : 'deposit', type === 'well' ? {} : { items: { grain: 2 } });
  run(w, user, b, type === 'well' ? 'drink' : 'eat_store', type === 'well' ? { fromWell: true } : {});
  expect(rows(w).some(r => r.personId === donor.id && r.amount > 0)).toBe(true);
  expect(rows(w).some(r => r.personId === user.id && r.amount > 0)).toBe(true);
  expect(conservationReport(w).ok).toBe(true); exportCase(type === 'well' ? 'repair-then-well-use' : 'deposit-then-store-use', w, [donor.id, user.id], b);
});
