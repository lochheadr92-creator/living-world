// Making something for its own sake, and what it was like. EXPERIMENT (docs/OWN_MAKING.md). Off unless the lab turns it on:
// an ordinary world never offers the option, records nothing and saves nothing. Not approved behaviour.
//
// Two parts.
//
// THE CHANCE. A grown person with nothing pressing may weave a basket nobody asked for, at home, from wood that is spare. It is worth
// what an evening at the hall is worth, the same for everybody. The basket goes on the shelf at home for whoever wants it.
//
// WHAT IT WAS LIKE. When any spell of activity ends, the same questions are asked of it, whatever the activity:
//   left to it   was I called away?
//   company      did the company, or the lack of it, suit me? (sociability; an average person does not mind either way)
//   went well    did it go quicker than my own usual go at this?
//   a change     how long since I last did this?
// The answers are compared with that person's own usual spell, so an ordinary day teaches nothing and there are dislikes without
// failures. Enjoyment, satisfaction (did it come to anything; did I see it used) and cost (energy, warmth, hurt) are kept apart and never added up.
// Each is a running AVERAGE: doing a thing often does not raise it, and an early piece of luck is outweighed by what follows.
// No activity has a value of its own, and nobody is given a favourite.
//
// Only enjoyment draws a person to make for its own sake, by at most the size of the existing preference nudge. A liking changes
// what they choose. It never changes what they feel.
import { carryCap, stageOf } from './people';
import { DAY } from './constants';
import { roomFor, transfer } from './economy';
import { knownColdHearth } from './hearth';
import { heldForMaking, ownFetchOn } from './making_hold';
import { isRich } from './mood';
import { Scorer, addBlocked, addOption, beliefsByKind, eta, pen, sourceUsable, spotNear } from './optutil';
import type { Ctx } from './optutil';
import { newActivity } from './activities';
import { freeOf } from './intent';
import { hashUnit } from './rng';
import { AREAS, PREF_DECAY_PER_DAY, PREF_NUDGE_MAX, PREF_STRONG_AFTER, areaOfActivity, type Area } from './rules_327';
import { toolRecipe } from './wooden_spear';
import type { Activity, Person, Tool, World } from './types';
import { hyp } from './util';
import { WORK } from './constants';

/** make: the chance alone (what it was like is noted and draws nobody). own: with their own feelings. swap: with somebody else's.
 *  flip: own, with the first FLIP_DAYS days' enjoyment turned round, to see whether an early piece of luck lasts. */
export type OwnMakingMode = 'off' | 'make' | 'own' | 'swap' | 'flip';
let mode: OwnMakingMode = 'off';
export const ownMakingMode = (): OwnMakingMode => mode;
/** Lab switch, never saved or hashed. */
export function setOwnMaking(value: OwnMakingMode): void { mode = value; }
export { ownFetchOn, setOwnFetch } from './making_hold';

// SWAPPED SIGNAL (lab only). With a donor map, a mapped person's pull towards making is read from another person's own record,
// at this one read. Everything else stays theirs, and both records go on learning from their own actions. A donor who has died
// or left gives no pull. Nothing is drawn from the random stream. An unmapped person reads their own.
let donors: ReadonlyMap<number, number> | null = null;
export const ownDonors = (): ReadonlyMap<number, number> | null => donors;
export function setOwnDonors(value: ReadonlyMap<number, number> | null): void { donors = value; }
const active = (w: World): boolean => mode !== 'off' && isRich(w);

export const OWN_KEY = 'craft:own';
/** What the chance is worth, the same for everybody, and the wood that stays at home for the fire. Chosen on exploratory worlds as the
 *  lowest value above which no more people came to try it. It is what an evening at the hall is worth (hall_repair.ts). */
export const TERMS = { base: 22, keepWood: 3 };
/** the most spare baskets a home keeps */
export const SHELF = 6;
export const FLIP_DAYS = 5;
const LEAST = 20;           // a shorter spell is not judged
const ALPHA = 0.15;         // the weight of one more spell once there are a few
const USUAL_ALPHA = 0.05;
const POOL = 40;
const SURVIVAL = new Set<Activity['kind']>(['eat', 'eat_store', 'drink', 'sleep', 'rest', 'warm', 'flee', 'defend']);

export interface Triple { e: number; s: number; c: number }
export interface FeltArea extends Triple { n: number; at: number; pace: number; seen: number }
export interface Felt { usual: Triple & { n: number }; areas: Partial<Record<Area, FeltArea>>; last: [string, number][] }
export interface PoolRow extends Triple { by: number }

const r4 = (x: number): number => Math.round(x * 10000) / 10000;
const clamp = (x: number, a = -1, b = 1): number => Math.max(a, Math.min(b, x));

// ───────── the chance ─────────
/** Why this person could not make something for its own sake now; null when they could. */
export function ownMakingBlock(ctx: Ctx, woodAside = false): string | null {
  const { world: w, p } = ctx;
  if (ctx.stage === 'child') return 'child';
  if (ctx.criticals.length || ctx.dangers.length) return 'danger or a critical need';
  if (ctx.drives.hunger > 30 || ctx.drives.thirst > 30) return 'hungry or thirsty';
  if (ctx.drives.energy > 40) return 'tired';
  if (ctx.drives.warmth > 30) return 'cold';
  if (!ctx.home) return 'no home';
  const need = toolRecipe(w, 'basket').wood;
  if (!woodAside && spareWood(p) < need && (ctx.home.store.items.wood ?? 0) < need + TERMS.keepWood) return 'no spare wood';
  if ((ctx.home.store.items.basket ?? 0) >= SHELF) return 'the shelf is full';
  if ((p.cooldowns['opt:' + OWN_KEY] ?? 0) > w.tick) return 'just fell through';
  return null;
}

/** What they have come to feel about making things, as a pull on the choice. The size and growth are the existing preference's. */
export function ownPull(w: World, p: Person): number {
  if (mode === 'make') return 0;
  const from = donors?.get(p.id);
  let source: Person | undefined = p;
  if (from !== undefined) {
    const d = w.byId.get(from);
    source = d?.ent === 'person' && d.alive ? d : undefined;
  }
  const a = source?.felt?.areas.craft;
  if (!a) return 0;
  const f = Math.pow(PREF_DECAY_PER_DAY, (w.tick - a.at) / DAY);
  return PREF_NUDGE_MAX * clamp(a.e * f) * Math.min(1, a.n * f / PREF_STRONG_AFTER);
}

export function ownMakingOptions(ctx: Ctx, outdoors = 1): void {
  const { world: w, p } = ctx;
  if (!active(w)) return;
  const block = ownMakingBlock(ctx);
  if (ownFetchOn() && ownMakingBlock(ctx, true) === null && block === 'no spare wood') fetchOption(ctx, outdoors);
  else if (ownFetchOn() && block && ctx.stage !== 'child' && ownPull(w, p) > 0) w.hooks?.onOwnFetch?.(p, 'wanted-blocked', block, 0);
  if (block) return;
  const home = ctx.home!, b = p.beliefs[home.id];
  if (!b) return;
  const walk = eta(ctx, b.x, b.y);
  const sc = new Scorer().add('something to do with my hands', TERMS.base).add('walking', -pen(walk) * 0.5);
  const pull = ownPull(w, p);
  if (pull) sc.add(pull > 0 ? 'I like making things' : 'I do not much like making things', pull);
  addOption(ctx, {
    kind: 'craft', label: 'Weave a basket for the sake of it', goal: 'to make something', need: null, util: sc.total, parts: sc.parts,
    eta: walk + toolRecipe(w, 'basket').work, key: OWN_KEY, targetId: home.id, tag: 'rest',
    make: () => {
      const spot = spotNear(w, p, b);
      return spot && newActivity(w, p, {
        kind: 'craft', label: 'Weaving a basket for the sake of it', goal: 'to make something', targetId: home.id, targetType: 'building',
        tx: b.x, ty: b.y, spotX: spot.x, spotY: spot.y, utility: sc.total, minCommit: 80, maxTicks: 700, data: { tool: 'basket', own: true },
      });
    },
  });
}

/** act_build.ts craft begin: the spare wood comes from the home store when none is in hand. */
export function takeOwnWood(w: World, p: Person, a: Activity): string | null {
  if (!a.data.own) return null;
  const need = toolRecipe(w, 'basket').wood, b = w.byId.get(a.targetId);
  const short = need - spareWood(p);
  if (short <= 0) return null;
  if (b?.ent !== 'building' || (b.store.items.wood ?? 0) < short + TERMS.keepWood) return 'no spare wood at home';
  const m = transfer(w, b.store.items, p.inv, carryCap(w, p), 'wood', short, 'building:' + b.id, 'person:' + p.id, 'making: spare wood from home');
  return m >= short ? null : 'no room to carry the wood';
}

/** act_build.ts craft end: it goes on the shelf at home, the household's to use. With no room it stays with the maker. */
export function shelveOwn(w: World, p: Person, a: Activity, t: Tool): void {
  const b = w.byId.get(a.targetId);
  if (a.data.own && b?.ent === 'building')
    transfer(w, p.inv, b.store.items, b.store.cap, 'basket', 1, 'person:' + p.id, 'building:' + b.id, 'making: put on the shelf', t.id);
}

// ───────── what it was like ─────────
interface Spell { e0: number; w0: number; h0: number; broke: number; k: number; near: number }
/** activities.ts stepActivity: a few plain observations as it goes. */
export function sampleSpell(w: World, p: Person, a: Activity): void {
  if (!active(w) || SURVIVAL.has(a.kind)) return;
  const s = (a.data.spell ??= { e0: r4(p.needs.energy), w0: r4(p.needs.warmth), h0: r4(p.health), broke: 0, k: 0, near: 0 }) as Spell;
  if ((w.tick + p.id) % 10) return;
  s.k++;
  if (p.seen.some(q => q.ent === 'person' && hyp(q.x - p.x, q.y - p.y) < 6)) s.near++;
}
/** activities.ts suspendActivity: called away in the middle of it. */
export function noteBroken(a: Activity): void {
  const s = a.data.spell as Spell | undefined;
  if (s) s.broke++;
}

/** activities.ts endActivity, while the activity is still the person's own. */
export function noteFelt(w: World, p: Person, a: Activity, outcome: string): void {
  const s = a.data.spell as Spell | undefined;
  if (!s || !active(w) || !p.alive || w.tick - a.start < LEAST) return;
  const area = areaOfActivity(w, p, a);
  const f = (p.felt ??= { usual: { e: 0, s: 0, c: 0, n: 0 }, areas: {}, last: [] });
  const known = area ? f.areas[area] : undefined;
  const key = area ?? a.kind, was = f.last.find(x => x[0] === key)?.[1];
  const settled = 1 - Math.min(2, s.broke + (outcome === 'interrupted' ? 1 : 0));
  const company = (2 * (s.k ? s.near / s.k : 0) - 1) * (p.traits.sociability - 0.5) * 2;
  const timed = outcome === 'success' && a.duration > 0;
  const well = timed && known?.pace ? clamp((known.pace - a.duration) / known.pace * 5) : 0;
  const change = was === undefined ? 1 : clamp((w.tick - was) / DAY - 1);
  // how strongly each is felt: the convention the other feelings use (0.70 + 0.60 x trait)
  const by = (t: number) => 0.7 + 0.6 * t;
  const wd = by(p.traits.diligence), wc = by(p.traits.curiosity);
  const x: Triple = {
    e: (settled + company + well * wd + change * wc) / (2 + wd + wc),
    s: outcome === 'success' ? 1 : outcome === 'partial' ? 0 : -1,
    c: clamp((Math.max(0, s.e0 - p.needs.energy) + Math.max(0, s.w0 - p.needs.warmth) + 5 * Math.max(0, s.h0 - p.health)) / 30, 0, 1),
  };
  const u = f.usual, first = u.n === 0;
  let d: Triple = first ? { e: 0, s: 0, c: 0 } : { e: x.e - u.e, s: x.s - u.s, c: x.c - u.c };
  const g = Math.max(USUAL_ALPHA, 1 / (u.n + 1));
  u.e = r4(u.e + (x.e - u.e) * g); u.s = r4(u.s + (x.s - u.s) * g); u.c = r4(u.c + (x.c - u.c) * g); u.n = Math.min(999, u.n + 1);
  f.last = [...f.last.filter(q => q[0] !== key), [key, w.tick] as [string, number]].slice(-16);
  if (!area) return;
  if (area === 'craft') {
    const pool = (w.feltPool ??= []), mine: PoolRow = { by: p.id, e: r4(d.e), s: r4(d.s), c: r4(d.c) };
    if (mode === 'swap') {
      const others = pool.filter(q => q.by !== p.id);
      d = others.length ? others[Math.floor(hashUnit(p.id, w.tick, 0x5a9) * others.length)] : { e: 0, s: 0, c: 0 };
    } else if (mode === 'flip' && w.tick < FLIP_DAYS * DAY) d = { ...d, e: -d.e };
    w.feltPool = [...pool, mine].slice(-POOL);
    w.hooks?.onOwnFeeling?.(p, a, mine, d);
  }
  const r = settle(w, f, area);
  add(r, d);
  if (timed) r.pace = r4(r.pace ? r.pace + (a.duration - r.pace) * ALPHA : a.duration);
}
function settle(w: World, f: Felt, area: Area): FeltArea {
  const r = (f.areas[area] ??= { e: 0, s: 0, c: 0, n: 0, at: w.tick, pace: 0, seen: 0 });
  const k = Math.pow(PREF_DECAY_PER_DAY, (w.tick - r.at) / DAY);
  for (const q of ['e', 's', 'c', 'n'] as const) r[q] = r4(r[q] * k);
  r.at = w.tick;
  return r;
}
function add(r: FeltArea, d: Triple): void {
  const g = Math.max(ALPHA, 1 / (r.n + 1));
  for (const q of ['e', 's', 'c'] as const) r[q] = r4(r[q] + (d[q] - r[q]) * g);
  r.n = Math.min(99, r4(r.n + 1));
}
/** tool_pride.ts: they saw somebody using a thing they made. That is satisfaction with what came of it, not enjoyment of the making. */
export function noteSeenUsed(w: World, maker: Person): void {
  if (!active(w) || !maker.felt?.areas.craft) return;
  const r = settle(w, maker.felt, 'craft');
  r.s = r4(r.s + (1 - r.s) * ALPHA);
  r.seen++;
}

// ---- fetching what is missing ----
// A grown person who has come to like making things, and lacks only the wood, may walk to a tree they know of and cut what
// is missing. Then the making is offered again by the ordinary route and they choose it or not. No bonus for finishing.
export const FETCH_KEY = 'craft:own:fetch';
/** how long fetched wood stays spoken for if they do not sit down to it */
export const FETCH_HOLD = DAY;
/** after a fetch is given up, the existing short wait before the same thing is tried again */
const AGAIN = 80;
export interface MakeFetch { item: 'wood'; units: number; source: number; since: number; until: number; stage: 'going' | 'holding'; got: number }
export type FetchEvent = 'wanted-blocked' | 'start' | 'obtained' | 'used' | 'abandoned' | 'released';

const spareWood = (p: Person): number => Math.min(p.inv.wood ?? 0, freeOf(p, 'wood') + heldForMaking(p, 'wood'));

function fetchOption(ctx: Ctx, outdoors: number): void {
  const { world: w, p } = ctx;
  if (p.making) return;
  const pull = ownPull(w, p);
  if (pull <= 0) return; // no evidence of wanting to: nobody is sent to fetch for a thing they have no liking for
  const home = ctx.home!, at = p.beliefs[home.id];
  if (!at) return;
  const need = toolRecipe(w, 'basket').wood, short = need - spareWood(p);
  const blocked = (why: string): void => {
    addBlocked(ctx, 'craft', 'Weave a basket for the sake of it', home.id, 'wants to, but ' + why, 'rest');
    w.hooks?.onOwnFetch?.(p, 'wanted-blocked', why, 0);
  };
  if (p.commitments.some(c => c.status === 'active')) return blocked('a promise comes first');
  if (p.intentions.some(i => i.status === 'active' && (i.wants.wood ?? 0) > 0)) return blocked('a plan of mine wants the wood');
  if (roomFor(p.inv, carryCap(w, p), 'wood') < short) return blocked('there is no room to carry the wood');
  const walkTo = (x: number, y: number): number => eta(ctx, x, y);
  const trees = beliefsByKind(p, ['tree']).filter(t => sourceUsable(ctx, t, short).ok)
    .map(t => ({ t, out: walkTo(t.x, t.y), back: walkTo(p.x + at.x - t.x, p.y + at.y - t.y) }))
    .sort((a, b) => a.out + a.back - (b.out + b.back) || a.t.id - b.t.id);
  if (!trees.length) return blocked('knows of no tree with enough wood');
  const { t, out, back } = trees[0];
  const sc = new Scorer().add('something to do with my hands', TERMS.base).add('walking', -pen(out + back) * 0.5).add('I like making things', pull);
  const util = sc.total * outdoors;
  addOption(ctx, {
    kind: 'gather', label: 'Fetch wood to weave a basket', goal: 'to have wood for a basket I want to make', need: null,
    util, parts: sc.parts, eta: out + short * WORK.tree, key: FETCH_KEY, targetId: t.id, tag: 'craft', yields: 'wood',
    make: () => {
      const spot = spotNear(w, p, t);
      if (!spot) return null;
      const a = newActivity(w, p, {
        kind: 'gather', label: 'Fetching wood to weave a basket', goal: 'to have wood for a basket I want to make', targetId: t.id,
        targetType: 'source', tx: t.x, ty: t.y, spotX: spot.x, spotY: spot.y, amount: short, utility: util, minCommit: 80,
        maxTicks: 1300, data: { purpose: 'craft', stype: 'tree', eta: out + short * WORK.tree, makeFetch: true },
      });
      p.making = { item: 'wood', units: need, source: t.id, since: w.tick, until: w.tick + FETCH_HOLD, stage: 'going', got: 0 };
      w.hooks?.onOwnFetch?.(p, 'start', 'short ' + short, short);
      return a;
    },
  });
}

function drop(w: World, p: Person, event: FetchEvent, why: string): void {
  const m = p.making!;
  w.hooks?.onOwnFetch?.(p, event, why, m.got);
  delete p.making;
  if (event !== 'used') p.cooldowns['opt:' + FETCH_KEY] = w.tick + AGAIN;
}

/** activities.ts endActivity: the fetch came back with enough or not; the making was done or not. */
export function noteMakingEnd(w: World, p: Person, a: Activity, outcome: string, detail: string): void {
  const m = p.making;
  if (!m) return;
  if (a.data.makeFetch && m.stage === 'going') {
    m.got = a.cycle;
    if (p.alive && spareWood(p) >= toolRecipe(w, 'basket').wood) {
      m.stage = 'holding';
      w.hooks?.onOwnFetch?.(p, 'obtained', outcome, a.cycle);
    } else drop(w, p, 'abandoned', detail || outcome);
  } else if (a.data.own && a.kind === 'craft' && outcome === 'success') drop(w, p, 'used', 'made it');
}

/** decision.ts: before anything is offered, let go of a making that no longer holds. The wood stays theirs and is spare again. */
export function reviewMaking(ctx: Ctx): void {
  const { world: w, p } = ctx;
  const m = p.making;
  if (!m || !ownFetchOn()) return;
  const need = toolRecipe(w, 'basket').wood;
  const why = w.tick > m.until ? 'never sat down to it'
    : m.stage === 'going' && !p.activity?.data.makeFetch && !p.suspended?.data.makeFetch ? 'the trip was lost'
    : m.stage === 'holding' && (p.inv.wood ?? 0) < need ? 'the wood went on something else'
    : p.commitments.some(c => c.status === 'active') ? 'a promise comes first'
    : !ctx.home ? 'no home to make it at'
    : ctx.drives.warmth > 30 || beliefsByKind(p, ['building']).some(b => knownColdHearth(ctx, b)) ? 'the fire comes first'
    : (ctx.home.store.items.basket ?? 0) >= SHELF ? 'the shelf is full'
    : ownPull(w, p) <= 0 ? 'no longer wants to'
    : null;
  if (why) drop(w, p, 'released', why);
}

export function validateOwnMaking(w: World): void {
  const num = (x: unknown, a = -2, b = 2) => typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b;
  const tri = (t: Triple) => !!t && num(t.e) && num(t.s) && num(t.c);
  const bad = () => { throw new Error('Invalid record of how activities felt'); };
  if (w.feltPool !== undefined && (!isRich(w) || !Array.isArray(w.feltPool) || w.feltPool.length > POOL || w.feltPool.some(q => !tri(q) || !Number.isSafeInteger(q.by)))) bad();
  for (const p of w.persons) {
    const m = p.making;
    if (m !== undefined && (!isRich(w) || m.item !== 'wood' || !num(m.units, 1, 99) || !Number.isSafeInteger(m.source) || !num(m.since, 0, w.tick)
      || !num(m.until, 0, w.tick + FETCH_HOLD) || (m.stage !== 'going' && m.stage !== 'holding') || !num(m.got, 0, 99))) bad();
    const f = p.felt;
    if (f === undefined) continue;
    if (!isRich(w) || !f || !tri(f.usual) || !num(f.usual.n, 0, 999) || !f.areas || !Array.isArray(f.last) || f.last.length > 16
      || f.last.some(q => !Array.isArray(q) || typeof q[0] !== 'string' || !num(q[1], 0, w.tick))) bad();
    for (const [k, r] of Object.entries(f!.areas)) if (!AREAS.includes(k as Area) || !tri(r!) || !num(r!.n, 0, 99) || !num(r!.at, 0, w.tick) || !num(r!.pace, 0, 1e6) || !Number.isSafeInteger(r!.seen)) bad();
  }
}
export const isOwnMaker = (w: World, p: Person): boolean => stageOf(w, p) !== 'child' && !!p.felt?.areas.craft;
