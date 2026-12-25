// Rules 360 (docs/FOUND_MISSING_360.md): somebody who counts their own store and later counts it again can find food gone.
//
// Before 360 a theft nobody saw was known to the thief alone (misdeeds.ts), and nobody compared one count of their own store
// with the next, although rules 342 dates both counts. From 360, in rich worlds, a gap between two of a person's OWN dated
// counts of a building their household owns is weighed against what they can account for: what they took themselves, what
// ordinarily turns, and a share for each housemate not yet asked. What is left over they ask housemates about, and only if it
// stays unexplained do they carry a dated worry, which they can act on by looking in on the store, by asking a neighbour what
// they saw, or, when somebody has given them a name, by asking that person.
//
// Nobody reads the true taker. Every answer comes from the answerer's own memory: their own takings (`p.homeUse`), a story they
// hold (reputation.ts, `Rumour.store`), or where they themselves last saw somebody (`p.whereabouts`). A sighting near the store
// is not a taking, so a name can be wrong. Words here say "missing" and "asked", never that anybody stole.
//
// Food only: it is the only thing people take from another household's store. Bounded: one open matter and one closed one per
// person, at most ASKED_MAX people asked, at most USE_MAX remembered takings. No random draw. One switch: `rich-no-found-missing`.
import { newActivity } from './activities';
import { DAY, PERISHABLE } from './constants';
import { knowsDeath } from './death_knowledge';
import { foodUnits, transfer } from './economy';
import { addEvent, addLog } from './events';
import { closeGrievance, openGrievance } from './grievance';
import { amendName } from './lasting_name';
import { spoilStore } from './hardship';
import { householdById } from './households';
import { think } from './mood';
import { addOption, eta, pen, Scorer, spotNear, type Ctx } from './optutil';
import { carryCap, stageOf } from './people';
import { adjustRel } from './relations';
import { RULES_360_FROM, runsRulesVersion } from './rulesversion';
import type { Belief, Building, ItemKind, Items, Person, World } from './types';

let enabled = true;
export const foundMissingOn = (): boolean => enabled;
/** Lab switch `rich-no-found-missing` (never saved or hashed). */
export function setFoundMissing(on: boolean): void { enabled = on; }
const supported = (w: World): boolean => w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_360_FROM);
export const hasFoundMissing = (w: World): boolean => enabled && supported(w);

/** Two counts closer than this are one look: whoever took something in between was in view. */
export const COUNT_GAP = 90;
/** An earlier count older than this says nothing about today. */
export const COUNT_LIFE = DAY;
/** Units left over before anybody remarks on it. */
export const MIN_MISSING = 2;
/** What a housemate not yet asked is assumed to have eaten, per half day begun. */
export const MATE_SHARE = 1;
/** How long they go on trying to ask everybody at home. Nobody is worried before that while a housemate is still to be asked. */
export const ASK_FOR = 1.5 * DAY;
export const WORRY_LIFE = 3 * DAY;
export const USE_LIFE = 3 * DAY;
/** Enough for the meals between an earlier count and the last day a housemate can be asked. */
export const USE_MAX = 10;
export const ASKED_MAX = 8;
const NEIGHBOURS_MAX = 3;
const NEAR_STORE = 3;

export type UseHow = 'ate' | 'took' | 'table' | 'gave' | 'given' | 'uninvited';
/** One person's own memory of food they moved out of a household's building, or were handed from one. */
export interface HomeUse { at: number; id: number; n: number; how: UseHow; who?: number }
export interface MissingName { id: number; by: number; at: number; how: 'taking' | 'near'; raised?: number }
export interface MissingFood {
  id: number;
  /** units not yet accounted for */
  n: number;
  /** the two counts */
  since: number; at: number; counted: number; found: number;
  asked: number[];
  worried?: number;
  name?: MissingName;
  /** later counts of their own that found nothing more gone, and when they last looked in on purpose */
  looks: number; looked?: number;
}
export type MissingEnd = 'housemate' | 'given' | 'owned-up' | 'quiet' | 'lapsed' | 'moved';
export interface MissingPast { at: number; tick: number; n: number; end: MissingEnd; worried: boolean; who?: number }

const nameOf = (w: World, id: number): string => { const e = w.byId.get(id); return e?.ent === 'person' ? e.name : 'someone'; };
const units = (n: number): string => `${n} portion${n === 1 ? '' : 's'} of food`;
const matesOf = (w: World, p: Person): number[] => (householdById(w, p.hhId)?.members ?? []).filter((id) => id !== p.id && !knowsDeath(p, id));
const unasked = (w: World, p: Person, asked: readonly number[]): number => matesOf(w, p).filter((id) => !asked.includes(id)).length;
/** Is a grown housemate still to be asked? A child is waited for as well, but an infant never answers, so not for ever. */
const grownToAsk = (w: World, p: Person, asked: readonly number[]): boolean => matesOf(w, p).some((id) => {
  const q = w.byId.get(id);
  return !asked.includes(id) && q?.ent === 'person' && stageOf(w, q) !== 'child';
});
/** What housemates nobody has asked yet may ordinarily have eaten between the two counts. */
const ordinary = (w: World, p: Person, asked: readonly number[], span: number): number => unasked(w, p, asked) * MATE_SHARE * Math.ceil(span / (DAY / 2));

// ── each person's own memory of what they moved ──

/** Called where food leaves a household's building through somebody's hands. Records only, in that person's own memory. */
export function noteHomeUse(w: World, p: Person, b: Building | undefined, n: number, how: UseHow, who = 0): void {
  if (n <= 0 || !b || b.hhId === 0 || !hasFoundMissing(w)) return;
  const own = b.hhId === p.hhId;
  if (own === (how === 'given' || how === 'uninvited')) return;
  const list = (p.homeUse ??= []);
  const last = list[list.length - 1];
  if (last && last.at === w.tick && last.id === b.id && last.how === how && (last.who ?? 0) === who) { last.n += n; return; }
  list.push({ at: w.tick, id: b.id, n, how, ...(who ? { who } : {}) });
  while (list.length > USE_MAX) list.shift();
}

const usedBetween = (p: Person, id: number, since: number, at: number, ok: (h: UseHow) => boolean): HomeUse[] =>
  (p.homeUse ?? []).filter((u) => u.id === id && u.at >= since && u.at <= at && ok(u.how));
const sum = (list: readonly HomeUse[]): number => list.reduce((n, u) => n + u.n, 0);

/** What a person expects to have turned by itself since they counted, and the most that would not surprise them (general knowledge of how food keeps, never the ledger). */
export function expectedSpoiled(w: World, items: Items, ticks: number, worn: boolean): { likely: number; most: number } {
  let mean = 0;
  for (const k in items) if (foodUnits({ [k]: 1 } as Items)) {
    mean += (items[k as ItemKind] ?? 0) * Math.min(1, (0.011 / 120) * ticks * (PERISHABLE[k as ItemKind] ?? 0) * spoilStore(w) * (worn ? 2 : 1));
  }
  return { likely: Math.round(mean), most: Math.round(mean + Math.sqrt(mean)) };
}

// ── the count ──

/** knowledge.ts `observe`, just before a fresh exact count of an own store replaces the last one. `old` is still the earlier belief. */
export function compareCounts(w: World, p: Person, b: Building, old: Belief | undefined, now: Items): void {
  const facet = old?.stockObservation;
  if (!facet || facet.mode !== 'counted' || !old.items || old.hh !== b.hhId) return;
  const since = facet.src === 'sight' ? old.seen : facet.src === 'seen' ? facet.seen : null;
  if (since === null || w.tick - since < COUNT_GAP || w.tick - since > COUNT_LIFE) return;
  if (!hasFoundMissing(w) || !p.alive || stageOf(w, p) === 'child') return;
  const span = w.tick - since, before = foodUnits(old.items), found = foodUnits(now), m = p.missing;
  const mine = sum(usedBetween(p, b.id, since, w.tick, (h) => h !== 'given' && h !== 'uninvited'));
  if (before - found - mine < MIN_MISSING && !m) return;
  const spoiled = expectedSpoiled(w, old.items, span, (old.cond ?? 100) < 40);
  const gone = Math.max(0, before - found - mine - spoiled.likely - fedToStock(p, old.items, now));
  const strange = gone - (spoiled.most - spoiled.likely) - ordinary(w, p, [], span) >= MIN_MISSING;
  if (m) {
    if (m.id !== b.id) return;
    m.looks = strange ? 0 : Math.min(99, m.looks + 1);
    if (m.worried !== undefined && m.looks >= 4 && w.tick - m.worried >= DAY) settle(w, p, 'quiet');
    return;
  }
  if (!strange) return;
  p.missing = { id: b.id, n: gone, since, at: w.tick, counted: before, found, asked: [], looks: 0 };
  addLog(w, p, 'info', `I counted ${units(before)} at home and now there are ${found}. I cannot account for ${gone}.`);
  if (!unasked(w, p, [])) worry(w, p);
}

/** A household that keeps animals feeds them its own grain, so missing grain is no surprise there. */
function fedToStock(p: Person, before: Items, now: Items): number {
  const fed = (before.grain ?? 0) - (now.grain ?? 0);
  return fed > 0 && (p.bykind.livestock ?? []).some((id) => p.beliefs[id]?.sheep?.hhId === p.hhId) ? fed : 0;
}

function worry(w: World, p: Person): void {
  const m = p.missing!;
  m.worried = w.tick;
  const hh = householdById(w, p.hhId)?.name ?? '';
  const alone = !m.asked.length;
  addLog(w, p, 'info', `${units(m.n)} missing from our store, and ${alone ? 'I cannot say why' : 'nobody at home has been able to tell me why'}.`);
  addEvent(w, 'social', `${p.name} found food missing from the ${hh} household's store and ${alone ? 'does not know why' : 'nobody asked at home could say why'}.`, [p.id], p.x, p.y);
  think(w, p, 'missing-food', -2, DAY, 'food is missing from our store');
}

/** Close the matter. A name that was put to somebody and turned out not to be needed is taken back. */
function settle(w: World, p: Person, end: MissingEnd, who = 0): void {
  const m = p.missing;
  if (!m) return;
  delete p.missing;
  p.missingPast = { at: m.at, tick: w.tick, n: m.n, end, worried: m.worried !== undefined, ...(who ? { who } : {}) };
  const said = end === 'housemate' ? `${nameOf(w, who)} accounts for the food I missed` : end === 'given' ? `the food I missed had been given to ${nameOf(w, who)}`
    : end === 'owned-up' ? `${nameOf(w, who)} told me about the food I missed` : end === 'quiet' ? 'nothing more has gone from our store, so I will leave it'
      : end === 'moved' ? 'that store is no longer ours' : m.worried === undefined ? 'I never got to ask everybody at home about the food, and I will leave it' : 'I never learned what became of the missing food, and I will leave it';
  addLog(w, p, 'info', `${said[0].toUpperCase()}${said.slice(1)}.`);
  if (m.worried !== undefined && (end === 'housemate' || end === 'given')) {
    addEvent(w, 'social', `The food ${p.name} found missing was accounted for: ${end === 'given' ? `it had been given to ${nameOf(w, who)}` : `${nameOf(w, who)} had it`}.`, [p.id, who], p.x, p.y);
    const q = m.name && m.name.raised !== undefined && m.name.id !== who ? w.byId.get(m.name.id) : undefined;
    if (q?.ent === 'person') {
      const g = p.relations[q.id]?.grievance;
      if (g && g.cause === 'harm' && g.since >= m.name!.raised!) closeGrievance(w, p, q, 'the food was accounted for');
      adjustRel(p, q.id, w.tick, { trust: 3, aff: 1, note: `I was wrong to suspect ${q.name} over the missing food` });
      addLog(w, p, 'social', `I was wrong to suspect ${q.name}.`);
    }
  }
}

/** Every 240 ticks per person (world.ts): lapse, drop, prune. */
export function tendMissing(w: World, p: Person): void {
  if (p.homeUse && hasFoundMissing(w)) {
    if (p.homeUse.some((u) => w.tick - u.at > USE_LIFE)) p.homeUse = p.homeUse.filter((u) => w.tick - u.at <= USE_LIFE);
    if (!p.homeUse.length) delete p.homeUse;
  }
  const m = p.missing;
  if (!m || !hasFoundMissing(w)) return;
  if (p.beliefs[m.id]?.hh !== p.hhId) { settle(w, p, 'moved'); return; }
  if (w.tick - m.at > WORRY_LIFE) { settle(w, p, 'lapsed'); return; }
  if (m.name && knowsDeath(p, m.name.id)) delete m.name; // they cannot be asked now, and nothing was ever known
  if (m.worried !== undefined) return;
  const late = w.tick - m.at > ASK_FOR;
  if (left(w, p, m) >= MIN_MISSING && (late ? !grownToAsk(w, p, m.asked) : !unasked(w, p, m.asked))) worry(w, p);
  else if (late) settle(w, p, 'lapsed'); // somebody at home was never asked, and very likely had it
}
const left = (w: World, p: Person, m: MissingFood): number => m.n - ordinary(w, p, m.asked, m.at - m.since);

// ── what is said ──

export interface MissingTalk { ask: string; reply: string }
const mayRaise = (w: World, p: Person, m: MissingFood, q: Person): boolean =>
  !!m.name && m.name.id === q.id && m.name.raised === undefined && stageOf(w, q) !== 'child' && !(m.name.how === 'near' && p.traits.caution > 0.75);

/** Who this person would speak to about it now, and why. Null for anybody else. */
export function missingAsk(w: World, p: Person, q: Person): { kind: 'mate' | 'name' | 'neighbour'; score: number; why: string } | null {
  const m = p.missing;
  if (!m || !hasFoundMissing(w)) return null;
  if (mayRaise(w, p, m, q)) return { kind: 'name', score: 30 + 14 * (1 - p.traits.caution), why: `${nameOf(w, m.name!.by)} ${m.name!.how === 'taking' ? 'said they saw them take food from our store' : 'saw them near our store'}` };
  if (m.asked.includes(q.id) || m.asked.length >= ASKED_MAX) return null;
  if (matesOf(w, p).includes(q.id)) return { kind: 'mate', score: 38, why: `${units(m.n)} I cannot account for at home` };
  if (m.worried === undefined || m.name || q.hhId === p.hhId || stageOf(w, q) === 'child') return null;
  const mates = matesOf(w, p);
  if (m.asked.filter((id) => !mates.includes(id)).length >= NEIGHBOURS_MAX) return null;
  return { kind: 'neighbour', score: 18 + 20 * p.traits.sociability, why: 'they may have seen something near our store' };
}

/** One beat of an ordinary conversation (social.ts phaseNews): S raises it with L, and L answers from L's own memory. */
export function speakMissing(w: World, S: Person, L: Person): MissingTalk | null {
  const m = S.missing;
  if (!m) return null;
  const ask = missingAsk(w, S, L);
  if (!ask) return null;
  if (ask.kind === 'name') return raise(w, S, L, m);
  m.asked.push(L.id);
  return ask.kind === 'mate' ? askMate(w, S, L, m) : askNeighbour(w, S, L, m);
}

function askMate(w: World, S: Person, L: Person, m: MissingFood): MissingTalk {
  const used = usedBetween(L, m.id, m.since, m.at, (h) => h !== 'given' && h !== 'uninvited');
  const n = sum(used), gave = used.find((u) => u.how === 'gave');
  m.n = Math.max(0, m.n - n);
  const reply = !n ? 'Not me. I took nothing.' : gave && gave.who ? `I gave some to ${nameOf(w, gave.who)}.` : used.some((u) => u.how === 'table') ? 'That went on the table.' : `That was me. I had ${n}.`;
  addLog(w, S, 'social', n ? `${L.name} accounts for ${n} of the food missing at home.` : `${L.name} does not know about the food missing at home.`);
  // most of it explained is explained: the rest is what turned, or a miscount
  if (n && (left(w, S, m) < MIN_MISSING || m.n <= n)) settle(w, S, gave?.who ? 'given' : 'housemate', gave?.who ?? L.id);
  else {
    if (!n) hearName(w, S, L, m, false); // a housemate who saw it happen says so
    if (S.missing && m.worried === undefined && !unasked(w, S, m.asked)) { if (left(w, S, m) >= MIN_MISSING) worry(w, S); else settle(w, S, 'lapsed'); }
  }
  return { ask: 'Some of our food is gone. Did you have it?', reply };
}

function askNeighbour(w: World, S: Person, L: Person, m: MissingFood): MissingTalk {
  const got = hearName(w, S, L, m, true);
  if (!got) addLog(w, S, 'social', `${L.name} saw nothing near our store.`);
  return { ask: 'Food is missing from our store. Did you see anybody there?', reply: got ?? 'No. I saw nobody there.' };
}

/** What L can say of who was there: a story they hold about this store, or their own last sight of somebody beside it. */
function hearName(w: World, S: Person, L: Person, m: MissingFood, sightings: boolean): string | null {
  const free = (id: number): boolean => id !== S.id && id !== L.id && !m.asked.includes(id) && !knowsDeath(S, id);
  const story = (L.heard ?? []).find((r) => r.kind === 'thief' && r.store === m.id && r.tick > m.since && r.tick <= m.at && free(r.about));
  if (story) {
    m.name = { id: story.about, by: L.id, at: w.tick, how: 'taking' };
    addLog(w, S, 'social', `${L.name} says ${story.hops ? 'they were told' : 'they saw'} that ${nameOf(w, story.about)} took food from our store.`);
    return `${story.hops ? 'I was told it was' : 'I saw'} ${nameOf(w, story.about)}.`;
  }
  const place = S.beliefs[m.id], mates = matesOf(w, S);
  if (!sightings || !place) return null;
  let best = 0, when = -1;
  for (const key in L.whereabouts) {
    const id = Number(key), v = L.whereabouts[id];
    if (v.from !== undefined || v.room || v.tick <= m.since || v.tick > m.at || v.tick <= when || mates.includes(id) || !free(id)) continue;
    if (Math.hypot(v.x - place.x, v.y - place.y) <= NEAR_STORE) { best = id; when = v.tick; }
  }
  if (!best || w.byId.get(best)?.ent !== 'person') return null;
  const r = S.relations[best];
  if (r && r.affinity >= 35 && r.trust >= 30) {
    addLog(w, S, 'social', `${L.name} saw ${nameOf(w, best)} near our store. I would not think it of them.`);
    return `Only ${nameOf(w, best)}, passing.`;
  }
  m.name = { id: best, by: L.id, at: w.tick, how: 'near' };
  addLog(w, S, 'social', `${L.name} saw ${nameOf(w, best)} near our store. That is no proof of anything.`);
  return `I saw ${nameOf(w, best)} near there. I cannot say more.`;
}

/** S asks the person they were told of. Q answers from Q's own memory, and S weighs the answer without knowing whether it is true. */
function raise(w: World, S: Person, Q: Person, m: MissingFood): MissingTalk {
  const name = m.name!;
  name.raised = w.tick;
  if (m.asked.length < ASKED_MAX) m.asked.push(Q.id);
  const ask = `Food is missing from our store. ${name.how === 'taking' ? 'I was told you took some.' : 'Were you there?'}`;
  const given = usedBetween(Q, m.id, m.since, m.at, (h) => h === 'given'), took = usedBetween(Q, m.id, m.since, m.at, (h) => h === 'uninvited');
  if (given.length) {
    m.n = Math.max(0, m.n - sum(given));
    addLog(w, Q, 'social', `${S.name} asked me about missing food. I told them it was given to me.`);
    if (m.n < MIN_MISSING) settle(w, S, 'given', Q.id); else delete m.name;
    return { ask, reply: `${given[0].who ? nameOf(w, given[0].who) : 'Your household'} gave me some.` };
  }
  const honest = 0.5 * Q.traits.generosity + (Q.relations[S.id]?.affinity ?? 0) / 300 + (name.how === 'taking' ? 0.2 : 0);
  if (took.length && honest >= 0.4) return ownUp(w, S, Q, sum(took), ask);
  addLog(w, Q, 'social', `${S.name} asked me about food missing from their store. I said it was not me.`);
  const mine = S.relations[Q.id]?.trust ?? 0, teller = S.relations[name.by]?.trust ?? 0;
  const believed = name.how === 'near' ? mine >= 5 || S.traits.generosity >= 0.5 : mine > teller;
  addEvent(w, 'social', `${S.name} asked ${Q.name} about food missing from their store. ${Q.name} said it was not them${believed ? `, and ${S.name} accepted that` : ''}.`, [S.id, Q.id], S.x, S.y);
  adjustRel(Q, S.id, w.tick, { aff: -2, trust: -1, note: `asked me about food missing from their store` });
  if (believed) {
    delete m.name;
    addLog(w, S, 'social', `${Q.name} says it was not them, and I take their word.`);
  } else {
    addLog(w, S, 'social', `${Q.name} says it was not them. I still suspect them, but I do not know.`);
    adjustRel(S, Q.id, w.tick, { trust: -3, note: `I suspect ${Q.name} over food missing from our store, and do not know` });
    if (name.how === 'taking') openGrievance(w, S, Q, 'harm', `${nameOf(w, name.by)} told me ${Q.name} took food from our store, and ${Q.name} says not`, 20);
  }
  return { ask, reply: 'It was not me.' };
}

function ownUp(w: World, S: Person, Q: Person, n: number, ask: string): MissingTalk {
  let back = 0;
  for (const k of Object.keys(Q.inv).sort() as ItemKind[]) {
    if (!foodUnits({ [k]: 1 } as Items)) continue;
    const spare = Math.min(n - back, foodUnits(Q.inv) - 1, Q.inv[k] ?? 0);
    if (spare > 0) back += transfer(w, Q.inv, S.inv, carryCap(w, S), k, spare, 'person:' + Q.id, 'person:' + S.id, 'made amends');
  }
  addLog(w, Q, 'social', `I told ${S.name} I had taken ${n} food from their store${back ? ` and gave back ${back}` : ''}.`);
  addEvent(w, 'social', `${S.name} asked ${Q.name} about missing food. ${Q.name} owned up to taking it${back ? ` and gave back ${back}` : ''}.`, [S.id, Q.id], S.x, S.y);
  adjustRel(S, Q.id, w.tick, { aff: back ? -1 : -4, trust: back ? -3 : -6, note: `${Q.name} owned up to taking food from our store` });
  if (back) amendName(w, S, Q.id, 'harm'); // rules 366: owned up and gave some back
  if (!back) openGrievance(w, S, Q, 'harm', `${Q.name} owned up to taking food from our store`, 25);
  settle(w, S, 'owned-up', Q.id);
  return { ask, reply: back ? 'It was me. I was hungry. Take this back.' : 'It was me. I was hungry. I am sorry.' };
}

// ── looking in on the store ──

/** A worried and careful person goes back to count again. Arriving near is an ordinary sight; nothing else happens there. */
export function lookInOption(ctx: Ctx): void {
  const { world: w, p } = ctx, m = p.missing;
  if (!m || m.worried === undefined || !hasFoundMissing(w) || p.traits.caution < 0.45 || p.indoors === m.id) return;
  if (ctx.criticals.length || ctx.dangers.length || w.tick - (m.looked ?? 0) < DAY / 4) return;
  const b = p.beliefs[m.id];
  if (!b || w.tick - b.seen < DAY / 8) return;
  const walk = eta(ctx, b.x, b.y);
  const sc = new Scorer().add('food went missing there', 8 + 22 * p.traits.caution).add('walking', -pen(walk));
  if (sc.total <= 0) return;
  const label = 'Look in on our store', goal = 'to see whether any more food has gone';
  addOption(ctx, {
    kind: 'wander', label, goal, need: null, util: sc.total, parts: sc.parts, eta: walk + 20, key: `look_in:${b.id}`, targetId: b.id, tag: 'store',
    make: () => {
      const spot = spotNear(w, p, b);
      if (!spot || !p.missing) return null;
      p.missing.looked = w.tick;
      return newActivity(w, p, { kind: 'wander', label, goal, spotX: spot.x, spotY: spot.y, tx: b.x, ty: b.y, utility: sc.total, minCommit: 20, maxTicks: 500 });
    },
  });
}

// ── the inspector, and a save ──

export function missingLines(w: World, p: Person): string[] {
  const m = p.missing, q = p.missingPast, out: string[] = [];
  if (!supported(w)) return out;
  const day = (t: number): string => `day ${Math.floor(t / DAY) + 1}`;
  if (m) {
    out.push(`Counted ${m.counted} food at home, then ${m.found} on ${day(m.at)}. ${m.n} still missing. ${m.worried === undefined ? 'Asking at home' : 'Nobody asked so far can account for it'}${m.asked.length ? ` (asked ${m.asked.map((id) => nameOf(w, id)).join(', ')})` : ''}.`);
    if (m.name) out.push(`${m.name.raised !== undefined ? `Suspects ${nameOf(w, m.name.id)}, who says it was not them` : `Means to ask ${nameOf(w, m.name.id)}`}: ${nameOf(w, m.name.by)} ${m.name.how === 'taking' ? 'told them of a taking' : 'saw them near the store'}. Not known to be true.`);
  } else if (q) {
    out.push(`Food found missing on ${day(q.at)}: ${{ housemate: `${nameOf(w, q.who ?? 0)} accounted for it`, given: `it had been given to ${nameOf(w, q.who ?? 0)}`, 'owned-up': `${nameOf(w, q.who ?? 0)} owned up to it`, quiet: 'never explained, but nothing more went', lapsed: 'never explained', moved: 'never explained before they left that store' }[q.end]}.`);
  }
  return out;
}

export function validateFoundMissing(w: World): void {
  const int = (n: unknown, min: number, max: number): boolean => Number.isSafeInteger(n) && Number(n) >= min && Number(n) <= max;
  const id = (n: unknown): boolean => int(n, 1, Number.MAX_SAFE_INTEGER), tick = (n: unknown): boolean => int(n, 0, w.tick), some = (n: unknown): boolean => int(n, 0, 1e6);
  const only = (o: object, keys: string[]): boolean => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every((k) => keys.includes(k));
  for (const p of w.persons) {
    const bad = (why: string): never => { throw new Error(`Invalid missing food for person ${p.id}: ${why}`); };
    const { missing: m, missingPast: q, homeUse: u } = p;
    if ((m !== undefined || q !== undefined || u !== undefined || p.heard?.some((r) => r.store !== undefined)) && !supported(w)) bad('unsupported rules');
    for (const r of p.heard ?? []) if (r.store !== undefined && (r.kind !== 'thief' || !id(r.store))) bad('story');
    if (u !== undefined && (!Array.isArray(u) || u.length > USE_MAX || u.some((x) => !only(x, ['at', 'id', 'n', 'how', 'who']) || !tick(x.at) || !id(x.id) || !int(x.n, 1, 1e6)
      || !['ate', 'took', 'table', 'gave', 'given', 'uninvited'].includes(x.how) || (x.who !== undefined && !id(x.who))))) bad('takings');
    if (q !== undefined && (!only(q, ['at', 'tick', 'n', 'end', 'worried', 'who']) || !tick(q.tick) || !int(q.at, 0, q.tick) || !some(q.n) || typeof q.worried !== 'boolean'
      || !['housemate', 'given', 'owned-up', 'quiet', 'lapsed', 'moved'].includes(q.end) || (q.who !== undefined && !id(q.who)))) bad('closed matter');
    if (m === undefined) continue;
    if (!only(m, ['id', 'n', 'since', 'at', 'counted', 'found', 'asked', 'worried', 'name', 'looks', 'looked']) || !id(m.id) || !some(m.n) || !tick(m.at) || !int(m.since, 0, m.at)
      || !some(m.counted) || !int(m.found, 0, m.counted) || !int(m.looks, 0, 99) || (m.worried !== undefined && !int(m.worried, m.at, w.tick)) || (m.looked !== undefined && !tick(m.looked))) bad('open matter');
    if (!Array.isArray(m.asked) || m.asked.length > ASKED_MAX || m.asked.some((x) => !id(x) || x === p.id) || new Set(m.asked).size !== m.asked.length) bad('people asked');
    const s = m.name;
    if (s !== undefined && (!only(s, ['id', 'by', 'at', 'how', 'raised']) || !id(s.id) || s.id === p.id || !id(s.by) || !int(s.at, m.at, w.tick) || !['taking', 'near'].includes(s.how)
      || (s.raised !== undefined && !int(s.raised, s.at, w.tick)))) bad('name');
  }
}
