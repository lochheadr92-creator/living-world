// Rules 359: setting up a home of one's own (docs/LEAVING_HOME_359.md).
//
// Until now a household was made only by worldgen, by arrivals, by a relocation that split one, and by staged scenes. A grown person
// raised in their parents' household never left it except to join somebody else's.
//
// The chain: a reason of their own that lasts a day, asked of a partner at home, said aloud to a parent, a vacant home they know of or
// a lean-to laid out near by and built by the ordinary haul and build work, then the move, which splits the household exactly as a
// relocation does (relocation.ts splitHousehold). What was the household's stays the household's; only the new home and what each
// person carries goes with them. Afterwards they look in on the parents they left through the ordinary visit (welfare.ts).
//
// One record per person, `Person.leavingHome`. It is written by the steps below and by leavingHomeTick, never while options are being
// listed. Reasons and refusals read the person's own state, memories and household; the world is consulted only at the place itself.
import { newActivity, registerHandler } from './activities';
import { BUILD_DEF, DAY, isHomeType } from './constants';
import { appendRelationHistory, affinityOf, relOf } from './relations';
import { cancelSite, findBuildSpot } from './buildings';
import { addEvent, addLog, say } from './events';
import { sameSpace } from './habitation';
import { winterDepth } from './hardship';
import { householdById, membersOf } from './households';
import { learn, noteFailure, observe, recentFailure } from './knowledge';
import { onSetUpHome } from './lifechanges';
import { think } from './mood';
import { nightMult, weatherMult } from './options_work';
import { addBlocked, addOption, beliefsByKind, eta, pen, spotNear, type Ctx } from './optutil';
import { stageOf } from './people';
import { foodCarried, inPreWinter, reserveHeld, wentHungryRecently } from './provision';
import { currentRelocation, splitHousehold } from './relocation';
import { RULES_359_FROM, runsRulesVersion } from './rulesversion';
import type { Activity, Belief, Building, Household, Person, Site, World } from './types';
import { hyp } from './util';

export type LeavingReason = 'sore' | 'partner' | 'crowded' | 'hope';
export interface LeavingHome {
  /** considering: a reason they have said to nobody. agreed: their partner said yes. looking: said aloud, finding or building a home. */
  phase: 'considering' | 'agreed' | 'looking' | 'settled' | 'ended';
  reason: LeavingReason;
  /** the reason in words, as it stood when they last weighed it */
  why: string;
  since: number;
  /** the household they grew up in, and its home */
  from: number;
  fromHome: number;
  /** a partner of the same household who agreed to come, and when they were told the home was found */
  partner?: number;
  partnerTold?: number;
  /** when it was said aloud, to whom, and when they stop trying */
  told?: number;
  heard?: number[];
  deadline?: number;
  /** the lean-to laid out for it: its tile stays the same when the site becomes a building */
  site?: { id: number; x: number; y: number };
  ended?: number;
  outcome?: string;
  household?: number;
  home?: number;
  /** the parents they left behind, and how often they have looked in on them since */
  parents?: number[];
  visits?: number;
  lastVisit?: number;
}

/** a reason has to last this long before anything is said */
export const LEAVING_PONDER = DAY;
/** from saying it aloud to giving it up */
export const LEAVING_TRY = 8 * DAY;
/** after a refusal or a failed attempt */
export const LEAVING_RETRY = 4 * DAY;
/** an empty home further than this from the parents' is another settlement's */
export const LEAVING_REACH = 40;
/** out of sight this long, a parent left behind is worth the walk */
export const PARENT_UNSEEN = Math.round(1.5 * DAY);
const RETRY_KEY = 'leaving_home:retry';

let enabled = true;
export const leavingHomeOn = (): boolean => enabled;
/** Lab switch `rich-no-leaving-home`; no effect below rules 359. */
export function setLeavingHome(on: boolean): void { enabled = on; }
export const hasLeavingHome = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_359_FROM);

const person = (w: World, id: number | undefined): Person | undefined => {
  const e = id ? w.byId.get(id) : undefined;
  return e?.ent === 'person' && e.alive ? e : undefined;
};
const open = (r: LeavingHome | undefined): r is LeavingHome => !!r && r.phase !== 'settled' && r.phase !== 'ended';
const own = (p: Person): string => (p.sex === 'f' ? 'her own' : 'his own');
const listed = (names: string[]): string => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Grown, and living in a household a parent keeps. A widowed parent living with a grown child who heads the household is not this. */
export function parentsAtHome(w: World, p: Person): Person[] {
  if (stageOf(w, p) !== 'adult') return [];
  const hh = householdById(w, p.hhId);
  if (!hh || hh.headId === p.id || (p.partnerId !== 0 && hh.headId === p.partnerId)) return [];
  return membersOf(w, hh).filter((m) => p.parents.includes(m.id));
}

/** A hope for a home of one's own is not met by a parent's roof (life.ts goalProgress). */
export const underParentsRoof = (w: World, p: Person): boolean => hasLeavingHome(w) && parentsAtHome(w, p).length > 0;

/** The partner in the same household, whose agreement is needed. */
const partnerAtHome = (w: World, p: Person): Person | undefined => {
  const q = person(w, p.partnerId);
  return q?.hhId === p.hhId ? q : undefined;
};

/** Their young children in the household come too, unless the other parent is staying there. */
function dependants(w: World, hh: Household, going: Person[]): Person[] {
  const ids = going.map((g) => g.id);
  return membersOf(w, hh).filter((c) => {
    const stage = stageOf(w, c);
    return (stage === 'child' || stage === 'youth') && c.parents.some((id) => ids.includes(id))
      && !c.parents.some((id) => !ids.includes(id) && hh.members.includes(id));
  });
}

export interface LeavingWish { reason: LeavingReason; why: string; pull: number }
/** Why they would go, strongest first; empty when nothing moves them. Their own feelings, memories and household only. */
export function leavingWishes(w: World, p: Person): LeavingWish[] {
  const hh = householdById(w, p.hhId);
  if (!hh || !parentsAtHome(w, p).length) return [];
  const out: LeavingWish[] = [];
  const members = membersOf(w, hh);
  let sore: { q: Person; weight: number; detail: string } | undefined;
  for (const q of members) {
    if (q === p || q.id === p.partnerId || stageOf(w, q) === 'child') continue;
    const g = p.relations[q.id]?.grievance;
    if (g && g.weight >= 10 && (!sore || g.weight > sore.weight)) sore = { q, weight: g.weight, detail: g.detail };
  }
  if (sore) out.push({ reason: 'sore', why: `sore with ${sore.q.name} at home (${sore.detail})`, pull: 4 + Math.min(10, sore.weight / 3) });
  const partner = partnerAtHome(w, p);
  if (partner) out.push({ reason: 'partner', why: `wants a home with ${partner.name}`, pull: 10 });
  const home = p.beliefs[hh.homeId];
  const room = home?.kind === 'building' && isHomeType(home.btype) ? BUILD_DEF[home.btype as Building['type']].sleepers : 0;
  if (room && members.length > room) out.push({ reason: 'crowded', why: `${members.length} people share a ${BUILD_DEF[home.btype as Building['type']].label} with room for ${room}`, pull: 4 + 3 * Math.min(3, members.length - room) });
  if (p.goal?.kind === 'home' && !p.goal.done) out.push({ reason: 'hope', why: 'has long hoped for a home to call their own', pull: 8 });
  return out.sort((a, b) => b.pull - a.pull);
}

/** Somebody at home who would be left with nobody able to look after them. */
export function neededAtHome(w: World, p: Person, partner = partnerAtHome(w, p)): string | null {
  const hh = householdById(w, p.hhId);
  if (!hh) return null;
  const going = partner ? [p, partner] : [p];
  const all = [...going, ...dependants(w, hh, going)];
  const staying = membersOf(w, hh).filter((m) => !all.includes(m));
  const able = staying.filter((m) => { const s = stageOf(w, m); return s === 'adult' || s === 'elder'; });
  for (const m of staying) {
    const s = stageOf(w, m);
    if (s === 'child' && !able.length) return `${m.name} would have no grown person left at home`;
    if (s === 'elder' && (p.parents.includes(m.id) || partner?.parents.includes(m.id)) && !able.some((q) => q !== m)) return `${m.name} is old and would be left alone`;
  }
  return null;
}

/** Why somebody with a reason to go does not set about it now. */
export function stayingReason(w: World, p: Person): string | null {
  const hh = householdById(w, p.hhId);
  if (!hh) return 'has no household';
  if ((p.cooldowns[RETRY_KEY] ?? 0) > w.tick) return 'tried or asked lately and is letting it rest';
  const needed = neededAtHome(w, p);
  if (needed) return needed;
  if (p.health < 55 || p.illness || p.injury) return 'is not well enough for it';
  if (currentRelocation(hh)) return 'the household is already planning a journey';
  if (membersOf(w, hh).some((q) => q !== p && open(q.leavingHome) && q.leavingHome.phase !== 'considering')) return 'somebody else at home is already setting up on their own';
  if (!hh.homeId) return 'the household has no home of its own yet';
  if (inPreWinter(w) || winterDepth(w) > 0) return 'winter is no time to leave a roof';
  const home = p.beliefs[hh.homeId];
  // A store they have not looked into is not an empty one.
  if (wentHungryRecently(w, p) || (home?.items && reserveHeld(w, p, home) + foodCarried(p) < hh.members.length)) return 'there is too little food at home to divide';
  if (!vacantHome(w, p)) {
    if ((p.bykind.tree?.length ?? 0) < 3) return 'knows of no empty home and too few trees to build one';
    if (beliefsByKind(p, ['site']).some((b) => b.hh === p.hhId && isHomeType(b.btype) && b.id !== p.leavingHome?.site?.id)) return 'the household is still building a home of its own';
  }
  return null;
}

/** The nearest empty home they remember, near enough to stay in the settlement. */
function vacantHome(w: World, p: Person): Belief | undefined {
  const home = p.beliefs[householdById(w, p.hhId)?.homeId ?? 0] ?? p;
  let best: Belief | undefined, bd = LEAVING_REACH;
  for (const b of beliefsByKind(p, ['building'])) {
    if (b.hh !== 0 || !isHomeType(b.btype) || b.cond === 0 || recentFailure(w, p, b.id, DAY)) continue;
    const d = hyp(b.x - home.x, b.y - home.y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
/** The finished lean-to they laid out, once they have seen or been told that it stands. */
const builtHome = (p: Person, r: LeavingHome): Belief | undefined => r.site && beliefsByKind(p, ['building']).find((b) => b.hh === r.from && b.id !== r.fromHome && b.btype === 'lean_to' && hyp(b.x - r.site!.x, b.y - r.site!.y) < 1.6);
const newHome = (w: World, p: Person, r: LeavingHome): Belief | undefined => builtHome(p, r) ?? (r.site && p.beliefs[r.site.id] ? undefined : vacantHome(w, p));

/** The household was told of it: the standing lean-to is one member's new home, not an old shelter to empty, fill or take down. */
export function isLeaversHome(w: World, hhId: number, b: { x: number; y: number; btype?: string; type?: string }): boolean {
  if (!hasLeavingHome(w) || (b.btype ?? b.type) !== 'lean_to') return false;
  return membersOf(w, householdById(w, hhId)).some((m) => { const r = m.leavingHome; return r?.phase === 'looking' && r.site !== undefined && hyp(b.x - r.site.x, b.y - r.site.y) < 1.6; });
}

const inEarshot = (w: World, a: Person, b: Person, reach = 4): boolean => a.alive && b.alive && sameSpace(w, a, b) && hyp(a.x - b.x, a.y - b.y) <= reach && b.pose !== 'sleep';
const canHear = (w: World, a: Person, b: Person): boolean => inEarshot(w, a, b) && !b.convId;

/** The partner's own answer, from what they feel and how they are. */
function partnerAnswer(w: World, q: Person, p: Person): string | null {
  if (q.health < 55 || q.illness) return 'is not well enough to move';
  if (affinityOf(q, p.id) < 20) return 'is not sure enough of the two of them';
  return null;
}
/** What a parent says back: nobody else at home can see to them while they are laid up. */
function parentAnswer(w: World, parent: Person, p: Person): string | null {
  if (!parent.illness && !parent.injury && parent.health >= 45) return null;
  const others = membersOf(w, householdById(w, p.hhId)).filter((m) => m !== parent && m !== p && m.id !== p.partnerId && ['adult', 'elder'].includes(stageOf(w, m)));
  return others.length ? null : 'is laid up and asked them to stay until it passes';
}

function endAttempt(w: World, p: Person, r: LeavingHome, why: string): void {
  r.phase = 'ended';
  r.ended = w.tick;
  r.outcome = why;
  p.cooldowns[RETRY_KEY] = w.tick + LEAVING_RETRY;
  addEvent(w, 'social', `${p.name} gave up on a home of ${own(p)}: ${why}.`, [p.id], p.x, p.y);
  addLog(w, p, 'life', `Gave up on a home of my own for now: ${why}.`);
  const site = r.site ? w.byId.get(r.site.id) : undefined;
  // Nobody else needs it: what was brought stays there as a heap. Somebody at work on it is left to it.
  if (site?.ent === 'site' && site.hhId === r.from && householdById(w, r.from)?.homeId && !w.persons.some((q) => q.alive && q.activity?.targetId === site.id)) cancelSite(w, site, `${p.name} is not leaving home after all`);
}

/** Eight times a day: take up a reason or let it go, and notice what has overtaken an attempt. Draws nothing. */
export function leavingHomeTick(w: World, p: Person): void {
  if (!hasLeavingHome(w) || (w.tick + p.id * 53) % (DAY / 8) !== 0) return;
  const r = p.leavingHome;
  if (r?.phase === 'settled' && r.household === p.hhId) return;
  const wishes = leavingWishes(w, p);
  if (!open(r) || r.phase === 'considering') {
    if (!wishes.length) { if (r?.phase === 'considering') delete p.leavingHome; return; }
    if (open(r) && r.from === p.hhId) { r.reason = wishes[0].reason; r.why = wishes[0].why; return; }
    if ((p.cooldowns[RETRY_KEY] ?? 0) > w.tick) return;
    p.leavingHome = { phase: 'considering', reason: wishes[0].reason, why: wishes[0].why, since: w.tick, from: p.hhId, fromHome: householdById(w, p.hhId)!.homeId };
    return;
  }
  const hh = householdById(w, p.hhId);
  if (p.hhId !== r.from) return endAttempt(w, p, r, `moved in with the ${hh?.name ?? 'other'} household instead`);
  if (!parentsAtHome(w, p).length) return endAttempt(w, p, r, 'the old home has come to them');
  if (r.partner && p.partnerId !== r.partner) {
    if (r.reason === 'partner') return endAttempt(w, p, r, 'the one it was meant for is gone');
    delete r.partner;
    delete r.partnerTold;
    if (r.phase === 'agreed') r.phase = 'considering';
    addLog(w, p, 'life', 'I will have to set up this home without them.');
  }
  if (r.phase === 'agreed' && !wishes.length) return endAttempt(w, p, r, 'the reason for it has passed');
  const needed = neededAtHome(w, p);
  if (needed) return endAttempt(w, p, r, needed);
  if (r.deadline !== undefined && w.tick > r.deadline) return endAttempt(w, p, r, r.site ? 'the lean-to was not ready in the time they gave it' : 'found no home in the time they gave it');
  // The lean-to stands and the family has had to move into it.
  const now = hh?.homeId ? w.byId.get(hh.homeId) : undefined;
  if (r.site && now?.ent === 'building' && hyp(now.x - r.site.x, now.y - r.site.y) < 0.5) return endAttempt(w, p, r, 'the family lost its own home and needs the new one');
}

/** plan_site (act_build.ts) has marked out the lean-to this person meant to live in. */
export function noteLeavingSite(p: Person, a: Activity, site: Site): void {
  if (!a.data.leaving || p.leavingHome?.phase !== 'looking') return;
  p.leavingHome.site = { id: site.id, x: site.x, y: site.y };
}
/** One lean-to for a member who has said they are leaving may stand beside the household's own home (home_replacement.ts). */
export const mayLayOutOwnHome = (w: World, p: Person, a: Activity): boolean => a.data.leaving === true && hasLeavingHome(w) && p.leavingHome?.phase === 'looking' && p.leavingHome.from === a.data.hh;

function offer(ctx: Ctx, step: 'ask' | 'say' | 'tell' | 'found', label: string, util: number, target: Person | Belief, isPerson: boolean): void {
  const { world: w, p } = ctx;
  const r = p.leavingHome!;
  const key = `leave_home:${step}:${target.id}`;
  if ((p.cooldowns['opt:' + key] ?? 0) > w.tick) return;
  const walk = eta(ctx, target.x, target.y);
  const parts: [string, number][] = [[r.why, util], ['walking', -pen(walk)]];
  addOption(ctx, {
    kind: 'leave_home', key, label, goal: 'to have a home of my own', need: null, util: (util - pen(walk)) * (step === 'found' ? 1 : nightMult(ctx)), parts, eta: walk + 20, targetId: target.id, tag: 'home',
    make: () => {
      const spot = isPerson ? target : spotNear(w, p, target as Belief);
      return spot && newActivity(w, p, {
        kind: 'leave_home', label, goal: 'to have a home of my own', targetId: target.id, targetType: isPerson ? 'person' : 'building',
        tx: target.x, ty: target.y, spotX: spot.x, spotY: spot.y, utility: util, minCommit: 40, maxTicks: 700, data: { step },
      });
    },
  });
}

/** The next step of an attempt, or why there is none. Reads; never writes. */
export function leavingHomeOptions(ctx: Ctx): void {
  const { world: w, p, hh } = ctx;
  if (!hasLeavingHome(w) || !hh) return;
  // Goods are not left in a home that is about to be somebody else's.
  ctx.options = ctx.options.filter((o) => { const b = o.kind === 'deposit' ? p.beliefs[o.targetId] : undefined; return !b || b.hh !== p.hhId || !isLeaversHome(w, p.hhId, b); });
  const r = p.leavingHome;
  if (!open(r) || ctx.stage !== 'adult' || r.from !== p.hhId || ctx.criticals.length) return;
  const wish = leavingWishes(w, p)[0];
  const pull = wish?.pull ?? 6;
  const label = 'Set up a home of my own';
  if (r.phase !== 'looking') {
    if (!wish || w.tick - r.since < LEAVING_PONDER) return;
    const stay = stayingReason(w, p);
    if (stay) { addBlocked(ctx, 'leave_home', label, 0, stay, 'home'); return; }
    if (ctx.drives.hunger > 30 || ctx.drives.thirst > 30) return;
    const partner = r.phase === 'considering' ? partnerAtHome(w, p) : undefined;
    const listeners = partner ? [partner] : parentsAtHome(w, p);
    const seen = listeners.find((q) => ctx.seenPersons.some((s) => s.id === q.id && !s.asleep));
    if (!seen) { addBlocked(ctx, 'leave_home', label, listeners[0]?.id ?? 0, `has not been with ${listeners[0]?.name ?? 'the family'} to say it`, 'home'); return; }
    offer(ctx, partner ? 'ask' : 'say', partner ? `Ask ${seen.name} to set up a home together` : `Tell ${seen.name} I am setting up a home of my own`, 26 + pull, seen, true);
    return;
  }
  const home = newHome(w, p, r);
  if (home) {
    const partner = r.partner && !r.partnerTold ? person(w, r.partner) : undefined;
    if (partner) {
      if (ctx.seenPersons.some((s) => s.id === partner.id && !s.asleep)) offer(ctx, 'tell', `Tell ${partner.name} where our new home is`, 34 + pull, partner, true);
      else addBlocked(ctx, 'leave_home', label, partner.id, `has yet to tell ${partner.name} where it is`, 'home');
      return;
    }
    offer(ctx, 'found', home.hh === 0 ? 'Move into the empty home' : 'Move into my own lean-to', 36 + pull, home, false);
    return;
  }
  if (r.site && p.beliefs[r.site.id]) return; // the ordinary haul and build options carry it from here
  const stay = stayingReason(w, p);
  if (stay) { addBlocked(ctx, 'leave_home', label, 0, stay, 'home'); return; }
  if (ctx.drives.hunger > 28 || ctx.drives.thirst > 28 || recentFailure(w, p, -1359, 700)) return;
  const near = p.beliefs[hh.homeId] ?? p;
  addOption(ctx, {
    kind: 'plan_site', key: 'leave_home:plan', label: 'Lay out a lean-to of my own', goal: 'a home of my own, near the family', need: null,
    util: (28 + pull) * nightMult(ctx) * weatherMult(ctx), parts: [[r.why, 28 + pull]], eta: 60, targetId: 0, tag: 'build',
    make: () => {
      const spot = findBuildSpot(w, p, 'lean_to', near.x, near.y, 4, 16, 7);
      if (!spot) { noteFailure(w, p, -1359, 'no suitable spot'); return null; }
      return newActivity(w, p, {
        kind: 'plan_site', label: 'Marking out a lean-to of my own', goal: 'a home of my own, near the family', tx: spot.x + 0.5, ty: spot.y + 0.5,
        spotX: spot.x + 0.5, spotY: spot.y + BUILD_DEF.lean_to.h + 0.5, utility: 28 + pull, minCommit: 60, maxTicks: 700,
        data: { type: 'lean_to', sx: spot.x, sy: spot.y, hh: p.hhId, leaving: true },
      });
    },
  });
}

registerHandler('leave_home', {
  availability: 0.3,
  pose: (a) => (a.data.step === 'found' ? 'store' : 'talk'),
  begin(w, p, a) {
    if (!hasLeavingHome(w)) return 'nobody sets up a home of their own under these rules';
    const r = p.leavingHome;
    if (!open(r) || r.from !== p.hhId) return 'the plan has ended';
    a.duration = 24;
    if (a.data.step === 'found') return;
    const q = person(w, a.targetId);
    if (!q || !canHear(w, p, q)) return `${q?.name ?? 'they'} could not listen just then`;
    a.tx = q.x;
    a.ty = q.y;
  },
  work(w, p, a) {
    const r = p.leavingHome, hh = householdById(w, p.hhId);
    if (!hasLeavingHome(w) || !open(r) || !hh || r.from !== hh.id) return 'fail:the plan has ended';
    const step = a.data.step as string;
    const q = step === 'found' ? undefined : person(w, a.targetId);
    if (step !== 'found' && (!q || !inEarshot(w, p, q))) return 'fail:they were interrupted';
    if (++a.progress < a.duration) return 'continue';
    if (step === 'found') return moveIn(w, p, r, hh, a);
    if (!q) return 'fail:they were interrupted';
    if (step === 'ask') {
      if (r.phase !== 'considering' || p.partnerId !== q.id || q.hhId !== p.hhId) return 'fail:things have changed between them';
      say(w, p, 'What if we had a home of our own?', 'say', 120);
      const no = partnerAnswer(w, q, p);
      if (no) { endAttempt(w, p, r, `${q.name} ${no}`); return 'done'; }
      r.phase = 'agreed';
      r.partner = q.id;
      addEvent(w, 'social', `${p.name} and ${q.name} agreed to look for a home of their own (${r.why}).`, [p.id, q.id], p.x, p.y);
      addLog(w, q, 'life', `${p.name} asked me to set up a home together, and I said yes.`);
      return 'done';
    }
    if (step === 'say') {
      if (r.phase === 'looking' || !p.parents.includes(q.id)) return 'fail:it has been said already';
      const stay = stayingReason(w, p);
      if (stay) return `fail:${stay}`;
      const heard = membersOf(w, hh).filter((m) => m !== p && inEarshot(w, p, m, 6));
      say(w, p, 'I mean to set up a home of my own.', 'say', 120);
      const no = parentAnswer(w, q, p);
      for (const m of heard) {
        addLog(w, m, 'life', `${p.name} told us ${p.sex === 'f' ? 'she' : 'he'} means to set up a home of ${own(p)}.`);
        appendRelationHistory(relOf(m, p.id), w.tick, `${p.name} said ${p.sex === 'f' ? 'she' : 'he'} is setting up a home of ${own(p)}`);
      }
      r.told = w.tick;
      r.heard = heard.map((m) => m.id);
      if (no) { endAttempt(w, p, r, `${q.name} ${no}`); return 'done'; }
      r.phase = 'looking';
      r.deadline = w.tick + LEAVING_TRY;
      addEvent(w, 'life', `${p.name} told ${listed(heard.map((m) => m.name))} ${p.sex === 'f' ? 'she' : 'he'} means to leave the ${hh.name} household and set up a home of ${own(p)}: ${r.why}.`, [p.id, ...r.heard], p.x, p.y);
      return 'done';
    }
    const home = newHome(w, p, r);
    if (step !== 'tell' || r.partner !== q.id || !home) return 'fail:there is no home to tell of';
    if (q.beliefs[home.id]?.src !== 'seen') learn(q, { ...home, src: 'told', from: p.id, learned: w.tick });
    r.partnerTold = w.tick;
    addLog(w, q, 'life', `${p.name} told me where our new home is.`);
    return 'done';
  },
});

/** At the door of the new home, with everything checked against the place itself. */
function moveIn(w: World, p: Person, r: LeavingHome, hh: Household, a: Activity): 'done' | `fail:${string}` {
  const home = w.byId.get(a.targetId);
  if (home?.ent !== 'building' || !isHomeType(home.type) || home.condition <= 0) { noteFailure(w, p, a.targetId, 'it is gone'); return 'fail:the home is gone'; }
  if (home.hhId !== 0 && !(home.hhId === hh.id && r.site && hyp(home.x - r.site.x, home.y - r.site.y) < 0.5)) { observe(w, p, home); return 'fail:somebody has already moved in'; }
  if (hh.homeId === home.id) return 'fail:the family needs it';
  const needed = neededAtHome(w, p);
  if (needed) { endAttempt(w, p, r, needed); return 'fail:they are needed at home'; }
  const vacant = home.hhId === 0;
  const partner = r.partner && r.partnerTold && p.partnerId === r.partner ? person(w, r.partner) : undefined;
  const adults = partner?.hhId === hh.id ? [p, partner] : [p];
  const going = [...adults, ...dependants(w, hh, adults)];
  const parents = membersOf(w, hh).filter((m) => adults.some((g) => g.parents.includes(m.id)));
  if (!parents.length) return 'fail:there is no parent left at the old home';
  const settled = splitHousehold(w, going.map((g) => g.id), home);
  settled.homeId = home.id;
  settled.headId = p.id;
  r.phase = 'settled';
  r.ended = w.tick;
  r.household = settled.id;
  r.home = home.id;
  r.parents = parents.filter((m) => p.parents.includes(m.id)).map((m) => m.id);
  const place = vacant ? `an empty ${BUILD_DEF[home.type].label}` : `a new ${BUILD_DEF[home.type].label}`;
  r.outcome = `set up the ${settled.name} household in ${place}`;
  if (r.site && vacant) delete r.site;
  observe(w, p, home);
  // The others agreed to live here or belong to those who did: what they remember of the place is now their own home.
  for (const g of going) if (g !== p && g.beliefs[home.id]) learn(g, { ...g.beliefs[home.id], hh: settled.id });
  onSetUpHome(w, going, hh, settled);
  think(w, p, 'own_home', 8, 3 * DAY, 'has a home of their own');
  const others = going.slice(1).map((g) => g.name);
  addEvent(w, 'life', `${p.name}${others.length ? ` left the ${hh.name} household with ${listed(others)}` : ` left the ${hh.name} household`} and set up the ${settled.name} household in ${place}.`, going.map((g) => g.id), home.x, home.y);
  addLog(w, p, 'life', `Set up a home of my own in ${place}.`);
  return 'done';
}

/** The parents somebody left, for the ordinary look-in (welfare.ts). */
export function parentsLeft(w: World, p: Person): number[] {
  return hasLeavingHome(w) && p.leavingHome?.phase === 'settled' && p.leavingHome.household === p.hhId ? p.leavingHome.parents ?? [] : [];
}
/** Where to look for a parent they moved away from: the old home they remember (optutil.ts whereIs). */
export function oldHomeOf(p: Person, id: number): Belief | undefined {
  const r = p.leavingHome;
  return r?.phase === 'settled' && r.parents?.includes(id) ? p.beliefs[r.fromHome] : undefined;
}
/** They came and found the parent (welfare.ts visit). `said`: the feed already has a line for what they brought. */
export function noteParentVisit(w: World, p: Person, parent: Person, said = false): void {
  if (!parentsLeft(w, p).includes(parent.id)) return;
  const r = p.leavingHome!;
  r.visits = (r.visits ?? 0) + 1;
  r.lastVisit = w.tick;
  think(w, parent, 'child_came', 4, DAY, `${p.name} came to see me`);
  addLog(w, parent, 'social', `${p.name} came home to see me.`);
  if (r.visits === 1 && !said) addEvent(w, 'social', `${p.name} went back to the old home to look in on ${parent.name}.`, [p.id, parent.id], parent.x, parent.y);
}

/** For the inspector: only what the record holds. */
export function describeLeavingHome(w: World, p: Person): string[] {
  const r = p.leavingHome;
  if (!r) return [];
  const day = (t: number) => Math.floor(t / DAY) + 1;
  const who = (ids: number[]) => listed(ids.map((id) => person(w, id)?.name ?? w.deceased.find((d) => d.id === id)?.name ?? `person #${id}`));
  const why = `Reason: ${r.why}.`;
  switch (r.phase) {
    case 'considering': return [`Thinking of a home of ${own(p)} since day ${day(r.since)}; has told nobody. ${why}`];
    case 'agreed': return [`Agreed with ${who([r.partner!])} to look for a home of their own; has yet to tell the family. ${why}`];
    case 'looking': return [`Told ${who(r.heard ?? [])} on day ${day(r.told!)} of setting up a home of ${own(p)}. ${why} ${r.site ? 'Has marked out a lean-to for it.' : 'Has no place for it yet.'} Will give it up after day ${day(r.deadline!)}.`];
    case 'ended': return [`Gave up on a home of ${own(p)} on day ${day(r.ended!)}: ${r.outcome}.`];
    case 'settled': return [`Left the parents' home on day ${day(r.ended!)} and ${r.outcome}. ${why}${r.parents?.length ? ` Has been back to look in on ${who(r.parents)} ${r.visits ?? 0} ${r.visits === 1 ? 'time' : 'times'}.` : ''}`];
  }
}

/** What a save may hold; anything else is refused on loading. */
export function validateLeavingHome(w: World): void {
  const id = (n: unknown) => Number.isSafeInteger(n) && (n as number) > 0;
  const past = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= w.tick;
  const ids = (n: unknown) => Array.isArray(n) && n.length <= 40 && n.every(id) && new Set(n).size === n.length;
  const allowed = w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_359_FROM);
  const maybe = (v: unknown, ok: (n: unknown) => boolean) => v === undefined || ok(v);
  const looking = new Set<number>();
  for (const p of w.persons) {
    const r = p.leavingHome;
    if (r !== undefined) {
      if (!allowed || !r || typeof r !== 'object' || !['considering', 'agreed', 'looking', 'settled', 'ended'].includes(r.phase) || !['sore', 'partner', 'crowded', 'hope'].includes(r.reason)
        || typeof r.why !== 'string' || r.why.length > 300 || !past(r.since) || !id(r.from) || !Number.isSafeInteger(r.fromHome) || r.fromHome < 0
        || !maybe(r.partner, id) || r.partner === p.id || !maybe(r.partnerTold, past) || !maybe(r.told, past) || !maybe(r.heard, ids) || !maybe(r.deadline, (n) => Number.isSafeInteger(n) && (n as number) <= w.tick + LEAVING_TRY)
        || (r.site !== undefined && (!r.site || !id(r.site.id) || !Number.isInteger(r.site.x) || !Number.isInteger(r.site.y) || r.site.x < 0 || r.site.y < 0 || r.site.x >= w.W || r.site.y >= w.H))
        || !maybe(r.ended, past) || !maybe(r.household, id) || !maybe(r.home, id) || !maybe(r.parents, ids) || !maybe(r.visits, id) || !maybe(r.lastVisit, past) || (r.outcome !== undefined && (typeof r.outcome !== 'string' || r.outcome.length > 300))
        || (r.phase === 'agreed' && !r.partner) || (r.phase === 'looking' && (r.told === undefined || r.heard === undefined || r.deadline === undefined))
        || (['settled', 'ended'].includes(r.phase) && (r.ended === undefined || r.outcome === undefined)) || (r.phase === 'settled' && (!r.household || !r.home || !r.parents)))
        throw new Error('Invalid leaving-home record');
      if (r.phase === 'looking' && r.from === p.hhId) {
        if (looking.has(r.from)) throw new Error('Invalid leaving-home record');
        looking.add(r.from);
      }
    }
    for (const a of [p.activity, p.suspended]) {
      if (a?.kind === 'leave_home' && (!allowed || !['ask', 'say', 'tell', 'found'].includes(a.data.step))) throw new Error('Invalid leaving-home step');
      if (a?.data.leaving !== undefined && (!allowed || a.kind !== 'plan_site' || a.data.leaving !== true)) throw new Error('Invalid leaving-home layout');
    }
  }
}
