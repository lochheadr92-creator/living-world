// Rules 296 (src/sim/chore_handover.ts, docs/CHORE_HANDOVER.md): hand over a chore. Every situation here is STAGED: it checks a
// rule through the real option, talk, decision and activity code; it is not an example of spontaneous behaviour.
import { afterEach, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity } from '../src/sim/activities';
import { CHORE_ASK_AGAIN, CHORE_ASK_LINE, CHORE_PULL, CHORE_YES_LINE, choreHandoverOn, choreLines, choreRefusal, handOverProblem, hasChoreHandover, setChoreHandover } from '../src/sim/chore_handover';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { dayFraction, lightAt } from '../src/sim/environment';
import { householdHistory } from '../src/sim/history';
import { addToHousehold, createHousehold } from '../src/sim/households';
import { delBelief } from '../src/sim/knowledge';
import { killPerson } from '../src/sim/lifecycle';
import { livestockMaterials, makeFarmAnimal } from '../src/sim/livestock';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { CURRENT_RULES_VERSION, SUPPORTED_RULES_VERSIONS } from '../src/sim/rulesversion';
import type { Animal, Person, World } from '../src/sim/types';
import { answerHandover, proposeHandover } from '../src/sim/work_handover';
import { hashWorld, stepWorld } from '../src/sim/world';
import { addPerson, building, done, learn, stage } from './helpers/kit';

afterEach(() => setChoreHandover(true));

interface SceneOpts { version?: number; dynamics?: 'rich' | 'authored'; third?: boolean; adaAge?: number; beaAge?: number; tag?: string }

/**
 * Ada (66, an elder) and Bea (30) are one household with a hut, and a barn holding two of the household's sheep, stocked with hay and
 * grain and no water. Ada's own record says she has been doing the animals' round (STAGED: the record is written here, not earned).
 * `third` adds Cal (24) to the household.
 */
function scene(o: SceneOpts = {}) {
  const s = stage(`chore-handover-${o.tag ?? ''}`), w = s.w;
  w.settings = { ...w.settings, dynamics: o.dynamics ?? 'rich', rulesVersion: o.version ?? 296 };
  const well = { hunger: 96, thirst: 96, energy: 96 };
  const ada = addPerson(s, 'Ada', 40.5, 27.5, { age: o.adaAge ?? 66, inv: { fruit: 4, water: 4 }, ...well });
  const bea = addPerson(s, 'Bea', 42.5, 27.5, { age: o.beaAge ?? 30, hh: ada.hhId, inv: { fruit: 4, water: 4 }, ...well });
  const cal = o.third ? addPerson(s, 'Cal', 41.5, 29, { age: 24, sex: 'm', hh: ada.hhId, inv: { fruit: 4, water: 4 }, ...well }) : null;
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
  while (dayFraction(w.tick) < 0.36 || dayFraction(w.tick) > 0.42) w.tick += 20; // mid-morning
  w.light = lightAt(dayFraction(w.tick));
  const people = [ada, bea, ...(cal ? [cal] : [])];
  for (const p of people) {
    p.nextThink = 1e9;
    learn(w, p, home, barn, ...sheep);
    for (const q of people) if (q !== p) Object.assign(relOf(p, q.id), { affinity: 30, trust: 40, familiarity: 10 });
  }
  const today = Math.floor(w.tick / DAY);
  ada.occupation = { practice: { Herder: { jobs: 8, firstDay: today - 4, lastDay: today } } };
  for (const p of people) perceive(w, p);
  return { s, w, ada, bea, cal, hh, home, barn, sheep };
}

const options = (w: World, p: Person) => { perceive(w, p); return generateOptions(w, p, true, true); };
const askOption = (w: World, p: Person) => options(w, p).options.find((o) => o.key.endsWith(':handover_work:chore'));
const roundKeys = (w: World, p: Person) => options(w, p).options.filter((o) => o.key.startsWith('farm_store:') || o.key.startsWith('mix_feed:')).map((o) => o.key);
const said = (w: World, text: string) => w.events.some((e) => e.text.includes(text));
function run(w: World, until: () => boolean, max: number): void { for (let i = 0; i < max && !until(); i++) stepWorld(w); }
const answers = (w: World) => w.events.filter((e) => e.text.includes('took over keeping the animals') || e.text.includes('would not take on keeping the animals')).length;
function begin(w: World, ada: Person): void {
  const o = askOption(w, ada);
  expect(o, 'the ask is offered').toBeDefined();
  startActivity(w, ada, o!.make!()!);
}
/** Ada takes the offered ask to its answer, through the real walk, talk and reply. */
function ask(w: World, ada: Person): void {
  const n = answers(w);
  begin(w, ada);
  run(w, () => answers(w) > n, 500);
  run(w, () => !ada.convId && !ada.activity, 300);
}
const isRound = (key: string) => key.startsWith('farm_store:') || key.startsWith('mix_feed:');
/** Everybody named is let go to decide for themselves; every activity they start is noted with its day. */
function watch(w: World, people: Person[], ticks: number): { day: number; who: string; kind: string; key: string }[] {
  const out: { day: number; who: string; kind: string; key: string }[] = [];
  const last = new Map<number, number>();
  for (const p of people) p.nextThink = 0;
  for (let t = 0; t < ticks; t++) {
    stepWorld(w);
    for (const p of people) if (p.alive && p.activity && last.get(p.id) !== p.activity.id) {
      last.set(p.id, p.activity.id);
      out.push({ day: Math.floor(w.tick / DAY), who: p.name, kind: p.activity.kind, key: String(p.activity.data.optKey ?? '') });
    }
  }
  return out;
}
const WATER = (barn: { id: number }) => `farm_store:${barn.id}:water`;
it('rules 296 is current and supported', () => {
  expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(296);
  expect(SUPPORTED_RULES_VERSIONS).toContain(296);
});

it('an elder hands the animals over for good: she stops doing the round and the younger does it unasked on later days', () => {
  const { w, ada, bea, hh, barn } = scene({ tag: 'a' });
  expect(hasChoreHandover(w)).toBe(true);
  expect(handOverProblem(w, ada)).toBe('');
  expect(roundKeys(w, ada)).toContain(WATER(barn)); // before: the round is anybody's, hers included
  const o = askOption(w, ada)!;
  expect(o.label).toBe('Ask Bea to take over keeping the animals');
  expect(o.targetId).toBe(bea.id);
  expect(askOption(w, bea)).toBeUndefined(); // the younger does not hand anything over
  begin(w, ada);
  run(w, () => said(w, 'Ada asked Bea to take over keeping the animals.'), 400);
  expect(said(w, 'Ada asked Bea to take over keeping the animals.')).toBe(true);
  expect(hh.chore).toBeUndefined();
  // saved between the ask and the answer: the loaded copy hears the same answer on the same tick
  const raw = serializeWorld(w), twin = deserializeWorld(raw);
  expect(serializeWorld(twin)).toBe(raw);
  for (let i = 0; i < 80; i++) { stepWorld(w); stepWorld(twin); }
  expect(serializeWorld(twin)).toBe(serializeWorld(w));
  expect(said(w, 'Bea took over keeping the animals from Ada.')).toBe(true);
  expect(hh.chore).toMatchObject({ job: 'animals', keeper: bea.id, former: ada.id });
  expect(twin.households.find((h) => h.id === hh.id)!.chore).toEqual(hh.chore);
  run(w, () => !ada.convId && !ada.activity, 300);
  // the record is part of what the world is
  const bare = deserializeWorld(serializeWorld(w));
  delete bare.households.find((h) => h.id === hh.id)!.chore;
  expect(hashWorld(bare)).not.toBe(hashWorld(w));
  // the elder is no longer offered the round, and the inspector says why; the keeper is, with a pull named for the handing over
  expect(roundKeys(w, ada)).toEqual([]);
  expect(options(w, ada).blocked.some((b) => b.label === 'Bring water to the barn' && b.blocked === 'Bea keeps the animals now; I handed the round to them')).toBe(true);
  expect(livestockMaterials(options(w, ada)).water ?? 0).toBe(0); // nor does she fetch water ahead for the barn
  expect(livestockMaterials(options(w, bea)).water ?? 0).toBeGreaterThan(0);
  const hers = options(w, bea).options.find((x) => x.key === WATER(barn))!;
  expect(hers.util).toBe(40 + CHORE_PULL);
  expect(hers.parts).toContainEqual(['the animals are mine to keep since Ada handed them to me', CHORE_PULL]);
  expect(householdHistory(w, ada).join(' ')).toContain("Handed the keeping of the household's animals to Bea");
  expect(householdHistory(w, bea).join(' ')).toContain("Keeps the household's animals (the daily feed and water round)");
  expect(householdHistory(w, bea).join(' ')).toContain('Ada handed it over for good');
  expect(handOverProblem(w, ada)).toBe('Bea keeps the animals'); // it is not hers to hand over a second time
  expect(askOption(w, ada)).toBeUndefined();
  // days later, each deciding for herself: Bea fetches water and stocks the barn, Ada never starts the round
  const day0 = Math.floor(hh.chore!.at / DAY);
  const did = watch(w, [ada, bea], 3 * DAY);
  expect(did.filter((d) => d.who === 'Ada' && isRound(d.key))).toEqual([]);
  expect(did.some((d) => d.who === 'Bea' && d.kind === 'fetch_water' && d.day > day0)).toBe(true);
  expect(did.some((d) => d.who === 'Bea' && d.key === WATER(barn) && d.day > day0)).toBe(true);
  expect(did.some((d) => d.who === 'Ada')).toBe(true); // she went on with other things
  expect(hh.chore).toMatchObject({ keeper: bea.id, former: ada.id }); // nothing returned it
  expect(conservationReport(w).ok).toBe(true);
  const later = serializeWorld(w), copy = deserializeWorld(later);
  expect(serializeWorld(copy)).toBe(later);
  for (let i = 0; i < 300; i++) { stepWorld(w); stepWorld(copy); }
  expect(serializeWorld(copy)).toBe(serializeWorld(w));
});

it('without the handover the elder goes on doing the round (the contrast for the scene above)', () => {
  setChoreHandover(false);
  const { w, ada, bea } = scene({ tag: 'a' });
  expect(askOption(w, ada)).toBeUndefined();
  const did = watch(w, [ada, bea], 3 * DAY);
  expect(did.some((d) => d.who === 'Ada' && isRound(d.key))).toBe(true);
});

it('the ask and the answer need real contact and draw nothing from the shared stream', () => {
  const { w, ada, bea, hh } = scene({ tag: 'p' });
  const id = w.nextId++;
  bea.x = 80;
  expect(proposeHandover(w, ada, bea, 0, id, 'chore')).toBeNull();
  bea.x = 42.5;
  const rng = JSON.stringify(w.rng);
  expect(proposeHandover(w, ada, bea, 0, id, 'chore')).toBe(CHORE_ASK_LINE);
  bea.pose = 'sleep';
  expect(answerHandover(w, ada, bea, id, 'chore', id)).toBeNull();
  bea.pose = 'stand';
  expect(answerHandover(w, ada, bea, id, 'chore', id)).toBe(CHORE_YES_LINE);
  expect(JSON.stringify(w.rng)).toBe(rng);
  expect(hh.chore).toEqual({ job: 'animals', keeper: bea.id, former: ada.id, at: w.tick, conversationId: id });
});

it('only an elder who has been doing the round, with a younger grown housemate by the home, may ask', () => {
  const young = scene({ adaAge: 50, tag: 'w1' });
  expect(handOverProblem(young.w, young.ada)).toBe('not yet old');
  expect(askOption(young.w, young.ada)).toBeUndefined();
  const x = scene({ tag: 'w2' }), today = Math.floor(x.w.tick / DAY);
  x.ada.occupation = { practice: { Herder: { jobs: 2, firstDay: today - 4, lastDay: today } } };
  expect(handOverProblem(x.w, x.ada)).toBe('has not been doing the round lately'); // too little of it
  x.ada.occupation = { practice: { Herder: { jobs: 8, firstDay: today - 9, lastDay: today - 5 } } };
  expect(handOverProblem(x.w, x.ada)).toBe('has not been doing the round lately'); // not lately
  delete x.ada.occupation;
  expect(askOption(x.w, x.ada)).toBeUndefined(); // no record of her own at all
  const peer = scene({ beaAge: 70, tag: 'w3' });
  expect(handOverProblem(peer.w, peer.ada)).toBe('');
  expect(askOption(peer.w, peer.ada)).toBeUndefined(); // the only housemate is an elder too
  const hurt = scene({ tag: 'w4' });
  hurt.bea.health = 40;
  expect(askOption(hurt.w, hurt.ada)).toBeUndefined(); // she can see Bea is hurt
  const away = scene({ tag: 'w5' });
  away.ada.x = 70; away.bea.x = 72;
  expect(askOption(away.w, away.ada)).toBeUndefined(); // not by the home
  const none = scene({ tag: 'w6' });
  for (const a of none.sheep) delBelief(none.ada, a.id);
  expect(handOverProblem(none.w, none.ada)).toBe('knows of no housed animals of the household');
});

it('the younger may refuse: the refusal is told, remembered, and she is not asked again for seven days', () => {
  const { w, ada, bea, hh, barn } = scene({ tag: 'r' });
  relOf(bea, ada.id).trust = -30;
  ask(w, ada);
  expect(said(w, 'Bea would not take on keeping the animals from Ada: I do not trust this request.')).toBe(true);
  expect(hh.chore).toBeUndefined();
  expect(relOf(ada, bea.id).choreAsk).toEqual({ at: expect.any(Number), why: 'distrust' });
  expect(roundKeys(w, ada)).toContain(WATER(barn)); // the round is still hers to do
  expect(choreLines(w, ada).join(' ')).toContain('Asked Bea to take over keeping the animals');
  expect(choreLines(w, ada).join(' ')).toContain('they did not trust the request');
  const raw = serializeWorld(w), copy = deserializeWorld(raw);
  expect(serializeWorld(copy)).toBe(raw);
  expect(relOf(copy.persons.find((p) => p.id === ada.id)!, bea.id).choreAsk).toEqual(relOf(ada, bea.id).choreAsk);
  const bare = deserializeWorld(raw);
  delete relOf(bare.persons.find((p) => p.id === ada.id)!, bea.id).choreAsk;
  expect(hashWorld(bare)).not.toBe(hashWorld(w)); // the memory is part of what the world is
  // not asked again while the memory lasts, whatever else has passed; asked again after seven days
  relOf(bea, ada.id).trust = 40;
  ada.cooldowns = {};
  expect(askOption(w, ada)).toBeUndefined();
  w.tick += CHORE_ASK_AGAIN;
  const today = Math.floor(w.tick / DAY);
  ada.occupation = { practice: { Herder: { jobs: 8, firstDay: today - 4, lastDay: today } } }; // STAGED: she went on doing it
  expect(askOption(w, ada)?.targetId).toBe(bea.id);
});

it('each refusal is a reason of the younger one\'s own', () => {
  const why = (stage: (x: ReturnType<typeof scene>) => void) => { const x = scene({ tag: 'y' }); stage(x); return choreRefusal(x.w, x.ada, x.bea); };
  expect(why(() => undefined)).toBeNull();
  expect(why((x) => { x.bea.injury = { kind: 'sprain', since: 0, until: x.w.tick + DAY, how: 'declared staged injury' }; })).toMatchObject({ why: 'laid_up' });
  expect(why((x) => { x.bea.needs.hunger = 4; })).toMatchObject({ why: 'urgent' });
  expect(why((x) => { relOf(x.bea, x.ada.id).trust = -30; })).toMatchObject({ why: 'distrust', text: 'I do not trust this request' });
  expect(why((x) => { relOf(x.bea, x.ada.id).affinity = -30; })).toMatchObject({ why: 'distrust', text: 'there is bad feeling between us' });
  expect(why((x) => {
    relOf(x.bea, x.cal?.id ?? 999).handovers = [{ id: 77, from: 999, to: x.bea.id, cause: 'incapacity', state: 'accepted', proposedAt: 0, answeredAt: 0, helperPlan: 5, reason: 'staged' } as never];
  })).toMatchObject({ why: 'covering' });
  expect(why((x) => {
    x.hh.relocations = [{ id: 88, organiserId: x.bea.id, phase: 'packing', members: [{ id: x.bea.id, response: 'accepted', reason: '', tick: 0 }, { id: x.ada.id, response: 'stays', reason: '', tick: 0 }] } as never];
  })).toMatchObject({ why: 'leaving' });
});

it('refused by one housemate, the elder asks another, who takes it on; the one who refused was told nothing and does the round as before', () => {
  const { w, ada, bea, cal, hh, barn } = scene({ third: true, tag: 't' });
  relOf(ada, bea.id).affinity = 45; // the one she likes best is asked first
  relOf(bea, ada.id).affinity = -30;
  expect(askOption(w, ada)!.targetId).toBe(bea.id);
  ask(w, ada);
  expect(said(w, 'Bea would not take on keeping the animals from Ada: there is bad feeling between us.')).toBe(true);
  expect(hh.chore).toBeUndefined();
  expect(askOption(w, ada)!.targetId).toBe(cal!.id);
  ask(w, ada);
  expect(said(w, 'Cal took over keeping the animals from Ada.')).toBe(true);
  expect(hh.chore).toMatchObject({ keeper: cal!.id, former: ada.id });
  expect(roundKeys(w, ada)).toEqual([]);
  expect(roundKeys(w, cal!)).toContain(WATER(barn));
  expect(roundKeys(w, bea)).toContain(WATER(barn)); // nobody told Bea: she does it as before, with no added pull
  expect(options(w, bea).options.find((x) => x.key === WATER(barn))!.util).toBe(40);
  expect(choreLines(w, bea).join(' ')).toContain('Nobody has told Bea');
  expect(conservationReport(w).ok).toBe(true);
});

it('endings: a keeper seen unwell is covered for; one who leaves the household, or whose death the elder learns of, ends the record', () => {
  { // covered while the elder can see the keeper is hurt; the record stands
    const { w, ada, bea, hh, barn } = scene({ tag: 'e1' });
    ask(w, ada);
    bea.health = 40;
    expect(options(w, ada).options.find((x) => x.key === WATER(barn))?.selectionReason).toBe('Bea keeps the animals but looks unwell; I am covering the round');
    expect(hh.chore).toBeDefined();
    bea.health = 100;
    expect(roundKeys(w, ada)).toEqual([]);
  }
  { // the keeper leaves the household: the record lapses on the next tick and the round is anybody's again
    const { s, w, ada, bea, hh, barn } = scene({ tag: 'e2' });
    ask(w, ada);
    addToHousehold(w, bea, createHousehold(w, s.rng));
    stepWorld(w);
    expect(hh.chore).toBeUndefined();
    expect(said(w, `Keeping the animals of the ${hh.name} household is nobody's in particular again: Bea left the household.`)).toBe(true);
    expect(roundKeys(w, ada)).toContain(WATER(barn));
    const raw = serializeWorld(w);
    expect(serializeWorld(deserializeWorld(raw))).toBe(raw);
  }
  { // the keeper dies out of the elder's sight: she goes on leaving the round alone until she learns of it
    const { w, ada, bea, hh, barn } = scene({ tag: 'e3' });
    ask(w, ada);
    ada.x = 80;
    killPerson(w, bea, 'a fall');
    stepWorld(w);
    expect(hh.chore).toMatchObject({ keeper: bea.id });
    expect(roundKeys(w, ada)).toEqual([]);
    const raw = serializeWorld(w); // a record whose keeper is dead and not yet known to be loads
    expect(serializeWorld(deserializeWorld(raw))).toBe(raw);
    relOf(ada, bea.id).deathKnown = { learned: w.tick, source: 'told', via: 0 }; // STAGED: she is told
    stepWorld(w);
    expect(hh.chore).toBeUndefined();
    expect(said(w, `Keeping the animals of the ${hh.name} household is nobody's in particular again: Bea died.`)).toBe(true);
    expect(roundKeys(w, ada)).toContain(WATER(barn));
    expect(conservationReport(w).ok).toBe(true);
  }
});

it('the record is validated on load: refused before 296, in an authored world, and with bad ids, ticks or reasons', () => {
  const { w, ada, bea, hh } = scene({ tag: 'v' });
  ask(w, ada);
  const good = { ...hh.chore! };
  const refused = (edit: () => void, message?: string) => {
    edit();
    try { if (message) expect(() => deserializeWorld(serializeWorld(w))).toThrow(message); else expect(() => deserializeWorld(serializeWorld(w))).toThrow(); }
    finally { hh.chore = { ...good }; delete relOf(ada, bea.id).choreAsk; w.settings.rulesVersion = 296; w.settings.dynamics = 'rich'; }
  };
  expect(() => deserializeWorld(serializeWorld(w))).not.toThrow();
  refused(() => { w.settings.rulesVersion = 295; }, 'Invalid chore record');
  refused(() => { w.settings.dynamics = 'authored'; });
  refused(() => { hh.chore!.keeper = hh.chore!.former; }, 'Invalid chore record');
  refused(() => { hh.chore!.keeper = 987654; }, 'Invalid chore record');
  refused(() => { hh.chore!.former = 0; }, 'Invalid chore record');
  refused(() => { hh.chore!.at = w.tick + 1; }, 'Invalid chore record');
  refused(() => { hh.chore!.at = -1; }, 'Invalid chore record');
  refused(() => { hh.chore!.conversationId = 1.5; }, 'Invalid chore record');
  refused(() => { (hh.chore as unknown as { job: string }).job = 'water'; }, 'Invalid chore record');
  refused(() => { (hh.chore as unknown as { extra: number }).extra = 1; }, 'Invalid chore record');
  refused(() => { relOf(ada, bea.id).choreAsk = { at: w.tick + 5, why: 'distrust' }; }, 'Invalid chore ask memory');
  refused(() => { relOf(ada, bea.id).choreAsk = { at: 0, why: 'bored' as never }; }, 'Invalid chore ask memory');
  refused(() => { delete hh.chore; relOf(ada, bea.id).choreAsk = { at: 0, why: 'urgent' }; w.settings.rulesVersion = 295; }, 'Invalid chore ask memory');
  // a talk in flight in mode `chore` may not be carried into a rules 295 world either
  const mid = scene({ tag: 'v2' });
  begin(mid.w, mid.ada);
  run(mid.w, () => mid.w.conversations.some((c) => c.data.handoverMode === 'chore'), 400);
  expect(mid.w.conversations.some((c) => c.data.handoverMode === 'chore')).toBe(true);
  mid.w.settings.rulesVersion = 295;
  expect(() => deserializeWorld(serializeWorld(mid.w))).toThrow('Unsupported chore handover');
});

it('rules 295, an authored world and the lab arm are as they were', () => {
  const sig = (w: World, p: Person) => options(w, p).options.map((o) => `${o.key}|${o.util}|${JSON.stringify(o.parts)}|${JSON.stringify(o.cargo ?? {})}`).sort();
  const old = scene({ version: 295, tag: 'same' });
  expect(hasChoreHandover(old.w)).toBe(false);
  expect(askOption(old.w, old.ada)).toBeUndefined();
  const base = sig(old.w, old.ada), baseBea = sig(old.w, old.bea);
  // a record put into a rules 295 world by hand is not acted on there
  old.hh.chore = { job: 'animals', keeper: old.bea.id, former: old.ada.id, at: 0, conversationId: 1 };
  expect(sig(old.w, old.ada)).toEqual(base);
  expect(sig(old.w, old.bea)).toEqual(baseBea);
  delete old.hh.chore;
  // a rules 296 world offers the same, and the one ask besides
  const now = scene({ tag: 'same' });
  const ask296 = askOption(now.w, now.ada)!;
  expect(sig(now.w, now.ada).filter((x) => !x.startsWith(ask296.key + '|'))).toEqual(base);
  expect(sig(now.w, now.bea)).toEqual(baseBea);
  // the lab arm: no ask, and a record already made is not acted on
  const iv = parseIntervention('rich-no-chore-handover');
  expect(iv.spec).toBe('rich-no-chore-handover');
  const undo = iv.install!();
  try {
    expect(choreHandoverOn()).toBe(false);
    expect(sig(now.w, now.ada)).toEqual(base);
    now.hh.chore = { job: 'animals', keeper: now.bea.id, former: now.ada.id, at: 0, conversationId: 1 };
    expect(sig(now.w, now.ada)).toEqual(base);
    delete now.hh.chore;
    // with the arm in, a rules 296 world runs tick for tick as the rules 295 world does
    for (const p of [old.ada, old.bea, now.ada, now.bea]) p.nextThink = 0;
    for (let i = 0; i < 600; i++) { stepWorld(old.w); stepWorld(now.w); }
    now.w.settings.rulesVersion = 295;
    expect(serializeWorld(now.w)).toBe(serializeWorld(old.w));
    now.w.settings.rulesVersion = 296;
  } finally { if (typeof undo === 'function') undo(); }
  expect(choreHandoverOn()).toBe(true);
  // authored: nothing of it
  const authored = scene({ dynamics: 'authored', tag: 'auth' }), authoredOld = scene({ dynamics: 'authored', version: 295, tag: 'auth' });
  expect(hasChoreHandover(authored.w)).toBe(false);
  expect(askOption(authored.w, authored.ada)).toBeUndefined();
  expect(sig(authored.w, authored.ada)).toEqual(sig(authoredOld.w, authoredOld.ada));
});
