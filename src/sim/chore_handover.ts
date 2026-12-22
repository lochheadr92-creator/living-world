// Rules 296 (`docs/CHORE_HANDOVER.md`): hand over a chore. Ryan's queue of 20, item 8.
//
// What stood before: the daily feed and water round for a household's kept animals (livestock.ts: bringing water, hay or grain to
// the household's coop, pen or barn, and preparing grain feed there) was offered to every grown member of the household alike. The
// code calls whoever does it "a keeper", but no person was the keeper: whoever scored the round highest that hour did it. Work
// could change hands between living people only as offer and return (work_handover.ts: one unfinished plan, covered while the
// owner is laid up or leaving, handed back or reported on), and for good only across a death (succession.ts).
//
// From 296, in rich worlds:
//   ask      an elder who has been doing the round (their own occupation record: animal work on several days, the last of them
//            within two days), and who knows of housed animals of the household, may ask a younger grown housemate standing by
//            the home with them to take the round over for good. It is the work-handover talk (purpose `handover_work`, mode
//            `chore`): real contact, said aloud, answered aloud.
//   answer   the younger one says no for a reason of their own (laid up, an urgent need, has agreed to leave while the elder
//            stays, distrust or bad feeling toward the elder, already covering somebody's undertaking), or takes it on. A refusal
//            is remembered by the elder on their relation to that person, who is not asked again for seven days; another housemate
//            may be asked.
//   kept     on a yes the household records who keeps the animals, who handed the round over and when (`Household.chore`). There
//            is no return leg and no report: the record stands until the keeper dies or leaves the household. The former keeper
//            is no longer offered the round (the options are listed as set aside, with the reason), and no longer fetches water
//            ahead for the housing. The new keeper is offered the round as before, with a pull of CHORE_PULL named for the handing
//            over. A housemate who was not part of the talk does the round as before: nobody told them.
//   mercy    an animal the former keeper believes hungry or thirsty may still be fed or watered by them directly, as before. A
//            keeper the former keeper can see is hurt or feverish is covered for while that sight lasts.
//   ending   the keeper leaves the household: the record lapses at once. The keeper dies: it lapses when the former keeper
//            learns of the death (or at once when the former keeper is no longer of the household). Nothing passes by succession.
//
// One switch (`rich-no-chore-handover`). Saved: `Household.chore`, `Relation.choreAsk`. Nothing is drawn. Rules 295 and earlier,
// authored worlds and the switch thrown are exactly as they were.
import { anyBelief } from './belief_reads';
import { CRITICAL, DAY } from './constants';
import { knowsDeath } from './death_knowledge';
import { addEvent, addLog } from './events';
import { housingCapacity } from './farm_species';
import { hasWorkHandover, personalHandovers } from './handover_state';
import { deceasedById } from './historical_index';
import { householdById } from './households';
import { learn } from './knowledge';
import type { Ctx } from './optutil';
import { stageOf } from './people';
import { completionContact } from './promise_knowledge';
import { adjustRel, affinityOf, relOf, trustOf } from './relations';
import { currentRelocation } from './relocation';
import { laidUp } from './responsibilities';
import { runsRulesVersion } from './rulesversion';
import type { BuildingType, Household, NeedKey, Person, SeenEntity, World } from './types';

export const CHORE_FROM = 296;
/** the elder's own record of animal work that counts as "has been doing the round": this many jobs, the last within this many days, over at least this many days */
export const CHORE_EVIDENCE = { jobs: 6, withinDays: 2, spanDays: 2 } as const;
/** how long an elder leaves somebody who refused before asking them again */
export const CHORE_ASK_AGAIN = 7 * DAY;
/** what the handing over adds to the new keeper's pull to the round */
export const CHORE_PULL = 8;
/** how near the home both must be for the ask */
export const CHORE_HOME_REACH = 12;

export type ChoreJob = 'animals';
export type ChoreRefusal = 'laid_up' | 'urgent' | 'leaving' | 'distrust' | 'covering';
export interface ChoreRecord { job: ChoreJob; keeper: number; former: number; at: number; conversationId: number }
export interface ChoreAskMemory { at: number; why: ChoreRefusal }
export type ChoreStanding =
  | { role: 'keeper'; reason: string }
  | { role: 'former'; reason: string }
  | { role: 'cover'; reason: string };

const REFUSALS: readonly ChoreRefusal[] = ['laid_up', 'urgent', 'leaving', 'distrust', 'covering'];
const REFUSAL_WORDS: Record<ChoreRefusal, string> = {
  laid_up: 'they were laid up', urgent: 'an urgent need of their own came first', leaving: 'they had agreed to leave the household',
  distrust: 'they did not trust the request', covering: 'they were already covering another undertaking',
};
const PRESSING: readonly NeedKey[] = ['hunger', 'thirst', 'energy', 'warmth'];
export const CHORE_ASK_LINE = 'The daily round with the animals is getting heavy for me. Will you take over keeping them, feed and water, for good?';
export const CHORE_YES_LINE = 'I will. The animals are mine to keep from now on.';

let enabled = true;
export const choreHandoverOn = (): boolean => enabled;
/** Lab switch `rich-no-chore-handover` (never saved or hashed). */
export function setChoreHandover(on: boolean): void { enabled = on; }
export const hasChoreHandover = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, CHORE_FROM) && hasWorkHandover(w);

const nameOf = (w: World, id: number): string => {
  const e = w.byId.get(id);
  return e && e.ent === 'person' ? e.name : deceasedById(w, id)?.name ?? 'someone';
};

/** This person knows of housing of their household with at least one of the household's animals living in it: there is a round to keep. */
export function knowsRound(p: Person): boolean {
  return anyBelief(p, 'building', (h) => h.hh === p.hhId && !!h.btype && housingCapacity(h.btype as BuildingType) > 0 &&
    anyBelief(p, 'livestock', (b) => b.sheep?.hhId === p.hhId && b.sheep.housing === h.id));
}

/** Their own record says they have been doing the animals' round: several jobs, lately, over several days (occupation.ts, role Herder). */
export function hasKeptRound(w: World, p: Person): boolean {
  const r = p.occupation?.practice.Herder;
  const day = Math.floor(w.tick / DAY);
  return !!r && r.jobs >= CHORE_EVIDENCE.jobs && day - r.lastDay <= CHORE_EVIDENCE.withinDays && r.lastDay - r.firstDay >= CHORE_EVIDENCE.spanDays;
}

/** Why this person cannot hand the round over now ('' when they can). Read from their own age, record and knowledge, and the household's record. */
export function handOverProblem(w: World, p: Person): string {
  if (!hasChoreHandover(w)) return 'chores do not change hands in this world';
  const hh = householdById(w, p.hhId);
  if (!hh) return 'no household';
  if (stageOf(w, p) !== 'elder') return 'not yet old';
  if (hh.chore && hh.chore.keeper !== p.id) return `${nameOf(w, hh.chore.keeper)} keeps the animals`;
  if (!hasKeptRound(w, p)) return 'has not been doing the round lately';
  if (!knowsRound(p)) return 'knows of no housed animals of the household';
  return '';
}

function nearHome(w: World, hh: Household, x: number, y: number): boolean {
  const home = w.byId.get(hh.homeId);
  return !!home && home.ent === 'building' && Math.hypot(x - home.x, y - home.y) <= CHORE_HOME_REACH;
}
const grownYounger = (w: World, a: Person, b: Person): boolean => {
  const st = stageOf(w, b);
  return b.alive && b.id !== a.id && b.hhId === a.hhId && (st === 'adult' || st === 'youth');
};
const lately = (w: World, a: Person, b: Person): boolean => {
  const m = a.relations[b.id]?.choreAsk;
  return !!m && w.tick - m.at < CHORE_ASK_AGAIN;
};

/** The elder is by the home and may raise the ask (options_social.ts). */
export function choreToHandOver(ctx: Ctx): boolean {
  const { world: w, p } = ctx;
  if (!hasChoreHandover(w) || ctx.criticals.length || ctx.dangers.length || !ctx.hh) return false;
  return !handOverProblem(w, p) && nearHome(w, ctx.hh, p.x, p.y);
}

/** A housemate the elder may ask, from what the elder sees and remembers: grown, younger, by the home, not plainly hurt or feverish, not lately refused. */
export function choreCandidate(ctx: Ctx, q: Person, s: SeenEntity): boolean {
  const { world: w, p } = ctx;
  if (!ctx.hh || s.child || s.hurt || s.feverish || !grownYounger(w, p, q) || lately(w, p, q)) return false;
  return (p.cooldowns['handover:' + q.id] ?? 0) <= w.tick && nearHome(w, ctx.hh, s.x, s.y);
}

/** The ask, said in contact (work_handover.ts proposeHandover, mode `chore`). Null when it could not be said. */
export function proposeChore(w: World, a: Person, b: Person): string | null {
  if (!hasChoreHandover(w) || !completionContact(w, a, b)) return null;
  a.cooldowns['handover:' + b.id] = w.tick + 400;
  if (handOverProblem(w, a) || !grownYounger(w, a, b) || lately(w, a, b)) return null;
  const line = `${a.name} asked ${b.name} to take over keeping the animals.`;
  addLog(w, a, 'social', line);
  addLog(w, b, 'social', line);
  addEvent(w, 'social', line, [a.id, b.id], a.x, a.y);
  return CHORE_ASK_LINE;
}

/** The younger one's own reason to say no, or null. */
export function choreRefusal(w: World, a: Person, b: Person): { why: ChoreRefusal; text: string } | null {
  if (laidUp(w, b)) return { why: 'laid_up', text: 'I am laid up myself' };
  if (PRESSING.some((k) => b.needs[k] < CRITICAL[k])) return { why: 'urgent', text: 'my urgent needs come first' };
  const r = currentRelocation(householdById(w, b.hhId));
  if (r && (r.phase === 'asking' || r.phase === 'packing') && r.members.some((m) => m.id === b.id && m.response === 'accepted') &&
      r.members.some((m) => m.id === a.id && (m.response === 'refused' || m.response === 'stays')))
    return { why: 'leaving', text: 'I have agreed to leave, and you are staying' };
  if (trustOf(b, a.id) < -20) return { why: 'distrust', text: 'I do not trust this request' };
  if (affinityOf(b, a.id) < -20) return { why: 'distrust', text: 'there is bad feeling between us' };
  const cover = personalHandovers(b).find((h) => h.to === b.id && h.state === 'accepted');
  if (cover) return { why: 'covering', text: `I am already covering the undertaking ${nameOf(w, cover.from)} left with me` };
  return null;
}

/** The answer, said in contact (work_handover.ts answerHandover, mode `chore`). Null when nothing could be answered. */
export function answerChore(w: World, a: Person, b: Person, conversationId: number): string | null {
  if (!hasChoreHandover(w) || !completionContact(w, a, b)) return null;
  const hh = householdById(w, a.hhId);
  if (!hh || handOverProblem(w, a) || !grownYounger(w, a, b)) return null;
  const no = choreRefusal(w, a, b);
  if (no) {
    relOf(a, b.id).choreAsk = { at: w.tick, why: no.why };
    const line = `${b.name} would not take on keeping the animals from ${a.name}: ${no.text}.`;
    addLog(w, a, 'social', line);
    addLog(w, b, 'social', line);
    addEvent(w, 'social', line, [a.id, b.id], b.x, b.y);
    return `I cannot take it on: ${no.text}.`;
  }
  hh.chore = { job: 'animals', keeper: b.id, former: a.id, at: w.tick, conversationId };
  // the elder says where the animals are housed: a housemate who has not seen the housing learns of it as told, with the age of the sight
  for (const h of Object.values(a.beliefs)) {
    if (h.kind !== 'building' || h.hh !== a.hhId || !h.btype || !housingCapacity(h.btype as BuildingType) || b.beliefs[h.id]) continue;
    learn(b, { id: h.id, kind: 'building', btype: h.btype, x: h.x, y: h.y, amount: 0, max: 0, seen: h.seen, src: 'told', from: a.id, learned: w.tick, origin: h.origin ?? a.id, hops: (h.hops ?? 0) + 1, hh: h.hh, cond: h.cond });
  }
  adjustRel(a, b.id, w.tick, { aff: 2, trust: 3, note: `${b.name} took the animals on for me` });
  adjustRel(b, a.id, w.tick, { aff: 1, trust: 1, note: `${a.name} handed me the keeping of the animals` });
  const line = `${b.name} took over keeping the animals from ${a.name}.`;
  addLog(w, a, 'social', line);
  addLog(w, b, 'social', line);
  addEvent(w, 'social', line, [a.id, b.id], b.x, b.y);
  return CHORE_YES_LINE;
}

/**
 * How this person stands to the household's round (livestock.ts): the keeper, the former keeper who leaves it alone, the former
 * keeper covering for a keeper they can see is unwell, or null (no record, or somebody who was not part of the talk).
 */
export function choreStanding(ctx: Ctx): ChoreStanding | null {
  const { world: w, p } = ctx;
  const rec = ctx.hh?.chore;
  if (!rec || !hasChoreHandover(w)) return null;
  if (rec.keeper === p.id) return { role: 'keeper', reason: `the animals are mine to keep since ${nameOf(w, rec.former)} handed them to me` };
  if (rec.former !== p.id || knowsDeath(p, rec.keeper)) return null;
  const keeper = nameOf(w, rec.keeper);
  const sight = ctx.seenPersons.find((s) => s.id === rec.keeper);
  if (sight && (sight.hurt || sight.feverish)) return { role: 'cover', reason: `${keeper} keeps the animals but looks unwell; I am covering the round` };
  return { role: 'former', reason: `${keeper} keeps the animals now; I handed the round to them` };
}

/** Once a tick: a record whose keeper has left the household, or whose keeper's death the former keeper has learned of, lapses. */
export function reviewChores(w: World): void {
  if (!hasChoreHandover(w)) return;
  for (const hh of w.households) {
    const rec = hh.chore;
    if (!rec) continue;
    const k = w.byId.get(rec.keeper);
    const f = w.byId.get(rec.former);
    const former = f && f.ent === 'person' && f.alive && f.hhId === hh.id ? f : null;
    let why = '';
    if (!k || k.ent !== 'person' || !k.alive) { if (!former || knowsDeath(former, rec.keeper)) why = `${nameOf(w, rec.keeper)} died`; }
    else if (k.hhId !== hh.id) why = `${k.name} left the household`;
    if (!why) continue;
    delete hh.chore;
    const line = `Keeping the animals of the ${hh.name} household is nobody's in particular again: ${why}.`;
    if (former) addLog(w, former, 'social', line);
    addEvent(w, 'social', line, former ? [former.id] : [], former?.x ?? 0, former?.y ?? 0);
  }
}

/** The inspector's lines for this person: the record as it concerns them, and refusals they remember. Read from saved state alone, whatever the switch. */
export function choreLines(w: World, p: Person): string[] {
  const out: string[] = [];
  const rec = householdById(w, p.hhId)?.chore;
  if (rec) {
    if (rec.keeper === p.id) out.push(`Keeps the household's animals (the daily feed and water round) since tick ${rec.at}: ${nameOf(w, rec.former)} handed it over for good.`);
    else if (rec.former === p.id) out.push(`Handed the keeping of the household's animals to ${nameOf(w, rec.keeper)} at tick ${rec.at}, for good, and leaves the daily feed and water round to them.`);
    else out.push(`${nameOf(w, rec.keeper)} keeps the household's animals since tick ${rec.at}, handed over by ${nameOf(w, rec.former)}. Nobody has told ${p.name}, who does the round as before.`);
  }
  for (const [id, r] of Object.entries(p.relations)) {
    const m = r.choreAsk;
    if (m) out.push(`Asked ${nameOf(w, Number(id))} to take over keeping the animals at tick ${m.at}; they would not: ${REFUSAL_WORDS[m.why]}. Not to be asked again before tick ${m.at + CHORE_ASK_AGAIN}.`);
  }
  return out;
}

export function validateChoreHandover(w: World): void {
  const eligible = w.settings.dynamics === 'rich' && runsRulesVersion(w, CHORE_FROM);
  const id = (n: unknown): boolean => Number.isSafeInteger(n) && (n as number) > 0;
  const tick = (n: unknown): boolean => Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= w.tick;
  let people: Set<number> | undefined;
  const known = (n: number): boolean => (people ??= new Set(w.persons.map((q) => q.id))).has(n) || !!deceasedById(w, n);
  for (const hh of w.households) {
    const c = hh.chore;
    if (c === undefined) continue;
    if (!eligible || !c || c.job !== 'animals' || !id(c.keeper) || !id(c.former) || c.keeper === c.former || !tick(c.at) || !id(c.conversationId) ||
        Object.keys(c).length !== 5 || !known(c.keeper) || !known(c.former)) throw Error('Invalid chore record');
  }
  for (const p of w.persons) for (const [other, r] of Object.entries(p.relations)) {
    const m = r.choreAsk;
    if (m === undefined) continue;
    if (!eligible || !m || !tick(m.at) || !REFUSALS.includes(m.why) || Object.keys(m).length !== 2 || Number(other) === p.id || !known(Number(other))) throw Error('Invalid chore ask memory');
  }
  if (!eligible && (w.conversations.some((c) => c.data.handoverMode === 'chore') ||
      w.persons.some((p) => [p.activity, p.suspended].some((a) => (a?.data.conv as { handoverMode?: string } | undefined)?.handoverMode === 'chore')))) throw Error('Unsupported chore handover');
}
