// Rules 357. Skip discarded work on an exterior sight and store direct stock
// observations losslessly. Neither change grants a new sight of the contents.
import { RULES_357_FROM, runsRulesVersion } from './rulesversion';
import type { Belief, World } from './types';

let enabled = true;
export const stockCostOn = (): boolean => enabled;
export function setStockCost(on: boolean): void { enabled = on; }
export const supportsCompactStock = (w: World): boolean =>
  w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_357_FROM);
export const hasStockCost = (w: World): boolean => enabled && supportsCompactStock(w);

/** An outside sight of a closed home can retain the previous contents
 * directly. A former rack or textile sight can have a different field order
 * depending on what is still in the room. Keep the original path for those
 * cases, and for a gear record from a different lab configuration. */
export function retainSimpleInterior(b: Belief, old: Belief | undefined, gearSeen: boolean): boolean {
  if (!old) return true;
  if (old.tools || old.textileStock || (old.gearStock && !gearSeen)) return false;
  if (b.hearth && old.hearth) b.hearth = { ...old.hearth };
  if (old.items) b.items = { ...old.items };
  if (old.gearStock) b.gearStock = { observer: old.gearStock.observer, items: { ...old.gearStock.items } };
  if (old.items && old.stockObservation) b.stockObservation = { ...old.stockObservation };
  return true;
}
