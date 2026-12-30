import { reviewMaking } from './own_making';
import { offerFireCheck } from './fire_check';
import { reconsiderWinterFuel } from './winter_fuel';
import { weighGatheringAdvice } from './gathering_advice';
import { loanStoreOptions } from './household_loans';
import { menderOptions } from './mending';
import { hasOccupations } from './occupation';
import { occupationStoreOption } from './occupation_storage';
import { childTaskFilter } from './child_tasks';
import { threeAgesFilter } from './three_ages';
import { bedtimeFilter } from './bedtime';
import {placeOptions} from './options_places';
import {runsRulesVersion} from './rulesversion';
import { reviewedOffer } from './gather_review';
import { relocationOptions } from './relocation';
import { leavingHomeOptions } from './leaving_home';
import { oldShelterOptions } from './retire_lean_to';
import {applyRouteExperience} from './route_learning';
import { whileObserving } from './lifechanges';
import { ledgerDecision } from './decision_ledger';
import { endActivity, startActivity } from './activities';
import { EXTERNAL_RETRIES, externalController } from './external';
import { proposeProject } from './proposals';
import { reviseProject } from './project_revision';
import { preferBatchStep } from './batch_priority';
import { intentBonus, intentFor, planReason, reviewIntentions } from './intent';
import { unfitPerson } from './defence';
import type { ExternalController } from './external';
import { moodWeight } from './mood';
import { quietInProgress, tiltWorkChoices } from './temperament';
import { goalNudge } from './life';
import { crewNudge } from './crews';
import { gravityPull } from './social_gravity';
import { thinStoreOptionKind, thinStorePull } from './rules_318';
import { duskPull } from './rules_319';
import { isThreat } from './wildlife';
import { REVIEW_EVERY, SWITCH_MARGIN } from './constants';
import { noteFailure, countBeliefs } from './knowledge';
import { hashUnit } from './rng';
import { fleeRadius, makeCtx } from './optutil';
import { holdsJob } from './finish_job';
import { explainsHousing } from './shelter';
import { indoorHome } from './habitation';
import { probe, probeWander } from './probe';
import { needsToHold, withNeedsHeld } from './trip_kept';
import type { Ctx, Option } from './optutil';
import { socialOptions } from './options_social';
import { survivalOptions } from './options_survival';
import { workOptions, workshopToolOptions } from './options_work';
import { productionOptions } from './production';
import { applyReliefGuard } from './relief';
import { markSetAside } from './social';
import { reviewTrade, tradeNudge, tradeReason } from './trade';
import { noteTechniqueWant } from './techniques';
import { pruneCustomers } from './customers';
import type { Activity, ActivityKind, Intention, NeedKey, OptionSummary, Person, World } from './types';

import { hyp } from './util';
import {prepareTaskAttempt,weighTaskExperience} from './task_experience';
import { prioritizeWarmthResponse, warmthReconsideration } from './task_warmth';
import {prepareRoutine,tiltRoutineChoices} from './daily_routines';
import { characterChoice, comparisonOf } from './personality';
import { choiceOf, personalChoice } from './personal_choice';
import {tiltPreferences} from './rules_327';
import {tiltMemories} from './rules_328';
import {tiltAnticipation} from './rules_329';
import {tiltFulfilment} from './rules_330';
import {scopeWorkOptions} from './action_scope';
import {journeyOptions} from './journey';
import {EAT_IN_HAND_REASON,eatInHand} from './eat_in_hand';
import {FOUND_EMPTY_REASON,foundEmpty} from './found_empty';
import { registerActivities } from './activity_register';

registerActivities();
/** which shortage kills fastest: water, then food, then cold, then danger, then exhaustion */
const CRITICAL_ORDER: NeedKey[] = ['thirst', 'hunger', 'warmth', 'safety', 'energy'];

const CHILD_FORBIDDEN: ActivityKind[] = ['build', 'haul', 'plan_site', 'repair', 'craft', 'till', 'plant', 'tend', 'harvest', 'claim_home', 'fuel_fire', 'withdraw', 'operate', 'tool_work', 'cart_haul', 'defend'];

/**
 * world state -> local perception (already done) -> eligible actions. Nothing is started here.
 * `collect` also records the options that were ruled out and why (a person deciding for themselves does this, so that the card can
 * say what they passed over). `observer` is for the inspector alone, asking what someone could do: it must leave no trace, so the few
 * things the planner notes as it goes (a promise held up, a request already considered, a worry) are not noted.
 */
export function generateOptions(world: World, p: Person, collect = false, observer = false): Ctx {
  // All observer entry points need the same guard, including callers outside the inspector.
  return observer ? whileObserving(() => collectOptions(world, p, collect, true)) : collectOptions(world, p, collect, false);
}

function collectOptions(world: World, p: Person, collect: boolean, observer: boolean): Ctx {
  const ctx = makeCtx(world, p, collect, observer);
  if (!observer && p.making) reviewMaking(ctx); // lab experiment (own_making.ts)
  const fireToCheck = survivalOptions(ctx);
  workOptions(ctx);
  occupationStoreOption(ctx);
  productionOptions(ctx);
  workshopToolOptions(ctx);
  loanStoreOptions(ctx);
  menderOptions(ctx); // rules 294 (mending.ts): the work on a tool taken in to mend
  socialOptions(ctx);
  placeOptions(ctx);
  relocationOptions(ctx);
  oldShelterOptions(ctx);
  leavingHomeOptions(ctx); // rules 359 (leaving_home.ts)
  // Wait for hearth work as well as clothing, fire and shelter before offering a last resort.
  if (fireToCheck) offerFireCheck(ctx, fireToCheck);
  applyRouteExperience(ctx);
  journeyOptions(ctx);
  scopeWorkOptions(ctx);
  weighGatheringAdvice(ctx);
  // The inspector asks as an observer and must not move the work counters. Other probe increments inside option
  // builders are unchanged.
  if (probe.on && !observer) {
    probe.generations++;
    probe.optionsGenerated += ctx.options.length;
  }
  return ctx;
}

function hashKey(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + key.charCodeAt(i)) | 0;
  return h;
}

export function summarize(o: Option): OptionSummary {
  return { kind: o.kind, label: o.label, utility: Math.round(o.util * 10) / 10, parts: o.parts, blocked: o.blocked };
}

/**
 * How the final ranking is made. 'utility' is the simulation. 'random' is an experiment, not a feature: every option that survives the
 * hard filters (children's limits, the relief guard, critical needs, fleeing) is ranked by a hash of the person, the time and the
 * option instead of by its utility, so what a person does among the things they may do is a coin toss. It exists to ask whether
 * agents' choices matter at all (docs/SCALING.md). Kept beside the world, not in it: not saved, not hashed, off unless asked for.
 */
export type OptionChooser = 'utility' | 'random';
let chooser: OptionChooser = 'utility';
export function setOptionChooser(mode: OptionChooser): void {
  chooser = mode;
}

/** Candidate options in preference order, after the hard filters (children's limits, critical needs). */
export function rankOptions(ctx: Ctx, compare?: (neutral: string, bare: string | undefined, changed: boolean) => void, allowChoice = true, character = true): Option[] {
  const { world, p } = ctx;
  // A plan's own next step stays a candidate even when it scores poorly. Scoring low means "not worth much just now", which is not
  // the same thing as being impossible, and dropping it here is what made a plan impossible to carry across several activities.
  // Every hard filter below (children, the relief guard, critical needs, fleeing, cooldowns) still applies to it.
  let opts = ctx.options.filter((o) => o.make && (o.util > 0 || intentFor(p, o) !== null));
  if (ctx.stage === 'child') opts = opts.filter((o) => (!CHILD_FORBIDDEN.includes(o.kind) || runsRulesVersion(ctx.world,124)&&o.key.startsWith('dress:')) && o.tag !== 'site' && o.tag !== 'build' && o.tag !== 'farm');
  opts = childTaskFilter(ctx, opts); // rules 156 (child_tasks.ts): no wood or stone gathering for children
  opts = threeAgesFilter(ctx, opts); // rules 213 (three_ages.ts): a little one gathers no food; a child only what they were shown, a bounded amount
  opts = bedtimeFilter(ctx, opts); // rules 280 (bedtime.ts, part `home`): after dark a little one takes up only bed and bodily needs, and nobody starts a talk with one
  // work that would strand someone away from water or food is not taken on (see relief.ts)
  opts = applyReliefGuard(ctx, opts);
  if (ctx.criticals.length) {
    // the most lethal shortage comes first: water, then food, then warmth; exhaustion alone never outranks them
    const lead = CRITICAL_ORDER.find((k) => ctx.criticals.includes(k)) ?? ctx.criticals[0];
    const crit = opts.filter((o) => o.need === lead || o.kind === 'flee' || (o.kind === 'socialize' && (o.tag === 'request' || o.tag === 'info')));
    if (crit.length) opts = crit;
  }
  // The pressure of a wolf nearby outranks other work: flight and active defence are both responses.
  const flee = opts.filter((o) => o.kind === 'flee' || o.kind === 'defend');
  if (flee.length) opts = flee;
  // do not repeat something that has just fallen through
  const fresh = opts.filter((o) => (p.cooldowns['opt:' + o.key] ?? 0) <= world.tick);
  if (fresh.length) opts = fresh;
  if (compare && p.mood && chooser !== 'random' && opts.length) {
    const alternate = (level: number) => rankLegal(ctx, opts.map(o => ({ ...o })),
      { ...p, mood: { ...p.mood!, level } }, true, character)[0]?.key ?? '';
    compare(alternate(0), p.mood.withoutPride === undefined ? undefined : alternate(p.mood.withoutPride),
      opts.some(o => o.util !== 0 && moodWeight(p,o.kind) !== 1));
  }
  return rankLegal(ctx, opts, p, allowChoice, character);
}

// Only the mood weight sees the alternate level. Never re-run option generation or make().
function rankLegal(ctx: Ctx, opts: Option[], emotional: Person, allowChoice = true, character = true): Option[] {
  const { world, p } = ctx;
  const moody = emotional.mood !== undefined && world.settings.dynamics === 'rich';
  // the plan's nudge is bounded and never applies when the lab is choosing at random
  const scored = opts.map((o) => ({
    o,
    // the plan's nudge and the trade's are both bounded and both off when the lab is choosing at random
    s: chooser === 'random' ? hashUnit(p.id, world.tick >> 5, hashKey(o.key) ^ 0x5bd1e995) : (moody ? o.util * moodWeight(emotional, o.kind) : o.util) + intentBonus(intentFor(p, o), o, world) + tradeNudge(world, p, o) + goalNudge(world, p, o) + crewNudge(world, p, o) + gravityPull(ctx, o) + thinStorePull(ctx, thinStoreOptionKind(world, o)) + duskPull(world, p, o) + hashUnit(p.id, world.tick >> 5, hashKey(o.key)) * 1.4,
  }));
  // Compare the same legal choices, plans and learned preferences without mood. Clone options
  // because preference explanations belong to the actual ranking, not this counterfactual.
  const neutral = chooser !== 'random' && moody && runsRulesVersion(world, 145)
    && scored.some(x => (x.o.kind === 'rest' || x.o.kind === 'wander') && moodWeight(emotional, x.o.kind) > 1)
    ? scored.map(x => ({ o: { ...x.o }, s: x.s - x.o.util * moodWeight(emotional, x.o.kind) + x.o.util })) : null;
  if (neutral) {
    tiltWorkChoices(world, p, neutral);
    tiltRoutineChoices(ctx, neutral);
    weighTaskExperience(world,p,neutral);
    tiltPreferences(ctx, neutral); // rules 327
    tiltMemories(ctx, neutral); // rules 328
    tiltAnticipation(ctx, neutral); // rules 329
    tiltFulfilment(ctx, neutral);
  }
  if (chooser !== 'random') tiltWorkChoices(world, p, scored);
  if (chooser !== 'random') {
    tiltRoutineChoices(ctx,scored);
    weighTaskExperience(world,p,scored);
    tiltPreferences(ctx, scored); // rules 327 (rules_327.ts): learned enjoyment, bounded, after every hard filter
    tiltMemories(ctx, scored); // rules 328 (rules_328.ts): remembered times with a person, bounded, same guards
    tiltAnticipation(ctx, scored); // rules 329 (rules_329.ts): a gathering looked forward to, bounded, same guards
    tiltFulfilment(ctx, scored);
  }
  if (neutral) {
    const baseline = new Map(neutral.map(x => [x.o.key, x.s]));
    const survival = scored.filter(x => x.o.need !== null && x.o.need !== 'social' && x.o.kind !== 'rest' && x.o.kind !== 'wander');
    for (const idle of scored) {
      if ((idle.o.kind !== 'rest' && idle.o.kind !== 'wander') || moodWeight(emotional, idle.o.kind) <= 1) continue;
      for (const need of survival) {
        if (baseline.get(need.o.key)! > baseline.get(idle.o.key)! && idle.s >= need.s) idle.s = need.s - 1e-6;
      }
    }
  }
  scored.sort((a, b) => b.s - a.s);
  const ranked = scored.map((x) => x.o);
  if (chooser === 'random') return ranked;
  const practical = prioritizeWarmthResponse(ctx, preferBatchStep(ctx, ranked));
  if (!allowChoice) return practical;
  const selected = personalChoice(ctx, scored, practical);
  const baseline = selected === practical ? practical : preferBatchStep(ctx, selected);
  return character ? characterChoice(ctx,scored,practical,baseline) : baseline;
}

/**
 * What was weighed in making this choice. When the choice is a step of the person's own plan the plan is named first, because that
 * is the honest account of why this option beat a better-scoring one: it says which plan and which step, and nothing about whether
 * the step will come to anything.
 */
export function because(o: Option, plan: Intention | null = null, trade = ''): string {
  const forPlan = planReason(plan, o);
  const lead = [forPlan, trade, o.workTasteReason, o.selectionReason, o.routineReason, o.preferenceReason, o.memoryReason, o.anticipationReason, o.fulfilmentReason, o.taskExperienceReason, o.gravityReason, o.duskReason].filter(Boolean).join(' · ');
  if (!o.parts.length) return lead ? `${lead} · ${o.goal}` : o.goal;
  const top = [...o.parts].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4);
  const parts = top.map(([n, v]) => `${n} ${v > 0 ? '+' : '−'}${Math.abs(Math.round(v))}`).join(' · ');
  return lead ? `${lead} · ${parts}` : parts;
}

function record(world: World, p: Person, ctx: Ctx, ranked: Option[], chosen: Option | null, trigger: string, why?: string, act: Activity | null = null, autonomous = false): void {
  // rules 103 (decision_ledger.ts): the same decision, kept with the activity it launched, for the inspector's history
  ledgerDecision(world, p, ctx, ranked, chosen, trigger, act, autonomous && chooser === 'utility');
  const alts = ranked.filter((o) => o !== chosen).slice(0, 4).map(summarize);
  // The record keeps only the first six blocked options, and the housing question lands late in a long list because
  // `optPlanBuild` runs near the end. "Why is this household not building?" is the one a viewer most often wants, so from
  // rules version 7 it is moved to the front of the recorded list. Gated on the version (`explainsHousing`): a world below
  // it records exactly the list, in exactly the order, that it always did.
  const housing = (o: Option): boolean => o.kind === 'plan_site' && o.targetId === 0;
  const blockedRaw = explainsHousing(world) ? [...ctx.blocked.filter(housing), ...ctx.blocked.filter((o) => !housing(o))].slice(0, 40) : ctx.blocked.slice(0, 40);
  p.lastDecision = {
    tick: world.tick,
    trigger,
    chosen: chosen ? summarize(chosen) : null,
    alternatives: alts,
    blocked: blockedRaw.slice(0, 6).map(summarize),
    considered: ctx.options.length,
    knownPlaces: countBeliefs(p),
    seenNow: p.seen.length,
    because: why ?? (chosen ? because(chosen, null, tradeReason(world, p, chosen)) : 'nothing to do'),
  };
}

export function launch(world: World, p: Person, ctx: Ctx, trigger: string, autonomous = false): boolean {
  let neutral = '', bare: string | undefined, changed = false;
  const ranked = rankOptions(ctx, world.hooks?.onMoodChoice ? (n,b,c) => {
    neutral = n; bare = b; changed = c;
  } : undefined, true, autonomous);
  world.hooks?.onLegalRanking?.(ctx, ranked, trigger);
  for (let i = 0; i < Math.min(ranked.length, 5); i++) {
    const o = ranked[i];
    const act = o.make!();
    world.hooks?.onOptionSetup?.(p, o, act, trigger);
    if (!act) {
      // could not even set it up (no standing spot…): remember, so we do not retry it at once
      if (o.targetId) noteFailure(world, p, o.targetId, 'could not get a foothold there');
      continue;
    }
    act.data.optKey = o.key;
    prepareTaskAttempt(world,p,act,o);
    prepareRoutine(world,p,act,o);
    const plan = intentFor(p, o);
    const why = because(o, plan, tradeReason(world, p, o));
    act.data.why = why;
    // this activity IS the plan's current step, so the inspector can tell a step under way from a step merely settled on
    if (plan) act.data.forPlan = plan.id;
    if (probe.on && o.kind === 'wander') whyWander(ctx, ranked, i);
    if (neutral && i === 0) world.hooks?.onMoodChoice?.(p, o.key, neutral, bare ?? o.key, changed);
    record(world, p, ctx, ranked, o, trigger, why, act, autonomous);
    startActivity(world, p, act);
    const comparison = autonomous && i===0 && p.activity===act && act.kind===o.kind && comparisonOf(ranked);
    if (comparison && comparison.reason && p.lastDecision) {
      act.data.why = p.lastDecision.because = comparison.reason + ' ' + why;
      if (o.voluntaryOffer) act.data.conv = {...act.data.conv,spareOnly:true};
    }
    const choice = autonomous && i === 0 && p.activity === act && act.kind === o.kind && choiceOf(ranked);
    if (choice && p.lastDecision) {
      if (choice.reason) act.data.why = p.lastDecision.because = choice.reason + ' ' + act.data.why;
      world.hooks?.onPersonalStart?.(p, act, choice);
    }
    return true;
  }
  record(world, p, ctx, ranked, null, trigger);
  return false;
}

/** work counters only: why was wander the choice? (see probe.ts) */
function whyWander(ctx: Ctx, ranked: Option[], at: number): void {
  const who = ctx.stage === 'child' ? 'child ' : 'adult ';
  const others = ctx.options.filter((o) => o.kind !== 'wander');
  const usable = others.filter((o) => o.util > 0 && o.make);
  if (at > 0) probeWander(who + 'made-failed:' + ranked[0].kind);
  else if (others.length === 0) probeWander(who + 'only-idle');
  else if (usable.length === 0) probeWander(who + 'unusable');
  else if (ranked.length === 1) {
    // usable options were all removed by rankOptions: a child's limits, then what the relief guard and a critical need leave
    const forChild = ctx.stage === 'child' ? usable.filter((o) => (!CHILD_FORBIDDEN.includes(o.kind) || runsRulesVersion(ctx.world,124)&&o.key.startsWith('dress:')) && o.tag !== 'site' && o.tag !== 'build' && o.tag !== 'farm') : usable;
    probeWander(who + (forChild.length === 0 ? 'filtered:child-limits' : ctx.criticals.length ? 'filtered:critical-need' : 'filtered:relief-guard'));
  } else probeWander(who + 'outscored:' + ranked[1].kind);
  // what the options set aside said, once per decision (only collected for a free person's decision)
  for (const b of ctx.blocked) probeWander('  blocked: ' + b.kind + ' — ' + (b.blocked ?? '').replace(/[0-9.]+/g, '#').slice(0, 60));
}

/** Choose what to do when free. */
export function decide(world: World, p: Person, trigger: string): void {
  if (probe.on) probe.decisions++;
  // rules 51 (customers.ts): lapsed customer leads are marked here, by the decision, so that option generation stays pure for observers
  pruneCustomers(world, p);
  const ctx = generateOptions(world, p, true);
  // a private plan is taken up, carried on, set aside, finished or given up here, before anything is ranked (rich worlds only)
  reviewIntentions(ctx);
  reconsiderWinterFuel(ctx);
  // and a trade is taken up, kept, changed or given up, from their own skills and what they can see others doing (rich only)
  reviewTrade(ctx);
  // rules 52 (techniques.ts): when a procedure first stands in the way of wanted work, the decision notes it; the trial reads the age
  noteTechniqueWant(world, p, ctx.techniqueWanted?.kind);
  const ext = externalController();
  if (ext !== null && ext.controls(world, p)) {
    externalDecide(world, p, ctx, trigger, ext);
    return;
  }
  if (!launch(world, p, ctx, trigger, true)) {
    p.nextThink = world.tick + 15;
  }
}

/**
/**
 * Check the limits a controller asked for against what the option declared. Returns the accepted limits, or the reason it cannot be
 * used. A limit that is not declared, not a number, or outside the declared range is refused outright: an invalid parameterised
 * request is never quietly turned into a different valid action.
 */
function checkLimits(o: Option, want: Record<string, number> | undefined): { ok: true; limit: Record<string, number> | null } | { ok: false; why: string } {
  if (!want || Object.keys(want).length === 0) return { ok: true, limit: null };
  const declared = o.bounds ?? [];
  if (!declared.length) return { ok: false, why: `“${o.key}” takes no limits` };
  const limit: Record<string, number> = {};
  for (const field of Object.keys(want)) {
    const b = declared.find((d) => d.field === field);
    if (!b) return { ok: false, why: `“${o.key}” has no limit called “${field}” (it takes ${declared.map((d) => d.field).join(', ')})` };
    const v = want[field];
    if (typeof v !== 'number' || !Number.isFinite(v)) return { ok: false, why: `“${field}” must be a number` };
    if (b.kind === 'count' && !Number.isInteger(v)) return { ok: false, why: `“${field}” must be a whole number` };
    if (v < b.min || v > b.max) return { ok: false, why: `“${field}” must be between ${b.min} and ${b.max} (asked for ${v})` };
    limit[field] = v;
  }
  return { ok: true, limit };
}

/**
 * A person driven from outside (external.ts). The controller may only name one of the options the engine offers, after every hard
 * filter; the engine sets the activity up and runs it as for anyone. No answer yet: stand for one tick and ask again. A key that is not
 * on offer, or an option that cannot be set up, is refused and the controller is asked again (a bounded number of times); then, or on
 * 'fallback', the engine chooses as it would for anyone and says so.
 */
function externalDecide(world: World, p: Person, ctx: Ctx, trigger: string, ext: ExternalController): void {
  const ranked = rankOptions(ctx, undefined, false);
  let reason = '';
  for (let attempt = 0; attempt <= EXTERNAL_RETRIES; attempt++) {
    const choice = ext.choose(world, p, ctx, ranked, trigger);
    if (choice.kind === 'defer') {
      p.nextThink = world.tick + 1;
      p.pose = 'stand';
      return;
    }
    if (choice.kind === 'fallback') {
      reason = choice.reason;
      break;
    }
    if (choice.kind === 'propose') {
      // a proposed goal (proposals.ts): adopted through the ordinary gates or refused with the reason; adoption changes what is
      // offered from the NEXT decision (the plan's steps and nudge), and this moment's action is the engine's own choice
      const r = proposeProject(ctx, choice.goal);
      const key = `propose:${String((choice.goal as { item?: unknown } | null | undefined)?.item ?? '?')}`;
      if (!r.ok) {
        reason = r.reason;
        ext.notify?.(world, p, { kind: 'rejected', key, reason });
        continue;
      }
      const started = launch(world, p, ctx, trigger);
      if (!started) p.nextThink = world.tick + 15;
      ext.notify?.(world, p, { kind: 'proposed', goal: { ...choice.goal }, planId: r.plan.id, activity: started ? p.activity : null });
      return;
    }
    if(choice.kind==='revise'){
      const r=reviseProject(ctx,choice.revision),key=`revise:${String((choice.revision as {planId?:unknown}|null|undefined)?.planId??'?')}`;
      if(!r.ok){reason=r.reason;ext.notify?.(world,p,{kind:'rejected',key,reason});continue;}
      // Rebuild this decision's options so a superseded quantity cannot start an old step.
      const refreshed=generateOptions(world,p),started=launch(world,p,refreshed,trigger);
      if(!started)p.nextThink=world.tick+15;
      ext.notify?.(world,p,{kind:'revised',planId:r.plan.id,quantity:r.plan.project!.goal.quantity,activity:started?p.activity:null});return;
    }
    // New controllers identify a particular offered alternative; legacy inputs
    // retain their recorded first-key-match interpretation.
    const indexed = choice.offerIndex === undefined ? undefined : ranked[choice.offerIndex];
    const o = choice.offerIndex === undefined ? ranked.find(x=>x.key===choice.key)
      : Number.isInteger(choice.offerIndex) && indexed?.key === choice.key ? indexed : undefined;
    if (!o) {
      reason = `“${choice.key}” is not on offer now`;
      ext.notify?.(world, p, { kind: 'rejected', key: choice.key, reason });
      continue;
    }
    // the limits are checked before anything is built, so a bad parameter costs nothing and starts nothing
    const lim = checkLimits(o, choice.limit);
    if (!lim.ok) {
      reason = lim.why;
      ext.notify?.(world, p, { kind: 'rejected', key: choice.key, reason });
      continue;
    }
    const act = o.make!();
    world.hooks?.onOptionSetup?.(p, o, act, trigger);
    if (!act) {
      if (o.targetId) noteFailure(world, p, o.targetId, 'could not get a foothold there');
      reason = 'could not get a foothold there';
      ext.notify?.(world, p, { kind: 'rejected', key: choice.key, reason });
      continue;
    }
    act.data.optKey = o.key;
    prepareTaskAttempt(world,p,act,o);
    prepareRoutine(world,p,act,o);
    const plan = intentFor(p, o);
    act.data.why = plan ? `chosen from outside, and a step toward “${plan.goal}”` : 'chosen from outside';
    if (plan) act.data.forPlan = plan.id;
    if (lim.limit) {
      act.data.limit = lim.limit;
      // narrowing only: an amount limit may lower the activity's own planned quantity, never raise it
      if (lim.limit.amount !== undefined && act.amount > 0) act.amount = Math.min(act.amount, lim.limit.amount);
    }
    record(world, p, ctx, ranked, o, trigger + ' (external)', 'chosen from outside', act);
    startActivity(world, p, act);
    ext.notify?.(world, p, { kind: 'applied', key: o.key, activity: act, ...(lim.limit ? { limit: lim.limit } : {}) });
    return;
  }
  const started = launch(world, p, ctx, trigger);
  if (!started) p.nextThink = world.tick + 15;
  ext.notify?.(world, p, { kind: 'fallback', reason, activity: started ? p.activity : null });
}

function currentUtility(ctx: Ctx, a: Activity): number {
  const key = a.data.optKey as string | undefined;
  if (!key) return a.utility;
  const o = reviewedOffer(ctx, a, key);
  if (!o) return 0;
  // finishing what is already underway counts for something
  const frac = a.duration > 0 ? Math.min(1, a.progress / a.duration) : 0;
  const commitment = ctx.p.occupation?.title && hasOccupations(ctx.world) && !ctx.critical && !ctx.dangers.length
    ? tradeNudge(ctx.world,ctx.p,o) : 0;
  return (o.util + commitment) * (1.08 + 0.35 * frac);
}

/**
 * Rules 265 (trip_kept.ts). What the running activity is worth when its key is not among the options just made, if the key is offered
 * once the person's hunger, thirst and tiredness are held at what they were (the better of then and now) when it began: that option's
 * score through the same formula `currentUtility` uses for a key that is present, and never below the nothing that absence gives.
 * Null when nothing could change (no record, no need worse, key still absent). The second planner pass is the observer form: it
 * writes nothing and draws no random number, and the needs are put back as they were.
 */
export function keptRunningUtility(world: World, p: Person, a: Activity, key: string): number | null {
  const hold = needsToHold(world, p, a);
  if (!hold) return null;
  const o = withNeedsHeld(p, hold, () => generateOptions(world, p, false, true).options.find((x) => x.key === key));
  if (!o) return null;
  const frac = a.duration > 0 ? Math.min(1, a.progress / a.duration) : 0;
  const v = Math.max(0, o.util * (1.08 + 0.35 * frac));
  if (probe.on && v > 0) probe.keptNeedsReviews++;
  return v;
}

/**
 * While busy, look again now and then. Commitment is bounded:
 * a switch needs a clearly better option once the minimum commitment has passed,
 * but danger and critical needs interrupt at once.
 */
export function reviewActivity(world: World, p: Person): void {
  const a = p.activity;
  if (!a) return;
  if (a.kind === 'converse' || a.kind === 'argue') {
    p.nextThink = world.tick + REVIEW_EVERY;
    return;
  }
  // rules 227 (finish_job.ts): somebody at the work of a job takes no second look at it; a threat in sight, a critical need or a
  // stuck job still brings the full look below
  if (holdsJob(world, p, a)) {
    p.nextThink = world.tick + REVIEW_EVERY;
    return;
  }
  if (probe.on) probe.reviews++;
  const ctx = generateOptions(world, p, false);
  const ranked = rankOptions(ctx, undefined, false);
  world.hooks?.onReviewRanking?.(ctx, ranked);
  const best = ranked[0];
  p.nextThink = world.tick + REVIEW_EVERY + Math.floor(hashUnit(p.id, world.tick, 5) * 20);
  if (a.phase === 'travel' && world.hooks?.onTravelReview) {
    const key = a.data.optKey;
    world.hooks.onTravelReview(p, a, !key ? 'unkeyed' : ctx.options.some(o => o.key === key) ? 'present' : 'absent');
  }
  const key = a.data.optKey as string | undefined;
  const walkReview = a.phase === 'travel' && (a.kind === 'gather' || a.kind === 'withdraw');
  const currentPresent = !!key && ctx.options.some((o) => o.key === key);
  if (probe.on && walkReview && !currentPresent) probe.walkReviewAbsent++;
  if (!best) return;
  // rules 158 (eat_in_hand.ts): food in the pack that would ease hunger better than this way of easing it is eaten first
  const inHand = eatInHand(world, a, ctx, ranked);
  if (inHand) {
    const act = inHand.make!();
    world.hooks?.onOptionSetup?.(p, inHand, act, 'urgent need');
    if (act) {
      act.data.optKey = inHand.key;
      prepareTaskAttempt(world,p,act,inHand);
      prepareRoutine(world, p, act, inHand);
      act.data.why = because(inHand, null, tradeReason(world, p, inHand));
      record(world, p, ctx, ranked, inHand, 'urgent need', undefined, act);
      markSetAside(world, p);
      if (a.phase === 'travel') world.hooks?.onTravelReviewSwitch?.(p, a, act, EAT_IN_HAND_REASON);
      endActivity(world, p, 'interrupted', EAT_IN_HAND_REASON);
      startActivity(world, p, act);
      return;
    }
  }
  if (best.key === key) {
    if (probe.on && walkReview && currentPresent) probe.walkReviewHeld++;
    return;
  }
  // Standing and facing a wolf is the one activity fleeing must not simply out-score. The two answer the same
  // situation and are scored to sit close together on purpose, so a defender re-ranked mid-attempt is pulled away
  // before they ever reach the wolf - which made the defence unreachable in practice rather than merely hard.
  //
  // A defence is therefore held against a flee UNTIL the defender becomes unable to defend at
  // all (defence.ts unfitPerson, the same conditions the option itself uses). That is "a defender can be forced to flee",
  // not "a defender is safe": a deadlier need still interrupts, the attempt's own failure conditions still end it,
  // and a `defend` activity exists only in a rules-version-4 world, so an older world reviews exactly as it did.
  const standingGround = a.kind === 'defend' && unfitPerson(world, p) === null;
  // A newly chosen defence is also an urgent response: sleep and committed work must yield.
  // An ongoing flight/defence already answers danger and keeps its ordinary switching rules.
  const danger = (best.kind === 'flee' || best.kind === 'defend') && a.kind !== 'flee' && !standingGround;
  // an activity serving one critical need still yields to a deadlier one (water before food before warmth before sleep)
  const rank = (k: NeedKey | null): number => (k === null ? 9 : CRITICAL_ORDER.indexOf(k) < 0 ? 9 : CRITICAL_ORDER.indexOf(k));
  const criticalMismatch = ctx.criticals.length > 0 && best.need !== null && ctx.criticals.includes(best.need) && a.need !== best.need && (a.need === null || !ctx.criticals.includes(a.need) || rank(best.need) < rank(a.need));
  if (a.kind === 'sleep' && !danger && !criticalMismatch) return; // sleep has its own wake-up rules
  // a job in several legs (loading a cart, going to a meal that has been agreed) does not stop being the plan just because the
  // option that started it no longer shows up: only danger or a deadly need ends it before it is done
  if (a.data.sticky && !danger && !criticalMismatch) return;
  // a drink or a meal under way is finished while it is still doing the person good — unless danger or a deadlier need says otherwise
  if (!danger && !criticalMismatch && (a.kind === 'drink' || a.kind === 'eat' || a.kind === 'eat_store') && a.phase === 'work' && a.need && p.needs[a.need] < 86 && a.progress > 0) return;
  let cur = currentUtility(ctx, a);
  const committed = world.tick < a.minCommit;
  // a person driven from outside is not talked out of their choice by a better score; danger and a deadlier need still are
  const ext = externalController();
  const external = ext !== null && ext.controls(world, p);
  // rules 265 (trip_kept.ts): a key that is absent only because a hunger, thirst or tiredness gate closed since the activity began is
  // valued as if it were offered. Asked only where it can matter: the running key is missing, something beats 3, and none of danger, a
  // deadlier need, minimum commitment or an outside controller has already settled the question.
  if (!!key && !currentPresent && best.util > 3 && !danger && !criticalMismatch && !committed && !external) cur = keptRunningUtility(world, p, a, key) ?? cur;
  if (!currentPresent && a.kind === 'alone') cur = Math.max(cur, quietInProgress(ctx, a, best));
  const better = !external && best.util > cur * SWITCH_MARGIN + 3;
  // Rules 341: a personal, comparable warmth experience can justify a limited trial.
  // The same legal options, real make/travel path, minimum commitment and urgent guards still apply.
  const thermalWhy = !external && !committed && !danger && !criticalMismatch
    ? warmthReconsideration(world, p, a, best) : null;
  if (probe.on && walkReview && currentPresent && best.key !== key) {
    if (danger || criticalMismatch) probe.walkReviewUrgent++;
    else if (committed) probe.walkReviewCommitted++;
    else if (external) probe.walkReviewExternal++;
    else if (better) probe.walkReviewBeaten++;
    else probe.walkReviewHeld++;
  }
  if (danger || criticalMismatch || (!committed && (better || thermalWhy))) {
    const act = best.make!();
    world.hooks?.onOptionSetup?.(p, best, act, 'review');
    if (!act) return;
    const why = danger ? 'danger nearby' : criticalMismatch ? `a more urgent need (${ctx.critical})` : thermalWhy ?? (foundEmpty(world, a, ctx) ? FOUND_EMPTY_REASON : 'something better came up'); // rules 161 (found_empty.ts)
    if (probe.on && walkReview && !danger && !criticalMismatch && !committed && !external) {
      if (currentPresent && better) probe.walkDropMargin++;
      else if (!currentPresent) probe.walkDropAbsent++;
    }
    // diagnostic seam (probe.ts): read-only, only while the probe is on, for any activity kind and phase
    if (probe.on && probe.onSwitch && !danger && !criticalMismatch && !committed && !external) probe.onSwitch({ world, p, a, ctx, ranked, best, key, currentPresent, cur, why });
    act.data.optKey = best.key;
    prepareTaskAttempt(world,p,act,best);
    prepareRoutine(world,p,act,best);
    act.data.why = because(best, null, tradeReason(world, p, best));
    if (probe.on && best.kind === 'wander') probeWander((ctx.stage === 'child' ? 'child ' : 'adult ') + 'review');
    record(world, p, ctx, ranked, best, danger ? 'danger' : criticalMismatch ? 'urgent need' : 'review', undefined, act, !external);
    if (danger || criticalMismatch) markSetAside(world, p);
    // being driven off from a place is remembered, so the same trip is not repeated at once
    if (danger && a.targetId && (a.kind === 'drink' || a.kind === 'gather' || a.kind === 'fetch_water')) noteFailure(world, p, a.targetId, 'a wolf came too close');
    if (external) ext.notify?.(world, p, { kind: 'override', why, activity: a });
    if (a.phase === 'travel') world.hooks?.onTravelReviewSwitch?.(p, a, act, why);
    endActivity(world, p, 'interrupted', why);
    startActivity(world, p, act);
  }
}

/** Cheap per-tick tests that should force an immediate re-think. */
export function urgentInterrupt(world: World, p: Person): boolean {
  const a = p.activity;
  if (!a || a.kind === 'flee') return false;
  // somebody who is already walking at the wolf has decided about it; being alarmed by it every eight ticks only costs
  // a re-think that can come to nothing (the review above holds the defence anyway)
  if (a.kind === 'defend' && unfitPerson(world, p) === null) {
    const n0 = p.needs;
    return (n0.thirst < 13 || n0.hunger < 13) && world.tick - (p.cooldowns.critCheck ?? -99) > 25 ? ((p.cooldowns.critCheck = world.tick), true) : false;
  }
  const alarm = Math.min(9.5, fleeRadius(p));
  for (const s of p.seen) {
    if (!indoorHome(world, p) && isThreat(world, s) && hyp(s.x - p.x, s.y - p.y) < alarm && world.tick - (p.cooldowns.fleeCheck ?? -99) > 8) {
      p.cooldowns.fleeCheck = world.tick;
      return true;
    }
  }
  const n = p.needs;
  if ((n.thirst < 13 && a.need !== 'thirst') || (n.hunger < 13 && a.need !== 'hunger')) {
    if (world.tick - (p.cooldowns.critCheck ?? -99) > 25) {
      p.cooldowns.critCheck = world.tick;
      return true;
    }
  }
  return false;
}
