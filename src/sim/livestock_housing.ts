// Rules 291 (`docs/LIVESTOCK_HOUSING.md`): livestock housing by need. On Ryan's word of 29 November 2026: "they're still making way too many
// barns for the animals they have; a large town built 10 or 15 barns."
//
// What stood before (rules 267 to 290, options_work.ts optPlanBuild): a household with a home and three known trees laid out a chicken cage, a
// paddock and a barn, one of each kind, as soon as anybody planning for it had seen an animal that kind houses, wild or its own (and a stale memory
// of a dead one counted the same). Every household did so on its own, and a barn did not count against a paddock though both house sheep, cows,
// goats and pigs. Fresh 60-day worlds at rules 290 built 25 to 33 pens, and no household with housing owned an animal at day 60.
//
// Three separately switched parts (`rich-no-livestock-housing`, `rich-no-livestock-housing-<part>`):
//
//   owned   Only the household's own animals that the planner remembers without housing count toward planning (belief sheep.hhId is the
//           household and sheep.housing is unset). Wild animals and other households' animals never do. A household gets an animal without a
//           pen first: `acquire` (livestock.ts) tethers it to the household, and that tethered animal is then what asks for a pen.
//   shared  A barn or a paddock the household has (built or a site in progress, as the planner knows it) counts for every species either houses,
//           so a household with a paddock is not asked to lay out a barn for the same sheep.
//   room    The kind is laid out only while the household's counted animals of the species it houses outnumber the free places in the housing it
//           already has for them (capacity, less the household's animals remembered in it; a site counts at full capacity). Without this part the
//           one-of-each-kind rule stands; with it a full pen may be followed by another.
//
// Nothing saved, no random draw. Rich worlds at rules 291 and later only; below 291, and with every part off, the rules 290 planning is unchanged.
import { houses, housingCapacity } from './farm_species';
import { runsRulesVersion } from './rulesversion';
import type { Belief, BuildingType, World } from './types';

export const HOUSING_NEED_FROM = 291;
export const HOUSING_KINDS = ['chicken_cage', 'paddock', 'barn'] as const;
export type HousingKind = typeof HOUSING_KINDS[number];

const on = { owned: true, shared: true, room: true };
export type LivestockHousingPart = keyof typeof on;
export const LIVESTOCK_HOUSING_PARTS = Object.keys(on) as LivestockHousingPart[];
export const livestockHousingPartOn = (part: LivestockHousingPart): boolean => on[part];
export function setLivestockHousing(enabled: boolean, part?: LivestockHousingPart): void {
  if (part) on[part] = enabled;
  else for (const k of LIVESTOCK_HOUSING_PARTS) on[k] = enabled;
}
const partOn = (w: World, part: LivestockHousingPart): boolean => on[part] && w.settings.dynamics === 'rich' && runsRulesVersion(w, HOUSING_NEED_FROM);

/** kinds whose housing counts for `type`: the kind itself, or with part shared every kind that houses a species `type` houses */
const sameRoom = (w: World, type: HousingKind, other: BuildingType): boolean =>
  other === type || (partOn(w, 'shared') && type !== 'chicken_cage' && (other === 'barn' || other === 'paddock'));

/**
 * The remembered animals a household would lay out housing of kind `type` for, or null when it lays none out (options_work.ts optPlanBuild).
 * `beliefs` are the planner's, `hhId` the household's. With every part off, or below rules 291, this is the rules 267 to 290 test exactly:
 * no belief of the household's of this kind, and at least one remembered animal, wild or the household's own, of a species the kind houses.
 */
export function housingWanted(w: World, beliefs: readonly Belief[], hhId: number, type: HousingKind): Belief[] | null {
  const owned = partOn(w, 'owned');
  const stock = beliefs.filter((b) => b.sheep && (owned ? b.sheep.hhId === hhId && !b.sheep.housing : !b.sheep.hhId || b.sheep.hhId === hhId));
  const have = beliefs.filter((b) => b.hh === hhId && b.btype !== undefined && sameRoom(w, type, b.btype as BuildingType));
  if (!partOn(w, 'room') && have.length) return null;
  const suitable = stock.filter((b) => b.sheep?.species && houses(type, b.sheep.species));
  if (!suitable.length) return null;
  if (partOn(w, 'room')) {
    const waiting = suitable.filter((b) => !b.sheep!.housing).length;
    const free = have.reduce((sum, h) => sum + Math.max(0, housingCapacity(h.btype as BuildingType) -
      (h.kind === 'building' ? beliefs.filter((b) => b.sheep?.hhId === hhId && b.sheep.housing === h.id).length : 0)), 0);
    if (waiting <= free) return null;
  }
  return suitable;
}
