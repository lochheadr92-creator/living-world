import { CRITICAL } from '../../src/sim/constants';
import { clockText, dayNumber } from '../../src/sim/environment';
import { boredom, MEANINGFUL, pullOf, type AreaPref } from '../../src/sim/rules_327';
import type { World } from '../../src/sim/types';

export function traceChoices(w: World, capture: (file: string) => void) {
  const people = { likes: new Set<number>(), dislikes: new Set<number>(), bored: new Set<number>(),
    recovered: new Set<number>(), changed: new Set<number>(), like: new Set<number>(), dislike: new Set<number>(),
    boredom: new Set<number>(), protected: new Set<number>() };
  const totals = { opportunities: 0, like: 0, dislike: 0, boredom: 0, protected: 0, ticks: 0, awake: 0,
    hungry: 0, serious: 0, thirsty: 0, cold: 0, exhausted: 0, careDone: 0, careFailed: 0, gathers: 0, harvests: 0,
    batchesAbandoned: 0, batchesDone: 0, foodIntake: 0 };
  const active = new Map<AreaPref, number>();
  const examples: unknown[] = [];
  const pending: { id: number; activity: number; file: string }[] = [];
  const deaths = new Map<number,string>(), plans = new Map<string,string>(), promises = new Map<string,string>();
  const files = new Set<string>();
  w.hooks = {
    onAppraisal(p, app) {
      if (!app.area) return;
      const v = pullOf(w,p,app.area)?.v ?? 0;
      if (v >= MEANINGFUL) people.likes.add(p.id);
      if (v <= -MEANINGFUL) people.dislikes.add(p.id);
    },
    onActivityEnd(p,a,outcome) {
      if (a.kind === 'care' && outcome === 'failed') totals.careFailed++;
      if (outcome !== 'success') return;
      if (a.kind === 'care') totals.careDone++;
      if (a.kind === 'gather') totals.gathers++;
      if (a.kind === 'harvest') totals.harvests++;
      for (const pref of Object.values(p.taste?.areas ?? {})) {
        if (pref?.workDays?.lastHeavy === w.tick) {
          people.bored.add(p.id);
          active.set(pref,p.id);
        }
      }
    },
    onFoodIntake(_, n) { totals.foodIntake += n; },
    onProduction(event) {
      if (event === 'batchAbandoned') totals.batchesAbandoned++;
      if (event === 'batchCompleted') totals.batchesDone++;
    },
    onPersonalStart(p,a,c) {
      if (!c.blocked) totals.opportunities++;
      const cause = c.blocked ? 'protected' : c.cause;
      if (!cause) return;
      const fresh = !people[cause].has(p.id);
      people[cause].add(p.id);
      totals[cause]++;
      if (!c.blocked) people.changed.add(p.id);
      const f = cause === 'like' ? c.alternative! : c.practical;
      const pref = f.area && p.taste?.areas[f.area];
      const file = fresh && people[cause].size <= 5 ? cause + '-' + p.id + '.save.json' : undefined;
      if (file) pending.push({ id:p.id, activity:a.id, file });
      examples.push({ tick:w.tick, day:dayNumber(w.tick), time:clockText(w.tick), name:p.name, id:p.id,
        activity:a.id, kind:a.kind, cause, file, evidence:pref?.causes, days:pref?.workDays && {...pref.workDays}, choice:c });
    },
  };
  return {
    sample() {
      for (const [pref,id] of active) if (!boredom(w,pref)) {
        if (w.persons.some(p => p.id === id && p.alive)) people.recovered.add(id);
        active.delete(pref);
      }
      for (let i = deaths.size; i < w.deceased.length; i++) {
        const d = w.deceased[i];
        deaths.set(d.id,d.cause);
      }
      for (const p of w.persons) {
        for (const i of p.intentions) plans.set(p.id + ':' + i.id, i.status);
        for (const c of p.commitments) promises.set(p.id + ':' + c.id, c.status);
        if (!p.alive) continue;
        const n = p.needs;
        totals.ticks++;
        if (n.hunger < CRITICAL.hunger) totals.serious++;
        if (n.thirst < CRITICAL.thirst) totals.thirsty++;
        if (n.energy < CRITICAL.energy) totals.exhausted++;
        if (n.warmth < CRITICAL.warmth) totals.cold++;
        if (p.pose !== 'sleep') { totals.awake++; if (n.hunger < 62) totals.hungry++; }
      }
      for (const s of pending) if (w.persons.some(p => p.id === s.id && p.activity?.id === s.activity)) {
        capture(s.file); files.add(s.file);
      }
      pending.length = 0;
    },
    result() {
      const counts = (map: Map<unknown,string>) => {
        const r: Record<string,number> = {};
        for (const value of map.values()) r[value] = (r[value] ?? 0) + 1;
        return r;
      };
      return { people:Object.fromEntries(Object.entries(people).map(([k,v]) => [k,v.size])), totals,
        deaths:counts(deaths), plans:counts(plans), promises:counts(promises), living:w.persons.filter(p=>p.alive).length,
        files:[...files], examples };
    },
  };
}
