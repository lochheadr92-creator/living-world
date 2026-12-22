import { afterEach, describe, expect, it } from 'vitest';
import { addPerson, building, done, learn, stage } from './helpers/kit';
import { endActivity, startActivity, stepActivity } from '../src/sim/activities';
import { generateOptions, rankOptions } from '../src/sim/decision';
import { setExternalController } from '../src/sim/external';
import { auditOpportunities } from '../src/sim/inspect';
import { updateNeeds } from '../src/sim/needs';
import { perceive } from '../src/sim/perception';
import { prepareTaskAttempt } from '../src/sim/task_experience';
import { assessWarmthSnapshot, hasWarmthResponse, setWarmthResponse, thermalOptionReason, warmthResponseOn } from '../src/sim/task_warmth';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { observeInhabitant } from '../src/agent/observe';
import { hashWorld, stepWorld } from '../src/sim/world';
import type { Activity, Person, World } from '../src/sim/types';

// STAGED reporting regressions. Real needs/perception/work create every sample.
// Fixed-weather slices do not represent autonomous worlds or population benefit.
function fixture(version = 341, warmth = 35) {
  const s = stage('warmth-feedback-contract');
  const { w } = s;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = version;
  w.tick = 600; w.light = 0.9;
  Object.assign(w.weather, { temp: 0, rain: 0, storm: 0 });
  const p = addPerson(s, 'Mira', 35.5, 35.5, { hunger: 95, thirst: 95, energy: 70 });
  const home = building(s, 'lean_to', 35, 35, p.hhId);
  p.needs.warmth = warmth;
  done(s); learn(w, p, home);
  return { ...s, p, home };
}
function take(w: World, p: Person, target: number, kind: 'rest' | 'warm' = 'rest'): Activity {
  const o = generateOptions(w, p, true, true).options.find(o => o.kind === kind && o.need === 'warmth' && o.targetId === target && o.make);
  if (!o) throw new Error('Missing ordinary sheltering option in staged reporting fixture');
  const a = o.make!();
  if (!a) throw new Error('Sheltering setup failed');
  a.data.optKey = o.key; prepareTaskAttempt(w, p, a, o); startActivity(w, p, a);
  return a;
}
function slice(w: World, p: Person, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    w.tick++; updateNeeds(w, p); perceive(w, p); stepActivity(w, p);
  }
}
function complete(version: number, warmth: number) {
  const s = fixture(version, warmth);
  // A comfortable actor needs an actual weather reason for the ordinary shelter option.
  if (warmth >= 42) Object.assign(s.w.weather, { rain: 0.8, storm: 0.8 });
  const a = take(s.w, s.p, s.home.id);
  for (let i = 0; i < 600 && s.p.activity === a; i++) slice(s.w, s.p, 1);
  expect(s.p.activity).not.toBe(a);
  expect(s.p.lastResult?.outcome).toBe('success');
  const sample = s.p.taskExperience?.thermal?.filter(x => x.activity === a.id).at(-1);
  if (hasWarmthResponse(s.w)) { expect(sample).toBeDefined(); expect(sample!.ended).toBeDefined(); }
  else expect(sample).toBeUndefined();
  return { ...s, a, sample: sample! };
}
function externalDetail(w: World, p: Person): string {
  const ctx = generateOptions(w, p, true, true);
  return observeInhabitant(w, p, ctx, rankOptions(ctx)).doing.lastResult?.detail ?? '';
}
function actualPostStepCooling(version = 341) {
  const s = fixture(version, 50);
  s.w.tick = 22800;
  Object.assign(s.w.weather, { kind: 'storm', temp: -8, rain: 1, storm: 1, nextChange: 25000 });
  learn(s.w, s.p, s.home);
  const release = setExternalController({ controls: (_w, p) => p.id === s.p.id, choose: () => ({ kind: 'defer' }) });
  try {
    const a = take(s.w, s.p, s.home.id);
    for (let i = 0; i < 240 && s.p.activity === a; i++) {
      stepWorld(s.w);
      const span = a.data.warmthSpan;
      const sample = s.p.taskExperience?.thermal?.filter(x => x.activity === a.id).at(-1);
      if (span && sample && sample.startWarmth - sample.endWarmth >= 2 && s.p.needs.warmth < 42 && span.lastChange < -0.0001) {
        expect(s.w.tick).toBe(span.lastTick + 1);
        expect(Math.round(s.p.needs.warmth * 10000) / 10000).toBe(span.lastWarmth);
        return { ...s, a, sample };
      }
    }
    throw new Error('The physical fixture did not produce a continuing cold post-step span');
  } finally { release(); }
}

afterEach(() => setWarmthResponse(true));

describe('rules 341 complete small-change thermal feedback', () => {
  it.each([
    { name: 'small positive', start: 34, sign: 1 },
    { name: 'small negative', start: 36, sign: -1 },
    { name: 'neutral', start: 35, sign: 0 },
  ])('reports a real $name sample separately from ending state', ({ start, sign }) => {
    const { w, p, sample } = complete(341, start);
    const delta = sample.endWarmth - sample.startWarmth;
    expect(Math.abs(delta)).toBeLessThan(2);
    if (sign === 0) expect(delta).toBe(0);
    else expect(Math.sign(delta)).toBe(sign);
    const detail = p.lastResult!.detail;
    expect(detail).toContain('90 work ticks');
    expect(detail).toContain(`${sample.since}–${sample.tick}`);
    expect(detail).toContain(`${sample.startWarmth.toFixed(1)}→${sample.endWarmth.toFixed(1)}`);
    expect(detail).toContain(`Ended ${sample.ended!.warmth.toFixed(1)}`);
    expect(detail).toMatch(sign > 0 ? /rising/ : sign < 0 ? /falling/ : /steady/);
    expect(detail).not.toMatch(/failed|failure|better alternative|insufficient/);
    expect(externalDetail(w, p)).toContain('90 work ticks');
    expect(externalDetail(w, p)).toContain('Ended');
    expect(serializeWorld(deserializeWorld(serializeWorld(w)))).toBe(serializeWorld(w));
  });

  it.each([34, 35, 36])('keeps the historical 340 small-span result unchanged from warmth %s', warmth => {
    const { p } = complete(340, warmth);
    expect(p.taskExperience?.thermal).toBeUndefined();
    expect(p.lastResult?.detail).toBe('done');
  });
});

describe('normal post-step inspector assessment', () => {
  it('shows the actual recorded cooling trend at a fresh 341 paused boundary without writes or RNG', () => {
    const { w, p, home } = actualPostStepCooling();
    const saved = serializeWorld(w), hash = hashWorld(w), rng = w.rng.getState();
    for (let i = 0; i < 3; i++) {
      const row = auditOpportunities(w, p).find(r => r.id === home.id && r.detail.startsWith('Current response check (fresh assessment): '));
      expect(row).toBeDefined();
      expect(row!.detail).toContain('I kept cooling');
      expect(row!.ranking).toBe('fresh');
      expect(row!.status).toBe('chosen');
      expect(row!.x).toBe(p.beliefs[home.id].x);
      expect(row!.y).toBe(p.beliefs[home.id].y);
    }
    expect(serializeWorld(w)).toBe(saved);
    expect(hashWorld(w)).toBe(hash); expect(w.rng.getState()).toEqual(rng);
  });
});


function workPosition(w: World, p: Person, a: Activity): void {
  for (let i = 0; i < 300 && p.activity === a && a.phase === 'travel'; i++) slice(w, p, 1);
  expect(p.activity).toBe(a); expect(a.phase).toBe('work');
}
function snapshotWithAlternative() {
  const s = stage('warmth-feedback-alternative'), { w } = s;
  w.settings.dynamics = 'rich'; w.settings.rulesVersion = 341; w.tick = 600; w.light = 0.9;
  Object.assign(w.weather, { temp: -6, rain: 0.8, storm: 0.8 });
  const p = addPerson(s, 'Mira', 41.5, 44.5, { hunger: 95, thirst: 95, energy: 70 });
  p.needs.warmth = 30;
  const home = building(s, 'house', 40, 40, p.hhId), fire = building(s, 'fire', 36, 42);
  fire.fuel = 5000; done(s); learn(w, p, home, fire);
  const first = take(w, p, home.id); workPosition(w, p, first); slice(w, p, 91);
  expect(p.taskExperience?.thermal?.some(x => x.target === home.id && x.endWarmth - x.startWarmth >= 2)).toBe(true);
  endActivity(w, p, 'interrupted', 'staged transition after a physically observed warm spell');
  const a = take(w, p, fire.id, 'warm'); workPosition(w, p, a); slice(w, p, 181);
  expect(p.needs.warmth).toBeLessThan(42);
  expect(p.taskExperience?.thermal?.some(x => x.activity === a.id && x.startWarmth - x.endWarmth >= 2)).toBe(true);
  // The actual work update is complete; advancing the boundary reproduces the
  // paused post-step clock without another needs/work update in this fixed-weather slice.
  w.tick++;
  expect(w.tick).toBe(a.data.warmthSpan.lastTick + 1);
  return { ...s, p, home, fire, a };
}
function checks(w: World, p: Person) {
  return auditOpportunities(w, p).filter(r => r.detail.startsWith('Current response check (fresh assessment): '));
}

describe('dated samples and truthful ending conditions', () => {
  it('does not present a measured cooling interval as the later warming ending', () => {
    const { w, p, home } = fixture(341, 36), a = take(w, p, home.id);
    workPosition(w, p, a); slice(w, p, 181);
    const sample = p.taskExperience!.thermal!.filter(s => s.activity === a.id).at(-1)!;
    expect(sample.endWarmth).toBeLessThan(sample.startWarmth);
    const measured = { since: sample.since, tick: sample.tick, start: sample.startWarmth, end: sample.endWarmth };
    w.weather.temp = 20;
    while (p.activity === a) slice(w, p, 1);
    expect(p.needs.warmth).toBeGreaterThan(sample.endWarmth + 2);
    const detail = p.lastResult!.detail;
    expect(detail).toContain(`${measured.since}–${measured.tick}`);
    expect(detail).toContain(`${measured.start.toFixed(1)}→${measured.end.toFixed(1)}`);
    expect(detail).toContain(`Ended ${p.needs.warmth.toFixed(1)}, rising`);
    expect(sample.startWarmth).toBe(measured.start); expect(sample.endWarmth).toBe(measured.end);
    expect(detail).not.toMatch(/still cold/i);
  });

  it('uses current ending warmth after a needs update without rewriting the recorded work interval', () => {
    const { w, p, a, sample } = actualPostStepCooling();
    const previousWork = a.data.warmthSpan.lastWarmth;
    Object.assign(w.weather, { temp: 20, rain: 0, storm: 0 });
    updateNeeds(w, p);
    expect(p.needs.warmth).toBeGreaterThan(previousWork);
    const ending = p.needs.warmth;
    endActivity(w, p, 'interrupted', 'danger nearby');
    expect(p.lastResult?.outcome).toBe('interrupted');
    expect(p.lastResult!.detail).toContain(`danger nearby. Warmth over 90 work ticks ${sample.since}–${sample.tick}`);
    expect(p.lastResult!.detail).toContain(`Ended ${ending.toFixed(1)}, rising`);
    expect(sample.ended!.warmth).toBe(previousWork);
  });

  it('preserves an interruption reason and does not invent a full sample before ninety actual work ticks', () => {
    const { w, p, home } = fixture(341, 36), a = take(w, p, home.id);
    workPosition(w, p, a); slice(w, p, 40);
    expect(p.taskExperience?.thermal?.some(s => s.activity === a.id)).not.toBe(true);
    endActivity(w, p, 'interrupted', 'another responsibility');
    expect(p.lastResult?.outcome).toBe('interrupted');
    expect(p.lastResult?.detail).toBe('another responsibility');
  });

  it('does not attribute an earlier roof context to an ending after newly observed damage', () => {
    const { w, p, home } = fixture(341, 36), a = take(w, p, home.id);
    workPosition(w, p, a); slice(w, p, 91);
    expect(p.taskExperience?.thermal?.some(s => s.activity === a.id)).toBe(true);
    home.condition = 20;
    slice(w, p, 1);
    expect(a.data.warmthSpan.protection.roof).toBe(0);
    endActivity(w, p, 'interrupted', 'another responsibility');
    expect(p.lastResult?.detail).toBe('another responsibility');
  });

  it.each([34, 36, 50])('removal reproduces the full 340 save from initial warmth %s', warmth => {
    const old = complete(340, warmth);
    setWarmthResponse(false);
    const removed = complete(341, warmth);
    expect(warmthResponseOn()).toBe(false); expect(hasWarmthResponse(removed.w)).toBe(false);
    expect(removed.p.lastResult).toEqual(old.p.lastResult);
    const a = JSON.parse(serializeWorld(old.w)), b = JSON.parse(serializeWorld(removed.w));
    b.world.settings.rulesVersion = a.world.settings.rulesVersion;
    expect(b).toEqual(a);
  });

  it('keeps identical physical completion and new feedback after a mid-span save and reload', () => {
    const { w, p, home } = fixture(341, 36), a = take(w, p, home.id);
    workPosition(w, p, a); slice(w, p, 120);
    const saved = serializeWorld(w), copy = deserializeWorld(saved), q = copy.byId.get(p.id) as Person;
    expect(serializeWorld(copy)).toBe(saved);
    for (let i = 0; i < 200 && p.activity === a; i++) { slice(w, p, 1); slice(copy, q, 1); }
    expect(p.activity).not.toBe(a);
    expect(p.lastResult!.detail).toContain('Warmth over 90 work ticks');
    expect(serializeWorld(copy)).toBe(serializeWorld(w));
  });
});

describe('inspector-only trend timing and isolation', () => {
  it('can explain a personally evidenced alternative without changing ranked options, manual observation or world state', () => {
    const { w, p, home, fire } = snapshotWithAlternative();
    const ctx = generateOptions(w, p, true, true), ranked = rankOptions(ctx);
    expect(ranked[0].targetId).toBe(fire.id);
    const beforeOptions = JSON.stringify(ranked), beforeManual = observeInhabitant(w, p, ctx, ranked);
    const before = serializeWorld(w), hash = hashWorld(w), rng = w.rng.getState();
    const view = assessWarmthSnapshot(ctx, ranked);
    expect(view).not.toBe(ranked);
    expect(view.map(o => o.key)).toEqual(ranked.map(o => o.key));
    expect(thermalOptionReason(view.find(o => o.targetId === home.id && o.kind === 'rest')!)).toContain('no milder weather');
    expect(view.every(o => !(o as any).warmthResponse)).toBe(true);
    expect(JSON.stringify(ranked)).toBe(beforeOptions);
    expect(observeInhabitant(w, p, ctx, ranked)).toEqual(beforeManual);
    expect(serializeWorld(w)).toBe(before); expect(hashWorld(w)).toBe(hash); expect(w.rng.getState()).toEqual(rng);
  });

  it.each([340, 341])('retains the old snapshot semantics at rules %s with feedback unavailable', version => {
    if (version === 341) setWarmthResponse(false);
    const { w, p } = complete(version, 36);
    expect(hasWarmthResponse(w)).toBe(false);
    expect(checks(w, p)).toEqual([]);
  });

  it.each(['rising', 'steady'] as const)('does not reuse a falling record after the latest actual work trend is %s', trend => {
    const { w, p, a } = actualPostStepCooling();
    Object.assign(w.weather, { rain: 0, storm: 0 });
    // Set current test weather to a warming or exactly neutral physical target;
    // no stored sample or trend value is fabricated.
    w.weather.temp = trend === 'rising' ? 20 : (p.needs.warmth - 50) / 5 + 3;
    updateNeeds(w, p); perceive(w, p); stepActivity(w, p); w.tick++;
    expect(a.data.warmthSpan.lastChange).toBeGreaterThanOrEqual(0);
    if (trend === 'steady') expect(a.data.warmthSpan.lastChange).toBe(0);
    expect(checks(w, p)).toEqual([]);
  });

  it('does not overwrite a newer live needs change with the preceding recorded work trend', () => {
    const { w, p, a } = actualPostStepCooling();
    const old = a.data.warmthSpan.lastWarmth;
    Object.assign(w.weather, { temp: 20, rain: 0, storm: 0 });
    updateNeeds(w, p);
    expect(p.needs.warmth).toBeGreaterThan(old);
    expect(a.data.warmthSpan.lastChange).toBeLessThan(0);
    expect(checks(w, p)).toEqual([]);
  });

  it('does not extend stale work evidence into a later paused time', () => {
    const { w, p, a } = actualPostStepCooling();
    expect(checks(w, p).length).toBeGreaterThan(0);
    w.tick += 2;
    expect(w.tick - a.data.warmthSpan.lastTick).toBe(3);
    expect(checks(w, p)).toEqual([]);
  });
});
