// Rules 314 (`docs/SOCIAL_GRAVITY.md`): social gravity. A small, gated pull toward people a villager already
// knows, on top of the pulls that already exist. It does not replace them.
//
// What already stood, and is left to own its own case:
//   crewNudge (crews.ts, +4) when a crew-mate is at the same gather, build, operate, attend or hunt.
//   The evening fire's own draw for people already sitting (evening_fire.ts, FIRE_DRAW_EACH).
//   Quiet company easing needs.social with no choice and, before 314, no relation note (quiet_company.ts).
//   A gift's lasting affinity, trust and debt (social.ts onGift). Debt already raises willingness.
//   An elder's continuing company (companionship.ts companyReason), chat only.
//
// From 314, in a rich world, three small additions:
//   work     a gather, craft or build whose believed place is within COWORK_REACH of a seen household
//            member, teacher or pupil, friend, or someone a recent kindness ties them to, is worth COWORK_PULL
//            more. Once per option. Not added when crewNudge already applies.
//   table    a household meal or a meal at the fire that is already gathering or being eaten can be sat down
//            into before hunger is critical. An invitation from the same household, or to the fire, is a little
//            easier to accept while the guest is not yet hungry (MEAL_JOIN_EASE), and that ease is not added on
//            top of the ease they already get once they are hungry.
//   warmth   food or water brought to someone sick or exhausted, a tool lent, or quiet company when one of the
//            two has had a hard day, leaves Relation.favorWarmth for FAVOR_LIFE. It makes that pair a little
//            more likely to seek each other out, and then it is gone. Sitting quietly every tick does not keep
//            renewing it the same day.
//
// Nothing is drawn. The lab arm is `rich-no-social-gravity`. Rules 313 and earlier, authored worlds, and the
// switch thrown write nothing and add nothing.
import { CRITICAL, DAY } from './constants';
import { crewNudge } from './crews';
import { isEveningFor } from './evening_fire';
import { hasMeetingKnowledge } from './meeting_knowledge';
import { hasRelationshipContinuity } from './relationship_continuity';
import { appendRelationHistory, relOf } from './relations';
import { notedRelations } from './relation_list';
import { AUDIT_LINKS_FROM, runsRulesVersion } from './rulesversion';
import type { Ctx, Option } from './optutil';
import type { Meal, Person, World } from './types';

export const GRAVITY_FROM = 314;
/** Below the crew's own +4, and added only when that nudge is 0. */
export const COWORK_PULL = 3;
export const COWORK_REACH = 6;
/** A walk-up to a meal already under way. It loses to a real meal in the pack. */
export const MEAL_JOIN = 11;
export const MEAL_SEE = 12;
/** Added only while hunger is still at or above 70, so it does not stack on the existing +0.18. */
export const MEAL_JOIN_EASE = 0.08;
/** Evening fire or hearth, only when nobody is already counted as sitting there. */
export const DUSK_PULL = 3;
export const FAVOR_STRENGTH = 4;
export const FAVOR_LIFE = 3 * DAY;
/** The same line the meal code already uses for a pressing tiredness. */
export const HARD_ENERGY = 40;

let enabled = true;
export const socialGravityOn = (): boolean => enabled;
/** Lab switch `rich-no-social-gravity` (never saved or hashed). */
export function setSocialGravity(on: boolean): void { enabled = on; }
export const hasSocialGravity = (w: World): boolean => enabled && w.settings.dynamics === 'rich' && runsRulesVersion(w, GRAVITY_FROM);

const TIE_REASON = {
  household: 'beside someone from my household',
  apprentice: 'beside my teacher or my pupil',
  friend: 'beside a friend',
  warmth: 'beside someone a recent kindness ties me to',
} as const;
type Tie = keyof typeof TIE_REASON;
const TIE_RANK: Record<Tie, number> = { household: 0, apprentice: 1, friend: 2, warmth: 3 };

export function hardDay(p: Person): boolean {
  return p.needs.energy < HARD_ENERGY || p.illness !== undefined || p.injury !== undefined;
}

/** How much a recent kindness still draws this person toward the other. 0 once it has lapsed. */
export function favorSeek(w: World, p: Person, otherId: number): number {
  if (!hasSocialGravity(w)) return 0;
  const note = p.relations[otherId]?.favorWarmth;
  if (!note || w.tick >= note.until) return 0;
  const left = (note.until - w.tick) / FAVOR_LIFE;
  return Math.max(1, Math.round(note.strength * left));
}

function remember(p: Person, otherId: number, tick: number): void {
  const held = p.relations[otherId]?.favorWarmth;
  if (held && held.until > tick + 2 * DAY) return;
  relOf(p, otherId).favorWarmth = { until: tick + FAVOR_LIFE, strength: FAVOR_STRENGTH };
}

/** Both sides remember. A note already fresh for two more days is left as it is. */
export function noteFavorWarmth(w: World, a: Person, b: Person): void {
  if (!hasSocialGravity(w) || a.id === b.id || !a.alive || !b.alive) return;
  remember(a, b.id, w.tick);
  remember(b, a.id, w.tick);
}

/** Food or water, and only when the receiver is sick, hurt, or exhausted. A gift to someone well writes nothing. */
export function noteCareWarmth(w: World, giver: Person, receiver: Person): void {
  if (!hasSocialGravity(w) || !hardDay(receiver)) return;
  noteFavorWarmth(w, giver, receiver);
}

/** Quiet company. The ease of company is unchanged; the note is only after a hard day, and at most once that day. */
export function noteQuietWarmth(w: World, a: Person, b: Person): void {
  if (!hasSocialGravity(w) || (!hardDay(a) && !hardDay(b))) return;
  noteFavorWarmth(w, a, b);
}

export function socialGravityStep(w: World): void {
  if (!hasSocialGravity(w)) return;
  for (const p of w.persons) for (const r of notedRelations(p).warmth) {
    if (!r.favorWarmth || w.tick < r.favorWarmth.until) continue;
    delete r.favorWarmth;
    if (runsRulesVersion(w, AUDIT_LINKS_FROM)) {
      if (!hasRelationshipContinuity(w)) r.lastMet = w.tick; // as adjustRel does; from continuity on, a note is not a meeting
      appendRelationHistory(r, w.tick, 'a recent kindness wore off');
    }
  }
}

export function validateSocialGravity(w: World): void {
  const eligible = w.settings.dynamics === 'rich' && runsRulesVersion(w, GRAVITY_FROM);
  for (const p of w.persons) for (const r of Object.values(p.relations)) {
    const note = r.favorWarmth;
    if (note === undefined) continue;
    // Cleanup precedes tick++. At equality the note has zero effect, but the next
    // step still owns its removal and relationship audit. Preserve it on load.
    if (!eligible || !note || Object.keys(note).length !== 2 || !Number.isSafeInteger(note.until) || !Number.isSafeInteger(note.strength) || note.strength !== FAVOR_STRENGTH || note.until < w.tick || note.until > w.tick + FAVOR_LIFE) {
      throw new Error(eligible ? 'Invalid favor warmth' : 'Unsupported social gravity');
    }
  }
}

function tieOf(w: World, p: Person, q: Person): Tie | null {
  if (!q.alive || q.id === p.id) return null;
  if (p.hhId !== 0 && q.hhId === p.hhId) return 'household';
  if (p.apprentice?.master === q.id || q.apprentice?.master === p.id) return 'apprentice';
  const rel = p.relations[q.id];
  if (rel && rel.affinity >= 20 && rel.avoidUntil <= w.tick && !rel.deathKnown) return 'friend';
  if (favorSeek(w, p, q.id) > 0) return 'warmth';
  return null;
}

/** The closest kind of tie standing within reach of a believed place, using where they were seen. */
function tieNear(ctx: Ctx, x: number, y: number): string | null {
  let best = 99;
  let reason: string | null = null;
  for (const s of ctx.seenPersons) {
    if (Math.hypot(s.x - x, s.y - y) > COWORK_REACH) continue;
    const e = ctx.world.byId.get(s.id);
    if (!e || e.ent !== 'person') continue;
    const tie = tieOf(ctx.world, ctx.p, e);
    if (!tie || TIE_RANK[tie] >= best) continue;
    best = TIE_RANK[tie];
    reason = TIE_REASON[tie];
    if (best === 0) break;
  }
  return reason;
}

function workKind(o: Option): boolean {
  return o.kind === 'gather' || o.kind === 'craft' || o.kind === 'build';
}

function duskKind(o: Option): boolean {
  return o.key === 'evening:fire' || (o.kind === 'fuel_fire' && o.tag === 'fire');
}

/**
 * The flat pull for this option. 0 unless the world is eligible. Sets `gravityReason` when it applies.
 * The caller adds it inside the ranked score, and skips it when the lab is choosing at random.
 */
export function gravityPull(ctx: Ctx, o: Option): number {
  const { world, p } = ctx;
  if (!hasSocialGravity(world)) return 0;
  const work = workKind(o);
  const dusk = !work && duskKind(o);
  if (!work && !dusk) return 0;
  if (work && crewNudge(world, p, o) !== 0) return 0;
  if (dusk) {
    if (!isEveningFor(world, p)) return 0;
    if (o.parts.some(([name]) => name === 'somebody is sitting there' || name === 'people are sitting there')) return 0;
  }
  const belief = p.beliefs[o.targetId];
  if (!belief || !Number.isFinite(belief.x) || !Number.isFinite(belief.y)) return 0;
  const reason = tieNear(ctx, belief.x, belief.y);
  if (!reason) return 0;
  o.gravityReason = reason;
  return work ? COWORK_PULL : DUSK_PULL;
}

/** Ease for an invitation the guest is not yet hungry for. 0 once hunger is already under 70, and 0 when they are critical. */
export function mealJoinEase(w: World, host: Person, guest: Person, m: Meal): number {
  if (!hasSocialGravity(w) || guest.needs.hunger < 70 || guest.needs.hunger < CRITICAL.hunger) return 0;
  const household = host.hhId !== 0 && guest.hhId === host.hhId;
  if (!household && m.placeName !== 'the fire') return 0;
  return MEAL_JOIN_EASE;
}

function alreadyPromised(w: World, p: Person): boolean {
  for (const m of w.meals) {
    if (m.status === 'done' || m.status === 'cancelled') continue;
    if (hasMeetingKnowledge(w)) {
      const k = m.heard?.[p.id];
      if (k && k.reply !== 'pending' && k.reply !== 'refused' && !k.ended) return true;
    } else if (m.host === p.id || m.accepted.includes(p.id)) return true;
  }
  return false;
}

function canSeat(w: World, p: Person, m: Meal): boolean {
  if (!hasSocialGravity(w) || p.id === m.host || m.arrived.includes(p.id) || m.missed[p.id]) return false;
  if (m.status !== 'gathering' && m.status !== 'eating') return false;
  if (m.invited.length >= 4 && !m.invited.includes(p.id)) return false;
  if (!hasMeetingKnowledge(w)) return true;
  const host = m.heard?.[m.host];
  if (!host || host.reply !== 'hosting' || host.ended) return false;
  const guest = m.heard?.[p.id];
  if (guest && (guest.reply === 'refused' || guest.ended)) return false;
  if ((host.invited.length >= 4 && !host.invited.includes(p.id)) || (host.accepted.length >= 4 && !host.accepted.includes(p.id))) return false;
  const heard = m.heard ?? {};
  if (Object.keys(heard).length >= 5 && !heard[p.id]) return false;
  return true;
}

/** A household or fire meal already gathering or being eaten, seen through someone sitting down to it. */
export function startingMeal(ctx: Ctx): Meal | null {
  const { world, p } = ctx;
  if (!hasSocialGravity(world) || p.needs.hunger < CRITICAL.hunger || alreadyPromised(world, p)) return null;
  for (const s of ctx.seenPersons) {
    if (s.act !== 'host_meal' && s.act !== 'attend_meal') continue;
    if (Math.hypot(s.x - p.x, s.y - p.y) > MEAL_SEE) continue;
    const q = world.byId.get(s.id);
    if (!q || q.ent !== 'person' || !q.alive) continue;
    const housemate = p.hhId !== 0 && q.hhId === p.hhId;
    for (const m of world.meals) {
      if (m.status !== 'gathering' && m.status !== 'eating') continue;
      if (m.host !== s.id && !m.arrived.includes(s.id) && !m.accepted.includes(s.id)) continue;
      if (!housemate && m.placeName !== 'the fire') continue;
      if (!canSeat(world, p, m)) continue;
      return m;
    }
  }
  return null;
}

/** Sit into a meal that has already started. Writes the heard record the meal already requires, and moves no food. */
export function seatAtStartingMeal(w: World, p: Person, m: Meal): boolean {
  if (!canSeat(w, p, m)) return false;
  if (!m.invited.includes(p.id)) m.invited.push(p.id);
  if (!m.accepted.includes(p.id)) m.accepted.push(p.id);
  m.reserved = m.accepted.length;
  if (!hasMeetingKnowledge(w)) return true;
  const records = m.heard ?? (m.heard = {});
  const host = records[m.host];
  if (!host.invited.includes(p.id)) host.invited.push(p.id);
  if (!host.accepted.includes(p.id)) host.accepted.push(p.id);
  const who = w.byId.get(m.host);
  records[p.id] = {
    hostName: host.hostName || (who && who.ent === 'person' ? who.name : 'them'),
    placeId: m.placeId,
    placeName: m.placeName,
    x: m.x,
    y: m.y,
    at: m.at,
    heardAt: w.tick,
    from: m.host,
    reply: 'accepted',
    invited: [],
    accepted: [],
  };
  return true;
}
