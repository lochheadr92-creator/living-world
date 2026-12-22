// Rules 313 (`docs/MAKE_UP.md`): make up a closed kindness, a late tool, or a failed mend. Ryan's queue of 20, item 12.
//
// What stood before: a thank-you can be brought from day 2 and the note stops counting at day 7, but the note itself stays
// (kindness.ts). A lender remembers a tool brought back late for seven days and refuses the next loan and the next mend over
// that debt (loan_history.ts poorBorrower). A failed mend is remembered only by the owner, who stays away (mending.ts).
// Nobody comes back with a portion once the week has closed, once the tool was late, or once the mend did not hold.
//
// From 313, in rich worlds, one offer and one answer:
//   offer    the person who still owes, who can see the other and has one spare portion of food, may bring it.
//            A kindness still inside its thank-you week is the ordinary thank-you, not this. A refused mend writes nothing
//            owed. A failed mend is not brought back to the same day it was returned.
//   answer   the other person takes it, or turns it away. They turn it away when they hold a grievance against the giver,
//            when the tool they lent is still out past its day, or when they have no room. Otherwise they take the one
//            portion. Taking it closes that one record. Turning it away moves nothing and they are not offered it again that day.
//
// The portion moves by the ordinary transfer. Nothing is drawn. One switch (`rich-no-make-up`).
//
// Capability: the owed person can bring one spare portion, and the other can take it or turn it away.
// Strengthened: the closed kindness, the late-tool refusal, and staying away after a failed mend. Taking the portion lifts that one block.
// Chain: the record is already there; the offer names it; in contact the portion moves or it does not; the next refusal reads the record that remains.
// Left as they were: a thank-you still inside the week, a mend that was refused, a failed mend on the day it comes back, rules 312 and earlier, authored worlds, and the switch thrown.
import { relationsOf } from './relation_list';
import { DAY } from './constants';
import { transfer } from './economy';
import { addEvent, addLog } from './events';
import { closedKindness } from './kindness';
import { poorBorrower } from './loan_history';
import { carryCap, itemsToText } from './people';
import { completionContact } from './promise_knowledge';
import { relOf } from './relations';
import { runsRulesVersion } from './rulesversion';
import type { ItemKind, Person, World } from './types';

export const MAKE_UP_FROM = 313;
/** how long a turned-away portion stays unoffered */
const ASIDE = DAY;

let enabled = true;
export const makeUpOn = (): boolean => enabled;
/** Lab switch `rich-no-make-up` (never saved or hashed). */
export function setMakeUp(on: boolean): void { enabled = on; }
export const hasMakeUp = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, MAKE_UP_FROM);

export type MakeUpKind = 'kindness' | 'loan' | 'mend';
export interface MakeUpDue {
  kind: MakeUpKind;
  otherId: number;
  at: number;
  because: string;
}

const nameOf = (w: World, id: number): string => {
  const e = w.byId.get(id);
  return e && e.ent === 'person' ? e.name : 'someone';
};

/** A failed mend, remembered by the mender. A refusal is not a debt of theirs. */
export function noteFailedMend(w: World, mender: Person, owner: Person): void {
  if (!hasMakeUp(w) || mender.id === owner.id) return;
  relOf(mender, owner.id).failedMend = { at: w.tick };
}

/** The tool this lender still has out with this borrower, past the day it was due. */
export function toolStillOut(w: World, lender: Person, borrower: Person): boolean {
  return w.tools.some((t) => t.loan?.lender === lender.id && t.loan.borrower === borrower.id && w.tick > t.loan.due);
}

/**
 * The one debt this person would bring a portion for, if any. A closed kindness first, then a tool the lender still
 * remembers as late, then a failed mend a day old. Nothing is read that the person does not already carry or that the
 * other person does not already remember about them.
 */
export function makeUpDue(w: World, p: Person): MakeUpDue | undefined {
  if (!hasMakeUp(w) || !p.alive) return;
  const kindness = closedKindness(w, p);
  if (kindness) {
    const helper = w.byId.get(kindness.helper);
    if (helper && helper.ent === 'person' && helper.alive) {
      return { kind: 'kindness', otherId: helper.id, at: kindness.at, because: 'the week to thank them has passed' };
    }
  }
  let loan: MakeUpDue | undefined;
  for (const q of w.persons) {
    if (!q.alive || q.id === p.id) continue;
    const late = q.relations[p.id]?.lateTool;
    if (!late || w.tick - late.at >= 7 * DAY || !poorBorrower(w, q, p)) continue;
    if (!loan || late.at < loan.at || (late.at === loan.at && q.id < loan.otherId)) {
      loan = { kind: 'loan', otherId: q.id, at: late.at, because: 'I brought their tool back late' };
    }
  }
  if (loan) return loan;
  let mend: MakeUpDue | undefined;
  if (!relationsOf(p).some((r) => r.failedMend)) return;
  for (const [id, r] of Object.entries(p.relations)) {
    const note = r.failedMend;
    if (!note || w.tick - note.at < DAY) continue;
    const ownerId = Number(id);
    const owner = w.byId.get(ownerId);
    if (!owner || owner.ent !== 'person' || !owner.alive) continue;
    const memory = owner.relations[p.id]?.mend;
    if (!memory || memory.outcome !== 'failed' || memory.madeUp !== undefined) continue;
    if (!mend || note.at < mend.at || (note.at === mend.at && ownerId < mend.otherId)) {
      mend = { kind: 'mend', otherId: ownerId, at: note.at, because: 'my mend did not hold' };
    }
  }
  return mend;
}

const causeOf = (kind: MakeUpKind): string =>
  kind === 'kindness' ? 'a kindness the week had closed on' : kind === 'loan' ? 'a tool brought back late' : 'a mend that did not hold';

export function makeUpAskLine(_w: World, _giver: Person, _receiver: Person, kind: MakeUpKind): string {
  const cause = kind === 'kindness' ? 'the thanks I never brought' : kind === 'loan' ? 'bringing your tool back late' : 'the mend that did not hold';
  return `Will you take a portion, for ${cause}?`;
}

const stillOwed = (w: World, giver: Person, receiver: Person, kind: MakeUpKind, at: number): boolean => {
  if (kind === 'kindness') return giver.kindness?.helper === receiver.id && giver.kindness.at === at && closedKindness(w, giver)?.at === at;
  if (kind === 'loan') {
    const late = receiver.relations[giver.id]?.lateTool;
    return !!late && late.at === at && w.tick - late.at < 7 * DAY && poorBorrower(w, receiver, giver);
  }
  const note = giver.relations[receiver.id]?.failedMend;
  const memory = receiver.relations[giver.id]?.mend;
  return !!note && note.at === at && w.tick - note.at >= DAY && memory?.outcome === 'failed' && memory.madeUp === undefined;
};

const settle = (w: World, giver: Person, receiver: Person, kind: MakeUpKind): void => {
  if (kind === 'kindness') delete giver.kindness;
  else if (kind === 'loan') delete receiver.relations[giver.id]?.lateTool;
  else {
    const memory = receiver.relations[giver.id]?.mend;
    if (memory?.outcome === 'failed') memory.madeUp = w.tick;
    delete giver.relations[receiver.id]?.failedMend;
  }
};

/**
 * The other person's answer, in contact. Null when the talk cannot settle anything: the rule is off, or they are not
 * in contact. No shared draw. One spare portion moves only when they take it.
 */
export function answerMakeUp(w: World, giver: Person, receiver: Person, kind: MakeUpKind, at: number, item: ItemKind | undefined): string | null {
  if (!hasMakeUp(w) || !completionContact(w, giver, receiver)) return null;
  const aside = (): void => { giver.cooldowns['makeUp' + receiver.id] = w.tick + ASIDE; };
  if (!stillOwed(w, giver, receiver, kind, at)) {
    const line = 'There is nothing to make up.';
    addLog(w, giver, 'social', line);
    addLog(w, receiver, 'social', line);
    return line;
  }
  if (kind === 'loan' && toolStillOut(w, receiver, giver)) {
    aside();
    const line = `${receiver.name} turned the portion away: the tool is still out.`;
    addLog(w, giver, 'social', line);
    addLog(w, receiver, 'social', line);
    addEvent(w, 'social', line, [giver.id, receiver.id], giver.x, giver.y);
    return 'Not while my tool is still out.';
  }
  if (receiver.relations[giver.id]?.grievance) {
    aside();
    const line = `${receiver.name} turned away the portion ${giver.name} brought. The matter stands.`;
    addLog(w, giver, 'social', line);
    addLog(w, receiver, 'social', line);
    addEvent(w, 'social', line, [giver.id, receiver.id], giver.x, giver.y);
    return 'Not this. That still stands.';
  }
  const spare = !!item && (giver.inv[item] ?? 0) >= 1;
  const moved = spare ? transfer(w, giver.inv, receiver.inv, carryCap(w, receiver), item!, 1, 'person:' + giver.id, 'person:' + receiver.id, 'made up') : 0;
  if (moved < 1) {
    if (spare) aside();
    const line = spare ? `${receiver.name} had no room for the portion. Nothing was settled.` : `${giver.name} no longer had the portion to spare.`;
    addLog(w, giver, 'social', line);
    addLog(w, receiver, 'social', line);
    addEvent(w, 'social', line, [giver.id, receiver.id], giver.x, giver.y);
    return spare ? 'I cannot carry it.' : 'There is nothing to make up.';
  }
  settle(w, giver, receiver, kind);
  const food = itemsToText({ [item!]: 1 });
  const line = `${giver.name} brought ${receiver.name} ${food}, to make up for ${causeOf(kind)}.`;
  addLog(w, giver, 'social', line);
  addLog(w, receiver, 'social', line);
  addEvent(w, 'social', line, [giver.id, receiver.id], giver.x, giver.y);
  return 'I will take it.';
}

/** Inspector lines for a debt this person can still make up. */
export function makeUpLines(w: World, p: Person): string[] {
  if (!hasMakeUp(w)) return [];
  const lines: string[] = [];
  const kindness = closedKindness(w, p);
  if (kindness && w.byId.get(kindness.helper)?.ent === 'person') {
    lines.push(`I still owe ${nameOf(w, kindness.helper)} for their help. The week to thank them has passed.`);
  }
  for (const q of w.persons) {
    const late = q.relations[p.id]?.lateTool;
    if (q.alive && late && w.tick - late.at < 7 * DAY && poorBorrower(w, q, p)) {
      lines.push(`${q.name} still remembers that I brought a ${late.kind} back late.`);
    }
  }
  for (const [id, r] of Object.entries(p.relations)) {
    if (!r.failedMend) continue;
    const owner = w.byId.get(Number(id));
    if (owner?.ent === 'person') lines.push(`My mend for ${owner.name} did not hold, and I have not made it up.`);
  }
  return lines;
}

export function validateMakeUp(w: World): void {
  const eligible = w.settings.dynamics === 'rich' && runsRulesVersion(w, MAKE_UP_FROM);
  const kinds = ['kindness', 'loan', 'mend'];
  const marked = (data?: { makeUp?: unknown; makeUpAt?: unknown }): boolean => !!data && data.makeUp !== undefined;
  const bad = (data?: { makeUp?: unknown; makeUpAt?: unknown }): boolean =>
    !data || !kinds.includes(String(data.makeUp)) || !Number.isSafeInteger(data.makeUpAt) || (data.makeUpAt as number) < 0 || (data.makeUpAt as number) > w.tick;
  const convs = w.conversations.some((c) => marked(c.data));
  const acts = w.persons.some((p) => [p.activity, p.suspended].some((a) => marked(a?.data.conv as { makeUp?: unknown } | undefined)));
  if (!eligible && (convs || acts || w.persons.some((p) => Object.values(p.relations).some((r) => r.failedMend)))) throw Error('Unsupported make up');
  if (!eligible) return;
  for (const c of w.conversations) if (marked(c.data) && bad(c.data)) throw Error('Invalid make up');
  for (const p of w.persons) for (const a of [p.activity, p.suspended]) {
    const data = a?.data.conv as { makeUp?: unknown; makeUpAt?: unknown } | undefined;
    if (marked(data) && bad(data)) throw Error('Invalid make up');
  }
  for (const p of w.persons) for (const r of Object.values(p.relations)) {
    const note = r.failedMend;
    if (note !== undefined && (!note || Object.keys(note).length !== 1 || !Number.isSafeInteger(note.at) || note.at < 0 || note.at > w.tick)) throw Error('Invalid failed mend');
  }
}
