// Rules 304 (the next granary): a person whose nearest granary they remember as full is offered the nearest granary they know and do not
// remember as full, not the same full one again.
//
// Why. `optGranaryStore` (production.ts) offered the grain, flour or bread a person carries only to `facilitiesOf(ctx, 'granary')[0]`, the nearest
// granary they may use. When that one was full, every trip to put grain by was refused at its door and came back, while a second granary they knew
// had room. Traced at rules 298 over four ordinary 90-day worlds (`C:\dev\_claude_scratch\arch-challenge-20261130\GRANARY_FLOW_TRACE.md`): 7,298
// refused granary deposits, 53% of them made while another granary had at least 50 units free; the grain they carried stayed in the pack, and the
// more of it a person carried the more often stone and wood gathering for repairs was blocked for want of room (17% of decisions at 0 to 3 grain,
// 63% at 10 or more).
//
// What a person uses is their own. A store looked full when its weight met its capacity (seen_stock.ts, rules 169: each kind is remembered as one
// and, when the store looked full, the first kind is raised until the remembered weight meets the cap), so a belief whose remembered weight is at
// the granary's capacity is a belief that it looked full when last seen. That is the sign read here. No world state is read: not what the store
// holds now, not whether another granary has room.
//
// If the person remembers every granary they may use as full, the nearest is offered, as before. A granary remembered as full is looked at again
// whenever the person passes close enough to see it (the belief is replaced by the new sight), so one that has been drawn down is found again.
//
// Nothing is saved or drawn. Rich worlds at rules 304 and later only; the lab arm `rich-no-next-granary` removes it.
import { runsRulesVersion } from './rulesversion';
import { weightOf } from './economy';
import { storeCapOf } from './farm_scale';
import type { Belief, World } from './types';

let enabled = true;
export const nextGranaryOn = () => enabled;
/** Lab switch (never saved or hashed). */
export function setNextGranary(on: boolean): void { enabled = on; }
export const hasNextGranary = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, 304);

/** Did this granary look full when the person last saw it: the remembered weight meets the granary's capacity? */
export const rememberedFull = (w: World, b: Belief): boolean => weightOf(b.items ?? {}) + 1e-9 >= storeCapOf(w, 'granary');

/** Of the granaries the person may use, nearest first, the one to offer grain to. */
export function granaryToOffer<T extends { b: Belief }>(w: World, nearestFirst: T[]): T | undefined {
  if (!hasNextGranary(w)) return nearestFirst[0];
  return nearestFirst.find((f) => !rememberedFull(w, f.b)) ?? nearestFirst[0];
}
