import { expect, it } from 'vitest';
import { setShelfCount, shelfCount } from '../src/sim/shelf_count';
import type { Belief } from '../src/sim/types';
import { addPerson, stage } from './helpers/kit';

// A yard glanced as holding "some wood" (one) whose own record shows six.
function yard(version: number) {
  const s = stage('shelf-count'), { w } = s;
  w.settings.dynamics = 'rich';
  w.settings.rulesVersion = version;
  const p = addPerson(s, 'Ada', 40.5, 40.5);
  const b = { id: 9999, kind: 'building', btype: 'timber_yard', x: 41, y: 40, seen: 0, items: { wood: 1 }, ops: { inputs: { wood: 6 }, output: {} } } as unknown as Belief;
  return { w, p, b };
}

it('counts the workshop record from rules 361 and the glance before it', () => {
  const now = yard(361), before = yard(358);
  expect(shelfCount(before.w, before.p, before.b, 'wood')).toBe(1);
  setShelfCount(false);
  try { expect(shelfCount(now.w, now.p, now.b, 'wood')).toBe(1); } finally { setShelfCount(true); }
  expect(shelfCount(now.w, now.p, now.b, 'wood')).toBeGreaterThan(1);
});
