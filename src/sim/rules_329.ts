// Rules 329: anticipation (docs/ANTICIPATION_329.md). Stage Three of the emotional development plan. Rich worlds at rules
// 329 or later, one switch, lab arm `rich-no-329`.
//
// A person looks forward only to what they have a reason to expect, read from their own records:
//   * a gathering in their rules 324 knowledge (p.knownGatherings), with how they learned it (organiser, invited, told, saw),
//     from a day before it starts until it ends, never from the world's schedule of occasions or traditions;
//   * their own hope (life.ts p.goal) once it is 80% of the way there and not yet reached.
// Looking forward is a small mood lift in one slot under the 326 ceilings, and a gathering they look forward to and can reach
// on a stroll is a little more worth attending (at most 2, under the rules 327 guards). When a gathering they were looking
// forward to has ended and they were not there, they are briefly disappointed, once. Nothing here creates an appraisal record,
// nothing is drawn, and a cancelled or missed gathering never pays anything.
import { DAY, isSolidHome } from './constants';
import { familiarOccasion } from './rules_331';
import { endThought, isRich, lift, think } from './mood';
import { ownHomeBeliefFor } from './shelter';
import { personalAttendance } from './occasion_participation';
import { stageOf } from './people';
import { GATHERING_KINDS, GATHERING_ROUTES, knownGathering } from './gathering_knowledge';
import { RULES_329_FROM, RULES_331_FROM, runsRulesVersion } from './rulesversion';
import { PREF_REACH, prefersQuiet, withoutAppraisal } from './rules_327';
import type { Ctx, Option } from './optutil';
import type { Person, World } from './types';
import { hyp } from './util';

let on = true;
export const anticipationOn = (): boolean => on;
export function setAnticipation(enabled: boolean): void { on = enabled; }
export const hasAnticipation = (w: World): boolean => on && isRich(w) && runsRulesVersion(w, RULES_329_FROM);

export const LOOKING_MAX = 4;
export const LOOK_AHEAD = DAY;
export const HOPE_NEAR = 0.8;
export const LOOK_LIFT = 2;
export const ATTEND_PULL = 2;
export const MISSED = -2;
/** a gathering must have been looked forward to this long before missing it disappoints */
export const GENUINE_AFTER = 60;

export interface Looking { key: string; src: string; about: string; at: number; until: number; since: number; x: number; y: number }

const WORDS: Record<string, string> = { feast: 'the feast', harvest: 'the harvest feast', supper: 'the harvest supper', frost: 'the first-frost gathering',
  market: 'the market', wedding: 'the wedding', craft: 'the craft recognition', hope: 'what I have been working toward' };
const SRC: Record<string, string> = { organiser: 'it is for us', invited: 'I was invited', told: 'I was told', saw: 'I saw it', 'own hope': 'nearly there' };
const what = (l: Looking) => WORDS[l.about] ?? 'the gathering';

const THOUGHT = 'lift:fun:anticipation';

// Respect and stocked progress depend on private opinions and live stores (life.ts).
// Home condition must come from the person's own observation, even if the roof changed since.
function nearHope(p: Person): boolean {
  const g = p.goal;
  if (!g || g.done || g.kind === 'respected' || g.kind === 'stocked') return false;
  if (g.kind === 'home') {
    const b = ownHomeBeliefFor(p);
    return !!b && isSolidHome(b.btype) && b.cond !== undefined && b.cond >= 60 * HOPE_NEAR && b.cond < 60;
  }
  return g.progress >= HOPE_NEAR && g.progress < 1;
}

function current(w: World, p: Person, l: Looking): boolean {
  if (l.key === 'hope') return nearHope(p);
  if (stageOf(w, p) === 'child') return false;
  const e = knownGathering(p, Number(l.key.slice(2)));
  return !!e && e.learned <= l.since && l.since <= w.tick && w.tick < e.until && e.kind === l.about && e.route === l.src
    && e.at === l.at && e.until === l.until && e.x === l.x && e.y === l.y;
}

/** Called only after the physical admission check. A journey or failed start settles nothing. */
export function settleArrival(w: World, p: Person, id: number): void {
  if (!p.looking?.length || !hasAnticipation(w)) return;
  const index = p.looking.findIndex(l => l.key === 'g:' + id);
  if (index < 0) return;
  if (index === 0) endThought(w, p, THOUGHT);
  p.looking.splice(index, 1);
}

/** world.ts stepPerson, on the existing staggered cadence. */
export function anticipationTick(w: World, p: Person): void {
  if (!hasAnticipation(w) || !p.alive) return;
  const tick = w.tick;
  if (!p.looking?.length && !p.knownGatherings?.length && !nearHope(p)) return;
  // Children can see an open event, but attendOptions never offers them a journey to join it.
  const canJoin = stageOf(w, p) !== 'child';
  let list = p.looking ?? [];
  const previous = list[0];
  // settle what is over
  const keep: Looking[] = [];
  for (const l of list) {
    if (current(w, p, l)) { keep.push(l); continue; }
    if (l.key === 'hope') continue;
    const id = Number(l.key.slice(2));
    const known = p.knownGatherings?.find(e => e.id === id);
    if (canJoin && tick >= l.until && known && known.learned <= l.since && l.until - l.since >= GENUINE_AFTER && personalAttendance(w, p, id) === false) {
      withoutAppraisal(() => think(w, p, 'missed_gathering', MISSED, DAY / 4, `missed ${what(l)} I was looking forward to`));
    }
    // forgotten (the record was dropped) or settled: let it go without a word
  }
  list = keep;
  // take up what is now near, from the person's own records only
  if (canJoin) for (const e of p.knownGatherings ?? []) {
    if (e.kind === 'funeral' || e.learned > tick || e.until <= tick || e.at - tick > LOOK_AHEAD
        || list.some(l => l.key === 'g:' + e.id) || personalAttendance(w, p, e.id)) continue;
    list.push({ key: 'g:' + e.id, src: e.route, about: e.kind, at: e.at, until: e.until, since: tick, x: e.x, y: e.y });
  }
  if (!list.some(l => l.key === 'hope') && nearHope(p))
    list.push({ key: 'hope', src: 'own hope', about: 'hope', at: 0, until: 0, since: tick, x: p.x, y: p.y });
  list = list.sort((a, b) => (a.key === 'hope' ? 1 : 0) - (b.key === 'hope' ? 1 : 0) || a.at - b.at || a.since - b.since).slice(0, LOOKING_MAX);
  if (list.length) p.looking = list; else if (p.looking) p.looking = [];
  const first = list[0];
  if (previous && previous !== first) endThought(w, p, THOUGHT);
  if (first && first.since === tick) {
    const duration = first.key === 'hope' ? 90 : Math.min(90, first.until - tick);
    const prior = familiarOccasion(w, p, first.about);
    const admitted = withoutAppraisal(() => lift(w, p, 'fun', 'anticipation', LOOK_LIFT * (prior?.factor ?? 1), duration,
      `looking forward to ${what(first)}`, first.key === 'hope' ? 'diligence' : 'sociability', 90));
    if (prior) w.hooks?.onAdaptation?.(p, 'anticipation', prior.app, prior.response, admitted);
  }
}

/** decision.ts rankLegal: a gathering they look forward to, within a stroll, is a little more worth attending. */
export function tiltAnticipation(ctx: Ctx, scored: { o: Option; s: number }[]): void {
  for (const x of scored) delete x.o.anticipationReason;
  const { world: w, p } = ctx;
  if (!hasAnticipation(w) || !p.looking?.length || prefersQuiet(ctx, scored)) return;
  const best = scored.reduce<typeof scored[number] | undefined>((a, x) => !a || x.s > a.s ? x : a, undefined);
  if (best?.o.kind === 'care' || best?.o.kind === 'fulfill'
      || (best?.o.tag === 'care' && runsRulesVersion(w, RULES_331_FROM))) return;
  for (const x of scored) {
    if (x.o.kind !== 'attend' || !x.o.key.startsWith('attend:')) continue;
    const l = p.looking.find(y => y.key === 'g:' + x.o.key.slice(7));
    if (!l || !current(w, p, l) || hyp(l.x - p.x, l.y - p.y) > PREF_REACH) continue;
    x.s += ATTEND_PULL;
    x.o = { ...x.o, anticipationReason: `I've been looking forward to ${what(l)} (${SRC[l.src] ?? l.src}) (+${ATTEND_PULL})` };
  }
}

export function describeAnticipation(w: World, p: Person): string[] {
  const name = (id: number) => { const q = w.byId.get(id); return q && q.ent === 'person' ? (q as Person).name : ''; };
  return (p.looking ?? []).filter(l => current(w, p, l)).map(l => {
    const via = l.src === 'told' ? (p.knownGatherings?.find(e => 'g:' + e.id === l.key)?.via ?? 0) : 0;
    const teller = via && name(via);
    return `Looking forward to ${what(l)} (${teller ? `${teller} told me` : SRC[l.src] ?? l.src}).`;
  });
}

export function validateAnticipation(w: World): void {
  for (const p of w.persons) {
    if (p.looking === undefined) continue;
    if (!isRich(w) || !runsRulesVersion(w, RULES_329_FROM) || !Array.isArray(p.looking) || p.looking.length > LOOKING_MAX) throw new Error('Invalid anticipation');
    const seen = new Set<string>();
    for (const l of p.looking) {
      if (!l || typeof l.key !== 'string' || seen.has(l.key)
          || !Number.isSafeInteger(l.at) || !Number.isSafeInteger(l.until) || !Number.isSafeInteger(l.since)
          || l.since < 0 || l.since > w.tick || !Number.isFinite(l.x) || !Number.isFinite(l.y)) throw new Error('Invalid anticipation entry');
      seen.add(l.key);
      if (l.key === 'hope') {
        if (l.src !== 'own hope' || l.about !== 'hope' || l.at !== 0 || l.until !== 0) throw new Error('Invalid anticipation of hope');
        continue;
      }
      const id = Number(l.key.slice(2));
      if (!Number.isSafeInteger(id) || id <= 0 || l.key !== 'g:' + id || l.at < 0 || l.until <= l.at
          || l.since >= l.until || l.at - l.since > LOOK_AHEAD || l.about === 'funeral'
          || !GATHERING_KINDS.some(k => k === l.about) || !GATHERING_ROUTES.some(r => r === l.src)) throw new Error('Invalid anticipation source');
      // A record can be evicted and learned again by a different route between two checks.
      const e = Array.isArray(p.knownGatherings) && p.knownGatherings.find(g => g?.id === id);
      if (e && e.learned <= l.since && (l.about !== e.kind || l.src !== e.route || l.at !== e.at || l.until !== e.until
          || l.x !== e.x || l.y !== e.y)) throw new Error('Inconsistent anticipation source');
    }
  }
}
