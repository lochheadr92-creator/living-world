// Rules 365 (work list item 4; G69, G74, G68): a lapsed promise is felt when the person it was made to hears of it.
// Since rules 81 a lapse costs no trust, because the other person could not know why. The helper's own report is the moment
// they learn. How much it costs depends on what they are told. Only a lapse with no cause leaves the helper something to
// put right, through the ordinary apology. One switch (`rich-no-broken-promise`).
import { DAY } from './constants';
import { openGrievance } from './grievance';
import { adjustRel } from './relations';
import { MANDATE_LOST } from './build_promises';
import { runsRulesVersion } from './rulesversion';
import type { Person, World } from './types';

let enabled = true;
export const brokenPromiseOn = (): boolean => enabled;
export function setBrokenPromise(on: boolean): void { enabled = on; }
export const hasBrokenPromise = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, 365);

export type Lapse = 'own needs' | 'tried' | 'part done' | 'no cause';
export function lapseOf(outcome: string, reason: string): Lapse | null {
  if (outcome === 'interrupted') return reason === MANDATE_LOST ? null : 'own needs';
  if (outcome === 'failed') return 'tried';
  if (outcome !== 'expired') return null;
  return reason.includes('cause not established') ? 'no cause' : 'part done';
}

const COST: Record<Lapse, { trust: number; aff: number; told: string }> = {
  'own needs': { trust: -1, aff: -0.4, told: 'had to see to their own needs' },
  tried: { trust: -2, aff: -0.6, told: 'tried and could not' },
  'part done': { trust: -1, aff: -0.3, told: 'did only part' },
  'no cause': { trust: -6, aff: -2, told: 'gave no reason' },
};

/** Called once, when `listener` first stores the helper's report of what became of a promise. */
export function hearLapse(w: World, speaker: Person, listener: Person, outcome: string, reason: string): void {
  if (!hasBrokenPromise(w)) return;
  const lapse = lapseOf(outcome, reason);
  if (!lapse) return;
  const cost = COST[lapse];
  adjustRel(listener, speaker.id, w.tick, { trust: cost.trust, aff: cost.aff, note: `${speaker.name} did not keep a promise: ${cost.told}` });
  if (lapse === 'no cause') openGrievance(w, speaker, listener, 'broken_promise', `I did not keep my promise to ${listener.name}`, 20);
}

/** What weighs against asking this person again: a recent lapse they gave no reason for. */
export function promiseDoubt(w: World, asker: Person, otherId: number): number {
  if (!hasBrokenPromise(w)) return 0;
  const lapsed = (asker.socialMemory ?? []).some((m) => m.role === 'asker' && m.otherId === otherId && m.resolution?.source === 'helper report'
    && w.tick - m.resolution.resolvedAt <= 12 * DAY && lapseOf(m.outcome, m.reason) === 'no cause');
  return lapsed ? 3 : 0;
}
