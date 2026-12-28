// Rules 376: what a failed activity teaches (src/sim/failure_lessons.ts). Scenes are STAGED unless a test says otherwise.
import { afterEach, describe, expect, it } from 'vitest';
import { addPerson, done, stage } from './helpers/kit';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { createWorld } from '../src/sim/factory';
import { think } from '../src/sim/mood';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';
import { endActivity, newActivity } from '../src/sim/activities';
import { markFailure, setFailureCauses, setIncidentRule, type FailureCause } from '../src/sim/failure_lessons';
import { validatePreferences } from '../src/sim/rules_327';
import type { Person, World } from '../src/sim/types';

afterEach(() => { setFailureCauses(true); setIncidentRule('off'); });

function setup(v: number) {
  const s = stage('rules-376');
  const w = s.w;
  w.settings.rulesVersion = v;
  w.settings.dynamics = 'rich';
  const t = { sociability: 0.5, diligence: 0.5, curiosity: 0.5, generosity: 0.5, caution: 0.5 };
  const p = addPerson(s, 'Ana', 40, 40, { age: 29, traits: t });
  const q = addPerson(s, 'Clara', 42, 40, { age: 9, traits: t });
  done(s);
  w.tick = DAY;
  return { w, p, q };
}
function give(w: World, p: Person, q: Person, outcome: 'failed' | 'success', cause?: FailureCause) {
  const a = newActivity(w, p, { kind: 'give', label: 'Bringing grain to Clara', goal: '', need: null, targetId: q.id, targetType: 'person', tx: q.x, ty: q.y, utility: 5 });
  a.data.optKey = 'give:' + q.id;
  p.activity = a;
  if (cause) markFailure(w, a, cause);
  endActivity(w, p, outcome, outcome === 'success' ? 'done' : 'they are inside a different space');
}
const caring = (p: Person) => p.taste?.areas.caring?.v ?? 0;
const onDays = (w: World, p: Person, q: Person, days: number[], cause?: FailureCause) => {
  for (const d of days) { w.tick = d * DAY + 100; give(w, p, q, 'failed', cause); }
};

describe('a failed activity by itself', () => {
  it('lowered a liking and left a memory at 375, and does neither at 376', () => {
    const old = setup(375), now = setup(376);
    for (const s of [old, now]) { give(s.w, s.p, s.q, 'failed'); s.w.tick += 10; give(s.w, s.p, s.q, 'failed'); }
    expect(caring(old.p)).toBeLessThan(0);
    expect(old.p.memories?.some(m => m.cause === 'failed:give')).toBe(true);
    expect(now.p.taste).toBeUndefined();
    expect(now.p.memories).toBeUndefined();
  });
  it('keeps practical learning and the retry cooldown as at 375', () => {
    const old = setup(375), now = setup(376);
    for (const s of [old, now]) give(s.w, s.p, s.q, 'failed');
    expect(now.p.cooldowns['opt:give:' + now.q.id]).toBe(old.p.cooldowns['opt:give:' + old.q.id]);
    expect(now.p.taskExperience).toEqual(old.p.taskExperience);
    expect(now.p.lastResult).toEqual(old.p.lastResult);
  });
  it('teaches as before when the owner says it was a bad experience', () => {
    const old = setup(375), now = setup(376);
    give(old.w, old.p, old.q, 'failed');
    give(now.w, now.p, now.q, 'failed', 'bad');
    expect(caring(now.p)).toBe(caring(old.p));
  });
  it('leaves lessons from injuries and arguments alone', () => {
    const old = setup(375), now = setup(376);
    for (const s of [old, now]) think(s.w, s.p, 'argued:' + s.q.id, -6, DAY, 'we argued');
    expect(now.p.taste?.areas.socialising?.v).toBe(old.p.taste?.areas.socialising?.v);
    expect(now.p.taste?.areas.socialising?.v).toBeLessThan(0);
  });
});

describe('the three day experiment', () => {
  it('is off unless the lab turns it on', () => {
    const { w, p, q } = setup(376);
    onDays(w, p, q, [1, 2, 3, 4], 'unmet');
    expect(p.taste).toBeUndefined();
  });
  it('gives one mild lesson for one unresolved commitment, however many retries, and no memory', () => {
    const { w, p, q } = setup(376);
    setIncidentRule('marked');
    onDays(w, p, q, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2], 'unmet');
    expect(caring(p)).toBe(0);
    onDays(w, p, q, [3], 'unmet');
    const after = caring(p);
    expect(after).toBeLessThan(0);
    onDays(w, p, q, [3, 4, 5], 'unmet');
    expect(p.taste!.areas.caring!.causes).toHaveLength(1);
    expect(p.memories).toBeUndefined();
    validatePreferences(w);
    expect(deserializeWorld(serializeWorld(w)).byId.get(p.id)).toMatchObject({ taste: { incidents: p.taste!.incidents } });
  });
  it('never counts an unmarked failure, except in the reference arm', () => {
    const marked = setup(376), any = setup(376);
    setIncidentRule('marked');
    onDays(marked.w, marked.p, marked.q, [1, 2, 3]);
    expect(marked.p.taste).toBeUndefined();
    setIncidentRule('any');
    onDays(any.w, any.p, any.q, [1, 2, 3]);
    expect(caring(any.p)).toBeLessThan(0);
  });
  it('closes the incident when the purpose is met', () => {
    const { w, p, q } = setup(376);
    setIncidentRule('marked');
    onDays(w, p, q, [1, 2], 'unmet');
    give(w, p, q, 'success');
    onDays(w, p, q, [3], 'unmet');
    expect(p.taste!.areas.caring?.causes ?? []).toHaveLength(0);
  });
});

// ORDINARY seeded world.
it('with the switch off, a 376 world runs exactly as a 375 world', () => {
  const run = (rulesVersion: number) => {
    const w = createWorld({ ...currentWorldSettings('normal', 'r32-switch', { immigration: true }), rulesVersion });
    while (w.tick < DAY) stepWorld(w);
    w.settings.rulesVersion = 375;
    return serializeWorld(w);
  };
  setFailureCauses(false);
  const off = run(376);
  expect(off).toBe(run(375));
}, 300000);
