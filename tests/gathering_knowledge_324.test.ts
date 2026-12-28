// Rules 324 (src/sim/gathering_knowledge.ts, docs/PLAN_GATHERING_KNOWLEDGE_324.md): a gathering the engine has opened is a fact about the world;
// a person knows it only by being the one it is for, by being told, or by being there to see it. Every situation here is STAGED.
import { deepHash } from './helpers/golden';
import { describe, expect, it } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { createWorld } from '../src/sim/factory';
import { generateOptions } from '../src/sim/decision';
import { currentWorldSettings } from '../src/sim/profiles';
import { callOccasion } from '../src/sim/occasions';
import { GATHERING_ROUTES, KNOWN_GATHERINGS_MAX, gatheringKnowledgeStats, knowsGathering, learnGathering, knownGathering } from '../src/sim/gathering_knowledge';
import { CURRENT_RULES_VERSION } from '../src/sim/rulesversion';
import { hashWorld, stepWorld } from '../src/sim/world';
import type { Occasion, World } from '../src/sim/types';
import { addPerson, building, done, learn, pin, stage } from './helpers/kit';

function scene(version: number, name: string) {
  const s = stage(`gk324-${name}-${version}`), w = s.w;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const fire = building(s, 'fire', 40, 43);
  const near = addPerson(s, 'Ada', 41, 44, { age: 35, hunger: 95, thirst: 95, energy: 95, traits: { sociability: 1 } });
  const far = addPerson(s, 'Bo', 41, 44, { age: 35, hunger: 95, thirst: 95, energy: 95, traits: { sociability: 1 } });
  const farther = addPerson(s, 'Cy', 41, 44, { age: 35, hunger: 95, thirst: 95, energy: 95, traits: { sociability: 1 } });
  done(s);
  for (const p of [near, far, farther]) { learn(w, p, fire); p.needs.warmth = 95; p.needs.safety = 95; p.needs.social = 40; pin(p); }
  return { s, w, fire, near, far, farther };
}
const openNow = (w: World, kind: 'feast' | 'market' | 'wedding', about: number[] = [], opens = 0): Occasion => {
  const o = callOccasion(w, kind, about)!;
  o.at = w.tick + opens;
  o.until = o.at + 600;
  if (opens === 0) o.status = 'gathering';
  return o;
};
const place = (p: { x: number; y: number }, o: Occasion, dx: number, dy: number): void => { p.x = o.x + dx; p.y = o.y + dy; };
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) stepWorld(w); };
const attendKey = (w: World, p: Parameters<typeof generateOptions>[1], o: Occasion): boolean => generateOptions(w, p, true, true).options.some((x) => x.key === `attend:${o.id}`);

describe('who learns that a gathering is on', () => {
  it('the world flag tells nobody: a person far from an open gathering is offered nothing at 324, and is offered it at 323', () => {
    for (const [version, offered] of [[CURRENT_RULES_VERSION, false], [323, true]] as const) {
      const { w, near, far, fire } = scene(version, 'flag');
      const o = openNow(w, 'feast');
      place(near, o, 0, 3);
      place(far, o, 0, 30);
      expect(w.byId.get(fire.id)).toBeTruthy();
      expect(attendKey(w, far, o)).toBe(offered);
      run(w, 5);
      expect(far.knownGatherings).toBeUndefined();
    }
  });

  it('somebody there while it is open sees it, and the record says so; nobody at a distance does', () => {
    const { w, near, far, farther, fire } = scene(CURRENT_RULES_VERSION, 'saw');
    const o = openNow(w, 'market');
    place(near, o, 0, 6);
    place(far, o, 0, 12);
    farther.indoors = fire.id; place(farther, o, 0, 2); // inside, within 8 tiles: walls hide it
    run(w, 3);
    const e = knownGathering(near, o.id)!;
    expect(e.route).toBe('saw');
    expect(e.learned).toBeLessThanOrEqual(w.tick);
    expect(e.placeId).toBe(o.placeId);
    expect(knownGathering(far, o.id)).toBeUndefined();
    expect(knownGathering(farther, o.id)).toBeUndefined();
  });

  it('nothing before it opens counts as seeing it', () => {
    const { w, near } = scene(CURRENT_RULES_VERSION, 'early');
    const o = openNow(w, 'market', [], 400);
    place(near, o, 0, 3);
    run(w, 10);
    expect(o.status).toBe('called');
    expect(near.knownGatherings).toBeUndefined();
    expect(attendKey(w, near, o)).toBe(false);
  });

  it('an empty venue stays unknown: nobody within reach, nobody learns, nobody comes', () => {
    const { w, near, far, farther } = scene(CURRENT_RULES_VERSION, 'empty');
    const o = openNow(w, 'market');
    for (const p of [near, far, farther]) place(p, o, 0, 25);
    run(w, 700);
    expect(o.status).toBe('done');
    expect(o.attended).toEqual([]);
    expect(o.end).toBe('nobody came');
    for (const p of [near, far, farther]) expect(p.knownGatherings).toBeUndefined();
  });

  it('a person who is told learns it by that route, after the teller, and was not offered it before', () => {
    const { w, near, far } = scene(CURRENT_RULES_VERSION, 'told');
    const o = openNow(w, 'feast');
    place(near, o, 0, 6);
    place(far, o, 0, 9); // three tiles from Ada, outside the eight
    expect(attendKey(w, far, o)).toBe(false); // nobody has learned anything yet
    run(w, 1);
    expect(knownGathering(near, o.id)?.route).toBe('saw');
    expect(knownGathering(far, o.id)?.route === 'told' || knownGathering(far, o.id) === undefined).toBe(true);
    run(w, 200);
    const e = knownGathering(far, o.id)!;
    expect(e.route).toBe('told');
    expect(e.via).toBe(near.id);
    expect(e.learned).toBeGreaterThanOrEqual(knownGathering(near, o.id)!.learned);
  });

  it('the people it is for know from the moment it is called, and invite on', () => {
    const { w, near, far } = scene(CURRENT_RULES_VERSION, 'org');
    const o = openNow(w, 'wedding', [near.id], 400);
    place(near, o, 0, 25);
    place(far, o, 0, 26);
    expect(knownGathering(far, o.id)).toBeUndefined();
    run(w, 1);
    expect(knownGathering(near, o.id)?.route).toBe('organiser');
    run(w, 200);
    expect(knownGathering(far, o.id)?.route).toBe('invited');
    expect(knownGathering(far, o.id)!.learned).toBeGreaterThanOrEqual(knownGathering(near, o.id)!.learned);
  });

  it('a person sets out only for a gathering they knew of before the decision', () => {
    const { w, near, far } = scene(CURRENT_RULES_VERSION, 'before');
    const o = openNow(w, 'feast');
    place(near, o, 0, 6);
    place(far, o, 0, 12);
    run(w, 2);
    expect(knowsGathering(far, o.id, w.tick)).toBeUndefined();
    expect(attendKey(w, far, o)).toBe(false);
    far.knownGatherings = undefined;
    place(far, o, 0, 9);
    run(w, 200);
    expect(knowsGathering(far, o.id, w.tick)).toBeTruthy();
    expect(attendKey(w, far, o)).toBe(true);
  });
});

describe('four entries at most', () => {
  const fake = (w: World, id: number, at: number, ended = false): Occasion => ({ id, kind: 'market', placeId: 1, placeName: 'the fire', x: 40, y: 43, called: w.tick, at, until: ended ? w.tick - 10 : at + 600, about: [], attended: [], status: ended ? 'done' : 'called', end: '' });

  it('drops the furthest gathering in the future and counts it, and an ended one goes first', () => {
    const { w, near } = scene(CURRENT_RULES_VERSION, 'cap');
    const st = gatheringKnowledgeStats(w);
    const base = w.tick;
    for (const [id, off] of [[9001, 100], [9002, 200], [9003, 300], [9004, 900]] as const) expect(learnGathering(w, near, fake(w, id, base + off), 'told')).toBe(true);
    expect(near.knownGatherings!.length).toBe(KNOWN_GATHERINGS_MAX);
    expect(learnGathering(w, near, fake(w, 9005, base + 50), 'told')).toBe(true);
    expect(near.knownGatherings!.map((e) => e.id).sort()).toEqual([9001, 9002, 9003, 9005]);
    expect(st.evictedUpcoming).toBe(1);
    expect(st.evictedByOccasion[9004]).toBe(1);
    // a later one than all four is not kept
    expect(learnGathering(w, near, fake(w, 9006, base + 5000), 'told')).toBe(false);
    expect(st.droppedNew).toBe(1);
    // an entry whose gathering has ended is evicted before any upcoming one
    near.knownGatherings![0] = { ...near.knownGatherings![0], until: base - 5 };
    const endedId = near.knownGatherings![0].id;
    expect(learnGathering(w, near, fake(w, 9007, base + 400), 'told')).toBe(true);
    expect(near.knownGatherings!.some((e) => e.id === endedId)).toBe(false);
    expect(st.evictedUpcoming).toBe(1);
  });
});

describe('saving and loading', () => {
  it('a record survives a round trip, and a malformed or misplaced one is refused', () => {
    const { w, near } = scene(CURRENT_RULES_VERSION, 'save');
    const o = openNow(w, 'feast');
    place(near, o, 0, 3);
    run(w, 2);
    expect(near.knownGatherings?.length).toBe(1);
    const text = serializeWorld(w);
    const back = deserializeWorld(text);
    expect(deepHash(back)).toBe(deepHash(w));
    expect(serializeWorld(back)).toBe(text);
    for (const [field, value] of [['route', 'psychic'], ['kind', 'funeral'], ['at', 'soon'], ['id', 1.5]] as const) {
      const w2 = deserializeWorld(text);
      const e = w2.persons.find((p) => p.name === 'Ada')!.knownGatherings![0] as unknown as Record<string, unknown>;
      e[field] = value;
      expect(() => deserializeWorld(serializeWorld(w2))).toThrow(/invalid save/);
    }
    const w3 = deserializeWorld(text);
    w3.persons.find((p) => p.name === 'Ada')!.knownGatherings = [];
    expect(() => deserializeWorld(serializeWorld(w3))).toThrow(/invalid save/);
    const w4 = deserializeWorld(text);
    w4.settings.rulesVersion = 323;
    expect(() => deserializeWorld(serializeWorld(w4))).toThrow(/invalid save/);
  });

  it('two loads of the same world continue identically', () => {
    const { w, near } = scene(CURRENT_RULES_VERSION, 'det');
    const o = openNow(w, 'feast');
    place(near, o, 0, 3);
    run(w, 5);
    const text = serializeWorld(w);
    const a = deserializeWorld(text), b = deserializeWorld(text);
    run(a, 250);
    run(b, 250);
    expect(deepHash(a)).toBe(deepHash(b));
  });
});

describe('an ordinary world', () => {
  it('below 324 nobody keeps a record, and at 324 nobody sets out for a gathering without one', () => {
    for (const version of [323, CURRENT_RULES_VERSION]) {
      const w = createWorld({ ...currentWorldSettings('normal', 'meadow', { immigration: false }), rulesVersion: version });
      let started = 0, without = 0;
      w.hooks = {
        onActivityStart(p, a) {
          if (a.kind !== 'attend' || a.data.occasion === undefined) return;
          const o = (w.occasions ?? []).find((x) => x.id === a.data.occasion);
          if (!o || o.kind === 'funeral') return;
          started++;
          if (version >= 324 && !knowsGathering(p, o.id, w.tick)) without++;
        },
      };
      for (let i = 0; i < 14 * DAY; i++) stepWorld(w);
      const anyRecord = w.persons.some((p) => p.knownGatherings);
      if (version < 324) expect(anyRecord).toBe(false);
      else {
        const st = gatheringKnowledgeStats(w);
        expect(st.learned.saw + st.learned.organiser + st.learned.told + st.learned.invited).toBeGreaterThan(0);
        expect(Object.keys(st.learned).sort()).toEqual([...GATHERING_ROUTES].sort());
      }
      expect(started).toBeGreaterThan(0);
      expect(without).toBe(0);
    }
  }, 600000);
});
