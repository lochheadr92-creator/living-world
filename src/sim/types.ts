import type { Township, CivicProject } from './townships';
import type { ProjectGraph } from './project_graph';
import type { RNG } from './rng';

// ───────────────────────────── terrain ─────────────────────────────
export const T = { DEEP: 0, SHALLOW: 1, SAND: 2, GRASS: 3, FOREST: 4, STONY: 5 } as const;
export type TerrainType = (typeof T)[keyof typeof T];

// ───────────────────────────── items ─────────────────────────────
export type FoodKind = 'berries' | 'fruit' | 'fish' | 'grain' | 'bread' | 'meat' | 'dried_fish' | 'smoked_fish' | 'dried_meat' | 'smoked_meat' | 'rendered_fat' | 'milk' | 'cheese' | 'egg' | 'pork' | 'bacon';
/** Durable equipment. Each one is a `Tool` instance (identity, wear, owner); its presence is mirrored as a count in the holder's Items. */
export type ToolKind = 'axe' | 'pick' | 'hoe' | 'basket' | 'hammer' | 'saw' | 'jar' | 'spear' | 'garment' | 'blanket' | 'bedding' | 'net' | 'trap' | 'rod' | 'toy' | 'gloves' | 'shoes';
/** Raw materials and the things made from them. */
export type MaterialKind = 'wood' | 'stone' | 'clay' | 'ore' | 'planks' | 'handles' | 'bricks' | 'charcoal' | 'iron' | 'flour' | 'fibre' | 'hide' | 'fat' | 'wool' | 'hay' | 'stock_feed' | 'leather';
export type ItemKind = FoodKind | ToolKind | MaterialKind | 'seeds' | 'water' | 'offcuts' | 'cutting' | 'beer';
export type Items = Partial<Record<ItemKind, number>>;

export interface Store {
  items: Items;
  /** capacity in weight units */
  cap: number;
}

// ───────────────────────────── people ─────────────────────────────
export type NeedKey = 'hunger' | 'thirst' | 'energy' | 'warmth' | 'safety' | 'social';
export interface Needs {
  hunger: number;
  thirst: number;
  energy: number;
  warmth: number;
  safety: number;
  social: number;
}
export interface Traits {
  generosity: number;
  sociability: number;
  caution: number;
  diligence: number;
  curiosity: number;
}
export type TraitKey = keyof Traits;
export type SkillKey = 'forage' | 'fish' | 'wood' | 'stone' | 'build' | 'farm' | 'craft' | 'carpentry' | 'kiln' | 'smith' | 'bake';
export type Skills = Record<SkillKey, number>;
export type Stage = 'child' | 'youth' | 'adult' | 'elder';

export interface Look {
  skin: number;
  hair: number;
  hairStyle: number;
  shirt: number;
  pants: number;
  hat: number;
  /** body width multiplier ~0.9..1.1 */
  build: number;
  /** adult height multiplier ~0.93..1.08 */
  height: number;
}

export type BeliefKind =
  | 'flood'
  | 'berry_bush'
  | 'fruit_tree'
  | 'tree'
  | 'rock'
  | 'fish_spot'
  | 'hay_meadow' | 'wild_grain'
  | 'water'
  | 'building'
  | 'site'
  | 'plot'
  | 'pile'
  | 'grave'
  | 'cart'
  | 'clay_pit'
  | 'ore_vein'
  | 'outcrop'
  | 'danger'
  | 'prey'
  | 'livestock';

/** What a person believes about one place/thing. Always a snapshot with a timestamp and an origin. */
export interface Belief {
  /** Seeds present when this ripe plot was observed, if known. */
  cropSeeds?: number;
  sheep?: import('./livestock').SheepMemory;
  /** Usable new textile goods personally checked at this belief's seen date. */
  textileStock?:{observer:number;items:Items};
  /** Household-deployable equipment personally checked at this observation. */
  gearStock?:{observer:number;items:Items};
  id: number;
  kind: BeliefKind;
  x: number;
  y: number;
  /** believed stock for sources */
  amount: number;
  max: number;
  /** tick of the observation this snapshot came from (may be old: memories go stale) */
  seen: number;
  /** 'seen' = personally observed, 'told' = learned from conversation */
  src: 'seen' | 'told';
  from: number;
  /** tick at which the person learned it (differs from `seen` for hearsay) */
  learned: number;
  // extras (kind-specific)
  btype?: string;
  hh?: number;
  /** Observed work is a hearth fitting, which only this household can install. */
  hearthSite?: true;
  cond?: number;
  /** Coarse productive condition at the existing observation timestamp. */
  ecology?: import('./ecology').EcologicalSign;
  waterSupply?: import('./hydrology').WaterSign;
  fallowUntil?: number;
  items?: Items;
  /** Contents-specific precision, date and provenance; the item proxy itself retains its historical meaning. */
  stockObservation?: import('./stock_observation').StockMemory;
  need?: Items;
  /** rules 375 (review_fixes.ts): on a site, when it had last been worked as of this sighting */
  worked?: number;
  state?: string;
  /** Dated observation of parts still inside a carcass, not withdrawable goods. */
  gear?:Pick<GearState,'kind'|'toolId'|'hhId'|'readyAt'|'state'|'checked'|'bodyId'> & {wear:number;catch:number};
  carcassLivestock?: FarmSpecies;
  carcassParts?:Partial<Record<CarcassPart,number>>;
  progress?: number;
  fuel?: number;
  /** Visible fitting, with thermal state only when actually observed indoors. */
  hearth?: {fuel:number|null;heat:number|null;seen:number};
  /** what a facility looked like when last seen: running recipe, progress, stock waiting for pickup */
  ops?: FacilitySnapshot;
  /** equipment on a rack / in a store when last seen */
  tools?: ToolKind[];
  /** who first saw it (hearsay passes this along unchanged), and how many mouths it has passed through */
  origin?: number;
  hops?: number;
}

/** A person's snapshot of a workplace (always a snapshot with the belief's own timestamp). */
export interface FacilitySnapshot {
  job: string | null;
  progress: number;
  burn: number;
  output: Items;
  inputs: Items;
  blocked: string;
  deposit: number;
  /** what the running batch will yield, and when its fire burns down */
  yields: Items;
  readyAt: number;
  /** who ordered it */
  client: number;
  /** granary: when the bins were last tended */
  tended: number;
  /** rules 257 (bench_access.ts): the earmarks that were live at the sight, so the planner counts only the stock the person may take */
  held?: import('./bench_access').HeldEarmark[];
  /** Builders' shares as seen with the workshop. */
  seenBuilders?: Record<number, number>;
}

export interface Relation {
  /** rules 296 (chore_handover.ts): this person asked the other to take over keeping the animals and was refused: when, and why; the other is not asked again for seven days */
  choreAsk?: import('./chore_handover').ChoreAskMemory;
  lateTool?: { at: number; kind: ToolKind };
  /** rules 294 (mending.ts): this person's own last dealing with the other as a mender: a mend that held, one that did not, a tool brought back untouched, or a refusal and its reason */
  mend?: import('./mending').MendMemory;
  /** rules 313 (make_up.ts): this person failed a mend for the other and has not yet brought a portion for it; absent after it is settled, and never written for a refusal */
  failedMend?: { at: number };
  /** rules 314 (social_gravity.ts): a recent help between this pair, kept a few days and then dropped; absent until one is noted */
  favorWarmth?: { until: number; strength: number };
  receivedHelp?: import('./return_help').ReceivedHelp;
  /** rules 295 (mending.ts): the last time this person saw the other, of another household, at craft, carpentry, smith or kiln work, and which; kept 20 days */
  craftSeen?: import('./mending').CraftSeen;
  /** rules 260 (courting.ts): how many walks out this pair has made, and when the last was; on both sides, absent until the first */
  courted?: { n: number; last: number };
  /** rules 260 (courting.ts): how many times running this person's ask to walk out has been refused by the other (1 to 3); absent after a yes */
  courtRefused?: number;
  childhood?: import('./childhood').ChildhoodExperience[];
  company?: import('./companionship').CompanyExperience;
  deathKnown?: { learned: number; source: 'witness' | 'told' | 'grave'; via: number };
  birth?: import('./family_news').BirthKnowledge;
  affinity: number;
  trust: number;
  familiarity: number;
  lastMet: number;
  kin: '' | 'parent' | 'child' | 'partner' | 'sibling';
  /** tick until which they steer clear of each other after a quarrel */
  avoidUntil: number;
  /** favours: >0 they owe me, <0 I owe them */
  debt: number;
  history: { tick: number; text: string; /** rules 182 (causal_events.ts): the event this note is about, when one was recorded */ eventId?: number }[];
  /** Latest personally sourced attendance experience; no ability or bad-faith inference. */
  meeting?: import('./meeting_knowledge').MeetingExperience;
  workHeard?: import('./continuity_knowledge').HeardUndertaking[];
  workTold?: import('./continuity_knowledge').ToldUndertaking[];
  handovers?: import('./handover_state').WorkHandover[];
  /** rules 107 (checked_accounts.ts): this person's own checks of the other's first-hand accounts of places */
  accounts?: import('./checked_accounts').CheckedAccounts;
  /** the live grievance this person holds against the other, if any (set by an actual incident, closed by amends or time) */
  grievance: Grievance | null;
  /** last time a grievance between these two was closed (stops a settled quarrel from starting the same apology loop again) */
  settledAt: number;
}

export type GrievanceCause = 'competition' | 'scarcity' | 'refusal' | 'broken_promise' | 'harm';
export interface Grievance {
  cause: GrievanceCause;
  detail: string;
  since: number;
  /** 0..100, falls with time, apologies, gifts and working together */
  weight: number;
  apologies: number;
  lastAmends: number;
  /** rules 182 (causal_events.ts): the event that caused it, when the incident recorded one; the id can outlive the event in the feed */
  eventId?: number;
}

export interface Failure {
  tick: number;
  reason: string;
  count: number;
  route?:import('./route_learning').RouteExperience;
  resolved?:true;
}

export interface LogEntry {
  tick: number;
  text: string;
  kind: 'work' | 'social' | 'need' | 'danger' | 'life' | 'info';
}

export interface SeenEntity {
  id: number;
  ent: 'person' | 'animal';
  x: number;
  y: number;
  hungry: boolean;
  thirsty: boolean;
  tired: boolean;
  cold: boolean;
  hurt: boolean;
  /** Rules 166 (visible_need.ts): visibly starving (hunger under 20) or parched (thirst under 20), beyond hungry and thirsty. Rich worlds at 166 or later only, absent when not set. */
  starving?: boolean;
  parched?: boolean;
  /** Rules 165 (fever_sign.ts): visibly feverish, the point the cautious keep their distance from. Rich worlds at 165 or later only, and absent when not set. */
  feverish?: boolean;
  child: boolean;
  carrying: ItemKind[];
  /**
   * The kinds they are visibly carrying more than one of - an armful, not their last stick. Rich worlds only (absent otherwise, so
   * an authored world's sight is exactly what it always was). It is the one thing a watcher can tell about somebody's pack beyond
   * what is in it, and what tells apart "they have some" from "they have some to spare" when deciding whether to ask.
   */
  plenty?: ItemKind[];
  /**
   * What kind of work they are visibly at, as a watcher would name it: chopping at a tree is wood, standing at the kiln is the
   * kiln, hoeing a field is farming (trade.ts visibleWork). Rich worlds only, and absent for anyone who is not working. It is
   * `act` said in the terms a trade is in, and it is what lets somebody see which trades the people around them already have.
   */
  work?: SkillKey;
  asleep: boolean;
  /** what they are visibly doing */
  act: ActivityKind | '';
  busyTalking: boolean;
  /** rules 260 (courting.ts): visibly out walking with somebody; present only while a walk out is under way, and only with the part on */
  walkingOut?: boolean;
  /** rules 261 (birth_help.ts): visibly lying in by her home, waiting for her child; present only while she does, and only with the part on */
  lyingIn?: boolean;
  /** rules 261 (vigil.ts): visibly sitting up beside somebody who is ill or hurt; present only while they do, and only with the part on */
  sittingUp?: boolean;
  /** rules 263 (grief_sit.ts, settle_child.ts): visibly sitting beside somebody who has lost one of theirs, or beside a small child at bedtime; present only while they do, and only with the part on */
  sittingWith?: boolean;
  /** rules 264 (fetch_home.ts): visibly out after dark fetching somebody home, and has found them and called them; present only while they are, and only with the part on */
  fetching?: boolean;
}

export type ActivityKind =
  | 'pay_respects'
  | 'tree_work'
  | 'relocate'
  | 'exchange_journey'
  | 'attend'
  | 'hunt'
  | 'butcher'
  | 'hang_skin'
  | 'animal_work'
  | 'gear_work'
  | 'alone'
  | 'wander'
  | 'eat'
  | 'eat_store'
  | 'drink'
  | 'fetch_water'
  | 'gather'
  | 'deposit'
  | 'withdraw'
  | 'sleep'
  | 'rest'
  | 'warm'
  | 'build'
  | 'haul'
  | 'repair'
  | 'craft'
  | 'till'
  | 'plant'
  | 'tend'
  | 'harvest'
  | 'socialize'
  | 'converse'
  | 'give'
  | 'care'
  | 'flee'
  | 'defend'
  | 'explore'
  | 'plan_site'
  | 'fuel_fire'
  | 'argue'
  | 'fulfill'
  | 'search'
  | 'claim_home'
  | 'leave_home'
  | 'operate'
  | 'tool_work'
  | 'cart_haul'
  | 'attend_meal'
  | 'host_meal'
  | 'visit'
  | 'return_tool';

export type PoseKind =
  | 'stand'
  | 'walk'
  | 'run'
  | 'pick'
  | 'chop'
  | 'mine'
  | 'fish'
  | 'drink'
  | 'eat'
  | 'sleep'
  | 'sit'
  | 'build'
  | 'till'
  | 'plant'
  | 'tend'
  | 'harvest'
  | 'craft'
  | 'talk'
  | 'give'
  | 'argue'
  | 'store'
  | 'saw'
  | 'hammer'
  | 'forge'
  | 'bake'
  | 'dig'
  | 'pull'
  | 'fear';

export interface Activity {
  id: number;
  kind: ActivityKind;
  label: string;
  goal: string;
  need: NeedKey | null;
  phase: 'travel' | 'work';
  targetId: number;
  targetType: string;
  /** target position in world coords (center of tile for objects, live for people) */
  tx: number;
  ty: number;
  spotX: number;
  spotY: number;
  item: ItemKind | null;
  amount: number;
  start: number;
  minCommit: number;
  expire: number;
  progress: number;
  pprogress: number;
  duration: number;
  cycle: number;
  path: number[];
  pi: number;
  pathTries: number;
  stuck: number;
  lastX: number;
  lastY: number;
  claims: number[];
  utility: number;
  blocked: string;
  data: Record<string, any>;
}

export type CommitmentStatus = 'active' | 'done' | 'broken' | 'cancelled' | 'expired' | 'interrupted' | 'moot' | 'failed';
/** A private plan: a goal this person adopted, the step they are on, and what became of it. */
export interface Intention {
  id: number;
  /** the family of plan; each kind knows how to find its next step and when it is finished */
  kind: 'night' | 'tool' | 'repair' | 'stock' | 'shelter' | 'batch' | 'journey';
  /** what they mean to bring about, in their own terms */
  goal: string;
  since: number;
  /** after this tick the plan no longer matters and is dropped on its own */
  until: number;
  status: 'active' | 'done' | 'dropped';
  /** the step being worked on now, in plain words. Display only: nothing decides anything by reading this. */
  step: string;
  /** what the step actually is. This, not the wording of `step`, is the contract the decision code matches on. */
  stepKind: 'drink' | 'eat' | 'goto' | 'stay' | 'get' | 'make' | 'mend' | 'forage' | 'store' | 'deliver' | 'none';
  /** for a 'get' step, the material being fetched */
  stepItem: ItemKind | null;
  /** the place the step is about (a shelter's id), or 0 when it is about no particular place */
  stepTarget: number;
  /** the option key that would serve the step, when one is on offer */
  stepKey: string | null;
  /** the thing this plan is about: the shelter to use, the home to mend (0: nothing in particular) */
  aboutId: number;
  /** materials this plan has spoken for. They are not spare while it lasts, and become spare again the moment it ends. */
  wants: Partial<Items>;
  /** for a tool plan, which tool */
  makes: string;
  /** rules 53 (succession.ts): whose unfinished undertaking this plan continues, and how far they had got */
  succeeding?: { from: number; name: string; worked: number };
  /** Rules 94: an explicitly accepted living-worker undertaking, not death succession. */
  handoverId?: number;
  /** ticks actually spent sheltering for this plan, credited by the activity itself as it ends or is set aside */
  sheltered: number;
  /** Last physical night-shelter accounting tick (rules 119). */
  shelterChecked?: number;
  /**
   * What this person's own hands put into the thing, credited where the work really happens: condition put back for a repair
   * (act_build.ts), 1 for each tool they themselves crafted (the craft handler). 0 therefore means "not by them", which is how a
   * borrowed tool or a roof a neighbour mended is told apart from one they made or mended.
   */
  worked: number;
  /** why there is no feasible step right now ('' when there is one) */
  blocked: string;
  /** why it was suspended, revised, finished or given up */
  reason: string;
  /** ticks this plan was set aside for something more pressing */
  setAside: number;
  /** the tick it finished or was given up (0 while it stands). It is what keeps someone from taking the same thing up again at once. */
  ended: number;
  /**
   * For a food reserve (`stock`, rules version 2): how many units of food the home store should come to hold, and which of
   * the two cues set the plan going. Both are absent on every other kind of plan and in every world below version 2, so a
   * save from an earlier version reads back exactly as it was written. The cue is kept because a measurement must be able to
   * say whether a preparation was a response to something seen or an anticipation of the season; see src/sim/provision.ts.
   */
  reserve?: number;
  cue?: 'season' | 'hardship';
  /** For a batch plan (`batch`, rules version 50): the recipe it runs and the site its output is for (0 for none). Absent on every other kind and below 50. */
  recipe?: string;
  forSite?: number;
  /** Rules 69: declarative, personally derived prerequisites for this production intention. */
  project?: ProjectGraph;
  /** Rules 72: preparation and retained purpose for a personally known work trip. */
  journey?: import('./journey_state').Journey;
}

/** nobody juggles more than this many private plans at once */
export const MAX_INTENTIONS = 2;

export interface Commitment {
  id: number;
  requestId: number;
  kind: 'deliver' | 'help_build' | 'tell' | 'return_tool' | 'haul' | 'work';
  to: number;
  item: ItemKind | null;
  /** quantity promised */
  amount: number;
  siteId: number;
  made: number;
  deadline: number;
  status: CommitmentStatus;
  /** work ticks / deliveries actually contributed (keeps a help promise honest even if the job is not finished) */
  contrib?: number;
  /** where it is to be delivered (a site, a building, or a person; x/y give the place) */
  destKind?: 'site' | 'building' | 'person' | 'spot';
  destId?: number;
  /** units already handed over */
  delivered?: number;
  /** why it ended the way it did (shown in the inspector) */
  reason?: string;
  /** tool commitments */
  toolId?: number;
  /** when the helper last had to put it aside for their own survival */
  setAside?: number;
  /** ticks of sleep and survival chores that count as extra time before the deadline */
  grace?: number;
  /** the last thing that stopped them (no stock, no known source, site waiting for something else) and when */
  blocked?: string;
  blockedAt?: number;
  attempt?: import('./promise_outcomes').PromiseAttempt;
  targetEvidence?: import('./promise_targets').PromiseTargetEvidence;
  delay?: import('./promise_delays').PromiseDelay;
  /** for a promise to work: the milestone that settles it */
  milestone?: string;
}

export interface Errand {
  kind: 'site' | 'stock' | 'fire' | 'request';
  targetId: number;
  item: ItemKind | null;
  amount: number;
  expires: number;
  note: string;
}

export interface OptionSummary {
  kind: string;
  label: string;
  utility: number;
  parts: [string, number][];
  blocked?: string;
}

export interface DecisionRecord {
  tick: number;
  trigger: string;
  chosen: OptionSummary | null;
  alternatives: OptionSummary[];
  blocked: OptionSummary[];
  considered: number;
  knownPlaces: number;
  seenNow: number;
  because: string;
}

export interface ResultRecord {
  tick: number;
  label: string;
  outcome: 'success' | 'failed' | 'interrupted' | 'partial';
  detail: string;
}

/** one kind of gathering as it has paid one person: `r` 1 = as planned, below worse, above better; `n` outcomes behind it */
export interface Payoff {
  n: number;
  r: number;
  sources?:import('./source_learning').SourceExperience[];
}

/** what a person hopes for (life.ts; rich worlds only): the hope, since when, how far along (read from the world), when reached (0: not yet) */
export type GoalKind = 'home' | 'family' | 'trade' | 'stocked' | 'respected';
export interface Goal {
  /** Rules 330. One appraisal credit, retained as the hope changes. */
  fulfilment?: import('./rules_330').Fulfilment;
  /** An elder reconsidered an unmet family hope after actually experiencing continuing company. */
  companyHope?: {since:number;from:number};
  /** Earlier fulfilled hopes; at most one per kind, added only by rules 38 onward. */
  previous?: { kind: GoalKind; done: number }[];
  kind: GoalKind;
  since: number;
  progress: number;
  done: number;
}
/** an injury (life.ts; rich worlds only): what, since when, healed by when, how it happened */
export type InjuryKind = 'sprain' | 'cut' | 'broken';
export interface Injury {
  kind: InjuryKind;
  since: number;
  until: number;
  how: string;
}

/** an informal crew (crews.ts; rich worlds only): a few people who like each other and count as a group */
export interface Crew {
  id: number;
  name: string;
  members: number[];
  since: number;
  /** when the group last formed or grew */
  together: number;
}

/** a tradition (traditions.ts; rich worlds only): a gathering the community holds each year on a day, since a holding that many came to */
export interface Tradition {
  id: number;
  kind: 'harvest' | 'remembrance' | 'midwinter' | 'supper' | 'frost';
  name: string;
  since: number;
  dayOfYear: number;
  /** the day (tick / DAY) it was last called, how many times it has been held, how many times running nobody came */
  lastHeld: number;
  held: number;
  skipped: number;
  /** the dead remembered, for a remembrance (0 otherwise) */
  about: number;
  status: 'kept' | 'lapsed';
}

/** a change in life that colours things for a while (lifechanges.ts; rich worlds only): what, about whom, since when, until when */
export interface LifeEvent {
  kind: 'bereaved' | 'new_parent' | 'moved' | 'took_in';
  about: number;
  since: number;
  until: number;
  /** rules 263 (grief_sit.ts): for a bereaved person, whom they lost when it was not a partner (the partner is the absence of this); set only with the part on */
  of?: 'parent' | 'child' | 'sibling';
}

/** an apprenticeship (apprentice.ts; rich worlds only): whose, in what skill, since when, and when they last practised it */
export interface Apprenticeship {
  master: number;
  key: SkillKey;
  since: number;
  practised: number;
}

/** a fever (illness.ts; rich worlds only): when it began, how bad it is now, rest credited against the course it must run, and how it came */
export interface Illness {
  since: number;
  severity: number;
  rested: number;
  course: number;
  how: string;
}

/** a story one person holds about another (reputation.ts; rich worlds only): what, about whom, who told it, who saw it, how old */
export type RumourKind = 'generous' | 'brave' | 'reliable' | 'quarrelsome' | 'unreliable' | 'thief' | 'news';
export interface DeathNotice { id: number; name: string; hhId: number; tick: number }
export interface Rumour {
  death?: DeathNotice;
  birth?: import('./family_news').BirthNotice;
  /** This observer already changed their relation for the event; do not count it again as reputation. */
  relationshipApplied?: boolean;
  about: number;
  kind: RumourKind;
  /** when it happened */
  tick: number;
  /** who told me (0: I saw it myself) */
  from: number;
  /** who saw it first */
  origin: number;
  /** how many mouths it has passed through */
  hops: number;
  /** how far it is believed, 0..1: hearsay from someone little trusted counts for less */
  weight: number;
  /** the story, in words that fit after "told me" */
  text: string;
  /** rules 360 (found_missing.ts): the building food was seen taken from, on a story of a taking */
  store?: number;
  /** rules 375 (review_fixes.ts): on a quarrel, the other person in it */
  with?: number;
}

/** a gathering at a place and a time (occasions.ts; rich worlds only) */
export type OccasionKind = 'funeral' | 'wedding' | 'feast' | 'harvest' | 'market' | 'supper' | 'frost' | 'craft';
export interface Occasion {
  id: number;
  kind: OccasionKind;
  placeId: number;
  placeName: string;
  x: number;
  y: number;
  called: number;
  /** when it opens, and when it is over */
  at: number;
  until: number;
  /** who it is for (the dead, the couple, the newborn and mother); nobody for a harvest or a market */
  about: number[];
  attended: number[];
  /** rules 261 (naming.ts): the newborns whose naming this feast is (at most 4); absent unless a birth called it with the part on */
  naming?: number[];
  /** rules 261 (naming.ts): which of them have been named aloud, before those who were there when it opened */
  named?: number[];
  /** rules 262 (dance.ts): who has begun to dance here (at most 8), how many of them have danced long enough to count (24 ticks), and whether the one line has been written; absent until somebody has begun */
  dance?: { by: number[]; steady?: number; line?: true };
  /** rules 263 (coming_of_age.ts): the young people turning sixteen whose coming of age this feast is (at most 4); absent unless somebody's turning sixteen called or joined it with the part on */
  comingOfAge?: number[];
  status: 'called' | 'gathering' | 'done';
  end: string;
}

export interface Speech {
  text: string;
  until: number;
  kind: 'say' | 'ask' | 'warn' | 'angry' | 'happy' | 'think';
}

/**
 * The one kind of work a person has settled on as theirs (trade.ts; rich worlds only, null in any other). It is one of the
 * existing skills, chosen by comparative advantage from their own skills and what they have seen other people doing, and it
 * tilts the matching work options by a bounded amount. It is not a job: nobody is assigned one and nobody is held to one.
 */
export interface Trade {
  key: SkillKey;
  /** the tick they took it up */
  since: number;
  /** why, in their own terms, at the moment they chose it */
  why: string;
}

export interface Person {
  discussions?: import('./conversation_memory').Discussion[];
  tales?: import('./oral_history').Tale[];
  exchanges?: import('./conversation_memory').Exchange[];
  /** rules 324 (gathering_knowledge.ts): the gatherings this person knows are on, at most four, each with how they came to know */
  knownGatherings?: import('./gathering_knowledge').KnownGathering[];
  gatheringAdvice?: import('./gathering_advice').GatheringAdvice;
  /** rules 360 (found_missing.ts): food this person found gone from their own store and has not accounted for; the last such matter closed; and their own memory of food they moved out of a household's building */
  missing?: import('./found_missing').MissingFood;
  missingPast?: import('./found_missing').MissingPast;
  homeUse?: import('./found_missing').HomeUse[];
  lodging?: { home: number; household: number; host: number; until: number; slept?: true };
  foodLoan?: { lender: number; at: number };
  kindness?: import('./kindness').Kindness;
  /** rules 298 (culling.ts) part common: portions of fresh meat in the pack recovered from a culled body of the household's, and when the last was cut; lapses with the meat or after a day */
  culled?: { n: number; at: number };
  /** rules 262 (reunion.ts): somebody they have just seen first-hand after more than a day and a half apart: who, how long (ticks, by their own last first-hand sighting) and when they saw them; kept 150 ticks, cleared when they set out or it lapses */
  reunion?: { with: number; gap: number; at: number };
  /** rules 261 (birth_help.ts): the tick she began to lie in beside her home before her child; cleared at the birth */
  lyingIn?: number;
  /** rules 261 (birth_help.ts): how many births this person has been beside as a helper (1 to 99) */
  attended?: number;
  /** rules 261 (birth_help.ts): the tick somebody was first asked to be with her at this birth, by her or a housemate; cleared at the birth */
  birthAsked?: number;
  /** rules 261 (naming.ts): the person who died whose name this one was given at birth */
  namedAfter?: number;
  /** rules 260 (praise.ts): thanks this person owes somebody who drove a wolf off them or killed one, to say in company; at most three, each kept three days */
  thanksOwed?: { to: number; since: number; killed?: true }[];
  occupation?: import('./occupation').OccupationalPractice;
  skillExperience?: import('./skill_coaching').SkillExperience[];
  placeMemories?: import('./personal_places').PlaceMemory[];
  background?: import('./background').Background;
  /** Version 27: the last few places spare time was spent at (leisure.ts); absent in any world below version 27. */
  leisure?: import('./leisure').Leisure;
  sharedSupper?: import('./household_practices').SharedSupper;
  /** rules 53 (winter_practice.ts): the practice of keeping winter stores, and how it was learned */
  winterPractice?: import('./winter_practice').WinterPractice;
  dailyRoutines?: import('./daily_routines').DailyRoutines;
  /** rules 53: meals eaten from the household's stores this winter */
  winterMeals?: { year: number; meals: number };
  /** rules 55 (transport.ts): what they have carried to building sites on foot lately, the ground of wanting a cart */
  hauling?: import('./transport').Hauling;
  civicAlignment?: import('./political_alignment').CivicAlignment[];
  tradeLeads?: import('./exchange_journeys').TradeLead[];
  heardDemand?: import('./local_demand').HeardDemand[];
  /** rules 51 (customers.ts): people who asked this person for a material they had none of, and what was later supplied and returned */
  customers?: import('./customers').Customer[];
  exchangeJourneys?: import('./exchange_journeys').ExchangeJourney[];
  relocationHardship?: number;
  /** rules 359 (leaving_home.ts): setting up a home of their own, from the first thought of it to the visits afterwards */
  leavingHome?: import('./leaving_home').LeavingHome;
  socialMemory?: { requestId: number; otherId: number; siteId: number; tick: number; outcome: string; reason: string; role: 'asker' | 'helper'; task?: import('./helper_learning').HelperTask; completion?: import('./promise_knowledge').CompletionKnowledge; resolution?: import('./promise_outcomes').PromiseResolution; expectation?: import('./promise_expectations').PromiseExpectation; cancellation?: import('./request_cancellation').CancellationKnowledge; careHandback?: import('./care_handback').CareHandback }[];
  /** rules 188 (taken_from.ts): the last goods this person took out of a store, a cart or a pile */
  lastTaken?: { tick: number; activityId: number; what: string; kinds: string; place: string; pile: boolean };
  civicOutcomes?: { projectId: number; organiserId: number; success: boolean; tick: number; buildingId?: number; benefit?: {tick:number;item:ItemKind;amount:number} }[];
  ent: 'person';
  id: number;
  name: string;
  sex: 'f' | 'm';
  look: Look;
  x: number;
  y: number;
  px: number;
  py: number;
  heading: number;
  pheading: number;
  birthTick: number;
  /** Entry tick when an experimental biological clock is active. birthTick remains chronological. */
  ageStartTick?: number;
  alive: boolean;
  health: number;
  needs: Needs;
  /** Rules132: finite nutrition from food actually consumed; absence means zero. */
  nourishment?: number;
  traits: Traits;
  skills: Skills;
  /** Version 18: held technique and its actual source; proficiency is separate. */
  techniques?: Partial<Record<import('./techniques').TechniqueKind, { source: 'initial' | 'taught' | 'trial'; learned: number; teacher: number; lesson?: number; started?: number; attempts?: number; spent?: Items }>>;
  /** rules 52 (techniques.ts): attempts at a procedure untaught, and what they cost, until it is worked out */
  trials?: Partial<Record<import('./techniques').TechniqueKind, { attempts: number; spent: Items }>>;
  inv: Items;
  hhId: number;
  parents: number[];
  children: number[];
  partnerId: number;
  pregnantUntil: number;
  pregnantBy: number;
  beliefs: Record<number, Belief>;
  /** index of belief ids by kind (maintained by putBelief / delBelief) */
  bykind: Partial<Record<BeliefKind, number[]>>;
  /** `from` (rules 105): the person who told them, when the note came from an answer rather than their own sight. `origin` and `hops` (rules 373): the first witness and the mouths it came through, when that was more than one */
  whereabouts: Record<number, { x: number; y: number; tick: number; from?: number; origin?: number; hops?: number; seen?: { hungry: boolean; thirsty: boolean; cold: boolean }; room?: { homeId: number; name: string; hungry: boolean; thirsty: boolean; needsCare: boolean; household: boolean } }>;
  explored: Uint8Array;
  seen: SeenEntity[];
  relations: Record<number, Relation>;
  failures: Record<number, Failure>;
  commitments: Commitment[];
  /**
   * What this person means to see done, for their own reasons (rich worlds only; always empty in an authored world).
   * A private intention is NOT a promise: dropping one costs nothing socially, and nobody else is owed anything by it.
   * Kept small and bounded (MAX_INTENTIONS); saved with the person; carries its own account of why it stands or ended.
   */
  intentions: Intention[];
  /**
   * What each kind of gathering has paid this person, in their own experience (rich worlds only; always empty in an authored
   * world): a running ratio of what they got against what the option they chose expected, and how many outcomes it rests on.
   * Learned from their own finished activities and nothing else (learning.ts); saved with the person.
   */
  payoff: Partial<Record<SkillKey, Payoff>>;
  /**
   * The trade they have settled on, or null for somebody who has none (rich worlds only; always null in an authored world).
   * Chosen, kept, changed and given up by the person themselves (trade.ts); saved with them, and in the fingerprint.
   */
  trade: Trade | null;
  /** what they have seen and been told of other people (reputation.ts; rich only, never created in an authored world) */
  heard?: Rumour[];
  /** rules 366 (lasting_name.ts): what outlasts the stories, by the person it is about */
  lasting?: Record<number, import('./lasting_name').LastingName>;
  /** the fever they have now (illness.ts; rich only, never created in an authored world) and until when they are safe from another */
  illness?: Illness;
  immuneUntil?: number;
  /** whose apprentice they are, in what (apprentice.ts; rich only, never created in an authored world) */
  apprentice?: Apprenticeship;
  /** the change they are living through (lifechanges.ts; rich only, never created in an authored world) */
  lifeEvent?: LifeEvent;
  /** rules 213 (three_ages.ts): the tasks somebody has shown this child, from a completed practice */
  shown?: ('forage' | 'fish' | 'farm')[];
  /** time lately spent with three or more people close by (temperament.ts; rich only, never created in an authored world) */
  crowd?: number;
  /** what they hope for, and what hurts them (life.ts; rich only, never created in an authored world) */
  goal?: Goal;
  injury?: Injury;
  errand: Errand | null;
  activity: Activity | null;
  /** Authoritative abstract indoor location (habitation rules only); absent means outdoors. */
  indoors?: number;
  suspended: Activity | null;
  pose: PoseKind;
  convId: number;
  speech: Speech | null;
  wave: number;
  log: LogEntry[];
  lastDecision: DecisionRecord | null;
  taskExperience?: import('./task_experience').TaskExperience;
  lastResult: ResultRecord | null;
  /** rules 103 (decision_ledger.ts): recent decisions and what became of them; present only in worlds that carry the ledger */
  decisions?: import('./decision_ledger').DecisionEntry[];
  decisionsDropped?: number;
  careJourney?: import('./care_journey').CareJourney;
  lastPercept: { tick: number; seen: number; newBeliefs: number };
  nextThink: number;
  cooldowns: Record<string, number>;
  /** rules 241 (wolf_skin.ts): wolf skins this person holds, cut from a wolf's body and not yet hung; absent when none */
  wolfSkins?: number;
  /** chronotype offset to desynchronise bedtimes */
  chrono: number;
  asked: Record<number, number>;
  told: Record<number, number>;
  /** Rules 175. Observation time of the last food report successfully given to that listener. Absent until one is accepted. */
  newsTold?: Record<number, number>;
  /** Rules 175. One rejected empty report, so the same refusal is not selected again inside the telling cooldown. */
  newsHeld?: Record<number, { tick: number; seen: number }>;
  lastExploreTick: number;
  stats: { gathered: number; given: number; received: number; built: number; talked: number; farmed: number; crafted: number };
  lastAteTick: number;
  deathCause: string;
  diedTick: number;
  stampX: number;
  stampY: number;
  /** the handcart this person is pulling (0 = none) */
  cartId: number;
  /** worries about people they have seen in need or been told about (bounded, each with its own provenance) */
  concerns: Concern[];
  /** the last conversation or quarrel that ended, kept apart from whatever is going on now */
  lastInteraction: InteractionRecord | null;
  /** how they are doing, summed from what has happened to them (rich dynamics only; absent otherwise) */
  mood?: Mood;
  wellbeing?: import('./wellbeing').Wellbeing;
  workmanship?: { ids: number[]; completions: number[]; sightings: number[] };
  /** rules 327 (rules_327.ts): learned enjoyment by area, its appraisal records and credited ids; absent below 327 */
  taste?: import('./rules_327').Taste;
  /** lab experiment (own_making.ts); absent in an ordinary world */
  felt?: import('./own_making').Felt;
  /** lab experiment (own_making.ts): a making they set out to fetch for; absent unless fetching is on */
  making?: import('./own_making').MakeFetch;
  /** rules 328 (rules_328.ts): up to 16 emotional memories, each pointing at its appraisal record; absent below 328 */
  memories?: import('./rules_328').Memory[];
  /** rules 329 (rules_329.ts): what they look forward to and why; absent below 329 */
  looking?: import('./rules_329').Looking[];
}

/** One thing that is weighing on, or lifting, a person for a while. */
export interface Thought {
  kind: string;
  /** signed: its effect on mood while fresh; it fades to nothing at `until` */
  value: number;
  since: number;
  until: number;
  why: string;
}
export interface Mood {
  withoutPride?: number;
  /** -100 (miserable) .. 100 (buoyant); refreshed every few seconds */
  level: number;
  thoughts: Thought[];
}

export interface InteractionRecord {
  tick: number;
  partner: number;
  purpose: ConvPurpose | 'argument';
  /** did this person start it or answer it */
  role: 'asked' | 'answered';
  /** how it came out, taken from the same exchange (a request's status, an apology's result…) */
  outcome: string;
  detail: string;
}

export interface Concern {
  about: number;
  kind: 'hungry' | 'thirsty' | 'cold' | 'hurt' | 'tired' | 'missing' | 'bereaved' | 'newborn';
  /** when the observation was made (hearsay keeps the original age) */
  seen: number;
  src: 'seen' | 'told';
  from: number;
  /** last time someone checked on it (cooldown) */
  checked: number;
  /** rules 375 (review_fixes.ts): who first saw it, once it has been passed on */
  first?: number;
}

// ───────────────────────────── world objects ─────────────────────────────
export type SourceType = 'berry_bush' | 'fruit_tree' | 'tree' | 'rock' | 'fish_spot' | 'hay_meadow' | 'wild_grain' | 'clay_pit' | 'ore_vein' | 'outcrop';

export interface Source {
  planted?: {by:number;at:number;home:number};
  ent: 'source';
  id: number;
  type: SourceType;
  x: number;
  y: number;
  item: ItemKind;
  amount: number;
  max: number;
  reserved: number;
  regrowEvery: number;
  regrowTimer: number;
  variant: number;
  /** 0..1; trees grow from sapling to mature */
  growth: number;
  solid: boolean;
  lastTaker: number;
  lastTakeTick: number;
}

export type BuildingType =
  | 'mine'
  | 'brewery'
  | 'mill'
  | 'lean_to'
  | 'hut'
  | 'house'
  | 'storehouse'
  | 'fire'
  | 'timber_yard'
  | 'quarry'
  | 'kiln'
  | 'smithy'
  | 'granary'
  | 'bakery'
  | 'food_rack'
  | 'well'
  | 'cellar'
  | 'hall' | 'barn' | 'paddock' | 'chicken_cage';

export interface Building {
  /** rules 262 (song.ts): the tick of the last song sung at this fire; one a fire an evening */
  sung?: number;
  /** rules 260 (praise.ts): the tick a building for everyone was finished and its builders were due thanks in company; cleared when spoken or after three days */
  thanksDue?: number;
  ent: 'building';
  id: number;
  type: BuildingType;
  x: number;
  y: number;
  w: number;
  h: number;
  condition: number;
  hhId: number;
  store: Store;
  fuel: number;
  /** Paid home fitting; absent means no installed hearth. */
  hearth?: {fuel:number;heat:number};
  /** rules 241 (wolf_skin.ts): wolf skins hung at this shared building; absent until one is */
  wolfSkins?: number;
  builtTick: number;
  doorX: number;
  doorY: number;
  variant: number;
  /** people currently sleeping inside / using it (ids) */
  inside: number[];
  /** workplaces: the running batch, stock waiting for pickup, who contributed */
  ops?: FacilityState;
  /** who finished it and when (rich only; absent in an authored world and on anything built before this was recorded) */
  builtBy?: number[];
  built?: number;
  /** rules 186 (shared_builders.ts): `builtBy` lists everyone who gave work or materials, not only the finisher */
  builtAll?: true;
  /** rules 377 (useful_work.ts): the builders who have seen somebody else get something from it; absent until one has */
  sawUse?: number[];
  /** set while a home upgrade is under way (the site id) */
  upgrading?: number;
}

// ───────────────────────────── workplaces ─────────────────────────────
/** One batch being made at a workplace. Its inputs have been taken out of the store but still exist (held here). */
export interface Job {
  recipe: string;
  client: number;
  purpose: string;
  destSite: number;
  phase: 'work' | 'burn' | 'ready';
  started: number;
  /** the last tick anyone put work into the batch (a batch nobody returns to is shelved) */
  lastWork: number;
  progress: number;
  total: number;
  burnLeft: number;
  burnTotal: number;
  held: Items;
  /** rules 52 (techniques.ts): the batch is being run untaught by this person, as a trial of the procedure */
  trial?: number;
  /** person id -> work ticks contributed to this batch */
  workers: Record<number, number>;
  blocked: string;
}

/** Finished goods that belong to whoever ordered them until the claim runs out. */
export interface Earmark {
  /** 'in' = delivered by a visitor for their own batch; 'out' = finished goods waiting for whoever ordered them */
  kind: 'in' | 'out';
  item: ItemKind;
  n: number;
  owner: number;
  until: number;
  reason: string;
}

export interface FacilityState {
  job: Job | null;
  earmarks: Earmark[];
  batches: number;
  produced: Items;
  consumed: Items;
  /** lifetime work ticks per person, for the inspector */
  contributions: Record<number, number>;
  lastRun: number;
  lastBlocker: string;
  /** quarry: the deposit being worked */
  depositId: number;
  /** granary: whose grain is whose (household id -> items) */
  shares: Record<number, Items>;
  /** people who have been seen working here recently (id -> tick), used for crowding */
  present: Record<number, number>;
  /** household id -> share (0..1) of what it took to build, which decides who may use it besides its owner */
  builders: Record<number, number>;
  /** waste recorded per cause, for the inspector */
  wasted: Record<string, number>;
  /** the last tick its bins were tended (granary) */
  tended: number;
}

// ───────────────────────────── tools and carts ─────────────────────────────
export interface Tool {
  textile?: {wet:number;equipped:boolean;material?:'hide'|'wool'};
  ent: 'tool';
  id: number;
  kind: ToolKind;
  /** 0 = wood and stone, 1 = iron */
  tier: 0 | 1;
  /** 0 new .. 100 broken */
  wear: number;
  /** household that owns it (0 = settlement property, kept on a shared rack) */
  ownerHh: number;
  /** id of the person, building, pile or cart physically holding it */
  holder: number;
  loan: { lender: number; borrower: number; due: number; home?: number } | null;
  madeTick: number;
  maker: number;
  prideWitnessed?: true;
  wornOnce?: true;
  freshlyMended?: true;
  /** rules 294 (mending.ts): the mark of a mend that held: who last mended it, when, and how many mends it has had; absent on a tool never mended by a mender */
  mended?: { by: number; at: number; times: number };
  /** rules 294 (mending.ts): present only while the tool is in a mender's hands (the custody is the ordinary `loan`, owner as lender): the material set aside, whose it was, when it was taken in, and how the work went once done */
  mending?: { mat: 'handles' | 'wood' | 'clay'; from: 'owner' | 'mender'; at: number; result?: 'held' | 'failed' };
}

export interface Cart {
  ent: 'cart';
  id: number;
  x: number;
  y: number;
  px: number;
  py: number;
  heading: number;
  pheading: number;
  load: Items;
  /** weight capacity of the bed */
  cap: number;
  wear: number;
  ownerHh: number;
  /** the person pulling it (0 = parked) */
  puller: number;
  builtTick: number;
  variant: number;
}

export interface Site {
  ent: 'site';
  id: number;
  type: BuildingType;
  x: number;
  y: number;
  w: number;
  h: number;
  hhId: number;
  creatorId: number;
  required: Items;
  delivered: Items;
  used: Items;
  work: number;
  workTotal: number;
  createdTick: number;
  lastWorkTick: number;
  maxWorkers: number;
  status: string;
  variant: number;
  /** a home being improved in place: the building that stands here */
  upgradeOf?: number;
  improvement?: 'hearth';
  /** a quarry site is laid out beside this deposit */
  depositId?: number;
  /** household id -> value contributed (1 per unit of material, 1 per 25 work ticks): decides who holds title when it is finished */
  contrib?: Record<number, number>;
}

export type PlotState = 'tilling' | 'tilled' | 'growing' | 'ripe';
export interface Plot {
  /** Physical preparation for a bounded rest period; soil condition stays on the tile. */
  fallowUntil?: number;
  ent: 'plot';
  id: number;
  x: number;
  y: number;
  hhId: number;
  state: PlotState;
  /** tilling progress or growth 0..1 */
  progress: number;
  care: number;
  careAcc: number;
  stock: number;
  seedStock: number;
  sownTick: number;
  ripeTick: number;
  claimedBy: number;
  lastTended: number;
  variant: number;
}

export type CarcassPart = 'meat' | 'hide' | 'fat';
export interface Carcass {
  animalId:number; species:'deer'|FarmSpecies|'wolf'; hhId:number;
  initial:Record<CarcassPart,number>; remaining:Record<CarcassPart,number>;
  recovered:Record<CarcassPart,number>; lost:Record<CarcassPart,number>; work:Record<CarcassPart,number>;
  claim:{person:number;until:number}|null; emptySince:number|null;
  /** rules 298 (culling.ts): the body of a kept animal its keeper culled, and why; absent on every other body */
  cull?:'crowd'|'scarce'|'old';
}
export interface GearState {kind:'net'|'trap';toolId:number;owner:number;hhId:number;sourceId:number;setAt:number;readyAt:number;cycle:number;state:'armed'|'ready'|'broken';checked:boolean;catchTick:number|null;bodyId:number|null;lastTended:number}
export interface Pile {
  gear?:GearState;
  carcass?:Carcass;
  /** Rules 90: one physical leftover holding per meal; never merged with unrelated goods. */
  mealFood?: {mealId:number;hostId:number;hhId:number};
  /** Rules 93: one physical parcel per existing owner; borrowed tools keep their owner. */
  estate?: {personId:number;hhId:number;deathTick:number};
  ent: 'pile';
  id: number;
  x: number;
  y: number;
  items: Items;
  since: number;
  note: string;
}

export interface Grave {
  death?: DeathNotice;
  ent: 'grave';
  id: number;
  x: number;
  y: number;
  name: string;
  died: number;
  age: number;
}

export type FarmSpecies = 'sheep' | 'cow' | 'goat' | 'pig' | 'chicken';
export interface Animal {
  ent: 'animal';
  id: number;
  /** deer only in rich worlds (hunting.ts) */
  type: 'wolf' | 'deer' | FarmSpecies;
  sheep?: import('./livestock').SheepState;
  x: number;
  y: number;
  px: number;
  py: number;
  heading: number;
  pheading: number;
  state: 'roam' | 'stalk' | 'attack' | 'retreat';
  targetId: number;
  denX: number;
  denY: number;
  cooldown: number;
  until: number;
  wanderX: number;
  wanderY: number;
  health: number;
  stuck: number;
  lastX: number;
  lastY: number;
  path: number[];
  pi: number;
  pathAt: number;
  pathGoalX: number;
  pathGoalY: number;
  /**
   * Driven off by somebody with a spear (defence.ts, rules version 4): the tick until which this wolf keeps clear of
   * `waryOf`, so that a retreat it was forced into does not end with it fixing on the same person again. Both are absent
   * on every wolf that was never driven off - which is every wolf in every world below version 4 - so an older save reads
   * back exactly as it was written and hashes exactly as it did.
   */
  wary?: number;
  waryOf?: number;
}

export interface Household {
  /** rules 260 (welcome.ts): the tick a group of travellers arrived, kept until the household has a home or three days have passed */
  arrived?: number;
  /** rules 260 (welcome.ts): who has welcomed this household (at most two), kept and cleared with `arrived` */
  welcomed?: number[];
  /** rules 263 (settle_child.ts): the tick of the last line written in the feed of a parent settling a child for the night, at most one in two days; absent until one is written */
  settled?: number;
  relocations?: import('./relocation').Relocation[];
  /** rules 53 (succession.ts): undertakings members left unfinished at death, for a survivor to take up */
  unfinished?: import('./succession').Unfinished[];
  /** rules 53 (winter_practice.ts): the year the household's winter reserve was laid, and by whom */
  reserveLaid?: { year: number; by: number; tick: number };
  /** rules 296 (chore_handover.ts): who keeps the household's animals (the daily feed and water round), who handed the round over, and when; absent until a handover is accepted */
  chore?: import('./chore_handover').ChoreRecord;
  townshipId?: number;
  id: number;
  name: string;
  members: number[];
  color: number;
  homeId: number;
  headId: number;
  formed: number;
}

export type Entity = Person | Source | Building | Site | Plot | Pile | Grave | Animal | Cart;

// ───────────────────────────── social ─────────────────────────────
export type RequestKind = 'food' | 'water' | 'wood' | 'stone' | 'seeds' | 'tool' | 'help_build' | 'info' | 'trade' | 'care' | 'goods' | 'repair' | 'haul' | 'work' | 'watch' | 'fire' | 'attend_birth' | 'fetch' | 'lodging' | 'mend';
/**
 * `partial`: it was answered, something real was handed over, and it was less than was asked for. It is not `fulfilled` (the ask was
 * not met) and not `failed` (something did arrive), and it leaves nobody owing the difference: a helper who gives what they can has
 * not promised the rest.
 */
export type RequestStatus = 'pending' | 'promised' | 'fulfilled' | 'partial' | 'declined' | 'expired' | 'failed' | 'broken' | 'interrupted' | 'cancelled';

export interface Request {
  /** Backs the organiser but explicitly declined the work. Never an obligation. */
  supportOnly?: true;
  /** Rules 78: last actual hand-over to this requester, not a promise or remote site arrival. */
  helperReceipt?: import('./helper_learning').HelperReceipt;
  /** Rules 79: physical watch completion and the requester who could see its completion, if any. */
  helperWork?: import('./helper_learning').HelperWork;
  id: number;
  kind: RequestKind;
  from: number;
  to: number;
  item: ItemKind | null;
  amount: number;
  offer: ItemKind | null;
  offerAmount: number;
  siteId: number;
  infoKind: string;
  created: number;
  expires: number;
  status: RequestStatus;
  note: string;
  /** rules 187 (answer_cause.ts): the term that decided a yes or no to a help-build ask */
  answerWhy?: string;
  resolved: number;
  /** what the requester needs it for, in their words */
  purpose?: string;
  /**
   * How much of what was asked for has actually arrived, written where the material really changes hands (a gift answered on the
   * spot, or a promised delivery). It is the one number that says "delivered" rather than "promised", and it is never set when a
   * promise is made.
   */
  delivered?: number;
  /**
   * How much the person asked actually agreed to - handed over there and then, or promised. It may be less than `amount`: someone
   * who gives what they can spare has agreed to that much and no more, and nothing turns the difference into a debt.
   */
  offered?: number;
  /**
   * The private plan this was asked for (`Intention.id`), when it was asked for one. It is a reference, not a second record of the
   * need: the plan still owns what it wants, and this only says which plan an outstanding promise belongs to, so neither side asks
   * twice for the same thing and the explanations can say which project a delivery served.
   */
  planId?: number;
  /**
   * Set on a project ask that was made under the rule that it should probably be answered yes: the person asked was visibly
   * carrying more than one of it or was idle, was not visibly making or building something, and had not said lately that what
   * they carry is spoken for (options_social.ts). It records how the ask came to be made, so the yes rate of asks made that way
   * can be read off the requests (scripts/projects.ts); it changes nothing about how the ask is answered.
   */
  likely?: boolean;
  /** where the goods or work are wanted */
  destKind?: 'site' | 'building' | 'person' | 'spot';
  destId?: number;
  destX?: number;
  destY?: number;
  /** when the requester needs it by (0 = no particular time) */
  deadline?: number;
  /** concrete milestone for work requests, e.g. "hut at 60%" */
  milestone?: string;
  toolKind?: ToolKind | null;
  /** how it ended, in a word the inspector can show */
  outcome?: string;
  /** the commitment created when it was promised */
  commitmentId?: number;
}

export type ConvPurpose =
  | 'family_time'
  | 'play_together'
  | 'learn_foraging'
  | 'chat'
  | 'request'
  | 'info'
  | 'offer'
  | 'apologize'
  | 'warn'
  | 'recruit'
  | 'propose'
  | 'court'
  | 'welcome'
  | 'ask_info'
  | 'trade'
  | 'invite'
  | 'check_in'
  | 'lend'
  | 'report'
  | 'cancel_request'
  | 'delay_request'
  | 'cancel_meeting'
  | 'share_work'
  | 'handover_work'
  | 'return_care'
  | 'mediate'
  | 'teach_technique'
  | 'learn_technique'
  | 'learn_skill';

export interface Conversation {
  thread?: import('./conversation_memory').Thread;
  mealTalk?: import('./remembered_meal').MealTalk;
  skillLesson?: import('./skill_coaching').SkillLesson;
  childhood?: import('./childhood').ChildhoodSession;
  /** Version 18: current lesson only; completed knowledge belongs to the learner. */
  lesson?: {since:number;until:number;outcome:'learning'|'learned'|'declined'|'interrupted';reason:string;kind?:import('./techniques').TechniqueKind};
  id: number;
  a: number;
  b: number;
  purpose: ConvPurpose;
  start: number;
  phase: number;
  nextAt: number;
  end: number;
  requestId: number;
  data: Record<string, any>;
}

// ───────────────────────────── shared meals ─────────────────────────────
export interface Meal {
  breakfast?: true;
  /** Adults who actually consumed one drink at this table (rules 139). */
  drinkers?: number[];
  heard?: Record<number,import('./meeting_knowledge').HeardMeeting>;
  replacesMealId?: number;
  replacementId?: number;
  /** Household supplying the real table food, retained even if the host later dies or moves. */
  tableOwnerHh?: number;
  supperContact?: import('./household_practices').SupperContact;
  id: number;
  host: number;
  /** the place: a hall, a home or a fire, with where to stand */
  placeId: number;
  placeName: string;
  x: number;
  y: number;
  created: number;
  /** when the food is to be ready and people are to have arrived */
  at: number;
  invited: number[];
  accepted: number[];
  arrived: number[];
  ate: number[];
  /** person id -> why they did not take part */
  missed: Record<number, string>;
  /** the food set out for this meal (physically here, counted in the world's totals) */
  table: Items;
  servings: number;
  /** servings already reserved for accepted guests */
  reserved: number;
  status: 'inviting' | 'gathering' | 'eating' | 'done' | 'cancelled';
  end: string;
}

// ───────────────────────────── world ─────────────────────────────
export type EventKind = 'survival' | 'social' | 'build' | 'farm' | 'life' | 'nature' | 'danger' | 'trade' | 'conflict' | 'work';

export interface WorldEvent {
  id: number;
  tick: number;
  kind: EventKind;
  text: string;
  ids: number[];
  x: number;
  y: number;
}

export interface FxEvent {
  tick: number;
  type: string;
  x: number;
  y: number;
  a: number;
}

export interface Reservation {
  id: number;
  owner: number;
  kind: 'unit' | 'slot' | 'plot' | 'store';
  target: number;
  amount: number;
  expires: number;
  /** rules 320: the food spoken for in a household store */
  item?: ItemKind;
  /** rules 320: why those units are spoken for */
  why?: 'meal' | 'care' | 'winter';
  /** rules 320: someone else who may take them (the child the food was left for) */
  forId?: number;
  /** rules 320: the meal or the plan these units belong to */
  about?: number;
}

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm';
export interface Weather {
  kind: WeatherKind;
  /** smoothed 0..1 precipitation */
  rain: number;
  /** smoothed 0..1 cloud cover */
  cloud: number;
  /** smoothed 0..1 storm intensity */
  storm: number;
  nextChange: number;
  /** ambient temperature, approx deg C */
  temp: number;
  wind: number;
}

export interface Ledger {
  initial: Items;
  created: Items;
  consumed: Items;
  spoiled: Items;
  /** explicit processes that created / consumed things, for the debug view */
  reasons: Record<string, number>;
}

export interface Settings {
  experiment?: import('./experiment').ExperimentConfig;
  seed: string;
  population: number;
  harsh: boolean;
  immigration: boolean;
  scene: SceneId;
  /** which limits on settlement size apply (rules.ts); absent means 'ordinary', as do saves from before it existed */
  ruleSet?: RuleSet;
  /** a larger world, founded in several places, or a crowded one (profiles.ts); absent means the ordinary 80x80 world with one camp */
  profile?: 'large' | 'huge' | 'town';
  /** how many of the founders live together in one settlement, for the limits that follow a settlement (rules.ts); absent means all of them */
  settlementFounders?: number;
  /** 'rich' is the current product rules. 'authored'/absent retain legacy save and diagnostic semantics;
   * new product worlds explicitly set rich through currentWorldSettings. Never upgrade this field while loading a save. */
  dynamics?: 'authored' | 'rich';
  /**
   * Which generation of simulation BEHAVIOUR this world runs (`src/sim/rulesversion.ts`), as against the save format version
   * and the `dynamics` family above. New product worlds carry the current number; a world made before versioning existed has
   * none, keeps none, and is never silently upgraded. Preserved by saving, loading, restoring, forking and replay.
   */
  rulesVersion?: number;
}
/** 'ordinary': the village-sized limits the world was tuned for. 'scaled': the same limits as ratios of the founding population, local to a settlement. */
export type RuleSet = 'ordinary' | 'scaled';
export type SceneId = 'natural' | 'contest' | 'help' | 'cooperate' | 'workshop' | 'meal' | 'haul' | 'care';

export interface SpatialGrid {
  cell: number;
  cw: number;
  ch: number;
  cells: Entity[][];
}

export interface World {
  /** lab experiment (own_making.ts); absent in an ordinary world */
  feltPool?: import('./own_making').PoolRow[];
  flood?: import('./flood').Flood;
  waterBodies?: import('./hydrology').WaterBody[];
  /** rules 239 (wolf_fight.ts): the ticks at which a wolf is due back in the country, one for each wolf killed; absent until one is */
  wolfReturns?: number[];
  /** rules 236 (groundwater.ts): what the ground holds at each well, by the well's id */
  groundwater?: Record<number, import('./groundwater').Ground>;
  ecology?: Record<number, import('./ecology').EcologicalCondition>;
  exchangeReceipts?: import('./exchange_journeys').ExchangeReceipt[];
  economicObservations?: import('./settlement_economy').EconomicObservations;
  /** Lifetime births from rules 14; absent historical records are not reconstructed from prose. */
  birthCount?: number;
  townships?: Township[];
  civicProjects?: CivicProject[];
  settings: Settings;
  seed: string;
  /** label shown in the UI when a staged scene is active */
  sceneLabel: string;
  tick: number;
  rng: RNG;
  W: number;
  H: number;
  terrain: Uint8Array;
  /** 1 where an object (tree, rock, building, site) blocks walking */
  solid: Uint8Array;
  /** id of the object occupying a tile (source, building, site, plot, grave) or 0 */
  occ: Int32Array;
  /** walking-wear 0..1 (desire paths) */
  wear: Float32Array;
  /** per 4x4 coarse cell: tile index of a representative water-access tile, or -1 */
  accessCell: Int32Array;
  /** Manhattan distance to the nearest water tile (capped at 255) */
  waterDist: Uint8Array;
  /** tiles felled trees left behind (cosmetic stumps) */
  stumps: { x: number; y: number; tick: number }[];
  nextId: number;
  persons: Person[];
  deceased: { id: number; name: string; tick: number; cause: string; age: number; last?: import('./final_account').FinalAccount }[];
  sources: Source[];
  buildings: Building[];
  sites: Site[];
  plots: Plot[];
  piles: Pile[];
  graves: Grave[];
  animals: Animal[];
  tools: Tool[];
  carts: Cart[];
  meals: Meal[];
  households: Household[];
  requests: Request[];
  conversations: Conversation[];
  reservations: Map<number, Reservation>;
  /** rules 320: a load that stopped because a store was full, and what is still in hand (rules_320.ts) */
  overflows?: import('./rules_320').StoreOverflow[];
  events: WorldEvent[];
  fx: FxEvent[];
  /** speech bubbles queued for a few ticks from now (purely cosmetic) */
  delayed: { tick: number; id: number; text: string; to?: number }[];
  weather: Weather;
  /** 0 (night) .. 1 (full daylight), recomputed each tick */
  light: number;
  ledger: Ledger;
  camp: { x: number; y: number };
  /** gatherings called in a rich world (occasions.ts); never created in an authored one, so its saves and fingerprints are untouched */
  occasions?: Occasion[];
  occasionState?: { harvestUnits: number; lastHarvestFeastDay: number; lastMarketDay: number; lastSupperDay?: number; lastFrostDay?: number };
  /** the community's traditions (traditions.ts; rich only, never created in an authored world) */
  traditions?: Tradition[];
  /** informal crews (crews.ts; rich only, never created in an authored world) */
  crews?: Crew[];
  /**
   * The settlement's record, kept for good (rich only; never created in an authored world): the events worth remembering after
   * the feed has forgotten them (events.ts chronicleWorthy). Capped at CHRONICLE_MAX, oldest dropped first.
   */
  chronicle?: WorldEvent[];
  /** roads (rich only; world.ts roadsTick): 1 where a path walked hard for a day has become a road; and how long each tile has been worn */
  roads?: Uint8Array;
  roadAge?: Uint8Array;
  /** further settlements besides the camp (settlements.ts); absent in a world with one, so that world is saved and hashed exactly as before */
  extraSettlements?: { x: number; y: number }[];
  byId: Map<number, Entity>;
  grid: SpatialGrid;
  pgrid: SpatialGrid;
  /** names already used, so births / arrivals don't duplicate */
  usedNames: Set<string>;
  stats: Record<string, number>;
  /** a lean season under way (hardship.ts); only in worlds with rich dynamics */
  hardship?: { kind: 'lean' | 'dry'; since: number; until: number };
  /** the last flood (hardship.ts; rich only, never set in an authored world) */
  lastFlood?: number;
  /**
   * people driven from outside (the AI inhabitant, docs/INHABITANT.md), by person id. Absent in every ordinary world, so such a world
   * is saved and hashed exactly as before. The simulation never reads it.
   */
  inhabitants?: Record<number, InhabitantState>;
  /** optional hooks (tests / debug). Never required by the simulation. */
  hooks?: {
    onChatCost?: (phase:'topics'|'memory', start?: number) => number;
    onChat?: (event: string, a: number, b: number, c?: Conversation, text?: string) => void;
    /** Read-only lab trace of the exact alternatives before the first setup attempt. */
    onOwnFeeling?: (p: Person, a: Activity, felt: import('./own_making').Triple, credited: import('./own_making').Triple) => void;
    /** lab experiment (own_making.ts): each step of a fetch, and each time a wish to make something was blocked */
    onOwnFetch?: (p: Person, event: import('./own_making').FetchEvent, detail: string, units: number) => void;
    onLegalRanking?: (ctx: import('./optutil').Ctx, ranked: readonly import('./optutil').Option[], trigger: string) => void;
    /** Read-only diagnostics at review and actual setup; never saved or used to choose. */
    onReviewRanking?: (ctx: import('./optutil').Ctx, ranked: readonly import('./optutil').Option[]) => void;
    onOptionSetup?: (p: Person, option: import('./optutil').Option, activity: Activity | null, trigger: string) => void;
    onAppraisal?: (p: Person, app: import('./rules_327').Appraisal, why: string, previous: number) => void;
    onAdaptation?: (p: Person, source: 'memory' | 'anticipation', app: number,
      response: import('./rules_331').Response, admitted: boolean) => void;
    /** Read-only review measurement, before any choice is made. */
    onMoodChoice?: (p: Person, selected: string, neutral: string, withoutPride: string, changedScore: boolean) => void;
    onThoughtChange?: (p: Person, added: Thought, removed?: Thought) => void;
    onCraftEvidence?: (p: Person, tool: Tool, event: string) => void;
    onTravelReview?: (p: Person, a: Activity, option: 'present' | 'absent' | 'unkeyed') => void;
    onTravelReviewSwitch?: (p: Person, from: Activity, to: Activity, reason: string) => void;
    onFoodDemand?: (p: Person, stage: Stage, demand: number, unmet: number) => void;
    onFoodIntake?: (p: Person, nutrition: number) => void;
    onNourishment?: (p:Person,event:import('./nourishment').NourishmentEvent)=>void;
    /** Physical production events, emitted after inputs, work or output have actually been recorded. */
    onProduction?: (event: 'batchStarted' | 'batchWork' | 'batchCompleted' | 'batchAbandoned' | 'batchFailed' | 'output' | 'handWork', subject: string, units?: number, reason?: string, facility?: Building) => void;
    onMaterialConsumed?: (item: ItemKind, units: number, reason: string) => void;
    onNetCatch?: (toolId: number, fish: number) => void;
    onNetCatchLoss?: (toolId: number, fish: number, reason: string) => void;
    onPersonalStart?: (p: Person, a: Activity, choice: import('./personal_choice').Choice) => void;
    onActivityStart?: (p: Person, a: Activity) => void;
    onMealTalk?: (c: Conversation, result: string, a: Person | null, b: Person | null) => void;
    /** Observation only; called once at the ordinary ending boundary, after claims are released. Never saved. */
    onActivityEnd?: (p: Person, a: Activity, outcome: 'success' | 'failed' | 'interrupted' | 'partial', detail: string) => void;
    /** Observation only, including a fatal bite before the person leaves the live registry. */
    onWolfBite?: (p: Person, wolf: Animal) => void;
    onTransfer?: (info: { from: string; to: string; item: ItemKind; n: number; reason: string }) => void;
    /** Observation only. Never saved, never read by a decision. Absent unless a run is counting news. */
    onNews?: (event: { kind: 'direct-empty' | 'accepted' | 'rejected' | 'skipped'; reason?: string; beliefId: number; seen: number; age: number; origin?: number; from: number; hops: number; listener?: number }) => void;
  };
}


// ───────────────────────────── the AI inhabitant (docs/INHABITANT.md) ─────────────────────────────
/** one of the inhabitant's own notes: its words, with an id it can refer to and the tick it was written or last changed */
export interface NoteEntry {
  id: string;
  text: string;
  since: number;
}

/** a conclusion the inhabitant drew for itself: never verified by the engine, bounded in confidence, resting on cited observations */
export interface Inference extends NoteEntry {
  /** 0 (doubtful) to 1 (sure), two decimals */
  confidence: number;
  /** references into observations it was given (place:<id>, person:<id>, seen:<id>, memory:<tick>, result:<tick>, option:<key>, obs:<tick>) */
  basis: string[];
  /** the tick of the last change to its text or confidence */
  revised: number;
}

/**
 * What a person driven from outside has written down for themselves: their own words, bounded (src/agent/memory.ts), never read by the
 * simulation. Kept apart from what the engine itself remembers for them (beliefs, log, relations), which is the verified part.
 */
export interface InhabitantNotes {
  goals: NoteEntry[];
  intentions: NoteEntry[];
  inferences: Inference[];
  uncertainties: NoteEntry[];
  journal: { tick: number; text: string }[];
}

/** how the inhabitant's inferences have moved over the run (cumulative; the per-turn detail is in the transcript) */
export interface MemoryCounters {
  version: number;
  /** note updates offered by the model, and the ones rejected whole */
  updates: number;
  rejectedUpdates: number;
  /** entries (of any list) the model dropped because they were over a limit or malformed */
  rejectedEntries: number;
  /** inferences: created, restated unchanged, confidence raised, confidence lowered, text changed, left out */
  new: number;
  kept: number;
  strengthened: number;
  weakened: number;
  revised: number;
  abandoned: number;
  /** the next id to hand out */
  nextId: number;
}

/** Experimental persistent identity for an outside mind. Self-concept, not an authoritative history of events. */
export interface InhabitantProfile {
  version: 1;
  name: string;
  identity: string;
  personality: string[];
  temperament: string;
  preferences: { likes: string[]; dislikes: string[] };
  motivations: string[];
  aspirations: string[];
  goals: { shortTerm: string[]; longTerm: string[] };
  riskTolerance: number;
  socialTendencies: string[];
  habits: string[];
  /** Empty unless actual personal history has been supplied; the experiment never invents a past. */
  personalHistory: string[];
}

/** One factual event in an experimental inhabitant's actor-local history. Never supplied by model prose. */
export interface InhabitantExperience {
  id: string;
  tick: number;
  kind: 'result' | 'interaction' | 'event' | 'rejection';
  label: string;
  outcome: string;
  detail: string;
  expires: number;
}

/** A person driven from outside: the mark that survives a save, the counts, and their notes. Never read by the simulation. */
export interface InhabitantState {
  /** the tick at which outside control began */
  since: number;
  /** decisions answered from outside, and the ones the engine had to make instead */
  turns: number;
  fallbacks: number;
  /** only when the run keeps memory (protocol inhabitant/2); absent in a run without it */
  notes?: InhabitantNotes;
  memory?: MemoryCounters;
  /** experimental persistent self-concept; present only in profile protocols 37/38 */
  profile?: InhabitantProfile;
  /** engine-derived personal history, bounded and expired by src/agent/experience.ts */
  experiences?: InhabitantExperience[];
}
