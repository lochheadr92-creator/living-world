// Rules 324: who knows a gathering is on (docs/PLAN_GATHERING_KNOWLEDGE_324.md).
// A gathering the engine has called or opened is a fact about the world. Nobody knows it until they learn it: by being the one it is
// for (organiser), by being told by an organiser (invited) or by anyone who knows (told), or by being physically there while it is open
// (saw). The person keeps what they learned, at most four, and every attendance decision reads that record, never the world list.
import { DAY } from './constants';
import { addLog } from './events';
import { isRich } from './mood';
import { hashUnit } from './rng';
import { stageOf } from './people';
import { GATHERING_KNOWLEDGE_VERSION_FROM as GATHERING_KNOWLEDGE_FROM, runsRulesVersion } from './rulesversion';
import { presentAt } from './market_contact';
import { isNamingMother } from './naming';
import { isComingOfAge } from './coming_of_age';
import { withinHearing } from './death_knowledge';
import { tellBelief } from './news';
import type { Occasion, OccasionKind, Person, World } from './types';

export const KNOWN_GATHERINGS_MAX = 4;
/** an entry is kept this long after the gathering ends, then dropped */
export const KNOWN_GATHERING_KEEP = DAY;
export const GATHERING_ROUTES = ['organiser', 'invited', 'saw', 'told'] as const;
export type GatheringRoute = (typeof GATHERING_ROUTES)[number];
export const GATHERING_KINDS: readonly OccasionKind[] = ['funeral', 'wedding', 'feast', 'harvest', 'market', 'supper', 'frost', 'craft'];

/** what one person knows of one gathering: its place and time as they understand them, and how they came to know */
export interface KnownGathering {
  id: number;
  kind: OccasionKind;
  placeId: number;
  x: number;
  y: number;
  at: number;
  until: number;
  learned: number;
  route: GatheringRoute;
  /** who told them (0 when nobody did) */
  via: number;
}

let enabled = true;
export const gatheringKnowledgeOn = (): boolean => enabled;
export function setGatheringKnowledge(on: boolean): void { enabled = on; }
export const hasGatheringKnowledge = (w: World): boolean => enabled && isRich(w) && runsRulesVersion(w, GATHERING_KNOWLEDGE_FROM);

/** Counters for the measurement. Not saved, not hashed, never read by a decision. */
export interface GatheringKnowledgeStats {
  learned: Record<GatheringRoute, number>;
  evictedUpcoming: number;
  evictedByOccasion: Record<number, number>;
  droppedNew: number;
}
const stats = new WeakMap<World, GatheringKnowledgeStats>();
export function gatheringKnowledgeStats(w: World): GatheringKnowledgeStats {
  let s = stats.get(w);
  if (!s) { s = { learned: { organiser: 0, invited: 0, saw: 0, told: 0 }, evictedUpcoming: 0, evictedByOccasion: {}, droppedNew: 0 }; stats.set(w, s); }
  return s;
}

/** the person's own record of a gathering, or undefined */
export function knownGathering(p: Person, occasionId: number): KnownGathering | undefined {
  return p.knownGatherings?.find((e) => e.id === occasionId);
}

/** learned at or before this tick, and not yet over by the person's own understanding of when it ends */
export function knowsGathering(p: Person, occasionId: number, tick: number): KnownGathering | undefined {
  const e = knownGathering(p, occasionId);
  return e && e.learned <= tick && tick <= e.until ? e : undefined;
}

/**
 * Record a gathering for one person. Returns false when it is already known or when the person's four entries are all for
 * gatherings nearer in time than this one. At the cap the entry furthest in the future goes, an ended one first.
 */
export function learnGathering(w: World, p: Person, o: Occasion, route: GatheringRoute, via = 0): boolean {
  if (!hasGatheringKnowledge(w) || !p.alive || o.kind === 'funeral' || o.status === 'done') return false;
  const list = p.knownGatherings ?? [];
  if (list.some((e) => e.id === o.id)) return false;
  const st = gatheringKnowledgeStats(w);
  const entry: KnownGathering = { id: o.id, kind: o.kind, placeId: o.placeId, x: o.x, y: o.y, at: o.at, until: o.until, learned: w.tick, route, via };
  if (list.length >= KNOWN_GATHERINGS_MAX) {
    const rank = (e: KnownGathering): number => (e.until < w.tick ? Infinity : e.at); // an ended one goes first, then the furthest in the future
    let worst = entry;
    for (const e of list) if (rank(e) > rank(worst)) worst = e;
    if (worst === entry) { st.droppedNew++; st.evictedByOccasion[o.id] = (st.evictedByOccasion[o.id] ?? 0) + 1; return false; }
    list.splice(list.indexOf(worst), 1);
    if (worst.until >= w.tick) { st.evictedUpcoming++; st.evictedByOccasion[worst.id] = (st.evictedByOccasion[worst.id] ?? 0) + 1; }
  }
  list.push(entry);
  p.knownGatherings = list;
  st.learned[route]++;
  const what = o.kind === 'market' ? 'a market' : o.kind === 'frost' ? 'a first-frost gathering' : o.kind === 'supper' ? 'a harvest supper' : o.kind === 'harvest' ? 'a harvest feast' : o.kind === 'craft' ? 'a craft recognition' : `a ${o.kind}`;
  if (route === 'saw') addLog(w, p, 'social', `Saw that ${what} is on at ${o.placeName}.`);
  else if (route === 'organiser') addLog(w, p, 'social', `Knew that ${what} is on at ${o.placeName}.`);
  else if (via) addLog(w, p, 'social', `${(w.byId.get(via) as Person | undefined)?.name ?? 'Someone'} told me ${what} is on at ${o.placeName}.`);
  return true;
}

/** The people a gathering is for know of it from the moment it is called. */
const isOrganiser = (w: World, o: Occasion, p: Person): boolean => o.about.includes(p.id) || isNamingMother(w, o, p) || isComingOfAge(w, o, p);

const TALK_RANGE = 3;
const TALK_EVERY = 10;
const TALK_CHANCE = 0.6;

/** One pass per tick, run by occasionsTick: organisers know, people there see, people near each other tell. Order is the person order. */
export function gatheringKnowledgeTick(w: World): void {
  if (!hasGatheringKnowledge(w)) return;
  for (const p of w.persons) if (p.knownGatherings) {
    let over = false;
    for (const e of p.knownGatherings) if (!(w.tick <= e.until + KNOWN_GATHERING_KEEP)) over = true;
    if (over) {
      const keep = p.knownGatherings.filter((e) => w.tick <= e.until + KNOWN_GATHERING_KEEP);
      if (keep.length) p.knownGatherings = keep; else delete p.knownGatherings; }
  }
  const live = (w.occasions ?? []).filter((o) => o.kind !== 'funeral' && o.status !== 'done');
  if (!live.length) return;
  for (const o of live) for (const p of w.persons) {
    if (!p.alive || knownGathering(p, o.id)) continue;
    if (isOrganiser(w, o, p)) learnGathering(w, p, o, 'organiser');
    else if (presentAt(w, p, o)) learnGathering(w, p, o, 'saw');
  }
  if (w.tick % TALK_EVERY !== 0) return;
  for (const s of w.persons) {
    if (!s.alive || s.pose === 'sleep' || !s.knownGatherings?.length) continue;
    for (const e of s.knownGatherings) {
      if (e.learned > w.tick || w.tick > e.until) continue;
      const o = live.find((x) => x.id === e.id);
      if (!o) continue;
      for (const l of w.persons) {
        if (l === s || !l.alive || l.pose === 'sleep' || stageOf(w, l) === 'child' || knownGathering(l, o.id) || !withinHearing(s, l, TALK_RANGE)) continue;
        if (hashUnit(s.id * 7919 + l.id, o.id, Math.floor(w.tick / TALK_EVERY)) >= TALK_CHANCE) continue;
        if (!learnGathering(w, l, o, e.route === 'organiser' ? 'invited' : 'told', s.id)) continue;
        const place = s.beliefs[o.placeId];
        if (place && !l.beliefs[o.placeId]) tellBelief(w, s, l, place);
      }
    }
  }
}

/** Shape check for a loaded person's record. Returns a reason, or null when it is well formed. */
export function badKnownGatherings(list: unknown, rulesVersion: number): string | null {
  if (list === undefined) return null;
  if (rulesVersion < GATHERING_KNOWLEDGE_FROM) return 'a record of known gatherings in a world below rules 324';
  if (!Array.isArray(list) || list.length === 0 || list.length > KNOWN_GATHERINGS_MAX) return 'a known-gatherings list that is not one to four entries';
  const ids = new Set<number>();
  for (const e of list as Partial<KnownGathering>[]) {
    if (!e || typeof e !== 'object') return 'a known gathering that is not an object';
    for (const k of ['id', 'placeId', 'at', 'until', 'learned', 'via'] as const) if (!Number.isInteger(e[k])) return `a known gathering whose ${k} is not a whole number`;
    for (const k of ['x', 'y'] as const) if (typeof e[k] !== 'number' || !Number.isFinite(e[k])) return `a known gathering whose ${k} is not a number`;
    if (!GATHERING_KINDS.includes(e.kind as OccasionKind) || e.kind === 'funeral') return 'a known gathering of a kind that is not kept';
    if (!GATHERING_ROUTES.includes(e.route as GatheringRoute)) return 'a known gathering with an unknown route';
    if ((e.until as number) < (e.at as number) || (e.learned as number) < 0) return 'a known gathering with times out of order';
    if (ids.has(e.id as number)) return 'the same gathering known twice';
    ids.add(e.id as number);
  }
  return null;
}
