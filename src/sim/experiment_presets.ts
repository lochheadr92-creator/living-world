import { createExperiment, type ExperimentConfig, type ExperimentInput } from './experiment';
import { DAYS_PER_YEAR } from './constants';

export interface ExperimentPreset {
  id: string;
  name: string;
  purpose: string;
  settings?: ExperimentInput;
  unavailable?: string;
}

export const experimentPresets: readonly ExperimentPreset[] = [
  {
    id: 'workshop', name: 'The Workshop',
    purpose: 'Compare production attempts, completed products, interruptions and time at work with a material pile beside the founding camp.',
    settings: { initial: { stockpileItem: 'workshop', stockpileUnits: 36 }, runtime: { hungerDecay: 0.5, thirstDecay: 0.5, fatigueAccumulation: 0.75 } },
  },
  {
    id: 'civilisation-without-struggle', name: 'Civilisation Without Struggle',
    purpose: 'Observe how people spend their time when food and materials are more plentiful and basic needs build more slowly.',
    settings: { initial: { abundance: 2 }, runtime: { hungerDecay: 0.5, thirstDecay: 0.5, fatigueAccumulation: 0.5 } },
  },
  {
    id: 'nature-vs-nurture', name: 'Nature vs Nurture',
    purpose: 'Compare individual skills, relationships and activities after every founder starts with the same five trait values.',
    settings: { initial: { traitSpread: 0 } },
  },
  {
    id: 'great-divide', name: 'The Great Divide',
    purpose: 'Observe the development of two separated founding camps and any later encounters.',
    settings: { initial: { settlementPattern: 'divided' } },
  },
  {
    id: 'one-who-knows', name: 'The One Who Knows',
    purpose: 'Follow a founder with advanced carpentry skills and observe how this unequal expertise affects subsequent work.',
    settings: { initial: { expertise: 'specialist', specialistCount: 1, specialistSkill: 'carpentry' } },
  },
  {
    id: 'inherited-civilisation', name: 'Inherited Civilisation',
    purpose: 'Observe whether the community uses or maintains a founding storehouse, timber yard and material stockpile.',
    settings: { initial: { infrastructure: 'village', stockpileItem: 'workshop', stockpileUnits: 36 } },
  },
  {
    id: 'garden-of-eden', name: 'The Garden of Eden',
    purpose: 'Observe exploration with more material available at eligible wild sources within 16 tiles of a founding camp.',
    settings: { initial: { geography: 'camp-gardens', abundance: 2 } },
  },
  {
    id: 'two-villages', name: 'The Two Villages',
    purpose: 'Compare two separated founding camps with unequal amounts of accessible wild resources.',
    settings: { initial: { settlementPattern: 'divided', geography: 'unequal' } },
  },
  {
    id: 'first-generation', name: 'The First Generation',
    purpose: 'Follow the formation of social ties and productive skills among initially unfamiliar founders with minimal expertise.',
    settings: { initial: { relationships: 'strangers', expertise: 'primitive' } },
  },
  {
    id: 'thousand-year-question', name: 'The Thousand-Year Question',
    purpose: 'Observe up to 1,000 simulation years in one continuous observation window. Loading a save starts a new window. Reports aggregate the cohort to limit per-person storage.',
    settings: { observation: { durationDays: 1000 * DAYS_PER_YEAR, individuals: false, activityReasons: false } },
  },
];

export function presetConfiguration(preset: ExperimentPreset): ExperimentConfig {
  if (!preset.settings || preset.unavailable) throw new Error(preset.unavailable ?? 'Unavailable preset');
  return createExperiment(preset.settings);
}
