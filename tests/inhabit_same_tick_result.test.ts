// A reporting-boundary regression: the simulation still decides and records the actual outcome.
// The client is explicitly scripted test instrumentation, not a firsthand inhabited experience.
import { deepHash } from './helpers/golden';
import { describe, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { runLive, runReplay } from '../src/agent/run';
import { conservationReport } from '../src/sim/economy';
import { learnGathering } from '../src/sim/gathering_knowledge';
import { callOccasion } from '../src/sim/occasions';
import { hashWorld } from '../src/sim/world';
import { addPerson, building, done, learn, stage } from './helpers/kit';
import { chooser } from './helpers/inhabit';

function immediateFailure() {
  const s = stage('immediate-inhabitant-result'), w = s.w;
  // Rules 342 intentionally retains the historical coordinate failure. The reporter repair is independent of it.
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = 342;
  w.nextId = 1957;
  const p = addPerson(s, 'Ari', 36.415522614773366, 42.37348208187613, {
    age: 30, hunger: 98, thirst: 98, energy: 98, traits: { sociability: 1 }, inv: { bread: 3, water: 3 },
  });
  const fire = building(s, 'fire', 39, 37);
  building(s, 'hut', 39, 39);
  done(s);
  learn(w, p, fire);
  p.needs.warmth = 98;
  p.needs.safety = 98;
  w.tick = 10;
  p.nextThink = w.tick;
  p.lastResult = { tick: 9, label: 'Earlier work', outcome: 'success', detail: 'an unrelated old result' };
  const o = callOccasion(w, 'feast', [])!;
  o.at = w.tick; o.until = w.tick + 600; o.status = 'gathering';
  learnGathering(w, p, o, 'told');
  const model = chooser('take-the-known-gathering', obs => {
    const action = obs.options.find(x => x.key === 'attend:' + o.id);
    if (!action) throw new Error('the intended staged gathering was not offered');
    return action.key;
  });
  return { w, p, o, model };
}

describe('same-tick activity feedback', () => {
  it.each([false, true])('reports an actual immediate failure, not unknown or an earlier result (memory %s)', async memory => {
    const { w, p, model } = immediateFailure();
    const tick = w.tick, start = serializeWorld(w);
    const { world, transcript } = await runLive(w, p.id, model, { until: tick + 1, memory });
    const applied = transcript.calls.find(c => c.result?.status === 'applied')!;
    expect(applied).toBeTruthy();
    expect(applied.tick).toBe(tick);
    const result = world.persons.find(x => x.id === p.id)!.lastResult!;
    expect(result.tick, 'the engine failed the activity in its launch tick').toBe(tick);
    expect(result.outcome).toBe('failed');
    const outcome = transcript.outcomes.find(x => x.activityId === applied.result!.activityId)!;
    expect(outcome).toBeTruthy();
    expect(outcome.outcome).toBe('failed');
    expect(outcome.detail).toBe(result.detail);
    expect(outcome.detail).not.toContain('unrelated old result');
    expect(transcript.end!.fallbacks).toBe(0);
    expect(transcript.end!.rejected).toBe(0);
    const beforeReplay = JSON.stringify(transcript);
    const replay = runReplay(deserializeWorld(start), transcript);
    expect(deepHash(replay.world)).toBe(deepHash(world));
    expect(JSON.stringify(transcript), 'replay does not rewrite recorded outcomes').toBe(beforeReplay);
    expect(conservationReport(world).ok).toBe(true);
  });

  it('replays a retained legacy unknown outcome without relabelling the record or changing the world', async () => {
    const { w, p, model } = immediateFailure(), start = serializeWorld(w);
    const live = await runLive(w, p.id, model, { until: w.tick + 1 });
    // Emulate the historical observer-only omission. Calls, observations, settings and end fingerprint stay exact.
    const legacy = JSON.parse(JSON.stringify(live.transcript)) as typeof live.transcript;
    expect(legacy.outcomes).toHaveLength(1);
    legacy.outcomes[0].outcome = 'unknown';
    legacy.outcomes[0].detail = '';
    const bytes = JSON.stringify(legacy);
    const replay = runReplay(deserializeWorld(start), legacy);
    expect(deepHash(replay.world)).toBe(deepHash(live.world));
    expect(JSON.stringify(legacy)).toBe(bytes);
    expect(replay.transcript.outcomes[0].outcome).toBe('unknown');
  });
});
