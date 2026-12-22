import { DAY } from './constants';
import { stillTooCold, validateColdWake } from './cold_waking';
import { recallsPatch, validatePatch, type InterruptedPatch } from './home_maintenance';
import { markWarmthStrategy, describeWarmthExperience, validateWarmthExperience } from './task_warmth';
import type { ThermalObservation } from './task_warmth';
import { FLOOD_ROUTE_GAVE_UP } from './flood_access';
import { runsRulesVersion } from './rulesversion';
import type { Option } from './optutil';
import type { Activity, Items, Person, World } from './types';

interface Task {
  key: string;
  kind: string;
  target: number;
  need: string | null;
  label: string;
}
interface Attempt extends Task {
  pack: string;
}
interface Failure extends Task {
  activity: number;
  tick: number;
  pack: string;
  place: string;
  reason: string;
  /** Rules 311. Route: the failure was the way there. Carry: it depended on what was in hand. Absent before 311. */
  about?: 'route' | 'carry';
  alternative?: Task;
  preparation?: Task;
}
export interface TaskExperience {
  patch?: InterruptedPatch;
  /** Rules 346. Removed on physically warming enough to sleep again. */
  coldWake?: number;
  /** Rules 341: at most six actual local thermal spans; completion remains a separate record. */
  thermal?: ThermalObservation[];
  /** A real selected change of thermal strategy, not merely considering an option. */
  thermalUntil?: number;
  failures: Failure[];
  successes: (Task & { tick: number; pack: string; place: string })[];
  pending?: { failure: number; step?: Task; after?: string };
}
const limit = 12;
const lifetime = 2 * DAY;
let enabled = true;
export const taskLearningOn = () => enabled;
export function setTaskLearning(on: boolean): void { enabled = on; }
let routeMemory = true;
export const taskRouteMemoryOn = () => routeMemory;
export function setTaskRouteMemory(on: boolean): void { routeMemory = on; }
/** Off by default. A listener cannot change a score, a draw or the save. */
export interface TaskRouteTrace {
  tick: number;
  person: number;
  target: number;
  packMatch: boolean;
  applied: boolean;
}
let routeTrace: ((row: TaskRouteTrace) => void) | null = null;
export function setTaskRouteTrace(fn: ((row: TaskRouteTrace) => void) | null): void { routeTrace = fn; }
const eligible = (w: World) => w.settings.dynamics === 'rich' && runsRulesVersion(w, 310);
const routeApplies = (w: World, f: Failure) => routeMemory && runsRulesVersion(w, 311) && f.about === 'route';
const active = (w: World) => enabled && eligible(w);
const contents = (items: Items = {}) => Object.keys(items).sort()
  .filter(k => (items[k as keyof Items] ?? 0) > 0)
  .map(k => k + '=' + items[k as keyof Items]).join(',');
function place(p: Person, target: number): string {
  const seen = p.seen.find(other => other.id === target);
  if (seen) return JSON.stringify([seen.ent, seen.act, seen.busyTalking, seen.asleep,
  seen.hungry, seen.thirsty, seen.tired, seen.cold, seen.hurt, seen.carrying, seen.plenty]);
  const b = p.beliefs[target];
  return b ? JSON.stringify([b.kind, b.state, b.amount, b.cropSeeds, contents(b.items), contents(b.need), b.src, b.from]) : '';
}
function same(a: Task, b: Task): boolean {
  return (a.key && b.key ? a.key === b.key : a.label === b.label) && a.kind === b.kind && a.target === b.target && a.need === b.need;
}
function task(o: Option): Task {
  return { key: o.key, kind: o.kind, target: o.targetId, need: o.need, label: o.label };
}
function comparable(a: Task, b: Task): boolean {
  return a.need !== null ? a.need === b.need : a.kind === b.kind && b.need === null;
}
export function prepareTaskAttempt(w: World, p: Person, a: Activity, o: Option): void {
  if (active(w)) {
    a.data.taskAttempt = { ...task(o), pack: contents(p.inv) } satisfies Attempt;
    a.data.taskPlace = place(p, o.targetId);
    markWarmthStrategy(w, p, a, o);
  }
}
export function prepareDirectAttempt(w: World, p: Person, a: Activity): void {
  if (!active(w) || a.data.taskAttempt) return;
  a.data.taskAttempt = { key: a.data.optKey ?? '', kind: a.kind, target: a.targetId, need: a.need, label: a.label, pack: contents(p.inv) } satisfies Attempt;
  a.data.taskPlace = place(p, a.targetId);
}
export function finishTaskAttempt(w: World, p: Person, a: Activity, outcome: string, detail: string): void {
  if (!active(w)) return;
  const attempt = a.data.taskAttempt as Attempt | undefined;
  let memory = p.taskExperience;
  if (!attempt || (outcome !== 'failed' && outcome !== 'success')) {
    if (memory) delete memory.pending;
    return;
  }
  memory = p.taskExperience ??= { failures: [], successes: [] };
  memory.failures = memory.failures.filter(f => w.tick - f.tick <= lifetime);
  const pack = contents(p.inv);
  const { pack: before, ...action } = attempt;
  memory.successes = memory.successes.filter(s => w.tick - s.tick <= lifetime && !(same(s, action) && s.pack === before && s.place === a.data.taskPlace));
  if (outcome === 'failed') {
    const here = place(p, action.target);
    const reason = detail.slice(0, 160);
    const about = runsRulesVersion(w, 311) ? (reason === FLOOD_ROUTE_GAVE_UP ? 'route' as const : 'carry' as const) : undefined;
    memory.failures = memory.failures.filter(f => {
      if (!same(f, action) || f.place !== here) return true;
      if (f.pack === pack) return false;
      return !(about === 'route' && routeApplies(w, f));
    });
    const recorded: Failure = { ...action, activity: a.id, tick: w.tick, pack, place: here, reason };
    if (about) recorded.about = about;
    memory.failures.push(recorded);
    if (memory.failures.length > limit) memory.failures.shift();
    memory.pending = { failure: a.id };
    return;
  }
  const pending = memory.pending;
  const failed = pending && memory.failures.find(f => f.activity === pending.failure);
  delete memory.pending;
  if (failed && pending) {
    if (!pending.step && !same(action, failed) && before === failed.pack) {
      if (comparable(action, failed)) failed.alternative = action;
      if (pack !== before) memory.pending = { failure: failed.activity, step: action, after: pack };
    } else if (pending.step && same(action, failed) && before === pending.after) {
      failed.preparation = pending.step;
    }
  }
  // A successful retry from the same pack supersedes its earlier failure.
  // A route failure is about the way, so a success at that place clears it whatever is now in hand.
  memory.failures = memory.failures.filter(f => {
    if (!same(f, action) || f.place !== a.data.taskPlace) return true;
    if (f.pack === before) return false;
    return !routeApplies(w, f);
  });
  memory.successes.push({ ...action, tick: w.tick, pack: before, place: a.data.taskPlace });
  if (memory.successes.length > limit) memory.successes.shift();
}

type Ranked = { o: Option; s: number };
export function weighTaskExperience(w: World, p: Person, ranked: Ranked[]): void {
  const memory = p.taskExperience;
  for (const row of ranked) delete row.o.taskExperienceReason;
  if (!active(w) || !memory || ranked.length < 2) return;
  const pack = contents(p.inv);
  const changes = new Map<Ranked, { delta: number; why: string }>();
  const adjust = (row: Ranked, delta: number, why: string) => {
    if (!changes.has(row)) changes.set(row, { delta, why });
  };
  for (let i = memory.failures.length - 1; i >= 0; i--) {
    const f = memory.failures[i];
    if (w.tick - f.tick > lifetime) continue;
    const packOk = pack === f.pack, placeOk = place(p, f.target) === f.place;
    const matches = (row: Ranked, t: Task) => same(task(row.o), t);
    const retry = ranked.find(row => matches(row, f));
    const route = routeApplies(w, f);
    if (!placeOk || !retry || (!packOk && !route)) continue;
    const prep = packOk && !!(f.preparation && ranked.some(row => matches(row, f.preparation!)));
    const alternative = packOk && !!(f.alternative && ranked.some(row => matches(row, f.alternative!)));
    const other = ranked.some(row => row !== retry && comparable(task(row.o), f));
    const penalize = (packOk && (prep || alternative || other)) || (!packOk && other);
    if (routeTrace && route) routeTrace({ tick: w.tick, person: p.id, target: f.target, packMatch: packOk, applied: penalize });
    if (prep) adjust(ranked.find(row => matches(row, f.preparation!))!, 6, `Previously did this before a successful retry of “${f.label}”`);
    if (alternative) adjust(ranked.find(row => matches(row, f.alternative!))!, 4, `Previously completed this after “${f.label}” failed`);
    if (penalize) adjust(retry, -4, packOk
      ? `Last attempt at “${f.label}” failed: ${f.reason}`
      : `Last attempt at “${f.label}” failed: ${f.reason}. What they carry now was not part of that failure.`);
  }
  for (const row of ranked) {
    const offer = task(row.o);
    if (changes.has(row) || !memory.successes.some(s => same(s, offer) && s.pack === pack && w.tick - s.tick <= lifetime && s.place === place(p, offer.target))) continue;
    if (ranked.some(other => other !== row && !same(task(other.o), offer) && comparable(task(other.o), offer)))
      adjust(row, 2, 'Previously completed this task in these remembered conditions');
  }
  for (const [row, { delta, why }] of changes) {
    row.s += delta;
    row.o.taskExperienceReason = why;
  }
}

export function validateTaskExperience(w: World): void {
  const text = (s: unknown) => typeof s === 'string';
  const taskValid = (t: Task) => t && text(t.key) && text(t.kind) && text(t.label)
    && Number.isSafeInteger(t.target) && (t.need === null || text(t.need));
  const contextValid = (s: { tick: number; pack: string; place: string }) => Number.isSafeInteger(s.tick)
    && s.tick >= 0 && s.tick <= w.tick && text(s.pack) && text(s.place);
  for (const p of w.persons) {
    validateWarmthExperience(w, p);
    validateColdWake(w, p);
    validatePatch(w, p);
    for (const a of [p.activity, p.suspended]) {
      if (!a || (a.data.taskAttempt === undefined && a.data.taskPlace === undefined)) continue;
      if (!eligible(w) || !taskValid(a.data.taskAttempt) || !text(a.data.taskAttempt.pack) || !text(a.data.taskPlace))
        throw Error('Invalid task attempt');
    }
    const m = p.taskExperience;
    if (m === undefined) continue;
    if (!eligible(w) || !m || !Array.isArray(m.failures) || !Array.isArray(m.successes)
      || m.failures.length > limit || m.successes.length > limit) throw Error('Invalid task experience');
    if (m.successes.some(s => !taskValid(s) || !contextValid(s))) throw Error('Invalid successful task experience');
    const routeVersion = runsRulesVersion(w, 311);
    if (m.failures.some(f => !taskValid(f) || !contextValid(f) || !Number.isSafeInteger(f.activity)
      || f.activity <= 0 || !text(f.reason) || f.reason.length > 160
      || (routeVersion ? (f.reason === FLOOD_ROUTE_GAVE_UP ? f.about !== 'route' : f.about !== 'carry') : f.about !== undefined)
      || (f.alternative !== undefined && !taskValid(f.alternative))
      || (f.preparation !== undefined && !taskValid(f.preparation)))) throw Error('Invalid failed task experience');
    if (m.pending !== undefined && (!m.pending || !m.failures.some(f => f.activity === m.pending!.failure)
      || (m.pending.step !== undefined ? !taskValid(m.pending.step) || !text(m.pending.after) : m.pending.after !== undefined)))
      throw Error('Invalid pending task experience');
  }
}

export function describeTaskExperience(w: World, p: Person): string[] {
  const memory = p.taskExperience;
  if (!memory) return [];
  const failures = memory.failures.filter(f => w.tick - f.tick <= lifetime).slice(-3).reverse();
  const successes = memory.successes.filter(s => w.tick - s.tick <= lifetime).slice(-3).reverse();
  return [
    ...(memory.patch && recallsPatch(w, p, p.beliefs[memory.patch.home])
      ? [`Interrupted at tick ${memory.patch.tick} while going to mend home #${memory.patch.home}. The roof still needed work when last seen.`] : []),
    ...(stillTooCold(w, p) ? [`Woke from the cold at tick ${memory.coldWake}. Still too cold to sleep.`] : []),
    ...describeWarmthExperience(w, p),
    ...failures.map(f => {
      let text = `Tried “${f.label}” at tick ${f.tick}. ${f.reason}.`;
      if (f.alternative) text += ` Afterwards completed “${f.alternative.label}”.`;
      if (f.preparation) text += ` Completed “${f.preparation.label}” before a successful retry.`;
      if (f.about === 'route') text += ' They remember the route, not what they were carrying.';
      return text;
    }),
    ...successes.map(s => `Completed “${s.label}” at tick ${s.tick}.`),
  ];
}
