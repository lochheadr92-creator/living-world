// Factual personal experience for the experimental AI inhabitant.
// Every entry comes from an actor-local observation or an actual external-controller rejection notification.
// Model-written notes never enter this record. Nothing here is read by the simulation's own decision rules.
import { DAY } from '../sim/constants';
import type { InhabitantExperience, InhabitantState } from '../sim/types';
import type { InhabitantObservation } from './observe';

export interface ExperienceLimits {
  maxEntries: number;
  ttlTicks: number;
  shown: number;
}

export const DEFAULT_EXPERIENCE_LIMITS: Readonly<ExperienceLimits> = Object.freeze({ maxEntries: 32, ttlTicks: 7 * DAY, shown: 12 });

export function validateExperienceLimits(value: unknown): ExperienceLimits {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('experience limits must be an object');
  const raw = value as Record<string, unknown>;
  for (const key of ['maxEntries', 'ttlTicks', 'shown'] as const) {
    if (!Number.isSafeInteger(raw[key]) || Number(raw[key]) < 1) throw new Error(`experience limits: ${key} must be a positive whole number`);
  }
  const limits = { maxEntries: Number(raw.maxEntries), ttlTicks: Number(raw.ttlTicks), shown: Number(raw.shown) };
  if (limits.shown > limits.maxEntries) throw new Error('experience limits: shown cannot exceed maxEntries');
  return limits;
}

function clean(value: string): string {
  let out = '';
  for (let i = 0; i < value.length && out.length < 240; i++) {
    const c = value.charCodeAt(i);
    if (c >= 32 && c !== 127) out += value[i];
  }
  return out.trim();
}

function bounded(state: InhabitantState, tick: number, limits: ExperienceLimits): InhabitantExperience[] {
  const all = (state.experiences ??= []);
  const live = all.filter((e) => e.expires > tick);
  if (live.length !== all.length) state.experiences = live;
  const current = state.experiences;
  if (current.length > limits.maxEntries) current.splice(0, current.length - limits.maxEntries);
  return current;
}

function put(state: InhabitantState, entry: InhabitantExperience, limits: ExperienceLimits): void {
  const all = bounded(state, entry.tick, limits);
  if (all.some((e) => e.id === entry.id)) return;
  all.push(entry);
  if (all.length > limits.maxEntries) all.splice(0, all.length - limits.maxEntries);
}

/** Fold only newly observed, timestamped personal records into factual memory. Idempotent across repeated observations. */
export function rememberObserved(
  state: InhabitantState,
  observation: InhabitantObservation,
  tick: number,
  limits: ExperienceLimits = DEFAULT_EXPERIENCE_LIMITS,
): void {
  bounded(state, tick, limits);
  const observed: InhabitantExperience[] = [];
  for (const memory of observation.recent.memory) {
    if (memory.t === undefined || !Number.isSafeInteger(memory.t)) continue;
    const label = clean(memory.kind);
    const detail = clean(memory.text);
    observed.push({ id: `log:${memory.t}:${label}:${detail}`, tick: memory.t, kind: 'event', label, outcome: 'recorded', detail, expires: tick + limits.ttlTicks });
  }
  const interaction = observation.doing.lastInteraction;
  if (interaction && Number.isSafeInteger(interaction.t)) {
    const label = clean(interaction.purpose);
    observed.push({
      id: `interaction:${interaction.t}:${label}`,
      tick: interaction.t,
      kind: 'interaction',
      label,
      outcome: clean(interaction.outcome),
      detail: clean(interaction.detail),
      expires: tick + limits.ttlTicks,
    });
  }
  const result = observation.doing.lastResult;
  if (result && result.t !== undefined && Number.isSafeInteger(result.t)) {
    const label = clean(result.label);
    observed.push({
      id: `result:${result.t}:${label}`,
      tick: result.t,
      kind: 'result',
      label,
      outcome: clean(result.outcome),
      detail: clean(result.detail),
      expires: tick + limits.ttlTicks,
    });
  }
  // Oldest first: when a full log observes an old result beside a new interaction, the old result must not evict the newer record.
  observed.sort((a, b) => a.tick - b.tick || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const entry of observed) put(state, entry, limits);
}

/** An actual engine rejection. The call sequence distinguishes bounded retries at the same tick. */
export function rememberRejected(
  state: InhabitantState,
  tick: number,
  call: number,
  key: string,
  reason: string,
  limits: ExperienceLimits = DEFAULT_EXPERIENCE_LIMITS,
): void {
  put(state, { id: `rejected:${call}`, tick, kind: 'rejection', label: clean(key), outcome: 'rejected', detail: clean(reason), expires: tick + limits.ttlTicks }, limits);
}

/** The bounded factual history shown to a model; returns a defensive copy. */
export function experiencesForPrompt(state: InhabitantState, limits: ExperienceLimits = DEFAULT_EXPERIENCE_LIMITS): InhabitantExperience[] {
  return structuredClone((state.experiences ?? []).slice(-limits.shown));
}
