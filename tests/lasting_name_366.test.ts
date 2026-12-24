import { afterEach, expect, it } from 'vitest';
import { LASTING_CAP, LASTING_MAX, describeRegard, setLastingName, validateLastingName } from '../src/sim/lasting_name';
import { RUMOUR_LIFE, noteDeed, reputationOf } from '../src/sim/reputation';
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
  expect(a.lasting![c.id]).toEqual({ score: 0, said: { generous: 1 } });
  expect(describeRegard(w, c.id)).toEqual([{ text: '1 person knows of them as generous', good: true }]);
});

it('is bounded in size and score, and rejects a bad saved record', () => {
  const { w, a, c } = scene();
  for (let i = 0; i < 12; i++) { w.tick += 3000; noteDeed(w, a, c, 'brave', `deed ${i}`); }
  expect(a.lasting![c.id].score).toBe(LASTING_CAP);
  for (let i = 0; i < LASTING_MAX + 5; i++) noteDeed(w, a, { id: 90000 + i }, 'brave', `other ${i}`);
  expect(Object.keys(a.lasting!).length).toBe(LASTING_MAX);
  expect(a.lasting![c.id]).toBeDefined();
  expect(() => validateLastingName(w)).not.toThrow();
  a.lasting![c.id].score = 3;
  expect(() => validateLastingName(w)).toThrow('Invalid lasting name');
});
