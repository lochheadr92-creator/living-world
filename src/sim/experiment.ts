import { validateRulesVersion } from './rulesversion';
import type { Settings, World } from './types';

type Group = 'Population' | 'Environment' | 'Personality' | 'Skills and knowledge' | 'Materials' | 'Runtime' | 'Observation';

export interface ExperimentField {
  name: string;
  description: string;
  purpose: string;
  group: Group;
  type: 'boolean' | 'number' | 'select';
  default: number | boolean | string;
  min?: number;
  max?: number;
  step?: number;
  choices?: readonly string[];
  dependencies: readonly string[];
  incompatibilities: readonly string[];
}

function details(group: Group, name: string, description: string, purpose: string, dependencies: string[] = [], incompatibilities: string[] = []) {
  return { group, name, description, purpose, dependencies, incompatibilities };
}
function numeric(info: ReturnType<typeof details>, value: number, min: number, max: number, step: number) {
  return { ...info, type: 'number' as const, default: value, min, max, step };
}
function toggle(info: ReturnType<typeof details>, value = true) {
  return { ...info, type: 'boolean' as const, default: value };
}
function select<const T extends readonly string[]>(info: ReturnType<typeof details>, choices: T) {
  return { ...info, type: 'select' as const, default: choices[0] as T[number], choices };
}
const pressure = (name: string, description: string) => numeric(details('Runtime', name, description, 'Compare time spent meeting needs and pursuing other activities.'), 1, 0, 4, 0.05);

export const experimentFields = {
  initial: {
    population: numeric(details('Population', 'Founder count', 'Zero uses the chosen map profile. A positive count sets its starting population.', 'Compare density on the same map.'), 0, 0, 250, 1),
    settlementPattern: select(details('Population', 'Founding camps', 'Choose the ordinary layout, two groups or a smaller outlying group.', 'Observe independent development and later contact.'), ['ordinary', 'divided', 'outsider']),
    outsiderCount: numeric(details('Population', 'Outlying founders', 'Number of founders in the outlying group.', 'Compare isolated starts.', ['outsider']), 1, 1, 249, 1),
    relationships: select(details('Population', 'Founding relationships', 'Choose ordinary founding ties, strangers or established families.', 'Observe the effects of initial social ties.'), ['ordinary','strangers','families']),
    demographics: select(details('Population', 'Founder ages', 'Choose ordinary, working-age or older founders.', 'Compare generational composition.', [], ['families with non-ordinary ages']), ['ordinary','working-age','older']),
    abundance: numeric(details('Environment','Initial abundance','Increase the amount initially available in finite resource nodes.','Test how initial supplies affect travel and activity.'),1,1,4,0.1),
    landscape: select(details('Environment', 'Starting landscape', 'Choose open grassland, larger woods, bands of stony ground or broader lakes and ponds.', 'Compare how terrain and shorelines affect access to materials and travel.'), ['ordinary', 'open-plains', 'woodlands', 'rocky-ridges', 'lake-country']),
    geography: select(details('Environment','Resource geography','Choose ordinary, concentrated or unequal supplies, or limit extra abundance to the founding camps.','Compare spatial access to material.', ['unequal requires two starting groups']), ['ordinary','islands','unequal','camp-gardens']),
    traitSpread: numeric(details('Personality','Trait variation','Scale variation around the midpoint. Zero gives every founder the same starting traits.','Measure subsequent divergence.'),1,0,2,0.05),
    biasTrait: select(details('Personality','Trait to adjust','Choose the existing trait receiving the bias.','Study individual differences.'), ['generosity','sociability','caution','diligence','curiosity']),
    traitBias: numeric(details('Personality','Trait bias','Shift the selected trait within its natural bounds.','Measure behaviour under a shifted trait distribution.'),0,-0.5,0.5,0.05),
    needVariation: numeric(details('Personality','Starting need variation','Maximum random adjustment to each starting need in points.','Compare different initial motivations.'),0,0,40,1),
    expertise: select(details('Skills and knowledge','Founder expertise','Choose ordinary skills, specialists, distributed expertise, minimal skills or experienced founders.','Observe effects of unequal proficiency.'), ['ordinary','specialist','distributed','primitive','experienced']),
    specialistSkill: select(details('Skills and knowledge','Specialist skill','Skill given to designated founders.','Compare specialised production.', ['specialist']), ['forage','fish','wood','stone','build','farm','craft','carpentry','kiln','smith','bake']),
    specialistCount: numeric(details('Skills and knowledge','Specialist count','Number of initial specialists in founding order.','Compare scarce and widespread expertise.', ['specialist']),1,1,250,1),
    supplies: select(details('Materials','Starting possessions','Choose ordinary starting supplies or remove them.','Observe recovery from a bare start.',[],['none with stockpile']), ['ordinary','none']),
    stockpileItem: select(details('Materials','Stockpile contents','Choose a material, product or mixture of wood, stone and clay.','Study uptake of inherited supplies.'), ['wood','stone','clay','berries','planks','bricks','flour','workshop']),
    stockpileUnits: numeric(details('Materials','Stockpile units','Total physical units placed at the main camp.','Compare material access.',[],['positive stockpile with no supplies']),0,0,100,1),
    infrastructure: select(details('Materials','Starting infrastructure','Choose a communal storehouse alone, a storehouse with a timber yard, ordinary infrastructure or unfinished construction.','Observe reuse, maintenance and completion.'), ['ordinary','village','unfinished','storehouse-only']),
  },
  runtime: {
    hungerDecay: pressure('Hunger rate','Multiplier for ongoing hunger pressure.'),
    thirstDecay: pressure('Thirst rate','Multiplier for ongoing thirst pressure.'),
    warmthLoss: pressure('Cooling rate','Scale loss of warmth toward the local thermal equilibrium. Recovery still uses the ordinary rate.'),
    socialDecay: pressure('Social need rate','Multiplier for ordinary social need decay.'),
    fatigueAccumulation: pressure('Fatigue rate','Multiplier for ongoing fatigue accumulation.'),
    lethalNeeds: toggle(details('Runtime','Lethal need consequences','Allow people to die from extreme need deprivation.','Study activity under non-lethal deprivation.')),
    reproduction: toggle(details('Runtime','Reproduction','Allow new conceptions during the experiment.','Observe development with a fixed founding cohort and ordinary social choices.')),
    ageing: numeric(details('Runtime','Ageing rate','Scale biological age after each person enters the world. Calendar, gestation and activity clocks use ordinary simulation time.','Study different rates of individual development.'),1,0,4,0.05),
    skillProgression: numeric(details('Runtime','Skill progression','Scale practice gains within existing proficiency and lesson limits.','Compare skill development over equal time.'),1,0,4,0.05),
    resourceRegeneration: numeric(details('Runtime','Wild source refill rate','Scale refill clocks for eligible renewable wild food sources.','Compare local depletion and recovery.'),1,0,4,0.05),
  },
  observation: {
    activity: toggle(details('Observation','Activity time','Collect time spent in activity phases.','Measure walking, work and social time.')),
    individuals: toggle(details('Observation','Individual records','Include individual observations in reports.','Study behavioural variation.')),
    activityReasons: toggle(details('Observation','Action changes','Record reasons for interrupted and ended activities.','Trace unfinished work.')),
    durationDays: numeric(details('Observation','Observation days','Duration in simulation days for an observation run.','Compare matched exposure periods.'),1,1,365000,1),
  },
} satisfies Record<string, Record<string, ExperimentField>>;

type Values<T extends Record<string, ExperimentField>> = { readonly [K in keyof T]: T[K]['default'] };
type Sections = { readonly [K in keyof typeof experimentFields]: Values<typeof experimentFields[K]> };
export type ExperimentConfig = Sections & { readonly version: 1 };
export type ExperimentInput = { [K in keyof Sections]?: Partial<Sections[K]> };
const sections = ['initial','runtime','observation'] as const;

function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(label + ' must be an object.');
  return value as Record<string, unknown>;
}

function parseExperiment(input: unknown, stored: boolean): ExperimentConfig {
  const source = record(input, 'Experiment');
  if ((stored || 'version' in source) && source.version !== 1) throw new Error('Unsupported experimental configuration version.');
  for (const key of Object.keys(source)) if (![...sections, 'version'].includes(key)) throw new Error('Unknown experiment section ' + key);
  const result: Record<string, unknown> = { version: 1 };
  for (const section of sections) {
    const fields: Record<string, ExperimentField> = experimentFields[section];
    if (stored && !Object.hasOwn(source, section)) throw new Error('Missing experimental section ' + section);
    const values = section in source ? record(source[section], section) : {};
    const effective: Record<string, unknown> = {};
    for (const key of Object.keys(values)) if (!Object.hasOwn(fields, key)) throw new Error('Unknown experimental setting ' + section + '.' + key);
    for (const [key, field] of Object.entries(fields)) {
      // Early version-1 saves predate the optional starting landscape.
      const legacyLandscape = section === 'initial' && key === 'landscape';
      if (stored && !Object.hasOwn(values, key) && !legacyLandscape) throw new Error('Missing experimental setting ' + key);
      const value = Object.hasOwn(values, key) ? values[key] : field.default;
      const valid = field.type === 'number'
        ? typeof value === 'number' && Number.isFinite(value) && value >= field.min! && value <= field.max! && (field.step !== 1 || Number.isInteger(value))
        : field.type === 'boolean' ? typeof value === 'boolean' : typeof value === 'string' && field.choices!.includes(value);
      if (!valid) throw new Error('Invalid value for ' + field.name + '.');
      effective[key] = value;
    }
    result[section] = Object.freeze(effective);
  }
  return Object.freeze(result) as ExperimentConfig;
}

export function createExperiment(input: ExperimentInput = {}): ExperimentConfig {
  return parseExperiment(input, false);
}

export function prepareExperimentSettings(settings: Settings): Settings {
  if (settings.experiment === undefined) return settings;
  if (settings.scene !== 'natural' || settings.dynamics !== 'rich' || ((settings.rulesVersion ?? 0) < 305 || !validateRulesVersion(settings.rulesVersion).ok))
    throw new Error('Experimental conditions require a natural world with integrated rules 305 or later.');
  const experiment = parseExperiment(settings.experiment, true);
  const i = experiment.initial;
  const population = i.population || settings.population;
  const camps = i.settlementPattern !== 'ordinary' ? 2 : settings.profile === 'large' ? 4 : settings.profile === 'huge' ? 6 : 1;
  if (!Number.isInteger(population) || population < camps || population > 250) throw new Error('Founder count must accommodate all camps and be at most 250.');
  if (i.settlementPattern === 'outsider' && i.outsiderCount >= population) throw new Error('At least one founder must remain in the main camp.');
  if (i.geography === 'unequal' && camps < 2) throw new Error('Unequal geography requires separate founding camps.');
  if (i.relationships === 'families' && (i.demographics !== 'ordinary' || population < 2*camps ||
      (i.settlementPattern === 'outsider' && Math.min(i.outsiderCount,population-i.outsiderCount) < 2)))
    throw new Error('Established families need ordinary ages and two founders in each camp.');
  if (i.expertise === 'specialist' && i.specialistCount > population) throw new Error('Specialists exceed the founding population.');
  if (i.supplies === 'none' && i.stockpileUnits > 0) throw new Error('From Nothing cannot include a starting stockpile.');
  const largestCamp = i.settlementPattern === 'outsider'
    ? Math.max(i.outsiderCount, population - i.outsiderCount)
    : Math.ceil(population / camps);
  const scaledLayoutChanged = settings.ruleSet === 'scaled' && (i.population !== 0 || i.settlementPattern !== 'ordinary');
  return { ...settings, population, ...(scaledLayoutChanged ? { settlementFounders: largestCamp } : {}), experiment };
}

/** Scale an earned gain before the owning activity applies its existing caps. */
export function practiceGain(world: World, amount: number): number {
  return amount * (world.settings.experiment?.runtime.skillProgression ?? 1);
}
