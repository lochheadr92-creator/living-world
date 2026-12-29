import { choices } from './choice_parts';
// Rules 327: learned personal preferences (docs/PREFERENCES_327.md). Stage One of the emotional development plan
// (docs/EMOTIONAL_DEVELOPMENT_GATE_A.md). Rich worlds at rules 327 or later, one switch, lab arm `rich-no-327`.
//
// A person comes to enjoy or dislike an area of life (fishing, farming, company, music...) only from outcomes they
// actually lived: a thought written into their own mood whose cause names that area (a 326 pride or company lift, a
// song at the fire, an argument, an injury at the woodpile), or their own activity in that area failing. Selecting an
// activity earns nothing. Doing it often earns nothing either: habit stays in daily_routines.ts, productive yield in
// learning.ts, skill in p.skills, obligation in plans and promises. Enjoyment is a separate fact.
//
// Each outcome becomes one bounded appraisal record (the shared design of section A6). Consumers take a record's id at
// most once (p.taste.credited). In 327 the only consumer is the preference; later stages add theirs. A recalled memory,
// an anticipation or an adaptation step runs inside withoutAppraisal() and creates nothing.
//
// The preference tilts the ranking after every hard filter, by at most PREF_NUDGE_MAX, only when nothing is pressing.
// Recent repeated exposure to a liked area cancels part of its pull for a while (fatigue) without changing what is liked.
// Old evidence fades. Nothing is drawn from the random stream and nothing new is offered: only the existing legal
// options move. Below 327, in an authored world or with the switch thrown, p.taste is never created.
import { alreadyLearnedFirst, experiencedStep, linkFirstTool, validateLearningCredit } from './learning_credit';
import { DAY, START_FRAC } from './constants';
import { failureCause, hasFailureCauses } from './failure_lessons';
import { isRich } from './mood';
import { RULES_327_FROM, RULES_328_FROM, RULES_331_FROM, runsRulesVersion } from './rulesversion';
import { visibleWork, workOfOption } from './trade';
import type { Ctx, Option } from './optutil';
import type { Activity, Person, SkillKey, TraitKey, World } from './types';
import { hyp } from './util';

export const PREFERENCES_FROM = RULES_327_FROM;

let on = true;
let sharedOnly = false;
export const preferencesOn = (): boolean => on && !sharedOnly;
export function setPreferences(enabled: boolean): void { on = enabled; }
/** A lab removal must leave the common appraisal source available to later consumers. */
export function removePreferenceConsumer(): () => void {
  const was = sharedOnly;
  sharedOnly = true;
  return () => { sharedOnly = was; };
}
/** Rich, at rules 327 or later, and not switched off by the lab. */
export const hasPreferences = (w: World): boolean => preferencesOn() && isRich(w) && runsRulesVersion(w, PREFERENCES_FROM);
const hasAppraisals = (w: World): boolean => on && isRich(w) && runsRulesVersion(w, sharedOnly ? RULES_328_FROM : PREFERENCES_FROM);

export type SocialArea = 'socialising' | 'solitude' | 'playing' | 'music' | 'storytelling' | 'caring' | 'exploring' | 'hunting';
export type Area = SkillKey | SocialArea;
export const AREAS: readonly Area[] = ['forage', 'fish', 'wood', 'stone', 'build', 'farm', 'craft', 'carpentry', 'kiln', 'smith', 'bake',
  'socialising', 'solitude', 'playing', 'music', 'storytelling', 'caring', 'exploring', 'hunting'];
export type Category = 'completion' | 'achievement' | 'company' | 'recognition' | 'success' | 'frustration' | 'disappointment';

/** Provisional tuning (docs/PREFERENCES_327.md). */
export const PREF_NUDGE_MAX = 6;          // the learning and trade nudge size
export const PREF_STEP_MAX = 15;          // one outcome moves a preference by at most this
export const PREF_STRONG_AFTER = 4;       // credited outcomes before the pull reaches full size
export const PREF_DECAY_PER_DAY = 0.97;   // old evidence fades, half-life about 23 days
export const EXPOSURE_HALF = DAY;         // a completed activity's weight in fatigue halves each day
export const FATIGUE_FROM = 2;            // recent completions before fatigue starts
export const FATIGUE_FULL = 6;            // recent completions at which a liked area's pull is cancelled
export const APPRAISALS_MAX = 8;
export const APPRAISAL_KEEP = DAY;
export const CREDITED_MAX = 32;
export const CAUSES_KEPT = 3;
export const REPEAT_WINDOW = 2 * DAY;
/** leisure.ts MAX_STROLL: a liked area is not a reason to walk further than a stroll */
export const PREF_REACH = 14;
const SURVIVAL = new Set<Activity['kind']>(['eat', 'eat_store', 'drink', 'sleep', 'rest', 'warm', 'flee', 'defend']);
/** Areas whose options already limit repetition (play.ts once-a-day games, leisure.ts place recency): no second fatigue. */
export const OWN_REPETITION_LIMIT = new Set<Area>(['playing', 'storytelling']);
const BODILY = new Set(['hunger', 'thirst', 'warmth', 'safety', 'energy']);
const SOCIAL_KINDS = new Set<Activity['kind']>(['socialize', 'converse', 'visit', 'attend', 'host_meal', 'attend_meal']);

export interface Appraisal { id: number; tick: number; area: Area | null; cause: string; cat: Category; w: number; src: 'did' | 'saw' | 'told'; kind: string; toolActivity?: number }
export interface PrefCause { id: number; tick: number; w: number; why: string }
export const MEANINGFUL = 4;
interface WorkDays { day: number; count: number; yesterdayHeavy: boolean; lastHeavy?: number }
export interface AreaPref { workDays?: WorkDays; v: number; n: number; at: number; e: number; et: number; fails: number[]; causes: PrefCause[] }
export interface Taste { seq: number; areas: Partial<Record<Area, AreaPref>>; apps: Appraisal[]; credited: { pref: number[]; mem?: number[] }; done: Area[];
  gatherings?: import('./rules_331').FamiliarGatherings;
}

/** Which trait colours how strongly an outcome in an area is felt (the 326 convention, 0.70 + 0.60 x trait). */
const AREA_TRAIT: Record<Area, TraitKey> = {
  forage: 'diligence', fish: 'diligence', wood: 'diligence', stone: 'diligence', build: 'diligence', farm: 'diligence',
  craft: 'diligence', carpentry: 'diligence', kiln: 'diligence', smith: 'diligence', bake: 'diligence',
  socialising: 'sociability', solitude: 'caution', playing: 'curiosity', music: 'sociability', storytelling: 'curiosity',
  caring: 'generosity', exploring: 'curiosity', hunting: 'caution',
};
export const AREA_WORDS: Record<Area, string> = {
  forage: 'foraging', fish: 'fishing', wood: 'cutting wood', stone: 'working stone', build: 'building', farm: 'farming',
  craft: 'making things', carpentry: 'carpentry', kiln: 'the kiln', smith: 'smithing', bake: 'baking',
  socialising: 'company', solitude: 'time alone', playing: 'play', music: 'music and dancing', storytelling: 'stories',
  caring: 'looking after others', exploring: 'exploring', hunting: 'hunting',
};

/** Thought kinds whose cause names an area. 'activity' means the area of what the person was doing when it happened. */
type Rule = { area: Area | 'activity'; cat: Category; src?: Appraisal['src'] };
const EXACT: Record<string, Rule> = {
  'lift:pride:item': { area: 'activity', cat: 'completion' },
  'lift:pride:first': { area: 'activity', cat: 'success' },
  'lift:pride:repair': { area: 'activity', cat: 'completion' },
  'lift:pride:harvest': { area: 'farm', cat: 'success' },
  'lift:pride:building': { area: 'build', cat: 'achievement' },
  'lift:pride:toy': { area: 'craft', cat: 'recognition', src: 'saw' },
  'lift:recognition:craft': { area: 'craft', cat: 'recognition', src: 'told' },
  'lift:recognition:speaker': { area: 'socialising', cat: 'company' },
  'lift:bond:company': { area: 'socialising', cat: 'company' },
  'lift:bond:close': { area: 'socialising', cat: 'company' },
  'lift:bond:circle': { area: 'socialising', cat: 'company' },
  'lift:bond:friendship': { area: 'socialising', cat: 'company' },
  'lift:bond:giving': { area: 'caring', cat: 'success' },
  'lift:bond:helped': { area: 'caring', cat: 'success' },
  'lift:bond:promise': { area: 'caring', cat: 'success' },
  'lift:fun:discovery': { area: 'exploring', cat: 'success' },
  sang: { area: 'music', cat: 'company' },
  danced: { area: 'music', cat: 'company' },
  told_story: { area: 'storytelling', cat: 'company' },
  story: { area: 'storytelling', cat: 'company', src: 'saw' },
  quiet: { area: 'solitude', cat: 'completion' },
  shared_meal: { area: 'socialising', cat: 'company' },
  hunt: { area: 'hunting', cat: 'success' },
  killed_wolf: { area: 'hunting', cat: 'success' },
  hung_skin: { area: 'hunting', cat: 'achievement' },
  gave_toy: { area: 'caring', cat: 'success' },
  rebuffed: { area: 'socialising', cat: 'frustration' },
  injured: { area: 'activity', cat: 'frustration' },
};
const PREFIX: [string, Rule][] = [
  ['play:', { area: 'playing', cat: 'completion' }],
  ['argued:', { area: 'socialising', cat: 'frustration' }],
];
function ruleFor(kind: string): Rule | undefined {
  return EXACT[kind] ?? PREFIX.find(([p]) => kind.startsWith(p))?.[1];
}

/** The area of what a person is doing, read from their own activity only. */
export function areaOfActivity(w: World, p: Person, a: Activity | null): Area | null {
  if (!a) return null;
  const key = String(a.data.optKey ?? '');
  if (key === 'play:story') return 'storytelling';
  if (key.startsWith('play:')) return 'playing';
  if (a.kind === 'alone') return 'solitude';
  if (a.kind === 'explore') return 'exploring';
  if (a.kind === 'hunt' || a.kind === 'butcher') return 'hunting';
  if (a.kind === 'give' || a.kind === 'care') return 'caring';
  if (SOCIAL_KINDS.has(a.kind)) return 'socialising';
  if (p.activity === a) return visibleWork(w, p);
  return null;
}
/** The area an option would serve, from the person's own beliefs (the same reading the trade uses). */
export function areaOfOption(p: Person, o: Option): Area | null {
  if (SURVIVAL.has(o.kind)) return null;
  if (o.key === 'play:story') return 'storytelling';
  if (o.key.startsWith('play:')) return 'playing';
  if (o.kind === 'alone') return 'solitude';
  if (o.kind === 'explore') return 'exploring';
  if (o.kind === 'hunt' || o.kind === 'butcher') return 'hunting';
  if (o.kind === 'give' || o.kind === 'care') return 'caring';
  if (SOCIAL_KINDS.has(o.kind)) return 'socialising';
  return workOfOption(p, o);
}

let suppressed = 0;
/** Recall, anticipation and adaptation run inside this: nothing they write becomes an appraisal (no recursion). */
export function withoutAppraisal<T>(fn: () => T): T {
  suppressed++;
  try { return fn(); } finally { suppressed--; }
}

const taste = (p: Person): Taste => (p.taste ??= { seq: 0, areas: {}, apps: [], credited: { pref: [] }, done: [] });
const areaRecord = (t: Taste, area: Area, tick: number): AreaPref =>
  t.areas[area] ??= { v: 0, n: 0, at: tick, e: 0, et: tick, fails: [], causes: [] };
const round = (x: number, n = 1000) => Math.round(x * n) / n;
const faded = (v: number, from: number, to: number) => v * Math.pow(PREF_DECAY_PER_DAY, Math.max(0, to - from) / DAY);
const exposureAt = (a: AreaPref, tick: number) => a.e * Math.pow(0.5, Math.max(0, tick - a.et) / EXPOSURE_HALF);

/** Bring an area's stored values to the present (lazy decay, so nothing is scanned per tick). */
function settle(a: AreaPref, tick: number): void {
  if (tick === a.at) return;
  a.v = round(faded(a.v, a.at, tick));
  a.n = round(faded(a.n, a.at, tick));
  a.at = tick;
}

/** mood.ts think(): a thought was written. If its cause names an area, it is one appraisal record. */
export function appraiseThought(w: World, p: Person, kind: string, value: number, why: string, participant?: number): void {
  if (suppressed || !hasAppraisals(w) || !p.alive || value === 0) return;
  const rule = ruleFor(kind);
  if (!rule) return;
  const area = rule.area === 'activity' ? areaOfActivity(w, p, p.activity) : rule.area;
  if (!area) return;
  // An actual injury is harm, not ordinary frustration. Keep the one thought and appraisal id.
  const harm = kind === 'injured' && choices(w, 'experience') && p.injury?.since === w.tick;
  record(w, p, area, kind, harm ? 'disappointment' : rule.cat, Math.max(-10, Math.min(10, value)), rule.src ?? 'did', harm ? why + ' ' + p.injury!.how : why, participant);
}

/** activities.ts endActivity: the person's own activity in an area failed. A second failure there soon after is a repeated disappointment. */
export function appraiseEnd(w: World, p: Person, a: Activity, outcome: string, detail: string): void {
  if (suppressed || !hasAppraisals(w) || !p.alive) return;
  if (outcome === 'success') { appraiseSuccess(w, p, a); return; }
  if (outcome !== 'failed') return;
  if (a.kind === 'socialize' || a.kind === 'converse') return; // a talk that came to nothing is not a failure of company
  const area = areaOfActivity(w, p, a) ?? areaOfOption(p, { kind: a.kind, targetId: a.targetId, key: String(a.data.optKey ?? '') } as Option);
  if (!area) return;
  // rules 376 (failure_lessons.ts): a failure teaches nothing unless its owner says it was a bad experience
  if (hasFailureCauses(w) && failureCause(a) !== 'bad') return;
  const pref = taste(p).areas[area];
  const recent = (pref?.fails ?? []).filter(t => w.tick - t <= REPEAT_WINDOW).length;
  record(w, p, area, 'failed:' + a.kind, recent ? 'disappointment' : 'frustration', recent ? -5 : -3, 'did', `${a.label}: ${detail}`,
    a.kind === 'give' && a.targetType === 'person' ? a.targetId : undefined);
  const after = areaRecord(taste(p), area, w.tick);
  after.fails = [...after.fails.filter(t => w.tick - t <= REPEAT_WINDOW), w.tick].slice(-3);
}

/** Work done well enough to finish is not enjoyment by itself (that would be habit). Two finishes are outcomes a person
 *  lives: the first time they ever finish something in an area, and finishing it with a friend they can see at work close by. */
export const COMPANY_REACH = 6;
export const COMPANY_AFFINITY = 40;
function appraiseSuccess(w: World, p: Person, a: Activity): void {
  const area = areaOfActivity(w, p, a);
  if (!area || area === 'socialising' || area === 'caring') return; // those have their own outcomes (company lifts, giving)
  const t = taste(p);
  if (!t.done.includes(area)) {
    t.done = [...t.done, area];
    if (alreadyLearnedFirst(w, t, a, area)) return;
    record(w, p, area, 'first:' + area, 'success', 3, 'did', `first time I finished ${AREA_WORDS[area]}`);
    return;
  }
  const friend = p.seen.find(s => s.ent === 'person' && s.work && (p.relations[s.id]?.affinity ?? 0) >= COMPANY_AFFINITY
    && hyp(s.x - p.x, s.y - p.y) <= COMPANY_REACH);
  if (friend) {
    const social = choices(w, 'experience');
    record(w, p, social ? 'socialising' : area, 'together:' + area, 'company', 2, 'saw',
      `${AREA_WORDS[area]} alongside a friend`, social ? friend.id : undefined);
  }
}

/** A completed activity adds to fatigue for its area (exposure, not enjoyment). */
export function noteExposure(w: World, p: Person, a: Activity, outcome: string): void {
  if (!hasPreferences(w) || !p.taste || outcome !== 'success') return;
  const area = areaOfActivity(w, p, a);
  const pref = area && !OWN_REPETITION_LIMIT.has(area) ? p.taste.areas[area] : undefined;
  if (!pref) return;
  pref.e = round(exposureAt(pref, w.tick) + 1);
  pref.et = w.tick;
  if (choices(w, 'boredom') && area && (Object.hasOwn(p.skills, area) || area === 'hunting')) {
    const day = Math.floor(w.tick / DAY + START_FRAC);
    const old = pref.workDays;
    const d = pref.workDays = old?.day === day ? old : {
      day, count: 0, yesterdayHeavy: old?.day === day - 1 && old.count >= 3,
      ...(old?.lastHeavy !== undefined ? { lastHeavy: old.lastHeavy } : {}),
    };
    d.count = Math.min(3, d.count + 1);
    if ((d.count === 3 && d.yesterdayHeavy) || (d.lastHeavy !== undefined && w.tick - d.lastHeavy < DAY)) d.lastHeavy = w.tick;
  }
}

export function boredom(w: World, a?: AreaPref): number {
  const at = a?.workDays?.lastHeavy;
  return at === undefined || !choices(w, 'boredom') ? 0 : Math.max(0, 10 * (1 - (w.tick - at) / DAY));
}

// A directly involved person is passed to the memory consumer and never copied into the appraisal log.
type Consumer = (w: World, p: Person, app: Appraisal, why: string, participant?: number) => unknown;
const consumers: Consumer[] = [];
/** Later stages take each appraisal record through their own consumer, once per id. */
export function registerAppraisalConsumer(c: Consumer): void { if (!consumers.includes(c)) consumers.push(c); }
/** An area of null can become a memory or a milestone but never touches a preference. */
export function recordAppraisal(w: World, p: Person, area: Area | null, kind: string, cat: Category, weight: number, src: Appraisal['src'], why: string, participant?: number): void {
  if (suppressed || !hasAppraisals(w)) return;
  record(w, p, area, kind, cat, weight, src, why, participant);
}
function record(w: World, p: Person, area: Area | null, kind: string, cat: Category, weight: number, src: Appraisal['src'], why: string, participant?: number): void {
  const t = taste(p);
  const app: Appraisal = { id: ++t.seq, tick: w.tick, area, cause: kind, cat, w: weight, src, kind: p.activity?.kind ?? '' };
  linkFirstTool(w, p, app);
  t.apps = [...t.apps.filter(x => w.tick - x.tick < APPRAISAL_KEEP), app].slice(-APPRAISALS_MAX);
  const previous = w.hooks?.onAppraisal && area ? pullOf(w, p, area)?.v ?? 0 : 0;
  if (!sharedOnly) creditPreference(w, p, app, why);
  for (const c of consumers) c(w, p, app, why, participant);
  w.hooks?.onAppraisal?.(p, app, why, previous);
}

/** The preference consumer: takes an appraisal id at most once. */
export function creditPreference(w: World, p: Person, app: Appraisal, why: string): boolean {
  const t = taste(p);
  if (app.area === null || t.credited.pref.includes(app.id)) return false;
  t.credited.pref = [...t.credited.pref, app.id].slice(-CREDITED_MAX);
  const area = app.area;
  const a = areaRecord(t, area, w.tick);
  settle(a, w.tick);
  const felt = 0.7 + 0.6 * p.traits[AREA_TRAIT[area]];
  // one failure stays small: frustration counts at half (task_experience.ts already penalises the retry itself)
  const scale = app.cat === 'frustration' ? 0.75 : 1.5;
  const step = Math.max(-PREF_STEP_MAX, Math.min(PREF_STEP_MAX, app.w * scale * felt));
  // diminishing: the nearer the limit, the less one more outcome moves it
  const room = step > 0 ? 1 - a.v / 100 : 1 + a.v / 100;
  const delta = experiencedStep(w, step * room, PREF_STEP_MAX);
  a.v = round(Math.max(-100, Math.min(100, a.v + delta)));
  a.n = round(Math.min(20, a.n + 1));
  a.causes = [...a.causes, { id: app.id, tick: w.tick, w: round(delta, 10), why: why.slice(0, 80) }].slice(-CAUSES_KEPT);
  return true;
}

export interface PrefPull { area: Area; v: number; n: number; fatigue: number; pull: number }
/** The current pull of an area on a choice: bounded by strength, cancelled in part by recent exposure when liked. */
export function pullOf(w: World, p: Person, area: Area): PrefPull | null {
  if (sharedOnly) return null;
  const a = p.taste?.areas[area];
  if (!a) return null;
  const v = faded(a.v, a.at, w.tick), n = faded(a.n, a.at, w.tick);
  const strength = Math.min(1, n / PREF_STRONG_AFTER);
  let pull = PREF_NUDGE_MAX * (v / 100) * strength;
  const e = exposureAt(a, w.tick);
  const fatigue = Math.max(0, Math.min(1, (e - FATIGUE_FROM) / (FATIGUE_FULL - FATIGUE_FROM)));
  if (pull > 0) pull *= 1 - fatigue;
  return { area, v: round(v, 10), n: round(n, 10), fatigue: round(fatigue, 100), pull: round(pull, 100) };
}

/** The shared guard for learned tilts (rules 327 preferences, rules 328 memories): nothing presses, no danger, and the best
 *  option does not already serve a bodily need. When the best thing to do already serves one (eating, drinking, warmth, rest,
 *  safety, or the work that provides them, such as feeding the hearth or fetching food), a taste never argues with it. The
 *  rules 327 12-day check found that without this a liking for company could pull a person off the household hearth. */
export function prefersQuiet(ctx: Ctx, scored: { o: Option; s: number }[]): boolean {
  if (ctx.criticals.length || ctx.dangers.length || ctx.drives.hunger > 30 || ctx.drives.thirst > 30 || ctx.drives.warmth > 30) return true;
  const best = scored.reduce<{ o: Option; s: number } | null>((a, x) => (!a || x.s > a.s ? x : a), null);
  // The leading step of a promise can be ordinary work such as fetching stone or delivering food.
  if (best && (best.o.tag === 'promise' || best.o.kind === 'fulfill') && runsRulesVersion(ctx.world, RULES_331_FROM)) return true;
  return !!best && (SURVIVAL.has(best.o.kind) || best.o.kind === 'fuel_fire' || (best.o.need !== null && BODILY.has(best.o.need)));
}

/** decision.ts rankLegal: the bounded tilt, after every hard filter. Pressing needs, danger and survival options are untouched. */
export function tiltPreferences(ctx: Ctx, scored: { o: Option; s: number }[]): void {
  for (const x of scored) delete x.o.preferenceReason;
  const { world: w, p } = ctx;
  if (choices(w, 'selection') || !hasPreferences(w) || !p.taste || prefersQuiet(ctx, scored)) return;
  for (const x of scored) {
    const area = areaOfOption(p, x.o);
    if (!area) continue;
    const pull = pullOf(w, p, area);
    if (pull && choices(w, 'boredom')) pull.pull = Math.max(-6, pull.pull - boredom(w, p.taste.areas[area]) * 0.6);
    if (!pull || Math.abs(pull.pull) < 0.05) continue;
    // a liked area is not a reason to walk further than a stroll (leisure.ts MAX_STROLL)
    if (pull.pull > 0) {
      const b = p.beliefs[x.o.targetId];
      if (b && hyp(b.x - p.x, b.y - p.y) > PREF_REACH) continue;
    }
    x.s += pull.pull;
    if (boredom(w, p.taste.areas[area])) continue;
    x.o = { ...x.o, preferenceReason: pull.pull > 0
      ? `I've come to enjoy ${AREA_WORDS[area]} (+${pull.pull.toFixed(1)})`
      : `I've come to dislike ${AREA_WORDS[area]} (${pull.pull.toFixed(1)})` };
  }
}

/** Inspector lines. Every line names the appraisal records behind it. */
export function describePreferences(w: World, p: Person): string[] {
  if (!p.taste) return [];
  const out: string[] = [];
  const rows = AREAS.map(area => ({ area, a: p.taste!.areas[area], pull: pullOf(w, p, area) })).filter(r => r.a && r.pull);
  if (choices(w, 'selection')) {
    for (const { area, a, pull } of rows) {
      const v = pull!.v, tired = boredom(w, a) >= MEANINGFUL;
      if (Math.abs(v) < MEANINGFUL && !tired) continue;
      const feeling = v >= MEANINGFUL ? 'Enjoys ' : v <= -MEANINGFUL ? 'Dislikes ' : '';
      const cause = a!.causes.slice().reverse().find(c => c.w * v > 0);
      if (feeling) out.push(feeling + AREA_WORDS[area] + (cause ? ' (' + cause.why + ')' : '') + '.');
      if (tired) out.push('Had enough of ' + AREA_WORDS[area] + ' for now after two busy days.');
    }
    return out;
  }
  const cause = (a: AreaPref) => a.causes.length ? ` (from ${a.causes.map(c => `#${c.id} ${c.why}`).join('; ')})` : '';
  for (const r of rows.filter(r => r.pull!.v >= 20).sort((a, b) => b.pull!.v - a.pull!.v))
    out.push(`Enjoys ${AREA_WORDS[r.area]}: I've grown to enjoy ${AREA_WORDS[r.area]}${cause(r.a!)}.`);
  for (const r of rows.filter(r => r.pull!.v <= -20).sort((a, b) => a.pull!.v - b.pull!.v))
    out.push(`Dislikes ${AREA_WORDS[r.area]}: it keeps going badly${cause(r.a!)}.`);
  for (const r of rows.filter(r => r.pull!.v > 0 && r.pull!.v < 20).sort((a, b) => b.pull!.v - a.pull!.v).slice(0, 3))
    out.push(`Developing interest: ${AREA_WORDS[r.area]}${cause(r.a!)}.`);
  for (const r of rows.filter(r => r.pull!.v > 0 && r.pull!.fatigue >= 0.5))
    out.push(`Recently had enough of ${AREA_WORDS[r.area]}: I've spent enough time doing that lately.`);
  return out;
}

export function validatePreferences(w: World): void {
  for (const p of w.persons) {
    const t = p.taste;
    if (t === undefined) continue;
    if (!isRich(w) || !runsRulesVersion(w, PREFERENCES_FROM)) throw new Error('Preferences below rules 327');
    if (!t || !Number.isSafeInteger(t.seq) || t.seq < 0 || typeof t.areas !== 'object' || !Array.isArray(t.apps) || t.apps.length > APPRAISALS_MAX
      || !t.credited || !Array.isArray(t.credited.pref) || t.credited.pref.length > CREDITED_MAX
      || !Array.isArray(t.done) || t.done.length > AREAS.length || t.done.some(a => !AREAS.includes(a))
      || (t.credited.mem !== undefined && (!runsRulesVersion(w, 328) || !Array.isArray(t.credited.mem) || t.credited.mem.length > CREDITED_MAX))) throw new Error('Invalid preferences');
    for (const [k, a] of Object.entries(t.areas)) {
      const d = a?.workDays;
      if (d !== undefined && (!runsRulesVersion(w, 378) || !d || !Number.isSafeInteger(d.day) || d.day < 0
          || d.day > Math.floor(w.tick / DAY + START_FRAC) || !Number.isInteger(d.count) || d.count < 1 || d.count > 3
          || typeof d.yesterdayHeavy !== 'boolean' || (d.lastHeavy !== undefined &&
            (!Number.isSafeInteger(d.lastHeavy) || d.lastHeavy < 0 || d.lastHeavy > w.tick)))) throw new Error('Invalid work days');
      if (!AREAS.includes(k as Area) || !a || !Number.isFinite(a.v) || Math.abs(a.v) > 100 || !Number.isFinite(a.n) || a.n < 0 || a.n > 20
        || !Number.isFinite(a.e) || a.e < 0 || !Number.isSafeInteger(a.at) || !Number.isSafeInteger(a.et) || !Array.isArray(a.fails) || a.fails.length > 3
        || !Array.isArray(a.causes) || a.causes.length > CAUSES_KEPT) throw new Error('Invalid preference area');
    }
    for (const x of t.apps) {
      if ((x.area !== null && !AREAS.includes(x.area)) || !Number.isSafeInteger(x.id) || x.id > t.seq || !Number.isFinite(x.w)) throw new Error('Invalid appraisal');
      validateLearningCredit(w, x);
    }
  }
}
