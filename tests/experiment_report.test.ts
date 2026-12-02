import { expect, it } from 'vitest';
import { Game } from '../src/app/game';
import { observeExperiment } from '../src/app/experiment_report';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { DAY } from '../src/sim/constants';
import { createExperiment } from '../src/sim/experiment';
import { shelveJob, startJob, workJob } from '../src/sim/facilities';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { RECIPE_BY_ID } from '../src/sim/recipes';
import { hashWorld, stepWorld } from '../src/sim/world';
import { addPerson, building, done, stage } from './helpers/kit';
const settings = { ...currentWorldSettings('normal', 'observer-contract'), population: 10, experiment: createExperiment() };

it('observing, reporting twice and detaching preserve exact saved state, RNG and existing hooks', () => {
  const w = createWorld(settings), twin = deserializeWorld(serializeWorld(w));
  let priorStarts = 0;
  const previous = { onActivityStart: () => { priorStarts++; } };
  w.hooks = previous;
  const observer = observeExperiment(w, 'test-source');
  for (let i = 0; i < 240; i++) {
    stepWorld(w);
    observer.sample();
    stepWorld(twin);
  }
  const result = observer.report('tick budget');
  expect(result.activity!.wakingTicks + result.activity!.time.sleep).toBe(2400);
  expect(result.durationTicks).toBe(240);
  expect(priorStarts).toBe(Object.values(result.activity!.starts).reduce((a, b) => a + b, 0));
  expect(priorStarts).toBeGreaterThan(0);
  expect(result.resources.conservation.ok).toBe(true);
  expect(observer.report('tick budget')).toEqual(result);
  observer.stop();
  expect(w.hooks).toBe(previous);
  expect(w.rng.getState()).toEqual(twin.rng.getState());
  expect(serializeWorld(w)).toBe(serializeWorld(twin));
});

it('counts held batches, actual contributions, shelved work and physical products independently', () => {
  const s = stage('observer-paid-work');
  const p = addPerson(s, 'Mira', 44, 44), yard = building(s, 'timber_yard', 50, 50, 0, { wood: 16 });
  const w = done(s), r = RECIPE_BY_ID.hew_planks;
  const o = observeExperiment(w, 'test');
  expect(startJob(w, yard, p, r, 0, 'test')).toBeNull();
  workJob(w, yard, p);
  shelveJob(w, yard, 'test interruption');
  expect(startJob(w, yard, p, r, 0, 'test')).toBeNull();
  let ticks = 1;
  while (yard.ops!.job && ticks < 1000) {
    workJob(w, yard, p);
    ticks++;
  }
  const report = o.report('fixture complete');
  expect(report.production.batchStarted).toEqual({ hew_planks: 2 });
  expect(report.production.batchAbandoned).toEqual({ hew_planks: 1 });
  expect(report.production.batchCompleted).toEqual({ hew_planks: 1 });
  expect(report.production.batchWork).toEqual({ hew_planks: ticks });
  expect(report.production.output).toEqual(yard.ops!.produced);
  expect(report.activity!.starts).toEqual({});
  expect(report.resources.conservation.ok).toBe(true);
  o.stop();
});

it('respects observation options and freezes endpoint measurements without stopping the world', () => {
  const w = createWorld({ ...settings, experiment: createExperiment({ observation: { activity: false, individuals: false, activityReasons: false, durationDays: 1 } }) });
  const o = observeExperiment(w, 'test');
  for (let i = 0; i < DAY; i++) {
    w.tick++;
    o.sample();
  }
  const result = o.report('export');
  expect(result.endTick).toBe(DAY);
  expect(result.activity).toBeUndefined();
  expect(result.individuals).toBeUndefined();
  expect(result.reasons).toBeUndefined();
  stepWorld(w);
  o.sample();
  expect(o.report('later')).toEqual(result);
  expect(w.tick).toBe(DAY + 1);
});

it('uses the same observer for manual steps, play and a fresh observation window after load', () => {
  const g = new Game(settings);
  g.advanceTicks(17);
  g.stepOnce();
  g.setPlaying(true);
  g.advance(.2);
  expect(g.experimentalReport()?.durationTicks).toBe(g.world.tick);
  const restored = deserializeWorld(serializeWorld(g.world)), previous = hashWorld(restored);
  g.restoreWorld(restored, restored.settings);
  expect(g.experimentalReport()?.durationTicks).toBe(0);
  expect(hashWorld(restored)).toBe(previous);
  g.restart(currentWorldSettings('normal', 'ordinary'));
  expect(g.experimentalReport()).toBeNull();
});
