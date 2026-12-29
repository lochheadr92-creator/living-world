import { choices } from './choice_parts';
// Rules 330. One personal milestone on the existing hope, no second mood payment.
// The hope and its history each contain a kind at most once. A newer milestone replaces the last.
import { knowsChild } from './family_news';
import { DAY, isSolidHome } from './constants';
import { companyProgress } from './companionship';
import { isRich } from './mood';
import { AREA_WORDS, PREF_REACH, areaOfOption, prefersQuiet, pullOf, recordAppraisal, registerAppraisalConsumer } from './rules_327';
import { RULES_330_FROM, runsRulesVersion } from './rulesversion';
import { familiarWork } from './rules_331';
import { ownHomeBeliefFor } from './shelter';
import { hyp } from './util';
import type { Appraisal, Area } from './rules_327';
import type { Ctx, Option } from './optutil';
import type { GoalKind, Person, World } from './types';

let on = true;
export const fulfilmentOn = () => on;
export function setFulfilment(enabled: boolean): void { on = enabled; }
export const hasFulfilment = (w: World) => on && isRich(w) && runsRulesVersion(w, RULES_330_FROM);

export const FULFILMENT_LIFE = 12 * DAY;
export const FULFILMENT_MAX = 2;
const milestones = {
  'hope:trade': ['trade', null, 'I found my trade in'],
  'hope:home': ['home', 'build', 'I saw my home in sound condition'],
  'hope:family': ['family', 'socialising', 'I have had a family of my own'],
  'hope:company': ['family', 'socialising', 'I found lasting company and was able to help'],
  'lift:bond:giving': ['respected', 'caring', 'I gave someone supplies they needed'],
  'lift:pride:building': ['respected', 'build', 'I helped finish a building'],
  'lift:pride:harvest': ['stocked', 'farm', 'I harvested grain I had planted'],
} as const;

type Source = keyof typeof milestones;
export interface Fulfilment {
  app: number;
  at: number;
  hope: GoalKind;
  source: Source;
  area: Area;
}

// Only the person can supply evidence of reaching the hope. Neither unobserved stores
// nor private opinions qualify. Under those hopes a contribution can count in its own right.
function reached(w: World, p: Person): Source | undefined {
  const g = p.goal;
  if (!g?.done) return;
  if (g.kind === 'trade' && p.trade) return 'hope:trade';
  if (g.kind === 'family') {
    if (g.companyHope) return companyProgress(w, p) >= 1 ? 'hope:company' : undefined;
    if (p.partnerId && p.children.some(id => knowsChild(p, id))) return 'hope:family';
  }
  if (g.kind === 'home') {
    const b = ownHomeBeliefFor(p);
    if (b?.src === 'seen' && b.seen >= g.done && b.seen <= w.tick && isSolidHome(b.btype) && (b.cond ?? 0) >= 60)
      return 'hope:home';
  }
}

/** Run after the existing life check. A later first-hand sighting can confirm a roof. */
export function appraiseHope(w: World, p: Person): void {
  const g = p.goal;
  if (!g?.done || !p.alive || !hasFulfilment(w) || g.fulfilment?.hope === g.kind) return;
  const source = reached(w, p);
  if (!source) return;
  // The achievement is already in life.ts. No second pleasure, area preference or vivid memory.
  recordAppraisal(w, p, null, source, 'achievement', 1, source === 'hope:home' ? 'saw' : 'did',
    source === 'hope:trade' ? milestones[source][2] + ' ' + AREA_WORDS[p.trade!.key] : milestones[source][2]);
}

export function creditFulfilment(w: World, p: Person, app: Appraisal): boolean {
  const g = p.goal;
  if (!g || !p.alive || !hasFulfilment(w) || app.tick !== w.tick || app.tick < g.since || app.w <= 0
      || !Object.hasOwn(milestones, app.cause) || !p.taste?.apps.includes(app)
      || g.fulfilment?.hope === g.kind || (g.fulfilment && app.id <= g.fulfilment.app)) return false;
  const source = app.cause as Source;
  const [hope, fixed] = milestones[source];
  if (hope !== g.kind) return false;
  if (source.startsWith('hope:')) {
    if (app.cat !== 'achievement' || reached(w, p) !== source) return false;
  } else if (app.area !== fixed || app.src !== 'did') return false;
  const area = fixed ?? p.trade?.key;
  if (!area) return false;
  g.fulfilment = { app: app.id, at: w.tick, hope, source, area };
  return true;
}
registerAppraisalConsumer(creditFulfilment);

function fits(p: Person, o: Option, f: Fulfilment): boolean {
  const seen = p.seen.find(s => s.ent === 'person' && s.id === o.targetId);
  const place = seen ?? p.beliefs[o.targetId];
  // Crafting in hand requires no journey. Unknown destinations never qualify.
  if (place ? hyp(place.x - p.x, place.y - p.y) > PREF_REACH : o.kind !== 'craft' || o.targetId !== 0) return false;
  switch (f.source) {
    case 'hope:home': return o.kind === 'repair' && ownHomeBeliefFor(p)?.id === o.targetId;
    case 'hope:company':
    case 'hope:family': {
      if (!seen || o.kind !== 'socialize' || (o.tag !== 'household' && o.tag !== 'social')) return false;
      const r = p.relations[o.targetId];
      if (r?.deathKnown) return false;
      return f.source === 'hope:company' ? !!r?.company && r.affinity >= 20
        : p.partnerId === o.targetId || (p.children.includes(o.targetId) && knowsChild(p, o.targetId));
    }
    case 'hope:trade': return p.trade?.key === f.area && areaOfOption(p, o) === f.area;
    case 'lift:bond:giving': return !!seen && o.kind === 'give';
    case 'lift:pride:building': return o.kind === 'build' || o.kind === 'repair';
    case 'lift:pride:harvest': return areaOfOption(p, o) === 'farm';
  }
}

function words(f: Fulfilment): string {
  return milestones[f.source][2] + (f.source === 'hope:trade' ? ' ' + AREA_WORDS[f.area] : '') + ' (#' + f.app + ')';
}
export function describeFulfilment(w: World, p: Person): string[] {
  const f = p.goal?.fulfilment;
  return f && hasFulfilment(w) && w.tick - f.at < FULFILMENT_LIFE ? ['Fulfilment · ' + words(f) + '.'] : [];
}

/** Bounded by personal investment, changing taste and time since the event. Only legal alternatives. */
export function tiltFulfilment(ctx: Ctx, scored: { o: Option; s: number }[]): void {
  const { world: w, p } = ctx;
  const f = p.goal?.fulfilment;
  if (!f) return;
  for (const x of scored) delete x.o.fulfilmentReason;
  if (!hasFulfilment(w) || w.tick - f.at >= FULFILMENT_LIFE || prefersQuiet(ctx, scored)) return;
  const best = scored.reduce<typeof scored[number] | undefined>((a, x) => !a || x.s > a.s ? x : a, undefined);
  if (best?.o.kind === 'care' || best?.o.kind === 'fulfill' || best?.o.tag === 'care') return;
  const trait = f.hope === 'family' ? p.traits.sociability : f.hope === 'respected' ? p.traits.generosity
    : f.hope === 'trade' ? p.traits.diligence : p.traits.caution;
  const area = choices(w, 'selection') ? null : pullOf(w, p, f.area);
  const value = area?.v ?? 0;
  const fatigue = familiarWork(w, f, area?.fatigue ?? 0);
  const pull = Math.round(FULFILMENT_MAX * (0.5 + trait / 2) * (0.75 + value / 400)
    * (1 - (w.tick - f.at) / FULFILMENT_LIFE) * (1 - fatigue) * 100) / 100;
  if (value < 0 || pull < 0.05) return;
  for (const x of scored) if (fits(p, x.o, f)) {
    x.s += pull;
    x.o = { ...x.o, fulfilmentReason: words(f) + (fatigue ? ', less tempting after doing it often' : '') + ' (+' + pull.toFixed(2) + ')' };
  }
}

export function validateFulfilment(w: World): void {
  for (const p of w.persons) {
    const g = p.goal, f = g?.fulfilment;
    if (!g || f === undefined) continue;
    if (!isRich(w) || !runsRulesVersion(w, RULES_330_FROM) || !f || !Object.hasOwn(milestones, f.source)
        || !p.taste || !Number.isSafeInteger(f.app) || f.app < 1 || f.app > p.taste.seq
        || !Number.isSafeInteger(f.at) || f.at < 0 || f.at > w.tick) throw new Error('Invalid fulfilment');
    const [hope, fixed] = milestones[f.source];
    const earlier = g.previous?.find(h => h.kind === hope);
    const done = hope === g.kind ? g.done : earlier?.done;
    const recent = p.taste.apps.find(a => a.id === f.app);
    if (hope !== f.hope || (fixed ? fixed !== f.area : !Object.hasOwn(p.skills, f.area))
        || (hope === g.kind ? f.at < g.since : !earlier || f.at > g.since)
        || (f.source.startsWith('hope:') && (!done || f.at < done))
        || (hope === 'family' && (f.source === 'hope:company') !== !!g.companyHope)
        || (recent && (recent.cause !== f.source || recent.tick !== f.at))) throw new Error('Invalid fulfilment link');
  }
}
