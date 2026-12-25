import { afterEach, expect, it } from 'vitest';
import { LASTING_CAP, LASTING_MAX, describeRegard, setLastingName, validateLastingName } from '../src/sim/lasting_name';
import { HEARD_MAX, RUMOUR_LIFE, hearStory, noteDeed, reputationOf, shareRumour } from '../src/sim/reputation';
import { endGrievanceOnGift, openGrievance } from '../src/sim/grievance';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';

afterEach(() => setLastingName(true));

const scene = (rulesVersion = 366) => {
  const w = createWorld({ ...currentWorldSettings('normal', 'gen-2', { immigration: true }), rulesVersion });
  const [a, b, c] = w.persons.filter((p) => p.alive);
  return { w, a, b, c };
};

it('leaves a small part of a name after the story has faded', () => {
  const { w: w2, a: a2, b: b2, c: c2 } = scene();
  noteDeed(w2, a2, c2, 'brave', `${c2.name} drove off a wolf`);
  noteDeed(w2, b2, c2, 'thief', `${c2.name} took food`);
  w2.tick += RUMOUR_LIFE + 1;
  expect(reputationOf(w2, a2, c2.id)).toBeGreaterThan(0);
  expect(reputationOf(w2, b2, c2.id)).toBeLessThan(0);
  expect(Math.abs(reputationOf(w2, b2, c2.id))).toBeLessThanOrEqual(LASTING_CAP);
});

it('keeps nothing below rules 366 or with the switch off', () => {
  const old = scene(365);
  noteDeed(old.w, old.a, old.c, 'brave', 'x');
  expect(old.a.lasting).toBeUndefined();
  setLastingName(false);
  const off = scene();
  noteDeed(off.w, off.a, off.c, 'brave', 'x');
  off.w.tick += RUMOUR_LIFE + 1;
  expect(off.a.lasting).toBeUndefined();
  expect(reputationOf(off.w, off.a, off.c.id)).toBe(0);
});

it('does not score a deed that already moved regard, but remembers it for the card', () => {
  const { w, a, c } = scene();
  noteDeed(w, a, c, 'generous', `${c.name} gave food`, true);
  expect(a.lasting![c.id]).toEqual({ score: 0, said: { generous: 1 }, deeds: { generous: [w.tick] } });
  expect(describeRegard(w, c.id)).toEqual([{ text: '1 person knows of them as generous', good: true }]);
});

const tellAll = (w: ReturnType<typeof scene>['w'], from: ReturnType<typeof scene>['a'], to: ReturnType<typeof scene>['a']) => {
  to.x = from.x; to.y = from.y;
  for (const p of [from, to]) p.pose = 'stand';
  return shareRumour(w, from, to);
};

it('lets one second-hand story fade whole, from the card too', () => {
  for (const how of ['told by the teller', 'passed on']) {
    const { w, a, b, c } = scene();
    if (how === 'passed on') { noteDeed(w, b, c, 'thief', `${c.name} took bread`); expect(tellAll(w, b, a)).toBe(true); delete b.lasting; }
    else hearStory(w, b, a, c, 'thief', `${c.name} took bread`, w.tick);
    expect(describeRegard(w, c.id).map((r) => r.good)).toEqual([false]); // while the story is fresh, somebody does hold it
    w.tick += 200 * DAY;
    expect(describeRegard(w, c.id)).toEqual([]);
    expect(reputationOf(w, a, c.id)).toBe(0);
  }
});

it('lasts once a second deed of the same kind is heard of, or the deed was seen', () => {
  const heard = scene();
  hearStory(heard.w, heard.b, heard.a, heard.c, 'thief', 'took bread', heard.w.tick);
  heard.w.tick += 2 * DAY;
  hearStory(heard.w, heard.b, heard.a, heard.c, 'thief', 'took fish', heard.w.tick);
  expect(heard.a.lasting![heard.c.id].said).toEqual({ thief: 2 });
  const seen = scene();
  hearStory(seen.w, seen.b, seen.a, seen.c, 'thief', 'took bread', seen.w.tick);
  noteDeed(seen.w, seen.a, seen.c, 'thief', 'took bread'); // the same deed, seen after all
  expect(seen.a.lasting![seen.c.id].said).toEqual({ thief: 1 });
  for (const { w, c } of [heard, seen]) {
    w.tick += 200 * DAY;
    expect(describeRegard(w, c.id)).toHaveLength(1);
  }
});

it('counts a story once however often it is told again', () => {
  const { w, a, b, c } = scene();
  const at = w.tick;
  hearStory(w, b, a, c, 'thief', 'took bread', at);
  w.tick += DAY;
  for (let i = 0; i <= HEARD_MAX; i++) noteDeed(w, a, { id: 90000 + i }, 'news', `news ${i}`);
  expect(a.heard!.some((r) => r.kind === 'thief')).toBe(false); // pushed out by newer ones
  hearStory(w, b, a, c, 'thief', 'took bread', at);
  expect(a.lasting![c.id].said).toEqual({});
});

it('lets amends clear the bad name they were for, and only that', () => {
  const { w, a, c } = scene();
  noteDeed(w, a, c, 'thief', 'took bread');
  noteDeed(w, a, c, 'quarrelsome', 'picked a quarrel');
  noteDeed(w, a, c, 'brave', 'drove off a wolf');
  openGrievance(w, a, c, 'harm', 'took food from our store', 6);
  endGrievanceOnGift(w, c, a, 1);
  expect(a.relations[c.id].grievance).toBeNull();
  expect(a.lasting![c.id].said).toEqual({ quarrelsome: 1, brave: 1 });
  expect(a.lasting![c.id].deeds.thief).toBeUndefined();
  w.tick += RUMOUR_LIFE + 1;
  openGrievance(w, a, c, 'competition', 'got the last berries', 6);
  endGrievanceOnGift(w, c, a, 1);
  expect(a.lasting![c.id].said).toEqual({ brave: 1 });
  expect(reputationOf(w, a, c.id)).toBeGreaterThanOrEqual(0);
  const raw = serializeWorld(w);
  expect(serializeWorld(deserializeWorld(raw))).toBe(raw);
});

it('is bounded in size and score, and rejects a bad saved record', () => {
  const { w, a, c } = scene();
  for (let i = 0; i < 12; i++) { w.tick += 3000; noteDeed(w, a, c, 'brave', `deed ${i}`); }
  expect(a.lasting![c.id].score).toBe(LASTING_CAP);
  for (let i = 0; i < LASTING_MAX + 5; i++) noteDeed(w, a, { id: 90000 + i }, 'brave', `other ${i}`);
  expect(Object.keys(a.lasting!).length).toBe(LASTING_MAX);
  expect(a.lasting![c.id]).toBeDefined();
  expect(() => validateLastingName(w)).not.toThrow();
  a.lasting![c.id].deeds.brave = [w.tick + 1];
  expect(() => validateLastingName(w)).toThrow('Invalid lasting name');
  a.lasting![c.id].deeds = {};
  a.lasting![c.id].score = 3;
  expect(() => validateLastingName(w)).toThrow('Invalid lasting name');
});
