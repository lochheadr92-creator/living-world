import { deepHash } from './helpers/golden';
import { expect, it } from 'vitest';
import { Game } from '../src/app/game';
import { deserializeWorld, serializeWorld } from '../src/app/save';
import { runLive, runReplay } from '../src/agent/run';
import { createExperiment, prepareExperimentSettings } from '../src/sim/experiment';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings } from '../src/sim/profiles';
import { hashWorld, stepWorld } from '../src/sim/world';
import { firstOption } from './helpers/inhabit';

const ordinary = { ...currentWorldSettings('normal','experimental-contract'), population: 10 };
const settings = { ...ordinary, experiment: createExperiment({runtime:{hungerDecay:0.25}}) };

it('leaves disabled settings and legacy save representation alone', () => {
  expect(prepareExperimentSettings(ordinary)).toBe(ordinary);
  const text = serializeWorld(createWorld(ordinary));
  expect(text).not.toContain('"experiment"');
  expect(deserializeWorld(text).settings.experiment).toBeUndefined();
});

it('validates unknown keys, version, finite values, integer boundaries and incompatible combinations', () => {
  for (const input of [{runtime:{hungerDecay:NaN}}, {initial:{population:1.5}}, {runtime:{reproduction:0}},
    {initial:{expertise:'magic'}}, {runtime:{unknown:1}}, {observation:null}, {version:2}]) {
    expect(() => createExperiment(input as never)).toThrow();
  }
  for (const initial of [{ supplies:'none',stockpileUnits:8 },{settlementPattern:'outsider',outsiderCount:10},
    {expertise:'specialist',specialistCount:11},{geography:'unequal'}] as const) {
    expect(() => createWorld({...ordinary,experiment:createExperiment({initial})})).toThrow();
  }
  expect(() => createExperiment({runtime:{hungerDecay:0,thirstDecay:4}})).not.toThrow();
  const bytes = JSON.parse(serializeWorld(createWorld(settings)));
  bytes.world.settings.experiment.version = 2;
  expect(() => deserializeWorld(JSON.stringify(bytes))).toThrow(/version/);
});

it('validates before replacing the running game and clears the experiment on an ordinary restart', () => {
  const game = new Game(settings);
  const original = game.world;
  expect(() => game.restart({...ordinary,experiment:createExperiment({initial:{specialistCount:20,expertise:'specialist'}})})).toThrow();
  expect(game.world).toBe(original);
  game.restart(ordinary);
  expect(serializeWorld(game.world)).toBe(serializeWorld(createWorld(ordinary)));
});

it('reproduces generation and continuation and excludes observation choices from the causal hash', () => {
  const first = createWorld(settings);
  expect(serializeWorld(first)).toBe(serializeWorld(createWorld(settings)));
  const other = createWorld({...ordinary,experiment:createExperiment({runtime:settings.experiment.runtime,observation:{individuals:false}})});
  const restored = deserializeWorld(serializeWorld(first,5));
  for(let i=0;i<90;i++) for(const world of [first,other,restored]) stepWorld(world);
  expect(deepHash(restored)).toBe(deepHash(first));
  // compact hash: the two worlds differ in their recorded observation settings on purpose
  expect(hashWorld(other)).toBe(hashWorld(first));
  expect(restored.settings.experiment).toEqual(settings.experiment);
});

it('replays actual external decisions from an experimental starting save', async () => {
  const world = createWorld(settings);
  const start = serializeWorld(world);
  const result = await runLive(world,world.persons[0].id,firstOption,{until:200});
  const replay = runReplay(deserializeWorld(start),result.transcript);
  expect(result.transcript.calls.length).toBeGreaterThan(0);
  expect(deepHash(replay.world)).toBe(deepHash(result.world));
});

it('adjusts cooling without losing the weather and shelter response when the person warms', async () => {
  const { updateNeeds } = await import('../src/sim/needs');
  for (const warmthLoss of [0,1,4]) {
    const world = createWorld({...ordinary,experiment:createExperiment({runtime:{warmthLoss}})});
    const p = world.persons[0];
    world.weather.temp = -60;
    p.needs.warmth = 80;
    updateNeeds(world,p);
    expect(p.needs.warmth).toBeCloseTo(80 - 80*0.006*warmthLoss);
    world.weather.temp = 80;
    p.needs.warmth = 40;
    updateNeeds(world,p);
    expect(p.needs.warmth).toBeCloseTo(40 + 60*0.006);
  }
});

it('rejects a saved configuration with missing values, mismatched founders or an impossible ageing clock', () => {
  const config = createExperiment({initial:{population:10},runtime:{ageing:2}});
  const saved = serializeWorld(createWorld({...ordinary,experiment:config}),4);
  for (const corrupt of [
    (body: any) => { delete body.settings.experiment.runtime.hungerDecay; },
    (body: any) => { body.settings.population = 20; },
  ]) {
    const parsed = JSON.parse(saved);
    corrupt(parsed.world);
    expect(() => deserializeWorld(JSON.stringify(parsed))).toThrow();
  }
  const world = deserializeWorld(saved);
  world.persons[0].ageStartTick = world.tick + 1;
  expect(() => deserializeWorld(serializeWorld(world))).toThrow(/age clock/);
});

it('keeps a neutral experimental world identical to its ordinary twin apart from the recorded configuration', () => {
  const scaled = { ...currentWorldSettings('large','neutral-population'), population: 16, settlementFounders: 10 };
  for (const settings of [ordinary,scaled]) {
    const baseline = createWorld(settings);
    const observed = createWorld({...settings,experiment:createExperiment()});
    for(let i=0;i<60;i++) {stepWorld(baseline);stepWorld(observed);}
    const baselineSave = JSON.parse(serializeWorld(baseline));
    const experimentalSave = JSON.parse(serializeWorld(observed));
    delete experimentalSave.world.settings.experiment;
    expect(JSON.stringify(experimentalSave)).toBe(JSON.stringify(baselineSave));
  }
});
