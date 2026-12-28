// Rules 360 (src/sim/found_missing.ts, docs/FOUND_MISSING_360.md): food found gone between two of a person's own counts.
// Every situation here is STAGED. What ordinary worlds do is measured by scripts/found_missing_observe.ts.
import { deepHash } from './helpers/golden';
import { afterEach, describe, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { consume, conservationReport, foodUnits, transfer } from '../src/sim/economy';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { ASK_FOR, compareCounts, COUNT_GAP, foundMissingOn, missingAsk, setFoundMissing, speakMissing, tendMissing, USE_MAX, WORRY_LIFE } from '../src/sim/found_missing';
import { householdHistory } from '../src/sim/history';
import { observe } from '../src/sim/knowledge';
import { onTheft } from '../src/sim/misdeeds';
import { carryCap } from '../src/sim/people';
import { perceive } from '../src/sim/perception';
import { relOf } from '../src/sim/relations';
import { shareRumour } from '../src/sim/reputation';
import type { Building, Items, Person, World } from '../src/sim/types';
import { rebuildMobileGrid } from '../src/sim/registry';
import { hashWorld, stepWorld } from '../src/sim/world';
import { addPerson, building, done, stage } from './helpers/kit';

afterEach(() => setFoundMissing(true));

/** Ada keeps a hut with food that keeps well. Bea shares it when `mate`. Tam and Wyn live elsewhere. Everybody stands still. */
function scene(o: { mate?: boolean; version?: number; stock?: Items; caution?: number } = {}) {
  const s = stage('found-missing'), well = { hunger: 90, thirst: 96, energy: 96 };
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: o.version ?? 360 };
  const ada = addPerson(s, 'Ada', 40.5, 26.5, { age: 40, traits: { sociability: 0.9, caution: o.caution ?? 0.5, generosity: 0.3 }, ...well });
  const bea = addPerson(s, 'Bea', o.mate ? 41.5 : 80.5, o.mate ? 26.5 : 60.5, { age: 38, ...(o.mate ? { hh: ada.hhId } : {}), ...well });
  const tam = addPerson(s, 'Tam', 60.5, 40.5, { age: 30, traits: { generosity: 0.2, caution: 0.2 }, ...well });
  const wyn = addPerson(s, 'Wyn', 62.5, 40.5, { age: 30, ...well });
  const hut = building(s, 'hut', 40, 28, ada.hhId, o.stock ?? { dried_fish: 10 });
  const w = done(s);
  w.tick = 10 * DAY + 900;
  for (const p of [ada, bea, tam, wyn]) p.nextThink = 1e9;
  return { w, ada, bea, tam, wyn, hut };
}
const at = (p: Person, x: number, y: number): void => { p.x = p.px = x; p.y = p.py = y; };
const look = (w: World, p: Person): void => { rebuildMobileGrid(w); perceive(w, p); };
const count = (w: World, p: Person, b: Building): void => observe(w, p, b) as unknown as void;
const eat = (w: World, p: Person, b: Building, n: number): void => { transfer(w, b.store.items, p.inv, carryCap(w, p), 'dried_fish', n, 'building:' + b.id, 'person:' + p.id, 'eat from store'); };
/** Food goes while Ada is away: she counts, `during` happens, and she counts again. */
function away(w: World, ada: Person, hut: Building, during: () => void, span = 600): void {
  count(w, ada, hut);
  w.tick += span / 2;
  during();
  w.tick += span / 2;
  count(w, ada, hut);
}
const steal = (w: World, tam: Person, hut: Building, n = 3): void => { eat(w, tam, hut, n); onTheft(w, tam, hut, n); };

describe('noticing', () => {
  it('a theft nobody saw is found as missing food, with no name and no word of theft', () => {
    const { w, ada, tam, hut } = scene();
    at(tam, 41, 27);
    at(ada, 70, 60);
    count(w, ada, hut); // out of sight of the inside: nothing is counted
    at(ada, 40.5, 26.5);
    away(w, ada, hut, () => steal(w, tam, hut));
    expect(ada.missing).toMatchObject({ id: hut.id, n: 3, counted: 10, found: 7, asked: [], worried: w.tick });
    expect(ada.missing!.name).toBeUndefined();
    const said = [...ada.log.map((l) => l.text), ...w.events.map((e) => e.text), ...householdHistory(w, ada)].filter((t) => /missing|account/.test(t));
    expect(said.length).toBeGreaterThan(2);
    expect(said.join(' ')).not.toMatch(/stole|theft|thief|Tam/);
  });

  it('two looks close together, an old count, and a glance at somebody else\'s store say nothing', () => {
    for (const span of [COUNT_GAP - 2, DAY + 2]) {
      const { w, ada, tam, hut } = scene();
      away(w, ada, hut, () => steal(w, tam, hut, 6), span);
      expect(ada.missing).toBeUndefined();
    }
    const { w, bea, tam, hut } = scene();
    away(w, bea, hut, () => steal(w, tam, hut, 6));
    expect(bea.missing).toBeUndefined();
  });

  it('what she took herself, what turned, and her housemates\' ordinary share raise nothing', () => {
    const own = scene();
    away(own.w, own.ada, own.hut, () => { eat(own.w, own.ada, own.hut, 4); own.ada.homeUse = [{ at: own.w.tick, id: own.hut.id, n: 4, how: 'ate' }]; });
    expect(own.ada.missing).toBeUndefined();
    // 20 berries over a day: about two thirds turn, by the rate the world itself uses
    const spoil = scene({ stock: { berries: 20 } });
    away(spoil.w, spoil.ada, spoil.hut, () => consume(spoil.w, spoil.hut.store.items, 'berries', 13, 'stored food spoiled'), DAY - 100);
    expect(spoil.ada.missing).toBeUndefined();
    const meal = scene({ mate: true });
    away(meal.w, meal.ada, meal.hut, () => eat(meal.w, meal.bea, meal.hut, 2));
    expect(meal.ada.missing).toBeUndefined();
  });

  it('grain gone from a household that keeps animals is feed', () => {
    const { w, ada, hut } = scene({ stock: { grain: 10 } });
    ada.beliefs[9999] = { id: 9999, kind: 'livestock', x: 40, y: 30, amount: 0, max: 0, seen: w.tick, src: 'seen', from: 0, learned: w.tick, sheep: { hhId: ada.hhId } } as never;
    ada.bykind.livestock = [9999];
    away(w, ada, hut, () => consume(w, hut.store.items, 'grain', 6, 'livestock feed'));
    expect(ada.missing).toBeUndefined();
  });

  it('nothing is noticed at 358, in an authored world, or with the switch thrown, and nothing is written', () => {
    for (const change of ['358', 'authored', 'switch']) {
      const { w, ada, tam, hut } = scene({ version: change === '358' ? 358 : 360 });
      if (change === 'authored') w.settings = { ...w.settings, dynamics: 'authored' };
      const restore = change === 'switch' ? parseIntervention('rich-no-found-missing').install!() : undefined;
      if (change === 'switch') expect(foundMissingOn()).toBe(false);
      away(w, ada, hut, () => steal(w, tam, hut));
      tendMissing(w, ada);
      for (const p of w.persons) expect([p.missing, p.missingPast, p.homeUse, p.heard?.some((r) => r.store)].filter(Boolean)).toEqual([]);
      restore?.();
    }
  });
});

describe('asking at home', () => {
  it('a housemate who had it says so and that ends it, with nobody suspected', () => {
    const { w, ada, bea, hut } = scene({ mate: true });
    away(w, ada, hut, () => { eat(w, bea, hut, 5); bea.homeUse = [{ at: w.tick, id: hut.id, n: 5, how: 'ate' }]; });
    expect(ada.missing).toMatchObject({ n: 5, asked: [] });
    expect(ada.missing!.worried).toBeUndefined();
    expect(missingAsk(w, ada, bea)?.kind).toBe('mate');
    expect(speakMissing(w, ada, bea)?.reply).toBe('That was me. I had 5.');
    expect(ada.missing).toBeUndefined();
    expect(ada.missingPast).toMatchObject({ end: 'housemate', who: bea.id, worried: false });
    expect(w.events.some((e) => /missing/.test(e.text))).toBe(false);
  });

  it('a housemate who had most of it explains it, though a little more turned than she expected', () => {
    const { w, ada, bea, hut } = scene({ mate: true });
    away(w, ada, hut, () => { eat(w, bea, hut, 3); consume(w, hut.store.items, 'dried_fish', 2, 'stored food spoiled'); bea.homeUse = [{ at: w.tick, id: hut.id, n: 3, how: 'ate' }]; });
    expect(ada.missing!.n).toBe(5);
    speakMissing(w, ada, bea);
    expect(ada.missingPast).toMatchObject({ end: 'housemate', who: bea.id, worried: false });
  });

  it('nobody is worried while a housemate is still to be asked, and it lapses if they never are', () => {
    const { w, ada, tam, hut } = scene({ mate: true });
    away(w, ada, hut, () => steal(w, tam, hut, 5));
    w.tick += DAY;
    tendMissing(w, ada);
    expect(ada.missing!.worried).toBeUndefined();
    w.tick += DAY;
    tendMissing(w, ada);
    expect(ada.missing).toBeUndefined();
    expect(ada.missingPast).toMatchObject({ end: 'lapsed', worried: false });
  });

  it('a child at home is waited for, but not for ever', () => {
    const { w, ada, bea, tam, hut } = scene({ mate: true });
    bea.birthTick = w.tick; // an infant, who will never answer
    away(w, ada, hut, () => steal(w, tam, hut, 5));
    expect(ada.missing).toBeDefined();
    expect(ada.missing!.worried).toBeUndefined();
    w.tick += ASK_FOR + 1;
    tendMissing(w, ada);
    expect(ada.missing!.worried).toBe(w.tick);
  });

  it('a housemate who knows nothing leaves a worry, which lapses in its time', () => {
    const { w, ada, bea, tam, hut } = scene({ mate: true });
    away(w, ada, hut, () => steal(w, tam, hut, 5));
    expect(speakMissing(w, ada, bea)?.reply).toBe('Not me. I took nothing.');
    expect(ada.missing!.worried).toBe(w.tick);
    expect(speakMissing(w, ada, bea)).toBeNull(); // asked once
    w.tick += WORRY_LIFE + 1;
    tendMissing(w, ada);
    expect(ada.missingPast).toMatchObject({ end: 'lapsed', worried: true });
  });

  it('a store that stops being theirs closes it', () => {
    const { w, ada, tam, hut } = scene();
    away(w, ada, hut, () => steal(w, tam, hut));
    ada.beliefs[hut.id].hh = 0;
    tendMissing(w, ada);
    expect(ada.missingPast?.end).toBe('moved');
  });
});

/** Tam takes food while Wyn watches; Ada is away. */
function witnessed(o: Parameters<typeof scene>[0] = {}) {
  const s = scene(o);
  at(s.tam, 41.5, 27.5);
  at(s.wyn, 43.5, 26.5);
  at(s.bea, 80, 60);
  count(s.w, s.ada, s.hut);
  at(s.ada, 80, 62);
  s.w.tick += 300;
  steal(s.w, s.tam, s.hut);
  s.w.tick += 300;
  at(s.ada, 40.5, 26.5);
  count(s.w, s.ada, s.hut);
  return s;
}

describe('a name', () => {
  it('comes only from somebody who holds the story, and only then may that person be asked', () => {
    const { w, ada, tam, wyn, hut } = witnessed();
    expect(wyn.heard?.find((r) => r.kind === 'thief')).toMatchObject({ about: tam.id, store: hut.id });
    expect(missingAsk(w, ada, tam)?.kind).toBe('neighbour'); // Tam is one neighbour among others until somebody names him
    expect(speakMissing(w, ada, wyn)?.reply).toBe('I saw Tam.');
    expect(ada.missing!.name).toMatchObject({ id: tam.id, by: wyn.id, how: 'taking' });
    expect(missingAsk(w, ada, tam)?.kind).toBe('name');
  });

  it('asked, he owns up and gives back what he can', () => {
    const { w, ada, tam, wyn } = witnessed();
    tam.traits.generosity = 0.9;
    speakMissing(w, ada, wyn);
    const had = foodUnits(tam.inv);
    expect(had).toBe(3);
    expect(speakMissing(w, ada, tam)?.reply).toContain('Take this back');
    expect(foodUnits(ada.inv)).toBe(2);
    expect(ada.missingPast).toMatchObject({ end: 'owned-up', who: tam.id });
    expect(ada.relations[tam.id].grievance).toBeNull();
    expect(conservationReport(w).ok).toBe(true);
  });

  it('asked, he denies it, and she still does not know', () => {
    const { w, ada, tam, wyn } = witnessed();
    relOf(ada, wyn.id).trust = 40;
    speakMissing(w, ada, wyn);
    expect(speakMissing(w, ada, tam)?.reply).toBe('It was not me.');
    expect(ada.missing!.name!.raised).toBe(w.tick);
    expect(ada.relations[tam.id].grievance?.detail).toBe('Wyn told me Tam took food from our store, and Tam says not');
    expect(householdHistory(w, ada).join(' ')).toContain('Suspects Tam, who says it was not them');
    expect(householdHistory(w, ada).join(' ')).toContain('Not known to be true');
    expect(speakMissing(w, ada, tam)).toBeNull(); // asked once
  });

  it('a sighting beside the store can name the wrong person, and a housemate\'s word later clears them', () => {
    const { w, ada, bea, tam, wyn, hut } = scene({ mate: true });
    ada.traits.generosity = 0.2;
    away(w, ada, hut, () => {
      eat(w, bea, hut, 5);
      bea.homeUse = []; // Bea does not recall it when first asked
      at(tam, 41.5, 27.4); at(wyn, 43.5, 26.5);
      look(w, wyn);
    });
    speakMissing(w, ada, bea);
    expect(ada.missing!.worried).toBeDefined();
    relOf(ada, tam.id).trust = 0;
    expect(speakMissing(w, ada, wyn)?.reply).toBe('I saw Tam near there. I cannot say more.');
    speakMissing(w, ada, tam);
    expect(ada.missing!.name?.raised).toBeDefined();
    const doubted = ada.relations[tam.id].trust;
    expect(doubted).toBeLessThan(0);
    // a second housemate, never asked before, had it
    const cy = wyn; cy.hhId = ada.hhId; w.households.find((h) => h.id === ada.hhId)!.members.push(cy.id);
    ada.missing!.asked = ada.missing!.asked.filter((id) => id !== cy.id);
    cy.homeUse = [{ at: ada.missing!.at - 10, id: hut.id, n: 5, how: 'ate' }];
    speakMissing(w, ada, cy);
    expect(ada.missingPast).toMatchObject({ end: 'housemate', who: cy.id, worried: true });
    expect(ada.relations[tam.id].trust).toBeGreaterThan(doubted);
    expect(ada.log.some((l) => l.text === 'I was wrong to suspect Tam.')).toBe(true);
  });

  it('somebody who was given the food says so', () => {
    const { w, ada, tam, wyn, hut, bea } = scene();
    away(w, ada, hut, () => { eat(w, tam, hut, 3); tam.homeUse = [{ at: w.tick, id: hut.id, n: 3, how: 'given', who: bea.id }]; at(tam, 41.5, 27.4); at(wyn, 43.5, 26.5); look(w, wyn); });
    speakMissing(w, ada, wyn);
    expect(speakMissing(w, ada, tam)?.reply).toBe('Bea gave me some.');
    expect(ada.missingPast).toMatchObject({ end: 'given', who: tam.id });
  });

  it('nobody accuses a friend on a sighting, or somebody they know has died', () => {
    const { w, ada, tam, wyn, hut } = scene();
    Object.assign(relOf(ada, tam.id), { affinity: 60, trust: 60 });
    away(w, ada, hut, () => { steal(w, tam, hut); at(tam, 41.5, 27.4); at(wyn, 43.5, 26.5); look(w, wyn); });
    wyn.heard = [];
    speakMissing(w, ada, wyn);
    expect(ada.missing!.name).toBeUndefined();
    ada.missing!.name = { id: tam.id, by: wyn.id, at: w.tick, how: 'taking' };
    ada.relations[tam.id].deathKnown = { learned: w.tick, source: 'told', via: wyn.id };
    tendMissing(w, ada);
    expect(ada.missing!.name).toBeUndefined();
  });

  it('a retold story still says which store', () => {
    const { w, wyn, bea, hut } = witnessed();
    at(bea, wyn.x + 1, wyn.y);
    for (let i = 0; i < 40 && !bea.heard?.some((r) => r.kind === 'thief'); i++) { w.tick += 16; shareRumour(w, wyn, bea); }
    expect(bea.heard?.find((r) => r.kind === 'thief')).toMatchObject({ store: hut.id, hops: 1 });
  });
});

describe('what she does about it', () => {
  it('goes to a neighbour, asks aloud in an ordinary conversation, and hears the answer', () => {
    const { w, ada, tam, wyn } = witnessed();
    at(tam, 90, 60);
    look(w, ada);
    const o = generateOptions(w, ada, true).options.find((x) => x.key.endsWith(':missing'));
    expect(o?.label).toBe('Ask Wyn about the missing food');
    let act = o!.make!()!;
    startActivity(w, ada, act);
    const heard: string[] = [];
    for (let i = 0; i < 700 && !ada.missing!.name; i++) {
      if (!ada.activity) { at(ada, 42.4, 26.5); ada.cooldowns = {}; look(w, ada); act = generateOptions(w, ada, true).options.find((x) => x.key.endsWith(':missing'))?.make?.() ?? act; startActivity(w, ada, act); }
      ada.nextThink = wyn.nextThink = 1e9;
      stepWorld(w);
      for (const p of [ada, wyn]) if (p.speech && heard.at(-1) !== p.speech.text) heard.push(p.speech.text);
    }
    for (let i = 0; i < 20; i++) { stepWorld(w); if (wyn.speech) heard.push(wyn.speech.text); }
    expect(ada.missing!.name).toMatchObject({ id: tam.id, how: 'taking' });
    expect(heard).toContain('Food is missing from our store. Did you see anybody there?');
    expect(heard).toContain('I saw Tam.');
  });

  it('a careful person goes back to look at the store, and a quiet store ends the worry', () => {
    const { w, ada, tam, hut } = scene({ caution: 0.9 });
    away(w, ada, hut, () => steal(w, tam, hut));
    at(ada, 52.5, 40.5);
    w.tick += DAY / 2;
    const o = generateOptions(w, ada, true).options.find((x) => x.key === 'look_in:' + hut.id);
    expect(o?.label).toBe('Look in on our store');
    startActivity(w, ada, o!.make!()!);
    expect(ada.missing!.looked).toBe(w.tick);
    const before = ada.missing!.looks;
    for (let i = 0; i < 500 && ada.missing!.looks === before; i++) { ada.nextThink = 1e9; ada.needs.hunger = ada.needs.thirst = 90; stepWorld(w); }
    expect(ada.missing!.looks).toBe(before + 1);
    for (let i = 0; i < 5 && ada.missing; i++) { w.tick += 500; compareCounts(w, ada, hut, ada.beliefs[hut.id], { dried_fish: 7 }); }
    expect(ada.missingPast?.end).toBe('quiet');
  });
});

describe('the removal arm', () => {
  it('runs an ordinary world at 360 exactly as 358 runs it', () => {
    const run = (rulesVersion: number): string => {
      const w = createWorld({ ...currentWorldSettings('normal', 'river', { immigration: true }), rulesVersion });
      while (w.tick < 3 * DAY) stepWorld(w);
      w.settings = { ...w.settings, rulesVersion: 358 };
      return serializeWorld(w);
    };
    const before = run(358);
    const restore = parseIntervention('rich-no-found-missing').install!();
    const removed = run(360);
    restore();
    expect(removed).toBe(before);
    expect(run(360)).not.toBe(before); // the part is really there when it is on
  }, 180000);
});

describe('a save', () => {
  it('taken in the middle of the matter continues the same, byte for byte', () => {
    const { w, ada, wyn, tam } = witnessed();
    speakMissing(w, ada, wyn);
    expect(ada.missing!.name?.id).toBe(tam.id);
    const raw = serializeWorld(w), back = deserializeWorld(raw);
    expect(serializeWorld(back)).toBe(raw);
    for (const x of [w, back]) for (const p of x.persons) p.nextThink = x.tick;
    for (let i = 0; i < 600; i++) { stepWorld(w); stepWorld(back); }
    expect(deepHash(back)).toBe(deepHash(w));
    expect(serializeWorld(back)).toBe(serializeWorld(w));
  });

  it('with a bad record, too long a list, or the record in an older world is refused', () => {
    const tamper = (f: (p: Person, w: World) => void): (() => World) => { const { w, ada, wyn } = witnessed(); speakMissing(w, ada, wyn); f(ada, w); return () => deserializeWorld(serializeWorld(w)); };
    expect(tamper(() => {})).not.toThrow();
    for (const f of [
      (p) => { p.missing!.n = -1; }, (p) => { p.missing!.found = p.missing!.counted + 1; }, (p, w) => { p.missing!.at = w.tick + 5; },
      (p) => { p.missing!.asked = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((x) => x + 500); }, (p) => { p.missing!.name!.how = 'seen' as never; },
      (p) => { (p.missing as unknown as Record<string, number>).thief = 3; },
      (p, w) => { p.homeUse = Array.from({ length: USE_MAX + 1 }, () => ({ at: w.tick, id: 5, n: 1, how: 'ate' as const })); },
      (_p, w) => { w.settings = { ...w.settings, rulesVersion: 358 }; },
    ] as ((p: Person, w: World) => void)[]) expect(tamper(f)).toThrow(/missing food|Invalid/);
  });
});
