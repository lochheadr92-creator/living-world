// Rules 368: ordinary places much like ones still remembered are let go every six hours. Staged checks, not a spontaneous run.
import { afterEach, describe, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { observe, putBelief } from '../src/sim/knowledge';
import { COUNTRY, KEEP_LATEST, KEEP_NEAREST, placeMemoryTick, setPlaceMemory, settlePlaces } from '../src/sim/place_memory';
import { relOf } from '../src/sim/relations';
import type { Belief, BeliefKind, Person } from '../src/sim/types';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, stage } from './helpers/kit';

afterEach(() => setPlaceMemory(true));

const place = (id: number, kind: BeliefKind, x: number, y: number, o: Partial<Belief> = {}): Belief =>
  ({ id, kind, x, y, amount: 4, max: 4, seen: id, src: 'seen', from: 0, learned: id, origin: 1, hops: 0, ...o });

function known(version = 368) {
  const s = stage('place-memory');
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: version };
  const ada = addPerson(s, 'Ada', 20, 20), bo = addPerson(s, 'Bo', 24, 20);
  const w = done(s);
  ada.beliefs = {}; ada.bykind = {};
  return { s, w, ada, bo };
}
const kept = (p: Person, kind: BeliefKind): number[] => (p.bykind[kind] ?? []).slice().sort((a, b) => a - b);

describe('rules 368: what is remembered of ordinary places', () => {
  it('keeps the nearest, the latest learned and one for every part of the country', () => {
    const { w, ada } = known();
    // two hundred trees on a grid over the whole map; the later the number, the later learned
    const all: Belief[] = [];
    for (let i = 0; i < 200; i++) all.push(place(50_000 + i, 'tree', (i % 20) * 4 + 1, Math.floor(i / 20) * 8 + 1));
    for (const b of all) putBelief(ada, b);
    const gone = settlePlaces(w, ada), ids = kept(ada, 'tree');
    const hx = ada.x, hy = ada.y, near = all.slice().sort((a, b) => Math.hypot(a.x - hx, a.y - hy) - Math.hypot(b.x - hx, b.y - hy) || a.id - b.id);
    for (const b of near.slice(0, KEEP_NEAREST)) expect(ids).toContain(b.id);
    for (const b of all.slice(-KEEP_LATEST)) expect(ids).toContain(b.id);
    const part = (b: Belief) => `${Math.floor(b.x / COUNTRY)},${Math.floor(b.y / COUNTRY)}`;
    expect(new Set(ids.map((id) => part(ada.beliefs[id])))).toEqual(new Set(all.map(part)));
    expect(ids.length).toBeLessThanOrEqual(KEEP_NEAREST + KEEP_LATEST + new Set(all.map(part)).size);
    expect(gone).toBe(200 - ids.length);
    // settling twice lets nothing more go
    expect(settlePlaces(w, ada)).toBe(0);
  });

  it('never lets go of their own, a shared building, a friend\'s home or a place they mean to go', () => {
    const { w, ada, bo } = known();
    for (let i = 0; i < 60; i++) {
      putBelief(ada, place(60_000 + i, 'plot', 60 + (i % 10), 60 + Math.floor(i / 10), { hh: 999 }));
      putBelief(ada, place(61_000 + i, 'building', 60 + (i % 10), 60 + Math.floor(i / 10), { btype: 'hut', hh: 999 }));
      putBelief(ada, place(62_000 + i, 'tree', 60 + (i % 10), 60 + Math.floor(i / 10)));
    }
    putBelief(ada, place(70_001, 'plot', 70, 60, { hh: ada.hhId, learned: 1 }));
    putBelief(ada, place(70_002, 'building', 70, 61, { btype: 'smithy', hh: 999, learned: 1 }));
    putBelief(ada, place(70_003, 'building', 70, 62, { btype: 'hut', hh: 998, learned: 1 }));
    putBelief(ada, place(70_004, 'tree', 70, 63, { learned: 1 }));
    putBelief(ada, place(70_005, 'building', 70, 64, { btype: 'cellar', hh: 997, learned: 1 }));
    relOf(ada, bo.id).affinity = 40;
    ada.whereabouts[bo.id] = { x: 70, y: 62, tick: 0, room: { homeId: 70_003, name: 'Bo', hungry: false, thirsty: false, needsCare: false, household: false } };
    ada.activity = { ...(ada.activity ?? {}), kind: 'gather', targetId: 70_004 } as Person['activity'];
    settlePlaces(w, ada);
    for (const id of [70_001, 70_002, 70_003, 70_004]) expect(ada.beliefs[id], String(id)).toBeDefined();
    expect(ada.beliefs[70_005]).toBeUndefined(); // somebody else's cellar is like any other
    expect(kept(ada, 'plot').length).toBeLessThan(20);
  });

  it('does not let felled trees stand for the woods, and leaves short lists, water and dangers alone', () => {
    const { w, ada } = known();
    for (let i = 0; i < 30; i++) putBelief(ada, place(50_000 + i, 'tree', 20 + i / 10, 20, { amount: 0, learned: 10 }));
    for (let i = 0; i < 20; i++) putBelief(ada, place(51_000 + i, 'tree', 70, 70 + i / 10, { learned: 5 }));
    for (let i = 0; i < 10; i++) putBelief(ada, place(52_000 + i, 'rock', 70, 60 + i));
    for (let i = 0; i < 40; i++) { putBelief(ada, place(53_000 + i, 'water', i, 5)); putBelief(ada, place(54_000 + i, 'danger', i, 6)); }
    settlePlaces(w, ada);
    expect(kept(ada, 'tree').filter((id) => id >= 51_000).length).toBe(KEEP_NEAREST);
    expect([kept(ada, 'rock').length, kept(ada, 'water').length, kept(ada, 'danger').length]).toEqual([10, 40, 40]);
  });

  it('happens every six hours on the person\'s own tick, not while exploring, below 368 or with the switch off', () => {
    const run = (version: number, busy = false) => {
      const { w, ada } = known(version);
      for (let i = 0; i < 100; i++) putBelief(ada, place(50_000 + i, 'tree', 30, 30));
      if (busy) ada.activity = { ...(ada.activity ?? {}), kind: 'explore', targetId: 0 } as Person['activity'];
      let times = 0;
      for (w.tick = DAY; w.tick < 2 * DAY; w.tick++) { const n = kept(ada, 'tree').length; placeMemoryTick(w, ada); if (kept(ada, 'tree').length < n) { times++; for (let i = 0; i < 100; i++) putBelief(ada, place(50_000 + i, 'tree', 30, 30)); } }
      return times;
    };
    expect(run(368)).toBe(4);
    expect(run(368, true)).toBe(0);
    expect(run(367)).toBe(0);
    setPlaceMemory(false);
    expect(run(368)).toBe(0);
  });

  it('learns a place again on sight, and a reload carries on the same', () => {
    const { s, w, ada } = known();
    const fire = building(s, 'fire', 22, 20);
    observe(w, ada, fire);
    for (let i = 0; i < 80; i++) putBelief(ada, place(50_000 + i, 'tree', 40, 40, { origin: ada.id }));
    const back = deserializeWorld(serializeWorld(w));
    for (let i = 0; i < DAY / 4 + 10; i++) { stepWorld(w); stepWorld(back); }
    expect(serializeWorld(back)).toBe(serializeWorld(w));
    expect(kept(w.persons.find((p) => p.name === 'Ada')!, 'tree').length).toBeLessThan(20);
  });

  it('has a removal arm', () => expect(parseIntervention('rich-no-place-memory').spec).toBe('rich-no-place-memory'));
});
