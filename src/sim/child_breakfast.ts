// Rules 364: a child keeps a breakfast they said yes to. Shared breakfast (rules 286) could invite a child, but the walk to the
// table is offered only through mealOptions, which returned at once for a child, so the child was put down as "did not arrive" and
// a parent alone with a child ended with "no guest came". A child still calls no meal of their own, and other shared meals are
// unchanged.
import type { Ctx } from './optutil';
import { runsRulesVersion } from './rulesversion';
import type { Meal, World } from './types';

let enabled = true;
/** Lab switch (never saved or hashed): `rich-no-child-breakfast`. */
export const childBreakfastOn = (): boolean => enabled;
export function setChildBreakfast(on: boolean): void { enabled = on; }
export const hasChildBreakfast = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, 364);

/** `m` is what mealOf gives, so the child has said yes to it. Is it a breakfast they can go to now? The pressing needs that keep a grown guest away keep a child away. */
export function childMayGo(ctx: Ctx, m: Meal | null): m is Meal {
  return hasChildBreakfast(ctx.world) && !!m?.breakfast && m.host !== ctx.p.id
    && ctx.criticals.length === 0 && ctx.drives.thirst < 70 && ctx.drives.energy < 60;
}
