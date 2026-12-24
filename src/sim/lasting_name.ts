// Rules 366 (work list item 12; G204, G205, G206): a small part of a name lasts after the story itself has faded.
// A story fades to nothing in 12 days (reputation.ts). From 366 each hearer also keeps, per person they heard of, which kinds of
// deed they have held about them and a small lasting score. The score never passes +-0.25 on the -1..1 scale of reputationOf, so
// it tips a close choice and no more. The person card reads the same record to say how others see somebody.
// What lasts is what the hearer saw, or heard of more than once: a single second-hand story fades whole, as it did before. The
// dates of recent deeds are kept so that a story told again is known for the same story. Amends clear the name they were for.
// A mend that holds also earns a story (good work). One switch (`rich-no-lasting-name`).
import { DAY } from './constants';
import { runsRulesVersion } from './rulesversion';
import type { GrievanceCause, Person, Rumour, RumourKind, World } from './types';

export interface LastingName {
  score: number;
  /** deeds of each kind that last */
  said: Partial<Record<RumourKind, number>>;
  /** when the deeds still being told of happened, whether they last or not */
  deeds: Partial<Record<RumourKind, number[]>>;
}
/** the most people one hearer keeps a lasting view of */
export const LASTING_MAX = 24;
export const LASTING_CAP = 0.25;
const STEP = 0.15;
/** a story is told, and counts, for this long (reputation.ts RUMOUR_LIFE) */
const TOLD_FOR = 12 * DAY;
/** the same kind of deed within half a day is the same deed (reputation.ts sameStory), so a kind holds at most this many dates */
const SAME_DEED = DAY / 2;
const DEEDS_MAX = TOLD_FOR / SAME_DEED + 1;
const KINDS: RumourKind[] = ['generous', 'brave', 'reliable', 'quarrelsome', 'unreliable', 'thief'];

let enabled = true;
export const lastingNameOn = (): boolean => enabled;
export function setLastingName(on: boolean): void { enabled = on; }
export const hasLastingName = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, 366);

const times = (n: LastingName): number => KINDS.reduce((s, k) => s + (n.said[k] ?? 0), 0);

/** Dates too old to be told of again are dropped, and so is a name with nothing left in it. */
function prune(w: World, all: Record<number, LastingName>): void {
  for (const id of Object.keys(all).map(Number)) {
    const n = all[id];
    for (const k of KINDS) {
      const kept = n.deeds[k]?.filter((t) => w.tick - t < TOLD_FOR);
      if (kept?.length) n.deeds[k] = kept; else delete n.deeds[k];
    }
    if (!Object.keys(n.said).length && !Object.keys(n.deeds).length) delete all[id];
  }
}

/** Called once for each story newly kept, and again when a deed known by hearsay is seen after all. `credit` is how the kind moves an opinion. */
export function noteLasting(w: World, p: Person, r: Rumour, credit: number): void {
  if (!hasLastingName(w) || r.kind === 'news' || r.about === p.id) return;
  const all = (p.lasting ??= {});
  prune(w, all);
  const n = (all[r.about] ??= { score: 0, said: {}, deeds: {} });
  const deeds = (n.deeds[r.kind] ??= []), before = n.said[r.kind], saw = r.hops === 0;
  if (!deeds.some((t) => Math.abs(t - r.tick) < SAME_DEED)) deeds.push(r.tick);
  else if (!saw || before !== undefined) return; // told again: the same story, already counted
  // one second-hand story leaves nothing: it takes a second deed, or having seen it
  if (saw || before !== undefined || deeds.length > 1) {
    n.said[r.kind] = Math.min(99, before === undefined ? deeds.length : before + 1);
    // a deed that already moved this hearer's regard is not counted a second time (rules 13)
    if (!r.relationshipApplied) n.score = Math.round(Math.max(-LASTING_CAP, Math.min(LASTING_CAP, n.score + credit * r.weight * STEP)) * 1000) / 1000;
  }
  const ids = Object.keys(all).map(Number);
  if (ids.length <= LASTING_MAX) return;
  // the one heard of least goes, never the one just added
  const drop = ids.filter((id) => id !== r.about).sort((a, b) => times(all[a]) - times(all[b]) || Math.abs(all[a].score) - Math.abs(all[b].score) || a - b)[0];
  delete all[drop];
}

/** what kind of bad name each cause of soreness goes with */
const NAME_FOR: Record<GrievanceCause, RumourKind> = { harm: 'thief', broken_promise: 'unreliable', competition: 'quarrelsome', scarcity: 'quarrelsome', refusal: 'quarrelsome' };

/** `aboutId` has made amends to `p` for `cause`, and `p` accepted: the bad name that went with it is dropped. Good ones stay. */
export function amendName(w: World, p: Person, aboutId: number, cause: GrievanceCause): void {
  const n = hasLastingName(w) ? p.lasting?.[aboutId] : undefined;
  if (!n) return;
  delete n.said[NAME_FOR[cause]];
  delete n.deeds[NAME_FOR[cause]];
  if (!n.said.quarrelsome && !n.said.unreliable && !n.said.thief) n.score = Math.max(0, n.score);
}

export const lastingScore = (w: World, p: Person, aboutId: number): number => (hasLastingName(w) ? p.lasting?.[aboutId]?.score ?? 0 : 0);

const WORDS: Partial<Record<RumourKind, string>> = { generous: 'generous', brave: 'brave', reliable: 'reliable', quarrelsome: 'quarrelsome', unreliable: 'not to be counted on', thief: 'someone who takes what is not theirs' };
/** the person card's lines */
export const describeRegard = (w: World, id: number): { text: string; good: boolean }[] =>
  regardedAs(w, id).map((x) => ({ text: `${x.people} ${x.people === 1 ? 'person knows' : 'people know'} of them as ${WORDS[x.kind]}`, good: x.kind === 'generous' || x.kind === 'brave' || x.kind === 'reliable' }));

/** For the person card: how many living people hold each kind of name for this person, as something that lasts or as a story still going round. Read only. */
export function regardedAs(w: World, id: number): { kind: RumourKind; people: number }[] {
  if (!hasLastingName(w)) return [];
  const holds = (n: LastingName | undefined, kind: RumourKind): boolean => !!n && (!!n.said[kind] || !!n.deeds[kind]?.some((t) => w.tick - t < TOLD_FOR));
  return KINDS.map((kind) => ({ kind, people: w.persons.filter((q) => q.alive && q.id !== id && holds(q.lasting?.[id], kind)).length }))
    .filter((x) => x.people > 0)
    .sort((a, b) => b.people - a.people);
}

export function validateLastingName(w: World): void {
  for (const p of w.persons) {
    if (p.lasting === undefined) continue;
    const entries = Object.entries(p.lasting);
    if (w.settings.dynamics !== 'rich' || !runsRulesVersion(w, 366) || entries.length > LASTING_MAX
      || entries.some(([id, n]) => !Number.isSafeInteger(Number(id)) || !n || !(Math.abs(n.score) <= LASTING_CAP)
        || Object.entries(n.said).some(([k, c]) => !KINDS.includes(k as RumourKind) || !Number.isSafeInteger(c) || c! < 1 || c! > 99)
        || !n.deeds || Object.entries(n.deeds).some(([k, d]) => !KINDS.includes(k as RumourKind) || !Array.isArray(d) || !d.length || d.length > DEEDS_MAX || d.some((t) => !Number.isSafeInteger(t) || t > w.tick)))) throw new Error('Invalid lasting name');
  }
}
