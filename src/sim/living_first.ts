// Rules 299 (`docs/LIVING_FIRST.md`): the living before the dead.
//
// What stood before (rules 269 to 298, carcass.ts carcassOptions): the meat of a household's own farm animal that has died is recovered at
// a pull of at least 85 ("recover household livestock before it spoils"), whatever the body is and whatever else the keeper knows. That is
// more than any care of the living animals is worth: water the keeper reckons short is wanted at 70 (rules 297 part urgent) and left at the
// pen at 60, feed about to run out at 52 (part feed), the prepared feed at 47. A read-only trace of four rules 297 checkpoint saves run ten
// days at rules 298 (`C:\dev\lw_labs\housed-hunger-20261130`) found, in river from day 50, chickens dying one by one of hunger in a coop
// whose single keeper knew the trough was empty: in his household's starving stretch the butchering of the dead was the commonest thing
// that beat the feed (66 of 443 keeper decisions), and butchering took 22% of those keepers' time against 7% on feed work. Each death left
// a body, each body was butchered first, and the next animal died meanwhile.
//
// One switched part (`rich-no-living-first`, `rich-no-living-first-living`):
//
//   living  While the person reckons housing of their own household holds animals they remember that will run out of feed within a day
//           (rules 297 feedRunsOut, grain or hay as the residents eat it) or will run out of water within a day (half the two days of
//           drinking rules 297 waterLow asks, since under two days is the ordinary state of a stocked pen), the meat of
//           the household's dead animal is worth LIVING_WAIT_PULL (46), or the person's own need of the meat when that is more, not the
//           pull of 85: below every care of the living at its pressing weight (prepared feed 47, feed left at the pen 52, feed asked for
//           52, water 60 and 70), above most ordinary work. The body still decays on its old clock. What the person reckons is their own
//           memory of the housing and of its residents, not the real store.
//
// Why 46 and not the body's ordinary worth. The first draft left the body at what any body's meat is worth to the person (their hunger,
// and 24 more with under two portions of food), so it often lay unbutchered for days. Rules 298 culls no animal while a body of the
// household's still holds meat ("the last body of ours is not butchered yet"), so in the meadow checkpoint run culls fell from 34 to 18
// and the hunger deaths in housing rose from 0 to 6. At 46 the body is still butchered as soon as no care of the living is on offer.
//
// Nothing saved, no random draw. Rich worlds at rules 299 and later only; below 299, and with the part off, rules 298 is unchanged.
import { FARM_SPECIES, housingCapacity } from './farm_species';
import { feedRunsOut } from './livestock_upkeep';
import { expectedHousingWater } from './livestock_water';
import { runsRulesVersion } from './rulesversion';
import type { BuildingType, Person, World } from './types';

export const LIVING_FIRST_FROM = 299;
/** Part living: what the household's dead animal is worth while the living ones wait (carcass.ts), below the care of the living. */
export const LIVING_WAIT_PULL = 46;

const on = { living: true };
export type LivingFirstPart = keyof typeof on;
export const LIVING_FIRST_PARTS = Object.keys(on) as LivingFirstPart[];
export const livingFirstPartOn = (part: LivingFirstPart): boolean => on[part];
export function setLivingFirst(enabled: boolean, part?: LivingFirstPart): void {
  if (part) on[part] = enabled;
  else for (const k of LIVING_FIRST_PARTS) on[k] = enabled;
}
export const livingFirstOn = (w: World, part: LivingFirstPart): boolean =>
  on[part] && w.settings.dynamics === 'rich' && runsRulesVersion(w, LIVING_FIRST_FROM);

/**
 * Part living: why the person leaves the household's dead animal for later, or null. By their own memory, housing of their household holds
 * remembered residents whose feed will not last the day, or who are short of water.
 */
export function livingAnimalsWait(w: World, p: Person): string | null {
  if (!livingFirstOn(w, 'living')) return null;
  const beliefs = Object.values(p.beliefs);
  const ours = beliefs.filter((b) => b.kind === 'livestock' && b.sheep?.hhId === p.hhId);
  if (!ours.length) return null;
  let water = false;
  for (const h of beliefs) {
    if (h.kind !== 'building' || h.hh !== p.hhId || !housingCapacity(h.btype as BuildingType)) continue;
    const residents = ours.filter((b) => b.sheep!.housing === h.id);
    if (!residents.length) continue;
    if (feedRunsOut(w, h, residents, 'grain') || feedRunsOut(w, h, residents, 'hay')) return 'our living animals need feeding first';
    // a day of drinking: one unit for each unit of feed a resident eats (the measure rules 297 waterLow takes two days of)
    if (!water && expectedHousingWater(w, h, residents) < residents.reduce((n, b) => n + FARM_SPECIES[b.sheep!.species ?? 'sheep'].feed, 0)) water = true;
  }
  return water ? 'our living animals need water first' : null;
}
