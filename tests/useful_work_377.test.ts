// Rules 377: being useful (src/sim/useful_work.ts). Scenes are STAGED unless a test says otherwise.
import { afterEach, describe, expect, it } from 'vitest';
import { addPerson, building, done, stage } from './helpers/kit';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { endActivity, newActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { setUsefulAsLiking, setUsefulWork } from '../src/sim/useful_work';
import { hashWorld, stepWorld } from '../src/sim/world';
import type { ActivityKind, Building, Person, World } from '../src/sim/types';

afterEach(() => { setUsefulWork(true); setUsefulAsLiking(false); });

function setup(v = 377) {
  const s = stage('rules-377');
  const w = s.w;
  w.settings.rulesVersion = v;
  w.settings.dynamics = 'rich';
  const traits = { sociability: 0.5, diligence: 0.5, curiosity: 0.5, generosity: 0.5, caution: 0.5 };
  const well = building(s, 'well', 40, 40), store = building(s, 'storehouse', 40, 46);
  const ana = addPerson(s, 'Ana', 39.5, 39.5, { age: 29, traits });
  const ben = addPerson(s, 'Ben', 38.5, 39.5, { age: 30, traits });
  const clara = addPerson(s, 'Clara', 40.5, 39.5, { age: 28, traits });
  done(s);
  w.tick = 3 * DAY;
  for (const b of [well, store]) { b.builtBy = [ana.id, ben.id]; b.built = DAY; }
  ben.x = 60; // away unless a test brings him back
  return { w, well, store, ana, ben, clara };
}
type S = ReturnType<typeof setup>;
function use(s: { w: World }, p: Person, b: Building, kind: ActivityKind = 'drink', got = 1, outcome: 'success' | 'failed' | 'partial' = 'success', data = {}) {
  const a = newActivity(s.w, p, { kind, label: 'test', goal: '', need: null, targetId: b.id, targetType: 'building', tx: b.x, ty: b.y, utility: 5 });
  Object.assign(a.data, data);
  a.cycle = got;
  p.activity = a;
  endActivity(s.w, p, outcome, 'done');
}
const felt = (p: Person) => (p.memories ?? []).filter((m) => m.cause === 'useful').reduce((n, m) => n + m.n, 0);

it.each([377, 378, 379, 380, 381, 382, 383, 384, 385])('preserves the builder rule at version %i', v => {
  const s = setup(v);
  use(s, s.clara, s.well);
  expect(felt(s.ana)).toBe(v === 377 || v >= 385 ? 1 : 0);
  expect(s.well.sawUse).toEqual(v === 377 || v >= 385 ? [s.ana.id] : undefined);
  expect(serializeWorld(deserializeWorld(serializeWorld(s.w)))).toBe(serializeWorld(s.w));
});

describe('a builder who sees somebody get something from their building', () => {
  it('remembers having been useful, and no liking moves', () => {
    const s = setup();
    use(s, s.clara, s.well);
    expect(felt(s.ana)).toBe(1);
    expect(s.ana.memories!.find((m) => m.cause === 'useful')).toMatchObject({ area: null, who: 0, w: 3 });
    expect(s.ana.taste!.areas).toEqual({});
    expect(s.ana.mood!.thoughts.some((t) => t.kind === 'lift:pride:useful')).toBe(true);
    expect(s.well.sawUse).toEqual([s.ana.id]);
    expect(s.ana.log.some((l) => /^Felt useful, seeing (Clara|somebody) drink from the shallow well I helped build\.$/.test(l.text))).toBe(true);
  });
  it('credits building only in the comparison arm', () => {
    const s = setup();
    setUsefulAsLiking(true);
    use(s, s.clara, s.well);
    expect(s.ana.taste!.areas.build!.v).toBeGreaterThan(0);
  });
  it('counts what was got, not how the job ended', () => {
    const none = setup(), cut = setup();
    use(none, none.clara, none.well, 'drink', 0, 'success');
    use(cut, cut.clara, cut.well, 'drink', 1, 'failed');
    expect(felt(none.ana)).toBe(0);
    expect(none.well.sawUse).toBeUndefined();
    expect(felt(cut.ana)).toBe(1);
  });
  it('counts sleep only when it restored them, and never a job that gives nothing', () => {
    for (const [e0, n] of [[80, 0], [40, 1]] as const) {
      const s = setup();
      s.clara.needs.energy = 80;
      use(s, s.clara, s.well, 'sleep', 0, 'success', { energy0: e0 });
      expect(felt(s.ana)).toBe(n);
    }
    const s = setup();
    use(s, s.clara, s.well, 'repair', 3);
    expect(felt(s.ana)).toBe(0);
  });
  it('happens once for each builder and building, and at most once a day', () => {
    const s = setup();
    use(s, s.clara, s.well);
    s.w.tick += 2 * DAY;
    use(s, s.clara, s.well);
    expect(felt(s.ana)).toBe(1);
    // a second building the same day as a first is refused, and stays to be felt later
    s.ana.y = s.clara.y = 45.5;
    use(s, s.clara, s.store, 'withdraw', 4);
    expect(felt(s.ana)).toBe(2);
    const t = setup();
    use(t, t.clara, t.well);
    t.ana.y = t.clara.y = 45.5;
    use(t, t.clara, t.store, 'withdraw', 4);
    expect(felt(t.ana)).toBe(1);
    expect(t.store.sawUse).toBeUndefined();
    t.w.tick += DAY + 1;
    use(t, t.clara, t.store, 'withdraw', 4);
    expect(felt(t.ana)).toBe(2);
  });
  it('reaches every builder who saw it, each on their own', () => {
    const s = setup();
    s.ben.x = 38.5;
    use(s, s.clara, s.well);
    expect([felt(s.ana), felt(s.ben), felt(s.clara)]).toEqual([1, 1, 0]);
  });
});

describe('it does not happen', () => {
  const cases: [string, (s: S) => void][] = [
    ['asleep', (s) => { s.ana.pose = 'sleep'; }],
    ['out of sight', (s) => { s.ana.x = 30; }],
    ['in a different space', (s) => { s.clara.indoors = s.store.id; }],
    ['behind a wall', (s) => { s.ana.x = 38.5; for (let y = 37; y < 42; y++) s.w.solid[y * s.w.W + 39] = 1; }],
    ['within a day of finishing it', (s) => { s.well.built = s.w.tick - DAY + 1; }],
    ['somebody who did not build it', (s) => { s.well.builtBy = [s.ben.id]; }],
    ['a building nobody here put up', (s) => { delete s.well.builtBy; }],
    ['another builder using it', (s) => { s.well.builtBy = [s.ana.id, s.clara.id]; }],
    ['an older rules version', (s) => { s.w.settings.rulesVersion = 376; }],
    ['the lab switch', () => { setUsefulWork(false); }],
  ];
  for (const [name, change] of cases) it(name, () => {
    const s = setup();
    change(s);
    use(s, s.clara, s.well);
    expect(felt(s.ana)).toBe(0);
    expect(s.well.sawUse).toBeUndefined();
  });
  it('for the builder’s own use', () => {
    const s = setup();
    use(s, s.ana, s.well);
    expect(felt(s.ana)).toBe(0);
  });
});

it('is saved, hashed and checked', () => {
  const s = setup();
  const before = hashWorld(s.w);
  s.well.sawUse = [s.ana.id];
  expect(hashWorld(s.w)).not.toBe(before);
  expect((deserializeWorld(serializeWorld(s.w)).byId.get(s.well.id) as Building).sawUse).toEqual([s.ana.id]);
  for (const bad of [[], [s.ana.id, s.ana.id], [-1], ['a']]) {
    s.well.sawUse = bad as number[];
    expect(() => deserializeWorld(serializeWorld(s.w))).toThrow('who saw a building used');
  }
});

// ORDINARY seeded world.
it('with the switch off, a 377 world runs exactly as a 376 world', () => {
  const run = (rulesVersion: number) => {
    const w = createWorld({ ...currentWorldSettings('normal', 'useful-switch', { immigration: true }), rulesVersion });
    while (w.tick < 2 * DAY) stepWorld(w);
    w.settings.rulesVersion = 376;
    return serializeWorld(w);
  };
  setUsefulWork(false);
  const off = run(377);
  expect(off).toBe(run(376));
}, 300000);
