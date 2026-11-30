// Rules 299 (src/sim/living_first.ts): the living before the dead. Every situation here is STAGED: it checks a rule, it is not an example
// of spontaneous behaviour. The ordinary-world origin is the read-only trace of four rules 297 checkpoint saves run ten days at rules 298
// (docs/LIVING_FIRST.md): a keeper whose coop he knew was empty butchered each dead hen at 85 while the next one starved. Each check goes
// through the real option code, with the rules-298 contrast and the part's switch.
import { afterEach, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { serializeWorld } from '../src/app/save';
import { makeCarcass } from '../src/sim/carcass';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { makeFarmAnimal } from '../src/sim/livestock';
import { FEED_OUT_BASE } from '../src/sim/livestock_upkeep';
import { LIVING_FIRST_PARTS, LIVING_WAIT_PULL, livingAnimalsWait, livingFirstPartOn, setLivingFirst } from '../src/sim/living_first';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import type { Animal, Items, World } from '../src/sim/types';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, pin, stage } from './helpers/kit';

afterEach(() => { setLivingFirst(true); });

interface Cfg { store?: Items; dynamics?: 'rich' | 'authored'; tag?: string; forget?: boolean }
/**
 * Ada's household has a hut with bread and a coop holding `store` (no grain unless told) with four grown chickens she knows, two hens and
 * two roosters. A fifth, a hen, has just died there: its body lies by the coop and she has seen it. Late morning of day 3.
 * `forget`: the coop she remembers is stocked (grain and water for days); its real store is then emptied without her seeing it.
 */
function scene(version: number, o: Cfg = {}) {
  const s = stage(`living-first-${o.dynamics ?? 'rich'}-${o.tag ?? ''}`);
  s.w.settings = { ...s.w.settings, dynamics: o.dynamics ?? 'rich', rulesVersion: version };
  const ada = addPerson(s, 'Ada', 36.5, 31.5, { age: 30, hunger: 95, thirst: 95, energy: 95 });
  const home = building(s, 'hut', 40, 24, ada.hhId, { bread: 30 });
  s.w.households.find((h) => h.id === ada.hhId)!.homeId = home.id;
  const stocked = { grain: 20, water: 24 };
  const pen = building(s, 'chicken_cage', 32, 34, ada.hhId, o.forget ? stocked : o.store ?? { water: 24 });
  const kept: Animal[] = [];
  for (const sex of 'ffmmf') {
    const a = makeFarmAnimal(s.w, pen.doorX, pen.doorY, 'chicken', sex as 'f' | 'm');
    Object.assign(a.sheep!, { hhId: ada.hhId, housing: pen.id, food: 40, water: 2, tether: { x: pen.doorX, y: pen.doorY, condition: 100 } });
    kept.push(a);
  }
  const w = done(s);
  w.tick = 3 * DAY + 300;
  kept.forEach((a, i) => { a.sheep!.born = Math.max(0, w.tick - 4000 - (kept.length - i) * 100); });
  const at = { x: ada.x, y: ada.y };
  ada.x = home.doorX; ada.y = home.doorY + 0.5; // what a home holds is learned at its door (rules 184)
  learn(w, ada, home);
  ada.x = at.x; ada.y = at.y;
  learn(w, ada, pen, ...kept.slice(0, 4));
  const dead = kept[4];
  // a hen dies in the coop (livestock.ts updateSheep): the household's body; an authored world keeps no bodies, so the hen is left as she is
  const body = makeCarcass(w, dead, undefined, false, ada.hhId);
  for (const p of w.persons) p.seen = p.seen.filter((x) => x.id !== dead.id);
  if (body) learn(w, ada, body);
  if (o.forget) pen.store.items = {};
  pin(ada);
  return { w, ada, pen, body, kept };
}
type Scene = ReturnType<typeof scene>;
const opts = (x: Scene) => generateOptions(x.w, x.ada, true, true);
const butcher = (x: Scene) => opts(x).options.find((o) => o.key === `butcher:${x.body!.id}:meat`);

it('rules 299 is current and supported, with one part', () => {
  expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(299);
  expect(SUPPORTED_RULES_VERSIONS).toContain(299);
  expect(LIVING_FIRST_PARTS).toEqual(['living']);
});

it('living: with the coop remembered out of grain, the dead hen waits at 46 at 299 and is butchered first at 298', () => {
  const old = butcher(scene(298, { tag: 'a' }));
  expect(old!.util).toBeGreaterThan(80);
  expect(old!.parts[0]).toEqual(['recover household livestock before it spoils', 85]);
  const x = scene(299, { tag: 'a' });
  expect(livingAnimalsWait(x.w, x.ada)).toBe('our living animals need feeding first');
  const now = butcher(x)!;
  expect(now.parts[0]).toEqual(['our living animals need feeding first', LIVING_WAIT_PULL]);
  expect(now.util).toBeLessThan(FEED_OUT_BASE); // below the feed about to run out (and the prepared feed at 47), above most work
  expect(now.util).toBeGreaterThan(40);
});

it('living: with water remembered short and grain for days, the dead hen waits for the water', () => {
  const x = scene(299, { store: { grain: 20 }, tag: 'w' });
  expect(livingAnimalsWait(x.w, x.ada)).toBe('our living animals need water first');
  const now = butcher(x)!;
  expect(now.parts[0]).toEqual(['our living animals need water first', LIVING_WAIT_PULL]);
  expect(now.util).toBeLessThan(FEED_OUT_BASE);
});

it('living: with the coop remembered stocked, the pull of 85 stands at 299, even when the real store has since been emptied', () => {
  for (const cfg of [{ store: { grain: 20, water: 24 }, tag: 's' }, { forget: true, tag: 'f' }] as Cfg[]) {
    const x = scene(299, cfg);
    expect(livingAnimalsWait(x.w, x.ada)).toBeNull();
    const now = butcher(x);
    expect(now!.util).toBeGreaterThan(80);
    expect(now!.parts[0]).toEqual(['recover household livestock before it spoils', 85]);
  }
});

it('with the part off, and in an authored world, 299 offers and runs what 298 does', () => {
  const keys = (x: Scene) => { const c = opts(x); return [...c.options.map((o) => `${o.key}:${o.util.toFixed(3)}`), ...c.blocked.map((o) => `blocked:${o.label}:${o.blocked}`)].sort(); };
  expect(keys(scene(299, { tag: 'k' }))).not.toEqual(keys(scene(298, { tag: 'k' })));
  expect(keys(scene(299, { dynamics: 'authored', tag: 'k' }))).toEqual(keys(scene(298, { dynamics: 'authored', tag: 'k' })));
  setLivingFirst(false);
  const off = scene(299, { tag: 'k' }), old = scene(298, { tag: 'k' });
  expect(keys(off)).toEqual(keys(old));
  for (const p of [off.ada, old.ada]) { p.cooldowns.pause = 0; p.nextThink = 0; }
  for (let i = 0; i < 600; i++) { stepWorld(old.w); stepWorld(off.w); }
  off.w.settings.rulesVersion = 298;
  expect(serializeWorld(off.w)).toBe(serializeWorld(old.w));
});

it('the lab arms remove the part, and put it back', () => {
  for (const arm of ['rich-no-living-first', ...LIVING_FIRST_PARTS.map((p) => `rich-no-living-first-${p}`)]) {
    const iv = parseIntervention(arm);
    expect(iv.spec).toBe(arm);
    const undo = iv.install!();
    expect(LIVING_FIRST_PARTS.filter((p) => !livingFirstPartOn(p))).toEqual(LIVING_FIRST_PARTS);
    undo();
    expect(LIVING_FIRST_PARTS.every((p) => livingFirstPartOn(p))).toBe(true);
  }
});

it('nothing is saved: the world at 299 with a waiting body serializes as it runs', () => {
  const x = scene(299, { tag: 'n' });
  const w: World = x.w;
  for (let i = 0; i < 300; i++) stepWorld(w);
  expect(() => serializeWorld(w)).not.toThrow();
});
