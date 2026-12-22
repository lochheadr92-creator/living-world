// Rules 297 (`docs/LIVESTOCK_UPKEEP.md`): livestock upkeep. A read-only trace of pens at rules 296 (`C:\dev\lw_labs\pentrace`, checkpoint saves
// of three 120-day worlds) found that kept animals still died beside the people who kept them, for reasons that were none of them a lack of
// water or grain in the world.
//
// What stood before (rules 267 to 296; livestock.ts, production.ts, wells.ts, herd_value.ts):
//   - A household's own pen was one of its stores. Rules 292 part keep stopped only the water asked for the animals being taken out again;
//     the water for a loaf of bread, or the grain for it, was collected from the coop like from any shelf. One person took one unit of water
//     out of a coop and put it back every 18 ticks, and one household took 41 grain out of its coop in five days while eight chickens starved.
//   - A trip for water was offered to a person with no room for one unit, and failed at the shore with "pack is full".
//   - The water wanted for the animals scored 23 to 26 (34 to 35 while a pen was about to run dry) against other work at 30 to 47, and was
//     chosen in 5 to 8 of 100 decisions where the keeper reckoned the pen short.
//   - Grain was asked for only once an animal was remembered hungry, one or two units, and at most three a trip were left at the pen.
//   - A housed female conceived whenever she herself was fed and watered, whatever the store held: eight chicks were hatched into an empty coop.
//   - Each household took one animal of a species, first come, so the female was one household's and the male another's, and nothing bred.
//   - Housed animals drank in list order, so a delivery went to the first few though a later one stood at nothing.
//
// Seven separately switched parts (`rich-no-livestock-upkeep`, `rich-no-livestock-upkeep-<part>`):
//
//   pantry  Water, grain, hay and prepared feed are not collected out of livestock housing while the keeper would stock it: it holds
//           animals they remember, or is being readied for one (the same test livestock.ts uses to stock it, so what is put in is not taken
//           out by the same person). Housing the keeper knows no animal for is a store again, so nothing is stranded for good.
//   pack    A water trip (to the shore or to a well, for any purpose) is offered only to somebody with room for one unit, and a well trip
//           asks for no more than there is room for. A trip that cannot carry anything is not a choice for any purpose, so this is not
//           limited to the animals' water. A keeper whose animals are short (part urgent), with no room and no water in hand, may first
//           put the heaviest stack of materials nothing of theirs asks for down in the home store (the ordinary deposit, worth 60).
//   urgent  While the keeper reckons the household's animals short of water, the water is wanted at base 70 (not 32 or 44) and leaving
//           it at the pen is worth 60 (not 40). Short: housing with animals in it or waiting for it is expected to hold under half its
//           stocking target or under two days of the residents' drinking, or a tethered animal of theirs is thirsty. Not at night, not
//           with a critical need of their own, not with danger near: then the earlier weights stand. The same trip is still offered to
//           a keeper who is hungry or thirsty short of a critical need, when production.ts offers no other work (it was not offered at
//           all then, which is most of why it was chosen so rarely). In the pen trace other work scored 30 to 47, a good mood adds up to
//           three tenths to work and six tenths to company, and a trip at base 70 comes out near 58 to 64 after the walk.
//   feed    Feed is stocked ahead as water is: the keeper asks for grain when the feed they expect in the housing (seen, less what the
//           residents they remember eat since) is under two days of those residents' need, cuts hay on the same test, and leaves up to six
//           units a trip (not three). While the feed is expected to run out within a day the grain is wanted at base 52 (not 32), is
//           still gone for by a peckish keeper as the water is, and leaving feed at the pen is worth 52 (not 40).
//   brake   No conception in housing whose store could not feed and water the herd it holds and one more for a day. This reads the real
//           store, not anybody's memory of it: it is the animal's body answering scarcity, as her own food and water already decide it.
//   pair    A household that keeps one animal of a species has first call on its mate: 14 more toward the loose animal that completes
//           the pair, 30 less for a household that knows the animal's mate is kept by another household which lacks that sex. And a
//           tethered animal of the household is led into its pen at 50 (not 42) once the pen is believed to hold a day of feed and water
//           for its residents and the newcomer (not two portions each).
//   thirst  Within one housing the animal with the least water drinks first, ties by id: a unit in the store is left for a thirstier
//           resident at the trough.
//
// Nothing saved, no random draw. Rich worlds at rules 297 and later only; below 297, and with every part off, rules 296 is unchanged.
import { beliefsOf } from './belief_reads';
import { DAY } from './constants';
import { FARM_SPECIES, houses, housingCapacity, speciesOf } from './farm_species';
import { valuesHerd } from './herd_value';
import { ownWaiting } from './livestock_water';
import { atPen } from './open_paddock';
import { runsRulesVersion } from './rulesversion';
import type { Animal, Belief, Building, BuildingType, FarmSpecies, Person, World } from './types';

export const UPKEEP_FROM = 297;

const on = { pantry: true, pack: true, urgent: true, feed: true, brake: true, pair: true, thirst: true };
export type LivestockUpkeepPart = keyof typeof on;
export const LIVESTOCK_UPKEEP_PARTS = Object.keys(on) as LivestockUpkeepPart[];
export const livestockUpkeepPartOn = (part: LivestockUpkeepPart): boolean => on[part];
export function setLivestockUpkeep(enabled: boolean, part?: LivestockUpkeepPart): void {
  if (part) on[part] = enabled;
  else for (const k of LIVESTOCK_UPKEEP_PARTS) on[k] = enabled;
}
export const livestockUpkeepOn = (w: World, part: LivestockUpkeepPart): boolean =>
  on[part] && w.settings.dynamics === 'rich' && runsRulesVersion(w, UPKEEP_FROM);

const isHousing = (b: Belief): boolean => b.kind === 'building' && !!b.btype && housingCapacity(b.btype as BuildingType) > 0;
const feedOf = (species: string | undefined): number => FARM_SPECIES[(species ?? 'sheep') as FarmSpecies].feed;
/** What a species eats from a housing store besides prepared feed (livestock.ts updateSheep). */
export const feedKind = (species: string | undefined): 'grain' | 'hay' => species === 'pig' || species === 'chicken' ? 'grain' : 'hay';

/** Part pantry: the stores of livestock housing. */
export const PEN_STORES: readonly string[] = ['water', 'grain', 'hay', 'stock_feed'];
/**
 * Part pantry: `b` is livestock housing this person would stock (livestock.ts livestockOptions: animals of the household they remember in it,
 * or an animal about to be housed), so `item` is not theirs to collect out of it (production.ts collectOptions).
 */
export function penStoreKept(w: World, p: Person, b: Belief, item: string): boolean {
  if (!isHousing(b) || !PEN_STORES.includes(item) || !livestockUpkeepOn(w, 'pantry')) return false;
  const known = beliefsOf(p, 'livestock').filter((o) => o.sheep);
  const ours = known.filter((o) => o.sheep!.hhId === p.hhId);
  if (ours.some((o) => o.sheep!.housing === b.id)) return true;
  return valuesHerd(w) && known.some((o) => !o.sheep!.hhId && !!o.sheep!.species && houses(b.btype as BuildingType, o.sheep!.species)) || ownWaiting(w, ours, b.btype as string);
}

/** Part pack: a water trip needs room for `room` units; with the part off any pack will do. */
export const waterTripFits = (w: World, room: number): boolean => room >= 1 || !livestockUpkeepOn(w, 'pack');
export const waterTripAmount = (w: World, amount: number, room: number): number => livestockUpkeepOn(w, 'pack') ? Math.min(amount, Math.floor(room)) : amount;

/** Part urgent: the base of water wanted for animals the keeper reckons short, and the worth of leaving it at their housing. */
export const UPKEEP_WATER_BASE = 70, UPKEEP_WATER_DEPOSIT = 60;

/** Part feed: days of feed kept ahead, units left a trip, and the weights while the feed is expected to run out within a day. */
export const FEED_DAYS = 2, FEED_TRIP = 6, FEED_OUT_BASE = 52, FEED_OUT_DEPOSIT = 52;
export const feedTripCap = (w: World): number => livestockUpkeepOn(w, 'feed') ? FEED_TRIP : 3;
/** The units of `kind` (one unit feeds one animal of feed rate 1 for a day) the remembered residents eat in a day. */
export const dailyFeed = (residents: Belief[], kind: 'grain' | 'hay'): number =>
  residents.reduce((n, b) => n + (feedKind(b.sheep?.species) === kind ? feedOf(b.sheep?.species) : 0), 0);
/** The feed of `kind` a keeper expects in housing: as last seen (prepared feed counts half a unit), less what the residents ate since. */
export function expectedHousingFeed(w: World, station: Belief, residents: Belief[], kind: 'grain' | 'hay'): number {
  const seen = (station.items?.[kind] ?? 0) + (station.items?.stock_feed ?? 0) / 2;
  return Math.max(0, seen - dailyFeed(residents, kind) * Math.max(0, w.tick - station.seen) / DAY);
}
/** Part feed: how far the feed the keeper expects is below FEED_DAYS of the residents' need; 0 with the part off or no such resident. */
export function feedShort(w: World, station: Belief, residents: Belief[], kind: 'grain' | 'hay'): number {
  if (!livestockUpkeepOn(w, 'feed')) return 0;
  const day = dailyFeed(residents, kind);
  return day > 0 ? Math.max(0, FEED_DAYS * day - expectedHousingFeed(w, station, residents, kind)) : 0;
}
/** Part feed: the feed the keeper expects in the housing does not last its residents a day. */
export function feedRunsOut(w: World, station: Belief, residents: Belief[], kind: 'grain' | 'hay'): boolean {
  if (!livestockUpkeepOn(w, 'feed')) return false;
  const day = dailyFeed(residents, kind);
  return day > 0 && expectedHousingFeed(w, station, residents, kind) < day;
}

/** Part brake: days of feed and water the store must hold for the herd and one more before a female conceives. */
export const BRAKE_DAYS = 1;
/**
 * Part brake: the real store of `home` feeds and waters `herd` (the animals housed in it) and one more of `species` for BRAKE_DAYS.
 * Prepared feed (half a unit each) makes up what the grain or the hay lacks. True with the part off.
 */
export function storeCarries(w: World, home: Building, herd: Animal[], species: FarmSpecies): boolean {
  if (!livestockUpkeepOn(w, 'brake')) return true;
  const need = { grain: 0, hay: 0 };
  for (const a of herd) need[feedKind(a.type)] += feedOf(speciesOf(a));
  need[feedKind(species)] += feedOf(species);
  const items = home.store.items;
  if ((items.water ?? 0) < (need.grain + need.hay) * BRAKE_DAYS) return false;
  const lack = Math.max(0, need.grain * BRAKE_DAYS - (items.grain ?? 0)) + Math.max(0, need.hay * BRAKE_DAYS - (items.hay ?? 0));
  return lack <= (items.stock_feed ?? 0) / 2;
}

/**
 * Part thirst: `a`, at the trough of `home` and about to drink, leaves the water for thirstier residents there: true while the store holds
 * no more units than there are residents at the trough with less water (ties: the lower id first) who would drink.
 */
export function waitsToDrink(w: World, a: Animal, home: Building): boolean {
  if (!livestockUpkeepOn(w, 'thirst')) return false;
  const mine = a.sheep!.water, store = Math.floor(home.store.items.water ?? 0);
  let ahead = 0;
  for (const b of w.animals) {
    const s = b.sheep;
    if (b === a || !s || s.housing !== home.id || b.health <= 0 || s.water > 1 || !atPen(w, b, home)) continue;
    if ((s.water < mine || s.water === mine && b.id < a.id) && ++ahead >= store) return true;
  }
  return false;
}

/** Part pair: the pull toward the loose mate of a kept animal, the pull lost toward another household's, and leading an own animal in. */
export const PAIR_PULL = 14, PAIR_YIELD = 30, PAIR_HOUSE = 50, PAIR_FRESH = 4 * DAY;
export const pairsKept = (w: World): boolean => livestockUpkeepOn(w, 'pair');
/**
 * Part pair: the housing is believed to hold a day of feed and water for the residents the keeper remembers and `species` besides, at
 * least one unit of each, so a tethered animal of the household can be led in (livestock.ts; herd_value.ts stockedForAnother asks two
 * portions for each).
 */
export function stockedForOurs(w: World, station: Belief, residents: Belief[], species: string): boolean {
  if (!livestockUpkeepOn(w, 'pair')) return false;
  const kind = feedKind(species), water = residents.reduce((n, b) => n + feedOf(b.sheep?.species), 0) + feedOf(species);
  const feed = dailyFeed(residents, kind) + feedOf(species);
  return (station.items?.water ?? 0) >= Math.max(1, water) && (station.items?.[kind] ?? 0) + (station.items?.stock_feed ?? 0) / 2 >= Math.max(1, feed);
}
