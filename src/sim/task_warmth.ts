// Rules 341. The person feels a change while working under known protection.
// Finishing a task and getting warmer are separate observations.
import { DAY } from './constants';
import { RULES_341_FROM, runsRulesVersion } from './rulesversion';
import { hasHomeProtection } from './rules_340';
import { taskLearningOn } from './task_experience';
import { toolsHeldBy } from './toolreg';
import { isTextile, textileProtection } from './clothing';
import { currentFailure } from './knowledge';
import { dangerAt, eta } from './optutil';
import type { Ctx, Option } from './optutil';
import type { Activity, Belief, Person, World } from './types';
import { hyp } from './util';

export const WARMTH_SAMPLE_TICKS = 90;
export const WARMTH_MEMORY_LIMIT = 6;
export const WARMTH_MEMORY_TTL = 2 * DAY;
export const WARMTH_RECONSIDER_TICKS = 240;
const LOW_WARMTH = 42;
const CHANGE = 2;
// Only floating-point round-off is tolerated; this is not a weather-similarity allowance.
const EPS = 1e-9;
/** As in daily routines: only new personally measured fields are quantized, never live physics. */
const measure = (n: number): number => Math.round(n * 10_000) / 10_000;
let enabled = true;
export const warmthResponseOn = (): boolean => enabled;
export function setWarmthResponse(on: boolean): void { enabled = on; }
const supported = (w: World): boolean => w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_341_FROM);
export const hasWarmthResponse = (w: World): boolean => enabled && taskLearningOn() && supported(w);

type ThermalKind = 'warm' | 'rest' | 'sleep';
type PlaceKind = 'fire' | 'lean_to' | 'hut' | 'house';
interface ClothingEvidence { id: number; kind: string; band: number }
interface NearbyProtection { id: number; kind: 'fire' | 'lean_to' | 'hall'; roof: 0 | 1; fuel: 0 | 1 | 2; x: number; y: number }
export interface ThermalProtection {
  kind: PlaceKind;
  /** Homes use five condition points per band up to sound. Outdoor cover is binary. */
  roof: number;
  /** 0 out/no fuel, 1 low, 2 established fuel. A dated personal estimate only. */
  fuel: 0 | 1 | 2;
  /** An observed hearth's two-degree heat band and fuel state; absent if no fitting was seen. */
  hearth?: { heat: number; fuel: 0 | 1 | 2 };
  /** Own equipped textiles actually effective in this pose, in half-degree bands. */
  clothes: ClothingEvidence[];
  /** Personally remembered possible outdoor heat/cover contributors, never live remote state. */
  nearby: NearbyProtection[];
}
interface WeatherSpan {
  minTemp: number; maxTemp: number;
  minRain: number; maxRain: number;
  minStorm: number; maxStorm: number;
}
export interface ThermalObservation extends WeatherSpan {
  activity: number;
  target: number;
  kind: ThermalKind;
  label: string;
  since: number;
  tick: number;
  startWarmth: number;
  endWarmth: number;
  x: number;
  y: number;
  protection: ThermalProtection;
  /** Only an actual ending stamps this; a conversation or travel is never sampled. */
  ended?: { tick: number; warmth: number; change: number };
}
export interface WarmthSpan extends WeatherSpan {
  target: number;
  since: number;
  lastTick: number;
  ticks: number;
  startWarmth: number;
  lastWarmth: number;
  lastChange: number;
  x: number;
  y: number;
  protection: ThermalProtection;
}
export interface WarmthResponseEvidence {
  from: number;
  currentTick: number;
  target: number;
  rememberedTick: number;
  reason: string;
}
type WarmthOption = Option & { warmthResponse?: WarmthResponseEvidence; warmthNote?: string };
/** A derived explanation for existing inspector opportunities; never actor/save state. */
export const thermalOptionReason = (o: Option): string | undefined => (o as WarmthOption).warmthNote;
function noteOption(o: Option, reason: string): void {
  (o as WarmthOption).warmthNote = reason;
  o.taskExperienceReason = [o.taskExperienceReason, reason].filter(Boolean).join(' · ');
}
const spanOf = (a: Activity): WarmthSpan | undefined => a.data.warmthSpan;
const thermal = (p: Person): ThermalObservation[] => p.taskExperience?.thermal ?? [];
const living = (w: World, s: ThermalObservation): boolean => w.tick - s.tick <= WARMTH_MEMORY_TTL;
function same(a: ThermalProtection, b: ThermalProtection): boolean {
  if (a.kind !== b.kind || a.roof !== b.roof || a.fuel !== b.fuel
      || a.hearth?.heat !== b.hearth?.heat || a.hearth?.fuel !== b.hearth?.fuel
      || a.clothes.length !== b.clothes.length || a.nearby.length !== b.nearby.length) return false;
  for (let i = 0; i < a.clothes.length; i++) {
    const x = a.clothes[i], y = b.clothes[i];
    if (x.id !== y.id || x.kind !== y.kind || x.band !== y.band) return false;
  }
  for (let i = 0; i < a.nearby.length; i++) {
    const x = a.nearby[i], y = b.nearby[i];
    if (x.id !== y.id || x.kind !== y.kind || x.roof !== y.roof || x.fuel !== y.fuel
        || x.x !== y.x || x.y !== y.y) return false;
  }
  return true;
}
function lastObservation(p: Person, test: (s: ThermalObservation) => boolean): ThermalObservation | undefined {
  const entries = thermal(p);
  for (let i = entries.length - 1; i >= 0; i--) if (test(entries[i])) return entries[i];
  return undefined;
}
function expire(w: World, p: Person): void {
  const m = p.taskExperience;
  if (!m) return;
  if (m.thermal?.length && !living(w, m.thermal[0])) {
    m.thermal = m.thermal.filter(s => living(w, s));
    if (!m.thermal.length) delete m.thermal;
  }
  if (m.thermalUntil !== undefined && m.thermalUntil <= w.tick) delete m.thermalUntil;
}
const responseActivity = (a: Activity): boolean => a.kind === 'warm' || a.kind === 'rest' && a.need === 'warmth';
const sampleActivity = (a: Activity): boolean => responseActivity(a) || a.kind === 'sleep';
const responseOption = (o: Option): boolean => o.need === 'warmth' && (o.kind === 'warm' || o.kind === 'rest');
const fuelBand = (n: number): 0 | 1 | 2 => n <= 0 ? 0 : n <= 60 ? 1 : 2;

function ownClothes(w: World, p: Person, asleep: boolean): ClothingEvidence[] {
  // The pose copy asks only which of the actor's own equipped textiles they would use.
  // It never moves or changes the person. Bedrolls therefore cannot justify awake protection.
  if (!(['garment','blanket','bedding','gloves','shoes'] as const).some(k => (p.inv[k] ?? 0) > 0)) return [];
  const held = toolsHeldBy(w, p.id).filter(t => isTextile(t.kind) && t.textile?.equipped
    && (asleep || !['blanket', 'bedding'].includes(t.kind)));
  if (!held.length) return [];
  const desired = asleep ? 'sleep' as const : 'sit' as const;
  const bodily = p.pose === desired ? p : { ...p, pose: desired };
  return held
    .map(t => ({ id: t.id, kind: t.kind, band: Math.floor(Math.max(0, measure(textileProtection(bodily, t))) * 2 + EPS) }))
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.id - b.id);
}

function nearbyProtection(w: World, p: Person, place: Belief): NearbyProtection[] | null {
  if (place.btype === 'hut' || place.btype === 'house') return [];
  const out: NearbyProtection[] = [];
  for (const id of p.bykind.building ?? []) {
    const b = p.beliefs[id];
    if (!b || (b.btype !== 'fire' && b.btype !== 'lean_to' && b.btype !== 'hall') || id === place.id
        || hyp(b.x - place.x, b.y - place.y) > 9.2 || (b.cond ?? 0) <= 0) continue;
    if (b.src !== 'seen' || w.tick - b.seen > DAY || b.cond === undefined
        || b.btype === 'fire' && b.fuel === undefined) return null;
    out.push({ id, kind: b.btype as NearbyProtection['kind'], roof: b.cond < 30 ? 0 : 1,
      fuel: b.btype === 'fire' ? fuelBand((b.fuel ?? 0) - Math.max(0, w.tick - b.seen) * .85) : 0, x: measure(b.x), y: measure(b.y) });
    // An unusually crowded/uncertain group is not usable as a thermal comparison.
    if (out.length > 8) return null;
  }
  return out.sort((a,b) => a.id - b.id);
}

function protection(w: World, p: Person, id: number, asleep: boolean): ThermalProtection | null {
  const b = p.beliefs[id];
  if (!b || b.kind !== 'building' || b.src !== 'seen' || w.tick - b.seen > DAY
      || (b.btype !== 'fire' && b.btype !== 'lean_to' && b.btype !== 'hut' && b.btype !== 'house')
      || b.cond === undefined || b.cond <= 0) return null;
  const kind = b.btype as PlaceKind;
  if (kind === 'fire' && b.fuel === undefined) return null;
  const nearby = nearbyProtection(w, p, b);
  if (!nearby) return null;
  const graded = (kind === 'hut' || kind === 'house') && hasHomeProtection(w);
  const out: ThermalProtection = {
    kind, roof: graded ? Math.min(6, Math.floor(b.cond / 5)) : b.cond < 30 ? 0 : 1,
    fuel: kind === 'fire' ? fuelBand((b.fuel ?? 0) - Math.max(0, w.tick - b.seen) * 0.85) : 0,
    clothes: ownClothes(w, p, asleep), nearby,
  };
  if (b.hearth) {
    // Outside knowledge of a fitting is not knowledge of its heat or fuel.
    if (b.hearth.heat === null || b.hearth.fuel === null || w.tick - b.hearth.seen > WARMTH_SAMPLE_TICKS) return null;
    out.hearth = { heat: Math.floor(measure(b.hearth.heat) / 2), fuel: fuelBand(b.hearth.fuel - Math.max(0, w.tick - b.hearth.seen)) };
  }
  return out;
}

function atProtection(w: World, p: Person, a: Activity): ThermalProtection | null {
  if (!sampleActivity(a) || a.phase !== 'work' || a.targetType !== 'building') return null;
  const context = protection(w, p, a.targetId, a.kind === 'sleep');
  const b = p.beliefs[a.targetId];
  if (!context || !b) return null;
  if (context.kind === 'hut' || context.kind === 'house') {
    if (p.indoors !== a.targetId) return null;
  } else if (p.indoors || Math.hypot(p.x - b.x, p.y - b.y) > (context.kind === 'fire' ? 4.6 : 1.9)) return null;
  return context;
}

function weather(w: World): WeatherSpan {
  return { minTemp: measure(w.weather.temp), maxTemp: measure(w.weather.temp), minRain: measure(w.weather.rain),
    maxRain: measure(w.weather.rain), minStorm: measure(w.weather.storm), maxStorm: measure(w.weather.storm) };
}
function freshSpan(w: World, p: Person, a: Activity, context: ThermalProtection): WarmthSpan {
  return { target: a.targetId, since: w.tick, lastTick: w.tick, ticks: 0,
    startWarmth: measure(p.needs.warmth), lastWarmth: measure(p.needs.warmth), lastChange: 0,
    x: measure(p.x), y: measure(p.y), protection: context, ...weather(w) };
}

/** Called after actual arrival, final work pose and physical shelter placement. */
export function beginWarmthExperience(w: World, p: Person, a: Activity): void {
  if (!hasWarmthResponse(w)) return;
  expire(w, p);
  if (!sampleActivity(a)) return;
  const context = atProtection(w, p, a);
  if (context) a.data.warmthSpan = freshSpan(w, p, a, context);
  else delete a.data.warmthSpan;
}

/** Called before an actual work tick; needs have already changed in the world's person phase. */
export function noteWarmthExperience(w: World, p: Person, a: Activity): void {
  if (!sampleActivity(a) || !hasWarmthResponse(w)) return;
  expire(w, p);
  const context = atProtection(w, p, a), old = spanOf(a);
  if (!context) { delete a.data.warmthSpan; return; }
  if (!old || old.target !== a.targetId || w.tick - old.lastTick > 1
      || !same(old.protection, context) || Math.hypot(p.x - old.x, p.y - old.y) > 0.25) {
    a.data.warmthSpan = freshSpan(w, p, a, context);
    return;
  }
  if (w.tick <= old.lastTick) return; // Arrival's tick has not yet had exposure in this pose.
  old.lastChange = measure(measure(p.needs.warmth) - old.lastWarmth);
  old.lastWarmth = measure(p.needs.warmth);
  old.lastTick = w.tick;
  old.ticks++;
  old.minTemp = Math.min(old.minTemp, measure(w.weather.temp)); old.maxTemp = Math.max(old.maxTemp, measure(w.weather.temp));
  old.minRain = Math.min(old.minRain, measure(w.weather.rain)); old.maxRain = Math.max(old.maxRain, measure(w.weather.rain));
  old.minStorm = Math.min(old.minStorm, measure(w.weather.storm)); old.maxStorm = Math.max(old.maxStorm, measure(w.weather.storm));
  if (old.ticks < WARMTH_SAMPLE_TICKS) return;
  const m = p.taskExperience ??= { failures: [], successes: [] };
  m.thermal = thermal(p).filter(s => living(w, s));
  const row: ThermalObservation = {
    activity: a.id, target: a.targetId, kind: a.kind as ThermalKind, label: a.label.slice(0, 120),
    since: old.since, tick: w.tick, startWarmth: old.startWarmth, endWarmth: measure(p.needs.warmth),
    x: old.x, y: old.y, protection: old.protection,
    minTemp: old.minTemp, maxTemp: old.maxTemp, minRain: old.minRain, maxRain: old.maxRain,
    minStorm: old.minStorm, maxStorm: old.maxStorm,
  };
  const category = (r: ThermalObservation): number => measure(r.endWarmth - r.startWarmth) >= CHANGE ? 1 : measure(r.endWarmth - r.startWarmth) <= -CHANGE ? -1 : 0;
  m.thermal = m.thermal.filter(s => !(s.target === row.target && s.kind === row.kind
    && same(s.protection, row.protection) && category(s) === category(row)));
  m.thermal.push(row);
  if (m.thermal.length > WARMTH_MEMORY_LIMIT) m.thermal.shift();
  const next = freshSpan(w, p, a, context);
  next.lastChange = old.lastChange;
  a.data.warmthSpan = next;
}

function ownLastSample(w: World, p: Person, a: Activity): ThermalObservation | undefined {
  const span = spanOf(a);
  if (!span) return;
  return lastObservation(p, s => s.activity === a.id && s.target === a.targetId
    && living(w, s) && s.tick >= span.since && same(s.protection, span.protection));
}

/** Even a small change is worth reporting when an actual sample exists. */
function feedbackFor(w: World, p: Person, s: ThermalObservation, span: WarmthSpan, detail: string): string {
  const ended = measure(p.needs.warmth);
  const change = w.tick === span.lastTick ? span.lastChange : measure(ended - span.lastWarmth);
  const trend = change > EPS ? 'rising' : change < -EPS ? 'falling' : 'steady';
  const lit = s.protection.kind === 'fire' && s.protection.fuel > 0 && !/fire went out/.test(detail);
  return detail + '. Warmth over 90 work ticks ' + s.since + '–' + s.tick + ' was '
    + s.startWarmth.toFixed(1) + '→' + s.endWarmth.toFixed(1) + '. Ended ' + ended.toFixed(1) + ', ' + trend
    + (ended < LOW_WARMTH ? '. Still cold.' : '.') + (lit ? ' I saw the fire burning.' : '');
}

/** Preserve the original completion/partial/failure contract and add only personally felt evidence. */
export function finishWarmthExperience(w: World, p: Person, a: Activity, _outcome: string, detail: string): string {
  if (!hasWarmthResponse(w) || !sampleActivity(a)) return detail;
  const span = spanOf(a), s = ownLastSample(w, p, a);
  // A suspended ending may happen long after the final work. Never attribute those intervening ticks.
  if (!span || !s || a.phase !== 'work' || w.tick - span.lastTick > 1) return detail;
  s.ended = { tick: span.lastTick, warmth: span.lastWarmth, change: span.lastChange };
  return feedbackFor(w, p, s, span, detail);
}

function insufficient(w: World, p: Person, snapshot = false): ThermalObservation | null {
  if (measure(p.needs.warmth) >= LOW_WARMTH) return null;
  const a = p.activity;
  if (a) {
    if (!responseActivity(a) || a.phase !== 'work') return null;
    const span = spanOf(a), s = ownLastSample(w, p, a), context = atProtection(w, p, a);
    if (!span || !s || !context || !same(context, span.protection) || w.tick - span.lastTick > 1) return null;
    const postStep = snapshot && w.tick === span.lastTick + 1 && measure(p.needs.warmth) === span.lastWarmth;
    const latest = w.tick === span.lastTick || postStep ? span.lastChange : measure(measure(p.needs.warmth) - span.lastWarmth);
    return measure(s.endWarmth - s.startWarmth) <= -CHANGE && latest < -EPS ? s : null;
  }
  // A newly free decision can use the just-finished spell, never an old negative span after other work.
  const s = lastObservation(p, s => living(w, s) && s.kind !== 'sleep' && !!s.ended
    && w.tick - s.ended.tick <= 1 && Math.hypot(p.x - s.x, p.y - s.y) <= 0.25);
  if (!s?.ended || measure(s.endWarmth - s.startWarmth) > -CHANGE) return null;
  const context = protection(w, p, s.target, false);
  if (!context || !same(context, s.protection)) return null;
  const postStep = snapshot && w.tick === s.ended.tick + 1 && measure(p.needs.warmth) === s.ended.warmth;
  const latest = w.tick === s.ended.tick || postStep ? s.ended.change : measure(measure(p.needs.warmth) - s.ended.warmth);
  return latest < -EPS ? s : null;
}

function routeUnknownOrFailed(w: World, p: Person, target: number): boolean {
  const f = currentFailure(w, p, target);
  if (f && w.tick - f.tick <= WARMTH_MEMORY_TTL
      && (/route|path|way|flood|foothold|entrance|access|blocked/i.test(f.reason) || (f.route?.streak ?? 0) > 0)) return true;
  return !!p.taskExperience?.failures.some(f => f.target === target && f.about === 'route' && w.tick - f.tick <= WARMTH_MEMORY_TTL);
}
function noMilder(s: ThermalObservation, w: World): boolean {
  return s.maxTemp <= measure(w.weather.temp) + EPS && s.minRain + EPS >= measure(w.weather.rain) && s.minStorm + EPS >= measure(w.weather.storm);
}
/** Newer low-cooling under matching protection supersedes an older favourable recollection.
 * Weather drift cannot restore discredited evidence. Ordinary options remain available;
 * fresh relief, a known protection change, or expiry can make a later comparison possible. */
function contraryAfter(w: World, p: Person, good: ThermalObservation, now: ThermalProtection): ThermalObservation | undefined {
  return lastObservation(p, s => living(w, s) && s.target === good.target && s.tick > good.tick
    && s.endWarmth < LOW_WARMTH && measure(s.endWarmth - s.startWarmth) <= -CHANGE
    && same(s.protection, now));
}
function approachConcern(ctx: Ctx, b: Belief): string | null {
  const { world: w, p } = ctx;
  if (eta(ctx, b.x, b.y) > WARMTH_SAMPLE_TICKS) return 'That remembered place is too far for a short trial while I am cooling.';
  if (routeUnknownOrFailed(w, p, b.id)) return 'I remember a failed approach to that place. I cannot count on a short return.';
  // Indoor makeCtx correctly suppresses outdoor fear. A proposed departure must still
  // consider this actor's dated wolf knowledge, with the same 700-tick recency as makeCtx.
  const approach = p.indoors ? { ...ctx, dangers: (p.bykind.danger ?? []).map(id => p.beliefs[id])
    .filter(d => d && d.amount > 0 && w.tick - d.seen < 700) } : ctx;
  return dangerAt(approach, p.x, p.y) <= 0 && dangerAt(approach, b.x, b.y) <= 0
    && dangerAt(approach, (p.x + b.x) / 2, (p.y + b.y) / 2) <= 0
    ? null : 'I remember recent danger on the way there. I could be in danger if I leave.';
}

/** The decision runs after needs, before work. */
export function prioritizeWarmthResponse(ctx: Ctx, ranked: Option[]): Option[] {
  return prioritizeResponse(ctx, ranked);
}

/** In the inspector reuse legal ranked options and the last actual work trend at a post-step snapshot.
 * Clones retain their original order. No make, scoring, observation, draw or saved-state change occurs. */
export function assessWarmthSnapshot(ctx: Ctx, ranked: Option[]): Option[] {
  if (!hasWarmthResponse(ctx.world) || !ctx.p.taskExperience?.thermal?.length) return ranked;
  const copies = ranked.map(o => {
    const copy = { ...o } as WarmthOption, note = copy.warmthNote;
    if (note && copy.taskExperienceReason === note) delete copy.taskExperienceReason;
    else if (note && copy.taskExperienceReason?.endsWith(' · ' + note))
      copy.taskExperienceReason = copy.taskExperienceReason.slice(0, -note.length - 3);
    return copy;
  });
  prioritizeResponse(ctx, copies, true);
  for (const o of copies as WarmthOption[]) delete o.warmthResponse;
  return copies;
}

/** Derived metadata and ordering only. No draws, execution, observation or saved-state changes. */
function prioritizeResponse(ctx: Ctx, ranked: Option[], snapshot = false): Option[] {
  const { world: w, p } = ctx;
  if (!hasWarmthResponse(w) || !p.taskExperience?.thermal?.length) return ranked;
  for (const o of ranked as WarmthOption[]) {
    if (o.warmthResponse) delete o.warmthResponse;
    if (o.warmthNote) delete o.warmthNote;
  }
  const loss = insufficient(w, p, snapshot);
  if (!loss) return ranked;
  const here = ranked.find(o => responseOption(o) && o.targetId === loss.target);
  const stay = 'I kept cooling here. I have no evidence that another place would help.';
  if ((p.taskExperience?.thermalUntil ?? 0) > w.tick) {
    if (here) noteOption(here, 'I just tried a different place. I need time to feel the difference.');
    return ranked;
  }
  const first = ranked.findIndex(responseOption);
  if (first < 0) return ranked;
  for (let i = first; i < ranked.length; i++) {
    const o = ranked[i] as WarmthOption;
    if (!responseOption(o) || o.targetId === loss.target || !o.make || o.blocked) continue;
    const b = p.beliefs[o.targetId], now = protection(w, p, o.targetId, false);
    if (!b || !now) continue;
    const concern = approachConcern(ctx, b);
    if (concern) { noteOption(o, concern); continue; }
    const s = lastObservation(p, s => living(w, s) && s.target === o.targetId
      && measure(s.endWarmth - s.startWarmth) >= CHANGE && s.startWarmth + EPS >= measure(p.needs.warmth)
      && same(s.protection, now) && noMilder(s, w));
    if (!s) continue;
    const contrary = contraryAfter(w, p, s, now);
    if (contrary) {
      noteOption(o, 'A newer cold spell at tick ' + contrary.tick
        + ' left me colder with the same protection. The earlier warmth may not last.');
      continue;
    }
    const reason = 'Still cooling here. At tick ' + s.tick + ' this nearby place warmed me from '
      + s.startWarmth.toFixed(1) + ' to ' + s.endWarmth.toFixed(1)
      + ' in no milder weather, with comparable protection. A safe journey and warmth are not guaranteed.';
    o.warmthResponse = { from: loss.target, currentTick: loss.tick, target: o.targetId, rememberedTick: s.tick, reason };
    noteOption(o, reason);
    // Change only the relative ordering of the legal thermal responses. Other needs/work retain their positions.
    const out = ranked.slice(), slots = ranked.map((x, n) => responseOption(x) ? n : -1).filter(n => n >= 0);
    const choices = slots.map(n => ranked[n]).filter(x => x !== o);
    choices.unshift(o);
    slots.forEach((n, j) => { out[n] = choices[j]; });
    return out;
  }
  if (here) noteOption(here, stay);
  return ranked;
}

/** The caller owns minimum commitment, manual control, danger and deadlier-need safeguards. */
export function warmthReconsideration(w: World, p: Person, a: Activity, best: Option): string | null {
  if (!hasWarmthResponse(w) || (p.taskExperience?.thermalUntil ?? 0) > w.tick) return null;
  const response = (best as WarmthOption).warmthResponse;
  if (!response) return null;
  const loss = insufficient(w, p);
  return response && loss && loss.activity === a.id && response.from === a.targetId
    && best.targetId !== a.targetId && response.currentTick === loss.tick ? response.reason : null;
}

/** Called only after a real legal option has produced the selected activity. */
export function markWarmthStrategy(w: World, p: Person, a: Activity, o: Option): void {
  if (!hasWarmthResponse(w)) return;
  expire(w, p);
  const response = (o as WarmthOption).warmthResponse;
  if (!response || response.target !== a.targetId) return;
  const memory = p.taskExperience ??= { failures: [], successes: [] };
  memory.thermalUntil = w.tick + WARMTH_RECONSIDER_TICKS;
  a.data.warmthChoice = { ...response };
}

export function describeWarmthExperience(w: World, p: Person): string[] {
  if (!supported(w)) return [];
  return thermal(p).filter(s => living(w, s)).slice(-3).reverse().map(s => {
    const delta = measure(s.endWarmth - s.startWarmth);
    return 'At tick ' + s.tick + ', “' + s.label + '” changed my warmth from ' + s.startWarmth.toFixed(1) + ' → '
      + s.endWarmth.toFixed(1) + ' across 90 actual work ticks. '
      + (delta <= -CHANGE && s.endWarmth < LOW_WARMTH ? 'The spell was insufficient to stop cooling. Another place might also be cold.'
        : delta >= CHANGE ? 'I felt warmer during this spell.' : 'I still cannot tell whether another place would be better.');
  });
}

/** Validate supported saved evidence independently of whether the removal switch is currently on. */
export function validateWarmthExperience(w: World, p: Person): void {
  const int = (n: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): boolean => Number.isSafeInteger(n) && Number(n) >= min && Number(n) <= max;
  const num = (n: unknown, min: number, max: number): boolean => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
  const text = (s: unknown, max: number): boolean => typeof s === 'string' && s.length <= max;
  const exact = (o: object, keys: string[]): boolean => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every(k => keys.includes(k));
  const context = (c: ThermalProtection): boolean => !!c && exact(c, ['kind','roof','fuel','hearth','clothes','nearby'])
    && ['fire','lean_to','hut','house'].includes(c.kind)
    && int(c.roof,0,c.kind === 'hut' || c.kind === 'house' ? 6 : 1) && int(c.fuel,0,2)
    && Array.isArray(c.clothes) && c.clothes.length <= 5 && new Set(c.clothes.map(t => t.kind)).size === c.clothes.length
    && c.clothes.every(t => t && exact(t,['id','kind','band']) && int(t.id,1)
      && ['garment','blanket','bedding','gloves','shoes'].includes(t.kind) && int(t.band,0,12))
    && Array.isArray(c.nearby) && c.nearby.length <= 8 && c.nearby.every((b,i) => b
      && exact(b,['id','kind','roof','fuel','x','y']) && int(b.id,1) && ['fire','lean_to','hall'].includes(b.kind)
      && int(b.roof,0,1) && int(b.fuel,0,2) && num(b.x,0,w.W) && num(b.y,0,w.H)
      && (i === 0 || b.id > c.nearby[i-1].id))
    && (c.hearth === undefined || !!c.hearth && exact(c.hearth,['heat','fuel']) && int(c.hearth.heat,0,9) && int(c.hearth.fuel,0,2));
  const weatherValid = (s: WeatherSpan): boolean => num(s.minTemp,-200,200) && num(s.maxTemp,s.minTemp,200)
    && num(s.minRain,0,1) && num(s.maxRain,s.minRain,1) && num(s.minStorm,0,1) && num(s.maxStorm,s.minStorm,1);
  const coords = (s: { x: number; y: number }): boolean => num(s.x,0,w.W) && num(s.y,0,w.H);
  const history = p.taskExperience?.thermal;
  if (history !== undefined) {
    if (!supported(w) || !Array.isArray(history) || history.length > WARMTH_MEMORY_LIMIT) throw Error('Invalid thermal task history');
    for (const s of history) {
      if (!s || !exact(s,['activity','target','kind','label','since','tick','startWarmth','endWarmth','x','y','protection',
        'minTemp','maxTemp','minRain','maxRain','minStorm','maxStorm','ended'])
        || !int(s.activity,1) || !int(s.target,1) || !['warm','rest','sleep'].includes(s.kind) || !text(s.label,120)
        || !int(s.since,0,w.tick) || !int(s.tick,0,w.tick) || s.tick-s.since !== WARMTH_SAMPLE_TICKS
        || !num(s.startWarmth,0,100) || !num(s.endWarmth,0,100) || !context(s.protection) || !weatherValid(s) || !coords(s)
        || s.ended !== undefined && (!s.ended || !exact(s.ended,['tick','warmth','change'])
          || !int(s.ended.tick,s.tick,w.tick) || !num(s.ended.warmth,0,100) || !num(s.ended.change,-100,100)))
        throw Error('Invalid thermal task observation');
    }
    if (history.some((s,i) => i > 0 && s.tick <= history[i-1].tick)) throw Error('Invalid thermal task chronology');
  }
  const until = p.taskExperience?.thermalUntil;
  if (until !== undefined && (!supported(w) || !int(until,0,w.tick+WARMTH_RECONSIDER_TICKS))) throw Error('Invalid thermal task reconsideration');
  for (const a of [p.activity, p.suspended]) {
    if (!a) continue;
    const s = spanOf(a);
    if (s !== undefined && (!supported(w) || !s || !sampleActivity(a)
      || !exact(s,['target','since','lastTick','ticks','startWarmth','lastWarmth','lastChange','x','y','protection',
        'minTemp','maxTemp','minRain','maxRain','minStorm','maxStorm'])
      || s.target !== a.targetId || !int(s.target,1) || !int(s.since,0,w.tick) || !int(s.lastTick,s.since,w.tick)
      || !int(s.ticks,0,WARMTH_SAMPLE_TICKS-1) || s.lastTick-s.since !== s.ticks
      || !num(s.startWarmth,0,100) || !num(s.lastWarmth,0,100) || !num(s.lastChange,-100,100)
      || !context(s.protection) || !weatherValid(s) || !coords(s))) throw Error('Invalid active thermal span');
    const c = a.data.warmthChoice as WarmthResponseEvidence | undefined;
    if (c !== undefined && (!supported(w) || !c || !exact(c,['from','currentTick','target','rememberedTick','reason'])
      || !int(c.from,1) || !int(c.target,1) || c.target !== a.targetId || c.from === c.target
      || !int(c.currentTick,0,w.tick) || !int(c.rememberedTick,0,w.tick) || !text(c.reason,500)))
      throw Error('Invalid thermal task choice');
  }
}
