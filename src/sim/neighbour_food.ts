import { DAY } from './constants';
import { foodUnits } from './economy';
import { homeBuildingOf, householdById, membersOf } from './households';
import { DAY_FOOD, LOW_FOOD_DAYS, foodCarried, homeStoreBelief, isFoodKind, reserveHeld } from './provision';
import { runsRulesVersion } from './rulesversion';
import type { ItemKind, Person, World } from './types';

let enabled = true;
export const neighbourFoodOn = () => enabled;
export function setNeighbourFood(on: boolean): void { enabled = on; }
export const hasNeighbourFood = (w: World) => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, 288);

export function needsNeighbourFood(w: World, p: Person): boolean {
  if (!p.hhId || !hasNeighbourFood(w)) return false;
  const family = membersOf(w, householdById(w, p.hhId));
  const home = homeStoreBelief(p);
  const available = foodCarried(p) + (home ? reserveHeld(w, p, home) : 0);
  if (available >= family.length * DAY_FOOD * LOW_FOOD_DAYS) return false;
  return !w.meals.some(m => m.status !== 'done' && m.status !== 'cancelled' &&
    family.some(member => m.host === member.id || m.accepted.includes(member.id)));
}

export function pantryAnswer(w: World, giver: Person, asker: Person, place: number, willing: number) {
  const decline = (reason: 'no_place' | 'own_need' | 'unwilling' | 'committed' | 'enough') => ({ kind: 'decline' as const, reason });
  if (!needsNeighbourFood(w, asker)) return decline('enough');
  const home = homeBuildingOf(w, giver);
  if (!home || home.id !== place || giver.hhId === asker.hhId ||
      [giver, asker].some(p => Math.hypot(p.x - home.x, p.y - home.y) > 6)) return decline('no_place');
  const members = membersOf(w, householdById(w, giver.hhId));
  if (foodUnits(home.store.items) <= members.length * DAY_FOOD * LOW_FOOD_DAYS) return decline('own_need');
  if (willing < 0.4) return decline('unwilling');
  const loan = willing < 0.7;
  if (asker.foodLoan && (loan || asker.foodLoan.lender === giver.id)) return decline('committed');
  const item = (Object.keys(home.store.items) as ItemKind[]).find(k => isFoodKind(k) && (home.store.items[k] ?? 0) >= 1);
  return item ? { kind: 'pantry' as const, home, item, loan } : decline('own_need');
}

export function foodRepaymentDue(w: World, p: Person, lender: number): boolean {
  return hasNeighbourFood(w) && p.foodLoan?.lender === lender && w.tick - p.foodLoan.at >= DAY;
}

export function validateFoodLoans(w: World): void {
  for (const p of w.persons) {
    const loan = p.foodLoan;
    if (loan === undefined) continue;
    if (!loan || w.settings.dynamics !== 'rich' || !runsRulesVersion(w, 288) ||
        !Number.isSafeInteger(loan.lender) || loan.lender <= 0 || loan.lender === p.id ||
        !Number.isSafeInteger(loan.at) || loan.at < 0 || loan.at > w.tick) throw Error('Invalid neighbour food loan');
  }
}
