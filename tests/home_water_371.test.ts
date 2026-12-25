// Rules 371: a household keeps some water at home. Staged checks, not a spontaneous run.
import { afterEach, describe, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { HOME_WATER_MOST, homeWaterAim, setDownWater, setHomeWater } from '../src/sim/home_water';
import { observe } from '../src/sim/knowledge';
import type { Items } from '../src/sim/types';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, stage } from './helpers/kit';

afterEach(() => setHomeWater(true));

function home(o: { version?: number; at?: number; stored?: number; inv?: Items; x?: number; thirst?: number } = {}) {
  const s = stage('home-water');
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: o.version ?? 371 };
  const ada = addPerson(s, 'Ada', o.x ?? 40, 42.5, { inv: o.inv ?? {}, hunger: 95, thirst: o.thirst ?? 95, energy: 95 });
  const bo = addPerson(s, 'Bo', 50, 45, { hh: ada.hhId, hunger: 95, thirst: 95, energy: 95 });
  const hut = building(s, 'hut', 48, 42, ada.hhId, o.stored ? { water: o.stored } : {}), well = building(s, 'well', 40, 40, 0, { water: 10 });
  s.w.households.find((h) => h.id === ada.hhId)!.homeId = hut.id;
  const w = done(s);
  w.animals.length = 0;
  w.tick = DAY + Math.round(DAY * (o.at ?? 0.6));
  ada.indoors = hut.id; observe(w, ada, hut); delete ada.indoors;
  observe(w, ada, well);
  return { w, ada, bo, hut, well };
}
const draws = (m: ReturnType<typeof home>) => generateOptions(m.w, m.ada).options.find((x) => x.kind === 'fetch_water' && x.goal === 'to keep some water at home');

describe('rules 371: water at home', () => {
  it('somebody at the well draws a little for a house with none, and nobody sets out for it', () => {
    const m = home(), o = draws(m);
    expect(o).toBeDefined();
    expect(o!.make!()!.amount).toBe(3); // a drink for herself and two for a household of two
    expect(draws(home({ x: 46 }))).toBeUndefined();
    expect(draws(home({ stored: 2 }))).toBeUndefined();
    expect(draws(home({ thirst: 40 }))).toBeUndefined();
  });

  it('it is set down indoors at home: a drink is kept back, the store is not overfilled, and nothing is lost', () => {
    const m = home({ inv: { water: 5 } }), { w, ada, hut } = m;
    expect(setDownWater(w, ada)).toBe(0); // still outside
    ada.indoors = hut.id;
    expect(setDownWater(w, ada)).toBe(2);
    expect([ada.inv.water, hut.store.items.water, ada.beliefs[hut.id].items?.water]).toEqual([3, 2, 2]);
    expect(setDownWater(w, ada)).toBe(0);
    expect(conservationReport(w).ok).toBe(true);
    expect([homeWaterAim(1), homeWaterAim(4), homeWaterAim(12)]).toEqual([2, 4, HOME_WATER_MOST]);
  });

  it('not in somebody else\'s house, and not the last drink', () => {
    const a = home({ inv: { water: 4 } });
    a.hut.hhId = 999; a.ada.indoors = a.hut.id;
    expect(setDownWater(a.w, a.ada)).toBe(0);
    const b = home({ inv: { water: 1 } });
    b.ada.indoors = b.hut.id;
    expect(setDownWater(b.w, b.ada)).toBe(0);
  });

  it('whoever is thirsty indoors is offered it', () => {
    const { w, bo, hut } = home({ stored: 2 });
    bo.indoors = hut.id; bo.x = hut.doorX + 0.5; bo.y = hut.doorY + 0.5; bo.needs.thirst = 40;
    observe(w, bo, hut);
    expect(generateOptions(w, bo).options.some((o) => o.key === `drink:store:${hut.id}`)).toBe(true);
  });

  it('nothing changes below 371 or with the switch off', () => {
    const run = (version: number): [boolean, number] => {
      const m = home({ version, inv: { water: 5 } });
      const offered = !!draws(home({ version }));
      m.ada.indoors = m.hut.id;
      return [offered, setDownWater(m.w, m.ada)];
    };
    expect(run(370)).toEqual([false, 0]);
    setHomeWater(false);
    expect(run(371)).toEqual([false, 0]);
  });

  it('a reload carries on the same', () => {
    const { w, ada, hut } = home({ inv: { water: 5 } });
    ada.indoors = hut.id; ada.x = hut.doorX + 0.5; ada.y = hut.doorY + 0.5;
    const back = deserializeWorld(serializeWorld(w));
    for (let i = 0; i < 300; i++) { stepWorld(w); stepWorld(back); }
    expect(serializeWorld(back)).toBe(serializeWorld(w));
  });

  it('has a removal arm', () => expect(parseIntervention('rich-no-home-water').spec).toBe('rich-no-home-water'));
});
