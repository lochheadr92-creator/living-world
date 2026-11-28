// Rules 291 (src/sim/livestock_housing.ts): livestock housing by need. Every situation here is STAGED: it checks a rule, it is not an
// example of spontaneous behaviour. The ordinary-world origin is three fresh 60-day worlds at rules 290 that built 25 to 33 pens with
// no animal kept in any of them at day 60 (docs/LIVESTOCK_HOUSING.md). Each check has the rules-290 contrast.
import { afterEach, expect, it } from 'vitest';
import { generateOptions } from '../src/sim/decision';
import { makeFarmAnimal } from '../src/sim/livestock';
import { LIVESTOCK_HOUSING_PARTS, housingWanted, setLivestockHousing } from '../src/sim/livestock_housing';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import { makeSource } from '../src/sim/sources';
import type { Animal, FarmSpecies, Person, World } from '../src/sim/types';
import { parseIntervention } from '../scripts/lab/lab';
import { addPerson, building, done, learn, site, stage } from './helpers/kit';

afterEach(() => setLivestockHousing(true));

type Pen = 'paddock' | 'barn' | 'chicken_cage';
/** Ada lives in a hut and knows three trees and a rock. `wild` animals roam unowned; `kept` ones are tethered to her household, unhoused. */
function scene(version: number, o: { wild?: FarmSpecies[]; kept?: FarmSpecies[]; pens?: Pen[]; sitePen?: Pen; housed?: number; dynamics?: 'rich' | 'authored'; tag?: string } = {}) {
  const s = stage(`livestock-housing-${version}-${o.dynamics ?? 'rich'}-${o.tag ?? ''}`);
  s.w.settings = { ...s.w.settings, dynamics: o.dynamics ?? 'rich', rulesVersion: version };
  const ada = addPerson(s, 'Ada', 40.5, 26.5, { age: 30, hunger: 95, thirst: 95, energy: 95 });
  const home = building(s, 'hut', 40, 24, ada.hhId);
  s.w.households.find((h) => h.id === ada.hhId)!.homeId = home.id;
  const trees = [0, 1, 2].map((i) => makeSource(s.w, 'tree', 48 + i, 30, 8));
  const rock = makeSource(s.w, 'rock', 50, 33, 6);
  const animals: Animal[] = [];
  for (const sp of o.wild ?? []) animals.push(makeFarmAnimal(s.w, 44.5, 30.5, sp, animals.length % 2 ? 'm' : 'f'));
  const kept: Animal[] = [];
  for (const sp of o.kept ?? []) {
    const a = makeFarmAnimal(s.w, 43.5, 28.5, sp, kept.length % 2 ? 'm' : 'f');
    Object.assign(a.sheep!, { hhId: ada.hhId, tether: { x: a.x, y: a.y, condition: 100 } });
    kept.push(a);
  }
  const pens = (o.pens ?? []).map((t, i) => building(s, t, 30 + i * 5, 34, ada.hhId, { water: 4, hay: 4, grain: 4 }));
  for (let i = 0; i < (o.housed ?? 0); i++) {
    const a = makeFarmAnimal(s.w, 31.5, 36.5, 'sheep', i % 2 ? 'm' : 'f');
    Object.assign(a.sheep!, { hhId: ada.hhId, housing: pens[0].id, tether: { x: a.x, y: a.y, condition: 100 } });
    kept.push(a);
  }
  const w = done(s);
  w.tick = 2000;
  learn(w, ada, home, ...trees, rock, ...animals, ...kept, ...pens);
  if (o.sitePen) {
    const st = site(s, o.sitePen, 30, 40, ada.hhId, ada.id);
    learn(w, ada, st);
  }
  return { w, ada };
}
const layouts = (w: World, p: Person): string[] =>
  generateOptions(w, p, true, true).options.map((x) => x.key).filter((k) => ['plan_site:paddock', 'plan_site:barn', 'plan_site:chicken_cage'].includes(k)).sort();

it('rules 291 is current and supported, with three parts', () => {
  expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(291);
  expect(SUPPORTED_RULES_VERSIONS).toContain(291);
  expect(LIVESTOCK_HOUSING_PARTS).toEqual(['owned', 'shared', 'room']);
});

const wild: FarmSpecies[] = ['sheep', 'sheep', 'chicken', 'chicken'];
it('owned: animals seen in the wild ask for no pen at 291; at 290 they ask for every kind that houses them', () => {
  const old = scene(290, { wild, tag: 'w' }), now = scene(291, { wild, tag: 'w' });
  expect(layouts(old.w, old.ada)).toEqual(['plan_site:barn', 'plan_site:chicken_cage', 'plan_site:paddock']);
  expect(layouts(now.w, now.ada)).toEqual([]);
});

it('owned: another household’s animals ask for no pen at 291', () => {
  const now = scene(291, { wild: ['chicken', 'chicken'], tag: 'o' });
  for (const a of now.w.animals) if (a.sheep) a.sheep.hhId = now.ada.hhId + 1000;
  learn(now.w, now.ada, ...now.w.animals);
  expect(layouts(now.w, now.ada)).toEqual([]);
});

it('two kept, unhoused sheep ask for a barn or a paddock, not a chicken cage; wild chickens beside them do not', () => {
  const now = scene(291, { kept: ['sheep', 'sheep'], wild: ['chicken', 'chicken'], tag: 'k' });
  const keys = layouts(now.w, now.ada);
  expect(keys).toEqual(['plan_site:barn', 'plan_site:paddock']); // two offers for one place: whichever is chosen, its site holds the next
});

it('shared: a paddock the household has holds the barn back for the same sheep; at 290 it does not', () => {
  const full = { kept: ['sheep', 'sheep'] as FarmSpecies[], pens: ['paddock'] as Pen[], housed: 6 };
  const old = scene(290, { ...full, tag: 's' });
  expect(layouts(old.w, old.ada)).toContain('plan_site:barn');
  setLivestockHousing(false, 'room');
  const now = scene(291, { ...full, tag: 's' });
  expect(layouts(now.w, now.ada)).toEqual([]);
  setLivestockHousing(false, 'shared');
  expect(layouts(now.w, now.ada)).toEqual(['plan_site:barn']);
});

it('room: a paddock with room for the kept sheep asks for nothing; a full one asks for more', () => {
  const room = scene(291, { kept: ['sheep', 'sheep'], pens: ['paddock'], housed: 2, tag: 'r' });
  expect(layouts(room.w, room.ada)).toEqual([]);
  const full = scene(291, { kept: ['sheep', 'sheep'], pens: ['paddock'], housed: 6, tag: 'f' });
  expect(layouts(full.w, full.ada)).toEqual(['plan_site:barn', 'plan_site:paddock']);
  setLivestockHousing(false, 'room');
  expect(layouts(full.w, full.ada)).toEqual([]); // one of each kind, and the paddock counts for the barn
});

it('room: a site in progress counts at its full capacity (the household-site gate of optPlanBuild aside)', () => {
  const now = scene(291, { kept: ['sheep', 'sheep'], sitePen: 'barn', tag: 'p' });
  const beliefs = Object.values(now.ada.beliefs);
  expect(beliefs.some((b) => b.kind === 'site' && b.btype === 'barn')).toBe(true);
  expect(housingWanted(now.w, beliefs, now.ada.hhId, 'paddock')).toBeNull();
  expect(housingWanted(now.w, beliefs, now.ada.hhId, 'barn')).toBeNull();
  setLivestockHousing(false, 'shared');
  expect(housingWanted(now.w, beliefs, now.ada.hhId, 'paddock')?.length).toBe(2);
});

it('with every part off, and in an authored world, 291 lays out what 290 does', () => {
  const old = scene(290, { wild, tag: 'a' });
  setLivestockHousing(false);
  const off = scene(291, { wild, tag: 'a' });
  expect(layouts(off.w, off.ada)).toEqual(layouts(old.w, old.ada));
  setLivestockHousing(true);
  const authored = scene(291, { wild, dynamics: 'authored', tag: 'x' }), authoredOld = scene(290, { wild, dynamics: 'authored', tag: 'x' });
  expect(layouts(authored.w, authored.ada)).toEqual(layouts(authoredOld.w, authoredOld.ada));
});

it('the lab arms remove every part or one', () => {
  for (const arm of ['rich-no-livestock-housing', ...LIVESTOCK_HOUSING_PARTS.map((p) => `rich-no-livestock-housing-${p}`)]) {
    const iv = parseIntervention(arm);
    expect(iv.spec).toBe(arm);
    iv.install!()();
  }
});
