// Rules 317: the links already on the person card are kept where other memories are kept, and the room at a
// fire, a lean-to and a hut is the room the tables already named. Every situation here is STAGED.
import { deepHash } from './helpers/golden';
import { describe, expect, it } from 'vitest';
import { newActivity, startActivity, stepActivity } from '../src/sim/activities';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { createSite } from '../src/sim/buildings';
import { newCart } from '../src/sim/carts';
import { replyHeld, validateChildTalk } from '../src/sim/child_talk_316';
import { BUILD_DEF, DAY, NEED_LOW } from '../src/sim/constants';
import { generateOptions } from '../src/sim/decision';
import { claimPlot, claimSlot, claimUnits } from '../src/sim/economy';
import { FIRE_COMPANY_MAX, FIRE_TICKS, eveningFireWork, setEvening } from '../src/sim/evening_fire';
import { createPlot } from '../src/sim/farming';
import { homeCapacity, occupancy } from '../src/sim/habitation';
import { auditOpportunities, describeEntity, describePerson } from '../src/sim/inspect';
import { perceive } from '../src/sim/perception';
import { finishVarietyPlay } from '../src/sim/play';
import { relOf } from '../src/sim/relations';
import { clearanceBlocker } from '../src/sim/retire_lean_to';
import { AUDIT_LINKS_FROM, CURRENT_RULES_VERSION } from '../src/sim/rulesversion';
import { socialGravityStep } from '../src/sim/social_gravity';
import { abortConversationFor, updateConversations } from '../src/sim/social';
import { makeSource } from '../src/sim/sources';
import type { Activity, Conversation, Meal, Person, World } from '../src/sim/types';
import { hashWorld } from '../src/sim/world';
import { handoverFace } from '../src/render/tells';
import { addPerson, building, done, learn, stage, type Stage } from './helpers/kit';

function rich(name: string, version = AUDIT_LINKS_FROM): Stage {
  const s = stage(name);
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: version };
  return s;
}

function act(partial: Partial<Activity> & Pick<Activity, 'kind' | 'targetId' | 'targetType'>): Activity {
  return {
    id: 1, label: partial.kind, goal: 'staged', need: null, phase: 'work',
    tx: 0, ty: 0, spotX: 0, spotY: 0, item: null, amount: 0, start: 0, minCommit: 0,
    expire: 1e9, progress: 0, pprogress: 0, duration: 10, cycle: 0, path: [], pi: 0,
    pathTries: 0, stuck: 0, lastX: 0, lastY: 0, claims: [], utility: 1, blocked: '',
    data: {}, ...partial,
  };
}

function chat(w: World, a: Person, b: Person, data: Conversation['data'] = {}): Conversation {
  const c: Conversation = {
    id: w.nextId++, a: a.id, b: b.id, purpose: 'chat', start: w.tick, phase: 1, nextAt: w.tick + 20,
    end: 0, requestId: 0, data,
  };
  w.conversations.push(c);
  a.convId = c.id;
  b.convId = c.id;
  return c;
}

function meal(w: World, host: Person, placeId: number): Meal {
  const m: Meal = {
    id: w.nextId++, host: host.id, placeId, placeName: 'a place', x: 1, y: 1,
    created: w.tick, at: w.tick + 10, invited: [], accepted: [], arrived: [], ate: [], missed: {},
    table: {}, servings: 0, reserved: 0, status: 'gathering', end: '',
  };
  w.meals.push(m);
  return m;
}

describe('rules 318 stays supported', () => {
  it('is registered', () => {
    expect(CURRENT_RULES_VERSION).toBeGreaterThanOrEqual(318);
    expect(AUDIT_LINKS_FROM).toBe(317);
  });
});

describe('a loaded world drops dangling refs and recounts claims', () => {
  it('keeps a consistent world byte for byte', () => {
    const s = rich('audit-round');
    addPerson(s, 'Ada', 20, 20, { age: 30 });
    addPerson(s, 'Bea', 21, 20, { age: 30 });
    done(s);
    const raw = serializeWorld(s.w);
    const loaded = deserializeWorld(raw);
    expect(deepHash(loaded)).toBe(deepHash(s.w));
    expect(serializeWorld(loaded)).toBe(raw);
  });

  it('clears dangling talks and meals, keeps work aimed at something gone, and recounts reserves', () => {
    const s = rich('audit-dirty');
    const ada = addPerson(s, 'Ada', 20, 20, { age: 30 });
    const bea = addPerson(s, 'Bea', 21, 20, { age: 30 });
    const cam = addPerson(s, 'Cam', 22, 20, { age: 30 });
    const dee = addPerson(s, 'Dee', 23, 20, { age: 30 });
    const eve = addPerson(s, 'Eve', 24, 20, { age: 30 });
    const hall = building(s, 'hall', 30, 30);
    done(s);
    const w = s.w;
    const kept = chat(w, ada, bea);
    ada.speech = { text: 'a real talk', until: w.tick + 40, kind: 'say' };
    const duplicate: Conversation = { ...kept, data: { ...kept.data } };
    w.conversations.push(duplicate);
    const orphanId = w.nextId++;
    w.conversations.push({ ...kept, id: orphanId, a: 9_999_999, b: bea.id, data: {} });
    cam.convId = orphanId;
    cam.speech = { text: 'nobody there', until: w.tick + 40, kind: 'say' };
    dee.convId = 0;
    dee.speech = { text: 'a child is born', until: w.tick + 40, kind: 'happy' };
    const keptMeal = meal(w, ada, hall.id);
    meal(w, ada, 9_999_998);
    const fireMeal = meal(w, ada, 9_999_997);
    fireMeal.placeName = 'the fire';
    const remembered = meal(w, ada, 9_999_996);
    remembered.status = 'done';
    const gone = w.nextId++;
    ada.activity = act({ kind: 'haul', targetId: gone, targetType: 'building' });
    bea.activity = act({ kind: 'sleep', targetId: 0, targetType: '' });
    cam.suspended = act({ kind: 'haul', targetId: gone, targetType: 'building' });
    dee.activity = act({ kind: 'wander', targetId: 424_242, targetType: 'tile' });
    const occId = w.nextId++;
    eve.activity = act({ kind: 'attend', targetId: occId, targetType: 'occasion' });
    const missingOccasion = w.nextId++;
    eve.suspended = act({ kind: 'attend', targetId: missingOccasion, targetType: 'occasion' });
    w.occasions = [{
      id: occId, kind: 'market', placeId: hall.id, placeName: 'the ground', x: 30, y: 30,
      called: w.tick, at: w.tick, until: w.tick + 100, about: [], attended: [], status: 'called', end: '',
    }];
    const tree = makeSource(w, 'tree', 28, 28, 20);
    claimUnits(w, ada.id, tree, 2, 500);
    claimUnits(w, bea.id, tree, 1, 500);
    tree.reserved = 99;
    const site = createSite(w, 'hut', 26, 26, ada.hhId, ada.id);
    claimSlot(w, ada.id, site, 500);
    const plot = createPlot(w, 25, 25, ada.hhId);
    claimPlot(w, ada.id, plot, 500);
    plot.claimedBy = 0;

    const loaded = deserializeWorld(serializeWorld(w));
    const person = (name: string) => loaded.persons.find((p) => p.name === name)!;
    const A = person('Ada');
    const B = person('Bea');
    const C = person('Cam');
    const D = person('Dee');
    const E = person('Eve');
    expect(loaded.conversations.map((c) => c.id)).toEqual([kept.id]);
    expect(A.convId).toBe(kept.id);
    expect(B.convId).toBe(kept.id);
    expect(A.speech?.text).toBe('a real talk');
    expect(C.convId).toBe(0);
    expect(C.speech).toBeNull();
    expect(D.convId).toBe(0);
    expect(D.speech?.text).toBe('a child is born');
    expect(loaded.meals.map((m) => m.id)).toEqual([keptMeal.id, fireMeal.id, remembered.id]);
    // The haul, the tile, and both attend activities stay. Gather and attend end a missing target themselves;
    // clearing the activity on load is what made a saved world diverge from the one that was not loaded.
    expect(A.activity?.kind).toBe('haul');
    expect(A.activity?.targetId).toBe(gone);
    expect(B.activity?.targetId).toBe(0);
    expect(C.suspended?.kind).toBe('haul');
    expect(C.suspended?.targetId).toBe(gone);
    expect(D.activity?.targetType).toBe('tile');
    expect(E.activity?.targetId).toBe(occId);
    expect(E.suspended?.targetId).toBe(missingOccasion);
    expect(loaded.sources.find((src) => src.type === 'tree')?.reserved).toBe(3);
    expect(loaded.plots.find((pl) => pl.x === 25)?.claimedBy).toBe(A.id);
  });

  it('refuses a reservation that names nothing, two claims on one plot, and a reservations field that is not a map', () => {
    const s = rich('audit-reserve');
    const ada = addPerson(s, 'Ada', 20, 20, { age: 30 });
    const bea = addPerson(s, 'Bea', 21, 20, { age: 30 });
    done(s);
    const tree = makeSource(s.w, 'tree', 28, 28, 20);
    claimUnits(s.w, ada.id, tree, 1, 100);
    s.w.reservations.set(s.w.nextId++, { id: s.w.nextId, owner: ada.id, kind: 'unit', target: 9_999_991, amount: 1, expires: 100 });
    expect(() => deserializeWorld(serializeWorld(s.w))).toThrow(/not in the world/);

    const s2 = rich('audit-plots');
    const a2 = addPerson(s2, 'Ada', 20, 20, { age: 30 });
    const b2 = addPerson(s2, 'Bea', 21, 20, { age: 30 });
    done(s2);
    const plot = createPlot(s2.w, 25, 25, a2.hhId);
    claimPlot(s2.w, a2.id, plot, 100);
    s2.w.reservations.set(s2.w.nextId++, { id: s2.w.nextId, owner: b2.id, kind: 'plot', target: plot.id, amount: 1, expires: 100 });
    expect(() => deserializeWorld(serializeWorld(s2.w))).toThrow(/two claims on one plot/);

    const raw = JSON.parse(serializeWorld(s.w)) as { world: { reservations: unknown } };
    raw.world.reservations = [];
    expect(() => deserializeWorld(JSON.stringify(raw))).toThrow(/invalid save: reservations/);
  });

  it('refuses child talk whose people are not both in it, after the topic check', () => {
    const s = rich('audit-kid-save', 315);
    const ada = addPerson(s, 'Ada', 20, 20, { age: 8 });
    const bea = addPerson(s, 'Bea', 21, 20, { age: 8 });
    done(s);
    s.w.conversations.push({
      id: 50, a: ada.id, b: bea.id, purpose: 'chat', start: 0, phase: 0, nextAt: 0, end: 0, requestId: 0,
      data: { kidTopic: 'play' },
    });
    expect(() => validateChildTalk(s.w)).toThrow(/Unsupported child talk/);
    s.w.settings = { ...s.w.settings, rulesVersion: 317 };
    s.w.conversations[0].data = { kidTopic: 'nope' };
    expect(() => validateChildTalk(s.w)).toThrow(/Invalid child talk/);
    s.w.conversations[0].data = { kidTopic: 'play' };
    expect(() => validateChildTalk(s.w)).toThrow(/Invalid child talk/);
    ada.convId = 50;
    bea.convId = 50;
    expect(() => validateChildTalk(s.w)).not.toThrow();
    bea.alive = false;
    expect(() => validateChildTalk(s.w)).toThrow(/Invalid child talk/);
  });
});

describe('lean-to occupancy and the room the tables name', () => {
  it('counts sleep and warmth at a lean-to, three at most, and ignores Building.inside', () => {
    const s = rich('audit-occ', 273);
    const p = addPerson(s, 'Ada', 40.5, 40.5, { age: 30 });
    const old = building(s, 'lean_to', 40, 38, p.hhId);
    const home = building(s, 'hut', 46, 38, p.hhId);
    const hh = s.w.households.find((h) => h.id === p.hhId)!;
    hh.homeId = home.id;
    old.condition = 40;
    done(s);
    learn(s.w, p, old, home);
    old.inside = [1, 2, 3, 4];
    expect(occupancy(s.w, old)).toEqual([]);
    expect(clearanceBlocker(s.w, p, old)).toBeUndefined();

    const names = ['Bea', 'Cam', 'Dee', 'Eve', 'Fay', 'Gia'] as const;
    const people = names.map((name, i) => addPerson(s, name, 14 + i, 24, { age: 30, hh: p.hhId }));
    const [bea, cam, dee, eve, fay, gia] = people;
    const sleepAt = (q: Person) => { q.activity = act({ kind: 'sleep', targetId: old.id, targetType: 'building' }); };
    sleepAt(bea);
    cam.activity = act({ kind: 'rest', targetId: old.id, targetType: 'building', need: 'warmth', data: { vigil: true } });
    dee.activity = act({ kind: 'rest', targetId: old.id, targetType: 'building', need: 'warmth' });
    sleepAt(eve);
    sleepAt(fay);
    sleepAt(gia);
    expect(occupancy(s.w, old).map((q) => q.name)).toEqual(['Bea', 'Dee', 'Eve']);
    expect(clearanceBlocker(s.w, p, old)).toBe('the old shelter is still in use');
    old.condition = 0;
    expect(occupancy(s.w, old)).toEqual([]);
  });

  it('a hut holds six from 317 and four before that; a house stays eight', () => {
    const s = rich('audit-cap');
    const p = addPerson(s, 'Ada', 20, 20, { age: 30 });
    const hut = building(s, 'hut', 24, 24, p.hhId);
    const house = building(s, 'house', 30, 24, p.hhId);
    const lean = building(s, 'lean_to', 34, 24, p.hhId);
    done(s);
    expect(homeCapacity(s.w, hut)).toBe(BUILD_DEF.hut.sleepers);
    expect(homeCapacity(s.w, house)).toBe(8);
    expect(homeCapacity(s.w, lean)).toBe(BUILD_DEF.lean_to.sleepers);
    s.w.settings = { ...s.w.settings, rulesVersion: 316 };
    expect(homeCapacity(s.w, hut)).toBe(4);
    expect(homeCapacity(s.w, house)).toBe(8);
    expect(homeCapacity(s.w, lean)).toBe(4);
    s.w.settings = { ...s.w.settings, rulesVersion: 317 };
    for (let i = 0; i < 6; i++) addPerson(s, 'Kin' + i, 20, 21 + i * 0.1, { age: 10, hh: p.hhId });
    expect(homeCapacity(s.w, hut)).toBe(7);
  });

  it('offers no further sleep or warmth once three people are already at the lean-to', () => {
    const bed = (version: number) => {
      const s = rich('audit-bed-' + version, version);
      const p = addPerson(s, 'Ada', 20, 30, { age: 30, energy: 15, hunger: 80, thirst: 80 });
      p.needs.warmth = 20;
      const lean = building(s, 'lean_to', 22, 30, p.hhId);
      const others = [0, 1, 2].map((i) => addPerson(s, 'S' + i, 23, 30 + i, { age: 30, hh: p.hhId }));
      done(s);
      learn(s.w, p, lean);
      for (const q of others) q.activity = act({ kind: 'sleep', targetId: lean.id, targetType: 'building' });
      const keys = generateOptions(s.w, p, true, true).options.map((o) => o.key);
      return { keys, id: lean.id };
    };
    const full = bed(317);
    expect(full.keys.some((k) => k === `sleep:${full.id}` || k === `rest:home:${full.id}`)).toBe(false);
    const open = bed(316);
    expect(open.keys).toContain(`sleep:${open.id}`);
    expect(open.keys).toContain(`rest:home:${open.id}`);
  });
});

describe('the evening fire stops at four', () => {
  const EVENING = DAY + Math.round(0.36 * DAY);

  function company(version: number, sitting: number) {
    const s = rich('audit-fire-' + version + '-' + sitting, version);
    s.w.tick = EVENING;
    const ada = addPerson(s, 'Ada', 40, 30, { age: 35 });
    const others = [0, 1, 2, 3].map((i) => addPerson(s, 'P' + i, 41, 31, { age: 34, hh: ada.hhId }));
    const fire = building(s, 'fire', 46, 28);
    fire.fuel = 80;
    done(s);
    for (const p of [ada, ...others]) {
      p.needs = { hunger: 95, thirst: 95, energy: 90, warmth: 95, safety: 95, social: 50 };
      learn(s.w, p, fire);
      perceive(s.w, p);
    }
    for (const q of others.slice(0, sitting)) {
      q.x = fire.x + 1.5;
      q.y = fire.y + 2.5;
      const a = newActivity(s.w, q, {
        kind: 'wander', label: 'Sitting by the fire', goal: 'to sit in company',
        spotX: q.x, spotY: q.y, tx: q.x, ty: q.y, utility: 20, minCommit: 90, maxTicks: 600,
      })!;
      a.data.evening = 'fire';
      a.data.fireId = fire.id;
      startActivity(s.w, q, a);
    }
    perceive(s.w, ada);
    const keys = generateOptions(s.w, ada, true, true).options.map((o) => o.key);
    return keys;
  }

  it('refuses a fifth sitter from 317 and still offers the fire at 316', () => {
    setEvening(true);
    expect(company(317, FIRE_COMPANY_MAX).some((k) => k === 'evening:fire')).toBe(false);
    expect(company(317, FIRE_COMPANY_MAX - 1)).toContain('evening:fire');
    expect(company(316, FIRE_COMPANY_MAX)).toContain('evening:fire');
    setEvening(true);
  });
});

describe('favor, play and a child topic stay on the record from 317', () => {
  it('a lapsed kindness leaves a history line and no affinity change', () => {
    const run = (version: number) => {
      const s = rich('audit-warmth-' + version, version);
      const ada = addPerson(s, 'Ada', 20, 20, { age: 30 });
      const bea = addPerson(s, 'Bea', 21, 20, { age: 30 });
      done(s);
      const r = relOf(ada, bea.id);
      r.affinity = 3;
      r.history = [1, 2, 3, 4, 5, 6].map((n) => ({ tick: n, text: 'older ' + n }));
      r.favorWarmth = { until: s.w.tick + 10, strength: 4 };
      s.w.tick = r.favorWarmth.until;
      socialGravityStep(s.w);
      return r;
    };
    const now = run(317);
    expect(now.favorWarmth).toBeUndefined();
    expect(now.affinity).toBe(3);
    expect(now.history).toHaveLength(6);
    expect(now.history[0].text).toBe('older 2');
    expect(now.history[5].text).toBe('a recent kindness wore off');
    const card = rich('audit-warmth-card', 317);
    const ada = addPerson(card, 'Ada', 20, 20, { age: 30 });
    const bea = addPerson(card, 'Bea', 21, 20, { age: 30 });
    done(card);
    const live = relOf(ada, bea.id);
    live.familiarity = 0;
    live.favorWarmth = { until: card.w.tick + DAY, strength: 4 };
    const before = hashWorld(card.w);
    const view = describePerson(card.w, ada.id);
    expect(hashWorld(card.w)).toBe(before);
    expect(view!.relationships.find((x) => x.id === bea.id)?.favorWarmth).toMatch(/a recent kindness, for \d+ more day/);
    const old = run(314);
    expect(old.favorWarmth).toBeUndefined();
    expect(old.affinity).toBe(3);
    expect(old.history.map((h) => h.text)).not.toContain('a recent kindness wore off');
  });

  it('finishing a game beside someone adds familiarity from 317 only', () => {
    const play = (version: number, apart: number) => {
      const s = rich('audit-play-' + version + '-' + apart, version);
      const a = addPerson(s, 'Ann', 20, 20, { age: 8, inv: { berries: 2 } });
      const b = addPerson(s, 'Bea', 20 + apart, 20, { age: 8, inv: { berries: 1 } });
      done(s);
      const before = JSON.stringify(a.inv) + JSON.stringify(b.inv);
      const fam = a.relations[b.id]?.familiarity ?? 0;
      const aff = a.relations[b.id]?.affinity ?? 0;
      finishVarietyPlay(s.w, a, 'tag', b.id);
      return { fam: a.relations[b.id]?.familiarity ?? 0, aff: a.relations[b.id]?.affinity ?? 0, note: a.relations[b.id]?.history.at(-1)?.text, before, after: JSON.stringify(a.inv) + JSON.stringify(b.inv), fam0: fam, aff0: aff };
    };
    const near = play(317, 1);
    expect(near.after).toBe(near.before);
    expect(near.fam).toBe(near.fam0 + 1);
    expect(near.aff).toBe(near.aff0);
    expect(near.note).toBe('a game of tag');
    const far = play(317, 9);
    expect(far.fam).toBe(far.fam0);
    const old = play(315, 1);
    expect(old.fam).toBe(old.fam0);
    expect(old.after).toBe(old.before);
  });

  it('an elder story sits at the fire from 317 and stays a wander at 315', () => {
    const story = (version: number) => {
      const s = rich('audit-story-' + version, version);
      const elder = addPerson(s, 'Eden', 40, 40, { age: 70, hunger: 90, thirst: 90, energy: 90 });
      const hearer = addPerson(s, 'Hal', 41, 40, { age: 30, hunger: 90, thirst: 90, energy: 90 });
      const fire = building(s, 'fire', 42, 40);
      done(s);
      fire.fuel = 800;
      s.w.light = 0.9;
      s.w.tick = 960;
      (s.w.chronicle ??= []).push({ id: 9001, tick: s.w.tick - 4 * DAY, kind: 'social', text: 'Ulric pulled a child out of the river.', ids: [9999], x: 0, y: 0 });
      const opt = generateOptions(s.w, elder).options.find((o) => o.key === 'play:story');
      return { s, elder, hearer, fire, opt };
    };
    const now = story(317);
    const makeNow = now.opt?.make;
    if (!makeNow) throw new Error('the fireside story has no make');
    const made = makeNow()!;
    expect(made.data.play).toBeUndefined();
    expect(made.data.evening).toBe('fire');
    expect(made.data.fireId).toBe(now.fire.id);
    expect(made.data.with).toBe(now.hearer.id);
    now.hearer.x = now.fire.x + 1.5;
    now.hearer.y = now.fire.y + 2.5;
    const sitting = newActivity(now.s.w, now.hearer, {
      kind: 'wander', label: 'Sitting by the fire', goal: 'to sit in company',
      spotX: now.hearer.x, spotY: now.hearer.y, tx: now.hearer.x, ty: now.hearer.y, utility: 20, maxTicks: 600,
    })!;
    sitting.data.evening = 'fire';
    sitting.data.fireId = now.fire.id;
    startActivity(now.s.w, now.hearer, sitting);
    made.duration = FIRE_TICKS;
    made.progress = Math.floor(FIRE_TICKS / 2);
    expect(eveningFireWork(now.s.w, now.elder, made)).toBe(true);
    expect(now.hearer.relations[now.elder.id].affinity).toBeGreaterThan(0);
    const old = story(315);
    const makeOld = old.opt?.make;
    if (!makeOld) throw new Error('the 315 story has no make');
    const wandered = makeOld()!;
    expect(wandered.data.play).toBe('story');
    expect(wandered.data.evening).toBeUndefined();
  });

  it('keeps the child topic on the exchange from 317 and not at 316', () => {
    const talk = (version: number, end: 'success' | 'interrupted') => {
      const s = rich('audit-topic-' + version + end, version);
      const a = addPerson(s, 'Pip', 20, 20, { age: 8 });
      const b = addPerson(s, 'Kit', 21, 20, { age: 8 });
      done(s);
      s.w.tick = 100;
      const c = chat(s.w, a, b, { kidTopic: 'play' });
      c.phase = 4;
      c.nextAt = s.w.tick;
      c.start = s.w.tick;
      if (end === 'success') updateConversations(s.w);
      else abortConversationFor(s.w, a);
      return { a, b };
    };
    const now = talk(317, 'success');
    expect(now.a.lastInteraction?.detail).toMatch(/^play \(affinity [+-]\d+(\.\d+)?\)$/);
    expect(now.b.lastInteraction?.detail).toMatch(/^play \(affinity [+-]\d+(\.\d+)?\)$/);
    expect(now.a.convId).toBe(0);
    const cut = talk(317, 'interrupted');
    expect(cut.a.lastInteraction?.detail).toBe('one of them had to go; play (affinity +0)');
    const old = talk(316, 'success');
    expect(old.a.lastInteraction?.detail ?? '').not.toContain('play (affinity');
  });

  it('drops a reply beat when the partner is gone', () => {
    const s = rich('audit-reply', 316);
    const a = addPerson(s, 'Ada', 20, 20, { age: 30 });
    const b = addPerson(s, 'Bea', 21, 20, { age: 30 });
    done(s);
    s.w.tick = 40;
    const c = chat(s.w, a, b, { replyHoldUntil: s.w.tick + 18 });
    const mine = newActivity(s.w, a, {
      kind: 'converse', label: 'Talking', goal: 'to talk', targetId: b.id, targetType: 'person',
      spotX: a.x, spotY: a.y, utility: 10, maxTicks: 200,
    })!;
    startActivity(s.w, a, mine);
    expect(replyHeld(s.w, a)?.id).toBe(b.id);
    b.alive = false;
    expect(replyHeld(s.w, a)).toBeNull();
    expect(s.w.conversations.some((x) => x.id === c.id)).toBe(false);
    expect(a.convId).toBe(0);
    expect(b.convId).toBe(0);
    expect(mine.data.partnerGone).toBe(true);
    stepActivity(s.w, a);
    expect(a.activity).toBeNull();
    expect(a.lastResult?.detail).toBe('they are gone');
    expect(a.lastResult?.outcome).toBe('interrupted');
  });
});

describe('the card reads the simulation', () => {
  it('uses the shared need bands', () => {
    const s = rich('audit-needs');
    const p = addPerson(s, 'Ada', 20, 20, { age: 30 });
    done(s);
    p.needs.hunger = 40;
    p.needs.social = 4;
    let view = describePerson(s.w, p.id, { opportunities: false })!;
    expect(view.needs.find((n) => n.key === 'hunger')?.state).toBe('low');
    expect(view.needs.find((n) => n.key === 'social')?.state).toBe('low');
    expect(NEED_LOW.hunger).toBe(45);
    p.needs.hunger = 10;
    p.needs.social = 40;
    view = describePerson(s.w, p.id, { opportunities: false })!;
    expect(view.needs.find((n) => n.key === 'hunger')?.state).toBe('critical');
    expect(view.needs.find((n) => n.key === 'social')?.state).toBe('ok');
  });

  it('puts the purpose on the entity view', () => {
    const s = rich('audit-purpose');
    const p = addPerson(s, 'Ada', 20, 20, { age: 30 });
    const hut = building(s, 'hut', 24, 24, p.hhId);
    done(s);
    const site = createSite(s.w, 'hut', 28, 24, p.hhId, p.id);
    const clay = makeSource(s.w, 'clay_pit', 32, 24, 6);
    const cart = newCart(s.w, 18, 24, p.hhId);
    expect(describeEntity(s.w, hut.id)?.purpose).toBe(BUILD_DEF.hut.blurb);
    const blurb = BUILD_DEF.hut.blurb;
    expect(describeEntity(s.w, site.id)?.purpose).toBe(`Will be: ${blurb.charAt(0).toLowerCase()}${blurb.slice(1)}`);
    expect(describeEntity(s.w, clay.id)?.purpose).toMatch(/^Wet clay lies here/);
    expect(describeEntity(s.w, cart.id)?.purpose).toMatch(/^A two-wheeled handcart/);
  });

  it('faces a handover from the conversation purpose', () => {
    const face = (purpose: 'offer' | 'request') => {
      const s = rich('audit-hand-' + purpose);
      const a = addPerson(s, 'Ada', 10, 20, { age: 30 });
      const b = addPerson(s, 'Bea', 11, 20, { age: 30 });
      done(s);
      const id = s.w.nextId++;
      s.w.conversations.push({
        id, a: a.id, b: b.id, purpose, start: 0, phase: 2, nextAt: 0, end: 0, requestId: 0, data: {},
      });
      a.convId = id;
      b.convId = id;
      a.speech = { text: 'here', until: s.w.tick + 30, kind: 'say' };
      b.speech = { text: 'thanks', until: s.w.tick + 30, kind: 'say' };
      return { a: handoverFace(s.w, a), b: handoverFace(s.w, b) };
    };
    const offered = face('offer');
    expect(offered.a).toMatchObject({ role: 'give', reach: 0.85 });
    expect(offered.b).toMatchObject({ role: 'receive', reach: 0.85 });
    const asked = face('request');
    expect(asked.a).toMatchObject({ role: 'receive', reach: 0.85 });
    expect(asked.b).toMatchObject({ role: 'give', reach: 0.85 });
  });

  it('labels a fresh ranking and does not change the world', () => {
    const s = rich('audit-rank');
    const p = addPerson(s, 'Ada', 20, 30, { age: 30, hunger: 40 });
    done(s);
    makeSource(s.w, 'berry_bush', 22, 30, 4);
    const before = serializeWorld(s.w);
    const rows = auditOpportunities(s.w, p);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.ranking === 'fresh')).toBe(true);
    expect(serializeWorld(s.w)).toBe(before);
    expect(p.lastDecision == null).toBe(true);
  });
});
