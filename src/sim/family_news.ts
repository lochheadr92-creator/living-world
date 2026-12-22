import { DAY, SENSE_RADIUS } from './constants';
import { knowsDeath, withinHearing } from './death_knowledge';
import { addLog } from './events';
import { welcomeChild } from './lifechanges';
import { think } from './mood';
import { RULES_352_FROM, runsRulesVersion } from './rulesversion';
import type { Person, World } from './types';
import { sees } from './wellbeing';

let enabled = true;
export const familyNewsOn = () => enabled;
export function setFamilyNews(on: boolean): void { enabled = on; }
const supported = (w: World) => w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_352_FROM);
export const hasFamilyNews = (w: World) => enabled && supported(w);

export interface BirthNotice { id: number; name: string; mother: number; father: number; tick: number }
export type BirthKnowledge =
  | { source: 'pending' }
  | { source: 'gave birth' | 'witness' | 'met' | 'told'; notice: BirthNotice; learned: number; via: number };

/** Family trees record kinship immediately. Only a known child informs personal hopes. */
export const knowsChild = (p: Person, id: number): boolean => p.relations[id]?.birth?.source !== 'pending';

export function witnessedBirth(w: World, p: Person, mother: Person, child: Person): boolean {
  return p.activity?.kind !== 'sleep' && sees(w, p, mother, SENSE_RADIUS) && sees(w, p, child, SENSE_RADIUS);
}

/** The absence of a witness leaves only the kin link, with no name or story on it. */
export function registerBirth(w: World, mother: Person, child: Person, father: Person | undefined): BirthNotice | undefined {
  if (!hasFamilyNews(w)) return;
  const notice = { id: child.id, name: child.name, tick: w.tick, mother: mother.id, father: father?.id ?? 0 };
  mother.relations[child.id].birth = { source: 'gave birth', notice, learned: w.tick, via: 0 };
  if (father) {
    const r = father.relations[child.id];
    if (witnessedBirth(w, father, mother, child)) r.birth = { source: 'witness', notice, learned: w.tick, via: 0 };
    else {
      r.birth = { source: 'pending' };
      r.affinity = 0;
      r.trust = 10;
      r.familiarity = 0;
    }
  }
  return notice;
}

function learn(w: World, p: Person, notice: BirthNotice, speaker?: Person): boolean {
  const r = p.relations[notice.id];
  if (!p.alive || notice.father !== p.id || r?.birth?.source !== 'pending' || p.pose === 'sleep'
      || p.activity?.kind === 'sleep') return false;
  r.birth = { source: speaker ? 'told' : 'met', notice: { ...notice }, learned: w.tick, via: speaker?.id ?? 0 };
  const why = speaker ? `${speaker.name} told me ${notice.name} was born` : `I met my child ${notice.name}`;
  addLog(w, p, 'life', why + '.');
  if (knowsDeath(p, notice.id)) return true;
  r.affinity = 90;
  r.trust = 80;
  r.familiarity = 40;
  welcomeChild(w, p, notice, knowsDeath(p, notice.mother) ? 0 : notice.mother, why);
  think(w, p, 'birth', 20, 2 * DAY, why, notice.id);
  return true;
}

/** Called when a person is actually perceived, including inside a home. */
export function meetChild(w: World, p: Person, child: Person): void {
  if (p.relations[child.id]?.birth?.source !== 'pending' || !hasFamilyNews(w)
      || !sees(w, p, child, SENSE_RADIUS)) return;
  learn(w, p, { id: child.id, name: child.name, tick: child.birthTick, mother: child.parents[0], father: p.id });
}

/** The news phase can carry the mother's own account, or a witness's dated story. */
export function hearBirth(w: World, listener: Person, speaker: Person, notice: BirthNotice): boolean {
  if (!hasFamilyNews(w) || speaker === listener || !speaker.alive || speaker.pose === 'sleep'
      || speaker.activity?.kind === 'sleep' || !withinHearing(speaker, listener)) return false;
  const own = speaker.relations[notice.id]?.birth;
  const account = own?.source === 'gave birth' ? own.notice : speaker.heard?.find(r => r.birth?.id === notice.id)?.birth;
  if (!account || account.tick !== notice.tick || account.name !== notice.name || account.father !== notice.father
      || account.mother !== notice.mother) return false;
  return learn(w, listener, account, speaker);
}

export function tellOtherParent(w: World, speaker: Person, listener: Person, lifetime: number): boolean {
  if (!hasFamilyNews(w)) return false;
  for (const id of speaker.children) {
    const birth = speaker.relations[id]?.birth;
    if (birth?.source === 'gave birth' && birth.notice.father === listener.id && w.tick - birth.notice.tick < lifetime
        && hearBirth(w, listener, speaker, birth.notice)) return true;
  }
  return false;
}

export function validateFamilyNews(w: World): void {
  const id = (x: number) => Number.isSafeInteger(x) && x > 0 && x < w.nextId;
  const time = (x: number) => Number.isSafeInteger(x) && x >= 0 && x <= w.tick;
  const valid = (n: BirthNotice) => !!n && id(n.id) && id(n.mother) && (n.father === 0 || id(n.father))
    && n.id !== n.mother && n.id !== n.father && n.mother !== n.father
    && time(n.tick) && typeof n.name === 'string' && n.name.length > 0;
  const invalid = () => { throw new Error('Invalid family birth news'); };
  for (const p of w.persons) {
    for (const [key, r] of Object.entries(p.relations)) {
      const b = r.birth;
      if (b === undefined) continue;
      if (!supported(w) || !b || r.kin !== 'child' || !p.children.includes(Number(key))) invalid();
      if (b.source === 'pending') {
        if (Object.keys(b).length !== 1) invalid();
        continue;
      }
      if (!['gave birth', 'witness', 'met', 'told'].includes(b.source) || !valid(b.notice) || b.notice.id !== Number(key)
          || (b.source === 'gave birth' ? b.notice.mother : b.notice.father) !== p.id
          || !time(b.learned) || b.learned < b.notice.tick || (b.source === 'told' ? !id(b.via) || b.via === p.id : b.via !== 0)
          || ((b.source === 'witness' || b.source === 'gave birth') && b.notice.tick !== b.learned)) invalid();
    }
    for (const r of p.heard ?? []) if (r.birth !== undefined && (!supported(w) || r.kind !== 'news'
        || !valid(r.birth) || r.about !== r.birth.mother || r.tick !== r.birth.tick || r.death)) invalid();
  }
}
