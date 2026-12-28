import { deepHash } from './helpers/golden';
import { expect, it, vi } from 'vitest';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { conservationReport, snapshotInitial } from '../src/sim/economy';
import { createExperiment, type ExperimentInput } from '../src/sim/experiment';
import { createWorld } from '../src/sim/factory';
import { conceptionTick } from '../src/sim/lifecycle';
import { updateNeeds } from '../src/sim/needs';
import { currentWorldSettings } from '../src/sim/profiles';
import { updateSources } from '../src/sim/sources';
import { hashWorld, stepWorld } from '../src/sim/world';
import { addPerson, building, done, stage } from './helpers/kit';

function founded(runtime?: ExperimentInput['runtime']) {
  const settings = { ...currentWorldSettings('normal', 'pressure-contract'), population: 10 };
  return createWorld(runtime ? { ...settings, experiment: createExperiment({ runtime }) } : settings);
}

it.each([0, 0.25, 4])('scales only the selected passive drain by %s', (factor) => {
  const keys = { hungerDecay: 'hunger', thirstDecay: 'thirst', socialDecay: 'social', fatigueAccumulation: 'energy' } as const;
  for (const [field, need] of Object.entries(keys)) {
    const control = founded(), changed = founded({ [field]: factor });
    const p = control.persons[0], q = changed.persons[0], before = { ...p.needs };
    p.seen = [];
    q.seen = [];
    updateNeeds(control, p);
    updateNeeds(changed, q);
    expect(before[need] - q.needs[need]).toBeCloseTo((before[need] - p.needs[need]) * factor, 10);
    for (const other of Object.values(keys))
      if (other !== need)
        expect(q.needs[other]).toBe(p.needs[other]);
  }
});

it('keeps deprivation damaging and motivating while allowing other fatalities', () => {
  for (const lethalNeeds of [true, false]) {
    const w = founded({ lethalNeeds }), p = w.persons[0];
    p.needs.thirst = 0;
    p.health = 1.01;
    updateNeeds(w, p);
    expect(p.health).toBeCloseTo(lethalNeeds ? 0.96 : 1, 8);
    p.health = 0.01;
    stepWorld(w);
    expect(p.alive).toBe(!lethalNeeds);
    if (!lethalNeeds) {
      expect(p.needs.thirst).toBe(0);
      p.health = 0;
      p.deathCause = 'wolf bite';
      stepWorld(w);
      expect(p.alive).toBe(false);
    }
  }
});

it('blocks only new conceptions in otherwise eligible couples', () => {
  for (const reproduction of [true, false]) {
    const s = stage('experiment-couple');
    const m = addPerson(s, 'Ada', 40, 40, { sex: 'f', age: 25, inv: { berries: 15 }, hunger: 70 });
    const f = addPerson(s, 'Tomas', 40, 40, { sex: 'm', age: 26, hh: m.hhId });
    m.partnerId = f.id;
    f.partnerId = m.id;
    const house = building(s, 'hut', 42, 40, m.hhId);
    s.w.households.find(h => h.id === m.hhId)!.homeId = house.id;
    const w = done(s);
    w.settings.experiment = createExperiment({ runtime: { reproduction } });
    const roll = vi.spyOn(w.rng, 'next').mockReturnValue(0);
    conceptionTick(w);
    expect(m.pregnantUntil > 0).toBe(reproduction);
    expect(m.partnerId).toBe(f.id);
    roll.mockRestore();
  }
});

it('freezes or accelerates a finite source refill and records each created unit', () => {
  const control = founded(), bush = control.sources.find(s => s.type === 'berry_bush')!;
  bush.regrowTimer = 0;
  bush.amount = 0;
  control.weather.rain = 0;
  updateSources(control);
  const ordinaryIncrement = bush.regrowTimer;
  expect(ordinaryIncrement).toBeGreaterThan(0);
  for (const resourceRegeneration of [0, 1, 4]) {
    const w = founded({ resourceRegeneration }), s = w.sources.find(s => s.type === 'berry_bush')!;
    s.amount = 0;
    s.regrowTimer = s.regrowEvery - 2 * ordinaryIncrement;
    w.weather.rain = 0;
    snapshotInitial(w);
    updateSources(w);
    expect(s.amount).toBe(resourceRegeneration === 4 ? 1 : 0);
    expect(conservationReport(w).ok).toBe(true);
  }
});

it('combined zero drains continue identically after reload in autonomous execution', () => {
  const w = founded({ hungerDecay: 0, thirstDecay: 0, socialDecay: 0, fatigueAccumulation: 0, lethalNeeds: false, reproduction: false, resourceRegeneration: 0 });
  for (let tick = 0; tick < 120; tick++)
    stepWorld(w);
  const restored = deserializeWorld(serializeWorld(w));
  for (let tick = 0; tick < 120; tick++) {
    stepWorld(w);
    stepWorld(restored);
  }
  expect(deepHash(restored)).toBe(deepHash(w));
  expect(conservationReport(w).ok).toBe(true);
});
