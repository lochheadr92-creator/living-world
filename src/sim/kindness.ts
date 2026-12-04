import { DAY } from './constants';
import { addEvent, addLog } from './events';
import { runsRulesVersion } from './rulesversion';
import type { Person, World } from './types';

export interface Kindness {
  helper: number;
  household: number;
  at: number;
  /** 'mend' from rules 294 (mending.ts): a mend that held, done with the mender's own material */
  reason: 'grief visit' | 'fetch home' | 'mend';
}

let enabled = true;
export const kindnessOn = () => enabled;
export function setKindness(on: boolean): void { enabled = on; }
const active = (w: World) => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, 285);
const lasts = 7 * DAY;

export function rememberKindness(w: World, recipient: Person, helper: Person, reason: Kindness['reason']): void {
  if (!active(w) || !recipient.hhId || !helper.hhId || recipient.hhId === helper.hhId) return;
  // A person keeps one outstanding thank-you. Repeated visits do not reset the wait.
  if (recipient.kindness?.household === recipient.hhId && w.tick - recipient.kindness.at < lasts) return;
  recipient.kindness = { helper: helper.id, household: recipient.hhId, at: w.tick, reason };
  addLog(w, recipient, 'social', 'I want to thank ' + helper.name + (reason === 'grief visit' ? ' for sitting with me after my loss.' : reason === 'mend' ? ' for the mend done with their own material.' : ' for helping bring family home.'));
}

export function dueKindness(w: World, p: Person): Kindness | undefined {
  const note = p.kindness;
  if (!note || !active(w) || note.household !== p.hhId) return;
  const age = w.tick - note.at;
  return age >= 2 * DAY && age < lasts ? note : undefined;
}

/** The week for a thank-you has passed and the portion was never brought. The note stays until something else closes it. */
export function closedKindness(w: World, p: Person): Kindness | undefined {
  const note = p.kindness;
  if (!note || !active(w) || note.household !== p.hhId) return;
  return w.tick - note.at >= lasts ? note : undefined;
}

export function finishKindness(w: World, giver: Person, helper: Person, at: number, food: string, loan = false): void {
  const note = dueKindness(w, giver);
  if (!note || note.at !== at || note.helper !== helper.id) return;
  const cause = note.reason === 'grief visit' ? 'sitting with the grieving' : note.reason === 'mend' ? 'a mend done with their own material' : 'helping bring family home after dark';
  const line = giver.name + (loan ? ' lent ' : ' brought ') + helper.name + ' ' + food + ' to thank them for ' + cause + '.';
  addEvent(w, 'social', line, [giver.id, helper.id], giver.x, giver.y);
  addLog(w, giver, 'social', line);
  addLog(w, helper, 'social', line);
  delete giver.kindness;
}

export function validateKindness(w: World): void {
  for (const p of w.persons) {
    const k = p.kindness;
    if (k === undefined) continue;
    if (!k || w.settings.dynamics !== 'rich' || !runsRulesVersion(w, 285) ||
        !Number.isSafeInteger(k.helper) || k.helper <= 0 || k.helper === p.id ||
        !Number.isSafeInteger(k.household) || k.household <= 0 ||
        !Number.isSafeInteger(k.at) || k.at < 0 || k.at > w.tick ||
        !(['grief visit', 'fetch home'].includes(k.reason) || (k.reason === 'mend' && runsRulesVersion(w, 294)))) throw Error('Invalid remembered kindness');
  }
}
