// Lab experiment: making something for its own sake (src/sim/own_making.ts). Scenes are STAGED unless a test says otherwise.
import { afterEach, describe, expect, it } from 'vitest';
import { addPerson, building, done, learn, stage } from './helpers/kit';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { newActivity, startActivity, suspendActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { conservationReport } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { generateOptions } from '../src/sim/decision';
import { OWN_KEY, noteFelt, ownMakingBlock, ownPull, sampleSpell, setOwnMaking, SHELF } from '../src/sim/own_making';
import { currentWorldSettings } from '../src/sim/profiles';
import { PREF_NUDGE_MAX } from '../src/sim/rules_327';
import { hashWorld, stepWorld } from '../src/sim/world';
import type { Person, World } from '../src/sim/types';

afterEach(() => setOwnMaking('off'));

function setup(wood = 20) {
  const s = stage('own-making'), w = s.w;
  w.settings.rulesVersion = 376;
  w.settings.dynamics = 'rich';
  const traits = { sociability: 0.5, diligence: 0.5, curiosity: 0.5, generosity: 0.5, caution: 0.5 };
  const ana = addPerson(s, 'Ana', 41, 43, { age: 29, traits }), ben = addPerson(s, 'Ben', 60, 43, { age: 30, traits });
  const home = building(s, 'hut', 40, 40, ana.hhId, { wood });
  w.households.find((h) => h.id === ana.hhId)!.homeId = home.id;
  done(s);
  learn(w, ana, home);
  w.tick = 2 * DAY + 600;
  ana.needs = { hunger: 95, thirst: 95, energy: 95, warmth: 95, safety: 95, social: 100 };
  return { w, home, ana, ben };
}
const option = (w: World, p: Person) => generateOptions(w, p, true).options.find((o) => o.key === OWN_KEY);
/** one spell of hand making, `broken` times called away */
function spell(w: World, p: Person, home: number, broken = 0, outcome: 'success' | 'failed' = 'success') {
  const a = newActivity(w, p, { kind: 'craft', label: 'test', goal: '', need: null, targetId: home, targetType: 'building', tx: 40, ty: 40, utility: 5 });
  a.duration = 70;
  p.activity = a;
  sampleSpell(w, p, a);
  for (let i = 0; i < broken; i++) { suspendActivity(w, p); p.activity = a; p.suspended = null; }
  w.tick += 80;
  noteFelt(w, p, a, outcome);
  p.activity = null;
}

describe('the chance', () => {
  it('is not offered, and nothing is kept, unless the lab turns it on', () => {
    const { w, ana, home } = setup();
    expect(option(w, ana)).toBeUndefined();
    spell(w, ana, home.id);
    expect(ana.felt).toBeUndefined();
    expect(w.feltPool).toBeUndefined();
  });
  it('is offered to somebody at ease, on the same terms whoever they are', () => {
    setOwnMaking('own');
    const { w, ana } = setup();
    const o = option(w, ana)!;
    expect(o).toBeDefined();
    expect(o.parts.map((x) => x[0])).not.toContain('I like making things');
  });
  it('waits for needs, wood and room', () => {
    setOwnMaking('own');
    const a = setup();
    a.ana.needs.hunger = 30;
    expect(option(a.w, a.ana)).toBeUndefined();
    const b = setup(5);
    expect(ownMakingBlock(generateOptions(b.w, b.ana, true))).toBe('no spare wood');
    const c = setup();
    c.home.store.items.basket = SHELF;
    expect(ownMakingBlock(generateOptions(c.w, c.ana, true))).toBe('the shelf is full');
  });
  it('uses real wood and leaves a real basket on the shelf at home', () => {
    setOwnMaking('own');
    const { w, ana, home } = setup();
    const act = option(w, ana)!.make!()!;
    startActivity(w, ana, act);
    for (let i = 0; i < 400 && ana.activity === act; i++) stepWorld(w);
    expect(home.store.items.basket).toBe(1);
    expect(w.tools.filter((t) => t.kind === 'basket' && t.maker === ana.id && t.holder === home.id)).toHaveLength(1);
    expect(home.store.items.wood).toBeLessThanOrEqual(17);
    expect(conservationReport(w).ok).toBe(true);
  });
});

describe('what it was like', () => {
  it('is measured against their own usual spell: the first teaches nothing, an unbroken one beats a broken usual', () => {
    setOwnMaking('own');
    const { w, ana, home } = setup();
    spell(w, ana, home.id, 1);
    expect(ana.felt!.areas.craft!.e).toBe(0);
    spell(w, ana, home.id, 1);
    const before = ana.felt!.areas.craft!.e;
    spell(w, ana, home.id, 0);
    expect(ana.felt!.areas.craft!.e).toBeGreaterThan(before);
  });
  it('keeps enjoyment and satisfaction apart', () => {
    setOwnMaking('own');
    const { w, ana, home } = setup();
    for (let i = 0; i < 4; i++) spell(w, ana, home.id, 1, 'success');
    spell(w, ana, home.id, 0, 'failed');
    const r = ana.felt!.areas.craft!;
    expect(r.s).toBeLessThan(0);
    expect(r.e).toBeGreaterThan(-0.2);
  });
  it('does not grow by repetition', () => {
    setOwnMaking('own');
    const { w, ana, home } = setup();
    for (let i = 0; i < 60; i++) spell(w, ana, home.id);
    expect(Math.abs(ana.felt!.areas.craft!.e)).toBeLessThan(0.05);
  });
  it('credits somebody else’s feeling in the swapped arm, and never their own', () => {
    setOwnMaking('swap');
    const { w, ana, home } = setup();
    w.feltPool = [{ by: 999999, e: 0.6, s: 0, c: 0 }];
    spell(w, ana, home.id, 2);
    expect(ana.felt!.areas.craft!.e).toBe(0.6);
  });
  it('never pulls harder than the existing preference, and not at all in the chance-only arm', () => {
    const { w, ana, home } = setup();
    setOwnMaking('own');
    spell(w, ana, home.id);
    Object.assign(ana.felt!.areas.craft!, { e: 1, n: 50 });
    expect(ownPull(w, ana)).toBeLessThanOrEqual(PREF_NUDGE_MAX);
    expect(ownPull(w, ana)).toBeGreaterThan(5);
    setOwnMaking('make');
    expect(ownPull(w, ana)).toBe(0);
  });
  it('is saved, hashed and checked', () => {
    setOwnMaking('own');
    const { w, ana, home } = setup();
    const h = hashWorld(w);
    spell(w, ana, home.id);
    w.tick -= 80;
    expect(hashWorld(w)).not.toBe(h);
    w.tick += 80;
    expect((deserializeWorld(serializeWorld(w)).byId.get(ana.id) as Person).felt).toEqual(ana.felt);
    ana.felt!.areas.craft!.e = 9;
    expect(() => deserializeWorld(serializeWorld(w))).toThrow('how activities felt');
  });
});

// ORDINARY seeded world.
it('a saved world carries on exactly as the one that was not saved', () => {
  setOwnMaking('swap');
  const w = createWorld(currentWorldSettings('normal', 'own-making-save', { immigration: true }));
  while (w.tick < DAY) stepWorld(w);
  const back = deserializeWorld(serializeWorld(w));
  for (let i = 0; i < 300; i++) { stepWorld(w); stepWorld(back); }
  expect(serializeWorld(back)).toBe(serializeWorld(w));

}, 300000);
