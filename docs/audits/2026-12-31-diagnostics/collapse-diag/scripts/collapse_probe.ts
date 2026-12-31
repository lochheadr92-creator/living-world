// Read-only replay of a save, writing daily rows (same fields as generation_trace), a water budget a day, a sample every 100 ticks,
// and the last day and a half of everyone who died. --full-water on: a counterfactual that tops lake and ground up every 60 ticks.
//   npx vite-node scripts/collapse_probe.ts -- --load <save> --days N --out x.json [--full-water on]
import { writeFileSync } from 'node:fs';
import { savePoint, worldFromArgs } from './world_args';
import { CRITICAL, DAY } from '../src/sim/constants';
import { foodUnits } from '../src/sim/economy';
import { stepWorld, hashWorld } from '../src/sim/world';
import { solidChanged } from '../src/sim/registry';
import { ageYears } from '../src/sim/people';
import { hasWaterBudget } from '../src/sim/hydrology';
const args = process.argv.slice(2).filter((a) => a !== '--');
const opt = (n: string, d: string): string => { const i = args.indexOf('--' + n); return i >= 0 && i + 1 < args.length ? args[i + 1] : d; };
const { w } = worldFromArgs(opt, 'cedar');
const gravesOpen = opt('graves-open', 'off') === 'on'; const oldGraves = new Set(w.graves.map((g) => g.id)); let reasons0: Record<string, number> = { ...w.ledger.reasons };
const saveAt = Number(opt('save-at', '-1')), saveDir = opt('save-dir', '');
const full = opt('full-water', 'off') === 'on';
const days = Number(opt('days', '1'));
const out = opt('out', '');
type Rec = Record<string, unknown>;
const daily: Rec[] = [], samples: Rec[] = [], dead: Rec[] = [];
const ends = new Map<number, Rec[]>(), trail = new Map<number, Rec[]>();
let used: Record<string, number> = {}, outcomes: Record<string, number> = {}, moved: Record<string, number> = {}, topped = 0;
const bump = (o: Record<string, number>, k: string, n = 1): void => { o[k] = (o[k] ?? 0) + n; };
const push = (m: Map<number, Rec[]>, id: number, r: Rec, cap: number): void => { let l = m.get(id); if (!l) m.set(id, (l = [])); l.push(r); if (l.length > cap) l.shift(); };
const r0 = (n: number): number => Math.round(n);
const drinkers = new Set<number>();
w.hooks = {
  onMaterialConsumed: (k, n, why) => { if (k === 'water') bump(used, why, n); },
  onTransfer: (t) => { if (t.item === 'water') bump(moved, t.reason, t.n); },
  onActivityEnd: (p, a, o, detail) => {
    if (a.kind === 'drink' || a.kind === 'fetch_water') {
      const from = a.data.fromWell ? 'well' : a.data.fromStore ? 'home' : a.data.fromInv ? 'pack' : 'shore';
      bump(outcomes, `${a.kind}:${from}:${o}${o === 'success' ? '' : ':' + String(detail).slice(0, 60)}`);
      if (a.kind === 'drink' && a.cycle > 0) drinkers.add(p.id);
    }
    push(ends, p.id, { t: w.tick, k: a.kind, l: a.label, o, d: String(detail).slice(0, 90), th: r0(p.needs.thirst), began: a.startTick ?? undefined }, 40);
  },
};
const wells = () => w.buildings.filter((b) => b.type === 'well');
const ground = (): number => wells().reduce((n, b) => n + (w.groundwater?.[b.id]?.amount ?? 0), 0);
const lake = (): number => (w.waterBodies ?? []).reduce((n, b) => n + b.amount, 0);
const known = new Set(w.persons.map((p) => p.id));
let deadN = w.deceased.length, crit = new Set<number>(), hungry = 0, n40 = 0, rain = 0, tmin = 99, tmax = -99, ts = 0, tn = 0, storm = 0;
let g0 = ground(), l0 = lake(), ev0 = (w.waterBodies ?? []).reduce((n, b) => n + b.evaporated, 0), rp0 = (w.waterBodies ?? []).reduce((n, b) => n + b.replenished, 0);
const kinds = (xs: string[]): Record<string, number> => { const o: Record<string, number> = {}; for (const x of xs) bump(o, x); return Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 8)); };
const end = w.tick + days * DAY;
const save = (): void => { if (out) writeFileSync(out, JSON.stringify({ seed: w.settings.seed, full, gravesOpen, budget: hasWaterBudget(w), daily, samples, dead })); };
while (w.tick < end) {
  if (full && w.tick % 60 === 0) {
    for (const b of w.waterBodies ?? []) { const a = b.capacity - b.amount; b.amount += a; b.replenished += a; topped += a; w.ledger.created.water = (w.ledger.created.water ?? 0) + a; }
    for (const b of wells()) { const g = w.groundwater?.[b.id]; if (g) { const a = 240 - g.amount; g.amount += a; topped += a; w.ledger.created.water = (w.ledger.created.water ?? 0) + a; } }
  }
  stepWorld(w);
  if (gravesOpen) for (const g of w.graves) if (!oldGraves.has(g.id)) { const i = g.y * w.W + g.x; if (w.solid[i]) { w.solid[i] = 0; solidChanged(w); } }
  const t = w.tick;
  rain += w.weather.rain; storm += w.weather.storm; tmin = Math.min(tmin, w.weather.temp); tmax = Math.max(tmax, w.weather.temp); ts += w.weather.temp; tn++;
  if (t % 40 === 0) for (const p of w.persons) { if (!p.alive) continue; if (p.needs.hunger < CRITICAL.hunger) crit.add(p.id); if (p.needs.hunger < 42) hungry++; n40++; }
  const alive = t % 50 === 0 || t % DAY === 0 ? w.persons.filter((p) => p.alive) : [];
  if (t % 50 === 0) for (const p of alive) push(trail, p.id, { t, k: p.activity?.kind ?? 'idle', ph: p.activity?.phase, in: p.indoors ?? 0, th: r0(p.needs.thirst), hu: r0(p.needs.hunger), en: r0(p.needs.energy), wa: r0(p.needs.warmth), hp: r0(p.health ?? -1), x: r0(p.x), y: r0(p.y) }, 72);
  if (t % 100 === 0) {
    const ww = wells(), byId = new Map(ww.map((b) => [b.id, b]));
    const low = alive.filter((p) => p.needs.thirst < 14);
    let lowTruth = 0, lowKnowWell = 0, lowKnowShore = 0, lowNearest = 0, fals = 0, wetWells = 0, dryNear = 0;
    for (const p of low) {
      let best = Infinity, truth = false, kw = false, ks = false;
      for (const b of Object.values(p.beliefs)) {
        const well = b.btype === 'well', shore = b.kind === 'water';
        if (!well && !shore) continue;
        const thinks = well ? (b.items?.water ?? 0) >= 1 : b.waterSupply !== 'dry';
        if (well && thinks) kw = true; if (shore && thinks) ks = true;
        const real = well ? (byId.get(b.id)?.store.items.water ?? 0) >= 1 : false;
        if (well && thinks) { wetWells++; if (!real) fals++; }
        if (thinks) { const d = Math.hypot(b.x - p.x, b.y - p.y); if (d < best) best = d; }
        if (thinks && (real || shore)) truth = true;
      }
      if (kw) lowKnowWell++; if (ks) lowKnowShore++; if (truth) lowTruth++; if (best < 999) lowNearest += best;
    }
    for (const p of alive) { const own = Object.values(p.beliefs).filter((b) => b.btype === 'well' && b.kind === 'building'); if (own.length && own.every((b) => (b.items?.water ?? 0) < 1)) dryNear++; }
    samples.push({ t, day: +(t / DAY).toFixed(3), alive: alive.length, th: r0(alive.reduce((n, p) => n + p.needs.thirst, 0) / alive.length), below35: alive.filter((p) => p.needs.thirst < 35).length, below14: low.length, zero: alive.filter((p) => p.needs.thirst <= 0).length,
      ground: ground(), emptyGround: ww.filter((b) => (w.groundwater?.[b.id]?.amount ?? 0) < 1).length, raised: ww.reduce((n, b) => n + (b.store.items.water ?? 0), 0), wellsWithWater: ww.filter((b) => (b.store.items.water ?? 0) >= 1).length, wells: ww.length, sites: w.sites.filter((s) => s.type === 'well').length,
      lake: lake(), bodies: (w.waterBodies ?? []).map((b) => b.amount), rain: +w.weather.rain.toFixed(2), storm: +w.weather.storm.toFixed(2), temp: +w.weather.temp.toFixed(1), lowDo: kinds(low.map((p) => (p.activity?.kind ?? 'idle') + (p.activity?.phase ? ':' + p.activity.phase : ''))), allDo: kinds(alive.map((p) => p.activity?.kind ?? 'idle')), drinking: alive.filter((p) => p.activity?.kind === 'drink').length,
      lowKnowWell, lowKnowShore, lowTruth, lowNearest: low.length ? +(lowNearest / low.length).toFixed(1) : 0, wellBeliefsWet: wetWells, falseWet: fals, everyKnownWellDry: dryNear, wellPlans: alive.filter((p) => p.activity?.kind === 'plan_site' && p.activity.data?.type === 'well').length, cold: alive.filter((p) => p.needs.warmth < 14).length, asleep: alive.filter((p) => p.activity?.kind === 'sleep').length });
  }
  if (w.deceased.length > deadN) for (const d of w.deceased.slice(deadN)) { deadN++; dead.push({ ...(JSON.parse(JSON.stringify(d)) as Rec), day: +(t / DAY).toFixed(3), ends: ends.get(d.id), trail: trail.get(d.id), decision: (() => { const p = w.persons.find((q) => q.id === d.id); return p?.lastDecision ? JSON.parse(JSON.stringify(p.lastDecision)) : null; })() }); }
  if (t % DAY !== 0) continue;
  if (saveAt === t / DAY) savePoint(w, saveDir);
  let born = 0, came = 0;
  for (const p of w.persons) if (!known.has(p.id)) { known.add(p.id); if (ageYears(w, p) < 1) born++; else came++; }
  const day = t / DAY, ev = (w.waterBodies ?? []).reduce((n, b) => n + b.evaporated, 0), rp = (w.waterBodies ?? []).reduce((n, b) => n + b.replenished, 0), g = ground(), l = lake();
  let wild = 0; for (const s of w.sources) if (s.type === 'berry_bush' || s.type === 'fruit_tree' || s.type === 'fish_spot' || s.type === 'wild_grain') wild += s.amount;
  const store = w.buildings.reduce((n, b) => n + foodUnits(b.store.items), 0) + w.piles.reduce((n, pl) => n + foodUnits(pl.items), 0);
  daily.push({ day, alive: alive.length, born, came, died: dead.filter((d) => (d.day as number) > day - 1 && (d.day as number) <= day).length, causes: kinds(dead.filter((d) => (d.day as number) > day - 1 && (d.day as number) <= day).map((d) => String(d.cause))), store: r0(store), wild: r0(wild), crit: crit.size, hungryShare: Math.round((hungry / Math.max(1, n40)) * 100) / 100, buildings: w.buildings.length, hardship: w.hardship?.kind ?? '',
    wells: wells().length, ground: g, dGround: g - g0, lake: l, dLake: l - l0, lakeRain: rp - rp0, evaporated: ev - ev0, used, moved, outcomes, drankPeople: drinkers.size, rainMean: +(rain / tn).toFixed(3), stormMean: +(storm / tn).toFixed(3), tmin: +tmin.toFixed(1), tmax: +tmax.toFixed(1), tmean: +(ts / tn).toFixed(1), graves: w.graves.length, piles: w.piles.length, ledger: Object.fromEntries(Object.entries(w.ledger.reasons).map(([k, n]) => [k, n - (reasons0[k] ?? 0)]).filter((x) => (x[1] as number) !== 0)), topped, hash: hashWorld(w) });
  console.log(`d${day} alive ${alive.length} ground ${g} lake ${l} died ${JSON.stringify(daily[daily.length - 1].causes)}`);
  crit = new Set(); hungry = 0; n40 = 0; rain = 0; storm = 0; tmin = 99; tmax = -99; ts = 0; tn = 0; used = {}; moved = {}; outcomes = {}; drinkers.clear(); topped = 0; g0 = g; l0 = l; ev0 = ev; rp0 = rp;
  reasons0 = { ...w.ledger.reasons };
  save();
}
save();
