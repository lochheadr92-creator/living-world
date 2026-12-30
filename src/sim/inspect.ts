import { recentHelp } from './return_help';
import { knowsChild } from './family_news';
import {hasFinalAccounts} from './final_account';
import {describeCoaching,coachingProgress} from './skill_coaching';
import {describePlaces} from './personal_places';
import {wellBody,WELL_CAP} from './wells';
import {hasNourishment,nourishmentCapacity,nourishmentOf} from './nourishment';
import {carcassLifetime,hasRecoverableParts} from './carcass';
import {worldAge} from './time_text';
import {runsRulesVersion} from './rulesversion';
import { biological, conditionAt, ecologyNotes, fieldResting, hasEcology } from './ecology';
import { describeWater } from './inspect_water';
import { describeFlood } from './inspect_flood';
import {hasPromiseExpectations,personalRequests} from './promise_expectations';
import { deceasedById } from './historical_index';
import {describeRouteExperience} from './route_learning';
import { homeDeliveryProgress, homePlanPause, homeSiteRequirements } from './inspect_home_plan';
import { describeTechniques, lessonProgress } from './techniques';
import {backgroundDescription} from './background';
import { skillExplanation } from './development';
import { civicHistory, householdHistory, projectHistory, relationshipHistory, decisionHistory } from './history';
import { connectedHistory, type ConnectedHistoryView } from './connected_history';
// Read-only view-models for the UI. Nothing in here mutates the world or consumes random numbers,
// so inspecting a person can never change what happens next.
import { farmEnabled,speciesOf,FARM_SPECIES,homeForAnimal } from './farm_species';
import { BUILD_DEF, CRITICAL, DAY, DEPOSIT_TYPES, isHomeType, isSolidHome, NEED_LOW } from './constants';
import { generateOptions, rankOptions } from './decision';
import { clockText, dayNumber, phaseName, weatherLabel, dayFraction } from './environment';
import { householdOf } from './buildings';
import { indoorHome, hasHabitation, occupants, homeCapacity } from './habitation';
import { planHelp, planOfActivity } from './intent';
import { describePay } from './learning';
import {describeSourceExperience} from './source_learning';
import { describeHeard } from './reputation';
import { describeRegard } from './lasting_name';
import { describeIllness } from './illness';
import { describeGoal, describeInjury } from './life';
import { describeApprentice } from './apprentice';
import { describeLifeEvent, whileObserving } from './lifechanges';
import { describeCrew } from './crews';
import { describeTrade } from './trade';
import { describeCustomers } from './customers';
import { describeWinterPractice } from './winter_practice';
import { describeHauling } from './transport';
import { estimatedAmount, recentFailure } from './knowledge';
import { BELIEF_NOUN, SOURCE_NOUN } from './labels';
import { moodOf } from './needs';
import { isRich, thoughtsOf } from './mood';
import { ageYears, carryCap, itemsToText, stageOf, traitSummary } from './people';
import { householdById } from './households';
import { relLabel } from './relations';
import { foodUnits, weightOf } from './economy';
import { membersOf } from './households';
import { commitmentViews, concernViews, describeCartSections, describeFacility, describeSiteSections, grievanceViews, interactionViews, mealViews, toolViews, workshopProgress } from './inspect_work';
import type { CommitmentView, InteractionView, MealView, Section, ToolView, GrievanceView } from './inspect_work';
import type { Activity, Building, Entity, Intention, Items, ItemKind, NeedKey, Person, Plot, Source, World } from './types';
import { NEED_KEYS } from './constants';

import { hyp } from './util';
import {describeProject} from './project_graph';
import {describeTaskExperience} from './task_experience';
import { thermalOptionReason, assessWarmthSnapshot } from './task_warmth';
import {describeRoutines} from './daily_routines';
import {describePreferences} from './rules_327';
import {describeMemories} from './rules_328';
import {describeAnticipation} from './rules_329';
import {describeFulfilment} from './rules_330';
import {describeAdaptation} from './rules_331';
import { intentView, knowledgeItems, provenanceCue, relevantItems, statusLine, suspendedView, timeline, whereaboutsItems } from './inspect_observer';
import type { IntentView, KnowledgeItemView, StatusView, SuspendedView, TimelineView, WhereaboutsView } from './inspect_observer';

import {describeTalk} from './conversation_memory';
export function agoText(world: World, tick: number): string {
  return runsRulesVersion(world,120)?worldAge(world.tick,tick):legacyAgeText(world,tick);
}
/** Historical controller observations retain their original seconds-at-1x wording. */
export function legacyAgeText(world:World,tick:number):string{
  const d = world.tick - tick;
  if (d < 0) return 'soon';
  if (d < 40) return 'just now';
  if (d < 600) return `${Math.round(d / 10)}s ago`;
  const mins = d / 600;
  if (mins < 60) return `${Math.round(mins * 10) / 10} min ago`;
  return `${Math.round(d / 2400)} days ago`;
}

/** simulation duration in "seconds at 1x" for display */
export function secondsText(ticks: number): string {
  const s = Math.round(ticks / 10);
  return s < 90 ? `${s}s` : `${Math.round(s / 6) / 10} min`;
}

export interface NeedView {
  key: NeedKey;
  label: string;
  value: number;
  state: 'ok' | 'low' | 'critical';
}
export interface ItemView {
  kind: ItemKind;
  n: number;
}
export interface OpportunityView {
  id: number;
  what: string;
  status: 'chosen' | 'unaware' | 'passed over' | 'blocked' | 'failed before' | 'not needed';
  detail: string;
  distance: number;
  x: number;
  y: number;
  /** A fresh re-ranking for the inspector. Not the stored reason on Person.lastDecision. */
  ranking: 'fresh';
  /** View-only marker: this bounded current-response explanation must be readable without a tooltip. */
  thermalResponse?: true;
}
export interface HeardView {
  about: number;
  name: string;
  text: string;
  via: string;
  /** days ago */
  age: number;
  /** above 0 to the person's credit, below against them, 0 for plain news */
  good: number;
}
export interface RelationView {
  id: number;
  name: string;
  label: string;
  affinity: number;
  trust: number;
  familiarity: number;
  recent: string;
  avoiding: boolean;
  /** one of the person's own household (listed first) */
  household: boolean;
  /** rules 314, while the note is still inside its days */
  favorWarmth?: string;
}
export interface RequestView {
  id: number;
  direction: 'asked' | 'asked of me';
  other: string;
  text: string;
  status: string;
  note: string;
  age: string;
  /** what the asker wanted it for, in their words (a project of their own, when it was for one) */
  purpose: string;
  /** for something promised: how much has actually been handed over, so a promise is never read as a delivery */
  progress: string;
}
/** one plan as the card shows it. No plan is marked as the leading one: the engine has no such notion. */
export interface PlanView {
  id: number;
  kind: string;
  goal: string;
  step: string;
  /** 'under way' | 'waiting' | 'paused' | 'blocked' | 'done' | 'ended' - read off records */
  state: string;
  detail: string;
  /** what it still lacks, in plain words ('' when nothing) */
  missing: string;
  progress: string;
  due: string;
  outcome: string;
}
export interface PersonView {
  /** Explicit viewer-only projection; never requested by the inhabitant interface. */
  connectedHistory?: ConnectedHistoryView;
  nourishment?: {stored:number;capacity:number};
  id: number;
  name: string;
  sex: 'f' | 'm';
  age: number;
  stage: string;
  household: string;
  civic: { township: string; lines: string[] };
  householdHistory: string[];
  relationshipHistory: string[];
  /** rules 103: recent decisions with what became of them */
  decisionHistory: string[];
  householdColor: number;
  home: string;
  health: number;
  /** the fever they have now, in words (rich only; null when well) */
  illness: string | null;
  mood: number;
  /** rich dynamics only: what is weighing on or lifting them now, strongest first; null in any other world */
  thoughts: { why: string; value: number }[] | null;
  pregnant: boolean;
  partner: string | null;
  traits: { key: string; value: number }[];
  traitSummary: string;
  /** what they hope for, and what hurts them, in words (rich only; null otherwise) */
  goal: string | null;
  injury: string | null;
  /** the change in life they are living through (rich only; null otherwise) */
  lifeEvent: string | null;
  /** the crew they are one of (rich only; null otherwise) */
  crew: string | null;
  skills: { key: string; value: number }[];
  skillExplanation: string;
  techniques: string[];
  /** what each kind of gathering has paid them, in their own experience (rich only; empty otherwise), best first */
  payoffs: { key: string; ratio: number; n: number }[];
  sourceExperience?:string[];
  routeExperience?:string[];
  personalPlaces?:string[];
  skillExperience?:string[];
  /** what they have seen and been told of other people (rich only; empty otherwise), freshest first */
  conversations: string[];
  heard: HeardView[];
  /** rules 366: how others see them, by the kind of name (empty below it) */
  regard: { text: string; good: boolean }[];
  /** the trade they have settled on and why, in their own terms (rich only; '' for somebody with none) */
  trade: string;
  /** rules 51: the person's own customer record, a line each */
  customers: string[];
  /** rules 53: the practice of keeping winter stores, as the person holds it */
  winterPractice: string[];
  dailyRoutines: string[];
  /** rules 327: enjoys, dislikes, developing interests, recently had enough of; each line names its appraisal records */
  preferences?: string[];
  /** rules 328: meaningful memories, each naming its appraisal record */
  emotionalMemories?: string[];
  /** rules 329: looking forward to, with the source of each */
  anticipation?: string[];
  fulfilment?: string[];
  adaptation?: string[];
  taskExperience?: string[];
  /** rules 55 (transport.ts): what they have carried to building sites lately */
  hauling: string[];
  needs: NeedView[];
  inventory: ItemView[];
  carry: { used: number; cap: number };
  position: { x: number; y: number };
  activity: { label: string; goal: string; phase: string; progress: number; target: string; blocked: string; kind: string; moving: boolean } | null;
  qa: { doing: string; why: string; trying: string; stopping: string; stoppingIsHistorical: boolean; lastAttempt: string; plan: string };
  /** every plan they are carrying, each on its own terms (rich worlds; empty otherwise) */
  plans: PlanView[];
  /** equipment in hand, with wear and loan status */
  tools: ToolView[];
  /** promises, active first and then the few most recent endings, each with how and why it ended */
  commitments: CommitmentView[];
  /** the exchange going on now and the last one that ended — never mixed */
  interaction: { current: InteractionView | null; previous: InteractionView | null };
  /** a shared meal they are hosting or have agreed to, and the last one they took part in */
  meal: { current: MealView | null; previous: MealView | null };
  concerns: { about: string; kind: string; seen: string; source: string }[];
  grievances: GrievanceView[];
  decision: {
    when: string;
    trigger: string;
    chosen: string;
    because: string;
    alternatives: { label: string; utility: number; parts: [string, number][] }[];
    blocked: { label: string; reason: string }[];
    considered: number;
    knownPlaces: number;
    seenNow: number;
  } | null;
  opportunities: OpportunityView[];
  relationships: RelationView[];
  family: { label: string; names: string[] }[];
  requests: RequestView[];
  memories: { when: string; text: string; kind: string }[];
  /** `told`: the most recently learned hearsay, labelled from the belief's own source, age and the listener's checks of
   * that teller (Relation.accounts). Display only: nothing is stored or decided from it. */
  knowledge: { places: number; seen: number; hearsay: number; stale: number; byKind: { kind: string; n: number }[]; told: { key: string; text: string; doubt: boolean }[] };
  speech: string | null;
  // ── the compact card and the full viewer (inspect_observer.ts): derived from recorded state, nothing invented ──
  /** one line: at risk, blocked, interrupted, helping, carrying food home, resting, or no immediate problem */
  status: StatusView;
  /** where they are going or what they are at, with its place on the map */
  intent: IntentView | null;
  /** the knowledge the current action rests on, when that is hearsay, old, or a last known location; null for fresh direct sight */
  provenance: string | null;
  /** carried goods that bear on the current action only */
  relevantItems: ItemView[];
  /** work set aside that can resume when conditions allow */
  suspended: SuspendedView | null;
  /** what they know, item by item, newest observation first, with source, age and the viewer's world check */
  knowledgeItems: KnowledgeItemView[];
  /** where they last knew other people to be */
  whereabouts: WhereaboutsView[];
  /** the personal log and the decision ledger as one history, newest first, in world time */
  timeline: TimelineView[];
}

/** Where the six most recently learned hearsay places came from: "told by Kai 2 days ago", with "who has been wrong
 * before" only when this person has checked Kai's accounts and found some not borne out, and "old news" past the same
 * 1,800-tick threshold the knowledge counts use. A pure read of the person's own beliefs and relations. */
function toldProvenance(world: World, p: Person): { key: string; text: string; doubt: boolean }[] {
  const out: { key: string; text: string; doubt: boolean }[] = [];
  const told = Object.values(p.beliefs).filter((b) => b.src === 'told').sort((a, b) => b.learned - a.learned || b.id - a.id).slice(0, 6);
  for (const b of told) {
    const teller = world.byId.get(b.from);
    const name = teller?.ent === 'person' ? teller.name : 'someone';
    const days = Math.floor((world.tick - b.learned) / DAY);
    const a = p.relations[b.from]?.accounts;
    const wrong = !!a && a.checked > a.borneOut;
    const noun = BELIEF_NOUN[b.kind as keyof typeof BELIEF_NOUN] ?? b.kind;
    let text = `${noun}: told by ${name} ${days < 1 ? 'today' : days === 1 ? 'a day ago' : `${days} days ago`}`;
    if ((b.hops ?? 1) > 1 && b.origin !== undefined) text += `, first seen by ${b.origin === p.id ? 'themselves' : nameOf(world, b.origin)}, through ${b.hops} people`;
    if (wrong) text += `, who has been wrong before (${a!.borneOut} of ${a!.checked} accounts borne out)`;
    if (world.tick - b.seen > 1800) text += ' · old news';
    out.push({ key: `${b.id}`, text, doubt: wrong });
  }
  return out;
}

const NEED_LABEL: Record<NeedKey, string> = { hunger: 'Food', thirst: 'Water', energy: 'Energy', warmth: 'Warmth', safety: 'Safety', social: 'Company' };

function nameOf(world: World, id: number): string {
  const e = world.byId.get(id);
  if (e && e.ent === 'person') return e.name;
  const d = deceasedById(world,id);
  return d ? d.name : `#${id}`;
}

function itemList(items: Items): ItemView[] {
  const out: ItemView[] = [];
  for (const k of Object.keys(items) as ItemKind[]) if ((items[k] ?? 0) > 0) out.push({ kind: k, n: items[k] ?? 0 });
  return out;
}

export function describeEntityName(world: World, e: Entity): string {
  switch (e.ent) {
    case 'person':
      return e.name;
    case 'animal':
      return e.sheep ? e.type[0].toUpperCase()+e.type.slice(1) : e.type === 'deer' ? 'Deer' : 'Wolf';
    case 'source':
      return SOURCE_NOUN[e.type][0].toUpperCase() + SOURCE_NOUN[e.type].slice(1);
    case 'building':
      return BUILD_DEF[e.type].label[0].toUpperCase() + BUILD_DEF[e.type].label.slice(1);
    case 'site':
      return e.improvement==='hearth'?'Indoor hearth (under construction)':`${BUILD_DEF[e.type].label[0].toUpperCase()}${BUILD_DEF[e.type].label.slice(1)} (under construction)`;
    case 'plot':
      return 'Field plot';
    case 'pile':
      return e.gear?'Deployed '+e.gear.kind:e.carcass?(e.carcass.species==='sheep'?'Sheep carcass':e.carcass.species==='wolf'?'Wolf carcass':'Deer carcass'):'Pile of goods';
    case 'grave':
      return `Grave of ${e.name}`;
    case 'cart':
      return 'Handcart';
  }
}

function targetText(world: World, a: Activity): string {
  if (!a.targetId) return a.kind === 'eat' || a.kind === 'rest' ? 'here' : '';
  const e = world.byId.get(a.targetId);
  if (e) return describeEntityName(world, e);
  if (a.targetType === 'tile') return 'the water';
  return 'somewhere remembered';
}

/**
 * What asking for help has come to, for the plan on the card. Each state here is one the records actually hold - asked and
 * unanswered, promised and not yet delivered, part delivered, delivered, refused with the reason the answer gave, or ended - and a
 * promise is never worded as a delivery.
 */
function helpText(world: World, p: Person, plan: Intention): string {
  const hs = planHelp(world, p, plan);
  if (!hs.length) return '';
  const say = hs.slice(-2).map((h) => {
    if (h.status === 'pending') return `Asked ${h.who} for ${h.asked} ${h.item}; no answer yet.`;
    if (h.status === 'declined') return `${h.who} said no${h.note ? ` (${h.note})` : ''}.`;
    if (h.status === 'promised' && h.delivered > 0) return `${h.who} promised ${h.asked} ${h.item}; ${h.delivered} brought so far, ${h.owed} still to come.`;
    if (h.status === 'promised') return `${h.who} promised ${h.owed || h.asked} ${h.item}, not yet delivered.`;
    if (h.status === 'fulfilled') return `${h.who} brought the ${h.item} (${h.delivered}).`;
    if (h.status === 'partial') return `${h.who} brought ${h.delivered} of the ${h.asked} ${h.item} asked for, and owes nothing more.`;
    return `${h.who}: ${h.status}${h.note ? ` (${h.note})` : ''}${h.delivered > 0 ? `, ${h.delivered} ${h.item} brought` : ''}.`;
  });
  return ' ' + say.join(' ');
}

import {describeJourney} from './journey_state';
function buildQA(world: World, p: Person): PersonView['qa'] {
  const a = p.activity;
  const lastDec = p.lastDecision;
  let doing = 'Deciding what to do next.';
  let why = lastDec?.because ? `Weighed up: ${lastDec.because}` : 'Nothing is pressing.';
  let trying = '—';
  let stopping = 'Nothing in the way.';
  let stoppingIsHistorical = false;
  if (p.pose === 'sleep') {
    doing = 'Asleep.';
    stopping = p.needs.energy >= 90 ? 'Almost rested.' : 'Nothing; sleeping recovers energy and health.';
    if(hasNourishment(world)&&p.needs.energy<90){
      stopping='Sleeping restores energy.';
      if(p.health<100)stopping+=nourishmentOf(world,p)<=0?' Food is needed for health recovery.':
        p.needs.hunger>40&&p.needs.thirst>40&&p.needs.warmth>35?' Stored nourishment pays for health recovery.':
        ' Health recovery also needs enough food, water and warmth.';
    }
  }
  if (a) {
    const tgt = targetText(world, a);
    if (a.phase === 'travel') {
      const dist = hyp(a.spotX - p.x, a.spotY - p.y);
      doing = `${a.label}${tgt ? ` — walking to ${tgt}` : ''} (${dist.toFixed(0)} tiles to go).`;
      if(a.data.floodRetreat)doing=`Retreating from flood-affected ground before resuming “${a.label}”.`;
      else if(a.data.floodWaitSince!==undefined)doing=`Waiting for a safe route before resuming “${a.label}”.`;
      else if(a.data.floodObservedAt!==undefined)doing=`${a.label} — following a revised route after seeing flood-affected ground (${dist.toFixed(0)} tiles to go).`;
    } else {
      const pct = a.duration > 0 ? Math.round((a.progress / a.duration) * 100) : 0;
      doing = a.duration > 0 ? `${a.label} (${pct}% of this task).` : `${a.label}.`;
    }
    // The last decision's reason belongs to the activity that decision launched. An activity that arrived another way (a
    // conversation someone else started, a resumed step) carries no `why`, and where the ledger (rules 103) shows the last
    // decision launched something else, its reason is not repeated as if it were this one's.
    const decidedThis = !!a.data.why || !p.decisions || !lastDec || p.decisions.some((e) => e.activityId === a.id);
    why = a.data.why ? `Weighed up: ${a.data.why}` : decidedThis && lastDec?.because ? `Weighed up: ${lastDec.because}` : `Not a weighed choice of theirs; it came about in the course of things. Aim: ${(a.goal || a.label.toLowerCase()).replace(/[.?!]$/, '')}.`;
    trying = a.goal ? a.goal[0].toUpperCase() + a.goal.slice(1) + (tgt ? ` (${tgt})` : '') + '.' : '—';
    if(a.data.workScope)trying+=' '+a.data.workScope.reason+'. These are estimates; the work can be interrupted.';
    if (a.blocked) stopping = a.blocked[0].toUpperCase() + a.blocked.slice(1) + '.';
    // The activity's stall counter is evidence; time since the original start is
    // not (a conversation can have just resumed it at the same position).
    else if (a.phase === 'travel' && a.stuck > 0) stopping = 'Stuck for the moment, finding another way.';
    else if (p.needs.hunger < 14 || p.needs.thirst < 14) stopping = 'Dangerously weak; everything else will have to wait.';
  } else if (lastDec && lastDec.blocked.length) {
    const b = lastDec.blocked[0];
    stopping = `${b.label}: ${b.blocked} (at the last decision, ${agoText(world, lastDec.tick)}).`;
    stoppingIsHistorical = true;
  }
  if (!a && lastDec && p.pose !== 'sleep') doing = lastDec.chosen ? `Between tasks (last chose “${lastDec.chosen.label}”).` : doing;
  const r = p.lastResult;
  if (!a && p.pose !== 'sleep' && r && (r.outcome === 'partial' || r.outcome === 'failed') && r.tick >= (lastDec?.tick ?? -1)) {
    stopping = `${r.label}: ${r.detail || r.outcome} (at the last attempt, ${agoText(world, r.tick)}).`;
    stoppingIsHistorical = true;
  }
  const last = r ? `${r.label} → ${r.outcome}${r.detail ? ': ' + r.detail : ''} (${agoText(world, r.tick)})` : 'Nothing yet.';
  // Every plan they are carrying, each in their own terms. Three different things are kept apart for each one, because they fail in
  // different ways: the step they have SETTLED ON, whether that step is actually UNDER WAY (the activity they are running is that
  // step, which the decision marked when it chose it), and what became of the plan as a whole, which is reported only once it has
  // ended. Somebody may carry a project and a plan for the night at once; both are described, and neither is called the leading one.
  const livePlans = p.intentions.filter((i) => i.status === 'active');
  const toShow = livePlans.length ? livePlans : [...p.intentions].reverse().filter((i) => i.status !== 'active').slice(0, 1);
  const planText = toShow.map((i) => planLine(world, p, i, a)).join(' ');
  const room = indoorHome(world, p);
  if (room) doing = 'Inside ' + describeEntityName(world, room) + ' #' + room.id + '. ' + doing;
  return { doing, why, trying, stopping, stoppingIsHistorical, lastAttempt: last, plan: planText };
}

// ───────────────────────── "why didn't they take that?" ─────────────────────────
/** one plan in a sentence: the goal, the step, how that step stands, and what became of it once it has ended */
function planLine(world: World, p: Person, i: Intention, a: Activity | null): string {
  const cap = (t: string) => `${t[0].toUpperCase()}${t.slice(1)}`;
  if (i.status !== 'active') return `${cap(i.goal)} — ${i.status === 'done' ? 'done' : 'given up'}: ${i.reason} (${agoText(world, i.since)}).`;
  const underway = a !== null && planOfActivity(p, a)?.id === i.id;
  const state = i.blocked
    ? `on hold: ${i.blocked}`
    : homePlanPause(p, i) || (
      !i.step ? 'nothing to do for it just now'
        : underway ? `under way (${a!.label})`
          : i.kind === 'shelter' ? 'waiting to take this step' : 'settled on, not started'
    );
  let text = `${cap(i.goal)}. Step: ${i.step || '—'} — ${state}.`;
  if(i.project)text+=` ${describeProject(i.project)}`;
  if(i.journey)text+=` ${describeJourney(i.journey)}`;
  // A food reserve is the one live plan whose sentence has to carry two more things, because the whole point of it is that a
  // viewer can follow local evidence to a real consequence: WHAT WAS ACTUALLY PUT BY (not what was meant), and WHY it was taken
  // on, which for this kind is evidence about the household rather than a restatement of the goal. No other kind is touched,
  // and `stock` does not exist below rules version 2.
  if (i.kind === 'stock') {
    const put = Math.round(i.worked);
    text += ` ${put} of ${i.reserve ?? 0} unit${i.reserve === 1 ? '' : 's'} put by so far.`;
    if (i.reason) text += ` Why: ${i.reason}.`;
  }
  // A household's home is the other plan whose sentence has to carry both, and for the same reason: a viewer following a
  // household from needing a home to living in one has to be able to read WHY they need one (which for this kind is
  // evidence about the household and its site, not a restatement of the goal) and HOW MUCH of its materials this person's
  // own hands have actually carried there. Neither is guessed: `reason` is what the plan was adopted on and `worked` is
  // credited only where material really moves into the site (intent.ts creditHauled).
  if (i.kind === 'shelter') {
    text += ` ${Math.round(i.worked)} unit${Math.round(i.worked) === 1 ? '' : 's'} carried there so far.`;
    text += ` ${homeSiteRequirements(p, i)}`;
    if (i.reason) text += ` Why: ${i.reason}.`;
  }
  if (i.setAside > 0) text += ` Set aside ${i.setAside === 1 ? 'once' : `${i.setAside} times`} so far.`;
  return text + helpText(world, p, i);
}

/**
 * Every plan this person is carrying, each on its own terms. The card lists them; it does not rank them, because the engine has no
 * notion of a leading plan - which one they are actually getting on with shows as the one whose step is `under way`.
 */
export function planViews(world: World, p: Person): PlanView[] {
  const liveOnes = p.intentions.filter((i) => i.status === 'active');
  const shown = liveOnes.length ? liveOnes : [...p.intentions].reverse().filter((i) => i.status !== 'active').slice(0, 1);
  // A new night/project plan must not immediately hide the just-observed source-recovery verdict.
  const recentTrip=p.intentions.filter(i=>i.journey?.recovery&&i.status!=='active'&&world.tick-i.ended<600).sort((a,b)=>b.ended-a.ended)[0];
  if(recentTrip&&!shown.includes(recentTrip))shown.push(recentTrip);
  const a = p.activity;
  return shown.map((i) => ({
    id: i.id,
    kind: i.kind,
    goal: i.goal,
    step: i.step,
    state:
      i.status !== 'active'
        ? i.status === 'done'
          ? 'done'
          : 'ended'
        : i.blocked
          ? 'blocked'
          : homePlanPause(p, i)
            ? 'paused'
            : a !== null && planOfActivity(p, a)?.id === i.id
              ? 'under way'
              : 'waiting',
    detail: planLine(world, p, i, a),
    missing: (Object.keys(i.wants) as ItemKind[])
      .map((k) => ({ item: k, n: (i.wants[k] ?? 0) - (p.inv[k] ?? 0) }))
      .filter((x) => x.n > 0)
      .map((x) => `${x.n} ${x.item}`)
      .join(', '),
    progress:
      i.kind === 'night'
        ? `${i.sheltered} ticks under shelter`
        : i.kind === 'repair'
          ? `${Math.round(i.worked)} of its condition put back`
          : i.kind === 'stock'
            ? `${Math.round(i.worked)} of ${i.reserve ?? 0} units put by${i.cue ? ` (${i.cue === 'season' ? 'winter is coming' : 'the household was short'})` : ''}`
            : i.kind === 'shelter'
              ? homeDeliveryProgress(i)
              : i.worked > 0
                ? 'made it themselves'
                : '',
    due: i.status === 'active' ? `by tick ${i.until}` : agoText(world, i.ended || i.since),
    outcome: i.status === 'active' ? '' : i.reason,
  }));
}

export function auditOpportunities(world: World, p: Person): OpportunityView[] {
  const ctx = generateOptions(world, p, true, true);
  const ranked = rankOptions(ctx);
  const chosenKey = p.activity?.data.optKey as string | undefined;
  const chosenLabel = p.activity ? p.activity.label : ranked[0]?.label;
  const chosenUtil = p.activity ? p.activity.utility : ranked[0]?.util ?? 0;
  const out: Omit<OpportunityView, 'ranking'>[] = [];
  // only what survived the hard filters is a choice they really have
  const open = new Set(ranked.map((o) => o.key));
  // what the record says they passed over when they made the choice they are on
  const made = p.activity ? (p.decisions ?? []).find((d) => d.activityId === p.activity!.id) : undefined;
  const dist = (x: number, y: number) => hyp(x - p.x, y - p.y);
  // The existing pure ranking supplies a present response check, not a new historical decision.
  // Keep this bounded and use the actor's remembered coordinates, never remote live protection.
  const thermalRows: Omit<OpportunityView, 'ranking'>[] = [];
  const thermalChoices = assessWarmthSnapshot(ctx, ranked);
  for (const opt of thermalChoices) {
    const reason = thermalOptionReason(opt), b = p.beliefs[opt.targetId];
    if (!reason || !b || thermalRows.length >= 3) continue;
    thermalRows.push({
      id: b.id, what: opt.label, status: chosenKey === opt.key ? 'chosen' : 'passed over',
      detail: 'Current response check (fresh assessment): ' + reason, thermalResponse: true,
      distance: dist(b.x, b.y), x: b.x, y: b.y,
    });
  }

  const classify = (e: Entity, what: string, x: number, y: number, needed: string): Omit<OpportunityView, 'ranking'> => {
    const b = p.beliefs[e.id];
    const d = dist(x, y);
    // a place let go of (rules 368) may well have been seen once, so no more than this can be said
    if (!b) return { id: e.id, what, status: 'unaware', detail: 'Does not remember it now.', distance: d, x, y };
    const opt = ranked.find((o) => o.targetId === e.id && o.kind !== 'socialize') ?? ctx.options.find((o) => o.targetId === e.id && o.kind !== 'socialize');
    if (opt) {
      if (chosenKey && opt.key === chosenKey) return { id: e.id, what, status: 'chosen', detail: 'This is what they are doing about it.', distance: d, x, y };
      if (open.has(opt.key)) return {
        id: e.id,
        what,
        status: 'passed over',
        detail: made?.passedOver.includes(opt.label)
          ? `Passed over when they chose “${made.chosen}”.`
          : p.activity
            ? `Open to them as things stand (score ${Math.round(opt.util)}). They are on “${p.activity.label}”, chosen earlier.`
            : `Considered (score ${Math.round(opt.util)}) but preferred “${chosenLabel ?? 'something else'}” (${Math.round(chosenUtil)}).`,
        distance: d,
        x,
        y,
      };
      const failed = recentFailure(world, p, e.id, 900);
      if (failed) return { id: e.id, what, status: 'failed before', detail: `Tried ${agoText(world, failed.tick)}: ${failed.reason}.`, distance: d, x, y };
      return { id: e.id, what, status: 'blocked', detail: 'Not open to them just now.', distance: d, x, y };
    }
    const blk = ctx.blocked.find((o) => o.targetId === e.id);
    if (blk) return { id: e.id, what, status: 'blocked', detail: `Cannot use it: ${blk.blocked}.`, distance: d, x, y };
    const f = recentFailure(world, p, e.id, 900);
    if (f) return { id: e.id, what, status: 'failed before', detail: `Tried ${agoText(world, f.tick)}: ${f.reason}.`, distance: d, x, y };
    if (b.kind === 'berry_bush' || b.kind === 'fruit_tree' || b.kind === 'wild_grain' || b.kind === 'fish_spot') {
      if (estimatedAmount(world, b) < 1) return { id: e.id, what, status: 'blocked', detail: 'Remembers it as empty; has not seen it recover.', distance: d, x, y };
    }
    return { id: e.id, what, status: 'not needed', detail: needed, distance: d, x, y };
  };

  const hungerNote = p.needs.hunger > 62 ? `Not hungry right now (${Math.round(p.needs.hunger)}/100) and the household has enough.` : 'Other options scored higher.';
  const near = world.sources
    .filter((s) => s.type !== 'tree' && s.amount >= 1 && dist(s.x + 0.5, s.y + 0.5) < 26)
    .sort((a, b) => dist(a.x, a.y) - dist(b.x, b.y))
    .slice(0, 6);
  for (const s of near) out.push(classify(s, `${SOURCE_NOUN[s.type]} (${s.amount} ${s.item})`, s.x + 0.5, s.y + 0.5, s.type === 'rock' ? 'No stone needed at the moment.' : hungerNote));
  const needWood = ctx.options.some((o) => o.tag === 'site' || o.tag === 'repair' || o.tag === 'fire' || o.tag === 'craft');
  if (needWood) {
    const t = world.sources.filter((s) => s.type === 'tree' && s.amount >= 1).sort((a, b) => dist(a.x, a.y) - dist(b.x, b.y))[0];
    if (t) out.push(classify(t, `tree (${t.amount} wood)`, t.x + 0.5, t.y + 0.5, 'No wood needed at the moment.'));
  }
  for (const pl of world.plots.filter((q) => dist(q.x + 0.5, q.y + 0.5) < 22 && (q.state === 'ripe' || q.state === 'tilled')).slice(0, 4)) {
    const own = pl.hhId === p.hhId;
    const r = classify(pl, `${pl.state === 'ripe' ? 'ripe crop' : 'ploughed plot'} (${householdName(world, pl.hhId)} field)`, pl.x + 0.5, pl.y + 0.5, own ? 'Nothing to do with it right now.' : `Belongs to the ${householdName(world, pl.hhId)} household, not theirs.`);
    out.push(r);
  }
  for (const s of world.sites.filter((q) => dist(q.x + q.w / 2, q.y + q.h / 2) < 26).slice(0, 3)) {
    out.push(classify(s, `${BUILD_DEF[s.type].label} site (${householdName(world, s.hhId)})`, s.x + s.w / 2, s.y + s.h / 2, s.hhId === p.hhId ? 'Waiting on materials this person cannot supply.' : 'It belongs to people they hardly know.'));
  }
  for (const pile of world.piles.filter((q) => dist(q.x + 0.5, q.y + 0.5) < 16 && foodUnits(q.items) > 0).slice(0, 2)) {
    out.push(classify(pile, `pile of goods (${itemsToText(pile.items)})`, pile.x + 0.5, pile.y + 0.5, hungerNote));
  }
  const order = { chosen: 0, 'passed over': 1, blocked: 2, 'failed before': 3, unaware: 4, 'not needed': 5 } as const;
  out.sort((a, b) => order[a.status] - order[b.status] || a.distance - b.distance);
  const thermalIds = new Set(thermalRows.map(v => v.id));
  return [...thermalRows, ...out.filter(v => !thermalIds.has(v.id))].slice(0, 9)
    .map((v) => ({ ...v, ranking: 'fresh' as const }));
}

function householdName(world: World, id: number): string {
  return world.households.find((h) => h.id === id)?.name ?? 'nobody’s';
}

/**
 * The household's home, and - when they have not got a proper one - WHY they are not building one.
 *
 * The reason is not recomputed or guessed here: it is read off the person's own last decision record, where the option
 * layer put it (options_work.ts noteHousingBlock, rules version 7). It goes on this line because this is where a viewer
 * already looks to find out where somebody lives, and a lean-to with no explanation is exactly the silence this is for.
 * A household already in a hut or a house gets nothing extra.
 */
function homeLine(world: World, p: Person, homeB: Building | null): string {
  const where = homeB ? `${BUILD_DEF[homeB.type].label} (${Math.round(homeB.condition)}% sound)` : 'no home yet';
  if (homeB && isSolidHome(homeB.type)) return where;
  const blocked = p.lastDecision?.blocked.find((b) => b.kind === 'plan_site');
  if (!blocked || !blocked.blocked) return where;
  return `${where} — last considered ${agoText(world, p.lastDecision!.tick)}: ${blocked.blocked}`;
}

export function describePerson(world: World, id: number, opts: { opportunities?: boolean; connectedHistory?: boolean } = {}): PersonView | null {
  const e = world.byId.get(id);
  if (!e || e.ent !== 'person') return null;
  const p = e;
  const hh = householdOf(world, p);
  const homeB = hh && hh.homeId ? world.byId.get(hh.homeId) : null;
  const age = ageYears(world, p);
  const stage = stageOf(world, p);
  const needs: NeedView[] = NEED_KEYS.map((k) => ({
    key: k,
    label: NEED_LABEL[k],
    value: p.needs[k],
    state: p.needs[k] < CRITICAL[k] ? 'critical' : p.needs[k] < NEED_LOW[k] ? 'low' : 'ok',
  }));
  const a = p.activity;
  const d = p.lastDecision;
  const relationships: RelationView[] = [];
  for (const k of Object.keys(p.relations)) {
    const oid = Number(k);
    const r = p.relations[oid];
    const other = world.byId.get(oid);
    if (!other || other.ent !== 'person') continue;
    const warmth = r.favorWarmth && r.favorWarmth.until > world.tick ? r.favorWarmth : undefined;
    const help = recentHelp(world, p, oid);
    const favorDays = warmth ? Math.max(1, Math.ceil((warmth.until - world.tick) / DAY)) : 0;
    if (r.familiarity < 1 && !r.kin && !warmth && !help) continue;
    relationships.push({
      id: oid,
      name: other.name,
      label: relLabel(r),
      affinity: r.affinity,
      trust: r.trust,
      familiarity: r.familiarity,
      recent: r.history.length ? r.history[r.history.length - 1].text : '',
      avoiding: r.avoidUntil > world.tick,
      household: !!hh && hh.members.includes(oid),
      favorWarmth: [warmth && `a recent kindness, for ${favorDays} more day${favorDays === 1 ? '' : 's'}`,
        help && `gave me ${help.amount} ${help.item} on day ${Math.floor(help.at / DAY) + 1}`].filter(Boolean).join(' · ') || undefined,
    });
  }
  // household first, then by how strongly they feel either way
  relationships.sort((x, y) => Number(y.household) - Number(x.household) || Math.abs(y.affinity) - Math.abs(x.affinity));

  const family: PersonView['family'] = [];
  const nm = (ids: number[]) => ids.map((i) => nameOf(world, i));
  if (p.partnerId) family.push({ label: 'Partner', names: [nameOf(world, p.partnerId)] });
  if (p.parents.length) family.push({ label: 'Parents', names: nm(p.parents) });
  if (p.children.length) {
    const known = p.children.filter(child => knowsChild(p, child));
    if (known.length) family.push({ label: 'Children', names: nm(known) });
    const pending = p.children.filter(child => !knowsChild(p, child));
    if (pending.length) family.push({ label: 'Birth news yet to reach this parent', names: nm(pending) });
  }

  const requests: RequestView[] = [];
  for (const r of personalRequests(world,p)) {
    if (r.from !== p.id && r.to !== p.id) continue;
    if (world.tick - (r.resolved || r.created) > 3000) continue;
    const text =
      r.kind === 'food' ? 'food' : r.kind === 'water' ? 'water' : r.kind === 'info' ? (r.infoKind === 'person' ? `where ${world.byId.get(r.destId ?? 0)?.ent === 'person' ? (world.byId.get(r.destId ?? 0) as Person).name : 'someone'} is` : `where to find ${r.infoKind}`) : r.kind === 'help_build' ? 'help with building' : r.kind === 'trade' ? `${r.offer} for ${r.item}` : r.kind === 'care' ? 'food (care)' : r.kind === 'lodging' ? 'a bed for the night' : r.kind === 'mend' ? `the mending of a worn ${r.toolKind ?? 'tool'}` : r.kind === 'fetch' ? 'company to look for somebody after dark' : r.kind === 'watch' ? 'an eye kept on a child' : r.kind === 'fire' ? 'the fire kept going' : r.kind === 'attend_birth' ? 'somebody beside a woman when her child comes' : `${r.amount} ${r.item ?? r.kind}`;
    // how far a promise has actually got is the promiser's own commitment, not the request: a promise is not a delivery
    const promiser = world.byId.get(r.to);
    const c = (!hasPromiseExpectations(world)||r.to===p.id)&&promiser && promiser.ent === 'person' ? promiser.commitments.find((x) => x.id === r.commitmentId) : undefined;
    const quantified = c && (c.kind === 'deliver' || c.kind === 'haul') && c.item;
    requests.push({
      id: r.id,
      direction: r.from === p.id ? 'asked' : 'asked of me',
      other: nameOf(world, r.from === p.id ? r.to : r.from),
      text,
      status: r.status,
      note: r.note,
      age: agoText(world, r.created),
      purpose: r.purpose ?? '',
      // asked for, agreed to, actually brought: three different numbers, and the row never blurs them
      progress: quantified
        ? `${r.delivered ?? c!.delivered ?? 0} of ${c!.amount} ${c!.item} brought${c!.amount < r.amount ? ` (${r.amount} asked for)` : ''}`
        : r.delivered
          ? `${r.delivered} of ${r.amount}${r.item ? ` ${r.item}` : ''} brought`
          : r.offered !== undefined && r.offered < r.amount
            ? `${r.offered} of ${r.amount}${r.item ? ` ${r.item}` : ''} agreed to`
            : '',
    });
  }
  requests.reverse();

  // what do they know, and how fresh is it?
  const byKind: Record<string, number> = {};
  let seen = 0;
  let hearsay = 0;
  let stale = 0;
  let places = 0;
  for (const k of Object.keys(p.beliefs)) {
    const b = p.beliefs[Number(k)];
    places++;
    byKind[b.kind] = (byKind[b.kind] ?? 0) + 1;
    if (b.src === 'seen') seen++;
    else hearsay++;
    if (world.tick - b.seen > 1800) stale++;
  }
  const told = toldProvenance(world, p);

  const view: PersonView = {
    id: p.id,
    name: p.name,
    sex: p.sex,
    age: Math.floor(age),
    stage,
    household: hh ? hh.name : 'none',
    civic: civicHistory(world, p),
    householdHistory: householdHistory(world, p),
    relationshipHistory: relationshipHistory(world, p),
    decisionHistory: decisionHistory(world, p),
    ...(opts.connectedHistory ? { connectedHistory: connectedHistory(world, p.id) } : {}),
    householdColor: hh ? hh.color : 0,
    home: homeLine(world, p, homeB && homeB.ent === 'building' ? homeB : null),
    health: p.health,
    ...(hasNourishment(world)?{nourishment:{stored:nourishmentOf(world,p),capacity:nourishmentCapacity(world,p)}}:{}),
    illness: describeIllness(world, p),
    // in a rich world the bar shows the mood that counts (needs plus what has happened to them): 70 is the usual, as a level of 0 is
    mood: isRich(world) && p.mood ? Math.max(0, Math.min(100, Math.round(70 + p.mood.level * 0.7))) : moodOf(p),
    thoughts: isRich(world) ? thoughtsOf(world, p) : null,
    pregnant: p.pregnantUntil > 0,
    partner: p.partnerId ? nameOf(world, p.partnerId) : null,
    traits: Object.entries(p.traits).map(([key, value]) => ({ key, value })),
    traitSummary: traitSummary(p.traits),
    goal: describeGoal(world, p),
    injury: describeInjury(world, p),
    lifeEvent: describeLifeEvent(world, p),
    crew: describeCrew(world, p),
    skillExplanation: [backgroundDescription(p),skillExplanation(world)].filter(Boolean).join(' '),
    techniques: describeTechniques(world,p),
    skills: Object.entries(p.skills).map(([key, value]) => ({ key, value })),
    payoffs: describePay(p),
    ...(Object.values(p.payoff??{}).some(e=>e.sources?.length)?{sourceExperience:describeSourceExperience(p)}:{}),
    ...(p.skillExperience?.length?{skillExperience:describeCoaching(p)}:{}),
    ...(p.placeMemories?.length?{personalPlaces:describePlaces(world,p)}:{}),
    ...(Object.values(p.failures).some(f=>f.route)?{routeExperience:describeRouteExperience(world,p)}:{}),
    conversations: opts.connectedHistory===false ? [] : describeTalk(world,p),
    heard: describeHeard(world, p),
    regard: describeRegard(world, p.id),
    trade: [describeTrade(p), describeApprentice(world, p)].filter(Boolean).join('; '),
    customers: describeCustomers(world, p),
    winterPractice: describeWinterPractice(world, p),
    dailyRoutines: describeRoutines(world,p),
    ...(p.taste ? {preferences:describePreferences(world,p)} : {}),
    ...(p.memories ? {emotionalMemories:describeMemories(world,p)} : {}),
    ...(p.looking ? {anticipation:describeAnticipation(world,p)} : {}),
    ...(p.goal?.fulfilment ? {fulfilment:describeFulfilment(world,p)} : {}),
    ...(p.taste?.gatherings || p.memories?.some(m=>m.familiarity) ? {adaptation:describeAdaptation(world,p)} : {}),
    ...(p.taskExperience ? {taskExperience:describeTaskExperience(world,p)} : {}),
    hauling: describeHauling(world, p),
    needs,
    inventory: itemList(p.inv),
    carry: { used: weightOf(p.inv), cap: carryCap(world, p) },
    position: { x: p.x, y: p.y },
    activity: a
      ? {
          label: a.label,
          goal: a.goal,
          phase: a.phase,
          progress: coachingProgress(world,p) ?? lessonProgress(world,p) ?? workshopProgress(world,p) ?? (a.duration > 0 ? Math.min(1, a.progress / a.duration) : 0),
          target: targetText(world, a),
          blocked: a.blocked,
          kind: a.kind,
          moving: a.phase === 'travel',
        }
      : null,
    qa: buildQA(world, p),
    plans: planViews(world, p),
    tools: toolViews(world, p),
    commitments: commitmentViews(world, p),
    interaction: interactionViews(world, p),
    meal: mealViews(world, p),
    concerns: concernViews(world, p),
    grievances: grievanceViews(world, p),
    decision: d
      ? {
          when: agoText(world, d.tick),
          trigger: d.trigger,
          chosen: d.chosen ? d.chosen.label : '—',
          because: d.because,
          alternatives: d.alternatives.map((x) => ({ label: x.label, utility: x.utility, parts: x.parts })),
          blocked: d.blocked.map((x) => ({ label: x.label, reason: x.blocked ?? '' })),
          considered: d.considered,
          knownPlaces: d.knownPlaces,
          seenNow: d.seenNow,
        }
      : null,
    opportunities: opts.opportunities === false ? [] : whileObserving(() => auditOpportunities(world, p)),
    relationships,
    family,
    requests: requests.slice(0, 8),
    memories: p.log
      .slice(-14)
      .reverse()
      .map((l) => ({ when: agoText(world, l.tick), text: l.text, kind: l.kind })),
    knowledge: { places, seen, hearsay, stale, byKind: Object.entries(byKind).map(([kind, n]) => ({ kind: BELIEF_NOUN[kind as keyof typeof BELIEF_NOUN] ?? kind, n })).sort((x, y) => y.n - x.n), told },
    speech: p.speech && p.speech.until > world.tick ? p.speech.text : null,
    status: statusLine(world, p),
    intent: intentView(world, p),
    provenance: provenanceCue(world, p),
    relevantItems: relevantItems(p),
    suspended: suspendedView(world, p),
    knowledgeItems: knowledgeItems(world, p),
    whereabouts: whereaboutsItems(world, p),
    timeline: timeline(world, p),
  };
  return view;
}

// ───────────────────────── other things in the world ─────────────────────────
export interface EntityView {
  connectedHistory?: ConnectedHistoryView;
  kind: string;
  id: number;
  title: string;
  subtitle: string;
  rows: [string, string][];
  bars: { label: string; value: number; max: number; tone?: string }[];
  items: ItemView[];
  notes: string[];
  position: { x: number; y: number };
  /** richer, titled blocks for workplaces, building sites and carts (the flat rows/bars above stay valid for simple viewers) */
  sections?: Section[];
  /** What the thing is for, from the same tables the simulation uses. Empty when it has none. */
  purpose?: string;
}

const SOURCE_PURPOSE: Partial<Record<string, string>> = {
  clay_pit: 'Wet clay lies here. It is dug out with a spade or pick and fired into bricks and water jars. A deposit is finite: it does not grow back.',
  ore_vein: 'Dark rock shot through with metal. Dug out and smelted with charcoal into iron for better tools. A deposit is finite.',
  outcrop: 'A great mass of pale stone. Loose rocks are quick to carry but few; a quarry cuts this far faster. A deposit is finite.',
};
const CART_PURPOSE = 'A two-wheeled handcart. It carries three or four times what a person can, and wears a little with every tile it is pulled loaded.';

function entityPurpose(e: Entity): string {
  if (e.ent === 'building') return BUILD_DEF[e.type].blurb;
  if (e.ent === 'site') {
    const blurb = BUILD_DEF[e.type].blurb;
    return e.upgradeOf ? `Rebuilding a hut in place as a house. ${blurb}` : `Will be: ${blurb.charAt(0).toLowerCase()}${blurb.slice(1)}`;
  }
  if (e.ent === 'source') return SOURCE_PURPOSE[e.type] ?? '';
  if (e.ent === 'cart') return CART_PURPOSE;
  return '';
}

export function describeEntity(world: World, id: number, opts: { connectedHistory?: boolean } = {}): EntityView | null {
  const water=describeWater(world,id);if(water)return water;
  const flood=describeFlood(world,id);if(flood)return flood;
  const e = world.byId.get(id);
  if (!e) return null;
  if (e.ent === 'person') return null;
  const base = { id: e.id, rows: [] as [string, string][], bars: [] as EntityView['bars'], items: [] as ItemView[], notes: [] as string[], purpose: entityPurpose(e), ...(opts.connectedHistory && e.ent === 'building' ? { connectedHistory: connectedHistory(world, e.id) } : {}) };
  switch (e.ent) {
    case 'source': {
      const s: Source = e;
      const rows: [string, string][] = [['Contains', `${s.amount} ${s.item}`]];
      const bars: EntityView['bars'] = [{ label: s.item, value: s.amount, max: s.max, tone: 'food' }];
      const notes: string[] = [];
      if (hasEcology(world) && biological(s)) {
        bars.push({label:'Productive condition',value:conditionAt(world,s.x,s.y),max:1,tone:'food'});
        notes.push(...ecologyNotes(world,s.x,s.y));
      }
      if (s.type === 'tree') {
        if(s.planted)rows.push(['Planted by',`${nameOf(world,s.planted.by)} (${agoText(world,s.planted.at)})`]);
        rows.push(['Growth', s.growth >= 1 ? 'full-grown' : `${Math.round(s.growth * 100)}% grown`]);
        notes.push(s.growth < 0.55 ? 'Too young to harvest.' : 'Chopping all the wood fells the tree; saplings grow slowly from mature trees.');
      } else if (hasEcology(world) && biological(s)) {
        rows.push(['Renewal', 'Growth depends on productive condition, weather and season; current stock is separate.']);
      } else if (s.regrowEvery > 0) {
        rows.push(['Renews', `1 ${s.item} every ${secondsText(s.regrowEvery)}${s.amount < s.max ? ` (next in ${secondsText(Math.max(0, s.regrowEvery - s.regrowTimer))})` : ' (full)'}`]);
      }
      if (DEPOSIT_TYPES.includes(s.type)) notes.push('A finite deposit: whatever is taken out is gone for good.');
      if (s.reserved > 0) rows.push(['Being taken', `${s.reserved} unit${s.reserved > 1 ? 's' : ''} right now`]);
      if (s.lastTaker) rows.push(['Last taken by', `${nameOf(world, s.lastTaker)} (${agoText(world, s.lastTakeTick)})`]);
      return { kind: 'source', ...base, title: describeEntityName(world, e), subtitle: s.type === 'tree' ? 'Timber' : 'Natural resource', rows, bars, notes, position: { x: s.x + 0.5, y: s.y + 0.5 } };
    }
    case 'building': {
      const b = e;
      const hh = world.households.find((h) => h.id === b.hhId);
      const rows: [string, string][] = [['Owner', hh ? `${hh.name} household` : b.hhId === 0 && b.type !== 'storehouse' && b.type !== 'fire' && b.type !== 'well' && !b.ops ? 'nobody (empty)' : 'everyone']];
      const bars: EntityView['bars'] = [];
      if (hasHabitation(world) && (b.type === 'hut' || b.type === 'house')) {
        const people = occupants(world, b);
        rows.push(['Indoors', people.length ? people.map(p => p.name + ': ' + (p.activity?.label ?? 'at home')).join('; ') : 'Nobody inside']);
        rows.push(['Room for', homeCapacity(world, b) + ' household members']);
      }
      if (b.type !== 'fire') bars.push({ label: 'Condition', value: b.condition, max: 100, tone: b.condition < 40 ? 'warn' : 'ok' });
      else {
        bars.push({ label: 'Fuel', value: b.fuel, max: 2400, tone: b.fuel < 300 ? 'warn' : 'ok' });
        rows.push(['State', b.fuel > 0 ? 'burning' : 'out']);
      }
      if (b.store.cap > 0) rows.push(['Storage', `${Math.round(weightOf(b.store.items))}/${b.store.cap} used`]);
      // rules 241 (wolf_skin.ts): the wolf skins hung here
      if(b.wolfSkins)rows.push(['Wolf skins',b.wolfSkins===1?'one hangs here, from a wolf killed with a spear':`${b.wolfSkins} hang here, from wolves killed with spears`]);
      if(b.hearth){
        rows.push(['Indoor hearth',b.hearth.fuel>0?'burning':b.hearth.heat>0?'fuel exhausted; residual heat is cooling':'cold; needs fuel']);
        rows.push(['Room heat',`+${b.hearth.heat.toFixed(1)} degrees for occupants only`]);
        rows.push(['Hearth fuel',`${b.hearth.fuel.toFixed(0)} ticks of paid fuel remaining`]);
      }
      if (b.builtBy && b.builtBy.length && b.built !== undefined) rows.push([b.builtAll ? 'Built by' : 'Finished by', `${b.builtBy.map((id) => nameOf(world, id)).join(', ')} (${agoText(world, b.built)})`]);
      const notes: string[] = [];
      if(b.type==='cellar'){
        rows.push(['Cool storage',b.condition>0?'food spoils at 15% of ordinary storage rate':'ruined; no cooling protection']);
        notes.push(BUILD_DEF.cellar.blurb);
      }
      if(b.type==='well'){
        const body=wellBody(world,b.x+b.w/2,b.y+b.h/2);
        rows.push(['Water',`${b.store.items.water??0}/${WELL_CAP} units`]);
        const ground=world.groundwater?.[b.id];
        if(ground)rows.push(['Refill',b.condition<10?'needs repair':(b.store.items.water??0)>=WELL_CAP?'full; waiting for use':ground.amount<1?'the ground here is drawn dry until it rains':`rising slowly from the ground (${ground.amount} units held; rain refills it)`]);
        else rows.push(['Refill',b.condition<10?'needs repair':(b.store.items.water??0)>=WELL_CAP?'full; waiting for use':!body?'no connected catchment':body.amount<1?'catchment is dry':'drawing slowly from nearby water']);
        notes.push(BUILD_DEF.well.blurb);
      }
      if (isHomeType(b.type)) {
        const dwellers = hh ? membersOf(world, hh).map((m) => m.name) : [];
        if (dwellers.length) rows.push(['Household', dwellers.join(', ')]);
      }
      const sections = b.ops ? describeFacility(world, b) : undefined;
      if((b.store.items.offcuts??0)>0)notes.push('Recoverable timber offcuts occupy real storage. Collectable fuel, not structural wood; workshop ownership and claims still apply. Remaining sawdust and past waste cannot be reclaimed.');
      if (b.ops) {
        const job = b.ops.job;
        if (job) {
          bars.push({ label: 'Batch', value: Math.min(job.progress, job.total), max: job.total, tone: 'ok' });
          if (job.burnTotal > 0) bars.push({ label: 'Fire', value: job.burnTotal - Math.max(0, job.burnLeft), max: job.burnTotal, tone: 'warm' });
        }
        notes.push(BUILD_DEF[b.type].blurb);
      }
      if (b.upgrading) notes.push(world.sites.find(s=>s.id===b.upgrading)?.improvement==='hearth'?'An indoor hearth is being fitted; the home remains occupied.':'Being rebuilt as a house: still lived in while the work goes on.');
      return { kind: 'building', ...base, title: describeEntityName(world, e), subtitle: `Built ${agoText(world, b.builtTick)}`, rows, bars, items: itemList(b.store.items), notes, position: { x: b.x + b.w / 2, y: b.y + b.h / 2 }, sections };
    }
    case 'site': {
      const s = e;
      const rows: [string, string][] = [
        ['For', s.hhId === 0 ? 'public use' : `${householdName(world, s.hhId)} household`],
        ['Started by', nameOf(world, s.creatorId)],
        ['Status', s.status],
      ];
      const bars: EntityView['bars'] = [{ label: 'Building progress', value: s.work, max: s.workTotal, tone: 'ok' }];
      for (const k of Object.keys(s.required) as ItemKind[]) bars.push({ label: `${k} supplied`, value: (s.delivered[k] ?? 0) + (s.used[k] ?? 0), max: s.required[k] ?? 0, tone: 'mat' });
      const workers = [...world.reservations.values()].filter((r) => r.kind === 'slot' && r.target === s.id).map((r) => nameOf(world, r.owner));
      rows.push(['Working now', workers.length ? workers.join(', ') : 'nobody']);
      return { kind: 'site', ...base, title: describeEntityName(world, e), subtitle: `Marked out ${agoText(world, s.createdTick)}`, rows, bars, items: itemList(s.delivered), notes: ['Materials delivered but not yet worked in are shown below.'], position: { x: s.x + s.w / 2, y: s.y + s.h / 2 }, sections: [...describeSiteSections(world, s), ...(world.civicProjects?.filter(q => q.siteId === s.id).map(q => ({ title: 'Township project', notes: projectHistory(world, q) })) ?? [])] };
    }
    case 'plot': {
      const pl: Plot = e;
      const rows: [string, string][] = [['State', pl.state === 'tilling' ? 'being prepared' : pl.state === 'tilled' ? 'ready for seed' : pl.state === 'growing' ? 'growing' : 'ripe'], ['Owner', `${householdName(world, pl.hhId)} household`]];
      const bars: EntityView['bars'] = [];
      if (pl.state === 'tilling') bars.push({ label: 'Preparation', value: pl.progress, max: 1, tone: 'ok' });
      if (pl.state === 'growing') {
        bars.push({ label: 'Growth', value: pl.progress, max: 1, tone: 'ok' });
        bars.push({ label: 'Care (water & weeding)', value: pl.care, max: 1, tone: pl.care < 0.3 ? 'warn' : 'ok' });
      }
      if (hasEcology(world)) {
        bars.push({label:'Productive condition',value:conditionAt(world,pl.x,pl.y),max:1,tone:conditionAt(world,pl.x,pl.y)<0.45?'warn':'ok'});
        if (fieldResting(world,pl)) rows[0]=['State','Resting before another crop'];
        if (pl.fallowUntil !== undefined) rows.push(['Prepared rest', pl.fallowUntil > world.tick ? `About ${((pl.fallowUntil-world.tick)/DAY).toFixed(1)} days remaining; recovery is not guaranteed by then` : 'The prepared rest has elapsed; the current ground condition still affects growth']);
      }
      if (pl.state === 'ripe') rows.push(['Ready to harvest', `${pl.stock} grain, ${pl.seedStock} seed`]);
      return { kind: 'plot', ...base, title: 'Field plot', subtitle: 'Farmland', rows, bars, notes: ecologyNotes(world,pl.x,pl.y), position: { x: pl.x + 0.5, y: pl.y + 0.5 } };
    }
    case 'pile':
      if(e.gear){
        const g=e.gear,t=world.tools.find(t=>t.id===g.toolId),body=g.bodyId?world.byId.get(g.bodyId):undefined;
        const remains=body?.ent==='pile'&&body.carcass?body:undefined;
        const recoverable=!!remains&&hasRecoverableParts(world,remains);
        const caught=g.kind==='trap'?(remains?`Body #${g.bodyId}${recoverable?'':': no recoverable parts'}`:g.bodyId?`Body #${g.bodyId} no longer here`:'No body caught'):`${e.items.fish??0} fish`;
        const decay=g.kind==='trap'?(remains?`${Math.max(0,4800-(world.tick-remains.since))} ticks`:'No body held'):
          g.catchTick===null||!(e.items.fish??0)?'No fish held':`${Math.max(0,1200-(world.tick-g.catchTick))} ticks`;
        return {kind:'pile',...base,title:'Deployed '+g.kind,subtitle:g.state==='armed'?'Waiting for a finite catch':g.state==='broken'?'Broken gear':recoverable?'Body awaiting butchery':g.checked&&!(e.items.fish??0)?'Checked and empty':'Ready to check',
          rows:[['Belongs to',householdById(world,g.hhId)?.name??String(g.hhId)],['Condition',`${100-(t?.wear??100)}%`],(runsRulesVersion(world,131)&&g.state!=='armed'?['Ready to check','Now']:['Check after',`${Math.max(0,g.readyAt-world.tick)} ticks`]),['Catch',caught],['Catch decay',decay]],
          bars:[],items:itemList(e.items),notes:['Placement, checking, resetting and repair require work. This catch is fixed; checking does not try again.'],position:{x:e.x+.5,y:e.y+.5}};
      }
      if(e.carcass){const c=e.carcass;return {kind:'pile',...base,title:c.species[0].toUpperCase()+c.species.slice(1)+' carcass',subtitle:hasRecoverableParts(world,e)?'Finite body; parts need butchery':'No recoverable parts remain',rows:[['Animal origin',String(c.animalId)],['Belongs to',householdById(world,c.hhId)?.name??(c.hhId?`household #${c.hhId}`:'Shared')],['Decay deadline',`${Math.max(0,carcassLifetime(world,c)-(world.tick-e.since))} ticks remaining`],['Current worker',c.claim&&c.claim.until>world.tick?nameOf(world,c.claim.person):'Nobody'],['Paid work',Object.entries(c.work).map(([k,n])=>`${k}: ${n}/120`).join(', ')]],bars:[],items:itemList(c.remaining),notes:[hasRecoverableParts(world,e)?'These parts are still inside the body. Each unit takes 120 work ticks and room in a nearby worker’s pack.':'No usable parts remain in this body.',`Recovered: ${itemsToText(c.recovered)}. Lost: ${itemsToText(c.lost)}.`],position:{x:e.x+.5,y:e.y+.5}};}
      return { kind: 'pile', ...base, title: e.estate?'Belongings after a death':e.mealFood?'Leftover meal food':'Pile of goods', subtitle: e.note || 'Left lying about', rows: [['Lying here since', agoText(world, e.since)],...(e.mealFood?[["Belongs to",householdById(world,e.mealFood.hhId)?.name??`household #${e.mealFood.hhId}`] as [string,string]]:[]),...(e.estate?[["Belongs to",e.estate.hhId===0?'Shared property':householdById(world,e.estate.hhId)?.name??`household #${e.estate.hhId}`] as [string,string]]:[])], bars: [], items: itemList(e.items), notes: ['Perishable food slowly spoils out in the open.',...(e.mealFood?['Food remains at the gathering place. A household member must reach it and spend time collecting it, with room in their pack.']:[]),...(e.estate?['These goods remain here. Collection takes time and pack space; borrowed equipment remains with its existing owner. Knowing about a death does not reveal these belongings to distant people.']:[])], position: { x: e.x + 0.5, y: e.y + 0.5 } };
    case 'grave': {
      if(!hasFinalAccounts(world))return { kind:'grave',...base,title:`Grave of ${e.name}`,subtitle:`Died ${agoText(world,e.died)}, aged ${e.age}`,rows:[],bars:[],notes:[],position:{x:e.x+.5,y:e.y+.5}};
      const death=e.death?deceasedById(world,e.death.id):undefined,last=death?.last;
      const rows:[string,string][]=[];
      if(death)rows.push(['Recorded cause',death.cause]);
      if(last){rows.push(['Carried at death',Object.entries(last.pack).filter(([,n])=>(n??0)>0).map(([k,n])=>`${n} ${k}`).join(', ')||'nothing'],['At the end',last.doing],['Purpose then',last.why||'Not recorded']);if(last.attempt)rows.push(['Last attempt',last.attempt]);if(last.water)rows.push(['Remembered water',`${last.water.distance.toFixed(1)} tiles away at (${Math.floor(last.water.x)}, ${Math.floor(last.water.y)}), last observed at tick ${last.water.seen}; availability then was not verified`]);}
      return { kind: 'grave', ...base, title: `Grave of ${e.name}`, subtitle: `Died ${agoText(world, e.died)}, aged ${e.age}`, rows, bars:last?(Object.keys(last.needs) as NeedKey[]).map(k=>({label:`${NEED_LABEL[k]} at death`,value:last.needs[k],max:100})):[], notes:last?['Recorded before death cleanup; carried goods shown here are historical, not goods at the grave.',...last.blocked.map(s=>'Could not: '+s),...last.memories]:['No detailed final account retained for this person.'], position: { x: e.x + 0.5, y: e.y + 0.5 } };
    }
    case 'animal':
      if(e.sheep && farmEnabled(world)){
        const s=e.sheep, species=speciesOf(e), profile=FARM_SPECIES[species], home=homeForAnimal(world,e);
        const rows:[string,string][]=[
          ['Sex',s.sex==='f'?'Female':'Male'],['Age',s.growth>=profile.mature?'Adult':'Young'],
          ['Household',s.hhId?householdById(world,s.hhId)?.name??String(s.hhId):'Unowned'],
          ['Housing',home?BUILD_DEF[home.type].label:s.tether?'Tether':'Free-ranging'],
          ['Parents',s.parents.length?s.parents.join(' and '):'Founder'],
          ['Feed',s.food.toFixed(1)+' / 44'],['Water',s.water.toFixed(2)+' / 2'],
          ['Breeding',s.pregnancy?Math.floor(100*s.pregnancy.work/profile.gestation)+'% through '+(species==='chicken'?'incubation':'gestation'):'No young on the way']];
        if(species==='sheep')rows.push(['Fleeces ready',String(s.wool)]);
        if(s.sex==='f'&&(species==='chicken'||s.lactatingUntil))rows.push([species==='chicken'?'Egg':'Milk',(s.produceWork??0)>=2400?'Ready to collect':'None ready']);
        return {kind:'animal',...base,title:species[0].toUpperCase()+species.slice(1),subtitle:'Livestock',rows,bars:[{label:'Health',value:e.health,max:100}],notes:[],position:{x:e.x,y:e.y}};
      }
      if(e.sheep){const s=e.sheep;return {kind:'animal',...base,title:s.growth>=19200?'Sheep':'Lamb',subtitle:s.hhId?'Kept animal':'Unowned grazing animal',rows:[['Origin',s.origin==='founder'?'Founding wild flock':`Born to #${s.parents.join(' and #')}`],['Belongs to',s.hhId?householdById(world,s.hhId)?.name??`household #${s.hhId}`:'Nobody'],['Containment',s.tether?`Tethered at (${s.tether.x.toFixed(1)}, ${s.tether.y.toFixed(1)}); ${Math.round(s.tether.condition)}% condition`:'Untethered'],['Stored nourishment',`${s.food.toFixed(1)} / 44; ${world.weather.temp<0?33:22} used per day`],['Water',`${s.water.toFixed(2)} / 2; 1 used per day`],['Wool',`${s.wool} ready; ${Math.floor(s.woolWork/48)}% toward next fleece`],['Maturity',`${Math.floor(s.growth/192)}%`],['Breeding',s.pregnancy?`${Math.floor(s.pregnancy.work/96)}% fed gestation`:'Not pregnant']],bars:[{label:'Health',value:e.health,max:100,tone:e.health<40?'warn':'ok'}],notes:['Feeding, watering, capture, shearing and slaughter require a nearby keeper and paid work.','Grazing and drinking remove real local resources. Hungry, thirsty sheep deteriorate. Newborns need their own paid containment.'],position:{x:e.x,y:e.y}};}
      return {
        kind: 'animal',
        ...base,
        title: e.type === 'deer' ? 'Deer' : 'Wolf',
        subtitle: 'Wild animal',
        rows: [['Behaviour', e.type === 'deer' ? (e.state === 'retreat' ? 'bolting' : 'grazing') : e.state === 'roam' ? 'prowling its territory' : e.state === 'stalk' ? 'stalking someone' : e.state === 'retreat' ? 'slinking away' : 'attacking']],
        bars: [],
        notes: [e.type === 'deer' ? 'Deer bolt from anyone who comes close; a hunting party brings one down more surely than one hunter.' : 'Wolves avoid fires, huts and groups of people.'],
        position: { x: e.x, y: e.y },
      };
    case 'cart':
      return { kind: 'cart', ...base, title: 'Handcart', subtitle: e.puller ? `Being pulled by ${nameOf(world, e.puller)}` : 'Parked', rows: [['Wear', `${Math.round(e.wear)}%`]], bars: [], items: itemList(e.load), notes: [], position: { x: e.x, y: e.y }, sections: describeCartSections(world, e) };
  }
}

// ───────────────────────── whole-world summary ─────────────────────────
export interface WorldSummary {
  day: number;
  clock: string;
  phase: string;
  weather: string;
  temp: number;
  population: number;
  children: number;
  elders: number;
  households: number;
  homes: number;
  buildings: number;
  sites: number;
  plots: number;
  foodHeld: number;
  births: number;
  lifetimeBirths: boolean;
  deaths: number;
  tick: number;
}

export function summarizeWorld(world: World): WorldSummary {
  let children = 0;
  let elders = 0;
  let food = 0;
  for (const p of world.persons) {
    const s = stageOf(world, p);
    if (s === 'child') children++;
    if (s === 'elder') elders++;
    food += foodUnits(p.inv);
  }
  for (const b of world.buildings) food += foodUnits(b.store.items);
  return {
    day: dayNumber(world.tick),
    clock: clockText(world.tick),
    phase: phaseName(dayFraction(world.tick)),
    weather: weatherLabel(world.weather),
    temp: Math.round(world.weather.temp),
    population: world.persons.length,
    children,
    elders,
    households: world.households.length,
    homes: world.buildings.filter((b) => isHomeType(b.type)).length,
    buildings: world.buildings.length,
    sites: world.sites.length,
    plots: world.plots.length,
    foodHeld: food,
    births: world.birthCount ?? world.events.filter((e) => e.kind === 'life' && /was born/.test(e.text)).length,
    lifetimeBirths: world.birthCount !== undefined,
    deaths: world.deceased.length,
    tick: world.tick,
  };
}
