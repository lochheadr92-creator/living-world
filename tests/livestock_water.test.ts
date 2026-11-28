// Rules 292 (src/sim/livestock_water.ts): livestock water. Every situation here is STAGED: it checks a rule, it is not an example of
// spontaneous behaviour. The ordinary-world origin is a trace of three fresh 60-day worlds at rules 290 in which 33 of 39 farm-animal deaths
// were thirst with food left, all of them household animals (docs/LIVESTOCK_WATER.md). Each check has the rules-291 contrast.
import { afterEach, expect, it } from 'vitest';
import { generateOptions } from '../src/sim/decision';
import { demandsOf } from '../src/sim/production';
import { DAY } from '../src/sim/constants';
import { livestockMaterials, makeFarmAnimal } from '../src/sim/livestock';
import { LIVESTOCK_WATER_PARTS, setLivestockWater } from '../src/sim/livestock_water';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import type { Animal, Items } from '../src/sim/types';
import { parseIntervention } from '../scripts/lab/lab';
import { addPerson, building, done, learn, stage } from './helpers/kit';

afterEach(() => setLivestockWater(true));

/**
 * Ada lives in a hut. `housed` sheep live in her household's barn (store `store`), each with 2 water: none is thirsty. `tethered` sheep are
 * tethered to her household without housing, last seen `seenAgo` ticks before now. She carries `water`, and has thirst `thirst`.
 */
function scene(version: number, o: { housed?: number; tethered?: number; store?: Items; water?: number; thirst?: number; seenAgo?: number; dynamics?: 'rich' | 'authored'; tag?: string } = {}) {
  const s = stage(`livestock-water-${version}-${o.dynamics ?? 'rich'}-${o.tag ?? ''}`);
  s.w.settings = { ...s.w.settings, dynamics: o.dynamics ?? 'rich', rulesVersion: version };
  const ada = addPerson(s, 'Ada', 40.5, 26.5, { age: 30, hunger: 95, thirst: o.thirst ?? 95, energy: 95 });
  const home = building(s, 'hut', 40, 24, ada.hhId);
  s.w.households.find((h) => h.id === ada.hhId)!.homeId = home.id;
  const barn = building(s, 'barn', 32, 34, ada.hhId, o.store ?? { hay: 8, grain: 8 });
  const kept: Animal[] = [];
  for (let i = 0; i < (o.housed ?? 0); i++) {
    const a = makeFarmAnimal(s.w, barn.doorX + .5, barn.doorY + .5, 'sheep', i % 2 ? 'm' : 'f');
    Object.assign(a.sheep!, { hhId: ada.hhId, housing: barn.id, food: 40, water: 2, tether: { x: a.x, y: a.y, condition: 100 } });
    kept.push(a);
  }
  const tethered: Animal[] = [];
  for (let i = 0; i < (o.tethered ?? 0); i++) {
    const a = makeFarmAnimal(s.w, 44.5, 29.5, 'sheep', i % 2 ? 'm' : 'f');
    Object.assign(a.sheep!, { hhId: ada.hhId, food: 40, water: 1.5, tether: { x: a.x, y: a.y, condition: 100 } });
    tethered.push(a);
  }
  if (o.water) ada.inv.water = o.water;
  const w = done(s);
  w.tick = 3 * DAY;
  learn(w, ada, home, barn, ...kept, ...tethered);
  for (const a of tethered) ada.beliefs[a.id].seen = w.tick - (o.seenAgo ?? 0);
  return { w, ada, barn, kept, tethered };
}
const opts = (w: ReturnType<typeof scene>['w'], p: ReturnType<typeof scene>['ada']) => generateOptions(w, p, true, true).options;
/** water the keeper asks for to care for the household's animals (livestock.ts livestockMaterials, a demand of production.ts) */
const waterAsked = (x: ReturnType<typeof scene>) => livestockMaterials(generateOptions(x.w, x.ada, true, true)).water ?? 0;
const waterDeposit = (x: ReturnType<typeof scene>) => opts(x.w, x.ada).find((o) => o.key === `farm_store:${x.barn.id}:water`)?.cargo?.water ?? 0;
const watersTethered = (x: ReturnType<typeof scene>) => opts(x.w, x.ada).filter((o) => x.tethered.some((a) => o.key === `sheep:water:${a.id}`)).length;

it('rules 292 is current and supported, with seven parts', () => {
  expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(292);
  expect(SUPPORTED_RULES_VERSIONS).toContain(292);
  expect(LIVESTOCK_WATER_PARTS).toEqual(['ahead', 'drunk', 'urgent', 'keep', 'own', 'full', 'tether']);
});

it('ahead: a barn with housed sheep and no water asks for water before any sheep is thirsty at 292, not at 291', () => {
  const old = scene(291, { housed: 2, tag: 'a' }), now = scene(292, { housed: 2, tag: 'a' });
  expect(now.kept.every((a) => a.sheep!.water === 2)).toBe(true);
  expect(waterAsked(old)).toBe(0);
  expect(waterAsked(now)).toBeGreaterThan(0);
  setLivestockWater(false, 'ahead');
  expect(waterAsked(now)).toBe(0);
});

it('ahead: a barn already holding its water target asks for none', () => {
  const now = scene(292, { housed: 2, store: { hay: 8, grain: 8, water: 4 }, tag: 'f' });
  expect(waterAsked(now)).toBe(0);
});

it('drunk: a barn seen full two days ago is expected to have been drunk down, and is restocked at 292', () => {
  const now = scene(292, { housed: 2, store: { hay: 8, grain: 8, water: 4 }, water: 4, tag: 'u' });
  expect(waterAsked(now)).toBe(0);
  expect(waterDeposit(now)).toBe(0);
  now.ada.beliefs[now.barn.id].seen = now.w.tick - 2 * DAY; // two sheep drink 0.8 a day each: 4 - 3.2 leaves 0.8 expected
  expect(waterAsked(now)).toBeGreaterThan(0);
  expect(waterDeposit(now)).toBe(3);
  setLivestockWater(false, 'drunk');
  expect(waterAsked(now)).toBe(0);
  expect(waterDeposit(now)).toBe(0);
});

it('urgent: water for a barn expected to run dry within a day is wanted at base 44, not 32', () => {
  const base = (x: ReturnType<typeof scene>) => demandsOf(generateOptions(x.w, x.ada, true, true)).find((d) => d.item === 'water' && d.tag === 'animals')?.base;
  const dry = scene(292, { housed: 2, store: { hay: 8, grain: 8, water: 1 }, tag: 'g' }); // two sheep drink 1.6 a day
  expect(base(dry)).toBe(44);
  const low = scene(292, { housed: 2, store: { hay: 8, grain: 8, water: 2 }, tag: 'h' }); // short of the target of 4, but lasts the day
  expect(base(low)).toBe(32);
  setLivestockWater(false, 'urgent');
  expect(base(dry)).toBe(32);
});

it('keep: the water a keeper asks for the animals is not taken out of their own barn at 292', () => {
  const now = scene(292, { housed: 2, store: { hay: 8, grain: 8, water: 2 }, tag: 'k' });
  const takes = () => opts(now.w, now.ada).filter((o) => o.key === `collect:${now.barn.id}:water`).length;
  expect(waterAsked(now)).toBeGreaterThan(0);
  expect(takes()).toBe(0);
  setLivestockWater(false, 'keep');
  expect(takes()).toBe(1);
});

it('full: a keeper carrying four units leaves all four at 292; at 291 she keeps one back and leaves three', () => {
  expect(waterDeposit(scene(291, { housed: 2, water: 4, tag: 'd' }))).toBe(3);
  const now = scene(292, { housed: 2, water: 4, tag: 'd' });
  expect(waterDeposit(now)).toBe(4);
  setLivestockWater(false, 'full');
  expect(waterDeposit(now)).toBe(3);
});

it('full: a thirsty keeper keeps one unit back', () => {
  expect(waterDeposit(scene(292, { housed: 2, water: 4, thirst: 30, tag: 't' }))).toBe(3);
});

it('own: a household tethered sheep makes an empty barn worth stocking at 292; at 291 it does not', () => {
  const old = scene(291, { tethered: 1, store: {}, water: 4, tag: 'o' }), now = scene(292, { tethered: 1, store: {}, water: 4, tag: 'o' });
  expect(waterDeposit(old)).toBe(0);
  expect(waterDeposit(now)).toBe(4);
  setLivestockWater(false, 'own');
  expect(waterDeposit(now)).toBe(0);
});

it('tether: a tethered sheep unseen for a day with no water known beside it is taken water at 292, not at 291', () => {
  const old = scene(291, { tethered: 1, water: 2, seenAgo: DAY, tag: 'w' }), now = scene(292, { tethered: 1, water: 2, seenAgo: DAY, tag: 'w' });
  expect(watersTethered(old)).toBe(0);
  expect(watersTethered(now)).toBe(1);
  setLivestockWater(false, 'tether');
  expect(watersTethered(now)).toBe(0);
  setLivestockWater(true, 'tether');
  const fresh = scene(292, { tethered: 1, water: 2, seenAgo: 10, tag: 'n' });
  expect(watersTethered(fresh)).toBe(0); // seen just now and not thirsty: no trip
});

it('with every part off, and in an authored world, 292 offers what 291 does', () => {
  const keys = (x: ReturnType<typeof scene>) => opts(x.w, x.ada).map((o) => `${o.key}:${JSON.stringify(o.cargo ?? {})}`).sort();
  const cfg = { housed: 2, tethered: 1, water: 4, seenAgo: DAY, store: {} };
  const old = scene(291, { ...cfg, tag: 'x' });
  setLivestockWater(false);
  expect(keys(scene(292, { ...cfg, tag: 'x' }))).toEqual(keys(old));
  setLivestockWater(true);
  const authored = scene(292, { ...cfg, dynamics: 'authored', tag: 'y' }), authoredOld = scene(291, { ...cfg, dynamics: 'authored', tag: 'y' });
  expect(keys(authored)).toEqual(keys(authoredOld));
});

it('the lab arms remove every part or one', () => {
  for (const arm of ['rich-no-livestock-water', ...LIVESTOCK_WATER_PARTS.map((p) => `rich-no-livestock-water-${p}`)]) {
    const iv = parseIntervention(arm);
    expect(iv.spec).toBe(arm);
    iv.install!()();
  }
});
