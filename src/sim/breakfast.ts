import { newActivity, standSpotFor } from './activities';
import { SUNRISE } from './constants';
import { foodUnits } from './economy';
import { dayFraction } from './environment';
import { homeBuildingOf } from './households';
import { addOption, Scorer, type Ctx } from './optutil';
import { runsRulesVersion } from './rulesversion';
import type { Person, World } from './types';

let enabled = true;
export const breakfastOn = () => enabled;
export function setBreakfast(on: boolean): void { enabled = on; }
export const hasBreakfast = (world: World) => enabled && world.settings.dynamics === 'rich' && runsRulesVersion(world, 286);

export function breakfastStore(world: World, host: Person, placeId: number) {
  const home = homeBuildingOf(world, host);
  return home?.id === placeId && Math.hypot(host.x - home.x, host.y - home.y) <= 6 ? home : null;
}

export function breakfastOption(ctx: Ctx): void {
  const { world, p, home } = ctx;
  const hour = dayFraction(world.tick);
  if (!hasBreakfast(world) || hour < SUNRISE || hour >= 8 / 24 || !home ||
      ctx.criticals.length || ctx.dangers.length || (p.cooldowns.breakfast ?? 0) > world.tick ||
      !breakfastStore(world, p, home.id) || foodUnits(home.store.items) < 3) return;
  const guest = ctx.seenPersons.find(s => !s.asleep && !s.busyTalking && ctx.members.some(member => member.id === s.id) &&
      s.id !== p.id && Math.hypot(s.x - home.x, s.y - home.y) <= 8 &&
      (p.relations[s.id]?.avoidUntil ?? 0) <= world.tick);
  const spot = guest && standSpotFor(world, p, home);
  if (!guest || !spot) return;
  const label = 'Invite a housemate to breakfast at home';
  const reason = 'food at home and someone awake to share it with';
  const utility = 45;
  addOption(ctx, {
    kind: 'socialize', label, goal: reason, need: 'social', util: utility,
    parts: new Scorer().add(reason, utility).parts, eta: 70, key: 'breakfast:' + guest.id,
    targetId: guest.id, tag: 'meal',
    make: () => newActivity(world, p, {
      kind: 'socialize', label, goal: reason, need: 'social', targetId: guest.id,
      targetType: 'person', tx: guest.x, ty: guest.y, spotX: guest.x - 1.35, spotY: guest.y,
      utility, minCommit: 40, maxTicks: 260,
      data: { purpose: 'invite', conv: { mealPlan: { breakfast: true, placeId: home.id, placeName: 'the home door', x: spot.x, y: spot.y } } },
    }),
  });
}

export function validateBreakfast(world: World): void {
  for (const meal of world.meals) {
    if (meal.breakfast !== undefined && (meal.breakfast !== true || world.settings.dynamics !== 'rich' ||
        !runsRulesVersion(world, 286))) throw Error('Invalid household breakfast');
  }
}
