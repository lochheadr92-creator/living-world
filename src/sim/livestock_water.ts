// Rules 292 (`docs/LIVESTOCK_WATER.md`): livestock water. A trace of three fresh 60-day worlds at rules 290 found all 39 farm-animal deaths
// were neglect, 33 of them thirst with food left, every one a household's animal; every kept animal was dead by day 30 to 50.
//
// What stood before (rules 267 to 291, livestock.ts): a housed animal drinks only from its housing's store, and a keeper was asked for water
// (livestockMaterials) only once a dated memory said one of the household's animals was thirsty, so the founders' coop, stocked with 3 water at
// worldgen, ran dry and was not refilled. A keeper stocking housing kept one unit of carried water back, so a two-unit trip left one. Stocking
// counted only unowned animals as future residents, so a pen laid out for the household's own tethered animal (rules 291) was never stocked,
// and leading an animal in (`house`) waits for a stocked pen (herd_value.ts stockedForAnother). A tethered animal drinks only within two tiles
// of its tether.
//
// Seven separately switched parts (`rich-no-livestock-water`, `rich-no-livestock-water-<part>`):
//
//   ahead   A keeper wants water whenever housing of the household holds, or is being readied for, animals and its remembered store is below
//           the stocking target (two units per resident, two more while an animal is about to be housed), not only when an animal is believed
//           thirsty. The founders' coop is such housing, so it is refilled under this part; no separate coop part is needed.
//   drunk   The store a keeper counts is the store as last seen less what the residents they remember drink in the time since (each its
//           species' feed rate a day). A keeper who stocked a pen and walked away otherwise believed it full until they next saw it, and
//           housed cows and sheep died of thirst beside a pen remembered as stocked.
//   urgent  While housing is expected to run dry within a day, the water asked for it (production.ts demandsOf) has base 44, not the 32 of
//           every other animal supply: at 32 the fetch lost to other work for days while the founders' chickens went without (meadow).
//   keep    The water asked for the animals (production.ts collectOptions, tag `animals`) is never taken out of livestock housing. Without
//           this, a keeper short of water for the coop was offered to collect the coop's own water, and emptied it (meadow, day 1 to 5).
//   own     The household's own tethered animals without housing, of a species the housing takes, count as about to be housed when the
//           housing's feed and water are stocked. Before, only unowned animals did. This stocks feed as well as water, because leading an
//           animal in needs both, which is why it is a part of its own.
//   full    A keeper bringing water to housing leaves all they carry (up to four units, as much as one fetch brings), keeping one back only
//           while they are thirsty themselves (thirst below 40).
//   tether  A tethered animal without housing whose keeper remembers no water within three tiles of it, and who has not seen it for half a
//           day, is taken water as a thirsty one is (the existing `water` animal work, and the water asked for to do it). The work may then
//           top up an animal that is not yet thirsty, to at most two units.
//
// Nothing saved, no random draw. Rich worlds at rules 292 and later only; below 292, and with every part off, rules 291 is unchanged.
import { anyBelief } from './belief_reads';
import { DAY } from './constants';
import { FARM_SPECIES, houses, housingCapacity } from './farm_species';
import { runsRulesVersion } from './rulesversion';
import type { Belief, BuildingType, Person, World } from './types';

export const LIVESTOCK_WATER_FROM = 292;

const on = { ahead: true, drunk: true, urgent: true, keep: true, own: true, full: true, tether: true };
export type LivestockWaterPart = keyof typeof on;
export const LIVESTOCK_WATER_PARTS = Object.keys(on) as LivestockWaterPart[];
export const livestockWaterPartOn = (part: LivestockWaterPart): boolean => on[part];
export function setLivestockWater(enabled: boolean, part?: LivestockWaterPart): void {
  if (part) on[part] = enabled;
  else for (const k of LIVESTOCK_WATER_PARTS) on[k] = enabled;
}
export const livestockWaterOn = (w: World, part: LivestockWaterPart): boolean =>
  on[part] && w.settings.dynamics === 'rich' && runsRulesVersion(w, LIVESTOCK_WATER_FROM);

/** Part own: the household's remembered tethered animals without housing that housing of `type` would take. */
export const ownWaiting = (w: World, ours: Belief[], type: string): boolean =>
  livestockWaterOn(w, 'own') && ours.some((b) => b.sheep!.tether > 0 && !b.sheep!.housing && !!b.sheep!.species && houses(type as BuildingType, b.sheep!.species));

/** The units of water a keeper leaves at housing (livestock.ts deposit): with part full, all they carry but one while thirsty. */
export const waterKeptBack = (w: World, p: Person): number => livestockWaterOn(w, 'full') ? (p.needs.thirst < 40 ? 1 : 0) : 1;
export const waterTripCap = (w: World): number => livestockWaterOn(w, 'full') ? 4 : 3;

/**
 * The water a keeper expects to find in housing: with part drunk, the store as last seen less what the residents they remember in it drink
 * in the time since (each drinks its species' feed rate a day, livestock.ts updateSheep), never below 0. Without the part, the store as seen.
 */
export function expectedHousingWater(w: World, station: Belief, residents: Belief[]): number {
  const seen = station.items?.water ?? 0;
  if (!livestockWaterOn(w, 'drunk')) return seen;
  const rate = residents.reduce((n, b) => n + FARM_SPECIES[b.sheep?.species ?? 'sheep'].feed, 0);
  return Math.max(0, seen - rate * Math.max(0, w.tick - station.seen) / DAY);
}

/** Part urgent: the base of the water the keeper asks for (production.ts demandsOf), 44 not 32 while housing is expected to run dry within a day. */
export const URGENT_WATER_BASE = 44;
export function housingRunsDry(w: World, station: Belief, residents: Belief[]): boolean {
  if (!residents.length || !livestockWaterOn(w, 'urgent')) return false;
  const day = residents.reduce((n, b) => n + FARM_SPECIES[b.sheep?.species ?? 'sheep'].feed, 0);
  return expectedHousingWater(w, station, residents) < day;
}

/** Part keep: livestock housing `b` is not a store to take water from to meet the animals' own water demand (production.ts collectOptions). */
export const keepsHousingWater = (w: World, b: Belief, item: string, tag: string): boolean =>
  item === 'water' && tag === 'animals' && b.kind === 'building' && !!b.btype && housingCapacity(b.btype as BuildingType) > 0 && livestockWaterOn(w, 'keep');

/** Part tether: a tethered, unhoused animal of the household the keeper has not seen for half a day and knows no water beside. */
export function tetherDry(w: World, p: Person, b: Belief): boolean {
  const s = b.sheep;
  if (!livestockWaterOn(w, 'tether') || !s || s.hhId !== p.hhId || s.tether <= 0 || s.housing || w.tick - b.seen < DAY / 2) return false;
  return !anyBelief(p, 'water', (o) => Math.hypot(o.x - b.x, o.y - b.y) <= 3);
}
