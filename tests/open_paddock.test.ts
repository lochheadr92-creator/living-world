// Rules 300 (src/sim/open_paddock.ts): the open paddock. Every situation here is STAGED: it checks a rule, it is not an example of
// spontaneous behaviour. The origin is the owner watching the app on 1 December 2026: housed animals stood in a heap outside the fence.
// Each check has the rules-299 contrast (run here as 298, the last version before it in this build). The effect in ordinary worlds is
// not measured.
import { afterEach, expect, it } from 'vitest';
import { DAY } from '../src/sim/constants';
import { makeFarmAnimal, updateSheep } from '../src/sim/livestock';
import { PEN_DWELL, PEN_PATH_COST, atPen, insidePen, penSpot, setOpenPaddock } from '../src/sim/open_paddock';
import { findPath, tileCost } from '../src/sim/pathfinding';
import { isWalkable } from '../src/sim/registry';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import type { Animal } from '../src/sim/types';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { addPerson, building, done, stage } from './helpers/kit';

afterEach(() => setOpenPaddock(true));

/** Ada's household has a hut and one livestock building of `kind` with feed and water in it; `n` sheep are housed there and start at the gate. */
function scene(version: number, kind: 'paddock' | 'barn' = 'paddock', n = 2, tag = '') {
  const s = stage(`open-paddock-${version}-${kind}-${tag}`);
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: version };
  const ada = addPerson(s, 'Ada', 40.5, 26.5, { age: 30, hunger: 95, thirst: 95, energy: 95 });
  const home = building(s, 'hut', 40, 24, ada.hhId);
  s.w.households.find((h) => h.id === ada.hhId)!.homeId = home.id;
  const pen = building(s, kind, 32, 34, ada.hhId, { hay: 20, water: 20 });
  const herd: Animal[] = [];
  for (let i = 0; i < n; i++) {
    const a = makeFarmAnimal(s.w, pen.doorX + .5, pen.doorY + .5, 'sheep', i % 2 ? 'm' : 'f');
    Object.assign(a.sheep!, { hhId: ada.hhId, housing: pen.id, food: 40, water: 2, tether: { x: a.x, y: a.y, condition: 100 } });
    herd.push(a);
  }
  const w = done(s);
  w.tick = 20 * DAY;
  return { w, ada, pen, herd };
}
const run = (c: ReturnType<typeof scene>, ticks: number, each?: () => void) => {
  for (let i = 0; i < ticks; i++) { c.w.tick++; for (const a of c.herd) { a.px = a.x; a.py = a.y; updateSheep(c.w, a); } each?.(); }
};
const tilesOf = (c: ReturnType<typeof scene>) => {
  const out: number[] = [];
  for (let y = c.pen.y; y < c.pen.y + c.pen.h; y++) for (let x = c.pen.x; x < c.pen.x + c.pen.w; x++) out.push(y * c.w.W + x);
  return out;
};

it('rules 300 is current and supported', () => {
  expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(300);
  expect(SUPPORTED_RULES_VERSIONS).toContain(300);
});

it('the ground of a paddock is open at 300 and solid before; a barn is solid at both', () => {
  const old = scene(298), now = scene(300), barn = scene(300, 'barn');
  for (const i of tilesOf(old)) { expect(old.w.solid[i]).toBe(1); expect(tileCost(old.w, i)).toBe(0); }
  for (const i of tilesOf(now)) {
    expect(now.w.solid[i]).toBe(0);
    expect(now.w.occ[i]).toBe(now.pen.id); // still the paddock's ground: nothing else is put there
    expect(tileCost(now.w, i)).toBeCloseTo(PEN_PATH_COST, 6);
  }
  for (const i of tilesOf(barn)) expect(barn.w.solid[i]).toBe(1);
  expect(isWalkable(now.w, now.pen.x + 1, now.pen.y + 1)).toBe(true);
});

it('a walk past a paddock goes round it, and a walk into it gets there', () => {
  const c = scene(300);
  const inPen = (path: number[]) => { let n = 0; for (let i = 0; i < path.length; i += 2) if (insidePen(c.pen, path[i], path[i + 1])) n++; return n; };
  const across = findPath(c.w, c.pen.x - 2, c.pen.y + 1, c.pen.x + c.pen.w + 1, c.pen.y + 1, {})!;
  expect(across).not.toBeNull();
  expect(inPen(across)).toBe(0);
  const into = findPath(c.w, c.pen.x - 2, c.pen.y + 1, c.pen.x + 1, c.pen.y + 1, {})!;
  expect(into).not.toBeNull();
  expect(insidePen(c.pen, into[into.length - 2], into[into.length - 1])).toBe(true);
});

it('housed sheep walk in from the gate, stay inside and keep moving about; at 298 they stay within a tile and a half of the door', () => {
  const old = scene(298), now = scene(300);
  run(old, 600); run(now, 600);
  for (const a of old.herd) { expect(insidePen(old.pen, a.x, a.y)).toBe(false); expect(Math.hypot(a.x - old.pen.doorX, a.y - old.pen.doorY)).toBeLessThanOrEqual(1.5); }
  for (const a of now.herd) expect(insidePen(now.pen, a.x, a.y)).toBe(true);
  const seen = now.herd.map(() => new Set<string>());
  run(now, 6 * PEN_DWELL, () => now.herd.forEach((a, i) => { expect(insidePen(now.pen, a.x, a.y)).toBe(true); seen[i].add(`${Math.floor(a.x * 2)},${Math.floor(a.y * 2)}`); }));
  for (const cells of seen) expect(cells.size).toBeGreaterThanOrEqual(4); // more than one spot of the paddock
  expect(Math.hypot(now.herd[0].x - now.herd[1].x, now.herd[0].y - now.herd[1].y)).toBeGreaterThan(0.01); // not in one heap
});

it('a spot in the paddock is inside it, the same for the same animal and tick, and takes no random draw', () => {
  const c = scene(300);
  const before = JSON.stringify(c.w.rng);
  const a = c.herd[0], one = penSpot(c.w, a, c.pen), two = penSpot(c.w, a, c.pen);
  expect(one).toEqual(two);
  expect(insidePen(c.pen, one.x, one.y)).toBe(true);
  run(c, 500);
  expect(JSON.stringify(c.w.rng)).toBe(before);
});

it('inside the fence is at home: a hungry, thirsty sheep in the far corner eats and drinks from the store at 300', () => {
  const c = scene(300, 'paddock', 1);
  const a = c.herd[0];
  a.x = c.pen.x + 2.5; a.y = c.pen.y + .5; // the corner furthest from the door
  expect(Math.hypot(a.x - c.pen.doorX, a.y - c.pen.doorY)).toBeGreaterThan(1.5);
  expect(atPen(c.w, a, c.pen)).toBe(true);
  a.sheep!.food = 10; a.sheep!.water = .5;
  const hay = c.pen.store.items.hay!, water = c.pen.store.items.water!;
  run(c, 1);
  expect(c.pen.store.items.hay).toBe(hay - 1);
  expect(c.pen.store.items.water).toBe(water - 1);
  expect(a.sheep!.food).toBeGreaterThan(10);
});

it('a barn at 300 is as before: its sheep stay at the door', () => {
  const c = scene(300, 'barn');
  run(c, 600);
  for (const a of c.herd) { expect(insidePen(c.pen, a.x, a.y)).toBe(false); expect(Math.hypot(a.x - c.pen.doorX, a.y - c.pen.doorY)).toBeLessThanOrEqual(1.5); }
});

it('the switch holds the animals at the gate again and is a lab arm; the ground stays open', () => {
  const arm = parseIntervention('rich-no-open-paddock');
  const c = scene(300, 'paddock', 2, 'arm');
  const restore = arm.install!();
  run(c, 600);
  for (const a of c.herd) { expect(insidePen(c.pen, a.x, a.y)).toBe(false); expect(Math.hypot(a.x - c.pen.doorX, a.y - c.pen.doorY)).toBeLessThanOrEqual(1.5); }
  expect(c.w.solid[tilesOf(c)[0]]).toBe(0);
  restore!();
  run(c, 600);
  for (const a of c.herd) expect(insidePen(c.pen, a.x, a.y)).toBe(true);
});

it('a world with animals standing inside the fence of an open paddock saves and loads (the tether stays at the door; a load check holds an animal within two tiles of it)', () => {
  const c = scene(CURRENT_RULES_VERSION, 'paddock', 4, 'save');
  // no breeding here: this checks where the animals stand, and a staged pregnancy is not what is being saved
  for (const x of c.herd) x.sheep!.breedAfter = 20 * DAY + 100000;
  run(c, 1200);
  const far = c.herd.filter((a) => insidePen(c.pen, a.x, a.y) && Math.hypot(a.x - c.pen.doorX, a.y - c.pen.doorY) > 2.0000001);
  expect(far.length).toBeGreaterThan(0);
  const raw = serializeWorld(c.w);
  const copy = deserializeWorld(raw);
  expect(serializeWorld(copy)).toBe(raw);
  // a barn is as before: its animals stay within two tiles of the tether, so the same check holds for them
  const b = scene(CURRENT_RULES_VERSION, 'barn', 4, 'save-barn');
  for (const x of b.herd) x.sheep!.breedAfter = 20 * DAY + 100000;
  run(b, 600);
  expect(serializeWorld(deserializeWorld(serializeWorld(b.w)))).toBe(serializeWorld(b.w));
});

it('a world loaded from a save costs a path across a paddock as the world it was saved from does (the cost is derived from the buildings, never saved)', () => {
  const c = scene(CURRENT_RULES_VERSION, 'paddock', 1, 'cost');
  const inside = (c.pen.y + 1) * c.w.W + (c.pen.x + 1);
  const outside = (c.pen.y - 3) * c.w.W + (c.pen.x + 1);
  const copy = deserializeWorld(serializeWorld(c.w));
  expect(tileCost(c.w, inside)).toBeGreaterThan(tileCost(c.w, outside) * (PEN_PATH_COST - 1));
  expect(tileCost(copy, inside)).toBe(tileCost(c.w, inside));
  expect(tileCost(copy, outside)).toBe(tileCost(c.w, outside));
});
