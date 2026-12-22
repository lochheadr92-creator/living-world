import { expect, it } from 'vitest';
import { addPerson, building, done, learn, stage } from './helpers/kit';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { startActivity, stepActivity } from '../src/sim/activities';
import { decide, generateOptions, rankOptions } from '../src/sim/decision';
import { conservationReport } from '../src/sim/economy';
import { updateNeeds } from '../src/sim/needs';
import { perceive } from '../src/sim/perception';
import { describeTaskExperience } from '../src/sim/task_experience';
import { parseIntervention } from '../scripts/lab/lab';
import { CURRENT_RULES_VERSION } from '../src/sim/rulesversion';
import { stepWorld } from '../src/sim/world';

function outside(version = CURRENT_RULES_VERSION, heat: boolean | 'house' = false, child = false, rich = true) {
  const s = stage('awake-in-the-cold'), { w } = s;
  w.settings.dynamics = rich ? 'rich' : 'authored';
  w.settings.rulesVersion = version;
  // The little child's age, time and needs match the saved day-nine observation.
  const p = addPerson(s, 'Ada', 36.5, 41.5, child
    ? { age: 2, energy: 75.18, hunger: 41.46, thirst: 95.26 }
    : { age: 25, energy: 5, hunger: 93, thirst: 92 });
  const fire = heat === 'house' ? building(s, 'house', 39, 40, p.hhId) : heat ? building(s, 'fire', 39, 41) : null;
  if (fire?.type === 'fire') fire.fuel = 1000;
  done(s);
  w.tick = 20857;
  w.light = 0.04;
  p.needs.warmth = 19.87;
  p.needs.safety = 91;
  const bed = generateOptions(w, p, true).options.find(o => o.key === 'sleep:here')!;
  const a = bed.make!()!;
  a.data.optKey = bed.key;
  startActivity(w, p, a);
  stepActivity(w, p);
  expect(p.lastResult).toMatchObject({ outcome: 'partial', detail: 'too cold to sleep' });
  expect(p.activity).toBeNull();
  if (fire) learn(w, p, fire);
  return { w, p, fire };
}

it.each([true, false])('reproduces the only remaining option immediately retrying the cold ground at 345, child=%s', child => {
  const { w, p } = outside(345, false, child);
  expect(p.cooldowns['opt:sleep:here']).toBeGreaterThan(w.tick);
  expect(rankOptions(generateOptions(w, p, true)).map(o => o.key)).toEqual(['sleep:here']);
});

it.each([true, false])('offers bounded rest with no known shelter after a failed sleep, child=%s', child => {
  const { w, p } = outside(CURRENT_RULES_VERSION, false, child);
  const before = serializeWorld(w);
  const ctx = generateOptions(w, p, true, true);
  expect(rankOptions(ctx).map(o => o.key)).not.toContain('sleep:here');
  expect(ctx.blocked.some(o => o.kind === 'sleep' && o.blocked?.includes('cold'))).toBe(true);
  expect(serializeWorld(w)).toBe(before);
  decide(w, p, 'awake');
  expect(p.activity).toMatchObject({ kind: 'rest', phase: 'work', label: expect.stringMatching(/awake/i) });
  expect(p.activity!.duration).toBeGreaterThan(1);
  expect(p.activity!.duration).toBeLessThan(100);
  expect(p.needs.warmth).toBe(19.87);
  expect(conservationReport(w).ok).toBe(true);
});

it.each([true, 'house'] as const)('takes an available warming option after waking, heat=%s', heat => {
  const { w, p, fire } = outside(346, heat);
  Object.assign(w.weather, { temp: -3, rain: 0.1, storm: 0 });
  expect(describeTaskExperience(w, p).join(' ')).toContain('Woke from the cold');
  decide(w, p, 'awake');
  expect(p.activity).toMatchObject({ targetId: fire!.id, need: 'warmth' });
  expect(p.needs.warmth).toBe(19.87);
  expect(p.indoors).toBeFalsy();
  for (let i = 0; i < 180 && p.needs.warmth < 20; i++) {
    w.tick++;
    updateNeeds(w, p);
    perceive(w, p);
    stepActivity(w, p);
  }
  if (heat === 'house') expect(p.indoors).toBe(fire!.id);
  expect(p.needs.warmth).toBeGreaterThanOrEqual(20);
  expect(p.taskExperience?.coldWake).toBeUndefined();
  expect(describeTaskExperience(w, p).join(' ')).not.toContain('Woke from the cold');
  expect(generateOptions(w, p, true).options.some(o => o.kind === 'sleep')).toBe(true);
  expect(conservationReport(w).ok).toBe(true);
});

it('stays awake on the cold ground through repeated decisions and reconsiders on recovery', () => {
  const { w, p } = outside(346, false, true);
  Object.assign(w.weather, { temp: -9, rain: 1, storm: 0 });
  let starts = 0;
  for (let i = 0; i < 178; i++) {
    if (!p.activity) { decide(w, p, 'awake'); starts++; }
    expect(p.activity?.kind).not.toBe('sleep');
    w.tick++;
    updateNeeds(w, p);
    stepActivity(w, p);
  }
  expect(starts).toBeLessThan(10);
  expect(p.needs.warmth).toBeLessThan(19.87);
  expect(p.taskExperience?.coldWake).toBe(20857);
  Object.assign(w.weather, { temp: 23, rain: 0 });
  for (let i = 0; i < 100 && p.needs.warmth < 20; i++) {
    w.tick++;
    updateNeeds(w, p);
    stepActivity(w, p);
  }
  expect(p.taskExperience?.coldWake).toBeUndefined();
  expect(p.activity).toBeNull();
  expect(rankOptions(generateOptions(w, p, true)).map(o => o.key)).toContain('sleep:here');
});

it('does not displace a drink when parched', () => {
  const { w, p } = outside(346);
  p.needs.thirst = 0;
  p.needs.energy = 60;
  decide(w, p, 'parched');
  expect(p.activity?.need).toBe('thirst');
});

it.each([4, 5] as const)('preserves the decision and subsequent world in format %i', format => {
  const { w, p } = outside(346);
  const copy = deserializeWorld(serializeWorld(w, format));
  for (let i = 0; i < 180; i++) { stepWorld(w); stepWorld(copy); }
  expect(serializeWorld(w, format)).toBe(serializeWorld(copy, format));
  for (const tick of [-1, w.tick + 1, w.tick - 0.25]) {
    p.taskExperience!.coldWake = tick;
    expect(() => deserializeWorld(serializeWorld(w, format))).toThrow(/cold waking/);
  }
  p.taskExperience!.coldWake = w.tick;
  w.settings.rulesVersion = 345;
  expect(() => deserializeWorld(serializeWorld(w, format))).toThrow(/cold waking/);
});

it('retains the older decision on removal and writes no cold waking record in authored worlds', () => {
  const restore = parseIntervention('rich-no-346').install!();
  try {
    const { w, p } = outside(346);
    expect(p.taskExperience?.coldWake).toBeUndefined();
    expect(rankOptions(generateOptions(w, p, true)).map(o => o.key)).toEqual(['sleep:here']);
  } finally { restore(); }
  expect(outside(346, false, false, false).p.taskExperience?.coldWake).toBeUndefined();
});
