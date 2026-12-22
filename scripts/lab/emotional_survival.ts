// Untimed diagnosis for the 36-day survival check. The worker saves the final
// eight days of a person's decisions only if they die. No world writes.
import { arrivalSpacingFor } from '../../src/sim/arrival_pace';
import { DAY, isHomeType } from '../../src/sim/constants';
import { foodUnits } from '../../src/sim/economy';
import { keyedOn, keyedRng, keyAt } from '../../src/sim/keyed_draws';
import { rulesOf } from '../../src/sim/rules';
import type { Ctx, Option } from '../../src/sim/optutil';
import type { Activity, Person, World } from '../../src/sim/types';

type Row = { tick: number; event: string; [key: string]: unknown };
const round = (x: number) => Math.round(x * 100) / 100;
const emotional = new Set(['lift:fun:memory', 'lift:bond:memory', 'memory:sore', 'lift:fun:anticipation', 'missed_gathering']);

export function survivalTrace(w: World) {
  const recent = new Map<number, Row[]>();
  let cursor = w.deceased.length, previous = w.stats.lastArrival;
  let arrivals: unknown[] = [];
  function record(p: Person, event: string, data: Record<string, unknown>) {
    let rows = recent.get(p.id);
    if (!rows) recent.set(p.id, rows = []);
    rows.push({ tick: w.tick, event, health: round(p.health), x: round(p.x), y: round(p.y), ...data });
  }
  function afterTick() {
    const tick = w.tick - 1;
    if (tick % 400 !== 211 || tick < 4800 || !w.settings.immigration) return;
    // immigrationTick runs after work, life and conception. No food spoilage coincides.
    // Remove the arriving party and its packs before reading supply and spacing.
    const party = w.stats.lastArrival === tick
      ? w.persons.filter(p => p.activity?.start === tick && p.activity.data.where === 'the way to the camp') : [];
    if (w.stats.lastArrival === tick && !party.length) throw new Error('Arrival has no travellers');
    const residents = w.persons.filter(p => !party.includes(p));
    const pop = residents.length, rules = rulesOf(w);
    const food = residents.reduce((n, p) => n + foodUnits(p.inv), 0)
      + w.buildings.reduce((n, b) => n + (b.store.cap > 0 ? foodUnits(b.store.items) : 0), 0);
    const roofs = w.buildings.filter(b => isHomeType(b.type)).length;
    const spacing = arrivalSpacingFor(w, pop, rules.arrivalSpacing);
    const since = previous === undefined ? null : tick - previous;
    // Use a new generator for this key, never the live random stream.
    const roll = keyedOn(w, 'arrivals') ? keyedRng(keyAt(w, 'arrivals', tick)).next() : undefined;
    arrivals.push({ tick, pop, food, roofs, spacing, since, roll,
      party: party.map(p => ({ id: p.id, name: p.name, hh: p.hhId, x: p.x, y: p.y })) });
    previous = w.stats.lastArrival;
  }
  return {
    afterTick,
    start(p: Person, a: Activity) {
      record(p, 'start', { id: a.id, key: a.data.optKey, kind: a.kind, label: a.label, need: a.need,
        target: a.targetId, goal: a.goal, tx: round(a.spotX), ty: round(a.spotY), needs: { ...p.needs } });
    },
    end(p: Person, a: Activity, outcome: string, detail: string) {
      record(p, 'end', { id: a.id, kind: a.kind, outcome, detail });
    },
    rank(ctx: Ctx, ranked: readonly Option[]) {
      const p = ctx.p;
      record(p, 'rank', { first: ranked.slice(0, 4).map(o => o.key), critical: ctx.criticals.slice(),
        dangers: ctx.dangers.length, mood: p.mood?.level,
        thoughts: p.mood?.thoughts.filter(t => emotional.has(t.kind) && t.until > w.tick).map(t => t.kind),
        tilted: ranked.filter(o => o.preferenceReason || o.memoryReason || o.anticipationReason || o.fulfilmentReason).map(o => o.key) });
    },
    intake(p: Person, nutrition: number) { record(p, 'ate', { nutrition }); },
    bite(p: Person, id: number) { record(p, 'bite', { wolf: id }); },
    day() {
      const deaths = w.deceased.slice(cursor).map(d => ({ ...d, recent: recent.get(d.id) }));
      for (const d of deaths) recent.delete(d.id);
      cursor = w.deceased.length;
      for (const [id, rows] of recent) recent.set(id, rows.filter(x => x.tick >= w.tick - 7 * DAY));
      const result = { arrivals, deaths };
      arrivals = [];
      return result;
    },
  };
}
