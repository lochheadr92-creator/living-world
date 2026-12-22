// Thea's river trace at 330. A scare ends during an unrelated approach.
import { expect, it } from 'vitest';
import { emotionalTrace } from '../scripts/lab/emotional_trace';
import { DAY } from '../src/sim/constants';
import { giveBirth, killPerson } from '../src/sim/lifecycle';
import { learnDeath } from '../src/sim/death_knowledge';
import { observe } from '../src/sim/knowledge';
import { relOf } from '../src/sim/relations';
import { perceive } from '../src/sim/perception';
import { lift, think } from '../src/sim/mood';
import { appraiseEnd, recordAppraisal } from '../src/sim/rules_327';
import { describeMemories, tiltMemories } from '../src/sim/rules_328';
import { generateOptions } from '../src/sim/decision';
import type { Activity } from '../src/sim/types';
import type { Option } from '../src/sim/optutil';
import { addPerson, done, stage } from './helpers/kit';

function sample(v = 331) {
  const s = stage('unrelated-approach');
  const { w } = s;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = v;
  const p = addPerson(s, 'Thea', 40, 40, { age: 28 });
  const q = addPerson(s, 'Edda', 41, 41, { age: 24 });
  const r = addPerson(s, 'Nico', 39, 41, { age: 22 });
  done(s);
  w.tick = DAY;
  const ctx = generateOptions(w, p, true);
  ctx.dangers = []; ctx.criticals = [];
  ctx.drives.hunger = ctx.drives.thirst = ctx.drives.warmth = 0;
  p.activity = { kind: 'socialize', targetType: 'person', targetId: q.id, data: {} } as Activity;
  function score() {
    const row = { o: { kind: 'socialize', targetId: q.id, key: 'socialize:' + q.id, need: 'social' } as Option, s: 10 };
    tiltMemories(ctx, [row]);
    return row.s;
  }
  return { w, p, q, r, score };
}

it('a person being approached gets no credit for safety or sharing a table', () => {
  const { w, p, q, score } = sample();
  expect(lift(w, p, 'relief', 'danger', 4, 600, 'Safe again after a scare.')).toBe(true);
  think(w, p, 'shared_meal', 6, 600, 'sat down to a shared meal');
  expect(p.memories?.map(m => m.who)).toEqual([0, 0]);
  expect(describeMemories(w, p).join(' ')).not.toContain(q.name);
  expect(score()).toBe(10);
});

it('keeps a directly experienced reunion and argument separate from the current target', () => {
  const { w, p, q, r, score } = sample();
  think(w, p, 'reunion', 6, 600, r.name + ' ran to meet me', r.id);
  think(w, p, 'argued:' + q.id, -12, DAY, 'argued with Edda');
  expect(p.memories?.map(m => m.who)).toEqual([r.id, q.id]);
  expect(score()).toBeLessThan(10);
});

it.each(['witness', 'grave', 'told'] as const)('keeps a loss linked to the person known by %s', kind => {
  const { w, p, q, r, score } = sample();
  relOf(p, r.id).kin = 'parent';
  if (kind !== 'witness') p.pose = 'sleep';
  killPerson(w, r, 'injuries');
  expect(w.byId.has(r.id)).toBe(false);
  if (kind !== 'witness') {
    expect(p.relations[r.id].deathKnown).toBeUndefined();
    expect(p.memories?.some(m => m.cause === 'lost:' + r.id)).toBeFalsy();
    w.tick += DAY;
    p.pose = 'stand';
    const marker = w.graves[0];
    if (kind === 'grave') observe(w, p, marker);
    else learnDeath(w, p, marker.death!, 'told', q.id);
  }
  expect(p.relations[r.id].deathKnown?.source).toBe(kind);
  const loss = p.memories?.find(m => m.cause === 'lost:' + r.id);
  expect(loss?.who).toBe(r.id);
  expect(p.taste?.apps.find(a => a.id === loss?.app)?.src).toBe(kind === 'told' ? 'told' : 'saw');
  const words = describeMemories(w, p).join(' ');
  expect(words).toContain('Nico has died');
  expect(words).not.toMatch(/with (someone|Edda)/);
  expect(score()).toBe(10);
});

it('leaves earlier loss records unchanged when knowledge arrives after death', () => {
  const { w, p, r } = sample(330);
  relOf(p, r.id).kin = 'parent';
  p.pose = 'sleep';
  p.activity = null;
  killPerson(w, r, 'injuries');
  p.pose = 'stand';
  observe(w, p, w.graves[0]);
  expect(p.memories?.find(m => m.cause === 'lost:' + r.id)?.who).toBe(0);
  expect(p.taste?.apps.find(a => a.cause === 'lost:' + r.id)?.src).toBe('did');
});

it('a numeric play key, a self-link and an unknown id cannot imply a participant', () => {
  const { w, p, r } = sample();
  think(w, p, 'play:' + r.id, 8, 600, 'played');
  think(w, p, 'birth', 9, DAY, 'a child was born', p.id);
  think(w, p, 'rescued', 8, DAY, 'got away', 999999);
  expect(p.memories?.map(m => m.who)).toEqual([0, 0, 0]);
});

it('an actual attempt to give can be about a person without asserting they were present', () => {
  const { w, p, r } = sample();
  const a = { kind: 'give', label: 'giving', targetType: 'person', targetId: r.id, data: {} } as Activity;
  for (let i = 0; i < 2; i++) appraiseEnd(w, p, a, 'failed', 'not where I expected');
  expect(p.memories?.[0].who).toBe(r.id);
  expect(describeMemories(w, p)[0]).not.toContain('with Nico');
});

it('keeps the latest example with its appraisal when a place brings back similar firsts', () => {
  for (const v of [330, 331]) {
    const { w, p } = sample(v);
    recordAppraisal(w, p, 'craft', 'lift:pride:first', 'success', 5, 'did', 'Made my first basket.');
    w.tick++;
    recordAppraisal(w, p, 'craft', 'lift:pride:first', 'success', 5, 'did', 'Made my first pick.');
    const m = p.memories![0];
    expect(p.memories).toHaveLength(1);
    expect(m).toMatchObject({ app: 2, id: 1, n: 2, sig: 75, at: w.tick });
    if (v === 330) {
      expect(m.why).toBe('Made my first basket.');
      continue;
    }
    const recent = p.taste!.areas.craft!.causes.at(-1)!;
    expect({ id: m.app, why: m.why }).toEqual({ id: recent.id, why: recent.why });
    expect(describeMemories(w, p)[0]).toContain('Made my first pick');
    expect(describeMemories(w, p)[0]).not.toContain('2 times');
    w.tick++;
    recordAppraisal(w, p, 'smith', 'lift:pride:first', 'success', 5, 'did', 'Made my first blade.');
    expect(p.memories?.map(x => [x.area, x.app])).toEqual([['craft', 2], ['smith', 3]]);
  }
});

it('explains a net setback with a setback even when the strongest single memory is warm', () => {
  const { w, p, q } = sample();
  think(w, p, 'shared_meal', 6, DAY, 'sat down to a shared meal', q.id);
  for (const x of [40, 44]) {
    w.tick++;
    p.x = x;
    recordAppraisal(w, p, 'caring', 'failed:give', 'disappointment', -5, 'did', 'could not reach Edda', q.id);
  }
  expect(p.memories?.map(m => m.sig)).toEqual([36, 30, 30]);
  const ctx = generateOptions(w, p, true);
  ctx.dangers = []; ctx.criticals = [];
  ctx.drives.hunger = ctx.drives.thirst = ctx.drives.warmth = 0;
  const row = { o: { kind: 'socialize', targetId: q.id, key: 'chat:' + q.id, need: 'social' } as Option, s: 10 };
  tiltMemories(ctx, [row]);
  expect(row.s).toBeCloseTo(9.52);
  expect(row.o.memoryReason).toContain('could not reach Edda (#2)');
  expect(row.o.memoryReason).not.toContain('meal');
});

it('requires a witnessed birth for a first-hand memory while keeping the existing family event', () => {
  for (const [version, near, asleep] of [[330, false, false], [331, false, false], [331, true, true], [331, true, false]] as const) {
    const s = stage('birth-witness');
    const { w } = s;
    w.settings.dynamics = 'rich';
    w.settings.rulesVersion = version;
    const mother = addPerson(s, 'Cora', 40, 40, { age: 28, sex: 'f' });
    const father = addPerson(s, 'Abel', near ? 42 : 60, 40, { age: 31, sex: 'm' });
    done(s);
    w.tick = DAY;
    mother.pregnantBy = father.id;
    perceive(w, father);
    expect(father.seen.some(x => x.id === mother.id)).toBe(near);
    if (asleep) father.pose = 'sleep';
    const trace = emotionalTrace(w);
    w.hooks = trace.hooks;
    giveBirth(w, mother);
    const child = w.persons.at(-1)!;
    expect(mother.children).toContain(child.id);
    expect(father.children).toContain(child.id);
    expect(father.mood?.thoughts.some(t => t.kind === 'birth')).toBe(true);
    expect(trace.day().births).toContainEqual(expect.objectContaining({
      pid: father.id, child: child.id, sleeping: asleep, mother: false,
    }));
    const memory = father.memories?.find(m => m.cause === 'birth');
    if (version === 330) expect(memory?.who).toBe(0);
    else {
      expect(mother.memories?.find(m => m.cause === 'birth')?.who).toBe(child.id);
      if (near && !asleep) {
        expect(memory?.who).toBe(child.id);
        expect(father.taste?.apps.find(a => a.id === memory?.app)?.src).toBe('saw');
      } else {
        expect(memory).toBeUndefined();
        expect(father.taste?.apps.some(a => a.cause === 'birth') ?? false).toBe(false);
      }
    }
  }
});

it('continues the previous target association only for earlier recordings', () => {
  const { w, p, q, score } = sample(330);
  lift(w, p, 'relief', 'danger', 4, 600, 'Safe again after a scare.');
  expect(p.memories?.[0].who).toBe(q.id);
  expect(score()).toBeGreaterThan(10);
});
