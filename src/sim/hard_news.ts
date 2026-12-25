// Rules 363: hard conditions reach people by sight or by word, in two parts.
//
// shore: a dry or low shore seen lately is worth telling. Before, a dry shore was only ever a personal memory, so each person
//   walked to the same empty water to find out. The listener keeps the date of the sighting, never the date of the telling, and
//   one telling covers what the speaker knows of the same stretch of shore.
// season: a dry spell, a lean season or a flood weighs on somebody once they have seen a sign of it or been told. Before, the
//   thought came to every living person on the same tick.
//
// Rules 367: the sign has to look like one. From 363 any bush, grain or field seen six hours in was enough, a full one included.
//
// Nothing new is saved: a shore is an ordinary dated belief, and having noticed is the thought itself.
import { DAY } from './constants';
import { addLog } from './events';
import { hasFloodAccess } from './flood';
import { hasWaterBudget } from './hydrology';
import { isRich, think } from './mood';
import { runsRulesVersion } from './rulesversion';
import type { Belief, Person, World } from './types';
import { hyp } from './util';

let shoreOn = true;
let seasonOn = true;
let poorOn = true;
/** Lab switches (never saved or hashed): `rich-no-shore-news`, `rich-no-season-news`, `rich-no-poor-sign`. */
export const shoreNewsOn = (): boolean => shoreOn;
export function setShoreNews(on: boolean): void { shoreOn = on; }
export const seasonNewsOn = (): boolean => seasonOn;
export function setSeasonNews(on: boolean): void { seasonOn = on; }
export const hasShoreNews = (w: World): boolean => shoreOn && hasWaterBudget(w) && runsRulesVersion(w, 363);
export const poorSignOn = (): boolean => poorOn;
export function setPoorSign(on: boolean): void { poorOn = on; }
const hasPoorSign = (w: World): boolean => poorOn && runsRulesVersion(w, 367);
export const hasSeasonNews = (w: World): boolean => seasonOn && isRich(w) && runsRulesVersion(w, 363);

/** The same half day for which a remembered dry shore keeps somebody away (water_access.ts rememberedDry). */
export const SHORE_NEWS_HORIZON = DAY / 2;
/** Shore this close together is told of in one breath. */
const SAME_SHORE = 8;
const NEARBY = 6;

export function shoreTellable(w: World, b: Belief): boolean {
  return hasShoreNews(w) && b.kind === 'water' && (b.waterSupply === 'dry' || b.waterSupply === 'low') && w.tick - b.seen < SHORE_NEWS_HORIZON;
}

/** How much this shore is worth saying, before the ordinary scatter: dry first, away from camp, not in front of the listener. */
export function shoreWorth(b: Belief, L: Person, campDistance: number): number {
  return (b.waterSupply === 'dry' ? 5 : 2.4) + (campDistance > 12 ? 1.6 : 0) - (hyp(b.x - L.x, b.y - L.y) < NEARBY ? 3 : 0);
}

/** A newer sighting that a shore has run dry corrects an older memory of it without waiting out the ordinary gap between reports. */
export function correctsShore(w: World, incoming: Belief, old: Belief): boolean {
  return shoreTellable(w, incoming) && incoming.waterSupply === 'dry' && old.waterSupply !== 'dry' && incoming.seen > old.seen;
}

/** What else the speaker knows, as lately, of the same stretch of shore. */
export function sameShore(w: World, S: Person, b: Belief): Belief[] {
  const out: Belief[] = [];
  for (const id of S.bykind.water ?? []) {
    const o = S.beliefs[id];
    if (o.id !== b.id && o.waterSupply === b.waterSupply && shoreTellable(w, o) && hyp(o.x - b.x, o.y - b.y) <= SAME_SHORE) out.push(o);
  }
  return out;
}

// ───────── a season or a flood ─────────
type Trouble = 'dry' | 'lean' | 'flood';
const WEIGHT: Record<Trouble, number> = { dry: -4, lean: -6, flood: -5 };
const WHY: Record<Trouble, string> = { dry: 'the dry spell', lean: 'the lean season', flood: 'the flood' };
const SAYS: Record<Trouble, string> = {
  dry: 'It is so dry. The bushes are parching.',
  lean: 'The land is giving so little now.',
  flood: 'The water came up over the shore.',
};
/** Parched bushes and thin crops do not show on the first morning. */
const SHOWS_AFTER = DAY / 4;
const SIGNS = ['berry_bush', 'wild_grain', 'plot'] as const;
/** Rules 367: nearly bare, by what the person saw there. A field is no sign: what is remembered of it does not say how it fares. */
const looksPoor = (b: Belief): boolean => b.kind !== 'plot' && b.amount <= b.max / 4;

/** What is troubling the land now, with the tick it began and the tick its weight lifts. */
function troubles(w: World): { kind: Trouble; since: number; until: number }[] {
  const out: { kind: Trouble; since: number; until: number }[] = [];
  const h = w.hardship;
  if (h && w.tick < h.until) out.push({ kind: h.kind, since: h.since, until: h.until });
  if (hasFloodAccess(w) && w.lastFlood !== undefined && w.tick < w.lastFlood + DAY) out.push({ kind: 'flood', since: w.lastFlood, until: w.lastFlood + DAY });
  return out;
}

export const feels = (p: Person, kind: Trouble, since: number): boolean => !!p.mood?.thoughts.some((t) => t.kind === kind && t.since >= since);

function sawSign(w: World, p: Person, kind: Trouble, since: number): boolean {
  if (kind === 'flood') return (p.bykind.flood ?? []).some((id) => p.beliefs[id].seen >= since && p.beliefs[id].state !== 'clear');
  for (const k of SIGNS) for (const id of p.bykind[k] ?? []) {
    const b = p.beliefs[id];
    if (b.src === 'seen' && b.seen >= since + SHOWS_AFTER && (!hasPoorSign(w) || looksPoor(b))) return true;
  }
  return false;
}

/** Those who have seen a sign for themselves since it began. */
export function noticeTroubles(w: World): void {
  if (w.tick % 60 !== 11 || !hasSeasonNews(w)) return;
  for (const t of troubles(w)) for (const p of w.persons) {
    if (p.alive && p.pose !== 'sleep' && !feels(p, t.kind, t.since) && sawSign(w, p, t.kind, t.since)) think(w, p, t.kind, WEIGHT[t.kind], t.until - w.tick, WHY[t.kind]);
  }
}

/** In a talk: the speaker, who knows of it, tells somebody who does not. Returns the words for it, or null. */
export function tellTrouble(w: World, S: Person, L: Person): string | null {
  if (!hasSeasonNews(w)) return null;
  for (const t of troubles(w)) {
    if (!feels(S, t.kind, t.since) || feels(L, t.kind, t.since)) continue;
    think(w, L, t.kind, WEIGHT[t.kind], t.until - w.tick, WHY[t.kind]);
    addLog(w, L, 'info', `${S.name} told me about ${WHY[t.kind]}.`);
    return SAYS[t.kind];
  }
  return null;
}
