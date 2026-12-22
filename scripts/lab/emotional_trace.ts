// Optional second run. Re-rank the exact legal alternatives immediately before make().
// These diagnostic runs include extra scoring work and must never supply the timed acceptance check.
import { survivalTrace } from './emotional_survival';
import { rankOptions } from '../../src/sim/decision';
import { areaOfOption, hasPreferences, pullOf, setPreferences } from '../../src/sim/rules_327';
import { hasMemories, setMemories } from '../../src/sim/rules_328';
import { hasAnticipation, setAnticipation } from '../../src/sim/rules_329';
import { hasFulfilment, setFulfilment } from '../../src/sim/rules_330';
import { hasAdaptation, setAdaptation } from '../../src/sim/rules_331';
import type { Ctx, Option } from '../../src/sim/optutil';
import type { Area } from '../../src/sim/rules_327';
import type { Activity, Person, World } from '../../src/sim/types';

/** killPerson removes a person from the living list before the observer sees the next tick. */
export function deathsSince(w: World, cursor: number): Record<string, number> {
  const counts: Record<string, number> = { died: w.deceased.length - cursor };
  for (const death of w.deceased.slice(cursor)) {
    const key = 'died ' + death.cause;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

const first = (ranked: readonly Option[]) => ranked.slice(0, 3).map(o => o.key);
const retry = (ctx: Ctx, p = ctx.p) => rankOptions({ ...ctx, p, blocked: [], options: ctx.options.map(o => ({ ...o })) });

/** Counterfactual on a copy. Keep every other area, plan, relationship and legal candidate. */
function withoutArea(ctx: Ctx, area: Area) {
  const { p } = ctx;
  if (!p.taste?.areas[area]) return [];
  const areas = { ...p.taste.areas };
  delete areas[area];
  return retry(ctx, { ...p, taste: { ...p.taste, areas } });
}

export function emotionalTrace(w: World) {
  const survival = survivalTrace(w);
  const pending = new Map<number, { tick: number; starts: unknown[] }>();
  const active = new Set<number>();
  let choices: unknown[] = [], ends: unknown[] = [], events: unknown[] = [], launches = 0;
  let reminders: unknown[] = [], births: unknown[] = [];
  const hooks: NonNullable<World['hooks']> = {
    onWolfBite(p, wolf) { survival.bite(p, wolf.id); },
    onFoodIntake(p, nutrition) { survival.intake(p, nutrition); },
    onAppraisal(p, a, why, previous) {
      const m = p.memories?.find(m => m.app === a.id);
      events.push({ pid: p.id, ...a, why, previous, value: a.area && pullOf(w, p, a.area)?.v,
        memory: m && [m.id, m.sig, m.who, m.n], milestone: p.goal?.fulfilment?.app === a.id || undefined });
    },
    onAdaptation(p, source, app, response, admitted) {
      const memory = source === 'memory' ? p.memories?.find(m => m.app === app) : undefined;
      const kind = source === 'memory' ? 'lift:fun:memory' : 'lift:fun:anticipation';
      const lift = admitted ? p.mood?.thoughts.find(t => t.kind === kind && t.since === w.tick)?.value : undefined;
      reminders.push({ tick: w.tick, pid: p.id, source, app, response, admitted, lift,
        memory: memory?.id, familiarity: memory?.familiarity, significance: memory?.sig,
        looking: source === 'anticipation' ? p.looking?.[0]?.key : undefined });
    },
    onThoughtChange(p, t) {
      // The family notification is wider than a witnessed birth. Compare it with actual appraisals.
      if (t.kind !== 'birth' || p.lifeEvent?.kind !== 'new_parent') return;
      const child = w.byId.get(p.lifeEvent.about);
      if (child?.ent !== 'person') return;
      births.push({ tick: w.tick, pid: p.id, name: p.name, child: child.id, mother: child.parents[0] === p.id,
        distance: Math.hypot(p.x - child.x, p.y - child.y), sleeping: p.pose === 'sleep',
        together: (p.indoors ?? 0) === (child.indoors ?? 0) });
    },
    onLegalRanking(ctx, ranked, trigger) {
      const { p } = ctx;
      survival.rank(ctx, ranked);
      pending.delete(p.id);
      if (!ranked.length) return;
      launches++;
      if (ranked.length < 2) return;
      const winner = ranked[0];
      const changes = [];
      const stages = [
        ['preference', hasPreferences(w) && ranked.some(o => o.preferenceReason), setPreferences],
        ['memory', hasMemories(w) && ranked.some(o => o.memoryReason), setMemories],
        ['anticipation', hasAnticipation(w) && ranked.some(o => o.anticipationReason), setAnticipation],
        ['fulfilment', hasFulfilment(w) && ranked.some(o => o.fulfilmentReason), setFulfilment],
        // Full familiarity can suppress the entire term, leaving no reason on the winning option.
        ['adaptation', hasAdaptation(w) && !!p.goal?.fulfilment && hasFulfilment(w), setAdaptation],
      ] as const;
      for (const [stage, present, toggle] of stages) {
        if (!present) continue;
        toggle(false);
        let alternate: Option[];
        try { alternate = retry(ctx); } finally { toggle(true); }
        if (alternate[0]?.key === winner.key) continue;
        if (alternate.length !== ranked.length || ranked.some(o => !alternate.some(a => a.key === o.key)))
          throw new Error('Legal candidates changed under ' + stage);
        const other = ranked.find(o => o.key === alternate[0].key)!;
        const touched = [winner, other];
        const areas = [...new Set(touched.map(o => areaOfOption(p, o)).filter((a): a is Area => !!a))];
        const evidence = stage === 'preference' ? areas.map(area => ({
          area, causes: p.taste?.areas[area]?.causes.map(c => c.id), pull: pullOf(w, p, area),
          withoutArea: first(withoutArea(ctx, area)),
        })) : stage === 'memory' ? p.memories?.filter(m => m.who && touched.some(o => o.targetId === m.who)).map(m => ({ ...m }))
          : stage === 'anticipation' ? p.looking?.map(l => ({ ...l }))
          : stage === 'adaptation' && p.goal?.fulfilment ? { milestone: p.goal.fulfilment,
            area: pullOf(w, p, p.goal.fulfilment.area) } : p.goal?.fulfilment;
        changes.push({ stage, without: first(alternate), evidence });
      }
      if (!changes.length) return;
      if (retry(ctx, { ...p })[0]?.key !== winner.key) throw new Error('Cloned context changed the winner');
      const starts: unknown[] = [];
      pending.set(p.id, { tick: w.tick, starts });
      choices.push({ pid: p.id, name: p.name, tick: w.tick, trigger, legal: ranked.length, actual: first(ranked),
        winnerArea: areaOfOption(p, winner), critical: ctx.criticals, dangers: ctx.dangers.length, changes, starts });
    },
    onActivityStart(p, a) {
      survival.start(p, a);
      const c = pending.get(p.id);
      pending.delete(p.id);
      if (!c || c.tick !== w.tick) return;
      c.starts.push({ id: a.id, key: a.data.optKey, kind: a.kind, target: a.targetId, why: a.data.why });
      active.add(a.id);
    },
  };
  return {
    hooks,
    afterTick: survival.afterTick,
    changed: (id: number) => active.has(id),
    end(p: Person, a: Activity, outcome: string, detail: string) {
      survival.end(p, a, outcome, detail);
      if (active.delete(a.id)) ends.push({ pid: p.id, id: a.id, tick: w.tick, outcome, detail });
    },
    day() {
      const batch = { choices, ends, events, launches, reminders, births, ...survival.day() };
      reminders = []; births = [];
      choices = []; ends = []; events = []; launches = 0;
      return batch;
    },
  };
}
