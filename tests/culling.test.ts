// Rules 298 (src/sim/culling.ts): culling for the common table. Every situation here is STAGED: it checks a rule, it is not an example of
// spontaneous behaviour. The ordinary-world origin is the 120-day measurement at rules 297 (docs/CULLING.md): flocks at the cap of their
// housing, 12 to 55 housed animals a world dead of hunger, no animal ever killed for food, and no food in a storehouse or a hall. Each
// check goes through the real option, decision, activity and animal code, with the rules-297 contrast and the part's switch.
import { afterEach, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity } from '../src/sim/activities';
import { makeCarcass } from '../src/sim/carcass';
import { DAY } from '../src/sim/constants';
import { CULLING_PARTS, CULL_BASE, COMMON_BASE, SCARCE_HUNGRY_BASE, cullShare, cullingPartOn, oldAge, setCulling } from '../src/sim/culling';
import { FEED_OUT_BASE, UPKEEP_WATER_DEPOSIT } from '../src/sim/livestock_upkeep';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { mayDeposit } from '../src/sim/facilities';
import { FARM_SPECIES } from '../src/sim/farm_species';
import { makeFarmAnimal } from '../src/sim/livestock';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import type { Animal, BuildingType, FarmSpecies, Items, Person, World } from '../src/sim/types';
import { removeAnimal } from '../src/sim/wildlife';
import { hashWorld, stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, pin, stage } from './helpers/kit';

afterEach(() => { setCulling(true); });

interface Cfg {
  pen?: BuildingType; species?: FarmSpecies; sexes?: string; store?: Items; home?: Items; inv?: Items; hunger?: number; day?: number; hour?: number;
  young?: string; kin?: number; hall?: boolean; storehouse?: boolean; dynamics?: 'rich' | 'authored'; tag?: string;
}
/**
 * Ada's household has a hut holding `home` (plenty of bread unless told) and a pen (a coop of chickens unless told) holding `store` (feed and
 * water for days unless told), with one grown animal for each letter of `sexes` at the trough: the first is the oldest, each later one a
 * hundred ticks younger; `young` adds half-grown young of the first female and the first male, the first the oldest. `kin` adds grown housemates who stay where they are.
 * Bea is another household beside them. `hall` and `storehouse` put a hall and a shared storehouse nearby, which both
 * women know. It is late morning of day `day` (3 unless told; `hour` 1500 is night).
 */
function scene(version: number, o: Cfg = {}) {
  const s = stage(`culling-${o.dynamics ?? 'rich'}-${o.tag ?? ''}`);
  s.w.settings = { ...s.w.settings, dynamics: o.dynamics ?? 'rich', rulesVersion: version };
  const ada = addPerson(s, 'Ada', 36.5, 31.5, { age: 30, hunger: o.hunger ?? 95, thirst: 95, energy: 95 });
  const home = building(s, 'hut', 40, 24, ada.hhId, o.home ?? { bread: 30 });
  s.w.households.find((h) => h.id === ada.hhId)!.homeId = home.id;
  const species = o.species ?? 'chicken';
  const pen = building(s, o.pen ?? 'chicken_cage', 32, 34, ada.hhId, o.store ?? { grain: 20, water: 24 });
  for (let i = 0; i < (o.kin ?? 0); i++) pin(addPerson(s, `Kin${i}`, 41.5 + i, 27.5, { age: 30, hunger: 95, thirst: 95, energy: 95, hh: ada.hhId }));
  const bea = addPerson(s, 'Bea', 46.5, 26.5, { age: 30, hunger: 95, thirst: 95, energy: 95 });
  const beaHome = building(s, 'hut', 46, 24, bea.hhId, {});
  s.w.households.find((h) => h.id === bea.hhId)!.homeId = beaHome.id;
  const hall = o.hall ? building(s, 'hall', 40, 36, 0) : null;
  const storehouse = o.storehouse ? building(s, 'storehouse', 26, 28, 0) : null;
  const kept: Animal[] = [];
  for (const sex of o.sexes ?? '') {
    const a = makeFarmAnimal(s.w, pen.doorX, pen.doorY, species, sex as 'f' | 'm');
    Object.assign(a.sheep!, { hhId: ada.hhId, housing: pen.id, food: 40, water: 2, tether: { x: pen.doorX, y: pen.doorY, condition: 100 } });
    kept.push(a);
  }
  const young: Animal[] = [];
  for (const sex of o.young ?? '') {
    const a = makeFarmAnimal(s.w, pen.doorX, pen.doorY, species, sex as 'f' | 'm', [kept[(o.sexes ?? '').indexOf('f')].id, kept[(o.sexes ?? '').indexOf('m')].id]);
    Object.assign(a.sheep!, { hhId: ada.hhId, housing: pen.id, food: 40, water: 2, tether: { x: pen.doorX, y: pen.doorY, condition: 100 } });
    young.push(a);
  }
  Object.assign(ada.inv, o.inv ?? {});
  const w = done(s);
  w.tick = (o.day ?? 3) * DAY + (o.hour ?? 300);
  kept.forEach((a, i) => { a.sheep!.born = Math.max(0, w.tick - 4000 - (kept.length - i) * 100); });
  young.forEach((a, i) => { a.sheep!.growth = Math.floor(FARM_SPECIES[species].mature / 2); a.sheep!.born = w.tick - a.sheep!.growth - (young.length - i) * 10; });
  pin(bea);
  const places = [...(hall ? [hall] : []), ...(storehouse ? [storehouse] : [])];
  const at = { x: ada.x, y: ada.y };
  ada.x = home.doorX; ada.y = home.doorY + 0.5; // what a home holds is learned at its door (rules 184)
  learn(w, ada, home);
  ada.x = at.x; ada.y = at.y;
  learn(w, ada, pen, ...kept, ...young, ...places);
  learn(w, bea, beaHome, ...places);
  return { w, ada, bea, home, pen, kept, young, hall, storehouse };
}
type Scene = ReturnType<typeof scene>;
const opts = (x: Scene, p = x.ada) => generateOptions(x.w, p, true, true);
const option = (x: Scene, key: string, p = x.ada) => opts(x, p).options.find((o) => o.key === key);
const culls = (x: Scene) => opts(x).options.filter((o) => o.key.startsWith('sheep:cull:'));
const held = (x: Scene, p = x.ada) => opts(x, p).blocked.filter((o) => o.label.startsWith('Cull ') || o.label.startsWith('Take meat from our cull'));
/** Start the option with this key and run the world until that activity is over. */
function carry(x: Scene, key: string, p: Person = x.ada, max = 1500): void {
  const o = option(x, key, p);
  expect(o, `offered: ${key}`).toBeDefined();
  const a = o!.make!()!;
  expect(a, `can be started: ${key}`).toBeTruthy();
  startActivity(x.w, p, a);
  for (let i = 0; i < max && p.activity?.id === a.id; i++) stepWorld(x.w);
  expect(p.activity?.id === a.id, `finished: ${key}`).toBe(false);
}
const bodyOf = (w: World) => w.piles.find((b) => b.carcass);
/** A sighting of an animal that is gone reads as a danger until the next look (wildlife.ts isThreat): staged removals clear it. */
const unsee = (w: World, id: number) => { for (const p of w.persons) p.seen = p.seen.filter((s) => s.id !== id); };
const feed = (w: World, text: string) => w.events.filter((e) => e.text.includes(text));
const coop10 = 'fmfmfmfmfm';

it('rules 298 is current and supported, with four parts', () => {
  expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(298);
  expect(SUPPORTED_RULES_VERSIONS).toContain(298);
  expect(CULLING_PARTS).toEqual(['crowd', 'scarce', 'old', 'common']);
});

it('crowd: a coop of twelve holding ten offers the cull of the oldest spare rooster at 298, at 46 less the walk; not at 297, not with nine', () => {
  const old = scene(297, { sexes: coop10, tag: 'c' }), now = scene(298, { sexes: coop10, tag: 'c' });
  expect(culls(old)).toEqual([]);
  expect(old.ada.beliefs[old.kept[0].id].sheep!.born).toBeUndefined(); // nothing more is remembered at 297
  const [o] = culls(now);
  expect(culls(now).length).toBe(1);
  expect(o.key).toBe(`sheep:cull:${now.kept[1].id}`); // the first rooster is the oldest male
  expect(o.label).toBe('Cull a rooster from the chicken cage');
  expect(o.parts[0]).toEqual(['the chicken cage is nearly full', CULL_BASE.crowd]);
  expect(o.util).toBeLessThan(46);
  expect(o.util).toBeGreaterThan(40);
  expect(o.need).toBeNull();
  expect(culls(scene(298, { sexes: coop10.slice(1), tag: 'c9' }))).toEqual([]);
  expect(culls(scene(298, { pen: 'barn', species: 'sheep', sexes: 'fmfmfm', store: { hay: 20, water: 20 }, tag: 'cb' })).length).toBe(1); // a barn of eight at six
  setCulling(false, 'crowd');
  expect(culls(now)).toEqual([]);
});

it('which animal: males first while one is left, then the oldest female; never one carrying young, with young, not grown, or the last of its sex', () => {
  const x = scene(298, { sexes: 'mffffffffm', tag: 'w' });
  const pick = () => culls(x)[0]?.key;
  const mem = (i: number) => x.ada.beliefs[x.kept[i].id].sheep!;
  expect(pick()).toBe(`sheep:cull:${x.kept[0].id}`); // two roosters: the older one goes
  mem(0).adult = false; // remembered as not grown: the other rooster is then the last grown male
  expect(pick()).toBe(`sheep:cull:${x.kept[1].id}`); // so the oldest hen
  mem(1).pregnant = true;
  expect(pick()).toBe(`sheep:cull:${x.kept[2].id}`);
  mem(3).dam = x.kept[2].id; mem(3).adult = false; // hen 2 has a chick not yet grown
  expect(pick()).toBe(`sheep:cull:${x.kept[4].id}`);
  // a barn holding a pair of each of three kinds is at six of eight, and nothing in it may go
  const s = stage('culling-pairs');
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: 298 };
  const ada = addPerson(s, 'Ada', 36.5, 31.5, { age: 30, hunger: 95, thirst: 95, energy: 95 });
  const barn = building(s, 'barn', 32, 34, ada.hhId, { hay: 30, water: 30 });
  const herd = (['sheep', 'goat', 'cow'] as const).flatMap((k) => (['f', 'm'] as const).map((sex) => {
    const a = makeFarmAnimal(s.w, barn.doorX, barn.doorY, k, sex);
    Object.assign(a.sheep!, { hhId: ada.hhId, housing: barn.id, food: 40, water: 2, tether: { x: barn.doorX, y: barn.doorY, condition: 100 } });
    return a;
  }));
  const w = done(s);
  w.tick = 3 * DAY + 900;
  learn(w, ada, barn, ...herd);
  const ctx = generateOptions(w, ada, true, true);
  expect(ctx.options.filter((o) => o.key.startsWith('sheep:cull:'))).toEqual([]);
  expect(ctx.blocked.find((o) => o.label === 'Cull from the barn')!.blocked).toBe('the barn is nearly full, but every grown animal it could be is the last of a breeding pair, carrying young or with young');
});

it('scarce: with under a day of feed known for the coop a hen is culled at 48; not with a day in the trough, the pack or the home store', () => {
  const cfg: Cfg = { sexes: 'ffmm', store: { water: 8 }, home: { bread: 30 }, tag: 's' }; // four chickens eat one grain a day
  const old = scene(297, cfg), now = scene(298, cfg);
  expect(culls(old)).toEqual([]);
  const [o] = culls(now);
  expect(o.key).toBe(`sheep:cull:${now.kept[2].id}`);
  expect(o.parts[0]).toEqual(['the feed we have will not last them a day', CULL_BASE.scarce]);
  now.ada.beliefs[now.kept[0].id].sheep!.hungry = true; // one of them remembered hungry: the cull comes before another trip for grain
  expect(culls(now)[0].parts[0]).toEqual(['the feed we have will not last them a day, and they are going hungry', SCARCE_HUNGRY_BASE]);
  expect(SCARCE_HUNGRY_BASE).toBeGreaterThan(FEED_OUT_BASE);
  expect(SCARCE_HUNGRY_BASE).toBeLessThan(UPKEEP_WATER_DEPOSIT);
  expect(culls(scene(298, { ...cfg, store: { water: 8, grain: 1 }, tag: 's1' }))).toEqual([]);
  expect(culls(scene(298, { ...cfg, store: { water: 8, stock_feed: 2 }, tag: 's2' }))).toEqual([]); // prepared feed counts half a unit
  expect(culls(scene(298, { ...cfg, inv: { grain: 1 }, tag: 's3' }))).toEqual([]);
  expect(culls(scene(298, { ...cfg, home: { bread: 30, grain: 1 }, tag: 's4' }))).toEqual([]);
  const later = scene(298, { ...cfg, store: { water: 8, grain: 1 }, tag: 's5' });
  later.ada.beliefs[later.pen.id].seen = later.w.tick - DAY; // a day on she expects the one grain eaten
  expect(culls(later).length).toBe(1);
  setCulling(false, 'scarce');
  expect(culls(now)).toEqual([]);
});

it('scarce: with no grown animal that may go, the oldest of the young goes while another of its kind and sex stays; never for crowding or age', () => {
  const cfg: Cfg = { sexes: 'fm', young: 'mff', store: { water: 8 }, tag: 'y' }; // a pair and their three young, and no feed
  const x = scene(298, cfg);
  const [o] = culls(x);
  expect(o.key).toBe(`sheep:cull:${x.young[0].id}`);
  expect(o.label).toBe('Cull a young rooster from the chicken cage');
  expect(o.parts[0]).toEqual(['the feed we have will not last them a day', CULL_BASE.scarce]);
  carry(x, o.key);
  expect(x.w.animals.includes(x.young[0])).toBe(false);
  expect(bodyOf(x.w)!.carcass).toMatchObject({ cull: 'scarce', initial: { meat: 2, hide: 0, fat: 1 } });
  expect(feed(x.w, 'Ada culled a young rooster: the feed would not last the others.').length).toBe(1);
  const fed = scene(298, { ...cfg, sexes: 'fmfmfmf', young: 'mff', store: { water: 8, grain: 20 }, tag: 'y2' }); // ten in the coop, and the grown ones go first
  expect(culls(fed)[0].key).toBe(`sheep:cull:${fed.kept[1].id}`);
  const pair = scene(298, { ...cfg, sexes: 'fm', young: 'mffmffmf', store: { water: 8, grain: 20 }, tag: 'y3' }); // ten in the coop with feed: no young is culled for crowding
  expect(culls(pair)).toEqual([]);
  expect(held(pair)[0].blocked).toContain('the chicken cage is nearly full, but every grown animal it could be');
  const lone = scene(298, { ...cfg, sexes: 'fm', young: 'f', tag: 'y4' });
  expect(culls(lone)[0].key).toBe(`sheep:cull:${lone.young[0].id}`); // the hen is another female: the young one may go
  lone.kept[0].sheep!.sex = 'm'; // staged: she finds no other female there
  carry(lone, `sheep:cull:${lone.young[0].id}`);
  expect(lone.w.animals.includes(lone.young[0])).toBe(true);
  expect(lone.ada.failures[lone.young[0].id]?.reason).toBe('it is the last female of its kind there');
});

it('old: a hen past eight times the age chickens are grown at is culled at 42, while another grown hen is left', () => {
  expect(oldAge('chicken')).toBe(8 * FARM_SPECIES.chicken.mature);
  const cfg: Cfg = { sexes: 'fffm', day: 45, tag: 'o' };
  const aged = (x: Scene) => { x.kept[1].sheep!.born = x.w.tick - oldAge('chicken'); learn(x.w, x.ada, x.kept[1]); return x; };
  const old = aged(scene(297, cfg)), now = aged(scene(298, cfg));
  expect(culls(old)).toEqual([]);
  const [o] = culls(now);
  expect(o.key).toBe(`sheep:cull:${now.kept[1].id}`);
  expect(o.parts[0]).toEqual(['this hen is old and still worth eating', CULL_BASE.old]);
  expect(culls(scene(298, cfg))).toEqual([]); // none of them is old
  const cock = scene(298, { ...cfg, tag: 'o2' }); // the one rooster is old: he is the last grown male, and stays
  cock.kept[3].sheep!.born = cock.w.tick - oldAge('chicken'); learn(cock.w, cock.ada, cock.kept[3]);
  expect(culls(cock)).toEqual([]);
  expect(held(cock)[0].blocked).toContain('an animal there is old, but every grown animal it could be');
  setCulling(false, 'old');
  expect(culls(now)).toEqual([]);
});

it('not at night, not with a critical need of her own, and not while a body of the household waits to be butchered', () => {
  expect(culls(scene(298, { sexes: coop10, hour: 1500, tag: 'n' }))).toEqual([]);
  expect(opts(scene(298, { sexes: coop10, hour: 1500, tag: 'n' })).night).toBe(true);
  const starving = scene(298, { sexes: coop10, hunger: 4, tag: 'n2' });
  expect(opts(starving).critical).toBe('hunger');
  expect(culls(starving).filter((o) => o.need === null)).toEqual([]);
  const x = scene(298, { sexes: coop10 + 'm', tag: 'n3' });
  carry(x, `sheep:cull:${x.kept[1].id}`);
  expect(bodyOf(x.w)).toBeTruthy();
  expect(culls(x)).toEqual([]);
  expect(held(x)[0].blocked).toBe('the last body of ours is not butchered yet');
});

it('the act: the slaughter work, the ordinary body marked with its reason, a line in the feed, and the keeper no longer remembers the animal', () => {
  const x = scene(298, { sexes: coop10, tag: 'a' });
  const victim = x.kept[1], before = hashWorld(x.w);
  carry(x, `sheep:cull:${victim.id}`);
  expect(x.w.animals.includes(victim)).toBe(false);
  const body = bodyOf(x.w)!;
  expect(body.carcass).toMatchObject({ animalId: victim.id, species: 'chicken', hhId: x.ada.hhId, cull: 'crowd', initial: { meat: 4, hide: 0, fat: 1 } });
  expect(feed(x.w, 'Ada culled a rooster: the chicken cage was nearly full.').length).toBe(1);
  expect(x.ada.beliefs[victim.id]).toBeUndefined();
  expect(hashWorld(x.w)).not.toBe(before);
  expect(conservationReport(x.w).ok).toBe(true);
  const raw = serializeWorld(x.w), twin = deserializeWorld(raw);
  expect(serializeWorld(twin)).toBe(raw);
  expect(twin.piles.find((b) => b.carcass)!.carcass!.cull).toBe('crowd');
  for (let i = 0; i < 200; i++) { stepWorld(x.w); stepWorld(twin); }
  expect(serializeWorld(twin)).toBe(serializeWorld(x.w));
});

it('beside the animal the keeper sees what she did not know: a hen now carrying young, or the last rooster, is not killed', () => {
  const x = scene(298, { sexes: 'mffffffffm', tag: 'r' });
  x.ada.beliefs[x.kept[0].id].sheep!.adult = false; // so she picks the oldest hen
  const hen = x.kept[1];
  hen.sheep!.pregnancy = { father: x.kept[0].id, started: x.w.tick, work: 0 }; // which she has not seen
  carry(x, `sheep:cull:${hen.id}`);
  expect(x.w.animals.includes(hen)).toBe(true);
  expect(x.ada.failures[hen.id]?.reason).toBe('she is carrying young');
  const y = scene(298, { sexes: 'mffffffffm', tag: 'r2' });
  removeAnimal(y.w, y.kept[9]); unsee(y.w, y.kept[9].id); // the other rooster is gone, unseen
  carry(y, `sheep:cull:${y.kept[0].id}`);
  expect(y.w.animals.includes(y.kept[0])).toBe(true);
  expect(y.ada.failures[y.kept[0].id]?.reason).toBe('it is the last grown male of its kind there');
  expect(bodyOf(y.w)).toBeUndefined();
});

/** Ada culls the oldest spare rooster and recovers its four portions of meat through the ordinary butchery. */
function culled(o: Cfg) {
  const x = scene(298, { sexes: coop10, ...o });
  carry(x, `sheep:cull:${x.kept[1].id}`);
  const body = bodyOf(x.w)!;
  carry(x, `butcher:${body.id}:meat`);
  return { ...x, body };
}

it('common: the meat of the cull is counted on Ada; her fed household keeps two portions and she carries two to the hall, which is then everybody\'s', () => {
  const x = culled({ hall: true, storehouse: true, tag: 'g' });
  expect(x.ada.inv.meat).toBe(4);
  expect(x.ada.culled).toEqual({ n: 4, at: expect.any(Number) });
  expect(cullShare(opts(x))).toMatchObject({ carried: 4, keep: 2, gift: 2, short: false });
  const gift = option(x, `cull_gift:${x.hall!.id}`)!; // the hall before the storehouse
  expect(option(x, `cull_gift:${x.storehouse!.id}`)).toBeUndefined();
  expect(gift.cargo).toEqual({ meat: 2 });
  expect(gift.parts[0]).toEqual(['our household keeps 2 of 4; the rest is for the common table', COMMON_BASE]);
  expect(gift.util).toBeGreaterThan(42);
  const raw = serializeWorld(x.w), twin = deserializeWorld(raw); // mid-way: the body cut, the meat in her pack, the count on her
  expect(serializeWorld(twin)).toBe(raw);
  expect(twin.persons.find((p) => p.id === x.ada.id)!.culled).toEqual(x.ada.culled);
  const bare = deserializeWorld(raw);
  delete bare.persons.find((p) => p.id === x.ada.id)!.culled;
  expect(hashWorld(bare)).not.toBe(hashWorld(twin)); // the count is part of what the world is
  expect(mayDeposit(x.hall!, 'meat')).toBe(false); // a hall takes fresh meat from a cull only
  carry(x, `cull_gift:${x.hall!.id}`);
  expect(x.hall!.store.items.meat).toBe(2);
  expect(x.hall!.hhId).toBe(0);
  expect(x.ada.inv.meat).toBe(2);
  expect(feed(x.w, 'Ada brought 2 portions of meat from the household\'s cull to the hall.').length).toBe(1);
  expect(x.ada.culled).toBeUndefined(); // what she still carries is the household's share
  expect(option(x, `cull_gift:${x.hall!.id}`)).toBeUndefined();
  expect(conservationReport(x.w).ok).toBe(true);
});

it('common: a woman of another household eats the meat at the hall; at 297, or with the part off, nobody eats from a hall', () => {
  const x = culled({ hall: true, tag: 'e' });
  carry(x, `cull_gift:${x.hall!.id}`);
  const bea = x.bea;
  bea.cooldowns.pause = 0;
  bea.needs.hunger = 30;
  expect(bea.hhId).not.toBe(x.ada.hhId);
  expect(option(x, `eat_store:${x.hall!.id}`, bea)).toBeUndefined(); // she has not seen the meat there
  learn(x.w, bea, x.hall!);
  const eat = option(x, `eat_store:${x.hall!.id}`, bea)!;
  expect(eat.label).toBe('Eat from the common table at the hall');
  setCulling(false, 'common');
  expect(option(x, `eat_store:${x.hall!.id}`, bea)).toBeUndefined();
  setCulling(true, 'common');
  x.w.settings.rulesVersion = 297;
  expect(option(x, `eat_store:${x.hall!.id}`, bea)).toBeUndefined();
  x.w.settings.rulesVersion = 298;
  const hunger = bea.needs.hunger, eaten = x.w.ledger.consumed.meat ?? 0;
  carry(x, `eat_store:${x.hall!.id}`, bea);
  expect(bea.needs.hunger).toBeGreaterThan(hunger + 20);
  expect((x.w.ledger.consumed.meat ?? 0) - eaten).toBeGreaterThanOrEqual(1);
  expect((x.hall!.store.items.meat ?? 0) + (bea.inv.meat ?? 0)).toBeLessThan(2);
  expect(conservationReport(x.w).ok).toBe(true);
});

it('common: with no hall the meat goes to the shared storehouse; a household keeps what it needs for half a day of meals, all of it if need be; with neither place known it stays', () => {
  const x = culled({ storehouse: true, tag: 'h' });
  carry(x, `cull_gift:${x.storehouse!.id}`);
  expect(x.storehouse!.store.items.meat).toBe(2);
  expect(feed(x.w, 'Ada brought 2 portions of meat from the household\'s cull to the storehouse.').length).toBe(1);
  x.bea.cooldowns.pause = 0; x.bea.needs.hunger = 30; learn(x.w, x.bea, x.storehouse!);
  carry(x, `eat_store:${x.storehouse!.id}`, x.bea); // the path that stood before 298: anybody eats from the storehouse
  expect(x.storehouse!.store.items.meat ?? 0).toBeLessThan(2);
  const poor = culled({ hall: true, home: {}, kin: 2, tag: 'h2' }); // three to feed and no other food: half a day of meals is six, and the four stay
  expect(cullShare(opts(poor))).toMatchObject({ carried: 4, keep: 4, gift: 0, short: true });
  expect(option(poor, `cull_gift:${poor.hall!.id}`)).toBeUndefined();
  expect(held(poor).map((o) => o.blocked)).toContain('our household is short of food: the meat stays with us');
  for (let i = 0; i < DAY + 200; i++) stepWorld(poor.w); // the count lapses with the meat, or after a day
  expect(poor.ada.culled).toBeUndefined();
  const lean = culled({ hall: true, home: { bread: 1 }, kin: 1, tag: 'h5' }); // two to feed and one loaf: they need three of the four
  expect(cullShare(opts(lean))).toMatchObject({ keep: 3, gift: 1, short: false });
  expect(option(lean, `cull_gift:${lean.hall!.id}`)!.cargo).toEqual({ meat: 1 });
  const some = culled({ hall: true, home: {}, tag: 'h3' }); // alone with no other food: she needs two for half a day of meals, which is the half she keeps anyway
  expect(cullShare(opts(some))).toMatchObject({ keep: 2, gift: 2, short: false });
  some.ada.inv.meat = 3; some.ada.culled = { n: 3, at: some.w.tick }; // of three she keeps two; one alone stays with her
  expect(cullShare(opts(some))).toMatchObject({ keep: 2, gift: 1 });
  some.ada.inv.meat = 1; some.ada.culled = { n: 1, at: some.w.tick };
  expect(held(some).map((o) => o.blocked)).toContain('our household is short of food: the meat stays with us');
  const fed = culled({ hall: true, tag: 'h6' }); // bread at home: of one portion she keeps the one
  fed.ada.inv.meat = 1; fed.ada.culled = { n: 1, at: fed.w.tick };
  expect(held(fed).map((o) => o.blocked)).toContain('the household keeps this much for its own meals');
  const alone = culled({ tag: 'h4' });
  expect(held(alone).map((o) => o.blocked)).toContain('knows of no hall or shared storehouse with room: the meat stays with us');
  expect(conservationReport(x.w).ok && conservationReport(poor.w).ok && conservationReport(alone.w).ok).toBe(true);
});

it('common off: the meat of a cull is not counted and nothing is carried to the hall; meat of a body that was not culled is never counted', () => {
  setCulling(false, 'common');
  const x = culled({ hall: true, tag: 'f' });
  expect(x.ada.inv.meat).toBe(4);
  expect(x.ada.culled).toBeUndefined();
  expect(option(x, `cull_gift:${x.hall!.id}`)).toBeUndefined();
  setCulling(true, 'common');
  const y = scene(298, { sexes: 'ffmm', hall: true, tag: 'f2' });
  const body = makeCarcass(y.w, y.kept[3], undefined, false, y.ada.hhId)!; // a rooster dies in the coop (livestock.ts updateSheep): the household's body, and no cull
  expect(body.carcass!.cull).toBeUndefined();
  unsee(y.w, y.kept[3].id);
  learn(y.w, y.ada, body);
  carry(y, `butcher:${body.id}:meat`);
  expect(y.ada.inv.meat).toBeGreaterThan(0);
  expect(y.ada.culled).toBeUndefined();
  expect(option(y, `cull_gift:${y.hall!.id}`)).toBeUndefined();
});

it('a save holding a bad count, a count or a marked body under rules 297, or a bad remembered age is refused; a dead mother is not', () => {
  const x = culled({ hall: true, tag: 'v' });
  const load = (change: (w: World) => void) => { const w = deserializeWorld(serializeWorld(x.w)); change(w); return () => deserializeWorld(serializeWorld(w)); };
  const ada = (w: World) => w.persons.find((p) => p.id === x.ada.id)!;
  expect(load(() => {})).not.toThrow();
  expect(load((w) => { ada(w).culled = { n: 0, at: 0 }; })).toThrow('Invalid count of cull meat');
  expect(load((w) => { ada(w).culled = { n: 2, at: w.tick + 1 }; })).toThrow('Invalid count of cull meat');
  expect(load((w) => { w.piles.find((b) => b.carcass)!.carcass!.cull = 'whim' as 'old'; })).toThrow('Invalid culled body');
  expect(load((w) => { w.settings.rulesVersion = 297; })).toThrow();
  const memory = (w: World) => Object.values(ada(w).beliefs).find((b) => b.sheep)!.sheep!;
  expect(load((w) => { memory(w).born = w.tick + 5; })).toThrow('Invalid remembered age of an animal');
  expect(load((w) => { memory(w).dam = 987654; })).not.toThrow(); // a mother nobody alive answers to
});

it('with every part off, and in an authored world, 298 offers and runs what 297 does', () => {
  const keys = (x: Scene, p = x.ada) => { const c = opts(x, p); return [...c.options.map((o) => `${o.key}:${o.util.toFixed(3)}:${JSON.stringify(o.cargo ?? {})}`), ...c.blocked.map((o) => `blocked:${o.label}:${o.blocked}`)].sort(); };
  const cfgs: Cfg[] = [
    { sexes: coop10, hall: true, storehouse: true, inv: { meat: 4, grain: 2 }, tag: 'x' },
    { sexes: 'ffmm', store: { water: 8 }, hall: true, hunger: 40, tag: 'x2' },
  ];
  for (const cfg of cfgs) {
    const old = scene(297, cfg);
    expect(keys(scene(298, cfg))).not.toEqual(keys(old));
    expect(keys(scene(298, { ...cfg, dynamics: 'authored' }))).toEqual(keys(scene(297, { ...cfg, dynamics: 'authored' })));
    setCulling(false);
    const off = scene(298, cfg);
    expect(keys(off)).toEqual(keys(old));
    expect(keys(off, off.bea)).toEqual(keys(old, old.bea));
    for (const p of [old.ada, old.bea, off.ada, off.bea]) { p.cooldowns.pause = 0; p.nextThink = 0; }
    for (let i = 0; i < 600; i++) { stepWorld(old.w); stepWorld(off.w); }
    off.w.settings.rulesVersion = 297;
    expect(serializeWorld(off.w)).toBe(serializeWorld(old.w));
    setCulling(true);
  }
});

it('the lab arms remove every part or one', () => {
  for (const arm of ['rich-no-culling', ...CULLING_PARTS.map((p) => `rich-no-culling-${p}`)]) {
    const iv = parseIntervention(arm);
    expect(iv.spec).toBe(arm);
    const undo = iv.install!();
    const part = arm.slice('rich-no-culling-'.length);
    expect(CULLING_PARTS.filter((p) => !cullingPartOn(p))).toEqual(arm === 'rich-no-culling' ? CULLING_PARTS : [part]);
    undo();
    expect(CULLING_PARTS.every((p) => cullingPartOn(p))).toBe(true);
  }
});
