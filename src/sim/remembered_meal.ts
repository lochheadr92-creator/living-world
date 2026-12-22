import { CRITICAL, DAY, DRIVE_BANDS } from './constants';
import { RULES_353_FROM, runsRulesVersion } from './rulesversion';
import type { Conversation, Person, World } from './types';
import { sees } from './wellbeing';
import { hasMemories, type Memory } from './rules_328';

let enabled = true;
export const rememberedMealOn = () => enabled;
export function setRememberedMeal(on: boolean): void { enabled = on; }
const supported = (w: World) => w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_353_FROM);
export const hasRememberedMeal = (w: World) => enabled && supported(w) && hasMemories(w);

export interface MealTalk {
  meal: number;
  asked: number;
  reply?: 'recognised' | 'uncertain';
}

const sameMeal = (m: Memory, other: number) =>
  m.cause === 'shared_meal' && m.who === other && m.w > 0;

function ready(w: World, p: Person, q: Person): boolean {
  const r = p.relations[q.id];
  if (!r || r.avoidUntil > w.tick || r.grievance || r.affinity < 0 || q.pose === 'sleep'
      || !sees(w, p, q, 3)) return false;
  return !(Object.keys(CRITICAL) as (keyof typeof CRITICAL)[]).some(k => p.needs[k] < CRITICAL[k]);
}

/** An ordinary chat has already begun. Only the speaker's own memory can suggest a topic. */
export function recallMeal(w: World, c: Conversation, p: Person, q: Person): string | undefined {
  if (!hasRememberedMeal(w) || c.purpose !== 'chat' || c.a !== p.id || c.b !== q.id || c.mealTalk || c.data.kidTopic || c.data.sour
      || p.needs.social >= DRIVE_BANDS.social[0] || !ready(w, p, q)) return;
  let chosen: Memory | undefined;
  for (const m of p.memories ?? []) {
    if (!sameMeal(m, q.id) || m.at > w.tick - DAY) continue;
    if (m.discussed !== undefined && (m.discussed >= m.at || w.tick - m.discussed < DAY)) continue;
    if (!chosen || m.at > chosen.at) chosen = m;
  }
  if (!chosen) return;
  // Having spoken is real even if the answer never comes.
  chosen.discussed = w.tick;
  c.mealTalk = { meal: chosen.at, asked: w.tick };
  return 'I still remember that meal I shared with you. Do you?';
}

/** The other diner must recognise the same experience independently. */
export function answerMeal(w: World, c: Conversation, p: Person, q: Person): string | undefined {
  const talk = c.mealTalk;
  if (!talk || !hasRememberedMeal(w) || c.b !== p.id || c.a !== q.id || talk.reply || c.data.sour || !ready(w, p, q)) return;
  const memory = p.memories?.find(m => sameMeal(m, q.id) && m.at === talk.meal);
  if (!memory || memory.discussed !== undefined && memory.discussed >= memory.at) {
    talk.reply = 'uncertain';
    return 'I can’t quite place that meal.';
  }
  memory.discussed = w.tick;
  talk.reply = 'recognised';
  return 'I do. It was good sitting down with you.';
}

/** A single company thought, within the normal chat admission limits. */
export function enjoyedMemory(w: World, c: Conversation, p: Person, q: Person): boolean {
  return c.mealTalk?.reply === 'recognised' && hasRememberedMeal(w) && ready(w, p, q)
    && !!p.memories?.some(m => sameMeal(m, q.id) && m.at === c.mealTalk!.meal
      && m.discussed !== undefined && m.discussed >= c.mealTalk!.asked);
}

export function finishMealTalk(w: World, c: Conversation, a: Person | null, b: Person | null, interrupted: boolean): void {
  const talk = c.mealTalk;
  if (!talk || !hasRememberedMeal(w)) return;
  const result = interrupted ? 'interrupted' : c.data.sour ? 'sour' : talk.reply ?? 'unanswered';
  const detail = result === 'recognised' ? 'Both remembered eating together.'
    : result === 'uncertain' ? 'The listener could not place the meal.'
    : result === 'unanswered' ? 'The question about a past meal went unanswered.'
    : result === 'sour' ? 'Talking about a past meal ended sourly.' : 'The conversation about a meal was cut short.';
  for (const p of [a, b]) {
    const last = p?.lastInteraction;
    if (last && last.tick === w.tick) last.detail = (last.detail ? last.detail + ' ' : '') + detail;
  }
  w.hooks?.onMealTalk?.(c, result, a, b);
}

export function validateMealTalk(w: World): void {
  const time = (t: number) => Number.isSafeInteger(t) && t >= 0 && t <= w.tick;
  for (const p of w.persons) for (const m of p.memories ?? []) {
    if (m.discussed !== undefined && (!supported(w) || !time(m.discussed) || m.cause !== 'shared_meal'
        || !m.who || m.who === p.id || m.w <= 0)) throw new Error('Invalid shared meal recollection');
  }
  for (const c of w.conversations) {
    const t = c.mealTalk;
    if (t === undefined) continue;
    if (!supported(w) || !t || c.purpose !== 'chat' || c.data.kidTopic || !time(t.meal) || !time(t.asked)
        || t.asked < c.start || t.asked - t.meal < DAY || c.phase < 2
        || t.reply !== undefined && (c.phase < 3 || !['recognised', 'uncertain'].includes(t.reply)))
      throw new Error('Invalid conversation about a meal');
    // A memory may have been evicted. A surviving account must agree with the spoken question.
    const speaker = w.persons.find(p => p.id === c.a);
    const account = speaker?.memories?.find(m => sameMeal(m, c.b) && m.at === t.meal);
    if (account && account.discussed !== t.asked) throw new Error('Invalid conversation about a meal');
  }
}
