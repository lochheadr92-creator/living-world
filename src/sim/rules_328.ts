// Rules 328: emotional memories (docs/MEMORIES_328.md). Stage Two of the emotional development plan. Rich worlds at
// rules 328 or later, one switch, lab arm `rich-no-328`.
//
// A person keeps up to 16 memories of what mattered to them. A memory is formed only from one of their own appraisal
// records (rules_327.ts), the same record the preference took: a strong outcome, a first, a loss, a narrow escape. It
// stores where it happened (a 4-tile cell), who the event involved (explicit evidence from rules 331), and a pointer
// to the appraisal, never a copy of grief, grievance, relation or object records. Repeated
// experiences of the same kind with the same person at the same place merge into one memory.
//
// Recall happens only on an event: the person starts an activity in the memory's area at its place, or someone the
// memory is about newly comes into sight. Each memory has a one-day cooldown and its pull on mood shrinks each time it
// is recalled (subject to renewed appreciation at 331). Recall runs inside withoutAppraisal() to prevent recursion.
// A warm memory of a person
// makes approaching them a little likelier, a sore one a little less (at most 3, after every hard filter, never against a
// bodily need). Memories never choose a leisure destination in this version (Gate A decision, 19 December 2026).
import { DAY, SENSE_RADIUS } from './constants';
import { sees } from './wellbeing';
import { reminder } from './rules_331';
import { isRich, lift, think } from './mood';
import { RULES_328_FROM, RULES_331_FROM, runsRulesVersion } from './rulesversion';
import { AREAS, registerAppraisalConsumer, recordAppraisal, withoutAppraisal, areaOfActivity, prefersQuiet } from './rules_327';
import type { Appraisal } from './rules_327';
import type { Ctx, Option } from './optutil';
import type { Activity, Person, World } from './types';

let on = true;
export const memoriesOn = (): boolean => on;
export function setMemories(enabled: boolean): void { on = enabled; }
export const hasMemories = (w: World): boolean => on && isRich(w) && runsRulesVersion(w, RULES_328_FROM);

export const MEMORIES_MAX = 16;
export const MEMORY_CELL = 4;
export const RECALL_COOLDOWN = DAY;
export const MEMORY_PULL_MAX = 3;
/** an outcome this strong, either way, is worth remembering */
export const MEMORABLE = 5;
/** above this a memory is protected from eviction while any unprotected one remains */
export const PROTECTED_AT = 80;
const CREDITED_MAX = 32;

export interface Memory {
  /** Last time this person mentioned or recognised this particular meal. */
  discussed?: number;
  id: number; at: number; app: number; area: Appraisal['area']; cause: string; who: number; cell: string;
  w: number; sig: number; why: string; n: number; recalls: number; last: number; familiarity?: number;
}

/** Thoughts with no area that are still worth remembering: they become appraisal records with no area (no preference). */
const MEMORY_ONLY: [string, number][] = [['lost:', 60], ['lift:relief:danger', 40], ['rescued', 40], ['named_child', 60], ['birth', 50], ['lift:bond:wedding', 50], ['lift:bond:partner', 50], ['reunion', 40]];
const SPECIAL: [string, number][] = [['first:', 40], ['lift:pride:first', 40], ['lift:pride:building', 50], ['killed_wolf', 50], ['injured', 40], ['hunt', 20], ['useful', 20], ...MEMORY_ONLY];
const bonus = (cause: string) => SPECIAL.find(([k]) => cause.startsWith(k))?.[1] ?? 0;

export const cellOf = (x: number, y: number) => `${Math.floor(x / MEMORY_CELL)},${Math.floor(y / MEMORY_CELL)}`;

/** From 331 the outcome must supply its own subject. A concurrent conversation or destination proves nothing. */
function whoOf(w: World, p: Person, cause: string, participant?: number): number {
  if (runsRulesVersion(w, RULES_331_FROM)) {
    const named = /^(?:lost|argued):(\d+)$/.exec(cause);
    const id = named ? Number(named[1]) : participant;
    if (!id || id === p.id) return 0;
    // By the time news arrives, the deceased may have left the live index.
    if (cause.startsWith('lost:') && p.relations[id]?.deathKnown) return id;
    if (cause === 'birth' && p.relations[id]?.birth?.source === 'told') return id;
    return w.byId.get(id)?.ent === 'person' ? id : 0;
  }
  // Earlier replays also used incidental targets.
  const m = /:(\d+)$/.exec(cause);
  if (m && w.byId.get(Number(m[1]))?.ent === 'person') return Number(m[1]);
  const c = p.convId ? w.conversations?.find(x => x.id === p.convId) : undefined;
  if (c) return c.a === p.id ? c.b : c.a;
  const a = p.activity;
  if (a && a.targetType === 'person' && a.targetId) return a.targetId;
  return 0;
}

/** mood.ts think: an area-less thought worth remembering becomes an appraisal record (rules 328 only). */
export function appraiseMemoryThought(w: World, p: Person, kind: string, value: number, why: string, participant?: number): void {
  if (!hasMemories(w) || !p.alive || !value) return;
  if (!MEMORY_ONLY.some(([k]) => kind.startsWith(k))) return;
  let source: Appraisal['src'] = 'did';
  if (kind.startsWith('lost:') && runsRulesVersion(w, RULES_331_FROM)) {
    const notice = p.relations[Number(kind.slice(5))]?.deathKnown;
    if (notice) source = notice.source === 'told' ? 'told' : 'saw';
  }
  // A later meeting or report has its own wording and provenance.
  if (kind === 'birth' && participant && runsRulesVersion(w, RULES_331_FROM)) {
    const b = p.relations[participant]?.birth;
    if (b) {
      if (b.source === 'pending') return;
      source = b.source === 'gave birth' ? 'did' : b.source === 'told' ? 'told' : 'saw';
    } else {
      const baby = w.byId.get(participant);
      if (baby?.ent === 'person' && baby.parents[1] === p.id) {
        if (!sees(w, p, baby, SENSE_RADIUS)) return;
        source = 'saw';
      }
    }
  }
  recordAppraisal(w, p, null, kind, value > 0 ? 'success' : 'frustration', Math.max(-10, Math.min(10, value)), source, why, participant);
}

/** The memory consumer: each appraisal id is taken at most once. */
export function creditMemory(w: World, p: Person, app: Appraisal, why: string, participant?: number): boolean {
  if (!hasMemories(w)) return false;
  const t = p.taste!;
  const credited = (t.credited.mem ??= []);
  if (credited.includes(app.id)) return false;
  t.credited.mem = [...credited, app.id].slice(-CREDITED_MAX);
  const extra = bonus(app.cause);
  if (Math.abs(app.w) < MEMORABLE && !extra) return false;
  const who = whoOf(w, p, app.cause, participant), cell = cellOf(p.x, p.y);
  const list = (p.memories ??= []);
  const specific = runsRulesVersion(w, RULES_331_FROM);
  const same = list.find(m => m.cause === app.cause && m.who === who && m.cell === cell && (!specific || m.area === app.area));
  if (same) {
    same.n = Math.min(99, same.n + 1);
    same.sig = Math.min(100, same.sig + 5);
    same.at = w.tick; same.app = app.id;
    // The appraisal and the remembered example must refer to the same outcome.
    if (specific) same.why = why.slice(0, 80);
    if (Math.abs(app.w) > Math.abs(same.w)) same.w = app.w;
    return true;
  }
  list.push({ id: app.id, at: w.tick, app: app.id, area: app.area, cause: app.cause, who, cell, w: app.w,
    sig: Math.min(100, Math.round(Math.abs(app.w) * 6 + extra)), why: why.slice(0, 80), n: 1, recalls: 0, last: -1 });
  if (list.length > MEMORIES_MAX) list.splice(list.indexOf(evictee(w, list)), 1);
  return true;
}

/** Deterministic eviction: lowest kept value first (significance, faded by age, raised by recall), protected last, oldest on ties. */
function evictee(w: World, list: Memory[]): Memory {
  const value = (m: Memory) => m.sig * Math.pow(0.5, (w.tick - m.at) / (10 * DAY)) + 2 * m.recalls;
  const open = list.filter(m => m.sig < PROTECTED_AT);
  return (open.length ? open : list).reduce((a, b) => (value(b) < value(a) || (value(b) === value(a) && b.id < a.id) ? b : a));
}

function recall(w: World, p: Person, m: Memory): void {
  const response = reminder(w, m);
  m.recalls = Math.min(99, m.recalls + 1);
  m.last = w.tick;
  const count = response ? m.familiarity! : m.recalls;
  const size = Math.round(Math.min(3, m.sig / 25) / (1 + 0.5 * (count - 1)) * 10) / 10;
  const admitted = size >= 0.3 && withoutAppraisal(() => {
    const words = `I remember ${m.why}`;
    if (m.w > 0) return lift(w, p, m.who ? 'bond' : 'fun', 'memory', size, DAY / 4, words, undefined, 0);
    think(w, p, 'memory:sore', -size, DAY / 4, words);
    return true;
  });
  if (response) w.hooks?.onAdaptation?.(p, 'memory', m.app, response, admitted);
}
const ready = (w: World, m: Memory) => m.last < 0 || w.tick - m.last >= RECALL_COOLDOWN;

/** activities.ts startActivity: an activity in a memory's area at its place brings it back (one memory, the strongest). */
export function recallOnStart(w: World, p: Person, a: Activity): void {
  if (!hasMemories(w) || !p.memories?.length) return;
  const area = areaOfActivity(w, p, a);
  if (!area) return;
  const cell = cellOf(a.tx ?? p.x, a.ty ?? p.y);
  const m = p.memories.filter(x => x.area === area && x.cell === cell && ready(w, x)).sort((x, y) => y.sig - x.sig || x.id - y.id)[0];
  if (m) recall(w, p, m);
}

/** world.ts, after perceive: someone a memory is about has just come into sight. */
export function recallOnSight(w: World, p: Person, before: Set<number>): void {
  if (!hasMemories(w) || !p.memories?.some(m => m.who)) return;
  for (const s of p.seen) {
    if (s.ent !== 'person' || before.has(s.id)) continue;
    const m = p.memories.filter(x => x.who === s.id && ready(w, x)).sort((x, y) => y.sig - x.sig || x.id - y.id)[0];
    if (m) recall(w, p, m);
  }
}
export const seenIds = (p: Person): Set<number> => new Set(p.seen.filter(s => s.ent === 'person').map(s => s.id));
export const watchesFaces = (w: World, p: Person): boolean => hasMemories(w) && !!p.memories?.some(m => m.who);

/** An apology or a mediation: the remedy for a sore memory, not something a sore memory argues against. */
export const isPeacemaking = (o: Option): boolean => o.tag === 'peace' || /:(apologize|mediate)(:|$)/.test(o.key);

/** decision.ts rankLegal: warm memories of a person make approaching them likelier, sore ones less. Same guards as rules 327. */
export function tiltMemories(ctx: Ctx, scored: { o: Option; s: number }[]): void {
  for (const x of scored) delete x.o.memoryReason;
  const { world: w, p } = ctx;
  if (!hasMemories(w) || !p.memories?.some(m => m.who) || prefersQuiet(ctx, scored)) return;
  for (const x of scored) {
    if (!['socialize', 'converse', 'visit'].includes(x.o.kind) || !x.o.targetId) continue;
    const mine = p.memories.filter(m => m.who === x.o.targetId);
    if (!mine.length) continue;
    let pull = Math.max(-MEMORY_PULL_MAX, Math.min(MEMORY_PULL_MAX, mine.reduce((a, m) => a + Math.sign(m.w) * m.sig / 50, 0)));
    // a sore memory never makes making peace less likely (the 12-day check found it lowering an apology)
    if (pull < 0 && isPeacemaking(x.o)) pull = 0;
    if (Math.abs(pull) < 0.05) continue;
    x.s += pull;
    const specific = runsRulesVersion(w, RULES_331_FROM);
    // The strongest single experience can disagree with the net weight of several others.
    const support = specific ? mine.filter(m => Math.sign(m.w) === Math.sign(pull)) : mine;
    const top = support.reduce((a, b) => (b.sig > a.sig ? b : a));
    const feeling = pull > 0 ? 'I remember good times with them' : specific ? 'I remember a setback' : 'I remember how it went last time';
    x.o = { ...x.o, memoryReason: `${feeling}: ${top.why} (#${top.app}) (${pull > 0 ? '+' : ''}${pull.toFixed(1)})` };
  }
}

export function describeMemories(w: World, p: Person): string[] {
  if (!p.memories?.length) return [];
  const name = (id: number) => { const q = w.byId.get(id); return q && q.ent === 'person' ? (q as Person).name : 'someone'; };
  const link = (m: Memory) => {
    if (runsRulesVersion(w, RULES_331_FROM)) {
      if (m.cause.startsWith('lost:')) return ''; // The notice names the person and how the news arrived.
      if (m.cause === 'failed:give') return ' (trying to reach ' + name(m.who) + ')';
    }
    return ' (with ' + name(m.who) + ')';
  };
  return [...p.memories].sort((a, b) => b.sig - a.sig || b.at - a.at).slice(0, 5).map(m => {
    if (m.n > 1 && runsRulesVersion(w, RULES_331_FROM))
      return `Meaningful memory · Latest example · ${m.why.replace(/\.$/, '')}${m.who ? link(m) : ''} (#${m.app}).`;
    return `Meaningful memory: I remember ${m.why}${m.who ? link(m) : ''}${m.n > 1 ? `, ${m.n} times` : ''} (#${m.app}).`;
  });
}

export function validateMemories(w: World): void {
  for (const p of w.persons) {
    if (p.memories === undefined) continue;
    if (!isRich(w) || !runsRulesVersion(w, RULES_328_FROM) || !Array.isArray(p.memories) || p.memories.length > MEMORIES_MAX) throw new Error('Invalid memories');
    for (const m of p.memories) {
      if (!m || !Number.isSafeInteger(m.id) || !Number.isSafeInteger(m.app) || !Number.isSafeInteger(m.at) || m.at > w.tick || typeof m.cause !== 'string'
        || !Number.isSafeInteger(m.who) || typeof m.cell !== 'string' || !Number.isFinite(m.w) || !Number.isFinite(m.sig) || m.sig < 0 || m.sig > 100
        || (m.area !== null && !AREAS.includes(m.area)) || typeof m.why !== 'string' || !Number.isSafeInteger(m.n) || !Number.isSafeInteger(m.recalls) || !Number.isSafeInteger(m.last))
        throw new Error('Invalid memory');
    }
  }
}

registerAppraisalConsumer(creditMemory);

