// Rules 373: people act on what they have seen or been told of each other, not on the world's record (work list item 5).
//
// Four places still read another person's true state. Each is a part that can be switched off on its own in the lab:
//   teller     (G24) A sighting passed on names who told it, and past one mouth who first saw it. Asking somebody to watch a child or
//              attend a birth copied the asker's note into the helper's as if the helper had been there, and an answer that rested on
//              hearsay was given as the answerer's own sight (responsibilities.ts, birth_help.ts, location_question.ts).
//   dependant  (G31) Who relies on somebody is judged by age, by whether they look hurt now, and by a worry kept from having seen them
//              hurt. It was judged by their true health, seen or not (optutil.ts, social.ts, care_capacity.ts, welfare.ts).
//   sites      (G32) A building marked out by a housemate or a stranger is not known of until it is seen or told of. Planning a building
//              read the world's list (options_work.ts). The ground still refuses a second one, and whoever is refused lets it rest.
//   home       (G26) A bed or a portion is asked for only at a home the asker knows to be that person's: kin, somebody they are past
//              being strangers with, or somebody they have met inside it (options_social.ts).
// Limits: being past strangers stands for having been told where somebody lives, and a later move is known at once.
import { DAY } from './constants';
import { isDependent, stageOf } from './people';
import { runsRulesVersion } from './rulesversion';
import type { Person, World } from './types';

export const KNOWN_PEOPLE_PARTS = ['teller', 'dependant', 'sites', 'home'] as const;
export type KnownPeoplePart = typeof KNOWN_PEOPLE_PARTS[number];
const on: Record<KnownPeoplePart, boolean> = { teller: true, dependant: true, sites: true, home: true };
export const knownPeoplePartOn = (part: KnownPeoplePart): boolean => on[part];
/** Lab switches (never saved or hashed): `rich-no-known-people[:part+part]`. */
export function setKnownPeople(part: KnownPeoplePart, value: boolean): void { on[part] = value; }
const has = (w: World, part: KnownPeoplePart): boolean => on[part] && w.settings.dynamics === 'rich' && runsRulesVersion(w, 373);
export const hasNamedTeller = (w: World): boolean => has(w, 'teller');
export const hasKnownSites = (w: World): boolean => has(w, 'sites');

type Sighting = Person['whereabouts'][number];
/** Who told it, from the note the teller goes by (their own sight when it names nobody). */
export function toldBy(teller: Person, held: Sighting | undefined): { from: number; origin?: number; hops?: number } {
  if (held?.from === undefined) return { from: teller.id };
  return { from: teller.id, origin: held.origin ?? held.from, hops: (held.hops ?? 1) + 1 };
}

/** Whether `p` takes `q` to rely on others. */
export function seemsDependent(world: World, p: Person, q: Person): boolean {
  if (p === q || !has(world, 'dependant')) return isDependent(world, q);
  if (stageOf(world, q) === 'child') return true;
  const seen = p.seen.find((s) => s.ent === 'person' && s.id === q.id);
  return seen ? seen.hurt : p.concerns.some((c) => c.about === q.id && c.kind === 'hurt');
}

/** past this familiarity somebody is no longer "someone new" (options_social.ts), and has said where they live */
const ACQUAINTED = 4;
/** Whether `p` can tell that this home is where `q` lives. The caller has matched the household on the home as remembered. */
export function knowsTheirHome(world: World, p: Person, q: Person, homeId: number): boolean {
  if (!has(world, 'home')) return true;
  const rel = p.relations[q.id];
  return !!rel?.kin || (rel?.familiarity ?? 0) >= ACQUAINTED || p.whereabouts[q.id]?.room?.homeId === homeId;
}

/** how long somebody told "there is one under way already" leaves that kind of building alone */
export const SITE_REFUSED_REST = DAY;

export function validateKnownPeople(w: World): void {
  const allowed = w.settings.dynamics === 'rich' && runsRulesVersion(w, 373);
  for (const p of w.persons) for (const n of Object.values(p.whereabouts)) {
    if (n.origin === undefined && n.hops === undefined) continue;
    if (!allowed || n.from === undefined || !Number.isSafeInteger(n.origin) || !Number.isSafeInteger(n.hops) || n.hops! < 2) throw new Error('Invalid passed-on sighting');
  }
}
