import { expect, it } from 'vitest';
import { observeExperiment } from '../src/app/experiment_report';
import { TICKS_PER_YEAR } from '../src/sim/constants';
import { conservationReport } from '../src/sim/economy';
import { createExperiment } from '../src/sim/experiment';
import { experimentPresets, presetConfiguration } from '../src/sim/experiment_presets';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';

const available = experimentPresets.filter(p => p.settings);

it('expands independent settings and keeps the originating preset unchanged after customisation', () => {
  const workshop = experimentPresets.find(p => p.id === 'workshop')!;
  const original = presetConfiguration(workshop);
  const customised = createExperiment({ ...original, runtime: { ...original.runtime, hungerDecay: 0 } });
  expect(customised.initial).toEqual(original.initial);
  expect(customised.observation).toEqual(original.observation);
  expect(customised.runtime).toEqual({ ...original.runtime, hungerDecay: 0 });
  expect(presetConfiguration(workshop)).toEqual(original);
});

it('accounts for every proposed preset with stable identifiers', () => {
  expect(experimentPresets).toHaveLength(10);
  expect(new Set(experimentPresets.map(p => p.id)).size).toBe(10);
  expect(available).toHaveLength(10);
});

it('opens a continuous observation window of a thousand simulation years and records a short actual run', () => {
  const experiment = presetConfiguration(experimentPresets.find(p => p.id === 'thousand-year-question')!);
  expect(experiment.observation.durationDays).toBe(12000);
  const world = createWorld({ ...currentWorldSettings('normal','millennial-window'), experiment });
  const observer = observeExperiment(world,'preset-test');
  for (let i=0;i<40;i++) { stepWorld(world); observer.sample(); }
  const report = observer.report('smoke duration');
  expect(report.durationTicks).toBe(40);
  expect(report.horizonTick-report.startTick).toBe(1000 * TICKS_PER_YEAR);
  expect(report.terminationReason).toBe('smoke duration');
  expect(report.resources.conservation.ok).toBe(true);
  observer.stop();
});

for (const profile of ['normal', 'town', 'large', 'huge'] as const) {
  for (const preset of available) {
    it('creates and advances ' + preset.name + ' on ' + profile, () => {
      const experiment = presetConfiguration(preset);
      const world = createWorld({ ...currentWorldSettings(profile, 'preset-verification'), experiment });
      expect(world.settings.experiment).toEqual(experiment);
      expect(world.persons.length).toBe(world.settings.population);
      for (let i=0;i<12;i++) stepWorld(world);
      expect(world.tick).toBe(12);
      expect(conservationReport(world)).toEqual({ ok: true, diffs: [] });
    });
  }
}
