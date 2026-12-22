import { CRITICAL, DAY, WEIGHT } from './constants';
import { RULES_354_FROM, runsRulesVersion } from './rulesversion';
import type { ItemKind, Items, Person, World } from './types';

let enabled = true;
export const returnHelpOn = () => enabled;
export function setReturnHelp(on: boolean): void { enabled = on; }
export const carriesReturnHelp = (w: World) => w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_354_FROM);
export const hasReturnHelp = (w: World) => enabled && carriesReturnHelp(w);
export interface ReceivedHelp { at: number; item: ItemKind; amount: number }
const life = 12 * DAY;

/** Called only with actual goods received. One example per relationship, without a running balance. */
export function rememberHelp(w: World, giver: Person, receiver: Person, goods: Items, mode: string, returning: boolean): void {
  if (!hasReturnHelp(w) || giver === receiver) return;
  const item = (Object.keys(goods) as ItemKind[]).find(k => (goods[k] ?? 0) > 0);
  if (!item) return;
  const prior = giver.relations[receiver.id];
  if (prior?.receivedHelp) delete prior.receivedHelp;
  // Returning a gift or paying a separate obligation cannot start another round.
  if (returning || !['offer', 'care', 'request', 'give'].includes(mode)) return;
  const r = receiver.relations[giver.id];
  if (r) r.receivedHelp = { at: w.tick, item, amount: goods[item]! };
}

export function recentHelp(w: World, p: Person, other: number): ReceivedHelp | undefined {
  const note = p.relations[other]?.receivedHelp;
  if (note && hasReturnHelp(w) && note.at <= w.tick && w.tick - note.at < life) return note;
}

/** An ordinary surplus offer is already available. The recipient's current needs are not read here. */
export function returnReason(w: World, p: Person, other: number): ReceivedHelp | undefined {
  const note = recentHelp(w, p, other);
  if (!note || w.tick - note.at < DAY || p.foodLoan?.lender === other || p.kindness?.helper === other) return;
  const r = p.relations[other];
  if (r.avoidUntil > w.tick || r.grievance || r.affinity < 0 || r.deathKnown
      || (Object.keys(CRITICAL) as (keyof typeof CRITICAL)[]).some(k => p.needs[k] < CRITICAL[k])) return;
  return note;
}

export function validHelp(note: ReceivedHelp | undefined, tick: number): boolean {
  return !!note && Number.isSafeInteger(note.at) && note.at >= 0 && note.at <= tick
    && typeof note.item === 'string' && Object.hasOwn(WEIGHT, note.item)
    && Number.isSafeInteger(note.amount) && note.amount > 0
    && Object.keys(note).every(k => ['at', 'amount', 'item'].includes(k));
}

export function validateReturnHelp(w: World, isFood: (k: ItemKind) => boolean): void {
  const time = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= w.tick;
  function offer(purpose: unknown, data: Record<string, unknown> | undefined) {
    if (data?.returnHelpAt === undefined) return;
    const when = data.returnHelpAt;
    const items = data.items as Items | undefined;
    const kinds = items && typeof items === 'object' ? Object.keys(items) as ItemKind[] : [];
    if (!carriesReturnHelp(w) || purpose !== 'offer' || typeof when !== 'number' || !time(when) || w.tick - when < DAY
        || !items || !kinds.length || kinds.filter(isFood).length > 1
        || kinds.some(k => k === 'water' ? items[k] !== 1 : !isFood(k) || !Number.isSafeInteger(items[k]) || items[k]! < 1 || items[k]! > 3)
        || data.foodLoanAt !== undefined || data.kindnessAt !== undefined || data.makeUp !== undefined || data.customer !== undefined)
      throw new Error('Invalid return of help');
  }
  for (const p of w.persons) {
    for (const [key, r] of Object.entries(p.relations)) {
      const note = r.receivedHelp;
      if (note === undefined) continue;
      if (!carriesReturnHelp(w) || !validHelp(note, w.tick) || Number(key) === p.id || !Number.isSafeInteger(Number(key))
          || Number(key) <= 0 || Number(key) >= w.nextId) throw new Error('Invalid remembered help');
    }
    for (const a of [p.activity, p.suspended]) if (a?.data) offer(a.data.purpose, a.data.conv);
  }
  for (const c of w.conversations) offer(c.purpose, c.data);
}
