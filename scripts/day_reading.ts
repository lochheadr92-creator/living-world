// How people of 12 and over spend the day: walking and free time together, with the counts work list batch W is judged on (docs/WALKING_BATCH_W.md).
// Reads only, apart from the lab switches named by --off. One JSON line a window.
//   npx vite-node scripts/day_reading.ts -- --seed meadow --windows 12,24,36,48 --len 2 --out <file.jsonl> [--off call,water,clear]
//   npx vite-node scripts/day_reading.ts -- --load <save> --rules-up 369 --windows now --len 2 --out <file.jsonl>
import { appendFileSync, writeFileSync } from 'node:fs';
import { setCallAcross } from '../src/sim/call_across';
import { DAY } from '../src/sim/constants';
import { conservationReport, foodUnits } from '../src/sim/economy';
import { setFullYard } from '../src/sim/full_yard';
import { setHomeWater } from '../src/sim/home_water';
import { ageYears } from '../src/sim/people';
import type { Activity, Person } from '../src/sim/types';
import { hashWorld, stepWorld } from '../src/sim/world';
import { FREE, groupOf } from './observers/free_groups';
import { emptyTally, observeFreeTime } from './observers/free_time';
import { TripShape } from './observers/trip_shape';
import { argsOf, worldFromArgs } from './world_args';

const { opt } = argsOf(process.argv);
const out = opt('out', ''), len = Number(opt('len', '2')), off = opt('off', '').split(',').filter(Boolean);
if (!out) throw new Error('--out <file.jsonl> is required');
const SWITCHES: Record<string, () => void> = { call: () => setCallAcross(false), water: () => setHomeWater(false), clear: () => setFullYard(false) };
for (const o of off) { if (!SWITCHES[o]) throw new Error('unknown part: ' + o); SWITCHES[o](); }
const { w, loaded, startDay } = worldFromArgs(opt, 'meadow');
const windows = opt('windows', '12,24,36,48').split(',').map((d) => d === 'now' ? startDay : Number(d));
writeFileSync(out, '');

const MIN = 24 * 60 / DAY; // minutes in a tick
/** a job finished, for the free time lab test: making, building, field work, and moving goods */
const WORK_KINDS = new Set(['operate', 'craft', 'build', 'repair', 'till', 'plant', 'tend', 'harvest', 'gather', 'haul', 'deposit', 'withdraw', 'tree_work', 'butcher', 'animal_work', 'plan_site']);
const r1 = (x: number): number => Math.round(x * 10) / 10;
type Row = ReturnType<TripShape['tripRows']>[number];
const add = (o: Record<string, number>, k: string, n = 1): void => { o[k] = (o[k] ?? 0) + n; };
const top = (o: Record<string, number>, n: number, f = (x: number) => x): Record<string, number> => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, f(v)]));
const plain = (s: string): string => (s || '').replace(/^[A-Z][a-z']+(?= (was|is|had|has|did|walked|would|wanted|shook|nodded) )/, '@').replace(/[A-Z][a-z']+/g, (m, i: number) => (i ? '@' : m)).replace(/\d+/g, '#').slice(0, 60);
const units = (i: Record<string, number> | null | undefined): number => Object.values(i ?? {}).reduce((a, b) => a + Math.max(0, b), 0);

function read(day: number): void {
  const trips = new TripShape(), detach = trips.attach(w), free = emptyTally();
  const asks: Record<string, number> = {}, said: Record<string, number> = {}, operate: Record<string, number> = {}, drinks: Record<string, number> = {}, cargo = new Map<number, { asked: number; had: number }>();
  const last = new Map<number, string>(), seen = new Set<number>(), poured = new Map<number, string>();
  let water = 0, homes = 0, samples = 0, given = 0;
  const jobs: Record<string, number> = {};
  // the trip watcher holds the hooks; what it does not keep is read beside it, by polling activities as they appear and go
  const begin = (p: Person, a: Activity): void => {
    if (a.kind === 'drink') poured.set(a.id, `${last.get(p.id) === 'sleep' ? 'on waking' : 'later'}, ${a.data.fromStore ? 'from the store at home' : p.indoors ? 'carried or other, indoors' : 'at a well or shore'}`); // counted when it is drunk, below
    // what a trip to a store set out to leave there, and how much of those same goods was in the pack
    if (a.kind === 'deposit') { const items = (a.data.items ?? {}) as Record<string, number>; cargo.set(a.id, { asked: units(items), had: Object.keys(items).reduce((n, k) => n + ((p.inv as Record<string, number>)[k] ?? 0), 0) }); }
  };
  const hooks = w.hooks ?? {}, ended = hooks.onActivityEnd;
  w.hooks = { ...hooks, onActivityEnd(p, a, outcome, detail) {
    ended?.call(hooks, p, a, outcome, detail);
    if (ageYears(w, p) < 12) return;
    const where = poured.get(a.id);
    if (where && outcome === 'success') add(drinks, where);
    const how = plain(String(detail || outcome));
    if (a.kind === 'socialize') { add(asks, how); add(said, `${a.data.purpose ?? 'chat'}: ${/busy|talking|close enough|walked away|not find|calling|shook/.test(how) ? 'not answered' : 'other'}`); }
    if (a.kind === 'operate') add(operate, how);
    if (a.kind === 'give' && outcome === 'success') given++;
    if (outcome === 'success' && WORK_KINDS.has(a.kind)) add(jobs, a.kind);
  } };
  const people = (): number => w.persons.filter((p) => p.alive && ageYears(w, p) >= 12).length;
  let personDays = 0;
  const end = w.tick + len * DAY;
  let talks = 0; const convs = new Set<number>(w.conversations.map((c) => c.id));
  while (w.tick < end) {
    trips.sampleTick(w);
    if (w.tick % 5 === 0) { observeFreeTime(w, free); personDays += people() * 5 / DAY; }
    if (w.tick % 60 === 0) for (const b of w.buildings) if (b.type === 'hut' || b.type === 'house') { samples++; homes += (b.store.items.water ?? 0) > 0 ? 1 : 0; water += b.store.items.water ?? 0; }
    for (const p of w.persons) {
      const a = p.activity;
      if (!p.alive || !a || seen.has(a.id)) continue;
      seen.add(a.id);
      if (ageYears(w, p) >= 12) begin(p, a);
      last.set(p.id, a.kind);
    }
    stepWorld(w);
    // the same ages as the person-days they are divided by: a talk counts if anyone in it is 12 or over
    for (const c of w.conversations) if (!convs.has(c.id)) { convs.add(c.id); if ([c.a, c.b].some((id) => { const q = w.byId.get(id); return q?.ent === 'person' && ageYears(w, q) >= 12; })) talks++; }
  }
  trips.finish(w); detach(); w.hooks = undefined;
  const rows = trips.tripRows().filter((t) => t.stage === '12_and_over'), lastLeg = new Map<number, Row>();
  for (const t of trips.tripRows()) lastLeg.set(t.actId, t);
  const per = (ticks: number): number => r1(ticks * MIN / personDays);
  const walk: Record<string, number> = {}, idle: Record<string, number> = {}, turned: Record<string, number> = {};
  let all = 0;
  for (const t of rows) {
    const e = lastLeg.get(t.actId)!;
    all += t.walkingTicks;
    add(walk, t.kind, t.walkingTicks);
    if (e.outcome === 'arrived_no_job') add(idle, `${t.kind}: ${plain(e.endDetail)}`, t.walkingTicks);
    if (e.outcome === 'switched_mid_walk' || e.outcome === 'gave_up_before_arrival') add(turned, t.kind, t.walkingTicks);
  }
  // why a finished trip to a store puts down so little
  const small: Record<string, number> = {}, kinds: Record<string, number> = {}, before: Record<string, number> = {}, put: Record<string, number> = {};
  const byPerson = new Map<number, Row[]>();
  for (const t of rows) (byPerson.get(t.person) ?? byPerson.set(t.person, []).get(t.person)!).push(t);
  let stores = 0;
  for (const list of byPerson.values()) for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (t.kind !== 'deposit' || t.outcome !== 'arrived_did_job') continue;
    const n = t.moved?.units ?? 0, load = cargo.get(t.actId);
    stores++;
    add(put, n <= 0 ? '0' : n === 1 ? '1' : n === 2 ? '2' : n <= 4 ? '3 to 4' : '5 or more');
    if (n > 2) continue;
    add(small, !load ? 'set out before the window' : load.asked > 2 ? 'set out to leave more, and less was taken' : load.had <= load.asked ? 'it was all they had of it' : `kept ${load.had - load.asked > 2 ? 'more than 2' : '1 or 2'} of it back`);
    add(kinds, plain(t.goal));
    let j = i - 1; while (j >= 0 && list[j].actId === t.actId) j--;
    add(before, j < 0 ? 'nothing in the window' : `${list[j].kind}, ${(list[j].moved?.units ?? 0) <= 2 ? '2 or fewer' : 'more than 2'}`);
  }
  const awake = free.awake.a12, share: Record<string, number> = {};
  for (const [k, n] of Object.entries(free.kinds)) { const [band, kind, phase, label] = k.split('|'); if (band === 'a12') add(share, (phase === 'travel' ? 'going: ' : '') + groupOf(kind, label ?? ''), 100 * n / awake); }
  const freeAt = FREE.reduce((s, g) => s + (share[g] ?? 0), 0);
  const refused = (re: RegExp): number => Object.entries(idle).filter(([k]) => k.startsWith('socialize') && re.test(k)).reduce((s, [, n]) => s + n, 0);
  const share100 = (o: Record<string, number>): Record<string, number> => { const s = Object.values(o).reduce((a, b) => a + b, 0) || 1; return top(o, 8, (x) => r1(100 * x / s)); };
  const row = {
    seed: w.settings.seed, loaded: loaded ? loaded.replace(/^.*[\\/]/, '') : '', rules: w.settings.rulesVersion, off, day, len, people12: people(), alive: w.persons.filter((p) => p.alive).length, dead: w.deceased?.length ?? 0, personDays: r1(personDays),
    freeShare: r1(freeAt), walkShare: r1(100 * all / Math.max(1, awake * 5)), walkMinutes: per(all),
    idleMinutes: per(Object.values(idle).reduce((a, b) => a + b, 0)), turnedMinutes: per(Object.values(turned).reduce((a, b) => a + b, 0)),
    busyOrTalking: per(refused(/too busy|already talking/)), noRoom: per(Object.entries(idle).filter(([k]) => k.startsWith('operate') && /no room|waiting for room/.test(k)).reduce((s, [, n]) => s + n, 0)), noRoomArrivals: rows.filter((t) => t.kind === 'operate' && t.outcome === 'arrived_no_job' && /no room|waiting for room/.test(t.endDetail)).length,
    talks: r1(talks / personDays), given: r1(given / personDays * 10) / 10, asks: top(asks, 12), said: top(said, 24),
    drinks, homesWithWater: r1(100 * homes / Math.max(1, samples)), waterAHome: r1(water / Math.max(1, samples) * 10) / 10, drinkMinutes: per(walk.drink ?? 0), fetchMinutes: per(walk.fetch_water ?? 0),
    jobs: r1(Object.values(jobs).reduce((a, b) => a + b, 0) / personDays), jobKinds: top(jobs, 12, (n) => r1(n / personDays * 10) / 10), foodAHead: r1([...w.buildings, ...w.piles.map((q) => ({ store: { items: q.items } }))].reduce((n, b) => n + foodUnits(b.store.items), 0) / Math.max(1, w.persons.filter((p) => p.alive).length)),
    foodStored: w.buildings.reduce((n, b) => n + foodUnits(b.store.items), 0), foodPiled: w.piles.reduce((n, q) => n + foodUnits(q.items), 0), foodCarried: w.persons.filter((p) => p.alive).reduce((n, p) => n + foodUnits(p.inv), 0),
    carts: w.carts.length, operate: top(operate, 10),
    stores: { trips: stores, put: share100(put), whyTwoOrFewer: share100(small), goals: share100(kinds), walkBefore: share100(before) },
    walk: top(walk, 14, per), idle: top(idle, 14, per), turned: top(turned, 8, per), share: top(share, 20, r1),
    conservation: conservationReport(w).ok, hash: hashWorld(w),
  };
  appendFileSync(out, JSON.stringify(row) + '\n');
  console.error(`${row.seed} day ${day} free ${row.freeShare}% walk ${row.walkMinutes} busy ${row.busyOrTalking}`);
}
for (const d of windows) { while (w.tick < d * DAY) stepWorld(w); read(d); }
