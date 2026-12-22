import { DAY } from './constants';
import { hasDomesticHeat, heatShortfall } from './domestic_heat';
import { hasHomeProtection } from './rules_340';
import { RULES_355_FROM, runsRulesVersion } from './rulesversion';
import type { Belief, Person, World } from './types';

let enabled = true;
export const roofForecastOn = () => enabled;
export function setRoofForecast(on: boolean): void { enabled = on; }

export function roofEnoughForNow(w: World, p: Person, b: Belief): boolean {
  return enabled && runsRulesVersion(w, RULES_355_FROM) && seenRoofSuffices(w, p, b);
}

/** Can this roof alone keep me warm in today's weather, even if the hearth is out? */
export function seenRoofSuffices(w: World, p: Person, b: Belief): boolean {
  if (!hasHomeProtection(w) || !hasDomesticHeat(w)
      || !p.hhId || b.hh !== p.hhId || p.indoors === b.id || !b.hearth
      || b.src !== 'seen' || b.seen > w.tick || w.tick - b.seen > DAY
      || b.cond === undefined || b.cond <= 0 || (b.btype !== 'hut' && b.btype !== 'house')) return false;
  return heatShortfall(w, p, b.btype, b.cond, 0) === 0;
}
