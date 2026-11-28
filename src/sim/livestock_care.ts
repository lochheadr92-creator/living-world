// Rules 293 (`docs/LIVESTOCK_CARE.md`): livestock care. Three fresh 60-day worlds traced at rules 292 (livestock water) bred many more kept
// animals than before, and nearly all of them still died of neglect: 82 deaths, and 0, 3 and 2 animals left at day 60.
//
// What stood before (rules 267 to 292, livestock.ts updateSheep and forage):
//   - Health falls 0.025 a tick while an animal has no food or no water, and nothing ever raised it again. Time without food or water was a
//     lifetime budget of 4,000 ticks (1.67 days): animals that were watered most days still died once their dry hours added up to that.
//   - A newborn starts with no food and no water (makeFarmAnimal). In stocked housing it eats and drinks from the store on its next tick; in
//     housing whose store is dry it never does, and 32 of the 82 deaths were young that died at exactly 1.67 days old.
//   - Housing that collapses from neglect (world.ts updateBuildings; meadow, the founders' coop on day 42.8) or whose household ends
//     (households.ts dissolveHousehold sets the building's household to 0) stops being the animal's home (farm_species.ts homeForAnimal), so
//     updateSheep drops `housing`. The animal stays tethered to the spot for the household: it may forage only within two tiles of the
//     tether, and the tether takes 20,000 ticks (8.3 days) to wear through before the animal is unowned. All eleven chickens of the fallen
//     meadow coop died there, eight still tethered and three within two days of the tether breaking.
//   - An unowned animal senses water and food only within eight tiles and never looks further, so one set loose beside a home with no
//     shore near stands still and dies.
//
// Four separately switched parts (`rich-no-livestock-care`, `rich-no-livestock-care-<part>`):
//
//   heal    A farm animal with food and water regains 0.01 health a tick, up to 100. Loss stays 0.025 a tick, so an hour without is made
//           good by two and a half hours with: a whole dry day (60 health) is survived and mended in two and a half days, and an animal
//           without food or water for more than two days in seven still dies.
//   young   At birth each of the young takes from its mother half of the food and water she then holds, at most 11 food (half a portion)
//           and 0.5 water. Nothing is made: what an animal has eaten is already off the ledger (it was consumed when eaten), and the
//           mother's reserves fall by what the young receive. Taking from the housing store was not added: the standing rule already feeds
//           a newborn from a stocked store on its next tick, and the deaths were in housing with a dry store.
//   keeper  An animal whose housing has stopped being its home (fallen, or its household gone), or whose household no longer exists, goes
//           loose at once: no tether, no household, no pregnancy (the same state a worn-through tether leaves, which save validation already
//           admits). It then forages as unowned animals do and any household may take it up with the existing `acquire` and `house` work.
//           Passing the animals to an heir household was not chosen: the housing does not pass (dissolveHousehold frees it), a household
//           herd is capped at 32, and the heir may live far from the pen, so the animal would again stand tethered where nobody waters it.
//   roam    An animal with no tether that finds no water within eight tiles looks out to twenty tiles once every 120 ticks and remembers
//           the nearest shore it can walk to (the existing waterMemory, which forage already walks to); one that finds no food within eight
//           tiles heads for the nearest within twenty. Without this the animals set loose by `keeper` died where they stood.
//
// Nothing saved, no random draw. Rich worlds at rules 293 and later only; below 293, and with every part off, rules 292 is unchanged.
import { runsRulesVersion } from './rulesversion';
import type { Animal, World } from './types';

export const LIVESTOCK_CARE_FROM = 293;

const on = { heal: true, young: true, keeper: true, roam: true };
export type LivestockCarePart = keyof typeof on;
export const LIVESTOCK_CARE_PARTS = Object.keys(on) as LivestockCarePart[];
export const livestockCarePartOn = (part: LivestockCarePart): boolean => on[part];
export function setLivestockCare(enabled: boolean, part?: LivestockCarePart): void {
  if (part) on[part] = enabled;
  else for (const k of LIVESTOCK_CARE_PARTS) on[k] = enabled;
}
export const livestockCareOn = (w: World, part: LivestockCarePart): boolean =>
  on[part] && w.settings.dynamics === 'rich' && runsRulesVersion(w, LIVESTOCK_CARE_FROM);

/** Part heal: health regained each tick an animal has both food and water; the loss without either is 0.025 (livestock.ts updateSheep). */
export const HEAL_PER_TICK = 0.01;
export const FULL_HEALTH = 100;
export function healFed(w: World, a: Animal): void {
  if (a.health < FULL_HEALTH && livestockCareOn(w, 'heal')) a.health = Math.min(FULL_HEALTH, a.health + HEAL_PER_TICK);
}

/** Part young: a newborn takes half of what its mother holds, at most half a portion of food and half a unit of water. Nothing is created. */
export const YOUNG_FOOD = 11, YOUNG_WATER = 0.5;
export function provisionYoung(w: World, mother: Animal, child: Animal): void {
  const m = mother.sheep, c = child.sheep;
  if (!m || !c || !livestockCareOn(w, 'young')) return;
  const food = Math.min(YOUNG_FOOD, m.food / 2), water = Math.min(YOUNG_WATER, m.water / 2);
  m.food -= food; c.food += food;
  m.water -= water; c.water += water;
}

/**
 * Part keeper: the animal goes loose when its housing stopped being its home this tick (`lostHome`: livestock.ts found `housing` set and
 * homeForAnimal gave none) or when the household it belongs to is no longer in the world. Returns whether it was set loose.
 */
export function setLoose(w: World, a: Animal, lostHome: boolean): boolean {
  const s = a.sheep;
  if (!s || !s.hhId || !livestockCareOn(w, 'keeper')) return false;
  if (!lostHome && w.households.some((h) => h.id === s.hhId)) return false;
  s.tether = null; s.hhId = 0; s.pregnancy = null;
  return true;
}

/** Part roam: how far an untethered animal looks for water and food when none is within its eight tiles, and how often it looks for water. */
export const ROAM_RADIUS = 20, ROAM_EVERY = 120;
export const roamsForFood = (w: World): boolean => livestockCareOn(w, 'roam');
export const roamsForWater = (w: World, a: Animal): boolean => (w.tick + a.id) % ROAM_EVERY === 0 && livestockCareOn(w, 'roam');
