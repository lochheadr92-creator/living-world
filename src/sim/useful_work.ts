// Rules 377: being useful (docs/USEFUL_WORK_377.md). Rich worlds at rules 377 or later, one switch, lab arm `rich-no-377`.
//
// A person who helped put a building up, and who sees somebody else really get something from it, feels they were useful.
// What they hold is that this happened: what was used, by whom, where. It does NOT say what they enjoyed. They may like the
// work, the person, or having mattered, and one sighting cannot tell those apart. So it carries no area: no liking moves, and the
// memory names nobody in the field that draws people together (rules_328.ts tiltMemories).
//
// Something was got: water drunk or drawn, food eaten, goods taken or put by, a night's sleep that restored them, labour put
// into a batch at the bench. Read from the user's own activity as it ends, never from its outcome or its label. A visit that
// came to nothing says nothing, and a job cut short after a drink still counts. Rest and warming are left out: nothing records what
// they gave.
//
// Seen first-hand (wellbeing.ts sees: awake, same space, within SEEN_WITHIN, nothing solid between). Not the builder's own use, nor
// another builder's. Not within a day of finishing, which has its own reward (achievement.ts). Once for each builder and
// building, and at most one a day. Nothing is drawn and no option is made.
import { BUILD_DEF, DAY } from './constants';
import { addLog } from './events';
import { hasWellbeing, isRich, lift } from './mood';
import { recordAppraisal } from './rules_327';
import { RULES_377_FROM, runsRulesVersion } from './rulesversion';
import type { Activity, Building, Person, World } from './types';
import { sees } from './wellbeing';

let on = true;
let asLiking = false;
export const usefulWorkOn = (): boolean => on;
export const usefulAsLiking = (): boolean => asLiking;
/** Lab switches (never saved or hashed): `rich-no-377`, and `rich-377-as-building`, a comparison that is not approved behaviour. */
export function setUsefulWork(value: boolean): void { on = value; }
export function setUsefulAsLiking(value: boolean): void { asLiking = value; }
const supported = (w: World): boolean => isRich(w) && runsRulesVersion(w, RULES_377_FROM);
export const hasUsefulWork = (w: World): boolean => on && supported(w) && hasWellbeing(w);

export const USEFUL = 'useful';
/** Provisional. The toy and harvest rewards are 5 and 4 (wellbeing.ts). */
export const USEFUL_LIFT = 3;
export const SEEN_WITHIN = 3;
/** The same gain that act_misc.ts calls having slept. */
const SLEPT = 8;

/** What the user got from this building, in the words the builder would use; null when they got nothing. */
export function gotFrom(p: Person, a: Activity, b: Building): string | null {
  const the = `the ${BUILD_DEF[b.type].label} I helped build`;
  if (a.kind === 'sleep') return p.needs.energy - (a.data.energy0 ?? p.needs.energy) > SLEPT ? `sleep in ${the}` : null;
  if (!(a.cycle > 0)) return null;
  switch (a.kind) {
    case 'drink': return `drink from ${the}`;
    case 'fetch_water': return `draw water from ${the}`;
    case 'eat_store': return `eat from ${the}`;
    case 'withdraw': return a.data.clearLeanTo ? null : `take supplies from ${the}`;
    case 'deposit': return `store goods in ${the}`;
    case 'operate': return `work at ${the}`;
    default: return null;
  }
}

/** activities.ts endActivity, before the ending moves anybody. `p` is the one who used it. */
export function noticeUse(w: World, p: Person, a: Activity): void {
  if (a.targetType !== 'building' || !hasUsefulWork(w)) return;
  const b = w.byId.get(a.targetId);
  if (b?.ent !== 'building' || !b.builtBy?.length || b.built === undefined || w.tick - b.built < DAY || b.builtBy.includes(p.id)) return;
  const what = gotFrom(p, a, b);
  if (!what) return;
  for (const id of b.builtBy) {
    if (b.sawUse?.includes(id)) continue;
    const m = w.byId.get(id);
    if (m?.ent !== 'person' || !sees(w, m, p, SEEN_WITHIN)) continue;
    const why = `seeing ${m.relations[p.id] ? p.name : 'somebody'} ${what}`;
    // refused when one was felt in the last day or the mood has no room: the moment is then still to come
    if (!lift(w, m, 'pride', USEFUL, USEFUL_LIFT, DAY, why)) continue;
    b.sawUse = [...(b.sawUse ?? []), id];
    recordAppraisal(w, m, asLiking ? 'build' : null, USEFUL, 'recognition', USEFUL_LIFT, 'saw', why);
    addLog(w, m, 'work', `Felt useful, ${why}.`);
  }
}

export function validateUsefulWork(w: World): void {
  for (const b of w.buildings) {
    const s = b.sawUse;
    if (s === undefined) continue;
    if (!supported(w) || !Array.isArray(s) || !s.length || s.some((id) => !Number.isSafeInteger(id) || id <= 0) || new Set(s).size !== s.length)
      throw new Error('Invalid record of who saw a building used');
  }
}
