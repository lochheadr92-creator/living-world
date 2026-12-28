// Fixes from the adversarial review of 28 December 2026 (works list batches R4 and R5).
//
// Rules 374, what people do:
//   escape  (R12) A flight goes only where somebody can walk: another refuge, then open ground farther from the threat. With no way
//           out they are cornered and think again soon. Safety is logged only on arrival. Work put aside notes when.
//   meal    (R13) A meal the guest knows to be laid is food within reach, so an empty store does not hold them back from it.
// Rules 375, people act only on what reached them (R17 to R21):
//   mediator, unseen, halltalk, worse, witness. Each is described where it acts.
import { runsRulesVersion } from './rulesversion';
import type { World } from './types';

export const REVIEW_FIX_PARTS = ['escape', 'meal', 'mediator', 'unseen', 'halltalk', 'worse', 'witness'] as const;
export type ReviewFixPart = typeof REVIEW_FIX_PARTS[number];
const FROM: Record<ReviewFixPart, number> = { escape: 374, meal: 374, mediator: 375, unseen: 375, halltalk: 375, worse: 375, witness: 375 };
const on: Record<ReviewFixPart, boolean> = { escape: true, meal: true, mediator: true, unseen: true, halltalk: true, worse: true, witness: true };
export const reviewFixOn = (part: ReviewFixPart): boolean => on[part];
/** Lab switches (never saved or hashed): `rich-no-review-fixes[-part]`. */
export function setReviewFix(part: ReviewFixPart, value: boolean): void { on[part] = value; }
export const hasReviewFix = (w: World, part: ReviewFixPart): boolean => on[part] && w.settings.dynamics === 'rich' && runsRulesVersion(w, FROM[part]);
