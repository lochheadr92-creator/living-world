// Staged comparisons. Use the actual memory and physical admission paths.
import { describe, expect, it } from 'vitest';
import { emotionalTrace } from '../scripts/lab/emotional_trace';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { handlerOf, newActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { learnGathering } from '../src/sim/gathering_knowledge';
import { describePerson } from '../src/sim/inspect';
import { lift, think, thoughtsOf } from '../src/sim/mood';
import { callOccasion } from '../src/sim/occasions';
import { noteExposure, pullOf, recordAppraisal, tiltPreferences } from '../src/sim/rules_327';
import { recallOnSight, recallOnStart, tiltMemories } from '../src/sim/rules_328';
import { anticipationTick, tiltAnticipation } from '../src/sim/rules_329';
import { appraiseHope, tiltFulfilment } from '../src/sim/rules_330';
import { describeAdaptation, familiarOccasion, FRESH_AFTER, rememberGathering } from '../src/sim/rules_331';
import { makeSource } from '../src/sim/sources';
import { wellbeingTick } from '../src/sim/wellbeing';
import { hashWorld, stepWorld } from '../src/sim/world';
import type { Ctx, Option } from '../src/sim/optutil';
import type { Person } from '../src/sim/types';
import { addPerson, building, done, learn, stage } from './helpers/kit';

function scene(v = 331) {
  const s = stage('familiar');
  const { w } = s;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = v;
  const fire = building(s, 'fire', 40, 43);
  const p = addPerson(s, 'Ana', 41, 44, { age: 35, traits: { diligence: 1, sociability: 0.5 } });
  const q = addPerson(s, 'Bo', 42, 44, { age: 36 });
  const tree = makeSource(w, 'tree', 41, 46, 6);
  done(s);
  learn(w, p, fire);
  learn(w, p, tree);
  for (const k of Object.keys(p.needs) as (keyof Person['needs'])[]) p.needs[k] = 95;
  w.tick = DAY - p.id % 30;
  const act = newActivity(w, p, { kind: 'alone', label: 'quiet', goal: 'some time alone', need: null,
    tx: p.x, ty: p.y, utility: 1, data: { optKey: 'alone' } });
  function recall(after = 0) {
    w.tick += after;
    recallOnStart(w, p, act);
    return p.mood?.thoughts.find(t => t.kind === 'lift:fun:memory' && t.since === w.tick)?.value;
  }
  function invite() {
    const o = callOccasion(w, 'feast', [])!;
    o.at = w.tick + 120;
    o.until = o.at + 600;
    learnGathering(w, p, o, 'told', q.id);
    return o;
  }
  function attend(o: ReturnType<typeof invite>) {
    w.tick = o.at;
    o.status = 'gathering';
    const option = generateOptions(w, p, true, true).options.find(x => x.key === 'attend:' + o.id)!;
    const a = option.make!()!;
    const begin = () => handlerOf('attend')!.begin!(w, p, a);
    begin();
    expect(o.attended).toContain(p.id);
    return begin;
  }
  const liftValue = () => thoughtsOf(w, p).find(t => t.why.includes('looking forward'))?.value;
  return { w, p, q, tree, act, recall, invite, attend, liftValue };
}

describe('the same memory after time away', () => {
  it('replaces the lifetime divisor, keeps the cooldown and restores the original response at most', () => {
    const { w, p, recall } = scene();
    const trace = emotionalTrace(w);
    w.hooks = trace.hooks;
    think(w, p, 'quiet', 8, DAY, 'time alone by the water');
    const preference = JSON.stringify(p.taste);
    const initial = recall()!;
    expect(initial).toBe(1.9);
    expect(recall(DAY - 1)).toBeUndefined();
    expect(recall(1)).toBe(1.3);
    expect(describePerson(w, p.id)!.adaptation?.[0]).toContain('time alone by the water (#1)');
    expect(recall(2 * DAY)).toBe(1.2);
    expect(recall(FRESH_AFTER)).toBe(initial);
    expect(describeAdaptation(w, p)[0]).toContain('After a break');
    expect(trace.day().reminders).toEqual(['first', 'familiar', 'recovering', 'renewed'].map((response, i) =>
      expect.objectContaining({ source: 'memory', app: 1, response, admitted: true, lift: [1.9, 1.3, 1.2, 1.9][i] })));
    expect(trace.day().reminders).toEqual([]);
    expect(p.memories?.[0]).toMatchObject({ recalls: 4, familiarity: 1 });
    expect(JSON.stringify(p.taste)).toBe(preference);
    expect(recall(5 * DAY)).toBe(initial);
  });

  it('cannot create a new memory, turn failed mood admission into a reward or accumulate unlimited exposure', () => {
    const { w, p, recall } = scene();
    think(w, p, 'quiet', 8, DAY, 'time alone');
    expect(lift(w, p, 'fun', 'memory', 3, 600, 'a stronger memory', undefined, 0)).toBe(true);
    const notices: boolean[] = [];
    w.hooks = { onAdaptation: (_, _source, _id, _response, admitted) => notices.push(admitted) };
    expect(recall()).toBe(3);
    expect(notices).toEqual([false]);
    expect(p.mood?.thoughts.filter(t => t.kind === 'lift:fun:memory')).toHaveLength(1);
    const value = Array.from({ length: 110 }, () => recall(DAY));
    expect(value.at(-1)).toBeUndefined();
    expect(p.memories).toHaveLength(1);
    expect(p.memories?.[0]).toMatchObject({ recalls: 99, familiarity: 99 });
    expect(p.taste?.seq).toBe(1);
    expect(recall(FRESH_AFTER)).toBe(1.9);
  });

  it('leaves close relationships, losses, relief and sore experiences outside the new divisor', () => {
    const { w, p, q, recall } = scene();
    think(w, p, 'reunion', 6, DAY, 'Bo came back', q.id);
    p.seen = [{ ent: 'person', id: q.id, x: q.x, y: q.y } as Person['seen'][number]];
    recallOnSight(w, p, new Set());
    expect(p.memories?.[0].recalls).toBe(1);
    think(w, p, 'lost:' + q.id, -30, DAY, 'lost a friend');
    lift(w, p, 'relief', 'danger', 4, 600, 'safe again');
    recordAppraisal(w, p, 'solitude', 'failed:alone', 'disappointment', -6, 'did', 'kept being interrupted');
    recall(DAY);
    expect(p.mood?.thoughts.find(t => t.kind === 'memory:sore')?.value).toBeLessThan(0);
    expect(p.memories?.every(m => m.familiarity === undefined)).toBe(true);
    expect(describeAdaptation(w, p)).toEqual([]);
  });

  it.each(['hunger', 'thirst', 'warmth', 'safety', 'energy'] as const)(
    'going without %s cannot increase future appreciation', key => {
      const repeat = (deprived: boolean) => {
        const { w, p, recall } = scene();
        think(w, p, 'quiet', 8, DAY, 'a quiet moment');
        const first = recall();
        recall(DAY);
        p.needs[key] = deprived ? 1 : 95;
        wellbeingTick(w, p);
        w.tick += 30;
        p.needs[key] = 95;
        wellbeingTick(w, p);
        const relief = p.mood?.thoughts.find(t => t.since === w.tick && /relief|comfort/.test(t.kind));
        const near = recall(DAY - 30);
        const later = recall(FRESH_AFTER);
        expect(later).toBe(first);
        return { near, later, relief, interest: pullOf(w, p, 'solitude') };
      };
      const full = repeat(false), shortage = repeat(true);
      expect(shortage.near).toBe(full.near);
      expect(shortage.later).toBe(full.later);
      expect(shortage.interest).toEqual(full.interest);
      expect(full.relief).toBeUndefined();
      if (key !== 'energy') expect(shortage.relief?.value).toBeGreaterThan(0);
    });
});

describe('a leading obligation represented by a work option', () => {
  it.each([330, 331])('protects a promise from competing preferences, memories and purpose at 331, replaying %i', version => {
    const { w, p, q, tree } = scene(version);
    p.trade = { key: 'wood', since: w.tick, why: 'practice' };
    p.goal = { kind: 'trade', since: w.tick - 1, progress: 1, done: w.tick };
    appraiseHope(w, p);
    recordAppraisal(w, p, 'wood', 'first:wood', 'success', 5, 'did', 'finished cutting wood');
    // Before 331 a reunion used the current activity target to identify the other person.
    p.activity = newActivity(w, p, { kind: 'socialize', label: 'visit', goal: 'greet a friend',
      targetType: 'person', targetId: q.id, need: 'social', utility: 5, data: {} });
    think(w, p, 'reunion', 6, 600, q.name + ' ran to meet me', q.id);
    p.activity = null;
    const ctx = generateOptions(w, p, true);
    const work = { kind: 'gather', key: 'gather:' + tree.id, targetId: tree.id, need: null } as Option;
    const chat = { kind: 'socialize', key: 'socialize:' + q.id, targetId: q.id, need: 'social' } as Option;
    const promise = { kind: 'withdraw', key: 'collect:44:stone', targetId: 44, need: null, tag: 'promise' } as Option;
    for (const [tilt, o] of [[tiltPreferences, work], [tiltMemories, chat], [tiltFulfilment, work]] as const) {
      const score = (lead: number) => {
        const pair = [{ o, s: 10 }, { o: promise, s: lead }];
        tilt(ctx, pair);
        return pair[0].s;
      };
      expect(score(9), tilt.name).toBeGreaterThan(10);
      if (version === 331) expect(score(10.1)).toBe(10);
      else expect(score(10.1)).toBeGreaterThan(10);
    }
  });

  it.each([330, 331])('checks the actual care and promise tags before looking forward to a feast at %i', version => {
    const { w, p, invite } = scene(version);
    const o = invite();
    anticipationTick(w, p);
    const ctx = generateOptions(w, p, true);
    const feast = { kind: 'attend', key: 'attend:' + o.id, targetId: o.placeId, need: 'social' } as Option;
    for (const [kind, key, tag] of [['give', 'give:89', 'care'], ['withdraw', 'collect:44:stone', 'promise']] as const) {
      const task = { kind, key, tag, need: null } as Option;
      const pair = [{ o: feast, s: 10 }, { o: task, s: 11 }];
      tiltAnticipation(ctx, pair);
      expect(pair[0].s).toBe(version === 331 ? 10 : 12);
      expect(!!pair[0].o.anticipationReason).toBe(version === 330);
    }
  });
});

describe('a visit informs anticipation', () => {
  it('recognises physical arrival once, leaving the actual gathering, other kinds and someone else untouched', () => {
    const { w, p, q, invite, attend, liftValue } = scene();
    const o = invite();
    anticipationTick(w, p);
    const first = liftValue()!;
    expect(first).toBe(2);
    expect(p.taste).toBeUndefined();
    rememberGathering(w, p, o);
    expect(p.taste).toBeUndefined();
    const again = attend(o);
    const visit = p.taste!.gatherings!.feast!;
    expect(visit).toEqual({ app: 1, event: o.id, n: 1, at: o.at });
    again();
    rememberGathering(w, p, o);
    expect(p.taste?.seq).toBe(1);
    expect(p.taste?.areas).toEqual({});
    expect(p.memories).toBeUndefined();
    expect(p.mood?.thoughts.find(t => t.kind === 'feast')?.value).toBeGreaterThanOrEqual(6);
    expect(familiarOccasion(w, q, 'feast')).toBeUndefined();
    expect(familiarOccasion(w, p, 'market')).toBeUndefined();
    o.status = 'done';
    w.tick += DAY;
    invite();
    anticipationTick(w, p);
    expect(liftValue()).toBe(1.3);
    expect(describeAdaptation(w, p)[0]).toContain('a feast (#1)');
    expect(p.taste?.seq).toBe(1);
    w.tick = o.at + FRESH_AFTER;
    expect(familiarOccasion(w, p, 'feast')).toMatchObject({ factor: 1, response: 'renewed' });
    expect(conservationReport(w).ok).toBe(true);
  });
  it('never generalises a wedding, funeral, unobserved event or missed invitation into a visit', () => {
    const { w, p, invite } = scene();
    const o = invite();
    rememberGathering(w, p, { ...o, status: 'gathering' });
    for (const kind of ['wedding', 'funeral'] as const)
      rememberGathering(w, p, { ...o, status: 'gathering', kind, attended: [p.id] });
    anticipationTick(w, p);
    w.tick = o.until + 1;
    anticipationTick(w, p);
    expect(p.taste?.gatherings).toBeUndefined();
    expect(describeAdaptation(w, p)).toEqual([]);
  });
});

describe('work and survival', () => {
  it('uses the same successful exposure once per term and respects danger, hunger and the leading obligation', () => {
    const { w, p, tree } = scene();
    p.trade = { key: 'wood', since: w.tick, why: 'practice' };
    p.goal = { kind: 'trade', since: w.tick - 1, progress: 1, done: w.tick };
    appraiseHope(w, p);
    recordAppraisal(w, p, 'wood', 'first:wood', 'success', 5, 'did', 'finished cutting wood');
    const a = newActivity(w, p, { kind: 'gather', targetId: tree.id, label: 'cut wood', goal: 'fuel', need: null,
      tx: tree.x, ty: tree.y, utility: 5, data: { stype: 'tree' } });
    const ctx = generateOptions(w, p, true);
    const o = { kind: 'gather', key: 'gather:' + tree.id, targetId: tree.id, need: null } as Option;
    function value(override: Partial<Ctx> = {}, care = false) {
      const scored = [{ o, s: 10 }];
      if (care) scored.push({ o: { ...o, kind: 'fulfill' }, s: 12 });
      tiltFulfilment({ ...ctx, ...override }, scored);
      return { pull: scored[0].s - 10, why: scored[0].o.fulfilmentReason };
    }
    const fresh = value().pull;
    // 2 × (0.75 + 9.8 / 400) is 1.549 before rounding. Only the final pull rounds.
    expect(pullOf(w, p, 'wood')?.v).toBe(9.8);
    expect(fresh).toBeCloseTo(1.55, 10);
    p.activity = a;
    noteExposure(w, p, a, 'failed');
    expect(value().pull).toBe(fresh);
    for (let i = 0; i < 4; i++) noteExposure(w, p, a, 'success');
    expect(pullOf(w, p, 'wood')?.fatigue).toBe(0.5);
    expect(value().pull).toBeCloseTo(0.77, 10);
    expect(value().why).toContain('less tempting');
    expect(value({ criticals: ['hunger'] }).pull).toBe(0);
    expect(value({ dangers: [{}] as Ctx['dangers'] }).pull).toBe(0);
    expect(value({}, true).pull).toBe(0);
    const v = p.taste!.areas.wood!.v;
    for (let i = 0; i < 2; i++) noteExposure(w, p, a, 'success');
    expect(value().pull).toBe(0);
    expect(p.taste!.areas.wood!.v).toBe(v);
    w.tick += 2 * DAY;
    expect(value().pull).toBeGreaterThan(fresh / 2);
    expect(value().why).not.toContain('less tempting');
  });
});

describe('compatibility and bounded records', () => {
  it('keeps earlier saves and the removal free of new fields and preserves earlier memory effects', () => {
    for (const mode of ['old', 'authored', 'arm']) {
      const { w, p, recall, invite } = scene(mode === 'old' ? 330 : 331);
      const restore = mode === 'arm' && parseIntervention('rich-no-331').install!();
      try {
        if (mode === 'authored') w.settings.dynamics = 'authored';
        think(w, p, 'quiet', 8, DAY, 'a quiet moment');
        recall();
        const after = recall(FRESH_AFTER);
        if (mode !== 'authored') {
          expect(after).toBe(1.3);
          const o = invite();
          rememberGathering(w, p, { ...o, status: 'gathering', attended: [p.id] });
        }
        expect(p.taste?.gatherings).toBeUndefined();
        expect(p.memories?.[0]?.familiarity).toBeUndefined();
        expect(describeAdaptation(w, p)).toEqual([]);
      } finally { if (restore) restore(); }
    }
  });
  it('round trips a repeated memory and admission, hashes both, and rejects invalid links', () => {
    const { w, p, recall, invite, attend } = scene();
    think(w, p, 'quiet', 8, DAY, 'a quiet moment');
    recall();
    recall(DAY);
    attend(invite());
    const s = serializeWorld(w);
    const back = deserializeWorld(s);
    expect(serializeWorld(back)).toBe(s);
    const hash = hashWorld(w);
    const previous = p.memories![0].familiarity!;
    p.memories![0].familiarity = 1;
    expect(hashWorld(w)).not.toBe(hash);
    p.memories![0].familiarity = previous;
    const v = p.taste!.gatherings!.feast!;
    v.n++;
    expect(hashWorld(w)).not.toBe(hash);
    v.n--;
    for (const change of [
      (a: Person) => { a.memories![0].familiarity = 100; },
      (a: Person) => { a.memories![0].familiarity = 0; },
      (a: Person) => { a.taste!.gatherings!.feast!.app = 1; },
      (a: Person) => { a.taste!.gatherings!.feast!.at = w.tick + 1; },
      (a: Person) => { a.taste!.gatherings!.feast!.n = 100; },
      (a: Person) => { Object.assign(a.taste!.gatherings!, { wedding: v }); },
    ]) {
      const bad = deserializeWorld(s);
      change(bad.persons.find(x => x.id === p.id)!);
      expect(() => deserializeWorld(serializeWorld(bad)), String(change)).toThrow(/Invalid .*(familiarity|appraisal)/);
    }
    const old = deserializeWorld(s);
    old.settings.rulesVersion = 330;
    expect(() => deserializeWorld(serializeWorld(old))).toThrow(/familiarity/);
    for (let i = 0; i < 120; i++) { stepWorld(w); stepWorld(back); }
    expect(serializeWorld(back)).toBe(serializeWorld(w));
    expect(conservationReport(w).ok).toBe(true);
  });
});
