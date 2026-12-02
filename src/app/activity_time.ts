import type { Person } from '../sim/types';

export const TIME_CATEGORIES = ['sleep', 'eating_drinking_warming', 'travel', 'work', 'social_contact', 'leisure', 'waiting', 'failure_recovery', 'rest', 'defence', 'idle'] as const;
export type TimeCategory = typeof TIME_CATEGORIES[number];
export function timeCategory(p: Person, tick: number): TimeCategory {
  const a = p.activity;
  if (!a) return p.lastResult && p.lastResult.tick >= tick - 80 && ['failed', 'interrupted'].includes(p.lastResult.outcome) ? 'failure_recovery' : 'idle';
  if (a.blocked) return 'waiting';
  if (a.phase === 'travel') return 'travel';
  if (a.kind === 'sleep') return 'sleep';
  if (a.kind === 'eat' || a.kind === 'eat_store' || a.kind === 'drink' || a.kind === 'warm') return 'eating_drinking_warming';
  if (a.kind === 'rest') return a.data.daylightAt !== undefined ? 'waiting' : 'rest';
  if (['converse', 'socialize', 'argue', 'attend', 'attend_meal', 'host_meal', 'visit'].includes(a.kind)) return 'social_contact';
  if (a.kind === 'wander' || a.kind === 'alone') return 'leisure';
  if (a.kind === 'flee' || a.kind === 'defend') return 'defence';
  return 'work';
}
