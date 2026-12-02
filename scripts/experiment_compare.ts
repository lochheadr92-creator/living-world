// Matched fresh-world comparisons; every arm goes through ordinary generation and stepWorld.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { createHash } from 'node:crypto';
import { DAY } from '../src/sim/constants';
import { observeExperiment } from '../src/app/experiment_report';
import { createExperiment, prepareExperimentSettings, type ExperimentConfig, type ExperimentInput } from '../src/sim/experiment';
import { experimentPresets } from '../src/sim/experiment_presets';
import { createWorld } from '../src/sim/factory';
import { currentWorldSettings, settingsForProfile, type ProfileName } from '../src/sim/profiles';
import { stepWorld } from '../src/sim/world';
import { experimentRevision } from './experiment_revision';
const singles: Record<string, ExperimentInput | undefined> = {
  ordinary: undefined, abundance: { initial: { abundance: 2 } }, pressure: { runtime: { hungerDecay: 0.25, thirstDecay: 0.25 } },
  nonlethal: { runtime: { lethalNeeds: false } }, identical: { initial: { traitSpread: 0 } },
  stockpile: { initial: { stockpileItem: 'workshop', stockpileUnits: 60 } }, divided: { initial: { settlementPattern: 'divided' } },
};
const { values } = parseArgs({ args: process.argv.slice(2).filter(a => a !== '--'), options: {
    seeds: { type: 'string', default: 'meadow,river' }, populations: { type: 'string' }, profile: { type: 'string', default: 'normal' },
    arms: { type: 'string' }, config: { type: 'string' }, days: { type: 'string' }, ticks: { type: 'string' }, out: { type: 'string' },
  } });
if (!values.out)
  throw new Error('Specify --out with a directory for the JSON evidence.');
if (!['normal', 'town', 'large', 'huge'].includes(values.profile!))
  throw new Error('Unknown world profile.');
const profile = values.profile as ProfileName;
const cases = { ...singles };
for (const preset of experimentPresets)
  if (preset.settings && !preset.unavailable)
    cases[preset.id] = preset.settings;
if (values.config) {
  const raw: unknown = JSON.parse(readFileSync(values.config, 'utf8').replace(/^\uFEFF/, ''));
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    throw new Error('Configuration must be an object.');
  if ('version' in raw) {
    cases.custom = prepareExperimentSettings({ ...currentWorldSettings(profile, 'config-validation'),
      ...(values.populations ? { population: Number(values.populations.split(',')[0]) } : {}), experiment: raw as ExperimentConfig }).experiment!;
  }
  else
    cases.custom = createExperiment(raw as ExperimentInput);
}
const arms = (values.arms ?? (values.config ? 'ordinary,custom' : Object.keys(singles).join(','))).split(',');
if (!arms.includes('ordinary'))
  arms.unshift('ordinary');
for (const arm of arms)
  if (!Object.hasOwn(cases, arm))
    throw new Error('Unknown or unavailable comparison arm ' + arm);
if (new Set(arms).size !== arms.length)
  throw new Error('Duplicate comparison arm.');
const seeds = values.seeds!.split(','), populations = (values.populations ?? (cases.custom?.initial?.population ? String(cases.custom.initial.population) : '10,20,50')).split(',').map(Number);
if (new Set(seeds).size !== seeds.length || new Set(populations).size !== populations.length)
  throw new Error('Duplicate seed or population.');
if (seeds.some(s => !s) || populations.some(n => !Number.isInteger(n) || n < 1 || n > 250))
  throw new Error('Supply nonempty seeds and integer founding populations 1..250.');
const counts = (rows: Record<string, number>) => Object.values(rows).reduce((sum, x) => sum + x, 0);
const range = (values: number[]) => values.length ? values.reduce(([lo, hi], v) => [Math.min(lo, v), Math.max(hi, v)], [Infinity, -Infinity]) : [];

function measures(report: ReturnType<ReturnType<typeof observeExperiment>['report']>) {
  const a = report.activity, p = report.production, rows = report.individuals ?? [];
  return {
    population: report.endPopulation, walkingTicks: a?.walkingTicks ?? null, travelTicks: a?.time.travel ?? null,
    wakingTicks: a?.wakingTicks ?? null, workOccupancy: a?.time.work ?? null,
    workOccupancyPercent: a?.wakingTicks ? 100 * a.time.work / a.wakingTicks : null,
    walkingPercent: a?.wakingTicks ? 100 * a.walkingTicks / a.wakingTicks : null,
    travelPercent: a?.wakingTicks ? 100 * a.time.travel / a.wakingTicks : null,
    productionSelections: a ? (a.starts.craft ?? 0) + (a.starts.operate ?? 0) : null,
    paidWorkshopStarts: counts(p.batchStarted), productionWorkerTicks: counts(p.batchWork) + counts(p.handWork),
    batchesCompleted: counts(p.batchCompleted), productUnitsOutput: counts(p.output),
    interruptedProductionActivities: a ? (a.endings['craft|interrupted'] ?? 0) + (a.endings['operate|interrupted'] ?? 0) : null,
    abandonedBatches: counts(p.batchAbandoned), births: report.births, deaths: counts(report.deathCauses),
    initialCrossCampTies: report.initialRelationships.crossCampFamiliarTies, finalCrossCampTies: report.endRelationships.crossCampFamiliarTies,
    firstCrossCampSight: report.firstCrossCampSight, conserved: report.resources.conservation.ok,
    individualRange: { craft: range(rows.map(p => p.skills.craft)), craftGain: range(rows.map(p => p.skillGain.craft ?? 0)),
      familiarTies: range(rows.map(p => p.familiarTies)), meanAffinity: range(rows.flatMap(p => p.meanFamiliarAffinity === null ? [] : [p.meanFamiliarAffinity])), workOccupancy: a ? range(rows.map(p => p.time?.work ?? 0)) : null,
      totalSkillGain: range(rows.map(p => counts(p.skillGain))) },
  };
}
const groups = seeds.flatMap(seed => populations.map(population => {
    const days = values.days ? Number(values.days) : Math.max(...arms.map(a => cases[a]?.observation?.durationDays ?? 1));
    const observation = createExperiment({ observation: { durationDays: days } }).observation;
    const ticks = values.ticks === undefined ? days * DAY : Number(values.ticks);
    if (!Number.isSafeInteger(ticks) || ticks < 1 || ticks > days * DAY)
      throw new Error('Tick budget must be between 1 and the requested observation horizon.');
    const armSettings = arms.map(arm => {
      const input = cases[arm];
      if (input?.initial?.population && input.initial.population !== population)
        throw new Error('The experimental founder count must match the paired baseline population.');
      const experiment = input && createExperiment({ ...input, observation: { ...input.observation, durationDays: days } });
      const settings = { ...settingsForProfile(profile, seed, { ...currentWorldSettings(profile, seed), population }), ...(experiment ? { experiment } : {}) };
      return { arm, settings: prepareExperimentSettings(settings) };
    });
    const name = 'population-' + population + '-seed-' + createHash('sha256').update(seed).digest('hex').slice(0, 12) + '.json';
    const path = join(values.out!, name);
    if(existsSync(path)) throw new Error('Output already exists: ' + path);
    return {seed,population,armSettings,observation,ticks,path};
}));
mkdirSync(values.out, {recursive:true});
const revision = process.env.LW_EXPERIMENT_REVISION ?? experimentRevision();
for (const {seed,population,armSettings,observation,ticks,path} of groups) {
  const reports: {arm:string; metrics:ReturnType<typeof measures>; report:ReturnType<ReturnType<typeof observeExperiment>['report']>}[]=[];
    writeFileSync(path, JSON.stringify({ version: 1, status: 'running', seed, population, requestedTicks: ticks, revision, arms: [] }) + '\n', { flag: 'wx' });
    function save(result: object) {
      const next = path + '.' + process.pid + '.tmp';
      writeFileSync(next, JSON.stringify(result, null, 2) + '\n');
      renameSync(next, path);
    }
    let failed = false;
    for (const { arm, settings } of armSettings) {
      let w: ReturnType<typeof createWorld>;
      try {
        w = createWorld(settings);
      } catch (error) {
        save({version:1, status:'faulted', stage:'generation', seed, population, requestedTicks:ticks, revision,
          failedArm:arm, effectiveSettings:settings, terminationReason:String(error), arms:reports});
        throw error;
      }
      const o = observeExperiment(w, revision, observation);
      let termination = 'requested tick budget reached';
      try {
        for (let t = 0; t < ticks; t++) {
          stepWorld(w);
          o.sample();
        }
      }
      catch (error) {
        failed = true;
        termination = 'simulation fault; endpoint may include a partial tick: ' + String(error);
        process.exitCode = 1;
      }
      const report = o.report(termination);
      reports.push({ arm, metrics: measures(report), report });
      o.stop();
      save({ version: 1, status: 'running', seed, population, requestedTicks: ticks, revision, arms: reports });
    }
    const control = reports.find(r => r.arm === 'ordinary')!.metrics;
    const compared = reports.map(row => ({ ...row, pairedDifference: {
        productionSelections: row.metrics.productionSelections !== null && control.productionSelections !== null ? row.metrics.productionSelections - control.productionSelections : null,
        productionWorkerTicks: row.metrics.productionWorkerTicks - control.productionWorkerTicks,
        productUnitsOutput: row.metrics.productUnitsOutput - control.productUnitsOutput,
        walkingPercentagePoints: row.metrics.walkingPercent !== null && control.walkingPercent !== null ? row.metrics.walkingPercent - control.walkingPercent : null,
      } }));
    save({ version: 1, status: failed ? 'faulted' : 'complete', seed, population, requestedTicks: ticks, revision, arms: compared });
    console.log(path + ' ' + compared.length + ' arms');
  }
