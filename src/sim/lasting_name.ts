// Rules 366 (work list item 12; G204, G205, G206): a small part of a name lasts after the story itself has faded.
// A story fades to nothing in 12 days (reputation.ts). From 366 each hearer also keeps, per person they heard of, which kinds of
// deed they have held about them and a small lasting score. The score never passes +-0.25 on the -1..1 scale of reputationOf, so
// it tips a close choice and no more. The person card reads the same record to say how others see somebody.
// A mend that holds also earns a story (good work). One switch (`rich-no-lasting-name`).
import { runsRulesVersion } from './rulesversion';
import type { Person, Rumour, RumourKind, World } from './types';

export interface LastingName { score: number; said: Partial<Record<RumourKind, number>> }
/** the most people one hearer keeps a lasting view of */
export const LASTING_MAX = 24;
export const LASTING_CAP = 0.25;
const STEP = 0.15;
const KINDS: RumourKind[] = ['generous', 'brave', 'reliable', 'quarrelsome', 'unreliable', 'thief'];

let enabled = true;
export const lastingNameOn = (): boolean => enabled;
export function setLastingName(on: boolean): void { enabled = on; }
export const hasLastingName = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, 366);

const times = (n: LastingName): number => KINDS.reduce((s, k) => s + (n.said[k] ?? 0), 0);

/** Called once for each story newly kept. `credit` is how the kind moves an opinion. */
export function noteLasting(w: World, p: Person, r: Rumour, credit: number): void {
  if (!hasLastingName(w) || r.kind === 'news' || r.about === p.id) return;
  const all = (p.lasting ??= {});
  const n = (all[r.about] ??= { score: 0, said: {} });
  n.said[r.kind] = Math.min(99, (n.said[r.kind] ?? 0) + 1);
  // a deed that already moved this hearer's regard is not counted a second time (rules 13)
  if (!r.relationshipApplied) n.score = Math.round(Math.max(-LASTING_CAP, Math.min(LASTING_CAP, n.score + credit * r.weight * STEP)) * 1000) / 1000;
  const ids = Object.keys(all).map(Number);
  if (ids.length <= LASTING_MAX) return;
  // the one heard of least goes, never the one just added
  const drop = ids.filter((id) => id !== r.about).sort((a, b) => times(all[a]) - times(all[b]) || Math.abs(all[a].score) - Math.abs(all[b].score) || a - b)[0];
  delete all[drop];
}

export const lastingScore = (w: World, p: Person, aboutId: number): number => (hasLastingName(w) ? p.lasting?.[aboutId]?.score ?? 0 : 0);

const WORDS: Partial<Record<RumourKind, string>> = { generous: 'generous', brave: 'brave', reliable: 'reliable', quarrelsome: 'quarrelsome', unreliable: 'not to be counted on', thief: 'someone who takes what is not theirs' };
/** the person card's lines */
export const describeRegard = (w: World, id: number): { text: string; good: boolean }[] =>
  regardedAs(w, id).map((x) => ({ text: `${x.people} ${x.people === 1 ? 'person knows' : 'people know'} of them as ${WORDS[x.kind]}`, good: x.kind === 'generous' || x.kind === 'brave' || x.kind === 'reliable' }));

/** For the person card: how many living people hold each kind of name for this person. Read only. */
export function regardedAs(w: World, id: number): { kind: RumourKind; people: number }[] {
  if (!hasLastingName(w)) return [];
  return KINDS.map((kind) => ({ kind, people: w.persons.filter((q) => q.alive && q.id !== id && q.lasting?.[id]?.said[kind]).length }))
    .filter((x) => x.people > 0)
    .sort((a, b) => b.people - a.people);
}

export function validateLastingName(w: World): void {
  for (const p of w.persons) {
    if (p.lasting === undefined) continue;
    const entries = Object.entries(p.lasting);
    if (w.settings.dynamics !== 'rich' || !runsRulesVersion(w, 366) || entries.length > LASTING_MAX
      || entries.some(([id, n]) => !Number.isSafeInteger(Number(id)) || !n || !(Math.abs(n.score) <= LASTING_CAP)
        || Object.entries(n.said).some(([k, c]) => !KINDS.includes(k as RumourKind) || !Number.isSafeInteger(c) || c! < 1 || c! > 99))) throw new Error('Invalid lasting name');
  }
}
