// Rules 376: what a failed activity teaches (works list R32, docs/FAILURE_LESSONS_376.md).
//
// Before 376 any failed activity outside a talk taught a dislike of its area, and a second one soon after also became an
// emotional memory. From 376 a failed activity teaches neither, unless the system that owns the failure says what it was:
//   'bad'    a meaningful negative experience: taken as before. No failure site says this yet.
//   'unmet'  a commitment to somebody that fell through. It teaches nothing by itself.
// Causes are set where the failure happens. No message is ever read. Practical learning (task_experience.ts,
// route_learning.ts, cooldowns, journey tries, promise attempts) does not look at any of this.
import { isRich } from './mood';
import { RULES_376_FROM, runsRulesVersion } from './rulesversion';
import type { Activity, World } from './types';

export type FailureCause = 'bad' | 'unmet';

let on = true;
export const failureCausesOn = (): boolean => on;
/** Lab switch (never saved or hashed): `rich-no-376`. */
export function setFailureCauses(value: boolean): void { on = value; }
export const hasFailureCauses = (w: World): boolean => on && isRich(w) && runsRulesVersion(w, RULES_376_FROM);

/** The owning system says what a failure was, before it returns it. */
export function markFailure(w: World, a: Activity, cause: FailureCause): void {
  if (hasFailureCauses(w)) a.data.failureCause = cause;
}
export const failureCause = (a: Activity): FailureCause | undefined => a.data.failureCause as FailureCause | undefined;
