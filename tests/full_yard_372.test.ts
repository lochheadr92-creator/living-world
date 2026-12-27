// Rules 372: a full workshop is remembered as full, and somebody clears it. Staged checks, not a spontaneous run.
import { afterEach, describe, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { CLEAR_LOAD, HOME_OFFCUTS, clearable, knownFull, rememberedWeight, setFullYard } from '../src/sim/full_yard';
import { observe } from '../src/sim/knowledge';
import { makeCtx } from '../src/sim/optutil';
import { RECIPE_BY_ID } from '../src/sim/recipes';
import type { Items } from '../src/sim/types';
import { stepWorld } from '../src/sim/world';
import { addPerson, building, done, stage } from './helpers/kit';

afterEach(() => setFullYard(true));

const JAMMED: Items = { wood: 20, offcuts: 20, fibre: 9 }; // 62 and a quarter of the yard's 70, as river had it with a sawing on the bench
function yard(o: { version?: number; stock?: Items; owner?: 'own' | 'other' | 'shared'; inv?: Items } = {}) {
  const s = stage('full-yard');
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: o.version ?? 372 };
  const ada = addPerson(s, 'Ada', 42, 46, { inv: o.inv ?? {}, hunger: 95, thirst: 95, energy: 95 });
  const hut = building(s, 'hut', 38, 42, ada.hhId), b = building(s, 'timber_yard', 42, 42, 0, o.stock ?? { ...JAMMED, wood: 24 });
  s.w.households.find((h) => h.id === ada.hhId)!.homeId = hut.id;
  const w = done(s);
  if (o.owner === 'own') b.hhId = ada.hhId;
  if (o.owner === 'other') b.hhId = 999;
  w.animals.length = 0;
  w.tick = DAY + Math.round(DAY * 0.4);
  const at = [ada.x, ada.y];
  ada.indoors = hut.id; ada.x = hut.doorX + 0.5; ada.y = hut.doorY + 0.5; observe(w, ada, hut);
  delete ada.indoors; [ada.x, ada.y] = at;
  observe(w, ada, b);
  return { w, ada, hut, b };
}
const saw = RECIPE_BY_ID.saw_planks, cut = RECIPE_BY_ID.quarry_stone;
const clears = (m: ReturnType<typeof yard>) => generateOptions(m.w, m.ada).options.find((o) => o.goal === 'to make room at the timber yard');

describe('rules 372: a full yard', () => {
  it('is known as full from the person\'s own record, counting what the batch frees', () => {
    const { w, ada, b } = yard({ stock: { wood: 24, offcuts: 21, fibre: 2 } }); // 69.5 of 70
    const seen = ada.beliefs[b.id];
    expect(rememberedWeight(seen)).toBeCloseTo(69.5);
    expect(knownFull(w, seen, saw)).toBe(false); // three wood leave the bench, so the planks fit
    expect(knownFull(w, seen, { ...saw, inputs: {} })).toBe(true);
    expect(knownFull(w, seen, cut)).toBe(true);
    // a sawing that is done and still on the bench
    seen.ops = { ...seen.ops!, job: 'saw_planks', progress: 1, readyAt: w.tick - 10, yields: { planks: 2, offcuts: 1 } };
    expect(knownFull(w, seen, saw)).toBe(true);
    w.tick += DAY; // an old sight is not enough to stay away on
    expect(knownFull(w, seen, saw)).toBe(false);
  });

  it('somebody who may take the stock clears a load, offcuts first, and leaves enough to work with', () => {
    const m = yard(), items = clearable(makeCtx(m.w, m.ada, false), m.ada.beliefs[m.b.id]);
    expect(items).toEqual({ offcuts: HOME_OFFCUTS });
    expect(CLEAR_LOAD).toBe(HOME_OFFCUTS);
    expect(clears(m)).toBeDefined();
    const few = yard({ stock: { wood: 33, fibre: 4 } });
    expect(clearable(makeCtx(few.w, few.ada, false), few.ada.beliefs[few.b.id])).toEqual({ wood: 4 });
    const bench = yard({ stock: { wood: 6 } });
    expect(clearable(makeCtx(bench.w, bench.ada, false), bench.ada.beliefs[bench.b.id])).toEqual({});
  });

  it('not somebody the stock is closed to, and not a yard with room', () => {
    expect(clears(yard({ owner: 'other' }))).toBeUndefined();
    expect(clears(yard({ owner: 'own' }))).toBeDefined();
    expect(clears(yard({ stock: { wood: 10, offcuts: 20 } }))).toBeUndefined();
  });

  it('is carried out: the yard has room, the offcuts come home, and nothing is lost', () => {
    const m = yard(), { w, ada, hut, b } = m, before = b.store.items.offcuts!;
    startActivity(w, ada, clears(m)!.make!()!);
    for (let i = 0; i < 400 && (ada.inv.offcuts ?? 0) < 1; i++) stepWorld(w);
    const took = ada.inv.offcuts ?? 0;
    expect(took).toBeGreaterThan(1);
    expect(b.store.items.offcuts).toBe(before - took);
    ada.activity = null;
    ada.needs.hunger = ada.needs.thirst = ada.needs.energy = 95;
    const home = generateOptions(w, ada).options.find((o) => o.key === `offcuts_home:${hut.id}`);
    expect(home).toBeDefined();
    startActivity(w, ada, home!.make!()!);
    for (let i = 0; i < 400 && !(hut.store.items.offcuts ?? 0); i++) stepWorld(w);
    expect(hut.store.items.offcuts).toBeGreaterThan(1);
    expect(conservationReport(w).ok).toBe(true);
  });

  it('nothing changes below 372 or with the switch off', () => {
    const at = (version: number): boolean[] => { const m = yard({ version }), seen = m.ada.beliefs[m.b.id]; return [knownFull(m.w, seen, cut), !!clears(m)]; };
    expect(at(371)).toEqual([false, false]);
    expect(at(372)).toEqual([true, true]);
    setFullYard(false);
    expect(at(372)).toEqual([false, false]);
  });

  it('a reload carries on the same', () => {
    const { w } = yard();
    const back = deserializeWorld(serializeWorld(w));
    for (let i = 0; i < 400; i++) { stepWorld(w); stepWorld(back); }
    expect(serializeWorld(back)).toBe(serializeWorld(w));
  });

  it('has a removal arm', () => expect(parseIntervention('rich-no-full-yard').spec).toBe('rich-no-full-yard'));
});
