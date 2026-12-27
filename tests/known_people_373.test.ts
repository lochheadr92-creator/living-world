// Rules 373: people act on what they have seen or been told of each other. Staged checks, not a spontaneous run.
import { afterEach, describe, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity } from '../src/sim/activities';
import { communicateMotherLocation } from '../src/sim/birth_help';
import { DAY, START_FRAC, SUNSET } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { describePerson } from '../src/sim/inspect';
import { KNOWN_PEOPLE_PARTS, knownPeoplePartOn, seemsDependent, setKnownPeople } from '../src/sim/known_people';
import { tellWhereabouts } from '../src/sim/location_question';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { communicateWatchLocation } from '../src/sim/responsibilities';
import { makeSource } from '../src/sim/sources';
import type { Person, World } from '../src/sim/types';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, site, stage } from './helpers/kit';

afterEach(() => { for (const p of KNOWN_PEOPLE_PARTS) setKnownPeople(p, true); });
const rich = (name: string, version: number) => { const s = stage(name); s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: version }; return s; };

describe('teller: a sighting passed on', () => {
  function talk(version = 373) {
    const s = rich('teller', version);
    const [ada, ben, cara, kit] = ['Ada', 'Ben', 'Cara', 'Kit'].map((n, i) => addPerson(s, n, 30 + i * 12, 40));
    const w = done(s);
    w.tick = 500;
    for (const p of [ada, ben, cara, kit]) { p.seen = []; p.whereabouts = {}; }
    ada.whereabouts[kit.id] = { x: 66, y: 40, tick: 450 };
    return { w, ada, ben, cara, kit };
  }

  it('asking somebody to watch a child, or attend a birth, names the asker in the helper\'s note', () => {
    for (const say of [communicateWatchLocation, communicateMotherLocation]) {
      const f = talk();
      say(f.w, f.ada, f.ben, f.kit.id);
      expect(f.ben.whereabouts[f.kit.id]).toEqual({ x: 66, y: 40, tick: 450, from: f.ada.id });
      const old = talk(372);
      say(old.w, old.ada, old.ben, old.kit.id);
      expect(old.ben.whereabouts[old.kit.id]).toEqual({ x: 66, y: 40, tick: 450 });
    }
  });

  it('a second mouth keeps the first witness, and the card says so; the date never freshens', () => {
    const f = talk();
    communicateWatchLocation(f.w, f.ada, f.ben, f.kit.id);
    expect(tellWhereabouts(f.w, f.ben, f.cara, f.kit.id)).toMatchObject({ kept: true, told: true, tick: 450 });
    expect(f.cara.whereabouts[f.kit.id]).toEqual({ x: 66, y: 40, tick: 450, from: f.ben.id, origin: f.ada.id, hops: 2 });
    expect(describePerson(f.w, f.cara.id)!.whereabouts.find((x) => x.id === f.kit.id)).toMatchObject({ from: 'Ben', first: 'first seen by Ada, through 2 people' });
    expect(describePerson(f.w, f.ben.id)!.whereabouts.find((x) => x.id === f.kit.id)).toMatchObject({ from: 'Ada', first: '' });
    const raw = serializeWorld(f.w);
    expect(serializeWorld(deserializeWorld(raw))).toBe(raw);
    f.w.settings = { ...f.w.settings, rulesVersion: 372 };
    expect(() => deserializeWorld(serializeWorld(f.w))).toThrow('Invalid passed-on sighting');
  });
});

describe('dependant: who relies on somebody', () => {
  function home(version = 373, granAt = 75) {
    const s = rich('dependant', version);
    const ada = addPerson(s, 'Ada', 40, 40, { age: 35 }), gran = addPerson(s, 'Gran', granAt, 40, { age: 72, hh: ada.hhId }), tot = addPerson(s, 'Tot', 75, 42, { age: 4, hh: ada.hhId });
    const w = done(s);
    gran.health = 30; ada.seen = []; ada.concerns = [];
    return { w, ada, gran, tot };
  }
  const deps = (f: { w: World; ada: Person }) => generateOptions(f.w, f.ada, true, true).dependents.map((d) => d.name).sort();

  it('a housemate who fell ill out of sight is not counted until seen; a child always is', () => {
    const f = home();
    expect(deps(f)).toEqual(['Tot']);
    expect(deps(home(372))).toEqual(['Gran', 'Tot']);
    const near = home(373, 42);
    perceive(near.w, near.ada);
    expect(deps(near)).toEqual(['Gran', 'Tot']);
  });

  it('having seen them hurt is remembered as a worry, and their getting better unseen changes nothing', () => {
    const f = home();
    f.ada.concerns.push({ about: f.gran.id, kind: 'hurt', seen: f.w.tick, src: 'seen', from: 0, checked: 0 });
    f.gran.health = 100;
    expect(seemsDependent(f.w, f.ada, f.gran)).toBe(true);
    setKnownPeople('dependant', false);
    expect(seemsDependent(f.w, f.ada, f.gran)).toBe(false);
  });
});

describe('sites: a building somebody else marked out', () => {
  function land(version = 373) {
    const s = rich('sites', version);
    const ada = addPerson(s, 'Ada', 40.5, 26.5, { hunger: 95, thirst: 95, energy: 95 }), ben = addPerson(s, 'Ben', 62.5, 52.5, { hh: ada.hhId, hunger: 95, thirst: 95, energy: 95 });
    const things = [0, 1, 2].map((i) => makeSource(s.w, 'tree', 48 + i, 30, 8)).concat(makeSource(s.w, 'rock', 50, 33, 6));
    const hut = site(s, 'hut', 62, 50, ada.hhId, ben.id);
    const w = done(s);
    learn(w, ada, ...things);
    ben.cooldowns.pause = 1e9;
    return { w, ada, hut };
  }
  const plans = (f: { w: World; ada: Person }) => generateOptions(f.w, f.ada, true, true).options.filter((o) => o.kind === 'plan_site' && /hut|lean_to/.test(o.key));

  it('a housemate\'s site is not known of before it is seen; once seen it holds her back', () => {
    const f = land();
    expect(plans(f).length).toBeGreaterThan(0);
    expect(plans(land(372))).toEqual([]);
    learn(f.w, f.ada, f.hut);
    expect(plans(f)).toEqual([]);
  });

  it('turned back on the ground, she leaves that kind of building alone for a day', () => {
    const f = land(), plan = plans(f)[0];
    startActivity(f.w, f.ada, plan.make!()!);
    const sites = f.w.sites.length;
    for (let i = 0; i < 400 && f.ada.activity?.kind === 'plan_site'; i++) stepWorld(f.w);
    expect(f.w.sites.length).toBe(sites);
    delete f.ada.beliefs[f.hut.id]; f.ada.bykind.site = [];
    expect(plans(f).map((o) => o.key)).not.toContain(plan.key);
    expect(generateOptions(f.w, f.ada, true, true).blocked.some((b) => /was turned back lately/.test(b.blocked ?? ''))).toBe(true);
  });
});

describe('home: whose door it is', () => {
  function evening(version = 373) {
    const s = rich('home', version), w = s.w;
    const pia = addPerson(s, 'Pia', 42, 24, { hunger: 90, thirst: 90, energy: 76 }), lena = addPerson(s, 'Lena', 44, 24, { hunger: 90, thirst: 90, energy: 85 });
    const hut = building(s, 'hut', 44, 22, lena.hhId, { bread: 5 }), far = building(s, 'hut', 14, 22, pia.hhId);
    w.households.find((h) => h.id === lena.hhId)!.homeId = hut.id;
    w.households.find((h) => h.id === pia.hhId)!.homeId = far.id;
    done(s);
    w.tick = Math.round((SUNSET - START_FRAC) * DAY) - 65;
    for (const p of [pia, lena]) { learn(w, p, hut, far); perceive(w, p); p.nextThink = 99999; }
    return { w, pia, lena, hut };
  }
  const asks = (f: { w: World; pia: Person }) => generateOptions(f.w, f.pia, true, true).options.some((o) => o.key.endsWith(':lodging'));

  it('a stranger beside a hut is not asked for a bed; somebody known to live there is', () => {
    const f = evening();
    relOf(f.pia, f.lena.id).familiarity = 0;
    expect(asks(f)).toBe(false);
    relOf(f.pia, f.lena.id).familiarity = 4;
    expect(asks(f)).toBe(true);
    const old = evening(372);
    relOf(old.pia, old.lena.id).familiarity = 0;
    expect(asks(old)).toBe(true);
  });
});

describe('the lab', () => {
  it('has an arm for all four parts and for each alone, and puts back what it found', () => {
    const undo = parseIntervention('rich-no-known-people').install!()!;
    expect(KNOWN_PEOPLE_PARTS.map(knownPeoplePartOn)).toEqual([false, false, false, false]);
    undo();
    const one = parseIntervention('rich-no-known-people-sites').install!()!;
    expect(KNOWN_PEOPLE_PARTS.map(knownPeoplePartOn)).toEqual([true, true, false, true]);
    one();
    expect(KNOWN_PEOPLE_PARTS.every(knownPeoplePartOn)).toBe(true);
  });
});
