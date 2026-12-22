// Rules 361: somebody planning or working a batch counts what the workshop's own record shows lying there, as
// production.ts has done since rules 229. The project planner still took the glance, which remembers any amount of a kind
// as one (seen_stock.ts), so a cart plan that needs three wood never saw three and never moved on.
import { runsRulesVersion } from './rulesversion';
import { benchStock } from './site_supply';
import { knownTextileStock } from './textile_stock';
import type { Belief, ItemKind, Person, World } from './types';

let enabled = true;
/** Lab switch (never saved or hashed): `rich-no-shelf-count`. */
export const shelfCountOn = (): boolean => enabled;
export function setShelfCount(on: boolean): void { enabled = on; }

export function shelfCount(world: World, p: Person, b: Belief | undefined, item: ItemKind): number {
  const glanced = knownTextileStock(world, p, b, item);
  if (!b || !enabled || world.settings.dynamics !== 'rich' || !runsRulesVersion(world, 361)) return glanced;
  return benchStock(world, b, item, glanced, p);
}
