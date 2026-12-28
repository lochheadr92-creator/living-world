import { deepHash } from './helpers/golden';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { serializeWorld, deserializeWorld } from '../src/app/save';
import { conservationReport } from '../src/sim/economy';
import { generateOptions, rankOptions } from '../src/sim/decision';
import { setExternalController } from '../src/sim/external';
import { observe } from '../src/sim/knowledge';
import { OBSERVATION_VERSION, observeInhabitant } from '../src/agent/observe';
import { buildPrompt, observationFromPrompt, observationVersionFor, profileFromPrompt, protocolFor, protocolHasMemory, protocolHasProfile, protocolNamesLimit, PROTOCOL_VERSIONS, PROTOCOL_V43, PROTOCOL_V44, PROTOCOL_V45, PROTOCOL_V46 } from '../src/agent/protocol';
import { runLive, runReplay } from '../src/agent/run';
import { pickerModel } from '../src/agent/stubs';
import { mindProfile } from '../src/agent/profile';
import type { InhabitantNotes, InhabitantProfile } from '../src/sim/types';
import { hashWorld } from '../src/sim/world';
import { animalFixture } from './helpers/inhabit_animals';
import { observeNow } from './helpers/inhabit';

afterEach(() => setExternalController(null));
const digest = (s: string) => createHash('sha256').update(s).digest('hex');
const oldBytes = readFileSync(new URL('./fixtures/inhabit_animals_19.save.json', import.meta.url), 'utf8');
const old = JSON.parse(readFileSync(new URL('./fixtures/inhabit_animals_19.expected.json', import.meta.url), 'utf8')) as {
  sourceBeforeSha256: string; startSha256: string; person: number; worldHash: string; profile: InhabitantProfile; notes: InhabitantNotes;
  observations: { version: number; showScores: boolean; sha256: string }[];
  prompts: { protocol: string; version: number; showScores: boolean; memory: boolean; profile: boolean; sha256: string }[];
};
const rejected = [{ key: 'not-offered', reason: 'retained test refusal' }];

describe('current animal observation species', () => {
  it.each([19, 20])('renders animal sightings with stock guidance in the manual reader for observation %i', version => {
    const { w, p } = animalFixture('mixed');
    const observation = observeNow(w, p, false, version);
    const prompt = buildPrompt({ observation, protocol: version === 19 ? 'inhabitant/42' : PROTOCOL_V46,
      memory: true, notes: old.notes, profile: old.profile, experiences: [], rejected });
    const dir = mkdtempSync(join(tmpdir(), 'animal-ask-'));
    const file = join(dir, 'ask-1.json');
    writeFileSync(file, JSON.stringify(prompt));
    try {
      const shown = execFileSync(process.execPath, ['scripts/inhabit/live.mjs', dir, 'next'], { encoding: 'utf8' });
      expect(shown).toContain('Remembered places describe stock evidence');
      expect(shown).toContain(JSON.stringify(old.profile));
      expect(shown).toContain('retained test refusal');
      if (version === 19) expect(shown).toContain('WOLVES: ' + JSON.stringify(observation.seen.wolves));
      else {
        expect(shown).toContain('ANIMALS: ' + JSON.stringify(observation.seen.animals));
        expect(shown).not.toContain('WOLVES:');
      }
    } finally {
      unlinkSync(file);
      rmdirSync(dir);
    }
  });

  it('identifies the deer in the real deer-only hunting offer', () => {
    const { w, p, deer } = animalFixture();
    expect(p.beliefs[deer!.id].kind).toBe('prey');
    expect(p.seen.some(s => s.id === deer!.id)).toBe(true);
    expect(conservationReport(w).ok).toBe(true);
    expect(serializeWorld(deserializeWorld(serializeWorld(w)))).toBe(serializeWorld(w));
    const ctx = generateOptions(w, p, true, true), ranked = rankOptions(ctx);
    expect(ranked.some(o => o.key === 'hunt:' + deer!.id)).toBe(true);
    const observation = observeInhabitant(w, p, ctx, ranked);
    expect(observation.options.find(o => o.key === 'hunt:' + deer!.id)?.target).toMatch(/^deer \(in sight,/);
    expect(observation.seen.animals).toContainEqual({ id: deer!.id, what: 'deer', x: 44.5, y: 40.5, distance: 4, direction: 'south-east' });
  });

  it('does not classify five personally observed livestock species as wolves', () => {
    const { w, p, animals } = animalFixture('livestock');
    expect(animals).toHaveLength(5);
    for (const a of animals) {
      expect(p.beliefs[a.id].kind).toBe('livestock');
      expect(p.beliefs[a.id].sheep?.species).toBe(a.type);
      expect(p.seen.some(s => s.id === a.id)).toBe(true);
    }
    expect(conservationReport(w).ok).toBe(true);
    const observation = observeNow(w, p);
    expect(observation.seen.wolves ?? []).toHaveLength(0);
    expect(Object.hasOwn(observation.seen, 'wolves')).toBe(false);
    expect(observation.seen.animals?.map(a => a.what)).toEqual(['sheep', 'cow', 'goat', 'pig', 'chicken']);
  });

  it('keeps a real known wolf distinct from deer, livestock and the seen person', () => {
    const { w, p, peer, wolf, deer, animals } = animalFixture('mixed'), obs = observeNow(w, p);
    expect(p.beliefs[wolf!.id].kind).toBe('danger');
    expect(obs.seen.animals?.find(a => a.id === wolf!.id)?.what).toBe('wolf');
    expect(obs.seen.animals?.find(a => a.id === deer!.id)?.what).toBe('deer');
    expect(obs.seen.animals).toHaveLength(animals.length + 2);
    expect(obs.seen.people.some(x => x.id === peer.id)).toBe(true);
    expect(obs.seen.animals?.some(x => x.id === peer.id)).toBe(false);
    expect(obs.remembered.dangers.find(x => x.id === wolf!.id)?.what).toBe('wolf');
    expect(obs.remembered.counts.chicken).toBe(1);
  });

  it('keeps missing animal classification unknown even when an offer has a target', () => {
    const { w, p, deer } = animalFixture();
    delete p.beliefs[deer!.id];
    const obs = observeNow(w, p);
    expect(obs.seen.animals?.find(x => x.id === deer!.id)?.what).toBe('animal (species unrecorded)');
    expect(obs.options.find(x => x.key === 'hunt:' + deer!.id)?.target).toMatch(/^animal \(species unrecorded\) \(in sight,/);
  });

  it('does not assume sheep when an old livestock record lacks the species facet', () => {
    const { w, p, animals } = animalFixture('livestock'), chicken = animals.find(x => x.type === 'chicken')!;
    delete p.beliefs[chicken.id].sheep!.species;
    const obs = observeNow(w, p);
    expect(obs.seen.animals?.find(x => x.id === chicken.id)?.what).toBe('livestock (species unrecorded)');
    expect(obs.remembered.counts['livestock (species unrecorded)']).toBe(1);
  });

  it('does not promote a legacy ambiguous danger category to a known species', () => {
    // A newly staged old-rules fixture derives its own legacy category; no save is upgraded.
    const { w, p, deer } = animalFixture('deer', 126);
    // The generic legacy entity observer can write this ambiguous category; ordinary perception skips deer memory before127.
    observe(w, p, deer!);
    expect(p.beliefs[deer!.id].kind).toBe('danger');
    expect(observeNow(w, p).seen.animals?.find(x => x.id === deer!.id)?.what).toBe('animal (species unrecorded)');
    expect(observeNow(w, p).remembered.dangers.find(x => x.id === deer!.id)?.what).toBe('animal (species unrecorded)');
    expect(observeNow(w, p, false, 19).seen.wolves).toHaveLength(1);
  });

  it('keeps an out-of-sight animal remembered, without inventing a current sighting', () => {
    const { w, p, deer } = animalFixture(), ctx = generateOptions(w, p, true, true), ranked = rankOptions(ctx);
    expect(ranked.some(o => o.key === 'hunt:' + deer!.id)).toBe(true);
    p.seen = p.seen.filter(x => x.id !== deer!.id);
    // Project the previously supplied option to exercise the target formatter; no new hunt is launched.
    const obs = observeInhabitant(w, p, ctx, ranked);
    expect(obs.seen.animals?.some(x => x.id === deer!.id)).toBe(false);
    expect(obs.options.find(x => x.key === 'hunt:' + deer!.id)?.target).toMatch(/^deer .* \(seen /);
  });

  it('never reads a live animal to classify supplied offers or current sightings', () => {
    const { w, p } = animalFixture('mixed'), ctx = generateOptions(w, p, true, true), ranked = rankOptions(ctx);
    const expected = observeInhabitant(w, p, ctx, ranked, { showScores: true }), animals = new Set(w.animals.map(a => a.id));
    const before = serializeWorld(w), rng = [w.rng.a, w.rng.b, w.rng.c, w.rng.d], originalGet = w.byId.get;
    w.byId.get = function(id) { if (animals.has(id)) throw Error('hidden animal lookup'); return originalGet.call(this, id); };
    try { expect(observeInhabitant(w, p, ctx, ranked, { showScores: true })).toEqual(expected); }
    finally { delete (w.byId as unknown as { get?: unknown }).get; }
    expect(serializeWorld(w)).toBe(before);
    expect([w.rng.a, w.rng.b, w.rng.c, w.rng.d]).toEqual(rng);
  });

  it.each([4, 5, 6] as const)('retains the exact actor-local projection through save format %s', format => {
    const { w, p } = animalFixture('mixed'), start = serializeWorld(w, format), restored = deserializeWorld(start);
    expect(serializeWorld(restored, format)).toBe(start); expect(conservationReport(restored).ok).toBe(true);
    for (const scored of [false, true]) expect(observeNow(restored, restored.persons.find(x => x.id === p.id)!, scored)).toEqual(observeNow(w, p, scored));
    const before = serializeWorld(w), hash = hashWorld(w), rng = [w.rng.a, w.rng.b, w.rng.c, w.rng.d];
    for (let i = 0; i < 3; i++) {
      const obs = observeNow(w, p, i % 2 === 0);
      expect(Object.isFrozen(obs.seen.animals)).toBe(true); expect(Object.isFrozen(obs.seen.animals![0])).toBe(true);
    }
    expect(serializeWorld(w)).toBe(before); expect(hashWorld(w)).toBe(hash); expect([w.rng.a, w.rng.b, w.rng.c, w.rng.d]).toEqual(rng);
  });
});

describe('immutable observation19 predecessor', () => {
  it('keeps all 38 old observation variants byte-exact against the pre-edit source', () => {
    expect(old.sourceBeforeSha256).toBe('fd5b69e7abe358cb3eff83d4dd58fae5f2ca47b26a88007791514161b0e497d7');
    expect(digest(oldBytes)).toBe(old.startSha256); expect(old.observations).toHaveLength(38);
    const w = deserializeWorld(oldBytes), p = w.persons.find(x => x.id === old.person)!, before = serializeWorld(w);
    expect(hashWorld(w)).toBe(old.worldHash);
    for (const ref of old.observations) expect(digest(JSON.stringify(observeNow(w, p, ref.showScores, ref.version))), JSON.stringify(ref)).toBe(ref.sha256);
    expect(serializeWorld(w)).toBe(before);
  });

  it('keeps all 84 old full prompts, memory/profile gates and limits byte-exact', () => {
    expect(old.prompts).toHaveLength(84);
    const w = deserializeWorld(oldBytes), p = w.persons.find(x => x.id === old.person)!, before = serializeWorld(w);
    for (const ref of old.prompts) {
      expect(PROTOCOL_VERSIONS).toContain(ref.protocol);
      expect(observationVersionFor(ref.protocol)).toBe(ref.version);
      expect(protocolHasMemory(ref.protocol)).toBe(ref.memory); expect(protocolHasProfile(ref.protocol)).toBe(ref.profile);
      const observation = observeNow(w, p, ref.showScores, ref.version);
      const prompt = buildPrompt({ observation, protocol: ref.protocol, memory: ref.memory, ...(ref.memory ? { notes: old.notes } : {}), ...(ref.profile ? { profile: old.profile, experiences: [] } : {}), rejected });
      expect(digest(JSON.stringify(prompt)), JSON.stringify(ref)).toBe(ref.sha256);
    }
    expect(serializeWorld(w)).toBe(before);
  });
});

describe('observation20 four-mode production protocol', () => {
  const modes = [
    { memory: false, profiled: false, protocol: PROTOCOL_V43 },
    { memory: true, profiled: false, protocol: PROTOCOL_V44 },
    { memory: false, profiled: true, protocol: PROTOCOL_V45 },
    { memory: true, profiled: true, protocol: PROTOCOL_V46 },
  ];
  it.each(modes)('exposes actor-local animal meaning in $protocol', row => {
    const { w, p } = animalFixture('mixed'), observation = observeNow(w, p), profile = mindProfile(p.name, 'self-reliant'), before = serializeWorld(w);
    expect(OBSERVATION_VERSION).toBe(20); expect(observation.version).toBe(20);
    expect(protocolFor(row.memory, row.profiled)).toBe(row.protocol); expect(observationVersionFor(row.protocol)).toBe(20);
    expect(protocolHasMemory(row.protocol)).toBe(row.memory); expect(protocolHasProfile(row.protocol)).toBe(row.profiled); expect(protocolNamesLimit(row.protocol)).toBe(true);
    const prompt = buildPrompt({ observation, protocol: row.protocol, memory: row.memory, ...(row.memory ? { notes: old.notes } : {}), ...(row.profiled ? { profile, experiences: [] } : {}) });
    expect(observationFromPrompt(prompt.user)).toEqual(observation); expect(profileFromPrompt(prompt.user)).toEqual(row.profiled ? profile : null);
    expect(prompt.user.includes('<your_notes>')).toBe(row.memory);
    expect(prompt.user.includes('Use the key "limit" exactly')).toBe(observation.options.some(o => o.limits?.length));
    expect(serializeWorld(w)).toBe(before);
  });

  it.each(modes)('records and exactly replays a distinct staged scripted $protocol run', async row => {
    const { w, p } = animalFixture(), start = serializeWorld(w), profile = mindProfile(p.name, 'self-reliant');
    const live = await runLive(w, p.id, pickerModel('first'), { until: w.tick + 100, memory: row.memory, ...(row.profiled ? { profile } : {}) });
    expect(live.transcript.header.protocol).toBe(row.protocol); expect(live.transcript.header.observationVersion).toBe(20);
    expect(live.transcript.asks.length).toBeGreaterThan(0);
    expect(live.transcript.asks[0].observation.seen.animals?.some(a => a.what === 'deer')).toBe(true);
    const replay = runReplay(deserializeWorld(start), live.transcript);
    expect(serializeWorld(replay.world)).toBe(serializeWorld(live.world)); expect(deepHash(replay.world)).toBe(deepHash(live.world));
    expect(conservationReport(live.world).ok).toBe(true);
  });
});
