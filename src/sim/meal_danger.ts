// Rules 303 (`docs/MEAL_DANGER.md`): only a wolf calls off a meal. Ryan, 2 December 2026: "yes" to repair R1 of the chain audit at
// rules 298 (`C:\dev\_claude_scratch\chain-audit-20261130\REPORT.md`).
//
// What stood before (meals.ts mealTick, every rules version): a shared meal that is being arranged, gathered for or eaten is called off
// with "a wolf came near" as soon as any animal stands within 6 tiles of the table: a deer, a hen in its coop, the household's own sheep
// in the paddock beside the home. The audit's 90-day worlds called off 107 of 235 shared breakfasts this way, and in the 22 it inspected
// only kept livestock stood near the table, with no wolf and no deer.
//
// From rules 303, part wolf: only a wolf within 6 tiles calls the meal off. Deer and farm animals no longer do. The reason given is
// unchanged. People still see and flee a wolf by their own rules; this part only decides when the table itself is given up.
//
// Nothing saved, no random draw. Rich worlds at rules 303 and later only; below 303, authored worlds and with the part off, as before.
import { runsRulesVersion } from './rulesversion';
import type { Animal, World } from './types';

export const MEAL_DANGER_FROM = 303;
/** how near an animal must stand to the table to call a meal off (meals.ts, the same at every rules version) */
export const MEAL_DANGER_RANGE = 6;

const on = { wolf: true };
export type MealDangerPart = keyof typeof on;
export const MEAL_DANGER_PARTS = Object.keys(on) as MealDangerPart[];
export const mealDangerPartOn = (part: MealDangerPart): boolean => on[part];
export function setMealDanger(enabled: boolean, part?: MealDangerPart): void {
  if (part) on[part] = enabled;
  else for (const k of MEAL_DANGER_PARTS) on[k] = enabled;
}
export const mealDangerOn = (w: World, part: MealDangerPart): boolean =>
  on[part] && w.settings.dynamics === 'rich' && runsRulesVersion(w, MEAL_DANGER_FROM);

/** Whether this animal, standing within MEAL_DANGER_RANGE of the table, calls the meal off. Part wolf: only a wolf does. */
export const callsOffMeal = (w: World, a: Animal): boolean => !mealDangerOn(w, 'wolf') || a.type === 'wolf';
