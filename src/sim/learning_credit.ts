import { RULES_351_FROM, runsRulesVersion } from './rulesversion';
import type { Appraisal, Area, Taste } from './rules_327';
import type { Activity, Person, World } from './types';

let enabled = true;
export const learningCreditOn = () => enabled;
export function setLearningCredit(on: boolean): void { enabled = on; }
const supported = (w: World) => w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_351_FROM);
export const hasLearningCredit = (w: World) => enabled && supported(w);

/** Room to change can exceed one when an experience challenges an old preference. */
export function experiencedStep(w: World, delta: number, limit: number): number {
  return hasLearningCredit(w) ? Math.max(-limit, Math.min(limit, delta)) : delta;
}

/** Retain the identity of the paid job. A tick can hold several different experiences. */
export function linkFirstTool(w: World, p: Person, app: Appraisal): void {
  if (app.cause === 'lift:pride:first' && app.area === 'craft' && hasLearningCredit(w) && p.activity)
    app.toolActivity = p.activity.id;
}

export function alreadyLearnedFirst(w: World, t: Taste, a: Activity, area: Area): boolean {
  return area === 'craft' && hasLearningCredit(w) && t.apps.some(x => x.toolActivity === a.id
    && x.cause === 'lift:pride:first' && x.area === area && x.kind === a.kind && x.tick === w.tick);
}

export function validateLearningCredit(w: World, app: Appraisal): void {
  const job = app.toolActivity;
  if (job !== undefined && (!supported(w) || app.area !== 'craft' || app.cause !== 'lift:pride:first'
      || !Number.isSafeInteger(job) || job <= 0 || job >= w.nextId))
    throw new Error('Invalid first tool activity');
}
