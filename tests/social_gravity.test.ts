// Rules 314 (src/sim/social_gravity.ts, docs/SOCIAL_GRAVITY.md). Every situation here is staged.
import { deepHash } from './helpers/golden';
import { afterEach, expect, it } from 'vitest';
import { parseIntervention } from '../scripts/lab/lab';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { newActivity, startActivity, stepActivity } from '../src/sim/activities';
import { DAY } from '../src/sim/constants';
import { generateOptions, rankOptions, setOptionChooser } from '../src/sim/decision';
import { conservationReport, transfer } from '../src/sim/economy';
import { inviteRespond } from '../src/sim/meals';
import { perceive } from '../src/sim/perception';
import { QUIET_PER_TICK, quietCompanyStep } from '../src/sim/quiet_company';
import { relOf } from '../src/sim/relations';
import { hashUnit } from '../src/sim/rng';
import { onGift } from '../src/sim/social';
import {
  COWORK_PULL,
  DUSK_PULL,
  FAVOR_LIFE,
  FAVOR_STRENGTH,
  MEAL_JOIN_EASE,
  favorSeek,
  gravityPull,
  hasSocialGravity,
  mealJoinEase,
  noteCareWarmth,
  noteFavorWarmth,
  setSocialGravity,
  socialGravityOn,
  socialGravityStep,
  startingMeal,
} from '../src/sim/social_gravity';
import { lendTool } from '../src/sim/tools';
import type { Ctx, Option } from '../src/sim/optutil';
import type { Activity, Belief, Crew, Meal, Person, SeenEntity, World } from '../src/sim/types';
import { hashWorld, stepWorld } from '../src/sim/world';
import { addPerson, done, give, stage } from './helpers/kit';

afterEach(() => {
  setSocialGravity(true);
  setOptionChooser('utility');
});

function belief(id: number, x: number, y: number): Belief {
  return { id, kind: 'tree', x, y, amount: 1, max: 1, seen: 0, src: 'seen', from: 0, learned: 0 };
}

function seen(q: Person, x: number, y: number, act: SeenEntity['act'] = 'gather'): SeenEntity {
  return {
    id: q.id, ent: 'person', x, y, hungry: false, thirsty: false, tired: false, cold: false, hurt: false,
    child: false, carrying: [], asleep: false, act, busyTalking: false,
  };
}

function option(kind: Option['kind'], key: string, targetId: number, extra: Partial<Option> = {}): Option {
  return { kind, key, targetId, util: 20, parts: [], need: null, label: key, goal: key, eta: 1, make: () => null, ...extra };
}

function pair(tag: string, version: number, dynamics: 'rich' | 'authored' = 'rich') {
  const s = stage(tag);
  s.w.settings = { ...s.w.settings, dynamics, rulesVersion: version };
  const ada = addPerson(s, 'Ada', 40, 27, { age: 32, hunger: 88, thirst: 90, energy: 90 });
  const bea = addPerson(s, 'Bea', 70, 27, { age: 30, hunger: 88, thirst: 90, energy: 90 });
  done(s);
  return { w: s.w, ada, bea };
}

function warmthOf(p: Person, id: number) {
  return p.relations[id]?.favorWarmth;
}

it('rules 313 keeps the recorded hashes, the ledger, and writes no warmth', () => {
  const s = stage('gravity-313-baseline');
  addPerson(s, 'Ada', 40.5, 27.5, { age: 32, inv: { fruit: 4, wood: 3 }, hunger: 88, thirst: 88, energy: 88 });
  addPerson(s, 'Bea', 42.2, 27.8, { age: 30, hh: 1, inv: { fruit: 2 }, hunger: 84, thirst: 90, energy: 40 });
  done(s);
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: 313 };
  expect(hashWorld(s.w)).toBe('10779ee3');
  for (let i = 0; i < 30; i++) stepWorld(s.w);
  expect(hashWorld(s.w)).toBe('026b8c68');
  expect(conservationReport(s.w).ok).toBe(true);
  expect(s.w.persons.filter((p) => p.alive).length).toBe(2);
  expect(s.w.tick).toBe(30);
  for (const p of s.w.persons) for (const r of Object.values(p.relations)) expect(r.favorWarmth).toBeUndefined();
  const again = hashWorld(s.w);
  noteFavorWarmth(s.w, s.w.persons[0], s.w.persons[1]);
  noteCareWarmth(s.w, s.w.persons[0], s.w.persons[1]);
  expect(mealJoinEase(s.w, s.w.persons[0], s.w.persons[1], { placeName: 'the fire' } as Meal)).toBe(0);
  const ctx = { world: s.w, p: s.w.persons[0], seenPersons: [] } as unknown as Ctx;
  expect(gravityPull(ctx, option('gather', 'g', 1))).toBe(0);
  expect(startingMeal(ctx)).toBeNull();
  expect(hashWorld(s.w)).toBe(again);
});

it('rules 313 does not remember a gift to someone exhausted', () => {
  const { w, ada, bea } = pair('gravity-313-gift', 313);
  bea.needs.energy = 20;
  const before = hashWorld(w);
  onGift(w, ada, bea, { fruit: 1 }, 'care');
  expect(warmthOf(ada, bea.id)).toBeUndefined();
  expect(warmthOf(bea, ada.id)).toBeUndefined();
  expect(hashWorld(w)).not.toBe(before);
});

it('co-working pull is 3 only for a seen tie at the believed place, and never on top of a crew', () => {
  const { w, ada, bea } = pair('gravity-cowork', 314);
  relOf(ada, bea.id).affinity = 25;
  const near = 9001;
  const far = 9002;
  ada.beliefs[near] = belief(near, 10, 10);
  ada.beliefs[far] = belief(far, 10, 10);
  const ctx = { world: w, p: ada, seenPersons: [seen(bea, 12, 10)] } as Ctx;
  const close = option('gather', 'near', near);
  expect(gravityPull(ctx, close)).toBe(COWORK_PULL);
  expect(close.gravityReason).toBe('beside a friend');
  const away = option('gather', 'far', far);
  ctx.seenPersons = [seen(bea, 40, 10)];
  expect(gravityPull(ctx, away)).toBe(0);
  expect(hasSocialGravity({ ...w, settings: { ...w.settings, rulesVersion: 313 } } as World)).toBe(false);
  w.settings.rulesVersion = 313;
  expect(gravityPull(ctx, option('gather', 'old', near))).toBe(0);
  w.settings.rulesVersion = 314;
  w.settings.dynamics = 'authored';
  expect(gravityPull(ctx, option('gather', 'authored', near))).toBe(0);
  w.settings.dynamics = 'rich';
  setSocialGravity(false);
  expect(gravityPull({ world: w, p: ada, seenPersons: [seen(bea, 12, 10)] } as Ctx, option('gather', 'off', near))).toBe(0);
  setSocialGravity(true);
  bea.activity = { kind: 'gather', targetId: near } as Activity;
  w.crews = [{ id: 1, name: 'a crew', members: [ada.id, bea.id], since: 0, together: 0 } as Crew];
  const crewed = option('gather', 'crew', near);
  expect(gravityPull({ world: w, p: ada, seenPersons: [seen(bea, 12, 10)] } as Ctx, crewed)).toBe(0);
  expect(crewed.gravityReason).toBeUndefined();
});

it('ranks the gather beside a seen friend above the same gather with nobody there', () => {
  const { w, ada, bea } = pair('gravity-rank', 314);
  relOf(ada, bea.id).affinity = 25;
  const near = 9101;
  const far = 9102;
  ada.beliefs[near] = belief(near, 10, 10);
  ada.beliefs[far] = belief(far, 50, 50);
  perceive(w, ada);
  const ctx = generateOptions(w, ada, true, true);
  ctx.criticals = [];
  ctx.options = [option('gather', 'far', far), option('gather', 'near', near)];
  ctx.seenPersons = [seen(bea, 12, 10)];
  const ranked = rankOptions(ctx);
  expect(ranked[0].key).toBe('near');
  expect(ranked[0].gravityReason).toBe('beside a friend');
  expect(ranked[1].key).toBe('far');
});

it('dusk pull is 3 in the evening and not when people are already counted as sitting there', () => {
  const { w, ada, bea } = pair('gravity-dusk', 314);
  relOf(ada, bea.id).affinity = 25;
  const fire = 9201;
  ada.beliefs[fire] = belief(fire, 10, 10);
  w.tick = Math.round((0.7 - 0.3) * DAY);
  const ctx = { world: w, p: ada, seenPersons: [seen(bea, 11, 10)] } as Ctx;
  const sit = option('wander', 'evening:fire', fire, { tag: 'leisure' });
  expect(gravityPull(ctx, sit)).toBe(DUSK_PULL);
  const already = option('wander', 'evening:fire', fire, { tag: 'leisure', parts: [['somebody is sitting there', 3]] });
  expect(gravityPull(ctx, already)).toBe(0);
  const hearth = option('fuel_fire', 'hearth_fuel:1', fire, { tag: 'fire' });
  expect(gravityPull(ctx, hearth)).toBe(DUSK_PULL);
  w.tick = 0;
  expect(gravityPull(ctx, option('wander', 'evening:fire', fire, { tag: 'leisure' }))).toBe(0);
});

function layMeal(tag: string, version: number, hunger: number) {
  const s = stage(tag);
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: version };
  const ada = addPerson(s, 'Ada', 40, 27, { age: 32, inv: { fruit: 4 }, hunger: 90, thirst: 90, energy: 90 });
  const bea = addPerson(s, 'Bea', 41, 27, { age: 30, hh: ada.hhId, inv: { fruit: 1 }, hunger, thirst: 90, energy: 90 });
  done(s);
  const w = s.w;
  const place = w.nextId++;
  const m: Meal = {
    id: w.nextId++, host: ada.id, placeId: place, placeName: 'home', x: ada.x, y: ada.y, created: w.tick, at: w.tick,
    invited: [], accepted: [], arrived: [], ate: [], missed: {}, table: {}, servings: 0, reserved: 0, status: 'eating', end: '',
    heard: {
      [ada.id]: {
        hostName: ada.name, placeId: place, placeName: 'home', x: ada.x, y: ada.y, at: w.tick, heardAt: w.tick, from: ada.id,
        reply: 'hosting', invited: [], accepted: [],
      },
    },
  };
  w.meals.push(m);
  expect(transfer(w, ada.inv, m.table, 99, 'fruit', 2, 'person:' + ada.id, 'meal:' + m.id, 'set out for a shared meal')).toBe(2);
  ada.activity = newActivity(w, ada, { kind: 'host_meal', label: 'Hosting', goal: 'to share a meal', here: true, targetId: place, targetType: 'building', data: { mealId: m.id } });
  return { w, ada, bea, m };
}

it('rules 314 offers a seat at a household meal already being eaten, and the food eaten was already on the table', () => {
  const { w, bea, m } = layMeal('gravity-meal', 314, 80);
  perceive(w, bea);
  const offered = generateOptions(w, bea, true, true).options.find((o) => o.key === `attend_meal:${m.id}:join`);
  expect(offered?.need).toBe('social');
  expect(offered?.util).toBe(11);
  const act = offered?.make?.();
  expect(act).toBeTruthy();
  expect(m.accepted).toContain(bea.id);
  expect(m.heard?.[bea.id]?.reply).toBe('accepted');
  expect(m.heard?.[bea.id]?.invited).toEqual([]);
  expect(m.heard?.[adaHeard(m)]?.accepted).toContain(bea.id);
  startActivity(w, bea, act!);
  for (let i = 0; i < 40 && !m.ate.includes(bea.id); i++) stepActivity(w, bea);
  expect(m.ate).toContain(bea.id);
  expect(m.table.fruit ?? 0).toBe(1);
  expect(conservationReport(w).ok).toBe(true);
  for (const format of [4, 5] as const) {
    const restored = deserializeWorld(serializeWorld(w, format));
    expect(restored.meals.find(meal => meal.id === m.id)?.status).toBe('cancelled');
    expect(restored.piles.find(pile => pile.x === m.x && pile.y === m.y)?.items).toEqual({ fruit: 1 });
    expect(conservationReport(restored).ok).toBe(true);
    const bytes = serializeWorld(restored, format);
    expect(serializeWorld(deserializeWorld(bytes), format)).toBe(bytes);
  }
});

function adaHeard(m: Meal): number {
  return m.host;
}

it('rules 313 does not offer the walk-up, and critical hunger is not spent on it', () => {
  const old = layMeal('gravity-meal-313', 313, 80);
  perceive(old.w, old.bea);
  expect(generateOptions(old.w, old.bea, true, true).options.some((o) => o.key.endsWith(':join'))).toBe(false);
  const hungry = layMeal('gravity-meal-critical', 314, 10);
  perceive(hungry.w, hungry.bea);
  const ctx = generateOptions(hungry.w, hungry.bea, true, true);
  expect(ctx.options.some((o) => o.key.endsWith(':join'))).toBe(false);
  const ranked = rankOptions(ctx);
  expect(ranked[0]?.need).toBe('hunger');
  expect(conservationReport(hungry.w).ok).toBe(true);
});

it('an invitation is a little easier to accept before the guest is hungry, for a household or the fire only', () => {
  const make = (version: number) => {
    const s = stage('gravity-invite');
    s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: version };
    const ada = addPerson(s, 'Ada', 40, 27, { age: 32, inv: { fruit: 4 }, traits: { sociability: 0 }, hunger: 90, thirst: 90, energy: 90 });
    const bea = addPerson(s, 'Bea', 41, 27, { age: 30, hh: ada.hhId, traits: { sociability: 0 }, hunger: 80, thirst: 90, energy: 90 });
    done(s);
    const w = s.w;
    const place = w.nextId++;
    const m: Meal = {
      id: w.nextId++, host: ada.id, placeId: place, placeName: 'home', x: 40, y: 27, created: 0, at: 0,
      invited: [bea.id], accepted: [], arrived: [], ate: [], missed: {}, table: {}, servings: 0, reserved: 0, status: 'inviting', end: '',
      heard: {
        [ada.id]: { hostName: ada.name, placeId: place, placeName: 'home', x: 40, y: 27, at: 0, heardAt: 0, from: ada.id, reply: 'hosting', invited: [bea.id], accepted: [] },
        [bea.id]: { hostName: ada.name, placeId: place, placeName: 'home', x: 40, y: 27, at: 0, heardAt: 0, from: ada.id, reply: 'pending', invited: [], accepted: [] },
      },
    };
    w.meals.push(m);
    return { w, ada, bea, m };
  };
  const probe = make(314);
  let tick = 16;
  let drew = 1;
  for (let n = 0; n < 5000; n++) {
    drew = hashUnit(probe.bea.id, probe.ada.id, tick >> 4);
    if (drew > 0.54 && drew <= 0.54 + MEAL_JOIN_EASE) break;
    tick += 16;
  }
  expect(drew).toBeGreaterThan(0.54);
  expect(drew).toBeLessThanOrEqual(0.54 + MEAL_JOIN_EASE);
  const at313 = make(313);
  const at314 = make(314);
  at313.w.tick = tick;
  at314.w.tick = tick;
  expect(mealJoinEase(at313.w, at313.ada, at313.bea, at313.m)).toBe(0);
  expect(mealJoinEase(at314.w, at314.ada, at314.bea, at314.m)).toBe(MEAL_JOIN_EASE);
  inviteRespond(at313.w, at313.ada, at313.bea, at313.m.id);
  inviteRespond(at314.w, at314.ada, at314.bea, at314.m.id);
  expect(at313.m.missed[at313.bea.id]).toContain('preferred to stay');
  expect(at314.m.accepted).toContain(at314.bea.id);
  const fire = { ...at314.m, placeName: 'the fire' };
  at314.bea.hhId = at314.ada.hhId + 1;
  at314.bea.needs.hunger = 80;
  expect(mealJoinEase(at314.w, at314.ada, at314.bea, fire)).toBe(MEAL_JOIN_EASE);
  fire.placeName = 'the hall';
  expect(mealJoinEase(at314.w, at314.ada, at314.bea, fire)).toBe(0);
  at314.bea.hhId = at314.ada.hhId;
  at314.bea.needs.hunger = 40;
  expect(mealJoinEase(at314.w, at314.ada, at314.bea, at314.m)).toBe(0);
});

it('a lent tool and a hard-day gift leave a warmth that fades, and a healthy gift does not', () => {
  const s = stage('gravity-favor');
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: 314 };
  const ada = addPerson(s, 'Ada', 40, 27, { age: 32, inv: { fruit: 3 }, hunger: 90, thirst: 90, energy: 90, traits: { sociability: 0.8 } });
  const bea = addPerson(s, 'Bea', 41, 27, { age: 30, hunger: 90, thirst: 90, energy: 90 });
  const axe = give(s.w, ada, 'axe');
  done(s);
  const w = s.w;
  w.tick = 20;
  expect(lendTool(w, axe, ada, bea, w.tick + 500)).toBe(true);
  expect(warmthOf(ada, bea.id)).toEqual({ until: w.tick + FAVOR_LIFE, strength: FAVOR_STRENGTH });
  expect(warmthOf(bea, ada.id)?.strength).toBe(FAVOR_STRENGTH);
  expect(favorSeek(w, ada, bea.id)).toBe(FAVOR_STRENGTH);
  ada.needs.social = 30;
  bea.needs.social = 30;
  perceive(w, ada);
  const chat = generateOptions(w, ada, true, true).options.find((o) => o.parts.some(([name]) => name === 'a recent kindness between us'));
  expect(chat?.parts).toContainEqual(['a recent kindness between us', FAVOR_STRENGTH]);
  const held = warmthOf(ada, bea.id)!.until;
  w.tick += DAY;
  socialGravityStep(w);
  expect(warmthOf(ada, bea.id)?.until).toBe(held);
  w.tick = held;
  expect(favorSeek(w, ada, bea.id)).toBe(0);
  socialGravityStep(w);
  expect(warmthOf(ada, bea.id)).toBeUndefined();
  expect(warmthOf(bea, ada.id)).toBeUndefined();
  onGift(w, ada, bea, { fruit: 1 }, 'gift');
  expect(warmthOf(ada, bea.id)).toBeUndefined();
  bea.needs.energy = 20;
  onGift(w, ada, bea, { fruit: 1 }, 'care');
  expect(warmthOf(ada, bea.id)?.strength).toBe(FAVOR_STRENGTH);
  expect(conservationReport(w).ok).toBe(true);
  const loaded = deserializeWorld(serializeWorld(w));
  expect(deepHash(loaded)).toBe(deepHash(w));
  expect(loaded.persons.find((p) => p.name === 'Ada')?.relations[bea.id]?.favorWarmth?.strength).toBe(FAVOR_STRENGTH);
});

it('quiet company on a hard day notes warmth once, and the ease of company is the same at 313', () => {
  const sit = (version: number) => {
    const s = stage('gravity-quiet');
    s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: version };
    const ada = addPerson(s, 'Ada', 40, 27, { age: 32, hunger: 90, thirst: 90, energy: 30 });
    const bea = addPerson(s, 'Bea', 41, 27, { age: 30, hunger: 90, thirst: 90, energy: 90 });
    done(s);
    s.w.tick = 50;
    const before = ada.needs.social;
    quietCompanyStep(s.w);
    quietCompanyStep(s.w);
    return { w: s.w, ada, bea, rose: ada.needs.social - before };
  };
  const old = sit(313);
  const now = sit(314);
  expect(old.rose).toBeCloseTo(QUIET_PER_TICK * 2);
  expect(now.rose).toBeCloseTo(old.rose);
  expect(warmthOf(old.ada, old.bea.id)).toBeUndefined();
  const until = warmthOf(now.ada, now.bea.id)?.until;
  expect(until).toBe(now.w.tick + FAVOR_LIFE);
  expect(warmthOf(now.bea, now.ada.id)?.until).toBe(until);
  quietCompanyStep(now.w);
  expect(warmthOf(now.ada, now.bea.id)?.until).toBe(until);
});

it('the removal arm and an authored world add nothing, and a short 314 run stays fed and in balance', () => {
  const iv = parseIntervention('rich-no-social-gravity');
  expect(iv.spec).toBe('rich-no-social-gravity');
  expect(iv.install).toBeTypeOf('function');
  const restore = iv.install!();
  expect(socialGravityOn()).toBe(false);
  const off = pair('gravity-arm', 314);
  noteFavorWarmth(off.w, off.ada, off.bea);
  expect(warmthOf(off.ada, off.bea.id)).toBeUndefined();
  restore();
  expect(socialGravityOn()).toBe(true);
  const authored = pair('gravity-authored', 314, 'authored');
  noteFavorWarmth(authored.w, authored.ada, authored.bea);
  expect(hasSocialGravity(authored.w)).toBe(false);
  expect(warmthOf(authored.ada, authored.bea.id)).toBeUndefined();
  const s = stage('gravity-314-run');
  const ada = addPerson(s, 'Ada', 40.5, 27.5, { age: 32, inv: { fruit: 4, wood: 3 }, hunger: 88, thirst: 88, energy: 88 });
  const bea = addPerson(s, 'Bea', 42.2, 27.8, { age: 30, hh: ada.hhId, inv: { fruit: 2 }, hunger: 88, thirst: 90, energy: 88 });
  done(s);
  s.w.settings = { ...s.w.settings, dynamics: 'rich', rulesVersion: 314 };
  for (let i = 0; i < 80; i++) stepWorld(s.w);
  expect(s.w.persons.every((p) => p.alive && p.needs.hunger > 14)).toBe(true);
  expect(conservationReport(s.w).ok).toBe(true);
  const refused = pair('gravity-refuse', 313);
  relOf(refused.ada, refused.bea.id).favorWarmth = { until: refused.w.tick + 10, strength: 4 };
  expect(() => deserializeWorld(serializeWorld(refused.w))).toThrow(/Unsupported social gravity/);
});

it('preserves the exact expiry boundary for next-step removal but refuses older notes', () => {
  const {w,ada,bea}=pair('expiry-boundary',325);
  w.tick=100;
  const r=relOf(ada,bea.id);
  r.favorWarmth={until:w.tick,strength:FAVOR_STRENGTH};
  const data=serializeWorld(w);
  const loaded=deserializeWorld(data);
  expect(serializeWorld(loaded)).toBe(data);
  socialGravityStep(loaded);
  expect(loaded.persons.find(p=>p.id===ada.id)!.relations[bea.id].favorWarmth).toBeUndefined();
  r.favorWarmth.until--;
  expect(()=>deserializeWorld(serializeWorld(w))).toThrow(/Invalid favor warmth/);
});
