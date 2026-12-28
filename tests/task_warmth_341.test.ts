import { deepHash } from './helpers/golden';
import { afterEach, describe, expect, it } from 'vitest';
import { addPerson, building, done, give, learn, stage } from './helpers/kit';
import { endActivity, newActivity, resumeSuspended, startActivity, stepActivity, suspendActivity } from '../src/sim/activities';
import { generateOptions, rankOptions, reviewActivity } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { setExternalController } from '../src/sim/external';
import { doorPoint } from '../src/sim/habitation';
import { createSite } from '../src/sim/buildings';
import { makeWolf } from '../src/sim/wildlife';
import { rebuildMobileGrid } from '../src/sim/registry';
import { auditOpportunities, describePerson } from '../src/sim/inspect';
import { delBelief, noteFailure, observe } from '../src/sim/knowledge';
import { clothingWarmth } from '../src/sim/clothing';
import { fireWarmth, shelterAt, updateNeeds } from '../src/sim/needs';
import { perceive } from '../src/sim/perception';
import { prepareTaskAttempt, weighTaskExperience } from '../src/sim/task_experience';
import { describeWarmthExperience, hasWarmthResponse, prioritizeWarmthResponse, setWarmthResponse, validateWarmthExperience, warmthReconsideration, warmthResponseOn } from '../src/sim/task_warmth';
import { DAY } from '../src/sim/constants';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { observeInhabitant } from '../src/agent/observe';
import { buildPrompt, observationFromPrompt } from '../src/agent/protocol';
import { hashWorld, stepWorld } from '../src/sim/world';
import type { Activity, BuildingType, Person, World } from '../src/sim/types';
import type { Option } from '../src/sim/optutil';

// All fixtures in this file are STAGED mechanism checks. The slice uses the real
// needs, perception, activity, admission and review functions, with fixed local
// weather so a thermal comparison has an unambiguous physical interpretation.
// Ordinary activation/population benefit belongs to the separate lab evidence.
function fixture(version = 341, homeType: BuildingType = 'house', clothes?: 'blanket' | 'garment') {
  const s = stage('warmth-response-contract');
  const { w } = s;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = version;
  w.tick = 600; w.light = 0.9;
  Object.assign(w.weather, { temp: -6, rain: 0.8, storm: 0.8 });
  const p = addPerson(s, 'Ada', 41.5, 44.5, { hunger: 95, thirst: 95, energy: 70 });
  const home = building(s, homeType, 40, 40, p.hhId);
  const fire = building(s, 'fire', 36, 42);
  fire.fuel = 5000;
  const textile = clothes ? give(w, p, clothes) : undefined;
  if (textile?.textile) textile.textile.equipped = true;
  p.needs.warmth = 30;
  done(s); learn(w, p, home, fire);
  return { ...s, p, home, fire, textile };
}
function slice(w: World, p: Person, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    w.tick++;
    updateNeeds(w, p);
    perceive(w, p);
    stepActivity(w, p);
  }
}
function offered(w: World, p: Person, kind: 'warm' | 'rest' | 'sleep', target: number): Option {
  const o = generateOptions(w, p, true, true).options.find(x => x.kind === kind && x.targetId === target && x.make && (kind !== 'rest' || x.need === 'warmth'));
  if (!o) throw new Error(`Missing staged ${kind} option for ${target}`);
  return o;
}
function take(w: World, p: Person, o: Option): Activity {
  const a = o.make?.();
  if (!a) throw new Error(`Cannot make staged option ${o.key}`);
  a.data.optKey = o.key;
  prepareTaskAttempt(w, p, a, o);
  startActivity(w, p, a);
  return a;
}
function arrive(w: World, p: Person, a: Activity): number {
  let travelled = 0;
  while (p.activity === a && a.phase === 'travel' && travelled < 300) { slice(w, p, 1); travelled++; }
  expect(p.activity).toBe(a);
  expect(a.phase).toBe('work');
  return travelled;
}
function finish(w: World, p: Person, a: Activity): void {
  for (let i = 0; i < 800 && p.activity === a; i++) slice(w, p, 1);
  expect(p.activity).not.toBe(a);
}
function atFire(version = 341, startWarmth = 30) {
  const s = fixture(version);
  s.p.needs.warmth = startWarmth;
  Object.assign(s.p, { x: 35.5, y: 42.5, px: 35.5, py: 42.5 });
  const a = take(s.w, s.p, offered(s.w, s.p, 'warm', s.fire.id));
  arrive(s.w, s.p, a);
  return { ...s, a };
}
function alternativeHistory(clothes?: 'blanket' | 'garment', sleep = false, startWarmth = 30) {
  const s = fixture(341, 'house', clothes);
  const { w, p, home, fire } = s;
  p.needs.warmth = startWarmth;
  if (clothes === 'garment') w.weather.temp = -12;
  if (sleep) { p.needs.energy = 20; w.light = 0.1; }
  const first = take(w, p, offered(w, p, sleep ? 'sleep' : 'rest', home.id));
  arrive(w, p, first);
  const start = p.needs.warmth;
  slice(w, p, 91);
  expect(p.needs.warmth).toBeGreaterThan(start + 2);
  expect(p.taskExperience?.thermal?.some(x => x.target === home.id && x.endWarmth - x.startWarmth >= 2)).toBe(true);
  endActivity(w, p, 'interrupted', 'staged next activity after a real first-hand spell');
  w.light = 0.9;
  const a = take(w, p, offered(w, p, 'warm', fire.id));
  const trip = arrive(w, p, a);
  expect(trip).toBeGreaterThan(0);
  slice(w, p, 181);
  expect(p.activity).toBe(a);
  expect(p.needs.warmth).toBeLessThan(42);
  expect(p.taskExperience?.thermal?.some(x => x.activity === a.id && x.startWarmth - x.endWarmth >= 2)).toBe(true);
  return { ...s, a, first, trip };
}
function ranking(w: World, p: Person) {
  const ctx = generateOptions(w, p, true, true);
  return { ctx, ranked: rankOptions(ctx) };
}

function expectVisibleResponse(w: World, p: Person, target: number, fragment: string): void {
  const saved = serializeWorld(w, 5), hash = hashWorld(w), rng = w.rng.getState();
  for (let i = 0; i < 3; i++) {
    const rows = auditOpportunities(w, p);
    const checks = rows.filter(r => r.detail.startsWith('Current response check (fresh assessment): '));
    expect(rows.length).toBeLessThanOrEqual(9);
    expect(checks.length).toBeLessThanOrEqual(3);
    const row = checks.find(r => r.id === target);
    expect(row).toBeDefined();
    expect(row!.detail).toContain(fragment);
    expect(row!.ranking).toBe('fresh');
    expect(row!.status).toBe('passed over');
    expect(row!.x).toBe(p.beliefs[target].x);
    expect(row!.y).toBe(p.beliefs[target].y);
  }
  expect(w.rng.getState()).toEqual(rng);
  expect(hashWorld(w)).toBe(hash);
  expect(serializeWorld(w, 5)).toBe(saved);
}

afterEach(() => setWarmthResponse(true));

describe('rules 341 first-hand warmth purpose', () => {
  it('preserves timed success at 340 and reports actual cooling at 341 through the inhabitant result', () => {
    for (const version of [340, 341]) {
      const { w, p, fire, a } = atFire(version);
      const start = p.needs.warmth;
      expect(fireWarmth(w, p.x, p.y)).toBeGreaterThan(0);
      finish(w, p, a);
      expect(p.lastResult?.outcome).toBe('success');
      expect(p.needs.warmth).toBeLessThan(start - 2);
      expect(fire.fuel).toBeGreaterThan(0);
      if (version === 340) {
        expect(p.lastResult?.detail).toBe('done');
        expect(p.taskExperience?.thermal).toBeUndefined();
        expect(a.data.warmthSpan).toBeUndefined();
      } else {
        expect(p.lastResult?.detail).toMatch(/Warmth over 90 work ticks .*falling/);
        expect(p.lastResult?.detail).toMatch(/90 (?:actual )?work ticks/);
        expect(p.lastResult?.detail).toMatch(/fire.*burning/);
        expect(p.lastResult?.detail).not.toMatch(/went out/);
        const { ctx, ranked } = ranking(w, p);
        const before = serializeWorld(w);
        const observation = observeInhabitant(w, p, ctx, ranked);
        expect(observation.doing.lastResult?.outcome).toBe('success');
        expect(observation.doing.lastResult?.detail).toMatch(/Warmth over 90 work ticks .*falling/);
        expect(observation.doing.lastResult?.detail).toMatch(/fire.*burning/);
        expect(describePerson(w, p.id)?.taskExperience?.join(' ')).toMatch(/insufficient to stop cooling/);
        expect(describeWarmthExperience(w, p).join(' ')).toMatch(/90 (?:actual )?work ticks/);
        expect(serializeWorld(w)).toBe(before);
      }
      expect(p.taskExperience?.successes.some(x => x.target === fire.id)).toBe(true);
      expect(conservationReport(w).ok).toBe(true);
    }
  });

  it('retains useful but insufficient burning protection without better personal evidence', () => {
    const { w, p, home, fire, a } = atFire();
    slice(w, p, 181);
    const { ctx, ranked } = ranking(w, p);
    expect(ctx.options.some(o => o.kind === 'rest' && o.targetId === home.id)).toBe(true);
    expect(ranked[0].targetId).toBe(fire.id);
    expect(warmthReconsideration(w, p, a, ranked[0])).toBeNull();
    reviewActivity(w, p);
    expect(p.activity).toBe(a);
    expect(fireWarmth(w, p.x, p.y)).toBeGreaterThan(0);
    expect(p.taskExperience?.thermal?.some(x => x.startWarmth > x.endWarmth + 2)).toBe(true);
  });

  it('keeps an extinguished fire distinct from an insufficient lit fire', () => {
    const { w, p, fire, a } = atFire();
    slice(w, p, 91);
    fire.fuel = 0;
    slice(w, p, 1);
    expect(p.activity).not.toBe(a);
    expect(p.lastResult?.outcome).toBe('partial');
    expect(p.lastResult?.detail).toContain('the fire went out');
    expect(p.lastResult?.detail).not.toMatch(/fire.*burning/);
  });

  it('records a real warming span under adequate protection and keeps the generic completion credit', () => {
    const { w, p, home, fire } = fixture();
    const o = offered(w, p, 'rest', home.id), a = take(w, p, o);
    arrive(w, p, a);
    const start = p.needs.warmth;
    finish(w, p, a);
    expect(p.indoors).toBe(home.id);
    expect(p.needs.warmth).toBeGreaterThan(start + 2);
    expect(p.taskExperience?.thermal?.some(x => x.endWarmth - x.startWarmth >= 2)).toBe(true);
    expect(p.lastResult?.outcome).toBe('success');
    const rows = [o, offered(w, p, 'warm', fire.id)].map(o => ({ o, s: 20 }));
    weighTaskExperience(w, p, rows);
    expect(rows[0].s).toBe(22);
    expect(conservationReport(w).ok).toBe(true);
  });

  it('remembers actual poor protection in a damaged hut without strengthening its roof', () => {
    const { w, p, home } = fixture(341, 'hut');
    // A worn rules-340 hut still protects its occupant at -6. At -10 the real target is below 15.
    w.weather.temp = -10;
    home.condition = 20; observe(w, p, home);
    const a = take(w, p, offered(w, p, 'rest', home.id));
    arrive(w, p, a);
    expect(p.indoors).toBe(home.id);
    expect(shelterAt(w, p.x, p.y, p)).toMatchObject({ bonus: 11, cover: 0.75 + 0.25 * (20 / 30) });
    const start = p.needs.warmth;
    slice(w, p, 91);
    expect(p.needs.warmth).toBeLessThan(start - 2);
    expect(p.taskExperience?.thermal?.some(x => x.target === home.id && x.startWarmth - x.endWarmth >= 2)).toBe(true);
    expect(home.condition).toBe(20);
    expect(conservationReport(w).ok).toBe(true);
  });
});

describe('a guarded trial of a personally evidenced alternative', () => {
  it('changes an actual review, walks into the known home, and measures the later relief', () => {
    const { w, p, home, fire, a } = alternativeHistory();
    const { ctx } = ranking(w, p);
    setWarmthResponse(false);
    const beforeOrder = rankOptions(ctx);
    expect(beforeOrder[0].targetId).toBe(fire.id);
    const utilities = ctx.options.map(o => [o.key, o.util]);
    setWarmthResponse(true);
    const ranked = rankOptions(ctx);
    expect(ranked[0].targetId).toBe(home.id);
    expect(ctx.options.map(o => [o.key, o.util])).toEqual(utilities);
    expect(warmthReconsideration(w, p, a, ranked[0])).toMatch(/no milder weather/);
    const at = w.tick, origin = { x: p.x, y: p.y }, warmth = p.needs.warmth;
    reviewActivity(w, p);
    expect(p.activity?.targetId).toBe(home.id);
    expect(p.activity?.phase).toBe('travel');
    expect(p.x).toBe(origin.x); expect(p.y).toBe(origin.y);
    expect(p.taskExperience?.thermalUntil).toBe(at + 240);
    expect(p.activity?.data.warmthChoice?.target).toBe(home.id);
    expect(p.lastResult?.outcome).toBe('interrupted');
    expect(p.lastResult?.detail).toMatch(/Still cooling here/);
    const next = p.activity!;
    expect(arrive(w, p, next)).toBeGreaterThan(0);
    expect(p.indoors).toBe(home.id);
    slice(w, p, 91);
    expect(p.needs.warmth).toBeGreaterThan(warmth + 2);
    expect(p.taskExperience?.thermal?.some(s => s.activity === next.id && s.endWarmth > s.startWarmth + 2)).toBe(true);
    expect(conservationReport(w).ok).toBe(true);
  });

  it('does not turn comfortable cooling into an insufficiency trigger', () => {
    const { w, p, fire, a } = atFire(341, 90);
    slice(w, p, 91);
    expect(p.needs.warmth).toBeGreaterThanOrEqual(42);
    expect(p.taskExperience?.thermal?.some(s => s.startWarmth > s.endWarmth + 2)).toBe(true);
    const { ranked } = ranking(w, p);
    expect(ranked.find(o => o.targetId === fire.id && o.need === 'warmth')?.taskExperienceReason ?? '').not.toContain('I kept cooling');
    expect(ranked.every(o => warmthReconsideration(w, p, a, o) === null)).toBe(true);
  });

  it('holds when a recent falling sample has been followed by actual recovery', () => {
    const { w, p, a } = alternativeHistory();
    w.weather.temp += 12;
    const before = p.needs.warmth;
    slice(w, p, 1);
    expect(p.needs.warmth).toBeGreaterThan(before);
    const { ranked } = ranking(w, p);
    expect(ranked.every(o => warmthReconsideration(w, p, a, o) === null)).toBe(true);
    reviewActivity(w, p);
    expect(p.activity).toBe(a);
  });

  it.each(['colder', 'wetter', 'stormier'] as const)('does not extrapolate a prior warming spell into %s conditions', condition => {
    const { w, p, home, a } = alternativeHistory();
    if (condition === 'colder') w.weather.temp -= 0.1;
    if (condition === 'wetter') w.weather.rain += 0.1;
    if (condition === 'stormier') w.weather.storm += 0.1;
    const { ranked } = ranking(w, p);
    const other = ranked.find(o => o.targetId === home.id && o.need === 'warmth')!;
    expect(other).toBeDefined();
    expect(warmthReconsideration(w, p, a, other)).toBeNull();
    expect(other.taskExperienceReason ?? '').not.toContain('no milder weather');
  });

  it('does not compare warming from a lower starting need with cooling from a higher one', () => {
    const { w, p, home, a } = alternativeHistory(undefined, false, 14);
    const positive = p.taskExperience!.thermal!.find(s => s.target === home.id && s.endWarmth > s.startWarmth + 2)!;
    expect(positive.startWarmth).toBeLessThan(p.needs.warmth);
    const { ranked } = ranking(w, p);
    expect(ranked.every(o => warmthReconsideration(w, p, a, o) === null)).toBe(true);
  });

  it('uses sheltered sleep only when its actual protection also applies while awake', () => {
    const plain = alternativeHistory(undefined, true);
    expect(ranking(plain.w, plain.p).ranked[0].targetId).toBe(plain.home.id);
    const bed = alternativeHistory('blanket', true);
    expect(bed.p.taskExperience!.thermal!.find(s => s.target === bed.home.id)!.protection.clothes.some(t => t.kind === 'blanket')).toBe(true);
    expect(clothingWarmth(bed.w, bed.p)).toBe(0);
    const { ranked } = ranking(bed.w, bed.p);
    expect(ranked.every(o => warmthReconsideration(bed.w, bed.p, bed.a, o) === null)).toBe(true);
  });

  it('rejects old success after personally observed damage or changed own insulation', () => {
    const roof = alternativeHistory();
    roof.home.condition = 20;
    observe(roof.w, roof.p, roof.home); // This house is in local sight, not remotely inspected.
    expect(ranking(roof.w, roof.p).ranked.every(o => warmthReconsideration(roof.w, roof.p, roof.a, o) === null)).toBe(true);
    const clothes = alternativeHistory('garment');
    clothes.textile!.textile!.wet = 1;
    expect(ranking(clothes.w, clothes.p).ranked.every(o => warmthReconsideration(clothes.w, clothes.p, clothes.a, o) === null)).toBe(true);
  });

  it('requires a known destination and refuses a remembered inaccessible route', () => {
    const unknown = alternativeHistory();
    delBelief(unknown.p, unknown.home.id);
    expect(ranking(unknown.w, unknown.p).ranked.some(o => o.targetId === unknown.home.id && o.need === 'warmth')).toBe(false);
    const blocked = alternativeHistory();
    noteFailure(blocked.w, blocked.p, blocked.home.id, 'the entrance is blocked');
    const rejected = ranking(blocked.w, blocked.p).ranked;
    expect(rejected.every(o => warmthReconsideration(blocked.w, blocked.p, blocked.a, o) === null)).toBe(true);
    expect(rejected.find(o => o.targetId === blocked.home.id && o.need === 'warmth')?.taskExperienceReason).toContain('remember a failed approach');
  });

  it('keeps the actual minimum commitment and the external controller authoritative', () => {
    const committed = alternativeHistory();
    committed.a.minCommit = committed.w.tick + 10;
    expect(ranking(committed.w, committed.p).ranked[0].targetId).toBe(committed.home.id);
    reviewActivity(committed.w, committed.p);
    expect(committed.p.activity).toBe(committed.a);
    slice(committed.w, committed.p, 10);
    reviewActivity(committed.w, committed.p);
    expect(committed.p.activity?.targetId).toBe(committed.home.id);
    const manual = alternativeHistory();
    const release = setExternalController({ controls: (_w, p) => p.id === manual.p.id, choose: () => ({ kind: 'defer' }) });
    try {
      reviewActivity(manual.w, manual.p);
      expect(manual.p.activity).toBe(manual.a);
      expect(manual.p.taskExperience?.thermalUntil).toBeUndefined();
    } finally { release(); }
  });

  it('does not displace a deadlier need with the remembered thermal alternative', () => {
    const { w, p, a } = alternativeHistory();
    p.needs.thirst = 1;
    const { ranked } = ranking(w, p);
    expect(ranked[0].need).toBe('thirst');
    expect(ranked.some(o => o.need === 'warmth')).toBe(false);
    reviewActivity(w, p);
    expect(p.activity).not.toBe(a);
    expect(p.activity?.need).toBe('thirst');
    expect(p.lastResult?.detail).toContain('a more urgent need');
    expect(p.taskExperience?.thermalUntil).toBeUndefined();
  });
});

describe('thermal evidence boundaries and compatibility', () => {
  it('counts actual work after arrival, never the preceding exposed journey', () => {
    const { w, p, fire } = fixture();
    Object.assign(p, { x: 25.5, y: 42.5, px: 25.5, py: 42.5 });
    const a = take(w, p, offered(w, p, 'warm', fire.id));
    slice(w, p, 30);
    expect(a.phase).toBe('travel');
    expect(p.taskExperience?.thermal).toBeUndefined();
    expect(a.data.warmthSpan).toBeUndefined();
    arrive(w, p, a);
    const at = w.tick;
    slice(w, p, 89);
    expect(p.taskExperience?.thermal).toBeUndefined();
    slice(w, p, 1);
    expect(p.taskExperience?.thermal?.[0]).toMatchObject({ target: fire.id, activity: a.id, since: at, tick: at + 90 });
  });

  it('restarts a span through the ordinary suspension boundary and physical re-entry', () => {
    const { w, p, fire, a } = atFire();
    slice(w, p, 45);
    suspendActivity(w, p);
    expect(p.suspended).toBe(a);
    const text = serializeWorld(w, 5), copy = deserializeWorld(text);
    expect(serializeWorld(copy, 5)).toBe(text);
    slice(w, p, 40);
    expect(p.taskExperience?.thermal).toBeUndefined();
    expect(resumeSuspended(w, p)).toBe(true);
    arrive(w, p, a);
    const at = w.tick;
    slice(w, p, 89);
    expect(p.taskExperience?.thermal).toBeUndefined();
    slice(w, p, 1);
    expect(p.taskExperience?.thermal?.[0]).toMatchObject({ target: fire.id, since: at, tick: at + 90 });
  });

  it.each([[60, 6, 12], [5, 1, 9.5]])('starts fresh when the seen hut changes from 20 to %i', (condition, roof, bonus) => {
    const { w, p, home } = fixture(341, 'hut');
    home.condition = 20; observe(w, p, home);
    const a = take(w, p, offered(w, p, 'rest', home.id));
    arrive(w, p, a); slice(w, p, 45);
    // A controlled change to a real physical roof checks the sampling boundary;
    // it is not a claim that an autonomous repair was generated or paid for here.
    home.condition = condition; observe(w, p, home);
    slice(w, p, 1);
    const changed = w.tick;
    slice(w, p, 89);
    expect(p.taskExperience?.thermal).toBeUndefined();
    slice(w, p, 1);
    expect(p.taskExperience?.thermal?.[0]).toMatchObject({ target: home.id, since: changed, tick: changed + 90, protection: { roof } });
    expect(shelterAt(w, p.x, p.y, p).bonus).toBe(bonus);
  });

  it('bounds retained first-hand spans and expires their use without permanent avoidance', () => {
    const s = stage('thermal-memory-cap'), { w } = s;
    w.settings.dynamics = 'rich'; w.settings.rulesVersion = 341;
    w.tick = 600; w.light = 0.9;
    Object.assign(w.weather, { temp: 4, rain: 0.5, storm: 0.5 });
    const p = addPerson(s, 'Ada', 12.5, 44.5, { hunger: 100, thirst: 100, energy: 90 });
    p.needs.warmth = 25;
    const homes = Array.from({ length: 8 }, (_, i) => building(s, 'hut', 10 + i * 4, 40, p.hhId));
    done(s); learn(w, p, ...homes);
    for (const home of homes) {
      const point = doorPoint(home);
      const a = newActivity(w, p, { kind: 'rest', label: 'Sheltering at the hut', goal: 'get warm', need: 'warmth', targetId: home.id, targetType: 'building', spotX: point.x, spotY: point.y, amount: 91, maxTicks: 800 });
      startActivity(w, p, a); arrive(w, p, a); finish(w, p, a);
    }
    expect(p.taskExperience?.thermal).toHaveLength(6);
    expect(p.taskExperience!.thermal![0].target).toBe(homes[2].id);
    w.tick += 2 * DAY + 1;
    expect(describeWarmthExperience(w, p)).toEqual([]);
    const a = newActivity(w, p, { kind: 'rest', label: 'Sheltering at the hut', goal: 'get warm', need: 'warmth', targetId: homes[7].id, targetType: 'building', here: true, amount: 100 });
    startActivity(w, p, a); slice(w, p, 91);
    expect(p.taskExperience?.thermal?.every(s => w.tick - s.tick <= 2 * DAY)).toBe(true);
    expect(p.taskExperience?.thermal).toHaveLength(1);
    expect(conservationReport(w).ok).toBe(true);
  });

  it('saves an active span and produces an identical full-world continuation after reload', () => {
    const { w, p, a } = atFire();
    slice(w, p, 37);
    expect(a.data.warmthSpan).toBeDefined();
    const text = serializeWorld(w, 5), copy = deserializeWorld(text);
    expect(serializeWorld(copy, 5)).toBe(text);
    const release = setExternalController({ controls: (_w, q) => q.id === p.id, choose: () => ({ kind: 'defer' }) });
    try {
      for (let i = 0; i < 140; i++) { stepWorld(w); stepWorld(copy); }
    } finally { release(); }
    expect(deepHash(copy)).toBe(deepHash(w));
    expect(serializeWorld(copy, 5)).toBe(serializeWorld(w, 5));
    expect(conservationReport(w).ok).toBe(true);
  });

  it('keeps ranking, inspectors and the actual protocol prompt observational', () => {
    const { w, p } = alternativeHistory();
    const before = serializeWorld(w, 5), hash = hashWorld(w);
    for (let i = 0; i < 3; i++) {
      const { ctx, ranked } = ranking(w, p);
      prioritizeWarmthResponse(ctx, ranked);
      const observed = observeInhabitant(w, p, ctx, ranked, { version: 18 });
      for (const protocol of ['inhabitant/35', 'inhabitant/36', 'inhabitant/37', 'inhabitant/38']) {
        const prompt = buildPrompt({ observation: observed, protocol, memory: protocol.endsWith('36') || protocol.endsWith('38') });
        expect(observationFromPrompt(prompt.user)).toEqual(observed);
      }
      describePerson(w, p.id, { opportunities: true });
      describeWarmthExperience(w, p);
    }
    expect(hashWorld(w)).toBe(hash);
    expect(serializeWorld(w, 5)).toBe(before);
  });

  it.each([
    ['future sample', (w: World, p: Person) => { p.taskExperience!.thermal![0].tick = w.tick + 1; }],
    ['non-finite warmth', (_w: World, p: Person) => { p.taskExperience!.thermal![0].endWarmth = Infinity; }],
    ['inverted weather range', (_w: World, p: Person) => { p.taskExperience!.thermal![0].minTemp = 10; p.taskExperience!.thermal![0].maxTemp = 0; }],
    ['unexpected evidence field', (_w: World, p: Person) => { (p.taskExperience!.thermal![0] as any).remotePrediction = 50; }],
    ['unsupported older rules', (w: World) => { w.settings.rulesVersion = 340; }],
    ['overlong reconsideration', (w: World, p: Person) => { p.taskExperience!.thermalUntil = w.tick + 241; }],
    ['invalid active interval', (_w: World, p: Person) => { p.activity!.data.warmthSpan.ticks = 90; }],
  ] as const)('rejects malformed saved thermal state: %s', (_label, corrupt) => {
    const source = atFire(); slice(source.w, source.p, 91);
    const w = deserializeWorld(serializeWorld(source.w, 5)), p = w.byId.get(source.p.id) as Person;
    corrupt(w, p);
    expect(() => validateWarmthExperience(w, p)).toThrow(/thermal/i);
    expect(() => deserializeWorld(serializeWorld(w, 5))).toThrow(/thermal/i);
  });

  it('adds no thermal state or behavior in the removal arm, including actual full-world continuation', () => {
    const old = atFire(340); slice(old.w, old.p, 101);
    setWarmthResponse(false);
    const removed = atFire(341); slice(removed.w, removed.p, 101);
    expect(warmthResponseOn()).toBe(false);
    expect(hasWarmthResponse(removed.w)).toBe(false);
    expect(removed.p.taskExperience?.thermal).toBeUndefined();
    expect(removed.a.data.warmthSpan).toBeUndefined();
    const release = setExternalController({ controls: (_w, p) => p.id === old.p.id, choose: () => ({ kind: 'defer' }) });
    try {
      for (let i = 0; i < 180; i++) { stepWorld(old.w); stepWorld(removed.w); }
    } finally { release(); }
    // Normalize only the declared rules label, never any actual outcome or memory.
    removed.w.settings.rulesVersion = 340;
    expect(serializeWorld(removed.w, 5)).toBe(serializeWorld(old.w, 5));
  });
});

describe('actual limits of a remembered thermal comparison', () => {
  it('does not call a now-steady need continued deterioration because of rounding', () => {
    const { w, p, a } = alternativeHistory();
    // Test-only calculation establishes a physically neutral current tick. The
    // inhabitant's decision receives its own observed change, not this formula.
    w.weather.temp = p.needs.warmth / 5 - 2 - fireWarmth(w, p.x, p.y) + w.weather.rain * 3.6;
    const before = p.needs.warmth;
    slice(w, p, 1);
    expect(p.needs.warmth).toBeCloseTo(before, 10);
    expect(ranking(w, p).ranked.every(o => warmthReconsideration(w, p, a, o) === null)).toBe(true);
    reviewActivity(w, p);
    expect(p.activity).toBe(a);
  });

  it('keeps real collision and failure when a newly chosen return route is obstructed', () => {
    const { w, p, home, a } = alternativeHistory();
    reviewActivity(w, p);
    const next = p.activity!;
    expect(next).not.toBe(a);
    expect(next.targetId).toBe(home.id);
    expect(next.phase).toBe('travel');
    const before = { x: p.x, y: p.y, indoors: p.indoors }, samples = p.taskExperience!.thermal!.length;
    // A new empty layout physically obstructs the door after selection. No work,
    // materials or special passage is granted to the would-be visitor.
    createSite(w, 'hut', home.doorX, home.doorY, p.hhId, p.id);
    slice(w, p, 1);
    expect(p.activity).not.toBe(next);
    expect(p.lastResult?.outcome).toBe('failed');
    expect(p.lastResult?.detail).toMatch(/way|path|blocked/);
    expect({ x: p.x, y: p.y, indoors: p.indoors }).toEqual(before);
    expect(p.taskExperience!.thermal).toHaveLength(samples);
    expect(p.cooldowns['opt:' + next.data.optKey]).toBeGreaterThan(w.tick);
    expect(conservationReport(w).ok).toBe(true);
  });

  it('does not use unobserved remote damage, then withdraws the inference once the person sees it', () => {
    const original = alternativeHistory();
    const w = deserializeWorld(serializeWorld(original.w, 5)), p = w.byId.get(original.p.id) as Person;
    const home = w.buildings.find(x => x.id === original.home.id)!;
    const before = ranking(original.w, original.p).ranked.map(o => [o.key, o.taskExperienceReason]);
    home.condition = 20; // A hidden change only: no perception, message or memory edit.
    expect(p.beliefs[home.id].cond).toBe(100);
    expect(ranking(w, p).ranked.map(o => [o.key, o.taskExperienceReason])).toEqual(before);
    observe(w, p, home);
    expect(p.beliefs[home.id].cond).toBe(20);
    expect(ranking(w, p).ranked.every(o => warmthReconsideration(w, p, p.activity!, o) === null)).toBe(true);
  });

  it('does not attribute the warmth of neighbouring cover to a fire alone', () => {
    const s = stage('thermal-combined-protection'), { w } = s;
    w.settings.dynamics = 'rich'; w.settings.rulesVersion = 341;
    w.tick = 600; w.light = 0.9;
    Object.assign(w.weather, { temp: -6, rain: 0.8, storm: 0.8 });
    const p = addPerson(s, 'Ada', 38.5, 42.5, { hunger: 95, thirst: 95, energy: 80 });
    p.needs.warmth = 30;
    const fire = building(s, 'fire', 36, 42); fire.fuel = 5000;
    const cover = building(s, 'lean_to', 37, 42, p.hhId);
    const hut = building(s, 'lean_to', 40, 40, p.hhId); hut.condition = 20;
    done(s); learn(w, p, fire, cover, hut);
    const warm = take(w, p, offered(w, p, 'warm', fire.id));
    arrive(w, p, warm);
    expect(shelterAt(w, p.x, p.y, p).bonus).toBe(5);
    slice(w, p, 91);
    const remembered = p.taskExperience!.thermal!.find(x => x.target === fire.id)!;
    expect(remembered.endWarmth).toBeGreaterThan(remembered.startWarmth + 2);
    expect(remembered.protection.nearby.some(x => x.id === cover.id)).toBe(true);
    endActivity(w, p, 'interrupted', 'staged change after actual shared fire-and-cover exposure');
    const rest = take(w, p, offered(w, p, 'rest', hut.id));
    arrive(w, p, rest); slice(w, p, 91);
    const trial = ranking(w, p).ranked.find(o => o.kind === 'warm' && o.targetId === fire.id)!;
    expect(warmthReconsideration(w, p, rest, trial)).not.toBeNull();
    cover.condition = 20;
    observe(w, p, cover); // known changed supporting roof, with the same burning fire
    const changed = ranking(w, p).ranked.find(o => o.kind === 'warm' && o.targetId === fire.id)!;
    expect(warmthReconsideration(w, p, rest, changed)).toBeNull();
    expect(fire.fuel).toBeGreaterThan(0);
  });
});

function indoorCoolingAfterWolfSighting(expired = false) {
  const s = stage('thermal-known-outdoor-danger'), { w } = s;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = 341;
  w.tick = 600; w.light = 0.9;
  Object.assign(w.weather, { temp: -8.6, rain: 0.8, storm: 0.8 });
  const p = addPerson(s, 'Ada', 38.5, 42.5, { hunger: 100, thirst: 100, energy: 80 });
  p.needs.warmth = 30;
  const fire = building(s, 'fire', 36, 42); fire.fuel = 5000;
  const cover = building(s, 'lean_to', 37, 42, p.hhId);
  const home = building(s, 'hut', 40, 40, p.hhId);
  home.condition = expired ? 100 : 5;
  w.households.find(h => h.id === p.hhId)!.homeId = home.id;
  done(s); learn(w, p, fire, cover, home);
  const first = take(w, p, offered(w, p, 'warm', fire.id));
  arrive(w, p, first); slice(w, p, 91);
  expect(p.taskExperience?.thermal?.some(x => x.target === fire.id && x.endWarmth > x.startWarmth + 2)).toBe(true);
  // Staged arrival of a real wolf: the actor must actually perceive it. No danger
  // record is manufactured and no new knowledge is supplied from inside.
  const wolf = makeWolf(w, 36.5, 43.1);
  wolf.state = 'stalk'; wolf.targetId = p.id; wolf.until = w.tick + 2000;
  rebuildMobileGrid(w); perceive(w, p);
  expect(p.seen.some(x => x.id === wolf.id)).toBe(true);
  expect(p.beliefs[wolf.id]?.kind).toBe('danger');
  const flee = generateOptions(w, p, true, true).options.find(o => o.kind === 'flee' && o.make);
  expect(flee).toBeDefined();
  const refuge = take(w, p, flee!);
  expect(refuge.targetId).toBe(home.id);
  for (let i = 0; i < 300 && !p.indoors; i++) slice(w, p, 1);
  expect(p.indoors).toBe(home.id);
  if (p.activity === refuge) finish(w, p, refuge);
  const sighting = p.beliefs[wolf.id].seen;
  if (expired) {
    while (w.tick - sighting < 710) {
      if (!p.activity) take(w, p, offered(w, p, 'rest', home.id));
      slice(w, p, 1);
    }
    if (p.activity) endActivity(w, p, 'interrupted', 'staged roof damage after the old outdoor sighting');
    home.condition = 5; observe(w, p, home);
  }
  const rest = take(w, p, offered(w, p, 'rest', home.id));
  slice(w, p, 120);
  expect(p.activity).toBe(rest);
  expect(p.taskExperience?.thermal?.some(x => x.activity === rest.id && x.startWarmth > x.endWarmth + 2)).toBe(true);
  expect(p.seen.some(x => x.id === wolf.id)).toBe(false);
  expect(p.beliefs[wolf.id].seen).toBe(sighting);
  return { ...s, p, home, fire, wolf, rest, sighting };
}

it('keeps a recently seen outdoor wolf relevant to a new thermal departure without creating indoor fear', () => {
  const { w, p, fire, rest, sighting } = indoorCoolingAfterWolfSighting();
  expect(w.tick - sighting).toBeLessThan(700);
  const { ctx, ranked } = ranking(w, p);
  expect(ctx.dangers).toEqual([]); // the established indoor safety behavior remains intact
  expect(ctx.seenAnimals).toEqual([]);
  expect(ctx.options.some(o => o.kind === 'flee' || o.kind === 'defend')).toBe(false);
  const outdoors = ranked.find(o => o.kind === 'warm' && o.targetId === fire.id)!;
  expect(outdoors).toBeDefined();
  expect(warmthReconsideration(w, p, rest, outdoors)).toBeNull();
  expect(outdoors.taskExperienceReason ?? '').not.toContain('no milder weather');
  expect(outdoors.taskExperienceReason).toContain('remember recent danger');
  expectVisibleResponse(w, p, fire.id, 'remember recent danger');
  reviewActivity(w, p);
  expect(p.activity).toBe(rest);
});

it('allows reconsideration after that unrefreshed outdoor sighting expires, without claiming the route safe', () => {
  const { w, p, fire, rest, sighting } = indoorCoolingAfterWolfSighting(true);
  expect(w.tick - sighting).toBeGreaterThanOrEqual(700);
  const outdoors = ranking(w, p).ranked.find(o => o.kind === 'warm' && o.targetId === fire.id)!;
  expect(warmthReconsideration(w, p, rest, outdoors)).toMatch(/not guaranteed/);
  expect(p.beliefs[fire.id].src).toBe('seen');
  reviewActivity(w, p);
  expect(p.activity?.targetId).toBe(fire.id);
  expect(p.activity?.phase).toBe('travel');
});

function conflictingHistory(o: { temp?: number; initial?: number; homeCondition?: number; repair?: boolean; thirdTicks?: number } = {}) {
  const s = stage('thermal-conflicting-history'), { w } = s;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = 341; w.tick = 0; w.light = 0.9;
  Object.assign(w.weather, { temp: o.temp ?? -9.5, rain: 0.8, storm: 0.8 });
  const p = addPerson(s, 'Ari', 35.5, 42.5, { hunger: 98, thirst: 98, energy: 75 });
  p.needs.warmth = o.initial ?? 50; p.needs.social = 100;
  const hall = building(s, 'hall', 32, 41), fire = building(s, 'fire', 36, 42), home = building(s, 'hut', 38, 39, p.hhId);
  fire.fuel = 5000; home.condition = o.homeCondition ?? 100;
  const crowd: { x: number; y: number; people: Person[] }[] = [];
  for (let y = 41; y <= 43; y++) for (let x = 35; x <= 37; x++) if (x !== 36 || y !== 42)
    crowd.push({ x, y, people: [addPerson(s, 'Bystander', x + 0.5, y + 0.5), addPerson(s, 'Bystander', x + 0.5, y + 0.5)] });
  done(s); learn(w, p, hall, fire, home);
  function occupancy(ox: number, oy: number) {
    // Staged bystanders use the existing soft crowding contract. The actor is
    // never moved: each visit asks the ordinary option for a legal stand point.
    for (const c of crowd) for (const q of c.people) {
      if (q.activity) endActivity(w, q, 'interrupted', 'staged crowd changes places');
      if (c.x === ox && c.y === oy) continue;
      startActivity(w, q, newActivity(w, q, { kind: 'warm', label: 'Staged occupied neighbouring position', goal: 'warming', need: 'warmth', targetId: fire.id, targetType: 'building', spotX: c.x + 0.5, spotY: c.y + 0.5, here: true, amount: 1000, maxTicks: 2000 }));
    }
  }
  occupancy(35, 42);
  const first = take(w, p, offered(w, p, 'warm', fire.id)); arrive(w, p, first); slice(w, p, 220);
  expect(shelterAt(w, p.x, p.y, p).cover).toBe(0.85);
  const positive = p.taskExperience!.thermal!.find(s => s.target === fire.id && s.endWarmth > s.startWarmth + 2)!;
  expect(positive).toBeDefined();
  endActivity(w, p, 'interrupted', 'staged later visit to the same fire');
  if (o.repair) { hall.condition = 20; observe(w, p, hall); }
  else occupancy(37, 41);
  const second = take(w, p, offered(w, p, 'warm', fire.id)); arrive(w, p, second); slice(w, p, 91);
  const negative = p.taskExperience!.thermal!.find(s => s.activity === second.id && s.startWarmth > s.endWarmth + 2)!;
  expect(negative).toBeDefined();
  if (!o.repair) expect(shelterAt(w, p.x, p.y, p).cover).toBe(0);
  endActivity(w, p, 'interrupted', 'staged try of the known hut');
  // A controlled change at the known physical repair boundary tests observation
  // and reconsideration; it is not automatic or free building repair.
  if (o.repair) { hall.condition = 100; observe(w, p, hall); }
  const rest = take(w, p, offered(w, p, 'rest', home.id)); arrive(w, p, rest); // At −9.5 the first interval cools 29.23 → 26.41. The next loses just 1.64.
  slice(w, p, o.thirdTicks ?? 91);
  expect(p.activity).toBe(rest);
  expect(p.needs.warmth).toBeLessThan(42);
  expect(p.taskExperience!.thermal!.some(s => s.activity === rest.id && s.startWarmth > s.endWarmth + 2)).toBe(true);
  return { ...s, p, hall, fire, home, first, second, positive, negative, rest };
}

it('does not overlook newer low-cooling evidence when an older positive span used another legal stand point', () => {
  const { w, p, fire, home, positive, negative, rest } = conflictingHistory();
  expect(negative.tick).toBeGreaterThan(positive.tick);
  expect(negative.endWarmth).toBeLessThan(42);
  expect(negative.protection).toEqual(positive.protection);
  expect(Math.hypot(positive.x - negative.x, positive.y - negative.y)).toBeGreaterThan(1);
  const other = ranking(w, p).ranked.find(o => o.kind === 'warm' && o.targetId === fire.id)!;
  expect(other).toBeDefined();
  expect(warmthReconsideration(w, p, rest, other)).toBeNull();
  expectVisibleResponse(w, p, fire.id, 'newer cold spell');
  reviewActivity(w, p);
  expect(p.activity).toBe(rest);
  expect(p.indoors).toBe(home.id);
  slice(w, p, 99);
  // A sound hut at −9.5 approaches a physical target of 22.5.
  expect(p.needs.warmth).toBeGreaterThan(20);
  expect(conservationReport(w).ok).toBe(true);
});

it('stops claiming a continuing large loss once the newer interval levels out', () => {
  const { w, p, fire, rest } = conflictingHistory({ thirdTicks: 181 });
  const measured = p.taskExperience!.thermal!.filter(s => s.activity === rest.id);
  expect(measured).toHaveLength(2);
  expect(measured[1].startWarmth - measured[1].endWarmth).toBeLessThan(2);
  const other = ranking(w, p).ranked.find(o => o.kind === 'warm' && o.targetId === fire.id)!;
  expect(warmthReconsideration(w, p, rest, other)).toBeNull();
  expect(other.taskExperienceReason ?? '').not.toContain('newer cold spell');
});

it('can reconsider after a personally observed repair restores the earlier successful protection', () => {
  const { w, p, fire, hall, positive, negative, rest } = conflictingHistory({ temp: -12, initial: 30, repair: true, thirdTicks: 181 });
  expect(negative.endWarmth).toBeLessThan(42);
  expect(positive.protection.nearby.find(x => x.id === hall.id)?.roof).toBe(1);
  expect(negative.protection.nearby.find(x => x.id === hall.id)?.roof).toBe(0);
  const other = ranking(w, p).ranked.find(o => o.kind === 'warm' && o.targetId === fire.id)!;
  expect(warmthReconsideration(w, p, rest, other)).not.toBeNull();
  const before = p.needs.warmth;
  reviewActivity(w, p);
  expect(p.activity?.targetId).toBe(fire.id);
  arrive(w, p, p.activity!); slice(w, p, 91);
  expect(shelterAt(w, p.x, p.y, p).cover).toBe(0.85);
  expect(p.needs.warmth).toBeGreaterThan(before + 2);
  expect(conservationReport(w).ok).toBe(true);
});

it('does not treat a newer comfortable cooling spell as proof that the fire cannot help a colder person', () => {
  const { w, p, fire, positive, negative, rest } = conflictingHistory({ temp: -5, initial: 60, homeCondition: 5, thirdTicks: 201 });
  expect(negative.endWarmth).toBeGreaterThanOrEqual(42);
  expect(positive.protection).toEqual(negative.protection);
  const other = ranking(w, p).ranked.find(o => o.kind === 'warm' && o.targetId === fire.id)!;
  expect(warmthReconsideration(w, p, rest, other)).not.toBeNull();
  reviewActivity(w, p);
  expect(p.activity?.targetId).toBe(fire.id);
});

it('does not revive a discredited favorable span after a tiny weather improvement', () => {
  const { w, p, fire, rest } = conflictingHistory();
  w.weather.temp += 0.01;
  const before = p.needs.warmth;
  slice(w, p, 1);
  expect(p.needs.warmth).toBeLessThan(before);
  const other = ranking(w, p).ranked.find(o => o.kind === 'warm' && o.targetId === fire.id)!;
  expect(warmthReconsideration(w, p, rest, other)).toBeNull();
  expect(other.taskExperienceReason).toContain('newer cold spell');
  reviewActivity(w, p);
  expect(p.activity).toBe(rest);
});
