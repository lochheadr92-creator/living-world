// Rules 369: people look about them on a turn, and at once when it matters. Staged checks, not a spontaneous run.
import { afterEach, describe, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { lookNow, setLookTurn, type LookNow } from '../src/sim/look_turn';
import { perceive } from '../src/sim/perception';
import { makeWolf } from '../src/sim/wildlife';
import type { Person } from '../src/sim/types';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, stage } from './helpers/kit';

afterEach(() => setLookTurn(true));

function field(version = 369) {
  const s = stage('look-turn');
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: version };
  const ada = addPerson(s, 'Ada', 40, 40), bo = addPerson(s, 'Bo', 43, 40);
  const w = done(s);
  w.animals.length = 0;
  w.tick = 1200;
  return { s, w, ada, bo };
}
const busy = (p: Person): void => { p.activity = { kind: 'gather', targetId: 0, phase: 'work' } as Person['activity']; };
/** what one person looks at over a stretch of ticks; looking itself is staged by its date alone */
function looks(version: number, o: { wolf?: number; idle?: boolean } = {}): LookNow[] {
  const { w, ada } = field(version);
  if (o.idle) ada.activity = null; else busy(ada);
  if (o.wolf) makeWolf(w, ada.x + o.wolf, ada.y);
  const out: LookNow[] = [];
  for (let i = 0; i < 48; i++, w.tick++) { const l = lookNow(w, ada); if (l) ada.lastPercept.tick = w.tick; out.push(l); }
  return out;
}
const count = (a: LookNow[], k: LookNow) => a.filter((x) => x === k).length;

describe('rules 369: looking on a turn', () => {
  it('looks at people every sixth tick and at places every twelfth, where every third saw everything', () => {
    const now = looks(369), before = looks(368);
    expect([count(now, 'all'), count(now, 'people')]).toEqual([4, 4]);
    expect([count(before, 'all'), count(before, 'people')]).toEqual([16, 0]);
    setLookTurn(false);
    expect(looks(369)).toEqual(before);
  });

  it('watches every third tick while a dangerous animal is about, before it can be seen', () => {
    const near = looks(369, { wolf: 13 }), far = looks(369, { wolf: 20 });
    expect(count(near, 'all') + count(near, 'people')).toBe(16);
    expect(count(far, 'all') + count(far, 'people')).toBe(8);
  });

  it('looks over everything at once when there is nothing in hand, and otherwise as often as before', () => {
    const idle = looks(369, { idle: true });
    expect(idle[0]).toBe('all');
    expect(count(idle, 'all')).toBeLessThanOrEqual(17); // sixteen on every third tick, and the one at once
    expect(count(idle, 'people')).toBe(0);
  });

  it('a wolf that comes within sight is known of as soon as before', () => {
    const when = (version: number): number => {
      const { w, ada } = field(version);
      const wolf = makeWolf(w, ada.x + 12, ada.y);
      busy(ada);
      for (let i = 0; i < 60; i++, w.tick++) {
        wolf.x -= 0.1;
        const l = lookNow(w, ada);
        if (l && Math.abs(wolf.x - ada.x) <= 9) return i;
        if (l) ada.lastPercept.tick = w.tick;
      }
      return -1;
    };
    expect(when(369)).toBeGreaterThan(0);
    expect(when(369)).toBe(when(368));
  });

  it('a look at people leaves places as they were remembered, and a full look brings both up to date', () => {
    const { s, w, ada, bo } = field();
    const fire = building(s, 'fire', 42, 42);
    ada.beliefs = {}; ada.bykind = {};
    perceive(w, ada, false);
    expect(ada.seen.some((x) => x.id === bo.id)).toBe(true);
    expect(ada.beliefs[fire.id]).toBeUndefined();
    perceive(w, ada);
    expect(ada.beliefs[fire.id]?.seen).toBe(w.tick);
  });

  it('nobody in a working world goes more than six ticks without looking about, and a reload carries on the same', () => {
    const { s, w } = field();
    building(s, 'fire', 42, 42);
    const back = deserializeWorld(serializeWorld(w));
    let longest = 0;
    for (let i = 0; i < DAY / 4; i++) {
      stepWorld(w); stepWorld(back);
      for (const p of w.persons) if (p.alive) longest = Math.max(longest, w.tick - p.lastPercept.tick);
    }
    expect(longest).toBeLessThanOrEqual(6);
    expect(serializeWorld(back)).toBe(serializeWorld(w));
  });

  it('has a removal arm', () => expect(parseIntervention('rich-no-look-turn').spec).toBe('rich-no-look-turn'));
});
