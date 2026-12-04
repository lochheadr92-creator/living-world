// Door deliveries enter a pooled household inventory. A meal can establish where
// somebody ate and whether it eased their hunger, never which deposited unit they ate.
import {DAY, NUTRITION} from './constants';
import {addLog} from './events';
import {seesInside} from './home_interior';
import {completionContact, hasDoorDeliveryKnowledge} from './promise_knowledge';
import {runsRulesVersion} from './rulesversion';
import type {Activity, Commitment, ItemKind, Person, World} from './types';

export interface DoorMealFeedback {
  source: 'ate at the store' | 'saw the meal' | 'recipient report';
  ateAt: number;
  learnedAt: number;
  activityId: number;
  hungerRelief?: number;
  conversationId?: number;
}

type Memory = NonNullable<Person['socialMemory']>[number];

/** A recipient's account is evidence about using this store for food again. Only the latest matching meal counts. */
export function reportedDoorMeal(w: World, helper: Person, promise: Commitment): {bonus: number; requestId: number} | undefined {
  if (!runsRulesVersion(w, 308) || !hasDoorDeliveryKnowledge(w) || promise.kind !== 'deliver' ||
      promise.destKind !== 'building' || !promise.item || !Object.hasOwn(NUTRITION, promise.item)) return;
  let latest: Memory | undefined;
  let latestMeal = -1;
  for (const memory of helper.socialMemory ?? []) {
    const completion = memory.completion, delivery = completion?.doorDelivery, meal = delivery?.useFeedback;
    if (memory.role !== 'helper' || memory.otherId !== promise.to || memory.requestId === promise.requestId ||
        completion?.source !== 'own completion' || delivery?.buildingId !== promise.destId ||
        meal?.source !== 'recipient report' || !(meal.hungerRelief! > 0) || meal.learnedAt > w.tick ||
        w.tick - meal.ateAt > 12 * DAY || meal.ateAt <= latestMeal) continue;
    latest = memory;
    latestMeal = meal.ateAt;
  }
  if (latest) return {bonus: w.tick - latestMeal <= 4 * DAY ? 4 : 2, requestId: latest.requestId};
}

/** Called only for a paid bite from the building, after applying its nutrition. */
export function recordDoorMeal(w: World, eater: Person, a: Activity, item: ItemKind, hungerBefore: number): void {
  const store = w.byId.get(a.targetId);
  if (!hasDoorDeliveryKnowledge(w) || a.kind !== 'eat_store' ||
      store?.ent !== 'building' || eater.needs.hunger <= hungerBefore) return;
  const fits = (m: Memory) => {
    const k = m.completion, d = k?.doorDelivery;
    return m.role === 'asker' && k && d && d.buildingId === a.targetId && d.item === item &&
      w.tick - k.completedAt <= 12 * DAY && (a.data.table || a.start >= k.completedAt);
  };
  const known = eater.socialMemory?.filter(fits);
  // Two remembered deliveries of the same food to the same building give no grounds to single one out.
  if (known?.length !== 1) return;
  const m = known[0], d = m.completion!.doorDelivery!;
  if (d.useFeedback) return;

  d.useFeedback = {source: 'ate at the store', ateAt: w.tick, learnedAt: w.tick, activityId: a.id,
    hungerRelief: eater.needs.hunger - hungerBefore};
  addLog(w, eater, 'social', `Eating ${item} from the store in delivery #${m.requestId} eased my hunger. The food there is pooled.`);

  // A bystander can see a bite taken directly from the store. Eating a carried
  // portion, or experiencing hunger relief, does not give a bystander that evidence.
  const helper = w.byId.get(m.otherId);
  if (!a.data.table || helper?.ent !== 'person' || !completionContact(w, eater, helper) || !seesInside(helper, store)) return;
  const own = helper.socialMemory?.find(x => x.role === 'helper' && x.requestId === m.requestId &&
    x.otherId === eater.id)?.completion?.doorDelivery;
  if (!own || own.buildingId !== d.buildingId || own.item !== item || own.useFeedback) return;
  own.useFeedback = {source: 'saw the meal', ateAt: w.tick, learnedAt: w.tick, activityId: a.id};
  addLog(w, helper, 'social', `Saw ${eater.name} eat ${item} from the store where I left food. I couldn't tell whose portion it was.`);
}

/** Share at most one retained, first-hand meal during ordinary news with its helper. */
export function shareDoorMeal(w: World, eater: Person, helper: Person, conversationId: number): void {
  if (!hasDoorDeliveryKnowledge(w) || !conversationId ||
      !completionContact(w, eater, helper)) return;
  for (const m of eater.socialMemory ?? []) {
    const d = m.completion?.doorDelivery, meal = d?.useFeedback;
    if (m.role !== 'asker' || m.otherId !== helper.id || !d || meal?.source !== 'ate at the store' ||
        w.tick - meal.ateAt > 12 * DAY) continue;
    const own = helper.socialMemory?.find(x => x.role === 'helper' && x.otherId === eater.id &&
      x.requestId === m.requestId)?.completion?.doorDelivery;
    if (!own || own.item !== d.item || own.buildingId !== d.buildingId || own.useFeedback?.source === 'recipient report') continue;
    own.useFeedback = {...meal, source: 'recipient report', learnedAt: w.tick, conversationId};
    addLog(w, helper, 'social', `${eater.name} told me eating ${d.item} from the store where I left food eased their hunger. The food was pooled.`);
    addLog(w, eater, 'social', `Told ${helper.name} how eating from that store helped me.`);
    return;
  }
}

export function describeDoorMeal(meal: DoorMealFeedback | undefined, item: ItemKind): string {
  if (!meal) return '';
  const when = `tick ${meal.ateAt}, activity #${meal.activityId}`;
  if (meal.source === 'saw the meal') return ` Saw the recipient eat ${item} at this store at ${when}. Hunger relief unknown. The store's food was pooled.`;
  const who = meal.source === 'recipient report' ? `Recipient told me in conversation #${meal.conversationId}` : 'I remember';
  return ` ${who} that eating ${item} from this store at ${when} eased hunger. The store's food was pooled.`;
}

export function validateDoorMealFeedback(w: World, p: Person, m: Memory): void {
  const k = m.completion, meal = k?.doorDelivery?.useFeedback;
  if (meal === undefined) return;
  const positiveId = (v: unknown) => Number.isSafeInteger(v) && Number(v) > 0;
  if (!meal || !k?.doorDelivery || !Object.hasOwn(NUTRITION, k.doorDelivery.item) ||
      !['ate at the store', 'saw the meal', 'recipient report'].includes(meal.source) ||
      !positiveId(meal.activityId) || !Number.isSafeInteger(meal.ateAt) || !Number.isSafeInteger(meal.learnedAt) ||
      meal.ateAt < k.tick || meal.learnedAt < meal.ateAt || meal.learnedAt > w.tick ||
      (meal.source === 'ate at the store') !== (m.role === 'asker') || p.id === m.otherId ||
      (meal.source === 'recipient report' ? !positiveId(meal.conversationId) : meal.conversationId !== undefined || meal.ateAt !== meal.learnedAt) ||
      (meal.source === 'saw the meal' ? meal.hungerRelief !== undefined : !Number.isFinite(meal.hungerRelief) || meal.hungerRelief! <= 0 || meal.hungerRelief! > 100)) {
    throw new Error('Invalid doorstep meal feedback');
  }
}
