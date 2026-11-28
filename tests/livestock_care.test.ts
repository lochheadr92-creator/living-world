// Rules 293 (src/sim/livestock_care.ts): livestock care. Every situation here is STAGED: it checks a rule, it is not an example of
// spontaneous behaviour. The ordinary-world origin is the trace of three fresh 60-day worlds at rules 292 in which nearly every kept
// animal still died of neglect (docs/LIVESTOCK_CARE.md). Each check has the rules-292 contrast. The effect in ordinary worlds is not measured.
import { afterEach, expect, it } from 'vitest';
import { DAY } from '../src/sim/constants';
import { FARM_SPECIES } from '../src/sim/farm_species';
import { makeFarmAnimal, updateSheep } from '../src/sim/livestock';
import { HEAL_PER_TICK, LIVESTOCK_CARE_PARTS, ROAM_EVERY, ROAM_RADIUS, setLivestockCare } from '../src/sim/livestock_care';
import { isWalkable, isWaterAccess } from '../src/sim/registry';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import { makeSource } from '../src/sim/sources';
import { shoreWater } from '../src/sim/water_access';
import { localAnimalPath } from '../src/sim/wildlife';
import type { Animal, World } from '../src/sim/types';
import { parseIntervention } from '../scripts/lab/lab';
import { addPerson, building, done, stage } from './helpers/kit';

afterEach(() => setLivestockCare(true));

/** Ada's household has a hut and a barn with an empty store. `housed` sheep live in the barn, `tethered` sheep are tethered without housing, `wild` sheep belong to nobody. */
function scene(version: number, o: { housed?: number; tethered?: number; wild?: number; dynamics?: 'rich' | 'authored'; tag?: string } = {}) {
  const s = stage(`livestock-care-${version}-${o.dynamics ?? 'rich'}-${o.tag ?? ''}`);
  s.w.settings = { ...s.w.settings, dynamics: o.dynamics ?? 'rich', rulesVersion: version };
  const ada = addPerson(s, 'Ada', 40.5, 26.5, { age: 30, hunger: 95, thirst: 95, energy: 95 });
  const home = building(s, 'hut', 40, 24, ada.hhId);
  s.w.households.find((h) => h.id === ada.hhId)!.homeId = home.id;
  const barn = building(s, 'barn', 32, 34, ada.hhId, {});
  const housed: Animal[] = [], tethered: Animal[] = [], wild: Animal[] = [];
  for (let i = 0; i < (o.housed ?? 0); i++) {
    const a = makeFarmAnimal(s.w, barn.doorX + .5, barn.doorY + .5, 'sheep', i % 2 ? 'm' : 'f');
    Object.assign(a.sheep!, { hhId: ada.hhId, housing: barn.id, food: 40, water: 2, tether: { x: a.x, y: a.y, condition: 100 } });
    housed.push(a);
  }
  for (let i = 0; i < (o.tethered ?? 0); i++) {
    const a = makeFarmAnimal(s.w, 44.5, 29.5, 'sheep', i % 2 ? 'm' : 'f');
    Object.assign(a.sheep!, { hhId: ada.hhId, food: 40, water: 1.5, tether: { x: a.x, y: a.y, condition: 100 } });
    tethered.push(a);
  }
  for (let i = 0; i < (o.wild ?? 0); i++) {
    const a = makeFarmAnimal(s.w, 44.5, 29.5, 'sheep', i % 2 ? 'm' : 'f');
    Object.assign(a.sheep!, { food: 40, water: 2 });
    wild.push(a);
  }
  const w = done(s);
  w.tick = 20 * DAY;
  return { w, ada, barn, housed, tethered, wild };
}
const state = (a: Animal) => JSON.stringify({ x: a.x, y: a.y, health: a.health, sheep: a.sheep });

it('rules 293 is current and supported, with four parts', () => {
  expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(293);
  expect(SUPPORTED_RULES_VERSIONS).toContain(293);
  expect(LIVESTOCK_CARE_PARTS).toEqual(['heal', 'young', 'keeper', 'roam']);
});

it('heal: a fed and watered sheep regains 0.01 health a tick at 293, up to 100; at 292 it never does', () => {
  const old = scene(292, { wild: 1, tag: 'h' }), now = scene(293, { wild: 1, tag: 'h' });
  old.wild[0].health = now.wild[0].health = 50;
  updateSheep(old.w, old.wild[0]); updateSheep(now.w, now.wild[0]);
  expect(old.wild[0].health).toBe(50);
  expect(now.wild[0].health).toBeCloseTo(50 + HEAL_PER_TICK, 10);
  now.wild[0].health = 99.995;
  updateSheep(now.w, now.wild[0]);
  expect(now.wild[0].health).toBe(100);
  setLivestockCare(false, 'heal');
  now.wild[0].health = 50;
  updateSheep(now.w, now.wild[0]);
  expect(now.wild[0].health).toBe(50);
});

it('heal: a sheep without water still loses 0.025 a tick at 293, and dies of it', () => {
  const now = scene(293, { tethered: 1, tag: 'n' }), a = now.tethered[0];
  a.sheep!.water = 0; a.health = 50;
  updateSheep(now.w, a);
  expect(a.health).toBeCloseTo(49.975, 10);
  a.health = 0.02;
  updateSheep(now.w, a);
  expect(now.w.animals.includes(a)).toBe(false);
});

/** the housed ewe gives birth on the next update: her pregnancy is one tick of fed work short of term */
function atTerm(x: ReturnType<typeof scene>) {
  const ewe = x.housed[0], g = FARM_SPECIES.sheep.gestation;
  ewe.sheep!.pregnancy = { father: x.housed[1].id, started: x.w.tick - g, work: g - 1 };
  const before = new Set(x.w.animals);
  updateSheep(x.w, ewe);
  return { w: x.w, ewe, young: x.w.animals.filter((a) => !before.has(a)) };
}

it('young: lambs take half a portion of food and half a unit of water from the ewe at 293; at 292 they start with nothing', () => {
  const old = atTerm(scene(292, { housed: 2, tag: 'y' })), now = atTerm(scene(293, { housed: 2, tag: 'y' }));
  expect(old.young.length).toBe(2);
  expect(now.young.length).toBe(2);
  expect(old.young.map((a) => [a.sheep!.food, a.sheep!.water])).toEqual([[0, 0], [0, 0]]);
  expect(now.young[0].sheep!.food).toBe(11);
  expect(now.young[0].sheep!.water).toBe(0.5);
  expect(now.young[1].sheep!.food).toBe(11);
  expect(now.young[1].sheep!.water).toBeGreaterThan(0.3);
  // nothing is made: ewe and lambs together hold what the ewe alone holds at 292
  const total = (r: typeof now, k: 'food' | 'water') => r.ewe.sheep![k] + r.young.reduce((n, a) => n + a.sheep![k], 0);
  expect(total(now, 'food')).toBeCloseTo(total(old, 'food'), 9);
  expect(total(now, 'water')).toBeCloseTo(total(old, 'water'), 9);
  expect(now.w.ledger.created).toEqual(old.w.ledger.created);
  setLivestockCare(false, 'young');
  const off = atTerm(scene(293, { housed: 2, tag: 'z' }));
  expect(off.young.map((a) => [a.sheep!.food, a.sheep!.water])).toEqual([[0, 0], [0, 0]]);
});

it('keeper: sheep in a barn that has fallen go loose at once at 293; at 292 they stay tethered to the household', () => {
  const old = scene(292, { housed: 2, tag: 'k' }), now = scene(293, { housed: 2, tag: 'k' });
  old.barn.condition = now.barn.condition = 0;
  now.housed[0].sheep!.pregnancy = { father: now.housed[1].id, started: now.w.tick - 10, work: 10 };
  updateSheep(old.w, old.housed[0]); updateSheep(now.w, now.housed[0]);
  expect(old.housed[0].sheep).toMatchObject({ hhId: old.ada.hhId });
  expect(old.housed[0].sheep!.tether).not.toBeNull();
  expect(old.housed[0].sheep!.housing).toBeUndefined();
  expect(now.housed[0].sheep).toMatchObject({ hhId: 0, tether: null, pregnancy: null });
  expect(now.housed[0].sheep!.housing).toBeUndefined();
  setLivestockCare(false, 'keeper');
  updateSheep(now.w, now.housed[1]);
  expect(now.housed[1].sheep!.hhId).toBe(now.ada.hhId);
  expect(now.housed[1].sheep!.tether).not.toBeNull();
});

it('keeper: a tethered sheep whose household is gone goes loose at 293, not at 292; one whose household lives stays kept', () => {
  const old = scene(292, { tethered: 1, tag: 'g' }), now = scene(293, { tethered: 2, tag: 'g' });
  old.tethered[0].sheep!.hhId = now.tethered[0].sheep!.hhId = 987654;
  updateSheep(old.w, old.tethered[0]); updateSheep(now.w, now.tethered[0]); updateSheep(now.w, now.tethered[1]);
  expect(old.tethered[0].sheep!.hhId).toBe(987654);
  expect(now.tethered[0].sheep).toMatchObject({ hhId: 0, tether: null });
  expect(now.tethered[1].sheep!.hhId).toBe(now.ada.hhId);
  expect(now.tethered[1].sheep!.tether).not.toBeNull();
});

/** a loose, hungry sheep with feed `far` tiles east of it and none nearer; returns how far it walked in 40 ticks */
function walkedToFeed(x: ReturnType<typeof scene>, far: number): number {
  const a = x.wild[0];
  for (const src of x.w.sources) if (Math.hypot(src.x + .5 - a.x, src.y + .5 - a.y) <= ROAM_RADIUS + 2) src.amount = 0;
  const feed = makeSource(x.w, 'berry_bush', Math.floor(a.x) + far, Math.floor(a.y), 3);
  expect(feed.amount - feed.reserved).toBeGreaterThanOrEqual(1);
  a.sheep!.food = 5;
  const x0 = a.x, y0 = a.y;
  for (let i = 0; i < 40; i++) { updateSheep(x.w, a); x.w.tick++; }
  return Math.hypot(a.x - x0, a.y - y0);
}

it('roam: a loose hungry sheep heads for feed twelve tiles off at 293; at 292, and tethered, it does not', () => {
  expect(walkedToFeed(scene(292, { wild: 1, tag: 'r' }), 12)).toBe(0);
  expect(walkedToFeed(scene(293, { wild: 1, tag: 'r' }), 12)).toBeGreaterThan(1);
  const tied = scene(293, { wild: 1, tag: 't' });
  Object.assign(tied.wild[0].sheep!, { hhId: tied.ada.hhId, tether: { x: tied.wild[0].x, y: tied.wild[0].y, condition: 100 } });
  expect(walkedToFeed(tied, 12)).toBe(0);
  setLivestockCare(false, 'roam');
  expect(walkedToFeed(scene(293, { wild: 1, tag: 'o' }), 12)).toBe(0);
});

/** a walkable spot with drinkable shore between 10 and 18 tiles off, reachable, and none within 8 */
function drySpot(w: World): { x: number; y: number } | undefined {
  const bank = (x: number, y: number) => isWaterAccess(w, x, y) && (shoreWater(w, x + .5, y + .5)?.body.amount ?? 0) >= 1;
  const banks: [number, number][] = [];
  for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) if (bank(x, y)) banks.push([x, y]);
  for (let y = 2; y < w.H - 2; y++) for (let x = 2; x < w.W - 2; x++) {
    if (!isWalkable(w, x, y)) continue;
    const d = banks.map(([bx, by]) => Math.hypot(bx - x, by - y)).sort((a, b) => a - b)[0];
    if (d === undefined || d < 10 || d > 18) continue;
    const [bx, by] = banks.find(([bx, by]) => Math.hypot(bx - x, by - y) === d)!;
    if (localAnimalPath(w, x + .5, y + .5, bx + .5, by + .5) !== null) return { x: x + .5, y: y + .5 };
  }
}

it('roam: a loose thirsty sheep with no shore within eight tiles finds one further off and walks to it at 293, not at 292', () => {
  const run = (version: number, tag: string) => {
    const x = scene(version, { wild: 1, tag }), a = x.wild[0], spot = drySpot(x.w);
    expect(spot).toBeDefined();
    a.x = a.px = spot!.x; a.y = a.py = spot!.y;
    a.sheep!.water = 0.5;
    for (let i = 0; i < ROAM_EVERY + 40; i++) { updateSheep(x.w, a); x.w.tick++; }
    return { memory: a.sheep!.waterMemory, moved: Math.hypot(a.x - spot!.x, a.y - spot!.y) };
  };
  expect(run(292, 'w')).toEqual({ memory: null, moved: 0 });
  const now = run(293, 'w');
  expect(now.memory).not.toBeNull();
  expect(now.moved).toBeGreaterThan(0.5);
  setLivestockCare(false, 'roam');
  expect(run(293, 'v')).toEqual({ memory: null, moved: 0 });
});

it('with every part off, and in an authored world, 293 leaves the animals as 292 does', () => {
  const run = (version: number, dynamics: 'rich' | 'authored', tag: string) => {
    const x = scene(version, { housed: 2, tethered: 1, wild: 1, dynamics, tag });
    x.barn.condition = 0;
    x.wild[0].health = 40; x.wild[0].sheep!.food = 5;
    x.tethered[0].sheep!.water = 0;
    const all = [...x.housed, ...x.tethered, ...x.wild];
    for (let i = 0; i < 150; i++) { for (const a of all) updateSheep(x.w, a); x.w.tick++; }
    return all.map(state);
  };
  const old = run(292, 'rich', 'x');
  expect(run(293, 'rich', 'x')).not.toEqual(old);
  setLivestockCare(false);
  expect(run(293, 'rich', 'x')).toEqual(old);
  setLivestockCare(true);
  expect(run(293, 'authored', 'a')).toEqual(run(292, 'authored', 'a'));
});

it('the lab arms remove every part or one', () => {
  for (const arm of ['rich-no-livestock-care', ...LIVESTOCK_CARE_PARTS.map((p) => `rich-no-livestock-care-${p}`)]) {
    const iv = parseIntervention(arm);
    expect(iv.spec).toBe(arm);
    iv.install!()();
  }
});
