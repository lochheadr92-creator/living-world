// Rules 306 (`docs/BIRTH_ASK_LATE.md`): nobody is asked to be with a woman whose child has already come. Ryan, 3 December 2026: "build rule side fix", the second half of
// finding F1 of the adversarial review of that day (`C:\dev\Claude Experiment\reports\Adversarial review 2026-12-03.md`).
//
// What stood before (social.ts phaseAsk, every rules version with birth help, 261 on): a woman a day from her time, or a housemate who sees her lying in, sets out to ask a
// neighbour to be with her when the child comes. The walk and the opening of the talk take many ticks, and the child can come inside them (lifecycle.ts giveBirth, which settles
// every open ask for her at that moment, birth_help.ts birthScene). The ask was still spoken after the birth: "Will you be with me when my child comes?" to a neighbour, a real
// request that could be promised and that nothing cancelled, and a `birthAsked` record put on a woman with no child expected, kept until her next birth. That record stopped the
// save of the world loading until the load-side repair of 3 December 2026 (birth_help.ts validateBirthHelp, which has no rules version and still stands for every world made before this one).
//
// From rules 306, part child: when the woman the ask is for is alive and no child is expected by the time the ask would be spoken, it is not spoken. No request is made, no record
// is kept and no line is said. The talk goes on as a talk and is written down as "nothing was needed". An ask spoken before the birth is as it was: the birth settles it.
//
// Nothing saved, no random draw. Rich worlds at rules 306 and later only; below 306, authored worlds and with the part off, as before. Not covered: a woman who died on the way
// (not seen in any run).
import { runsRulesVersion } from './rulesversion';
import type { World } from './types';

export const BIRTH_ASK_LATE_FROM = 306;

const on = { child: true };
export type BirthAskLatePart = keyof typeof on;
export const BIRTH_ASK_LATE_PARTS = Object.keys(on) as BirthAskLatePart[];
export const birthAskLatePartOn = (part: BirthAskLatePart): boolean => on[part];
export function setBirthAskLate(enabled: boolean, part?: BirthAskLatePart): void {
  if (part) on[part] = enabled;
  else for (const k of BIRTH_ASK_LATE_PARTS) on[k] = enabled;
}
export const birthAskLateOn = (w: World, part: BirthAskLatePart): boolean =>
  on[part] && w.settings.dynamics === 'rich' && runsRulesVersion(w, BIRTH_ASK_LATE_FROM);

/**
 * Whether the ask to be with this woman, about to be spoken, comes too late: she is alive and no child is expected (lifecycle.ts giveBirth sets `pregnantUntil` to 0 in the tick the child
 * comes, and a woman who is asked for is always expecting or lying in when the ask is chosen). False for a missing or unknown woman, as before.
 */
export function birthAskIsLate(w: World, motherId: number | undefined): boolean {
  if (!motherId || !birthAskLateOn(w, 'child')) return false;
  const m = w.byId.get(motherId);
  return !!m && m.ent === 'person' && m.alive && m.pregnantUntil <= 0;
}
