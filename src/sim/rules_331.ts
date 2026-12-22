// Rules 331. Repeated reminders and familiar gatherings lose some of their novelty.
// Time away can restore the original response, never more. See docs/ADAPTATION_331.md.
import { DAY } from './constants';
import { recordAppraisal } from './rules_327';
import { RULES_331_FROM, runsRulesVersion } from './rulesversion';
import type { Memory } from './rules_328';
import type { Fulfilment } from './rules_330';
import type { Occasion, Person, World } from './types';

let on = true;
export const adaptationOn = () => on;
export function setAdaptation(enabled: boolean): void { on = enabled; }
export const hasAdaptation = (w: World) => on && w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_331_FROM);

export const FRESH_AFTER = 4 * DAY;
const gatherings = {
  market: 'the market', feast: 'a feast', harvest: 'a harvest feast', supper: 'a harvest supper',
  frost: 'a first-frost gathering', craft: 'a craft celebration',
} as const;
type Kind = keyof typeof gatherings;
const eligible = (kind: string): kind is Kind => Object.hasOwn(gatherings, kind);
type Visit = { at: number; n: number; app: number; event: number };
export type FamiliarGatherings = Partial<Record<Kind, Visit>>;
export type Response = 'first' | 'familiar' | 'recovering' | 'renewed';

// No continuous updates. A full day separates ordinary recalls. At that cadence the
// original divisor is unchanged. After four days another reminder can feel new again.
function pressure(n: number, gap: number) {
  return n * Math.min(1, Math.max(0, (FRESH_AFTER - gap) / (FRESH_AFTER - DAY)));
}
function response(n: number, prior: number): Response {
  return !n ? 'first' : !prior ? 'renewed' : prior < n ? 'recovering' : 'familiar';
}
const increment = (prior: number) => Math.min(99, Math.round((prior + 1) * 1000) / 1000);

function optional(m: Memory): boolean {
  return m.w > 0 && !m.who && !!m.area && m.area !== 'socialising' && m.area !== 'caring';
}

/** Replace the lifetime count in the existing recall divisor. Keep the lifetime count for eviction. */
export function reminder(w: World, m: Memory): Response | undefined {
  if (!hasAdaptation(w) || !optional(m)) return;
  const n = m.familiarity ?? m.recalls;
  const prior = pressure(n, w.tick - m.last);
  m.familiarity = increment(prior);
  return response(n, prior);
}

/** Called inside the existing unique, physically present arrival. A visit only informs
 *  later anticipation. There is no credit for invitations, plans, or waiting nearby. */
export function rememberGathering(w: World, p: Person, o: Occasion): void {
  if (!hasAdaptation(w) || !p.alive || !eligible(o.kind) || o.status !== 'gathering' || !o.attended.includes(p.id)) return;
  const prior = p.taste?.gatherings?.[o.kind];
  if (prior?.event === o.id) return;
  const seq = p.taste?.seq ?? 0;
  recordAppraisal(w, p, null, 'attended:' + o.kind, 'company', 1, 'did', 'I attended ' + gatherings[o.kind]);
  const t = p.taste;
  if (!t || t.seq !== seq + 1) return;
  const n = increment(prior ? pressure(prior.n, w.tick - prior.at) : 0);
  (t.gatherings ??= {})[o.kind] = { at: w.tick, n, app: t.seq, event: o.id };
}

/** Only the brief pleasure of looking forward changes. Attendance and its real benefits do not. */
export function familiarOccasion(w: World, p: Person, kind: string) {
  if (!hasAdaptation(w) || !eligible(kind)) return;
  const last = p.taste?.gatherings?.[kind];
  if (!last) return;
  const prior = pressure(last.n, w.tick - last.at);
  return { factor: 1 / (1 + 0.5 * prior), app: last.app, response: response(last.n, prior) };
}

/** Reuse successful work exposure. Preference and purpose are separate terms in the sum. */
export function familiarWork(w: World, f: Fulfilment, fatigue: number): number {
  if (!hasAdaptation(w)) return 0;
  return f.source === 'hope:trade' || f.source === 'lift:pride:harvest' || f.source === 'lift:pride:building' ? fatigue : 0;
}

export function describeAdaptation(w: World, p: Person): string[] {
  if (!hasAdaptation(w)) return [];
  const lines: string[] = [];
  for (const l of p.looking ?? []) {
    const past = familiarOccasion(w, p, l.about);
    if (!past || !eligible(l.about) || past.factor === 1) continue;
    lines.push('Familiar · I recently went to ' + gatherings[l.about] + ' (#' + past.app + ').');
    break;
  }
  const m = p.memories?.filter(x => x.familiarity && x.recalls > 1 && w.tick - x.last < DAY)
    .sort((a, b) => b.last - a.last || a.id - b.id)[0];
  if (m) {
    const how = m.familiarity === 1 ? 'After a break, this came to mind again' : 'This has come to mind often lately';
    lines.push('Familiar · ' + how + ' — ' + m.why.replace(/\.$/, '') + ' (#' + m.app + ').');
  }
  return lines;
}

export function validateAdaptation(w: World): void {
  // A lab switch may suppress new effects while loading an existing, valid record.
  const supported = w.settings.dynamics === 'rich' && runsRulesVersion(w, RULES_331_FROM);
  const count = (n: number) => Number.isFinite(n) && n >= 1 && n <= 99;
  for (const p of w.persons) {
    for (const m of p.memories ?? []) {
      if (m.familiarity === undefined) continue;
      if (!supported || !optional(m) || !count(m.familiarity) || m.familiarity > m.recalls || m.last < 0 || m.last > w.tick)
        throw new Error('Invalid memory familiarity');
    }
    const t = p.taste;
    if (!t || t.gatherings === undefined) continue;
    if (!supported || !t.gatherings || typeof t.gatherings !== 'object' || Array.isArray(t.gatherings))
      throw new Error('Invalid gathering familiarity');
    const ids = new Set<number>(), events = new Set<number>();
    for (const [kind, visit] of Object.entries(t.gatherings)) {
      if (!eligible(kind) || !visit || !count(visit.n) || !Number.isSafeInteger(visit.at) || visit.at < 0 || visit.at > w.tick
          || !Number.isSafeInteger(visit.app) || visit.app < 1 || visit.app > t.seq || ids.has(visit.app)
          || !Number.isSafeInteger(visit.event) || visit.event < 1 || events.has(visit.event))
        throw new Error('Invalid gathering familiarity');
      // If the admission is still in the short window it must be the latest one of its kind.
      const cause = 'attended:' + kind;
      const current = t.apps.filter(x => x.cause === cause).at(-1);
      if ((current && (current.id !== visit.app || current.tick !== visit.at || current.area !== null || current.src !== 'did'))
          || (!current && t.apps.some(x => x.id === visit.app)) || p.memories?.some(m => m.app === visit.app))
        throw new Error('Invalid gathering appraisal');
      ids.add(visit.app);
      events.add(visit.event);
    }
  }
}
