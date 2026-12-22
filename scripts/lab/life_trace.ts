// Optional observation of real decisions in scripts/free_time_observe.ts.
// No option factories, RNG calls or writes through a world, person or activity reference.
import { communityReceipts } from '../../src/sim/settlement_economy';
import { connectedHistory } from '../../src/sim/connected_history';
import { knowsGathering } from '../../src/sim/gathering_knowledge';
import { seenRoofSuffices } from '../../src/sim/roof_forecast';
import { stockEvidence } from '../../src/sim/stock_observation';
import { DAY, SENSE_RADIUS, TICKS_PER_YEAR, isSolidHome } from '../../src/sim/constants';
import { inPreWinter } from '../../src/sim/provision';
import { winterDepth } from '../../src/sim/hardship';
import { areaOfOption, PREF_STEP_MAX } from '../../src/sim/rules_327';
import { sees } from '../../src/sim/wellbeing';
import type { Activity, Person, World } from '../../src/sim/types';
import type { WarmthResponseEvidence } from '../../src/sim/task_warmth';

type Hooks = NonNullable<World['hooks']>;
type Observation = Record<string, unknown>;

export function lifeTrace(w: World) {
  let counts: Record<string, number> = {}, examples: Record<string, Observation[]> = {};
  function count(name: string, n = 1): void { counts[name] = (counts[name] ?? 0) + n; }
  function mark(name: string, data: Observation): void {
    count(name);
    const rows = examples[name] ??= [];
    if (rows.length < 3) rows.push(structuredClone({ tick: w.tick, ...data }));
  }
  const visits = new Map<number, { p: Person; occasion: number; route?: string; admitted: boolean }>();
  const stock = new Map<number, Observation>();
  const waking = new Map<number, { tick: number; target: number; response?: string }>();
  const kindness = new Set<number>(), stories = new Set<string>(), told = new Set<string>();
  const previous = new Map<number, number>();
  const loads = new Map<number, { person: number; site: number; plan: number; started: number; partial: boolean; allocated: boolean }>();
  const supplied = new Map<string, { arrived: number; units: number; plan: number; partial: boolean; allocated: boolean }>();
  const fuelTrips = new Map<number, { item: string; started: number; indoor: boolean }>();
  const roofTrips = new Map<number, { started: number; warmth: number; weather: number; seen: number; condition?: number }>();
  type Stored = { home: number; person: number; at: number; item: string; deliberate: boolean };
  // A later use at the same store does not identify individual logs.
  const winterStock = new Map<string, Stored>();
  const pickup = new Map<number, { home: number; taken: number; item: string; task: string; units: number }>();
  const craftFirst = new Map<number, number>();
  const learnedChoice = new Map<number, { app: number; why: string }>();
  const offers = new Map<number, { person: number; other: number; at: number; started: number; delivered: number }>();
  let births = w.birthCount ?? 0;
  const recordedBirths = new Set<number>();
  const waiting = new Map<number, { p: Person; born: number }>();
  const fuelHeld = new Map<number, { home: number; item: string; indoor: boolean; taken: number; stock?: Stored }>();
  const heating = new Map<number, { home: number; warmth: number; heat: number; since: number; fromStock: boolean;
    indoorSupply: boolean; winterSupply: boolean }>();
  const repairs = new Map<number, { target: number; first: number; since: number; wear: number }>();
  function interruption(p: Person, a: Activity): void {
    const b = p.beliefs[a.targetId], last = repairs.get(p.id);
    if (a.cycle || a.data.commitmentId || !p.hhId || b?.hh !== p.hhId || !isSolidHome(b.btype)
        || b.src !== 'seen' || !(b.cond! > 0 && b.cond! < 60)) return;
    if (last?.target === b.id && w.tick - last.since < DAY) return;
    const m = { target: b.id, first: a.id, since: w.tick, wear: b.cond! };
    repairs.set(p.id, m);
    mark('repair.pause', { person: p.id, ...m });
  }
  const row = (p: Person, a: Activity) => ({ person: p.id, activity: a.id, target: a.targetId, kind: a.kind });

  const hooks: Hooks = {
    onMealTalk(c, result, a, b) {
      const pair = [a, b], detail = { a: c.a, b: c.b, ...c.mealTalk, result };
      mark('mealTalk.' + result, detail);
      for (const p of pair) {
        const thought = p?.mood?.thoughts.find(t => t.since === w.tick && t.kind === 'lift:bond:company'
          && t.why.startsWith('Enjoyed remembering that meal with '));
        if (thought) mark('mealTalk.enjoyed', { ...detail, person: p!.id, thought });
      }
    },
    onAppraisal(p, app, _why, previous) {
      if (!app.area) return;
      const pref = p.taste?.areas[app.area];
      const cause = pref?.causes.find(x => x.id === app.id);
      if (!cause || !pref) return;
      count('learn.events');
      if (Math.abs(cause.w) >= PREF_STEP_MAX) {
        mark(Math.abs(cause.w) > PREF_STEP_MAX ? 'learn.excess' : 'learn.limit',
          { person: p.id, app, previous, current: pref.v, step: cause.w });
      }
    },
    onOptionSetup(p, option, a) {
      if (option.kind === 'attend') count(a ? 'visit.setup' : 'visit.noSpot');
      // Apply the same test in each arm. This describes a journey, not what would have won instead.
      if (a && (option.key.startsWith('rest:home:') || option.key.startsWith('hearth_fuel:'))) {
        const b = p.beliefs[a.targetId];
        if (b && seenRoofSuffices(w, p, b)) {
          roofTrips.set(a.id, { started: w.tick, warmth: p.needs.warmth, weather: w.weather.temp, seen: b.seen, condition: b.cond });
          count('roof.proposed.' + a.kind);
        }
      }
      const app = craftFirst.get(p.id);
      if (a && app && option.preferenceReason && areaOfOption(p, option) === 'craft'
          && p.taste?.areas.craft?.causes.some(c => c.id === app))
        learnedChoice.set(a.id, { app, why: option.preferenceReason });
    },
    onActivityStart(p, a) {
      const at = a.data.conv?.returnHelpAt;
      if (at !== undefined && a.kind === 'socialize' && !offers.has(a.id)) {
        const offer = { person: p.id, other: a.targetId, at, started: w.tick, delivered: 0 };
        offers.set(a.id, offer);
        mark('help.start', { ...offer, activity: a.id, prior: p.relations[a.targetId]?.receivedHelp });
      }
      if (a.data.winterFuel) count('winter.start');
      if (a.kind === 'withdraw' && p.indoors === a.targetId && p.beliefs[a.targetId]?.hearth) {
        const item = a.data.items?.offcuts ? 'offcuts' : a.data.items?.wood ? 'wood' : '';
        if (item) {
          fuelTrips.set(a.id, { item, started: w.tick, indoor: !!a.data.hearthSupply });
          count('fuel.drawStart');
        }
      }
      if (a.kind === 'haul') {
        const plan = p.intentions.find(i => i.kind === 'shelter' && i.status === 'active' && i.aboutId === a.targetId);
        if (plan) {
          const k = plan.stepItem;
          const partial = !!k && (a.data.items?.[k] ?? 0) > 0 && (a.data.items[k] < (plan.wants[k] ?? 0));
          const load = { person: p.id, site: a.targetId, plan: plan.id, started: w.tick, partial,
            allocated: a.data.shelterLoad === plan.id };
          loads.set(a.id, load);
          mark('load.start', { ...load, items: a.data.items, requested: plan.wants, step: plan.step });
          if (partial) count('load.partialStart');
        }
      }
      if (a.kind === 'attend' && !visits.has(a.id)) {
        const occasion = a.data.occasion as number;
        const route = knowsGathering(p, occasion, w.tick)?.route;
        visits.set(a.id, { p, occasion, route, admitted: false });
        count('visit.start.' + (route ?? 'unrecorded'));
      }
      const choice = a.data.warmthChoice as WarmthResponseEvidence | undefined;
      if (choice) mark('thermal.choice', { ...row(p, a), choice, warmth: p.needs.warmth });
      const b = p.beliefs[a.targetId];
      if (b?.stockObservation && ['eat_store', 'withdraw', 'deposit', 'drink', 'fetch_water'].includes(a.kind)) {
        const f = stockEvidence(w, b);
        const key = 'stock.' + f.src + '.' + f.mode;
        count(key + '.start');
        stock.set(a.id, { key, from: f.from, seen: f.seen, learned: f.learned, hops: f.hops, start: w.tick });
      }
      const cold = waking.get(p.id);
      if (cold && !cold.response) {
        cold.response = a.data.optKey === 'rest:awake' ? 'awake' : a.need === 'warmth' ? 'warmth' : a.kind;
        mark('sleep.response.' + cold.response, { ...row(p, a), since: cold.tick, warmth: p.needs.warmth });
      }
      if (a.kind === 'sleep') {
        count('sleep.start');
        if (cold && w.tick - cold.tick <= 5 && cold.target === a.targetId && p.needs.warmth < 20)
          mark('sleep.repeat', { ...row(p, a), since: cold.tick, warmth: p.needs.warmth });
      }
    },
    onTransfer(t) {
      if (t.reason === 'offered gift') for (const [id, o] of offers) {
        const actor = w.byId.get(o.person);
        if (actor?.ent === 'person' && actor.activity?.id === id
            && t.from === 'person:' + o.person && t.to === 'person:' + o.other) o.delivered += t.n;
      }
      if (t.reason === 'neighbour household food' || t.reason === 'offered gift')
        mark('transfer.' + t.reason, { ...t });
    },
  };

  const end: NonNullable<Hooks['onActivityEnd']> = (p, a, outcome, detail) => {
    // Consecutive completions by one person. No inference about the identity of loose goods.
    const last = pickup.get(p.id);
    pickup.delete(p.id);
    if (last && a.kind === 'deposit' && a.data.winterFuel === last.item && last.home === a.targetId
        && a.data.moved?.[last.item] > 0 && w.tick - last.taken < DAY)
      mark('winter.putBack', { ...row(p, a), ...last, elapsed: w.tick - last.taken });
    if (a.kind === 'withdraw' && a.cycle > 0 && a.data.items && Object.keys(a.data.items).length === 1) {
      const item = Object.keys(a.data.items)[0];
      if (item === 'wood' || item === 'offcuts') {
        pickup.set(p.id, { home: a.targetId, taken: w.tick, item, task: a.data.optKey ?? '', units: a.cycle });
        count('fuel.singleKindPickup');
      }
    }
    const roof = roofTrips.get(a.id);
    if (roof) {
      const inside = p.indoors === a.targetId;
      const change = p.needs.warmth - roof.warmth;
      mark('roof.' + a.kind + '.' + outcome, { ...row(p, a), ...roof, inside, change, detail });
      if (inside && a.kind === 'rest' && change >= 2) count('roof.warmerInside');
      roofTrips.delete(a.id);
    }
    const offer = offers.get(a.id);
    if (offer) {
      const last = p.lastInteraction?.tick === w.tick ? p.lastInteraction : undefined;
      const rated = p.decisions?.find(x => x.activityId === a.id)?.socialInfluence;
      const record = { ...offer, activity: a.id, outcome, detail, last, rated };
      mark('help.end.' + outcome, record);
      if (offer.delivered && rated?.help?.at === offer.at) mark('help.given', record);
      if (!offer.delivered) mark('help.empty', record);
      offers.delete(a.id);
    }
    const choice = learnedChoice.get(a.id);
    if (choice) {
      mark('learn.later.' + outcome, { ...row(p, a), ...choice });
      learnedChoice.delete(a.id);
    }
    if (outcome === 'success' && (a.kind === 'craft' || a.kind === 'tool_work')) {
      const apps = p.taste?.apps.filter(x => x.tick === w.tick && x.area === 'craft' && x.kind === a.kind);
      const first = apps?.find(x => x.cause === 'lift:pride:first');
      if (first) {
        const extra = apps?.find(x => x.cause === 'first:craft');
        mark(extra ? 'learn.double' : 'learn.single', { ...row(p, a), app: first.id, extra: extra?.id,
          credited: p.taste?.credited.pref.includes(first.id), remembered: p.memories?.some(x => x.app === first.id) });
        craftFirst.set(p.id, first.id);
      }
    }
    if (a.data.winterFuel) mark('winter.' + outcome, { ...row(p, a), item: a.data.winterFuel, moved: a.data.moved, detail });
    if (a.kind === 'deposit' && a.data.moved && inPreWinter(w)) {
      const b = w.byId.get(a.targetId);
      if (b?.ent === 'building' && b.hearth && b.hhId === p.hhId) for (const item of ['wood', 'offcuts']) {
        if (!(a.data.moved[item] > 0)) continue;
        const stock = { home: b.id, person: p.id, at: w.tick, item, deliberate: !!a.data.winterFuel };
        winterStock.set(b.id + '/' + item, stock);
        mark('winter.stored', { ...stock, units: a.data.moved[item] });
      }
    }
    const fuel = fuelTrips.get(a.id);
    if (fuel) {
      mark('fuel.draw.' + outcome, { ...row(p, a), ...fuel, indoors: p.indoors, units: a.cycle, detail });
      if (a.cycle > 0 && a.data.items?.[fuel.item] && Object.keys(a.data.items).length === 1) {
        if (fuel.indoor) count('fuel.indoorDraw');
        const key = a.targetId + '/' + fuel.item;
        const stock = winterStock.get(key);
        fuelHeld.set(p.id, { home: a.targetId, item: fuel.item, taken: w.tick, indoor: fuel.indoor, stock });
        winterStock.delete(key);
        if (stock) mark('winter.draw', { ...row(p, a), stock, winter: winterDepth(w) > 0 });
      }
      fuelTrips.delete(a.id);
    }
    if (a.kind === 'fuel_fire' && a.data.hearth) {
      if (outcome === 'failed' && detail === 'the room is warm enough for now') count('fuel.roomAlreadyWarm');
      const h = w.byId.get(a.targetId);
      const draw = fuelHeld.get(p.id);
      const fromStock = !!draw && draw.home === a.targetId && draw.item === (a.data.fuelItem ?? 'wood')
        && w.tick - draw.taken < 180;
      mark('fuel.hearth.' + outcome, { ...row(p, a), units: a.cycle, draw: fromStock ? draw : undefined, detail });
      if (a.cycle > 0 && h?.ent === 'building' && h.hearth && p.indoors === h.id) {
        if (fromStock) { count('fuel.drawThenFeed'); fuelHeld.delete(p.id); }
        if (fromStock && draw?.stock) mark('winter.laterFeed', { ...row(p, a), draw, winter: winterDepth(w) > 0 });
        const indoorSupply = !!(fromStock && draw?.indoor);
        const winterSupply = !!(indoorSupply && draw?.stock?.deliberate && winterDepth(w) > 0);
        if (indoorSupply) count('fuel.indoorFeed');
        if (winterSupply) count('winter.preparedFeed');
        if (!heating.has(p.id)) heating.set(p.id, { home: h.id, heat: h.hearth.heat, warmth: p.needs.warmth,
          since: w.tick, fromStock, indoorSupply, winterSupply });
      }
    }
    const load = loads.get(a.id);
    if (load) {
      mark('load.' + outcome, { ...load, moved: a.data.moved, detail });
      if (a.cycle && a.data.moved) {
        if (load.partial) count('load.partialMoved');
        supplied.set(p.id + '/' + a.targetId, { arrived: w.tick, units: a.cycle, plan: load.plan, partial: load.partial,
          allocated: load.allocated });
      }
      loads.delete(a.id);
    }
    if (a.kind === 'build' && a.cycle > 0) {
      const key = p.id + '/' + a.targetId;
      const arrival = supplied.get(key);
      if (arrival && a.start >= arrival.arrived && a.start - arrival.arrived < DAY) {
        mark('load.thenWork', { ...row(p, a), ...arrival, work: a.cycle, began: a.start, outcome });
        if (arrival.partial) count('load.partialThenWork');
        if (arrival.allocated && arrival.partial) count('load.allocatedPartialThenWork');
        supplied.delete(key);
      }
    }
    if (a.kind === 'repair') {
      if (outcome === 'interrupted') interruption(p, a);
      const pause = repairs.get(p.id);
      if (a.cycle) {
        count('repair.cycles', a.cycle);
        if (pause?.target === a.targetId && w.tick - pause.since < DAY) {
          const indoors = w.persons.filter(q => q.alive && q.indoors === pause.target).length;
          if (a.data.patchHousehold !== undefined) {
            count('repair.resumed');
            const home = w.byId.get(pause.target);
            if (indoors && home?.ent === 'building' && home.condition > pause.wear) count('repair.occupiedImproved');
          }
          mark('repair.afterPause', { ...row(p, a), ...pause, cycles: a.cycle, outcome, indoors,
            condition: p.beliefs[a.targetId]?.cond, resumed: a.data.patchHousehold !== undefined });
          repairs.delete(p.id);
        }
      }
    }
    if (a.kind === 'sleep' && detail.includes('too cold to sleep')) {
      waking.set(p.id, { tick: w.tick, target: a.targetId });
      mark('sleep.cold', { ...row(p, a), warmth: p.needs.warmth, energy: p.needs.energy, progress: a.progress });
    }
    if (a.data.warmthChoice)
      mark('thermal.end.' + outcome, { ...row(p, a), choice: a.data.warmthChoice, progress: a.progress, warmth: p.needs.warmth, detail });
    const access = stock.get(a.id);
    if (access) {
      mark(access.key + '.' + outcome, { ...row(p, a), ...access, detail });
      stock.delete(a.id);
    }
    const visit = visits.get(a.id);
    if (visit) {
      const admitted = visit.admitted || !!w.occasions?.some(o => o.id === visit.occasion && o.attended.includes(p.id));
      const facts = { ...row(p, a), admitted, route: visit.route, occasion: visit.occasion, progress: a.progress, detail };
      mark('visit.end.' + outcome, facts);
      if (admitted && visit.route && outcome === 'success' && a.progress > 0) mark('visit.complete', facts);
      visits.delete(a.id);
    }
    // A suspended task can also end on the tick the person finished talking.
    if (a.kind === 'converse' && p.lastInteraction?.tick === w.tick && p.lastInteraction.purpose === 'offer')
      mark('offer.' + p.lastInteraction.outcome, { ...row(p, a), receipt: p.lastInteraction });
    const d = p.decisions?.find(x => x.activityId === a.id);
    if (d?.socialInfluence) {
      const influence = d.socialInfluence;
      mark('choice.' + influence.reason, { ...row(p, a), influence, outcome, detail });
      if (influence.loanAt !== undefined) {
        const receipt = p.socialMemory?.find(m => m.role === 'asker' && m.task?.kind === 'food'
          && m.otherId === influence.otherId && m.task.receipt?.tick === influence.loanAt);
        if (receipt) mark('loan.followUp', { ...row(p, a), receipt: receipt.task?.receipt, influence, outcome, detail });
      }
    }
  };

  function afterTick(): void {
    if (births !== (w.birthCount ?? 0)) {
      births = w.birthCount ?? 0;
      for (const child of w.persons) {
        if (child.birthTick < w.tick - 1 || child.parents.length < 2 || recordedBirths.has(child.id)) continue;
        recordedBirths.add(child.id);
        const p = w.byId.get(child.parents[1]);
        if (p?.ent !== 'person' || !p.alive) continue;
        const source = p.relations[child.id]?.birth?.source;
        const saw = sees(w, p, child, SENSE_RADIUS);
        mark('birth.' + (source ?? 'legacy'), { child: child.id, person: p.id, born: child.birthTick, saw,
          sleeping: p.pose === 'sleep', thought: p.mood?.thoughts.some(t => t.kind === 'birth' && t.since === child.birthTick) });
        if (source === 'pending') waiting.set(child.id, { p, born: child.birthTick });
      }
    }
    for (const [child, { p, born }] of waiting) {
      const news = p.relations[child]?.birth;
      if (!news || !p.alive) { count('birth.lostContact'); waiting.delete(child); continue; }
      if (news.source === 'pending') continue;
      mark('birth.later.' + news.source, { person: p.id, child, born, learned: news.learned, via: news.via,
        memory: p.memories?.find(m => m.cause === 'birth' && m.who === child)?.why });
      waiting.delete(child);
    }
    for (const visit of visits.values()) {
      if (!visit.admitted && w.occasions?.some(o => o.id === visit.occasion && o.attended.includes(visit.p.id))) {
        visit.admitted = true;
        count('visit.admitted');
      }
    }
    for (const p of w.persons) {
      if (!p.alive) continue;
      count('person.ticks');
      const heat = heating.get(p.id);
      if (heat && p.indoors !== heat.home) { count('fuel.leftEarly'); heating.delete(p.id); }
      else if (heat && w.tick - heat.since >= 180) {
        const h = w.byId.get(heat.home);
        const delta = p.needs.warmth - heat.warmth;
        mark('fuel.' + (delta >= 2 ? 'warmer' : delta <= -2 ? 'colder' : 'steady'), { person: p.id, ...heat,
          endHeat: h?.ent === 'building' ? h.hearth?.heat : undefined, endWarmth: p.needs.warmth });
        if (heat.fromStock && delta >= 2) count('fuel.drawThenWarmer');
        if (heat.indoorSupply && delta >= 2) count('fuel.indoorWarmer');
        if (heat.winterSupply && delta >= 2) count('winter.preparedWarmer');
        heating.delete(p.id);
      }
      if (p.suspended?.kind === 'repair') interruption(p, p.suspended);
      const cold = waking.get(p.id);
      if (cold) {
        if (p.needs.warmth >= 20) {
          mark('sleep.recovery', { person: p.id, since: cold.tick, response: cold.response,
            target: cold.target, elapsed: w.tick - cold.tick, warmth: p.needs.warmth,
            indoors: p.indoors, during: p.activity?.kind });
          waking.delete(p.id);
        } else count('sleep.coldAfterTicks');
      }
      if (p.needs.warmth <= 6) {
        count('cold.ticks');
        if (p.indoors) count('cold.indoorTicks');
      }
      if (p.indoors) count('person.indoorTicks');
      const m = p.taskExperience?.thermal?.at(-1);
      if (!m || previous.get(p.id) === m.tick) continue;
      previous.set(p.id, m.tick);
      const change = m.endWarmth - m.startWarmth;
      mark('thermal.' + (change <= -2 ? 'loss' : change >= 2 ? 'gain' : 'steady'), { person: p.id, ...m });
      if (p.activity?.id === m.activity && p.activity.data.warmthChoice)
        mark('thermal.return.' + (change >= 2 ? 'gain' : change <= -2 ? 'loss' : 'steady'), { person: p.id, choice: p.activity.data.warmthChoice, ...m });
    }
  }

  function day() {
    for (const [key, entry] of winterStock) {
      if (!w.byId.has(entry.home) || Math.floor(w.tick / TICKS_PER_YEAR) !== Math.floor(entry.at / TICKS_PER_YEAR)) {
        count('winter.unmatched');
        winterStock.delete(key);
      }
    }
    // Bounded history is sampled at day end. Evicted records cannot be counted as absent behaviour.
    for (const p of w.persons) for (const b of Object.values(p.beliefs)) {
      const f = b.stockObservation;
      if (f?.src !== 'told') continue;
      const key = [p.id, b.id, f.from, f.learned].join('/');
      if (told.has(key)) continue;
      told.add(key);
      mark('stock.report.' + f.mode, { person: p.id, target: b.id, ...f });
    }
    for (const p of w.persons) for (const m of p.socialMemory ?? []) {
      if (!m.task?.receipt || m.role !== 'asker' || kindness.has(m.requestId)) continue;
      kindness.add(m.requestId);
      mark('memory.receipt', { person: p.id, other: m.otherId, request: m.requestId, receipt: m.task.receipt });
    }
    const places = new Set(communityReceipts(w).map(r => r.buildingId));
    for (const place of places) for (const story of connectedHistory(w, place).stories) {
      if (!story.complete || stories.has(story.key)) continue;
      stories.add(story.key);
      mark('history.' + story.kind, { place, key: story.key, steps: story.steps });
    }
    const data = { counts, examples };
    counts = {}; examples = {};
    return data;
  }
  return { hooks, end, afterTick, day };
}
