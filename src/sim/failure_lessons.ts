// Rules 376: what a failed activity teaches (works list R32, docs/FAILURE_LESSONS_376.md).
//
// Before 376 any failed activity outside a talk taught a dislike of its area, and a second one soon after also became an
// emotional memory. From 376 a failed activity teaches neither, unless the system that owns the failure says what it was:
//   'bad'    a meaningful negative experience: taken as before. No failure site says this yet.
//   'unmet'  a commitment to somebody that fell through. It teaches nothing by itself.
// Causes are set where the failure happens. No message is ever read. Practical learning (task_experience.ts,
// route_learning.ts, cooldowns, journey tries, promise attempts) does not look at any of this.
//
// The three day incident rule is an EXPERIMENT and is off unless the lab turns it on. It is not approved behaviour.
//   'marked'  one mild lesson when an 'unmet' purpose (same job and target) has failed on three separate days
//   'any'     the same for every failure; a reference for measurement only
import { DAY } from './constants';
import { isRich } from './mood';
import { RULES_376_FROM, runsRulesVersion } from './rulesversion';
import type { Activity, World } from './types';

export type FailureCause = 'bad' | 'unmet';
export type IncidentRule = 'off' | 'marked' | 'any';
export const INCIDENT_DAYS = 3;
export const INCIDENT_KEEP = 10 * DAY;
export const INCIDENTS_MAX = 8;
export interface Incident { key: string; days: number[]; last: number; told: boolean }
export interface IncidentStore { incidents?: Incident[] }

let on = true;
let rule: IncidentRule = 'off';
export const failureCausesOn = (): boolean => on;
export const incidentRule = (): IncidentRule => rule;
/** Lab switches (never saved or hashed): `rich-no-376`, `rich-376-incidents[-any]`. */
export function setFailureCauses(value: boolean): void { on = value; }
export function setIncidentRule(value: IncidentRule): void { rule = value; }
export const hasFailureCauses = (w: World): boolean => on && isRich(w) && runsRulesVersion(w, RULES_376_FROM);

/** The owning system says what a failure was, before it returns it. */
export function markFailure(w: World, a: Activity, cause: FailureCause): void {
  if (hasFailureCauses(w)) a.data.failureCause = cause;
}
export const failureCause = (a: Activity): FailureCause | undefined => a.data.failureCause as FailureCause | undefined;

const keyOf = (a: Activity) => `${a.kind}:${a.targetId}`;

/** True for the one failure that completes an incident. Later retries of the same unresolved purpose add nothing. */
export function noteIncident(w: World, store: () => IncidentStore, a: Activity): boolean {
  if (rule === 'off' || (rule === 'marked' && failureCause(a) !== 'unmet')) return false;
  const s = store(), key = keyOf(a), day = Math.floor(w.tick / DAY);
  const kept = (s.incidents ?? []).filter(i => w.tick - i.last <= INCIDENT_KEEP);
  const i = kept.find(x => x.key === key) ?? { key, days: [], last: w.tick, told: false };
  if (!i.days.includes(day)) i.days = [...i.days, day].slice(-INCIDENT_DAYS);
  i.last = w.tick;
  const due = !i.told && i.days.length >= INCIDENT_DAYS;
  if (due) i.told = true;
  s.incidents = [...kept.filter(x => x !== i), i].slice(-INCIDENTS_MAX);
  return due;
}

/** The purpose was met: the incident is over. */
export function resolveIncident(store: IncidentStore | undefined, a: Activity): void {
  if (!store?.incidents) return;
  const key = keyOf(a), rest = store.incidents.filter(i => i.key !== key);
  if (rest.length) store.incidents = rest; else delete store.incidents;
}

export function validIncidents(list: unknown): boolean {
  return Array.isArray(list) && list.length <= INCIDENTS_MAX && list.every((i: Incident) => !!i && typeof i.key === 'string'
    && Array.isArray(i.days) && i.days.length <= INCIDENT_DAYS && i.days.every(Number.isSafeInteger)
    && Number.isSafeInteger(i.last) && typeof i.told === 'boolean');
}
