import { deepHash } from './helpers/golden';
import { afterEach, expect, it } from 'vitest';
import { lifeTrace } from '../scripts/lab/life_trace';
import { observeInhabitant } from '../src/agent/observe';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { learnDeath } from '../src/sim/death_knowledge';
import { hearBirth, knowsChild, setFamilyNews } from '../src/sim/family_news';
import { doorPoint, enterHome } from '../src/sim/habitation';
import { describePerson } from '../src/sim/inspect';
import { goalProgress } from '../src/sim/life';
import { giveBirth } from '../src/sim/lifecycle';
import { makeCtx } from '../src/sim/optutil';
import { perceive } from '../src/sim/perception';
import { rebuildMobileGrid } from '../src/sim/registry';
import { shareRumour } from '../src/sim/reputation';
import type { Goal, Person } from '../src/sim/types';
import { hashWorld } from '../src/sim/world';
import { addPerson, building, done, stage } from './helpers/kit';

afterEach(() => setFamilyNews(true));

function birth(where: 'near' | 'away' | 'asleep' | 'outside' = 'away', version = 352) {
  const s = stage('birth-witness'), { w } = s;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const m = addPerson(s, 'Cora', 40, 40, { age: 28, sex: 'f' });
  const f = addPerson(s, 'Abel', where === 'away' ? 60 : 42, 40, { age: 31, sex: 'm', hh: m.hhId });
  const neighbour = addPerson(s, 'Ari', 40, 42, { age: 36 });
  const home = where === 'outside' ? building(s, 'hut', 40, 40, m.hhId) : null;
  if (home) w.households.find(h => h.id === m.hhId)!.homeId = home.id;
  done(s);
  w.tick = DAY;
  w.light = 1;
  if (home) {
    Object.assign(m, doorPoint(home));
    Object.assign(f, doorPoint(home));
    expect(enterHome(w, m, home)).toBeNull();
  }
  m.pregnantBy = f.id;
  if (where === 'asleep') f.pose = 'sleep';
  const trace = lifeTrace(w);
  w.hooks = trace.hooks;
  giveBirth(w, m);
  const child = w.persons.at(-1)!;
  rebuildMobileGrid(w);
  trace.afterTick();
  const hope = () => goalProgress(w, f, { kind: 'family' } as Goal);
  const observed = () => observeInhabitant(w, f, makeCtx(w, f, true, true), []);
  return { w, m, f, neighbour, child, trace, home, hope, observed };
}

function account(p: Person, child: Person) {
  const memory = p.memories?.find(x => x.cause === 'birth' && x.who === child.id);
  return { source: p.taste?.apps.find(x => x.id === memory?.app)?.src, why: memory?.why };
}

it.each(['away', 'asleep', 'outside'] as const)('keeps kinship without personal knowledge when %s', where => {
  const { w, m, f, child, trace, hope, observed } = birth(where);
  expect(f.children).toContain(child.id);
  expect(child.parents).toEqual([m.id, f.id]);
  expect(f.relations[child.id]).toMatchObject({ kin: 'child', birth: { source: 'pending' }, affinity: 0, familiarity: 0 });
  expect(knowsChild(f, child.id)).toBe(false);
  expect(hope()).toBe(0);
  expect(f.mood?.thoughts.filter(t => t.kind === 'birth' || t.kind === 'parent') ?? []).toEqual([]);
  expect(f.lifeEvent?.kind).not.toBe('new_parent');
  expect(f.heard?.some(x => x.birth) ?? false).toBe(false);
  expect(shareRumour(w, m, f)).toBe(false);
  expect(account(f, child).source).toBeUndefined();
  expect(account(m, child).source).toBe('did');
  expect(trace.day().counts['birth.pending']).toBe(1);
  expect(describePerson(w, f.id)?.family.map(x => x.label)).toContain('Birth news yet to reach this parent');
  const o = observed();
  expect(o.household.children).toEqual([]);
  expect(o.household.members.map(x => x.name)).not.toContain(child.name);
  expect(o.people.relations.map(x => x.name)).not.toContain(child.name);
});

it('distinguishes a witness from the person giving birth', () => {
  const { w, m, f, child, trace, hope } = birth('near');
  expect(f.relations[child.id].birth).toMatchObject({ source: 'witness', learned: w.tick, via: 0 });
  expect(account(f, child).source).toBe('saw');
  expect(account(m, child).source).toBe('did');
  expect(hope()).toBe(0.5);
  expect(trace.day().counts['birth.witness']).toBe(1);
});

it('learns exactly once on a later encounter inside the same house', () => {
  const { w, f, child, home, trace, hope, observed } = birth('outside');
  w.tick += 12;
  perceive(w, f);
  expect(hope()).toBe(0);
  expect(enterHome(w, f, home!)).toBeNull();
  rebuildMobileGrid(w);
  perceive(w, f);
  trace.afterTick();
  expect(f.relations[child.id].birth).toMatchObject({ source: 'met', learned: w.tick });
  expect(f.lifeEvent?.kind).toBe('new_parent');
  expect(account(f, child)).toMatchObject({ source: 'saw', why: expect.stringContaining('met my child') });
  expect(hope()).toBe(0.5);
  expect(observed().household.children).toContain(child.name);
  expect(trace.day().counts['birth.later.met']).toBe(1);
  w.tick++;
  perceive(w, f);
  expect(f.memories?.filter(x => x.cause === 'birth')).toHaveLength(1);
});

it('hears the mother in person, without seeing the child or receiving a duplicate memory', () => {
  const { w, m, f, child, trace } = birth();
  w.tick += 120;
  m.x = f.x - 2;
  expect(shareRumour(w, m, f)).toBe(true);
  trace.afterTick();
  expect(f.relations[child.id].birth).toMatchObject({ source: 'told', via: m.id, learned: w.tick });
  expect(account(f, child)).toMatchObject({ source: 'told', why: expect.stringContaining('Cora told me') });
  expect(trace.day().counts['birth.later.told']).toBe(1);
  shareRumour(w, m, f);
  expect(f.memories?.filter(x => x.cause === 'birth')).toHaveLength(1);
});

it('requires an awake source with a matching account and retains the witness on a relay', () => {
  const { w, f, child, neighbour } = birth();
  const notice = neighbour.heard!.find(r => r.birth)!.birth!;
  w.tick += 42;
  expect(hearBirth(w, f, neighbour, notice)).toBe(false);
  neighbour.x = f.x;
  expect(hearBirth(w, f, neighbour, { ...notice, name: 'Invented' })).toBe(false);
  neighbour.pose = 'sleep';
  expect(shareRumour(w, neighbour, f)).toBe(false);
  expect(f.heard?.some(x => x.birth) ?? false).toBe(false);
  neighbour.pose = 'stand';
  expect(shareRumour(w, neighbour, f)).toBe(true);
  expect(f.heard?.find(r => r.birth)).toMatchObject({ origin: neighbour.id, from: neighbour.id, hops: 1 });
  expect(account(f, child)).toMatchObject({ source: 'told', why: expect.stringContaining('Ari told me') });
});

it('does not greet a child already known to have died', () => {
  const { w, f, m, child } = birth();
  w.tick += 72;
  learnDeath(w, f, { id: child.id, name: child.name, hhId: child.hhId, tick: w.tick }, 'told', m.id);
  m.x = f.x;
  expect(shareRumour(w, m, f)).toBe(true);
  expect(knowsChild(f, child.id)).toBe(true);
  expect(f.lifeEvent?.kind).not.toBe('new_parent');
  expect(account(f, child).source).toBeUndefined();
});

it.each([4, 5] as const)('preserves pending and heard accounts in format %i and refuses impossible records', format => {
  const { w, f, m, child } = birth();
  const load = () => deserializeWorld(serializeWorld(w, format));
  expect(load().persons.find(p => p.id === f.id)?.relations[child.id].birth).toEqual({ source: 'pending' });
  m.x = f.x;
  shareRumour(w, m, f);
  const entry = f.relations[child.id].birth!;
  expect(load().persons.find(p => p.id === f.id)?.relations[child.id].birth).toEqual(entry);
  expect(deepHash(load())).toBe(deepHash(w));
  const before = hashWorld(w);
  delete f.relations[child.id].birth;
  expect(hashWorld(w)).not.toBe(before);
  f.relations[child.id].birth = entry;
  w.settings.rulesVersion = 351;
  expect(load).toThrow(/family birth news/);
  w.settings.rulesVersion = 352;
  if (entry.source !== 'told') throw Error('missing account');
  entry.learned++;
  expect(load).toThrow(/family birth news/);
});

it('retains the earlier remote event below 352 and in the removal arm', () => {
  for (const version of [351, 352]) {
    setFamilyNews(version === 351);
    const { f, child } = birth('away', version);
    expect(f.relations[child.id].birth).toBeUndefined();
    expect(f.mood?.thoughts.some(t => t.kind === 'birth')).toBe(true);
    expect(account(f, child).source).toBeUndefined();
  }
});
