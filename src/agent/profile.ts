// Experimental persistent identity for an externally driven inhabitant.
// A profile is self-concept supplied to the model, never an authoritative account of past events.
import type { InhabitantProfile } from '../sim/types';

export type MindPreset = 'neighbourly' | 'self-reliant';

function record(value: unknown, name: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`profile: ${name} must be an object`);
  return value as Record<string, unknown>;
}

function text(value: unknown, name: string, allowEmpty = false): string {
  if (typeof value !== 'string' || (!allowEmpty && !value.trim()) || value.length > 240 || /[\x00-\x1f\x7f]/.test(value)) {
    throw new Error(`profile: ${name} must be ${allowEmpty ? 'a' : 'a nonempty'} string of at most 240 characters without control characters`);
  }
  return value;
}

function list(value: unknown, name: string, allowEmpty = false): string[] {
  if (!Array.isArray(value) || (!allowEmpty && value.length === 0) || value.length > 12) throw new Error(`profile: ${name} must contain ${allowEmpty ? '0' : '1'} to 12 strings`);
  return value.map((entry, i) => text(entry, `${name}[${i}]`));
}

/** Validate every field and return a defensive copy. No historical events are inferred or supplied. */
export function validateProfile(value: unknown): InhabitantProfile {
  const p = record(value, 'profile');
  if (p.version !== 1) throw new Error('profile: version must be 1');
  const preferences = record(p.preferences, 'preferences');
  const goals = record(p.goals, 'goals');
  if (typeof p.riskTolerance !== 'number' || !Number.isFinite(p.riskTolerance) || p.riskTolerance < 0 || p.riskTolerance > 1) {
    throw new Error('profile: riskTolerance must be a finite number from 0 to 1');
  }
  const out: InhabitantProfile = {
    version: 1,
    name: text(p.name, 'name'),
    identity: text(p.identity, 'identity'),
    personality: list(p.personality, 'personality'),
    temperament: text(p.temperament, 'temperament'),
    preferences: { likes: list(preferences.likes, 'preferences.likes'), dislikes: list(preferences.dislikes, 'preferences.dislikes', true) },
    motivations: list(p.motivations, 'motivations'),
    aspirations: list(p.aspirations, 'aspirations'),
    goals: { shortTerm: list(goals.shortTerm, 'goals.shortTerm'), longTerm: list(goals.longTerm, 'goals.longTerm') },
    riskTolerance: p.riskTolerance,
    socialTendencies: list(p.socialTendencies, 'socialTendencies'),
    habits: list(p.habits, 'habits'),
    personalHistory: list(p.personalHistory, 'personalHistory', true),
  };
  return structuredClone(out);
}

/** A controlled identity preset. Personal history stays empty: the experiment may not invent a past. */
export function mindProfile(name: string, preset: MindPreset): InhabitantProfile {
  const who = text(name, 'name');
  if (preset === 'neighbourly') {
    return validateProfile({
      version: 1,
      name: who,
      identity: `${who}, an experimental inhabitant whose persistent identity centres on neighbourliness.`,
      personality: ['Warm', 'Curious', 'Conscientious'],
      temperament: 'Sociable and steady; company gives me a sense of purpose.',
      preferences: { likes: ['company', 'conversation', 'shared work'], dislikes: ['isolation', 'needless danger'] },
      motivations: ['Keep in touch with people I know', 'Be useful in shared work'],
      aspirations: ['Become someone my neighbours can rely on'],
      goals: { shortTerm: ['Speak with someone when circumstances allow'], longTerm: ['Build lasting trust with my neighbours'] },
      riskTolerance: 0.35,
      socialTendencies: ['Seek company when no pressing need prevents it', 'Prefer cooperation to solitary effort'],
      habits: ['Notice how other people are doing', 'Explain my choices in personal terms'],
      personalHistory: [],
    });
  }
  if (preset !== 'self-reliant') throw new Error(`unknown mind profile "${String(preset)}"`);
  return validateProfile({
    version: 1,
    name: who,
    identity: `${who}, an experimental inhabitant whose persistent identity centres on practical self-reliance.`,
    personality: ['Independent', 'Patient', 'Methodical'],
    temperament: 'Quiet and deliberate; I would rather make steady progress than seek attention.',
    preferences: { likes: ['solitude', 'gathering', 'practical work'], dislikes: ['idle company', 'unnecessary dependence'] },
    motivations: ['Provide for myself through useful work', 'Learn what my own efforts can achieve'],
    aspirations: ['Become capable of meeting my own needs'],
    goals: { shortTerm: ['Gather or make something useful when circumstances allow'], longTerm: ['Build a durable store through my own work'] },
    riskTolerance: 0.65,
    socialTendencies: ['Value time alone', 'Do not seek company merely to fill time'],
    habits: ['Keep track of useful resources', 'Prefer a practical task to idle conversation'],
    personalHistory: [],
  });
}
