// Rules 302: hide and seek is played, and games are spoken in order. Two separately switched parts after the rules-162 pattern, on the
// owner's report of 1 December 2026 (children playing hide and seek do not run off and hide; people give wrong or repeated answers).
//
// What stood before (play.ts, rules 211; childhood.ts): every game between two children is the same 120 ticks of standing together in
// one conversation. Two lines alternate every 20 ticks, so in an ordinary 10-day world 48 of 56 games had a child say the same line two
// or three times, and in hide and seek the child who said "I will hide" then said "Ready or not, here I come". A thank-you queued a
// few ticks after a gift was spoken whoever the receiver was talking to by then, a place tip was said at the end of a game or a
// practice, the reply to a remark about the weather was drawn from the same few lines and was often the same line, and the ask of a
// neighbour for food had one wording.
//
// hide   Hide and seek with a place to hide is played on foot, inside the same conversation and the same two 'converse' activities.
//        The one asked hides first. The hider runs (the pace fleeing and a reunion use) to a spot beside a building they hold a belief
//        of (a house, a hut, a well, a paddock's fence: any building but a fire) that stands between the spot and the one counting, 3 to HIDE_REACH
//        tiles from the counting place; the nearest such spot to the hider is taken, by the ordinary path. The seeker stays and counts
//        with covered eyes for as long as that run is expected to take, then runs to the far side of the buildings the SEEKER holds
//        beliefs of, nearest first, and finds the hider on a clear line of sight within what they can see just then, or within
//        FIND_NEAR tiles. Out of places or out of time the seeker gives up and the hider comes out to them. They meet, swap once, and
//        after the second round the game ends with the pay, mood, company and once-a-day limit of every game (childhood.ts
//        finishChildTime, unchanged). With no place to hide known, either child indoors, or the part off, the game is the old standing
//        one. A need, a danger, sleep or the dark ends it as it ends any childhood time; it also ends if they get HIDE_FAR tiles apart.
//        The simplification, plainly: the hider reads the real ground beside a building they know of (which tiles can be stood on and
//        what stands between), as anybody walking up to it would see; a building that is gone gives no spot.
// lines  Each game has a short sequence of lines, each said once by the child whose line it is (play.ts gameScript). A thank-you queued
//        for later is held while the speaker is talking with somebody else and dropped if still held THANKS_HOLD ticks on; the
//        thank-you said at once for a kept promise is not said into a talk with somebody else (the queued one follows). No place tip
//        is spoken at the end of a childhood time (the news itself still passes). A reply to small talk differs from the line it
//        answers. The ask of a neighbour for food has four wordings.
//
// Speech is not in the world hash but it is saved (Person.speech, World.delayed), and the continuation pins digest the save, so the
// lines part is gated with the rules number as the game is. Saved: ChildhoodSession.hide, an optional `to` on a delayed bubble.
// Rules 301 and earlier, authored worlds and a part switched off keep the old behaviour.
import { addLog } from './events';
import { findPath } from './pathfinding';
import { senseRadius } from './perception';
import { isWalkable } from './registry';
import { runsRulesVersion } from './rulesversion';
import { T } from './types';
import type { Activity, Belief, Conversation, Person, World } from './types';
import { hyp } from './util';

const on = { hide: true, lines: true };
export type HideSeekPart = keyof typeof on;
export const HIDE_SEEK_PARTS = Object.keys(on) as HideSeekPart[];
/** Lab switches (never saved or hashed): one part, or with no part both. */
export const hideSeekPartOn = (part: HideSeekPart): boolean => on[part];
export function setHideSeek(enabled: boolean, part?: HideSeekPart): void {
  if (part) on[part] = enabled;
  else for (const k of HIDE_SEEK_PARTS) on[k] = enabled;
}
export const HIDE_SEEK_FROM = 302;
const rich302 = (w: World): boolean => w.settings.dynamics === 'rich' && runsRulesVersion(w, HIDE_SEEK_FROM);
export const hasRealHide = (w: World): boolean => on.hide && rich302(w);
export const hasSpokenOrder = (w: World): boolean => on.lines && rich302(w);

/** how far from the counting place a hiding spot may be, and the least */
export const HIDE_REACH = 10;
export const HIDE_NEAR = 3;
/** and the least the hider has to go to it */
export const HIDE_RUN = 2;
/** the two are no longer playing together past this */
export const HIDE_FAR = 16;
/** the seeker finds the hider this close whatever stands between, or on a clear line within this (and what they can see just then) */
export const FIND_NEAR = 2.2;
export const FIND_SIGHT = 7;
/** the longest a whole game may take, a count, a search and a walk to meet */
export const HIDE_MAX = 600;
export const COUNT_MIN = 30;
export const COUNT_MAX = 110;
/** how far into the count the counting is heard */
export const COUNT_SAY = 20;
export const SEEK_MAX = 170;
export const MEET_MAX = 120;
/** a queued thank-you held through a talk with somebody else is dropped this long after it was due */
export const THANKS_HOLD = 150;

export interface HideState {
  round: 0 | 1;
  hider: number;
  phase: 'count' | 'seek' | 'meet';
  /** the tick this round began */
  since: number;
  /** the tick this phase ends on its own */
  until: number;
  /** where the seeker counts */
  ox: number;
  oy: number;
  /** the building hidden behind: the hider's belief of it, and what kind it is */
  place: number;
  behind: string;
  /** buildings the seeker has looked behind this round */
  tried: number[];
  found?: 'seen' | 'near' | 'gave up';
  /** the game was played out; without this a game that ran out of time counts for nothing */
  over?: true;
}

/** No solid tile stands strictly between the two points (the tiles they stand on do not count). */
export function clearLine(w: World, x0: number, y0: number, x1: number, y1: number): boolean {
  const d = hyp(x1 - x0, y1 - y0), n = Math.ceil(d / 0.25);
  const a = Math.floor(y0) * w.W + Math.floor(x0), b = Math.floor(y1) * w.W + Math.floor(x1);
  for (let i = 1; i < n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n, t = Math.floor(y) * w.W + Math.floor(x);
    if (t !== a && t !== b && w.solid[t]) return false;
  }
  return true;
}

const pathLength = (x: number, y: number, path: number[]): number => {
  let n = 0;
  for (let i = 0; i < path.length; i += 2) { n += hyp(path[i] - x, path[i + 1] - y); x = path[i]; y = path[i + 1]; }
  return n;
};

/** The buildings this person holds a belief of, near the counting place, in a fixed order. */
function knownBuildings(p: Person, ox: number, oy: number): Belief[] {
  const out: Belief[] = [];
  for (const b of Object.values(p.beliefs)) if (b.kind === 'building' && b.btype !== 'fire' && hyp(b.x - ox, b.y - oy) <= HIDE_REACH + 3) out.push(b); // nobody hides behind a fire
  return out.sort((m, n) => m.id - n.id);
}

/** Somewhere this person believes a danger is, lately, near the spot. */
function dangerKnownNear(w: World, p: Person, x: number, y: number): boolean {
  for (const b of Object.values(p.beliefs)) if (b.kind === 'danger' && w.tick - b.seen < 2400 && hyp(b.x - x, b.y - y) < 12) return true;
  return false;
}

/**
 * The standing spots beside one known building that it hides from the counting place: open ground touching the building, HIDE_NEAR to
 * HIDE_REACH tiles from the counting place, with the line from there blocked. Nearest to `p` first; ties by tile.
 */
function spotsBehind(w: World, p: Person, b: Belief, ox: number, oy: number): { x: number; y: number; d: number; t: number }[] {
  const out: { x: number; y: number; d: number; t: number }[] = [];
  const bx = Math.floor(b.x), by = Math.floor(b.y);
  for (let ty = by - 4; ty <= by + 4; ty++) for (let tx = bx - 4; tx <= bx + 4; tx++) {
    if (tx < 2 || ty < 2 || tx >= w.W - 2 || ty >= w.H - 2 || !isWalkable(w, tx, ty)) continue;
    const t = ty * w.W + tx;
    if (w.terrain[t] === T.SHALLOW) continue;
    let touches = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (ty + dy) * w.W + tx + dx; if (w.solid[n] && w.occ[n] === b.id) touches = true; }
    if (!touches) continue;
    const x = tx + 0.5, y = ty + 0.5, far = hyp(x - ox, y - oy);
    if (far < HIDE_NEAR || far > HIDE_REACH || clearLine(w, ox, oy, x, y)) continue;
    out.push({ x, y, d: hyp(x - p.x, y - p.y), t });
  }
  return out.sort((m, n) => m.d - n.d || m.t - n.t);
}

/** Where `hider` would hide from somebody counting at (ox, oy): the nearest reachable spot behind a building they know of, or null. */
export function hidingSpot(w: World, hider: Person, ox: number, oy: number): { x: number; y: number; place: number; behind: string } | null {
  const all: { x: number; y: number; d: number; t: number; b: Belief }[] = [];
  for (const b of knownBuildings(hider, ox, oy)) for (const s of spotsBehind(w, hider, b, ox, oy)) all.push({ ...s, b });
  all.sort((m, n) => m.d - n.d || m.t - n.t || m.b.id - n.b.id);
  let tries = 0;
  for (const s of all) {
    if (s.d < HIDE_RUN || dangerKnownNear(w, hider, s.x, s.y)) continue; // a spot the hider is all but standing on is no running off
    if (++tries > 4) break;
    const path = findPath(w, hider.x, hider.y, s.x, s.y, { exact: { x: s.x, y: s.y }, caller: 'hide' });
    if (path && pathLength(hider.x, hider.y, path) <= HIDE_REACH * 2) return { x: s.x, y: s.y, place: s.b.id, behind: s.b.btype ?? 'building' };
  }
  return null;
}

/** Send a 'converse' activity walking to a spot by the ordinary travel step; it is at work again when it arrives. */
function sendWalking(p: Person, a: Activity, x: number, y: number, run: boolean): void {
  a.phase = 'travel';
  a.spotX = x; a.spotY = y;
  a.path = []; a.pi = 0; a.pathTries = 0; a.stuck = 0;
  a.data.run = run;
  a.data.hideLeg = true; // activities.ts stepTravel: this walk is to a place, not after the person the talk was begun with
  p.pose = run ? 'run' : 'walk';
}

const article = (s: string): string => s.replace(/_/g, ' ');

/** Begin a round with `hider` hiding from `seeker`, who counts where they stand. False: the hider knows nowhere to hide from here. */
function beginRound(w: World, c: Conversation, hider: Person, seeker: Person, round: 0 | 1): boolean {
  const s = c.childhood!;
  if (!hider.activity || !seeker.activity || hider.indoors || seeker.indoors) return false;
  const spot = hidingSpot(w, hider, seeker.x, seeker.y);
  if (!spot) return false;
  const walk = Math.ceil((hyp(spot.x - hider.x, spot.y - hider.y) * 1.3) / 0.13) + 8;
  s.hide = { round, hider: hider.id, phase: 'count', since: w.tick, until: w.tick + Math.max(COUNT_MIN, Math.min(COUNT_MAX, walk)), ox: seeker.x, oy: seeker.y, place: spot.place, behind: spot.behind, tried: [] };
  sendWalking(hider, hider.activity, spot.x, spot.y, true);
  hider.activity.label = `Hiding from ${seeker.name} behind the ${article(spot.behind)}`;
  seeker.activity.label = `Counting while ${hider.name} hides`;
  if (seeker.activity.phase === 'travel') { seeker.activity.phase = 'work'; seeker.activity.path = []; seeker.activity.pi = 0; seeker.pose = 'talk'; }
  addLog(w, hider, 'social', `Ran to hide from ${seeker.name} behind the ${article(spot.behind)}.`);
  return true;
}

/** The game has been agreed (childhood.ts beginChildTime): `b`, the one asked, hides first. False: play it standing, as before. */
export function beginHide(w: World, c: Conversation, a: Person, b: Person): boolean {
  const s = c.childhood;
  if (!hasRealHide(w) || !s || !beginRound(w, c, b, a, 0)) return false;
  s.until = w.tick + HIDE_MAX;
  // the two talks last as long as the game may (social.ts openConversation gives a talk 500 ticks)
  for (const p of [a, b]) if (p.activity) p.activity.expire = Math.max(p.activity.expire, s.until + 60);
  return true;
}

/** How far apart a childhood time lets the two be: a game of hide and seek under way lets them be HIDE_FAR apart. */
export const hideApart = (c: Conversation): number => (c.childhood?.hide && c.childhood.outcome === 'sharing' ? HIDE_FAR : 3);

/**
 * One tick of a game of hide and seek under way (childhood.ts childTurn, every shared tick). Returns a line to say, or null.
 * The game is over when it sets the session's `until` to now; childhood.ts finishChildTime then settles it as any game.
 */
export function hideTurn(w: World, c: Conversation, a: Person, b: Person): { p: Person; text: string } | null {
  const s = c.childhood!, h = s.hide!;
  const hider = h.hider === a.id ? a : b, seeker = hider === a ? b : a;
  const ha = hider.activity, sa = seeker.activity;
  if (!ha || !sa) return null;
  const apart = hyp(hider.x - seeker.x, hider.y - seeker.y);
  if (h.phase === 'count') {
    if (w.tick < h.until) return w.tick === h.since + COUNT_SAY ? { p: seeker, text: 'One, two, three, four, five…' } : null;
    h.phase = 'seek';
    h.until = w.tick + SEEK_MAX;
    sa.label = `Looking for ${hider.name}`;
    return { p: seeker, text: 'Ready or not, here I come.' };
  }
  if (h.phase === 'seek') {
    const seen = apart <= FIND_NEAR ? 'near' : apart <= Math.min(FIND_SIGHT, senseRadius(w, seeker)) && clearLine(w, seeker.x, seeker.y, hider.x, hider.y) ? 'seen' : null;
    if (seen) {
      h.found = seen;
      h.phase = 'meet';
      h.until = w.tick + MEET_MAX;
      if (ha.phase === 'travel') { ha.phase = 'work'; ha.path = []; ha.pi = 0; hider.pose = 'talk'; } // caught on the way
      sendWalking(seeker, sa, hider.x, hider.y, true);
      sa.label = `Found ${hider.name} behind the ${article(h.behind)}`;
      ha.label = `Found by ${seeker.name}`;
      addLog(w, seeker, 'social', `Found ${hider.name} hiding behind the ${article(h.behind)}.`);
      return { p: seeker, text: h.round === 0 ? 'Found you! My turn to hide.' : 'Found you! That was a good game.' };
    }
    if (sa.phase === 'travel' && w.tick < h.until) return null;
    // at a place and nobody there: on to the next building the seeker knows of, nearest first
    let next: { x: number; y: number; d: number; id: number } | null = null;
    if (w.tick < h.until) {
      for (const k of knownBuildings(seeker, h.ox, h.oy)) {
        if (h.tried.includes(k.id)) continue;
        const spot = spotsBehind(w, seeker, k, h.ox, h.oy)[0];
        if (spot && (!next || spot.d < next.d)) next = { x: spot.x, y: spot.y, d: spot.d, id: k.id };
      }
    }
    if (next) {
      h.tried.push(next.id);
      sendWalking(seeker, sa, next.x, next.y, true);
      return null;
    }
    h.found = 'gave up';
    h.phase = 'meet';
    h.until = w.tick + MEET_MAX;
    if (sa.phase === 'travel') { sa.phase = 'work'; sa.path = []; sa.pi = 0; seeker.pose = 'talk'; }
    sendWalking(hider, ha, seeker.x, seeker.y, true);
    ha.label = `Coming out of hiding to ${seeker.name}`;
    addLog(w, seeker, 'social', `Could not find ${hider.name} and gave up.`);
    return { p: seeker, text: 'I give up. Come out!' };
  }
  // meet: the one who found runs up, or the one who was not found comes out
  const mover = h.found === 'gave up' ? hider : seeker, ma = mover.activity!;
  if (apart > FIND_NEAR && ma.phase === 'travel' && w.tick < h.until) return null;
  if (apart > 3) { s.until = w.tick; return null; } // they never met: not played out, so childhood.ts finishChildTime counts no game
  for (const p of [a, b]) if (p.activity?.phase === 'travel') { p.activity.phase = 'work'; p.activity.path = []; p.activity.pi = 0; p.pose = 'talk'; }
  const gaveUp = h.found === 'gave up';
  if (h.round === 0 && w.tick + COUNT_MIN + 40 < s.until && beginRound(w, c, seeker, hider, 1)) return gaveUp ? { p: hider, text: 'Here I am! Now you hide.' } : null;
  // played out (or nowhere for the second to hide): the game is settled now
  for (const [p, q] of [[a, b], [b, a]] as [Person, Person][]) if (p.activity) p.activity.label = `Hide and seek with ${q.name}`;
  h.over = true;
  s.until = w.tick;
  return gaveUp ? { p: hider, text: 'Here I am!' } : null;
}

/** What a save may hold of a game under way; anything else is refused on loading (childhood.ts validateChildhood). */
export function validHideState(w: World, c: Conversation, h: HideState): boolean {
  return rich302(w) && c.purpose === 'play_together' && c.childhood?.game === 'hide' && (h.round === 0 || h.round === 1) && (h.hider === c.a || h.hider === c.b)
    && (h.phase === 'count' || h.phase === 'seek' || h.phase === 'meet') && Number.isSafeInteger(h.since) && h.since >= 0 && h.since <= w.tick && Number.isSafeInteger(h.until) && h.until >= 0 && h.until <= w.tick + SEEK_MAX
    && Number.isFinite(h.ox) && Number.isFinite(h.oy) && Number.isSafeInteger(h.place) && typeof h.behind === 'string' && Array.isArray(h.tried) && h.tried.every((n) => Number.isSafeInteger(n))
    && (h.found === undefined || h.found === 'seen' || h.found === 'near' || h.found === 'gave up') && (h.over === undefined || h.over === true);
}
