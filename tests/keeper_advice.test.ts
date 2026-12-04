// Rules 312 (src/sim/keeper_advice.ts, docs/KEEPER_ADVICE.md): ask the former keeper. Every situation here is STAGED.
import { afterEach, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity } from '../src/sim/activities';
import { reviewChores } from '../src/sim/chore_handover';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { dayFraction, lightAt } from '../src/sim/environment';
import { householdHistory } from '../src/sim/history';
import { KEEPER_ALREADY_LINE, KEEPER_ASK_LINE, KEEPER_NONE_LINE, keeperAdviceOn, setKeeperAdvice } from '../src/sim/keeper_advice';
import { killPerson } from '../src/sim/lifecycle';
import { livestockMaterials, makeFarmAnimal } from '../src/sim/livestock';
import { ACCESS_CELL, waterBeliefId } from '../src/sim/knowledge';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import type { Animal, Conversation, Person, World } from '../src/sim/types';
import { answerHandover, proposeHandover } from '../src/sim/work_handover';
import { hashWorld, stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, stage } from './helpers/kit';

afterEach(() => setKeeperAdvice(true));

/**
 * Ada handed the animals to Bea (the record is written here, not earned). The barn holds two sheep and no water.
 * Ada knows the lake. Bea does not. Bea is carrying no water.
 */
function scene(o: { version?: number; dynamics?: 'rich' | 'authored'; third?: boolean; tag?: string } = {}) {
  const s = stage(`keeper-advice-${o.tag ?? 'a'}`), w = s.w;
  w.settings = { ...w.settings, dynamics: o.dynamics ?? 'rich', rulesVersion: o.version ?? 312 };
  const well = { hunger: 96, thirst: 96, energy: 96 };
  const ada = addPerson(s, 'Ada', 40.5, 27.5, { age: 66, inv: { fruit: 4, water: 4 }, ...well });
  const bea = addPerson(s, 'Bea', 42.5, 27.5, { age: 30, hh: ada.hhId, inv: { fruit: 4 }, ...well });
  const cal = o.third ? addPerson(s, 'Cal', 41.5, 29, { age: 24, sex: 'm', hh: ada.hhId, inv: { fruit: 4 }, ...well }) : null;
  const hh = w.households.find((h) => h.id === ada.hhId)!;
  const home = building(s, 'hut', 40, 24, ada.hhId, { fruit: 30 });
  hh.homeId = home.id;
  const barn = building(s, 'barn', 34, 32, ada.hhId, { hay: 8, grain: 8 });
  const sheep: Animal[] = [];
  for (let i = 0; i < 2; i++) {
    const a = makeFarmAnimal(w, barn.doorX + .5, barn.doorY + .5, 'sheep', i % 2 ? 'm' : 'f');
    Object.assign(a.sheep!, { hhId: ada.hhId, housing: barn.id, food: 40, water: 2, tether: { x: a.x, y: a.y, condition: 100 } });
    sheep.push(a);
  }
  done(s);
  w.tick = 5 * DAY;
  while (dayFraction(w.tick) < 0.36 || dayFraction(w.tick) > 0.42) w.tick += 20;
  w.light = lightAt(dayFraction(w.tick));
  const people = [ada, bea, ...(cal ? [cal] : [])];
  for (const p of people) {
    p.nextThink = 1e9;
    learn(w, p, home, barn, ...sheep);
    for (const q of people) if (q !== p) Object.assign(relOf(p, q.id), { affinity: 30, trust: 40, familiarity: 10 });
  }
  hh.chore = { job: 'animals', keeper: bea.id, former: ada.id, at: w.tick, conversationId: 1 };
  for (const p of people) perceive(w, p);
  stripWater(ada);
  stripWater(bea);
  if (cal) stripWater(cal);
  // The staged lake sits just outside the radius in which a new person is handed the shore, so Ada's sight of it is written here.
  const shore = nearestShore(w, ada);
  ada.beliefs[shore.id] = shore;
  bea.inv.water = 0;
  return { w, ada, bea, cal, hh, barn };
}

/** The nearest real shore cell, as a place Ada saw herself. */
function nearestShore(w: World, p: Person) {
  const cw = Math.ceil(w.W / ACCESS_CELL);
  let best = -1, bd = Infinity, x = 0, y = 0;
  for (let i = 0; i < w.accessCell.length; i++) {
    const t = w.accessCell[i]!;
    if (t < 0) continue;
    const tx = t % w.W, ty = Math.floor(t / w.W);
    const d = Math.hypot(tx - p.x, ty - p.y);
    if (d < bd) { bd = d; best = i; x = tx; y = ty; }
  }
  if (best < 0) throw new Error('no shore');
  const id = waterBeliefId(w, best);
  return { id, kind: 'water' as const, x: x + 0.5, y: y + 0.5, amount: 0, max: 0, seen: w.tick, src: 'seen' as const, from: 0, learned: w.tick };
}

function stripWater(p: Person): void {
  for (const b of Object.values(p.beliefs)) if (b.kind === 'water') delete p.beliefs[b.id];
}
const waterOf = (p: Person) => Object.values(p.beliefs).filter((b) => b.kind === 'water');
const options = (w: World, p: Person) => { perceive(w, p); return generateOptions(w, p, true, true); };
const askOption = (w: World, p: Person) => options(w, p).options.find((o) => o.key.endsWith(':handover_work:ask_former'));
const fetchOption = (w: World, p: Person) => options(w, p).options.find((o) => o.key === 'fetch_water:production');
const said = (w: World, text: string) => w.events.some((e) => e.text.includes(text));
function run(w: World, until: () => boolean, max: number): void { for (let i = 0; i < max && !until(); i++) stepWorld(w); }

it('rules 312 is current and supported', () => {
  expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(312);
  expect(SUPPORTED_RULES_VERSIONS).toContain(312);
  expect(keeperAdviceOn()).toBe(true);
});

it('a stuck keeper asks, is told one seen place, and the ordinary fetch goes there', () => {
  const { w, ada, bea, cal, hh, barn } = scene({ third: true, tag: 'chain' });
  expect(waterOf(ada).some((b) => b.src === 'seen')).toBe(true);
  expect(waterOf(bea)).toEqual([]);
  expect(fetchOption(w, bea)).toBeUndefined();
  const before = JSON.stringify(bea.beliefs);
  const o = askOption(w, bea);
  expect(o?.label).toBe('Ask Ada where the animals\' water is');
  expect(o?.targetId).toBe(ada.id);
  expect(o?.parts).toContainEqual(['the animals are short of water and I know no place to fetch it', 36]);
  expect(JSON.stringify(bea.beliefs)).toBe(before); // offering the ask copies nothing
  expect(askOption(w, ada)).toBeUndefined();
  expect(askOption(w, cal!)).toBeUndefined();
  startActivity(w, bea, o!.make!()!);
  run(w, () => said(w, 'Bea asked Ada where to fetch water for the animals.'), 400);
  expect(waterOf(bea)).toEqual([]); // the question alone teaches nothing
  const raw = serializeWorld(w), twin = deserializeWorld(raw);
  expect(serializeWorld(twin)).toBe(raw);
  for (let i = 0; i < 80; i++) { stepWorld(w); stepWorld(twin); }
  expect(serializeWorld(twin)).toBe(serializeWorld(w));
  expect(said(w, 'Ada told Bea of a water place they had seen.')).toBe(true);
  const told = waterOf(bea);
  expect(told).toHaveLength(1);
  expect(told[0]).toMatchObject({ src: 'told', from: ada.id });
  expect(waterOf(cal!)).toEqual([]);
  expect(householdHistory(w, bea).join(' ')).toContain('Ada told me of water they had seen');
  expect(householdHistory(w, bea).join(' ')).toContain('I had not seen it myself');
  const bare = deserializeWorld(serializeWorld(w));
  delete bare.persons.find((p) => p.id === bea.id)!.beliefs[told[0]!.id];
  expect(hashWorld(bare)).not.toBe(hashWorld(w));
  // This is still the only water place she holds. The ordinary fetch names it, and its reason stays the water errand.
  expect((livestockMaterials(options(w, bea)).water ?? 0)).toBeGreaterThan(0);
  const fetch = fetchOption(w, bea);
  expect(fetch?.label).toBe('Fetch water');
  expect(fetch?.targetId).toBe(told[0]!.id);
  expect(String(fetch?.goal ?? '')).not.toContain('former keeper');
  expect(askOption(w, bea)).toBeUndefined();
  if (!bea.activity || bea.activity.kind !== 'fetch_water') {
    const act = fetch!.make?.();
    expect(act).toBeTruthy();
    startActivity(w, bea, act!);
  }
  expect(bea.activity?.kind).toBe('fetch_water');
  expect(bea.activity?.targetId).toBe(told[0]!.id);
  for (let i = 0; i < 1200 && (bea.inv.water ?? 0) <= 0; i++) { bea.nextThink = 1e9; stepWorld(w); }
  expect(bea.inv.water ?? 0).toBeGreaterThan(0);
  expect(hh.chore).toMatchObject({ keeper: bea.id, former: ada.id });
  expect(conservationReport(w).ok).toBe(true);
  expect(barn.store.items.water ?? 0).toBe(0); // the trip filled her hands; it did not invent water in the barn
});

it('a place the former keeper only heard is not passed on, and the talk draws nothing', () => {
  const { w, ada, bea } = scene({ tag: 'heard' });
  for (const b of waterOf(ada)) b.src = 'told';
  const rng = JSON.stringify(w.rng);
  expect(proposeHandover(w, bea, ada, 0, 9, 'ask_former')).toBe(KEEPER_ASK_LINE);
  ada.x = 80;
  expect(answerHandover(w, bea, ada, 9, 'ask_former', 9)).toBeNull();
  ada.x = 40.5;
  expect(answerHandover(w, bea, ada, 9, 'ask_former', 9)).toBe(KEEPER_NONE_LINE);
  expect(waterOf(bea)).toEqual([]);
  expect(JSON.stringify(w.rng)).toBe(rng);
});

it('the keeper is not offered the ask when they already know water, the housing is stocked, or the former keeper is out of reach', () => {
  const known = scene({ tag: 'known' });
  const spot = waterOf(known.ada)[0]!;
  known.bea.beliefs[spot.id] = { ...spot, src: 'seen', from: 0 };
  expect(askOption(known.w, known.bea)).toBeUndefined();
  const stocked = scene({ tag: 'stocked' });
  stocked.barn.store.items.water = 8;
  const barnBelief = stocked.bea.beliefs[stocked.barn.id]!;
  barnBelief.items = { ...barnBelief.items, water: 8 };
  expect(askOption(stocked.w, stocked.bea)).toBeUndefined();
  const far = scene({ tag: 'far' });
  far.ada.x = 80;
  expect(askOption(far.w, far.bea)).toBeUndefined();
  expect(proposeHandover(far.w, far.bea, far.ada, 0, 3, 'ask_former')).toBeNull();
});

it('a dead former keeper is not asked, and the chore record stays', () => {
  const { w, ada, bea, hh } = scene({ tag: 'dead' });
  killPerson(w, ada, 'old age');
  reviewChores(w);
  expect(hh.chore).toMatchObject({ keeper: bea.id, former: ada.id });
  expect(askOption(w, bea)).toBeUndefined();
  expect(waterOf(bea)).toEqual([]);
  expect(proposeHandover(w, bea, ada, 0, 4, 'ask_former')).toBeNull();
});

it('rules 311, an authored world and the removal arm offer no ask', () => {
  const old = scene({ version: 311, tag: 'old' });
  expect(askOption(old.w, old.bea)).toBeUndefined();
  expect(proposeHandover(old.w, old.bea, old.ada, 0, 5, 'ask_former')).toBeNull();
  old.w.conversations.push({ id: 5, a: old.bea.id, b: old.ada.id, purpose: 'handover_work', start: old.w.tick, phase: 1, nextAt: old.w.tick, end: 0, requestId: 0, data: { handoverMode: 'ask_former' } } as Conversation);
  expect(() => deserializeWorld(serializeWorld(old.w))).toThrow('Unsupported keeper advice');
  const authored = scene({ dynamics: 'authored', tag: 'authored' });
  expect(askOption(authored.w, authored.bea)).toBeUndefined();
  setKeeperAdvice(false);
  const off = scene({ tag: 'off' });
  expect(askOption(off.w, off.bea)).toBeUndefined();
  expect(proposeHandover(off.w, off.bea, off.ada, 0, 6, 'ask_former')).toBeNull();
  const iv = parseIntervention('rich-no-keeper-advice');
  expect(iv.spec).toBe('rich-no-keeper-advice');
  iv.install?.();
  expect(keeperAdviceOn()).toBe(false);
});

it('once the keeper knows a place, a later answer does not copy a second one', () => {
  const { w, ada, bea } = scene({ tag: 'already' });
  const spot = waterOf(ada)[0]!;
  bea.beliefs[spot.id] = { ...spot };
  expect(answerHandover(w, bea, ada, 7, 'ask_former', 7)).toBe(KEEPER_ALREADY_LINE);
  expect(waterOf(bea)).toHaveLength(1);
});
