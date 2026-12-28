import { deepHash } from './helpers/golden';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { Game } from '../src/app/game';
import { InhabitDriver } from '../src/app/inhabit';
import type { InhabitConfig } from '../src/app/inhabit';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { OBSERVATION_VERSION, observeInhabitant } from '../src/agent/observe';
import { mindProfile } from '../src/agent/profile';
import { buildPrompt, observationFromPrompt, observationVersionFor, profileFromPrompt, protocolFor, protocolHasMemory, protocolHasProfile, protocolNamesLimit, PROTOCOL_V39, PROTOCOL_V40, PROTOCOL_V41, PROTOCOL_V42, PROTOCOL_V43, PROTOCOL_VERSIONS } from '../src/agent/protocol';
import { runLive, runReplay } from '../src/agent/run';
import { pickerModel } from '../src/agent/stubs';
import { generateOptions, rankOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { setExternalController } from '../src/sim/external';
import { describePerson } from '../src/sim/inspect';
import { knowledgeItems } from '../src/sim/inspect_observer';
import { setStockObservation } from '../src/sim/stock_observation';
import type { InhabitantNotes, InhabitantProfile } from '../src/sim/types';
import { hashWorld } from '../src/sim/world';
import { stockKnowledgeSummary } from '../src/ui/inhabit_summary';
import { observeNow } from './helpers/inhabit';
import { stockFixture } from './helpers/stock_knowledge';

afterEach(() => { setStockObservation(true); setExternalController(null); });
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const fixturePath = (name: string) => new URL('./fixtures/' + name, import.meta.url);
const legacyBytes = readFileSync(fixturePath('stock_legacy_341_valid.save.json'), 'utf8');
const legacy = JSON.parse(readFileSync(fixturePath('stock_legacy_341_valid.expected.json'), 'utf8')) as {
  sourceManifestDigest: string; startSha256: string; worldHash: string; ids: { reader: number; home: number; shared: number };
  profile: InhabitantProfile; notes: InhabitantNotes; rejected: { key: string; reason: string }[];
  observations: { version: number; showScores: boolean; sha256: string }[];
  prompts: { protocol: string; version: number; showScores: boolean; memory: boolean; profile: boolean; sha256: string }[];
};

describe('immutable predecessor output compatibility', () => {
  it('keeps observation versions 1–18 byte-exact against the independently materialised frozen341 source', () => {
    expect(legacy.sourceManifestDigest).toBe('669a7279c8a5abfbee59408f7c02defae040612336f550ac1380f8f1732757f4');
    expect(digest(legacyBytes)).toBe(legacy.startSha256);
    expect(legacy.observations).toHaveLength(36);
    const w = deserializeWorld(legacyBytes), p = w.persons.find(p => p.id === legacy.ids.reader)!;
    expect(hashWorld(w)).toBe(legacy.worldHash);
    const before = serializeWorld(w), rng = [w.rng.a, w.rng.b, w.rng.c, w.rng.d];
    for (const expected of legacy.observations) {
      const ctx = generateOptions(w, p, true, true);
      const obs = observeInhabitant(w, p, ctx, rankOptions(ctx), { version: expected.version, showScores: expected.showScores });
      expect(digest(JSON.stringify(obs)), JSON.stringify(expected)).toBe(expected.sha256);
    }
    expect(serializeWorld(w)).toBe(before); expect([w.rng.a, w.rng.b, w.rng.c, w.rng.d]).toEqual(rng);
  });

  it('keeps protocols 1–38 including every historical memory/profile mode byte-exact against frozen341 prompts', () => {
    expect(legacy.prompts).toHaveLength(76);
    const w = deserializeWorld(legacyBytes), p = w.persons.find(p => p.id === legacy.ids.reader)!;
    const before = serializeWorld(w);
    for (const expected of legacy.prompts) {
      expect(observationVersionFor(expected.protocol)).toBe(expected.version);
      expect(protocolHasMemory(expected.protocol)).toBe(expected.memory);
      expect(protocolHasProfile(expected.protocol)).toBe(expected.profile);
      const ctx = generateOptions(w, p, true, true);
      const observation = observeInhabitant(w, p, ctx, rankOptions(ctx), { version: expected.version, showScores: expected.showScores });
      const prompt = buildPrompt({ observation, protocol: expected.protocol, memory: expected.memory, ...(expected.memory ? { notes: legacy.notes } : {}), ...(expected.profile ? { profile: legacy.profile, experiences: [] } : {}), rejected: legacy.rejected });
      expect(digest(JSON.stringify({ system: prompt.system, user: prompt.user })), JSON.stringify(expected)).toBe(expected.sha256);
    }
    expect(serializeWorld(w)).toBe(before);
  });

  it('projects new meaning for an old save only in version19, without silently adding precision or saved fields', () => {
    const w = deserializeWorld(legacyBytes), p = w.persons.find(p => p.id === legacy.ids.reader)!;
    const before = serializeWorld(w), old = observeNow(w, p, false, 18), current = observeNow(w, p, false, 19);
    expect(old.remembered.places.find(x => x.id === legacy.ids.shared)?.items).toEqual({ grain: 1, garment: 2 });
    expect(current.remembered.places.find(x => x.id === legacy.ids.shared)?.stock?.quantities).toEqual([{ item: 'garment', kind: 'counted', count: 2, basis: 'counted textile exception' }, { item: 'grain', kind: 'present' }]);
    expect(current.remembered.places.find(x => x.id === legacy.ids.home)?.stock?.mode).toBe('unrecorded');
    expect(serializeWorld(w)).toBe(before);
  });
});

describe('typed stock in explicit observation19 and current controller protocols', () => {
  it.each([19, 20])('observation %i omits ambiguous raw item proxies and exposes exact one, presence, fullness, empty and unknown as different meanings', (version) => {
    const s = stockFixture(), obs = observeNow(s.w, s.p, false, version);
    const place = (id: number) => obs.remembered.places.find(x => x.id === id)!;
    expect(OBSERVATION_VERSION).toBe(20); expect(obs.version).toBe(version);
    expect(place(s.home.id).stock?.quantities).toEqual(expect.arrayContaining([{ item: 'grain', kind: 'counted', count: 1 }]));
    expect(place(s.shared.id).stock?.quantities).toEqual([{ item: 'grain', kind: 'present' }]);
    expect(place(s.shared.id).stock?.summary).toContain('quantity unknown');
    expect(place(s.full.id).stock?.full).toBe(true);
    expect(place(s.empty.id).stock?.empty).toBe(true);
    expect(place(s.unseen.id).stock?.status).toBe('unknown');
    for (const row of obs.remembered.places.filter(x => x.stock)) expect(Object.hasOwn(row, 'items')).toBe(false);
    expect(Object.isFrozen(place(s.shared.id).stock)).toBe(true);
    const old = observeNow(s.w, s.p, false, 18);
    expect(old.remembered.places.find(x => x.id === s.shared.id)?.items).toEqual({ grain: 1 });
    expect(old.remembered.places.every(x => x.stock === undefined)).toBe(true);
  });

  it('keeps complete default and scored packets identical when hidden shared counts differ behind identical legitimate knowledge', () => {
    const one = stockFixture(342, { grain: 1 }), twelve = stockFixture(342, { grain: 12 });
    expect(one.p).toEqual(twelve.p);
    expect(one.shared.store.items).not.toEqual(twelve.shared.store.items);
    for (const scored of [false, true]) {
      const left = observeNow(one.w, one.p, scored), right = observeNow(twelve.w, twelve.p, scored);
      expect(right).toEqual(left);
      for (const memory of [false, true]) for (const profiled of [false, true]) {
        const protocol = protocolFor(memory, profiled);
        const common = { protocol, memory, ...(memory ? { notes: legacy.notes } : {}), ...(profiled ? { profile: mindProfile(one.p.name, 'self-reliant'), experiences: [] } : {}) };
        expect(buildPrompt({ observation: right, ...common })).toEqual(buildPrompt({ observation: left, ...common }));
      }
    }
  });

  it('does not disclose the composition of two equally full mixed stores in default or scored packets', () => {
    const a = stockFixture(342, { grain: 12 }, { grain: 150, wood: 5 }), b = stockFixture(342, { grain: 12 }, { grain: 100, wood: 30 });
    expect(a.p.beliefs[a.full.id]).toEqual(b.p.beliefs[b.full.id]);
    for (const scored of [false, true]) expect(observeNow(a.w, a.p, scored)).toEqual(observeNow(b.w, b.p, scored));
  });

  it('keeps the self pack exact and observed source amounts distinct from container stock', () => {
    const { w, p, bush } = stockFixture(), obs = observeNow(w, p);
    expect(obs.self.carrying.grain).toBe(1);
    const source = obs.remembered.places.find(x => x.id === bush.id)!;
    expect(source.amount).toBe(6); expect(source.stock).toBeUndefined();
    expect(stockKnowledgeSummary(obs, 20)).toContain('quantity unknown');
    expect(stockKnowledgeSummary(observeNow(w, p, false, 18))).toBe('');
    expect(stockKnowledgeSummary(obs, 2).split('\n').length).toBeLessThanOrEqual(2);
  });

  it('preserves all four explicit stock protocols and their memory, profile and action-limit contracts', () => {
    const { w, p } = stockFixture(), observation = observeNow(w, p, false, 19);
    const rows = [
      { memory: false, profiled: false, protocol: PROTOCOL_V39 },
      { memory: true, profiled: false, protocol: PROTOCOL_V40 },
      { memory: false, profiled: true, protocol: PROTOCOL_V41 },
      { memory: true, profiled: true, protocol: PROTOCOL_V42 },
    ];
    for (const row of rows) {
      expect(PROTOCOL_VERSIONS).toContain(row.protocol);
      expect(observationVersionFor(row.protocol)).toBe(19);
      expect(protocolHasMemory(row.protocol)).toBe(row.memory);
      expect(protocolHasProfile(row.protocol)).toBe(row.profiled);
      expect(protocolNamesLimit(row.protocol)).toBe(true);
      const profile = mindProfile(p.name, 'self-reliant');
      const prompt = buildPrompt({ observation, protocol: row.protocol, memory: row.memory, ...(row.memory ? { notes: legacy.notes } : {}), ...(row.profiled ? { profile, experiences: [] } : {}) });
      expect(observationFromPrompt(prompt.user)).toEqual(observation);
      expect(profileFromPrompt(prompt.user)).toEqual(row.profiled ? profile : null);
      expect(prompt.user.includes('Use the key "limit" exactly')).toBe(observation.options.some(o => o.limits && o.limits.length));
      expect(prompt.user.includes('<your_notes>')).toBe(row.memory);
      expect(prompt.user).toContain('Never read presence as one remaining unit');
    }
  });

  it('replays real scripted runs in each new memory/profile mode without changing the saved knowledge meanings', async () => {
    for (const memory of [false, true]) for (const profiled of [false, true]) {
      const { w, p } = stockFixture(), start = serializeWorld(w), profile = mindProfile(p.name, 'self-reliant');
      const live = await runLive(w, p.id, pickerModel('first'), { until: w.tick + 100, memory, ...(profiled ? { profile } : {}) });
      expect(live.transcript.header.protocol).toBe(protocolFor(memory, profiled));
      expect(live.transcript.header.observationVersion).toBe(20);
      expect(live.transcript.asks.length).toBeGreaterThan(0);
      const replay = runReplay(deserializeWorld(start), live.transcript);
      expect(deepHash(replay.world)).toBe(deepHash(live.world));
      expect(serializeWorld(replay.world)).toBe(serializeWorld(live.world));
      expect(conservationReport(live.world).ok).toBe(true);
    }
  });

  it('delivers typed stock knowledge through a genuine waiting manual driver and holds the simulation while it is read', async () => {
    const { w, p, shared, home } = stockFixture();
    const cfg: InhabitConfig = { person: p.name, api: 'openai', model: 'manual', effort: '', memory: false, showScores: false, fromDay: 0, days: null, seed: w.seed, harsh: false, rich: true, size: 'normal', arrivals: true, manual: true };
    const game = new Game(w.settings); game.world = w;
    const driver = new InhabitDriver(game, cfg);
    try {
      await driver.start(); game.setSpeed(16);
      for (let n = 0; n < 100 && !driver.manual()!.waiting(); n++) game.advance(0.1);
      const waiting = driver.manual()!.waiting(); expect(waiting).not.toBeNull();
      const obs = observationFromPrompt(waiting!.user)!;
      expect(obs.version).toBe(20);
      expect(obs.remembered.places.find(x => x.id === shared.id)?.stock?.quantities).toEqual([{ item: 'grain', kind: 'present' }]);
      expect(obs.remembered.places.find(x => x.id === home.id)?.stock?.mode).toBe('counted');
      const saved = serializeWorld(game.world), tick = game.world.tick, rng = [game.world.rng.a, game.world.rng.b, game.world.rng.c, game.world.rng.d];
      for (let n = 0; n < 20; n++) { stockKnowledgeSummary(obs); game.advance(0.1); }
      expect(game.world.tick).toBe(tick); expect(serializeWorld(game.world)).toBe(saved);
      expect([game.world.rng.a, game.world.rng.b, game.world.rng.c, game.world.rng.d]).toEqual(rng);
      expect(driver.transcriptNow()!.header.protocol).toBe(PROTOCOL_V43);
    } finally { driver.stop(); }
    expect(driver.manual()!.waiting()).toBeNull();
  });

  it('reading the actual inspector and restricted summary repeatedly does not mutate saved state, fingerprint or randomness', () => {
    const { w, p, shared, home, unseen, empty } = stockFixture();
    const saved = serializeWorld(w), hash = hashWorld(w), rng = [w.rng.a, w.rng.b, w.rng.c, w.rng.d];
    for (let n = 0; n < 3; n++) {
      describePerson(w, p.id, { opportunities: true }); stockKnowledgeSummary(observeNow(w, p));
      const rows = knowledgeItems(w, p), row = (id: number) => rows.find(x => x.id === id)!;
      expect(row(shared.id).stock?.quantities).toEqual([{ item: 'grain', kind: 'present' }]);
      expect(row(shared.id).stockText).toContain('quantity unknown');
      expect(row(home.id).stockText).toContain('grain 1 (counted)');
      expect(row(unseen.id).stock?.status).toBe('unknown');
      expect(row(empty.id).stock?.empty).toBe(true);
    }
    expect(serializeWorld(w)).toBe(saved); expect(hashWorld(w)).toBe(hash);
    expect([w.rng.a, w.rng.b, w.rng.c, w.rng.d]).toEqual(rng);
  });
});
