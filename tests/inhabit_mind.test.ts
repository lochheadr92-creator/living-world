import { deepHash } from './helpers/golden';
import { describe, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import {
  DEFAULT_EXPERIENCE_LIMITS,
  experiencesForPrompt,
  rememberObserved,
  rememberRejected,
  validateExperienceLimits,
} from '../src/agent/experience';
import { renderExperience, usageAndCost } from '../src/agent/experience_report';
import { stubModel } from '../src/agent/model';
import { mindProfile, validateProfile } from '../src/agent/profile';
import {
  PROTOCOL_V36,
  PROTOCOL_V37,
  PROTOCOL_V38,
  PROTOCOL_V43,
  PROTOCOL_V44,
  PROTOCOL_V45,
  PROTOCOL_V46,
  buildPrompt,
  experiencesFromPrompt,
  profileFromPrompt,
  protocolFor,
  protocolHasMemory,
  protocolHasProfile,
} from '../src/agent/protocol';
import { markInhabitant, runLive, runReplay } from '../src/agent/run';
import { mindModel } from '../src/agent/stubs';
import { conservationReport } from '../src/sim/economy';
import type { InhabitantState } from '../src/sim/types';
import { hashWorld } from '../src/sim/world';
import { observeNow, remoteBushWorld } from './helpers/inhabit';

function observation() {
  const { w, ben } = remoteBushWorld('mind-profile-prompt');
  return observeNow(w, ben);
}

describe('experimental inhabitant identity', () => {
  it('validates and defensively copies a persistent individual profile', () => {
    const profile = mindProfile('Pavel', 'neighbourly');
    expect(validateProfile(profile)).toEqual(profile);
    expect(validateProfile(profile)).not.toBe(profile);
    expect(profile.name).toBe('Pavel');
    expect(profile.personality.length).toBeGreaterThan(0);
    expect(profile.goals.shortTerm.length).toBeGreaterThan(0);
    expect(profile.goals.longTerm.length).toBeGreaterThan(0);
    expect(() => validateProfile({ ...profile, riskTolerance: Number.NaN })).toThrow(/riskTolerance/);
    expect(() => validateProfile({ ...profile, personality: [] })).toThrow(/personality/);
    expect(() => validateProfile({ ...profile, identity: 'x'.repeat(241) })).toThrow(/identity/);
  });

  it('gives the presets meaningfully different temperaments and risk tolerance', () => {
    const social = mindProfile('Pavel', 'neighbourly');
    const solitary = mindProfile('Pavel', 'self-reliant');
    expect(social.riskTolerance).not.toBe(solitary.riskTolerance);
    expect(social.preferences.likes).not.toEqual(solitary.preferences.likes);
    expect(social.socialTendencies).not.toEqual(solitary.socialTendencies);
  });

  it('keeps identity in current profile protocols and preserves explicit legacy profile prompts', () => {
    const obs = observation();
    const profile = mindProfile(obs.self.name, 'neighbourly');
    expect(protocolFor(false)).toBe(PROTOCOL_V43);
    expect(protocolFor(true)).toBe(PROTOCOL_V44);
    expect(protocolFor(false, true)).toBe(PROTOCOL_V45);
    expect(protocolFor(true, true)).toBe(PROTOCOL_V46);
    expect(protocolHasProfile(PROTOCOL_V37)).toBe(true);
    expect(protocolHasProfile(PROTOCOL_V38)).toBe(true);
    expect(protocolHasProfile(PROTOCOL_V36)).toBe(false);
    expect(protocolHasMemory(PROTOCOL_V37)).toBe(false);
    expect(protocolHasMemory(PROTOCOL_V38)).toBe(true);

    const prompt = buildPrompt({ observation: obs, memory: true, profile, protocol: PROTOCOL_V38 });
    expect(profileFromPrompt(prompt.user)).toEqual(profile);
    expect(prompt.system).toMatch(/individual identity/i);
    expect(prompt.user).toContain('<your_profile>');
    const legacy = buildPrompt({ observation: obs, memory: true, protocol: PROTOCOL_V36 });
    expect(legacy.user).not.toContain('<your_profile>');
    expect(legacy.system).not.toMatch(/individual identity/i);
  });
});

function stateFor(name = 'Ben'): InhabitantState {
  return { since: 0, turns: 0, fallbacks: 0, profile: mindProfile(name, 'self-reliant'), experiences: [] };
}

describe('outcome-grounded experimental memory', () => {
  it('deduplicates, bounds, expires and selectively shows factual experiences', () => {
    const obs = structuredClone(observation());
    obs.doing.lastResult = { label: 'Pick berries', outcome: 'failed', detail: 'The bush was empty', when: 'now', t: 100 };
    obs.doing.lastInteraction = null;
    obs.recent.memory = [];
    const limits = { maxEntries: 2, ttlTicks: 10, shown: 1 };
    const state = stateFor();
    rememberObserved(state, obs, 100, limits);
    rememberObserved(state, obs, 100, limits);
    expect(state.experiences).toHaveLength(1);
    rememberRejected(state, 101, 0, 'teleport:anywhere', 'not offered', limits);
    obs.doing.lastInteraction = { purpose: 'chat', outcome: 'friendly chat', detail: '', when: 'now', t: 102 };
    rememberObserved(state, obs, 102, limits);
    expect(state.experiences).toHaveLength(2);
    expect(state.experiences!.some((x) => x.id.startsWith('result:'))).toBe(false);
    expect(experiencesForPrompt(state, limits)).toHaveLength(1);
    rememberObserved(state, { ...obs, doing: { ...obs.doing, lastResult: null, lastInteraction: null } }, 112, limits);
    expect(state.experiences).toEqual([]);
    expect(validateExperienceLimits(limits)).toEqual(limits);
    expect(DEFAULT_EXPERIENCE_LIMITS.maxEntries).toBeGreaterThan(0);
    expect(() => validateExperienceLimits({ ...limits, maxEntries: 0 })).toThrow(/maxEntries/);
  });

  it('records an invalid action as rejected, shows it later, saves and replays exactly', async () => {
    const { w, ben } = remoteBushWorld('mind-rejection-replay');
    const start = serializeWorld(w);
    const profile = mindProfile(ben.name, 'self-reliant');
    let calls = 0;
    const model = stubModel('reject-then-learn', (req) => {
      calls++;
      const obs = structuredClone(observationFromPromptForTest(req.user));
      const experiences = experiencesFromPrompt(req.user) ?? [];
      const rejected = experiences.some((x) => x.outcome === 'rejected');
      return JSON.stringify({
        choose: rejected ? obs.options[0].key : 'teleport:anywhere',
        why: rejected ? 'I remember that the world rejected that attempt' : 'testing authority',
        notes: { journal: rejected ? 'The attempt was rejected' : 'I succeeded' },
      });
    });
    const live = await runLive(w, ben.id, model, { until: w.tick + 200, memory: true, profile });
    expect(calls).toBeGreaterThan(1);
    expect(live.transcript.header.protocol).toBe(PROTOCOL_V46);
    expect(live.transcript.calls.some((c) => c.result?.status === 'rejected')).toBe(true);
    const experiences = live.world.inhabitants![ben.id].experiences!;
    expect(experiences.some((x) => x.label === 'teleport:anywhere' && x.outcome === 'rejected')).toBe(true);
    expect(experiences.some((x) => x.label === 'teleport:anywhere' && x.outcome === 'success')).toBe(false);
    expect(live.transcript.asks.some((a) => a.experiences?.some((x) => x.outcome === 'rejected'))).toBe(true);
    expect(conservationReport(live.world).diffs).toEqual([]);

    const saved = deserializeWorld(serializeWorld(live.world));
    expect(saved.inhabitants![ben.id].profile).toEqual(profile);
    expect(saved.inhabitants![ben.id].experiences).toEqual(experiences);
    expect(deepHash(saved)).toBe(deepHash(live.world));
    const replay = runReplay(deserializeWorld(start), live.transcript);
    expect(deepHash(replay.world)).toBe(deepHash(live.world));
    expect(replay.world.inhabitants![ben.id].experiences).toEqual(experiences);
  });

  it('keeps another inhabitant profile and experiences out of the prompt', async () => {
    const { w, ben, ana } = remoteBushWorld('mind-privacy');
    const secret = 'SECRET-ana-private-history-9c1';
    markInhabitant(w, ana.id, true, { ...mindProfile(ana.name, 'neighbourly'), personalHistory: [secret] });
    rememberRejected(w.inhabitants![ana.id], w.tick, 99, secret, secret, DEFAULT_EXPERIENCE_LIMITS);
    let calls = 0;
    const model = stubModel('privacy-check', (req) => {
      calls++;
      expect(req.user).not.toContain(secret);
      const obs = observationFromPromptForTest(req.user);
      return JSON.stringify({ choose: obs.options[0].key, why: 'my own choice', notes: { journal: 'I kept my own counsel' } });
    });
    await runLive(w, ben.id, model, { until: w.tick + 100, memory: true, profile: mindProfile(ben.name, 'self-reliant') });
    expect(calls).toBeGreaterThan(0);
  });

  it('refuses invalid profiles and experience limits before using the model', async () => {
    const { w, ben } = remoteBushWorld('mind-limit-validation');
    let calls = 0;
    const model = stubModel('must-not-run', () => {
      calls++;
      return '{}';
    });
    await expect(runLive(w, ben.id, model, {
      until: w.tick + 10,
      memory: true,
      profile: mindProfile(ben.name, 'self-reliant'),
      experienceLimits: { maxEntries: 0, ttlTicks: 10, shown: 1 },
    })).rejects.toThrow(/maxEntries/);
    await expect(runLive(w, ben.id, model, {
      until: w.tick + 10,
      memory: true,
      profile: { ...mindProfile(ben.name, 'self-reliant'), riskTolerance: Number.NaN },
    })).rejects.toThrow(/riskTolerance/);
    expect(calls).toBe(0);
  });
});

describe('deterministic profile-sensitive mind', () => {
  async function ask(
    preset: 'neighbourly' | 'self-reliant',
    experiences: import('../src/sim/types').InhabitantExperience[] = [],
    criticalHunger = false,
  ) {
    const obs = structuredClone(observation());
    const base = obs.options[0];
    const social = { ...base, key: 'socialize:2', kind: 'socialize', label: 'Talk with Ana', need: null };
    const gather = { ...base, key: 'gather:8', kind: 'gather', label: 'Pick berries', need: criticalHunger ? 'hunger' : null };
    obs.options = [gather, social];
    obs.self.needs.hunger = criticalHunger ? { value: 5, state: 'critical' } : { value: 90, state: 'ok' };
    const prompt = buildPrompt({ observation: obs, memory: true, profile: mindProfile(obs.self.name, preset), protocol: PROTOCOL_V38, experiences });
    const reply = await mindModel().complete({ ...prompt, maxOutputTokens: 1000 }, new AbortController().signal);
    return { answer: JSON.parse(reply.text), obs };
  }

  it('makes different offered choices from the same observation under the two profiles', async () => {
    const social = await ask('neighbourly');
    const practical = await ask('self-reliant');
    expect(social.answer.choose).toBe('socialize:2');
    expect(practical.answer.choose).toBe('gather:8');
    expect(social.obs.options.some((o) => o.key === social.answer.choose)).toBe(true);
    expect(practical.obs.options.some((o) => o.key === practical.answer.choose)).toBe(true);
  });

  it('lets a factual failed result change the self-reliant choice and explanation', async () => {
    const { answer } = await ask('self-reliant', [{
      id: 'result:10:Pick berries', tick: 10, kind: 'result', label: 'Pick berries', outcome: 'failed', detail: 'The bush was empty', expires: 1000,
    }]);
    expect(answer.choose).toBe('socialize:2');
    expect(answer.why).toMatch(/Pick berries.*failed|failed.*Pick berries/i);
  });

  it('keeps a critical need ahead of the personality preference', async () => {
    const { answer } = await ask('neighbourly', [], true);
    expect(answer.choose).toBe('gather:8');
  });
});

describe('truthful first-person experience report', () => {
  async function reportRun() {
    const { w, ben } = remoteBushWorld('mind-report');
    const model = stubModel('report-rejection', (req) => {
      const obs = observationFromPromptForTest(req.user);
      const rejected = (experiencesFromPrompt(req.user) ?? []).some((x) => x.outcome === 'rejected');
      return JSON.stringify({
        choose: rejected ? obs.options[0].key : 'teleport:anywhere',
        why: rejected ? 'The earlier attempt was refused' : 'Testing the boundary',
        notes: { journal: rejected ? 'The refusal was recorded' : 'I succeeded' },
      });
    });
    return runLive(w, ben.id, model, { until: w.tick + 200, memory: true, profile: mindProfile(ben.name, 'neighbourly') });
  }

  it('separates recorded rejection from false success prose', async () => {
    const live = await reportRun();
    const text = renderExperience(live.transcript);
    expect(text).toContain('Recorded event');
    expect(text).toContain('My interpretation');
    expect(text).toMatch(/rejected/i);
    expect(text).toContain('I succeeded');
    expect(text).not.toMatch(/teleport:anywhere[^\n]*success/i);
    expect(text).toMatch(/current wants/i);
    expect(text).toMatch(/factual memories/i);
    expect(text).toMatch(/uncertainties/i);
    expect(text).toMatch(/next intentions/i);
  });

  it('calls an applied action without an outcome unfinished, never successful', async () => {
    const live = await reportRun();
    const t = structuredClone(live.transcript);
    const applied = t.calls.find((c) => c.result?.status === 'applied')!;
    t.calls = [applied];
    t.asks = [t.asks[applied.ask]];
    t.outcomes = t.outcomes.filter((o) => o.call !== applied.seq);
    const text = renderExperience(t);
    expect(text).toMatch(/under way|outcome was not recorded/i);
    expect(text).not.toMatch(/Wait[^\n]*success|applied[^\n]*success/i);
  });

  it('does not invent an interaction partner when none was recorded', async () => {
    const live = await reportRun();
    const t = structuredClone(live.transcript);
    const applied = t.calls.find((c) => c.result?.status === 'applied')!;
    const ask = t.asks[applied.ask];
    ask.observation.doing.lastInteraction = null;
    ask.observation.recent.memory = [];
    ask.observation.options = [{ ...ask.observation.options[0], key: 'wait', kind: 'wander', label: 'Wait', target: null }];
    ask.experiences = [];
    ask.proposal = { choose: 'wait', why: 'I chose to wait' };
    applied.choice = { kind: 'pick', key: 'wait' };
    applied.result = { status: 'applied', key: 'wait', activityId: 1, label: 'Wait' };
    t.asks = [ask];
    t.calls = [applied];
    t.outcomes = [];
    t.observer = [];
    const text = renderExperience(t);
    expect(text).toContain('Wait');
    expect(text).not.toMatch(/Ana|interaction (?:with|partner)/i);
  });

  it('sums measured usage and calculates cost only from complete usage and explicit rates', async () => {
    const live = await reportRun();
    const t = structuredClone(live.transcript);
    t.header.model.kind = 'api';
    t.header.model.config.costPerMillion = { input: 10, output: 20 };
    t.asks = [{ ...t.asks[0], model: { ok: true, text: '{}', reason: null, latencyMs: 1, usage: { input: 1000, output: 100 } } }];
    expect(usageAndCost(t)).toEqual({ input: 1000, output: 100, cost: 0.012, complete: true });
    t.asks.push({ ...t.asks[0], seq: 1, model: { ok: true, text: '{}', reason: null, latencyMs: 1 } });
    expect(usageAndCost(t)).toEqual({ input: 1000, output: 100, cost: null, complete: false });
    t.header.model.kind = 'stub';
    t.asks = t.asks.slice(0, 1);
    expect(usageAndCost(t).cost).toBeNull();
    t.header.model.config = {};
    t.header.model.kind = 'api';
    expect(usageAndCost(t).cost).toBeNull();
  });
});

// Kept as a local alias so the test's observation handling is visibly independent of production stub policy.
function observationFromPromptForTest(user: string) {
  const text = user.match(/<observation>\n([\s\S]*?)\n<\/observation>/)?.[1];
  if (!text) throw new Error('missing observation');
  return JSON.parse(text) as ReturnType<typeof observeNow>;
}
