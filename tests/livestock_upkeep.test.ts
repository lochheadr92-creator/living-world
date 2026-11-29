// Rules 297 (src/sim/livestock_upkeep.ts): livestock upkeep. Every situation here is STAGED: it checks a rule, it is not an example of
// spontaneous behaviour. The ordinary-world origin is the pen trace at rules 296 (docs/LIVESTOCK_UPKEEP.md): pens used as a pantry, water
// trips without pack room, animal water losing to routine work, feed not stocked ahead, breeding into empty stores, pairs split between
// households, and housed animals drinking in list order. Each check has the rules-296 contrast and its own switch.
import { afterEach, expect, it } from 'vitest';
import { generateOptions } from '../src/sim/decision';
import { demandsOf } from '../src/sim/production';
import { DAY } from '../src/sim/constants';
import { invRoom } from '../src/sim/economy';
import { livestockMaterials, livestockTick, makeFarmAnimal, updateSheep } from '../src/sim/livestock';
import { LIVESTOCK_UPKEEP_PARTS, feedShort, penStoreKept, setLivestockUpkeep, waterTripAmount, waterTripFits } from '../src/sim/livestock_upkeep';
import { setLivestockWater } from '../src/sim/livestock_water';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import type { Animal, BuildingType, FarmSpecies, Items } from '../src/sim/types';
import { parseIntervention } from '../scripts/lab/lab';
import { addPerson, building, done, learn, stage } from './helpers/kit';

afterEach(() => { setLivestockUpkeep(true); setLivestockWater(true); });

interface Cfg {
  pen?: BuildingType; species?: FarmSpecies; housed?: number; tethered?: number; loose?: ('f' | 'm')[]; store?: Items; inv?: Items;
  thirst?: number; hunger?: number; water?: number[]; well?: number; fullPack?: boolean; neighbour?: boolean; dynamics?: 'rich' | 'authored'; tag?: string;
}
/**
 * Ada lives in a hut with grain in it. Her household has a pen (a barn of sheep unless told otherwise) holding `store`, with `housed` animals
 * in it at the trough (fed, each with 2 water or `water[i]`), `tethered` animals of hers outside it, and `loose` animals nobody keeps.
 * Bea, with `neighbour`, is another household beside them who knows the same animals. It is mid-morning of day 3.
 */
function scene(version: number, o: Cfg = {}) {
  const s = stage(`livestock-upkeep-${version}-${o.dynamics ?? 'rich'}-${o.tag ?? ''}`);
  s.w.settings = { ...s.w.settings, dynamics: o.dynamics ?? 'rich', rulesVersion: version };
  const ada = addPerson(s, 'Ada', 40.5, 26.5, { age: 30, hunger: o.hunger ?? 95, thirst: o.thirst ?? 95, energy: 95 });
  const home = building(s, 'hut', 40, 24, ada.hhId, { grain: 4 });
  s.w.households.find((h) => h.id === ada.hhId)!.homeId = home.id;
  const species = o.species ?? 'sheep';
  const pen = building(s, o.pen ?? 'barn', 32, 34, ada.hhId, o.store ?? {});
  const well = o.well === undefined ? null : building(s, 'well', 46, 34, 0, { water: o.well });
  const kept: Animal[] = [];
  for (let i = 0; i < (o.housed ?? 0); i++) {
    const a = makeFarmAnimal(s.w, pen.doorX, pen.doorY, species, i % 2 ? 'm' : 'f');
    Object.assign(a.sheep!, { hhId: ada.hhId, housing: pen.id, food: 40, water: o.water?.[i] ?? 2, tether: { x: pen.doorX, y: pen.doorY, condition: 100 } });
    kept.push(a);
  }
  const tethered: Animal[] = [];
  for (let i = 0; i < (o.tethered ?? 0); i++) {
    const a = makeFarmAnimal(s.w, 44.5, 29.5, species, 'f');
    Object.assign(a.sheep!, { hhId: ada.hhId, food: 40, water: 1.5, tether: { x: a.x, y: a.y, condition: 100 } });
    tethered.push(a);
  }
  const loose = (o.loose ?? []).map((sex) => { const a = makeFarmAnimal(s.w, 45.5, 30.5, species, sex); Object.assign(a.sheep!, { food: 40, water: 1.5 }); return a; });
  const bea = o.neighbour ? addPerson(s, 'Bea', 46.5, 26.5, { age: 30, hunger: 95, thirst: 95, energy: 95 }) : null;
  const beaHome = bea ? building(s, 'hut', 46, 24, bea.hhId, { grain: 4 }) : null;
  if (bea) s.w.households.find((h) => h.id === bea.hhId)!.homeId = beaHome!.id;
  Object.assign(ada.inv, o.inv ?? {});
  if (bea) Object.assign(bea.inv, o.inv ?? {});
  const w = done(s);
  w.tick = 3 * DAY + 900;
  learn(w, ada, home, pen, ...kept, ...tethered, ...loose, ...(well ? [well] : []));
  if (bea) learn(w, bea, beaHome!, ...kept, ...tethered, ...loose, ...(well ? [well] : []));
  if (o.fullPack) while (invRoom(w, ada, 'water') >= 1) ada.inv.stone = (ada.inv.stone ?? 0) + 1;
  return { w, ada, bea, home, pen, kept, tethered, loose, well };
}
type Scene = ReturnType<typeof scene>;
const ctxOf = (x: Scene, p = x.ada) => generateOptions(x.w, p, true, true);
const opts = (x: Scene, p = x.ada) => ctxOf(x, p).options;
const option = (x: Scene, key: string, p = x.ada) => opts(x, p).find((o) => o.key === key);
const asked = (x: Scene, item: 'water' | 'grain') => livestockMaterials(ctxOf(x))[item] ?? 0;
const base = (x: Scene, item: 'water' | 'grain') => demandsOf(ctxOf(x)).find((d) => d.item === item && d.tag === 'animals')?.base;

it('rules 297 is current and supported, with seven parts', () => {
  expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(297);
  expect(SUPPORTED_RULES_VERSIONS).toContain(297);
  expect(LIVESTOCK_UPKEEP_PARTS).toEqual(['pantry', 'pack', 'urgent', 'feed', 'brake', 'pair', 'thirst']);
});

it('pantry: grain wanted for a hungry sheep is collected out of its own barn at 296, not at 297', () => {
  const cfg: Cfg = { housed: 2, store: { hay: 8, grain: 8, water: 4 }, tag: 'p' };
  const hungry = (x: Scene) => { x.ada.beliefs[x.kept[0].id].sheep!.hungry = true; return x; };
  const old = hungry(scene(296, cfg)), now = hungry(scene(297, cfg));
  expect(asked(now, 'grain')).toBeGreaterThan(0);
  expect(option(old, `collect:${old.pen.id}:grain`)).toBeTruthy();
  expect(option(now, `collect:${now.pen.id}:grain`)).toBeUndefined();
  expect(option(now, `collect:${now.home.id}:grain`)).toBeTruthy(); // the grain at home is still hers to take
  setLivestockUpkeep(false, 'pantry');
  expect(option(now, `collect:${now.pen.id}:grain`)).toBeTruthy();
});

it('pantry: water is kept in the barn whatever it is wanted for, and a pen with no animal known for it is a store again', () => {
  const now = scene(297, { housed: 2, store: { hay: 8, grain: 8, water: 2 }, tag: 'q' });
  setLivestockWater(false, 'keep'); // without the rules 292 part, only the pantry part stands between the keeper and the barn's water
  expect(asked(now, 'water')).toBeGreaterThan(0);
  expect(option(now, `collect:${now.pen.id}:water`)).toBeUndefined();
  setLivestockUpkeep(false, 'pantry');
  expect(option(now, `collect:${now.pen.id}:water`)).toBeTruthy();
  setLivestockUpkeep(true, 'pantry');
  const pen = now.ada.beliefs[now.pen.id];
  for (const item of ['water', 'grain', 'hay', 'stock_feed']) expect(penStoreKept(now.w, now.ada, pen, item)).toBe(true);
  expect(penStoreKept(now.w, now.ada, pen, 'wood')).toBe(false);
  expect(penStoreKept(now.w, now.ada, now.ada.beliefs[now.home.id], 'grain')).toBe(false);
  const empty = scene(297, { store: { hay: 8, grain: 8, water: 2 }, tag: 'e' });
  expect(penStoreKept(empty.w, empty.ada, empty.ada.beliefs[empty.pen.id], 'grain')).toBe(false);
  const waiting = scene(297, { tethered: 1, store: { hay: 8, grain: 8, water: 2 }, tag: 'w' });
  expect(penStoreKept(waiting.w, waiting.ada, waiting.ada.beliefs[waiting.pen.id], 'grain')).toBe(true);
});

it('pack: with no room for a unit no water trip is offered at 297; at 296 trips to the shore and the well are', () => {
  const cfg: Cfg = { housed: 2, store: { hay: 8, grain: 8 }, well: 6, fullPack: true, tag: 'k' };
  const trips = (x: Scene) => opts(x).filter((o) => o.kind === 'fetch_water').length;
  const old = scene(296, cfg), now = scene(297, cfg);
  expect(invRoom(now.w, now.ada, 'water')).toBeLessThan(1);
  expect(asked(now, 'water')).toBeGreaterThan(0);
  expect(trips(old)).toBeGreaterThan(0);
  expect(trips(now)).toBe(0);
  setLivestockUpkeep(false, 'pack');
  expect(trips(now)).toBe(trips(old));
});

it('pack: a well trip asks for no more than there is room for', () => {
  const now = scene(297, { housed: 2, store: { hay: 8, grain: 8 }, well: 6, fullPack: true, tag: 'r' });
  now.ada.inv.stone! -= 1; // room for a little water now
  const room = Math.floor(invRoom(now.w, now.ada, 'water'));
  expect(room).toBeGreaterThanOrEqual(1);
  const wells = opts(now).filter((o) => o.kind === 'fetch_water' && o.key!.startsWith('fetch_water:well:'));
  expect(wells.length).toBeGreaterThan(0);
  for (const o of wells) expect(o.make!()!.amount).toBeLessThanOrEqual(room);
  expect(waterTripAmount(now.w, 4, 2.5)).toBe(2);
  expect(waterTripFits(now.w, 0.5)).toBe(false);
  setLivestockUpkeep(false, 'pack');
  expect(waterTripAmount(now.w, 4, 2.5)).toBe(4);
  expect(waterTripFits(now.w, 0.5)).toBe(true);
});

it('pack: with a full pack and no water in hand, the stone nothing of hers asks for is put down at home first', () => {
  const cfg: Cfg = { housed: 2, store: { hay: 8, grain: 8 }, well: 6, fullPack: true, tag: 's' };
  const down = (x: Scene) => option(x, `upkeep_setdown:${x.home.id}`);
  const old = scene(296, cfg), now = scene(297, cfg);
  expect(down(old)).toBeUndefined();
  expect(down(now)!.kind).toBe('deposit');
  expect(down(now)!.cargo).toEqual({ stone: now.ada.inv.stone });
  expect(down(now)!.util).toBeGreaterThan(50);
  expect(down(scene(297, { ...cfg, store: { hay: 8, grain: 8, water: 4 }, tag: 's2' }))).toBeUndefined(); // the barn is not short: nothing is put down
  setLivestockUpkeep(false, 'pack');
  expect(down(now)).toBeUndefined();
});

it('urgent: water for a dry barn is wanted at base 70 and left at 60 at 297; 44 and 40 at 296', () => {
  const cfg: Cfg = { housed: 2, store: { hay: 8, grain: 8 }, inv: { water: 1 }, tag: 'u' };
  const old = scene(296, cfg), now = scene(297, cfg);
  const deposit = (x: Scene) => option(x, `farm_store:${x.pen.id}:water`)!;
  expect(base(old, 'water')).toBe(44);
  expect(base(now, 'water')).toBe(70);
  expect(deposit(old).util).toBe(40);
  expect(deposit(now).util).toBe(60);
  expect(deposit(now).parts).toContainEqual(['our animals are short of water', 20]);
  setLivestockUpkeep(false, 'urgent');
  expect(base(now, 'water')).toBe(44);
  expect(deposit(now).util).toBe(40);
});

it('urgent: the fetch outranks routine work, and a keeper holding water for the dry barn chooses to leave it there', () => {
  const now = scene(297, { housed: 2, store: { hay: 8, grain: 8 }, well: 6, tag: 'v' });
  const fetch = opts(now).filter((o) => o.kind === 'fetch_water').sort((a, b) => b.util - a.util)[0];
  expect(fetch.util).toBeGreaterThan(55); // the best routine work in the pen trace scored 30 to 47, and a good mood adds up to three tenths to work
  now.ada.inv.water = 4;
  const best = opts(now).sort((a, b) => b.util - a.util)[0];
  expect(best.key).toBe(`farm_store:${now.pen.id}:water`);
});

it('urgent: a peckish keeper is still offered the trip for a dry barn at 297; at 296 her work, and the trip with it, waits for a meal', () => {
  const cfg: Cfg = { housed: 2, store: { hay: 8, grain: 8 }, well: 6, hunger: 40, tag: 'j' };
  const trips = (x: Scene) => opts(x).filter((o) => o.kind === 'fetch_water' && o.goal === 'supplies for known sheep care').length;
  const old = scene(296, cfg), now = scene(297, cfg);
  expect(ctxOf(now).drives.hunger).toBeGreaterThan(30);
  expect(ctxOf(now).critical).toBeNull();
  expect(trips(old)).toBe(0);
  expect(trips(now)).toBeGreaterThan(0);
  setLivestockUpkeep(false, 'urgent');
  expect(trips(now)).toBe(0);
});

it('urgent: not with a critical need of her own, and not for a coop that is only below its target', () => {
  const parched = scene(297, { housed: 2, store: { hay: 8, grain: 8 }, thirst: 5, tag: 'c' });
  expect(ctxOf(parched).critical).toBe('thirst');
  expect(base(parched, 'water')).toBe(44);
  const coop: Cfg = { pen: 'chicken_cage', species: 'chicken', housed: 4, tag: 'h' };
  const topUp = scene(297, { ...coop, store: { grain: 8, water: 5 } }); // target 8, four held for four hens, two days of drinking is 2
  expect(asked(topUp, 'water')).toBeGreaterThan(0);
  expect(base(topUp, 'water')).toBe(32);
  const low = scene(297, { ...coop, store: { grain: 8, water: 3 }, tag: 'l' });
  expect(base(low, 'water')).toBe(70);
});

it('feed: a coop of twelve with no grain asks for grain before a hen is hungry at 297, and six units are left a trip', () => {
  const cfg: Cfg = { pen: 'chicken_cage', species: 'chicken', housed: 12, store: { water: 24 }, inv: { grain: 8, bread: 3 }, tag: 'f' };
  const old = scene(296, cfg), now = scene(297, cfg);
  const deposit = (x: Scene) => option(x, `farm_store:${x.pen.id}:grain`)!;
  expect(now.kept.every((a) => a.sheep!.food === 40)).toBe(true);
  expect(asked(old, 'grain')).toBe(0);
  expect(asked(now, 'grain')).toBe(7); // twelve hens eat 3 a day: two days is 6, and one is kept back when it is left
  expect(deposit(old).cargo!.grain).toBe(3);
  expect(deposit(now).cargo!.grain).toBe(6);
  expect(deposit(old).util).toBe(40);
  expect(deposit(now).util).toBe(52); // nothing in the trough: it runs out within the day
  setLivestockUpkeep(false, 'feed');
  expect(asked(now, 'grain')).toBe(0);
  expect(deposit(now).cargo!.grain).toBe(3);
  expect(deposit(now).util).toBe(40);
});

it('feed: the grain is wanted at base 52 while the trough runs out within a day, 32 while it is only under two days, and not at all above', () => {
  const coop: Cfg = { pen: 'chicken_cage', species: 'chicken', housed: 12, tag: 'g' };
  expect(base(scene(297, { ...coop, store: { water: 24 } }), 'grain')).toBe(52);
  const some = scene(297, { ...coop, store: { water: 24, grain: 2, stock_feed: 4 }, tag: 'g2' }); // 2 + 4/2 = 4 units: more than a day (3), under two (6)
  expect(asked(some, 'grain')).toBe(3);
  expect(base(some, 'grain')).toBe(32);
  const plenty = scene(297, { ...coop, store: { water: 24, grain: 6 }, tag: 'g3' });
  expect(asked(plenty, 'grain')).toBe(0);
  plenty.ada.beliefs[plenty.pen.id].seen = plenty.w.tick - DAY; // a day later she expects three of the six eaten
  expect(asked(plenty, 'grain')).toBe(4);
  const barn = scene(297, { housed: 2, store: { water: 4 }, tag: 'g4' }); // two sheep eat 1.6 hay a day
  expect(feedShort(barn.w, barn.ada.beliefs[barn.pen.id], barn.kept.map((a) => barn.ada.beliefs[a.id]), 'hay')).toBeCloseTo(3.2);
  expect(asked(barn, 'grain')).toBe(0); // sheep eat hay: no grain is asked for them
});

/** A hen ready to brood and a rooster at the trough of a coop; the tick is the hen's next breeding check. */
function brood(version: number, store: Items, tag: string) {
  const x = scene(version, { pen: 'chicken_cage', species: 'chicken', housed: 2, store, tag });
  const hen = x.kept[0];
  hen.sheep!.produceWork = DAY;
  while ((x.w.tick + hen.id) % 120 !== 0) x.w.tick++;
  updateSheep(x.w, hen);
  return { ...x, hen };
}
it('brake: a hen does not conceive into a coop whose store cannot carry one more for a day at 297; at 296 she does', () => {
  expect(brood(296, {}, 'b').hen.sheep!.pregnancy).toBeTruthy();
  expect(brood(297, {}, 'b').hen.sheep!.pregnancy).toBeNull();
  expect(brood(297, { grain: 4 }, 'b2').hen.sheep!.pregnancy).toBeNull(); // feed and no water
  expect(brood(297, { water: 4 }, 'b3').hen.sheep!.pregnancy).toBeNull(); // water and no feed
  expect(brood(297, { water: 1, grain: 1 }, 'b4').hen.sheep!.pregnancy).toBeTruthy(); // three birds drink and eat 0.75 a day
  expect(brood(297, { water: 1, stock_feed: 2 }, 'b5').hen.sheep!.pregnancy).toBeTruthy(); // prepared feed counts half a unit each
  setLivestockUpkeep(false, 'brake');
  expect(brood(297, {}, 'b6').hen.sheep!.pregnancy).toBeTruthy();
});

it('thirst: one unit in the trough goes to the hen with the least water at 297; at 296 to the first in the list', () => {
  const cfg: Cfg = { pen: 'chicken_cage', species: 'chicken', housed: 3, store: { water: 1 }, water: [0.9, 0.2, 0.5], tag: 't' };
  const drank = (x: Scene) => { livestockTick(x.w); return x.kept.map((a) => a.sheep!.water > 1); };
  expect(drank(scene(296, cfg))).toEqual([true, false, false]);
  expect(drank(scene(297, cfg))).toEqual([false, true, false]);
  expect(drank(scene(297, { ...cfg, store: { water: 2 }, tag: 't2' }))).toEqual([false, true, true]);
  expect(drank(scene(297, { ...cfg, water: [0.5, 0.9, 0.5], tag: 't3' }))).toEqual([true, false, false]); // a tie goes to the lower id
  setLivestockUpkeep(false, 'thirst');
  expect(drank(scene(297, { ...cfg, tag: 't4' }))).toEqual([true, false, false]);
});

it('pair: the household keeping the ewe is pulled 14 more toward the loose ram, and a neighbour who knows it 30 less', () => {
  const cfg: Cfg = { tethered: 1, loose: ['m'], inv: { wood: 2, fibre: 1, grain: 3, water: 1 }, neighbour: true, tag: 'm' };
  const old = scene(296, cfg), now = scene(297, cfg);
  const take = (x: Scene, p = x.ada) => option(x, `sheep:acquire:${x.loose[0].id}`, p)!;
  expect(take(now).util).toBeCloseTo(take(old).util + 14);
  expect(take(now).parts).toContainEqual(['completes a breeding pair', 16]);
  expect(take(now).parts).toContainEqual(['first call on the mate of the one we keep', 14]);
  expect(take(now, now.bea!).util).toBeCloseTo(take(old, old.bea!).util - 30);
  expect(take(now, now.bea!).parts).toContainEqual(['left for the household that keeps its mate', -30]);
  expect(take(now).util).toBeGreaterThan(take(now, now.bea!).util + 40);
  setLivestockUpkeep(false, 'pair');
  expect(take(now).util).toBeCloseTo(take(old).util);
  expect(take(now, now.bea!).util).toBeCloseTo(take(old, old.bea!).util);
});

it('pair: a neighbour is not held back from an animal nobody keeps the mate of, nor from one the keeping household already has', () => {
  const free = scene(297, { loose: ['m'], inv: { wood: 2, fibre: 1, grain: 3, water: 1 }, neighbour: true, tag: 'n' });
  expect(option(free, `sheep:acquire:${free.loose[0].id}`, free.bea!)!.parts.some((p) => p[0] === 'left for the household that keeps its mate')).toBe(false);
  const second = scene(297, { tethered: 1, loose: ['f'], inv: { wood: 2, fibre: 1, grain: 3, water: 1 }, neighbour: true, tag: 'n2' }); // Ada keeps a ewe; the loose one is a ewe too
  expect(option(second, `sheep:acquire:${second.loose[0].id}`, second.bea!)!.parts.some((p) => p[0] === 'left for the household that keeps its mate')).toBe(false);
});

it('pair: her tethered ewe is led into a barn holding a day of hay and water at 297, at 50; at 296 the barn must hold two portions', () => {
  const cfg: Cfg = { tethered: 1, store: { hay: 1, water: 1 }, tag: 'i' };
  const lead = (x: Scene) => option(x, `sheep:house:${x.tethered[0].id}`);
  const old = scene(296, cfg), now = scene(297, cfg);
  expect(lead(old)).toBeUndefined();
  expect(lead(now)!.parts[0]).toEqual(['known sheep care', 50]);
  expect(lead(scene(297, { ...cfg, store: { hay: 1 }, tag: 'i2' }))).toBeUndefined(); // no water in the barn: she stays on her tether
  expect(lead(scene(296, { ...cfg, store: { hay: 2, water: 2 }, tag: 'i3' }))!.parts[0]).toEqual(['known sheep care', 42]);
  setLivestockUpkeep(false, 'pair');
  expect(lead(now)).toBeUndefined();
});

it('with every part off, and in an authored world, 297 offers what 296 does', () => {
  const keys = (x: Scene, p = x.ada) => opts(x, p).map((o) => `${o.key}:${o.util.toFixed(3)}:${JSON.stringify(o.cargo ?? {})}`).sort();
  const cfgs: Cfg[] = [
    { housed: 2, tethered: 1, loose: ['m'], store: { hay: 1, water: 1 }, inv: { water: 2, grain: 4, wood: 2, fibre: 1 }, well: 6, neighbour: true, tag: 'x' },
    { pen: 'chicken_cage', species: 'chicken', housed: 12, store: { grain: 2 }, inv: { grain: 8, bread: 3 }, well: 6, fullPack: true, tag: 'x2' },
  ];
  for (const cfg of cfgs) {
    const old = scene(296, cfg);
    setLivestockUpkeep(false);
    const off = scene(297, cfg);
    expect(keys(off)).toEqual(keys(old));
    if (off.bea) expect(keys(off, off.bea)).toEqual(keys(old, old.bea!));
    setLivestockUpkeep(true);
    expect(keys(scene(297, cfg))).not.toEqual(keys(old));
    expect(keys(scene(297, { ...cfg, dynamics: 'authored' }))).toEqual(keys(scene(296, { ...cfg, dynamics: 'authored' })));
  }
});

it('with every part off the animals of 297 live as at 296: the same breeding and the same drinking order', () => {
  setLivestockUpkeep(false);
  expect(brood(297, {}, 'z').hen.sheep!.pregnancy).toBeTruthy();
  const x = scene(297, { pen: 'chicken_cage', species: 'chicken', housed: 3, store: { water: 1 }, water: [0.9, 0.2, 0.5], tag: 'z2' });
  livestockTick(x.w);
  expect(x.kept.map((a) => a.sheep!.water > 1)).toEqual([true, false, false]);
});

it('the lab arms remove every part or one', () => {
  for (const arm of ['rich-no-livestock-upkeep', ...LIVESTOCK_UPKEEP_PARTS.map((p) => `rich-no-livestock-upkeep-${p}`)]) {
    const iv = parseIntervention(arm);
    expect(iv.spec).toBe(arm);
    iv.install!()();
  }
});
