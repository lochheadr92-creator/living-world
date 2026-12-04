import { TIME_CATEGORIES, timeCategory, type TimeCategory } from './activity_time';
import { DAY } from '../sim/constants';
import { conservationReport } from '../sim/economy';
import { createExperiment, type ExperimentConfig } from '../sim/experiment';
import type { Person, World } from '../sim/types';
type Counts = Record<string, number>;
const add = (counts: Counts, name: string, n = 1) => { counts[name] = (counts[name] ?? 0) + n; };

function difference(current: Counts, initial: Counts): Counts {
  const values: Counts = {};
  for (const key of new Set([...Object.keys(current), ...Object.keys(initial)])) {
    const delta = (current[key] ?? 0) - (initial[key] ?? 0);
    if (delta !== 0)
      values[key] = delta;
  }
  return values;
}

function categories(): Record<TimeCategory, number> {
  return Object.fromEntries(TIME_CATEGORIES.map(k => [k, 0])) as Record<TimeCategory, number>;
}

function location(world: World, p: Person): number {
  const camps = [world.camp, ...world.extraSettlements ?? []];
  let nearest = 0, distance = Infinity;
  camps.forEach((c, i) => {
    const d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2;
    if (d < distance) {
      nearest = i;
      distance = d;
    }
  });
  return nearest;
}

/** Each sample describes one post-step boundary. Counters and report data are outside the saved simulation. */

export function observeExperiment(world: World, revision: string, baselineObservation?: ExperimentConfig['observation']) {
  const config = world.settings.experiment;
  const opts = config?.observation ?? baselineObservation ?? createExperiment().observation;
  const since = world.tick, horizon = since + DAY * opts.durationDays;
  const initialCohort = world.persons.filter(p => p.alive);
  const initialCamp = new Map(initialCohort.map(p => [p.id, location(world, p)]));
  const initialPopulation = initialCohort.length;
  const distinctInitialTraitVectors = new Set(initialCohort.map(p => JSON.stringify(Object.entries(p.traits).sort()))).size;
  const initialBirths = world.birthCount ?? 0, initialDeaths = world.deceased.length;
  const initialConsumed = { ...world.ledger.consumed }, initialCreated = { ...world.ledger.created }, initialSpoiled = { ...world.ledger.spoiled };
  const originSkills = new Map<number, Counts>();
  const originAffinity = new Map<number, number | null>();
  function averageAffinity(p: Person): number | null {
    const ties = Object.values(p.relations).filter(r => r.familiarity > 0);
    return ties.length ? ties.reduce((total, r) => total + r.affinity, 0) / ties.length : null;
  }
  const personTime = new Map<number, Record<TimeCategory, number>>();
  const livePeople = new Map<number, Person>();
  const deceasedRows: ReturnType<typeof individual>[] = [];
  function individual(p: Person) {
    return {
      id: p.id, name: p.name, alive: p.alive, originCamp: initialCamp.get(p.id) ?? null, endX: p.x, endY: p.y,
      initialSkills: { ...originSkills.get(p.id)! }, skills: { ...p.skills }, skillGain: difference({ ...p.skills }, originSkills.get(p.id)!),
      familiarTies: Object.values(p.relations).filter(r => r.familiarity > 0).length,
      initialMeanFamiliarAffinity: originAffinity.get(p.id), meanFamiliarAffinity: averageAffinity(p),
      time: opts.activity ? { ...personTime.get(p.id) } : undefined,
    };
  }
  const totals = categories(), starts: Counts = {}, endings: Counts = {}, reasons: Counts = {}, acquisitions: Counts = {};
  const production = { batchStarted: {}, batchWork: {}, batchCompleted: {}, batchAbandoned: {}, batchFailed: {}, output: {}, handWork: {} } satisfies Record<string, Counts>;
  let ungroupedReasons = 0, distinctReasons = 0;
  function reason(detail: string) {
    if (Object.hasOwn(reasons, detail)) {
      add(reasons, detail);
      return;
    }
    if (distinctReasons >= 2048) {
      ungroupedReasons++;
      return;
    }
    distinctReasons++;
    add(reasons, detail);
  }
  function seesOtherCamp(p: Person): boolean {
    if (!world.extraSettlements?.length)
      return false;
    const camp = initialCamp.get(p.id);
    return camp !== undefined && p.seen.some(e => e.ent === 'person' && initialCamp.has(e.id) && initialCamp.get(e.id) !== camp);
  }
  const initialCrossCampSight = initialCohort.some(seesOtherCamp);
  let firstCrossCampSight: number | null = initialCrossCampSight ? since : null;
  let walkingTicks = 0, explorationTicks = 0, last = since;
  let sealed: ReturnType<typeof snapshot> | undefined;
  function remember(p: Person) {
    if (!opts.individuals || originSkills.has(p.id))
      return;
    livePeople.set(p.id, p);
    originSkills.set(p.id, { ...p.skills });
    originAffinity.set(p.id, averageAffinity(p));
    if (opts.activity)
      personTime.set(p.id, categories());
  }
  for (const p of initialCohort)
    remember(p);
  function countRelations() {
    let directedFamiliarTies = 0, crossCampFamiliarTies = 0;
    for (const p of world.persons)
      for (const [id, r] of Object.entries(p.relations)) {
        if (r.familiarity <= 0)
          continue;
        directedFamiliarTies++;
        const origin = initialCamp.get(p.id), other = initialCamp.get(Number(id));
        if (origin !== undefined && other !== undefined && origin !== other)
          crossCampFamiliarTies++;
      }
    return { directedFamiliarTies, crossCampFamiliarTies };
  }
  const initialRelationships = countRelations();
  const hadHooks = Object.hasOwn(world, 'hooks');
  const previous = world.hooks;
  let active = true;
  const hooks: NonNullable<World['hooks']> = {
    ...previous,
    onActivityStart(p, a) {
      previous?.onActivityStart?.(p, a);
      if (!active)
        return;
      if (opts.activity)
        add(starts, a.kind);
    },
    onActivityEnd(p, a, outcome, detail) {
      previous?.onActivityEnd?.(p, a, outcome, detail);
      if (!active)
        return;
      if (opts.activity)
        add(endings, a.kind + '|' + outcome);
      if (opts.activityReasons && outcome !== 'success')
        reason(a.kind + '|' + outcome + '|' + detail);
    },
    onProduction(event, subject, n = 1, why, facility) {
      previous?.onProduction?.(event, subject, n, why, facility);
      if (!active)
        return;
      add(production[event], subject, n);
      if (opts.activityReasons && why)
        reason(event + '|' + subject + '|' + why);
    },
    onTransfer(info) {
      previous?.onTransfer?.(info);
      if (!active)
        return;
      if (info.to.startsWith('person:') && /^(source|plot|water):/.test(info.from))
        add(acquisitions, info.item, info.n);
    }
  };
  world.hooks = hooks;
  function detach() {
    active = false;
    if (world.hooks !== hooks)
      return;
    if (hadHooks)
      world.hooks = previous;
    else
      delete world.hooks;
  }
  function snapshot(terminationReason: string) {
    const deathCauses: Counts = {}, populationByCamp: Counts = {};
    for (const death of world.deceased.slice(initialDeaths))
      add(deathCauses, death.cause);
    for (const p of world.persons)
      if (p.alive)
        add(populationByCamp, String(location(world, p)));
    const rows = opts.individuals ? [...deceasedRows, ...[...livePeople.values()].map(individual)] : undefined;
    const wakingTicks = Object.values(totals).reduce((a, b) => a + b, 0) - totals.sleep;
    return structuredClone({
      version: 1, seed: world.seed, revision, rulesVersion: world.settings.rulesVersion,
      worldSettings: world.settings, effectiveConfiguration: config ?? null, observation: opts,
      startTick: since, horizonTick: horizon, endTick: last, durationTicks: last - since, terminationReason,
      initialPopulation, distinctInitialTraitVectors, endPopulation: world.persons.filter(p => p.alive).length, populationByCamp,
      births: (world.birthCount ?? 0) - initialBirths, deathCauses,
      initialRelationships, endRelationships: countRelations(), initialCrossCampSight, firstCrossCampSight,
      activity: opts.activity ? { wakingTicks, time: totals, walkingTicks, explorationTicks, starts, endings } : undefined,
      production, reasons: opts.activityReasons ? reasons : undefined, ungroupedReasons: opts.activityReasons ? ungroupedReasons : undefined,
      resources: { acquiredFromNature: acquisitions, created: difference(world.ledger.created, initialCreated), consumed: difference(world.ledger.consumed, initialConsumed), spoiled: difference(world.ledger.spoiled, initialSpoiled), conservation: conservationReport(world) },
      individuals: rows,
    });
  }
  return {
    sample() {
      if (sealed || world.tick === last)
        return;
      if (world.tick !== last + 1)
        throw new Error('Experiment observations require one sample after every simulation tick.');
      last = world.tick;
      for (const p of world.persons) {
        if (!p.alive)
          continue;
        remember(p);
        if (opts.activity) {
          const k = timeCategory(p, last);
          totals[k]++;
          if (opts.individuals)
            personTime.get(p.id)![k]++;
          if (p.pose === 'walk' || p.pose === 'run')
            walkingTicks++;
          if (p.activity?.kind === 'explore')
            explorationTicks++;
        }
        if (firstCrossCampSight === null && seesOtherCamp(p))
          firstCrossCampSight = last;
      }
      // Retain the measurements, then release the deceased actor and their full map memory.
      if (opts.individuals)
        for (const [id, p] of livePeople)
          if (!p.alive) {
            deceasedRows.push(individual(p));
            livePeople.delete(id);
            originSkills.delete(id);
            originAffinity.delete(id);
            personTime.delete(id);
          }
      if (last >= horizon) {
        sealed = snapshot('observation horizon reached');
        detach();
      }
    },
    report(reason: string) { return sealed ? structuredClone(sealed) : snapshot(reason); },
    stop() { if (!sealed)
      sealed = snapshot('observer stopped'); detach(); },
  };
}
